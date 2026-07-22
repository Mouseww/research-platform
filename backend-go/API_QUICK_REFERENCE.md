# Conversation API Quick Reference

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/conversations` | 列出对话（分页） |
| POST | `/api/v1/conversations` | 创建对话 |
| GET | `/api/v1/conversations/:id` | 获取对话详情 |
| DELETE | `/api/v1/conversations/:id` | 删除对话 |
| GET | `/api/v1/conversations/:id/messages` | 列出消息（分页） |
| POST | `/api/v1/conversations/:id/messages` | 添加消息 |

## Request Examples

### Create Conversation
```json
POST /api/v1/conversations
{
  "title": "对话标题",
  "agent_id": "agent-id" // optional
}
```

### Add Message
```json
POST /api/v1/conversations/:id/messages
{
  "role": "user|assistant|system",
  "content": "消息内容"
}
```

## Response Format

### List with Pagination
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "page_size": 20,
    "total": 100,
    "total_page": 5
  }
}
```

### Error
```json
{
  "error": "错误描述"
}
```

## Query Parameters

- `page`: 页码 (default: 1)
- `page_size`: 每页数量
  - Conversations: default 20, max 100
  - Messages: default 50, max 200

## Authentication

All endpoints require JWT authentication:
```
Authorization: Bearer YOUR_TO...## Database Tables

### conversations
- id (UUID)
- user_id (UUID)
- agent_id (VARCHAR)
- title (VARCHAR)
- status (VARCHAR)
- metadata (JSONB)
- created_at, updated_at, deleted_at

### messages
- id (UUID)
- conversation_id (UUID)
- role (VARCHAR): user|assistant|system
- content (TEXT)
- metadata (JSONB)
- created_at

## Sorting

- Conversations: DESC by created_at (newest first)
- Messages: ASC by created_at (oldest first)

## Access Control

✅ Users can only access their own conversations
✅ User ID extracted from JWT token
✅ Automatic filtering by user_id
