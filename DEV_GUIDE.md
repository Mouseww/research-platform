# 🚀 开发环境快速启动指南

## 前置要求

### 必需工具
- **Docker** >= 20.10
- **Docker Compose** >= 2.0
- **Git**

### 可选工具（本地开发）
- **Rust** >= 1.70 (如需本地运行后端)
- **Node.js** >= 18 (如需本地运行前端)
- **PostgreSQL** >= 14 (如需本地数据库)

## 快速启动 (5 分钟)

### 1. 克隆项目
```bash
git clone https://github.com/yourusername/research-platform.git
cd research-platform
```

### 2. 配置环境变量
```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件（可选，默认值适用于开发环境）
nano .env
```

### 3. 启动所有服务
```bash
# 一键启动（构建 + 运行）
docker-compose up -d

# 或使用快速启动脚本
./quickstart.sh
```

### 4. 等待服务就绪
```bash
# 查看启动日志
docker-compose logs -f

# 等待所有服务健康（约 30 秒）
# 当看到 "Server running on 0.0.0.0:8000" 表示后端已就绪
# 当看到 "Ready in XXXms" 表示前端已就绪
```

### 5. 访问应用
打开浏览器访问：
- **前端应用**: http://localhost:3001
- **后端 API**: http://localhost:8080
- **API 文档**: http://localhost:8080/api/docs (计划中)

### 6. 注册第一个用户
1. 访问 http://localhost:3001/auth/register
2. 填写注册信息：
   - 邮箱：`admin@example.com`
   - 密码：`Admin123456!`
   - 姓名：`管理员`
   - 角色：`Researcher`
3. 完成引导流程

## 本地开发模式

如果你想在本地运行代码（热重载、调试），而不是在 Docker 容器中：

### 方式 A: 仅后端容器化

#### 1. 启动依赖服务
```bash
# 只启动数据库、Redis、MinIO、Nextcloud
docker-compose up -d postgres redis minio nextcloud opensearch
```

#### 2. 本地运行后端
```bash
cd backend

# 安装依赖（首次）
cargo build

# 运行迁移
sqlx migrate run

# 启动开发服务器
cargo watch -x run

# 后端将运行在 http://localhost:8000
```

#### 3. 本地运行前端
```bash
cd frontend

# 安装依赖（首次）
npm install

# 启动开发服务器
npm run dev

# 前端将运行在 http://localhost:3000
```

#### 4. 本地运行 Agent Runtime
```bash
cd agent-runtime

# 安装依赖（首次）
npm install

# 构建
npm run build

# 启动
npm start

# Agent Runtime 将运行在 http://localhost:3002
```

### 方式 B: 完全本地开发

#### 1. 安装本地数据库
```bash
# macOS
brew install postgresql redis

# Ubuntu
sudo apt-get install postgresql postgresql-contrib redis-server

# 启动服务
brew services start postgresql redis  # macOS
sudo systemctl start postgresql redis  # Linux
```

#### 2. 创建数据库
```bash
createdb research_platform
```

#### 3. 配置环境变量
```bash
# backend/.env
DATABASE_URL=postgres://localhost/research_platform
REDIS_URL=redis://localhost:6379
NEXTCLOUD_URL=http://localhost:8081
MINIO_ENDPOINT=localhost:9000
JWT_SECRET=your-secret-key-min-32-chars
```

#### 4. 启动各个服务
```bash
# Terminal 1: 后端
cd backend && cargo watch -x run

# Terminal 2: 前端
cd frontend && npm run dev

# Terminal 3: Agent Runtime
cd agent-runtime && npm run dev

# Terminal 4: MinIO (如需文件上传)
docker run -p 9000:9000 -p 9001:9001 minio/minio server /data --console-address ":9001"
```

## 开发工具

### 数据库管理
```bash
# 进入 PostgreSQL 容器
docker-compose exec postgres psql -U postgres research_platform

# 查看所有表
\dt

# 查看用户表
SELECT * FROM users;

# 退出
\q
```

