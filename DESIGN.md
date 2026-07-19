# 科研智能体平台 - 系统设计文档

## 1. 产品概述

### 1.1 产品定位
面向高校、科研院所的**多租户 AI 科研协作平台**，将 Nextcloud 作为 Headless 存储内核，OpenScience 作为科研智能体运行时，提供自研前端UI和业务后端。

### 1.2 核心价值
- **统一工作台**：多角色（教授→本科生）个性化科研环境
- **专业智能体**：12+ 科研助手（文献/实验/数据/写作/审稿）
- **数据治理**：文件/文献/数据集统一管理，版本控制，审计追踪
- **实验管理**：容器化执行，GPU调度，结果对比，可复现
- **知识沉淀**：向量检索，知识图谱，项目级RAG

### 1.3 用户角色
1. **教授/副教授/讲师**：PI，项目负责人，全局视图
2. **博士后/博士/硕士**：研究员，核心执行者
3. **本科生**：学习者，受限权限
4. **管理员**：系统管理，租户管理，配额管理

## 2. 系统架构

### 2.1 架构图
```
┌─────────────────────────────────────────────────────────────────┐
│                         用户界面层                               │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Next.js + React + TailwindCSS                            │  │
│  │  • 角色引导向导                                            │  │
│  │  • 智能体中心（12+ 助手）                                  │  │
│  │  • 对话界面（左侧列表 + 右侧聊天）                         │  │
│  │  • 文件管理器（上传/导入/版本）                            │  │
│  │  • 实验工作台（设计/运行/对比）                            │  │
│  │  • 知识库（全文检索/向量检索）                             │  │
│  └──────────────────────────────────────────────────────────┘  │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTPS/WSS
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                       API Gateway (Rust/Axum)                    │
│  • JWT 认证/授权                                                 │
│  • 租户隔离                                                       │
│  • 限流/熔断                                                      │
│  • 分布式追踪                                                     │
│  • WebSocket/SSE 代理                                            │
└──────────────┬──────────────────────────────┬───────────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐  ┌──────────────────────────────┐
│   Core Backend (Rust/Axum)   │  │  Agent Runtime (TypeScript)  │
│   • Identity Service          │  │  • OpenScience 适配器        │
│   • Tenant Service            │  │  • Session Manager          │
│   • Project Service           │  │  • Policy Engine            │
│   • File Service (WebDAV)     │  │  • Event Streamer           │
│   • Knowledge Service         │  │  • MCP Client               │
│   • Experiment Service        │  │  • Sandbox Manager          │
│   • Audit Service             │  │  • Tool Execution           │
└───────────┬──────────────────┘  └────────────┬─────────────────┘
            │                                   │
            ▼                                   ▼
┌──────────────────────────────┐  ┌──────────────────────────────┐
│  Headless Nextcloud          │  │  Compute Backends            │
│  • WebDAV API                │  │  • Docker Containers         │
│  • OCS API                   │  │  • Kubernetes Jobs           │
│  • 版本控制                   │  │  • Modal/Tinker             │
│  • 文件锁                     │  │  • GPU Cluster (Slurm)       │
│  • 对象存储(MinIO)            │  │                              │
└──────────────────────────────┘  └──────────────────────────────┘
            │
            ▼
┌─────────────────────────────────────────────────────────────────┐
│                         基础设施层                                │
│  ┌────────────┬───────────┬─────────────┬──────────┬─────────┐ │
│  │ PostgreSQL │   Redis   │ OpenSearch  │  MinIO   │  NATS   │ │
│  │ (业务数据) │  (缓存)   │ (全文检索)  │ (对象)   │ (消息)  │ │
│  └────────────┴───────────┴─────────────┴──────────┴─────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 核心设计原则

#### 2.2.1 Headless Nextcloud
- **用户不可见**：前端完全自研，Nextcloud仅作为后端存储引擎
- **Service Account 模式**：
  - 每个租户一个服务账号：`platform_sa_[tenant_id]`
  - 所有文件操作通过服务账号代理
  - 平台层管理权限，不依赖 Nextcloud 权限系统
- **文件路径结构**：
  ```
  /data/tenants/[tenant_id]/
    ├── projects/
    │   ├── [project_slug]/
    │   │   ├── files/          # 项目文件
    │   │   ├── literature/     # 文献PDF
    │   │   ├── datasets/       # 数据集
    │   │   ├── experiments/    # 实验结果
    │   │   └── agents/         # Agent 生成产物
  ```

#### 2.2.2 OpenScience 集成
- **作为 AI 引擎**，不是前端应用
- **能力提供**：
  - 290+ 科研技能（文献分析/实验设计/数据处理）
  - 30+ 科研数据库连接器
  - MCP 协议支持
  - 工具编排
- **适配层**：TypeScript Agent Runtime 封装 OpenScience CLI

#### 2.2.3 多租户架构
- **租户隔离**：
  - 数据库：`tenant_id` 字段，Row-Level Security
  - 文件系统：Nextcloud 目录隔离
  - Redis：Key 前缀隔离
  - OpenSearch：索引分租户
- **配额管理**：
  - 存储配额（GB）
  - 计算配额（小时）
  - GPU 配额（小时）
  - LLM Token 配额

#### 2.2.4 审计合规
- **Who-What-When**：
  - Who：用户 ID + 租户 ID + IP + User-Agent
  - What：操作类型 + 资源类型 + 资源 ID
  - When：时间戳（毫秒）
- **不可篡改**：
  - 审计日志仅追加，不可删除/修改
  - 定期归档到对象存储
  - 可选区块链锚定

## 3. 数据模型

### 3.1 核心实体关系

```
┌──────────┐        ┌─────────────┐        ┌──────────┐
│  Tenant  │ 1----* │    User     │        │   Role   │
│          │        │             │ *----1 │   Type   │
└────┬─────┘        └──────┬──────┘        └──────────┘
     │ 1                   │ 1
     │                     │
     │ *                   │ *
