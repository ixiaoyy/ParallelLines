# syntax=docker/dockerfile:1
FROM python:3.12-slim AS dependencies
WORKDIR /app
RUN pip install --no-cache-dir uv
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,id=parallellines-uv-py312,target=/root/.cache/uv \
    UV_LINK_MODE=copy uv sync --frozen --no-dev

FROM python:3.12-slim
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY --from=dependencies /app/.venv /app/.venv
COPY source/ ./
ARG PROJECT_NAME
ARG PROJECT_REVISION
ENV PROJECT_NAME=$PROJECT_NAME PROJECT_REVISION=$PROJECT_REVISION
LABEL io.parallellines.project=$PROJECT_NAME org.opencontainers.image.revision=$PROJECT_REVISION
USER 10001:10001
CMD ["uvicorn", "project_service:app", "--uds", "/run/project/api.sock", "--workers", "1", "--no-proxy-headers", "--no-access-log"]
