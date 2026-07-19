use serde::Deserialize;
use std::env;

#[derive(Debug, Clone, Deserialize)]
pub struct AppConfig {
    pub port: u16,
    pub database_url: String,
    pub redis_url: String,
    pub nextcloud_url: String,
    pub nextcloud_admin_user: String,
    pub nextcloud_admin_pass: String,
    pub jwt_secret: String,
    pub agent_runtime_url: String,
    #[allow(dead_code)]
    pub minio_endpoint: String,
    #[allow(dead_code)]
    pub minio_access_key: String,
    #[allow(dead_code)]
    pub minio_secret_key: String,
    #[allow(dead_code)]
    pub opensearch_url: String,
}

impl AppConfig {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            port: env::var("PORT")
                .unwrap_or_else(|_| "8000".to_string())
                .parse()?,
            database_url: env::var("DATABASE_URL")?,
            redis_url: env::var("REDIS_URL")?,
            nextcloud_url: env::var("NEXTCLOUD_URL")?,
            nextcloud_admin_user: env::var("NEXTCLOUD_ADMIN_USER")?,
            nextcloud_admin_pass: env::var("NEXTCLOUD_ADMIN_PASS")?,
            jwt_secret: env::var("JWT_SECRET")?,
            agent_runtime_url: env::var("AGENT_RUNTIME_URL")
                .unwrap_or_else(|_| "http://agent-runtime:8001".to_string()),
            minio_endpoint: env::var("MINIO_ENDPOINT")?,
            minio_access_key: env::var("MINIO_ACCESS_KEY")?,
            minio_secret_key: env::var("MINIO_SECRET_KEY")?,
            opensearch_url: env::var("OPENSEARCH_URL")?,
        })
    }
}
