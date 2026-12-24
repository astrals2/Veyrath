# GOAL: animações nível AAA (só animação)

Branch `feature/animacoes-aaa`. Levada para a master em 2026-12-24, a pedido do usuário. Não mexer em mapa, história, UI, modelos de NPC, dano ou vida.
O que falta, em detalhe: [FALTA.md](FALTA.md). Diário: [design/notes/animacoes.md](../design/notes/animacoes.md). Ordem: protagonista, chefes, inimigos, NPCs.
Ciclo: um movimento por vez, mudar, folha e medidas, OLHAR, escrever 3 defeitos, corrigir. Três falhas no mesmo problema: registrar e seguir.

## Critérios
- [x] Inventário, folhas de "antes" e medidas prontos; causa do giro estranho encontrada e corrigida
- [ ] Zero salto de quatérnio, punho nos limites, mãos a até 2 cm do cabo, lâmina fora do corpo em todos os golpes. *Parcial:* nos golpes, punho direito e mãos (1,8 cm no pior quadro) resolvidos; ao levar dano armada o punho torce 97° e dobra 94°; a lâmina do aéreo entra 2,5 cm no cabelo e a da solar 1,1 cm no chão
- [ ] Fio alinhado a até 20° na fase de golpe. *Quase:* média de 3 a 6° e pior quadro de 13° no combo; na dança um quadro ficou entre 15 e 21° conforme a medição. No golpe 2 e no 3 o rastro passou a acender quando a lâmina já está cortando, então os quadros de armação saíram da janela medida
- [x] 5 golpes encadeados, especiais, carregado, aéreo e corte na esquiva com 4 fases legíveis e hit stop
- [ ] Pé desliza menos de 3 cm por passada; transições sem salto visível. *Parcial:* andar, correr, disparar, parar, curva e meia-volta em 0,1 ou menos e golpes do combo em 0,3; passam de 3 a saída da esquiva (14), degraus (10), 1º passo na rampa (8), toque do pulo (9), saque emendado no combo (3,8) e o quadro do impacto na dor (6 a 23)
- [x] Inimigos, chefes e NPCs revisados. Avisos abaixo de 0,35 s só em golpe emendado (`corte2` do goblin) e em recuos, que não atacam
- [ ] 60 fps, zero alocação por frame, `validate:design`, `test-game.mjs` e build passando. *Parcial:* validação, testes e build passam; 60 fps não dá para medir aqui (renderização por software); no código de animação saíram as listas e textos criados por quadro, mas o perfil ainda mostra números temporários, a maior parte dentro da Three.js
- [x] Folhas de "depois" e GIF/MP4 comparando antes e depois em `design/notes/capturas-animacao/`
- [x] Duas críticas visuais seguidas sem defeito grave (2ª, 3ª e 4ª)
- [x] `?demo` mostra todos os movimentos
