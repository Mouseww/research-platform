use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    api::AppState,
    error::{AppError, Result},
    models::{Claims, Project, ProjectMember, ProjectStatus, UserRole},
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_projects).post(create_project))
        .route("/:id", get(get_project).put(update_project).delete(delete_project))
        .route("/:id/members", get(list_project_members).post(add_project_member))
        .route("/:id/members/:user_id", delete(remove_project_member))
        .route("/:id/archive", post(archive_project))
}

#[derive(Debug, Deserialize)]
struct ListProjectsQuery {
    #[serde(default)]
    page: i32,
    #[serde(default = "default_page_size")]
    page_size: i32,
    status: Option<ProjectStatus>,
    owner_id: Option<Uuid>,
    search: Option<String>,
}

fn default_page_size() -> i32 {
    20
}

#[derive(Debug, Serialize)]
struct ListProjectsResponse {
    projects: Vec<ProjectResponse>,
    total: i64,
    page: i32,
    page_size: i32,
}

#[derive(Debug, Serialize)]
struct ProjectResponse {
    id: Uuid,
    name: String,
    description: Option<String>,
    owner_id: Uuid,
    tenant_id: Option<Uuid>,
    status: ProjectStatus,
    storage_path: String,
    metadata: serde_json::Value,
    created_at: chrono::DateTime<chrono::Utc>,
    updated_at: chrono::DateTime<chrono::Utc>,
}

impl From<Project> for ProjectResponse {
    fn from(project: Project) -> Self {
        Self {
            id: project.id,
            name: project.name,
            description: project.description,
            owner_id: project.owner_id,
            tenant_id: Some(project.tenant_id),
            status: project.status,
            storage_path: project.storage_path,
            metadata: project.metadata,
            created_at: project.created_at,
            updated_at: project.updated_at,
        }
    }
}

async fn list_projects(
    State(state): State<AppState>,
    claims: Claims,
    Query(query): Query<ListProjectsQuery>,
) -> Result<Json<ListProjectsResponse>> {
    let offset = query.page * query.page_size;
    
    // Build query based on user permissions
    let mut sql = String::from("SELECT * FROM projects WHERE 1=1");
    
    // Non-admins can only see their own projects or tenant projects
    if claims.role != UserRole::Admin {
        sql.push_str(&format!(
            " AND (owner_id = '{}' OR tenant_id = '{}')",
            claims.user_id(), claims.tenant_uuid()
        ));
    }
    
    if let Some(status) = &query.status {
        sql.push_str(&format!(" AND status = '{}'", status));
    }
    
    if let Some(owner_id) = query.owner_id {
        sql.push_str(&format!(" AND owner_id = '{}'", owner_id));
    }
    
    if let Some(ref search) = query.search {
        sql.push_str(&format!(
            " AND (name ILIKE '%{}%' OR description ILIKE '%{}%')",
            search, search
        ));
    }
    
    sql.push_str(&format!(
        " ORDER BY created_at DESC LIMIT {} OFFSET {}",
        query.page_size, offset
    ));
    
    let projects = sqlx::query_as::<_, Project>(&sql)
        .fetch_all(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    // Count total
    let mut count_sql = String::from("SELECT COUNT(*) FROM projects WHERE 1=1");
    if claims.role != UserRole::Admin {
        count_sql.push_str(&format!(
            " AND (owner_id = '{}' OR tenant_id = '{}')",
            claims.user_id(), claims.tenant_uuid()
        ));
    }
    
    if let Some(status) = &query.status {
        count_sql.push_str(&format!(" AND status = '{}'", status));
    }
    
    if let Some(owner_id) = query.owner_id {
        count_sql.push_str(&format!(" AND owner_id = '{}'", owner_id));
    }
    
    if let Some(ref search) = query.search {
        count_sql.push_str(&format!(
            " AND (name ILIKE '%{}%' OR description ILIKE '%{}%')",
            search, search
        ));
    }
    
    let total: i64 = sqlx::query_scalar(&count_sql)
        .fetch_one(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ListProjectsResponse {
        projects: projects.into_iter().map(ProjectResponse::from).collect(),
        total,
        page: query.page,
        page_size: query.page_size,
    }))
}

