#!/bin/bash

set -e

echo "========================================="
echo "科研智能体平台 - 快速启动"
echo "========================================="
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

success() {
    echo -e "${GREEN}✓${NC} $1"
}

error() {
    echo -e "${RED}✗${NC} $1"
}

warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

# 检查必要工具
info "检查必要工具..."

if ! command -v docker &> /dev/null; then
    error "Docker 未安装，请先安装 Docker"
    exit 1
fi

if ! docker compose version &> /dev/null && ! command -v docker-compose &> /dev/null; then
    error "Docker Compose 未安装，请先安装 Docker Compose"
    exit 1
fi

success "必要工具已就绪"

# 检查端口
info "检查端口占用..."
ports=(3000 8000 8001 5432 6379)
for port in "${ports[@]}"; do
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1 || netstat -tuln 2>/dev/null | grep -q ":$port "; then
        warning "端口 $port 已被占用"
    fi
done

# 创建 .env 文件（如果不存在）
if [ ! -f .env ]; then
    info "创建默认 .env 配置文件..."
    cat > .env << 'ENVEOF'
# 数据库配置
POSTGRES_USER=research_platform
POSTGRES_PASSWORD=research_platform_password_2026
POSTGRES_DB=research_platform
DATABASE_URL=postgresql://research_platform:research_platform_password_2026@postgres:5432/research_platform

# Redis 配置
REDIS_URL=redis://redis:6379

# Nextcloud 配置
NEXTCLOUD_URL=http://nextcloud
NEXTCLOUD_ADMIN_USER=admin
NEXTCLOUD_ADMIN_PASSWORD=admin_password_2026
NEXTCLOUD_TRUSTED_DOMAINS=localhost nextcloud

# JWT 密钥（生产环境请修改）
JWT_SECRET=your-super-secret-jwt-key-change-in-production-2026

# API Keys（可选，用于 AI Agent）
# OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...

# 后端配置
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000

# Agent Runtime 配置
AGENT_RUNTIME_PORT=8001

# 前端配置
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_AGENT_RUNTIME_URL=http://localhost:8001
ENVEOF
    success ".env 文件已创建"
else
    info ".env 文件已存在，跳过创建"
fi

# 构建和启动服务
info "启动服务（首次启动可能需要几分钟下载镜像）..."
echo ""

if docker compose up -d --build; then
    success "服务启动成功！"
else
    error "服务启动失败"
    exit 1
fi

echo ""
info "等待服务就绪..."
sleep 5

# 健康检查
info "检查服务健康状态..."

check_service() {
    local name=$1
    local url=$2
    local max_attempts=30
    local attempt=0

    while [ $attempt -lt $max_attempts ]; do
        if curl -sf "$url" > /dev/null 2>&1; then
            success "$name 服务已就绪"
            return 0
        fi
        attempt=$((attempt + 1))
        sleep 2
    done

    warning "$name 服务启动超时，请检查日志"
    return 1
}

check_service "后端" "http://localhost:8000/health"
check_service "Agent Runtime" "http://localhost:8001/health"
check_service "前端" "http://localhost:3000"

echo ""
echo "========================================="
success "平台启动完成！"
echo "========================================="
echo ""
echo "访问地址："
echo "  🌐 前端界面: http://localhost:3000"
echo "  🔧 后端 API: http://localhost:8000"
echo "  🤖 Agent Runtime: http://localhost:8001"
echo ""
echo "默认测试账号（启动后需要先注册）："
echo "  📧 邮箱: admin@example.com"
echo "  🔑 密码: Admin123456"
echo ""
echo "常用命令："
echo "  查看日志: docker-compose logs -f [service]"
echo "  停止服务: docker-compose down"
echo "  重启服务: docker-compose restart"
echo "  完全清理: docker-compose down -v"
echo ""
warning "生产环境部署前，请修改 .env 文件中的密码和密钥！"
echo ""