┌────┴─────┐        ┌──────┴──────┐
│ Project  │ 1----* │   Project   │
│          │        │   Member    │
└────┬─────┘        └─────────────┘
     │ 1
     │
     ├───────────┬────────────┬──────────────┬─────────────┐
     │ *         │ *          │ *            │ *           │ *
┌────┴─────┐ ┌──┴───────┐ ┌─┴────────┐ ┌───┴────────┐ ┌──┴──────┐
│   File   │ │   Paper  │ │ Experiment│ │   Agent    │ │ Dataset │
│          │ │          │ │           │ │   Session  │ │         │
└──────────┘ └──────────┘ └─────┬─────┘ └────────────┘ └─────────┘
                                │ 1
                                │ *
                          ┌─────┴─────┐
                          │ Experiment│
                          │    Run    │
                          └───────────┘
```

### 3.2 关键表结构

详见 `scripts/init-db.sql`：
- `tenants`：租户表
- `users`：用户表（关联 `role_type`）
- `projects`：项目表（核心对象）
- `project_members`：项目成员表
- `files`：文件元数据表（关联 Nextcloud）
- `agent_types`：智能体类型表（12个预置）
- `agent_sessions`：智能体会话表
- `agent_events`：智能体事件流表
- `experiments`：实验表
- `experiment_runs`：实验运行表
- `papers`：文献表
- `audit_logs`：审计日志表
- `usage_records`：使用统计表

## 4. 前端设计

### 4.1 视觉风格（参考青岛农业大学 AI 科研平台）

#### 配色方案
- **侧边栏**：深蓝灰 `#2C3E50`
- **侧边栏悬停**：`#34495E`
- **主背景**：米黄 `#F5F3ED`
- **卡片背景**：白色 `#FFFFFF`
- **主色调**：绿色 `#7CB342`
- **强调色**：橙色/紫色/青色/黄色

#### 布局结构
```
┌────────────┬───────────────────────────────────────────────┐
│            │  顶栏：面包屑 / 搜索 / 用户头像                │
│            ├───────────────────────────────────────────────┤
│  侧边导航  │                                               │
│            │                                               │
│  • 工作台  │            主内容区                           │
│  • 科研    │                                               │
│    - 数据  │                                               │
│    - 知识  │                                               │
│    - 智能体│                                               │
│    - 工作流│                                               │
│    - 训练  │                                               │
│  • 管理    │                                               │
│            │                                               │
│  版本信息  │                                               │
└────────────┴───────────────────────────────────────────────┘
```

