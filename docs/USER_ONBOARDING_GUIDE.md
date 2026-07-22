# Research Platform 用户引导流程使用文档

## 🎯 完整用户流程

```
注册/登录 → 身份选择 → 知识库上传 → 智能体选择 → ChatGPT式对话
```

---

## 📱 访问地址

- **服务器**: 45.195.216.30
- **前端**: http://45.195.216.30:3001
- **后端 API**: http://45.195.216.30:8082

---

## 🚀 使用步骤

### 1. 注册/登录
访问: http://45.195.216.30:3001/auth/register

```json
POST /api/v1/auth/register
{
  "username": "researcher001",
  "email": "researcher@example.com",
  "password": "SecurePass123",
  "tenant_name": "我的实验室"
}
```

### 2. Onboarding 引导流程
访问: http://45.195.216.30:3001/onboarding

#### 步骤 1: 选择身份
- 🔬 科研人员 — 进行实验研究、数据分析
- 👨‍🏫 课题负责人 — 管理项目、指导团队
- 🎓 研究生 — 学习研究方法、完成课题
- ⚙️ 工程师 — 开发工具、部署系统

#### 步骤 2: 上传知识库（可选）
支持格式:
- 📄 PDF (.pdf)
- 📝 Word (.doc, .docx)
- 📋 Markdown (.md)
- 📊 CSV/Excel (.csv, .xlsx)
- 💻 代码文档 (.py, .js, .go, etc.)

上传的文件将:
1. 存储到 SeaweedFS
2. 向量化并索引到 OpenSearch
3. 在 AI 对话中作为上下文使用

#### 步骤 3: 选择智能体
4种预置 Agent:

**🤖 通用研究助手**
- 文献检索、统计分析、报告撰写
- 适用于: 跨学科研究、综合分析

**🧬 生物学专家**
- UniProt、PDB、BLAST、序列比对
- 适用于: 分子生物学、蛋白质结构、基因分析

**🤖 机器学习专家**
- PyTorch、TensorFlow、AutoML、MLOps
- 适用于: 模型训练、超参调优、实验跟踪

**⚛️ 物理学专家**
- SciPy、SymPy、Matplotlib、数值计算
- 适用于: 数值模拟、理论计算、数据可视化

### 3. ChatGPT 式对话
访问: http://45.195.216.30:3001/agents/chat

#### 界面布局
```
┌──────────────┬────────────────────────────────┐
│  会话列表     │         对话区                  │
│              │                                │
│ 🟢 当前会话   │  User: 请分析这个数据          │
│ Session-1    │  AI: 我来帮你分析...           │
│              │      [工具: Python执行]         │
│ Session-2    │      [结果: 图表展示]          │
│ 昨天         │                                │
│              │  ─────────────────────         │
│ + 新会话      │  [ 输入消息... ] [发送]       │
└──────────────┴────────────────────────────────┘
```

#### 功能特性
- ✅ Markdown 渲染（代码高亮、数学公式）
- ✅ 工具调用可视化（Terminal、Web Search、Code Execute）
- ✅ 会话历史管理
- ✅ 实时流式响应
- ✅ 多模态支持（文本、代码、图片）

---

## 🔧 技术架构

### 后端 API

#### Onboarding API
```bash
# 完成引导
POST /api/v1/onboarding/complete
Authorization: Bearer <JWT>
Content-Type: application/json

{
  "role": "researcher",
  "agent_type": "biology",
  "knowledge_files": ["file1.pdf", "file2.md"]
}
```

#### Agent API
```bash
# 发送消息
POST /api/v1/agent/chat
Authorization: Bearer <JWT>
Content-Type: application/json

{
  "message": "请帮我分析这个蛋白质序列",
  "session_id": "uuid"
}

# 获取会话列表
GET /api/v1/agent/sessions
Authorization: Bearer <JWT>
```

### 前端路由
```
/auth/register       → 注册页面
/auth/login          → 登录页面
/onboarding          → 引导流程（3步）
/agents/chat         → 对话界面
/dashboard           → 控制台
/projects            → 项目管理
```

---

## 🎨 UI 设计特点

