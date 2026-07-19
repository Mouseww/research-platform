use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    api::AppState,
    error::Result,
    middleware::auth::AuthUser,
    models::Agent,
};

#[derive(Debug, Serialize)]
pub struct AgentListResponse {
    pub agents: Vec<Agent>,
}

#[derive(Debug, Deserialize)]
pub struct ChatRequest {
    pub message: String,
    pub session_id: Option<Uuid>,
    #[serde(default)]
    pub context: Option<serde_json::Value>,
}

#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub response: String,
    pub session_id: Uuid,
}

#[derive(Debug, Deserialize)]
pub struct ListAgentsQuery {
    pub role: Option<String>,
    pub category: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_agents))
        .route("/:id", get(get_agent))
        .route("/:id/chat", post(chat))
}

async fn list_agents(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(query): Query<ListAgentsQuery>,
) -> Result<Json<AgentListResponse>> {
    let agents = if let Some(role) = query.role {
        state.db.list_agents_by_role(auth_user.tenant_id, &role).await?
    } else if let Some(category) = query.category {
        state.db.list_agents_by_category(auth_user.tenant_id, &category).await?
    } else {
        state.db.list_agents(auth_user.tenant_id).await?
    };

    Ok(Json(AgentListResponse { agents }))
}

async fn get_agent(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<Agent>> {
    let agent = state.db.get_agent(id, auth_user.tenant_id).await?;
    Ok(Json(agent))
}

async fn chat(
    State(state): State<AppState>,
    Path(agent_id): Path<Uuid>,
    auth_user: AuthUser,
    Json(req): Json<ChatRequest>,
) -> Result<(StatusCode, Json<ChatResponse>)> {
    // 验证 agent 是否存在
    let agent = state.db.get_agent(agent_id, auth_user.tenant_id).await?;

    // 调用 agent-runtime API
    let session_id = req.session_id.unwrap_or_else(Uuid::new_v4);
    
    // 构造 agent-runtime 请求
    let agent_runtime_url = std::env::var("AGENT_RUNTIME_URL")
        .unwrap_or_else(|_| "http://agent-runtime:8001".to_string());
    
    let runtime_req = serde_json::json!({
        "agent_id": agent_id,
        "session_id": session_id,
        "message": req.message,
        "user_id": auth_user.user_id,
        "tenant_id": auth_user.tenant_id,
        "context": req.context,
    });
    
    let client = reqwest::Client::new();
    let runtime_response = client
        .post(format!("{}/api/v1/chat", agent_runtime_url))
        .json(&runtime_req)
        .send()
        .await
        .map_err(|e| crate::error::AppError::InternalError(format!("Agent runtime error: {}", e)))?;
    
    if !runtime_response.status().is_success() {
        let error_text = runtime_response.text().await.unwrap_or_else(|_| "Unknown error".to_string());
        return Err(crate::error::AppError::InternalError(format!("Agent runtime returned error: {}", error_text)));
    }
    
    let runtime_result: serde_json::Value = runtime_response.json().await
        .map_err(|e| crate::error::AppError::InternalError(format!("Failed to parse agent response: {}", e)))?;
    
    let response_text = runtime_result.get("response")
        .and_then(|v| v.as_str())
        .unwrap_or("No response from agent")
        .to_string();

    // 记录对话到审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (tenant_id, user_id, action, resource_type, resource_id, details)
         VALUES ($1, $2, 'agent.chat', 'agent', $3, $4)"
    )
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .bind(agent_id)
    .bind(serde_json::json!({
        "message": req.message,
        "session_id": session_id,
        "agent_name": agent.name,
    }))
    .execute(&state.db.pool)
    .await;

    Ok((
        StatusCode::OK,
        Json(ChatResponse {
            response: response_text,
            session_id,
        }),
    ))
}
