-- Migration 002: Add providers and agents tables
-- Created: 2026-07-20

-- 1. providers 表
CREATE TABLE IF NOT EXISTS providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('openai', 'anthropic', 'azure', 'local', 'custom')),
    api_key TEXT NOT NULL,
    base_url TEXT,
    models JSONB DEFAULT '[]'::jsonb,
    enabled BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_providers_tenant_id ON providers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_providers_enabled ON providers(enabled);
CREATE INDEX IF NOT EXISTS idx_providers_type ON providers(type);

-- 2. agents 表
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('research', 'biology', 'ml', 'physics', 'general')),
    description TEXT,
    icon VARCHAR(10) DEFAULT '🤖',
    model VARCHAR(100) DEFAULT 'claude-3-sonnet-20240229',
    temperature DECIMAL(3,2) DEFAULT 0.7 CHECK (temperature >= 0 AND temperature <= 2),
    max_tokens INTEGER DEFAULT 4096 CHECK (max_tokens > 0),
    system_prompt TEXT,
    tools JSONB DEFAULT '[]'::jsonb,
    skills JSONB DEFAULT '[]'::jsonb,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_agents_tenant_id ON agents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);
CREATE INDEX IF NOT EXISTS idx_agents_type ON agents(type);
CREATE INDEX IF NOT EXISTS idx_agents_created_at ON agents(created_at DESC);

-- 3. 为现有表添加索引优化
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_created_at ON conversations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_messages_role ON messages(role);

-- 4. 添加 agent_id 到 conversations 表
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES agents(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_conversations_agent_id ON conversations(agent_id);

-- 5. 插入默认 Agent
INSERT INTO agents (tenant_id, name, type, description, icon, model, system_prompt, tools, skills, status)
SELECT 
    t.id,
    '通用研究助手',
    'research',
    '全能型科研助手，适合文献调研、实验设计、数据分析',
    '🔬',
    'claude-3-sonnet-20240229',
    '你是一个专业的科研助手，可以帮助研究人员进行文献检索、实验设计、数据分析和论文撰写。',
    '["web_search", "arxiv", "pubmed", "code_exec"]'::jsonb,
    '["arxiv", "pubmed", "protein-analysis", "data-visualization"]'::jsonb,
    'active'
FROM tenants t
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE name = '通用研究助手' AND tenant_id = t.id);

INSERT INTO agents (tenant_id, name, type, description, icon, model, system_prompt, tools, skills, status)
SELECT 
    t.id,
    '生物学专家',
    'biology',
    '专注分子生物学、细胞生物学、蛋白质研究',
    '🧬',
    'claude-3-sonnet-20240229',
    '你是一个生物学专家，擅长分子生物学、细胞生物学、基因编辑和蛋白质研究。',
    '["web_search", "pubmed", "uniprot", "pdb"]'::jsonb,
    '["pubmed", "uniprot", "protein-structure", "gene-expression"]'::jsonb,
    'active'
FROM tenants t
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE name = '生物学专家' AND tenant_id = t.id);

INSERT INTO agents (tenant_id, name, type, description, icon, model, system_prompt, tools, skills, status)
SELECT 
    t.id,
    '机器学习工程师',
    'ml',
    '模型训练、评估、部署，支持 DeepSpeed, PEFT, TRL',
    '🤖',
    'claude-3-sonnet-20240229',
    '你是一个机器学习工程师，擅长模型训练、超参数调优、模型部署和MLOps。',
    '["code_exec", "terminal", "file_ops"]'::jsonb,
    '["pytorch", "huggingface", "model-training", "hyperparameter-tuning"]'::jsonb,
    'active'
FROM tenants t
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE name = '机器学习工程师' AND tenant_id = t.id);

INSERT INTO agents (tenant_id, name, type, description, icon, model, system_prompt, tools, skills, status)
SELECT 
    t.id,
    '物理学研究员',
    'physics',
    '量子物理、凝聚态物理、计算物理',
    '⚛️',
    'claude-3-sonnet-20240229',
    '你是一个物理学研究员，擅长量子力学、凝聚态物理和计算物理模拟。',
    '["web_search", "arxiv", "code_exec"]'::jsonb,
    '["arxiv", "quantum-simulation", "molecular-dynamics"]'::jsonb,
    'active'
FROM tenants t
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE name = '物理学研究员' AND tenant_id = t.id);

-- 6. 触发器：自动更新 updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_providers_updated_at BEFORE UPDATE ON providers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_agents_updated_at BEFORE UPDATE ON agents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 7. 注释
COMMENT ON TABLE providers IS 'LLM Provider 配置表';
COMMENT ON TABLE agents IS '智能体配置表';
COMMENT ON COLUMN providers.api_key IS 'API密钥（应加密存储）';
COMMENT ON COLUMN providers.models IS 'JSON数组，支持的模型列表';
COMMENT ON COLUMN agents.tools IS 'JSON数组，可用工具列表';
COMMENT ON COLUMN agents.skills IS 'JSON数组，可用技能列表';
