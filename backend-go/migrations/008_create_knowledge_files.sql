-- 008_create_knowledge_files.sql
-- 知识库文件表（用于 onboarding 时用户上传的知识库文档）

CREATE TABLE IF NOT EXISTS knowledge_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    status VARCHAR(50) DEFAULT 'uploaded',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_knowledge_files_user_id ON knowledge_files(user_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_files_file_id ON knowledge_files(file_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_files_deleted_at ON knowledge_files(deleted_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_files_status ON knowledge_files(status);

-- 注释
COMMENT ON TABLE knowledge_files IS '知识库文件表 - 用户 onboarding 时上传的知识库文档';
COMMENT ON COLUMN knowledge_files.status IS '文件状态: uploaded(已上传), processing(处理中), indexed(已索引), failed(失败)';
