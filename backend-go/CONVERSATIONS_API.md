# Conversation and Message API 文档

## 概述

对话管理和消息 CRUD API，用于管理用户与 AI Agent 的对话历史。

**基础 URL**: `/api/v1`
**认证方式**: JWT Bearer Token

---

## API 端点

### 1. 获取对话列表

获取当前用户的所有对话，按创建时间倒序排列，支持分页。

**请求**
```
GET /api/v1/conversations?page=1&page_size=20
```

**Query 参数**
- `page` (可选): 页码，默认 1
- `page_size` (可选): 每页数量，默认 20，最大 100

**响应示例**
```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "user_id": "123e4567-e89b-12d3-a456-426614174000",
      "agent_id": "openscience-agent",
      "title": "数据分析对话",
      "status": "active",
      "metadata": {},
      "created_at": "2026-07-20T10:30:00Z",
      "updated_at": "2026-07-20T11:45:00Z",
      "last_message": {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
        "role": "assistant",
        "content": "好的，我已经完成了数据分析",
        "created_at": "2026-07-20T11:45:00Z"
      },
      "message_count": 12
    }
  ],
  "pagination": {
    "page": 1,
    "page_size": 20,
    "total": 45,
    "total_page": 3
  }
}
```

---

### 2. 创建对话

创建一个新的对话。

**请求**
```
POST /api/v1/conversations
```

**请求体**
```json
{
  "title": "数据分析对话",
  "agent_id": "openscience-agent"
}
```

**字段说明**
- `title` (必填): 对话标题
- `agent_id` (可选): Agent ID

**响应示例**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "123e4567-e89b-12d3-a456-426614174000",
  "agent_id": "openscience-agent",
  "title": "数据分析对话",
  "status": "active",
  "metadata": {},
  "created_at": "2026-07-20T10:30:00Z",
  "updated_at": "2026-07-20T10:30:00Z"
}
```

---

### 3. 获取对话详情

获取指定对话的详细信息。

**请求**
```
GET /api/v1/conversations/:id
```

**路径参数**
- `id`: 对话 UUID

**响应示例**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "123e4567-e89b-12d3-a456-426614174000",
  "agent_id": "openscience-agent",
  "title": "数据分析对话",
  "status": "active",
  "metadata": {},
  "message_count": 12,
  "created_at": "2026-07-20T10:30:00Z",
  "updated_at": "2026-07-20T11:45:00Z"
}
```

---

### 4. 删除对话

删除指定的对话（软删除）。

**请求**
```
DELETE /api/v1/conversations/:id
```

**路径参数**
- `id`: 对话 UUID

**响应示例**
```json
{
  "message": "Conversation deleted successfully"
}
```

---

### 5. 获取对话消息列表

获取指定对话的所有消息，按创建时间正序排列，支持分页。

**请求**
```
GET /api/v1/conversations/:id/messages?page=1&page_size=50
```

**路径参数**
- `id`: 对话 UUID

**Query 参数**
- `page` (可选): 页码，默认 1
- `page_size` (可选): 每页数量，默认 50，最大 200

**响应示例**
```json
{
  "data": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
      "role": "user",
      "content": "请帮我分析这个数据集",
      "metadata": {},
      "created_at": "2026-07-20T10:31:00Z"
    },
    {
      "id": "660e8400-e29b-41d4-a716-446655440002",
      "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
      "role": "assistant",
      "content": "好的，我会帮你分析。请上传数据文件。",
      "metadata": {},
      "created_at": "2026-07-20T10:31:30Z"
    }
  ],
  "pagination": {
    "page": 1,
    "page_size": 50,
    "total": 12,
    "total_page": 1
  }
}
```

---

### 6. 添加消息

向指定对话添加一条新消息。

**请求**
```
POST /api/v1/conversations/:id/messages
```

**路径参数**
- `id`: 对话 UUID

**请求体**
```json
{
  "role": "user",
  "content": "请帮我分析这个数据集"
}
```

**字段说明**
- `role` (必填): 消息角色，可选值: `user`, `assistant`, `system`
- `content` (必填): 消息内容

**响应示例**
```json
{
  "id": "660e8400-e29b-41d4-a716-446655440001",
  "conversation_id": "550e8400-e29b-41d4-a716-446655440000",
  "role": "user",
  "content": "请帮我分析这个数据集",
  "metadata": {},
  "created_at": "2026-07-20T10:31:00Z"
}
```

---

## 错误响应

所有错误响应遵循统一格式：

```json
{
  "error": "错误描述信息"
}
```

**常见错误码**
- `400 Bad Request`: 请求参数错误
- `401 Unauthorized`: 未授权或 token 无效
- `404 Not Found`: 资源不存在
- `500 Internal Server Error`: 服务器内部错误

---

## 数据模型

### Conversation（对话）

| 字段 | 类型 | 描述 |
|------|------|------|
| id | UUID | 对话 ID |
| user_id | UUID | 用户 ID |
| agent_id | String | Agent ID（可选） |
| title | String | 对话标题 |
| status | String | 状态（active, archived） |
| metadata | JSONB | 元数据 |
| created_at | Timestamp | 创建时间 |
| updated_at | Timestamp | 更新时间 |
| last_message | Message | 最后一条消息（仅列表接口返回） |
| message_count | Integer | 消息数量 |

### Message（消息）

| 字段 | 类型 | 描述 |
|------|------|------|
| id | UUID | 消息 ID |
| conversation_id | UUID | 对话 ID |
| role | String | 角色（user, assistant, system） |
| content | Text | 消息内容 |
| metadata | JSONB | 元数据 |
| created_at | Timestamp | 创建时间 |

---

## 权限控制

- 用户只能访问和管理自己的对话
- 所有接口都需要 JWT 认证
- 从 JWT token 中提取 user_id 进行权限验证

---

## 使用示例

### cURL 示例

```bash
# 创建对话
curl -X POST http://localhost:8080/api/v1/conversations \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title": "测试对话", "agent_id": "openscience-agent"}'

# 添加消息
curl -X POST http://localhost:8080/api/v1/conversations/{id}/messages \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"role": "user", "content": "你好"}'

# 获取消息列表
curl -X GET http://localhost:8080/api/v1/conversations/{id}/messages \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### JavaScript 示例

```javascript
const API_BASE = 'http://localhost:8080/api/v1';
const TOKEN = 'your_jwt_token';

// 创建对话
async function createConversation(title, agentId) {
  const response = await fetch(`${API_BASE}/conversations`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ title, agent_id: agentId })
  });
  return await response.json();
}

// 添加消息
async function addMessage(conversationId, role, content) {
  const response = await fetch(`${API_BASE}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ role, content })
  });
  return await response.json();
}

// 获取消息列表
async function getMessages(conversationId, page = 1) {
  const response = await fetch(
    `${API_BASE}/conversations/${conversationId}/messages?page=${page}`,
    {
      headers: { 'Authorization': `Bearer ${TOKEN}` }
    }
  );
  return await response.json();
}
```

---

## 数据库迁移

运行以下 SQL 文件创建数据库表：

```bash
psql -U postgres -d research_platform -f migrations/005_create_conversations_and_messages.sql
```

或者连接到数据库后执行：

```sql
\i migrations/005_create_conversations_and_messages.sql
```
