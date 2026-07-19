use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{
        sse::{Event, KeepAlive},
        Sse,
    },
    Json,
};
use futures_util::stream::{self, Stream};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::{convert::Infallible, time::Duration};
use uuid::Uuid;
use chrono::{DateTime, Utc};
use crate::error::{AppError, Result};
use crate::api::AppState;
use crate::middleware::auth::AuthUser;

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateSessionRequest {
    pub agent_id: Uuid,
    pub title: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SendMessageRequest {
    pub content: String,
    pub attachments: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct Session {
    pub id: Uuid,
    pub agent_id: Uuid,
    pub project_id: Option<Uuid>,
    pub user_id: Uuid,
    pub title: String,
    pub status: String,
    pub context: serde_json::Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct Message {
    pub id: Uuid,
    pub session_id: Uuid,
    pub role: String,
    pub content: String,
    pub metadata: serde_json::Value,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct StreamChunk {
    pub r#type: String,
    pub content: Option<String>,
    pub metadata: Option<serde_json::Value>,
    pub done: bool,
}

// 创建会话
pub async fn create_session(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(payload): Json<CreateSessionRequest>,
) -> Result<Json<Session>> {
    
    let session_id = Uuid::new_v4();
    let title = payload.title.unwrap_or_else(|| "新对话".to_string());

    // 验证 agent 是否存在且用户有权限访问
    let agent = sqlx::query(
        "SELECT id, tenant_id FROM agents WHERE id = $1 AND tenant_id = $2"
    )
    .bind(payload.agent_id)
    .bind(auth_user.tenant_id)
    .fetch_optional(&state.db.pool)
    .await?;

    if agent.is_none() {
        return Err(AppError::NotFound("智能体不存在".to_string()));
    }

    // 创建会话
    let session = sqlx::query_as::<_, (Uuid, Uuid, Option<Uuid>, Uuid, String, String, serde_json::Value, DateTime<Utc>, DateTime<Utc>)>(
        "INSERT INTO agent_sessions (id, agent_id, project_id, user_id, tenant_id, title, status, context, created_at, updated_at)
         VALUES ($1, $2, NULL, $3, $4, $5, 'active', '{}'::jsonb, NOW(), NOW())
         RETURNING id, agent_id, project_id, user_id, title, status, context, created_at, updated_at"
    )
    .bind(session_id)
    .bind(payload.agent_id)
    .bind(auth_user.user_id)
    .bind(auth_user.tenant_id)
    .bind(&title)
    .fetch_one(&state.db.pool)
    .await?;

    let session_response = Session {
        id: session.0,
        agent_id: session.1,
        project_id: session.2,
        user_id: session.3,
        title: session.4,
        status: session.5,
        context: session.6,
        created_at: session.7,
        updated_at: session.8,
    };

    Ok(Json(session_response))
}

// 获取会话列表
pub async fn list_sessions(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<Vec<Session>>> {
    let sessions = sqlx::query_as::<_, (Uuid, Uuid, Option<Uuid>, Uuid, String, String, serde_json::Value, DateTime<Utc>, DateTime<Utc>)>(
        "SELECT id, agent_id, project_id, user_id, title, status, context, created_at, updated_at 
         FROM agent_sessions 
         WHERE tenant_id = $1 AND user_id = $2 
         ORDER BY updated_at DESC"
    )
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .fetch_all(&state.db.pool)
    .await?;

    let sessions_response: Vec<Session> = sessions
        .into_iter()
        .map(|s| Session {
            id: s.0,
            agent_id: s.1,
            project_id: s.2,
            user_id: s.3,
            title: s.4,
            status: s.5,
            context: s.6,
            created_at: s.7,
            updated_at: s.8,
        })
        .collect();

    Ok(Json(sessions_response))
}

// 获取会话详情
pub async fn get_session(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(session_id): Path<Uuid>,
) -> Result<Json<Session>> {
    
    let session = sqlx::query_as::<_, (Uuid, Uuid, Option<Uuid>, Uuid, String, String, serde_json::Value, DateTime<Utc>, DateTime<Utc>)>(
        "SELECT id, agent_id, project_id, user_id, title, status, context, created_at, updated_at 
         FROM agent_sessions 
         WHERE id = $1 AND tenant_id = $2 AND user_id = $3"
    )
    .bind(session_id)
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .fetch_optional(&state.db.pool)
    .await?;

    match session {
        Some(s) => {
            let session_response = Session {
                id: s.0,
                agent_id: s.1,
                project_id: s.2,
                user_id: s.3,
                title: s.4,
                status: s.5,
                context: s.6,
                created_at: s.7,
                updated_at: s.8,
            };
            Ok(Json(session_response))
        }
        None => Err(AppError::NotFound("会话不存在".to_string())),
    }
}

// 获取会话消息
pub async fn get_messages(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(session_id): Path<Uuid>,
) -> Result<Json<Vec<Message>>> {
    
    // 验证会话所有权
    let session_check = sqlx::query(
        "SELECT id FROM agent_sessions WHERE id = $1 AND tenant_id = $2 AND user_id = $3"
    )
    .bind(session_id)
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .fetch_optional(&state.db.pool)
    .await?;

    if session_check.is_none() {
        return Err(AppError::NotFound("会话不存在".to_string()));
    }

    let messages = sqlx::query_as::<_, (Uuid, Uuid, String, String, serde_json::Value, DateTime<Utc>)>(
        "SELECT id, session_id, role, content, metadata, created_at 
         FROM messages 
         WHERE session_id = $1 
         ORDER BY created_at ASC"
    )
    .bind(session_id)
    .fetch_all(&state.db.pool)
    .await?;

    let messages_response: Vec<Message> = messages
        .into_iter()
        .map(|m| Message {
            id: m.0,
            session_id: m.1,
            role: m.2,
            content: m.3,
            metadata: m.4,
            created_at: m.5,
        })
        .collect();

    Ok(Json(messages_response))
}

// 发送消息 (SSE 流式响应)
pub async fn send_message(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(session_id): Path<Uuid>,
    Json(payload): Json<SendMessageRequest>,
) -> Result<Sse<impl Stream<Item = std::result::Result<Event, Infallible>>>> {
    
    // 验证会话所有权
    let session = sqlx::query_as::<_, (Uuid, Uuid, String)>(
        "SELECT id, agent_id, status FROM agent_sessions WHERE id = $1 AND tenant_id = $2 AND user_id = $3"
    )
    .bind(session_id)
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .fetch_optional(&state.db.pool)
    .await?;

    let (_, agent_id, status) = session.ok_or_else(|| AppError::NotFound("会话不存在".to_string()))?;

    if status != "active" {
        return Err(AppError::ValidationError("会话已关闭".to_string()));
    }

    // 保存用户消息
    let message_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO messages (id, session_id, role, content, metadata, created_at)
         VALUES ($1, $2, 'user', $3, '{}'::jsonb, NOW())"
    )
    .bind(message_id)
    .bind(session_id)
    .bind(&payload.content)
    .execute(&state.db.pool)
    .await?;

    // 更新会话时间
    sqlx::query("UPDATE agent_sessions SET updated_at = NOW() WHERE id = $1")
        .bind(session_id)
        .execute(&state.db.pool)
        .await?;

    // 创建 SSE 流
    let stream = create_message_stream(state.db.pool.clone(), session_id, agent_id, payload.content);

    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}

// 创建消息流
fn create_message_stream(
    pool: PgPool,
    session_id: Uuid,
    _agent_id: Uuid,
    user_message: String,
) -> impl Stream<Item = std::result::Result<Event, Infallible>> {
    // 这里模拟 Agent 响应流，实际应该调用 agent-runtime 的 API
    stream::unfold(0, move |state| {
        let pool = pool.clone();
        let msg = user_message.clone();
        
        async move {
            if state >= 5 {
                // 发送完成标记
                let chunk = StreamChunk {
                    r#type: "done".to_string(),
                    content: None,
                    metadata: None,
                    done: true,
                };
                
                // 保存助手回复到数据库
                let assistant_message = format!("这是对「{}」的模拟回复。实际应该调用 agent-runtime。", msg);
                let _ = sqlx::query(
                    "INSERT INTO messages (id, session_id, role, content, metadata, created_at)
                     VALUES ($1, $2, 'assistant', $3, '{}'::jsonb, NOW())"
                )
                .bind(Uuid::new_v4())
                .bind(session_id)
                .bind(&assistant_message)
                .execute(&pool)
                .await;
                
                let event = Event::default()
                    .json_data(&chunk)
                    .unwrap();
                return Some((Ok(event), state + 1));
            }
            
            if state > 5 {
                return None;
            }
            
            // 模拟延迟
            tokio::time::sleep(Duration::from_millis(500)).await;
            
            // 发送内容块
            let content = match state {
                0 => "收到您的消息：",
                1 => &msg,
                2 => "\n\n",
                3 => "这是一个模拟响应。",
                4 => "实际实现需要集成 agent-runtime。",
                _ => "",
            };
            
            let chunk = StreamChunk {
                r#type: "content".to_string(),
                content: Some(content.to_string()),
                metadata: None,
                done: false,
            };
            
            let event = Event::default()
                .json_data(&chunk)
                .unwrap();
            Some((Ok(event), state + 1))
        }
    })
}

// 删除会话
pub async fn delete_session(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(session_id): Path<Uuid>,
) -> Result<StatusCode> {
    
    let result = sqlx::query(
        "DELETE FROM agent_sessions WHERE id = $1 AND tenant_id = $2 AND user_id = $3"
    )
    .bind(session_id)
    .bind(auth_user.tenant_id)
    .bind(auth_user.user_id)
    .execute(&state.db.pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("会话不存在".to_string()));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub fn routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get, post};

    axum::Router::new()
        .route("/", post(create_session))
        .route("/", get(list_sessions))
        .route("/:id", get(get_session))
        .route("/:id", delete(delete_session))
        .route("/:id/messages", get(get_messages))
        .route("/:id/messages", post(send_message))
}
