#!/bin/bash
# OpenScience 启动脚本

cd ~/openscience/backend/cli

# 设置 API Key（从环境变量或 .env 文件读取）
if [ -f ~/.config/openscience/.env ]; then
    export $(grep -v '^#' ~/.config/openscience/.env | xargs)
fi

# 启动 OpenScience 服务
exec bun run src/index.ts serve --port 3003 --print-logs
