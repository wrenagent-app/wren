# Production image for the Wren server. Railway builds it from server/ (see railway.json).
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
# The SQLite file lives on a persistent volume mounted at /data.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 WREN_DB=/data/wren.db
EXPOSE 8787
CMD ["node", "src/index.js"]
