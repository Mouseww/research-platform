FROM oven/bun:1 as base

WORKDIR /app

# Runtime deps
COPY package.json ./
RUN bun install

# Keep openai/anthropic only as optional fallback; primary path is OpenScience CLI
RUN bun add @anthropic-ai/sdk openai || true

# Runtime source
COPY src ./src
COPY openscience-config ./openscience-config
COPY openscience-wrapper.sh ./openscience-wrapper.sh
RUN chmod +x /app/openscience-wrapper.sh

# Work dirs
RUN mkdir -p /tmp/openscience /app/openscience-config && chmod 777 /tmp/openscience

# OpenScience is mounted at runtime: /openscience (ro)
ENV OPENSCIENCE_CLI=/openscience/backend/cli/src/index.ts
ENV OPENSCIENCE_CONFIG_DIR=/app/openscience-config
ENV OPENSCIENCE_WORK_DIR=/tmp/openscience
ENV PLATFORM_LLM_BASE_URL=http://backend:8000/v1
# Default: full OpenScience tools. Set OPENSCIENCE_BARE=1 for one-shot replies.
ENV OPENSCIENCE_BARE=0

EXPOSE 3001

CMD ["bun", "run", "src/index.ts"]
