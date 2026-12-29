# Stage 1: Build wheels with C compiler and PostgreSQL headers
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt pyproject.toml ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

# Stage 2: Clean slim runtime image without compiler toolchain
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/app

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /wheels /wheels
RUN pip install --no-cache-dir --no-index --find-links=/wheels /wheels/*.whl && \
    rm -rf /wheels

RUN groupadd --gid 1001 --system finflow && \
    useradd --uid 1001 --gid 1001 --system --create-home --shell /usr/sbin/nologin finflow && \
    chown finflow:finflow /app

COPY --chown=finflow:finflow . /app/backend/

USER finflow:finflow

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD ["curl", "-fsS", "http://localhost:8000/health"]

CMD ["/bin/bash", "-Eeuo", "pipefail", "-c", "trap 'printf \"ERROR: backend entrypoint failed at line %s\\n\" \"$LINENO\" >&2' ERR; [[ -f /app/backend/alembic.ini ]] || { printf 'ERROR: missing /app/backend/alembic.ini\\n' >&2; exit 1; }; command -v alembic >/dev/null 2>&1 || { printf 'ERROR: alembic executable not found\\n' >&2; exit 1; }; command -v uvicorn >/dev/null 2>&1 || { printf 'ERROR: uvicorn executable not found\\n' >&2; exit 1; }; alembic -c /app/backend/alembic.ini upgrade head && exec uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --timeout-graceful-shutdown 15"]
