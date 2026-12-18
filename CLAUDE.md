# CLAUDE.md — Papel: PROGRAMADOR

## REGRA OBRIGATÓRIA: ler o mapa antes de editar

**Antes de editar QUALQUER COISA** (código, JSON, modelo, animação, script, configuração ou documento), leia
[docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) e siga o mapa. Sem exceção, em toda tarefa, mesmo pequena.
Se a leitura do arquivo inteiro for bloqueada, leia em partes até o fim. Resumo não substitui a leitura.
Ao mudar a estrutura do projeto (módulos, fluxos, papéis, onde mexer), atualize o mapa na mesma entrega.

## Papéis

Este projeto é um jogo 3D de ação/aventura em mundo aberto, estilo anime (cel-shading), rodando no navegador
(Three.js + Vite). A divisão é: **visual: Astra. Código: Claude.**

| Agente | Faz | Escreve |
|---|---|---|
| **Claude** (você) | **Exclusivamente código**: as funções do jogo, revisão e testes do código | `src/**`, `scripts/**`, `index.html`, `package.json`, configs, shaders, `design/SCHEMA.md`, documentação |
| **Astra** (Codex, gpt-6.3-astra) | **Tudo que é visual**: modelos, animações, cores, mapa, partículas, iluminação, HUD, câmera e feel. Também os sons | todo o resto de `design/**` (`*.json`, `assets/`, `blender/`, `notes/`, `reference/`) |

- Nunca decida nem altere nada visual ou sonoro: cor, forma, proporção, layout de mapa, posição de árvore,
  partícula, paleta, "feel". Nem "rapidinho" num `.json`: peça ao Astra. Se ele falhar, informe o usuário.
- Shaders e renderização são código seu, mas os valores de aparência vêm do design.
- Erro de validação em um `.json` de design volta para o Astra.

## Dados de design

A engine é **data-driven**: tudo que é visual, sonoro ou de sensação de jogo vem de `design/**/*.json`, não fica
fixo no código. No código, só **fallbacks neutros de depuração** (cinza `#888`, magenta `#ff00ff` para material
faltando, valores numéricos que só evitam crash).

`design/SCHEMA.md` é o contrato. Ele define todo arquivo, campo, unidade e convenção (eixos, ossos, graus vs
radianos). Mudou o código que lê design? Atualize o SCHEMA e `scripts/validate-design.mjs` no mesmo commit.
Se a função precisa de dados novos, estenda o contrato e peça ao Astra para preencher os valores.

1. Unidades: metros, segundos, graus (no JSON). Cores em hex `"#rrggbb"`.
2. Campos novos são opcionais com default documentado, para não quebrar arquivos existentes.
3. A engine valida o design ao carregar e mostra erros no console com o caminho do campo.
4. `npm run validate:design` precisa passar antes de considerar uma entrega pronta.

## Como acionar o Astra

CLI do Codex, não interativo, em background. O pedido vai por stdin, a partir de um arquivo no scratchpad:

```bash
codex exec -m gpt-6.3-astra -c model_reasoning_effort="high" -s workspace-write --skip-git-repo-check \
  --cd "C:/Users/gusta/orca/projects/GameNew" -o "<scratchpad>/astra.txt" - < pedido.txt > "<scratchpad>/codex.log" 2>&1
```

Leia **somente** o `astra.txt`: ele contém `MODELO PRONTO` ou `FALHA`. Qualquer outra resposta, arquivo ausente
ou erro do comando conta como `FALHA`. Não leia o `codex.log`, salvo se o usuário pedir.

O pedido deve conter:
- **O quê** desenhar (modelo, animação, preset de partícula, trecho do mapa, cores, som).
- **Onde** no SCHEMA está o formato (seção).
- **Restrições técnicas** (orçamento de triângulos ou partes, nº de partículas, duração do som, nomes dos clipes).

Nunca descreva *como* deve parecer além do que o usuário pediu: a aparência é decisão do Astra.
Para referências visuais, coloque imagens em `design/reference/` e passe com `-i`.

Depois de `MODELO PRONTO`, rode `npm run validate:design` e os testes para conferir que o código funciona com
o que foi entregue.

## Stack e arquitetura

- Vite + Three.js, JavaScript ES modules (sem framework de UI).
- `src/design/` — carrega `design/**/*.json` via `import.meta.glob` (HMR: salvar JSON recarrega).
- `src/render/` — materiais toon, contorno (inverted hull), céu, água, grama, pós-processamento.
- `src/character/` — monta o personagem a partir do JSON (rig de ossos fixo + partes primitivas),
  animação procedural, cadeias com física de mola (cabelo, capa, fitas).
- `src/world/` — terreno por ruído, scatter de prefabs, colisores.
- `src/player/` — controle de terceira pessoa, câmera orbital, estados (idle/andar/correr/pular/dash/nadar).
- `src/vfx/` — sistema de partículas por presets. `src/sfx/` — síntese procedural WebAudio por receitas.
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
