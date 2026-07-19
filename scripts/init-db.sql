-- 研究平台核心数据库初始化

-- ============ 租户与组织 ============
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    plan VARCHAR(50) DEFAULT 'free',
    status VARCHAR(50) DEFAULT 'active',
    storage_quota_gb INTEGER DEFAULT 100,
    compute_quota_hours INTEGER DEFAULT 50,
    gpu_quota_hours INTEGER DEFAULT 10,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50), -- university, research_institute, company
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============ 用户系统 ============
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    avatar_url TEXT,
    role_type VARCHAR(50) NOT NULL, -- professor, associate_professor, lecturer, postdoc, phd, master, undergraduate, admin
    research_fields TEXT[], -- 研究领域标签
    research_crops TEXT[], -- 主要研究作物
    password_hash VARCHAR(255),
    nextcloud_user VARCHAR(100),
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_users_tenant_id ON users(tenant_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role_type ON users(role_type);

-- ============ 项目管理 ============
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'active', -- active, archived, locked, deleted
    created_by UUID NOT NULL REFERENCES users(id),
    nextcloud_path TEXT, -- Nextcloud 中的项目目录路径
    storage_used_gb DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb,
    UNIQUE(tenant_id, slug)
);

CREATE INDEX idx_projects_tenant_id ON projects(tenant_id);
CREATE INDEX idx_projects_created_by ON projects(created_by);
CREATE INDEX idx_projects_status ON projects(status);

-- ============ 项目成员 ============
CREATE TABLE IF NOT EXISTS project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL, -- owner, admin, researcher, viewer
    invited_by UUID REFERENCES users(id),
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, user_id)
);

CREATE INDEX idx_project_members_project_id ON project_members(project_id);
CREATE INDEX idx_project_members_user_id ON project_members(user_id);