async fn get_project(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Json<ProjectResponse>> {
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    // Check permissions
    if claims.role != UserRole::Admin
        && project.owner_id != claims.user_id()
        && project.tenant_id != claims.tenant_uuid()
    {
        return Err(AppError::Forbidden);
    }
    
    Ok(Json(ProjectResponse::from(project)))
}

#[derive(Debug, Deserialize)]
struct CreateProjectRequest {
    name: String,
    description: Option<String>,
    metadata: Option<serde_json::Value>,
}

async fn create_project(
    State(state): State<AppState>,
    claims: Claims,
    Json(req): Json<CreateProjectRequest>,
) -> Result<Json<ProjectResponse>> {
    // Validate project name
    if req.name.trim().is_empty() {
        return Err(AppError::ValidationError("Project name cannot be empty".to_string()));
    }
    
    if req.name.len() > 255 {
        return Err(AppError::ValidationError(
            "Project name too long (max 255 characters)".to_string(),
        ));
    }
    
    // Generate storage path
    let storage_path = format!("/projects/{}/{}", claims.user_id(), Uuid::new_v4());
    
    let project = sqlx::query_as::<_, Project>(
        r#"
        INSERT INTO projects (name, description, owner_id, tenant_id, storage_path, metadata)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        "#,
    )
    .bind(&req.name)
    .bind(&req.description)
    .bind(claims.user_id())
    .bind(claims.tenant_id)
    .bind(&storage_path)
    .bind(req.metadata.unwrap_or(serde_json::json!({})))
    .fetch_one(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ProjectResponse::from(project)))
}

#[derive(Debug, Deserialize)]
struct UpdateProjectRequest {
    name: Option<String>,
    description: Option<String>,
    status: Option<ProjectStatus>,
    metadata: Option<serde_json::Value>,
}

async fn update_project(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateProjectRequest>,
) -> Result<Json<ProjectResponse>> {
    // Fetch existing project
    let mut project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    // Check permissions - only owner or admin can update
    if project.owner_id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Update fields
    if let Some(name) = req.name {
        if name.trim().is_empty() {
            return Err(AppError::ValidationError("Project name cannot be empty".to_string()));
        }
        project.name = name;
    }
    
    if let Some(description) = req.description {
        project.description = Some(description);
    }
    
    if let Some(status) = req.status {
        project.status = status;
    }
    
    if let Some(metadata) = req.metadata {
        project.metadata = metadata;
    }
    
    project.updated_at = chrono::Utc::now();
    
    let updated_project = sqlx::query_as::<_, Project>(
        r#"
        UPDATE projects
        SET name = $2, description = $3, status = $4, metadata = $5, updated_at = $6
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(project.id)
    .bind(&project.name)
    .bind(&project.description)
    .bind(&project.status)
    .bind(&project.metadata)
    .bind(project.updated_at)
    .fetch_one(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ProjectResponse::from(updated_project)))
}

async fn delete_project(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<StatusCode> {
    // Fetch project
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    // Only owner or admin can delete
    if project.owner_id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Soft delete by setting status to archived
    sqlx::query("UPDATE projects SET status = 'archived', updated_at = $2 WHERE id = $1")
        .bind(id)
        .bind(chrono::Utc::now())
        .execute(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(StatusCode::NO_CONTENT)
}

async fn archive_project(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Json<ProjectResponse>> {
    // Fetch project
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    // Only owner or admin can archive
    if project.owner_id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    let updated_project = sqlx::query_as::<_, Project>(
        "UPDATE projects SET status = 'archived', updated_at = $2 WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(chrono::Utc::now())
    .fetch_one(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ProjectResponse::from(updated_project)))
}

async fn list_project_members(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<ProjectMember>>> {
    // Check if user has access to project
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    if claims.role != UserRole::Admin
        && project.owner_id != claims.user_id()
        && project.tenant_id != claims.tenant_uuid()
    {
        return Err(AppError::Forbidden);
    }
    
    let members = sqlx::query_as::<_, ProjectMember>(
        "SELECT * FROM project_members WHERE project_id = $1 ORDER BY added_at DESC",
    )
    .bind(id)
    .fetch_all(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(members))
}

#[derive(Debug, Deserialize)]
struct AddProjectMemberRequest {
    user_id: Uuid,
    role: String,
}

async fn add_project_member(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<AddProjectMemberRequest>,
) -> Result<Json<ProjectMember>> {
    // Check if user is project owner or admin
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    if project.owner_id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    let member = sqlx::query_as::<_, ProjectMember>(
        r#"
        INSERT INTO project_members (project_id, user_id, role)
        VALUES ($1, $2, $3)
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(req.user_id)
    .bind(&req.role)
    .fetch_one(&*state.db)
    .await
    .map_err(|e| {
        if e.to_string().contains("duplicate key") {
            AppError::ValidationError("User is already a member of this project".to_string())
        } else {
            AppError::DatabaseError(e)
        }
    })?;
    
    Ok(Json(member))
}

async fn remove_project_member(
    State(state): State<AppState>,
    claims: Claims,
    Path((project_id, user_id)): Path<(Uuid, Uuid)>,
) -> Result<StatusCode> {
    // Check if user is project owner or admin
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(project_id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    if project.owner_id != claims.user_id() && claims.role != UserRole::Admin {
        return Err(AppError::Forbidden);
    }
    
    // Cannot remove owner
    if user_id == project.owner_id {
        return Err(AppError::ValidationError(
            "Cannot remove project owner".to_string(),
        ));
    }
    
    sqlx::query("DELETE FROM project_members WHERE project_id = $1 AND user_id = $2")
        .bind(project_id)
        .bind(user_id)
        .execute(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(StatusCode::NO_CONTENT)
}
