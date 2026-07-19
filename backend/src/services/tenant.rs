use sqlx::PgPool;
use uuid::Uuid;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use crate::error::{Result, AppError};
use crate::models::UserRole;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TenantContext {
    pub tenant_id: Uuid,
    pub tenant_name: String,
    pub user_id: Uuid,
    pub user_role: UserRole,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct TenantInfo {
    pub id: Uuid,
    pub name: String,
    pub domain: Option<String>,
    pub status: String,
    pub config: serde_json::Value,
    pub created_at: DateTime<Utc>,
}

impl TenantInfo {
    /// 从 config 中获取 max_users
    pub fn max_users(&self) -> i32 {
        self.config
            .get("max_users")
            .and_then(|v| v.as_i64())
            .unwrap_or(10) as i32
    }

    /// 从 config 中获取 max_storage_gb
    pub fn max_storage_gb(&self) -> i32 {
        self.config
            .get("max_storage_gb")
            .and_then(|v| v.as_i64())
            .unwrap_or(100) as i32
    }

    /// 获取 features
    pub fn features(&self) -> serde_json::Value {
        self.config.get("features").cloned().unwrap_or(serde_json::json!({}))
    }
}

pub struct TenantService {
    pool: PgPool,
}

impl TenantService {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// 获取租户信息
    pub async fn get_tenant(&self, tenant_id: Uuid) -> Result<TenantInfo> {
        let tenant = sqlx::query_as::<_, TenantInfo>(
            r#"
            SELECT id, name, domain, status::text as status, config, created_at
            FROM tenants
            WHERE id = $1
            "#
        )
        .bind(tenant_id)
        .fetch_optional(&self.pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Tenant not found".to_string()))?;

        Ok(tenant)
    }

    /// 检查租户是否有特定功能
    pub async fn has_feature(&self, tenant_id: Uuid, feature: &str) -> Result<bool> {
        let tenant = self.get_tenant(tenant_id).await?;
        
        let features = tenant.features();
        if let Some(features_obj) = features.as_object() {
            Ok(features_obj.get(feature).and_then(|v| v.as_bool()).unwrap_or(false))
        } else {
            Ok(false)
        }
    }

    /// 检查租户资源配额
    pub async fn check_resource_quota(&self, tenant_id: Uuid) -> Result<ResourceQuota> {
        let tenant = self.get_tenant(tenant_id).await?;
        
        // 统计当前用户数
        let user_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM users WHERE tenant_id = $1 AND status != 'suspended'"
        )
        .bind(tenant_id)
        .fetch_one(&self.pool)
        .await?;
        
        // 统计存储使用量（简化版本，实际应该查询文件大小）
        let storage_used: i64 = sqlx::query_scalar(
            "SELECT COALESCE(SUM((metadata->>'size')::bigint), 0) FROM files WHERE tenant_id = $1"
        )
        .bind(tenant_id)
        .fetch_one(&self.pool)
        .await
        .unwrap_or(0);
        
        Ok(ResourceQuota {
            max_users: tenant.max_users(),
            current_users: user_count as i32,
            max_storage_gb: tenant.max_storage_gb(),
            current_storage_gb: (storage_used / 1_073_741_824) as i32,
        })
    }

    /// 验证用户权限
    pub async fn validate_permission(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        resource_type: &str,
        action: &str,
    ) -> Result<bool> {
        // 获取用户角色
        let user_role: Option<String> = sqlx::query_scalar(
            r#"SELECT role::text FROM users WHERE id = $1 AND tenant_id = $2"#
        )
        .bind(user_id)
        .bind(tenant_id)
        .fetch_optional(&self.pool)
        .await?;
        
        let role = user_role.ok_or(AppError::UserNotFound)?;
        
        // 简单的权限检查逻辑
        Ok(match role.as_str() {
            "admin" => true,  // Admin 可以做任何事
            "researcher" => {
                // Researcher 可以管理自己的项目和文件
                matches!(resource_type, "project" | "file" | "agent")
            }
            "student" => {
                // Student 只能读取和使用
                matches!(action, "read" | "use")
            }
            "collaborator" => {
                // Collaborator 取决于项目成员身份
                matches!(resource_type, "project" | "file") && matches!(action, "read" | "comment")
            }
            _ => false,
        })
    }

    /// 创建租户上下文（用于中间件）
    pub async fn create_context(&self, tenant_id: Uuid, user_id: Uuid) -> Result<TenantContext> {
        let tenant = self.get_tenant(tenant_id).await?;
        
        #[derive(sqlx::FromRow)]
        struct UserInfo {
            full_name: Option<String>,
            role: UserRole,
        }
        
        let user = sqlx::query_as::<_, UserInfo>(
            r#"
            SELECT full_name, role::text as role
            FROM users
            WHERE id = $1 AND tenant_id = $2
            "#
        )
        .bind(user_id)
        .bind(tenant_id)
        .fetch_optional(&self.pool)
        .await?
        .ok_or_else(|| AppError::NotFound("User not found".to_string()))?;
        
        Ok(TenantContext {
            tenant_id,
            tenant_name: tenant.name,
            user_id,
            user_role: user.role,
        })
    }

    /// 更新租户配置
    pub async fn update_config(
        &self,
        tenant_id: Uuid,
        config: serde_json::Value,
    ) -> Result<()> {
        sqlx::query(
            r#"
            UPDATE tenants
            SET config = config || $1, updated_at = NOW()
            WHERE id = $2
            "#
        )
        .bind(config)
        .bind(tenant_id)
        .execute(&self.pool)
        .await?;
        
        Ok(())
    }

    /// 删除旧的审计日志（数据保留策略）
    pub async fn cleanup_audit_logs(&self, tenant_id: Uuid, retention_days: i32) -> Result<u64> {
        let result = sqlx::query(
            r#"
            DELETE FROM audit_logs
            WHERE tenant_id = $1
              AND created_at < NOW() - INTERVAL '1 day' * $2
            "#
        )
        .bind(tenant_id)
        .bind(retention_days)
        .execute(&self.pool)
        .await?;
        
        Ok(result.rows_affected())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceQuota {
    pub max_users: i32,
    pub current_users: i32,
    pub max_storage_gb: i32,
    pub current_storage_gb: i32,
}

impl ResourceQuota {
    pub fn is_user_quota_exceeded(&self) -> bool {
        self.current_users >= self.max_users
    }
    
    pub fn is_storage_quota_exceeded(&self) -> bool {
        self.current_storage_gb >= self.max_storage_gb
    }
}
