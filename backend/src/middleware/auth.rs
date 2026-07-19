use axum::{
    extract::{Request, State},
    http::header,
    middleware::Next,
    response::Response,
};
use jsonwebtoken::{decode, DecodingKey, Validation};

use crate::{api::AppState, error::AppError, models::Claims};

// Re-export AuthUser as an alias for Claims
pub use crate::models::Claims as AuthUser;

pub async fn auth_middleware(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Result<Response, AppError> {
    let auth_header = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok())
        .ok_or(AppError::Unauthorized)?;

    if !auth_header.starts_with("Bearer ") {
        return Err(AppError::InvalidToken);
    }

    let token = auth_header.trim_start_matches("Bearer ");

    // 从配置获取 JWT secret
    let secret = &state.config.jwt_secret;

    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )?;

    // 将 claims 添加到请求扩展中
    req.extensions_mut().insert(token_data.claims);

    Ok(next.run(req).await)
}
