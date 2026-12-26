# design/SCHEMA.md — Contrato dos dados

Quem muda o código que lê um dado atualiza este arquivo e o validador no mesmo commit (Claude: `CLAUDE.md`; Codex: `AGENTS.md`).
A engine lê tudo em `design/**/*.json`. Salvar um JSON com `npm run dev` rodando recarrega o jogo.

## Convenções globais

- Unidades: **metros**, **segundos**, ângulos em **graus**. Cores: `"#rrggbb"`.
- Eixos: **Y para cima**. Personagem e props olham para **+Z** (frente). **+X é a esquerda do personagem**
  (o lado `.L`). Vetores: `[x, y, z]`.
- Faixas `[min, max]`: valor sorteado uniformemente no intervalo a cada uso.
- Campos marcados *(opcional)* têm o default indicado.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `design/materials.json` | Biblioteca global de materiais (mundo/props) |
| `design/character/hero.json` | Personagem principal |
| `design/world/map.json` | Mapa: terreno, água, céu, luz, grama, scatter, spawn |
| `design/world/props.json` | Prefabs (árvores, pedras, flores, ruínas...) |
| `design/game/feel.json` | Câmera, movimento, animação procedural |
| `design/vfx/presets.json` | Presets de partículas + mapeamento de eventos |
| `design/sfx/sounds.json` | Receitas de síntese + ambiente + mapeamento de eventos |
| `design/ui/hud.json` | Cores do HUD, nome do jogo, tela de carregar, créditos |

---

## 1. Material

Usado em `materials.json` (objeto `{ "nome": Material }`) e em `hero.json.materials`.

| Campo | Tipo | Default | Significado |
|---|---|---|---|
| `color` | cor | obrigatório | Cor base |
| `type` | `"toon" \| "standard" \| "unlit"` | `"toon"` | `toon` = cel-shading; `unlit` = sem luz (olhos, brilhos) |
| `shadeSteps` | int 2–5 | `3` | Nº de faixas de sombra (toon) |
| `shadeSoft` | 0–1 | `0` | Suavidade da passagem entre as faixas (0 = linha dura). Evita o chão pontilhado com sol baixo |
| `shadowColor` | cor | derivada | Cor da faixa mais escura (toon). Dá sombras coloridas estilo anime |
| `emissive` | cor | `"#000000"` | Brilho próprio |
| `emissiveIntensity` | 0–10 | `1` | |
| `roughness` / `metalness` | 0–1 | `0.8` / `0` | Só `standard` |
| `opacity` | 0–1 | `1` | <1 ativa transparência |
| `doubleSide` | bool | `false` | Renderizar os dois lados (capas, folhas, fitas) |
| `outline` | bool | `true` | Contorno (inverted hull) |
| `outlineColor` | cor | `"#1a1a22"` | |
| `outlineWidth` | metros | `0.012` | Espessura do contorno |
| `rim` | `{ "color", "strength" 0–2, "power" 0.5–8 }` | sem rim | Luz de borda (Fresnel) |

Material especial opcional: `materials.json` → `"terrain"`. Sua `color` multiplica as cores de vértice do
terreno (use `"#ffffff"` para neutro); `shadeSteps` e `rim` também se aplicam ao chão.

## 2. Part (primitiva)

Usada em personagem e prefabs.

| Campo | Tipo | Significado |
|---|---|---|
| `name` | string *(opcional)* | |
| `bone` | nome de osso | **Só personagem.** Osso ao qual a parte é presa (ver §3) |
| `shape` | ver tabela | |
| `size` | array | Depende do shape (abaixo) |
| `profile` | `[[raio, y], ...]` | Só `lathe`: perfil girado em torno de Y (de baixo para cima) |
| `position` | `[x,y,z]` | Offset no espaço do osso (personagem) ou do prefab. Default `[0,0,0]` |
| `rotation` | `[x,y,z]` graus | Ordem XYZ. Default `[0,0,0]` |
| `scale` | `[x,y,z]` | Default `[1,1,1]`. Use para achatar esferas (olhos, bochechas) |
| `material` | string | Chave do material (personagem: `hero.materials`; prefab: `materials.json`) |
| `mirror` | bool | `true` = cria cópia espelhada em X. No personagem, `.L` vira `.R` automaticamente |
| `detail` | 0.25–2 | Multiplicador de segmentos. Default `1` |
| `sway` | 0–1 | **Só prefab.** Quanto a parte balança com o vento (copas, flores). Default `0` |

| `shape` | `size` |
|---|---|
| `sphere` | `[raio]` |
| `capsule` | `[raio, comprimento_reto]` — eixo Y, centrada na origem |
| `box` | `[largura, altura, profundidade]` |
| `roundedBox` | `[largura, altura, profundidade, raio_canto]` |
| `cylinder` | `[raio_topo, raio_base, altura]` — eixo Y, centrado |
| `cone` | `[raio, altura]` — ponta para +Y, centrado |
| `torus` | `[raio, raio_tubo, arco_graus]` — no plano XY; arco default 360 |
| `lathe` | `[]` — usa `profile` |
| `plane` | `[largura, altura]` — plano XY, olhando +Z |
| `icosahedron` | `[raio, detalhe 0–3]` — bom para pedras/copas low-poly |

## 3. Personagem — `design/character/hero.json`

```jsonc
{
  "name": "string",
  "proportions": { ... },     // define o esqueleto
  "materials": { "nome": Material },
  "parts": [ Part ],          // geometria rígida presa a ossos
  "chains": [ Chain ],        // física secundária (cabelo, capa, fitas)
  "face": { ... }             // (opcional) expressão animada
}
```

### 3.1 Esqueleto (fixo, gerado pela engine a partir de `proportions`)

Hierarquia:
```
root (no chão, entre os pés)
└ hips
  ├ spine ─ chest ─ neck ─ head
  │          ├ shoulder.L ─ upperArm.L ─ lowerArm.L ─ hand.L
  │          └ shoulder.R ─ upperArm.R ─ lowerArm.R ─ hand.R
  ├ upperLeg.L ─ lowerLeg.L ─ foot.L
  └ upperLeg.R ─ lowerLeg.R ─ foot.R
```
Pose de repouso: em pé, braços **pendurados retos para baixo** ao lado do corpo.

- `spine`, `chest`, `neck`, `head`: o osso **cresce para +Y**. Parte em `[0, L/2, 0]` fica no meio do segmento.
- Braços e pernas (`upperArm`, `lowerArm`, `hand`, `upperLeg`, `lowerLeg`): o osso **cresce para −Y**.
  Uma parte no meio do braço fica em `[0, -L/2, 0]`.
- `foot`: origem no tornozelo; o pé se estende para **+Z** e o chão fica em `y = -footHeight`.
- `shoulder.L`: no topo do `chest`, deslocado `+shoulderWidth/2` em X.
- `head`: origem na base do crânio (topo do pescoço).

`proportions` (metros):

| Campo | Exemplo | |
|---|---|---|
| `upperLegLength` | 0.42 | |
| `lowerLegLength` | 0.40 | |
| `footHeight` | 0.07 | Tornozelo até o chão |
| `footLength` | 0.2 | Informativo (para os sons/VFX de passo) |
| `hipWidth` | 0.18 | Distância entre as duas pernas |
| `spineLength` | 0.18 | hips → chest |
| `chestLength` | 0.24 | chest → base do pescoço |
| `neckLength` | 0.08 | |
| `headSize` | 0.22 | Altura da cabeça (informativo para câmera/colisão) |
| `shoulderWidth` | 0.32 | Distância entre os dois ombros |
| `upperArmLength` | 0.27 | |
| `lowerArmLength` | 0.25 | |

A altura do quadril é calculada: `upperLegLength + lowerLegLength + footHeight`.

### 3.2 Chain (física secundária)

Corrente de segmentos com física de mola presa a um osso. Renderizada como **fita** (cabelo em mecha,
capa, fita) ou **tubo** (rabo de cavalo, trança).

| Campo | Tipo | Default | |
|---|---|---|---|
| `name` | string | | |
| `bone` | osso | obrigatório | Onde a raiz está presa |
| `position` | `[x,y,z]` | `[0,0,0]` | Raiz, no espaço do osso |
| `direction` | `[x,y,z]` | `[0,-1,0]` | Direção de repouso (espaço do osso), normalizada pela engine |
| `segments` | int 2–16 | `6` | |
| `length` | metros | obrigatório | Comprimento total |
| `shape` | `"ribbon" \| "tube"` | `"ribbon"` | |
| `width` / `widthEnd` | metros | `0.08` / `width` | Largura (ribbon) ou diâmetro (tube) na raiz / ponta |
| `normal` | `[x,y,z]` | `[0,0,1]` | Ribbon: para onde a face da fita aponta em repouso (espaço do osso) |
| `material` | string | obrigatório | |
| `stiffness` | 0–1 | `0.5` | Quanto volta para a pose de repouso |
| `damping` | 0–1 | `0.15` | Perda de velocidade por frame (0 = sem atrito) |
| `gravity` | 0–2 | `1` | Multiplicador da gravidade |
| `drag` | 0–2 | `1` | Quanto o vento/movimento empurra |
| `mirror` | bool | `false` | Cria cópia espelhada (`.L`→`.R`) |
| `collideRadius` | metros | `0.12` | A corrente não entra numa esfera centrada no `chest` com esse raio (evita atravessar o corpo) |

### 3.3 Face (opcional)

```jsonc
"face": {
  "blinkInterval": [2.5, 5.0],   // segundos entre piscadas
  "blinkDuration": 0.12,
  "eyeParts": ["eyeL", "eyeR"]   // names de parts que fecham (escala Y) ao piscar
}
```
Uma parte com `mirror: true` pisca junto: basta listar o `name` dela uma vez.

## 4. Mapa — `design/world/map.json`

```jsonc
{
  "size": 200,                  // lado do mapa quadrado, metros (centro em 0,0)
  "resolution": 200,            // vértices por lado do terreno (≤ 256)
  "seed": 1234,
  "terrain": {
    "baseHeight": 0,
    "noise": [ { "frequency": 0.01, "amplitude": 12, "octaves": 4, "ridged": false } ],
    "edgeFalloff": { "start": 0.7, "height": -8 },  // borda vira água/baixada. start = fração do raio
    "shapes": [                                       // relevos à mão, somados ao ruído
      { "type": "hill" | "crater" | "flatten" | "plateau", "x": 0, "z": 0, "radius": 20,
        "height": 6, "falloff": 0.5 }               // flatten: força altura = height
    ],
    "colors": {
      "grass": "#...", "grassDry": "#...", "dirt": "#...", "rock": "#...", "sand": "#...", "snow": "#...",
      "rockSlope": 0.55,        // inclinação (0–1) a partir da qual vira rocha
      "sandHeight": 0.6,        // até quantos metros acima da água é areia
      "snowHeight": 30,         // acima disto é neve
      "variation": 0.15         // ruído de cor 0–1
    },
    "edge": { "width": 1, "relief": 0 },   // (opcional) encontro das camadas: faixa mais estreita (0,1–1) e recortada pelas pedras e tufos da textura (0–1)
    "paths": [ { "points": [[x,z], ...], "width": 2.5, "color": "#..." } ]  // trilhas de terra (opcional)
  },
  "water": {
    "level": 0, "shallowColor": "#...", "deepColor": "#...", "foamColor": "#...",
    "opacity": 0.85, "waveHeight": 0.08, "waveSpeed": 0.6, "depthFade": 3.0   // metros até a cor funda
  },
  "sky": {
    "zenith": "#...", "horizon": "#...", "ground": "#...",
    "sunColor": "#...", "sunSize": 0.04, "sunGlow": 0.35,
    "clouds": { "color": "#...", "coverage": 0.45, "speed": 0.01, "height": 0.25 }  // (opcional)
  },
  "lighting": {
    "sunDirection": [x, y, z],   // de onde a luz VEM (aponta para o sol)
    "sunColor": "#...", "sunIntensity": 2.5,
    "ambientSky": "#...", "ambientGround": "#...", "ambientIntensity": 0.8,
    "shadowSoftness": 2,          // 1–6
    "exposure": 1.0
  },
  "fog": { "color": "#...", "density": 0.008 },          // névoa exponencial
  "post": {                       // pós-processamento (opcional)
    "bloom": { "strength": 0.4, "radius": 0.5, "threshold": 0.85 },
    "saturation": 1.1, "contrast": 1.05, "vignette": 0.25,
    "tint": "#ffffff"
  },
  "grass": {
    "density": 6,                 // tufos por m² nas áreas de grama (engine limita o total)
    "height": [0.25, 0.5], "width": 0.06,
    "baseColor": "#...", "tipColor": "#...",
    "wind": { "strength": 0.25, "speed": 1.2, "direction": [1, 0.3] },
    "maxSlope": 0.4, "radius": 45,  // só desenhada até esse raio do jogador
    // opcionais: "density" conta tufos; cada tufo tem `blades` lâminas espalhadas por `clump` metros
    "blades": 7, "clump": 0.16,
    "blend": [0.8, 0.35],           // quanto da cor do chão há na raiz e na ponta (0–1)
    "backlight": 0.3,               // brilho das pontas contra o sol
    "lod": [10, 20], "farShare": 0.5, "farWidth": 1.8   // entre estes metros o tufo cai para 3 lâminas, a parte `farShare` dos tufos fica, mais larga
  },
  "scatter": [
    { "prefab": "nomeDoPrefab", "count": 120,
      "minHeight": 0.5, "maxHeight": 25, "maxSlope": 0.4,
      "scale": [0.8, 1.3], "minDistance": 3,            // distância mínima entre instâncias do mesmo grupo
      "area": { "x": 0, "z": 0, "radius": 90 },          // (opcional) só dentro deste círculo
      "avoidPaths": true, "alignToSlope": false, "tint": 0.1 }  // tint = variação de brilho 0–0.5
  ],
  "placed": [ { "prefab": "nome", "position": [x, z], "rotation": 0, "scale": 1 } ],  // y vem do terreno
  "spawn": { "position": [x, z], "rotation": 0 }        // rotação Y em graus
}
```

## 5. Prefabs — `design/world/props.json`

```jsonc
{
  "nomeDoPrefab": {
    "parts": [ Part ],                       // materiais de design/materials.json
    "collider": { "radius": 0.4, "height": 4 },  // (opcional) cilindro sólido para o jogador
    "sinkDepth": 0.1                          // (opcional) enterra no chão para não flutuar em declive
  }
}
```

## 6. Feel — `design/game/feel.json`

```jsonc
{
  "camera": {
    "distance": 5.5, "minDistance": 2.5, "maxDistance": 9,
    "height": 1.5,                // ponto de mira acima dos pés do jogador
    "shoulderOffset": 0.0,        // desloca a mira para a direita (+) / esquerda (−)
    "fov": 55, "sprintFov": 62,
    "sensitivity": 0.0025,        // radianos por pixel de mouse
    "pitchLimits": [-35, 70],     // graus
    "followSmoothing": 12,        // maior = segue mais rápido
    "autoRecenter": 0.0,          // 0 = desligado; >0 recentra atrás do jogador ao andar
    // tudo abaixo é opcional
    "release": 3.2,               // 1/s: a parede puxa a câmera na hora; livre, ela volta nesta velocidade
    "shake": { "move": 0.06, "turn": 0.8, "roll": 1, "rate": 15, "fade": 2.4,   // tremor: m, graus, graus, 1/s (rapidez), 1/s (some)
               "kick": 1, "spring": 210, "damping": 16 },                       // empurrão na direção do golpe e a mola que o traz de volta
    "talk": { "back": 1.25, "side": 0.62, "height": 0.97, "aim": 0.88,          // conversa por cima do ombro: m atrás e ao lado; altura e mira
              "lead": 0.1, "fov": 34, "time": 0.7, "far": 3.2,                  // em alturas do corpo; `far`: além disto a câmera anda até a pessoa
              "turns": [0, 28, 55, 80], "near": 2.6,                            // parede atrás: graus que a câmera tenta em volta de quem fala; m livres que bastam
              "frame": 0.64, "maxFov": 56 }                                     // colada ao rosto, a lente abre para caber `frame` m acima e abaixo dele, até maxFov
  },
  "movement": {
    "walkSpeed": 2.2, "runSpeed": 5.5, "sprintSpeed": 8.0,
    "acceleration": 30, "deceleration": 25, "airControl": 0.4,
    "turnSpeed": 12,              // rad/s
    "jumpHeight": 1.3, "gravity": 24, "fallGravityMultiplier": 1.6,
    "coyoteTime": 0.12, "jumpBuffer": 0.12,
    "dashDistance": 4.5, "dashDuration": 0.22, "dashCooldown": 0.6,
    "swimSpeed": 2.5,
    "slideSlope": 0.72,           // inclinação (0–1) a partir da qual o jogador escorrega
    "stamina": { "max": 100, "sprintCost": 18, "dashCost": 20, "swimCost": 6, "regen": 25, "regenDelay": 0.8 }
  },
  "animation": {
    "strideLength": 1.1,          // metros por ciclo de passo correndo
    "legLift": 0.25, "armSwing": 35, "bounce": 0.05, "leanForward": 8, "leanTurn": 12,
    "idleBreath": 0.015, "idleSway": 2,
    "landSquash": 0.12,
    "blendSpeed": 10              // suavidade entre estados
  }
}
```

