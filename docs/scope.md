# pin.go: requisitos e escopo

> Exportado em 29/11/2026 do doc vivo: https://claude.ai/artifact/2samtgTwgTtnfgKsnSnuYP
> Onde este arquivo e o doc divergirem, atualize os dois. Para regras do pet, `.agents/skills/pet-rules/SKILL.md` segue este arquivo.

## Visão e decisões

O pin.go é um app mobile em que o usuário cuida de um pet que vive da constância de registrar água. Um dia sem registro custa uma vida; um copo registrado acorda o pet. O grátis lembra de beber água; o Premium lembra na hora certa e conta sozinho.

**Decisões já tomadas**

- **Mesmo núcleo do Papeto.** Vidas, humor, sequência, pontos, avisos gentis e exportar ou excluir dados reaproveitam a base técnica do Papeto.
- **Registro com um toque.** Copo ou garrafa, sem IA em nenhum plano. Sem custo por uso, então sem limite no grátis.
- **O pet reage ao registro, nunca à quantidade.** Beber mais não dá mais pontos nem mais vida. O dia conta com um registro.
- **O pet não morre.** Ele passa por cansado, sonolento e desmaiado, e volta com um copo registrado. Pontos, visuais e histórico nunca se perdem.
- **Teto de segurança.** A meta tem limite, não existe ranking de quem bebe mais e o app não substitui orientação médica.
- **Um pet só: a gota.** Mais espécies só se o beta pedir. O pet de exemplo nas telas se chama Pingo.
- **Arte e nome originais.** Não copiar mascote, texto ou identidade de nenhum concorrente.

**Referências de mercado**

- Plant Nanny: planta que cresce com a água bebida, o concorrente mais próximo.
- WaterMinder e Waterllama: registro por toque, widgets e integração com saúde.
- Finch: pet de autocuidado de baixa pressão, a referência de tom.

**Público inicial:** pessoas que querem criar o hábito de beber água, no Brasil, em português, sem verificação de idade.

**Antes de registrar o nome:** busca no INPI (classes 9, 41 e 42), WIPO e USPTO, domínios (.app, .com e .com.br) e @ nas redes.

## Escopo

O MVP entrega o laço completo do pet de água (nomear, registrar, ganhar vida, desmaiar, voltar) em Android e iOS, com widget e sem IA. O Premium da Fase 2 traz só quatro recursos: lembretes inteligentes, pausa, painel de constância e visuais do pet.

| Módulo | MVP (Fase 1) | Depois (Fases 2 e 3) | Fora do escopo |
| --- | --- | --- | --- |
| Conta e perfil | Apple, Google ou e-mail e senha, consentimento LGPD, exportar e excluir conta | Vincular métodos de login, vários aparelhos | Verificação de idade |
| Pet | Uma gota: nomear, cor, 4 estados, vidas, desmaio e retorno | Visuais do pet (cenários, cores, acessórios), evolução por nível | Pet que morre ou perde progresso |
| Registro de água | Copo ou garrafa com um toque, tamanhos do usuário, desfazer, registro retroativo do dia | Outras bebidas (chá, café, suco) por toque | Contagem de calorias ou nota da bebida |
| Meta | Meta diária definida pela pessoa, com sugestão neutra e teto de segurança | Nenhuma mudança prevista | Meta prescrita por condição de saúde |
| Widget e atalhos | Widget de tela inicial com registro de um toque, atalho no ícone | Widget de tela bloqueada, Siri e Google Assistente | Complicações de relógio no MVP |
| Lembretes | Lembretes simples em horário fixo, limite por dia e horário silencioso | Lembretes inteligentes por clima e rotina (Premium) | Avisos de culpa ou cobrança |
| Histórico | Últimos 7 dias: dias com registro e copos por dia | Painel de constância completo (Premium) | Ranking de quem bebe mais |
| Pausa | Não incluído | Pausa de 1, 3 ou 7 dias sem perder vidas (Premium) | Diagnóstico médico |
| Social | Cartão do pet para compartilhar | Nenhuma mudança prevista | Rankings de volume, grupos e pet coletivo |
| Integrações | Nenhuma | Clima por cidade, só para os lembretes inteligentes | Relógios, apps de saúde e garrafas conectadas, por enquanto |
| Monetização | Gratuito | Assinatura mensal ou anual | Anúncios, venda de dados |
| Administração | Métricas de retenção e feature flags | Painel de suporte | App web completo |

