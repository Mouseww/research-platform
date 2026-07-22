-- 创建 refresh_tokens 表用于 JWT token 刷新机制
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(500) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

-- 创建索引
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_token ON refresh_tokens(token);
CREATE INDEX idx_refresh_tokens_deleted_at ON refresh_tokens(deleted_at);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens(expires_at);

-- 添加注释
COMMENT ON TABLE refresh_tokens IS 'JWT 刷新令牌表，用于实现访问令牌的无缝刷新';
COMMENT ON COLUMN refresh_tokens.user_id IS '关联的用户 ID';
COMMENT ON COLUMN refresh_tokens.token IS '刷新令牌（JWT），唯一索引';
COMMENT ON COLUMN refresh_tokens.expires_at IS '刷新令牌过期时间（7天）';
