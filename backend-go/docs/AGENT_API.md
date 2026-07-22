# Agent Management API Documentation

## Overview

完整的 Agent 管理 CRUD API，支持创建、查询、更新和删除（软删除）AI Agent 配置。

所有操作都需要 JWT 认证，并自动实现 tenant 隔离。

## Base URL

```
/api/v1/agents
```

## Authentication

所有接口都需要在请求头中包含 JWT token:

```
Authorization: Bearer <token>
```

## Endpoints

### 1. List Agents (获取 Agent 列表)

**GET** `/api/v1/agents`

获取当前租户下的所有 Agent，支持过滤、搜索和分页。

#### Query Parameters

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| page | int | 否 | 1 | 页码 |
| page_size | int | 否 | 20 | 每页数量 (最大 100) |
| status | string | 否 | - | 状态过滤 (active/archived)，不传则排除 archived |
| type | string | 否 | - | Agent 类型过滤 |
| search | string | 否 | - | 搜索关键词 (匹配 name 和 description) |

#### Response

```json
{
  "data": [
    {
      "id": 1,
      "tenant_id": 1,
      "name": "通用研究助手",
      "type": "general",
      "description": "全能型AI研究助手",
      "icon": "/icons/research.svg",
      "model": "gpt-4",
      "temperature": 0.7,
      "max_tokens": 2000,
      "system_prompt": "You are a helpful research assistant...",
      "tools": {},
      "skills": {},
      "status": "active",
      "created_at": "2024-01-20T10:00:00Z",
      "updated_at": "2024-01-20T10:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "page_size": 20,
    "total": 5,
    "total_pages": 1
  }
}
```

#### Status Codes

- `200 OK` - 成功
- `401 Unauthorized` - 未授权
- `500 Internal Server Error` - 服务器错误

---

### 2. Create Agent (创建 Agent)

**POST** `/api/v1/agents`

创建一个新的 Agent。

#### Request Body

```json
{
  "name": "生物学专家",
  "type": "biology",
  "description": "专注于生物医学研究",
  "icon": "/icons/biology.svg",
  "model": "gpt-4",
  "temperature": 0.7,
  "max_tokens": 2000,
  "system_prompt": "You are a biology expert...",
  "tools": {
    "web_search": true,
    "code_execution": true
  },
  "skills": {
    "uniprot": true,
    "pdb": true
  }
}
```

#### Required Fields

- `name` (string) - Agent 名称
- `type` (string) - Agent 类型
- `model` (string) - 模型名称

#### Optional Fields

- `description` (string) - 描述
- `icon` (string) - 图标 URL
- `temperature` (float) - 温度参数，默认 0.7
- `max_tokens` (int) - 最大 token 数，默认 2000
- `system_prompt` (string) - 系统提示词
- `tools` (object) - 工具配置 (JSONB)
- `skills` (object) - 技能配置 (JSONB)

#### Response

```json
{
  "data": {
    "id": 2,
    "tenant_id": 1,
    "name": "生物学专家",
    "type": "biology",
    "description": "专注于生物医学研究",
    "icon": "/icons/biology.svg",
    "model": "gpt-4",
    "temperature": 0.7,
    "max_tokens": 2000,
    "system_prompt": "You are a biology expert...",
    "tools": {
      "web_search": true,
      "code_execution": true
    },
    "skills": {
      "uniprot": true,
      "pdb": true
    },
    "status": "active",
    "created_at": "2024-01-20T11:00:00Z",
    "updated_at": "2024-01-20T11:00:00Z"
  }
}
```

#### Status Codes

- `201 Created` - 创建成功
- `400 Bad Request` - 请求参数错误
- `401 Unauthorized` - 未授权
- `500 Internal Server Error` - 服务器错误

---

### 3. Get Agent (获取单个 Agent)

**GET** `/api/v1/agents/:id`

获取指定 ID 的 Agent 详情。

#### Path Parameters

| 参数 | 类型 | 说明 |
|------|------|------|
| id | int | Agent ID |

#### Response

```json
{
  "data": {
    "id": 1,
    "tenant_id": 1,
    "name": "通用研究助手",
    "type": "general",
    "description": "全能型AI研究助手",
    "icon": "/icons/research.svg",
    "model": "gpt-4",
    "temperature": 0.7,
    "max_tokens": 2000,
    "system_prompt": "You are a helpful research assistant...",
    "tools": {},
    "skills": {},
    "status": "active",
    "created_at": "2024-01-20T10:00:00Z",
    "updated_at": "2024-01-20T10:00:00Z"
  }
}
```

#### Status Codes

- `200 OK` - 成功
- `400 Bad Request` - 无效的 Agent ID
- `401 Unauthorized` - 未授权
- `404 Not Found` - Agent 不存在或不属于当前租户
- `500 Internal Server Error` - 服务器错误

---

### 4. Update Agent (更新 Agent)

**PUT** `/api/v1/agents/:id`

更新指定 ID 的 Agent。只更新传入的字段。

#### Path Parameters

| 参数 | 类型 | 说明 |
|------|------|------|
| id | int | Agent ID |

#### Request Body

```json
{
  "name": "更新后的名称",
  "description": "更新后的描述",
  "temperature": 0.8,
  "system_prompt": "Updated system prompt...",
  "tools": {
    "web_search": true,
    "code_execution": false
  }
}
```

#### Updatable Fields

所有字段都是可选的，只传入需要更新的字段：

- `name` (string)
- `type` (string)
- `description` (string)
- `icon` (string)
- `model` (string)
- `temperature` (float)
- `max_tokens` (int)
- `system_prompt` (string)
- `tools` (object)
- `skills` (object)
- `status` (string) - active/archived

