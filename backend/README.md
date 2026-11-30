# pin.go Backend (FastAPI)

API FastAPI do pin.go (Python 3.12+, Pydantic v2, SQLAlchemy 2.0 assíncrono, Alembic, ARQ e `uv`).

## Como rodar localmente

```bash
cd backend
cp .env.example .env
docker compose up -d
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

Worker ARQ (opcional para jobs de lembretes e virada do dia):

```bash
cd backend
uv run arq app.core.worker.WorkerSettings
```

## Qualidade e testes

```bash
cd backend
uv run ruff check
uv run mypy
uv run pytest
```
