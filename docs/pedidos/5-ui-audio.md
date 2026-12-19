# Pedido 5: interface e áudio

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

Formato: SCHEMA §9, §19, §24, §30, §31.

1. **Toda a interface** no estilo de RPG de anime claro (referência: Genshin): painéis creme e azul-escuro,
   detalhes dourados, ícones desenhados. HUD, barra de vida, stamina, prompts, avisos, rastreador de missões,
   pop-ups de moedas, diálogo, loja, diário, mapa, minimapa, menu de pausa e tela inicial.
   `design/ui/theme.css` + `hud.json`.
2. **Fonte** de fantasia parecida com a desses jogos, licença OFL, embutida em `assets/fonts/`.
3. **Logo dos mikis** (`assets/ui/miki.svg`, `hud.json → game.mikiIcon`).
4. **Sons** de todos os eventos dos §8, §24, §25, §31 que faltam; **efeitos** de partícula de todos os eventos dos
   §24 e §31 que faltam (faíscas de deflexão, impacto, morte de inimigo, drop de moedas, espirros).
5. **Música** original em loop: exploração, combate e chefe.

Nota: uma tentativa anterior parou no limite de uso. Já existem `design/ui/theme.css`, fontes, SVGs, músicas e
sons: reaproveite, confira o que falta e termine.