### Onboarding 页面
- **渐变背景**: 青色→蓝色
- **进度指示**: 3步可视化（User → Upload → Brain）
- **卡片式选择**: Hover 高亮、选中状态
- **响应式布局**: 移动端友好

### Chat 页面
- **深色侧边栏**: 类似 ChatGPT
- **白色主对话区**: 清晰易读
- **Markdown 支持**: 代码高亮、数学公式
- **工具调用展示**: 带图标的灰色卡片
- **加载动画**: 三点跳动

---

## 🧪 测试流程

### 1. 完整流程测试
```bash
# 1. 注册
curl -X POST http://45.195.216.30:8082/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "test_user",
    "email": "test@example.com",
    "password": "Test123456",
    "tenant_name": "测试实验室"
  }'

# 2. 登录获取 token
TOKEN=$(curl -X POST http://45.195.216.30:8082/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "password": "Test123456"}' \
  | jq -r '.token')

# 3. 完成 Onboarding
curl -X POST http://45.195.216.30:8082/api/v1/onboarding/complete \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "role": "researcher",
    "agent_type": "research"
  }'

# 4. 发送消息
curl -X POST http://45.195.216.30:8082/api/v1/agent/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "你好，请介绍一下你的能力",
    "session_id": "new"
  }'
```

### 2. 浏览器测试
1. 打开 http://45.195.216.30:3001/auth/register
2. 填写注册信息，点击注册
3. 自动跳转到 /onboarding
4. 依次完成三步引导
5. 点击"开始对话"，跳转到 /agents/chat
6. 在输入框输入消息，测试对话

---

## 🔍 故障排查

### 前端无法访问
```bash
# 检查容器状态
docker ps | grep research-frontend

# 查看日志
docker logs research-frontend --tail 50

# 重启前端
cd ~/research-platform && docker-compose restart frontend
```

### 后端 API 报错
```bash
# 检查后端日志
docker logs research-backend --tail 50

# 检查数据库连接
docker exec research-postgres psql -U research -d research_platform -c "SELECT 1;"

# 重启后端
cd ~/research-platform && docker-compose restart backend
```

### OpenScience 未启动
```bash
# 检查服务状态
systemctl status openscience

# 启动服务
systemctl start openscience

# 查看日志
journalctl -u openscience -f
```

---

## 📊 监控和日志

### 容器状态
```bash
cd ~/research-platform
docker-compose ps
```

### 实时日志
```bash
# 前端
docker logs -f research-frontend

# 后端
docker logs -f research-backend

# OpenScience
journalctl -u openscience -f
```

### 健康检查
```bash
# 后端健康检查
curl http://45.195.216.30:8082/health

# 前端访问测试
curl -I http://45.195.216.30:3001

# OpenScience 测试
curl http://localhost:3003
```

---

## 🎉 下一步计划

### Phase 1: 基础集成（已完成）
- ✅ 引导流程 UI
- ✅ ChatGPT 式对话界面
- ✅ 后端 API 路由

### Phase 2: OpenScience 深度集成（进行中）
- ⏳ 真实 OpenScience API 对接
- ⏳ SSE 流式响应
- ⏳ 工具调用可视化

### Phase 3: 知识库功能（本周）
- 📁 文件上传到 SeaweedFS
- 🔍 向量化 + OpenSearch 索引
- 💡 RAG（检索增强生成）

### Phase 4: 生产优化（下周）
- 🔒 SSL 证书（Let's Encrypt）
- 🌐 域名绑定（research.goldras.edu.kg）
- 📈 Prometheus/Grafana 监控
- 🔔 告警通知

---

## 📝 更新日志

### 2026-07-19
- ✅ 创建 Onboarding 页面（3步引导）
- ✅ 创建 Chat 页面（ChatGPT 风格）
- ✅ 后端 API（onboarding + agent）
- ✅ 安装 react-markdown + lucide-react
- ✅ 重建前端 Docker 镜像

---

## 🤝 联系和支持

如遇问题，请检查:
1. Docker 容器是否全部运行
2. 端口是否被占用（3001、8082、3003）
3. 数据库连接是否正常
4. 防火墙规则是否允许