`rumble` (vibração do controle): §51.

## 7. VFX — `design/vfx/presets.json`

```jsonc
{
  "presets": {
    "nome": {
      "count": 12,                   // burst: partículas por disparo
      "rate": 0,                     // contínuo: partículas/s (0 = só burst)
      "lifetime": [0.4, 0.8],
      "speed": [1, 3],
      "direction": [0, 1, 0], "spread": 60,          // cone em graus ao redor da direção
      "emitRadius": 0.2,                             // esfera de spawn
      "gravity": -2,                                 // m/s² (negativo = cai)
      "drag": 1.5,
      "size": [0.15, 0.4],           // tamanho inicial (faixa)
      "sizeEnd": 1.5,                // multiplicador ao fim da vida
      "colorStart": "#...", "colorEnd": "#...",
      "opacity": [1, 0],             // início, fim
      "blending": "additive" | "normal",
      "texture": "soft" | "spark" | "ring" | "star" | "leaf" | "square",
      "rotationSpeed": [-2, 2],      // rad/s
      "rotation": [0, 0],            // graus com que a partícula nasce girada (sem o campo: qualquer ângulo)
      "stretch": 0,                  // >0 estica na direção da velocidade (faíscas, trilhas)
      "area": [0, 0, 0],             // ambiente: caixa de spawn [x,y,z] ao redor do jogador (substitui emitRadius)
      "maxParticles": 200,
      "wind": 0                      // 0–2: quanto o vento global empurra (folhas, pólen, fumaça)
    }
  },
  "events": {
    "footstep": "nomeDoPreset",      // ou null para nada
    "jump": "...", "land": "...", "landHard": "...",
    "dash": "...", "dashTrail": "...",
    "splash": "...", "swimTrail": "...",
    "sprintTrail": "...",
    "ambient": ["...", "..."]        // presets contínuos ao redor do jogador (vagalumes, folhas, pólen)
  }
}
```

## 8. SFX — `design/sfx/sounds.json`

Síntese procedural em WebAudio. Cada som = soma de camadas.

```jsonc
{
  "master": 0.8,
  "sounds": {
    "nome": {
      "volume": 0.5,
      "pitchVariance": 0.08,          // ±fração aleatória por disparo
      "layers": [
        {
          "source": "sine" | "square" | "triangle" | "sawtooth" | "noise" | "pinkNoise",
          "freq": [440, 220],          // Hz início → fim (ignorado em noise)
          "freqCurve": "exp" | "linear",
          "attack": 0.005, "decay": 0.15, "sustain": 0, "release": 0.05, "hold": 0,  // envelope (s / nível 0–1)
          "gain": 0.6,
          "delay": 0,                  // atraso da camada (s)
          "filter": { "type": "lowpass" | "highpass" | "bandpass", "freq": [2000, 400], "q": 1 },
          "detune": 0
        }
      ]
    }
  },
  "events": {
    "footstepGrass": "...", "footstepRock": "...", "footstepSand": "...", "footstepWater": "...",
    "jump": "...", "land": "...", "landHard": "...", "dash": "...", "splash": "...",
    "swimStroke": "...", "staminaEmpty": "..."
  },
  "ambience": {
    "wind": { "volume": 0.15, "filterFreq": [300, 900], "gustSpeed": 0.1 },
    "water": { "volume": 0.12, "radius": 25 },              // volume cresce perto da água
    "birds": { "sound": "nomeDoSom", "interval": [3, 9], "volume": 0.3 },    // de dia; "sound" pode ser uma lista
    "night": { "sound": ["grilo", "coruja"], "interval": [1, 4], "volume": 0.3 }  // de noite. Chuva cala os dois
  }
}
```

## 9. HUD — `design/ui/hud.json`

```jsonc
{
  "font": "CSS font-family",
  "textColor": "#...", "shadowColor": "#...",
  "stamina": { "color": "#...", "lowColor": "#...", "background": "#...", "radius": 26, "thickness": 5,
               "offset": [60, -40] },   // px em relação ao jogador na tela
  "hint": { "background": "#...", "opacity": 0.35, "accent": "#..." }    // lista de comandos (canto)
}
```

`titulo` (nome do jogo) e `carga` (frases da tela de carregar): §51. `overlay` não existe mais.

---

# v2 — Assets reais (modelos, animações, texturas, áudio)

Tudo que estiver abaixo é **opcional e tem prioridade** sobre as primitivas: se um personagem/prefab tem
`model`, as `parts` são ignoradas. Primitivas continuam valendo para o que não tiver modelo.

## 10. Pasta `design/assets/`

```
design/assets/
  characters/   .vrm (preferido, VRoid) ou .glb com esqueleto
  anims/        .glb / .fbx / .vrma com clipes de animação
  props/        .glb (árvores, pedras, ruínas, flores, grama em tufo...)
  textures/     .png / .jpg / .webp (albedo, normal, roughness)
  sfx/          .ogg / .mp3 / .wav
  CREDITS.md    OBRIGATÓRIO: arquivo | origem (URL) | autor | licença | tamanho
```
- Caminhos nos JSON são **relativos a `design/`**: `"assets/props/pine_01.glb"`.
- Licenças aceitas: CC0, CC-BY (com crédito), ou criado por você (Blender/VRoid). Nada com "no redistribution".
- Orçamentos: personagem ≤ 70k triângulos e texturas ≤ 2048²; prop ≤ 6k tris (árvore grande ≤ 12k);
  textura de terreno ≤ 2048²; pasta `assets/` inteira ≤ 200 MB. Prefira `.glb` com texturas embutidas.
- Modelos: **Y para cima, frente +Z, 1 unidade = 1 metro**, origem no chão (pé/base). Se vier diferente,
  corrija com `scale`/`rotation` no JSON ou reexporte no Blender.

## 11. Personagem com modelo — `hero.json`

```jsonc
{
  "model": {
    "file": "assets/characters/hero.vrm",
    "scale": 1.0,                 // multiplicador
    "rotation": 0,                // graus em Y para olhar para +Z
    "line": { "color": "#271c40", "width": 1.25 },    // (opcional) traço de tinta e sombra leve, §52
    "castShadow": true,
    "swimDepth": 1.0              // metros abaixo da superfície onde fica a origem do modelo ao nadar
  },
  "animations": {
    "sources": [
      // rig: "vrm" (clipes .vrma ou já no esqueleto VRM), "mixamo" (nomes mixamorig:*), "custom" (use boneMap)
      { "file": "assets/anims/locomotion.glb", "rig": "custom",
        "boneMap": { "pelvis": "hips", "spine_01": "spine", "...": "..." } }   // nome no arquivo → osso humanoide VRM
    ],
    "clips": {
      // papel → { source: índice em sources, clip: nome do clipe no arquivo, speed, stride }
      "idle":     { "source": 0, "clip": "Idle" },
      "walk":     { "source": 0, "clip": "Walk",   "stride": 1.4 },   // stride = metros por ciclo (sincroniza os pés)
      "run":      { "source": 0, "clip": "Run",    "stride": 2.6 },
      "sprint":   { "source": 0, "clip": "Sprint", "stride": 3.4 },
      "jump":     { "source": 0, "clip": "Jump_Start" },             // toca uma vez
      "fall":     { "source": 0, "clip": "Jump_Loop" },
      "land":     { "source": 0, "clip": "Jump_Land" },              // toca uma vez
      "dash":     { "source": 0, "clip": "Roll", "speed": 1.4 },
      "swimIdle": { "source": 0, "clip": "Treading_Water" },
      "swim":     { "source": 0, "clip": "Swim", "stride": 1.6 },
      "idleVariants": [ { "source": 0, "clip": "Idle_LookAround" } ]  // (opcional) tocadas de vez em quando
    },
    "crossfade": 0.18              // segundos de transição padrão
  }
}
```
Ossos humanoides VRM válidos para `boneMap`: `hips spine chest upperChest neck head leftShoulder leftUpperArm
leftLowerArm leftHand rightShoulder rightUpperArm rightLowerArm rightHand leftUpperLeg leftLowerLeg leftFoot
leftToes rightUpperLeg rightLowerLeg rightFoot rightToes` (+ dedos `leftThumbProximal` etc., opcionais).
Com `rig: "mixamo"` o mapa é automático. Física de cabelo/roupa vem dos **spring bones do VRM** (ajuste no VRoid);
piscar usa a expressão `blink` do VRM. `chains`/`parts`/`face` só valem sem `model`.

## 12. Prefab com modelo — `props.json`

```jsonc
"pine_01": {
  "model": "assets/props/pine_01.glb",
  "scale": 1, "rotation": 0,
  "sway": 0.5,                 // 0–1 balanço com o vento, cresce com a altura do vértice
  "collider": { "radius": 0.4, "height": 6 },
  "castShadow": true,
  "lodDistance": 0,            // (opcional) >0: some além dessa distância (props pequenos)
  "shading": "toon"            // "toon" (cel-shading, padrão) ou "original" (material do arquivo)
}
```

## 13. Terreno texturizado — `map.terrain.textures`

```jsonc
"textures": {
  "grass": { "albedo": "assets/textures/grass_albedo.jpg", "normal": "assets/textures/grass_normal.jpg", "scale": 3 },
  "dirt":  { ... }, "rock": { ... }, "sand": { ... }, "snow": { ... }
}
```
`scale` = metros por repetição. As cores de `terrain.colors` multiplicam as texturas (use cores claras/neutras
para ver a textura pura). Camadas sem textura usam só a cor.
`rock.far` (opcional) `{ "distance": [20, 60], "scale": 3.7, "tone": 0.34 }`: entre esses metros a pedra passa a usar a mesma textura `scale` vezes
maior, para o ladrilho não se repetir numa montanha; `tone` (0–1) são manchas largas de claro e escuro.

## 14. Vento global — `map.wind` (substitui `grass.wind`)

```jsonc
"wind": {
  "direction": [1, 0.3], "strength": 0.4,        // 0–1.5
  "gustStrength": 0.6, "gustScale": 40,           // rajadas: força extra e tamanho (m) das "ondas" de vento
  "gustSpeed": 6                                  // m/s que as rajadas atravessam o mapa
}
```
Afeta grama, props com `sway`, cabelo/roupa, partículas e o som de vento.

## 15. Água física — `map.water` (campos novos)

```jsonc
"waves": [ { "direction": [1, 0.2], "wavelength": 6, "amplitude": 0.06, "speed": 1.2 } ],  // até 4 ondas Gerstner
"normalMap": "assets/textures/water_normal.jpg",   // (opcional) detalhe fino
"normalScale": 4,                                   // metros por repetição
"ripples": { "color": "#...", "strength": 1 },      // ondulações criadas pelo jogador
"caustics": { "color": "#...", "intensity": 0.6, "scale": 2.5 },  // luz no fundo raso
"refraction": 0.04,                                  // (reservado, ainda não implementado)
"buoyancy": 1                                        // (reservado) o jogador já acompanha as ondas ao nadar
```

## 16. Som gravado — `sounds.json`

Um som pode usar arquivos em vez de síntese (sorteia um por disparo):
```jsonc
"footstepGrass": { "files": ["assets/sfx/grass_01.ogg", "assets/sfx/grass_02.ogg"], "volume": 0.5, "pitchVariance": 0.06 }
```
Sons de inimigos e NPCs saem do lado da tela em que eles estão e somem com a distância (`src/sfx/espaco.js`). O jogador ajusta quatro
volumes no menu: geral, música, efeitos e ambiente.

Ambiente com arquivo em loop: `"ambience": { "wind": { "file": "assets/sfx/wind_loop.ogg", "volume": 0.2 },
"water": { "file": "...", "volume": 0.2, "radius": 25 }, "birds": { "sound": "nomeDoSom", "interval": [3, 9] } }`.

---

# v3 — Mundo grande, locais de missão, interface e movimento

As seções abaixo **estendem** as anteriores. Todo campo novo é opcional, com default documentado, exceto
quando dito "obrigatório". Convenção de coordenadas: X = leste, Z = sul (Z positivo aponta para o "sul" do
mapa, que aparece embaixo no mapa da tela), Y = cima. Rotação Y em graus, sentido anti-horário visto de cima.

## 17. Mapa grande — `map.json` (campos novos ou alterados)

```jsonc
{
  "size": 1024,            // lado do mapa, metros, 50–2048 (centro em 0,0)
  "cellSize": 1,           // metros entre vértices do terreno, 0.5–4 (default 1). Substitui "resolution".
                           // A engine limita a 2049 vértices por lado. "resolution" ainda é aceito se cellSize faltar.
  "viewDistance": 600,     // metros: até onde terreno/props são desenhados (100–2000, default 600).
                           // Use a névoa para esconder o corte.
  "terrain": {
    "shapes": [
      // tipos antigos: hill, crater, flatten, plateau (x, z, radius, height, falloff 0–1)
      // tipos novos (blend = metros de transição suave na borda, default 6):
      { "type": "ridge",   "points": [[x,z], ...], "width": 40, "height": 60, "blend": 30 },
        // cordilheira ao longo da linha: SOMA height no eixo, caindo até 0 em width/2 + blend
      { "type": "channel", "points": [[x,z], ...], "width": 14, "height": -2, "blend": 8 },
        // rio/cânion: rebaixa até a altura ABSOLUTA height (leito) dentro de width/2, transição em blend
      { "type": "rect",    "x": 0, "z": 0, "width": 30, "depth": 20, "rotation": 0, "height": 12, "blend": 6 },
        // plataforma retangular: força altura ABSOLUTA height (pátios, fundações)
      { "type": "ramp",    "from": [x, z, h], "to": [x, z, h], "width": 6, "blend": 4 }
        // rampa/estrada inclinada: altura interpolada de h(from) a h(to) (absolutos)
    ],
    "paths": [ { "points": [[x,z],...], "width": 3, "color": "#rrggbb",
                 "surface": "dirt" } ]   // NOVO: grass|dirt|rock|sand|snow, decide som de passo (default dirt)
  },
  "regions": [              // NOVO: biomas, até 8. A cor/grama de cada região mistura sobre a base.
    { "id": "floresta", "name": "Nome exibido no mapa",
      "circle": { "x": 0, "z": 0, "radius": 200 },          // OU
      "polygon": [[x,z], [x,z], [x,z], ...],                  // (≥3 pontos)
      "blend": 40,                                            // metros de transição na borda (default 30)
      "colors": { "grass": "#..", "grassDry": "#..", "dirt": "#..", "rock": "#..", "sand": "#..", "snow": "#.." },
                                                              // parcial: só o que mudar
      "grass": { "baseColor": "#..", "tipColor": "#..", "density": 1.0, "height": [0.3, 0.6] }
                                                              // density = multiplicador 0–3 sobre map.grass.density
    }
  ],
  "scatter": [ { "prefab": "x", "count": 500, "region": "floresta" /* NOVO: só onde a região pesa > 50% */ } ]
}
```

Orçamentos do mapa grande: `scatter` somado ≤ 60 000 instâncias, árvores ≤ 6 000; `placed` ≤ 2 000.
A engine divide props em células e esconde as distantes (`lodDistance` do prefab; default = `viewDistance`
para prefabs com colisão, 60 m para os sem colisão).

## 18. Locais — `design/world/locations.json` (NOVO arquivo)

Locais de missão/pontos de interesse. Tudo que é "relativo" usa o centro do local como origem, girado por
`rotation`. Altura relativa: soma a `baseHeight`. Item **sem** `y` é colocado no chão (terreno ou topo da
colisão de estruturas logo abaixo).

