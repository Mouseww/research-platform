#!/bin/bash
set -e

# 科研智能体平台 - 端到端测试脚本
# 测试用户注册、登录、创建项目、上传文件、启动 Agent 等核心流程

API_URL="http://localhost:8000"
AGENT_URL="http://localhost:8001"
FRONTEND_URL="http://localhost:3000"

echo "🧪 开始端到端测试..."

# 颜色输出
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

test_count=0
pass_count=0
fail_count=0

# 测试函数
run_test() {
    local name="$1"
    local command="$2"
    test_count=$((test_count + 1))
    
    echo -n "[$test_count] $name... "
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC}"
        pass_count=$((pass_count + 1))
        return 0
    else
        echo -e "${RED}✗${NC}"
        fail_count=$((fail_count + 1))
        return 1
    fi
}

# 等待服务就绪
echo "⏳ 等待服务启动..."
timeout=60
elapsed=0

while [ $elapsed -lt $timeout ]; do
    if curl -s "$API_URL/health" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} 后端服务就绪"
        break
    fi
    sleep 2
    elapsed=$((elapsed + 2))
done

if [ $elapsed -ge $timeout ]; then
    echo -e "${RED}✗ 后端服务启动超时${NC}"
    exit 1
fi

# Agent Runtime 健康检查
if curl -s "$AGENT_URL/health" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Agent Runtime 就绪"
else
    echo -e "${YELLOW}⚠ Agent Runtime 未启动（非阻塞）${NC}"
fi

# 前端健康检查
if curl -s "$FRONTEND_URL" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} 前端服务就绪"
else
    echo -e "${YELLOW}⚠ 前端服务未启动（非阻塞）${NC}"
fi

echo ""
echo "🧪 开始 API 测试..."
echo "===================="

# 生成随机用户数据
RANDOM_USER="testuser_$(date +%s)"
USER_EMAIL="${RANDOM_USER}@example.com"
USER_PASSWORD="TestPass123!"

# 1. 测试用户注册
echo ""
echo "📝 测试 1: 用户注册"
REGISTER_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/register" \
    -H "Content-Type: application/json" \
    -d "{
        \"email\": \"$USER_EMAIL\",
        \"password\": \"$USER_PASSWORD\",
        \"full_name\": \"Test User\",
        \"tenant_name\": \"Test Lab\"
    }")

if echo "$REGISTER_RESPONSE" | grep -q "access_token"; then
    echo -e "${GREEN}✓${NC} 用户注册成功"
    ACCESS_TOKEN=$(echo "$REGISTER_RESPONSE" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4)
    USER_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"user_id":"[^"]*"' | cut -d'"' -f4)
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 用户注册失败"
    echo "响应: $REGISTER_RESPONSE"
    fail_count=$((fail_count + 1))
    exit 1
fi
test_count=$((test_count + 1))

# 2. 测试用户登录
echo ""
echo "🔐 测试 2: 用户登录"
LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d "{
        \"email\": \"$USER_EMAIL\",
        \"password\": \"$USER_PASSWORD\"
    }")

