mod api;
mod config;
mod db;
mod error;
mod middleware;
mod models;
// mod nextcloud;  // 已替换为 SeaweedFS
mod services;

use axum::{
    routing::get,
    Router,
};
use std::net::SocketAddr;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{
    api::{auth, files, projects, users, agents, experiments, sessions, providers},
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
    // db.migrate().await?;  // Migrations already applied
    tracing::info!("Database connected");

    // 连接 Redis
    let redis_client = redis::Client::open(config.redis_url.as_str())?;
    let redis_conn = redis_client.get_connection_manager().await?;
    tracing::info!("Redis connected");

    // TODO: 实现 SeaweedFS 客户端
    // let seaweedfs_client = seaweedfs::SeaweedFSClient::new(...)?;
    // tracing::info!("SeaweedFS client initialized");

    // 构建应用状态
    let app_state = api::AppState {
        db: db.clone(),
        redis: redis_conn,
        config: config.clone(),
        // seaweedfs: seaweedfs_client,
    };

    // 构建路由
    let app = Router::new()
        .route("/health", get(health_check))
        // 认证
        .nest("/api/v1/auth", auth::routes())
        // 用户
        .nest("/api/v1/users", users::routes())
        // 项目
        .nest("/api/v1/projects", projects::routes())
        // 文件
        .nest("/api/v1/files", files::routes())
        // 智能体
        .nest("/api/v1/agents", agents::routes())
        // 实验
        .nest("/api/v1/experiments", experiments::routes())
        .nest("/api/v1/sessions", sessions::routes())
        .nest("/api/v1/providers", providers::routes())
        // 全局中间件
        .layer(axum::middleware::from_fn(middleware::rate_limit::rate_limit_middleware))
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