### 4.2 核心页面

#### 4.2.1 角色引导向导（3步）
1. **角色选择**
   - 8种角色卡片（教授/副教授/讲师/博士后/博士/硕士/本科/管理员）
   - 研究领域标签（多选）：作物栽培/遗传育种/植物保护/土壤肥料等
   - 主要研究作物（多选）：小麦/玉米/水稻/花生/蔬菜等

2. **数据导入**
   - **上传本地文件**：CSV/Excel/JSON/NetCDF
   - **连接数据源**：MySQL/PostgreSQL/API/Snowflake
   - **导入文献库**：PDF/EndNote/Zotero

3. **智能体推荐**
   - 根据角色推荐3个核心智能体
   - 教授→文献研读+科研管家+基金申请
   - 研究生→实验设计+数据分析+论文写作
   - 本科生→百科知识+学习助手+数据分析

#### 4.2.2 智能体中心
- **网格布局**：3列 × N行
- **每个卡片**：
  - 彩色图标（绿/蓝/橙/紫/红/青/黄/金）
  - 智能体名称
  - 简短描述
  - 标签（2-3个）
  - 点击→进入对话界面

#### 4.2.3 对话界面
- **左侧**（25% 宽度）：
  - 智能体列表（可切换）
  - 最近会话历史
  - 新建会话按钮
- **右侧**（75% 宽度）：
  - 顶部：智能体名称 + 描述
  - 中部：聊天气泡区域
    - 用户消息：左对齐灰色背景
    - Agent 消息：右对齐蓝色背景
    - 支持Markdown渲染
    - 代码块高亮
    - 图表嵌入
  - 底部：输入框 + 文件上传 + 发送按钮

#### 4.2.4 项目工作台
- **项目切换器**：顶部下拉菜单
- **快速操作**：
  - 上传文件
  - 导入文献
  - 启动智能体
  - 创建实验
- **最近活动流**：
  - 时间线展示
  - 用户头像 + 操作描述 + 时间戳
  - 点击跳转到资源
- **统计卡片**：
  - 文件数量 / 存储用量
  - 文献数量
  - 实验数量
  - Agent 会话数量

#### 4.2.5 文件管理器
- **目录树**：左侧
- **文件列表**：右侧表格
  - 名称 / 类型 / 大小 / 修改时间 / 创建者
  - 操作：下载/重命名/删除/分享/版本历史
- **面包屑导航**
- **上传区域**：拖拽上传

#### 4.2.6 实验管理
- **实验列表**：表格视图
- **创建实验**：表单
  - 标题 / 假设 / 数据集 / 代码快照 / 参数
- **实验详情**：
  - 运行历史表格
  - 参数对比矩阵
  - 指标对比图表（Recharts）
  - 日志查看器

### 4.3 技术栈
- **框架**：Next.js 14 (App Router)
- **UI库**：TailwindCSS + Headless UI
- **状态管理**：Zustand
- **数据请求**：TanStack Query (React Query)
- **图标**：Lucide React
- **图表**：Recharts
- **代码编辑器**：Monaco Editor
- **Markdown**：markdown-it
- **文件上传**：react-dropzone
- **通知**：sonner

## 5. 后端设计

### 5.1 核心服务

#### 5.1.1 Identity Service
- 用户注册/登录
- JWT签发/验证
- 密码哈希（bcrypt）
- OIDC/SAML 集成（可选）
- Session 管理（Redis）

#### 5.1.2 Tenant Service
- 租户创建/配置
- 配额管理
- 计费统计
- 租户隔离策略

#### 5.1.3 Project Service
- 项目CRUD
- 成员管理
- 权限检查
- 项目归档/恢复

#### 5.1.4 File Service
- **代理 Nextcloud WebDAV**：
  - 上传/下载/删除/重命名
  - 目录操作
  - 版本历史
  - 文件锁
- **元数据管理**：
  - 文件分类（文献/数据集/代码/模型）
  - 全文索引（OpenSearch）
  - 数据血缘追踪

