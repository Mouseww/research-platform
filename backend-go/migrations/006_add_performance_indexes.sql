-- 006_add_performance_indexes.sql
-- Performance optimization: Add indexes for frequently queried columns
-- Generated: 2026-07-21

-- ============================================================================
-- COMPOSITE INDEXES (查询模式优化)
-- ============================================================================

-- Users: tenant + status (租户内活跃用户查询)
CREATE INDEX IF NOT EXISTS idx_users_tenant_status ON users(tenant_id, status) WHERE deleted_at IS NULL;

-- Users: tenant + role (租户内按角色查询)
CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users(tenant_id, role) WHERE deleted_at IS NULL;

-- Users: email lookup optimization (登录查询优化)
-- Already has uniqueIndex on email, but add partial index for active users
CREATE INDEX IF NOT EXISTS idx_users_email_active ON users(email) WHERE deleted_at IS NULL AND status = 'active';

-- Projects: tenant + owner (租户内用户项目查询)
CREATE INDEX IF NOT EXISTS idx_projects_tenant_owner ON projects(tenant_id, owner_id) WHERE deleted_at IS NULL;

-- Projects: tenant + status (租户内活跃项目)
CREATE INDEX IF NOT EXISTS idx_projects_tenant_status ON projects(tenant_id, status) WHERE deleted_at IS NULL;

-- Projects: owner + status (用户的活跃项目)
CREATE INDEX IF NOT EXISTS idx_projects_owner_status ON projects(owner_id, status) WHERE deleted_at IS NULL;

-- Project Members: project + role (项目成员角色查询)
CREATE INDEX IF NOT EXISTS idx_project_members_project_role ON project_members(project_id, role) WHERE deleted_at IS NULL;

-- Project Members: user + role (用户在所有项目中的角色)
CREATE INDEX IF NOT EXISTS idx_project_members_user_role ON project_members(user_id, role) WHERE deleted_at IS NULL;

-- Files: project + uploader (项目内文件上传者查询)
CREATE INDEX IF NOT EXISTS idx_files_project_uploader ON files(project_id, uploader_id) WHERE deleted_at IS NULL;

-- Files: project + status (项目内活跃文件)
CREATE INDEX IF NOT EXISTS idx_files_project_status ON files(project_id, status) WHERE deleted_at IS NULL;

-- Files: uploader + created_at (用户上传历史, 按时间排序)
CREATE INDEX IF NOT EXISTS idx_files_uploader_created ON files(uploader_id, created_at DESC) WHERE deleted_at IS NULL;

-- Agent Sessions: project + user (项目内用户会话)
CREATE INDEX IF NOT EXISTS idx_agent_sessions_project_user ON agent_sessions(project_id, user_id) WHERE deleted_at IS NULL;

-- Agent Sessions: user + status (用户的活跃会话)
CREATE INDEX IF NOT EXISTS idx_agent_sessions_user_status ON agent_sessions(user_id, status) WHERE deleted_at IS NULL;

-- Agent Sessions: agent_type + status (按类型查询活跃会话)
CREATE INDEX IF NOT EXISTS idx_agent_sessions_type_status ON agent_sessions(agent_type, status) WHERE deleted_at IS NULL;

-- Experiments: project + status (项目实验状态查询)
CREATE INDEX IF NOT EXISTS idx_experiments_project_status ON experiments(project_id, status) WHERE deleted_at IS NULL;

-- Experiments: creator + status (用户实验状态查询)
CREATE INDEX IF NOT EXISTS idx_experiments_creator_status ON experiments(creator_id, status) WHERE deleted_at IS NULL;

-- Experiments: project + creator (项目内用户实验)
CREATE INDEX IF NOT EXISTS idx_experiments_project_creator ON experiments(project_id, creator_id) WHERE deleted_at IS NULL;

-- Conversations: user + status (用户活跃对话)
CREATE INDEX IF NOT EXISTS idx_conversations_user_status ON conversations(user_id, status) WHERE deleted_at IS NULL;

