# API do pin.go

Contrato da API FastAPI do pin.go (`backend/`). A documentação interativa completa é gerada pelo FastAPI em OpenAPI (`/openapi.json`); mantenha este arquivo sincronizado com os schemas Pydantic v2.

- **Prefixo:** `/v1`
- **Formato:** `application/json` (UTF-8)
- **Autenticação:** `Authorization: Bearer <access_token>` (JWT) nas rotas protegidas

## Formato padrão de erro

Toda resposta `4xx`/`5xx` da API retorna o envelope padrão definido em `backend/app/core/errors.py`:

```json
{
  "code": "INVALID_CREDENTIALS",
  "message": "Invalid email or password."
}
```

### Códigos de erro estáveis (Fase 1)

| Código | HTTP padrão | Significado |
| --- | --- | --- |
| `INVALID_CREDENTIALS` | `401` | E-mail ou senha inválidos |
| `EMAIL_ALREADY_EXISTS` | `409` | Já existe conta cadastrada com este e-mail |
| `INVALID_OAUTH_TOKEN` | `401` | Token de identidade Apple/Google inválido ou expirado |
| `INVALID_VERIFICATION_TOKEN` | `400` | Token de confirmação de e-mail inválido ou expirado |
| `INVALID_REFRESH_TOKEN` | `401` | Refresh token inválido, expirado ou revogado |
| `RATE_LIMITED` | `429` | Limite de tentativas excedido |
| `ACCOUNT_DELETED` | `403` | Conta excluída definitivamente após a janela de 30 dias |
| `MISSING_REQUIRED_CONSENTS` | `403` | Faltam os consentimentos obrigatórios (`terms_privacy` e `hydration_data`) |
| `UNAUTHORIZED` | `401` | Token de acesso ausente, inválido ou expirado |
| `VALIDATION_ERROR` | `422` | Erro de validação no corpo, parâmetros ou campos extras não permitidos |

### Códigos de erro estáveis (Fase 2)

| Código | HTTP padrão | Significado |
| --- | --- | --- |
| `FUTURE_DATE` | `422` | Data/horário do registro está no futuro em relação ao servidor |
| `RETRO_LIMIT` | `422` | Registro retroativo anterior a ontem no fuso do usuário |
| `GOAL_ABOVE_CAP` | `422` | Meta diária acima do teto de segurança configurado no servidor (`GOAL_MAX_ML`) |
| `GOAL_BELOW_MIN` | `422` | Meta diária abaixo do mínimo permitido (`500` ml) |
| `WATER_LOG_NOT_FOUND` | `404` | Registro de água não encontrado para o usuário autenticado |
| `PET_NOT_FOUND` | `404` | Pet não encontrado para o usuário autenticado |

### Códigos de erro estáveis (Fase 3 / Premium)

| Código | HTTP padrão | Significado |
| --- | --- | --- |
| `PREMIUM_REQUIRED` | `403` | Recurso exclusivo do plano Premium (ex.: histórico com `days > 7`) |

## Fase 1 — Conta, autenticação e privacidade

Requisitos: `RF-01`, `RF-03`, `RF-04`, `RNF-07`, `RNF-09`, `RNF-10`.

| Método e rota | O que faz | Auth | Requisitos |
| --- | --- | --- | --- |
| `POST /v1/auth/apple` | Entra ou cria conta com Apple Sign-In | Pública | RF-01, RNF-07 |
| `POST /v1/auth/google` | Entra ou cria conta com Google Sign-In | Pública | RF-01, RNF-07 |
| `POST /v1/auth/email/signup` | Cria conta com e-mail e senha (Argon2) | Pública | RF-01, RNF-07 |
| `POST /v1/auth/email/verify` | Confirma o e-mail pelo token enviado | Pública | RF-01 |
| `POST /v1/auth/email/login` | Entra com e-mail e senha (cancela exclusão se dentro de 30 dias) | Pública | RF-01, RF-04, RNF-07 |
| `POST /v1/auth/refresh` | Rotaciona o refresh token e devolve novo par de tokens | Pública | RNF-07 |
| `POST /v1/auth/logout` | Revoga o refresh token da sessão | Opcional / Bearer | RNF-07 |
| `GET /v1/me` | Retorna perfil da conta e status de consentimentos | Bearer | RF-01, RF-03, RF-04 |
| `POST /v1/consents` | Registra aceite de `terms_privacy` e `hydration_data` | Bearer | RF-03, RNF-09 |
| `GET /v1/me/export` | Exporta todos os dados do usuário em JSON (sempre grátis) | Bearer | RF-04, RNF-10 |
| `DELETE /v1/me` | Agenda exclusão da conta com 30 dias para desistir | Bearer | RF-04, RNF-10 |

