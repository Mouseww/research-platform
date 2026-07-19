#!/bin/bash

set -e

echo "🚀 启动科研智能体平台..."

# 检查 .env 文件
if [ ! -f .env ]; then
    echo "⚠️  .env 文件不存在，从 .env.example 复制..."
    cp .env.example .env
    echo "✅ 已创建 .env 文件，请根据需要修改配置"
fi

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker 未安装，请先安装 Docker"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ docker-compose 未安装，请先安装 docker-compose"
    exit 1
fi

echo "📦 启动服务容器..."
docker-compose up -d postgres redis

echo "⏳ 等待数据库就绪..."
sleep 10

echo "🔨 构建后端..."
cd backend
if [ ! -f "Cargo.lock" ]; then
    cargo build --release
fi
cd ..

echo "🎨 安装前端依赖..."
cd frontend
if [ ! -d "node_modules" ]; then
    npm install
fi
cd ..

echo "🤖 安装 Agent Runtime 依赖..."
cd agent-runtime
if [ ! -d "node_modules" ]; then
    bun install || npm install
fi
cd ..

echo ""
echo "✅ 平台启动成功！"
echo ""
echo "📝 访问地址:"
echo "   - 前端: http://localhost:3000"
echo "   - 后端 API: http://localhost:8000"
echo "   - Agent Runtime: http://localhost:3001"
echo ""
echo "🔧 开发模式运行命令:"
echo "   - 后端: cd backend && cargo run"
echo "   - 前端: cd frontend && npm run dev"
echo "   - Agent Runtime: cd agent-runtime && bun run dev"
echo ""
echo "🐳 Docker Compose 命令:"
echo "   - 查看日志: docker-compose logs -f [service]"
echo "   - 停止服务: docker-compose down"
echo "   - 重启服务: docker-compose restart [service]"
echo ""