-- ============ 文件管理 ============
CREATE TABLE IF NOT EXISTS files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES files(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    path TEXT NOT NULL,
    nextcloud_file_id BIGINT,
    nextcloud_path TEXT,
    is_directory BOOLEAN DEFAULT FALSE,
    mime_type VARCHAR(255),
    size_bytes BIGINT DEFAULT 0,
    checksum VARCHAR(64),
    classification VARCHAR(50) DEFAULT 'internal', -- public, internal, confidential, restricted
    file_type VARCHAR(50), -- paper, dataset, code, notebook, figure, model, report
    created_by UUID REFERENCES users(id),
    created_by_agent_session UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    indexed_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_files_tenant_id ON files(tenant_id);
CREATE INDEX idx_files_project_id ON files(project_id);
CREATE INDEX idx_files_parent_id ON files(parent_id);
CREATE INDEX idx_files_path ON files(path);
CREATE INDEX idx_files_file_type ON files(file_type);
CREATE INDEX idx_files_created_by ON files(created_by);

-- ============ 智能体系统 ============
CREATE TABLE IF NOT EXISTS agent_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    description TEXT,
    icon VARCHAR(50),
    color VARCHAR(20),
    category VARCHAR(50), -- literature, experiment, analysis, writing, review
    is_system BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 预置智能体类型
INSERT INTO agent_types (name, display_name, description, icon, color, category) VALUES
('literature_reader', '文献研读助手', '帮助阅读和总结学术论文', 'book', 'green', 'literature'),
('experiment_designer', '实验设计助手', '协助设计实验方案和参数优化', 'flask', 'blue', 'experiment'),
('data_analyst', '数据分析助手', '提供数据分析、可视化和统计服务', 'chart', 'orange', 'analysis'),
('paper_writer', '论文写作助手', '协助撰写学术论文和报告', 'pen', 'purple', 'writing'),
('paper_reviewer', '论文审稿助手', '生成审稿意见和改进建议', 'search', 'red', 'review'),
('algorithm_advisor', '算法推荐助手', '推荐适合的算法和模型', 'cpu', 'cyan', 'analysis'),
('encyclopedia', '百科知识助手', '提供领域知识查询和解答', 'globe', 'yellow', 'knowledge'),
('agri_consultant', '农情咨询助手', '提供农业相关咨询服务', 'leaf', 'green', 'domain'),
('grant_writer', '基金申请助手', '协助撰写基金申请书和标书', 'money', 'gold', 'writing'),
('research_manager', '科研管家', '项目管理和任务调度', 'calendar', 'indigo', 'management');

-- 智能体会话
CREATE TABLE IF NOT EXISTS agent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agent_type_id UUID NOT NULL REFERENCES agent_types(id),
    title VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending', -- pending, running, completed, failed, cancelled
    model_provider VARCHAR(50),
    model_name VARCHAR(100),
    permission_profile VARCHAR(50) DEFAULT 'standard', -- read_only, standard, experimental, full
    workspace_mode VARCHAR(50) DEFAULT 'project', -- project, sandbox
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    token_usage INTEGER DEFAULT 0,
    cost_usd DECIMAL(10,4) DEFAULT 0,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_agent_sessions_tenant_id ON agent_sessions(tenant_id);
CREATE INDEX idx_agent_sessions_project_id ON agent_sessions(project_id);
CREATE INDEX idx_agent_sessions_user_id ON agent_sessions(user_id);
CREATE INDEX idx_agent_sessions_status ON agent_sessions(status);

-- 智能体事件
CREATE TABLE IF NOT EXISTS agent_events (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    event_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_agent_events_session_id ON agent_events(session_id);
CREATE INDEX idx_agent_events_created_at ON agent_events(created_at);

-- ============ 实验管理 ============
CREATE TABLE IF NOT EXISTS experiments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    hypothesis TEXT,
    status VARCHAR(50) DEFAULT 'draft', -- draft, running, completed, failed
    created_by UUID REFERENCES users(id),
    created_by_agent_session UUID REFERENCES agent_sessions(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_experiments_project_id ON experiments(project_id);

-- 实验运行
CREATE TABLE IF NOT EXISTS experiment_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    run_number INTEGER NOT NULL,
    dataset_version VARCHAR(100),
    code_snapshot_path TEXT,
    container_image VARCHAR(255),
    parameters JSONB DEFAULT '{}'::jsonb,
    compute_backend VARCHAR(50), -- local, kubernetes, slurm, modal
    status VARCHAR(50) DEFAULT 'pending',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    metrics JSONB DEFAULT '{}'::jsonb,
    logs_path TEXT,
    artifacts_path TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    UNIQUE(experiment_id, run_number)
);

CREATE INDEX idx_experiment_runs_experiment_id ON experiment_runs(experiment_id);
CREATE INDEX idx_experiment_runs_status ON experiment_runs(status);

-- ============ 文献管理 ============
CREATE TABLE IF NOT EXISTS papers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    authors TEXT[],
    venue VARCHAR(255),
    year INTEGER,
    doi VARCHAR(255),
    arxiv_id VARCHAR(50),
    pubmed_id VARCHAR(50),
    pdf_file_id UUID REFERENCES files(id),
    summary TEXT,
    keywords TEXT[],
    relevance_score DECIMAL(3,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_papers_project_id ON papers(project_id);
CREATE INDEX idx_papers_doi ON papers(doi);

-- ============ 审计日志 ============
CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    actor_type VARCHAR(50) NOT NULL, -- user, agent, system
    actor_id UUID,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id UUID,
    resource_path TEXT,
    ip_address INET,
    user_agent TEXT,
    status VARCHAR(50) DEFAULT 'success',
    error_message TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX idx_audit_logs_actor_id ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- ============ 凭据管理 ============
CREATE TABLE IF NOT EXISTS credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- llm_api_key, database, mcp_server, ssh_key
    encrypted_value TEXT NOT NULL,
    scope VARCHAR(50) DEFAULT 'tenant', -- tenant, project
    scope_id UUID,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_credentials_tenant_id ON credentials(tenant_id);
CREATE INDEX idx_credentials_type ON credentials(type);

-- ============ 使用统计 ============
CREATE TABLE IF NOT EXISTS usage_records (
    id BIGSERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    record_type VARCHAR(50) NOT NULL, -- storage, compute, gpu, llm_tokens
    amount DECIMAL(15,4) NOT NULL,
    unit VARCHAR(20) NOT NULL, -- gb, hours, tokens
    cost_usd DECIMAL(10,4),
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_usage_records_tenant_id ON usage_records(tenant_id);
CREATE INDEX idx_usage_records_recorded_at ON usage_records(recorded_at);
CREATE INDEX idx_usage_records_type ON usage_records(record_type);

-- ============ 系统配置 ============
CREATE TABLE IF NOT EXISTS system_config (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 插入默认配置
INSERT INTO system_config (key, value, description) VALUES
('default_storage_quota_gb', '100', '默认存储配额(GB)'),
('default_compute_quota_hours', '50', '默认计算配额(小时)'),
('default_gpu_quota_hours', '10', '默认GPU配额(小时)'),
('data_retention_days', '90', '数据保留天数'),
('audit_log_retention_days', '365', '审计日志保留天数'),
('max_concurrent_agents', '3', '最大并发Agent数量');

-- ============ 创建视图 ============
CREATE OR REPLACE VIEW project_summary AS
SELECT 
    p.id,
    p.name,
    p.status,
    p.tenant_id,
    t.name as tenant_name,
    p.created_by,
    u.name as created_by_name,
    COUNT(DISTINCT pm.user_id) as member_count,
    COUNT(DISTINCT f.id) FILTER (WHERE f.is_directory = FALSE) as file_count,
    COALESCE(SUM(f.size_bytes), 0) / 1024 / 1024 / 1024 as storage_gb,
    COUNT(DISTINCT e.id) as experiment_count,
    COUNT(DISTINCT ags.id) as agent_session_count,
    p.created_at,
    p.updated_at
FROM projects p
JOIN tenants t ON p.tenant_id = t.id
JOIN users u ON p.created_by = u.id
LEFT JOIN project_members pm ON p.id = pm.project_id
LEFT JOIN files f ON p.id = f.project_id AND f.deleted_at IS NULL
LEFT JOIN experiments e ON p.id = e.project_id
LEFT JOIN agent_sessions ags ON p.id = ags.project_id
WHERE p.status != 'deleted'
GROUP BY p.id, t.name, u.name;

-- ============ 触发器：更新 updated_at ============
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_tenants_updated_at BEFORE UPDATE ON tenants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_files_updated_at BEFORE UPDATE ON files
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_experiments_updated_at BEFORE UPDATE ON experiments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============ 全文搜索 ============
ALTER TABLE papers ADD COLUMN search_vector tsvector;

CREATE INDEX idx_papers_search_vector ON papers USING gin(search_vector);

CREATE OR REPLACE FUNCTION papers_search_trigger()
RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('simple', coalesce(NEW.title,'')), 'A') ||
        setweight(to_tsvector('simple', coalesce(array_to_string(NEW.authors, ' '),'')), 'B') ||
        setweight(to_tsvector('simple', coalesce(NEW.summary,'')), 'C');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER papers_search_update BEFORE INSERT OR UPDATE ON papers
    FOR EACH ROW EXECUTE FUNCTION papers_search_trigger();

-- ============ 完成 ============
COMMENT ON DATABASE research_platform IS 'AI Research Platform Core Database';