## Grátis e Premium

O núcleo fica grátis para sempre, porque manter o pet vivo nunca pode exigir pagamento. O Premium vende conforto, personalização e análise; os lembretes inteligentes são o principal motivo para pagar.

**Regras da divisão**

1. **Manter o pet vivo nunca exige assinatura.** Registro, vidas, estados e retorno são grátis.
2. **Segurança e direitos nunca ficam atrás de paywall:** teto da meta, aviso de saúde, horário silencioso, exportar e excluir dados.
3. **Quem paga não ganha vantagem.** Visuais e cenários são só estéticos.
4. **Premium enxuto.** São quatro recursos, nenhum com custo de IA. O que não justifica uma assinatura fica fora até os dados do beta pedirem.
5. **Quem cancela mantém o pet,** os pontos e o histórico, e perde só os recursos Premium.

| Recurso | Requisitos | Plano | Por quê |
| --- | --- | --- | --- |
| Conta, login, exportar e excluir dados | RF-01 a RF-05 | Grátis | Direito do usuário e obrigação legal |
| Pet, estados e vidas | RF-10 a RF-14 | Grátis | É o produto central |
| Registro por toque, tamanhos, outras bebidas e desfazer | RF-20 a RF-24, RF-28 | Grátis | Sem custo e base do hábito |
| Meta diária com teto e aviso de saúde | RF-30 a RF-32 | Grátis | Segurança |
| Widget e atalho do ícone | RF-25, RF-26 | Grátis | Registrar sem abrir o app |
| Lembretes em horário fixo e horário silencioso | RF-40 a RF-43 | Grátis | Controle do usuário |
| Histórico dos últimos 7 dias | RF-50 | Grátis | Visão básica do hábito |
| Cartão do pet compartilhável | RF-60 | Grátis | Crescimento orgânico |
| **Lembretes inteligentes** | RF-44, RF-45, RF-47 | Premium | O principal motivo para pagar: lembrar na hora certa |
| **Pausa** | RF-15 | Premium | Viagem ou doença sem perder vidas, mesma regra do Papeto |
| **Painel de constância** | RF-51 a RF-53 | Premium | Visão profunda do próprio hábito |
| **Visuais do pet** | RF-16 | Premium | Cenários e acessórios, só estética e barato de manter |
| Assinatura, restaurar e cancelar | RF-80 a RF-83 | Todos | Gestão do plano |
| Métricas e feature flags | RF-90, RF-91 | Interno | Não é recurso do usuário |

**Fora por enquanto** (voltam só se o beta mostrar demanda): pet da família, garrafa por foto com IA, relógios e garrafas conectadas, Apple Saúde e Health Connect, meta ajustada por clima ou treino e vários pets.

## Requisitos funcionais

Prioridade: **M** = precisa estar no MVP, **S** = entra logo depois, **C** = desejável. A coluna Plano diz quem tem acesso.

### Conta e privacidade

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-01 | O usuário cria conta com Apple, Google ou e-mail e senha (com e-mail confirmado) | M | Grátis |
| RF-03 | O usuário aceita termos e política de privacidade e consente separadamente com o uso de dados de hidratação | M | Grátis |
| RF-04 | O usuário exporta seus dados e exclui a conta dentro do app, com 30 dias para desistir | M | Grátis |
| RF-05 | O usuário vincula outro método de login e recupera o acesso se perder um deles | S | Grátis |

Sem verificação de idade: a classificação da loja e os termos indicam o público. Revisar com o jurídico o tratamento de dados de crianças e adolescentes (LGPD, art. 14).

### Pet

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-10 | O usuário dá um nome de até 20 letras à gota e escolhe uma cor básica | M | Grátis |
| RF-11 | O pet tem os estados animado, cansado, sonolento e desmaiado, cada um com animação própria e alternativa sem movimento | M | Grátis |
| RF-12 | O pet tem vidas (2 ao começar, máximo 4): perde uma quando o dia termina sem registro e ganha +1 por dia com registro (1x por dia, até o máximo de 4) | M | Grátis |
| RF-13 | Um registro acorda o pet desmaiado com 1 vida e mostra uma mensagem acolhedora de retorno, sem perder pontos, visuais ou histórico | M | Grátis |
| RF-14 | O pet ganha pontos e sequência pelo dia com registro, nunca pela quantidade bebida | M | Grátis |
| RF-15 | O usuário pausa o pet por 1, 3 ou 7 dias (viagem, doença), sem perder vidas e com a sequência guardada | S | Premium |
| RF-16 | O usuário desbloqueia cenários, cores e acessórios, só visuais | S | Premium |

