# Backend TiketKu (Node.js + Express)
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Salin manifest dulu agar layer dependency ter-cache
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev && npm cache clean --force

COPY --chown=node:node src ./src
COPY --chown=node:node sql ./sql
COPY --chown=node:node data ./data

USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:3000/health || exit 1

CMD ["node", "src/index.js"]
