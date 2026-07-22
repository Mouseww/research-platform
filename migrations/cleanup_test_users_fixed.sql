-- Research Platform 数据库清理脚本 (修正版)
-- 生成时间: 2026-07-21
-- 目的: 清理测试用户，保留管理员账户和系统配置

-- 显示清理前统计
SELECT 'Before cleanup:' as stage, 
       (SELECT COUNT(*) FROM users) as users,
       (SELECT COUNT(*) FROM conversations) as conversations,
       (SELECT COUNT(*) FROM messages) as messages,
       (SELECT COUNT(*) FROM projects) as projects,
       (SELECT COUNT(*) FROM experiments) as experiments,
       (SELECT COUNT(*) FROM files) as files,
       (SELECT COUNT(*) FROM refresh_tokens) as refresh_tokens,
       (SELECT COUNT(*) FROM knowledge_files) as knowledge_files,
       (SELECT COUNT(*) FROM audit_logs) as audit_logs;

BEGIN;

-- 1. 查找要保留的管理员用户ID
CREATE TEMP TABLE keep_users AS
SELECT id FROM users WHERE email IN ('admin@research.local', 'test@research.local');

-- 2. 查找要删除的用户ID
CREATE TEMP TABLE delete_users AS
SELECT id FROM users WHERE id NOT IN (SELECT id FROM keep_users);

-- 3. 删除关联数据 (按依赖顺序)

-- 3.1 删除消息 (依赖conversations)
DELETE FROM messages WHERE conversation_id IN (
    SELECT id FROM conversations WHERE user_id IN (SELECT id FROM delete_users)
);

-- 3.2 删除会话
DELETE FROM conversations WHERE user_id IN (SELECT id FROM delete_users);

-- 3.3 删除知识文件
DELETE FROM knowledge_files WHERE user_id IN (SELECT id FROM delete_users);

-- 3.4 删除刷新令牌
DELETE FROM refresh_tokens WHERE user_id IN (SELECT id FROM delete_users);

-- 3.5 删除项目成员
DELETE FROM project_members WHERE user_id IN (SELECT id FROM delete_users);

-- 3.6 删除实验 (作为创建者)
DELETE FROM experiments WHERE creator_id IN (SELECT id FROM delete_users);

-- 3.7 删除文件 (作为上传者)
DELETE FROM files WHERE uploader_id IN (SELECT id FROM delete_users);

-- 3.8 删除项目 (作为拥有者) - 这会级联删除相关数据
DELETE FROM projects WHERE owner_id IN (SELECT id FROM delete_users);

-- 3.9 删除审计日志 (可选，保留用于审计追踪)
-- DELETE FROM audit_logs WHERE user_id IN (SELECT id FROM delete_users);

-- 4. 删除用户
DELETE FROM users WHERE id IN (SELECT id FROM delete_users);

-- 5. 清理临时表
DROP TABLE delete_users;
DROP TABLE keep_users;

COMMIT;

-- 显示清理后统计
SELECT 'After cleanup:' as stage,
       (SELECT COUNT(*) FROM users) as users,
       (SELECT COUNT(*) FROM conversations) as conversations,
       (SELECT COUNT(*) FROM messages) as messages,
       (SELECT COUNT(*) FROM projects) as projects,
       (SELECT COUNT(*) FROM experiments) as experiments,
       (SELECT COUNT(*) FROM files) as files,
       (SELECT COUNT(*) FROM refresh_tokens) as refresh_tokens,
       (SELECT COUNT(*) FROM knowledge_files) as knowledge_files,
       (SELECT COUNT(*) FROM audit_logs) as audit_logs;

-- 验证清理结果
SELECT 'Remaining users:' as info, email, role, status, created_at 
FROM users ORDER BY email;

SELECT 'Summary:' as info,
       'Users: ' || (SELECT COUNT(*) FROM users) || ', ' ||
       'Agents: ' || (SELECT COUNT(*) FROM agents) || ', ' ||
       'Providers: ' || (SELECT COUNT(*) FROM providers) || ', ' ||
       'Conversations: ' || (SELECT COUNT(*) FROM conversations) as status;
