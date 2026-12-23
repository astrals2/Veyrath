# Objetivo: mundo, história e propósito

Transformar o Veyrath de "combate e exploração sem propósito" em um jogo com história, mecânica de nomes, mundo que muda e
recompensas com sentido, sem adicionar inimigos, mapa maior ou multiplayer.

Branch: `feature/mundo-proposito`. Diário: [design/notes/mundo-proposito.md](../design/notes/mundo-proposito.md).

## Critérios de sucesso

- [x] D1 a D10 confirmados ou descartados no diário, com evidência.
- [x] T1: trecho do Moinho do Trigo Rubro jogável do início ao fim (critérios em T1).
- [x] T2: nenhum dos 22 pontos de interação executa só som; cada um tem efeito registrado em design/game/interacoes.json.
- [x] T3: enigmas com solução única e pista visível no mundo; ordem fixa, sem sorteio.
- [ ] T4: missões escritas em design/game/missoes.json, no mínimo 6, cada uma ligada a um nome da história.
- [ ] T5: história com 6 nomes, o último é o rei, com 3 opções de nome e finais que mudam.
- [ ] T6: pelo menos 6 recompensas não monetárias com efeito visível ou jogável, e a loja vende pelo menos 3 delas.
- [ ] T7: dia, noite e clima alteram pelo menos uma pista e uma interação; chefes derrotados não renascem após recarregar.
- [ ] T8: dicas de controle aparecem em etapas; trava de mira funciona contra inimigos e bosses, sem atravessar paredes.
- [ ] T9: nenhum texto, nome ou arquivo do projeto cita "nichirin" ou Demon Slayer (busca no projeto inteiro confirma); a lâmina e o especial têm nomes e visual originais.
- [ ] T10: músicas comprimidas, pasta final de até 90 MB, tamanho antes e depois registrado no diário, som testado no navegador.
- [ ] Testes: test-game.mjs com novos testes para nomes (descoberta, escrita, persistência), interações (cada uma com efeito), enigmas (solução única) e cadeia de missões até o rei.
- [ ] validate:design sem erros novos; npm run build sem erros.
- [ ] Capturas em design/notes/capturas-mundo/ cobrindo: pista, escrita do nome, efeito no mundo, missão, trava de mira, dica em etapas, recompensa na loja.
- [ ] Duas críticas seguidas sem problema grave.

## Regras de continuação

1. Trabalhe em ciclos: escolha o próximo critério não marcado, implemente, rode os checks (npm run validate:design, node scripts/test-game.mjs, npm run build), capture no navegador e critique.
2. Se um check falhar, corrija e rode de novo, sem parar para perguntar.
3. Marque um critério em docs/GOAL-mundo-proposito.md somente quando o teste dele passar e a captura correspondente tiver sido conferida por você.
4. Quando todos os critérios estiverem marcados, faça uma crítica escrita. Se a crítica apontar problema grave (confusão de jogador, falta de propósito, bug que quebra o progresso), volte ao ciclo. Pare somente após duas críticas seguidas sem problema grave.
5. Se o mesmo problema falhar três vezes, registre como bloqueado no diário e siga para o próximo critério.
6. Limite de 6 horas de trabalho contínuo. Ao chegar nesse limite, pare em um ponto seguro, registre o estado e o próximo passo no diário.
7. Não espere aprovação entre um ciclo e outro. Só aguarde quando um comando precisa de tempo (build ou captura), e nesse caso espere o resultado antes de decidir o próximo passo.
8. Cada iteração termina com uma linha no diário.
9. Para retomar (sessão reiniciada, contexto resumido), leia docs/GOAL-mundo-proposito.md e design/notes/mundo-proposito.md, encontre o primeiro critério não marcado e confirme no código o estado dele antes de continuar, para não repetir trabalho.
