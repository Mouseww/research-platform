#!/bin/bash

set -e

echo "========================================="
echo "科研智能体平台 - 健康检查"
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

# 检查 Docker 容器状态
info "检查 Docker 容器状态..."
echo ""

containers=("research-platform-backend-1" "research-platform-frontend-1" "research-platform-agent-runtime-1" "research-platform-postgres-1" "research-platform-redis-1")

for container in "${containers[@]}"; do
    if docker ps --format '{{.Names}}' | grep -q "^${container}$"; then
        success "$container 运行中"
    else
        error "$container 未运行"
    fi
done

echo ""
info "检查服务健康端点..."
echo ""

# 检查后端
if curl -sf http://localhost:8000/health > /dev/null 2>&1; then
    response=$(curl -s http://localhost:8000/health)
    success "后端健康检查通过: $response"
else
    error "后端健康检查失败"
fi

# 检查 Agent Runtime
if curl -sf http://localhost:8001/health > /dev/null 2>&1; then
    response=$(curl -s http://localhost:8001/health)
    success "Agent Runtime 健康检查通过: $response"
else
    error "Agent Runtime 健康检查失败"
fi

# 检查前端
if curl -sf http://localhost:3000 > /dev/null 2>&1; then
    success "前端页面可访问"
else
    error "前端页面无法访问"
fi

# 检查数据库连接
echo ""
info "检查数据库连接..."
if docker exec research-platform-postgres-1 pg_isready -U research_platform > /dev/null 2>&1; then
    success "PostgreSQL 连接正常"
else
    error "PostgreSQL 连接失败"
fi

# 检查 Redis
info "检查 Redis 连接..."
if docker exec research-platform-redis-1 redis-cli ping > /dev/null 2>&1; then
    success "Redis 连接正常"
else
    error "Redis 连接失败"
fi

echo ""
echo "========================================="
info "健康检查完成"
echo "========================================="
