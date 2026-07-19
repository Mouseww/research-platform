FROM oven/bun:1 as base

WORKDIR /app

# 复制依赖文件
COPY package.json ./

# 安装依赖
RUN bun install

# 复制源代码
COPY src ./src

EXPOSE 3001

CMD ["bun", "run", "src/index.ts"]