#### 5.1.5 Knowledge Service
- 全文检索（OpenSearch）
- 向量检索（pgvector）
- 知识图谱（可选Neo4j）
- RAG 管道

#### 5.1.6 Experiment Service
- 实验创建/启动
- 参数追踪
- 指标记录
- 结果对比
- 容器调度（Docker/K8s）

#### 5.1.7 Audit Service
- 操作日志记录
- 查询API
- 归档策略
- 合规报告生成

### 5.2 技术栈
- **框架**：Axum (Rust)
- **数据库**：SQLx (PostgreSQL)
- **缓存**：redis-rs
- **HTTP客户端**：reqwest
- **认证**：jsonwebtoken
- **日志**：tracing + tracing-subscriber
- **配置**：dotenv + config

## 6. Agent Runtime 设计

### 6.1 架构

```
┌─────────────────────────────────────────────────┐
│           Agent Orchestrator                     │
│  • 会话管理                                       │
│  • 权限策略                                       │
│  • 工具调用编排                                   │
│  • 事件流                                         │
└────────────┬────────────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────────────┐
│       OpenScience Runtime Adapter               │
│  • CLI 封装                                       │
│  • Skill 注入                                     │
│  • MCP 客户端                                     │
│  • 流式输出解析                                   │
└────────────┬────────────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────────────┐
│         Tool Execution Sandbox                  │
│  • Docker 容器                                    │
│  • 网络隔离                                       │
│  • 资源限制（CPU/内存/磁盘）                       │
│  • 超时控制                                       │
└─────────────────────────────────────────────────┘
```

### 6.2 权限策略

#### 权限配置文件（Permission Profile）
1. **read_only**：
   - ✅ 读取文件
   - ✅ 搜索
   - ❌ 写入文件
   - ❌ 执行代码
   - ❌ 网络访问

2. **standard**（默认）：
   - ✅ 读取项目文件
   - ✅ 写入项目文件
   - ✅ 执行代码（沙箱）
   - ✅ 网络访问（白名单）
   - ❌ 系统命令

3. **experimental**：
   - ✅ 标准权限 +
   - ✅ GPU 调度
   - ✅ 长时任务
   - ⚠️ 资源配额加倍

4. **full**（仅管理员）：
   - ✅ 所有权限

### 6.3 事件流

Agent 执行过程中通过 SSE 推送事件：
- `session.started`
- `message.user`：用户消息
- `message.assistant.delta`：Agent 响应流式片段
- `tool.call`：工具调用开始
- `tool.result`：工具调用结果
- `session.completed`
- `session.error`

### 6.4 技术栈
- **运行时**：Bun
- **框架**：Hono
- **数据库**：postgres.js
- **缓存**：redis (Node)
- **流式解析**：eventsource-parser
- **WebSocket**：ws

## 7. 部署架构

### 7.1 Docker Compose（开发/小规模）

```yaml
services:
  - frontend (Next.js)
  - backend (Rust)
  - agent-runtime (Bun)
  - nextcloud (Apache)
  - nextcloud-cron
  - postgres
  - redis
  - minio
  - opensearch
  - nats
  - prometheus
  - grafana
```

### 7.2 Kubernetes（生产）

```
Namespace: research-platform
├── Deployments
│   ├── frontend (3 replicas)
│   ├── backend (5 replicas)
│   ├── agent-runtime (3 replicas)
│   └── nextcloud (2 replicas)
├── StatefulSets
│   ├── postgres (1 primary + 2 replicas)
│   ├── redis (Redis Cluster)
│   └── opensearch (3 nodes)
├── Services
│   ├── frontend-svc (LoadBalancer)
│   ├── backend-svc (ClusterIP)
│   ├── agent-runtime-svc (ClusterIP)
│   └── nextcloud-svc (ClusterIP, internal)
├── Ingress
│   └── platform-ingress (research.example.com)
└── PersistentVolumeClaims
    ├── nextcloud-data
    ├── postgres-data
    └── opensearch-data
```

### 7.3 监控与日志
- **指标采集**：Prometheus
- **可视化**：Grafana
- **日志聚合**：Loki / ELK
- **追踪**：Jaeger / Tempo
- **告警**：AlertManager

