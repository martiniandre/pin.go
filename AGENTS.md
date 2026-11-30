# pin.go — instruções para agentes

App mobile em que o usuário cuida de uma gota (o pet, nome de exemplo Pingo) que vive da constância de registrar água. Um dia sem registro custa uma vida; um copo registrado acorda o pet. Android e iOS, Brasil, português.

## Onde está cada coisa

| Pasta | Conteúdo |
| --- | --- |
| `docs/scope.md` | Escopo completo: RF, RNF, regras do pet, dados, telas. **Fonte da verdade do produto.** |
| `docs/screens.md` | Telas, fluxos e estados de cada tela |
| `docs/api.md` | Rascunho dos endpoints |
| `docs/backlog.md` | Ordem de construção do MVP, em tarefas |
| `docs/decisions.md` | Decisões já tomadas (não reabrir sem o humano) |
| `design/prototype/` | Protótipo HTML navegável (`index.html`) |
| `design/screens/` | PNG de cada tela |
| `design/tokens.md` | Cores, tipografia, espaçamentos |
| `app/` | App React Native com Expo (TypeScript) |
| `backend/` | API FastAPI (Python) |
| `.agents/` | Regras, subagentes, workflows e skills do Antigravity |

## Regras de ouro

1. **Leia `docs/scope.md` antes de implementar qualquer requisito** e cite o ID (RF-xx, RNF-xx) no commit e no PR.
2. **O estado do pet é calculado no servidor.** O app só exibe o que a API devolve (`happy`, `tired`, `sleepy`, `fainted`, `paused`). As regras estão em `.agents/skills/pet-rules/SKILL.md`.
3. **O pet reage ao registro, nunca à quantidade.** Nunca dê pontos, vidas ou destaque por beber mais. Respeite o teto de segurança.
4. **Segurança e direitos nunca são Premium:** teto, aviso de saúde, horário silencioso, exportar e excluir dados.
5. **Sem verificação de idade, sem IA, sem integrações fora do escopo.** O que está em "Fora por enquanto" no escopo não entra sem o humano pedir.
6. **Textos sem culpa.** Nunca citar corpo, peso ou aparência. Falar em "registrar", não em "alimentar".

## Convenções de código

- Código, nomes, banco, API, commits e comentários em **inglês**. Só o texto que o usuário vê fica em **português**, em arquivos de tradução (i18n).
- `snake_case` no Python e no Postgres, `camelCase` no TypeScript, componentes em PascalCase.
- Todo serviço externo entra por uma porta nossa (Ports and Adapters), com um adaptador Fake para testes.
- Toda cor, espaçamento e fonte vem de tokens do design system (`design/tokens.md`), nunca valor solto.
- Testes junto com o código. A lógica do pet tem testes de fuso horário e virada do dia.

## Como trabalhar neste repositório

- Tarefa grande: use o workflow `/orquestrar` (ver `docs/orchestrator-guide.md`). O agente principal planeja e delega para os subagentes em `.agents/agents/`.
- Tarefa pequena: faça direto, seguindo as regras acima.
- Antes de concluir, rode lint, tipos e testes da parte que mudou. Não marque tarefa como pronta com teste falhando.
- Dúvida de produto que muda comportamento: pare e pergunte ao humano, em português.
