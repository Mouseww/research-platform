use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post, put},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    api::AppState,
    error::{AppError, Result},
    models::{Claims, User, UserRole},
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_users).post(create_user))
        .route("/:id", get(get_user).put(update_user).delete(delete_user))
        .route("/:id/role", put(update_user_role))
        .route("/:id/avatar", post(upload_avatar))
}

#[derive(Debug, Deserialize)]
struct ListUsersQuery {
    #[serde(default)]
    page: i32,
    #[serde(default = "default_page_size")]
    page_size: i32,
    role: Option<UserRole>,
    tenant_id: Option<Uuid>,
    search: Option<String>,
}

fn default_page_size() -> i32 {
    20
}

#[derive(Debug, Serialize)]
struct ListUsersResponse {
    users: Vec<UserResponse>,
    total: i64,
    page: i32,
    page_size: i32,
}

#[derive(Debug, Serialize)]
struct UserResponse {
    id: Uuid,
    email: String,
    username: Option<String>,
    full_name: Option<String>,
    role: UserRole,
    tenant_id: Option<Uuid>,
    avatar_url: Option<String>,
    preferences: serde_json::Value,
    is_active: bool,
    created_at: chrono::DateTime<chrono::Utc>,
    last_login: Option<chrono::DateTime<chrono::Utc>>,
}

impl From<User> for UserResponse {
    fn from(user: User) -> Self {
        Self {
            id: user.id,
            email: user.email,
            username: user.username,
            full_name: Some(user.full_name),
            role: user.role,
            tenant_id: Some(user.tenant_id),
            avatar_url: user.avatar_url,
            preferences: user.preferences,
            is_active: user.is_active,
            created_at: user.created_at,
            last_login: user.last_login,
        }
    }
}

async fn list_users(
    State(state): State<AppState>,
    claims: Claims,
    Query(query): Query<ListUsersQuery>,
) -> Result<Json<ListUsersResponse>> {
    // Use &*state.db directly
    // Only admins can list all users; regular users can only see users in their tenant
    let users = if claims.role == UserRole::Admin {
        list_all_users(&*state.db, &query).await?
    } else {
        list_tenant_users(&*state.db, Some(claims.tenant_uuid()), &query).await?
    };

    let total = count_users(&*state.db, &query, Some(claims.tenant_uuid()), claims.role == UserRole::Admin).await?;

    Ok(Json(ListUsersResponse {
        users: users.into_iter().map(UserResponse::from).collect(),
        total,
        page: query.page,
        page_size: query.page_size,
    }))
}

async fn list_all_users(pool: &PgPool, query: &ListUsersQuery) -> Result<Vec<User>> {
    let offset = query.page * query.page_size;
    
    let mut sql = String::from("SELECT * FROM users WHERE 1=1");
    
    if let Some(ref role) = query.role {
        sql.push_str(&format!(" AND role = '{}'", role));
    }
    
    if let Some(ref tenant_id) = query.tenant_id {
        sql.push_str(&format!(" AND tenant_id = '{}'", tenant_id));
    }
    
    if let Some(ref search) = query.search {
        sql.push_str(&format!(
            " AND (username ILIKE '%{}%' OR email ILIKE '%{}%' OR full_name ILIKE '%{}%')",
            search, search, search
        ));
    }
    
    sql.push_str(&format!(" ORDER BY created_at DESC LIMIT {} OFFSET {}", query.page_size, offset));
    
    let users = sqlx::query_as::<_, User>(&sql)
        .fetch_all(pool)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(users)
}

async fn list_tenant_users(
    pool: &PgPool,
    tenant_id: Option<Uuid>,
    query: &ListUsersQuery,
) -> Result<Vec<User>> {
    let tenant_id = tenant_id.ok_or(AppError::Forbidden)?;
    let offset = query.page * query.page_size;
    
    let users = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3"
    )
    .bind(tenant_id)
    .bind(query.page_size)
    .bind(offset)
    .fetch_all(pool)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(users)
}

async fn count_users(
    pool: &PgPool,
    query: &ListUsersQuery,
    tenant_id: Option<Uuid>,
    is_admin: bool,
) -> Result<i64> {
    let count = if is_admin {
        let mut sql = String::from("SELECT COUNT(*) FROM users WHERE 1=1");
        
        if let Some(ref role) = query.role {
            sql.push_str(&format!(" AND role = '{}'", role));
        }
        
        if let Some(ref tid) = query.tenant_id {
            sql.push_str(&format!(" AND tenant_id = '{}'", tid));
        }
        
        if let Some(ref search) = query.search {
            sql.push_str(&format!(
                " AND (username ILIKE '%{}%' OR email ILIKE '%{}%' OR full_name ILIKE '%{}%')",
                search, search, search
            ));
        }
        
        sqlx::query_scalar(&sql)
            .fetch_one(pool)
            .await
            .map_err(|e| AppError::DatabaseError(e))?
    } else {
        let tid = tenant_id.ok_or(AppError::Forbidden)?;
        sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE tenant_id = $1")
            .bind(tid)
            .fetch_one(pool)
            .await
            .map_err(|e| AppError::DatabaseError(e))?
    };
    
    Ok(count)
}

async fn get_user(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Json<UserResponse>> {
    // Use &*state.db directly
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("User not found".to_string()))?;
    
    // Users can view their own profile, or admin can view any profile, or same tenant
    if user.id != claims.user_id()
        && claims.role != UserRole::Admin
        && user.tenant_id != claims.tenant_uuid()
    {
        return Err(AppError::Forbidden);
    }
    
    Ok(Json(UserResponse::from(user)))
}