## 8. 安全设计

### 8.1 认证与授权
- **JWT**：HS256/RS256
- **Token过期**：Access Token 1h，Refresh Token 7d
- **RBAC**：Role-Based Access Control
  - 租户级角色：admin / member / viewer
  - 项目级角色：owner / admin / researcher / viewer
- **MFA**：TOTP（可选）

### 8.2 数据安全
- **传输加密**：TLS 1.3
- **存储加密**：
  - 数据库：PostgreSQL透明加密（可选）
  - 对象存储：MinIO Server-Side Encryption
- **密钥管理**：HashiCorp Vault / AWS KMS
- **敏感数据脱敏**：审计日志中脱敏PII

### 8.3 Agent 沙箱
- **容器隔离**：Docker/gVisor
- **网络策略**：
  - 内部网络（访问数据库/Redis）
  - 外部网络白名单（OpenAI/Anthropic/HuggingFace）
- **资源限制**：
  - CPU: 2核
  - 内存: 4GB
  - 磁盘: 10GB
  - 超时: 30分钟
- **文件系统**：
  - 只读挂载：项目文件
  - 读写挂载：临时工作区
  - 禁止访问：宿主机文件系统

### 8.4 审计与合规
- **操作审计**：所有写操作记录
- **数据分类**：Public / Internal / Confidential / Restricted
- **保留策略**：
  - 业务数据：90天（可配置）
  - 审计日志：365天
  - 已删除文件：回收站30天
- **GDPR**：
  - 数据导出API
  - 数据删除API（Right to be Forgotten）

## 9. 开发指南

### 9.1 快速开始

```bash
# 1. 克隆仓库
git clone https://github.com/your-org/research-platform.git
cd research-platform

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，填入密钥和API Key

# 3. 启动服务
docker-compose up -d

# 4. 等待服务启动（~2分钟）
docker-compose logs -f

# 5. 初始化数据库
docker-compose exec backend ./scripts/migrate.sh

# 6. 访问平台
# 前端：http://localhost:3000
# API：http://localhost:8000
# Grafana：http://localhost:3001
```

### 9.2 本地开发

```bash
# 前端开发
cd frontend
npm install
npm run dev
# http://localhost:3000

# 后端开发
cd backend
cargo build
cargo run
# http://localhost:8000

# Agent Runtime 开发
cd agent-runtime
bun install
bun dev
# http://localhost:8001
```

### 9.3 测试

```bash
# 前端测试
cd frontend
npm run test

# 后端测试
cd backend
cargo test

# 集成测试
./scripts/integration-test.sh
```

## 10. 路线图

### Phase 1: MVP（4周）
- ✅ 核心架构搭建
- ✅ 用户认证系统
- ✅ 项目管理
- ✅ 文件上传/下载（WebDAV代理）
- ✅ 3个核心智能体（文献/实验/数据）
- ✅ 对话界面

### Phase 2: 增强（4周）
- 🔲 12个智能体全集
- 🔲 实验管理系统
- 🔲 文献导入（PDF/EndNote/Zotero）
- 🔲 知识库（全文检索）
- 🔲 多租户管理后台
- 🔲 配额与计费

### Phase 3: 高级特性（6周）
- 🔲 向量检索RAG
- 🔲 知识图谱
- 🔲 工作流编排
- 🔲 模型训练调度
- 🔲 GPU集群集成
- 🔲 OIDC/SAML

### Phase 4: 企业级（8周）
- 🔲 高可用（K8s）
- 🔲 分布式追踪
- 🔲 多区域部署
- 🔲 灾难恢复
- 🔲 合规认证（SOC2/ISO27001）
- 🔲 SaaS平台上线

## 11. 参考资料

- Nextcloud WebDAV API: https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/
- OpenScience GitHub: https://github.com/synthetic-sciences/openscience
- Axum 框架: https://github.com/tokio-rs/axum
- Next.js 文档: https://nextjs.org/docs
- Bun 文档: https://bun.sh/docs

---

**文档版本**: v1.0.0  
**最后更新**: 2026-07-18  
**维护者**: Hermes Agent (发发)
