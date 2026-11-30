---
description: Cria a base do repositório do pin.go (app Expo e API FastAPI vazios, CI e ferramentas de qualidade). Rodar uma vez.
---

# /bootstrap

1. Leia `AGENTS.md`, `.agents/rules/backend.md`, `.agents/rules/mobile.md` e a seção "Dados, integrações e stack" de `docs/scope.md`.
2. Confira na documentação oficial as versões atuais do Expo SDK, React Native, FastAPI e Pydantic antes de fixar versões.
3. Backend em `backend/`: projeto `uv` com FastAPI, Pydantic v2, SQLAlchemy 2.0 assíncrono, Alembic, ARQ, pydantic-settings, ruff, mypy e pytest. Rota `GET /health`. `docker-compose.yml` com Postgres e Redis para desenvolvimento. Um teste que passa.
4. App em `app/`: Expo com TypeScript estrito e Expo Router, Gluestack UI com NativeWind, TanStack Query, i18next (pt-BR), MMKV, SecureStore, ESLint, Prettier e Jest. Tema com os tokens de `design/tokens.md`. Tela inicial vazia com o nome pin.go.
5. Estrutura de pastas igual às regras (`backend/app/<module>/`, `app/src/features/<feature>/`), com `README.md` curto em cada raiz explicando como rodar.
6. CI no GitHub Actions: lint, tipos e testes do backend e do app em cada PR.
7. `.gitignore` e `.env.example` (sem segredos).
8. Rode tudo localmente, confirme que lint, tipos e testes passam e entregue a lista de comandos para o humano subir o ambiente.
