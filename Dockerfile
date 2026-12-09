FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/construir.db BACKUP_DIR=/data/backups UPLOADS_DIR=/data/uploads
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY server.ts ./
COPY server ./server
COPY shared ./shared
COPY scripts ./scripts
USER node
EXPOSE 3000
CMD ["npm","start"]
