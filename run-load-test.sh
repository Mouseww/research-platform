#!/bin/bash

set -e

echo "🔥 科研智能体平台 - 负载测试"
echo "================================"
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 检查 k6 是否安装
if ! command -v k6 &> /dev/null; then
    echo -e "${RED}❌ k6 未安装${NC}"
    echo ""
    echo "请安装 k6："
    echo ""
    echo "macOS:"
    echo "  brew install k6"
    echo ""
    echo "Ubuntu/Debian:"
    echo "  sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69"
    echo "  echo 'deb https://dl.k6.io/deb stable main' | sudo tee /etc/apt/sources.list.d/k6.list"
    echo "  sudo apt-get update"
    echo "  sudo apt-get install k6"
    echo ""
    echo "或使用 Docker:"
    echo "  docker run --rm -i grafana/k6 run - <load-test.js"
    echo ""
    exit 1
fi

# 检查服务是否运行
echo -e "${BLUE}🔍 检查服务状态...${NC}"
if ! curl -f -s http://localhost:8080/health > /dev/null; then
    echo -e "${RED}❌ 后端服务未运行${NC}"
    echo "请先启动服务: docker-compose up -d"
    exit 1
fi
echo -e "${GREEN}✅ 后端服务运行正常${NC}"
echo ""

# 选择测试场景
echo "选择测试场景:"
echo "  1) 轻度测试 (10 并发用户, 1 分钟)"
echo "  2) 中度测试 (50 并发用户, 3 分钟)"
echo "  3) 压力测试 (100 并发用户, 5 分钟)"
echo "  4) 峰值测试 (200 并发用户, 10 分钟)"
echo "  5) 浸泡测试 (30 并发用户, 30 分钟)"
echo "  6) 自定义配置"
echo ""

read -p "请选择 (1-6) [默认: 1]: " choice
choice=${choice:-1}

case $choice in
  1)
    echo -e "${BLUE}🚀 运行轻度测试...${NC}"
    k6 run \
      --vus 10 \
      --duration 1m \
      --out json=test-results-light.json \
      load-test.js
    ;;
  
  2)
    echo -e "${BLUE}🚀 运行中度测试...${NC}"
    k6 run \
      --vus 50 \
      --duration 3m \
      --out json=test-results-medium.json \
      load-test.js
    ;;
  
  3)
    echo -e "${YELLOW}⚠️  运行压力测试（高负载）...${NC}"
    k6 run \
      --vus 100 \
      --duration 5m \
      --out json=test-results-stress.json \
      load-test.js
    ;;
  
  4)
    echo -e "${RED}🔥 运行峰值测试（极限负载）...${NC}"
    k6 run \
      --vus 200 \
      --duration 10m \
      --out json=test-results-spike.json \
      load-test.js
    ;;
  
  5)
    echo -e "${BLUE}⏰ 运行浸泡测试（长时间）...${NC}"
    k6 run \
      --vus 30 \
      --duration 30m \
      --out json=test-results-soak.json \
      load-test.js
    ;;
  
  6)
    read -p "并发用户数 [默认: 10]: " vus
    vus=${vus:-10}
    
    read -p "持续时间（如 1m, 5m, 30s）[默认: 1m]: " duration
    duration=${duration:-1m}
    
    echo -e "${BLUE}🚀 运行自定义测试 (${vus} VUs, ${duration})...${NC}"
    k6 run \
      --vus $vus \
      --duration $duration \
      --out json=test-results-custom.json \
      load-test.js
    ;;
  
  *)
    echo -e "${RED}❌ 无效选择${NC}"
    exit 1
    ;;
esac

# 显示结果摘要
echo ""
echo "================================"
echo -e "${GREEN}✅ 测试完成！${NC}"
echo "================================"
echo ""
echo "结果文件已保存到当前目录"
echo ""
echo "📊 查看详细结果:"
echo "  - JSON 报告: test-results-*.json"
echo ""
echo "💡 建议:"
echo "  - P95 响应时间应 < 500ms"
echo "  - 错误率应 < 5%"
echo "  - 吞吐量应 > 100 req/s"
echo ""
echo "🔍 监控服务资源使用:"
echo "  docker stats"
echo ""
