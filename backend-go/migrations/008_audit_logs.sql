-- 审计日志表
-- 记录所有 API 请求用于安全审计和合规

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID,
    action VARCHAR(100) NOT NULL, -- HTTP 方法 (GET, POST, PUT, DELETE, etc.)
    resource VARCHAR(255) NOT NULL, -- API 路径
    method VARCHAR(10) NOT NULL, -- HTTP 方法
    status_code INTEGER NOT NULL,
    request_id VARCHAR(100),
    client_ip VARCHAR(50),
    user_agent TEXT,
    duration_ms BIGINT NOT NULL, -- 请求耗时（毫秒）
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- 外键约束（软约束，允许用户被删除后保留审计记录）
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_audit_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

-- 索引优化
CREATE INDEX IF NOT EXISTS idx_audit_tenant_action_time 
    ON audit_logs(tenant_id, action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_user_time 
    ON audit_logs(user_id, created_at DESC) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_request_id 
    ON audit_logs(request_id) WHERE request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_status_time 
    ON audit_logs(status_code, created_at DESC);

-- 分区表（可选，用于大规模审计日志）
-- 按月分区，自动归档旧日志
-- CREATE TABLE audit_logs_2026_07 PARTITION OF audit_logs
--     FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');

-- 自动清理策略（保留 90 天）
-- CREATE OR REPLACE FUNCTION cleanup_old_audit_logs()
-- RETURNS void AS $$
-- BEGIN
--     DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '90 days';
-- END;
-- $$ LANGUAGE plpgsql;

COMMENT ON TABLE audit_logs IS '审计日志表 - 记录所有 API 请求用于安全审计和合规';
COMMENT ON COLUMN audit_logs.tenant_id IS '租户 ID（必填）';
COMMENT ON COLUMN audit_logs.user_id IS '用户 ID（认证请求才有）';
COMMENT ON COLUMN audit_logs.action IS 'HTTP 方法 (GET, POST, PUT, DELETE, PATCH)';
COMMENT ON COLUMN audit_logs.resource IS 'API 路径 (/api/v1/users, /api/v1/agents)';
COMMENT ON COLUMN audit_logs.duration_ms IS '请求耗时（毫秒）';
COMMENT ON COLUMN audit_logs.error_message IS '错误信息（如果请求失败）';
