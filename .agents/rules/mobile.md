---
trigger: glob
globs: "app/**"
description: Convenções do app React Native com Expo do pin.go.
---

# App mobile (Expo)

- Expo com TypeScript estrito e Expo Router. Rotas finas em `app/src/app/`; lógica em `app/src/features/<feature>/` (components, hooks, api, types, tests); compartilhado em `app/src/shared/` (ui, api, i18n, providers, lib).
- Features do MVP: `onboarding`, `pet`, `water-log`, `history`, `reminders`, `settings`, `widget`. Fase 2: `subscription`, `dashboard`, `pause`.
- Uma feature não importa o interior de outra, só o `index.ts` dela.
- Dados do servidor com TanStack Query e cliente gerado do OpenAPI do backend. Registro com atualização otimista: o pet reage em até 100 ms.
- Fila offline em MMKV; cada registro leva um UUID gerado no aparelho.
- O componente do pet recebe só o estado da API (`happy`, `tired`, `sleepy`, `fainted`, `paused`) e eventos; respeita "reduzir movimento" com imagem estática.
- UI com Gluestack UI e NativeWind, só via componentes de `shared/ui` e tokens de `design/tokens.md`.
- Todo texto visível passa pelo i18n (`t('pet.state.tired')`), pt-BR primeiro.
- Acessibilidade: alvos de 44 pt, `accessibilityLabel` em botões só com ícone, estado selecionado nunca só por cor, fonte grande sem quebrar layout.
- Widget: WidgetKit (iOS) e Glance (Android) via módulo nativo, lendo e escrevendo por App Group compartilhado.
- Tokens no SecureStore, nunca em armazenamento comum.
- Siga o layout de `design/prototype/` e `design/screens/`; numeração das telas igual a `docs/screens.md`.
