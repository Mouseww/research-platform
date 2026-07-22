# Deployment Checklist - Conversation API

## 前置条件
- [x] Go 环境已安装
- [x] PostgreSQL 数据库已运行
- [x] 现有的 users 表已存在（conversations 表依赖 users 表）

## 部署步骤

### 1. 数据库迁移
```bash
# 连接到数据库
psql -U postgres -d research_platform

# 执行迁移
\i /root/research-platform/backend-go/migrations/005_create_conversations_and_messages.sql

# 验证表已创建
\dt conversations
\dt messages

# 查看表结构
\d conversations
\d messages
```

### 2. 代码验证
```bash
cd /root/research-platform/backend-go

# 验证 models 编译
cd internal/models && go build .
cd ../..

# 验证 API handler
go vet internal/api/conversations.go
```

### 3. 编译项目
```bash
cd /root/research-platform/backend-go

# 清理旧的编译产物
rm -f server

# 编译（注意：项目有预存的编译错误，需要先修复）
go build -o server cmd/server/main.go
```

### 4. 运行服务器
```bash
# 设置环境变量
export DATABASE_URL="postgres://user:password@localhost:5432/research_platform?sslmode=disable"
export JWT_SECRET="your-secret-key"
export SERVER_PORT="8080"

# 启动服务器
./server
```

### 5. 测试 API
```bash
# 1. 先登录获取 token
TOKEN=$(curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"password"}' \
  | jq -r '.token')

# 2. 测试创建对话
curl -X POST http://localhost:8080/api/v1/conversations \
  -H "Authorization: Bearer *** \
  -H "Content-Type: application/json" \
  -d '{"title":"测试对话"}' | jq '.'

# 3. 测试获取对话列表
curl -X GET http://localhost:8080/api/v1/conversations \
  -H "Authorization: Bearer *** | jq '.'

# 4. 使用完整测试脚本
chmod +x test_conversations_api.sh
# 编辑脚本中的 TOKEN 变量
./test_conversations_api.sh
```

## 验证清单

### 数据库验证
- [ ] conversations 表已创建
- [ ] messages 表已创建
- [ ] 索引已创建
- [ ] 外键约束正常工作

### API 验证
- [ ] GET /api/v1/conversations - 列出对话
- [ ] POST /api/v1/conversations - 创建对话
- [ ] GET /api/v1/conversations/:id - 获取对话详情
- [ ] DELETE /api/v1/conversations/:id - 删除对话
- [ ] GET /api/v1/conversations/:id/messages - 列出消息
- [ ] POST /api/v1/conversations/:id/messages - 添加消息

### 功能验证
- [ ] 分页功能正常
- [ ] 对话列表显示最后一条消息
- [ ] 对话列表显示消息计数
- [ ] 消息按时间正序排列
- [ ] 对话按时间倒序排列
- [ ] 用户只能访问自己的对话
- [ ] JWT 认证正常工作
- [ ] 错误处理正确

## 故障排除

### 编译错误
如果遇到 AgentHandler 重复声明错误：
```bash
# 检查是否有重复的文件
ls -la internal/api/agent*.go

# 可能需要删除或重命名重复的文件
```

### 数据库连接错误
```bash
# 检查数据库是否运行
psql -U postgres -d research_platform -c "SELECT 1"

# 检查环境变量
echo $DATABASE_URL
```

### JWT 认证失败
```bash
# 确保 JWT_SECRET 环境变量已设置
echo $JWT_SECRET

# 检查 token 是否有效
# token 应该以 "Bearer " 开头
```

## 性能优化建议

### 数据库索引
已创建的索引：
- conversations(user_id)
- conversations(created_at DESC)
- messages(conversation_id)
- messages(created_at ASC)

### 查询优化
- 对话列表查询使用了 Offset/Limit 分页
- 避免了 N+1 查询问题（单独查询最后一条消息）
- 可以考虑使用缓存优化频繁访问的对话列表

### 监控建议
- 监控对话创建频率
- 监控消息创建频率
- 监控响应时间
- 设置慢查询日志

## 后续改进建议

1. **缓存策略**
   - Redis 缓存热门对话
   - 缓存用户最近的对话列表

2. **全文搜索**
   - 添加消息内容的全文搜索
   - 使用 PostgreSQL 的 tsvector 类型

3. **实时通信**
   - WebSocket 支持实时消息推送
   - Server-Sent Events (SSE) 支持

4. **归档功能**
   - 对话归档状态
   - 自动归档旧对话

5. **导出功能**
   - 导出对话为 JSON/PDF
   - 导出对话历史

## 完成时间
- 创建时间: 2026-07-20
- 预计部署时间: < 30 分钟（数据库迁移 + 编译 + 测试）

## 支持文档
- `CONVERSATIONS_API.md` - 完整 API 文档
- `API_QUICK_REFERENCE.md` - 快速参考
- `IMPLEMENTATION_SUMMARY.md` - 实现总结
- `test_conversations_api.sh` - 测试脚本
