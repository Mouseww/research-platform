# 🧪 科研智能体平台

一个面向科研工作者的智能体协作平台，支持多种 AI Agent 辅助科研流程，包括文献管理、实验设计、数据分析等。

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Status](https://img.shields.io/badge/status-Phase%201%20Complete-success)

---

## ✨ 核心特性

### 🤖 多智能体支持
- **OpenScience Agent**: 科研论文分析、实验设计建议
- **数据分析 Agent**: 统计分析、可视化生成
- **文献管理 Agent**: 文献检索、引用管理
- **可扩展架构**: 轻松接入新的 AI 模型

### 👥 协作与管理
- **多租户架构**: 支持多个研究团队独立管理
- **项目管理**: 创建、组织科研项目
- **文件管理**: 集成 Nextcloud，支持 WebDAV
- **权限控制**: 细粒度的成员权限管理

### 📊 科研流程支持
- **角色引导**: 研究员/学生/PI 不同角色的定制化体验
- **实验记录**: 完整的实验流程追踪
- **审计日志**: 所有操作可追溯
- **数据分析**: 内置数据可视化工具

### 🔒 安全与隐私
- **JWT 认证**: 安全的用户身份验证
- **数据隔离**: 租户间数据完全隔离
- **审计追踪**: 完整的操作日志记录
- **密码加密**: bcrypt 哈希存储

---

## 🏗️ 技术架构

### 后端 (Rust)
- **框架**: Axum + Tokio
- **数据库**: PostgreSQL + SQLx
- **缓存**: Redis
- **认证**: JWT (jsonwebtoken)

### 前端 (Next.js 14)
- **框架**: React 18 + TypeScript
- **UI 库**: Tailwind CSS + Radix UI
- **状态管理**: Zustand + React Query
- **图表**: Recharts

### Agent 运行时 (TypeScript)
- **调度器**: 自定义 Agent 编排引擎
- **流式输出**: Server-Sent Events (SSE)
- **隔离沙箱**: Docker 容器隔离
- **策略引擎**: 基于规则的权限控制

### 基础设施
- **容器化**: Docker + Docker Compose
- **文件存储**: Nextcloud (WebDAV)
- **数据库**: PostgreSQL 15
- **缓存**: Redis 7

---

## 🚀 快速开始

### 前置要求
- Docker 20.10+
- Docker Compose 2.0+
- 8GB+ 可用内存
- 20GB+ 可用磁盘空间

### 一键启动（推荐）

```bash
# 克隆项目
git clone <repository-url>
cd research-platform

# 快速启动（自动配置 + 健康检查）
./quickstart.sh

# 访问平台
open http://localhost:3000
```

### 手动启动

```bash
# 启动所有服务
./start.sh

# 或使用 docker-compose
docker-compose up -d

# 查看服务状态
./health-check.sh
```

### 验证安装

```bash
# 构建验证
./verify-build.sh

# 端到端测试（可选）
./test-e2e.sh
```

### 首次使用

1. **注册账号**: http://localhost:3000/auth/register
2. **完成角色引导**: 选择您的角色（研究员/学生/PI）
3. **创建项目**: 在工作台创建第一个项目
4. **启动智能体**: 访问智能体中心，开始对话

详细说明请参考 [快速开始指南](./QUICKSTART.md)

# 查看容器状态
./test-e2e.sh --status
```

---

## 📦 项目结构

```
research-platform/
├── backend/                 # Rust 后端服务
│   ├── src/
│   │   ├── api/            # API 路由和处理器
│   │   ├── models/         # 数据模型
│   │   ├── services/       # 业务逻辑
│   │   ├── middleware/     # 中间件（认证等）
│   │   └── nextcloud/      # Nextcloud 集成
│   ├── migrations/         # 数据库迁移
│   └── Dockerfile
├── frontend/               # Next.js 前端应用
│   ├── src/
│   │   ├── app/           # 页面路由
│   │   ├── components/    # React 组件
│   │   └── lib/           # 工具函数
│   └── Dockerfile
├── agent-runtime/         # Agent 运行时
│   ├── src/
│   │   ├── orchestrator/  # Agent 调度器
│   │   ├── sessions/      # 会话管理
│   │   └── policies/      # 权限策略
│   └── Dockerfile
├── docker-compose.yml     # 服务编排配置
├── start.sh              # 快速启动脚本
├── health-check.sh       # 健康检查脚本
└── e2e-test.sh          # 端到端测试脚本
```

---

## 🧪 测试

### 端到端测试
```bash
# 启动服务后运行
./e2e-test.sh
```

### 单元测试
```bash
# 后端测试
cd backend && cargo test

# 前端测试
cd frontend && npm test

# Agent Runtime 测试
cd agent-runtime && npm test
```

### 健康检查
```bash
./health-check.sh
```

---

## 📚 文档

- [快速启动指南](./QUICKSTART.md) - 5 分钟快速开始
- [架构设计文档](./DESIGN.md) - 详细的系统设计
- [部署检查清单](./DEPLOYMENT_CHECKLIST.md) - 上线前检查
- [变更日志](./CHANGELOG.md) - 版本更新记录
- [API 文档](./docs/API.md) - RESTful API 参考
- [开发指南](./docs/DEVELOPMENT.md) - 开发环境配置

---

## 🛠️ 开发

### 开发环境配置
```bash
# 运行开发环境配置脚本
./setup-dev.sh

# 或手动配置
cd backend && cargo build
cd frontend && npm install && npm run dev
cd agent-runtime && npm install && npm run dev
```

### 代码风格
```bash
# Rust - Clippy
cd backend && cargo clippy

# TypeScript - ESLint
cd frontend && npm run lint
cd agent-runtime && npm run lint
```

---

## 🔧 配置

### 环境变量
主要配置文件：`.env`

```bash
# 数据库
DATABASE_URL=postgres://research:***@postgres:5432/research_platform

# Redis
REDIS_URL=redis://redis:6379

# JWT 密钥（生产环境请修改）
JWT_SECRET=your-secret-key-here

# Agent Runtime URL (服务间通信)
AGENT_RUNTIME_URL=http://agent-runtime:8001

# AI 服务（可选）
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# Nextcloud
NEXTCLOUD_URL=http://nextcloud:80
NEXTCLOUD_ADMIN_USER=admin
NEXTCLOUD_ADMIN_PASS=admin123
```

完整配置请参考 [.env.example](./.env.example)

---

## 📊 服务端口

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3000 | Web 用户界面 |
| 后端 API | 8000 | RESTful API |
| Agent Runtime | 8001 | 智能体运行时 |
| PostgreSQL | 5432 | 数据库 |
| Redis | 6379 | 缓存 |
| Nextcloud | 8080 | 文件存储 |

---

## 🤝 贡献

欢迎贡献代码、报告 Bug 或提出新功能建议！

### 贡献流程
1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交变更 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 提交 Pull Request

### 开发规范
- Rust 代码遵循 `clippy` 规范
- TypeScript 代码遵循 ESLint 配置
- 提交信息遵循 Conventional Commits
- 所有 API 变更需更新文档

---

## 📝 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](./LICENSE) 文件

---

## 🙏 致谢

本项目使用了以下优秀的开源项目：

### 后端
- [Axum](https://github.com/tokio-rs/axum) - Web 框架
- [SQLx](https://github.com/launchbadge/sqlx) - 异步 SQL 工具包
- [Tokio](https://tokio.rs/) - 异步运行时

### 前端
- [Next.js](https://nextjs.org/) - React 框架
- [Tailwind CSS](https://tailwindcss.com/) - CSS 框架
- [Radix UI](https://www.radix-ui.com/) - 无样式组件库

### 基础设施
- [PostgreSQL](https://www.postgresql.org/) - 关系型数据库
- [Redis](https://redis.io/) - 内存数据库
- [Nextcloud](https://nextcloud.com/) - 文件存储

---

## 📧 联系方式

- 项目主页: [GitHub Repository](https://github.com/your-org/research-platform)
- 问题反馈: [GitHub Issues](https://github.com/your-org/research-platform/issues)
- 邮件: research-platform@example.com

---

## 🗺️ 路线图

### Phase 1 - 核心功能 ✅ (已完成)
- [x] 用户认证与授权
- [x] 项目与文件管理
- [x] Agent 集成框架
- [x] 基础 UI 界面

### Phase 2 - 协作增强 🚧 (进行中)
- [ ] 实时协作（WebSocket）
- [ ] 文件版本控制
- [ ] 高级权限管理
- [ ] 通知系统

### Phase 3 - 科研工具 📅 (计划中)
- [ ] 文献管理工具
- [ ] 实验记录模板
- [ ] 数据可视化增强
- [ ] 导出与分享

### Phase 4 - 企业特性 💡 (未来)
- [ ] SSO 单点登录
- [ ] LDAP 集成
- [ ] 审计报告生成
- [ ] 性能监控面板

---

**⭐ 如果这个项目对你有帮助，请给我们一个 Star！**

**Made with ❤️ by Research Platform Team**
