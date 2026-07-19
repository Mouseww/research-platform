mod api;
mod config;
mod db;
mod error;
mod middleware;
mod models;
mod nextcloud;
mod services;

use axum::{
    routing::get,
    Router,
};
use std::net::SocketAddr;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{
    api::{auth, files, projects, users, agents, experiments, sessions},
    config::AppConfig,
    db::Database,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // 初始化日志
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "research_platform_backend=info,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    // 加载配置
    dotenv::dotenv().ok();
    let config = AppConfig::from_env()?;
    tracing::info!("Configuration loaded");

    // 连接数据库
    let db = Database::connect(&config.database_url).await?;
    db.migrate().await?;
    tracing::info!("Database connected and migrated");

    // 连接 Redis
    let redis_client = redis::Client::open(config.redis_url.as_str())?;
    let redis_conn = redis_client.get_connection_manager().await?;
    tracing::info!("Redis connected");

    // 初始化 Nextcloud 客户端
    let nextcloud_client = nextcloud::NextcloudClient::new(
        &config.nextcloud_url,
        &config.nextcloud_admin_user,
        &config.nextcloud_admin_pass,
    )?;
    tracing::info!("Nextcloud client initialized");

    // 构建应用状态
    let app_state = api::AppState {
        db: db.clone(),
        redis: redis_conn,
        nextcloud: nextcloud_client,
        config: config.clone(),
    };

    // 构建路由
    let app = Router::new()
        .route("/health", get(health_check))
        // 认证
        .nest("/api/auth", auth::routes())
        // 用户
        .nest("/api/users", users::routes())
        // 项目
        .nest("/api/projects", projects::routes())
        // 文件
        .nest("/api/files", files::routes())
        // 智能体
        .nest("/api/agents", agents::routes())
        // 实验
        .nest("/api/experiments", experiments::routes())
        .nest("/api/sessions", sessions::routes())
        // 全局中间件
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive())
        .with_state(app_state);

    // 启动服务器
    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    tracing::info!("Starting server on {}", addr);
    
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

async fn health_check() -> &'static str {
    "OK"
}
