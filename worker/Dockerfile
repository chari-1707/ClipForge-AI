FROM node:22-bookworm-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY worker/package.json ./worker/

RUN npm ci --omit=dev=false --workspace=@clipforge/shared --workspace=@clipforge/db --workspace=@clipforge/worker

# Copy source needed by worker
COPY packages/shared ./packages/shared
COPY packages/db ./packages/db
COPY worker ./worker

RUN npm run generate --workspace=@clipforge/db \
  && npm run build --workspace=@clipforge/worker \
  && mkdir -p /tmp/clipforge

# Run as non-root user
RUN useradd -r -u 1001 -m clipforge \
  && chown -R clipforge:clipforge /app /tmp/clipforge
USER clipforge

ENV NODE_ENV=production
ENV WORKER_TEMP_DIR=/tmp/clipforge
ENV WORKER_HEALTH_PORT=8080

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -sf http://localhost:8080/health || exit 1

CMD ["node", "worker/dist/index.js"]