```jsonc
{
  "icons": { "castle": "assets/ui/icons/castle.svg", "temple": "...", "waypoint": "...", "player": "..." },
      // ícone por "type" (svg/png, ≤ 128 px). Sem ícone: marcador neutro da engine.
  "locations": [
    {
      "id": "castelo-quebrado",        // obrigatório, único, [a-z0-9-]
      "name": "Nome exibido",          // obrigatório
      "type": "castle",                // obrigatório: castle|temple|statue|shrine|village|camp|tower|cave|bridge|
                                       //   harbor|tree|arena|farm|ruin|viewpoint|other
      "description": "1–2 frases para o mapa",
      "position": [x, z],              // obrigatório, centro no mundo
      "radius": 60,                    // obrigatório: área do local (descoberta, minimapa, ambiente), 5–300
      "rotation": 0,
      "baseHeight": 24,                // altura absoluta do "chão" do local. Default: terreno no centro
                                       //   (depois dos shapes globais, antes dos do local).
      "terrain": [ ...shapes ],        // mesmos tipos do §17 com x/z/points/from/to RELATIVOS e alturas
                                       //   (height, h de ramp) RELATIVAS a baseHeight. Aplicados depois dos globais.
      "paths": [ ...paths ],           // trilhas com pontos relativos (mesmo formato de map.terrain.paths)
      "structures": [
        { "model": "assets/structures/castelo.glb",   // obrigatório (glb/gltf)
          "position": [x, z], "y": 0, "rotation": 0, "scale": 1,   // y relativo a baseHeight; sem y: no terreno
          "collision": "mesh",         // mesh (default) | none. Com mesh: anda-se sobre/dentro da geometria.
          "roofs": true,               // default false: o telhado desenhado também segura quem pousa ou escala (útil quando `COL_*` para na altura das paredes)
                                       //   Se o arquivo tiver nós com nome começando por "COL_", SÓ eles viram
                                       //   colisão e ficam invisíveis (recomendado acima de 5k triângulos).
          "shading": "toon",           // toon (default) | original
          "outline": false,            // contorno anime (inverted hull), default false
          "castShadow": true,
          "animate": true,             // toca as animações do arquivo em loop (bandeiras, moinho, roda d'água)
          "spin": [ { "node": "Pas", "axis": [0, 0, 1], "speed": 40 } ],   // gira um nó (graus/s)
          "sway": 0,                   // balanço de vento por altura (como props)
          "outlineColor": "#1a1a22",   // cor do contorno quando outline=true (default: o de materials.json)
          "outlineWidth": 0.012 }      // espessura do contorno em metros (default idem)
      ],
      "props": [ { "prefab": "nome", "position": [x, z], "y": 0, "rotation": 0, "scale": 1 } ],
                                       // y (props, anchors, waypoint, vfx, lights) é RELATIVO a baseHeight.
                                       //   Sem y: encaixa na superfície MAIS ALTA naquele x,z (terreno ou
                                       //   estrutura com colisão, incluindo telhados). Dentro de prédios,
                                       //   em pontes com algo por cima ou sob arcos, informe y explicitamente.
      "anchors": [                     // pontos para missões futuras. ?debug=anchors mostra todos no jogo.
        { "id": "rei-trono",           // obrigatório, único dentro do local
          "kind": "npc",               // npc|chest|interact|enemy|boss|puzzle|item|door|viewpoint|spawn
          "position": [x, z], "y": 0, "rotation": 0,
          "radius": 1.5,               // alcance de interação (default 1.6)
          "label": "texto do botão F (interact/door/puzzle/chest)" }
      ],
      "waypoint": { "position": [x, z], "y": 0, "rotation": 0,
                    "model": "assets/structures/waypoint.glb" },   // teleporte: ativa com F, usa pelo mapa (M)
      "vfx": [ { "preset": "nomeDoPreset", "position": [x, z], "y": 1, "rate": 1 } ],  // contínuo a < 80 m
      "ambience": { "file": "assets/sfx/x.ogg", "volume": 0.5 },    // loop enquanto dentro do radius
      "lights": [ { "color": "#rrggbb", "intensity": 2, "distance": 8, "position": [x, z], "y": 2 } ]
                                       // até 4 por local; a engine liga só as 4 mais próximas do jogador
    }
  ]
}
```

Regras técnicas para estruturas (a personagem não escala nem plana — tudo precisa ser alcançável a pé):
- Degraus ≤ 0,35 m de altura; rampas ≤ 35°; vãos para pular ≤ 2,5 m (pulo ≈ `movement.jumpHeight`).
- Portas ≥ 1,4 m de largura × 2,4 m de altura; corredores internos ≥ 2,5 m (a câmera precisa caber).
- Origem do modelo no chão (y = 0 = piso de entrada), frente para +Z, metros reais (personagem ≈ 1,6 m).
- Orçamento: estrutura ≤ 60k triângulos (uma única estrutura-âncora pode ter até 90k); soma de todas ≤ 700k;
  texturas ≤ 2048² (prefira 1024²); pasta `design/assets` inteira ≤ 300 MB.
- Colisão "mesh" com `COL_*`: caixas/planos simples, fechados por baixo, sem buracos nas paredes.

Eventos novos de som (`sounds.json → events`): `discover`, `waypointActivate`, `teleport`, `interact`,
`uiOpen`, `uiClose`, `uiClick`. De VFX (`presets.json → events`): `waypointActivate`, `teleport`, `discover`.

## 19. Interface v3 — `hud.json` (campos novos)

```jsonc
{
  "keycap":  { "background": "#..", "color": "#..", "border": "#..", "radius": 6 },  // teclas desenhadas na tela
  "prompt":  { "background": "#..", "opacity": 0.6, "color": "#.." },             // "F Interagir"
  "toast":   { "color": "#..", "accent": "#..", "duration": 4 },                   // "Local descoberto"
  "minimap": { "size": 180, "range": 90,          // px na tela; metros do centro até a borda
               "position": "top-left",            // top-left | top-right
               "border": "#..", "background": "#..", "opacity": 0.85, "playerColor": "#..",
               "rotate": true },                  // gira com a câmera (default true)
  "map":     { "background": "#..", "opacity": 0.92, "waterColor": "#..", "shading": 0.6,
               "undiscovered": 0.45,              // brilho de áreas fora de locais descobertos (0–1)
               "markerColor": "#..", "waypointColor": "#..", "playerColor": "#..",
               "structureColor": "#..",           // pisos/pontes/passarelas (colisão vista de cima) no mapa
               "fitWorld": false },               // true: o mapa abre mostrando o mundo inteiro
  "menu":    { "background": "#..", "opacity": 0.8, "panel": "#..", "accent": "#.." }  // Esc: pausa/controles
}
```

## 20. Movimento e animação v3

`feel.json → camera.fight` (opcional; regra em `src/combat/framing.js`): câmera de luta. `range` (18 m, alcance do alvo; o dobro para chefes),
`distance` (fator base), `perMetre` (soma por metro de altura do alvo acima de 1,7 m), `maxDistance` (teto do fator), `lift` / `maxLift` (m que a mira sobe),
`side` (m para o lado, para a heroína não cobrir o alvo), `aside` (m a mais quando o alvo está bem atrás dela, visto da câmera), `wide` (1,3: sopro, mergulho e investida de chefe), `hit` e `hitTime` (aproxima quando a lâmina acerta), `rate` / `hitRate` (suavização).

`feel.json`:
```jsonc
{
  "movement": {
    "dashCurve": 2.2,       // ≥1. 1 = velocidade constante; maior = arranque forte que desacelera (default 2)
    "dashCarry": 0.55       // fração da velocidade mantida no fim do dash, 0–1 (default 0.45)
  },
  "camera": { "dashFov": 6, "dashKick": 0.25,     // graus extras de FOV no dash; empurrão da câmera (m)
              "collisionRadius": 0 },            // m, 0–1: raio de colisão da câmera com estruturas (0 = só o raio central)
  "animation": {
    "leanForward": 8,       // graus de inclinação do tronco no sprint (proporcional à velocidade)
    "leanAccel": 1.2,       // graus por m/s² de aceleração (arranque inclina p/ frente, freada p/ trás)
    "leanDash": 14,         // graus de inclinação durante o dash
    "headLook": 0.6,        // 0–1: cabeça acompanha a direção da câmera quando parada/andando
    "headLookMax": 55       // graus
  }
}
```

`hero.json → animations.clips.<papel>` (campos novos):
- `"stride": "auto"` (ou ausente) — a engine mede a passada pelos pés do clipe. Número continua valendo.
- `"phaseOffset": 0–1` — alinha o pé de apoio entre walk/run/sprint (default 0).
- `"range": [início, fim]` — usa só esse trecho do clipe, em segundos (útil para dash a partir de um sprint).
- `"blendIn"`, `"blendOut"` — segundos de transição de one-shots (jump/land/dash), default 0.08 / 0.15.

`presets.json → afterimages` (NOVO, rastro de imagens da personagem):
```jsonc
"afterimages": {
  "dash":   { "count": 5, "interval": 0.035, "life": 0.28, "color": "#..", "opacity": 0.5,
              "blending": "additive", "fresnel": 1.5 },        // count ≤ 8
  "sprint": { ... }                                             // opcional, enquanto em sprint
}
```

## 21. Ferramentas de teste (para o designer)

URL de desenvolvimento: `http://localhost:5179/`. Parâmetros:
- `?autotest=S&mode=idle|walk|run|sprint&cam=graus` (já existia)
- `&at=<id-do-local>` — nasce no waypoint (ou centro) do local; `&at=x,z` — nasce na coordenada
- `&view=dist,altura` — câmera livre olhando o ponto de nascimento de longe (ex. `&view=120,60`)
- `&map=1` — abre o mapa (M) para screenshot; `&debug=anchors` — mostra âncoras e raios dos locais
- `&titulo=1` — fica na tela inicial (§51) em vez de entrar no jogo
- `node scripts/shot.mjs "<url>" saida.png` captura a tela depois que o jogo carrega
- No Chrome headless o jogo desenha **um único quadro** depois do autotest (não há requestAnimationFrame).
  Efeitos que dependem de tempo real (fantasmas, partículas) aparecem como estavam no último passo do autotest.

## 22. Bordas, costa, água, animação procedural e mapa (v4)

Todos opcionais; o default reproduz o comportamento anterior quando existia.

**map.json → terrain.edgeFalloff**
| campo | tipo | default | significado |
|---|---|---|---|
| `shape` | `circle` \| `square` | `circle` | `square` = quadrado de cantos arredondados (mundo inteiro vira ilha) |
| `start` | fração 0–1 | 0.75 | onde a descida começa (fração do meio-tamanho) |
| `end` | fração 0–1 | 1 (circle) / 0.96 (square) | onde chega em `height` |
| `height` | m | -5 | altura do fundo do mar na borda |
| `noise` | fração 0–0.1 | 0 | irregularidade da linha da costa |

O jogador sente resistência a partir de 90% do meio-tamanho e para em 97%. Fora do mapa o mar é opaco.

**Shapes `rect`**: `cornerRadius` (m, default 35% do menor meio-lado) arredonda os cantos. Bordas de `rect` e `ramp`
usam transição C2 (sem vinco).

**map.json → water.shore**
| campo | unidade | default | significado |
|---|---|---|---|
| `waveDepth` | m | 1.6 | profundidade abaixo da qual as ondas somem (física e visual) |
| `period` | s | 5.5 | tempo de uma linha de espuma chegando à praia |
| `reach` | m de profundidade | 0.7 | onde as linhas de espuma nascem |
| `clarity` | 0–1 | 0.25 | opacidade da água rasa (0 = transparente) |
| `foam` | 0–2 | 1 | intensidade da espuma da costa |
| `wetness` | 0–1 | 1 | escurecimento da areia molhada junto à água |

Água funda (> 4 × `depthFade`) fica opaca. **terrain.textures.sand.ripples** (0–2, default 1): ondulações de vento
na areia. A areia usa a cor média da textura + 22% do detalhe (sem manchas repetidas).

**feel.json → movement**: `jumpCutGravity` (1–3, default 1.8: gravidade extra ao soltar o pulo cedo),
`swimAccel` (0.05–1, default 0.25) e `swimGlide` (0.02–1, default 0.12): frações da aceleração/desaceleração na água,
`buoyancy` (10–80, default 38: mola de flutuação), `waterDrag` (1–20, default 7).

**feel.json → animation** (herói VRM): `jumpTuck` (graus, default 30: joelhos no ápice), `jumpLean` (graus, default 8),
`swimHeadLift` (graus, default 28), `swimBodyTilt` (graus, default 12: pés mais fundos), `runTwist` (graus, default 7:
torção ombros × quadril guiada pelos pés).

**hud.json → map**: `fogColor` (névoa do não descoberto, só sobre terra), `fogOpacity` (0–1, default
1 − `undiscovered`), `pathColor`, `seaColor` (fora do mundo; default `waterColor` escurecido), `badgeColor`
(fundo dos ícones), `contour` (m entre curvas de nível, 0 = sem).

## 23. Água interativa, areia física, pisos e nado (v5)

Todos os campos são opcionais; sem eles a engine usa valores neutros.

**map.json → water.interaction** (simulação de ondas real em volta do jogador)
| campo | unidade | faixa | default | significado |
|---|---|---|---|---|
| `range` | m | 12–40 | 24 | lado da área simulada que acompanha o jogador |
| `speed` | m/s | 0.5–4 | 2.2 | velocidade com que a ondulação se espalha |
| `damping` | 1/s | 0.1–4 | 0.9 | quanto a ondulação perde força por segundo |
| `strength` | × | 0–3 | 1 | força com que o corpo empurra a água |
| `foam` | × | 0–2 | 1 | espuma deixada por passos, braçadas e mergulhos |
| `foamLife` | s | 0.3–8 | 2.2 | tempo até a espuma sumir |

**map.json → water.surface** (aparência)
| campo | faixa | default | significado |
|---|---|---|---|
| `detail` | 0–2 | 1 | força da ondulação fina (3 escalas do `normalMap`) |
| `detailFade` | 20–400 m | 120 | distância em que o detalhe fino some (evita cintilação) |
| `scatterColor` | cor | `shallowColor` | luz atravessando as cristas |
| `scatter` | 0–2 | 0.5 | intensidade dessa luz |
| `sparkle` | 0–3 | 1 | brilhos do sol |
| `reflection` | 0–1 | 0.75 | reflexo máximo do céu |
| `crestFoam` | 0–2 | 0.4 | espuma nas cristas das ondas |
| `foamScale` | 0.3–6 m | 1.6 | tamanho do desenho da espuma |

**map.json → water.splash** (coroa de água em 3D na entrada na água)
`{ "height": 0.9, "radius": 0.7, "duration": 0.7, "color": "#..", "opacity": 0.8, "minSpeed": 3 }` — metros, segundos;
`minSpeed` = velocidade de queda (m/s) a partir da qual a coroa aparece. Escala com a força do impacto.

**map.json → terrain.sand** (areia que deforma)
| campo | unidade | faixa | default | significado |
|---|---|---|---|---|
| `depth` | m | 0–0.15 | 0.05 | profundidade da pegada |
| `footLength`, `footWidth` | m | 0.1–0.6 | 0.26 / 0.12 | tamanho da pegada |
| `rim` | × | 0–1 | 0.5 | fração da areia deslocada que vira borda |
| `repose` | graus | 15–45 | 32 | ângulo de repouso: acima dele a areia desmorona |
| `recover` | s | 5–600 | 60 | tempo até o vento apagar a pegada (a onda apaga na hora) |
| `shade` | × | 0–2 | 1 | contraste da marca |
| `drag` | fração | 0–0.5 | 0.12 | perda de velocidade ao correr na areia fofa |
| `slide` | m/s² | 0–12 | 4 | escorregão em duna mais inclinada que `repose` × 0.6 |

**map.json → terrain.colors**: `sandBlend` (m de altura, 0.1–4, default 0.82) transição areia→grama;
`sandNoise` (m de altura, 0–4, default 0) irregularidade dessa fronteira.

