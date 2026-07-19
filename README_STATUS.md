# 科研智能体平台 (Research Agent Platform)

## 项目概览
一个基于 AI 智能体的科研协作平台，支持文献管理、数据分析、实验记录、论文写作等全流程科研活动。

## 技术栈
- **前端**: Next.js 14 + TypeScript + TailwindCSS + shadcn/ui
- **后端**: Rust + Axum + PostgreSQL + Redis
- **Agent 运行时**: TypeScript + Bun
- **存储**: Nextcloud (WebDAV) + MinIO (S3)
- **搜索**: OpenSearch

## 项目结构
```
research-platform/
├── backend/               # Rust 后端 API
│   ├── src/
│   │   ├── api/          # API 路由
│   │   ├── db.rs         # 数据库层
│   │   ├── models.rs     # 数据模型
│   │   ├── error.rs      # 错误处理
│   │   └── middleware/   # 中间件（JWT 认证等）
│   ├── migrations/       # 数据库迁移
│   └── Dockerfile
├── frontend/             # Next.js 前端
│   ├── src/
│   │   ├── app/         # App Router 页面
│   │   ├── components/  # React 组件
│   │   └── lib/         # API 客户端
│   └── Dockerfile
├── agent-runtime/        # Agent 运行时
│   ├── src/
│   │   ├── orchestrator/    # Agent 调度器
│   │   ├── openscience/     # OpenScience CLI 适配器
│   │   ├── sessions/        # 会话管理
│   │   └── policies/        # 权限策略
│   └── Dockerfile
└── docker-compose.yml    # Docker Compose 配置
```

## 快速开始

### 前提条件
- Docker 20+
- Docker Compose 1.29+
- (可选) Rust 1.75+, Node.js 18+, Bun 1.0+ 用于本地开发

### 一键启动
```bash
# 1. 克隆或解压项目
cd /tmp/research-platform

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env 文件，设置密码和密钥

# 3. 启动所有服务
docker-compose up -d

# 4. 查看日志
docker-compose logs -f

# 5. 访问服务
# - 前端: http://localhost:3000
# - 后端 API: http://localhost:8000
# - Nextcloud: http://localhost:8080
# - MinIO: http://localhost:9001
```

### 数据库迁移
数据库迁移会在后端启动时自动运行。如果需要手动运行：
```bash
docker-compose exec backend sh -c "cd /app && ./research-platform-backend migrate"
```

## 本地开发

### 后端开发 (Rust)
```bash
cd backend

# 安装依赖并编译
cargo build

# 运行数据库迁移
export DATABASE_URL="postgres://research:password@localhost:5432/research_platform"
cargo sqlx migrate run

# 启动开发服务器
cargo run
```

### 前端开发 (Next.js)
```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

### Agent 运行时开发 (TypeScript)
```bash
cd agent-runtime

# 安装依赖
bun install

# 编译
bun run build

# 启动
bun run start
```

## 当前开发状态

### ✅ 已完成 (Phase 1: 85%)

#### 后端核心
- [x] 数据库连接池 (src/db.rs)
- [x] 数据模型定义 (src/models.rs)
- [x] 错误处理系统 (src/error.rs)
- [x] JWT 认证中间件 (src/middleware/auth.rs)
- [x] 用户认证 API (src/api/auth.rs) - 注册/登录/刷新
- [x] 用户管理 API (src/api/users.rs)
- [x] 项目管理 API (src/api/projects.rs)
- [x] 文件管理 API (src/api/files.rs)
- [x] 智能体 API (src/api/agents.rs)
- [x] 实验管理 API (src/api/experiments.rs)
- [x] Nextcloud WebDAV 客户端 (src/nextcloud/client.rs)
- [x] 租户服务 (src/services/tenant.rs)
- [x] 审计日志服务 (src/services/audit.rs)
- [x] 数据库迁移脚本

#### 前端核心
- [x] React Query + Zustand 提供者 (src/app/providers.tsx)
- [x] API 客户端封装 (src/lib/api.ts)
- [x] 侧边栏导航 (src/components/Sidebar.tsx)
- [x] 登录页 (src/app/auth/login/page.tsx)
- [x] 注册页 (src/app/auth/register/page.tsx)
- [x] 角色引导向导 (src/app/onboarding/page.tsx)
- [x] 工作台页面 (src/app/dashboard/page.tsx)
- [x] 智能体中心 (src/app/agents/page.tsx)
- [x] 对话界面 (src/app/agents/[id]/page.tsx)
- [x] 项目列表 (src/app/projects/page.tsx)
- [x] 文件管理器 (src/app/projects/[id]/files/page.tsx)

#### Agent 运行时
- [x] Agent 调度器 (src/orchestrator/index.ts)
- [x] OpenScience CLI 适配器 (src/openscience/adapter.ts)
- [x] 会话管理器 (src/sessions/manager.ts)
- [x] 权限策略引擎 (src/policies/engine.ts)
- [x] SSE 流式输出 (src/streaming/sse.ts)

#### 基础设施
- [x] Docker Compose 配置
- [x] Dockerfile (backend/frontend/agent-runtime)
- [x] 数据库 Schema 设计
- [x] 编译测试通过

### 🚧 待完成 (Phase 1: 15%)

#### 集成测试
- [ ] 端到端测试脚本
- [ ] API 集成测试
- [ ] 前端E2E测试 (Playwright)

#### 文档
- [ ] API 文档 (OpenAPI/Swagger)
- [ ] 部署文档
- [ ] 用户手册

#### 优化
- [ ] 性能调优
- [ ] 错误处理完善
- [ ] 日志系统增强

### 📋 Phase 2 计划 (未开始)
- [ ] 实时协作编辑
- [ ] 高级数据可视化
- [ ] AI 模型微调界面
- [ ] 工作流自动化
- [ ] 移动端适配

## 最近更新

### 2026-07-19 第1次心跳
- 修复数据库 Schema 缺失字段 (users.username, projects.storage_path, audit_logs.details)
- 添加实验运行表 (experiment_runs) 和实验指标表 (experiment_metrics)
- 修复 JWT Claims 结构，使用 Uuid 类型替代 String
- 将 `sqlx::query!` 宏改为运行时 `sqlx::query` 以避免离线编译问题
- 后端编译成功 ✅
- 前端构建成功 ✅
- Agent 运行时构建成功 ✅

## 已知问题
- [ ] sqlx 宏查询缓存不完整，已改用运行时查询
- [ ] 部分未使用代码警告（正常，待后续实现）
- [ ] 需要实际数据库测试端到端流程

## 贡献指南
1. Fork 项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

## 许可证
MIT License

## 联系方式
- 项目主页: https://github.com/your-org/research-platform
- 问题反馈: https://github.com/your-org/research-platform/issues

---

**注意**: 本项目目前处于活跃开发中，API 可能会有破坏性变更。
