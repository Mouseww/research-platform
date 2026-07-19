pub mod auth;
pub mod users;
pub mod projects;
pub mod files;
pub mod agents;
pub mod experiments;
pub mod sessions;

use crate::{config::AppConfig, db::Database, nextcloud::NextcloudClient};
use redis::aio::ConnectionManager;

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    #[allow(dead_code)]
    pub redis: ConnectionManager,
    #[allow(dead_code)]
    pub nextcloud: NextcloudClient,
    pub config: AppConfig,
}
