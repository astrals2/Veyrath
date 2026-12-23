# GOAL: animações nível AAA (só animação)

Branch `feature/animacoes-aaa`, sem merge em master. Não mexer em mapa, história, UI, modelos de NPC, dano ou vida.
Diário: [design/notes/animacoes.md](../design/notes/animacoes.md). Ordem: protagonista, chefes, inimigos, NPCs.
Ciclo: um movimento por vez, mudar, folha e medidas, OLHAR, escrever 3 defeitos, corrigir. Três falhas no mesmo problema: registrar e seguir.

## Critérios
- [ ] Inventário, folhas de "antes" e medidas prontos; causa do giro estranho encontrada **e corrigida**
- [ ] Zero salto de quatérnio, punho nos limites, mãos a até 2 cm do cabo, lâmina fora do corpo em todos os golpes
- [ ] Fio alinhado a até 20° na fase de golpe
- [ ] 5 golpes encadeados, especiais, carregado, aéreo e corte na esquiva com 4 fases legíveis e hit stop
- [ ] Pé desliza menos de 3 cm por passada; transições sem salto visível
- [ ] Inimigos, chefes e NPCs revisados (aviso de pelo menos 0,35 s, recuperação punível, reação por direção, morte própria, NPCs dessincronizados)
- [ ] 60 fps, zero alocação por frame, `validate:design`, `test-game.mjs` e build passando
- [ ] Folhas de "depois" e GIF/MP4 comparando antes e depois em `design/notes/capturas-animacao/`
- [ ] Duas críticas visuais seguidas sem defeito grave
- [ ] `?demo` mostra todos os movimentos
