---
trigger: glob
globs: "backend/**"
description: Convenções da API FastAPI do pin.go.
---

# Backend (FastAPI)

- Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0 assíncrono, Alembic, ARQ com Redis. Gerenciador: `uv`.
- Estrutura por módulo: `backend/app/<module>/` com `router.py`, `service.py`, `models.py`, `schemas.py`, `ports.py` e `providers/`.
- Módulos do MVP: `auth`, `consent`, `pet`, `water`, `goal`, `reminders`, `export`, `account`. Fase 2: `subscription`, `weather`.
- Ports and Adapters: SDK externo só dentro de `providers/`; cada porta tem um adaptador `Fake` usado nos testes.
- Estado do pet calculado na leitura a partir de `last_log_day`, `pause_until` e `lives` (skill `pet-rules`). Nunca gravar o estado.
- `water_log.id` vem do aparelho (UUID) para o registro offline ser idempotente: POST repetido com o mesmo id não duplica.
- Erros com códigos estáveis em inglês (`GOAL_ABOVE_CAP`, `FUTURE_DATE`, `PREMIUM_REQUIRED`) que o app traduz.
- Plano Premium validado no servidor (tabela `subscription`), nunca confiar no app.
- Qualidade: `ruff`, `mypy --strict` no código novo, `pytest` com `pytest-asyncio`. Testes de fuso e virada do dia são obrigatórios para `pet` e `water`.
- Migrações reversíveis e compatíveis com a versão anterior da API.
- Segredos só por variável de ambiente (`pydantic-settings`), nunca no repositório.