**Shape novo `area`** (map.terrain.shapes e locations[].terrain): contorno orgânico fechado, suavizado pela engine.
```jsonc
{ "type": "area", "points": [[x,z], ...],   // ≥3 pontos, em ordem; vira uma curva fechada lisa
  "height": 0,                              // m; absoluto no mapa, relativo a baseHeight no local
  "blend": 8,                               // m de transição para fora do contorno
  "edgeNoise": 3, "edgeScale": 18,          // m: quanto e em que escala o contorno ondula (default 0 / 18)
  "relief": 0.3, "reliefScale": 14 }        // m: dunas suaves dentro da área (default 0 / 14)
```

**Pisos: `paint`** em `map.terrain.paint` (absoluto) e `locations[].paint` (relativo). Troca a superfície do terreno
(cor, textura, som do passo, e tira a grama), até no máximo 255 entradas somadas:
```jsonc
{ "points": [[x,z], ...],                   // polígono, OU  "rect": { "x":0,"z":0,"width":20,"depth":12,"rotation":0 }
  "surface": "rock", "color": "#rrggbb",    // grass|dirt|rock|sand|snow; color opcional
  "blend": 0.6 }                            // m de borda suave, 0–10 (default 0.6)
```

**structures[].settle** (default `true`): a engine rebaixa o terreno 10 cm sob todo piso visível que ficaria na mesma
cota ou furado por ele (de 50 cm acima a 6 cm abaixo). Acaba com a cintilação piso × chão. `false` desliga.
A grama nunca nasce sob pisos. `node scripts/shot.mjs` com `scripts/audit-floors.js` mede o que restou.

**locations[].waypoint** aceita os mesmos campos de `structures` (`spin`, `animate`, `shading`, `outline`, `sway`...).
Com `"shading": "original"` o material PBR do GLB (metalness, roughness, normal, AO, emissive) recebe reflexo do céu.

**presets.json**: campo `collide`: `none` (default) | `die` | `bounce` | `settle` — contato com chão/água
(`settle` = para no chão até sumir); `bounce` (0–1, default 0.3). Texturas novas: `drop` (gota), `foam` (espuma
rendada), `grain` (grão nítido). Eventos novos (todos opcionais): `splashBig` (queda forte na água), `splashJet` (jato central,
0,18 s depois), `swimHand` (mão entrando na água), `swimKick` (pés batendo, contínuo via `rate`), `wade` (andar na água
rasa, contínuo), `waterDrip` (pingos ao sair da água, contínuo por 2,5 s), `sandStep`, `sandLand`,
`sandSlide` (areia escorrendo na duna, contínuo), `sandFall` (grãos caindo do pé ao pular da areia).

**hero.json → animations.clips**
- Papel novo `air`: UM clipe com o voo inteiro (impulso → ápice → queda). A engine não toca no tempo: posiciona
  o clipe pela velocidade vertical (0 = saída do chão, `apex` = ápice, 1 = queda rápida). `"apex": 0.5`.
  Quando existe, substitui `jump` e `fall`.
- `swim` / `swimIdle` / papel novo `swimSprint` (nado rápido, com corrida pressionada).
- `"cadence": [min, max]` em `swim`/`swimSprint`: ciclos por segundo permitidos (nado crawl real: 0.45–0.9).
- `"strokes": [ { "phase": 0.02, "hand": "L" }, { "phase": 0.52, "hand": "R" } ]`: fase (0–1) em que cada mão entra na
  água: respingo, som e ondulação saem dali.

**feel.json → movement**: `swimSprint` (× sobre `swimSpeed`, 1–2.5, default 1.6), `swimSurge` (0–0.5, default 0: a
velocidade pulsa com as braçadas).
**feel.json → animation**: `swimRoll` (graus, 0–45, default 0: rotação do tronco no crawl por cima do clipe).

**sounds.json → events**: `splashBig`, `sandSlide`, `footstepWood` (decks), opcionais.
**structures[].floor**: `rock` (default) | `wood` | `sand` | `dirt` — som do passo sobre a estrutura.

---

## 24. Jogabilidade: inimigos, NPCs, mikis, combate

Estatísticas, moedas, missões e spawn são **código** (`src/game/catalog.js`). O design só dá o **visual e o som**.
Todos os arquivos e campos abaixo são *opcionais*: sem eles a engine desenha cápsulas de depuração e um "M" magenta.

### `design/game/enemies.json`
```jsonc
{ "enemies": {
  "goblin": {
    "model": "assets/enemies/goblin.glb",   // .glb/.gltf riggado, ≤ 25k triângulos, pés na origem, olhando +Z
    "scale": 1,                             // 0.01–100
    "height": 1.3, "radius": 0.45,          // m (colisão, barra de vida)
    "animations": { "idle": "Idle", "move": "Walk", "run": "Run", "fly": "Fly", "attack": "Attack", "hit": "Hit", "death": "Death" }
  }
} }
```
Ids: `slime_green`, `slime_blue`, `slime_red`, `wolf`, `goblin`, `goblin_archer`, `goblin_armored`, `skeleton`, `golem`,
`goblin_chief`, `dragon_young`, `dragon`. `fly` só para os dragões. Papéis ausentes caem em `idle`.
Duração ideal: `attack` ≈ o tempo de preparo (0,6–1,3 s), `hit` ≤ 0,3 s, `death` ≤ 0,9 s.

### `design/game/npcs.json`
```jsonc
{ "default": { "model": "assets/npcs/aldeao.glb", "animations": { "idle": "Idle" } },
  "npcs": { "avelume/feirante": { "name": "Feirante", "greeting": "…", "model": "…", "scale": 1, "height": 1.8, "animations": { "idle": "Idle" } } } }
```
A chave é `<id do local>/<id da âncora npc>` de `locations.json`. Campos de rotina (todos opcionais, regras em `src/game/villager.js`):

| Campo | Significado |
|---|---|
| `animations` | `idle` (repetida), `look`, `hands`, `gesture` (variações de parado, uma vez), `walk`, `talk`, `greet`, `flee`, `hide`, `strike` (só quem ajuda na luta). Ausentes caem em `idle` |
| `work` | clipes de trabalho, tocados no lugar das variações quando ninguém está perto |
| `gait` | `{walk, flee}` em m/s: velocidade em que os pés do clipe não deslizam |
| `role` | chave de `roles` |
| `route` | outras paradas `[x, z]` em metros a partir da âncora (+z = para onde o NPC olha, +x = esquerda dele) |
| `greeting`, `call`, `alarm` | fala da conversa, chamada ao herói que passa (sem ela usa `greeting`) e grito quando há luta |
| `effect` | evento de `vfx.events` ao cumprimentar e conversar |
| `voz` | 0,4–1,8: altura da voz (multiplica o tom de cada sílaba e do cumprimento). Sem ela, cada pessoa ganha uma pela ordem |

`roles.<nome>`: `react` (`flee` foge, `hide` se esconde no posto, `help` vai ajudar, `watch` observa), `notice` (6 m, vira a cabeça e cumprimenta),
`fight` (15 m), `tooClose` (5 m, quem se esconde passa a fugir), `leash` (14 m do posto), `calm` (4 s), `pause` (`[5, 20]` s por parada),
`greetEvery` (45 s), `walk`/`run` (multiplicam o passo), `slow` (alonga as pausas), `turns` (vira o corpo para o herói),
`strike` (`{every, time, hit, range, damage, poise}`, golpe de quem ajuda).
`cloth` (na raiz do arquivo): saias, túnicas e aventais com física (`src/character/skirt.js`). `stiffness` (26, volta à forma), `damping` (3,2),
`gravity` (5), `thigh`/`shin` (raio da coxa e da canela em m, que empurram o pano), `spread` (0,11 m: até onde a perna empurra as tiras
vizinhas), `stretch` (1,3: quanto o pano cede entre duas tiras) e `wind` (1). O modelo precisa dos ossos `Pano0..7` → `Barra0..7` → `Fim0..7`,
filhos de `Quadril` (feitos por `romaria.py`), e de `Perna±1`, `Canela±1`, `Sola±1`; sem eles a roupa segue só o clipe. A capa (`Manto`) repousa sobre a saia.
`look` (na raiz): luz que mantém a pessoa legível na sombra e à noite (`src/render/figura.js`): `fill` (0–1, padrão 0: quanto da própria cor volta no lado escuro), `edge` (cor da
borda) e `edgeStrength` (0–1). Os mesmos três campos valem em `enemies.json → look` (§35). `look.line`: traço de tinta e sombra leve (§52).
Sons: eventos `npcGreet`, `npcTalk` (uma sílaba), `npcScared`, `npcHelp`, `npcStrike`. Ossos esperados: `Rosto` e `Tronco` (ou `headBone`, `chestBone`).
`hud.json → game.speechBackground / speechColor` pintam o balão de fala; `feel.json → camera.talkLift` (0,24 da tela) sobe a imagem durante a conversa.
Painel de alguém com mais de meia tela de altura (loja, texto grande) encosta à esquerda, e a imagem desliza até a pessoa ficar no meio do que sobrou.

**Fala corrida** (`src/ui/fluxo.js`): o texto de quem conversa sai no ritmo da voz, com pausa na pontuação, e as respostas aparecem no fim. A primeira tecla ou clique
completa o texto; a seguinte escolhe. A voz (evento `npcTalk`) soa nas vogais, a boca só se mexe enquanto há voz, e o que está depois de `◆` (tarefa) sai mudo. Nos relatos
(trocas e nomes devolvidos) só soa o que está entre aspas “ ”. Loja, caderno e pistas aparecem inteiros, e tudo aparece inteiro com `prefers-reduced-motion`.

| `hud.json → fala` | Padrão | Significado |
|---|---|---|
| `letras` | 52 | letras por segundo |
| `virgula`, `ponto` | 0,09 e 0,24 s | pausa depois de `, ; —` e de `. ! ? … :` |
| `silaba` | 0,115 s | menor tempo entre duas sílabas |

### `hud.json → game`
`mikiIcon` (caminho do logo dos mikis, .svg ou .png quadrado), e cores: `mikiColor`, `hpColor`, `hpBackground`,
`enemyHpColor`, `panelBackground`, `panelAccent`.

### `hero.json → animations.clips`
Papéis novos `attack1`, `attack2`, `attack3` (combo de espada, tocam uma vez; golpe conta a 0,14 s do início;
duração ideal 0,36 / 0,36 / 0,62 s).

### Eventos de som e VFX
`sounds.json → events`: `attack`, `enemyHit`, `enemyDeath`, `playerHurt`, `playerDeath`, `coin`, `potion`, `purchase`,
`questAccept`, `questReady`, `puzzleFail`, `puzzleSolved`.
`presets.json → events`: `attack1`, `attack2`, `attack3` (arco do golpe; direção = frente da personagem), `enemyHit`,
`enemyDeath`, `playerHurt`, `potion`, `puzzleSolved`.

---

## 25. Arma — `design/character/weapon.json` *(opcional)*

Referencial das poses: o da personagem (+Z frente, +X esquerda), posições **relativas aos quadris em repouso**.

| Campo | Significado |
|---|---|
| `model` | .glb com os nós `Katana` e `Saya` no mesmo espaço: lâmina em +X, fio para -Y |
| `points` | x (m) no espaço da espada: `grip` (mão direita), `leftGrip`, `mouth` (boca da bainha), `bladeBase`, `tip`, `sayaHold` (mão esquerda na bainha) |
| `sheath` | `position` da boca, `direction` (para a ponta), `up` (lado do fio); `biki`: posição/direção quando a mão esquerda recua a bainha |
| `sheatheAfter` | s sem atacar até guardar |
| `comboReset` | s de pausa que reinicia o combo |
| `trail` | `color`, `coreColor` do rastro |
| `stance` | posturas armadas em clipe (§46) |
| `moves` | `draw`, `slash1`, `slash2`, `slash3`, `sheathe`: `duration`, `clip` (§26), e opcionais `hit` (s do impacto), `cancel` (s a partir do qual o próximo golpe entra), `lunge` {t, speed m/s}, `trail` [início, fim] ou lista de janelas |

Os quadros-chave (`keys`, `guard`, `carry`, `slide`, `biki`) saíram: todo movimento da espada é um clipe de corpo inteiro (§46).
Sons opcionais: `swordDraw`, `swordSheathe`.

---

## 26. Combate v2 — `weapon.json` (campos novos) e `hero.json`

Todos opcionais. Sem um golpe no arquivo, a engine simplesmente não o oferece.

`weapon.moves` passa a aceitar: `iai` (primeiro golpe, sai cortando da bainha; se faltar, usa `draw`), `draw`,
`slash1`…`slash5` (o combo usa os `slashN` presentes, em ordem), `charge` (preparação, segura a última pose),
`charged` (solta), `air` (ataque no ar), `dashcut` (ataque logo após a esquiva), `block` (guarda, segura a última
pose), `deflect` (desvio bem-sucedido), `sheathe`. Do duelo (§47): `arremate` (golpe final), `golpeada` e `golpeadaTras`
(perde o equilíbrio com a espada na mão, pela frente e pelas costas) e `guardaQuebrada`.

Cada golpe é animado por um clipe de corpo inteiro:

| Campo | Significado |
|---|---|
| `clip` | `{ "source": 2, "clip": "Corte1", "speed": 1 }`: clipe de `hero.animations.sources[source]`, no mesmo rig e `boneMap` dos outros `.glb` de animação. |
| `attach` | s em que a espada passa da bainha para a mão (`iai`/`draw`) ou da mão para a bainha (`sheathe`). Só com `clip` |
| `twoHanded` | `[início, fim]` em s, ou lista de janelas: a mão esquerda está no cabo (o clipe já a leva; a IK fecha os últimos centímetros) |
| `duration`, `hit`, `cancel`, `lunge`, `trail` | como no §25; `hit` aceita um número ou uma lista. Nas reações, `lunge` com distância negativa é o recuo do corpo, e `cancel` é quando ela volta a responder |

`draw` e `sheathe` em movimento: tronco e braços tocam o clipe e as pernas continuam na locomoção.

`weapon.hold` (obrigatório se algum golpe usa `clip`): como a espada fica na mão direita, no espaço do osso
normalizado da mão (VRM, pose T: eixos do personagem): `{ "offset": [x,y,z], "blade": [x,y,z], "edge": [x,y,z] }`
(`offset` = centro do punho no cabo).

`weapon.chargeTime` (s segurando o ataque até o golpe carregado, 0,2–2), `weapon.deflectWindow` (s desde o toque na
defesa em que o golpe recebido é desviado, 0,08–0,5).

`hero.model.armOut` (graus, 0–30): abre os braços para fora em todos os estados, para as mãos não entrarem na roupa.

## 27. Movimento v6 — `feel.json → movement`

```jsonc
"glide":     { "speed": 7, "fallSpeed": 1.7, "acceleration": 9, "turnSpeed": 4, "minHeight": 1.6 },
"climb":     { "speed": 1.8, "jumpDistance": 1.6, "offset": 0.34 },
"waterLeap": { "height": 1.6, "speed": 7.5 },
"stamina":   { "glideCost": 6, "climbCost": 9, "climbJumpCost": 20 }
```
Unidades: m, m/s, m/s², 1/s, stamina por segundo (`climbJumpCost` por salto).

Papéis novos em `hero.animations.clips` (mesmo formato dos demais): `glide` (loop), `climbIdle` (loop),
`climb` (loop, ciclo completo dos 4 apoios; `stride` = metros por ciclo), `mantle` (uma vez, subir a borda),
`leap` (uma vez, salto de golfinho), `helm` (loop, pilotando o barco). No clipe de escalada o personagem olha +Z,
para a parede, com os pés na origem.

### 27.1 Escalada com apoios

| Papel (`hero.animations.clips`) | Tipo | Uso |
|---|---|---|
| `climb` | loop | subir. Para descer a engine toca o mesmo clipe ao contrário |
| `climbSide` | loop, opcional | deslocar para a **direita** da personagem (−X). Para a esquerda toca ao contrário. `stride` = m por ciclo. Sem ele usa `climb` |
| `climbIdle` | loop | parada na parede |
| `climbGrab` | uma vez, opcional | do chão ou do ar até agarrar; termina na pose de `climbIdle` |
| `climbJump` | uma vez, opcional | impulso para cima com Espaço; termina na pose de `climb` na fase 0 |
| `mantle` | uma vez | passar por cima da borda; termina em pé na pose de `idle` |

