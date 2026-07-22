-- 006_create_providers.sql
-- 创建 LLM Provider 管理表

CREATE TABLE IF NOT EXISTS providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('openai', 'anthropic', 'azure', 'ollama', 'custom')),
    api_key TEXT NOT NULL, -- 使用 AES-256-GCM 加密存储
    base_url TEXT,
    models JSONB DEFAULT '[]'::jsonb,
    enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_providers_tenant_id ON providers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_providers_type ON providers(type);
CREATE INDEX IF NOT EXISTS idx_providers_enabled ON providers(enabled);
CREATE INDEX IF NOT EXISTS idx_providers_deleted_at ON providers(deleted_at);

-- 创建更新时间触发器
CREATE OR REPLACE FUNCTION update_providers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_providers_updated_at
    BEFORE UPDATE ON providers
    FOR EACH ROW
    EXECUTE FUNCTION update_providers_updated_at();

-- 注释
COMMENT ON TABLE providers IS 'LLM Provider 配置表';
COMMENT ON COLUMN providers.id IS 'Provider ID';
COMMENT ON COLUMN providers.tenant_id IS '租户 ID';
COMMENT ON COLUMN providers.name IS 'Provider 名称';
COMMENT ON COLUMN providers.type IS 'Provider 类型: openai, anthropic, azure, ollama, custom';
COMMENT ON COLUMN providers.api_key IS 'API Key (使用 AES-256-GCM 加密存储)';
COMMENT ON COLUMN providers.base_url IS 'API Base URL';
COMMENT ON COLUMN providers.models IS '支持的模型列表 (JSONB)';
COMMENT ON COLUMN providers.enabled IS '是否启用';
COMMENT ON COLUMN providers.created_at IS '创建时间';
COMMENT ON COLUMN providers.updated_at IS '更新时间';
COMMENT ON COLUMN providers.deleted_at IS '删除时间 (软删除)';
