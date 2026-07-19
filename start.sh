#!/bin/bash

# 一键启动脚本
# 用于快速启动所有服务

set -e

echo "🚀 启动科研智能体平台..."
echo ""

# 停止已有服务
echo "📦 停止已有服务..."
docker-compose down 2>/dev/null || true

# 启动所有服务
echo "🔧 启动服务..."
docker-compose up -d --build

# 等待服务就绪
echo "⏳ 等待服务就绪（约30秒）..."
sleep 30

# 健康检查
echo "🏥 执行健康检查..."
./health-check.sh 2>/dev/null || echo "⚠️  健康检查脚本未找到或失败"

echo ""
echo "✅ 启动完成！"
echo ""
echo "访问地址："
echo "  前端: http://localhost:3000"
echo "  后端: http://localhost:8000"
echo "  Agent: http://localhost:8001"
echo ""