Campos opcionais desses clipes:
- `contacts`: em que fases (0–1 do clipe) cada ponta está apoiada: `{ "leftHand": [[0, 0.55]], "rightHand": [[0, 0.05], [0.5, 1]],
  "leftFoot": [...], "rightFoot": [...] }`. No apoio a engine prende a ponta no ponto real da rocha (IK) e ela não
  desliza; fora dele vale o clipe. Sem `contacts`, `climbIdle` apoia as quatro pontas o tempo todo e os outros nenhuma.
- `pace` (`climb`, `climbSide`): `[[fase, multiplicador], ...]`, ritmo do corpo no ciclo (puxa e descansa). A engine
  interpola e normaliza para média 1, então `speed` continua sendo a velocidade média. Multiplicador 0,05–4.

Nos clipes em que a ponta está apoiada, ela anda em relação ao corpo exatamente o que o corpo anda na parede
(com `pace`, o deslocamento do corpo na fase f é `stride × ∫pace`).

A parede dos clipes é vertical, no plano z = `movement.climb.offset`. A engine inclina o corpo com a parede real.

### 27.2 Escorregar e planar

`movement.slideSlope` (0,1–0,9, mesma medida de `terrain.slopeAt` = 1 − normal.y; padrão 0,33 ≈ 48°): acima disso não se
fica em pé, em terreno, rocha ou estrutura. A personagem escorrega; empurrando contra a parede, escala.
`movement.slide`, opcionais: `speed` (m/s ao longo da encosta, padrão 8), `friction` (0–0,95 da gravidade, padrão 0,45),
`steer` (m/s para os lados, padrão 2,5), `clipSlope` (graus da encosta para a qual o clipe foi desenhado, padrão 55).
Papel `slide` em `hero.animations.clips` (loop, opcional; sem ele usa `fall`): personagem olhando encosta abaixo (+Z).

`movement.glide`: a asa segura o peso, e `fallSpeed` é a descida real. Opcionais: `idleSpeed` (0–1, fração de `speed` sem
direção apertada, padrão 0,8), `lift` (m/s, impulso para cima ao abrir numa queda forte, padrão 2), `bank` (0–60 graus,
inclinação nas curvas, padrão 24).

### 27.3 Apoios: campos de `feel.json`

`feel.json → movement.climb`, opcionais: `grabTime` (0,05–1 s, encostar na parede ao agarrar; padrão 0,25), `maxTilt`
(0–45°, inclinação do corpo com a parede; padrão 25), `handOffset` e `footOffset` (0–0,2 m, do osso da mão/do pé até
a rocha; padrão 0,03 e 0,06), `mantlePath`: `[[t, frente, cima], ...]`, caminho da origem da personagem durante o
`mantle`, de `[0,0,0]` a `[1,1,1]` (frações do trajeto da parede até o chão de cima; padrão sobe e depois avança).
A duração é a do clipe `mantle`. O clipe é no lugar, relativo a essa origem móvel: com a borda a cerca de 1 m acima da
origem no início e 0,65 m à frente, a mão apoiada na borda desce no clipe o que a origem sobe.

`design/character/glider.json`:
```jsonc
{ "model": "assets/glider/pipa.glb",           // origem = entre as mãos, frente +Z
  "position": [0, 2.0, 0.1], "rotation": [0, 0, 0], "scale": 1,   // position só sem o clipe glide; com ele a
                                               // origem do modelo segue o ponto médio das duas mãos
  "openTime": 0.25,                            // s; "closeTime" opcional (padrão igual)
  "flutter": 0.02,                             // opcional, m (0–0,3): tremor do tecido no vento
  "unfold": {                                  // opcional; sem ele o modelo cresce de escala
    "stow": { "position": [0, 1.2, -0.2], "rotation": [-90, 0, 0], "arc": 0.3, "time": [0, 0.4] },
    "wings": [{ "at": 0, "angle": 88, "time": [0.3, 0.7] }],
    "spine": [{ "at": 0.3, "angle": 170, "time": [0.1, 0.4] }],
    "bar": { "closed": 0.3, "time": [0.2, 0.5] },
    "grip": [0.08, 0.34], "height": 0.55, "overshoot": 0.1 } }
```

`unfold` dobra a própria malha aberta, sem modelo extra. `time` é a janela [início, fim] dentro da abertura (0–1) e `angle` é
o ângulo da dobra quando fechada. `wings[].at`: distância da espinha (m, crescente), espelhada nos dois lados; cada ângulo
soma ao da dobra anterior. `spine[].at`: posição Z (≥ 0 dobra o bico, < 0 dobra a cauda; várias dobras do mesmo lado vão da ponta para o meio). `bar.closed`: largura da barra de
mão fechada (fração). `grip`: abaixo do primeiro Y nada dobra (barra); acima do segundo dobra por inteiro. `gripWidth`
(opcional, padrão 0,5 m): a partir dessa distância da espinha tudo dobra, mesmo o que pende baixo (fitas). `height`: Y do
tecido, eixo das dobras. `overshoot`: quanto a asa passa do ponto antes de assentar. `stow`: de onde a pipa fechada sai
(espaço da personagem) até as mãos, com `arc` metros de arco por cima.

## 28. Penhascos — `design/world/cliffs.json`

```jsonc
{ "model": "assets/props/penhascos.glb",   // várias rochas; cada nó `Rock_*` é uma variante (frente +Z para fora da encosta)
  "minSlope": 0.45,      // mesma medida de `terrain.slopeAt` usada por `maxSlope` no scatter
  "spacing": 5,          // m entre rochas
  "scale": [0.8, 1.6], "embed": 0.6,       // m que a rocha afunda no terreno
  "maxInstances": 900, "seed": 7,
  "crest": 0.5,          // opcional, m: quanto o topo da rocha pode passar do terreno atrás dela (negativo = enterrado)
  "yawJitter": 20,       // opcional, graus (0–90): giro aleatório em volta da direção da encosta
  "wall": { "tones": ["#..", "#.."],        // opcional: pinta o paredão inteiro por cima da textura das rochas; duas cores que se alternam em manchas
            "beds": 0.2, "bedHeight": 3.1,  // camadas de pedra contínuas de uma rocha para a outra: contraste (0–1) e altura (m)
            "stain": 0.16, "moss": 1,       // manchas (0–1); 1 = o musgo só fica em alguns trechos
            "fade": [30, 110], "calm": 0.75 } }  // entre estes metros o grão repetido cede (0–1) à cor média
```
A engine abaixa cada rocha até o topo dela (`max.y` da variante) ficar no nível do terreno atrás, com a folga `crest`:
a pedra reveste a encosta e não sobra como bloco acima do chão.
A engine espalha as variantes nas encostas íngremes. Paredes quase verticais (mais de 60°) recebem rochas extras,
proporcionais à área da face; ao passar de `maxInstances`, as encostas suaves perdem rochas primeiro. Se existir um nó `COL_<nome>` (≤ 100 triângulos), ele é a
colisão escalável daquela variante; sem ele a rocha é só visual. Cada variante ≤ 1.500 triângulos.

## 29. Barcos — `design/world/boats.json`

```jsonc
{ "model": "assets/boats/barco.glb",   // proa em +Z, linha d'água em y = 0
  "length": 4.6, "width": 1.8,         // m (colisão)
  "seat": [0, 0.35, -1.4],             // posição dos pés de quem pilota
  "speed": 9, "acceleration": 3.5, "turnSpeed": 1.3,
  "licenseNpc": "vila/barqueiro",      // "<local>/<âncora npc>" de locations.json; a âncora precisa existir
  "boats": [ { "position": [x, z], "rotation": 90 } ] }   // atracados, em água navegável
```

## 30. Interface temática — `design/ui/theme.css`

Folha de estilo opcional carregada **depois** de `src/ui/*.css`: redefine a aparência de HUD, diálogos, loja,
diário, mapa, minimapa e menu de pausa usando as classes que o código já gera (ler `src/ui/*.js` e `*.css`).
Fontes (licença OFL, woff2/ttf) em `design/assets/fonts/`, ícones SVG em `design/assets/ui/`, referenciados por
`url('../assets/...')`. Não usar `!important` em `display`, `position` de elementos que o código posiciona por
`transform`/`left`/`top`, nem em `pointer-events`.

## 31. Música e eventos novos

`sounds.json → music`: `{ "crossfade": 2, "explore": { "file": "assets/music/explorar.ogg", "volume": 0.4 },
"combat": {…}, "boss": {…}, "titulo": {…} }` (loops; .ogg, .mp3 ou .wav). `titulo` toca na tela inicial, na abertura e
no final: cada cena diz a sua em `musica` (§50); sem ela, vale o momento (`explore`, `combat`, `boss`).
`talk` (0,5): parte do volume da música que fica enquanto alguém fala.

Eventos novos em `sounds.json → events`: `block`, `deflect`, `charge`, `chargedAttack`, `glideOpen`, `glideClose`,
`leap`, `climb`, `boatBoard`, `license`, `uiHover`, `uiClick`.
Eventos novos em `presets.json → events` (direção = frente da personagem): `attack4`, `attack5`, `iai`, `charged`,
`airSlash`, `block`, `deflect`, `glideTrail` (contínuo), `leap`, `boatWake` (contínuo), `coinDrop` (no inimigo morto).

## 32. Combate v3: pegada, impacto e fogo — `weapon.json`

Tudo opcional.

**Golpes** (`moves.*`): um clipe de ataque **não precisa voltar para a guarda**. Ele pode terminar na pose de
acompanhamento; a engine faz a transição para `stance.guard` por inércia (`hero.animations.inertia`, §46). No combo, o próximo golpe
entra em `cancel` e começa da pose em que o anterior estiver: alinhe o início de `slashN+1` com a pose de `slashN` em
`cancel`. Depois de `cancel`, andar também encerra o golpe.

| Campo | Significado |
|---|---|
| `lunge` | `{ "t", "distance": m, "duration": s }`: passo de distância exata, rápido no começo (a engine encurta na frente do inimigo). Substitui `speed` |
| `hitStop` | s em que a animação quase para quando o golpe acerta (0–0,2). `weapon.hitStop` é o padrão de todos |
| `shake` | 0–1, tremor da câmera quando acerta (com `burst`, sempre) |
| `fire` | 0–3, força do arco de fogo deste golpe (padrão 1) |
| `burst`, `burstAt` | evento de `presets.json` disparado no instante `hit`, a `burstAt` m à frente (padrão 1,2) |

**Pegada** — `weapon.grip`:
```jsonc
{ "right": { "Thumb": { "Metacarpal": [x,y,z], "Proximal": [x,y,z], "Distal": [x,y,z] },
             "Index": { "Proximal": [x,y,z], "Intermediate": [x,y,z], "Distal": [x,y,z] }, "Middle": {…}, "Ring": {…}, "Little": {…} },
  "left": {…},       // opcional; sem ele é o espelho da direita
  "relaxed": {…},    // mão livre ou vazia
  "palm": [0.06, 0.022], // m do pulso ao centro do punho: ao longo dos dedos, para fora da palma (poses por quadros-chave e mão esquerda)
  "tilt": 0 }        // graus: cabo na diagonal da palma (idem)
```
Ângulos em graus (Euler XYZ) no osso humanoide normalizado, escritos para a mão **direita** (a engine espelha a
esquerda). Fechar um dedo da direita = Z positivo. Nos clipes a mão direita usa `weapon.hold`.

**Fogo** — `weapon.fire` (sem ele, vale o `trail` simples):

| Campo | Significado |
|---|---|
| `colors` | 4 cores: núcleo, meio, fora, borda da chama |
| `glow` | brilho do núcleo (acima de 1 entra no bloom) |
| `height`, `under` | m da chama sobre o dorso; fração dela do lado do fio |
| `scale`, `speed` | desenho da chama (línguas por metro) e velocidade |
| `lag`, `rise` | s que a ponta da chama atrasa em relação à lâmina; m/s para cima |
| `drift`, `stretch` | 0–1, quanto do deslocamento do corpo a chama ainda sente (padrão 0,1); `[parada ou andando, atacando]` m que a ponta pode ficar para trás da lâmina (padrão `[0.12, 1.5]`) |
| `idle`, `attack`, `charge` | nível do fogo 0–1 em guarda, atacando e carregando. Na bainha apaga |
| `ignite`, `extinguish`, `opacity` | s para acender e apagar; opacidade |
| `arc` | rastro do corte: `life` (s), `reach` (m além da ponta), `inner` (0–0,9 da lâmina onde começa), `core` (largura do fio claro na borda, 0,01–0,5), `scale`, `opacity`, `heat` (−0,5 a 0,5: mais laranja ou mais claro), `taper` (m até a cauda chegar à força toda), `expand` (crescimento/s), `rise` (m/s) |
| `light` | `{ color, intensity, distance }`: luz na lâmina |
| `emissive` | `{ materials: [nomes do .glb], color, strength }`: o aço aquece com o fogo |

Eventos novos em `presets.json`: `swordEmber` (contínuo, lâmina acesa), `slashEmber` (contínuo, cortando; a
partícula nasce em um ponto da lâmina), `swordIgnite`, `fireHit` (no inimigo atingido) e os citados em `burst`.
Um evento de disparo aceita uma lista de presets (camadas). Textura nova: `flame`. Evento novo em `sounds.json`: `swordIgnite`.

## 33. Lâmina longa, saque e mão livre — `weapon.json`

Tudo opcional. O braço só consegue tirar da cintura uma lâmina curta; a espada em combate pode ser mais longa.

| Campo | Significado |
|---|---|
| `points.tipSheathed` | x da ponta quando a lâmina está na bainha (padrão: `tip`). É o curso do saque |
| `moves.*.extend` | `[de, até]` s: a lâmina cresce de `tipSheathed` até `tip` nesse intervalo. Com `de` maior que `até` ela encolhe (`sheathe`). Fora desses movimentos: inteira na mão, curta na bainha |
| `moves.*.knock` | m/s do empurrão no inimigo comum (padrão 4; ele desliza cerca de `knock`/8 m). Chefes ignoram |
| `grip.free` | 0–1, quanto a mão que não segura nada se fecha enquanto a espada está fora (padrão 0) |

No `.glb`, a malha `Katana` é a lâmina longa e o **primeiro morph target** a leva ao comprimento curto.
`twoHanded` com início negativo significa duas mãos desde o primeiro quadro: a mão esquerda não solta o cabo entre um golpe
e outro. Os eventos contínuos (`swordEmber`, `slashEmber`) também aceitam uma lista de presets.

## 34. Giro da espada na mão (removido)

`moves.*.twirl` não existe mais: a espada é rígida no punho e só ombro, cotovelo e punho a orientam (§46).

## 35. Combate AAA: golpes, IA, partes e fases — `design/game/enemies.json`, `weapon.json`

Herói, inimigos e chefes usam o mesmo módulo, `src/combat/`. O **dano** de cada golpe fica em `ENEMY_DAMAGE`
(`src/game/catalog.js`), com o mesmo nome do golpe; aqui ficam tempos, alcance e aparência. Tudo é opcional: sem `moves`
o inimigo tem um golpe simples. Um golpe passa por `telegraph` → `active` → `recover` (s).

**Raiz**: `turns` (quantos inimigos comuns atacam ao mesmo tempo, padrão 2), `look` (padrão de todos: `warn`, `rim`,
`rimStrength`, `hot`, `dissolve`, `buffTempo`, a luz da figura `fill`, `edge`, `edgeStrength` do §24 e o traço `line` do §52) e `projectiles.<tipo>`: `shape` (`arrow`, `stone`, `drop`, `none`), `color`,
`headColor`, `glow`, `size`, `tail` (efeito).

**`moves.<nome>`**