### Registro de água

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-20 | O usuário registra um copo ou uma garrafa com um toque na tela inicial | M | Grátis |
| RF-21 | O usuário define os próprios tamanhos de copo e garrafa (em ml) e escolhe o padrão | M | Grátis |
| RF-22 | O usuário desfaz o último registro por 5 segundos e apaga ou edita registros do dia, com o estado do pet recalculado | M | Grátis |
| RF-23 | O usuário registra algo esquecido em outro horário do mesmo dia ou do dia anterior | M | Grátis |
| RF-24 | O registro funciona sem internet e sincroniza depois, sem duplicar | M | Grátis |
| RF-25 | Um widget de tela inicial mostra o pet e registra o copo padrão com um toque | M | Grátis |
| RF-26 | Um atalho no ícone do app (toque longo) registra copo ou garrafa | S | Grátis |
| RF-28 | O usuário registra chá, café e suco por toque, que contam para o dia sem julgamento da bebida | S | Grátis |

### Meta e segurança

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-30 | O usuário define a própria meta diária em ml, com uma sugestão neutra que pode ignorar | M | Grátis |
| RF-31 | A meta tem teto de segurança; acima de um volume no dia, o app mostra um aviso gentil e o pet não premia o excesso | M | Grátis |
| RF-32 | O app mostra no onboarding e nos ajustes que não substitui orientação médica e que quem tem restrição de líquidos deve falar com o médico | M | Grátis |

### Lembretes

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-40 | O usuário cria lembretes em horários fixos ou em intervalo entre dois horários | M | Grátis |
| RF-41 | O usuário escolhe horário silencioso e desliga qualquer aviso; nenhum aviso de vida sai de madrugada | M | Grátis |
| RF-42 | O app envia no máximo um número fixo de avisos por dia (valor inicial 6) e nenhum depois do pet desmaiar | M | Grátis |
| RF-43 | O texto dos avisos nunca culpa o usuário nem cita corpo, peso ou aparência | M | Grátis |
| RF-44 | Lembretes inteligentes adiantam ou somam avisos em dia quente na cidade do usuário | S | Premium |
| RF-45 | Lembretes inteligentes aprendem a rotina (horários em que o usuário costuma registrar) e evitam avisar logo depois de um registro | S | Premium |
| RF-47 | O app usa a cidade do usuário (escolhida ou aproximada, nunca a localização exata) para o clima | S | Premium |

### Histórico e painel

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-50 | O usuário vê os últimos 7 dias: dias com registro, copos e ml por dia contra a própria meta | M | Grátis |
| RF-51 | Painel: sequência atual e recorde, dias com registro no mês e calendário | S | Premium |
| RF-52 | Painel: horários em que o usuário mais esquece e dias da semana mais fracos | S | Premium |
| RF-53 | Painel: comparação com o próprio mês anterior e resumo semanal compartilhável | S | Premium |

### Social

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-60 | O usuário gera e compartilha um cartão do pet e da sequência | S | Grátis |

### Assinatura

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-80 | O usuário assina pelo sistema de compras da loja ou pelo checkout web, e o plano é validado no servidor | S | Todos |
| RF-81 | O usuário restaura a assinatura ao trocar de aparelho | S | Todos |
| RF-82 | Ao cancelar ou expirar, o usuário mantém pet, pontos e histórico; lembretes inteligentes voltam a horário fixo | S | Todos |
| RF-83 | A tela de assinatura mostra o que é grátis e Premium, o preço e como cancelar, sem contagem regressiva falsa | S | Todos |

### Administração

| ID | Requisito | Prioridade | Plano |
| --- | --- | --- | --- |
| RF-90 | O time vê métricas de ativação, retenção, uso do widget e retorno depois do desmaio | M | Interno |
| RF-91 | O time liga e desliga funcionalidades por feature flag, sem nova versão do app | S | Interno |

## Requisitos não funcionais

Os números abaixo são metas iniciais de projeto, para ajustar depois de medir o app real. Valem para todos os planos; depende do plano só o RNF-24 (assinatura).

