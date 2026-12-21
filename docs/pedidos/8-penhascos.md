# Pedido 8: rochas dos penhascos

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `$game-visual-master`.

Nas imagens anexadas está o jogo hoje. O usuário reprovou as rochas: "as pedras não deveriam ser retas? elas estão
quadradas". Elas aparecem como caixas enormes: tampa plana, quinas retas, lajes em ângulos diferentes sobrando acima do
chão, com a textura esticada em placas gigantes.

Formato: SCHEMA §28 (novos: `crest`, `yawJitter`). A engine agora abaixa cada rocha para o topo dela ficar no nível do
terreno atrás. Assim a pedra reveste a encosta em vez de sobrar como bloco.

1. Refaça as variantes de `design/assets/props/penhascos.glb` como formação rochosa natural e contínua: sem aparência de
   caixa, e que uma rocha se emende com a vizinha e com o chão de cima.
2. A face continua boa de escalar: `COL_Rock_*` (≤ 100 triângulos) deve seguir a pedra visível de perto (meta: até
   0,25 m de diferença na face), porque a personagem encosta nela. Cada variante ≤ 1.500 triângulos.
3. Corrija a escala da textura para o tamanho da personagem (1,6 m) e ajuste `design/world/cliffs.json`.

Escreva somente em `design/assets/props/penhascos.glb`, `design/assets/textures/` (arquivos novos, se precisar),
`design/assets/CREDITS.md`, `design/world/cliffs.json` e `design/blender/`. Outro pedido do Astra está mexendo em
`hero.json`, `feel.json` e `anims/` ao mesmo tempo: não toque neles. O Claude está escrevendo `src/**`.
Renderize provas com várias rochas lado a lado numa encosta, de frente, de perto e de cima, olhe as imagens e corrija.
Rode `npm run validate:design` no fim.
