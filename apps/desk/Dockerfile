# syntax=docker/dockerfile:1
FROM node:22-alpine AS build

WORKDIR /desk
RUN corepack enable && corepack prepare pnpm@11.1.1 --activate

COPY apps/desk/package.json apps/desk/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=parallellines-desk-pnpm-11,target=/pnpm/store \
    pnpm install --store-dir=/pnpm/store

COPY apps/desk ./
# 工作台引用已有的主站品牌资源；独立镜像仍不复制主站代码或其他静态文件。
COPY apps/web/public/favicon.png apps/web/public/apple-touch-icon.png apps/web/public/app-icon-192.png apps/web/public/logo-lines-mark.png /web/public/
ARG VITE_DESK_BASE=/desk/
ARG VITE_UMAMI_ANALYTICS_ENABLED=false
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_RESUME_ENTRY_ENABLED=false
ARG VITE_DESK_SEARCH_WEATHER=1
ENV VITE_DESK_BASE=$VITE_DESK_BASE
ENV VITE_UMAMI_ANALYTICS_ENABLED=$VITE_UMAMI_ANALYTICS_ENABLED
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_RESUME_ENTRY_ENABLED=$VITE_RESUME_ENTRY_ENABLED
ENV VITE_DESK_SEARCH_WEATHER=$VITE_DESK_SEARCH_WEATHER
# The hosted Desk is not a browser extension; keep these files in source only.
RUN pnpm run build \
    && node scripts/check-initial-assets.mjs \
    && rm -f dist-desk/manifest.json dist-desk/popup.html dist-desk/popup.js dist-desk/sw.js \
    && rm -rf dist-desk/workbox

FROM nginx:1.27-alpine
ARG SOURCE_REVISION
LABEL org.opencontainers.image.revision=$SOURCE_REVISION

# 静态容器不持有证书、账号或数据库；通过共享网关挂载至 pingxingxian.space/desk 或根首页。
COPY apps/desk/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /desk/dist-desk /usr/share/nginx/html
# 生产版本标记随 HTML 交付，供网关回读；无源码版本的普通构建保持原样。
RUN if [ -n "$SOURCE_REVISION" ]; then \
      set -eu; \
      case "$SOURCE_REVISION" in *[!0-9a-f]*) exit 1 ;; esac; \
      test "${#SOURCE_REVISION}" -eq 40; \
      page=/usr/share/nginx/html/index.html; \
      sed -i "s|<head>|<head><meta name=\"desk-revision\" content=\"$SOURCE_REVISION\">|" "$page"; \
      grep -Fq "<meta name=\"desk-revision\" content=\"$SOURCE_REVISION\">" "$page"; \
    fi
EXPOSE 80
