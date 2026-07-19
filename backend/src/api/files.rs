use axum::{
    extract::{Multipart, Path, Query, State},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    api::AppState,
    error::{AppError, Result},
    models::{Claims, Project, ProjectFile, UserRole},
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_files).post(upload_file))
        .route("/:id", get(get_file).delete(delete_file))
        .route("/:id/download", get(download_file))
        .route("/project/:project_id", get(list_project_files))
}

#[derive(Debug, Deserialize)]
struct ListFilesQuery {
    #[serde(default)]
    page: i32,
    #[serde(default = "default_page_size")]
    page_size: i32,
    project_id: Option<Uuid>,
    file_type: Option<String>,
    search: Option<String>,
}

fn default_page_size() -> i32 {
    50
}

#[derive(Debug, Serialize)]
struct ListFilesResponse {
    files: Vec<FileResponse>,
    total: i64,
    page: i32,
    page_size: i32,
}

#[derive(Debug, Serialize)]
struct FileResponse {
    id: Uuid,
    filename: String,
    file_path: String,
    file_type: String,
    file_size: i64,
    uploaded_by: Uuid,
    project_id: Uuid,
    metadata: serde_json::Value,
    created_at: chrono::DateTime<chrono::Utc>,
}

impl From<ProjectFile> for FileResponse {
    fn from(file: ProjectFile) -> Self {
        Self {
            id: file.id,
            filename: file.name,
            file_path: file.path,
            file_type: file.mime_type,
            file_size: file.size_bytes,
            uploaded_by: file.uploaded_by,
            project_id: file.project_id,
            metadata: file.metadata,
            created_at: file.created_at,
        }
    }
}

async fn list_files(
    State(state): State<AppState>,
    claims: Claims,
    Query(query): Query<ListFilesQuery>,
) -> Result<Json<ListFilesResponse>> {
    let offset = query.page * query.page_size;
    
    let mut sql = String::from(
        "SELECT f.* FROM files f JOIN projects p ON f.project_id = p.id WHERE 1=1"
    );
    
    // Non-admins can only see files in their accessible projects
    if claims.role != UserRole::Admin {
        sql.push_str(&format!(
            " AND (p.owner_id = '{}' OR p.tenant_id = '{}')",
            claims.user_id(), claims.tenant_uuid()
        ));
    }
    
    if let Some(project_id) = query.project_id {
        sql.push_str(&format!(" AND f.project_id = '{}'", project_id));
    }
    
    if let Some(ref file_type) = query.file_type {
        sql.push_str(&format!(" AND f.file_type = '{}'", file_type));
    }
    
    if let Some(ref search) = query.search {
        sql.push_str(&format!(" AND f.filename ILIKE '%{}%'", search));
    }
    
    sql.push_str(&format!(
        " ORDER BY f.created_at DESC LIMIT {} OFFSET {}",
        query.page_size, offset
    ));
    
    let files = sqlx::query_as::<_, ProjectFile>(&sql)
        .fetch_all(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    // Count total
    let mut count_sql = String::from(
        "SELECT COUNT(*) FROM files f JOIN projects p ON f.project_id = p.id WHERE 1=1"
    );
    
    if claims.role != UserRole::Admin {
        count_sql.push_str(&format!(
            " AND (p.owner_id = '{}' OR p.tenant_id = '{}')",
            claims.user_id(), claims.tenant_uuid()
        ));
    }
    
    if let Some(project_id) = query.project_id {
        count_sql.push_str(&format!(" AND f.project_id = '{}'", project_id));
    }
    
    if let Some(ref file_type) = query.file_type {
        count_sql.push_str(&format!(" AND f.file_type = '{}'", file_type));
    }
    
    if let Some(ref search) = query.search {
        count_sql.push_str(&format!(" AND f.filename ILIKE '%{}%'", search));
    }
    
    let total: i64 = sqlx::query_scalar(&count_sql)
        .fetch_one(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ListFilesResponse {
        files: files.into_iter().map(FileResponse::from).collect(),
        total,
        page: query.page,
        page_size: query.page_size,
    }))
}

