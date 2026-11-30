# Tokens de design (pin.go)

Tirados do protótipo. No app, viram o tema do Gluestack com nomes semânticos; nenhum componente usa valor solto.

## Cores

| Token | Valor | Uso |
| --- | --- | --- |
| `primary` | `#0B6BCB` | Botão principal, barra de progresso, aba ativa |
| `primary-hover` | `#0959AA` | Pressionado |
| `primary-soft` | `#E3F0FC` | Fundo de chip selecionado, aba ativa |
| `primary-soft-foreground` | `#0A4F96` | Texto sobre `primary-soft` |
| `link` | `#0B5FB4` | Links |
| `background` | `#F5F8FB` | Fundo das telas |
| `surface` | `#FFFFFF` | Cards |
| `foreground` | `#14202E` | Texto principal |
| `muted-foreground` | `#556070` | Texto secundário |
| `border` | `#D9E2EC` | Bordas de botão secundário e chips |
| `border-subtle` | `#E1E8F0` | Bordas de card |
| `input-border` | `#7D8AA0` | Borda de campo (3:1) |
| `heart` | `#E5534B` | Vida cheia |
| `heart-empty` | `#7D839A` | Vida vazia (contorno, 3:1) |
| `success-soft` / `success-foreground` | `#DDF3E7` / `#14532D` | Chip "Animado" |
| `premium-soft` / `premium-foreground` | `#FFF1CC` / `#5A3D00` | Selo Premium |
| `warning-soft` / `warning-foreground` | `#FFF4DB` / `#4A3410` | Aviso de saúde e de teto |
| `destructive` | `#B42318` | Excluir conta |
| `disabled` / `disabled-foreground` | `#E4E9EF` / `#5B6676` | Botão desabilitado |
| `pet-fill` | `#5BB8F5` | Corpo da gota (cor azul) |
| `pet-stroke` | `#1E3A5F` | Contorno e rosto da gota |

Cores alternativas da gota: azul `#5BB8F5`, verde-água `#5FD0C0`, lilás `#B49CF2`, laranja `#F7B96B`.

## Tipografia

Nunito (Google Fonts), pesos 400, 600, 700 e 800.

| Estilo | Tamanho / altura | Peso |
| --- | --- | --- |
| Título de tela | 26 / 32 | 800 |
| Título de seção | 18–22 | 800 |
| Número grande | 28–36 | 800 |
| Corpo | 15–16 / 22 | 400–700 |
| Rótulo | 13–14 | 700–800 |
| Etapa ("PASSO 1 DE 4") | 13, caixa alta | 800 |

## Espaçamento e forma

- Margem lateral 24; topo 59 (área segura); fundo 34.
- Espaços: 4, 6, 8, 10, 12, 14, 16, 18, 20, 24.
- Raios: botão 16, card 24 (pequeno 18–20), chip 999, campo 14, folha inferior 28.
- Botão principal: altura mínima 56; botões de registro 72. Alvo mínimo 44.
- Navegação inferior: 84 de altura, 3 abas (Início, Histórico, Perfil).
