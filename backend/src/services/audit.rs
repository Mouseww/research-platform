use sqlx::PgPool;
use uuid::Uuid;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use crate::error::Result;
use crate::models::AuditLog;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAuditLog {
    pub tenant_id: Uuid,
    pub user_id: Option<Uuid>,
    pub action: String,
    pub resource_type: String,
    pub resource_id: Option<Uuid>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLogQuery {
    pub tenant_id: Uuid,
    pub user_id: Option<Uuid>,
    pub action: Option<String>,
    pub resource_type: Option<String>,
    pub resource_id: Option<Uuid>,
    pub from_date: Option<DateTime<Utc>>,
    pub to_date: Option<DateTime<Utc>>,
    pub page: i64,
    pub page_size: i64,
}

pub struct AuditService {
    pool: PgPool,
}

impl AuditService {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// 记录审计日志
    pub async fn log(&self, log: CreateAuditLog) -> Result<Uuid> {
        let id = Uuid::new_v4();
        
        sqlx::query(
            r#"
            INSERT INTO audit_logs (
                id, tenant_id, user_id, action, resource_type, 
                resource_id, metadata, ip_address, user_agent, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            "#
        )
        .bind(id)
        .bind(log.tenant_id)
        .bind(log.user_id)
        .bind(log.action)
        .bind(log.resource_type)
        .bind(log.resource_id)
        .bind(log.metadata)
        .bind(log.ip_address)
        .bind(log.user_agent)
        .execute(&self.pool)
        .await?;

        Ok(id)
    }

    /// 批量记录审计日志（用于高并发场景）
    pub async fn log_batch(&self, logs: Vec<CreateAuditLog>) -> Result<Vec<Uuid>> {
        let mut ids = Vec::new();
        
        // 使用事务批量插入
        let mut tx = self.pool.begin().await?;
        
        for log in logs {
            let id = Uuid::new_v4();
            
            sqlx::query(
                r#"
                INSERT INTO audit_logs (
                    id, tenant_id, user_id, action, resource_type, 
                    resource_id, metadata, ip_address, user_agent, created_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
                "#
            )
            .bind(id)
            .bind(log.tenant_id)
            .bind(log.user_id)
            .bind(&log.action)
            .bind(&log.resource_type)
            .bind(log.resource_id)
            .bind(&log.metadata)
            .bind(&log.ip_address)
            .bind(&log.user_agent)
            .execute(&mut *tx)
            .await?;
            
            ids.push(id);
        }
        
        tx.commit().await?;
        
        Ok(ids)
    }

    /// 查询审计日志
    pub async fn query(&self, query: AuditLogQuery) -> Result<(Vec<AuditLog>, i64)> {
        let offset = query.page * query.page_size;
        
        // 使用动态查询构建（简化版本）
        let logs = sqlx::query_as::<_, AuditLog>(
            r#"
            SELECT id, tenant_id, user_id, action, resource_type,
                   resource_id, metadata, ip_address, user_agent, created_at
            FROM audit_logs
            WHERE tenant_id = $1
            ORDER BY created_at DESC
            LIMIT $2 OFFSET $3
            "#
        )
        .bind(query.tenant_id)
        .bind(query.page_size)
        .bind(offset)
        .fetch_all(&self.pool)
        .await?;
        
        // 计算总数
        let total: i64 = sqlx::query_scalar(
            r#"SELECT COUNT(*) FROM audit_logs WHERE tenant_id = $1"#
        )
        .bind(query.tenant_id)
        .fetch_one(&self.pool)
        .await?;
        
        Ok((logs, total))
    }

    /// 获取特定资源的审计历史
    pub async fn get_resource_history(
        &self,
        tenant_id: Uuid,
        resource_type: &str,
        resource_id: Uuid,
        limit: i64,
    ) -> Result<Vec<AuditLog>> {
        let logs = sqlx::query_as::<_, AuditLog>(
            r#"
            SELECT id, tenant_id, user_id, action, resource_type,
                   resource_id, metadata, ip_address, user_agent, created_at
            FROM audit_logs
            WHERE tenant_id = $1 AND resource_type = $2 AND resource_id = $3
            ORDER BY created_at DESC
            LIMIT $4
            "#
        )
        .bind(tenant_id)
        .bind(resource_type)
        .bind(resource_id)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        Ok(logs)
    }

    /// 获取用户的操作历史
    pub async fn get_user_history(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        limit: i64,
    ) -> Result<Vec<AuditLog>> {
        let logs = sqlx::query_as::<_, AuditLog>(
            r#"
            SELECT id, tenant_id, user_id, action, resource_type,
                   resource_id, metadata, ip_address, user_agent, created_at
            FROM audit_logs
            WHERE tenant_id = $1 AND user_id = $2
            ORDER BY created_at DESC
            LIMIT $3
            "#
        )
        .bind(tenant_id)
        .bind(user_id)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;

        Ok(logs)
    }

    /// 删除过期的审计日志（用于数据保留策略）
    pub async fn delete_old_logs(&self, tenant_id: Uuid, older_than_days: f64) -> Result<u64> {
        let result = sqlx::query(
            r#"
            DELETE FROM audit_logs
            WHERE tenant_id = $1 
              AND created_at < NOW() - INTERVAL '1 day' * $2
            "#
        )
        .bind(tenant_id)
        .bind(older_than_days)
        .execute(&self.pool)
        .await?;

        Ok(result.rows_affected())
    }

    /// 获取审计统计信息
    pub async fn get_statistics(
        &self,
        tenant_id: Uuid,
        from_date: DateTime<Utc>,
        to_date: DateTime<Utc>,
    ) -> Result<AuditStatistics> {
        let total_actions: i64 = sqlx::query_scalar(
            r#"
            SELECT COUNT(*)
            FROM audit_logs
            WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
            "#
        )
        .bind(tenant_id)
        .bind(from_date)
        .bind(to_date)
        .fetch_one(&self.pool)
        .await?;

        // 按操作类型统计
        let actions_by_type: Vec<(String, i64)> = sqlx::query_as(
            r#"
            SELECT action, COUNT(*) as count
            FROM audit_logs
            WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
            GROUP BY action
            ORDER BY count DESC
            LIMIT 10
            "#
        )
        .bind(tenant_id)
        .bind(from_date)
        .bind(to_date)
        .fetch_all(&self.pool)
        .await?;

        // 按用户统计
        let actions_by_user: Vec<(Option<Uuid>, i64)> = sqlx::query_as(
            r#"
            SELECT user_id, COUNT(*) as count
            FROM audit_logs
            WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3 AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY count DESC
            LIMIT 10
            "#
        )
        .bind(tenant_id)
        .bind(from_date)
        .bind(to_date)
        .fetch_all(&self.pool)
        .await?;

        Ok(AuditStatistics {
            total_actions,
            actions_by_type,
            actions_by_user,
            period_start: from_date,
            period_end: to_date,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditStatistics {
    pub total_actions: i64,
    pub actions_by_type: Vec<(String, i64)>,
    pub actions_by_user: Vec<(Option<Uuid>, i64)>,
    pub period_start: DateTime<Utc>,
    pub period_end: DateTime<Utc>,
}

/// 辅助宏，用于简化审计日志记录
#[macro_export]
macro_rules! audit_log {
    ($service:expr, $tenant_id:expr, $user_id:expr, $action:expr, $resource_type:expr, $resource_id:expr) => {
        $service.log(CreateAuditLog {
            tenant_id: $tenant_id,
            user_id: Some($user_id),
            action: $action.to_string(),
            resource_type: $resource_type.to_string(),
            resource_id: Some($resource_id),
            metadata: serde_json::json!({}),
            ip_address: None,
            user_agent: None,
        }).await
    };
}