#[derive(Debug, Deserialize)]
struct CreateUserRequest {
    email: String,
    username: String,
    password: String,
    full_name: Option<String>,
    role: UserRole,
    tenant_id: Option<Uuid>,
}

async fn create_user(
    State(state): State<AppState>,
    claims: Claims,
    Json(req): Json<CreateUserRequest>,
) -> Result<Json<UserResponse>> {
    // Use &*state.db directly
    // Only admins can create users
    if claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Validate email format
    if !req.email.contains('@') {
        return Err(AppError::ValidationError("Invalid email format".to_string()));
    }
    
    // Validate password strength
    if req.password.len() < 8 {
        return Err(AppError::ValidationError(
            "Password must be at least 8 characters".to_string(),
        ));
    }
    
    // Hash password
    let password_hash = bcrypt::hash(&req.password, bcrypt::DEFAULT_COST)
        .map_err(|e| AppError::InternalError(e.to_string()))?;
    
    // Create user
    let user = sqlx::query_as::<_, User>(
        r#"
        INSERT INTO users (email, username, password_hash, full_name, role, tenant_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        "#,
    )
    .bind(&req.email)
    .bind(&req.username)
    .bind(&password_hash)
    .bind(&req.full_name)
    .bind(&req.role)
    .bind(&req.tenant_id)
    .fetch_one(&*state.db)
    .await
    .map_err(|e| {
        if e.to_string().contains("duplicate key") {
            AppError::ValidationError("Email or username already exists".to_string())
        } else {
            AppError::DatabaseError(e)
        }
    })?;
    
    Ok(Json(UserResponse::from(user)))
}

#[derive(Debug, Deserialize)]
struct UpdateUserRequest {
    email: Option<String>,
    username: Option<String>,
    full_name: Option<String>,
    avatar_url: Option<String>,
    preferences: Option<serde_json::Value>,
    is_active: Option<bool>,
}

async fn update_user(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateUserRequest>,
) -> Result<Json<UserResponse>> {
    // Use &*state.db directly
    // Users can update their own profile, or admin can update any profile
    if id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Fetch existing user
    let mut user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("User not found".to_string()))?;
    
    // Update fields
    if let Some(email) = req.email {
        if !email.contains('@') {
            return Err(AppError::ValidationError("Invalid email format".to_string()));
        }
        user.email = email;
    }
    
    if let Some(username) = req.username {
        user.username = Some(username);
    }
    
    if let Some(full_name) = req.full_name {
        user.full_name = full_name;
    }
    
    if let Some(avatar_url) = req.avatar_url {
        user.avatar_url = Some(avatar_url);
    }
    
    if let Some(preferences) = req.preferences {
        user.preferences = preferences;
    }
    
    // Only admins can deactivate users
    if let Some(is_active) = req.is_active {
        if claims.role != UserRole::Admin {
            return Err(AppError::Forbidden);
        }
        user.is_active = is_active;
    }
    
    user.updated_at = chrono::Utc::now();
    
    // Save to database
    let updated_user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET email = $2, username = $3, full_name = $4, avatar_url = $5,
            preferences = $6, is_active = $7, updated_at = $8
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(user.id)
    .bind(&user.email)
    .bind(&user.username)
    .bind(&user.full_name)
    .bind(&user.avatar_url)
    .bind(&user.preferences)
    .bind(user.is_active)
    .bind(user.updated_at)
    .fetch_one(&*state.db)
    .await
    .map_err(|e| {
        if e.to_string().contains("duplicate key") {
            AppError::ValidationError("Email or username already exists".to_string())
        } else {
            AppError::DatabaseError(e)
        }
    })?;
    
    Ok(Json(UserResponse::from(updated_user)))
}

async fn delete_user(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<StatusCode> {
    // Use &*state.db directly
    // Only admins can delete users
    if claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Cannot delete yourself
    if id == claims.user_id() {
        return Err(AppError::ValidationError(
            "Cannot delete your own account".to_string(),
        ));
    }
    
    // Soft delete (deactivate)
    sqlx::query("UPDATE users SET is_active = false, updated_at = $2 WHERE id = $1")
        .bind(id)
        .bind(chrono::Utc::now())
        .execute(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
struct UpdateRoleRequest {
    role: UserRole,
}

async fn update_user_role(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateRoleRequest>,
) -> Result<Json<UserResponse>> {
    // Use &*state.db directly
    // Only admins can update roles
    if claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Cannot change your own role
    if id == claims.user_id() {
        return Err(AppError::ValidationError(
            "Cannot change your own role".to_string(),
        ));
    }
    
    let user = sqlx::query_as::<_, User>(
        "UPDATE users SET role = $2, updated_at = $3 WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(&req.role)
    .bind(chrono::Utc::now())
    .fetch_optional(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?
    .ok_or(AppError::NotFound("User not found".to_string()))?;
    
    Ok(Json(UserResponse::from(user)))
}

#[derive(Debug, Deserialize)]
struct UploadAvatarRequest {
    avatar_url: String,
}

async fn upload_avatar(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<UploadAvatarRequest>,
) -> Result<Json<UserResponse>> {
    // Use &*state.db directly
    // Users can only upload their own avatar
    if id != claims.user_id() {
        return Err(AppError::Forbidden);
    }
    
    let user = sqlx::query_as::<_, User>(
        "UPDATE users SET avatar_url = $2, updated_at = $3 WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(&req.avatar_url)
    .bind(chrono::Utc::now())
    .fetch_optional(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?
    .ok_or(AppError::NotFound("User not found".to_string()))?;
    
    Ok(Json(UserResponse::from(user)))
}
