#!/bin/bash

# 科研智能体平台 - 快速启动和健康检查脚本
# 用途: 一键启动所有服务并验证健康状态

set -e

# 颜色定义
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 打印带颜色的消息
print_info() {
    echo -e "${BLUE}ℹ ${1}${NC}"
}

print_success() {
    echo -e "${GREEN}✔ ${1}${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ ${1}${NC}"
}

print_error() {
    echo -e "${RED}✖ ${1}${NC}"
}

# 检查必要的工具
check_dependencies() {
    print_info "检查依赖工具..."
    
    local missing_deps=()
    
    if ! command -v docker &> /dev/null; then
        missing_deps+=("docker")
    fi
    
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        missing_deps+=("docker-compose")
    fi
    
    if [ ${#missing_deps[@]} -ne 0 ]; then
        print_error "缺少以下依赖: ${missing_deps[*]}"
        print_info "请先安装 Docker 和 Docker Compose"
        exit 1
    fi
    
    print_success "依赖工具检查通过"
}

# 检查环境变量文件
check_env_files() {
    print_info "检查环境变量文件..."
    
    if [ ! -f .env ]; then
        print_warning ".env 文件不存在，从示例创建..."
        if [ -f .env.example ]; then
            cp .env.example .env
            print_success "已创建 .env 文件，请根据需要修改配置"
        else
            print_error ".env.example 文件不存在"
            exit 1
        fi
    else
        print_success "环境变量文件存在"
    fi
}

# 启动服务
start_services() {
    print_info "启动服务..."
    
    # 使用 docker compose 或 docker-compose
    if docker compose version &> /dev/null; then
        COMPOSE_CMD="docker compose"
    else
        COMPOSE_CMD="docker-compose"
    fi
    
    $COMPOSE_CMD up -d
    
    print_success "服务启动命令已执行"
}

# 等待服务就绪
wait_for_services() {
    print_info "等待服务启动 (最多 120 秒)..."
    
    local max_wait=120
    local wait_time=0
    local sleep_interval=5
    
    while [ $wait_time -lt $max_wait ]; do
        # 检查后端健康状态
        if curl -sf http://localhost:8000/health > /dev/null 2>&1; then
            print_success "后端服务已就绪"
            return 0
        fi
        
        sleep $sleep_interval
        wait_time=$((wait_time + sleep_interval))
        echo -n "."
    done
    
    echo ""
    print_warning "服务启动超时，请检查日志"
    return 1
}

# 显示服务状态
show_status() {
    print_info "服务状态："
    echo ""
    
    # 使用 docker compose 或 docker-compose
    if docker compose version &> /dev/null; then
        docker compose ps
    else
        docker-compose ps
    fi
    
    echo ""
}

# 显示访问信息
show_access_info() {
    print_success "========================================="
    print_success "科研智能体平台启动成功！"
    print_success "========================================="
    echo ""
    print_info "访问地址："
    echo "  前端: http://localhost:3000"
    echo "  后端API: http://localhost:8000"
    echo "  健康检查: http://localhost:8000/health"
    echo ""
    print_info "查看日志："
    echo "  所有服务: docker-compose logs -f"
    echo "  前端: docker-compose logs -f frontend"
    echo "  后端: docker-compose logs -f backend"
    echo ""
    print_info "停止服务："
    echo "  docker-compose down"
    echo ""
}

# 主函数
main() {
    echo ""
    print_info "========================================="
    print_info "科研智能体平台 - 快速启动脚本"
    print_info "========================================="
    echo ""
    
    check_dependencies
    check_env_files
    start_services
    
    if wait_for_services; then
        show_status
        show_access_info
    else
        print_error "服务启动失败，请检查日志："
        echo "  docker-compose logs"
        exit 1
    fi
}

# 执行主函数
main
