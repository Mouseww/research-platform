use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::fmt;

#[derive(Debug)]
pub enum AppError {
    // 数据库错误
    DatabaseError(sqlx::Error),
    RedisError(redis::RedisError),
    
    // 认证错误
    Unauthorized,
    InvalidToken,
    TokenExpired,
    InvalidCredentials,
    
    // 业务逻辑错误
    UserAlreadyExists,
    UserNotFound,
    ProjectNotFound,
    FileNotFound,
    AgentNotFound,
    ExperimentNotFound,
    
    // 权限错误
    Forbidden,
    InsufficientPermissions,
    
    // 验证错误
    ValidationError(String),
    
    // 外部服务错误
    NextcloudError(String),
    AgentRuntimeError(String),
    
    // 通用错误
    InternalError(String),
    NotFound(String),
    BadRequest(String),
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::DatabaseError(e) => write!(f, "Database error: {}", e),
            Self::RedisError(e) => write!(f, "Redis error: {}", e),
            Self::Unauthorized => write!(f, "Unauthorized"),
            Self::InvalidToken => write!(f, "Invalid token"),
            Self::TokenExpired => write!(f, "Token expired"),
            Self::InvalidCredentials => write!(f, "Invalid credentials"),
            Self::UserAlreadyExists => write!(f, "User already exists"),
            Self::UserNotFound => write!(f, "User not found"),
            Self::ProjectNotFound => write!(f, "Project not found"),
            Self::FileNotFound => write!(f, "File not found"),
            Self::AgentNotFound => write!(f, "Agent not found"),
            Self::ExperimentNotFound => write!(f, "Experiment not found"),
            Self::Forbidden => write!(f, "Forbidden"),
            Self::InsufficientPermissions => write!(f, "Insufficient permissions"),
            Self::ValidationError(msg) => write!(f, "Validation error: {}", msg),
            Self::NextcloudError(msg) => write!(f, "Nextcloud error: {}", msg),
            Self::AgentRuntimeError(msg) => write!(f, "Agent runtime error: {}", msg),
            Self::InternalError(msg) => write!(f, "Internal error: {}", msg),
            Self::NotFound(msg) => write!(f, "Not found: {}", msg),
            Self::BadRequest(msg) => write!(f, "Bad request: {}", msg),
        }
    }
}

impl std::error::Error for AppError {}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, error_message) = match &self {
            Self::DatabaseError(_) => (StatusCode::INTERNAL_SERVER_ERROR, "Database error"),
            Self::RedisError(_) => (StatusCode::INTERNAL_SERVER_ERROR, "Cache error"),
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "Unauthorized"),
            Self::InvalidToken => (StatusCode::UNAUTHORIZED, "Invalid token"),
            Self::TokenExpired => (StatusCode::UNAUTHORIZED, "Token expired"),
            Self::InvalidCredentials => (StatusCode::UNAUTHORIZED, "Invalid credentials"),
            Self::UserAlreadyExists => (StatusCode::CONFLICT, "User already exists"),
            Self::UserNotFound => (StatusCode::NOT_FOUND, "User not found"),
            Self::ProjectNotFound => (StatusCode::NOT_FOUND, "Project not found"),
            Self::FileNotFound => (StatusCode::NOT_FOUND, "File not found"),
            Self::AgentNotFound => (StatusCode::NOT_FOUND, "Agent not found"),
            Self::ExperimentNotFound => (StatusCode::NOT_FOUND, "Experiment not found"),
            Self::Forbidden => (StatusCode::FORBIDDEN, "Forbidden"),
            Self::InsufficientPermissions => (StatusCode::FORBIDDEN, "Insufficient permissions"),
            Self::ValidationError(_) => (StatusCode::BAD_REQUEST, "Validation error"),
            Self::NextcloudError(_) => (StatusCode::BAD_GATEWAY, "External storage error"),
            Self::AgentRuntimeError(_) => (StatusCode::BAD_GATEWAY, "Agent runtime error"),
            Self::InternalError(_) => (StatusCode::INTERNAL_SERVER_ERROR, "Internal error"),
            Self::NotFound(_) => (StatusCode::NOT_FOUND, "Not found"),
            Self::BadRequest(_) => (StatusCode::BAD_REQUEST, "Bad request"),
        };

        let body = Json(json!({
            "error": error_message,
            "message": self.to_string(),
        }));

        tracing::error!("API Error: {} - {}", status, self);

        (status, body).into_response()
    }
}

// 自动转换
impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        Self::DatabaseError(err)
    }
}

impl From<redis::RedisError> for AppError {
    fn from(err: redis::RedisError) -> Self {
        Self::RedisError(err)
    }
}

impl From<jsonwebtoken::errors::Error> for AppError {
    fn from(_: jsonwebtoken::errors::Error) -> Self {
        Self::InvalidToken
    }
}

impl From<bcrypt::BcryptError> for AppError {
    fn from(err: bcrypt::BcryptError) -> Self {
        Self::InternalError(format!("Bcrypt error: {}", err))
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
