# syntax=docker/dockerfile:1
# 目录交付单元只包含业务包；可单独导出，不附带账号配置、迁移或服务端凭据。
FROM scratch AS catalog-package
COPY catalog_api/ /catalog_api/

FROM python:3.12-slim AS platform-base
# 新版通用任务支持从控制挂载读取提醒调度归属。
LABEL io.parallellines.reminders-owner=v1
LABEL io.parallellines.desk-contract=shares-research-v1
LABEL io.parallellines.desk-routing=marker-v1
LABEL io.parallellines.desk-ai=plan-v1
LABEL io.parallellines.desk-reader=read-v1
LABEL io.parallellines.project-routing=v1-pool9
LABEL io.parallellines.entry-cache=v1
LABEL io.parallellines.job-ownership=v1

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN pip install --no-cache-dir uv

COPY pyproject.toml uv.lock ./
# 在可复用的依赖层编译字节码。迁移、API、worker 和只读探针共用同一份，不在启动时重复编译。
RUN --mount=type=cache,id=parallellines-uv-py312,target=/root/.cache/uv \
    UV_LINK_MODE=copy uv sync --frozen --no-dev --compile-bytecode

# slim 标准库独立缓存；业务代码或迁移变化不再使这层失效。
RUN python -m compileall -q -j 2 -x '/(site-packages|test|tests|ensurepip|tkinter|idlelib)/' /usr/local/lib/python3.12

COPY app ./app
# 主站保留登录、评论限频和个人空间接口；私有进程才需要独立数据库权限。
COPY community_api/__init__.py community_api/bridge.py ./community_api/
COPY community_api/space/__init__.py community_api/space/endpoints.py \
    community_api/space/routes.py ./community_api/space/
# 保持现网 7 项独立转发。分享与订阅在明确交接前仍由主站处理，不携带工作台专户配置。
COPY --from=catalog-package /catalog_api/ ./catalog_api/
COPY desk_api/__init__.py desk_api/bridge.py desk_api/endpoints.py \
    desk_api/routes.py desk_api/share_endpoints.py desk_api/research_endpoints.py ./desk_api/
# 交还时只执行平台已冻结的业务实现，不读取独立服务后续的分享与订阅代码。
COPY desk_api/embedded/ ./desk_api/embedded/
# 受控运维命令只读标准输入，不将其他采集工具、批次文件或凭据打包进镜像。
COPY scripts/publish_dongjing.py scripts/dongjing_daily.py ./scripts/

ENV PATH="/app/.venv/bin:$PATH"

# 业务层只生成字节码，不导入应用或执行迁移。
RUN python -m compileall -q -j 2 app catalog_api desk_api community_api

# 单独追加迁移不再使上方整层应用字节码失效。实际升级仍只由 API 启动入口负责。
COPY alembic.ini ./
COPY alembic ./alembic
RUN python -m compileall -q -j 2 alembic

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# 仅显式交接才构建此目标。缺少接管标记时拒绝转交，不在主站回放请求。
FROM platform-base AS community-bridge
ENV COMMUNITY_TRANSPORT=socket

# 既有生产目标继续在主进程服务空间，保持工作台的原有独立转发方式。
FROM platform-base AS platform
COPY community_api/space/service.py community_api/space/comments.py \
    community_api/space/images.py community_api/space/projections.py ./community_api/space/

# 开发和未切流的部署仍按默认目标运行组合路由，不引入私有进程或连接前置要求。
FROM platform AS embedded
COPY desk_api/config.py desk_api/devices.py desk_api/identity.py desk_api/login.py desk_api/todos.py \
    desk_api/weather.py ./desk_api/