if echo "$LOGIN_RESPONSE" | grep -q "access_token"; then
    echo -e "${GREEN}✓${NC} 用户登录成功"
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 用户登录失败"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 3. 测试获取当前用户信息
echo ""
echo "👤 测试 3: 获取用户信息"
USER_INFO=$(curl -s -X GET "$API_URL/api/users/me" \
    -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$USER_INFO" | grep -q "$USER_EMAIL"; then
    echo -e "${GREEN}✓${NC} 获取用户信息成功"
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 获取用户信息失败"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 4. 测试创建项目
echo ""
echo "📁 测试 4: 创建项目"
PROJECT_RESPONSE=$(curl -s -X POST "$API_URL/api/projects" \
    -H "Authorization: Bearer $ACCESS_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "测试项目",
        "description": "这是一个端到端测试项目",
        "metadata": {"type": "test"}
    }')

if echo "$PROJECT_RESPONSE" | grep -q "id"; then
    echo -e "${GREEN}✓${NC} 创建项目成功"
    PROJECT_ID=$(echo "$PROJECT_RESPONSE" | grep -o '"id":"[^"]*"' | cut -d'"' -f4)
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 创建项目失败"
    echo "响应: $PROJECT_RESPONSE"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 5. 测试列出项目
echo ""
echo "📋 测试 5: 列出项目"
PROJECTS_LIST=$(curl -s -X GET "$API_URL/api/projects" \
    -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$PROJECTS_LIST" | grep -q "测试项目"; then
    echo -e "${GREEN}✓${NC} 列出项目成功"
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 列出项目失败"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 6. 测试文件上传
echo ""
echo "📤 测试 6: 文件上传"
TEST_FILE="/tmp/test_upload.txt"
echo "这是一个测试文件" > "$TEST_FILE"

UPLOAD_RESPONSE=$(curl -s -X POST "$API_URL/api/files/upload" \
    -H "Authorization: Bearer $ACCESS_TOKEN" \
    -F "file=@$TEST_FILE" \
    -F "project_id=$PROJECT_ID")

if echo "$UPLOAD_RESPONSE" | grep -q "id"; then
    echo -e "${GREEN}✓${NC} 文件上传成功"
    FILE_ID=$(echo "$UPLOAD_RESPONSE" | grep -o '"id":"[^"]*"' | cut -d'"' -f4)
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 文件上传失败"
    echo "响应: $UPLOAD_RESPONSE"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 7. 测试列出文件
echo ""
echo "📄 测试 7: 列出文件"
FILES_LIST=$(curl -s -X GET "$API_URL/api/files?project_id=$PROJECT_ID" \
    -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$FILES_LIST" | grep -q "test_upload.txt"; then
    echo -e "${GREEN}✓${NC} 列出文件成功"
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 列出文件失败"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 8. 测试获取可用 Agent
echo ""
echo "🤖 测试 8: 获取可用 Agent"
AGENTS_LIST=$(curl -s -X GET "$API_URL/api/agents/available" \
    -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$AGENTS_LIST" | grep -q "openscience"; then
    echo -e "${GREEN}✓${NC} 获取 Agent 列表成功"
    pass_count=$((pass_count + 1))
else
    echo -e "${YELLOW}⚠${NC} 未找到可用 Agent（可能需要配置）"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 9. 测试创建 Agent 会话
echo ""
echo "💬 测试 9: 创建 Agent 会话"
SESSION_RESPONSE=$(curl -s -X POST "$API_URL/api/agents/sessions" \
    -H "Authorization: Bearer $ACCESS_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{
        \"agent_type\": \"openscience\",
        \"project_id\": \"$PROJECT_ID\",
        \"config\": {}
    }")

if echo "$SESSION_RESPONSE" | grep -q "id"; then
    echo -e "${GREEN}✓${NC} 创建会话成功"
    SESSION_ID=$(echo "$SESSION_RESPONSE" | grep -o '"id":"[^"]*"' | cut -d'"' -f4)
    pass_count=$((pass_count + 1))
else
    echo -e "${RED}✗${NC} 创建会话失败"
    echo "响应: $SESSION_RESPONSE"
    fail_count=$((fail_count + 1))
fi
test_count=$((test_count + 1))

# 清理
rm -f "$TEST_FILE"

# 输出测试总结
echo ""
echo "===================="
echo "📊 测试总结"
echo "===================="
echo "总测试数: $test_count"
echo -e "${GREEN}通过: $pass_count${NC}"
echo -e "${RED}失败: $fail_count${NC}"

if [ $fail_count -eq 0 ]; then
    echo ""
    echo -e "${GREEN}🎉 所有测试通过！系统运行正常。${NC}"
    exit 0
else
    echo ""
    echo -e "${YELLOW}⚠️  部分测试失败，请检查日志。${NC}"
    exit 1
fi
