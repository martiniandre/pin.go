# pin.go

App mobile em que você cuida de uma gota, o Pingo, que vive da sua constância de beber água. Android e iOS, Brasil, português.

Este repositório começa só com o planejamento: escopo, telas, regras para os agentes e um time de subagentes pronto para o Antigravity. O código do app e da API é criado a partir daqui.

## O que tem aqui

| Pasta ou arquivo | Conteúdo |
| --- | --- |
| `AGENTS.md` | Instruções que todo agente lê |
| `docs/scope.md` | Escopo completo: requisitos funcionais e não funcionais, regras do pet, dados, stack e telas |
| `docs/screens.md` | Telas, fluxos e estados |
| `docs/api.md` | Rascunho dos endpoints |
| `docs/backlog.md` | Ordem de construção do MVP |
| `docs/decisions.md` | Decisões tomadas e pontos em aberto |
| `docs/orchestrator-guide.md` | Como funciona o orquestrador com subagentes |
| `design/prototype/index.html` | Protótipo navegável das 20 telas (abra no navegador) |
| `design/screens/` | PNG de cada tela |
| `design/tokens.md` | Cores, tipografia e espaçamentos |
| `design/canvas-source/` | Fontes originais do canvas de Design do Claude |
| `.agents/rules/` | Regras de produto, backend e app |
| `.agents/agents/` | Orquestrador e subagentes (backend, mobile, revisão) |
| `.agents/workflows/` | Comandos `/bootstrap`, `/orquestrar` e `/revisar` |
| `.agents/skills/pet-rules/` | Regras do pet, carregadas sob demanda |
| `app/`, `backend/` | Vazios até o `/bootstrap` |

## Como começar no Antigravity

1. Descompacte, entre na pasta e rode `git init && git add . && git commit -m "chore: planning docs"`.
2. Abra a pasta no Antigravity.
3. Confira a observação sobre nomes de ferramentas em `docs/orchestrator-guide.md` (seção "Cuidado com os nomes das ferramentas").
4. Rode `/bootstrap` para criar o app e a API vazios.
5. Rode `/orquestrar Fase 1 do docs/backlog.md` e siga fase a fase.

## Versões vivas

- Escopo: https://claude.ai/artifact/2samtgTwgTtnfgKsnSnuYP
- Canvas das telas: https://claude.ai/artifact/T48fj114EZx6ri5Z4xMjXS
