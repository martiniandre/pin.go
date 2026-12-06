---
name: pet-rules
description: Regras do pet do pin.go (vidas, estados, sequência, pontos, pausa, teto de segurança e virada do dia). Use sempre que mexer no cálculo do estado do pet, em registros de água, pontos, lembretes ligados às vidas ou nos testes dessa lógica.
---

# Regras do pet (pin.go)

Fonte: `docs/scope.md`, seção "Regras do pet". Se divergir, o escopo vence e esta skill deve ser atualizada.

## Princípio

O pet vive do **dia com registro**, não do volume. Um registro (qualquer bebida, qualquer ml) faz o dia contar.

## Vidas

| Regra | Valor |
| --- | --- |
| Vidas ao começar | 2 |
| Máximo | 4 |
| Ganhar | +1 por dia com registro (1x por dia, até 4; não acumula no mesmo dia do `wake_up`) |
| Perder | -1 quando um dia termina sem registro, no fuso do usuário |
| Pausa ativa (Premium) | não perde vidas, sequência guardada |
| Zero vidas | estado `fainted`; um registro acorda com 1 vida e evento `wake_up` |

## Estado (calculado na leitura, nunca gravado)

Entradas: `last_log_day`, `pause_until`, `lives`, data local de hoje (pelo `timezone` do usuário).

```
if pause_until and today <= pause_until: paused
elif lives == 0: fainted
elif last_log_day == today: happy
elif days_without_log == 1: tired
elif days_without_log >= 2: sleepy
```

Eventos devolvidos na resposta do registro: `wake_up` (saiu de fainted), `life_gained`, `celebrate` (sequência múltipla de 7 ou assinou), e `life_lost` ao abrir o app depois de um dia sem registro.

## Pontos (valores iniciais)

| Evento | Pontos |
| --- | --- |
| Primeiro registro do dia | 10 (uma vez por dia) |
| Meta do dia cumprida | +5 (uma vez por dia; nada acima do teto) |
| Retorno depois do desmaio | +5 |
| Pausa | 0, sem perda |

Pontos nunca são negativos. Não existe ranking de volume.

## Teto de segurança

- Meta máxima configurável no servidor (`GOAL_MAX_ML`, valor inicial 4000, a validar com profissional de saúde).
- Acima do teto no dia: resposta traz `safety_cap_reached: true`; o app mostra o aviso gentil; nenhum ponto extra.

## Virada do dia e fuso

- O dia é o dia local do usuário (`user.timezone`). O servidor é a fonte da verdade.
- Testes obrigatórios: registro às 23:59 e 00:01, troca de fuso em viagem, horário de verão, registro retroativo do dia anterior.
- Registro retroativo só do dia anterior; datas futuras são recusadas.

## Textos

Sem culpa, sem corpo, peso ou aparência. "Registrar", nunca "alimentar". Exemplos de tom: "O Pingo só precisava de um copo. Que bom que você voltou."