---

### `POST /v1/auth/apple`

Cria ou autentica conta via token de identidade da Apple (`OAuthLoginRequest` → `AuthSessionResponse`). Se a conta estiver dentro da janela de 30 dias de exclusão, cancela a exclusão e retorna `reactivation_canceled: true`. Se `timezone` for omitido na criação, o servidor usa `America/Sao_Paulo`.

**Request (`200 OK`):**

```json
{
  "id_token": "eyJraWQiOiJXNldjT0tCIiwiYWxnIjoiUlMyNTYifQ...",
  "timezone": "America/Sao_Paulo"
}
```

**Response (`200 OK`):**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "rt_01JDX9K8M2P5V7Q3W6N4B1Z8Y0",
  "token_type": "bearer",
  "expires_in": 1800,
  "is_new_user": true,
  "reactivation_canceled": false,
  "user": {
    "id": "2f4a7c8b-9e12-4c3d-a1b2-3c4d5e6f7a8b",
    "auth_provider": "apple",
    "email": "pessoa@privaterelay.appleid.com",
    "display_name": null,
    "email_verified": true,
    "timezone": "America/Sao_Paulo",
    "city": null,
    "created_at": "2026-11-30T02:14:50Z",
    "deleted_at": null,
    "deletion_scheduled_for": null,
    "has_required_consents": false,
    "consents": []
  }
}
```

**Erros:** `INVALID_OAUTH_TOKEN` (`401`), `ACCOUNT_DELETED` (`403`), `EMAIL_ALREADY_EXISTS` (`409`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "INVALID_OAUTH_TOKEN",
  "message": "Invalid or expired OAuth token."
}
```

---

### `POST /v1/auth/google`

Cria ou autentica conta via token de identidade do Google (`OAuthLoginRequest` → `AuthSessionResponse`). Mesmas regras de reativação em 30 dias e fuso padrão `America/Sao_Paulo`.

**Request:**

```json
{
  "id_token": "eyJhbGciOiJSUzI1NiIsImtpZCI6IjE2...",
  "timezone": "America/Sao_Paulo"
}
```

**Response (`200 OK`):**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "rt_01JDX9N1P4R8T2Y6M9K3V5X7W2",
  "token_type": "bearer",
  "expires_in": 1800,
  "is_new_user": false,
  "reactivation_canceled": false,
  "user": {
    "id": "4b8c1d2e-7f3a-4b9c-8d1e-2f3a4b5c6d7e",
    "auth_provider": "google",
    "email": "pessoa@gmail.com",
    "display_name": "Ana",
    "email_verified": true,
    "timezone": "America/Sao_Paulo",
    "city": null,
    "created_at": "2026-11-20T12:00:00Z",
    "deleted_at": null,
    "deletion_scheduled_for": null,
    "has_required_consents": true,
    "consents": [
      {
        "id": "8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e",
        "document": "terms_privacy",
        "version": "1.0",
        "accepted_at": "2026-11-20T12:01:00Z"
      },
      {
        "id": "9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f",
        "document": "hydration_data",
        "version": "1.0",
        "accepted_at": "2026-11-20T12:01:00Z"
      }
    ]
  }
}
```

**Erros:** `INVALID_OAUTH_TOKEN` (`401`), `ACCOUNT_DELETED` (`403`), `EMAIL_ALREADY_EXISTS` (`409`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

---

### `POST /v1/auth/email/signup`

Cria conta com e-mail e senha (`EmailSignupRequest` → `AuthSessionResponse`). A senha deve ter no mínimo 8 caracteres (hash Argon2 no servidor), dispara e-mail de confirmação e retorna sessão com `is_new_user: true` e `email_verified: false`.

**Request:**

```json
{
  "email": "pessoa@example.com",
  "password": "strong-password-123",
  "display_name": "Ana",
  "timezone": "America/Sao_Paulo"
}
```

**Response (`201 Created`):**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "rt_01JDX9Q5V2W8N4K6M1P3R7T9Z0",
  "token_type": "bearer",
  "expires_in": 1800,
  "is_new_user": true,
  "reactivation_canceled": false,
  "user": {
    "id": "5c9d2e3f-8a4b-4c0d-9e2f-3a4b5c6d7e8f",
    "auth_provider": "email",
    "email": "pessoa@example.com",
    "display_name": "Ana",
    "email_verified": false,
    "timezone": "America/Sao_Paulo",
    "city": null,
    "created_at": "2026-11-30T02:14:50Z",
    "deleted_at": null,
    "deletion_scheduled_for": null,
    "has_required_consents": false,
    "consents": []
  }
}
```

