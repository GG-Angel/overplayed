FROM python:3.15-slim

COPY --from=ghcr.io/astral-sh/uv:0.12.0 /uv /bin/

WORKDIR /app

RUN --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=apps/api/pyproject.toml,target=apps/api/pyproject.toml \
    uv sync --locked --no-cache --no-dev --no-install-workspace --package api

RUN --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=apps,target=apps \
    uv sync --locked --no-cache --no-dev --no-editable --package api

COPY apps/api/src ./src
COPY apps/api/alembic ./alembic
COPY apps/api/alembic.ini ./alembic.ini

RUN useradd --uid 1000 --no-create-home appuser
USER 1000

EXPOSE 8080
CMD [".venv/bin/python", "-m", "src.main"]
