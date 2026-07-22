pub mod auth;
pub mod users;
pub mod projects;
pub mod files;
pub mod agents;
pub mod experiments;
pub mod sessions;
pub mod providers;

use crate::{config::AppConfig, db::Database};
use redis::aio::ConnectionManager;

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    #[allow(dead_code)]
    pub redis: ConnectionManager,
    pub config: AppConfig,
    // TODO: 添加 SeaweedFS 客户端字段
    // pub seaweedfs: SeaweedFSClient,
}
