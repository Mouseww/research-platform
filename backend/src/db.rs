use sqlx::{postgres::PgPoolOptions, PgPool, Postgres};
use std::time::Duration;

use crate::error::{AppError, Result};

#[derive(Clone)]
pub struct Database {
    pub pool: PgPool,
}

impl Database {
    /// 连接到数据库
    pub async fn connect(database_url: &str) -> Result<Self> {
        let pool = PgPoolOptions::new()
            .max_connections(50)
            .min_connections(5)
            .acquire_timeout(Duration::from_secs(10))
            .idle_timeout(Duration::from_secs(300))
            .max_lifetime(Duration::from_secs(1800))
            .connect(database_url)
            .await
            .map_err(|e| AppError::DatabaseError(e))?;

        tracing::info!("Database connection pool created");
        Ok(Self { pool })
    }

    /// 运行数据库迁移
    pub async fn migrate(&self) -> Result<()> {
        sqlx::migrate!("./migrations")
            .run(&self.pool)
            .await
            .map_err(|e| AppError::InternalError(format!("Migration failed: {}", e)))?;

        tracing::info!("Database migrations completed");
        Ok(())
    }

    /// 获取连接池引用
    #[allow(dead_code)]
    pub fn pool(&self) -> &PgPool {
        &self.pool
    }

    /// 健康检查
    #[allow(dead_code)]
    pub async fn health_check(&self) -> Result<()> {
        sqlx::query("SELECT 1")
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::DatabaseError(e))?;
        Ok(())
    }

    /// 关闭连接池
    #[allow(dead_code)]
    pub async fn close(&self) {
        self.pool.close().await;
        tracing::info!("Database connection pool closed");
    }
}

// 为了方便在 handlers 中使用，实现 Deref
impl std::ops::Deref for Database {
    type Target = PgPool;

    fn deref(&self) -> &Self::Target {
        &self.pool
    }
}

// ==================== 数据库扩展方法 ====================

use crate::models::*;
use uuid::Uuid;

impl Database {
    // ==================== 用户操作 ====================

