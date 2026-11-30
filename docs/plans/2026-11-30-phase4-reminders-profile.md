# Plano: Fase 4 — Lembretes e Perfil Completo

Data: 2026-11-30
Orquestrador: `orchestrator` (`pro`)

## Requisitos cobertos

- **RF-40 (M):** criar lembretes em horários fixos ou intervalo entre dois horários (`GET/PUT /v1/reminders`) e registrar token Expo Push (`POST /v1/push-tokens`).
- **RF-41 (M):** horário silencioso ("Não incomodar") e opção de desligar avisos; nenhum aviso de vida sai de madrugada (`22:00`–`08:00` ou durante horário silencioso).
- **RF-42 (M):** limite máximo de 6 avisos por dia aplicado no servidor; nenhum aviso enviado depois que o pet desmaia (`lives == 0`) ou está pausado.
- **RF-43 (M):** textos de aviso sempre gentis e sem culpa, nunca citando corpo, peso, aparência ou "alimentar".
- **RF-21 / RF-30 / RF-32 (M):** edição completa de Meta diária, Copo e garrafa (tamanhos e padrão) e Fuso horário diretamente pela Tela 14 Perfil (`PATCH /v1/me`).
- **RNF-15 / RNF-18 / RNF-20 / RNF-22:** acessibilidade WCAG AA, sem localização em segundo plano, i18n `pt-BR`/`en`, logs sem PII.

## Contrato da API (Fase 4 — prefixo `/v1`, Bearer JWT)

- `GET /v1/reminders` → `ReminderSettingsResponse`:
  `{ enabled, kind: "fixed"|"interval", times: ["09:00", ...], interval_minutes: 120, interval_start: "09:00", interval_end: "20:00", quiet_start: "22:00", quiet_end: "08:00", max_per_day: 6, max_allowed_per_day: 6 }`
- `PUT /v1/reminders` → atualiza preferências (erros: `REMINDER_LIMIT_EXCEEDED` 422 se `max_per_day > 6` ou `len(times) > 6`, `PREMIUM_REQUIRED` 403 se `kind == "smart"`, `VALIDATION_ERROR` 422 para horários inválidos).
- `POST /v1/push-tokens` — `{ token, platform: "ios"|"android"|"web" }` → `200 { id, token, platform, created_at }` (idempotente).
- `DELETE /v1/push-tokens/{token}` → `200 { deleted: true }`.
- `PATCH /v1/me` — `{ timezone?, display_name? }` → `200 AccountProfileResponse`.
- Job ARQ `dispatch_reminders_job` em `backend/app/reminders/jobs.py` usando `PushProviderPort` (`ExpoPushProvider` / `FakePushProvider`).

## Tarefas e modelos

| # | Tarefa | Subagente | Modelo | Motivo | Paralelo |
| --- | --- | --- | --- | --- | --- |
| T4.1 | Backend Fase 4: modelos `reminders`/`push_tokens`, migração Alembic, `PushProviderPort` + Expo/Fake, motor de agendamento respeitando silêncio/limite/desmaio, rotas `/v1/reminders`, `/v1/push-tokens`, `PATCH /v1/me`, export real, `docs/api.md` e testes | `backend-engineer` | `pro` | Regras de segurança/silêncio, fuso horário, Ports & Adapters | Sim (com T4.2) |
| T4.2 | App Fase 4: cliente API + `NotificationPermissionPort`, tela **5 Permitir avisos** no onboarding, tela **15 Lembretes**, tela **14 Perfil** completa (meta, recipientes, fuso, lembretes) + i18n `pt-BR`/`en` + testes RNTL | `mobile-engineer` | `pro` | Integração de permissões, fluxos completos de Perfil/Lembretes e acessibilidade | Sim (com T4.1) |
| T4.3 | Revisão independente de QA (backend + app) | `pingo-qa-reviewer` | `pro` | Última barreira | Não |
