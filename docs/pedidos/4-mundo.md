# Pedido 4: mundo

Use também a skill `$game-visual-master`.

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `frontend-design`.

Qualidade de jogo comercial de alto nível, cel-shading anime. Nada de figuras geométricas empilhadas, nada de
placeholder, nada incompleto. Não copie arquivos, modelos, fontes ou animações de Sekiro ou Genshin: crie originais
no estilo. Assets externos só CC0/CC-BY/OFL, registrados em `design/assets/CREDITS.md`. Pasta `design/assets` ≤ 300 MB.

Escreva somente em `design/**` (exceto `design/SCHEMA.md`). Claude está escrevendo `src/**` em paralelo com o
contrato das seções 24–31 do `design/SCHEMA.md`; não edite código. Rode `npm run validate:design` no fim.
Renderize provas (Blender) dos modelos e poses, olhe as imagens e corrija o que estiver ruim antes de responder.

Formato: SCHEMA §28, §29, §13, §17, §18.

1. **Penhascos** estão retos e lisos. Faça mistura de rocha em camadas (estratos, degraus, musgo) com rocha bruta
   (fendas, blocos, pontas): texturas de rocha melhores, perfil do terreno menos reto em `map.json` e rochas em
   `design/world/cliffs.json` com colisão `COL_*` escalável. A personagem vai escalar e planar neles.
2. **Madeiras** com textura muito melhor: pontes e cais; casas e vila; troncos e árvores; baús, caixas, cercas,
   moinho e barcos.
3. **Barcos** navegáveis bonitos (`design/world/boats.json` + `assets/boats/`), atracados no cais e na costa, e um
   NPC barqueiro que dá a licença (âncora `npc` nova no cais em `locations.json`, com visual em `npcs.json`).
4. Som `boatBoard`, `license`; partícula `boatWake`.

Não quebre os locais, âncoras e a auditoria de pisos existentes.

Uma tentativa anterior deste pedido parou no meio por limite de uso: confira o que já existe (por exemplo em `design/blender/`), aproveite o que estiver bom e termine.
