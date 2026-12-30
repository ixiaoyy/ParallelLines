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
USER 10001:10001
RUN python -B -c 'import sys, runner; assert not {"app.main", "app.workers.background_jobs", "app.db.session"} & sys.modules.keys()'
CMD ["python", "-B", "runner.py"]
