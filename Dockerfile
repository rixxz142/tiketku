# Image satu-service untuk deploy PaaS (Railway/Render).
# React di-build lalu disajikan oleh Express, sehingga cukup 1 service + 1 Postgres.
# Untuk lokal tetap pakai compose.yml (3 service terpisah).

FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci || npm install
COPY frontend/ ./
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production STATIC_DIR=/app/public
COPY backend/package.json backend/package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev && npm cache clean --force
COPY --chown=node:node backend/src ./src
COPY --chown=node:node backend/sql ./sql
COPY --chown=node:node backend/data ./data
COPY --from=web --chown=node:node /web/dist ./public
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