#### Response

```json
{
  "data": {
    "id": 1,
    "tenant_id": 1,
    "name": "更新后的名称",
    "type": "general",
    "description": "更新后的描述",
    "icon": "/icons/research.svg",
    "model": "gpt-4",
    "temperature": 0.8,
    "max_tokens": 2000,
    "system_prompt": "Updated system prompt...",
    "tools": {
      "web_search": true,
      "code_execution": false
    },
    "skills": {},
    "status": "active",
    "created_at": "2024-01-20T10:00:00Z",
    "updated_at": "2024-01-20T12:00:00Z"
  }
}
```

#### Status Codes

- `200 OK` - 更新成功
- `400 Bad Request` - 请求参数错误或没有字段需要更新
- `401 Unauthorized` - 未授权
- `404 Not Found` - Agent 不存在或不属于当前租户
- `500 Internal Server Error` - 服务器错误

---

### 5. Delete Agent (删除 Agent - 软删除)

**DELETE** `/api/v1/agents/:id`

删除指定 ID 的 Agent。这是软删除操作，只是将 status 设置为 'archived'，数据不会真正删除。

#### Path Parameters

| 参数 | 类型 | 说明 |
|------|------|------|
| id | int | Agent ID |

#### Response

```json
{
  "message": "Agent deleted successfully"
}
```

#### Status Codes

- `200 OK` - 删除成功
- `400 Bad Request` - 无效的 Agent ID
- `401 Unauthorized` - 未授权
- `404 Not Found` - Agent 不存在或不属于当前租户
- `500 Internal Server Error` - 服务器错误

---

## Data Models

### Agent Model

```go
type Agent struct {
    ID           uint           // Agent ID
    TenantID     uint           // 租户 ID (自动从 JWT 获取)
    Name         string         // Agent 名称
    Type         string         // Agent 类型
    Description  string         // 描述
    Icon         string         // 图标 URL
    Model        string         // 模型名称
    Temperature  float64        // 温度参数 (默认 0.7)
    MaxTokens    int            // 最大 token 数 (默认 2000)
    SystemPrompt string         // 系统提示词
    Tools        JSONB          // 工具配置 (JSON)
    Skills       JSONB          // 技能配置 (JSON)
    Status       string         // 状态: active, archived
    CreatedAt    time.Time      // 创建时间
    UpdatedAt    time.Time      // 更新时间
}
```

### JSONB Fields

`tools` 和 `skills` 字段是 JSONB 类型，可以存储任意 JSON 对象，例如：

```json
{
  "tools": {
    "web_search": true,
    "code_execution": true,
    "data_analysis": false
  },
  "skills": {
    "uniprot": true,
    "pdb": true,
    "arxiv": false
  }
}
```

---

## Security Features

### 1. JWT Authentication

所有接口都需要有效的 JWT token。

### 2. Tenant Isolation

- 所有操作自动按 `tenant_id` 隔离
- 用户只能访问自己租户下的 Agent
- `tenant_id` 从 JWT token 中自动提取

### 3. Soft Delete

删除操作不会真正删除数据，只是将 `status` 设置为 `archived`，可以通过以下方式查询：

```
GET /api/v1/agents?status=archived
```

---

## Usage Examples

### Using cURL

#### Create Agent

```bash
curl -X POST http://localhost:8000/api/v1/agents \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "生物学专家",
    "type": "biology",
    "model": "gpt-4",
    "description": "专注于生物医学研究"
  }'
```

#### List Agents

```bash
curl -X GET "http://localhost:8000/api/v1/agents?page=1&page_size=10&type=biology" \
  -H "Authorization: Bearer <token>"
```

#### Update Agent

```bash
curl -X PUT http://localhost:8000/api/v1/agents/1 \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "temperature": 0.8,
    "system_prompt": "Updated prompt"
  }'
```

#### Delete Agent

```bash
curl -X DELETE http://localhost:8000/api/v1/agents/1 \
  -H "Authorization: Bearer <token>"
```

---

## Error Handling

所有错误响应的格式：

```json
{
  "error": "错误描述信息"
}
```

常见错误：

- `Unauthorized` - JWT token 无效或缺失
- `Invalid agent ID` - Agent ID 格式错误
- `Agent not found` - Agent 不存在或不属于当前租户
- `Failed to create agent` - 创建失败（数据库错误）
- `No fields to update` - 更新请求没有提供任何字段

---

## Implementation Details

### Files Created/Modified

1. **internal/models/agent.go** - Agent 数据模型和请求/响应结构
2. **internal/api/agents.go** - Agent CRUD API handlers
3. **cmd/server/main.go** - 注册 Agent 路由（带 JWT 中间件）

### Database Schema

Agent 表已存在，包含以下字段：

```sql
CREATE TABLE agents (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    description TEXT,
    icon VARCHAR(255),
    model VARCHAR(100) NOT NULL,
    temperature NUMERIC DEFAULT 0.7,
    max_tokens INTEGER DEFAULT 2000,
    system_prompt TEXT,
    tools JSONB,
    skills JSONB,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

CREATE INDEX idx_agents_tenant_id ON agents(tenant_id);
CREATE INDEX idx_agents_status ON agents(status);
```

### Features

✅ 完整的 CRUD 操作
✅ JWT 认证
✅ Tenant 隔离
✅ 软删除（status='archived'）
✅ 分页支持
✅ 过滤和搜索
✅ JSONB 字段支持（tools, skills）
✅ 统一的 JSON 响应格式
✅ 错误处理
✅ 输入验证
