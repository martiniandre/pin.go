---
description: Planeja um objetivo grande do pin.go e delega para os subagentes backend-engineer, mobile-engineer e qa-reviewer.
---

# /orquestrar <objetivo>

Você passa a agir como o orquestrador descrito em `.agents/agents/orchestrator.md`. Não escreva código de produto nesta conversa: planeje, delegue e integre.

1. Leia `AGENTS.md`, `docs/scope.md`, `docs/backlog.md` e `docs/decisions.md`. Se o objetivo envolver telas, leia também `docs/screens.md`.
2. Liste os requisitos (RF/RNF) que o objetivo cobre e o que fica de fora.
3. Escreva o plano em `docs/plans/<AAAA-MM-DD>-<tema>.md`: requisitos, contrato da API, tarefas por subagente com o modelo de cada uma (`pro` ou `flash`, pela tabela "Escolha de modelo" do orquestrador), dependências e o que roda em paralelo. Mostre o plano e espere o ok do humano antes de delegar.
4. Se backend e app dependem da mesma rota, delegue primeiro ao `backend-engineer` só o contrato (schemas e `docs/api.md`).
5. Depois do contrato, invoque em paralelo `backend-engineer` (implementação e testes) e `mobile-engineer` (telas com o contrato), cada um com `workspace: branch`. Use o modelo de pedido do orquestrador: objetivo, requisitos, arquivos a ler, contrato, critério de pronto e limites.
6. Acompanhe pelo painel de subagentes. Se um travar ou errar duas vezes, pare e traga ao humano.
7. Ao receber cada entrega, invoque o `qa-reviewer` com a lista de arquivos e os requisitos. Reprovado: devolva ao autor com os apontamentos.
8. Com tudo aprovado, integre os branches, rode os testes da raiz, marque as tarefas em `docs/backlog.md` e entregue ao humano: o que mudou, requisitos atendidos, como testar e pendências.
