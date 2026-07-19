#!/bin/bash
set -e

echo "🚀 科研智能体平台 - 快速启动脚本"
echo "=================================="

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo "❌ 错误: 未安装 Docker"
    echo "请访问 https://docs.docker.com/get-docker/ 安装 Docker"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ 错误: 未安装 Docker Compose"
    echo "请访问 https://docs.docker.com/compose/install/ 安装 Docker Compose"
    exit 1
fi

echo "✅ Docker 和 Docker Compose 已安装"

# 检查 .env 文件
if [ ! -f .env ]; then
    echo "⚠️  未找到 .env 文件，复制 .env.example..."
    cp .env.example .env
    echo "✅ 已创建 .env 文件"
    echo ""
    echo "⚠️  警告: 请编辑 .env 文件，修改默认密码后再启动!"
    echo "   vi .env  # 或使用你喜欢的编辑器"
    echo ""
    read -p "是否现在编辑 .env? (y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        ${EDITOR:-vi} .env
    else
        echo "请记得稍后编辑 .env 文件后再运行 docker-compose up -d"
        exit 0
    fi
fi

echo ""
echo "📦 构建并启动所有服务..."
docker-compose up -d --build

echo ""
echo "⏳ 等待服务启动..."
sleep 5

echo ""
echo "📊 服务状态:"
docker-compose ps

echo ""
echo "✅ 启动完成!"
echo ""
echo "🌐 访问地址:"
echo "   前端:      http://localhost:3000"
echo "   后端 API:  http://localhost:8000"
echo "   Nextcloud: http://localhost:8080"
echo "   MinIO:     http://localhost:9001"
echo ""
echo "📝 查看日志:"
echo "   docker-compose logs -f"
echo ""
echo "🛑 停止服务:"
echo "   docker-compose down"
echo ""
echo "🔍 首次使用建议:"
echo "   1. 访问 http://localhost:3000/auth/register 注册账号"
echo "   2. 完成角色引导流程"
echo "   3. 创建你的第一个项目"
echo "   4. 开始使用 AI 智能体!"
