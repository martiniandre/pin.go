# API (rascunho)

Rascunho para o `backend-engineer` partir. A versão real é o OpenAPI gerado pelo FastAPI; atualize este arquivo quando o contrato mudar. Rotas em inglês, prefixo `/v1`, JSON, autenticação por token de acesso (Bearer).

## Conta e consentimento

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `POST /v1/auth/apple` · `/google` · `/email/signup` · `/email/login` | Cria sessão; devolve tokens e `is_new_user` | RF-01 |
| `POST /v1/auth/refresh` | Renova o token | RNF-07 |
| `POST /v1/consents` | Grava `terms_privacy` e `hydration_data` com versão | RF-03 |
| `GET /v1/me/export` | JSON com todos os dados do usuário | RF-04 |
| `DELETE /v1/me` | Marca exclusão; apaga de vez após 30 dias | RF-04 |

## Pet

`GET /v1/pet`

```json
{
  "name": "Pingo",
  "color": "blue",
  "state": "happy",
  "lives": 3,
  "max_lives": 4,
  "streak": 4,
  "days_to_next_life": 3,
  "points": 420,
  "pause_until": null,
  "today": { "total_ml": 1250, "goal_ml": 2000, "logs": 4, "last_log_at": "2026-11-29T14:10:00-03:00", "safety_cap_reached": false },
  "pending_events": ["life_lost"]
}
```

`PATCH /v1/pet` — nome e cor (RF-10).

## Registro de água

`POST /v1/water-logs` — idempotente pelo `id` gerado no aparelho (RF-20, RF-24).

```json
{ "id": "6f1c…uuid", "logged_at": "2026-11-29T15:02:00-03:00", "volume_ml": 250, "container": "cup", "drink": "water", "source": "tap" }
```

Resposta: `{ "log": {…}, "pet": {…mesmo formato de GET /v1/pet…}, "events": ["celebrate"], "points_awarded": 10 }`

Erros: `FUTURE_DATE`, `RETRO_LIMIT` (mais antigo que ontem), `RATE_LIMITED`.

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `GET /v1/water-logs?from=&to=` | Lista registros | RF-50 |
| `PATCH /v1/water-logs/{id}` · `DELETE /v1/water-logs/{id}` | Edita ou apaga; recalcula o pet | RF-22 |
| `GET /v1/history?days=7` | Totais por dia contra a meta | RF-50 |

## Meta e recipientes

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `PUT /v1/goal` | Define a meta; erro `GOAL_ABOVE_CAP` acima do teto | RF-30, RF-31 |
| `GET /v1/containers` · `PUT /v1/containers` | Tamanhos de copo e garrafa e o padrão | RF-21 |

## Lembretes

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `GET /v1/reminders` · `PUT /v1/reminders` | Horários fixos ou intervalo, horário silencioso, máximo por dia | RF-40 a RF-42 |
| `POST /v1/push-tokens` | Registra o token do Expo Push | RF-40 |

## Fase 2 (Premium)

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `GET /v1/subscription` | Plano atual validado no servidor | RF-80 |
| `POST /v1/subscription/checkout` · `/restore` | Checkout web ou restaurar | RF-80, RF-81 |
| `POST /v1/webhooks/{provider}` | Eventos do provedor de pagamento, idempotentes | RNF-24 |
| `POST /v1/pet/pause` · `DELETE /v1/pet/pause` | Pausa de 1, 3 ou 7 dias; erro `PREMIUM_REQUIRED` | RF-15 |
| `GET /v1/dashboard?month=` | Sequência, recorde, calendário, períodos | RF-51 a RF-53 |
| `PUT /v1/me/city` | Cidade para o clima | RF-47 |
