# Plano: Fase 0 (Tema e UI base) + Fase 1 (Conta e Privacidade)

Data: 2026-11-29
Orquestrador: `orchestrator` (`pro`)

## Requisitos cobertos

- **Fase 0 (restante):** tema com tokens de `design/tokens.md` e componentes base em `app/src/shared/ui` (botão, card, chip, campo de texto, barra de progresso, navegação de 3 abas) — `RNF-15`, `RNF-20`, `RNF-23`.
- **RF-01 (M, Grátis):** criar conta e entrar com Apple, Google ou e-mail e senha (com confirmação de e-mail).
- **RF-03 (M, Grátis):** aceitar Termos de Uso e Política de Privacidade e consentir separadamente com o uso de dados de hidratação (`terms_privacy` e `hydration_data`, gravando documento, versão e data).
- **RF-04 (M, Grátis):** exportar todos os dados do usuário em JSON (`GET /v1/me/export`) e excluir conta dentro do app com 30 dias para desistir (`DELETE /v1/me`, reativando se entrar novamente dentro de 30 dias).
- **RNF-07:** tokens JWT com expiração (access + refresh), senhas com Argon2, limite de tentativas de login, tokens guardados no `SecureStore`.
- **RNF-09 / RNF-10:** LGPD (consentimento específico, coleta mínima, exportação JSON gratuita, 30 dias para desistir da exclusão).
- **RNF-13 / RNF-15 / RNF-20 / RNF-22:** textos sem culpa, acessibilidade WCAG AA (alvos >= 44 pt, altura mínima em botões/chips/campos, rótulos em ícones, seleção não apenas por cor, aba ativa anunciada), i18n bilíngue (`pt-BR` e `en`, seguindo o idioma do sistema), logs sem dados pessoais.

## Fora deste plano

- Pet (criação, estados, vidas, pontos), registros de água e meta diária (Fase 2).
- Histórico e perda de vidas (Fase 3), lembretes e push (Fase 4), widget e atalhos (Fase 5), métricas/flags (Fase 6), Premium/assinatura (pós-MVP).
- Verificação de idade, IA, integrações de saúde e demais itens de "Fora por enquanto".

## Contrato da API (base a formalizar na Tarefa 1 em `docs/api.md`)

Prefixo `/v1`, JSON, autenticação Bearer JWT:

- `POST /v1/auth/apple` — `{ id_token, timezone? }` → `{ access_token, refresh_token, token_type, expires_in, is_new_user, reactivation_canceled, user }`
- `POST /v1/auth/google` — `{ id_token, timezone? }` → mesmo formato
- `POST /v1/auth/email/signup` — `{ email, password, display_name?, timezone? }` → cria usuário com senha Argon2, emite token de verificação (enviado via `EmailSenderPort`), retorna sessão + `email_verified: false` + `is_new_user: true`
- `POST /v1/auth/email/verify` — `{ token }` → confirma e-mail (`email_verified: true`)
- `POST /v1/auth/email/login` — `{ email, password }` → valida senha Argon2 com rate limiting; se `deleted_at` estiver dentro da janela de 30 dias, cancela a exclusão e retorna `reactivation_canceled: true`; após 30 dias retorna `ACCOUNT_DELETED`
- `POST /v1/auth/refresh` — `{ refresh_token }` → rotaciona e devolve novo par de tokens
- `POST /v1/auth/logout` — `{ refresh_token }` → revoga refresh token
- `GET /v1/me` — perfil da conta, status de consentimentos (`has_required_consents`, lista) e `deletion_scheduled_for`
- `POST /v1/consents` — `{ consents: [{ document: "terms_privacy" | "hydration_data", version: "1.0" }] }` → grava consentimentos com `accepted_at`
- `GET /v1/me/export` — JSON com dados da conta, consentimentos e listas vazias/estruturadas dos módulos futuros (RF-04, RNF-10)
- `DELETE /v1/me` — marca `deleted_at` e `deletion_scheduled_for` (+30 dias), revoga refresh tokens e retorna resumo

Códigos de erro estáveis: `INVALID_CREDENTIALS`, `EMAIL_ALREADY_EXISTS`, `INVALID_OAUTH_TOKEN`, `INVALID_VERIFICATION_TOKEN`, `INVALID_REFRESH_TOKEN`, `RATE_LIMITED`, `ACCOUNT_DELETED`, `MISSING_REQUIRED_CONSENTS`, `UNAUTHORIZED`, `VALIDATION_ERROR`.

## Tarefas, modelos e ordem

| # | Tarefa | Subagente | Modelo | Motivo da escolha | Dependências | Paralelo |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Formalizar contrato OpenAPI/schemas Pydantic de conta e atualizar `docs/api.md` | `backend-engineer` | `pro` | Contrato da API e segurança | — | Sim (com T3) |
| T3 | Componentes base em `app/src/shared/ui/` (Button, Card, Chip, TextField, ProgressBar, BottomTabBar + layout de 3 abas) com testes | `mobile-engineer` | `flash` | Componentes simples de `shared/ui` a partir de `design/tokens.md` | — | Sim (com T1) |
| T2 | Implementar módulos `auth`, `consent`, `account`, `export`, migração Alembic, Ports & Adapters (Fakes) e testes completos no backend | `backend-engineer` | `pro` | Autenticação, Argon2, rate limiting, LGPD e exclusão 30 dias | T1 | Sim (com T4) |
| T4 | Implementar cliente API, sessão no `SecureStore`, i18n `pt-BR`/`en` (default sistema) e telas 1 Entrar, 2 Termos, 14 Perfil (exportar, aviso de saúde, sair) e 16 Excluir conta + testes RNTL | `mobile-engineer` | `pro` | Fluxo de auth, `SecureStore`, navegação/estado global e acessibilidade complexa | T1, T3 | Sim (com T2) |
| T5 | Revisão de qualidade (requisitos, segurança, LGPD, acessibilidade, textos, testes) | `qa-reviewer` | `pro` | Revisão é a última barreira (sempre `pro`) | T2, T4 | Não |

## Critério de pronto

- `backend/`: `uv run ruff check`, `uv run mypy`, `uv run pytest` todos verdes.
- `app/`: `npx tsc --noEmit`, `npx eslint .`, `npx jest` todos verdes.
- Veredito `APROVADO` do `qa-reviewer` nas entregas de backend e app.
- `docs/backlog.md` atualizado com Fase 0 e Fase 1 marcadas como `[x]`.
