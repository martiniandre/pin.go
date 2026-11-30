---
description: Pede ao subagente qa-reviewer uma revisão das mudanças atuais do pin.go.
---

# /revisar

1. Rode `git status` e `git diff --stat` para listar o que mudou.
2. Descubra quais requisitos (RF/RNF) as mudanças tocam, pelos commits ou por `docs/scope.md`.
3. Invoque o subagente `qa-reviewer` com: a lista de arquivos alterados, os requisitos, os comandos de teste do backend e do app e o pedido de veredito no formato dele.
4. Mostre o veredito ao humano. Se houver ajustes, pergunte se deve corrigir agora.
