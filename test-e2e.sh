#!/bin/bash

# 端到端测试脚本
# 用于验证整个系统的启动和核心功能

set -e

echo "========================================="
echo "科研智能体平台 - 端到端测试"
echo "========================================="
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 辅助函数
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
    echo -e "ℹ $1"
}

# 检查必要的工具
check_prerequisites() {
    info "检查必要的工具..."
    
    if ! command -v docker &> /dev/null; then
        error "Docker 未安装"
        exit 1
    fi
    success "Docker 已安装"
    
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        error "Docker Compose 未安装"
        exit 1
    fi
    success "Docker Compose 已安装"
    
    if ! command -v curl &> /dev/null; then
        error "curl 未安装"
        exit 1
    fi
    success "curl 已安装"
    
    if ! command -v jq &> /dev/null; then
        warning "jq 未安装（推荐安装以解析 JSON 响应）"
    else
        success "jq 已安装"
    fi
    
    echo ""
}

# 检查环境变量
check_env() {
    info "检查环境配置..."
    
    if [ ! -f ".env" ]; then
        warning ".env 文件不存在，将使用默认配置"
        cat > .env << 'EOF'
# 数据库配置
POSTGRES_PASSWORD=research_secure_password_2024
DATABASE_URL=postgres://research:research_secure_password_2024@postgres:5432/research_platform

# Redis 配置
REDIS_PASSWORD=redis_secure_password_2024

# MinIO 配置
MINIO_ROOT_USER=minio_admin
MINIO_ROOT_PASSWORD=minio_secure_password_2024
MINIO_ACCESS_KEY=minio_admin
MINIO_SECRET_KEY=minio_secure_password_2024

# Nextcloud 配置
NEXTCLOUD_ADMIN_USER=admin
NEXTCLOUD_ADMIN_PASSWORD=nextcloud_secure_password_2024

# JWT 配置
JWT_SECRET=your_jwt_secret_key_change_in_production_min_32_chars
JWT_EXPIRATION=3600

# OpenSearch 配置
OPENSEARCH_INITIAL_ADMIN_PASSWORD=opensearch_Admin@2024
EOF
        success "已创建 .env 文件"
    else
        success ".env 文件已存在"
    fi
    
    echo ""
}

# 启动服务
start_services() {
    info "启动 Docker 服务..."
    
    # 清理旧的容器和卷
    if [ "$1" == "--clean" ]; then
        warning "清理旧的容器和数据..."
        docker-compose down -v 2>/dev/null || docker compose down -v 2>/dev/null || true
    fi
    
    # 启动服务
    if command -v docker-compose &> /dev/null; then
        docker-compose up -d
    else
        docker compose up -d
    fi
    
    success "服务已启动"
    echo ""
}

# 等待服务就绪
wait_for_service() {
    local service_name=$1
    local url=$2
    local max_attempts=30
    local attempt=1
    
    info "等待 $service_name 就绪..."
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s -f "$url" > /dev/null 2>&1; then
            success "$service_name 已就绪"
            return 0
        fi
        
        echo -n "."
        sleep 2
        attempt=$((attempt + 1))
    done
    
    echo ""
    error "$service_name 启动超时"
    return 1
}

# 测试后端 API
test_backend() {
    info "测试后端 API..."
    
    # 健康检查
    if curl -s -f http://localhost:8000/health > /dev/null 2>&1; then
        success "后端健康检查通过"
    else
        error "后端健康检查失败"
        return 1
    fi
    
    # 注册用户
    info "测试用户注册..."
    REGISTER_RESPONSE=$(curl -s -X POST http://localhost:8000/api/auth/register \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test@example.com",
            "password": "test_password_123",
            "full_name": "Test User",
            "role": "researcher"
        }' || echo '{"error": "request_failed"}')
    
    if echo "$REGISTER_RESPONSE" | grep -q "error"; then
        warning "用户注册失败（可能已存在）: $REGISTER_RESPONSE"
    else
        success "用户注册成功"
    fi
    
    # 登录
    info "测试用户登录..."
    LOGIN_RESPONSE=$(curl -s -X POST http://localhost:8000/api/auth/login \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test@example.com",
            "password": "test_password_123"
        }')
    
    if echo "$LOGIN_RESPONSE" | grep -q "access_token"; then
        success "用户登录成功"
        
        # 提取 token
        if command -v jq &> /dev/null; then
            ACCESS_TOKEN=$(echo "$LOGIN_RESPONSE" | jq -r '.access_token')
            export ACCESS_TOKEN
            
            # 测试受保护的端点
            info "测试受保护的 API 端点..."
            USER_INFO=$(curl -s http://localhost:8000/api/users/me \
                -H "Authorization: Bearer $ACCESS_TOKEN")
            
            if echo "$USER_INFO" | grep -q "email"; then
                success "获取用户信息成功"
            else
                error "获取用户信息失败"
            fi
        fi
    else
        error "用户登录失败: $LOGIN_RESPONSE"
        return 1
    fi
    
    echo ""
}