async fn list_project_files(
    State(state): State<AppState>,
    claims: Claims,
    Path(project_id): Path<Uuid>,
    Query(query): Query<ListFilesQuery>,
) -> Result<Json<ListFilesResponse>> {
    // Check project access
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(project_id)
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
    
    let offset = query.page * query.page_size;
    
    let files = sqlx::query_as::<_, ProjectFile>(
        "SELECT * FROM files WHERE project_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
    )
    .bind(project_id)
    .bind(query.page_size)
    .bind(offset)
    .fetch_all(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM files WHERE project_id = $1")
        .bind(project_id)
        .fetch_one(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(ListFilesResponse {
        files: files.into_iter().map(FileResponse::from).collect(),
        total,
        page: query.page,
        page_size: query.page_size,
    }))
}

async fn get_file(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Json<FileResponse>> {
    let file = sqlx::query_as::<_, ProjectFile>("SELECT * FROM files WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("File not found".to_string()))?;
    
    // Check project access
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(file.project_id)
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
    
    Ok(Json(FileResponse::from(file)))
}

async fn upload_file(
    State(state): State<AppState>,
    claims: Claims,
    mut multipart: Multipart,
) -> Result<Json<FileResponse>> {
    let mut filename: Option<String> = None;
    let mut file_type: Option<String> = None;
    let mut project_id: Option<Uuid> = None;
    let mut file_data: Option<Vec<u8>> = None;
    let mut metadata = serde_json::json!({});
    
    // Parse multipart form data
    while let Some(field) = multipart.next_field().await.map_err(|e| {
        AppError::ValidationError(format!("Failed to read multipart field: {}", e))
    })? {
        let name = field.name().unwrap_or("").to_string();
        
        match name.as_str() {
            "filename" => {
                filename = Some(field.text().await.map_err(|e| {
                    AppError::ValidationError(format!("Failed to read filename: {}", e))
                })?);
            }
            "file_type" => {
                file_type = Some(field.text().await.map_err(|e| {
                    AppError::ValidationError(format!("Failed to read file_type: {}", e))
                })?);
            }
            "project_id" => {
                let text = field.text().await.map_err(|e| {
                    AppError::ValidationError(format!("Failed to read project_id: {}", e))
                })?;
                project_id = Some(Uuid::parse_str(&text).map_err(|_| {
                    AppError::ValidationError("Invalid project_id format".to_string())
                })?);
            }
            "metadata" => {
                let text = field.text().await.map_err(|e| {
                    AppError::ValidationError(format!("Failed to read metadata: {}", e))
                })?;
                metadata = serde_json::from_str(&text).unwrap_or(serde_json::json!({}));
            }
            "file" => {
                file_data = Some(field.bytes().await.map_err(|e| {
                    AppError::ValidationError(format!("Failed to read file data: {}", e))
                })?.to_vec());
            }
            _ => {}
        }
    }
    
    let filename = filename.ok_or(AppError::ValidationError("filename is required".to_string()))?;
    let file_type = file_type.ok_or(AppError::ValidationError("file_type is required".to_string()))?;
    let project_id = project_id.ok_or(AppError::ValidationError("project_id is required".to_string()))?;
    let file_data = file_data.ok_or(AppError::ValidationError("file is required".to_string()))?;
    
    // Check project access
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(project_id)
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
    
    // Validate file size (100MB limit)
    let file_size = file_data.len() as i64;
    if file_size > 100 * 1024 * 1024 {
        return Err(AppError::ValidationError(
            "File size exceeds 100MB limit".to_string(),
        ));
    }
    
    // Generate storage path
    let file_id = Uuid::new_v4();
    let file_path = format!("{}/{}/{}", project.tenant_id, project.id, file_id);
    
    // Save file to NextCloud storage
    let nc_client = crate::nextcloud::NextcloudClient::from_env()
        .map_err(|e| AppError::InternalError(format!("NextCloud client error: {}", e)))?;
    
    // Use admin user for storage operations
    let admin_user = std::env::var("NEXTCLOUD_ADMIN_USER").unwrap_or_else(|_| "admin".to_string());
    nc_client.upload_file(&admin_user, &file_path, &file_data).await
        .map_err(|e| AppError::InternalError(format!("Failed to upload file to storage: {}", e)))?;
    
    let file = sqlx::query_as::<_, ProjectFile>(
        r#"
        INSERT INTO files (filename, file_path, file_type, file_size, uploaded_by, project_id, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
        "#,
    )
    .bind(&filename)
    .bind(&file_path)
    .bind(&file_type)
    .bind(file_size)
    .bind(claims.user_id())
    .bind(project_id)
    .bind(&metadata)
    .fetch_one(&*state.db)
    .await
    .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(Json(FileResponse::from(file)))
}

async fn download_file(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<Vec<u8>> {
    let file = sqlx::query_as::<_, ProjectFile>("SELECT * FROM files WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("File not found".to_string()))?;
    
    // Check project access
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(file.project_id)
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
    
    // Load file from NextCloud storage
    let nc_client = crate::nextcloud::NextcloudClient::from_env()
        .map_err(|e| AppError::InternalError(format!("NextCloud client error: {}", e)))?;
    
    let admin_user = std::env::var("NEXTCLOUD_ADMIN_USER").unwrap_or_else(|_| "admin".to_string());
    let file_data = nc_client.download_file(&admin_user, &file.path).await
        .map_err(|e| AppError::InternalError(format!("Failed to download file from storage: {}", e)))?;
    
    Ok(file_data)
}

async fn delete_file(
    State(state): State<AppState>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> Result<StatusCode> {
    let file = sqlx::query_as::<_, ProjectFile>("SELECT * FROM files WHERE id = $1")
        .bind(id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("File not found".to_string()))?;
    
    // Check project access
    let project = sqlx::query_as::<_, Project>("SELECT * FROM projects WHERE id = $1")
        .bind(file.project_id)
        .fetch_optional(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?
        .ok_or(AppError::NotFound("Project not found".to_string()))?;
    
    // Only owner, uploader, or admin can delete
    if claims.role != UserRole::Admin
        && project.owner_id != claims.user_id()
        && file.uploaded_by != claims.user_id()
    {
        return Err(AppError::Forbidden);
    }
    
    // Delete file from NextCloud storage
    let nc_client = crate::nextcloud::NextcloudClient::from_env()
        .map_err(|e| AppError::InternalError(format!("NextCloud client error: {}", e)))?;
    
    let admin_user = std::env::var("NEXTCLOUD_ADMIN_USER").unwrap_or_else(|_| "admin".to_string());
    nc_client.delete_file(&admin_user, &file.path).await
        .map_err(|e| AppError::InternalError(format!("Failed to delete file from storage: {}", e)))?;
    
    sqlx::query("DELETE FROM files WHERE id = $1")
        .bind(id)
        .execute(&*state.db)
        .await
        .map_err(|e| AppError::DatabaseError(e))?;
    
    Ok(StatusCode::NO_CONTENT)
}