### Redis 管理
```bash
# 进入 Redis 容器
docker-compose exec redis redis-cli

# 查看所有键
KEYS *

# 查看特定键
GET session:xxxxx

# 退出
exit
```

### 查看日志
```bash
# 所有服务
docker-compose logs -f

# 特定服务
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f agent-runtime

# 最后 100 行
docker-compose logs --tail=100 backend
```

### 重启服务
```bash
# 重启单个服务
docker-compose restart backend

# 重启所有服务
docker-compose restart

# 重新构建并重启
docker-compose up -d --build backend
```

### 清理和重置
```bash
# 停止所有服务
docker-compose down

# 停止并删除卷（会清空数据库）
docker-compose down -v

# 清理所有 Docker 资源
docker system prune -a
```

## 代码风格和规范

### Rust (后端)
```bash
# 格式化代码
cargo fmt

# 检查代码
cargo clippy

# 运行测试
cargo test
```

### TypeScript (前端 + Agent Runtime)
```bash
# 格式化代码
npm run format

# 检查类型
npm run type-check

# Lint
npm run lint

# 运行测试
npm test
```

## 调试技巧

### 后端调试
```bash
# 启用详细日志
RUST_LOG=debug cargo run

# 使用 LLDB/GDB
rust-lldb target/debug/research-platform-backend
```

### 前端调试
- 使用 Chrome DevTools
- React DevTools 扩展
- Redux DevTools 扩展（如使用 Redux）

### 数据库查询调试
```bash
# 在 backend/.env 中启用 SQL 日志
RUST_LOG=sqlx=debug

# 查看所有 SQL 查询
docker-compose logs backend | grep sqlx
```

### 网络调试
```bash
# 查看容器网络
docker network inspect research-net

# 测试服务连接
docker-compose exec frontend ping backend
docker-compose exec backend ping postgres
```

## 常见问题

### Q: 端口冲突
**A**: 修改 `docker-compose.yml` 中的端口映射
```yaml
ports:
  - "3002:3000"  # 将前端改为 3002
```

### Q: 数据库连接失败
**A**: 检查 PostgreSQL 是否已启动
```bash
docker-compose ps postgres
docker-compose logs postgres
```

### Q: 前端无法连接后端
**A**: 检查 `frontend/.env.local`
```env
NEXT_PUBLIC_API_URL=http://localhost:8080
```

### Q: 文件上传失败
**A**: 检查 MinIO 是否运行
```bash
docker-compose ps minio
curl http://localhost:9000/minio/health/live
```

### Q: 智能体不响应
**A**: 检查 OpenScience CLI 是否安装
```bash
docker-compose exec agent-runtime openscience --version
```

### Q: 热重载不工作
**A**: 确保挂载了本地目录（开发模式）
```yaml
volumes:
  - ./frontend:/app
  - /app/node_modules  # 防止覆盖 node_modules
```

## 测试

### 单元测试
```bash
# 后端
cd backend && cargo test

# 前端
cd frontend && npm test

# Agent Runtime
cd agent-runtime && npm test
```

### 集成测试
```bash
# 运行完整测试套件
./test-full-stack.sh
```

### 端到端测试
```bash
# 使用 Playwright (计划中)
cd e2e
npm install
npm run test
```

## 性能分析

### 后端性能分析
```bash
# 使用 flamegraph
cargo install flamegraph
cargo flamegraph
```

### 前端性能分析
- 使用 Chrome DevTools Performance 面板
- 使用 Lighthouse 审计

## 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 提交 Pull Request

### 提交信息规范
```
feat: 新功能
fix: 修复 bug
docs: 文档更新
style: 代码格式（不影响功能）
refactor: 重构
test: 测试
chore: 构建/工具链更新
```

## 资源链接

- [架构文档](./docs/ARCHITECTURE.md)
- [API 文档](./docs/API.md)
- [数据库模式](./docs/DATABASE.md)
- [部署指南](./PRODUCTION_DEPLOYMENT.md)

## 获取帮助

- 查看现有 Issues
- 阅读文档
- 加入 Discord/Slack 社区
- 发送邮件到 dev@example.com

---

**Happy Coding! 🚀**
