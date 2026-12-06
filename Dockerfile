# syntax=docker/dockerfile:1

# ---------- base: Node 24 + pnpm (via corepack, versi dari packageManager) ----------
FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    TZ=Asia/Makassar
RUN apk upgrade --no-cache && apk add --no-cache tzdata && corepack enable
WORKDIR /app

# ---------- deps: install semua dependensi workspace (layer di-cache) ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ---------- dev: dipakai compose.yaml (source disinkron oleh `docker compose watch`) ----------
FROM deps AS dev
COPY . .
ENV NODE_ENV=development

# ---------- build: build web (vite) + api (tsup) ----------
FROM dev AS build
ENV NODE_ENV=production
RUN pnpm build

# ---------- prod: image runtime kecil, satu proses melayani API + SPA ----------
FROM base AS prod
ENV NODE_ENV=production \
    WEB_DIST=/app/apps/web/dist
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter @reparasi/api
COPY --from=build /app/apps/api/dist apps/api/dist
COPY apps/api/assets apps/api/assets
COPY --from=build /app/apps/web/dist apps/web/dist
RUN mkdir -p storage/parts storage/logs && chown -R node:node storage
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "apps/api/dist/server.js"]