**Erros:** `EMAIL_ALREADY_EXISTS` (`409`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "EMAIL_ALREADY_EXISTS",
  "message": "An account with this email already exists."
}
```

---

### `POST /v1/auth/email/verify`

Confirma o e-mail da conta usando o token enviado por e-mail (`EmailVerifyRequest` → `EmailVerifyResponse`).

**Request:**

```json
{
  "token": "verif_01JDX9S8T1U4V7W0X3Y6Z9"
}
```

**Response (`200 OK`):**

```json
{
  "email_verified": true
}
```

**Erros:** `INVALID_VERIFICATION_TOKEN` (`400`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "INVALID_VERIFICATION_TOKEN",
  "message": "Invalid or expired email verification token."
}
```

---

### `POST /v1/auth/email/login`

Autentica com e-mail e senha com rate limiting (`EmailLoginRequest` → `AuthSessionResponse`). Se a conta estiver marcada para exclusão dentro da janela de 30 dias, cancela a exclusão e retorna `reactivation_canceled: true`. Após 30 dias, retorna `ACCOUNT_DELETED`.

**Request:**

```json
{
  "email": "pessoa@example.com",
  "password": "strong-password-123"
}
```

**Response (`200 OK`):**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "rt_01JDX9T2U5V8W1X4Y7Z0A3B6C9",
  "token_type": "bearer",
  "expires_in": 1800,
  "is_new_user": false,
  "reactivation_canceled": true,
  "user": {
    "id": "5c9d2e3f-8a4b-4c0d-9e2f-3a4b5c6d7e8f",
    "auth_provider": "email",
    "email": "pessoa@example.com",
    "display_name": "Ana",
    "email_verified": true,
    "timezone": "America/Sao_Paulo",
    "city": null,
    "created_at": "2026-11-30T02:14:50Z",
    "deleted_at": null,
    "deletion_scheduled_for": null,
    "has_required_consents": true,
    "consents": [
      {
        "id": "8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e",
        "document": "terms_privacy",
        "version": "1.0",
        "accepted_at": "2026-11-30T02:15:10Z"
      },
      {
        "id": "9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f",
        "document": "hydration_data",
        "version": "1.0",
        "accepted_at": "2026-11-30T02:15:10Z"
      }
    ]
  }
}
```

**Erros:** `INVALID_CREDENTIALS` (`401`), `ACCOUNT_DELETED` (`403`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "ACCOUNT_DELETED",
  "message": "This account has been permanently deleted."
}
```

---

### `POST /v1/auth/refresh`

Rotaciona o `refresh_token` e emite um novo par de tokens (`RefreshTokenRequest` → `TokenPairResponse`). O refresh token anterior é revogado.

**Request:**

```json
{
  "refresh_token": "rt_01JDX9T2U5V8W1X4Y7Z0A3B6C9"
}
```

**Response (`200 OK`):**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "rt_01JDXA0B3C6D9E2F5G8H1J4K7L",
  "token_type": "bearer",
  "expires_in": 1800
}
```

**Erros:** `INVALID_REFRESH_TOKEN` (`401`), `ACCOUNT_DELETED` (`403`), `RATE_LIMITED` (`429`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "INVALID_REFRESH_TOKEN",
  "message": "Invalid, expired, or revoked refresh token."
}
```

---

### `POST /v1/auth/logout`

Revoga o `refresh_token` informado de forma idempotente (`LogoutRequest` → `LogoutResponse`). Se o token existir e ainda estiver ativo, é marcado como revogado; se não existir ou já tiver sido revogado, retorna `200 OK` com `{ "revoked": true }`.

**Request:**

```json
{
  "refresh_token": "rt_01JDXA0B3C6D9E2F5G8H1J4K7L"
}
```

**Response (`200 OK`):**

```json
{
  "revoked": true
}
```

**Erros:** `VALIDATION_ERROR` (`422`).

---

### `GET /v1/me`

Retorna o perfil da conta autenticada e o status dos consentimentos LGPD (`AccountProfileResponse`). Requer header `Authorization: Bearer <access_token>`.

**Response (`200 OK`):**

```json
{
  "id": "5c9d2e3f-8a4b-4c0d-9e2f-3a4b5c6d7e8f",
  "auth_provider": "email",
  "email": "pessoa@example.com",
  "display_name": "Ana",
  "email_verified": true,
  "timezone": "America/Sao_Paulo",
  "city": null,
  "created_at": "2026-11-30T02:14:50Z",
  "deleted_at": null,
  "deletion_scheduled_for": null,
  "has_required_consents": true,
  "consents": [
    {
      "id": "8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e",
      "document": "terms_privacy",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    },
    {
      "id": "9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f",
      "document": "hydration_data",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    }
  ]
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`).

