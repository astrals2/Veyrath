# Pedido 7: animação de escalada

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `$game-visual-master`.

O usuário reprovou a escalada atual: "está horrível, parece um sapo, estranho". Ele quer **o mais natural possível**,
baseada no vídeo das imagens anexadas (quadros em ordem, com o tempo em segundos no canto). Estude o tempo e as poses,
e crie animações originais da Iara com essa mecânica corporal. Não copie arquivos de ninguém.

O que se vê no vídeo: salta e agarra com os dois braços esticados; pendura com o corpo quase reto; puxa com os braços e
com o impulso das pernas; sobe **uma perna de cada vez**; passa o tronco dobrado por cima da borda, apoia as mãos, traz
a perna e se levanta. Na estrutura amarela sobe com apoios alternados, o quadril perto da parede e o peso indo para a
perna que empurra.

Defeito do clipe atual (`design/blender/brisa.py`, função `wall`): joelhos e cotovelos abertos para os lados e quase
simétricos, quadril sempre agachado.

Formato: SCHEMA §27 e **§27.1** (novo: papéis, `contacts`, `pace`, `mantlePath`).

1. Clipes `climbIdle`, `climb`, `climbSide`, `climbGrab`, `climbJump`, `mantle`, num `.glb` novo com o mesmo rig do
   `mare.glb`, ligados em `hero.json → animations` com `contacts` nos seis e `pace` em `climb` e `climbSide`.
   Não altere os outros clipes nem `brisa.glb`.
2. Mãos e pés apoiados no plano da parede, sem deslizar durante o apoio. Início e fim dos clipes devem casar entre si.
3. Ajuste `feel.json → movement.climb` (`speed`, `offset`, campos novos).

Escreva somente em `design/character/hero.json`, `design/game/feel.json`, `design/assets/anims/` e `design/blender/`.
Outro pedido do Astra está mexendo nos penhascos ao mesmo tempo: não toque em `props/`, `textures/` nem `world/`. O
Claude está escrevendo `src/**`. Renderize provas em sequência de costas, de lado e em três quartos, olhe as imagens e
corrija o que ainda parecer sapo, boneco duro ou articulação quebrada. Rode `npm run validate:design` no fim.
