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
LABEL io.parallellines.project=entry io.parallellines.entry-contract=v1
USER 0:0
CMD ["uvicorn", "entry:app", "--uds", "/run/entry/api.sock", "--workers", "1", "--no-proxy-headers", "--no-access-log"]
