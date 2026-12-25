FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY client/package*.json ./
RUN npm ci --no-audit --no-fund
COPY client/ ./
ENV VITE_BACKEND_URL=http://localhost:8000
RUN npm run build

FROM node:24-bookworm-slim AS backend
WORKDIR /app
COPY api/package*.json ./
RUN npm ci --no-audit --no-fund
COPY api/ ./
RUN npm run build
COPY --from=web /web/dist ./public
USER node
EXPOSE 8000
CMD ["node","build/index.js"]
