# API URL 使用规范

## 环境变量配置

```yaml
# docker-compose.yml
environment:
  - NEXT_PUBLIC_API_URL=http://192.168.31.133:8082/api/v1
```

**重要：** `NEXT_PUBLIC_API_URL` **已经包含** `/api/v1` 前缀！

## 前端代码规范

### ✅ 正确用法

#### 方式 1：使用 APIClient（推荐）

```typescript
import apiClient from '@/lib/api';

// 自动处理 token、错误、类型
const agents = await apiClient.getAgents();
const provider = await apiClient.createProvider(data);
```

#### 方式 2：直接 fetch（需要 fallback）

```typescript
const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://192.168.31.133:8082/api/v1';

// 路径不带 /api/v1 前缀
const response = await fetch(`${apiUrl}/agents`, {
  headers: { 'Authorization': `Bearer ${token}` },
});

const response2 = await fetch(`${apiUrl}/providers/models`, {
  headers: { 'Authorization': `Bearer ${token}` },
});
```

### ❌ 错误用法

```typescript
// ❌ 错误 1：路径带 /api/v1 前缀
fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/agents`, ...)
// 结果: http://...8082/api/v1/api/v1/agents  ← 重复！

// ❌ 错误 2：路径带 /api 前缀
fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/agents`, ...)
// 结果: http://...8082/api/v1/api/agents  ← 错误！

// ❌ 错误 3：没有 fallback
const url = `${process.env.NEXT_PUBLIC_API_URL}/agents`;
// 构建时如果环境变量未设置会出错

// ❌ 错误 4：fallback 不包含 /api/v1
const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://192.168.31.133:8082';
// 当环境变量未设置时路径错误
```

## 路径映射表

| 前端路径 | 完整 URL |
|---------|----------|
| `/agents` | `http://192.168.31.133:8082/api/v1/agents` |
| `/providers` | `http://192.168.31.133:8082/api/v1/providers` |
| `/providers/models` | `http://192.168.31.133:8082/api/v1/providers/models` |
| `/conversations` | `http://192.168.31.133:8082/api/v1/conversations` |
| `/auth/login` | `http://192.168.31.133:8082/api/v1/auth/login` |

## 检查方法

### 全局搜索重复路径

```bash
# 搜索 /api/v1/ 出现在模板字符串中
grep -rn "}/api/v1/" frontend/src --include="*.tsx" --include="*.ts"

# 搜索 /api/ 出现在模板字符串中
grep -rn "}/api/" frontend/src --include="*.tsx" --include="*.ts"

# 搜索所有直接使用 NEXT_PUBLIC_API_URL 的地方
grep -rn "process.env.NEXT_PUBLIC_API_URL" frontend/src --include="*.tsx" --include="*.ts"
```

### 浏览器检查

1. 打开 DevTools → Network 选项卡
2. 筛选 XHR/Fetch 请求
3. 检查 Request URL 是否包含重复路径：
   - ✅ 正确：`/api/v1/agents`
   - ❌ 错误：`/api/v1/api/v1/agents` 或 `/api/v1/api/agents`

## 已修复的文件

- ✅ `lib/api.ts` - 所有 API 方法
- ✅ `lib/api.ts` - API_BASE_URL fallback
- ✅ `lib/api.ts` - streamChat 方法
- ✅ `agents/chat/page.tsx` - fetchAgents
- ✅ `projects/[id]/files/page.tsx` - handleDownload
- ✅ `admin/agents/[id]/edit/page.tsx` - fetchModels
- ✅ `admin/agents/[id]/edit/page.tsx` - fetchAgent
- ✅ `admin/agents/[id]/edit/page.tsx` - handleSubmit

## 注意事项

1. **Next.js 环境变量在构建时注入**
   - 修改 `docker-compose.yml` 后必须重新构建前端
   - `docker-compose build frontend`

2. **Always use fallback**
   - 即使环境变量已设置，也要提供 fallback
   - 避免构建时或测试时出错

3. **Never trust the environment**
   - 开发环境和生产环境可能不同
   - Fallback 确保代码在任何环境都能工作
