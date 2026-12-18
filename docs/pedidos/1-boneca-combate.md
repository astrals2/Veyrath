# Pedido 1: boneca e combate

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use as skills `caveman`, `game-development` e `frontend-design`.

Qualidade de jogo comercial de alto nível, cel-shading anime. Nada de figuras geométricas empilhadas, nada de
placeholder, nada incompleto. Não copie arquivos, modelos, fontes ou animações de Sekiro ou Genshin: crie originais
no estilo. Assets externos só CC0/CC-BY/OFL, registrados em `design/assets/CREDITS.md`. Pasta `design/assets` ≤ 300 MB.

Escreva somente em `design/**` (exceto `design/SCHEMA.md`). Claude está escrevendo `src/**` em paralelo com o
contrato das seções 24–31 do `design/SCHEMA.md`; não edite código. Rode `npm run validate:design` no fim.
Renderize provas (Blender) dos modelos e poses, olhe as imagens e corrija o que estiver ruim antes de responder.

Formato: SCHEMA §25, §26, §11.

1. **Mãos entrando na roupa**: acontece parada, andando/correndo, com a espada, no pulo, nado e dash. Descubra a
   causa e corrija (modelo da roupa, clipes, e/ou `hero.model.armOut`). Confira todos esses estados em renders.
2. **Boneca**: mesma identidade e mesma roupa, bem mais caprichada (rosto, cabelo, mãos, tecidos, acabamento).
   Mantenha o rig humanoide VRM, os dedos e as expressões.
3. **Animações de espada** no estilo de Sekiro, originais, de corpo inteiro (peso, antecipação, corte rápido,
   recuperação, pés plantados), como clipes em um `.glb` novo (`design/assets/anims/espada.glb`, mesmo rig do
   `mare.glb`) ligados pelo campo `clip` do §26: `iai`, `slash1`–`slash5`, `charge`, `charged`, `air`, `dashcut`,
   `block`, `deflect`, `sheathe` (lenta e precisa), e `draw`. Preencha `weapon.hold`, `attach`, `hit`, `cancel`,
   `lunge`, `trail`, `twoHanded`, `chargeTime`, `deflectWindow`. Golpes do combo curtos e responsivos
   (0,35–0,75 s; impacto cedo). A lâmina não pode atravessar o corpo nem a bainha.
   A espada continua sendo `assets/weapons/nichirin.glb`.
