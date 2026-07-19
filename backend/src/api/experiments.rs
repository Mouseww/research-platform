use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

use crate::{
    api::AppState,
    error::Result,
    middleware::auth::AuthUser,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_experiments).post(create_experiment))
        .route("/:id", get(get_experiment).put(update_experiment).delete(delete_experiment))
        .route("/:id/runs", get(list_runs).post(create_run))
        .route("/:id/runs/:run_id", get(get_run).put(update_run))
        .route("/:id/metrics", post(log_metrics))
}

// 实验模型
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Experiment {
    pub id: Uuid,
    pub project_id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub hypothesis: Option<String>,
    pub methodology: Option<String>,
    pub status: String,
    pub tags: Vec<String>,
    pub created_by: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

// 实验运行模型
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ExperimentRun {
    pub id: Uuid,
    pub experiment_id: Uuid,
    pub run_number: i32,
    pub parameters: serde_json::Value,
    pub status: String,
    pub start_time: DateTime<Utc>,
    pub end_time: Option<DateTime<Utc>>,
    pub result: Option<serde_json::Value>,
    pub notes: Option<String>,
    pub created_by: Uuid,
}

// 实验指标
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentMetric {
    pub id: Uuid,
    pub run_id: Uuid,
    pub metric_name: String,
    pub metric_value: f64,
    pub unit: Option<String>,
    pub timestamp: DateTime<Utc>,
}

// 创建实验请求
#[derive(Debug, Deserialize)]
pub struct CreateExperimentRequest {
    pub project_id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub hypothesis: Option<String>,
    pub methodology: Option<String>,
    pub tags: Option<Vec<String>>,
}

// 更新实验请求
#[derive(Debug, Deserialize)]
pub struct UpdateExperimentRequest {
    pub name: Option<String>,
    pub description: Option<String>,
    pub hypothesis: Option<String>,
    pub methodology: Option<String>,
    pub status: Option<String>,
    pub tags: Option<Vec<String>>,
}

// 创建运行请求
#[derive(Debug, Deserialize)]
pub struct CreateRunRequest {
    pub parameters: serde_json::Value,
    pub notes: Option<String>,
}

// 更新运行请求
#[derive(Debug, Deserialize)]
pub struct UpdateRunRequest {
    pub status: Option<String>,
    pub result: Option<serde_json::Value>,
    pub notes: Option<String>,
}

// 记录指标请求
#[derive(Debug, Deserialize)]
pub struct LogMetricsRequest {
    pub run_id: Uuid,
    pub metrics: Vec<MetricEntry>,
}

#[derive(Debug, Deserialize)]
pub struct MetricEntry {
    pub name: String,
    pub value: f64,
    pub unit: Option<String>,
}

// 查询参数
#[derive(Debug, Deserialize)]
pub struct ListExperimentsQuery {
    pub project_id: Option<Uuid>,
    pub status: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

// 列出实验
async fn list_experiments(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(query): Query<ListExperimentsQuery>,
) -> Result<Json<Vec<Experiment>>> {
    let limit = query.limit.unwrap_or(50).min(100);
    let offset = query.offset.unwrap_or(0);

    let mut sql = String::from(
        "SELECT e.* FROM experiments e
         INNER JOIN projects p ON e.project_id = p.id
         WHERE p.tenant_id = $1"
    );
    let mut param_count = 1;

    if query.project_id.is_some() {
        param_count += 1;
        sql.push_str(&format!(" AND e.project_id = ${}", param_count));
    }

    if query.status.is_some() {
        param_count += 1;
        sql.push_str(&format!(" AND e.status = ${}", param_count));
    }

    param_count += 1;
    sql.push_str(&format!(" ORDER BY e.created_at DESC LIMIT ${}", param_count));
    param_count += 1;
    sql.push_str(&format!(" OFFSET ${}", param_count));

    let mut query_builder = sqlx::query_as::<_, Experiment>(&sql)
        .bind(auth_user.tenant_id);

    if let Some(project_id) = query.project_id {
        query_builder = query_builder.bind(project_id);
    }

    if let Some(status) = query.status {
        query_builder = query_builder.bind(status);
    }

    let experiments = query_builder
        .bind(limit)
        .bind(offset)
        .fetch_all(&state.db.pool)
        .await?;

    Ok(Json(experiments))
}

// 创建实验
async fn create_experiment(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(req): Json<CreateExperimentRequest>,
) -> Result<(StatusCode, Json<Experiment>)> {
    // 验证项目是否存在且用户有权限
    let _project = sqlx::query(
        "SELECT id FROM projects WHERE id = $1 AND tenant_id = $2"
    )
    .bind(req.project_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    let experiment = sqlx::query_as::<_, Experiment>(
        "INSERT INTO experiments (project_id, name, description, hypothesis, methodology, status, tags, created_by)
         VALUES ($1, $2, $3, $4, $5, 'planning', $6, $7)
         RETURNING *"
    )
    .bind(req.project_id)
    .bind(req.name)
    .bind(req.description)
    .bind(req.hypothesis)
    .bind(req.methodology)
    .bind(req.tags.unwrap_or_default())
    .bind(auth_user.user_id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok((StatusCode::CREATED, Json(experiment)))
}

// 获取单个实验
async fn get_experiment(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<Experiment>> {
    let experiment = sqlx::query_as::<_, Experiment>(
        "SELECT e.* FROM experiments e
         INNER JOIN projects p ON e.project_id = p.id
         WHERE e.id = $1 AND p.tenant_id = $2"
    )
    .bind(id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok(Json(experiment))
}

// 更新实验
async fn update_experiment(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateExperimentRequest>,
) -> Result<Json<Experiment>> {
    // 验证权限
    let _existing = sqlx::query(
        "SELECT e.id FROM experiments e
         INNER JOIN projects p ON e.project_id = p.id
         WHERE e.id = $1 AND p.tenant_id = $2"
    )
    .bind(id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    let mut updates = Vec::new();
    let mut param_count = 1;

    if req.name.is_some() {
        param_count += 1;
        updates.push(format!("name = ${}", param_count));
    }
    if req.description.is_some() {
        param_count += 1;
        updates.push(format!("description = ${}", param_count));
    }
    if req.hypothesis.is_some() {
        param_count += 1;
        updates.push(format!("hypothesis = ${}", param_count));
    }
    if req.methodology.is_some() {
        param_count += 1;
        updates.push(format!("methodology = ${}", param_count));
    }
    if req.status.is_some() {
        param_count += 1;
        updates.push(format!("status = ${}", param_count));
    }
    if req.tags.is_some() {
        param_count += 1;
        updates.push(format!("tags = ${}", param_count));
    }

    if updates.is_empty() {
        return get_experiment(State(state), auth_user, Path(id)).await;
    }

    updates.push("updated_at = NOW()".to_string());

    let sql = format!(
        "UPDATE experiments SET {} WHERE id = $1 RETURNING *",
        updates.join(", ")
    );

    let mut query_builder = sqlx::query_as::<_, Experiment>(&sql).bind(id);

    if let Some(name) = req.name {
        query_builder = query_builder.bind(name);
    }
    if let Some(desc) = req.description {
        query_builder = query_builder.bind(desc);
    }
    if let Some(hyp) = req.hypothesis {
        query_builder = query_builder.bind(hyp);
    }
    if let Some(method) = req.methodology {
        query_builder = query_builder.bind(method);
    }
    if let Some(status) = req.status {
        query_builder = query_builder.bind(status);
    }
    if let Some(tags) = req.tags {
        query_builder = query_builder.bind(tags);
    }

    let experiment = query_builder.fetch_one(&state.db.pool).await?;

    Ok(Json(experiment))
}

// 删除实验
async fn delete_experiment(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode> {
    let result = sqlx::query(
        "DELETE FROM experiments
         WHERE id = $1 AND project_id IN (
             SELECT id FROM projects WHERE tenant_id = $2
         )"
    )
    .bind(id)
    .bind(auth_user.tenant_id)
    .execute(&state.db.pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(crate::error::AppError::NotFound("Experiment not found".to_string()));
    }

    Ok(StatusCode::NO_CONTENT)
}

// 列出运行
async fn list_runs(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(experiment_id): Path<Uuid>,
) -> Result<Json<Vec<ExperimentRun>>> {
    // 验证权限
    let _experiment = sqlx::query(
        "SELECT e.id FROM experiments e
         INNER JOIN projects p ON e.project_id = p.id
         WHERE e.id = $1 AND p.tenant_id = $2"
    )
    .bind(experiment_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    let runs = sqlx::query_as::<_, ExperimentRun>(
        "SELECT * FROM experiment_runs WHERE experiment_id = $1 ORDER BY run_number DESC"
    )
    .bind(experiment_id)
    .fetch_all(&state.db.pool)
    .await?;

    Ok(Json(runs))
}

// 创建运行
async fn create_run(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(experiment_id): Path<Uuid>,
    Json(req): Json<CreateRunRequest>,
) -> Result<(StatusCode, Json<ExperimentRun>)> {
    // 验证权限
    let _experiment = sqlx::query(
        "SELECT e.id FROM experiments e
         INNER JOIN projects p ON e.project_id = p.id
         WHERE e.id = $1 AND p.tenant_id = $2"
    )
    .bind(experiment_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    // 获取下一个运行编号
    let next_run_number: i32 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(run_number), 0) + 1 FROM experiment_runs WHERE experiment_id = $1"
    )
    .bind(experiment_id)
    .fetch_one(&state.db.pool)
    .await?;

    let run = sqlx::query_as::<_, ExperimentRun>(
        "INSERT INTO experiment_runs (experiment_id, run_number, parameters, status, notes, created_by)
         VALUES ($1, $2, $3, 'running', $4, $5)
         RETURNING *"
    )
    .bind(experiment_id)
    .bind(next_run_number)
    .bind(req.parameters)
    .bind(req.notes)
    .bind(auth_user.user_id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok((StatusCode::CREATED, Json(run)))
}

// 获取单个运行
async fn get_run(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((experiment_id, run_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<ExperimentRun>> {
    let run = sqlx::query_as::<_, ExperimentRun>(
        "SELECT er.* FROM experiment_runs er
         INNER JOIN experiments e ON er.experiment_id = e.id
         INNER JOIN projects p ON e.project_id = p.id
         WHERE er.id = $1 AND er.experiment_id = $2 AND p.tenant_id = $3"
    )
    .bind(run_id)
    .bind(experiment_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok(Json(run))
}

// 更新运行
async fn update_run(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((experiment_id, run_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<UpdateRunRequest>,
) -> Result<Json<ExperimentRun>> {
    // 验证权限
    let _run = sqlx::query(
        "SELECT er.id FROM experiment_runs er
         INNER JOIN experiments e ON er.experiment_id = e.id
         INNER JOIN projects p ON e.project_id = p.id
         WHERE er.id = $1 AND er.experiment_id = $2 AND p.tenant_id = $3"
    )
    .bind(run_id)
    .bind(experiment_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    let mut updates = Vec::new();
    let mut param_count = 1;

    if req.status.is_some() {
        param_count += 1;
        updates.push(format!("status = ${}", param_count));
    }
    if req.result.is_some() {
        param_count += 1;
        updates.push(format!("result = ${}", param_count));
    }
    if req.notes.is_some() {
        param_count += 1;
        updates.push(format!("notes = ${}", param_count));
    }

    // 如果状态改为完成，设置结束时间
    if let Some(status) = &req.status {
        if status == "completed" || status == "failed" {
            updates.push("end_time = NOW()".to_string());
        }
    }

    if updates.is_empty() {
        return get_run(State(state), auth_user, Path((experiment_id, run_id))).await;
    }

    let sql = format!(
        "UPDATE experiment_runs SET {} WHERE id = $1 RETURNING *",
        updates.join(", ")
    );

    let mut query_builder = sqlx::query_as::<_, ExperimentRun>(&sql).bind(run_id);

    if let Some(status) = req.status {
        query_builder = query_builder.bind(status);
    }
    if let Some(result) = req.result {
        query_builder = query_builder.bind(result);
    }
    if let Some(notes) = req.notes {
        query_builder = query_builder.bind(notes);
    }

    let run = query_builder.fetch_one(&state.db.pool).await?;

    Ok(Json(run))
}

// 记录指标
async fn log_metrics(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(experiment_id): Path<Uuid>,
    Json(req): Json<LogMetricsRequest>,
) -> Result<StatusCode> {
    // 验证运行是否属于该实验
    let _run = sqlx::query(
        "SELECT er.id FROM experiment_runs er
         INNER JOIN experiments e ON er.experiment_id = e.id
         INNER JOIN projects p ON e.project_id = p.id
         WHERE er.id = $1 AND er.experiment_id = $2 AND p.tenant_id = $3"
    )
    .bind(req.run_id)
    .bind(experiment_id)
    .bind(auth_user.tenant_id)
    .fetch_one(&state.db.pool)
    .await?;

    // 批量插入指标
    for metric in req.metrics {
        sqlx::query(
        "INSERT INTO experiment_metrics (run_id, metric_name, metric_value, unit)
             VALUES ($1, $2, $3, $4)"
    )
    .bind(req.run_id)
    .bind(metric.name)
    .bind(metric.value)
    .bind(metric.unit)
        .execute(&state.db.pool)
        .await?;
    }

    Ok(StatusCode::CREATED)
}
