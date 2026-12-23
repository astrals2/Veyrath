# CLAUDE.md — Papel: PROGRAMADOR + DESIGNER VISUAL (Claude faz tudo)

> Atualização (2026-12-23): o Astra (Codex) foi desativado neste projeto. O Claude faz **código e visual**
> (modelos, animações, efeitos, shaders, cores, mapa, HUD, sons e os JSON de `design/`). Não existe mais
> pedido ao Astra nem `MODELO PRONTO`/`FALHA`. As regras abaixo foram atualizadas para isso.

## REGRA OBRIGATÓRIA: ler o mapa antes de editar

**Antes de editar QUALQUER COISA** (código, JSON, modelo, animação, script, configuração ou documento), leia
[docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) e siga o mapa. Sem exceção, em toda tarefa, mesmo pequena.
Se a leitura do arquivo inteiro for bloqueada, leia em partes até o fim. Resumo não substitui a leitura.
Ao mudar a estrutura do projeto (módulos, fluxos, papéis, onde mexer), atualize o mapa na mesma entrega.

## Papéis

Este projeto é um jogo 3D de ação/aventura em mundo aberto, estilo anime (cel-shading), rodando no navegador
(Three.js + Vite). O Claude é o único responsável por código **e** visual.

| Papel | Faz | Escreve |
|---|---|---|
| **Claude** (você) | Código do jogo (combate, IA de inimigos e NPCs, física, câmera, input), shaders, render, **e também** o visual e o som: modelos, animações, golpes da espada, efeitos (VFX), cores, mapa, HUD, feel e sons | `src/**`, `scripts/**`, `index.html`, `package.json`, configs, shaders, `design/**` (JSON, assets, blender, notes, reference), `design/SCHEMA.md`, documentação |

- Mudança visual ou sonora é feita por você, com JSON de `design/` e/ou código de render/VFX, sempre
  conferida com `npm run validate:design` e com captura no navegador (ver "Teste automático").
- Quando for criar ou ajustar algo visual, leia antes `design/SCHEMA.md` e as referências em `design/reference/`.
- Não copie personagens, monstros ou marcas de jogos comerciais. Use referências só para ritmo, escala e impacto.

## Dados de design

A engine é **data-driven**: tudo que é visual, sonoro ou de sensação de jogo vem de `design/**/*.json`, não fica
fixo no código. No código, só **fallbacks neutros de depuração** (cinza `#888`, magenta `#ff00ff` para material
faltando, valores numéricos que só evitam crash).

`design/SCHEMA.md` é o contrato. Ele define todo arquivo, campo, unidade e convenção (eixos, ossos, graus vs
radianos). Mudou o código que lê design? Atualize o SCHEMA e `scripts/validate-design.mjs` no mesmo commit.
Se a função precisa de dados novos, estenda o contrato e preencha os valores você mesmo no JSON.

1. Unidades: metros, segundos, graus (no JSON). Cores em hex `"#rrggbb"`.
2. Campos novos são opcionais com default documentado, para não quebrar arquivos existentes.
3. A engine valida o design ao carregar e mostra erros no console com o caminho do campo.
4. `npm run validate:design` precisa passar antes de considerar uma entrega pronta.

## Fluxo de trabalho visual (sem Astra)

1. Leia `design/SCHEMA.md` e o trecho do mapa que trata da área.
2. Altere o JSON em `design/` e/ou o código de render, VFX ou sfx, na mesma entrega.
3. Rode `npm run validate:design` e os testes (`scripts/test-game.mjs`).
4. Capture no navegador com `scripts/shot.mjs` (ver "Teste automático") e compare com as referências.
5. Só diga que está pronto depois da captura conferida.

Para referências visuais, use `design/reference/`.

## Stack e arquitetura

- Vite + Three.js, JavaScript ES modules (sem framework de UI).
- `src/design/` — carrega `design/**/*.json` via `import.meta.glob` (HMR: salvar JSON recarrega).
- `src/render/` — materiais toon, contorno (inverted hull), céu, água, grama, pós-processamento.
- `src/character/` — monta o personagem a partir do JSON (rig de ossos fixo + partes primitivas),
  animação procedural, cadeias com física de mola (cabelo, capa, fitas).
- `src/world/` — terreno por ruído, scatter de prefabs, colisores.
- `src/player/` — controle de terceira pessoa, câmera orbital, estados (idle/andar/correr/pular/dash/nadar).
- `src/combat/` — combate comum a herói, inimigos e chefes (SCHEMA §35): ator, golpes por dados, IA, projéteis, áreas.
- `src/vfx/` — partículas por presets e efeitos de combate com shader (`combatFx.js`, SCHEMA §36). `src/sfx/` — síntese procedural WebAudio por receitas.
- `src/ui/` — HUD mínimo.