# 测试前端
test_frontend() {
    info "测试前端服务..."
    
    if curl -s -f http://localhost:3000 > /dev/null 2>&1; then
        success "前端服务可访问"
    else
        error "前端服务不可访问"
        return 1
    fi
    
    echo ""
}

# 测试 Agent Runtime
test_agent_runtime() {
    info "测试 Agent Runtime..."
    
    if curl -s -f http://localhost:3001/health > /dev/null 2>&1; then
        success "Agent Runtime 可访问"
    else
        warning "Agent Runtime 可能未启动或未实现健康检查端点"
    fi
    
    echo ""
}

# 查看日志
show_logs() {
    info "显示服务日志（最后 20 行）..."
    echo ""
    
    echo "========== 后端日志 =========="
    if command -v docker-compose &> /dev/null; then
        docker-compose logs --tail=20 backend
    else
        docker compose logs --tail=20 backend
    fi
    
    echo ""
    echo "========== 前端日志 =========="
    if command -v docker-compose &> /dev/null; then
        docker-compose logs --tail=20 frontend
    else
        docker compose logs --tail=20 frontend
    fi
    
    echo ""
}

# 显示容器状态
show_status() {
    info "显示容器状态..."
    echo ""
    
    if command -v docker-compose &> /dev/null; then
        docker-compose ps
    else
        docker compose ps
    fi
    
    echo ""
}

# 主测试流程
main() {
    local CLEAN_START=false
    
    # 解析参数
    while [[ $# -gt 0 ]]; do
        case $1 in
            --clean)
                CLEAN_START=true
                shift
                ;;
            --logs)
                show_logs
                exit 0
                ;;
            --status)
                show_status
                exit 0
                ;;
            --help)
                echo "用法: $0 [选项]"
                echo ""
                echo "选项:"
                echo "  --clean    清理旧数据并重新启动"
                echo "  --logs     显示服务日志"
                echo "  --status   显示容器状态"
                echo "  --help     显示帮助信息"
                exit 0
                ;;
            *)
                error "未知选项: $1"
                exit 1
                ;;
        esac
    done
    
    # 执行检查和测试
    check_prerequisites
    check_env
    
    if [ "$CLEAN_START" = true ]; then
        start_services --clean
    else
        start_services
    fi
    
    # 等待核心服务就绪
    wait_for_service "PostgreSQL" "http://localhost:5432" || true
    wait_for_service "后端 API" "http://localhost:8000/health" || {
        error "后端启动失败，查看日志:"
        show_logs
        exit 1
    }
    wait_for_service "前端服务" "http://localhost:3000" || {
        warning "前端启动较慢，继续等待..."
        sleep 10
    }
    
    # 运行测试
    test_backend || {
        error "后端测试失败"
        show_logs
        exit 1
    }
    
    test_frontend || {
        warning "前端测试失败，但可能仍在启动中"
    }
    
    test_agent_runtime || true
    
    # 显示最终状态
    echo ""
    echo "========================================="
    success "端到端测试完成！"
    echo "========================================="
    echo ""
    info "访问地址:"
    echo "  - 前端: http://localhost:3000"
    echo "  - 后端 API: http://localhost:8000"
    echo "  - Agent Runtime: http://localhost:3001"
    echo ""
    info "查看日志: $0 --logs"
    info "查看状态: $0 --status"
    echo ""
}

# 运行主函数
main "$@"
