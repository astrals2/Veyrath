# Pedido 6: revisão do que já foi entregue

Use a skill `$game-visual-master`.

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`. Escreva somente em `design/**` (exceto
`design/SCHEMA.md`).

Revise, no jogo real, o que foi entregue nos pedidos `docs/pedidos/1-boneca-combate.md`,
`2-movimento.md` e `3-inimigos-npcs.md`: boneca (mãos e roupa), animações de combate, planar, escalar, nado e
salto, inimigos e NPCs. Liste para si os defeitos visíveis na câmera de jogo, do pior para o menor, e corrija.
Não refaça o que já está bom. Capturas anteriores em
`C:/Users/gusta/AppData/Local/Temp/claude/s/480474551964/scratchpad/` (`sheet.png`, `sheet2.png`, `draw.png`).
Rode `npm run validate:design` e `npm test` no fim.

Inclua também os penhascos (pedido 4, SCHEMA §28, `design/world/cliffs.json`). No jogo eles continuam parecendo
paredes lisas, com pedras soltas, muito espaçadas e algumas com aparência de flutuar. A engine espalha pelas
encostas com inclinação acima de `minSlope` e, se passar de `maxInstances`, descarta pontos por igual no mapa todo.
