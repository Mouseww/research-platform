#!/bin/bash
set -e

echo "🧪 研究平台端到端测试"
echo "================================"

BASE_URL="${API_URL:-http://localhost:8080}"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:3001}"

# 颜色输出
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 测试计数器
PASSED=0
FAILED=0

# 测试结果函数
test_passed() {
    echo -e "${GREEN}✓${NC} $1"
    ((PASSED++))
}

test_failed() {
    echo -e "${RED}✗${NC} $1"
    echo -e "  ${RED}错误:${NC} $2"
    ((FAILED++))
}

test_info() {
    echo -e "${YELLOW}ℹ${NC} $1"
}

# 检查服务是否运行
check_service() {
    local url=$1
    local name=$2
    
    test_info "检查 $name 服务..."
    if curl -sf "$url" > /dev/null 2>&1; then
        test_passed "$name 服务运行中"
        return 0
    else
        test_failed "$name 服务未运行" "无法连接到 $url"
        return 1
    fi
}

# 测试 API 端点
test_api() {
    local method=$1
    local endpoint=$2
    local data=$3
    local expected_status=$4
    local description=$5
    
    test_info "测试: $description"
    
    local response
    local status
    
    if [ -n "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X "$method" \
            -H "Content-Type: application/json" \
            -d "$data" \
            "${BASE_URL}${endpoint}")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" \
            "${BASE_URL}${endpoint}")
    fi
    
    status=$(echo "$response" | tail -n 1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$status" = "$expected_status" ]; then
        test_passed "$description (HTTP $status)"
        echo "$body"
        return 0
    else
        test_failed "$description" "期望 HTTP $expected_status, 实际 $status"
        echo "响应: $body"
        return 1
    fi
}

echo ""
echo "======================================"
echo "阶段 1: 基础设施检查"
echo "======================================"
echo ""

check_service "$BASE_URL/health" "后端 API"
check_service "$FRONTEND_URL" "前端"
check_service "http://localhost:8001/health" "Agent 运行时" || true
check_service "http://localhost:5432" "PostgreSQL" || true
check_service "http://localhost:6379" "Redis" || true
check_service "http://localhost:9000/minio/health/live" "MinIO" || true

echo ""
echo "======================================"
echo "阶段 2: 用户认证测试"
echo "======================================"
echo ""

# 生成随机测试用户
TEST_EMAIL="test-$(date +%s)@example.com"
TEST_PASSWORD="TestPass123!"
TEST_NAME="E2E Test User"

test_info "测试用户: $TEST_EMAIL"

# 2.1 用户注册
REGISTER_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"full_name\":\"$TEST_NAME\"}"
REGISTER_RESPONSE=$(test_api "POST" "/api/auth/register" "$REGISTER_DATA" "201" "用户注册")

# 提取 user_id
USER_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
test_info "用户 ID: $USER_ID"

# 2.2 用户登录
LOGIN_DATA="{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\"}"
LOGIN_RESPONSE=$(test_api "POST" "/api/auth/login" "$LOGIN_DATA" "200" "用户登录")

# 提取 access_token
ACCESS_TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"access_token":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -n "$ACCESS_TOKEN" ]; then
    test_passed "获取访问令牌"
    test_info "Token: ${ACCESS_TOKEN:0:20}..."
else
    test_failed "获取访问令牌" "响应中没有 access_token"
fi

