# syntax=docker/dockerfile:1
FROM node:22-alpine AS build

WORKDIR /repo

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
# 持久构建器可在锁变化时复用下载缓存；临时 CI runner 仍依赖已有的安装层缓存。
RUN --mount=type=cache,id=parallellines-pnpm-11,target=/pnpm/store \
    pnpm install --filter @parallellines/web... --frozen-lockfile --store-dir=/pnpm/store

COPY apps/web apps/web
# Web 的圣诞树入口复用这两段浏览器逻辑；运行镜像仍仅复制 dist。
COPY apps/wish-tree/utils/music.ts apps/wish-tree/utils/inviteIdentity.ts apps/wish-tree/utils/

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_STATIC_ASSET_BASE_URL=https://img.pingxingxian.space/static/web
ARG VITE_UNIFIED_AUTH_ENABLED=false
ARG VITE_ADMIN_SITE_ENABLED=false
ARG VITE_UMAMI_ANALYTICS_ENABLED=false
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_STATIC_ASSET_BASE_URL=$VITE_STATIC_ASSET_BASE_URL
ENV VITE_UNIFIED_AUTH_ENABLED=$VITE_UNIFIED_AUTH_ENABLED
ENV VITE_ADMIN_SITE_ENABLED=$VITE_ADMIN_SITE_ENABLED
ENV VITE_UMAMI_ANALYTICS_ENABLED=$VITE_UMAMI_ANALYTICS_ENABLED

RUN pnpm --dir apps/web build

FROM nginx:1.27-alpine

ARG SOURCE_REVISION
LABEL org.opencontainers.image.revision=$SOURCE_REVISION

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

EXPOSE 80
