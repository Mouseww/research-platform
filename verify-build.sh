#!/bin/bash

set -e

echo "========================================="
echo "科研智能体平台 - 构建验证"
echo "========================================="
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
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
    echo "ℹ $1"
}

# 1. 后端构建检查
info "检查后端 (Rust)..."
cd backend
if cargo check 2>&1 | grep -q "Finished"; then
    success "后端编译成功"
else
    error "后端编译失败"
    exit 1
fi
cd ..

# 2. 前端构建检查
info "检查前端 (Next.js)..."
cd frontend
if npm run build > /dev/null 2>&1; then
    success "前端构建成功"
else
    error "前端构建失败"
    exit 1
fi
cd ..

# 3. Agent Runtime 构建检查
info "检查 Agent Runtime (TypeScript)..."
cd agent-runtime
if npm run build > /dev/null 2>&1; then
    success "Agent Runtime 构建成功"
else
    error "Agent Runtime 构建失败"
    exit 1
fi
cd ..

# 4. Docker 配置检查
info "检查 Docker 配置..."
if docker-compose config --quiet 2>&1; then
    success "docker-compose.yml 配置正确"
else
    error "docker-compose.yml 配置错误"
    exit 1
fi

echo ""
echo "========================================="
success "所有构建检查通过！"
echo "========================================="
