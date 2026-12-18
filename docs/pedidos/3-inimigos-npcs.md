# Pedido 3: inimigos e NPCs

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `frontend-design`.

Qualidade de jogo comercial de alto nível, cel-shading anime. Nada de figuras geométricas empilhadas, nada de
placeholder, nada incompleto. Não copie arquivos, modelos, fontes ou animações de Sekiro ou Genshin: crie originais
no estilo. Assets externos só CC0/CC-BY/OFL, registrados em `design/assets/CREDITS.md`. Pasta `design/assets` ≤ 300 MB.

Escreva somente em `design/**` (exceto `design/SCHEMA.md`). Claude está escrevendo `src/**` em paralelo com o
contrato das seções 24–31 do `design/SCHEMA.md`; não edite código. Rode `npm run validate:design` no fim.
Renderize provas (Blender) dos modelos e poses, olhe as imagens e corrija o que estiver ruim antes de responder.

Formato: SCHEMA §24. Estilo **fantasia sombria** (sério e ameaçador), tanto inimigos quanto NPCs.

1. **Inimigos** (`design/game/enemies.json` + `assets/enemies/`): `slime_green`, `slime_blue`, `slime_red` (a
   dificuldade sobe e isso deve ser visível), `wolf`, `goblin`, `goblin_archer`, `goblin_armored`, `skeleton`,
   `golem`, `goblin_chief`, `dragon_young`, `dragon`. Riggados com idle, move, run, attack, hit, death; `fly` nos
   dragões. ≤ 25k triângulos, pés na origem, frente +Z.
2. **NPCs** (`design/game/npcs.json` + `assets/npcs/`): um visual para cada âncora `npc` de
   `design/world/locations.json`, coerente com nome e local, com nome de exibição e saudação em português.
