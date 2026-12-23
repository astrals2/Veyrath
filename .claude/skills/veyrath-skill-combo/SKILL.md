---
name: veyrath-skill-combo
description: "Skill única de Three.js para o Veyrath (jogo 3D de ação/aventura no navegador, Vite + Three.js, cel-shading). Use para qualquer tarefa de código de render, shaders, VFX de combate, gameplay e feel, física, animação, performance, UI/HUD, QA, captura e depuração do Veyrath. Roteia para as 19 skills de referência em references/ (threejs-*). Respeita o CLAUDE.md: Claude escreve código, valores visuais e sonoros vêm de design/**/*.json (Astra)."
---

# veyrath-skill-combo

Esta skill junta as 19 skills de `references/` (pacote MIT de threejs-game-skills e threejs-skills, ver `references/README.md` e as licenças). Invoque esta skill uma vez; depois leia **só** a referência da área que a tarefa toca.

## 1. Regras do Veyrath que vencem as skills

As skills originais dão receitas visuais e de gameplay. No Veyrath, quem decide aparência e som é o Astra, não o código. Antes de seguir qualquer receita de `references/`, valide com estas regras (do `CLAUDE.md` e `design/SCHEMA.md`):

- **Papel:** Claude escreve `src/**`, `scripts/**`, `index.html`, `package.json`, configs, shaders e `design/SCHEMA.md`. Não altera nada visual ou sonoro por conta própria: cor, forma, proporção, layout de mapa, posição de árvore, partícula, paleta, "feel", nem num `.json` "rapidinho". Isso vai para o Astra.
- **Data-driven:** valores de aparência, som e sensação vêm de `design/**/*.json`. No código só há fallbacks neutros de depuração (`#888` cinza, `#ff00ff` magenta para material faltando, números que evitam crash).
- **Receitas de aparência das skills** (paleta, preset de VFX, hitstop em milissegundos, tamanho de partícula, intensidade de bloom, lista de materiais): trate como **exemplos**. Se a tarefa pede um valor visual, leia o `design/` e, se faltar, peça ao Astra. Não invente o número.
- **Contrato:** se o código passa a ler um dado novo, estenda `design/SCHEMA.md` e `scripts/validate-design.mjs` no mesmo commit, com campos opcionais e default documentado. Unidades: metros, segundos, graus no JSON; cor em `"#rrggbb"`.
- **Como acionar o Astra:** só via o comando `codex exec` descrito no `CLAUDE.md`, com pedido em arquivo no scratchpad. Ler somente `astra.txt` (`MODELO PRONTO` ou `FALHA`).
- **Validação antes de entregar:** `npm run validate:design` deve passar; rodar `npm run build`; testar no navegador com `?autotest` (ver seção 4).
- **Não use** as partes de geração de 3D, imagem e áudio com chaves de API pagas (já ficaram de fora do pacote). Não rode `probe_asset_credentials.sh` nem scripts de `references/` sem revisar.

## 2. Roteamento: qual referência ler

Leia o `references/<nome>/SKILL.md` da área e, se ele citar arquivos extras, a pasta `references/<nome>/references/` ou `assets/` correspondente.

| Tarefa do Veyrath | Ler primeiro |
|---|---|
| Cena, câmera, renderer, tone mapping, loop | `threejs-fundamentals` |
| Materiais (toon, PBR, contorno) | `threejs-materials` |
| Luz, sombra, ambiente | `threejs-lighting` |
| Texturas, UV, render targets, splat | `threejs-textures` |
| Shaders GLSL, onBeforeCompile, vento, água | `threejs-shaders` |
| Pós-processamento (bloom, AO, grading) | `threejs-postprocessing` |
| Geometria, instancing, grama, scatter | `threejs-geometry` |
| Animação, retarget, blend de clipes, spring bones | `threejs-animation` |
| Física (Rapier), colisores, personagem | `threejs-physics` |
| Sistemas de jogo, combate, hitstop, combo, feel | `threejs-gameplay-systems` (+ `references/game-feel.md`) |
| VFX de combate (golpes, rastros, impacto, partículas) | `threejs-aaa-vfx-builder` |
| Qualidade visual, scorecard, LOD, budgets | `threejs-aaa-graphics-builder` |
| HUD, menus, overlays, touch | `threejs-game-ui-designer` |
| Lentidão, draw calls, memória, FPS | `threejs-performance` |
| Canvas em branco, NaN, bugs de render, depuração | `threejs-debug-profiler` |
| Bot de playtest, screenshots, regressão visual, release | `threejs-qa-release` |
| Direção geral de um jogo inteiro, checklist de entrega | `threejs-game-director` (ler só a parte de revisão e evidência; a parte de geração é descartada) |

Quando uma tarefa toca duas áreas, leia as duas, começando pela de **sistema** (gameplay, física) e terminando na de **apresentação** (VFX, UI).

## 3. Mapeamento de nomes

As skills originais se referenciam por nome (ex.: "threejs-aaa-vfx-builder"). Esses nomes correspondem às pastas em `references/`. Ignore menções a geração de assets por IA ou a skills fora deste pacote.

## 4. Verificação no Veyrath

- `npm run validate:design`: obrigatório antes de dizer que um dado está pronto.
- `npm run build`: obrigatório antes de dizer que está pronto.
- Teste headless: `node scripts/shot.mjs "http://localhost:5179/?autotest=2.3&mode=run&cam=90" "<scratchpad>/shot.png"`. Parâmetros extras: `&mode=idle|walk|run|sprint`, `&cam=0|90|180`, `&at=<id>|x,z`, `&view=dist,altura`, `&map=1`, `&debug=anchors`.
- Auditoria de pisos: `SHOT_EVAL="$(cat scripts/audit-floors.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.1" out.png` (fight, poke e grassInside devem dar 0).
- Chrome headless não tem `requestAnimationFrame`: a captura mostra o único quadro após o autotest.
- Não diga que 60 fps está garantido: o teste headless não mede GPU real. Diga o que foi medido.
- Não declare pronto sem evidência. Relate falhas com a saída real.

## 5. Como responder

Diga qual referência foi lida, qual regra do Veyrath aplicou e o que foi verificado. Se a tarefa exige decisão visual ou sonora, pare e encaminhe ao Astra em vez de escolher o valor.