| Campo | Uso |
|---|---|
| `clip` | clipe do GLB. Ele é **normalizado**: 0–45% preparo, 45–65% golpe, 65–100% recuperação; cada trecho estica até o tempo do golpe. Se não existir, usa `animations.attack` |
| `range` [mín, máx], `weight`, `cooldown` | distância, peso no sorteio (0 = só encadeado ou por reação) e espera |
| `phase`, `until` | fase (1 em diante) em que entra e sai |
| `air`, `once`, `react`, `needs` (`allies`, `shield`) | só voando; uma vez por luta; usado assim que o alvo entra no alcance, sem planejar; exige companheiro ou escudo |
| `answers` | golpes do herói que tornam este 4× mais provável (`slash`, `charge`, `block`, `dash`, `special`) |
| `hit` | `cone` {range, angle, inner}, `sphere` {radius, ahead}, `line` {length, width, back}, `wave` {radius, width, inner}: anel que cresce e um pulo evita |
| `tick` | golpe contínuo: o dano do catálogo passa a ser por segundo, aplicado a cada `tick` s |
| `track`, `lock` | velocidade de giro no preparo e fração do preparo em que a mira trava (padrão 6 e 0,72) |
| `lunge` | {distance, height, aim, dash, dive, trail}: deslocamento no golpe. `aim` cai onde o alvo estava; `dive` desce do voo |
| `lands` | dano, `burst` e `landSound` acontecem no fim do deslocamento |
| `warn`, `warnLength`, `warnLine`, `warnFan`, `markTarget` | marca no chão (padrão: a do `look`, com a forma de `hit`; `false` desliga); linha de mira; leque; círculo onde a pedra cairá |
| `charge`, `arcs`, `bone` | efeito preso ao osso no preparo; raios entre pares de ossos |
| `stream`, `sweep`, `tilt` | sopro preso ao osso, varredura em graus e inclinação |
| `swing`, `burst`, `burstAt`, `zone`, `rain`, `projectile`, `shout` | arco do golpe; evento de VFX; poça {effect, radius, life, slow, dps}; explosões em volta do alvo; tiro; grito {radius, buff, self} |
| `knock`, `poise`, `shake`, `next`, `sound`, `voice` | empurrão (m/s), equilíbrio tirado, tremor, golpe seguinte do combo, sons |
| `launch` | bool: golpe que derruba quem não se defende e quebra a guarda de quem só bloqueia (§47). Avisa com a estrela vermelha. Não combina com `tick` |

**`ai`**: `kin` (família), `turn`, `ring` (m de espera), `rest` [mín, máx], `leash`, `keep` [mín, máx] (arqueiro),
`evade` {near, time, every}, `fleeAt`/`fleeTime`/`fleeSpeed`, `callOnHit` (golpe de chamado), `heavy` (não recua nem voa),
`hop`, `stride`/`runStride` (m/s em que o clipe não desliza) e `runFrom` (m/s em que troca de passo), os três gravados por `clipes.py`, `flight` {height, air, ground, phase},
`revive` {after, hp}, `split` {count, scale, hp, damage}, `explode` {delay, radius, move, burst, sound},
`breakTime` (s que ele fica aberto quando o equilíbrio acaba, §47; sem o campo, só cambaleia), `glint` (osso onde a estrela vermelha aparece), `senses` (§47),
`deathTime`, `deathClip`, `deathBurst`, `deathSound`, `fallBurst`/`fallSound` (o corpo bate no chão, a 55% de `deathTime`), `hitSound` (no lugar do som comum de corte), `hurtSound` (voz de quem se encolhe), `staggerSound` (default `enemyStagger`; ser jogado longe toca `enemyKnockdown`), `staggerTime`.

**`parts`**: `{type: "shield"|"weak", arc: [de, até] graus a partir da frente, mult, when, stun, every, bone, retreat}`.
O escudo segura golpes comuns e quebra com golpe pesado (`heavy` em `weapon.json`). **`phases`**: `[{below, armor, tempo,
speed, rest, hide: [ossos], aura, roar, hot, sound, burst, shake}]`, `below` = fração de vida em que a fase começa.
`hot` e `brasa` do inimigo multiplicam o brilho dos materiais `Brasa …` no preparo.

**`weapon.json → moves`** (golpes do herói): `box` (mesmas formas de `hit`), `heavy`, `poise`, `kind` (`sword`, `energy`,
`fire`), `reach` (m de altura), `palette` (de `fire.palettes`), `swing` (evento), `safe` (s em que o especial ainda pode ser
largado com a esquiva), `cast` {until, effects}, `wave` {effect, distance, speed, radius, lift, power, stream} e, no `air`,
`plunge` {hop, hang, loop: [de, até] (trecho do clipe repetido até perto do chão), lead (s antes do chão em que o talho começa, padrão 0), speed, effect, box, burst, poise, knock, hitStop, shake}. `hit`, `box`, `burst`, `swing`, `knock`,
`hitStop`, `shake`, `poise` e `burstAt` aceitam uma lista, um valor por impacto. Especiais: `azul`, `danca`, `solar`; custo e
dano em `PLAYER` (`catalog.js`). `fire.palettes.<nome>`: {colors, light, emissive}; `fire.emissive.focus` e `.charge` somam
brilho com o foco cheio e na carga.

Projétil devolvido com o desvio estoura (`burst` do tiro) em quem ele acerta. `projectiles.ponto` é o ponto de tinta das Reticências (§42).

**`hud.json → game`**: `focusColor`, `bossBarColor`, `bossBarBackground`. **Sons novos** (eventos): `enemyWindup`, `enemySwing`,
`enemyNotice`, `enemyFlee`, `enemySlam`, `noFocus`, `azul`, `danca`, `solar` e `<especial>Hit`, `airImpact`, mais os nomes
usados em `sound`, `voice`, `landSound`, `hitSound` e `deathSound`.

## 36. Efeitos de combate — `presets.json → effects`

Malhas com shader (`src/vfx/combatFx.js`), ao lado das partículas. Um evento pode listar presets e efeitos misturados.
Comuns: `type`, `colors` (4, do mais quente ao mais frio), `glow` (acima de 1 entra no bloom), `opacity`, `cover` (0 soma luz,
1 cobre o fundo), `life` (s), `radius`, `lift`, `heat` {radius, strength} (ar quente que distorce a imagem), `clock`: `"hero"` (o efeito corre no
relógio da heroína e não fica suspenso quando o mundo desacelera, §47; sem o campo, no do mundo).

| `type` | O que é | Campos próprios |
|---|---|---|
| `crescent` | meia-lua que avança | `width`, `angle`, `roll`, `speed`, `body` (corpo da meia-lua atrás do fio), `back` (0,55: fração do raio que o arco recua; perto de 0 o fio fica no alcance do golpe) |
| `wall` | anel de chama que abre | `height`, `inner`, `ease` |
| `blast` | explosão: núcleo branco, anel laranja, fumaça | `rise`, `smoke`, `fit` (fração do raio do golpe) |
| `bolt` | raio entre dois pontos | `width`, `rough`, `rate`, `arch` |
| `aura` | espiral de energia em volta do corpo | `height`, `width`, `turns`, `speed` |
| `tail` | fita atrás de um projétil | `width` |
| `blade` | brilho ao longo da lâmina enquanto a energia junta (`cast.effects`) | `width` |
| `breath` | jato de cartões de chama, que rola pelo chão ao tocá-lo | `card`, `speed`, `spread`, `rate` (até 200), `size`, `rise`, `drag`, `smoke` |
| `light` | clarão (4 luzes reservadas) | `color`, `intensity`, `distance` |
| `aviso`, `onda`, `racha`, `poca`, `queimado`, `luz`, `pincel` | desenhos no chão, moldados ao terreno. `pincel`: círculo pintado de uma vez, molhado no começo e seco no fim. `poca` presa (`hold`) abre em menos de 1 s e fica aberta até ser solta | `detail` (na `onda`, força da linha; no `pincel`, segundos até fechar); `body` (na `poca`, 0,72: quanto o líquido esconde o chão) |

O "depth fade" é pela altura do piso sob o efeito, não por textura de profundidade: evita um passe extra em GPU integrada.
Nada é alocado por quadro: cada tipo tem um conjunto de até 10 malhas, compiladas ao entrar no jogo.

`afterimages` (§20) tem também `perfect` (esquiva perfeita) e `finish` (golpe final). `gap`: m que o corpo precisa andar entre dois fantasmas (padrão 0);
`rise`: s que cada um leva para aparecer, para não cobrir o corpo que acabou de sair dali (padrão 0).

**Conferir sons sem ouvir** (`scripts/audit-sounds.js`, uso no topo do arquivo): renderiza cada receita com o sintetizador do jogo e mede volume
percebido (LUFS, também em caixa pequena sem graves), pico, estalo, duração e pares parecidos. Alvos usados: música de luta −24; sinais de
golpe e cortes de inimigo −28 a −25; impactos pesados −20 a −17, com camada média (500–2500 Hz) para existir em notebook; pico abaixo de −3 dB.

## 37. Desempenho — `map.json → performance`, `far` em `props.json` e `cliffs.json`

```jsonc
// map.json
"performance": { "targetFps": 60,      // 30–240: quadros por segundo que o jogo tenta manter
  "maxPixelRatio": 1.75,               // nitidez máxima (pixels desenhados por pixel da tela)
  "minPixelRatio": 0.7,                // até onde a nitidez pode cair
  "antialias": 4,                      // 0, 2, 4 ou 8 amostras nas bordas (padrão 4); 0 usa só o filtro barato (FXAA)
  "window": 45, "patience": 6 }        // opcionais: quadros por medida; medidas boas antes de tentar mais nitidez
// props.json (por prefab) e cliffs.json
"far": { "distance": 46, "ratio": 0.36 } // opcional: além de `distance` metros usa uma cópia com essa fração dos triângulos
"far": [{ "distance": 46, "ratio": 0.36 }, { "distance": 92, "ratio": 0.11 }] // ou uma lista (até 3), da mais perto à mais longe
```

- A cópia leve é feita ao carregar (`src/world/lod.js`): em folhagem ficam `ratio` das folhas, maiores, para a copa continuar cheia;
  nas outras malhas os triângulos são fundidos. Nenhum arquivo novo é necessário.
- `src/render/governor.js` mede os quadros: lento, primeiro troca as amostras das bordas pelo filtro barato, depois desenha menos pixels;
  no limite, atualiza a sombra a cada dois quadros e afina a grama. Sobrando
  tempo, devolve a nitidez. O jogador desliga isso no menu (Esc → Imagem).
- **Medir numa máquina real**: abra o jogo com `?bench` (`?bench=3` muda os segundos por lugar, `&auto` liga o regulador). Ele percorre
  quatro locais e uma luta e mostra fps, os 5% piores quadros, tempo do jogo, do desenho e da placa. Não altera o progresso salvo.

## 38. Atuação da protagonista — `hero.json → model`

Camada de vida em `src/character/life.js` (respiração, olhar, humor, pés no terreno) e gestos de `anims/gestos.glb`. Tudo opcional.

| Campo | Significado |
|---|---|
| `animations.sources[].rootXZ` | bool, default false: a pelve do clipe também anda para os lados e para a frente. O deslocamento do corpo é do jogo |
| `animations.sources[].posed` | bool, default false: braços já ajustados à roupa; `model.armOut` não se soma |
| `clips.idleVariants` | lista de gestos de parada; nunca o mesmo duas vezes seguidas |
| `clips.stop`, `turnL`, `turnR` | frear da corrida; inverter a direção correndo (mais de 125°) |
| `clips.hurt`, `hurtBack` | golpe que desequilibra, pela frente e pelas costas |
| `clips.death` | morte; a espada volta à bainha antes |
| `clips.knockdown`, `getup` | ser derrubada e se levantar (§47) |
| `clips.<reação>.push` | `{ distance, duration }` (m, s): o deslocamento para o qual o clipe foi feito. O jogo anda exatamente isso, para os pés não escorregarem |
| `clips.<reação>.hold` | bool, default false: segura o último quadro até o jogo soltar |

| `moods.<humor>` | expressões do VRM e o peso de cada uma, 0 a 1 (`happy`, `angry`, `sad`, `relaxed`, `surprised`, `aa`, `ih`, `ou`, `ee`, `oh`, `blink`). Humores: `calm`, `smile`, `awake`, `fight`, `brace`, `strike`, `hurt`, `down`, `out`, `tired`, `weary`; quem escolhe é `duelo.js → expression`. Ausente: rosto neutro |

`feel.json → animation.flinch` `{angle, spring, damping}`: tranco do tronco a cada golpe que não tira o equilíbrio (graus e mola). Ausente: sem tranco.

Vitrine: `?demo` (↑↓ escolhe, Enter repete, ←→ gira, +/- zoom, S lento).

## 39. Nomes e escrita — `design/game/nomes.json`

A camada da história: o jogador deduz um nome por pistas, escolhe entre candidatos e o traça com a espada. Código: `src/game/nomes.js`
(regras puras), `traco.js` (o gesto), `escrita.js` (o modo de escrita), `src/vfx/tintaNoAr.js` (a tinta).

```jsonc
"escrita": { "tamanho": 0.62, "distancia": 1.75, "altura": 1.55,  // m: meia largura do gesto, distância e altura à frente de quem escreve
  "folga": 0.55,                    // 0–1: quanto a mão pode sair do traço antes de borrar
  "mouse": 0.0042, "teclas": 1.7,   // unidades do gesto por pixel; por segundo com WASD/direcional
  "camera": [0.95, 1.75, -2.3],     // direita, cima, frente de quem escreve (m)
  "tinta": { "cor": "#...", "borda": "#...", "guia": "#..." } },
"nomes": [{ "id", "local", "escrita": "<local>/<âncora>", "oQue": "título", "nome": "Amália", "candidatos": ["…"], "pistas": ["…"],
  "gesto": [[x, y], …],             // 3 a 12 pontos entre -1 e 1
  "efeito": { "marca": ["moinho"] },// permanente
  "cena": { "olho": [x, y, z], "alvo": [x, y, z], "tempo": 4.5 }, // opcional: a câmera mostra o que mudou (m do local, s)
  "efeitoTexto", "confirmacao", "chefe": "<âncora>", "tiraFase": 1, // opcionais: o chefe com nome perde fases (e o golpe delas)
  "escolha": true, "opcoes": [{ "id", "texto", "sentido", "marca", "fala", "mundo" }] }], // só o rei: três respostas, todas aceitas
"pistas": { "<id>": { "titulo", "texto", "resumo"?, "regra": { "letras": 6 } } } // letras | comeca | termina | tem | sem
```

O validador exige: ao menos 3 pistas por nome, **cada pista elimina exatamente um candidato errado**, todas juntas deixam só o certo e
cada pista aparece em algum lugar do mundo. Um nome errado seca a lâmina até reler um sinal. `weapon.json → writing` dá a pose.

## 40. História — `interacoes.json`, `missoes.json`, `enigmas.json`

As mesmas **condições** (`quando`) e **efeitos** valem em todos os arquivos, no cenário e na loja (`src/game/historia.js`).

| Condição | Verdadeira quando |
|---|---|
| `marca` / `sem` | todas as marcas dadas / nenhuma delas (texto ou lista) |
| `item` / `semItem` | tem o item (`"agua"` ou `{ "espiga": 4 }`) / não tem |
| `pista` / `semPista`, `nomes` | pista lida / não lida; nomes já escritos ≥ n |
| `noite`, `clima` / `semClima` | bool; `limpo`, `vento` ou `chuva` |
| `chefe` / `chefeVivo` | chefe vencido / ainda vivo |
| `nunca`, `semPego`, `marcaOuItem`, `missao` | âncora nunca usada; item ainda no chão; `[marca, item]`; missão ativa |

| Efeito | Faz |
|---|---|
| `marca`, `item`, `gasta`, `pista`, `recompensa`, `missao` | guarda no save |
| `mikis`, `pocoes`, `folego`, `cura`, `foco` | dá ao jogador (`folego`: aumenta o vigor para sempre) |
| `hora` (0–24), `tempo` (clima) | muda o mundo (§43) |
| `escrever`, `abrir`, `viagem`, `chefe`, `som` | escreve um nome; abre o baú; oferece travessias; chama o chefe; toca um evento de som |
| `porDia` | chave: o resto só vale uma vez por dia do jogo |

- `interacoes.json`: `itens` (nome e uso), `interacoes["<local>/<âncora>"].casos` (o primeiro caso cujo `quando` vale responde; o último não
  tem condição), `baus`, `chefes`, `trocas` (opções extras na conversa; os donos de nomes miúdos ganham as deles do §48), `travessias` (portos do barqueiro). Todo ponto `interact`, `item` ou `door` precisa estar aqui.
- `missoes.json`: `missoes[] { id, nome, de, local, depois, titulo, inicio, passos: [{ texto, conta: [pistas] | quando, local? }], fim, efeitos }`,
  `prologo`, `falas[] { npc, quando, texto, pista? }` (as que valem substituem a fala de costume; ver abaixo), `moradas[] { npc, quando, local?, posicao?, rotacao?, nome? }` (personagens que mudam de lugar ou de nome).
