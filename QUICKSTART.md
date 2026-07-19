# 🚀 快速开始指南

本指南将帮助您在 5 分钟内启动科研智能体平台。

---

## 📋 前置要求

- **Docker** 20.10+ 
- **Docker Compose** 2.0+
- **8GB+** 可用内存
- **20GB+** 可用磁盘空间

### 验证环境

```bash
docker --version
docker compose version
```

---

## ⚡ 一键启动

### 方法 1：使用快速启动脚本（推荐）

```bash
# 克隆或下载项目后
cd research-platform

# 运行快速启动脚本
./quickstart.sh
```

该脚本会自动：
1. ✅ 检查必要工具
2. ✅ 创建 .env 配置文件
3. ✅ 启动所有服务
4. ✅ 执行健康检查

### 方法 2：手动启动

```bash
# 1. 创建 .env 文件（可选，系统会使用默认值）
cp .env.example .env

# 2. 启动服务
docker-compose up -d

# 3. 查看日志
docker-compose logs -f
```

---

## 🌐 访问平台

服务启动后（约 1-2 分钟），访问：

- **前端界面**: http://localhost:3000
- **后端 API**: http://localhost:8000
- **API 文档**: http://localhost:8000/docs
- **Agent Runtime**: http://localhost:8001

---

## 👤 首次使用

### 1. 注册账号

访问 http://localhost:3000/auth/register

```
租户名称: 我的科研团队
用户名: 张三
邮箱: zhangsan@example.com
密码: YourSecurePassword123
```

### 2. 完成角色引导

注册后会自动跳转到角色引导页面，选择您的角色：
- **研究员 (Researcher)**: 独立科研工作者
- **学生 (Student)**: 博士/硕士研究生
- **PI (Principal Investigator)**: 课题组负责人

### 3. 创建项目

在工作台点击"创建项目"：

```
项目名称: 我的第一个项目
描述: 用于测试平台功能
```

### 4. 启动智能体对话

1. 进入"智能体中心"
2. 选择"OpenScience Agent"
3. 开始对话，例如：
   - "帮我设计一个关于机器学习的实验方案"
   - "总结最近关于 Transformer 的论文"

---

## 📂 文件管理

### 上传文件

1. 进入项目详情页
2. 点击"文件"标签
3. 拖拽或点击上传

支持的文件类型：
- 📄 文档: PDF, DOCX, TXT, MD
- 📊 数据: CSV, XLSX, JSON
- 🖼️ 图片: PNG, JPG, SVG
- 📦 压缩包: ZIP, TAR.GZ

### 文件存储

文件通过 **Nextcloud** 存储，支持：
- ✅ WebDAV 协议访问
- ✅ 版本控制（即将推出）
- ✅ 共享链接（即将推出）

---

## 🔧 常用命令

### 查看服务状态

```bash
docker-compose ps
```

### 查看服务日志

```bash
# 查看所有日志
docker-compose logs -f

# 查看特定服务日志
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f agent-runtime
```

### 重启服务

```bash
# 重启所有服务
docker-compose restart

# 重启特定服务
docker-compose restart backend
```

### 停止服务

```bash
# 停止服务（保留数据）
docker-compose stop

# 停止并删除容器（保留数据）
docker-compose down

# 完全清理（删除数据）
docker-compose down -v
```

### 健康检查

```bash
./health-check.sh
```

### 运行测试

```bash
./test-e2e.sh
```

---

## 🐛 常见问题

### 1. 端口被占用

**问题**: `Error: port is already allocated`

**解决方案**:
```bash
# 查看占用端口的进程
lsof -i :3000
lsof -i :8000

# 修改 docker-compose.yml 中的端口映射
# 或停止占用端口的程序
```

### 2. 服务启动失败

**问题**: 某个服务一直重启

**解决方案**:
```bash
# 查看详细日志
docker-compose logs [service_name]

# 常见原因：
# - 数据库未就绪（等待更长时间）
# - 环境变量配置错误（检查 .env）
# - 端口冲突（修改端口映射）
```

### 3. 前端无法连接后端

**问题**: 前端显示 "Network Error"

**解决方案**:
```bash
# 1. 确认后端服务运行正常
curl http://localhost:8000/health

# 2. 检查前端环境变量
cat frontend/.env.local

# 3. 重启前端服务
docker-compose restart frontend
```

### 4. Agent 无法响应

**问题**: 智能体对话无响应

**可能原因**:
- ❌ 未配置 API Key（OpenAI/Anthropic）
- ❌ Agent Runtime 服务未启动
- ❌ 网络连接问题

**解决方案**:
```bash
# 1. 检查 Agent Runtime 日志
docker-compose logs agent-runtime

# 2. 配置 API Key（可选）
echo "OPENAI_API_KEY=sk-your-key" >> .env
docker-compose restart agent-runtime

# 3. 使用模拟模式（无需 API Key）
# 系统会自动降级到模拟响应
```

---

## 🔐 安全提示

### 生产环境部署

**⚠️ 必须修改以下配置：**

1. **修改默认密码**
   ```bash
   # 编辑 .env 文件
   POSTGRES_PASSWORD=your-strong-password
   JWT_SECRET=your-random-secret-key
   NEXTCLOUD_ADMIN_PASSWORD=your-admin-password
   ```

2. **启用 HTTPS**
   - 使用反向代理（Nginx/Traefik）
   - 配置 SSL 证书（Let's Encrypt）

3. **配置防火墙**
   ```bash
   # 仅开放必要端口
   ufw allow 80/tcp
   ufw allow 443/tcp
   ufw enable
   ```

4. **定期备份**
   ```bash
   # 备份数据库
   docker exec research-platform-postgres-1 pg_dump -U research_platform research_platform > backup.sql
   
   # 备份文件存储
   docker cp research-platform-nextcloud-1:/var/www/html/data ./nextcloud-backup
   ```

---

## 📚 下一步

- 📖 阅读 [完整文档](./README.md)
- 🏗️ 查看 [架构设计](./DESIGN.md)
- 🔧 配置 [开发环境](./DEVELOPMENT.md)
- 🤝 加入 [社区讨论](#)

---

## 💬 获取帮助

- 🐛 [提交 Issue](#)
- 📧 邮箱: support@example.com
- 💬 Discord: [加入社区](#)

---

**祝您使用愉快！** 🎉
