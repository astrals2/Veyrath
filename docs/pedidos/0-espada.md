# Pedido 0: saque e bainha da espada

Use a skill `$game-visual-master`.

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`. Escreva somente em `design/**` (exceto
`design/SCHEMA.md`).

Reclamação do usuário, palavras dele: "o saque da espada está ridículo, e ela está toda pra fora do personagem".

Captura feita no jogo real (abra e olhe): `C:/Users/gusta/AppData/Local/Temp/claude/s/480474551964/scratchpad/draw.png`
(linha 1: embainhada em 6 ângulos; linhas 2 a 4: `iai`, `draw`, `sheathe` ao longo do tempo).

Corrija a posição e o encaixe da espada embainhada no corpo, o saque, o iai e o embainhar. Revise também as poses
`guard`, `carry` e os outros golpes onde a mesma falha aparecer. Formato: SCHEMA §25 e §26 (`weapon.json`:
`sheath`, `hold`, `points`, `attach`, `keys`, `clip`; clipes em `design/assets/anims/espada.glb`).

Como a engine consome: a bainha segue o osso dos quadris (`sheath.position/direction/up`); nos clipes a espada
segue a mão direita (`weapon.hold`) e passa da bainha para o punho no instante `attach`. `draw` e `sheathe` usam
`keys` quando a personagem está andando. Valide o resultado no jogo (`node scripts/shot.mjs`, ver CLAUDE.md), em
vários ângulos, não só no Blender. Rode `npm run validate:design` e `npm test` no fim.