# 2.3 获取当前用户信息
test_api_with_auth() {
    local method=$1
    local endpoint=$2
    local data=$3
    local expected_status=$4
    local description=$5
    
    test_info "测试: $description"
    
    local response
    local status
    
    if [ -n "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X "$method" \
            -H "Content-Type: application/json" \
            -H "Authorization: Bearer $ACCESS_TOKEN" \
            -d "$data" \
            "${BASE_URL}${endpoint}")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" \
            -H "Authorization: Bearer $ACCESS_TOKEN" \
            "${BASE_URL}${endpoint}")
    fi
    
    status=$(echo "$response" | tail -n 1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$status" = "$expected_status" ]; then
        test_passed "$description (HTTP $status)"
        echo "$body"
        return 0
    else
        test_failed "$description" "期望 HTTP $expected_status, 实际 $status"
        echo "响应: $body"
        return 1
    fi
}

if [ -n "$ACCESS_TOKEN" ]; then
    test_api_with_auth "GET" "/api/users/me" "" "200" "获取当前用户信息"
fi

echo ""
echo "======================================"
echo "阶段 3: 项目管理测试"
echo "======================================"
echo ""

if [ -n "$ACCESS_TOKEN" ]; then
    # 3.1 创建项目
    PROJECT_DATA="{\"name\":\"E2E Test Project\",\"description\":\"端到端测试项目\",\"visibility\":\"private\"}"
    PROJECT_RESPONSE=$(test_api_with_auth "POST" "/api/projects" "$PROJECT_DATA" "201" "创建项目")
    
    PROJECT_ID=$(echo "$PROJECT_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
    test_info "项目 ID: $PROJECT_ID"
    
    # 3.2 获取项目列表
    test_api_with_auth "GET" "/api/projects" "" "200" "获取项目列表"
    
    # 3.3 获取项目详情
    if [ -n "$PROJECT_ID" ]; then
        test_api_with_auth "GET" "/api/projects/$PROJECT_ID" "" "200" "获取项目详情"
    fi
else
    test_info "跳过项目测试 (无访问令牌)"
fi

echo ""
echo "======================================"
echo "阶段 4: 文件管理测试"
echo "======================================"
echo ""

if [ -n "$ACCESS_TOKEN" ] && [ -n "$PROJECT_ID" ]; then
    # 4.1 创建测试文件
    TEST_FILE="/tmp/e2e-test-file.txt"
    echo "This is a test file for E2E testing" > "$TEST_FILE"
    
    # 4.2 上传文件
    test_info "测试: 上传文件"
    UPLOAD_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST \
        -H "Authorization: Bearer $ACCESS_TOKEN" \
        -F "file=@$TEST_FILE" \
        -F "project_id=$PROJECT_ID" \
        "${BASE_URL}/api/files/upload")
    
    UPLOAD_STATUS=$(echo "$UPLOAD_RESPONSE" | tail -n 1)
    UPLOAD_BODY=$(echo "$UPLOAD_RESPONSE" | head -n -1)
    
    if [ "$UPLOAD_STATUS" = "201" ]; then
        test_passed "上传文件 (HTTP $UPLOAD_STATUS)"
        FILE_ID=$(echo "$UPLOAD_BODY" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
        test_info "文件 ID: $FILE_ID"
    else
        test_failed "上传文件" "期望 HTTP 201, 实际 $UPLOAD_STATUS"
    fi
    
    # 4.3 获取文件列表
    test_api_with_auth "GET" "/api/files?project_id=$PROJECT_ID" "" "200" "获取文件列表"
    
    # 4.4 下载文件
    if [ -n "$FILE_ID" ]; then
        test_info "测试: 下载文件"
        DOWNLOAD_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
            -H "Authorization: Bearer $ACCESS_TOKEN" \
            "${BASE_URL}/api/files/$FILE_ID/download")
        
        if [ "$DOWNLOAD_STATUS" = "200" ]; then
            test_passed "下载文件 (HTTP $DOWNLOAD_STATUS)"
        else
            test_failed "下载文件" "期望 HTTP 200, 实际 $DOWNLOAD_STATUS"
        fi
    fi
    
    # 清理测试文件
    rm -f "$TEST_FILE"
else
    test_info "跳过文件测试 (缺少访问令牌或项目 ID)"
fi

echo ""
echo "======================================"
echo "阶段 5: 智能体测试"
echo "======================================"
echo ""

if [ -n "$ACCESS_TOKEN" ]; then
    # 5.1 获取智能体列表
    test_api_with_auth "GET" "/api/agents" "" "200" "获取智能体列表"
    
    # 5.2 创建会话
    SESSION_DATA="{\"agent_id\":\"openscience-assistant\",\"title\":\"E2E Test Session\"}"
    SESSION_RESPONSE=$(test_api_with_auth "POST" "/api/sessions" "$SESSION_DATA" "201" "创建对话会话")
    
    SESSION_ID=$(echo "$SESSION_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
    test_info "会话 ID: $SESSION_ID"
    
    # 5.3 获取会话列表
    test_api_with_auth "GET" "/api/sessions" "" "200" "获取会话列表"
else
    test_info "跳过智能体测试 (无访问令牌)"
fi

echo ""
echo "======================================"
echo "测试总结"
echo "======================================"
echo ""

TOTAL=$((PASSED + FAILED))
PASS_RATE=$((PASSED * 100 / TOTAL))

echo "总测试数: $TOTAL"
echo -e "${GREEN}通过: $PASSED${NC}"
echo -e "${RED}失败: $FAILED${NC}"
echo "通过率: ${PASS_RATE}%"

echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}🎉 所有测试通过！${NC}"
    exit 0
else
    echo -e "${RED}❌ 有 $FAILED 个测试失败${NC}"
    exit 1
fi
