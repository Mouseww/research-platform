use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::{error::AppError, api::AppState, middleware::auth::AuthUser};

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Provider {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub name: String,
    #[serde(rename = "type")]
    #[sqlx(rename = "type")]
    pub provider_type: String,
    pub api_key: String,
    pub base_url: Option<String>,
    #[sqlx(default)]
    pub available_models: Option<serde_json::Value>,
    pub enabled: bool,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
    pub deleted_at: Option<chrono::NaiveDateTime>,
}

#[derive(Debug, Deserialize)]
pub struct CreateProviderRequest {
    pub name: String,
    #[serde(rename = "type")]
    pub provider_type: String,
    pub api_key: String,
    pub base_url: Option<String>,
    pub available_models: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProviderRequest {
    pub name: Option<String>,
    pub api_key: Option<String>,
    pub base_url: Option<String>,
    pub available_models: Option<serde_json::Value>,
    pub enabled: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ListProvidersQuery {
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    #[serde(rename = "type")]
    pub provider_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct TestResult {
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct FetchModelsRequest {
    pub provider_id: Uuid,
}

pub async fn list_providers(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(query): Query<ListProvidersQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let page_size = query.page_size.unwrap_or(20).min(100);
    let offset = (page - 1) * page_size;

    let mut sql = String::from("SELECT * FROM providers WHERE deleted_at IS NULL AND tenant_id = $1");
    let mut bind_index = 2;
    
    if let Some(ref provider_type) = query.provider_type {
        sql.push_str(&format!(" AND type = ${}", bind_index));
        bind_index += 1;
    }
    
    sql.push_str(&format!(" ORDER BY created_at DESC LIMIT {} OFFSET {}", page_size, offset));

    let mut query_builder = sqlx::query_as::<_, Provider>(&sql).bind(auth_user.tenant_id);
    
    if let Some(provider_type) = query.provider_type {
        query_builder = query_builder.bind(provider_type);
    }
    
    let providers = query_builder
        .fetch_all(state.db.pool())
        .await?;

    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM providers WHERE deleted_at IS NULL AND tenant_id = $1")
        .bind(auth_user.tenant_id)
        .fetch_one(state.db.pool())
        .await?;

    Ok(Json(serde_json::json!({
        "data": providers,
        "total": total,
        "page": page,
        "page_size": page_size
    })))
}

pub async fn create_provider(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<CreateProviderRequest>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    let id = Uuid::new_v4();
    let tenant_id = auth_user.tenant_id;
    let available_models = req.available_models.unwrap_or(serde_json::json!([]));

    let provider = sqlx::query_as::<_, Provider>(
        r#"
        INSERT INTO providers (id, tenant_id, name, type, api_key, base_url, available_models, enabled)
        VALUES ($1, $2, $3, $4, $5, $6, $7, true)
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(tenant_id)
    .bind(&req.name)
    .bind(&req.provider_type)
    .bind(&req.api_key)
    .bind(&req.base_url)
    .bind(&available_models)
    .fetch_one(state.db.pool())
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({ "data": provider })),
    ))
}

pub async fn get_provider(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, AppError> {
    let provider = sqlx::query_as::<_, Provider>(
        "SELECT * FROM providers WHERE id = $1 AND deleted_at IS NULL"
    )
    .bind(id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Provider not found".to_string()))?;

    Ok(Json(serde_json::json!({ "data": provider })))
}

pub async fn update_provider(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateProviderRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let mut query_builder = sqlx::QueryBuilder::<sqlx::Postgres>::new("UPDATE providers SET ");
    let mut has_updates = false;

    if let Some(name) = &req.name {
        if has_updates {
            query_builder.push(", ");
        }
        query_builder.push("name = ");
        query_builder.push_bind(name);
        has_updates = true;
    }

    if let Some(api_key) = &req.api_key {
        if has_updates {
            query_builder.push(", ");
        }
        query_builder.push("api_key = ");
        query_builder.push_bind(api_key);
        has_updates = true;
    }

    if let Some(base_url) = &req.base_url {
        if has_updates {
            query_builder.push(", ");
        }
        query_builder.push("base_url = ");
        query_builder.push_bind(base_url);
        has_updates = true;
    }

    if let Some(available_models) = &req.available_models {
        if has_updates {
            query_builder.push(", ");
        }
        query_builder.push("available_models = ");
        query_builder.push_bind(available_models);
        has_updates = true;
    }

    if let Some(enabled) = &req.enabled {
        if has_updates {
            query_builder.push(", ");
        }
        query_builder.push("enabled = ");
        query_builder.push_bind(enabled);
        has_updates = true;
    }

    if !has_updates {
        return Err(AppError::BadRequest("No fields to update".to_string()));
    }

    query_builder.push(", updated_at = NOW() WHERE id = ");
    query_builder.push_bind(id);
    query_builder.push(" AND deleted_at IS NULL RETURNING *");

    let provider = query_builder
        .build_query_as::<Provider>()
        .fetch_optional(state.db.pool())
        .await?
        .ok_or(AppError::NotFound("Provider not found".to_string()))?;

    Ok(Json(serde_json::json!({ "data": provider })))
}

pub async fn delete_provider(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    // Soft delete
    let result = sqlx::query("UPDATE providers SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(state.db.pool())
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Provider not found".to_string()));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn test_provider(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, AppError> {
    let provider = sqlx::query_as::<_, Provider>(
        "SELECT * FROM providers WHERE id = $1 AND deleted_at IS NULL"
    )
    .bind(id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Provider not found".to_string()))?;

    // Implement actual provider testing logic
    let base_url = provider.base_url.as_deref().unwrap_or("https://api.openai.com");
    let test_result = match test_provider_connection(
        &provider.provider_type,
        base_url,
        &provider.api_key
    ).await {
        Ok(message) => TestResult {
            success: true,
            message,
        },
        Err(error) => TestResult {
            success: false,
            message: error,
        }
    };

    Ok(Json(serde_json::json!({ "data": test_result })))
}

pub async fn fetch_models(
    State(state): State<AppState>,
    Json(req): Json<FetchModelsRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let provider = sqlx::query_as::<_, Provider>(
        "SELECT * FROM providers WHERE id = $1 AND deleted_at IS NULL"
    )
    .bind(req.provider_id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Provider not found".to_string()))?;

    // TODO: Implement actual model fetching logic from provider
    // For now, return mock models based on provider type
    let models = match provider.provider_type.as_str() {
        "openai" => vec![
            "gpt-4".to_string(),
            "gpt-4-turbo".to_string(),
            "gpt-3.5-turbo".to_string(),
        ],
        "anthropic" => vec![
            "claude-3-opus".to_string(),
            "claude-3-sonnet".to_string(),
            "claude-3-haiku".to_string(),
        ],
        _ => vec![],
    };

    Ok(Json(serde_json::json!({
        "data": { "models": models }
    })))
}

pub async fn get_provider_models(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, AppError> {
    let provider = sqlx::query_as::<_, Provider>(
        "SELECT * FROM providers WHERE id = $1 AND deleted_at IS NULL"
    )
    .bind(id)
    .fetch_optional(state.db.pool())
    .await?
    .ok_or(AppError::NotFound("Provider not found".to_string()))?;

    // Check if models are cached in the database
    if let Some(models_json) = &provider.available_models {
        if let Some(models_array) = models_json.as_array() {
            let models: Vec<String> = models_array
                .iter()
                .filter_map(|m| m.as_str().map(|s| s.to_string()))
                .collect();
            
            if !models.is_empty() {
                return Ok(Json(serde_json::json!({
                    "data": { "models": models }
                })));
            }
        }
    }

    // Fall back to default models by type
    let models = match provider.provider_type.as_str() {
        "openai" => vec![
            "gpt-4".to_string(),
            "gpt-4-turbo".to_string(),
            "gpt-3.5-turbo".to_string(),
        ],
        "anthropic" => vec![
            "claude-3-opus".to_string(),
            "claude-3-sonnet".to_string(),
            "claude-3-haiku".to_string(),
        ],
        _ => vec![],
    };

    Ok(Json(serde_json::json!({
        "data": { "models": models }
    })))
}

// Helper function to test provider connection
async fn test_provider_connection(
    provider_type: &str,
    base_url: &str,
    api_key: &str,
) -> Result<String, String> {
    // Test based on provider type
    let api_key_opt = if api_key.is_empty() { None } else { Some(api_key) };
    
    match provider_type {
        "openai" => test_openai_provider(base_url, api_key_opt).await,
        "anthropic" => test_anthropic_provider(base_url, api_key_opt).await,
        "custom" => test_custom_provider(base_url, api_key_opt).await,
        other => Err(format!("Unknown provider type: {}", other)),
    }
}

// Test OpenAI-compatible provider
async fn test_openai_provider(base_url: &str, api_key: Option<&str>) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;
    
    let url = format!("{}/v1/models", base_url.trim_end_matches('/'));
    
    let mut request = client.get(&url);
    
    if let Some(key) = api_key {
        request = request.header("Authorization", format!("Bearer {}", key));
    }
    
    match request.send().await {
        Ok(response) => {
            let status = response.status();
            if status.is_success() {
                Ok(format!("OpenAI provider is accessible (status: {})", status))
            } else if status.as_u16() == 401 {
                Err("Authentication failed. Check API key.".to_string())
            } else if status.as_u16() == 403 {
                Err("Access forbidden. Check API key permissions.".to_string())
            } else {
                Err(format!("Provider returned error status: {}", status))
            }
        }
        Err(e) => Err(format!("Connection failed: {}", e))
    }
}

// Test Anthropic provider
async fn test_anthropic_provider(base_url: &str, api_key: Option<&str>) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;
    
    let url = format!("{}/v1/messages", base_url.trim_end_matches('/'));
    
    // Send a minimal test request
    let mut request = client.post(&url)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&serde_json::json!({
            "model": "claude-3-haiku-20240307",
            "max_tokens": 1,
            "messages": [{"role": "user", "content": "test"}]
        }));
    
    if let Some(key) = api_key {
        request = request.header("x-api-key", key);
    }
    
    match request.send().await {
        Ok(response) => {
            let status = response.status();
            // For Anthropic, success or 400 (bad request) means connection works
            if status.is_success() || status.as_u16() == 400 {
                Ok(format!("Anthropic provider is accessible (status: {})", status))
            } else if status.as_u16() == 401 {
                Err("Authentication failed. Check API key.".to_string())
            } else if status.as_u16() == 403 {
                Err("Access forbidden. Check API key permissions.".to_string())
            } else {
                Err(format!("Provider returned error status: {}", status))
            }
        }
        Err(e) => Err(format!("Connection failed: {}", e))
    }
}

// Test custom provider (generic HTTP check)
async fn test_custom_provider(base_url: &str, api_key: Option<&str>) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;
    
    let url = base_url.trim_end_matches('/');
    
    let mut request = client.get(url);
    
    if let Some(key) = api_key {
        request = request.header("Authorization", format!("Bearer {}", key));
    }
    
    match request.send().await {
        Ok(response) => {
            let status = response.status();
            if status.is_success() {
                Ok(format!("Custom provider is accessible (status: {})", status))
            } else {
                // For custom providers, any response means it's reachable
                Ok(format!("Custom provider is reachable (status: {})", status))
            }
        }
        Err(e) => Err(format!("Connection failed: {}", e))
    }
}

pub fn routes() -> axum::Router<super::AppState> {
    axum::Router::new()
        .route("/", axum::routing::get(list_providers).post(create_provider))
        .route("/:id", axum::routing::get(get_provider).put(update_provider).delete(delete_provider))
        .route("/:id/test", axum::routing::post(test_provider))
        .route("/fetch-models", axum::routing::post(fetch_models))
        .route("/:id/models", axum::routing::get(get_provider_models))
}