    pub async fn get_user_by_id(&self, id: Uuid) -> Result<Option<User>> {
        let user = sqlx::query_as::<Postgres, User>(
            "SELECT * FROM users WHERE id = $1 AND status != 'suspended'"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(user)
    }

    pub async fn get_user_by_email(&self, email: &str) -> Result<Option<User>> {
        let user = sqlx::query_as::<Postgres, User>(
            "SELECT * FROM users WHERE email = $1 AND status != 'suspended'"
        )
        .bind(email)
        .fetch_optional(&self.pool)
        .await?;
        Ok(user)
    }

    pub async fn create_user(&self, user: &User) -> Result<User> {
        let user = sqlx::query_as::<Postgres, User>(
            r#"
            INSERT INTO users (id, tenant_id, email, password_hash, full_name, role, status, onboarding_completed, username)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
            "#
        )
        .bind(user.id)
        .bind(user.tenant_id)
        .bind(&user.email)
        .bind(&user.password_hash)
        .bind(&user.full_name)
        .bind(&user.role)
        .bind(&user.status)
        .bind(user.onboarding_completed)
        .bind(&user.username)
        .fetch_one(&self.pool)
        .await?;
        Ok(user)
    }

    pub async fn update_user_last_login(&self, user_id: Uuid) -> Result<()> {
        sqlx::query("UPDATE users SET last_login = NOW() WHERE id = $1")
            .bind(user_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn update_user_onboarding(&self, user_id: Uuid, completed: bool) -> Result<()> {
        sqlx::query("UPDATE users SET onboarding_completed = $1, updated_at = NOW() WHERE id = $2")
            .bind(completed)
            .bind(user_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    // ==================== 项目操作 ====================

    pub async fn get_project_by_id(&self, id: Uuid) -> Result<Option<Project>> {
        let project = sqlx::query_as::<Postgres, Project>(
            "SELECT * FROM projects WHERE id = $1 AND status != 'deleted'"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(project)
    }

    pub async fn list_user_projects(&self, user_id: Uuid) -> Result<Vec<Project>> {
        let projects = sqlx::query_as::<Postgres, Project>(
            r#"
            SELECT DISTINCT p.* FROM projects p
            LEFT JOIN project_members pm ON p.id = pm.project_id
            WHERE (p.owner_id = $1 OR pm.user_id = $1)
            AND p.status != 'deleted'
            ORDER BY p.updated_at DESC
            "#
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(projects)
    }

    pub async fn create_project(&self, project: &Project) -> Result<Project> {
        let project = sqlx::query_as::<Postgres, Project>(
            r#"
            INSERT INTO projects (id, tenant_id, name, description, owner_id, visibility, status, nextcloud_path, metadata)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
            "#
        )
        .bind(project.id)
        .bind(project.tenant_id)
        .bind(&project.name)
        .bind(&project.description)
        .bind(project.owner_id)
        .bind(&project.visibility)
        .bind(&project.status)
        .bind(&project.nextcloud_path)
        .bind(&project.metadata)
        .fetch_one(&self.pool)
        .await?;
        Ok(project)
    }

    // ==================== 智能体操作 ====================

    pub async fn list_agents(&self, tenant_id: Uuid) -> Result<Vec<Agent>> {
        let agents = sqlx::query_as::<Postgres, Agent>(
            "SELECT * FROM agents WHERE tenant_id = $1 AND is_active = true ORDER BY name"
        )
        .bind(tenant_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(agents)
    }

    pub async fn list_agents_by_role(&self, tenant_id: Uuid, role: &str) -> Result<Vec<Agent>> {
        let agents = sqlx::query_as::<Postgres, Agent>(
            "SELECT * FROM agents WHERE tenant_id = $1 AND role = $2 AND is_active = true ORDER BY name"
        )
        .bind(tenant_id)
        .bind(role)
        .fetch_all(&self.pool)
        .await?;
        Ok(agents)
    }

    pub async fn list_agents_by_category(&self, tenant_id: Uuid, category: &str) -> Result<Vec<Agent>> {
        let agents = sqlx::query_as::<Postgres, Agent>(
            "SELECT * FROM agents WHERE tenant_id = $1 AND category = $2 AND is_active = true ORDER BY name"
        )
        .bind(tenant_id)
        .bind(category)
        .fetch_all(&self.pool)
        .await?;
        Ok(agents)
    }

    pub async fn get_agent(&self, id: Uuid, tenant_id: Uuid) -> Result<Agent> {
        let agent = sqlx::query_as::<Postgres, Agent>(
            "SELECT * FROM agents WHERE id = $1 AND tenant_id = $2 AND is_active = true"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_one(&self.pool)
        .await?;
        Ok(agent)
    }

    pub async fn get_agent_by_id(&self, id: Uuid) -> Result<Option<Agent>> {
        let agent = sqlx::query_as::<Postgres, Agent>(
            "SELECT * FROM agents WHERE id = $1 AND is_active = true"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(agent)
    }

    // ==================== 会话操作 ====================

    pub async fn create_session(&self, session: &AgentSession) -> Result<AgentSession> {
        let session = sqlx::query_as::<Postgres, AgentSession>(
            r#"
            INSERT INTO agent_sessions (id, agent_id, project_id, user_id, status, context)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
            "#
        )
        .bind(session.id)
        .bind(session.agent_id)
        .bind(session.project_id)
        .bind(session.user_id)
        .bind(&session.status)
        .bind(&session.context)
        .fetch_one(&self.pool)
        .await?;
        Ok(session)
    }

    pub async fn get_session_by_id(&self, id: Uuid) -> Result<Option<AgentSession>> {
        let session = sqlx::query_as::<Postgres, AgentSession>(
            "SELECT * FROM agent_sessions WHERE id = $1"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(session)
    }

    pub async fn list_user_sessions(&self, user_id: Uuid, limit: i64) -> Result<Vec<AgentSession>> {
        let sessions = sqlx::query_as::<Postgres, AgentSession>(
            r#"
            SELECT * FROM agent_sessions
            WHERE user_id = $1
            ORDER BY started_at DESC
            LIMIT $2
            "#
        )
        .bind(user_id)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(sessions)
    }

    pub async fn create_message(&self, message: &Message) -> Result<Message> {
        let message = sqlx::query_as::<Postgres, Message>(
            r#"
            INSERT INTO messages (id, session_id, role, content, metadata)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *
            "#
        )
        .bind(message.id)
        .bind(message.session_id)
        .bind(&message.role)
        .bind(&message.content)
        .bind(&message.metadata)
        .fetch_one(&self.pool)
        .await?;
        Ok(message)
    }

    pub async fn list_session_messages(&self, session_id: Uuid) -> Result<Vec<Message>> {
        let messages = sqlx::query_as::<Postgres, Message>(
            "SELECT * FROM messages WHERE session_id = $1 ORDER BY created_at ASC"
        )
        .bind(session_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(messages)
    }

    // ==================== 审计日志 ====================

    pub async fn create_audit_log(&self, log: &AuditLog) -> Result<()> {
        sqlx::query(
            r#"
            INSERT INTO audit_logs (id, tenant_id, user_id, action, resource_type, resource_id, ip_address, user_agent, metadata)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            "#
        )
        .bind(log.id)
        .bind(log.tenant_id)
        .bind(log.user_id)
        .bind(&log.action)
        .bind(&log.resource_type)
        .bind(log.resource_id)
        .bind(&log.ip_address)
        .bind(&log.user_agent)
        .bind(&log.metadata)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}
