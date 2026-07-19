# 变更日志

所有重要的项目变更都会记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [未发布]

### 新增
- 完整的后端 API 实现 (Rust/Axum)
- 完整的前端页面实现 (Next.js 14)
- Agent 运行时实现 (TypeScript/Bun)
- Docker 容器化部署支持
- 监控系统 (Prometheus + Grafana)

## [0.1.0] - 2026-07-19

### 新增

#### 基础设施
- 项目架构设计文档
- 数据库模型设计 (25+ 张表)
- Docker Compose 多服务编排
- PostgreSQL 15 数据库集成
- Redis 7 缓存集成
- MinIO 对象存储集成
- Nextcloud 29 文件服务集成
- OpenSearch 2.11 搜索引擎集成
- NATS 2.10 消息队列集成
- Prometheus + Grafana 监控系统

#### 后端服务 (Rust/Axum)
- JWT 认证中间件
- 用户注册、登录、令牌刷新 API
- 用户 CRUD API
- 项目 CRUD API
- 项目成员管理 API
- 文件上传、下载、列表、删除 API
- 智能体管理 API
- 会话管理 API
- 消息记录 API
- 实验追踪 API
- 实验指标记录 API
- Nextcloud WebDAV 客户端
- 租户隔离服务
- 审计日志服务
- 健康检查端点
- CORS 配置
- 统一错误处理系统
- 数据库连接池管理

#### 前端应用 (Next.js 14)
- 现代化 UI 设计 (Tailwind CSS)
- 响应式布局
- 暗色主题支持
- 用户登录页面
- 用户注册页面
- 角色引导向导 (三种角色)
- 工作台 Dashboard
- 智能体中心页面
- 对话界面 (支持 Markdown 渲染)
- 项目列表页面
- 项目详情页面
- 文件管理器 (支持拖拽上传)
- 实验追踪页面
- 团队管理页面
- 数据分析页面
- 设置页面
- 侧边栏导航组件
- API 客户端封装 (axios)
- 状态管理 (Zustand)
- 数据获取 (React Query)
- 错误边界组件
- 加载状态组件

#### Agent 运行时 (TypeScript)
- Agent 调度器核心
- OpenScience CLI 适配器
- 会话生命周期管理
- 权限策略引擎
- SSE 流式输出支持
- Agent 沙箱网络隔离

#### 开发工具
- 数据库迁移脚本 (sqlx)
- 快速启动脚本
- 端到端测试脚本
- 开发环境配置脚本
- 环境变量模板

#### 文档
- 完整的 README.md
- 架构设计文档
- 数据库设计文档
- API 使用文档
- 部署指南
- 开发指南
- 进度追踪文档 (PROGRESS.md)

### 修复
- docker-compose.yml 端口冲突 (Grafana: 3001 → 3002)
- 数据库连接池配置优化
- JWT 令牌过期时间配置

### 变更
- 采用 Rust 替代 Go 作为后端语言
- 采用 Bun 作为 Agent 运行时 (可选 Node.js)
- 使用 SQLx 替代 Diesel ORM
- 使用 Next.js 14 App Router
- Nextcloud 使用 Headless 模式

### 安全
- JWT 访问令牌 (1小时过期)
- JWT 刷新令牌 (7天过期)
- 密码 bcrypt 哈希加盐
- API 请求速率限制 (待实现)
- CORS 跨域保护
- SQL 注入防护 (参数化查询)
- XSS 防护 (内容转义)

### 性能
- 数据库连接池 (最大50连接)
- Redis 缓存层
- 前端代码分割
- 静态资源 CDN (待配置)
- 数据库索引优化
- API 响应压缩

## [0.0.1] - 2026-07-17

### 新增
- 项目初始化
- Git 仓库创建
- 基础目录结构

---

## 版本说明

### 版本号格式: MAJOR.MINOR.PATCH

- **MAJOR**: 重大不兼容的 API 变更
- **MINOR**: 向后兼容的功能新增
- **PATCH**: 向后兼容的问题修复

### 变更类型

- **新增** (Added): 新功能
- **变更** (Changed): 现有功能的变化
- **弃用** (Deprecated): 即将移除的功能
- **移除** (Removed): 已移除的功能
- **修复** (Fixed): Bug 修复
- **安全** (Security): 安全相关的修复

---

**下次更新**: 2026-07-20
