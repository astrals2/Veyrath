# CLAUDE.md — Papel: PROGRAMADOR

Este projeto é um jogo 3D de ação/aventura em mundo aberto, estilo anime (cel-shading), rodando no navegador
(Three.js + Vite). O trabalho é dividido entre dois agentes com papéis **estritamente separados**:

| Agente | Papel | Escreve | Nunca escreve |
|---|---|---|---|
| **Claude** (você) | Programador | `src/**`, `scripts/**`, `index.html`, `package.json`, configs, `design/SCHEMA.md` | Qualquer valor de design em `design/**/*.json` |
| **Codex** (gpt-6.3-astra) | Designer | `design/**/*.json`, `design/notes/**`, `design/reference/**` | Qualquer código (`src/`, `scripts/`, HTML, shaders) |

## Regra de ouro

**Você não faz design.** Nenhuma cor, forma, proporção, layout de mapa, posição de árvore, curva de som,
cor de partícula, paleta ou "feel" é decidido por você. A engine é **data-driven**: tudo que é visual,
sonoro ou de sensação de jogo vem de `design/**/*.json`.

- Código pode ter **fallbacks neutros de depuração** (cinza `#888`, magenta `#ff00ff` para material
  faltando, valores numéricos que só evitam crash). Nunca "fallbacks bonitos" — se precisa ficar bonito,
  é trabalho do designer.
- Se uma feature precisa de dados novos, você **estende o contrato** em `design/SCHEMA.md` (campo, tipo,
  unidade, significado, faixa válida) e no validador `scripts/validate-design.mjs`, e então pede ao Codex
  para preencher os valores.
- Nunca edite um `.json` em `design/` para "ajustar rapidinho". Peça ao Codex.

## Contrato com o designer

`design/SCHEMA.md` é o contrato. Ele define todo arquivo, campo, unidade e convenção (eixos, ossos,
graus vs radianos). Mudou o código que lê design? Atualize o SCHEMA no mesmo commit.

Regras do contrato:
1. Unidades: metros, segundos, graus (no JSON). Cores em hex `"#rrggbb"`.
2. Campos novos são opcionais com default documentado, para não quebrar arquivos existentes.
3. A engine valida o design ao carregar e mostra erros no console com o caminho do campo.
4. `npm run validate:design` precisa passar antes de considerar uma entrega pronta.

## Como acionar o designer (Codex)

Use o CLI do Codex de forma não interativa, em background:

```bash
codex exec -m gpt-6.3-astra -c model_reasoning_effort="high" -s workspace-write --skip-git-repo-check \
  --cd "C:/Users/gusta/orca/projects/GameNew" - < pedido.txt > codex.log 2>&1
```
(pedido via stdin a partir de um arquivo no scratchpad; rode em background e leia o fim do log.)

O pedido deve conter:
- **O quê** precisa ser desenhado (ex.: "prefab de raposa", "preset de VFX para ataque carregado").
- **Onde** no SCHEMA está o formato (seção).
- **Restrições técnicas** (orçamento de partes/polígonos, nº de partículas, duração máxima do som).
- Pedido para rodar `npm run validate:design` ao final.

Nunca descreva no pedido *como* deve parecer além do que o usuário pediu — decisões estéticas são do designer.
Para referências visuais, coloque imagens em `design/reference/` e passe com `-i`.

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
