# Plano: Fase 3 — Vidas e Histórico

Data: 2026-11-30
Orquestrador: `orchestrator` (`pro`)

## Requisitos cobertos

- **RF-12 (M):** job de virada do dia no servidor (ARQ) avaliando perda de vida no fuso do usuário e enfileirando eventos pendentes (`life_lost`), + tela **12 Perdeu uma vida** (`LifeLost.html`).
- **RF-13 (M):** tela **13 Pet desmaiado** (`Fainted.html`) mostrando pontos/visuais/histórico guardados e botão de 1 toque para registrar um copo e acordar o pet com 1 vida.
- **RF-22 (M):** apagar registros de hoje na tela Histórico com Desfazer por 5 s e recálculo do pet.
- **RF-50 (M):** tela **10 Histórico** (`History.html`) com últimos 7 dias (dias com registro, copos e ml contra a meta, dia sem registro marcado, registros de hoje para apagar, aba "30 dias e mais" bloqueada no plano grátis).
- **RNF-13 / RNF-15 / RNF-20 / RNF-21:** textos sem culpa, acessibilidade WCAG AA, i18n `pt-BR`/`en`, testes de fuso e virada do dia no job ARQ.

## Contrato da API (Fase 3 — prefixo `/v1`, Bearer JWT)

1. `GET /v1/history?days=7` (`days` inteiro `1..90`; para plano grátis `days > 7` retorna `403 PREMIUM_REQUIRED`):
   ```json
   {
     "days": 7,
     "goal_ml": 2000,
     "logged_days_count": 6,
     "items": [
       {
         "date": "2026-11-24",
         "total_ml": 1750,
         "logs_count": 5,
         "goal_ml": 2000,
         "has_log": true,
         "goal_met": false,
         "life_lost": false,
         "is_today": false
       }
     ],
     "today_logs": [
       {
         "id": "uuid",
         "logged_at": "2026-11-30T15:02:00-03:00",
         "volume_ml": 250,
         "container": "cup",
         "drink": "water",
         "source": "tap",
         "created_at": "2026-11-30T15:02:00Z"
       }
     ]
   }
   ```
2. `POST /v1/pet/events/ack` — `{ "events": ["life_lost"] }` → `200 PetResponse` (remove os eventos informados de `pet.pending_events` após exibição nas telas 12/13).
3. Job ARQ em `backend/app/pet/jobs.py` (`run_day_rollover_job`) registrado em `WorkerSettings.cron_jobs` e `WorkerSettings.functions`: percorre usuários ativos (não excluídos), aplica `PetService.sync_rollover_and_streak` no fuso de cada usuário (`user.timezone`) de forma idempotente (nunca desconta duas vezes no mesmo dia), atualiza `lives`, `life_loss_days` e `pending_events`.
4. Novo `ErrorCode`: `PREMIUM_REQUIRED` (`403`).

## Tarefas e modelos

| # | Tarefa | Subagente | Modelo | Motivo | Paralelo |
| --- | --- | --- | --- | --- | --- |
| T3.1 | Backend Fase 3: `PREMIUM_REQUIRED`, `GET /v1/history`, `POST /v1/pet/events/ack`, job ARQ de virada do dia, `docs/api.md` e testes de fuso/idempotência | `backend-engineer` | `pro` | Regras de vidas, job de virada do dia e fuso horário | Sim (com T3.2) |
| T3.2 | App Fase 3: `getHistory` / `ackPetEvents`, telas **10 Histórico**, **12 Perdeu uma vida** e **13 Pet desmaiado**, gatilhos na Home + Desfazer 5s no Histórico + i18n `pt-BR`/`en` + testes RNTL | `mobile-engineer` | `pro` | Navegação de eventos pendentes, recálculo otimista e acessibilidade do gráfico | Sim (com T3.1) |
| T3.3 | Revisão independente de QA (backend + app) | `pingo-qa-reviewer` | `pro` | Última barreira | Não |
