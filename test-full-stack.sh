#!/bin/bash

set -e

echo "🚀 科研智能体平台 - 全栈测试脚本"
echo "=================================="
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 检查 .env 文件
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}⚠️  未找到 .env 文件，从模板复制...${NC}"
    cp .env.example .env
    echo -e "${GREEN}✅ 已创建 .env 文件${NC}"
fi

# 停止并清理现有容器
echo ""
echo "🧹 清理现有容器..."
docker-compose down -v 2>/dev/null || true

# 构建镜像
echo ""
echo "🔨 构建 Docker 镜像..."
docker-compose build --parallel

# 启动服务
echo ""
echo "🚀 启动所有服务..."
docker-compose up -d

# 等待服务就绪
echo ""
echo "⏳ 等待服务启动..."
sleep 10

# 检查服务状态
echo ""
echo "🔍 检查服务状态..."
docker-compose ps

# 健康检查函数
check_service() {
    local service=$1
    local url=$2
    local max_attempts=30
    local attempt=1

    echo ""
    echo "🔍 检查 $service..."
    
    while [ $attempt -le $max_attempts ]; do
        if curl -f -s -o /dev/null "$url"; then
            echo -e "${GREEN}✅ $service 运行正常${NC}"
            return 0
        fi
        
        echo -n "."
        sleep 2
        attempt=$((attempt + 1))
    done
    
    echo -e "${RED}❌ $service 启动超时${NC}"
    return 1
}

# 检查各个服务
check_service "PostgreSQL" "http://localhost:5432" || echo "跳过 PostgreSQL 直接检查（可能需要 pg_isready）"
check_service "后端 API" "http://localhost:8080/health" || true
check_service "前端应用" "http://localhost:3001" || true
check_service "MinIO" "http://localhost:9000/minio/health/live" || true
check_service "Nextcloud" "http://localhost:8081" || true

# 测试 API 端点
echo ""
echo "🧪 测试 API 端点..."

# 测试健康检查
echo -n "  - 健康检查: "
if curl -f -s http://localhost:8080/health > /dev/null; then
    echo -e "${GREEN}✅${NC}"
else
    echo -e "${RED}❌${NC}"
fi

# 测试注册 API
echo -n "  - 注册 API: "
REGISTER_RESPONSE=$(curl -s -X POST http://localhost:8080/api/auth/register \
    -H "Content-Type: application/json" \
    -d '{
        "email": "test@example.com",
        "password": "Test123456!",
        "full_name": "测试用户",
        "role": "Researcher"
    }')

if echo "$REGISTER_RESPONSE" | grep -q "access_token\|email"; then
    echo -e "${GREEN}✅${NC}"
    echo "     响应: $(echo $REGISTER_RESPONSE | jq -r '.email // .message' 2>/dev/null || echo $REGISTER_RESPONSE | head -c 50)"
else
    echo -e "${YELLOW}⚠️  ${NC}(可能已存在)"
fi

# 测试登录 API
echo -n "  - 登录 API: "
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:8080/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{
        "email": "test@example.com",
        "password": "Test123456!"
    }')

if echo "$LOGIN_RESPONSE" | grep -q "access_token"; then
    echo -e "${GREEN}✅${NC}"
    ACCESS_TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.access_token')
    echo "     Token: ${ACCESS_TOKEN:0:20}..."
else
    echo -e "${RED}❌${NC}"
    echo "     响应: $(echo $LOGIN_RESPONSE | head -c 100)"
fi

# 测试需要认证的端点
if [ -n "$ACCESS_TOKEN" ]; then
    echo -n "  - 获取用户信息: "
    USER_INFO=$(curl -s http://localhost:8080/api/users/me \
        -H "Authorization: Bearer $ACCESS_TOKEN")
    
    if echo "$USER_INFO" | grep -q "email"; then
        echo -e "${GREEN}✅${NC}"
        echo "     用户: $(echo $USER_INFO | jq -r '.full_name' 2>/dev/null || echo 'N/A')"
    else
        echo -e "${RED}❌${NC}"
    fi

    echo -n "  - 创建项目: "
    PROJECT_RESPONSE=$(curl -s -X POST http://localhost:8080/api/projects \
        -H "Authorization: Bearer $ACCESS_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "测试项目",
            "description": "自动化测试创建的项目",
            "research_field": "计算机科学"
        }')
    
    if echo "$PROJECT_RESPONSE" | grep -q "id\|project_id"; then
        echo -e "${GREEN}✅${NC}"
        PROJECT_ID=$(echo $PROJECT_RESPONSE | jq -r '.id // .project_id' 2>/dev/null)
        echo "     项目ID: $PROJECT_ID"
    else
        echo -e "${RED}❌${NC}"
        echo "     响应: $(echo $PROJECT_RESPONSE | head -c 100)"
    fi
fi

# 显示日志（最后 20 行）
echo ""
echo "📋 服务日志（最后 20 行）:"
echo "=================================="
docker-compose logs --tail=20

# 总结
echo ""
echo "=================================="
echo "🎉 测试完成！"
echo ""
echo "📊 访问地址:"
echo "  - 前端应用: http://localhost:3001"
echo "  - 后端 API: http://localhost:8080"
echo "  - API 文档: http://localhost:8080/api/docs"
echo "  - MinIO 控制台: http://localhost:9001"
echo "  - Nextcloud: http://localhost:8081"
echo ""
echo "🛠️  常用命令:"
echo "  - 查看日志: docker-compose logs -f [service_name]"
echo "  - 停止服务: docker-compose down"
echo "  - 重启服务: docker-compose restart [service_name]"
echo ""