```json
{
  "code": "UNAUTHORIZED",
  "message": "Authentication credentials were missing or invalid."
}
```

---

### `POST /v1/consents`

Registra o aceite separado de Termos de Uso e Política de Privacidade (`terms_privacy`) e de dados de hidratação (`hydration_data`), gravando documento, versão e data (`ConsentSubmitRequest` → `ConsentListResponse`). Requer Bearer JWT.

**Request:**

```json
{
  "consents": [
    {
      "document": "terms_privacy",
      "version": "1.0"
    },
    {
      "document": "hydration_data",
      "version": "1.0"
    }
  ]
}
```

**Response (`200 OK`):**

```json
{
  "has_required_consents": true,
  "consents": [
    {
      "id": "8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e",
      "document": "terms_privacy",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    },
    {
      "id": "9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f",
      "document": "hydration_data",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    }
  ]
}
```

> **Observação:** Endpoints de produto (como pet e registros de água nas fases seguintes) retornam `MISSING_REQUIRED_CONSENTS` (`403`) enquanto `has_required_consents` for `false`.

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `VALIDATION_ERROR` (`422`).

---

### `GET /v1/me/export`

Exporta todos os dados do usuário em JSON (`AccountExportResponse`). Sempre gratuito em todos os planos (`RF-04`, `RNF-10`). Requer Bearer JWT. Na Fase 1, módulos futuros aparecem como `null` (`pet`) ou listas vazias (`[]`).

**Response (`200 OK`):**

```json
{
  "exported_at": "2026-11-30T02:16:00Z",
  "account": {
    "id": "5c9d2e3f-8a4b-4c0d-9e2f-3a4b5c6d7e8f",
    "auth_provider": "email",
    "email": "pessoa@example.com",
    "display_name": "Ana",
    "email_verified": true,
    "timezone": "America/Sao_Paulo",
    "city": null,
    "created_at": "2026-11-30T02:14:50Z",
    "deleted_at": null,
    "deletion_scheduled_for": null
  },
  "consents": [
    {
      "id": "8a91c0d1-4f5a-4b6c-9d8e-1f2a3b4c5d6e",
      "document": "terms_privacy",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    },
    {
      "id": "9b02d1e2-5a6b-4c7d-8e9f-2a3b4c5d6e7f",
      "document": "hydration_data",
      "version": "1.0",
      "accepted_at": "2026-11-30T02:15:10Z"
    }
  ],
  "pet": null,
  "water_logs": [],
  "daily_goals": [],
  "container_presets": [],
  "reminders": [],
  "points_events": []
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`).

---

### `DELETE /v1/me`

Marca a conta para exclusão definitiva após 30 dias (`AccountDeletionResponse`), revoga os refresh tokens ativos e permite cancelar entrando novamente dentro da janela de 30 dias (`RF-04`, `RNF-10`). Requer Bearer JWT.

**Response (`200 OK`):**

```json
{
  "deleted_at": "2026-11-30T02:20:00Z",
  "deletion_scheduled_for": "2026-12-30T02:20:00Z",
  "grace_period_days": 30
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`).

## Fase 2 — Pet, registro de água, meta e recipientes

Requisitos: `RF-10` a `RF-14`, `RF-20` a `RF-24`, `RF-28`, `RF-30`, `RF-31`, `RNF-06`, `RNF-14`, `RNF-21`.

Todas as rotas da Fase 2 exigem `Authorization: Bearer <access_token>` e os consentimentos obrigatórios (`terms_privacy` e `hydration_data`; caso contrário retornam `MISSING_REQUIRED_CONSENTS` `403`). O estado do pet nunca é persistido no banco: é calculado na leitura no servidor no fuso horário do usuário (`user.timezone`).

| Método e rota | O que faz | Auth | Requisitos |
| --- | --- | --- | --- |
| `GET /v1/pet` | Retorna pet com estado calculado no servidor e resumo do dia | Bearer | RF-10 a RF-14 |
| `PATCH /v1/pet` | Personaliza nome (1–20 chars) e cor da gota (`blue`, `teal`, `lilac`, `orange`) | Bearer | RF-10 |
| `POST /v1/water-logs` | Registra bebida de forma idempotente pelo `id` (UUID do aparelho) | Bearer | RF-20, RF-23, RF-24, RF-28, RNF-06 |
| `GET /v1/water-logs` | Lista registros filtrados por intervalo `from`/`to` | Bearer | RF-22, RF-50 |
| `PATCH /v1/water-logs/{id}` | Edita volume, horário, recipiente ou bebida e recalcula o pet | Bearer | RF-22, RF-23 |
| `DELETE /v1/water-logs/{id}` | Remove registro (ex.: Desfazer 5 s) e recalcula o pet | Bearer | RF-22 |
| `GET /v1/goal` | Retorna a meta diária atual, mínimo e teto de segurança | Bearer | RF-30, RF-31 |
| `PUT /v1/goal` | Atualiza meta diária (`500` até `GOAL_MAX_ML`) | Bearer | RF-30, RF-31, RNF-14 |
| `GET /v1/containers` | Retorna tamanhos de copo e garrafa e o padrão | Bearer | RF-21 |
| `PUT /v1/containers` | Atualiza tamanhos de copo e garrafa e o recipiente padrão | Bearer | RF-21 |

