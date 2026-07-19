-- 修复用户表缺失字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 为现有用户添加 username (基于 email)
UPDATE users SET username = split_part(email, '@', 1) WHERE username IS NULL;

-- 修复项目表缺失字段
ALTER TABLE projects ADD COLUMN IF NOT EXISTS storage_path VARCHAR(512);

-- 为现有项目添加 storage_path
UPDATE projects SET storage_path = nextcloud_path WHERE storage_path IS NULL;

-- 创建实验运行表
CREATE TABLE IF NOT EXISTS experiment_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    run_number INTEGER NOT NULL,
    status experiment_status NOT NULL DEFAULT 'draft',
    parameters JSONB NOT NULL DEFAULT '{}',
    results JSONB,
    logs TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(experiment_id, run_number)
);

CREATE INDEX IF NOT EXISTS idx_experiment_runs_experiment ON experiment_runs(experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_runs_status ON experiment_runs(status);

-- 创建实验指标表
CREATE TABLE IF NOT EXISTS experiment_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES experiment_runs(id) ON DELETE CASCADE,
    metric_name VARCHAR(255) NOT NULL,
    metric_value DOUBLE PRECISION NOT NULL,
    step INTEGER,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_experiment_metrics_run ON experiment_metrics(run_id);
CREATE INDEX IF NOT EXISTS idx_experiment_metrics_name ON experiment_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_experiment_metrics_timestamp ON experiment_metrics(timestamp);

-- 修复 agents 表 - 添加缺失字段
ALTER TABLE agents ADD COLUMN IF NOT EXISTS role VARCHAR(100);
ALTER TABLE agents ADD COLUMN IF NOT EXISTS category VARCHAR(100);

-- 为现有 agents 设置默认值
UPDATE agents SET role = 'assistant' WHERE role IS NULL;
UPDATE agents SET category = agent_type::TEXT WHERE category IS NULL;

-- 修复 agent_sessions 表 - 添加缺失字段
ALTER TABLE agent_sessions ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE agent_sessions ADD COLUMN IF NOT EXISTS title VARCHAR(512) NOT NULL DEFAULT '新对话';
ALTER TABLE agent_sessions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE agent_sessions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 为现有会话设置 tenant_id（从 user 表获取）
UPDATE agent_sessions SET tenant_id = (SELECT tenant_id FROM users WHERE users.id = agent_sessions.user_id) WHERE tenant_id IS NULL;