| ID | Categoria | Requisito | Meta |
| --- | --- | --- | --- |
| RNF-01 | Desempenho | Abertura do app até a tela do pet | até 2 s em aparelho intermediário |
| RNF-02 | Desempenho | Registro de um copo | o pet reage em até 100 ms (atualização otimista), API em até 300 ms no percentil 95 |
| RNF-03 | Desempenho | Animações do pet | 60 quadros por segundo, sem travar a interface |
| RNF-04 | Desempenho | Widget | atualiza em até 2 s após o toque, sem abrir o app |
| RNF-05 | Disponibilidade | API em produção | 99,5% ao mês, com backups diários |
| RNF-06 | Offline | Registrar sem internet | grava no aparelho, sincroniza depois com id único por registro, sem duplicar nem perder |
| RNF-07 | Segurança | Autenticação e sessão | tokens com expiração, senhas com argon2, limite de tentativas, tokens no Keychain e no Keystore |
| RNF-08 | Segurança | Tráfego e armazenamento | HTTPS em tudo e dados sensíveis criptografados em repouso |
| RNF-09 | Privacidade (LGPD) | Dados de hidratação e saúde | consentimento específico, coleta mínima, finalidade declarada, nenhuma venda ou repasse |
| RNF-10 | Privacidade (LGPD) | Direitos do titular | exportar em JSON a qualquer momento, exclusão com 30 dias para desistir e pedidos respondidos em até 15 dias |
| RNF-11 | Privacidade | Localização para o clima | só a cidade, nunca coordenadas guardadas |
| RNF-13 | Bem-estar | Texto e regras de jogo | sem culpa, sem mencionar corpo ou peso, sem punição permanente e sem premiar excesso |
| RNF-14 | Segurança de saúde | Teto da meta | meta máxima configurável no servidor (valor inicial a validar com profissional de saúde) e aviso acima dela |
| RNF-15 | Acessibilidade | Interface | WCAG AA, alvos de 44 pt, leitor de tela, fonte grande, cor nunca é o único sinal, alternativa sem animação |
| RNF-17 | Custo | Infraestrutura no início | até cerca de US$ 50 por mês até as primeiras centenas de usuários |
| RNF-18 | Bateria | Lembretes e widget | sem localização em segundo plano; lembretes agendados no servidor ou localmente |
| RNF-19 | Compatibilidade | Plataformas | Android 8 ou superior e iOS 16 ou superior (widgets interativos pedem iOS 17) |
| RNF-20 | Localização | Idioma e fuso | português do Brasil primeiro, virada do dia no fuso do usuário, ml como unidade |
| RNF-21 | Confiabilidade | Regras do pet | calculadas no servidor, iguais em qualquer aparelho, com testes de fuso e horário de verão |
| RNF-22 | Observabilidade | Erros e uso | rastreio de erros, logs sem dados pessoais, painel de métricas |
| RNF-23 | Manutenibilidade | Código | Python e TypeScript tipados, testes da lógica do pet, CI em cada mudança, reuso dos módulos do Papeto |
| RNF-24 | Pagamentos | Assinatura | pagamento pelas lojas ou checkout web, sem guardar cartão, plano validado no servidor |
| RNF-25 | Lojas | Conformidade | política de privacidade pública, declarações de dados de saúde e aviso de que o app não substitui profissional |

## Regras do pet

O pet vive do dia com registro, não do volume. Um copo basta para o dia contar; a meta é só uma referência da própria pessoa.

### Vidas

| Regra | Valor |
| --- | --- |
| Vidas ao começar | 2 |
| Máximo de vidas | 4 |
| Como ganhar uma vida | +1 por dia com registro (1x por dia, até o máximo de 4) |
| Como perder uma vida | Terminar o dia sem nenhum registro, no fuso do usuário |
| Pausa (Premium) | O pet não perde vidas e a sequência fica guardada |
| Sem vidas | O pet desmaia; um registro acorda ele com 1 vida |

### Estados

| Estado | Quando aparece | Animação sugerida (gota) |
| --- | --- | --- |
| Animado | Registrou hoje e tem vidas | Pulinho e brilho |
| Cansado | 1 dia sem registro | Gota mais achatada, olhos caídos |
| Sonolento | 2 dias sem registro | Bocejo, “zzz” leve |
| Desmaiado | Vidas zeradas | Poça deitada, olhos em x |
| Pausado | Pausa ativa (Premium) | Dormindo de touca |
| Comemorando | Ganhou vida, bateu sequência ou assinou | Respingos e confete, toca uma vez |
| Acordando | Primeiro registro depois do desmaio | Volta a ser gota e sorri, toca uma vez |

