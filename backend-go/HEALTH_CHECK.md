# Health Check Endpoints

Research Platform 提供了两个健康检查端点，用于监控服务状态和部署验证。

## 端点

### 1. Liveness Probe - `/health`

**用途**: 验证服务是否存活（进程是否运行）

**适用场景**:
- Kubernetes liveness probe
- 负载均衡器健康检查
- 简单的服务可用性监控

**响应示例**:
```json
{
  "status": "ok",
  "timestamp": "2026-07-20T09:37:40Z"
}
```

**HTTP 状态码**: 总是返回 `200 OK`

**测试命令**:
```bash
curl http://localhost:8082/health
```

---

### 2. Readiness Probe - `/health/ready`

**用途**: 验证服务是否就绪（所有依赖服务是否健康）

**适用场景**:
- Kubernetes readiness probe
- 部署后验证
- 详细的系统监控
- 运维故障排查

**响应示例 - 健康状态**:
```json
{
  "status": "ok",
  "timestamp": "2026-07-20T09:37:39Z",
  "version": "1.0.0",
  "uptime": "6.894886852s",
  "checks": {
    "database": {
      "status": "up",
      "message": "Database connection healthy",
      "latency": "732.96µs"
    }
  }
}
```

**响应示例 - 降级状态**:
```json
{
  "status": "degraded",
  "timestamp": "2026-07-20T09:37:39Z",
  "version": "1.0.0",
  "uptime": "6.894886852s",
  "checks": {
    "database": {
      "status": "down",
      "message": "Database ping failed: connection refused"
    }
  }
}
```

**HTTP 状态码**:
- `200 OK` - 所有组件健康
- `503 Service Unavailable` - 至少一个组件不健康

**测试命令**:
```bash
curl http://localhost:8082/health/ready
```

---

## 字段说明

### 顶层字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `status` | string | 整体状态: `"ok"` 或 `"degraded"` |
| `timestamp` | string | UTC 时间戳 (ISO 8601 格式) |
| `version` | string | API 版本 (仅 readiness) |
| `uptime` | string | 服务器运行时间 (仅 readiness) |
| `checks` | object | 各组件健康状态 (仅 readiness) |

### 组件健康状态字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `status` | string | `"up"`, `"down"`, 或 `"degraded"` |
| `message` | string | 状态描述或错误信息 |
| `latency` | string | 响应时间 (可选) |

---

## Kubernetes 配置示例

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: research-backend
spec:
  containers:
  - name: backend
    image: research-platform-backend:latest
    ports:
    - containerPort: 8000
    
    # 存活探针 - 检查进程是否运行
    livenessProbe:
      httpGet:
        path: /health
        port: 8000
      initialDelaySeconds: 10
      periodSeconds: 30
      timeoutSeconds: 5
      failureThreshold: 3
    
    # 就绪探针 - 检查服务是否可以处理请求
    readinessProbe:
      httpGet:
        path: /health/ready
        port: 8000
      initialDelaySeconds: 5
      periodSeconds: 10
      timeoutSeconds: 5
      failureThreshold: 3
```

---

## Docker Compose 健康检查

```yaml
services:
  backend:
    build: ./backend-go
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:8000/health/ready"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
```

---

## 监控集成

### Prometheus

可以使用 `http_sd_configs` 或 blackbox exporter 监控这些端点：

```yaml
scrape_configs:
  - job_name: 'research-platform-health'
    metrics_path: '/health/ready'
    static_configs:
      - targets: ['backend:8000']
```

### 告警规则示例

```yaml
groups:
  - name: research_platform
    rules:
      - alert: ServiceDown
        expr: probe_success{job="research-platform-health"} == 0
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Research Platform backend is down"
```

---

## 故障排查

### 数据库连接失败

如果 `/health/ready` 返回 503 且 `database.status == "down"`:

1. 检查数据库服务是否运行:
   ```bash
   docker ps | grep postgres
   ```

2. 检查数据库配置:
   ```bash
   echo $DATABASE_URL
   ```

3. 测试数据库连接:
   ```bash
   psql $DATABASE_URL -c "SELECT 1"
   ```

### 高延迟

如果 `database.latency` 超过 1s:

1. 检查数据库负载和慢查询
2. 检查网络延迟
3. 考虑优化数据库索引或增加连接池

---

## 开发参考

健康检查实现位于:
- Handler: `internal/api/health.go`
- 注册: `cmd/server/main.go`

添加新的健康检查:
```go
// 在 Readiness 方法中添加新检查
cacheHealth := h.checkCache()
checks["cache"] = cacheHealth
if cacheHealth.Status != "up" {
    overallStatus = "degraded"
}
```
