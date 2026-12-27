# syntax=docker/dockerfile:1
# 目录交付单元只包含业务包；可单独导出，不附带账号配置、迁移或服务端凭据。
FROM scratch AS catalog-package
COPY catalog_api/ /catalog_api/

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN pip install --no-cache-dir uv

COPY pyproject.toml uv.lock ./
# 只缓存依赖下载；环境继续按锁文件创建，复制安装避免跨缓存挂载点链接。
RUN --mount=type=cache,id=parallellines-uv-py312,target=/root/.cache/uv \
    UV_LINK_MODE=copy uv sync --frozen --no-dev

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
# 现阶段由原 API 进程组装路由，复用一套会话和连接池，不额外启动目录进程。
COPY --from=catalog-package /catalog_api/ ./catalog_api/
# 受控运维命令只读标准输入，不将其他采集工具、批次文件或凭据打包进镜像。
COPY scripts/publish_dongjing.py scripts/dongjing_daily.py ./scripts/

ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