-- Conversations: agent + status (Agent 活跃对话)
CREATE INDEX IF NOT EXISTS idx_conversations_agent_status ON conversations(agent_id, status) WHERE deleted_at IS NULL AND agent_id IS NOT NULL;

-- Messages: conversation + created_at (对话消息时间序列)
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at) WHERE deleted_at IS NULL;

-- Messages: conversation + role (按角色筛选消息)
CREATE INDEX IF NOT EXISTS idx_messages_conversation_role ON messages(conversation_id, role) WHERE deleted_at IS NULL;

-- Agents: tenant + type (租户内 Agent 类型)
CREATE INDEX IF NOT EXISTS idx_agents_tenant_type ON agents(tenant_id, type) WHERE deleted_at IS NULL;

-- Agents: tenant + status (租户内活跃 Agents)
CREATE INDEX IF NOT EXISTS idx_agents_tenant_status ON agents(tenant_id, status) WHERE deleted_at IS NULL;

-- Providers: tenant + type (租户内 Provider 类型)
CREATE INDEX IF NOT EXISTS idx_providers_tenant_type ON providers(tenant_id, type) WHERE deleted_at IS NULL;

-- Providers: tenant + enabled (租户内可用 Providers)
CREATE INDEX IF NOT EXISTS idx_providers_tenant_enabled ON providers(tenant_id, enabled) WHERE deleted_at IS NULL;

-- ============================================================================
-- TIMESTAMP INDEXES (时间范围查询优化)
-- ============================================================================

-- Users: last login time (用户活跃度分析)
CREATE INDEX IF NOT EXISTS idx_users_last_login ON users(last_login_at DESC NULLS LAST) WHERE deleted_at IS NULL;

-- Projects: created_at (最新项目)
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at DESC) WHERE deleted_at IS NULL;

-- Files: created_at (最新文件)
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files(created_at DESC) WHERE deleted_at IS NULL;

-- Experiments: started_at (运行中实验)
CREATE INDEX IF NOT EXISTS idx_experiments_started_at ON experiments(started_at DESC NULLS LAST) WHERE deleted_at IS NULL;

-- Experiments: completed_at (已完成实验)
CREATE INDEX IF NOT EXISTS idx_experiments_completed_at ON experiments(completed_at DESC NULLS LAST) WHERE deleted_at IS NULL;

-- Conversations: updated_at (最近活跃对话)
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC) WHERE deleted_at IS NULL;

-- Agent Sessions: started_at (会话开始时间)
CREATE INDEX IF NOT EXISTS idx_agent_sessions_started_at ON agent_sessions(started_at DESC) WHERE deleted_at IS NULL;

-- ============================================================================
-- AUDIT LOG INDEXES (审计日志查询优化)
-- ============================================================================

-- Audit Logs: tenant + action + created_at (租户操作审计)
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_action_created ON audit_logs(tenant_id, action, created_at DESC);

-- Audit Logs: user + created_at (用户操作历史)
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON audit_logs(user_id, created_at DESC) WHERE user_id IS NOT NULL;

-- Audit Logs: resource lookup (资源操作历史)
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id, created_at DESC) WHERE resource_id IS NOT NULL;

-- ============================================================================
-- KNOWLEDGE & TOKEN INDEXES (新功能优化)
-- ============================================================================

-- Knowledge Files: user + status (用户知识库文件状态)
CREATE INDEX IF NOT EXISTS idx_knowledge_files_user_status ON knowledge_files(user_id, status) WHERE deleted_at IS NULL;

-- Knowledge Files: created_at (最新上传)
CREATE INDEX IF NOT EXISTS idx_knowledge_files_created_at ON knowledge_files(created_at DESC) WHERE deleted_at IS NULL;

-- Refresh Tokens: user + expires_at (未过期的刷新令牌)
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_expires ON refresh_tokens(user_id, expires_at DESC) WHERE deleted_at IS NULL;

