# Como funciona o orquestrador com subagentes no Antigravity

Guia para o humano. Baseado na documentação do Antigravity de novembro de 2026 (https://antigravity.google/docs/subagents e https://antigravity.google/docs/rules). O Antigravity muda rápido: se algo aqui não bater com a sua versão, a documentação oficial vale.

## A ideia em uma frase

Um agente principal (o orquestrador) quebra o trabalho em tarefas e chama subagentes especialistas, cada um com seu papel, suas ferramentas e sua própria janela de contexto, que rodam em paralelo e devolvem o resultado para ele integrar.

```
Você ──▶ Orquestrador (planeja, delega, integra)
              ├──▶ backend-engineer  (backend/)
              ├──▶ mobile-engineer   (app/)
              └──▶ qa-reviewer       (revisa as duas entregas)
```

## Onde cada peça mora neste repositório

| Peça | Arquivo | Como o Antigravity usa |
| --- | --- | --- |
| Regras sempre ativas | `AGENTS.md` | Carregado em toda conversa |
| Regras por assunto | `.agents/rules/*.md` | Frontmatter `trigger`: `always_on`, `glob` (por pasta) ou `model_decision` |
| Subagentes | `.agents/agents/<nome>.md` | Descobertos automaticamente; o principal chama com `invoke_subagent` |
| Workflows | `.agents/workflows/<nome>.md` | Viram comandos: `/orquestrar`, `/bootstrap`, `/revisar` |
| Skills | `.agents/skills/<nome>/SKILL.md` | Conhecimento carregado sob demanda (ex.: `pet-rules`) |

## Anatomia de um subagente

Um arquivo Markdown com frontmatter YAML e o prompt de sistema no corpo:

```markdown
---
name: backend-engineer          # obrigatório, identificador único
description: Implementa a API…  # obrigatório; o planejador usa para decidir quando delegar
mainAgent: false                # true = pode ser escolhido como agente principal no chat
subagent: true                  # true = pode ser chamado por invoke_subagent
model: pro                      # inherit, flash ou pro
commandExecutionPolicy: sandbox # off, auto, eager ou sandbox
skills:
  - .agents/skills/pet-rules
tools:                          # lista explícita de ferramentas permitidas
  - view_file
  - grep_search
  - run_command
---

# System Prompt
Você é…
```

Pontos que importam:

- **Subagente não vê a conversa do pai.** Tudo o que ele precisa tem de ir no pedido: objetivo, requisitos, arquivos a ler, contrato, critério de pronto. Por isso o orquestrador usa um modelo de pedido fixo.
- **Espaço de trabalho:** ao chamar, o pai escolhe `inherit` (mesma pasta), `branch` (um Git worktree isolado, bom para paralelo) ou `share`.
- **Limite de profundidade:** até 10 níveis de subagentes abaixo do principal.
- **Ciclo de vida:** Rodando → Ocioso (terminou e espera) → Encerrado. Mandar mensagem para um ocioso acorda ele com o contexto anterior.
- **Permissões:** o subagente herda do pai os comandos de terminal liberados, as pastas e o sandbox; pedidos de aprovação sobem para a tela principal.
- **Acompanhar:** pelo painel de subagentes no app, ou `Alt+J` na CLI. Para mandar mensagem direta a um subagente na CLI, comece com `@nome`.

## Modelos de cada agente

O campo `model` aceita `inherit` (usa o mesmo do agente que chamou), `flash` (mais rápido e barato) ou `pro` (mais capaz).

| Agente | Modelo padrão | Quem pode trocar |
| --- | --- | --- |
| orchestrator | `pro` | Ninguém: planejar e integrar pede o modelo mais capaz |
| backend-engineer | `pro` | O orquestrador, para `flash` em tarefas simples |
| mobile-engineer | `pro` | O orquestrador, para `flash` em tarefas simples |
| qa-reviewer | `pro` | Ninguém: a revisão é a última barreira |

O padrão fica no arquivo de cada agente. A cada chamada, o orquestrador decide o nível pela tabela "Escolha de modelo" em `.agents/agents/orchestrator.md` e registra a escolha no plano. Tarefas mecânicas (tela estática, textos, CRUD simples) vão em `flash`. Lógica do pet, fuso, registro offline, contrato da API, pagamento e segurança ficam em `pro`. Se o revisor reprovar algo feito em `flash`, o orquestrador refaz em `pro`.

Para mudar um padrão, edite a linha `model:` no arquivo do agente. A documentação diz que o subagente roda no nível de modelo indicado na chamada, mas não mostra o formato exato. Se a sua versão não aceitar escolher o modelo na hora, o padrão do arquivo vale. Aí, para ter as duas opções, crie uma cópia do agente com `model: flash` (por exemplo `mobile-engineer-fast.md`) e diga no orquestrador quando usar cada uma.

## Cuidado com os nomes das ferramentas

A documentação avisa que um nome de ferramenta errado em `tools` pode travar o subagente. Ela só confirma quatro nomes: `view_file`, `replace_file_content`, `grep_search` e `run_command`. Neste repositório também usei:

- `write_to_file` nos engenheiros, para criar arquivos novos;
- `invoke_subagent` no orquestrador, para chamar os subagentes.

**Antes da primeira tarefa real,** confira esses dois nomes na lista de ferramentas da sua versão do Antigravity. Se um subagente ficar parado sem fazer nada, o primeiro suspeito é um nome errado em `tools`: corrija ou remova a linha.

## Como usar no dia a dia

1. **Primeira vez:** abra a pasta no Antigravity e rode `/bootstrap`. Ele monta o app e a API vazios.
2. **Uma fase do backlog:** `/orquestrar Fase 2 do docs/backlog.md (pet e registro)`.
   - O orquestrador lê o escopo, escreve o plano em `docs/plans/` e espera seu ok.
   - Ele pede ao `backend-engineer` o contrato da API primeiro.
   - Depois roda backend e app em paralelo, cada um no seu branch.
   - Manda cada entrega para o `qa-reviewer`, integra e marca o backlog.
3. **Revisão avulsa:** `/revisar` depois de mexer em algo à mão.
4. **Tarefa pequena:** peça direto no chat, sem orquestrar. Orquestrar custa mais e só compensa em trabalho com várias partes.

Também dá para escolher o agente `orchestrator` como agente principal do chat (ele tem `mainAgent: true`) em vez de usar o workflow.

## Alternativas prontas do Antigravity

- **`/swarm`:** divide uma tarefa ampla entre vários agentes que trabalham em arquivos independentes. Disponível em todos os planos.
- **`/teamwork`:** para projetos longos. Só nos planos pagos.
- **`/boost`:** para problema difícil e pontual (bug teimoso, condição de corrida, algoritmo). Só nos planos pagos.
- **`define_subagent`:** o agente cria um subagente temporário durante a conversa, sem arquivo.

Os subagentes customizados deste repositório servem para ter papéis estáveis, com as regras do pin.go embutidas, em vez de depender do planejador escolher sozinho.

## Como criar um subagente novo

1. Crie `.agents/agents/<nome>.md` com `name`, `description`, `tools` e o prompt de sistema.
2. Escreva a `description` pensando em quando ele deve ser chamado: o planejador usa esse texto para decidir.
3. Dê só as ferramentas de que ele precisa. Um revisor não precisa escrever arquivos.
4. Acrescente o novo papel ao `orchestrator.md` e ao workflow `/orquestrar`, dizendo quando chamá-lo.

Candidatos naturais para depois: `designer` (componentes e tokens a partir do protótipo), `release-manager` (EAS, lojas, declarações de privacidade) e `copywriter` (textos em pt-BR seguindo o tom sem culpa).