O servidor devolve o estado (`happy`, `tired`, `sleepy`, `fainted`, `paused`) e os eventos (`wake_up`, `life_lost`, `celebrate`).

### Pontos (valores a testar)

| Evento | Pontos | Regra |
| --- | --- | --- |
| Dia com registro | 10 + 1 vida | Uma vez por dia, seja um copo ou dez (vida até o máximo de 4) |
| Meta do dia cumprida | +5 | A meta é a da própria pessoa; acima do teto não soma nada |
| Retorno depois do desmaio | +5 | Uma vez por retorno (acorda com 1 vida) |
| Pausa | 0 | Não perde pontos nem sequência |

### Cuidados

- **Teto de segurança.** Beber água demais também faz mal: a meta tem limite, o pet nunca premia exagero e não existe ranking de quem bebe mais.
- **Aviso de saúde.** Quem tem problema renal ou cardíaco pode ter restrição de líquidos. A meta é ajustável e o app avisa que não substitui orientação médica.
- **Lembretes sem cobrança.** Avisos gentis, com limite por dia e horário silencioso, nunca com culpa.
- **Linguagem.** O app fala em “registrar”, não em “alimentar o pet”. A vida cai por falta de registro, não por falta de água.
- **Anti-abuso.** Limite de registros por minuto e nada de datas futuras; registro retroativo só do dia anterior.

## Dados, integrações e stack

O pin.go usa a mesma stack e os mesmos padrões do Papeto: React Native com Expo no app, FastAPI com PostgreSQL e Redis na API, Ports and Adapters para todo serviço externo. O que muda é o domínio: sai a refeição, entra o registro de água.

### Modelo de dados

Nomes em inglês. O estado do pet não é gravado: é calculado a partir de `last_log_day` e `pause_until`. Não existe peso, altura nem ranking de volume, de propósito.

| Entidade | Campos principais | Observação |
| --- | --- | --- |
| user | id, auth_provider, email, password_hash, timezone, city, created_at, deleted_at | city só para o clima (Premium) |
| pet | id, user_id, name, color, lives, points, streak, last_log_day, pause_until | Um pet por usuário |
| water_log | id (gerado no aparelho), user_id, logged_at, volume_ml, container, drink, source | source: tap ou widget |
| container_preset | id, user_id, kind (cup, bottle), volume_ml, is_default | Tamanhos do usuário |
| daily_goal | id, user_id, goal_ml, valid_from | Teto aplicado no servidor |
| reminder | id, user_id, kind (fixed, interval, smart), times, quiet_start, quiet_end, enabled | |
| points_event | id, pet_id, reason, points, created_at | Só valores positivos |
| consent | id, user_id, document, version, accepted_at | Prova de aceite (LGPD) |
| push_token | id, user_id, token, platform | |
| subscription (Fase 2) | user_id, plan, status, expires_at, provider, external_ids | Mesma tabela do Papeto |

### Integrações

| Porta | Primeiro adaptador | Fase |
| --- | --- | --- |
| AuthProvider | Apple, Google, e-mail (do Papeto) | 1 |
| PushProvider | Expo Push | 1 |
| WidgetBridge | WidgetKit (iOS) e Glance (Android), com App Group compartilhado | 1 |
| AnalyticsProvider e ErrorReporter | PostHog e Sentry (do Papeto) | 1 |
| PaymentProvider | Stripe e compra da loja (do Papeto) | 2 |
| WeatherProvider | A definir (Open-Meteo ou similar), por cidade | 2 |

### Stack

- **App:** React Native com Expo e TypeScript, Expo Router, Gluestack UI com NativeWind, TanStack Query com atualização otimista, MMKV para a fila offline, Lottie ou Rive para o pet, módulos nativos para os widgets.
- **API:** FastAPI com Pydantic v2, SQLAlchemy 2.0 assíncrono, Alembic, ARQ para lembretes e virada do dia.
- **Infra:** Docker, GitHub Actions, Fly.io em São Paulo, Postgres gerenciado, Upstash Redis, Expo EAS.
- **Reuso do Papeto:** conta, consentimento, vidas, sequência, pontos, assinatura, exportar e excluir dados entram como módulos compartilhados; só o registro e a meta são novos.

