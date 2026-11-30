# Plano: Fase 2 — Pet e Registro de Água

Data: 2026-11-30
Orquestrador: `orchestrator` (`pro`)

## Requisitos cobertos

- **RF-10 (M):** nomear a gota (1–20 caracteres, 4 sugestões) e escolher cor básica (`blue`, `teal`, `lilac`, `orange`).
- **RF-11 (M):** estados do pet calculados no servidor (`happy`, `tired`, `sleepy`, `fainted`, `paused`), com representação própria e alternativa estática sem movimento (`reduceMotion`).
- **RF-12 (M):** vidas (inicia com 2, máximo 4; +1 a cada 7 dias seguidos com registro; perde 1 quando o dia termina sem registro no fuso do usuário).
- **RF-13 (M):** qualquer registro acorda pet desmaiado com 1 vida e evento `wake_up`, mantendo pontos, visuais e histórico.
- **RF-14 (M):** pontos e sequência pelo dia com registro, nunca pela quantidade (`+10` primeiro registro do dia; `+5` meta cumprida uma vez/dia sem premiar acima do teto; `+5` retorno do desmaio).
- **RF-20 (M):** registro com um toque de copo ou garrafa na tela inicial.
- **RF-21 (M):** tamanhos configuráveis de copo e garrafa em ml + padrão (`GET/PUT /v1/containers`).
- **RF-22 (M):** desfazer último registro por 5 s e editar/apagar registros do dia com recálculo do estado do pet.
- **RF-23 (M):** registro retroativo no mesmo dia ou no dia anterior; recusa datas futuras (`FUTURE_DATE`) e anteriores a ontem (`RETRO_LIMIT`).
- **RF-24 / RNF-06 (M):** registro offline com UUID gerado no aparelho, fila em MMKV, atualização otimista (< 100 ms) e `POST /v1/water-logs` idempotente.
- **RF-28 (S, grátis):** bebidas `water`, `tea`, `coffee`, `juice` contam igualmente sem julgamento.
- **RF-30 / RF-31 / RF-32 / RNF-14 (M):** meta diária editável (`500`–`4000` ml, teto `GOAL_MAX_ML` no servidor com `GOAL_ABOVE_CAP`), aviso gentil acima do teto (`safety_cap_reached: true`, 0 pontos extras) e aviso médico na tela Meta do dia.
- **RNF-15 / RNF-20 / RNF-21 / RNF-22:** acessibilidade WCAG AA, i18n `pt-BR`/`en` (default sistema), testes obrigatórios de fuso/virada do dia/horário de verão, logs sem PII.

## Contrato da API (Fase 2 — prefixo `/v1`, Bearer JWT)

- `GET /v1/pet` → `PetResponse` (`id`, `name`, `color`, `state`, `lives`, `max_lives`, `streak`, `days_to_next_life`, `points`, `pause_until`, `needs_setup`, `today: { date, total_ml, goal_ml, logs, last_log_at, safety_cap_ml, safety_cap_reached }`, `pending_events`)
- `PATCH /v1/pet` — `{ name?, color? }` → `PetResponse` (cria/atualiza nome 1..20 chars e cor `blue|teal|lilac|orange`)
- `POST /v1/water-logs` — `{ id: UUID, logged_at: datetime, volume_ml: 1..2000, container: "cup"|"bottle"|"custom", drink: "water"|"tea"|"coffee"|"juice", source: "tap"|"widget"|"shortcut" }` → `201` (ou `200` se idempotente já existente) `{ log, pet, events, points_awarded, duplicate }`
- `GET /v1/water-logs?from=&to=` → `{ items: WaterLogResponse[] }`
- `PATCH /v1/water-logs/{id}` — `{ volume_ml?, logged_at?, container?, drink? }` → `{ log, pet }`
- `DELETE /v1/water-logs/{id}` → `{ deleted_id, pet }`
- `GET /v1/goal` / `PUT /v1/goal` — `{ goal_ml }` → `{ goal_ml, min_goal_ml: 500, safety_cap_ml: 4000, valid_from }` (erro `GOAL_ABOVE_CAP` 422 se acima do teto)
- `GET /v1/containers` / `PUT /v1/containers` — `{ items: [{ kind: "cup"|"bottle", volume_ml, is_default }] }` → `{ items }`

Novos códigos de erro estáveis: `FUTURE_DATE` (422), `RETRO_LIMIT` (422), `GOAL_ABOVE_CAP` (422), `GOAL_BELOW_MIN` (422), `WATER_LOG_NOT_FOUND` (404), `PET_NOT_FOUND` (404).

## Tarefas e modelos

| # | Tarefa | Subagente | Modelo | Motivo | Paralelo |
| --- | --- | --- | --- | --- | --- |
| T2.1 | Contrato Fase 2 (schemas Pydantic `pet`, `water`, `goal`, novos `ErrorCode` e atualização de `docs/api.md`) | `backend-engineer` | `pro` | Contrato da API e regras do pet | Sim (com T2.2) |
| T2.2 | Componente `PetDrop` (estados, eventos, 4 cores, `reduceMotion`) e `HeartsBar` em `app/src/features/pet/components/` + testes | `mobile-engineer` | `flash` | Componente visual puro a partir dos protótipos e tokens | Sim (com T2.1) |
| T2.3 | Backend Fase 2 completo (modelos, migração Alembic, motor `pet-rules`, rotas `pet`/`water`/`goal`/`containers`, export real e testes de fuso/DST/virada/idempotência) | `backend-engineer` | `pro` | Lógica do pet, fuso, idempotência, teto de segurança | Sim (com T2.4) |
| T2.4 | App Fase 2 completo (API client + MMKV fila offline + atualização otimista + telas 3 Nome, 4 Meta, 6 Início, 7 Depois de registrar c/ Desfazer 5s, 8 Outra quantidade, 11 Teto + i18n `pt-BR`/`en` + testes) | `mobile-engineer` | `pro` | Fila offline MMKV, atualização otimista, navegação e acessibilidade | Sim (com T2.3) |
| T2.5 | Revisão independente de QA (backend + app) | `pingo-qa-reviewer` | `pro` | Última barreira | Não |
