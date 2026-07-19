#!/bin/bash

# 开发环境快速设置脚本

set -e

echo "======================================"
echo "  科研智能体平台 - 开发环境设置"
echo "======================================"
echo ""

# 检查依赖
echo "📋 检查系统依赖..."
MISSING_DEPS=()

if ! command -v git &> /dev/null; then
    MISSING_DEPS+=("git")
fi

if ! command -v docker &> /dev/null; then
    MISSING_DEPS+=("docker")
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    MISSING_DEPS+=("docker-compose")
fi

if [ ${#MISSING_DEPS[@]} -ne 0 ]; then
    echo "❌ 缺少依赖: ${MISSING_DEPS[*]}"
    echo "请先安装缺少的依赖。"
    exit 1
fi

echo "✅ 系统依赖检查通过"
echo ""

# 可选依赖检查
echo "📋 检查可选依赖 (本地开发)..."
OPTIONAL_DEPS=()

if ! command -v node &> /dev/null; then
    OPTIONAL_DEPS+=("node.js (推荐 v18+)")
fi

if ! command -v npm &> /dev/null; then
    OPTIONAL_DEPS+=("npm")
fi

if ! command -v cargo &> /dev/null; then
    OPTIONAL_DEPS+=("rust (推荐 v1.75+)")
fi

if [ ${#OPTIONAL_DEPS[@]} -ne 0 ]; then
    echo "⚠️  缺少可选依赖: ${OPTIONAL_DEPS[*]}"
    echo "   这些依赖用于本地开发，Docker 环境不需要。"
else
    echo "✅ 可选依赖全部安装"
fi
echo ""

# 环境变量配置
if [ ! -f .env ]; then
    echo "📝 创建 .env 文件..."
    cp .env.example .env
    echo "✅ 已创建 .env 文件"
    echo "⚠️  请根据需要编辑 .env 文件中的配置"
else
    echo "✅ .env 文件已存在"
fi
echo ""

# 安装前端依赖
echo "📦 安装前端依赖..."
if command -v npm &> /dev/null; then
    cd frontend
    npm install --silent
    cd ..
    echo "✅ 前端依赖安装完成"
else
    echo "⏭️  跳过（npm 未安装）"
fi
echo ""

# 安装 Agent Runtime 依赖
echo "📦 安装 Agent Runtime 依赖..."
if command -v npm &> /dev/null; then
    cd agent-runtime
    npm install --silent
    cd ..
    echo "✅ Agent Runtime 依赖安装完成"
else
    echo "⏭️  跳过（npm 未安装）"
fi
echo ""

# 后端依赖检查
echo "📦 检查后端依赖..."
if command -v cargo &> /dev/null; then
    cd backend
    cargo check --quiet > /dev/null 2>&1 && echo "✅ 后端依赖检查通过" || echo "⚠️  后端依赖检查失败"
    cd ..
else
    echo "⏭️  跳过（cargo 未安装）"
fi
echo ""

echo "======================================"
echo "  ✅ 开发环境设置完成！"
echo "======================================"
echo ""
echo "🚀 下一步:"
echo ""
echo "1. 启动所有服务:"
echo "   ./start.sh"
echo ""
echo "2. 或者分别启动服务进行开发:"
echo "   # 后端"
echo "   cd backend && cargo run"
echo ""
echo "   # 前端"
echo "   cd frontend && npm run dev"
echo ""
echo "   # Agent Runtime"
echo "   cd agent-runtime && npm run dev"
echo ""
echo "3. 访问应用:"
echo "   前端:        http://localhost:3000"
echo "   后端 API:    http://localhost:8000"
echo "   Agent 运行时: http://localhost:3001"
echo ""
