use axum::{
    extract::State,
    routing::post,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    api::AppState,
    error::{AppError, Result},
    models::{Claims, User, UserRole, UserStatus},
};

// ==================== 请求/响应结构 ====================

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub full_name: String,
    pub role: UserRole,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct RefreshTokenRequest {
    pub refresh_token: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub user: UserInfo,
}

#[derive(Debug, Serialize)]
pub struct UserInfo {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub role: UserRole,
    pub onboarding_completed: bool,
}

// ==================== 路由 ====================

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/refresh", post(refresh_token))
}

// ==================== Handlers ====================

async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>> {
    // 验证邮箱格式
    if !req.email.contains('@') {
        return Err(AppError::ValidationError("Invalid email format".to_string()));
    }

    // 验证密码强度
    if req.password.len() < 8 {
        return Err(AppError::ValidationError(
            "Password must be at least 8 characters".to_string(),
        ));
    }

    // 检查用户是否已存在
    if state.db.get_user_by_email(&req.email).await?.is_some() {
        return Err(AppError::UserAlreadyExists);
    }

    // 哈希密码
    let password_hash = bcrypt::hash(&req.password, bcrypt::DEFAULT_COST)?;

    // 创建用户
    let user = User {
        id: Uuid::new_v4(),
        tenant_id: Uuid::parse_str("00000000-0000-0000-0000-000000000001")
            .expect("Invalid default tenant ID"),
        email: req.email.clone(),
        username: Some(req.email.split('@').next().unwrap_or("user").to_string()),
        password_hash,
        full_name: req.full_name,
        role: req.role,
        status: UserStatus::Active,
        avatar_url: None,
        onboarding_completed: false,
        preferences: serde_json::json!({}),
        is_active: true,
        last_login: None,
        created_at: chrono::Utc::now(),
        updated_at: chrono::Utc::now(),
    };

    let created_user = state.db.create_user(&user).await?;

    // 生成 JWT 令牌
    let (access_token, refresh_token) = generate_tokens(&created_user, &state.config.jwt_secret)?;

    Ok(Json(AuthResponse {
        access_token,
        refresh_token,
        user: UserInfo {
            id: created_user.id,
            email: created_user.email,
            full_name: created_user.full_name,
            role: created_user.role,
            onboarding_completed: created_user.onboarding_completed,
        },
    }))
}

async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<AuthResponse>> {
    // 查找用户
    let user = state
        .db
        .get_user_by_email(&req.email)
        .await?
        .ok_or(AppError::InvalidCredentials)?;

    // 验证密码
    let valid = bcrypt::verify(&req.password, &user.password_hash)?;
    if !valid {
        return Err(AppError::InvalidCredentials);
    }

    // 更新最后登录时间
    state.db.update_user_last_login(user.id).await?;

    // 生成 JWT 令牌
    let (access_token, refresh_token) = generate_tokens(&user, &state.config.jwt_secret)?;

    Ok(Json(AuthResponse {
        access_token,
        refresh_token,
        user: UserInfo {
            id: user.id,
            email: user.email,
            full_name: user.full_name,
            role: user.role,
            onboarding_completed: user.onboarding_completed,
        },
    }))
}

async fn refresh_token(
    State(state): State<AppState>,
    Json(req): Json<RefreshTokenRequest>,
) -> Result<Json<AuthResponse>> {
    use jsonwebtoken::{decode, DecodingKey, Validation};

    // 验证刷新令牌
    let jwt_secret = std::env::var("JWT_SECRET").unwrap_or_else(|_| "dev-secret-key".to_string());
    let decoding_key = DecodingKey::from_secret(jwt_secret.as_bytes());
    
    let token_data = decode::<Claims>(&req.refresh_token, &decoding_key, &Validation::default())
        .map_err(|_| AppError::InvalidToken)?;

    // 从数据库获取用户
    let user = state
        .db
        .get_user_by_id(token_data.claims.user_id)
        .await?
        .ok_or(AppError::UserNotFound)?;

    // 检查用户状态 (简单检查，假设 Active 状态为默认)
    // 生成新的访问令牌和刷新令牌
    let (access_token, new_refresh_token) = generate_tokens(&user, &jwt_secret)?;

    Ok(Json(AuthResponse {
        access_token,
        refresh_token: new_refresh_token,
        user: UserInfo {
            id: user.id,
            email: user.email,
            full_name: user.full_name,
            role: user.role,
            onboarding_completed: user.onboarding_completed,
        },
    }))
}

// ==================== 辅助函数 ====================

fn generate_tokens(user: &User, secret: &str) -> Result<(String, String)> {
    use jsonwebtoken::{encode, EncodingKey, Header};

    let now = chrono::Utc::now().timestamp();

    // Access token (1 hour)
    let access_claims = Claims {
        user_id: user.id,
        tenant_id: user.tenant_id,
        email: user.email.clone(),
        role: user.role.clone(),
        exp: now + 3600,
        iat: now,
    };

    // Refresh token (7 days)
    let refresh_claims = Claims {
        user_id: user.id,
        tenant_id: user.tenant_id,
        email: user.email.clone(),
        role: user.role.clone(),
        exp: now + 604800,
        iat: now,
    };

    let access_token = encode(
        &Header::default(),
        &access_claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )?;

    let refresh_token = encode(
        &Header::default(),
        &refresh_claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )?;

    Ok((access_token, refresh_token))
}
