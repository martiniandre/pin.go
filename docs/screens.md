# Telas e fluxos

A numeração é a mesma do protótipo (`design/prototype/index.html`) e dos PNGs (`design/screens/`). Onde este arquivo e as telas diferirem, valem as telas.

| # | Tela | Arquivo do protótipo | Requisitos | Plano e fase |
| --- | --- | --- | --- | --- |
| 1 | Entrar (inclui aceite de Termos na criação de conta) | `Main.html` | RF-01, RF-03 | Grátis, MVP |
| 2 | ~~Termos e privacidade~~ *(removida em 06/12/2026)* | `Age.html` | RF-03 | — |
| 3 | Dê um nome (e cor) | `PetName.html` | RF-10 | Grátis, MVP |
| 4 | Meta do dia | `Goal.html` | RF-21, RF-30 a RF-32 | Grátis, MVP |
| 5 | Permitir avisos | `NotifPermission.html` | RF-40 a RF-43 | Grátis, MVP |
| 6 | Início | `Home.html` | RF-11, RF-12, RF-14, RF-20 | Grátis, MVP |
| 7 | Início depois de registrar | `HomeLogged.html` | RF-22 | Grátis, MVP |
| 8 | Outra quantidade | `LogSheet.html` | RF-21, RF-23, RF-28 | Grátis, MVP |
| 9 | Widget | `Widget.html` | RF-25 | Grátis, MVP |
| 10 | Histórico | `History.html` | RF-22, RF-50 | Grátis, MVP |
| 11 | Teto de segurança | `SafetyCap.html` | RF-31 | Grátis, MVP |
| 12 | Perdeu uma vida | `LifeLost.html` | RF-12 | Grátis, MVP |
| 13 | Pet desmaiado | `Fainted.html` | RF-13 | Grátis, MVP |
| 14 | Perfil | `Profile.html` | RF-04, RF-21, RF-30 | Grátis, MVP |
| 15 | Lembretes | `Reminders.html` | RF-40 a RF-42, RF-44 | Grátis, MVP |
| 16 | Excluir conta | `DeleteAccount.html` | RF-04 | Grátis, MVP |
| 17 | Assinar Premium | `Paywall.html` | RF-80, RF-81, RF-83 | Premium, Fase 2 |
| 18 | Premium ativo | `PremiumActive.html` | RF-47 | Premium, Fase 2 |
| 19 | Painel de constância | `Dashboard.html` | RF-51 a RF-53 | Premium, Fase 2 |
| 20 | Pausar o pet | `Pause.html` | RF-15 | Premium, Fase 2 |

## Fluxos

1. **Primeiro acesso:** 1 Entrar (aceite dos Termos na criação de conta) → 3 Dê um nome → 4 Meta do dia → 5 Permitir avisos → 6 Início.
2. **Registrar água:** 6 Início (ou 9 Widget) → Copo ou Garrafa → 7 Início depois de registrar (Desfazer por 5 s). "Outra quantidade" abre 8. Acima do teto do dia, abre 11.
3. **Vidas (ao abrir o app):** dia anterior sem registro → 12 Perdeu uma vida; zero vidas → 13 Pet desmaiado; um registro acorda o pet com 1 vida.
4. **Perfil e conta:** 14 Perfil → 15 Lembretes · 4 Meta · Exportar dados · 16 Excluir conta → 1 Entrar.
5. **Premium:** 17 Assinar → 18 Premium ativo → 6 Início. Entradas: botão de pausa no Início, "30 dias e mais" no Histórico, card de lembretes inteligentes, Perfil. Assinante: 19 Painel e 20 Pausar.

## Estados que cada tela trata

| Tela | Estados |
| --- | --- |
| 1 Entrar | padrão; entrando (botão com progresso, outros desabilitados); falha; conta nova → 2; conta existente → 6 |
| 2 Termos | nenhuma marcada; uma marcada; as duas marcadas (Continuar habilitado) |
| 3 Nome | vazio (botão desabilitado); preenchido; sugestão tocada; limite de 20 letras; cor selecionada |
| 4 Meta | valor no mínimo (500 ml); valor no teto (aviso abaixo do número) |
| 6 Início | animado; cansado; sonolento; desmaiado; pausado; primeiro dia sem registros; assinante |
| 7 Depois de registrar | comemorando; ganhou vida; acordou do desmaio; Desfazer some em 5 s |
| 8 Outra quantidade | tamanho escolhido; horário "mais cedo" com seletor; ontem; salvando; erro |
| 10 Histórico | 7 dias; vazio; depois de apagar (Desfazer por 5 s); 30 dias bloqueado no grátis |
| 11 Teto | aviso; registrar mesmo assim (registra sem pontos) |
| 15 Lembretes | ligados; desligados; negados pelo sistema (link para Ajustes) |
| 16 Excluir conta | confirmação desmarcada (botão desabilitado); marcada; excluindo; feito |
| 17 Assinar | anual ou mensal; processando; recusado; feito (18) |
| 19 Painel | menos de 3 dias de dados; com dados |
| 20 Pausar | 1, 3 ou 7 dias; não assinante (abre 17) |

Toda tela de dados: carregando (skeleton), sem conexão ("Sem conexão. O registro fica guardado e sobe quando voltar."), erro com "Tentar de novo", fonte grande, leitor de tela, reduzir movimento (pet estático).

## Acessibilidade

Contraste AA; bordas de campo e corações vazios com pelo menos 3:1 (`#7D839A`); alvos de 44 pt; sem altura fixa em botões, chips e campos (use altura mínima); rótulo em todo botão só com ícone; seleção com ícone e texto, não só cor; aba atual anunciada; respeitar "reduzir movimento".
