# Backlog do MVP

Ordem sugerida de construção. O orquestrador marca `[x]` quando a entrega passa pelo `qa-reviewer`. Cada fase pode virar um `/orquestrar`.

## Fase 0 — Base
- [x] `/bootstrap`: app Expo e API FastAPI vazios, Postgres e Redis no Docker, CI com lint, tipos e testes
- [x] Tema com os tokens de `design/tokens.md` e componentes base em `shared/ui` (botão, card, chip, campo, barra de progresso, navegação de 3 abas)

## Fase 1 — Conta (RF-01, RF-03, RF-04)
- [x] Backend: auth Apple, Google e e-mail; consentimentos; exportar; excluir com 30 dias
- [x] App: telas 1 Entrar e 2 Termos; tokens no SecureStore
- [x] App: 16 Excluir conta e exportar no Perfil

## Fase 2 — Pet e registro (RF-10 a RF-14, RF-20 a RF-24, RF-30 a RF-32)
- [ ] Backend: modelo do pet, cálculo de estado (skill `pet-rules`) com testes de fuso e virada do dia
- [ ] Backend: registro idempotente, desfazer, retroativo, meta com teto, pontos
- [ ] App: telas 3 Nome, 4 Meta, 6 Início, 7 Depois de registrar, 8 Outra quantidade, 11 Teto
- [ ] App: componente do pet (estados e eventos, versão estática para reduzir movimento)
- [ ] App: fila offline com MMKV e atualização otimista

## Fase 3 — Vidas e histórico (RF-12, RF-13, RF-50)
- [ ] Backend: job de virada do dia (perda de vida, eventos pendentes)
- [ ] App: telas 12 Perdeu uma vida, 13 Desmaiado, 10 Histórico

## Fase 4 — Lembretes (RF-40 a RF-43)
- [ ] Backend: lembretes, horário silencioso, limite diário, push pelo Expo
- [ ] App: telas 5 Permitir avisos, 15 Lembretes, 14 Perfil

## Fase 5 — Widget e atalhos (RF-25, RF-26)
- [ ] Módulo nativo: WidgetKit e Glance com App Group compartilhado
- [ ] Atalho no ícone (toque longo)

## Fase 6 — Métricas e lançamento (RF-90, RF-91, RNF-25)
- [ ] PostHog e Sentry sem dados pessoais; feature flags
- [ ] Política de privacidade, declarações das lojas, TestFlight e teste interno do Play

## Depois do MVP — Premium (RF-15, RF-16, RF-44, RF-45, RF-47, RF-51 a RF-53, RF-80 a RF-83)
- [ ] Assinatura (telas 17 e 18), pausa (20), painel (19), lembretes inteligentes, visuais do pet
