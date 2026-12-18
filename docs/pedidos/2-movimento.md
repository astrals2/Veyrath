# Pedido 2: movimento

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `frontend-design`.

Qualidade de jogo comercial de alto nível, cel-shading anime. Nada de figuras geométricas empilhadas, nada de
placeholder, nada incompleto. Não copie arquivos, modelos, fontes ou animações de Sekiro ou Genshin: crie originais
no estilo. Assets externos só CC0/CC-BY/OFL, registrados em `design/assets/CREDITS.md`. Pasta `design/assets` ≤ 300 MB.

Escreva somente em `design/**` (exceto `design/SCHEMA.md`). Claude está escrevendo `src/**` em paralelo com o
contrato das seções 24–31 do `design/SCHEMA.md`; não edite código. Rode `npm run validate:design` no fim.
Renderize provas (Blender) dos modelos e poses, olhe as imagens e corrija o que estiver ruim antes de responder.

Formato: SCHEMA §27, §31.

1. **Planador**: mini asa-delta em forma de **pipa japonesa** (bambu e tecido pintado), `design/character/glider.json`
   + `assets/glider/`. Clipe `glide` com as mãos nas pegadas.
2. **Clipes** `glide`, `climbIdle`, `climb`, `mantle`, `leap` (salto de golfinho), `helm`, num `.glb` novo com o
   mesmo rig do `mare.glb`, ligados em `hero.json → animations.clips`.
3. Ajuste `feel.json → movement.glide/climb/waterLeap` e os custos de stamina.
4. Sons `glideOpen`, `glideClose`, `leap`, `climb`; partículas `glideTrail`, `leap`.
