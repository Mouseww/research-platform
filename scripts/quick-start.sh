#!/bin/bash
set -e

echo "🚀 研究平台快速启动脚本"
echo "================================"

# 检查 .env 文件
if [ ! -f .env ]; then
    echo "📝 创建 .env 文件..."
    cp .env.example .env
    echo "⚠️  请编辑 .env 文件，填入正确的密钥和密码！"
    echo "   特别是以下变量："
    echo "   - JWT_SECRET (至少32字符)"
    echo "   - POSTGRES_PASSWORD"
    echo "   - REDIS_PASSWORD"
    echo "   - MINIO_ACCESS_KEY / MINIO_SECRET_KEY"
    echo ""
    read -p "按 Enter 继续..."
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

# 创建必要的目录
echo "📁 创建数据目录..."
mkdir -p data/{postgres,redis,minio,nextcloud,opensearch,nats}
mkdir -p logs/{backend,agent-runtime}

# 运行数据库迁移（需要先启动 PostgreSQL）
echo "🗄️  启动数据库..."
docker-compose up -d postgres redis

echo "⏳ 等待数据库就绪..."
sleep 10

# 运行迁移
echo "🔄 运行数据库迁移..."
cd backend
if [ -f "target/release/research-platform-backend" ]; then
    DATABASE_URL="postgres://research:$(grep DB_PASSWORD ../.env | cut -d '=' -f2)@localhost:5432/research_platform" \
    cargo sqlx migrate run || echo "⚠️  迁移可能已运行过"
else
    echo "⚠️  后端未编译，跳过迁移"
fi
cd ..

# 启动所有服务
echo "🚢 启动所有服务..."
docker-compose up -d

echo ""
echo "✅ 所有服务已启动！"
echo ""
echo "📍 访问地址："
echo "   - 前端:          http://localhost:3001"
echo "   - 后端 API:      http://localhost:8080"
echo "   - Agent 运行时:  http://localhost:8001"
echo "   - MinIO 控制台:  http://localhost:9001"
echo "   - Grafana:       http://localhost:3002"
echo "   - Prometheus:    http://localhost:9090"
echo ""
echo "📊 查看日志:"
echo "   docker-compose logs -f [服务名]"
echo ""
echo "🛑 停止所有服务:"
echo "   docker-compose down"
echo ""