- `enigmas.json`: por local, `ordem` fixa dos mecanismos, `pista`, `certo[]`, `errado`, `resolvido`, `efeitos` e, opcional, `pistaQuando` +
  `pistaOculta`. O desenho da pista é uma peça do cenário com `acao.enigma`; tocar nela também recomeça o enigma.

**Rodízio de falas.** Na conversa sai, nesta ordem: a fala com `pista` ainda não lida; a primeira que a jogadora ainda não ouviu (escreva da mais particular para a mais geral; sem
`quando`, por último); depois, uma de cada vez, em roda. O que o dono diz do nome miúdo devolvido (§48) entra antes da fala sem condição. O save guarda o que já foi ouvido, e quem já
conversou e tem fala nova mostra `“` sobre a cabeça. Ao mudar um texto ele volta a contar como novo. Cada capítulo (`moinho`, `ponte`, `farol`, `mina`, `astronomo`, `selo`, `fim-*`)
precisa dar fala nova a duas pessoas ou mais, uma delas na vila (o teste confere; no `selo`, só no castelo).

## 41. Cenário que a história move — `design/world/cenario.json`

`pecas[]`, cada uma um nó de `modelo` (padrão do arquivo, gerado por `design/blender/tinta.py`) ou de uma estrutura já no mundo (`estrutura` + `no`,
separado por `design/blender/separar.py`). `COL_<nó>` vira colisão que liga e desliga.

| Campo | Significado |
|---|---|
| `local`, `posicao` [x, z], `y`, `rotacao`, `inclinacao`, `escala`, `ancora` | lugar em m e graus do local; sem `y` assenta no chão; `ancora` copia a posição de uma âncora |
| `quando` | a peça só existe quando vale; aparece crescendo (nó de estrutura: sobe 5 m) |
| `limpar`, `centro` | raio sem vegetação (m) |
| `copias` | `{ pontos: [[x, z, giro, escala]] }` ou `{ linhas, passo, escala: [min, max] }` |
| `abre` | `{ giro, quando }`: gira na própria origem e deixa de bloquear |
| `gira` | `{ eixo, velocidade (graus/s), quando }` |
| `letreiro` / `desenho` | `{ y, z, largura, altura, cor, texto, icones, passos, textos: [{ quando, texto, icones }] }`; `{moinho}` vira o nome escrito. `verso`: z de uma segunda cópia virada para trás (pano) |
| `luz`, `vfx` | `{ y, cor, intensidade, distancia, quando }`; `{ preset, y, rate, quando }` |
| `facho`, `corrente` | luz giratória do farol `{ cor, alcance, fim, forca, baixa, velocidade (graus/s), clarao (m: brilho da lâmpada quando a luz aponta para quem olha), quando }`; coluna de ar que levanta o planador `{ altura, raio, forca (m/s) }` |
| `acao` | ponto de interação `{ id, texto, raio, frente, quando, pista | escrever | enigma | efeitos, depois, cena }` |

Ícones: `sol`, `solSobe`, `solDesce`, `mareCheia`, `mareBaixa`, `gota`, `gancho`, `flor`, `fonte`, `caminhoDoSol`.

## 42. Recompensas — `design/game/recompensas.json`

`golpes`, `laminas` e `planador`: `{ nome, descricao, cor?, … }`; `cor` é a do cartão de recompensa e, no planador, a do pano. Golpes ganhos valem sempre; lâmina e planador são escolhidos no caderno (J).

| Campo | Significado |
|---|---|
| `laminas.<id>.paleta` | `{ colors: [4 cores], light }`, como em `weapon.json → fire.palettes` |
| `planador.<id>.queda`, `cansaco` | multiplicadores (padrão 1) da velocidade de queda e do vigor gasto |
| `planador.<id>.impulso` | m/s para cima, uma vez por voo, ao apertar atacar no ar (padrão 0) |
| `planador.<id>.cor` | cor do pano |
| `loja[]` | `{ id, preco, em: [npc], quando? }` |

Quatro golpes existem no código: `onda` sai do golpe `move`, `impacto` soma-se à queda, `marca` fica no chão e estoura depois de `delay` segundos
(`Game.novos`); `pontos` sai do contra-ataque de uma esquiva perfeita (`Game.reticencias`). `power` multiplica o dano do golpe de origem.

`pontos`: `count`, `after` e `every` (s até o primeiro e entre eles), `speed` (m/s), `turn` (rapidez da curva até o alvo; ver `homeIn` em `src/combat/steer.js`), `life` (s), `poise`, `burst`.

## 43. Tempo: dia, noite e clima — `design/world/tempo.json`

Lido por `src/world/tempo.js`. Sem o arquivo, a luz é a de `map.json`, parada. As condições `noite` e `clima` (§40) vêm daqui.

| Campo | Significado |
|---|---|
| `inicio` | hora de um jogo novo (padrão 9) |
| `duracao.dia`, `duracao.noite` | segundos reais de cada parte |
| `amanhecer`, `anoitecer` | horas em que `noite` termina e começa |
| `arco.sol`, `arco.lua` | altura máxima no céu, em graus |
| `avanco` | segundos da passagem rápida quando alguém espera a hora mudar (padrão 2,5) |
| `paleta[]` | da hora 0 à 24: `zenite`, `horizonte`, `chao` (céu), `luz` e `forca` (sol ou lua), `ceu`, `solo` e `ambiente` (luz de preenchimento), `nevoa`, `nuvem`, `exposicao`, `relva` (multiplica a água, que não recebe luz da cena; a grama usa as luzes de verdade) |
| `lua` | `cor`, `tamanho`, `brilho`, `estrelas` (0 a 1) |
| `climas.{limpo,vento,chuva}` | `nome`, `peso` (sorteio), `dura` `[mín, máx]` s, `nuvens`, `nevoa` e `luz` (multiplicadores), `vento`, `rajada`, `chuva` 0 a 1, `cinza` e `misturaCinza` |
| `chuva` | `gotas`, `raio` e `altura` (m) da caixa em volta da câmera, `queda` m/s, `comprimento` m, `cor`, `opacidade`, `volume` |
| `finais.<nome do rei>` | `hora` e `clima` que o final escolhe; `local`, `raio` e `horaLocal`: lugar que fica preso naquela hora |

O sol e a lua usam a mesma luz; ela troca de lado às 5,7 h e às 18,7 h, quando `forca` está perto de zero. Hora, dia, clima e final ficam no save.
Nas capturas (`?autotest`), o relógio fica parado às 10 h com céu limpo; `&hora=22&clima=chuva` muda.

## 44. Dicas em etapas e trava de mira — `design/ui/dicas.json`, `feel.json → camera.lock`

`dicas.json`: `tempo` (s que uma dica espera, padrão 12), `vezes` (quantas vezes volta se for ignorada, padrão 3) e `etapas[]`, em ordem de prioridade (`ferida`, `inimigo`, `foco`, `postura` e `caindo` passam na frente das outras):

| Campo | Significado |
|---|---|
| `id`, `texto` | identificação no save e o que se lê |
| `teclas` | ações de `src/core/input.js`, ou `look` (câmera). Mostra a tecla que o jogador configurou ou, se ele usa controle, o botão do controle |
| `quando` | `sempre`, `andando`, `perto` (de algo que se usa), `ferida`, `inimigo`, `foco`, `missao`, `caindo`, `postura` (inimigo que pode ser aberto, na luta), `espreita` (inimigo por perto que ainda não a viu) |
| `feito` | ação que encerra a dica para sempre: `andou`, `olhou`, `correu`, `pulou`, `interagiu`, `bebeu`, `atacou`, `travou`, `defendeu`, `desviou`, `carregou`, `especial`, `caderno`, `mapa`, `planou`, `esquivou` (esquiva perfeita), `arrematou`, `surpreendeu` |

A opção "Dicas de controle" (§51) cala todas.

`camera.lock`: `range` (m para travar, padrão 26), `loseRange` (m para soltar, 38), `blind` (s atrás de uma parede até soltar, 1,4), `rate` (giro da
câmera, 6), `pitch` (graus, 12), `angle` (graus que a câmera sai da linha heroína-inimigo quando eles estão perto, 0), `flick` (px de mouse para trocar de alvo, 130), `marker` (cor da mira).

## 45. Tamanho da pasta final

- Música em `.ogg` (Vorbis, qualidade 5): o laço fecha sem falha, porque o Vorbis guarda o número exato de amostras. Não use MP3 em laço.
- Texturas do `iara.vrm` em WebP (`EXT_texture_webp`): qualidade 94 nas cores, sem perda nos mapas de relevo.
- As malhas `.glb` continuam sem compressão em `design/assets`. O `npm run build` as compacta (`scripts/compactar-glb.mjs`, plugin do Vite,
  `EXT_meshopt_compression`) e `src/design/assets.js → soltar` devolve normais e cores a `float`. Desvio máximo medido: 0,5 mm e 0,06°.

## 46. Esgrima e inércia — `weapon.json → stance`, `hero.json → animations.inertia`

A espada fica presa ao punho direito (`weapon.hold`), sem giro nem deslize. Os clipes vêm de `design/blender/esgrima.py`
(coreografia: cada corte é um plano, com o fio à frente) e `corpo.py` (otimizador que respeita os limites de punho, cotovelo e
ombro). O gerador grava `assets/anims/espada.glb` e só os campos de tempo de `weapon.json` (`TEMPOS`); dano, cores e efeitos não são tocados.

| Campo | Significado |
|---|---|
| `weapon.stance.source` | índice em `hero.animations.sources` |
| `weapon.stance.guard` | clipe em laço da guarda parada, no lugar do `idle` enquanto a espada está na mão |
| `weapon.stance.carry` | clipe só do braço direito, sobre a locomoção; toca pela fase da passada |
| `weapon.stance.phase` | deslocamento da fase do `carry`, 0 a 1 (padrão 0) |
| `hero.animations.inertia` | s para absorver a troca de pose. O clipe novo entra no primeiro quadro e a diferença (com a velocidade) some como mola amortecida. Chaves, da mais específica para a mais geral: `"de>para"`, `"para"`, `"de>"`, `default` (0,2). Estados: `move:<golpe>` (ou só `move:`), `demo:`, reações, `armed`, `ground`, `air`, `dash`, `stop`, `turnL`, `turnR`, `swim`, `climb`, `mantle`, `slide`, `glide`, `helm` |

### Pés e pousos — `feel.json → animation`, `hero.json → clips`

| Campo | Significado |
|---|---|
| `animation.footLock` | m que um pé apoiado aguenta parado enquanto a pose escorrega (padrão 0,12). Passou disso, ele dá um passo curto (erguido, 0,15 s) e trava onde pousa. A altura da pose é lida no plano dos pés dela; degrau e ladeira entram depois (§49), então vale igual em escada e encosta |
| `animation.footBrush` | m/s: pé apoiado cuja pose foge mais rápido que isto dá o passo curto na hora, sem esticar a perna (golpes, esquiva); na meia-volta, sola que roça o chão assim não trava, é erguida (padrão 4) |
| `animation.startPhase` | 0..1, fase do ciclo de andar/correr em que toda largada começa (padrão 0), para sair sempre com o pé que a parada deixa livre |
| `animation.weightShift` | m que o quadril vai para cima de uma perna e depois da outra com ela parada; os pés não saem do lugar (padrão 0) |
| `clips.plummet` | laço da queda longa: entra quando a velocidade de queda passa de 11 m/s |
| `clips.landHard` | pouso forte (queda longa); some no primeiro terço se a personagem já estiver correndo |

### Inimigos, chefes e NPCs — `enemies.json → look`, `enemies.<id>.animations`

As animações dos `.glb` de `enemies/` e `npcs/` são refeitas por `design/blender/clipes.py`, que troca só os clipes: malha, material e
esqueleto ficam iguais. A troca de clipe também é por inércia.

| Campo | Significado |
|---|---|
| `look.inertia` | multiplica o tempo de mistura de cada troca de clipe (padrão 1,9). Vale para giro, posição e escala dos ossos: quadril e joelhos mudam juntos, e o pé não sai do chão |
| `look.flash` | clarão de quem é atingido: `color`, `core` e `edge` (0 a 1: quanto cobre o meio e a borda do corpo; padrão 0,35 e 0,8), `gain` (1 a 4: brilho; acima de 1 a borda estoura no bloom). A borda mais forte mantém a forma legível |
| `look.jolt` | tremor do peito a cada golpe recebido, mesmo no meio de um ataque ou em corpo pesado: `light`/`heavy` graus, `fade` 1/s, `shake` rad/s. Ausente: sem tremor |
| `animations.rest` | parado sem inimigo à vista (os dragões deitam). Ausente: `idle` |
| `ai.rise` | s para deitar ou levantar do `rest`, quando ele é deitado; quem acorda só ataca depois disso. Ausente: troca comum |
| `ai.still` | multiplica o tempo parado entre dois passeios (padrão 1) |
| `animations.hitBack`, `hitLeft`, `hitRight` | reação conforme o lado de onde vem o golpe. Ausente: `hit` |
| `animations.deathBack` | morte por golpe nas costas. Ausente: `death` |
| `ai.chest` | osso que treme (padrão `Peito`) |

## 47. Duelo — `feel.json → combat`, `enemies.json`, `weapon.json`, `map.json → post.slow`

Regras puras em `src/combat/duel.js` e `src/combat/senses.js`; no mundo, `src/game/duelo.js`. Força e recompensa ficam em `catalog.js → PLAYER`
(`moveDamage.arremate`, `finishShare`, `deflectPoise`, `brokenGuard`, `focus.dodge`, `focus.finish`). Tudo opcional: o padrão é o valor entre parênteses.

**Dois relógios.** A esquiva perfeita e o golpe final desaceleram o mundo; na esquiva, a heroína continua no tempo normal. Em `main.js`, `wdt` são os
segundos do mundo e `hdt` os dela. A imagem acompanha com `map.json → post.slow` `{saturation, contrast, vignette, tint}` (os mesmos campos do §4, misturados
conforme a força do momento) e o som com `sounds.json → slow` `{music, ambience}` (Hz do filtro que abafa música e ambiente).

**`combat.dodge`** — esquivar no último instante

| Campo | Significado |
|---|---|
| `window` (0,28) | s antes do impacto em que a esquiva conta como perfeita. Vale para golpe, projétil e explosão anunciada |
| `slow` (0,22), `time` (0,95), `out` (0,5) | velocidade do mundo, s que dura, s para voltar |
| `safe` (0,35), `every` (0,7) | s sem poder ser atingida; s mínimos entre duas |
| `counter` (1,8), `power` (1,5) | s em que o próximo golpe é um contra-ataque e quanto o dano dele multiplica |

**`combat.fall`** — ser derrubada: `down` (0,86, s até o chão), `lie` (0,5, s deitada), `rush` (1,7, velocidade de levantar com pulo ou esquiva), `up` (0,75, fração
do clipe `getup` até responder), `safe` (0,45, s protegida depois). Caem os golpes com `launch` (§35) que pegam a heroína sem guarda; com a guarda erguida, a
guarda quebra; o desvio na hora certa anula os dois.

**`combat.finish`** — golpe final no inimigo aberto: `range` (3,4, m do corpo dele), `past` (2,2, m além dele onde ela para), `slow` (0,16), `time` (0,4), `out` (0,4) e
as duas câmeras, em metros:

| Câmera | Campos |
|---|---|
| `rush` | de lado, enquanto ela atravessa: `along`, `side` (distância mínima), `height`, `aim`, `fov`, `body` (quanto um corpo grande afasta a câmera), `room` (ar nas duas pontas do trajeto) e `far` (até onde a câmera se afasta para o trajeto caber) |
| `pose` | à frente dela, o inimigo atrás do ombro: os mesmos, mais `lead` (m do ponto olhado) e `hand` (-1 = à esquerda dela, onde a lâmina não passa diante do rosto; 1 = à direita) |

No fim, a câmera do jogador continua de onde a `pose` estava, com o inimigo ainda à vista. Sem espaço livre atrás do inimigo, ela para na frente dele e só há a câmera `rush`.

**`combat.end`** — o último inimigo de uma luta, ou um chefe, cai devagar: `slow` (0,2), `time` (0,22), `bossTime` (0,75), `out` (0,55).

**`combat.noise`** — m em que ela é ouvida: `still` (0), `walk` (1,6), `run` (7), `sprint` (11), `attack` (13), `swim` (3), `land` (9), `dash` (8).