---

### `GET /v1/pet`

Retorna o pet do usuário autenticado com estado calculado na leitura (`happy`, `tired`, `sleepy`, `fainted`, `paused`), vidas, sequência, pontos, eventos pendentes e resumo do dia local (`PetResponse`).

**Response (`200 OK`):**

```json
{
  "id": "a1b2c3d4-1111-4222-8333-444455556666",
  "name": "Pingo",
  "color": "blue",
  "state": "happy",
  "lives": 3,
  "max_lives": 4,
  "streak": 4,
  "days_to_next_life": 3,
  "points": 420,
  "pause_until": null,
  "needs_setup": false,
  "today": {
    "date": "2026-11-30",
    "total_ml": 1250,
    "goal_ml": 2000,
    "logs": 4,
    "last_log_at": "2026-11-30T14:10:00-03:00",
    "safety_cap_ml": 4000,
    "safety_cap_reached": false
  },
  "pending_events": ["life_lost"]
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `PET_NOT_FOUND` (`404`).

---

### `PATCH /v1/pet`

Atualiza nome (1–20 caracteres após `strip`) e/ou cor do pet (`PetUpdateRequest` → `PetResponse`). Também marca a personalização inicial como concluída (`needs_setup: false`).

**Request:**

```json
{
  "name": "Pingo",
  "color": "teal"
}
```

**Response (`200 OK`):**

```json
{
  "id": "a1b2c3d4-1111-4222-8333-444455556666",
  "name": "Pingo",
  "color": "teal",
  "state": "tired",
  "lives": 2,
  "max_lives": 4,
  "streak": 0,
  "days_to_next_life": 7,
  "points": 0,
  "pause_until": null,
  "needs_setup": false,
  "today": {
    "date": "2026-11-30",
    "total_ml": 0,
    "goal_ml": 2000,
    "logs": 0,
    "last_log_at": null,
    "safety_cap_ml": 4000,
    "safety_cap_reached": false
  },
  "pending_events": []
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `PET_NOT_FOUND` (`404`), `VALIDATION_ERROR` (`422`).

---

### `POST /v1/water-logs`

Registra água ou outra bebida (`water`, `tea`, `coffee`, `juice`) com idempotência pelo `id` (UUID gerado no aparelho — `RF-20`, `RF-24`, `RNF-06`). Aceita `logged_at` com fuso horário explícito (`AwareDatetime`) para hoje ou ontem no fuso do usuário (`RF-23`). Retorna `201 Created` na criação e `200 OK` (`duplicate: true`, `points_awarded: 0`) quando o mesmo `id` é reenviado. Acima do teto diário (`safety_cap_ml`), registra normalmente com `today.safety_cap_reached: true` e sem pontos extras (`RF-31`).

**Request (`201 Created`):**

```json
{
  "id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
  "logged_at": "2026-11-30T15:02:00-03:00",
  "volume_ml": 250,
  "container": "cup",
  "drink": "water",
  "source": "tap"
}
```

**Response (`201 Created` / `200 OK` se duplicado):**

```json
{
  "log": {
    "id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
    "logged_at": "2026-11-30T18:02:00Z",
    "volume_ml": 250,
    "container": "cup",
    "drink": "water",
    "source": "tap",
    "created_at": "2026-11-30T18:02:01Z"
  },
  "pet": {
    "id": "a1b2c3d4-1111-4222-8333-444455556666",
    "name": "Pingo",
    "color": "blue",
    "state": "happy",
    "lives": 2,
    "max_lives": 4,
    "streak": 1,
    "days_to_next_life": 6,
    "points": 10,
    "pause_until": null,
    "needs_setup": false,
    "today": {
      "date": "2026-11-30",
      "total_ml": 250,
      "goal_ml": 2000,
      "logs": 1,
      "last_log_at": "2026-11-30T18:02:00Z",
      "safety_cap_ml": 4000,
      "safety_cap_reached": false
    },
    "pending_events": []
  },
  "events": ["celebrate"],
  "points_awarded": 10,
  "duplicate": false
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `FUTURE_DATE` (`422`), `RETRO_LIMIT` (`422`), `VALIDATION_ERROR` (`422`), `RATE_LIMITED` (`429`).

```json
{
  "code": "RETRO_LIMIT",
  "message": "Retroactive logs are only allowed for today or yesterday."
}
```

---

### `GET /v1/water-logs?from=&to=`

Lista registros de água do usuário ordenados por `logged_at` descendente (`WaterLogListResponse`), com filtros opcionais ISO-8601 `from` e `to`.

**Response (`200 OK`):**

```json
{
  "items": [
    {
      "id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
      "logged_at": "2026-11-30T18:02:00Z",
      "volume_ml": 250,
      "container": "cup",
      "drink": "water",
      "source": "tap",
      "created_at": "2026-11-30T18:02:01Z"
    }
  ]
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `VALIDATION_ERROR` (`422`).

---

### `PATCH /v1/water-logs/{id}`

Edita volume, horário (`logged_at`), recipiente ou bebida de um registro existente e recalcula o pet (`WaterLogUpdateRequest` → `WaterLogMutationResponse`).

**Request:**

```json
{
  "volume_ml": 300,
  "drink": "tea"
}
```

**Response (`200 OK`):**

```json
{
  "log": {
    "id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
    "logged_at": "2026-11-30T18:02:00Z",
    "volume_ml": 300,
    "container": "cup",
    "drink": "tea",
    "source": "tap",
    "created_at": "2026-11-30T18:02:01Z"
  },
  "pet": {
    "id": "a1b2c3d4-1111-4222-8333-444455556666",
    "name": "Pingo",
    "color": "blue",
    "state": "happy",
    "lives": 2,
    "max_lives": 4,
    "streak": 1,
    "days_to_next_life": 6,
    "points": 10,
    "pause_until": null,
    "needs_setup": false,
    "today": {
      "date": "2026-11-30",
      "total_ml": 300,
      "goal_ml": 2000,
      "logs": 1,
      "last_log_at": "2026-11-30T18:02:00Z",
      "safety_cap_ml": 4000,
      "safety_cap_reached": false
    },
    "pending_events": []
  }
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `WATER_LOG_NOT_FOUND` (`404`), `FUTURE_DATE` (`422`), `RETRO_LIMIT` (`422`), `VALIDATION_ERROR` (`422`).

---

### `DELETE /v1/water-logs/{id}`

Remove um registro de água (ex.: ação Desfazer de 5 s ou exclusão no dia) e recalcula o estado do pet (`WaterLogDeleteResponse`).

**Response (`200 OK`):**

```json
{
  "deleted_id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
  "pet": {
    "id": "a1b2c3d4-1111-4222-8333-444455556666",
    "name": "Pingo",
    "color": "blue",
    "state": "tired",
    "lives": 2,
    "max_lives": 4,
    "streak": 0,
    "days_to_next_life": 7,
    "points": 0,
    "pause_until": null,
    "needs_setup": false,
    "today": {
      "date": "2026-11-30",
      "total_ml": 0,
      "goal_ml": 2000,
      "logs": 0,
      "last_log_at": null,
      "safety_cap_ml": 4000,
      "safety_cap_reached": false
    },
    "pending_events": []
  }
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `WATER_LOG_NOT_FOUND` (`404`).

---

### `GET /v1/goal`

Retorna a meta diária atual do usuário, o limite mínimo (`500` ml) e o teto de segurança (`GOAL_MAX_ML`, valor inicial `4000` ml) (`GoalResponse`).

**Response (`200 OK`):**

```json
{
  "goal_ml": 2000,
  "min_goal_ml": 500,
  "safety_cap_ml": 4000,
  "valid_from": "2026-11-30"
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`).

---

### `PUT /v1/goal`

Define a meta diária em ml (`GoalUpdateRequest` → `GoalResponse`). Valida mínimo (`GOAL_BELOW_MIN`) e teto de segurança no servidor (`GOAL_ABOVE_CAP`).

**Request:**

```json
{
  "goal_ml": 2500
}
```

**Response (`200 OK`):**

```json
{
  "goal_ml": 2500,
  "min_goal_ml": 500,
  "safety_cap_ml": 4000,
  "valid_from": "2026-11-30"
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `GOAL_BELOW_MIN` (`422`), `GOAL_ABOVE_CAP` (`422`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "GOAL_ABOVE_CAP",
  "message": "Daily hydration goal exceeds the safety cap."
}
```

---

### `GET /v1/containers` · `PUT /v1/containers`

Consulta ou atualiza os tamanhos configurados de `cup` e `bottle` (`50`–`2000` ml), exigindo ambos os recipientes e exatamente um com `is_default: true` (`ContainerPresetsUpdateRequest` → `ContainerPresetsResponse`).

**Request (`PUT /v1/containers`):**

```json
{
  "items": [
    {
      "kind": "cup",
      "volume_ml": 250,
      "is_default": true
    },
    {
      "kind": "bottle",
      "volume_ml": 500,
      "is_default": false
    }
  ]
}
```

**Response (`200 OK`):**

```json
{
  "items": [
    {
      "kind": "cup",
      "volume_ml": 250,
      "is_default": true
    },
    {
      "kind": "bottle",
      "volume_ml": 500,
      "is_default": false
    }
  ]
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `VALIDATION_ERROR` (`422`).

## Fase 3 — Vidas, eventos pendentes e histórico

Requisitos: `RF-12`, `RF-13`, `RF-22`, `RF-50`, `RNF-21`.

| Método e rota | O que faz | Auth | Requisitos |
| --- | --- | --- | --- |
| `POST /v1/pet/events/ack` | Reconhece e limpa eventos pendentes do pet (`life_lost`, `wake_up`, etc.) | Bearer | RF-12, RF-13 |
| `GET /v1/history?days=7` | Totais dos últimos `days` dias no fuso do usuário + `today_logs` | Bearer | RF-22, RF-50 |

---

### `POST /v1/pet/events/ack`

Remove os eventos informados de `pet.pending_events` após exibição ao usuário (ex.: telas "Perdeu uma vida" ou "Pet desmaiado") e retorna o `PetResponse` atualizado (`PetEventsAckRequest` → `PetResponse`). Requer Bearer JWT e consentimentos obrigatórios.

**Request:**

```json
{
  "events": ["life_lost"]
}
```

**Response (`200 OK`):**

```json
{
  "id": "a1b2c3d4-1111-4222-8333-444455556666",
  "name": "Pingo",
  "color": "blue",
  "state": "tired",
  "lives": 1,
  "max_lives": 4,
  "streak": 0,
  "days_to_next_life": 7,
  "points": 120,
  "pause_until": null,
  "needs_setup": false,
  "today": {
    "date": "2026-11-30",
    "total_ml": 0,
    "goal_ml": 2000,
    "logs": 0,
    "last_log_at": null,
    "safety_cap_ml": 4000,
    "safety_cap_reached": false
  },
  "pending_events": []
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `VALIDATION_ERROR` (`422`).

---

### `GET /v1/history?days=7`

Retorna exatamente `days` dias em ordem cronológica (de `today - (days - 1)` até `today` no fuso horário do usuário) e os registros de hoje ordenados do mais recente para o mais antigo (`HistoryResponse`). O plano gratuito aceita `days` de `1` a `7`; valores `> 7` (`8`–`90`) retornam `PREMIUM_REQUIRED` (`403`).

**Response (`200 OK`):**

```json
{
  "days": 7,
  "goal_ml": 2000,
  "logged_days_count": 5,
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
    },
    {
      "date": "2026-11-25",
      "total_ml": 0,
      "logs_count": 0,
      "goal_ml": 2000,
      "has_log": false,
      "goal_met": false,
      "life_lost": true,
      "is_today": false
    },
    {
      "date": "2026-11-26",
      "total_ml": 2000,
      "logs_count": 6,
      "goal_ml": 2000,
      "has_log": true,
      "goal_met": true,
      "life_lost": false,
      "is_today": false
    },
    {
      "date": "2026-11-27",
      "total_ml": 2250,
      "logs_count": 7,
      "goal_ml": 2000,
      "has_log": true,
      "goal_met": true,
      "life_lost": false,
      "is_today": false
    },
    {
      "date": "2026-11-28",
      "total_ml": 1500,
      "logs_count": 4,
      "goal_ml": 2000,
      "has_log": true,
      "goal_met": false,
      "life_lost": false,
      "is_today": false
    },
    {
      "date": "2026-11-29",
      "total_ml": 2000,
      "logs_count": 5,
      "goal_ml": 2000,
      "has_log": true,
      "goal_met": true,
      "life_lost": false,
      "is_today": false
    },
    {
      "date": "2026-11-30",
      "total_ml": 250,
      "logs_count": 1,
      "goal_ml": 2000,
      "has_log": true,
      "goal_met": false,
      "life_lost": false,
      "is_today": true
    }
  ],
  "today_logs": [
    {
      "id": "6f1c8b9e-2d3a-4b5c-9e8f-1a2b3c4d5e6f",
      "logged_at": "2026-11-30T15:02:00-03:00",
      "volume_ml": 250,
      "container": "cup",
      "drink": "water",
      "source": "tap",
      "created_at": "2026-11-30T18:02:01Z"
    }
  ]
}
```

**Erros:** `UNAUTHORIZED` (`401`), `ACCOUNT_DELETED` (`403`), `MISSING_REQUIRED_CONSENTS` (`403`), `PREMIUM_REQUIRED` (`403`), `VALIDATION_ERROR` (`422`).

```json
{
  "code": "PREMIUM_REQUIRED",
  "message": "This feature requires an active Premium subscription."
}
```

## Lembretes e Perfil (Fase 4)

Requer `Authorization: Bearer <access_token>` e consentimentos obrigatórios aceitos. Código de erro adicional: `REMINDER_LIMIT_EXCEEDED` (`422`) quando `max_per_day > 6` ou mais de 6 horários fixos são enviados.

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `GET /v1/reminders` | Devolve configuração atual (provisiona padrão na 1ª leitura) | RF-40 a RF-42 |
| `PUT /v1/reminders` | Atualiza modo (`fixed`/`interval`), horários, silêncio e máximo (<= 6); `smart` exige Premium (`403 PREMIUM_REQUIRED`) | RF-40 a RF-42 |
| `POST /v1/push-tokens` | Registra/atualiza token Expo Push de forma idempotente | RF-40 |
| `DELETE /v1/push-tokens/{token}` | Remove token Expo Push | RF-40 |
| `PATCH /v1/me` | Atualiza `timezone` (IANA) e/ou `display_name` | RF-04, RNF-20 |

### `GET /v1/reminders` / `PUT /v1/reminders`

```json
{
  "enabled": true,
  "kind": "fixed",
  "times": ["09:00", "11:30", "14:00", "16:30", "19:00"],
  "interval_minutes": 120,
  "interval_start": "09:00",
  "interval_end": "20:00",
  "quiet_start": "22:00",
  "quiet_end": "08:00",
  "max_per_day": 6,
  "max_allowed_per_day": 6
}
```

### `POST /v1/push-tokens`

Request: `{ "token": "ExponentPushToken[...]", "platform": "ios" }` → `200` `{ "id": "...", "token": "...", "platform": "ios", "created_at": "..." }`.

### `PATCH /v1/me`

Request: `{ "timezone": "America/Sao_Paulo", "display_name": "Ana" }` → `200 AccountProfileResponse`.

## Observabilidade e Feature Flags (Fase 6)

Requisitos: `RF-90`, `RF-91`, `RNF-22`, `RNF-25`. Sem dados pessoais (PII) nem volume por usuário identificado em eventos ou logs.

| Método e rota | O que faz | Auth | Requisitos |
| --- | --- | --- | --- |
| `GET /v1/flags` | Retorna feature flags ativas para o app | Pública | RF-91, RNF-25 |
| `PUT /v1/admin/flags/{key}` | Atualiza uma feature flag (chave administrativa) | `X-Admin-Key` | RF-91 |
| `GET /v1/admin/metrics` | Retorna métricas agregadas de produto (sem PII) | `X-Admin-Key` | RF-90 |

## Pós-MVP — Premium

Requisitos: `RF-15`, `RF-16`, `RF-44`, `RF-45`, `RF-47`, `RF-51` a `RF-53`, `RF-80` a `RF-83`, `RNF-11`, `RNF-24`.

| Método e rota | O que faz | Requisitos |
| --- | --- | --- |
| `GET /v1/subscription` | Plano atual validado no servidor (`plan`, `status`, `is_premium`, `provider`, `expires_at`) | RF-80 |
| `POST /v1/subscription/checkout` | Inicia/valida assinatura (`annual` ou `monthly`) via `PaymentProviderPort` | RF-80, RF-81 |
| `POST /v1/subscription/restore` | Restaura assinatura validando recibo da loja no servidor | RF-80, RF-81 |
| `POST /v1/subscription/cancel` | Cancela assinatura preservando pet, pontos e histórico e revertendo lembretes `smart` para `fixed` | RF-82 |
| `POST /v1/webhooks/{provider}` | Ingestão idempotente de eventos de assinatura deduplicada por `event_id` | RNF-24 |
| `POST /v1/pet/pause` · `DELETE /v1/pet/pause` | Pausa de 1, 3 ou 7 dias sem perder vidas (`403 PREMIUM_REQUIRED` para conta grátis) | RF-15 |
| `PATCH /v1/pet/cosmetics` | Atualiza cenário (`scene`) e acessório (`accessory`) puramente estéticos (`403 PREMIUM_REQUIRED`) | RF-16 |
| `GET /v1/dashboard?month=` | Sequência atual, melhor sequência, calendário mensal e constância por período (`403 PREMIUM_REQUIRED`) | RF-51 a RF-53 |
| `PUT /v1/me/city` | Salva apenas o nome da cidade para consulta de clima (nunca guarda coordenadas) | RF-47, RNF-11 |
