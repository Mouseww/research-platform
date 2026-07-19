# 🚀 生产环境部署清单

## 部署前检查 (Pre-deployment)

### 1. 环境配置
- [ ] 复制 `.env.example` 到 `.env` 并填写所有必需参数
- [ ] 生成强随机密钥
  ```bash
  # JWT Secret (至少 32 字符)
  openssl rand -base64 32
  
  # MinIO Access Key
  openssl rand -hex 16
  
  # MinIO Secret Key
  openssl rand -hex 32
  
  # Nextcloud Admin Password
  openssl rand -base64 16
  ```
- [ ] 配置数据库连接字符串
- [ ] 配置 Redis URL
- [ ] 配置对象存储（MinIO/S3）
- [ ] 配置 Nextcloud 地址和凭据

### 2. 域名和 SSL
- [ ] 准备域名（例如：research.example.com）
- [ ] 配置 DNS 记录指向服务器 IP
- [ ] 获取 SSL 证书（推荐使用 Let's Encrypt）
- [ ] 配置反向代理（Nginx/Caddy）
  - 前端：https://research.example.com
  - 后端：https://api.research.example.com
  - Nextcloud：https://files.research.example.com

### 3. 服务器资源
- [ ] CPU: 至少 4 核
- [ ] 内存: 至少 8GB
- [ ] 硬盘: 至少 100GB SSD
- [ ] 网络: 公网 IP + 开放端口 80, 443

### 4. Docker 环境
- [ ] 安装 Docker (>= 20.10)
- [ ] 安装 Docker Compose (>= 2.0)
- [ ] 配置 Docker 日志轮转
  ```json
  // /etc/docker/daemon.json
  {
    "log-driver": "json-file",
    "log-opts": {
      "max-size": "10m",
      "max-file": "3"
    }
  }
  ```

## 部署步骤 (Deployment)

### 5. 构建镜像
```bash
cd /path/to/research-platform
docker-compose build --parallel
```

### 6. 启动服务
```bash
# 首次启动
docker-compose up -d

# 查看日志
docker-compose logs -f

# 检查服务状态
docker-compose ps
```

### 7. 数据库初始化
```bash
# 自动迁移会在后端启动时执行
# 检查迁移状态
docker-compose logs backend | grep migration
```

### 8. 健康检查
```bash
# 运行完整测试
./test-full-stack.sh

# 或手动检查
curl https://api.research.example.com/health
curl https://research.example.com
```

## 部署后检查 (Post-deployment)

### 9. 功能验证
- [ ] 用户注册和登录
- [ ] 邮件发送（如果配置）
- [ ] 文件上传和下载
- [ ] 智能体对话
- [ ] WebSocket 连接
- [ ] 数据库读写
- [ ] Redis 缓存

### 10. 安全检查
- [ ] HTTPS 强制重定向
- [ ] CORS 策略正确配置
- [ ] JWT 签名密钥已更换
- [ ] 数据库密码强度足够
- [ ] 禁用不必要的端口
- [ ] 配置防火墙规则
- [ ] 启用 Rate Limiting

### 11. 监控和日志
- [ ] 配置日志聚合（ELK/Loki）
- [ ] 配置性能监控（Prometheus + Grafana）
- [ ] 配置告警规则
- [ ] 配置备份策略
  ```bash
  # PostgreSQL 备份
  docker-compose exec postgres pg_dump -U postgres research_platform > backup.sql
  
  # MinIO 备份
  docker run --rm --network research-net \
    minio/mc mc mirror minio/research-files /backup/minio
  ```

### 12. 性能优化
- [ ] 启用 Gzip 压缩
- [ ] 配置 CDN（CloudFlare/Cloudinary）
- [ ] 数据库索引优化
- [ ] Redis 持久化配置
- [ ] 配置连接池大小

## 维护和更新 (Maintenance)

### 13. 日常维护
```bash
# 查看资源使用
docker stats

# 清理未使用的镜像
docker system prune -a

# 更新服务
git pull
docker-compose build
docker-compose up -d
```

### 14. 备份策略
- [ ] 每日数据库备份
- [ ] 每周完整备份（包括 MinIO 数据）
- [ ] 备份保留策略（例如：保留 30 天）
- [ ] 测试恢复流程

### 15. 扩展性规划
- [ ] 后端水平扩展（负载均衡）
- [ ] 数据库读写分离
- [ ] Redis 集群模式
- [ ] MinIO 分布式模式

## 故障排查 (Troubleshooting)

### 常见问题

#### 1. 后端无法启动
```bash
# 检查日志
docker-compose logs backend

# 常见原因：
# - 数据库连接失败：检查 DATABASE_URL
# - 端口占用：检查 8080 端口
# - 环境变量缺失：检查 .env 文件
```

#### 2. 前端无法访问后端
```bash
# 检查网络
docker-compose exec frontend ping backend

# 检查环境变量
docker-compose exec frontend env | grep API_URL
```

#### 3. 文件上传失败
```bash
# 检查 MinIO 状态
docker-compose logs minio

# 检查 Nextcloud 状态
docker-compose logs nextcloud
```

#### 4. 智能体无法响应
```bash
# 检查 agent-runtime 日志
docker-compose logs agent-runtime

# 检查 OpenScience CLI
docker-compose exec agent-runtime openscience --version
```

## 安全建议

### 16. 生产环境安全清单
- [ ] 更改所有默认密码
- [ ] 启用双因素认证（计划中）
- [ ] 配置 IP 白名单（管理员端点）
- [ ] 定期更新依赖包
- [ ] 启用 SQL 注入防护
- [ ] 配置 XSS 防护头
- [ ] 启用 CSRF 保护
- [ ] 数据加密（传输 + 静态）

### 17. 合规性
- [ ] 数据隐私政策
- [ ] 用户协议
- [ ] Cookie 政策
- [ ] GDPR 合规（如适用）
- [ ] 审计日志保留

## 性能基准

### 预期性能指标
- API 响应时间：< 100ms (P95)
- 文件上传速度：> 10MB/s
- 并发用户数：> 1000
- 数据库查询：< 50ms (P95)
- WebSocket 延迟：< 50ms

### 负载测试
```bash
# 使用 k6 进行负载测试
k6 run load-test.js

# 使用 ab 进行简单测试
ab -n 1000 -c 100 https://api.research.example.com/health
```

## 联系和支持

- 技术文档：`/docs`
- 问题反馈：GitHub Issues
- 紧急支持：support@example.com

---

**最后更新：2026-07-19**