v2 (assets reais, SCHEMA §10–16):
- `src/design/assets.js` — URLs de `design/assets/**` + loaders (GLTF/VRM/VRMA/FBX, texturas, áudio).
- `src/character/modelHero.js` — herói VRM/GLB. Animações de outros rigs são **retargetadas em tempo real**:
  cada arquivo toca num esqueleto oculto; o delta de rotação (no referencial do personagem, alinhado por
  quadris/cabeça) + correção de direção de repouso é aplicado aos ossos humanoides normalizados do VRM.
  Locomoção = blend 1D por velocidade com fase compartilhada (`stride`), one-shots de pulo/aterrissagem/dash.
  Spring bones do VRM recebem o vento. Sem `hero.model`, cai no herói de primitivas (`builder.js`).
- `src/world/wind.js` — vento global (rajadas viajando pelo mapa), mesma fórmula na CPU e no GLSL.
- `src/world/waves.js` — ondas Gerstner (GLSL + altura na CPU para flutuação).
- `src/render/terrainMaterial.js` — splat de texturas (rocha triplanar), normal map, cáusticas.
- `src/render/water.js` — Gerstner, normal map rolando, ondulações do jogador, espuma, fresnel.

v5 (água e areia interativas, SCHEMA §23):
- `src/world/waterField.js` — equação de onda na CPU em grade toroidal em volta do jogador (impacto, esteira); vira textura para `water.js`.
- `src/world/sandField.js` — altura da areia deformável (pegadas, crateras, avalanche pelo ângulo de repouso); lida por `terrainMaterial.js`.
- `src/vfx/splashCrown.js` — coroa de água dos impactos.
- `Terrain.settle` + `Locations.settleFloors` — rebaixam o terreno sob pisos de estruturas (evita cintilação) e tiram a grama coberta.
  Auditoria: `SHOT_EVAL="$(cat scripts/audit-floors.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.1" out.png` (fight, poke e grassInside devem dar 0).

## Qualidade

- 60 fps em GPU integrada: instancing para scatter/grama, geometrias compartilhadas, sem alocações por frame.
- Movimento fluido: aceleração/desaceleração, rotação suavizada, coyote time, buffer de pulo.
- Rodar `npm run build` e testar no navegador antes de dizer que está pronto.

## Teste automático (headless)

`?autotest=SEGUNDOS` simula input por N segundos (síncrono), loga `[autotest] ...` e depois `[autotest] ready`.
Extras: `&mode=idle|walk|run|sprint` (pose estável) e `&cam=graus` (0 atrás, 90 lado, 180 frente).
Captura (espera o jogo carregar via DevTools Protocol; o `--screenshot` do Chrome dispara cedo demais com top-level await):

```bash
node scripts/shot.mjs "http://localhost:5179/?autotest=2.3&mode=run&cam=90" "<scratchpad>/shot.png"
```
Sem `?autotest`, o jogo começa na tela "Clique para jogar".

Cenas de combate (carrega o jogo uma vez, várias capturas): `node scripts/combat-shots.mjs <pasta> [cena,cena*]`; cenas em
`scripts/combat-scenes.js`, e `medidas` luta 25 s com cada inimigo e conta golpes e acertos.

Mais parâmetros: `&at=<id-do-local>|x,z`, `&view=dist,altura`, `&map=1`, `&debug=anchors` (SCHEMA §21).
No Chrome headless não há requestAnimationFrame: a captura mostra **o único quadro** desenhado após o autotest.
`SHOT_EVAL="<js>"` avalia uma expressão (com await) na página antes da captura e imprime o resultado;
se ela devolver `canvas.toDataURL('image/png')` (ex.: depois de `__game.renderer.render(...)`), salva esse canvas.
`window.__game` expõe scene, player, hero, afterimages, terrain, locations, collision, renderer etc.

## Codebase Overview

Jogo 3D de ação/aventura em mundo aberto no navegador, data-driven: visual, som e feel vêm de `design/**/*.json`;
atributos de gameplay ficam em `src/game/catalog.js`.

**Stack**: Three.js, Vite, JavaScript ES modules, scripts Blender para assets.
**Estrutura**: `src/` (engine: world, render, player, character, game, vfx, sfx, ui), `design/` (contrato, dados,
assets), `scripts/` (validador, testes, captura headless).

Mapa detalhado (módulos, fluxos, gotchas, onde mexer): [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).