-- Refresh Tokens: expires_at (令牌清理任务)
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at ON refresh_tokens(expires_at) WHERE deleted_at IS NULL;

-- ============================================================================
-- GIN INDEXES (JSONB 字段全文搜索)
-- ============================================================================

-- Projects: tags JSONB search
CREATE INDEX IF NOT EXISTS idx_projects_tags_gin ON projects USING GIN (tags jsonb_path_ops) WHERE deleted_at IS NULL;

-- Projects: metadata JSONB search
CREATE INDEX IF NOT EXISTS idx_projects_metadata_gin ON projects USING GIN (metadata jsonb_path_ops) WHERE deleted_at IS NULL;

-- Agents: tools JSONB search
CREATE INDEX IF NOT EXISTS idx_agents_tools_gin ON agents USING GIN (tools jsonb_path_ops) WHERE deleted_at IS NULL;

-- Agents: skills JSONB search
CREATE INDEX IF NOT EXISTS idx_agents_skills_gin ON agents USING GIN (skills jsonb_path_ops) WHERE deleted_at IS NULL;

-- Experiments: parameters JSONB search
CREATE INDEX IF NOT EXISTS idx_experiments_parameters_gin ON experiments USING GIN (parameters jsonb_path_ops) WHERE deleted_at IS NULL;

-- Experiments: results JSONB search
CREATE INDEX IF NOT EXISTS idx_experiments_results_gin ON experiments USING GIN (results jsonb_path_ops) WHERE deleted_at IS NULL;

-- ============================================================================
-- TEXT SEARCH INDEXES (全文搜索优化)
-- ============================================================================

-- Projects: name + description full-text search
CREATE INDEX IF NOT EXISTS idx_projects_name_trgm ON projects USING GIN (name gin_trgm_ops) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_projects_description_trgm ON projects USING GIN (description gin_trgm_ops) WHERE deleted_at IS NULL;

-- Experiments: name full-text search
CREATE INDEX IF NOT EXISTS idx_experiments_name_trgm ON experiments USING GIN (name gin_trgm_ops) WHERE deleted_at IS NULL;

-- Files: name full-text search
CREATE INDEX IF NOT EXISTS idx_files_name_trgm ON files USING GIN (name gin_trgm_ops) WHERE deleted_at IS NULL;

-- Users: full_name full-text search
CREATE INDEX IF NOT EXISTS idx_users_fullname_trgm ON users USING GIN (full_name gin_trgm_ops) WHERE deleted_at IS NULL;

-- Agents: name full-text search
CREATE INDEX IF NOT EXISTS idx_agents_name_trgm ON agents USING GIN (name gin_trgm_ops) WHERE deleted_at IS NULL;

-- ============================================================================
-- STATISTICS (查询优化器统计信息更新)
-- ============================================================================

-- Update table statistics for query planner
ANALYZE users;
ANALYZE tenants;
ANALYZE projects;
ANALYZE project_members;
ANALYZE files;
ANALYZE agent_sessions;
ANALYZE experiments;
ANALYZE conversations;
ANALYZE messages;
ANALYZE agents;
ANALYZE providers;
ANALYZE audit_logs;
ANALYZE knowledge_files;
ANALYZE refresh_tokens;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON INDEX idx_users_tenant_status IS 'Composite index for tenant active users query';
COMMENT ON INDEX idx_projects_tenant_owner IS 'Composite index for user projects within tenant';
COMMENT ON INDEX idx_messages_conversation_created IS 'Time-series index for conversation messages';
COMMENT ON INDEX idx_audit_logs_tenant_action_created IS 'Audit log query by tenant and action type';
COMMENT ON INDEX idx_projects_tags_gin IS 'GIN index for JSONB tags full-text search';
COMMENT ON INDEX idx_projects_name_trgm IS 'Trigram index for project name fuzzy search';