**Equilíbrio e abertura.** Inimigo com `ai.breakTime` mostra uma segunda barra; quando ela acaba, fica aberto por esse tempo, recebe `look.exposed` (1,25) vezes o dano e
pode levar o golpe final com o botão de ataque. O golpe final tira o maior entre o dano do golpe e uma parte da vida (`finishShare`: comum, chefe).

**Sentidos** — `look.senses` (padrão de todos) e `ai.senses` (de um inimigo)

| Campo | Significado |
|---|---|
| `cone` (150) | graus que ele enxerga, com linha livre até a heroína |
| `near` (2,2), `quick` (0,18), `slow` (1,3) | até `near` m ele tem certeza em `quick` s; na distância máxima de visão, em `slow` s |
| `hear` (1) | multiplica `combat.noise`. O som sozinho nunca dá certeza: ele se vira e procura |
| `doubt` (0,35), `decay` (0,3), `wary` (6) | nível em que desconfia ("?"), quanto esquece por segundo, s desconfiado depois do último sinal |

`look.surprise` `{damage: 2, poise: 2}`: quanto vale o primeiro golpe em quem ainda não a viu. Quem percebe avisa os parentes (`ai.kin`) por perto ("!").

**Eventos de VFX**: `enemyDanger` (estrela vermelha), `perfectDodge`, `counter`, `guardBreak`, `postureBreak`, `surprise`, `finisher`, `inkBirth`. **Sons**: `enemyDoubt`,
`enemyDanger`, `perfectDodge`, `counter`, `guardBreak`, `postureBreak`, `finisher`, `finisherCut`, `finisherHit`, `playerThrown`, `playerLands`, `playerUp`, `surprise`.
**`hud.json → game`**: `poiseColor`, `doubtColor`, `alertColor` e, para a palavra ao lado da heroína, `dodgeColor`, `counterColor`, `surpriseColor`, `badColor`.

## 48. Nomes miúdos e borrados — `design/game/borrados.json`

A tinta que fugiu também levou nomes pequenos (um vaga-lume, uma marreta, uma cantiga) e os colou em bichos. Cada **borrado** é um inimigo comum coberto de tinta
que espera numa poça; vencido, o nome volta e pode ser devolvido ao dono. Regras em `src/game/historia.js` (estados e conversas), `src/combat/tinta.js` (a tinta e
os poderes) e `src/game/enemies.js` (poças). Sem o arquivo, nada disso existe.

| Campo | Significado |
|---|---|
| `acorda` (10), `mostra` (85) | m da heroína em que ele se levanta e em que a poça aparece. Longe e sem luta, ele volta para a poça |
| `poca` | `{ efeito, raio, gotas }`: efeito `poca` do §36 e o preset das gotas que sobem |
| `aviso` | efeito das marcas no chão dos poderes, no lugar do aviso comum |
| `corpo` | multiplicadores do inimigo: `scale`, `hp`, `damage`, `poise`, `mikis`, e `breakTime` (s aberto, §47). Cada borrado pode ter o seu `corpo` |
| `visual` | `ink`, `inkEdge` (tinta e a borda acesa dela), `inkCover` (0–1 do corpo coberto), e `rim`, `rimStrength`, `hot` do `look` (§35). Os materiais `Brasa …` ficam acesos por baixo da tinta |
| `respingo` | manchas que abrem sob os pés: `cada` [mín, máx] s, `quantos`, `passo` (s entre elas), `atraso` (s de aviso), `raio`, `dano` (× o do inimigo), `postura`, `estouro`, `som`, `zona` (a poça que fica, como `zone` do §35) |
| `eco` | repete o golpe que acabou, no mesmo lugar: `atraso` (s), `dano` (×), `corte` (efeito), `estouro`, `som` |
| `mergulho` | depois de `golpes` levados afunda (`desce` s), fica intocável (`some` s) e sobe (`sobe` s) `atras` m atrás dela; arqueiro sobe na distância dele. `espera`: s até poder de novo |
| `borrados[]` | `{ id, tipo, local, posicao [x, z do mundo], poderes[], respingos?, corpo?, nome, quem, dono, rumor, pergunta { rotulo, texto }, devolve { texto, efeitos }, depois }` |
| `premios.<n>` | `{ texto, efeitos }` ao devolver o n-ésimo nome |

Posições: a menos de 130 m do `local`, a mais de 40 m uma da outra, em chão plano e livre (raio de 5 m; 9 m para dragão).

**Marcas** que o jogo grava (valem em `quando`, §40): `ouvido-<id>` (o dono contou), `viu-<id>` (viu a poça), `nome-<id>` (venceu), `entregue-<id>` (devolveu). Vencer antes
de perguntar também vale: o dono recebe o nome do mesmo jeito. Depois da entrega, `depois` entra no rodízio de falas do dono (§40).

**Na tela**: `hud.json → game.inkColor` pinta a barra e as gotas do mapa. O nome na barra começa ilegível e clareia conforme a vida cai. A gota aparece no mapa depois de
ouvir falar ou de ver a poça (no minimapa, só por perto), e o Caderno (J) lista os nomes miúdos.

**Ameaça fora da tela**: um arco (`hud.json → game.threatColor`) em volta do centro aponta para o inimigo que prepara um golpe fora da vista (até 13 m; 34 m se for tiro).

**Eventos de VFX**: `respingoAbre`, `nomeVolta`, `nomeEntregue`, `pontoEstoura`. **Sons**: `tintaMurmura`, `tintaAcorda`, `tintaMergulha`, `tintaChama`, `respingoAbre`, `ecoDeTinta`,
`nomeVolta`, `nomeEntregue`, `ponto`.

## 49. Apoio no chão: pés e encostas — `enemies.json → enemies.<id>.stand`

Ninguém fica de pé no ar. **A protagonista** (`src/character/sole.js`): cada pé vai à altura do chão embaixo dele e deita na inclinação; diferença maior que a de uma
rampa é quina de degrau, e a sola fica no lado mais alto; o quadril desce só o que o pé que carrega o peso precisa. **Inimigos e NPCs** (`src/character/footing.js`): quem
tem duas pernas (ossos `Coxa/Joelho/Pé ±1` ou `Perna/Canela/Sola ±1`) dobra o joelho até o chão e continua ereto; quem não tem (lobo, gosma, dragão) inclina o corpo com a
encosta. Caído ou morto, todo corpo deita na encosta. No ar, nada disso vale.

| Campo | Significado |
|---|---|
| `stand.lean` | 0–1: quanto da encosta o corpo acompanha, ou `[ao longo, de lado]`. Sem pernas o padrão é 1; com pernas, 0 |
| `stand.half` | `[à frente, ao lado]` m: metade da distância entre os pontos onde o corpo toca o chão (padrão 0,9 e 0,7 do `radius`). Corpo comprido precisa de valor maior |

Desligar os pés da protagonista: `feel.json → animation.footIk: false`.

## 50. Cenas — `design/game/cenas.json`

Cenas curtas feitas com o próprio mundo: câmera, legenda, placa de nome, gestos, sons, efeitos e hora do dia (`src/game/cena.js`; tempo em `roteiro.js`, faixas e texto em
`src/ui/cine.js`). Enquanto uma toca, ninguém ataca nem é ferido, e vento, água e pessoas continuam. **Só apresentação**: toda cena pode ser pulada, então nada da história depende dela.
Tocar em interagir ou pular passa ao plano seguinte; segurar 0,7 s pula tudo.

| Cena | Quando toca |
|---|---|
| `titulo` | atrás da tela inicial, com `nu` e `laco` (§51). O assunto de cada plano fica à direita: o menu ocupa a esquerda |
| `abertura` | no primeiro começo (marca `prologo` ao terminar ou ser pulada). Sem ela, o painel `missoes.prologo` |
| `chefes.<id>` | na primeira vez em que o chefe vê a heroína (marca `cena-<id>`) |
| `final` | depois de escrever o nome do rei; os planos com `quando` escolhem o final |

**Cena**: `{ hora?, clima?, musica?, volta?, folga?, nu?, laco?, planos: [] }`. `musica`: laço de `sounds.json → music` enquanto ela dura. `hora` e `clima` só valem durante a cena. `volta` (0,9 s): a câmera desliza de volta para ela; 0 corta (e acima de
40 m sempre corta, com um piscar preto). `folga` (0,8 s): respiro antes de os inimigos agirem. `nu`: sem faixas e sem pular (tela inicial). `laco`: recomeça no fim.

**Plano**

| Campo | Significado |
|---|---|
| `tempo` | s |
| `em` | de onde os metros são contados: id do local (sobre o piso dele), `heroina`, `chefe` (x à esquerda do corpo, z à frente) ou `duelo` (do chefe, com z apontando para ela). Sem `em`: metros do mapa sobre o chão |
| `olho`, `alvo` | `[x, y, z]`, ou dois pontos por onde a câmera viaja durante o plano. `alvo` também aceita `"heroina"`, `"chefe"` e `"chefe:<osso>"`, com `alto` (m a mais) |
| `lente` | graus na vertical (42), ou `[começo, fim]` |
| `suave` | acelera e freia o movimento; sem ele, constante |
| `passagem` | s deslizando do plano anterior; sem ela, corte |
| `texto`, `quem` | legenda e quem fala. `{moinho}` vira o nome escrito. Precisa caber em 17 letras por segundo (o validador confere) |
| `segue` | mantém a legenda e a placa do plano anterior |
| `entra`, `sai` | s saindo do preto e indo para o preto |
| `mao` | 0,35: respiro da mão que segura a câmera |
| `sombra` | m em volta do alvo que fazem sombra (padrão pela distância, de 20 a 90) |
| `livre` | tira a câmera de dentro de paredes |
| `quando` | condição do §40: o plano só existe quando vale |
| `acoes` | em ordem de `t` (s no plano) |

**Ação**: `som` (evento) e `volume`; `efeito` (evento de VFX), `onde`, `escala`, `raio`; `tremor`; `hora`, `clima`; `texto`, `quem`; `nome` (texto, `{moinho}` ou `true` = nome do chefe),
`titulo` e `centro` (placa no meio, para títulos); `creditos` (s que `hud.json → creditos` leva para subir); `chefe` (`"surge"`, um papel de `animations` ou `"move:<golpe>"`) e `dura`;
`npc` (`<local>/<id>`), `gesto` (`talk`) e `dura` (3 s); `leva` `{ em, ponto: [x, z] ou [x, y, z] dentro de construção, rotacao }`; `heroina` (`"saque"` ou um papel de clipe).

`interacoes.json → chefes.<id>.nome`: como o chefe se chama antes de o nome verdadeiro ser escrito (barra de vida e placa).
`hud.json → cine { barra, altura (fração da tela), quem, texto }` pinta as faixas e a legenda; `creditos[] { titulo?, linhas[] }`.

## 51. Título, opções, controle e nomes na tela — `hud.json → titulo, carga`, `cenas.json → titulo`, `feel.json → rumble`

A página já abre com o nome do jogo e uma barra de carregar, antes de qualquer código: estão no `index.html`, e o `vite.config.js` põe neles `titulo.nome` e `titulo.sub`.
Com tudo carregado, a cena `titulo` (§50) roda atrás do menu. Código: `src/ui/menu.js` (título, pausa, opções, perguntas, créditos), `letreiro.js` (a tinta que foge das
letras), `foco.js` (para onde vai o foco), `src/core/ajustes.js` (o que se pode escolher). Cores: `hud.menu` e `theme.css`.

| Campo | Significado |
|---|---|
| `hud.titulo.nome`, `.sub` | nome do jogo (também o da aba do navegador) e a linha debaixo dele |
| `hud.titulo.gotas` (40), `.altura` (0,9), `.tempo` ([2,2, 4,4]) | gotas ao mesmo tempo (0 desliga), até onde sobem, em alturas das letras, e s que cada uma dura |
| `hud.carga.frases[]` | uma, sorteada, aparece enquanto o jogo carrega. Até 110 letras |
| `feel.rumble.<quando>` | `[forte, fraco, s]`: motor grave e motor agudo (0 a 1) e duração. `hit`, `heavy` (golpe que segura a imagem mais de 0,085 s), `finish`, `deflect`, `dodge` (esquiva perfeita), `block`, `hurt`, `death`, `land`. Sem o campo, não treme |

**Navegação.** Setas, WASD, Tab, cruz ou analógico movem o foco; Enter, espaço, F ou A confirmam; Esc, Backspace ou B voltam; Q e E, Page Up e Down, LB e RB trocam de aba
(`input.nav()`). O mouse acende o mesmo foco. Os nomes dos botões seguem o controle em uso (Xbox, PlayStation, Nintendo). Com o controle, o jogo não captura o mouse
(`input.live`). Na pausa e no mapa o mundo espera.

**Opções**, em `localStorage → gn.settings.v1`. Valor ausente ou inválido volta ao padrão:

| Aba | Campos |
|---|---|
| Jogo | `difficulty` (`historia`, `equilibrado`, `desafio`), `textScale` (0,9 a 1,5), `instantText`, `tips` |
| Câmera | `sensitivity` (0,2 a 3), `padSensitivity` (0,3 a 2,5), `invertY`, `shake` (0 a 1) |
| Imagem | `brightness` (0,7 a 1,5), `autoResolution`, `calm` (menos clarões), `showFps` |
| Som | `master`, `music`, `effects`, `ambience` (0 a 1) |
| Controles | `vibration`; as teclas ficam em `gn.bindings.v2` |

A dificuldade não muda a vida nem os golpes dos inimigos, só o preço do erro (`catalog.js → DIFFICULTY`): `hurt` (dano que ela leva), `window` (quanto a esquiva perfeita e
o aparar ficam abertos), `turns` (inimigos a mais ou a menos atacando juntos) e `regen` (vida que volta sozinha).
Texto que muda de tamanho usa `calc(<px> * var(--txt, 1))` no CSS.

**Onde a viagem continua.** `gn.game.v1 → lugar { x, y, z, yaw }` guarda o último lugar seguro (no chão, sem luta, sem cena), a cada 10 s, na pausa e ao sair da página. Quem morre
continua voltando ao ponto de teleporte. "Novo jogo" não apaga nada: `gn.game.v1` e `gn.world.v1` vão para as mesmas chaves com `.antes`, e "Trazer a viagem anterior" troca as duas.

**Nomes sobre as cabeças** (`src/ui/rotulos.js`): inteiros até 10 m, somem até 24 m, não atravessam parede, e o mais perto fica com o espaço. Os sinais de missão e as falas aparecem sempre.

## 52. Traço de tinta e sombra dos corpos — `look.line` em `enemies.json` e `npcs.json`, `hero.json → model.line`

Cada corpo ganha uma **casca**: uma malha só, feita ao carregar a partir das malhas do modelo (`src/render/contorno.js`), com os vértices soldados, normais lisas e uma
fração dos triângulos. Ela desenha o traço em volta do corpo, faz a sombra no lugar dele e serve de rastro na esquiva da heroína. Nenhum arquivo novo é necessário.

```jsonc
"line": { "color": "#1b1326",   // tinta do traço
  "tint": 0.55, "shade": 0.22,  // 0–1: quanto da cor do próprio corpo entra no traço, e quão escura ela entra (0–1)
  "width": 1.6,                 // espessura em pixels numa tela de 1080 linhas (0–6)
  "min": 0.0015, "max": 0.03,   // m: de perto nunca mais fino, de longe nunca mais grosso (de longe o traço some aos poucos)
  "back": 0.012,                // m: quanto o traço fica atrás do corpo, para não furar a roupa
  "ratio": 0.35, "error": 0.004 } // fração dos triângulos e quanto a casca pode se afastar da forma (m, num corpo de 1,7 m; em corpos maiores cresce junto)
```

- Sem o campo não há traço, e o corpo volta a fazer a própria sombra. `enemies.<id>.look.line` muda só os números de um inimigo, e `false` tira o dele.
- Na heroína a cor e a proporção da espessura vêm de cada material do VRM (MToon); `tint` e `shade` não valem, e `width`, `min` e `max` são os do material mais grosso. O rosto
  mantém o traço do VRM, que acompanha as expressões. Onde a textura recorta o tecido (`alphaTest`), a casca é recortada junto.
- O traço escurece à noite com a luz da hora. Num inimigo que se desfaz, somem juntos o corpo, o traço e a sombra.
