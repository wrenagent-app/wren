# Production image for the Wren server. Railway builds it from server/ (see railway.json).

# Build stage: better-sqlite3 is a native module and may need compiling, which needs python3, make and g++.
FROM node:22-bookworm-slim AS deps
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Runtime stage: same base image (same Node ABI), without the build tools.
FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# The SQLite file lives on a persistent volume mounted at /data.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 WREN_DB=/data/wren.db
EXPOSE 8787
CMD ["node", "src/index.js"]
