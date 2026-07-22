# Agent Management API - Quick Reference

## Endpoints

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/api/v1/agents` | 获取 Agent 列表（支持过滤和分页） | ✅ JWT |
| POST | `/api/v1/agents` | 创建新 Agent | ✅ JWT |
| GET | `/api/v1/agents/:id` | 获取单个 Agent | ✅ JWT |
| PUT | `/api/v1/agents/:id` | 更新 Agent | ✅ JWT |
| DELETE | `/api/v1/agents/:id` | 删除 Agent（软删除） | ✅ JWT |

## Quick Examples

### List Agents
```bash
GET /api/v1/agents?page=1&page_size=20&type=biology&search=研究
```

### Create Agent
```json
POST /api/v1/agents
{
  "name": "生物学专家",
  "type": "biology",
  "model": "gpt-4",
  "temperature": 0.7,
  "max_tokens": 2000,
  "system_prompt": "You are a biology expert..."
}
```

### Update Agent
```json
PUT /api/v1/agents/1
{
  "temperature": 0.8,
  "description": "更新的描述"
}
```

### Delete Agent
```bash
DELETE /api/v1/agents/1
```

## Query Parameters (List)

- `page` - 页码（默认 1）
- `page_size` - 每页数量（默认 20，最大 100）
- `status` - 状态过滤（active/archived）
- `type` - 类型过滤
- `search` - 搜索关键词（匹配 name/description）

## Response Format

### Success
```json
{
  "data": {...},
  "pagination": {...}  // 仅列表接口
}
```

### Error
```json
{
  "error": "错误描述"
}
```

## Status Codes

- `200 OK` - 成功
- `201 Created` - 创建成功
- `400 Bad Request` - 请求参数错误
- `401 Unauthorized` - 未授权
- `404 Not Found` - 资源不存在
- `500 Internal Server Error` - 服务器错误

## Features

✅ 完整的 CRUD 操作
✅ JWT 认证保护
✅ Tenant 自动隔离
✅ 软删除（status='archived'）
✅ 分页和搜索
✅ JSONB 字段支持（tools, skills）

## Files

- `internal/models/agent.go` - 数据模型
- `internal/api/agents.go` - API handlers
- `cmd/server/main.go` - 路由注册
- `docs/AGENT_API.md` - 完整文档
