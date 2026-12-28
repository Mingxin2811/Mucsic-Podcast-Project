FROM node:24-bookworm-slim AS web-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/frontend/dist /usr/share/nginx/html

FROM node:24-bookworm-slim AS backend
WORKDIR /app/backend
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir /app/data && chown node:node /app/data
COPY backend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY backend/prisma.config.js ./
COPY backend/prisma/schema.prisma ./prisma/
RUN npm run prisma:generate
COPY backend/ ./
COPY docker/start.mjs ./
USER node
CMD ["node", "start.mjs"]
