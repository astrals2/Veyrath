# GOAL: Combate AAA do Veyrath

Este arquivo é o objetivo persistente da sessão. Leia-o no início de cada sessão, junto com
`design/notes/combate-aaa.md` (progresso). Os dois juntos dizem o que falta e onde retomar.

## Objetivo
Refazer o combate e a vida de todos os inimigos (12 tipos) e NPCs (28), e levar a espada, os especiais
e os dragões ao padrão AAA, com a mesma lógica de combate para jogador, inimigos e bosses.

## Critérios de sucesso (mensuráveis; todos devem passar)
- [ ] `npm run validate:design` sem erros novos.
- [ ] `node scripts/test-game.mjs` passa (12/12 ou mais).
- [ ] `npm run build` sem erros.
- [ ] Os 12 inimigos têm pelo menos 3 golpes em `design/game/enemies.json` (campo `moves`).
- [ ] Os 28 NPCs têm `animations` com idle, walk, talk, gesture, flee, greet em `design/game/npcs.json`.
- [ ] O dragão (dragon) tem 3 fases; o dragon_young tem 2.
- [ ] A espada tem combo de 5 golpes e 3 especiais (Lâmina Azul, Dança de Fogo, Investida Solar) com medidor de foco.
- [ ] Capturas em `design/notes/capturas-combate/` cobrindo: combo da espada, cada especial, sopro e mergulho do dragão,
      fase 3, morte do boss, os 12 inimigos atacando e reagindo, 6 NPCs (um por papel), barra de boss, medidor de foco.
- [ ] Duas rodadas de crítica seguidas sem problema grave (crítica registrada em `design/notes/combate-aaa.md`).

## Regras de continuação (equivalente ao modo persistente)
1. Trabalhe em ciclos: escolha o próximo item não marcado -> implemente -> rode os checks -> capture -> critique.
2. Se algum check falhar, corrija e rode de novo, sem parar para perguntar.
3. Só marque um item quando o check dele passar e a captura correspondente estiver aprovada.
4. Quando todos os critérios passarem, faça uma crítica escrita. Se a crítica apontar problema grave, volte ao ciclo.
   Pare quando houver duas críticas seguidas sem problema grave.
5. Mesmo problema falhando 3 vezes: registre em `design/notes/combate-aaa.md` como bloqueado, e siga para o próximo item.
6. Limite de tempo: 6 horas de trabalho contínuo. Ao chegar, pare no ponto seguro, registre o estado e o próximo passo.
7. Entre um ciclo e outro, não há pausa para aguardar aprovação. Só se espera quando um comando precisa de tempo
   (build, captura). Nesse caso, espere o resultado antes de decidir o próximo passo.
8. Cada iteração termina com uma linha de progresso em `design/notes/combate-aaa.md`: data, o que mudou, o que passou, o que falhou.

## Retomada (quando a sessão for reiniciada ou o contexto for resumido)
1. Leia este arquivo e `design/notes/combate-aaa.md`.
2. Encontre o primeiro item não marcado e o último "próximo passo" registrado.
3. Confirme no código o estado do item antes de continuar, para não repetir trabalho.
4. Continue pelas regras acima.

## Commits e push
- Branch: `feature/combate-aaa`. Commit ao concluir cada item ou marco. Push a cada marco.
- Não faça merge em master.
