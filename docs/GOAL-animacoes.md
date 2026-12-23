# GOAL: animações nível AAA (só animação)

Branch `feature/animacoes-aaa`, sem merge em master. Não mexer em mapa, história, UI, modelos de NPC, dano ou vida.
Diário: [design/notes/animacoes.md](../design/notes/animacoes.md). Ordem: protagonista, chefes, inimigos, NPCs.
Ciclo: um movimento por vez, mudar, folha e medidas, OLHAR, escrever 3 defeitos, corrigir. Três falhas no mesmo problema: registrar e seguir.

## Critérios
- [x] Inventário, folhas de "antes" e medidas prontos; causa do giro estranho encontrada e corrigida
- [ ] Zero salto de quatérnio, punho nos limites, mãos a até 2 cm do cabo, lâmina fora do corpo em todos os golpes. *Parcial:* saltos e punho resolvidos; a mão passa de 2 cm por um quadro na dança (3,7) e ao armar o aéreo (4,0), e a lâmina do aéreo encosta 1 a 2 cm no cabelo e no chão
- [ ] Fio alinhado a até 20° na fase de golpe. *Parcial:* média de 3 a 6° em todos; o combo tem um quadro a 25°
- [x] 5 golpes encadeados, especiais, carregado, aéreo e corte na esquiva com 4 fases legíveis e hit stop
- [ ] Pé desliza menos de 3 cm por passada; transições sem salto visível. *Parcial:* andar, correr, parar e golpes abaixo de 3; curva 4,0 e meia-volta 6,4
- [x] Inimigos, chefes e NPCs revisados. Avisos abaixo de 0,35 s só em golpe emendado (`corte2` do goblin) e em recuos, que não atacam
- [ ] 60 fps, zero alocação por frame, `validate:design`, `test-game.mjs` e build passando. *Parcial:* validação, testes e build passam e a CPU não subiu; 60 fps não dá para medir aqui (renderização por software) e o código da espada ainda cria vetores
- [x] Folhas de "depois" e GIF/MP4 comparando antes e depois em `design/notes/capturas-animacao/`
- [x] Duas críticas visuais seguidas sem defeito grave (2ª e 3ª)
- [x] `?demo` mostra todos os movimentos
