# design/SCHEMA.md — Contrato Programador ⇄ Designer

Mantido pelo **programador** (Claude). O **designer** (Codex) preenche os arquivos abaixo.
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
| `design/ui/hud.json` | Estilo do HUD |

---

## 1. Material

Usado em `materials.json` (objeto `{ "nome": Material }`) e em `hero.json.materials`.

| Campo | Tipo | Default | Significado |
|---|---|---|---|
| `color` | cor | obrigatório | Cor base |
| `type` | `"toon" \| "standard" \| "unlit"` | `"toon"` | `toon` = cel-shading; `unlit` = sem luz (olhos, brilhos) |
| `shadeSteps` | int 2–5 | `3` | Nº de faixas de sombra (toon) |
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
    "maxSlope": 0.4, "radius": 45   // só desenhada até esse raio do jogador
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
    "autoRecenter": 0.0           // 0 = desligado; >0 recentra atrás do jogador ao andar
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
    "birds": { "sound": "nomeDoSom", "interval": [3, 9], "volume": 0.3 }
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
  "hint": { "background": "#...", "opacity": 0.35, "accent": "#..." },   // caixa de dicas (canto)
  "overlay": { "background": "#...", "opacity": 0.35 }                 // tela "Clique para jogar"
}
```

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
    "outline": { "color": "#...", "width": 0.004 },   // (opcional) contorno extra; VRM/MToon já tem o seu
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