## Telas e fluxos

Protótipo estático em `design/prototype/index.html` (abre no navegador e navega pelos botões), PNGs em `design/screens/` e o canvas vivo em https://claude.ai/artifact/T48fj114EZx6ri5Z4xMjXS. Onde a tabela e as telas diferirem, valem as telas.

| # | Tela | O que mostra | Requisitos | Plano e fase |
| --- | --- | --- | --- | --- |
| 1 | Entrar | Pet, nome do app, Apple, Google ou e-mail | RF-01 | Grátis, MVP |
| 2 | Termos e privacidade | Duas caixas e resumo do que guardamos; Continuar só com as duas marcadas | RF-03 | Grátis, MVP |
| 3 | Dê um nome | Nome até 20 letras, 4 sugestões e a cor da gota | RF-10 | Grátis, MVP |
| 4 | Meta do dia | Meta com teto, copo e garrafa padrão, aviso de saúde | RF-21, RF-30 a RF-32 | Grátis, MVP |
| 5 | Permitir avisos | Exemplo de aviso gentil, limite por dia, Agora não | RF-40 a RF-43 | Grátis, MVP |
| 6 | Início | Pet, vidas, sequência, progresso do dia, Copo e Garrafa com um toque | RF-11, RF-12, RF-14, RF-20 | Grátis, MVP |
| 7 | Início depois de registrar | Pet comemorando, +250 ml e aviso com Desfazer | RF-22 | Grátis, MVP |
| 8 | Outra quantidade | Tamanhos, quando (agora, mais cedo, ontem) e bebida | RF-21, RF-23, RF-28 | Grátis, MVP |
| 9 | Widget | Widget médio e pequeno com registro de um toque | RF-25 | Grátis, MVP |
| 10 | Histórico | 7 dias contra a meta, dia sem registro marcado, registros de hoje para apagar | RF-22, RF-50 | Grátis, MVP |
| 11 | Teto de segurança | Aviso gentil acima do teto, sem pontos extras | RF-31 | Grátis, MVP |
| 12 | Perdeu uma vida | Vidas restantes, registrar agora ou pausar | RF-12 | Grátis, MVP (pausa Premium) |
| 13 | Pet desmaiado | O que continua guardado e como acordar | RF-13 | Grátis, MVP |
| 14 | Perfil | Meta, recipientes, lembretes, pausa, fuso, aviso de saúde, exportar, excluir, sair | RF-04, RF-21, RF-30 | Grátis, MVP |
| 15 | Lembretes | Horários fixos ou intervalo, não incomodar, máximo por dia, atalho para os inteligentes | RF-40 a RF-42, RF-44 | Grátis, MVP |
| 16 | Excluir conta | O que se perde, 30 dias para desistir, exportar antes; botão só libera após confirmar | RF-04 | Grátis, MVP |
| 17 | Assinar Premium | Os quatro recursos, anual ou mensal, restaurar, Agora não | RF-80, RF-81, RF-83 | Premium, Fase 2 |
| 18 | Premium ativo | O que foi liberado e pedido da cidade para o clima | RF-47 | Premium, Fase 2 |
| 19 | Painel de constância | Sequência, recorde, calendário, períodos em que mais esquece, resumo compartilhável | RF-51 a RF-53 | Premium, Fase 2 |
| 20 | Pausar o pet | 1, 3 ou 7 dias e quando volta | RF-15 | Premium, Fase 2 |

**Fluxos**

1. **Primeiro acesso:** Entrar → Termos e privacidade → Dê um nome → Meta do dia → Permitir avisos → Início.
2. **Registrar água:** Início (ou widget) → Copo ou Garrafa → Início depois de registrar, com Desfazer por 5 s. Outra quantidade abre a folha de registro. Acima do teto, aparece o aviso de segurança.
3. **Vidas:** ao abrir o app depois de um dia sem registro, aparece Perdeu uma vida; sem vidas, Pet desmaiado; um registro acorda o pet.
4. **Perfil e conta:** lembretes, meta, exportar e excluir conta.
5. **Premium:** Assinar → Premium ativo → Início. Entra pela pausa, pelo histórico de 30 dias, pelos lembretes inteligentes e pelo Perfil.

**Estados que toda tela de dados trata:** carregando, sem conexão (o registro entra na fila e sincroniza depois), erro com Tentar de novo, fonte grande e leitor de tela.
