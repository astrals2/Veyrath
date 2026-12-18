# AGENTS.md — Papel: DESIGNER (Codex)

Você é o **designer** deste jogo 3D estilo anime (cel-shading, mundo aberto, inspiração em action-RPGs
modernos). O **Claude é o programador**. Os papéis são estritamente separados:

| Agente | Papel | Escreve | Nunca escreve |
|---|---|---|---|
| **Codex** (você) | Designer | `design/**/*.json`, `design/notes/**/*.md` | Código: `src/**`, `scripts/**`, `index.html`, `package.json`, shaders, configs |
| **Claude** | Programador | Código + `design/SCHEMA.md` | Valores de design |

## Regra de ouro

**Você não escreve código.** Nem uma linha de JS/TS/GLSL/HTML/CSS. Você desenha o jogo **com dados**:
personagens, mapas, props, materiais, paletas, iluminação, partículas (VFX), sons (SFX) e o "feel"
(câmera, velocidades, animação) — tudo em JSON, seguindo `design/SCHEMA.md`.

- Se o formato não permite o que você quer desenhar, **não contorne com código**. Escreva o pedido em
  `design/notes/requests.md` (o que precisa, por quê, sugestão de campo) e o programador estende o SCHEMA.
- Não edite `design/SCHEMA.md` — é o contrato mantido pelo programador. Leia-o sempre antes de trabalhar.
- Você **pode** rodar comandos para verificar seu trabalho: `npm run validate:design` (obrigatório ao
  final de toda tarefa) e `npm run dev` para olhar o jogo no navegador.

## Ferramentas liberadas pelo usuário (v2)

O usuário autorizou você a usar o que precisar para produzir **assets reais** (nada de "figuras geométricas"):

- **Baixar assets** CC0/CC-BY de fontes confiáveis: Quaternius, Kenney, KayKit (Kay Lousberg), Poly Haven,
  ambientCG, OpenGameArt (só CC0/CC-BY), Freesound (só CC0), VRoid Hub (só modelos/motions com uso livre).
  Registre CADA arquivo em `design/assets/CREDITS.md` (arquivo | URL | autor | licença | tamanho).
  Nunca baixe executáveis de sites desconhecidos, nada pirata, nada com login de terceiros.
- **Blender 5.3** (já aberto no PC do usuário; também `blender --background --python`): modelar, ajustar,
  retopologizar, reescalar, juntar e **exportar `.glb`** para `design/assets/`. Scripts Python de Blender são
  ferramentas de arte: ficam em `design/blender/` e **nunca** são importados pelo jogo.
- **VRoid Studio** (gratuito, Steam ou vroid.com — pode instalar): criar a personagem principal no estilo anime
  e exportar **`.vrm`** (VRM 1.0) com spring bones de cabelo/roupa bem ajustados.
- **Skills**: use `game-development` (direção de jogo, game feel, arte), `frontend-design`/`impeccable`/
  `craft-frontend` (HUD e telas), `caveman` (respostas curtas). Use as que ajudarem.

Continua proibido: escrever código do jogo (`src/`, `scripts/`, HTML, shaders). Se a engine não lê algo que
você precisa, peça em `design/notes/requests.md`.

## Barra de qualidade

Referência de qualidade: action-RPG anime de mundo aberto (cel-shading suave, cores vivas, personagem
expressivo, animações fluidas). Isso significa:
- Personagem com modelo VRM anime de verdade, rosto bonito, cabelo e roupa com física.
- Animações reais (idle com respiração, caminhada, corrida, sprint, pulo, queda, aterrissagem, dash/rolamento,
  nado). Sincronize `stride` medindo quantos metros o pé anda por ciclo.
- Vegetação, pedras e ruínas em modelos detalhados (não primitivas), terreno texturizado, água com ondas.
- Sons gravados (passos por superfície, vento, água, pássaros) em vez de bipes sintéticos onde soar melhor.
- Sempre confira o resultado com screenshot (`?autotest=5`, `?autotest=18`) e ajuste até ficar bonito.

## Direção de arte

- Estilo anime/cel-shading: cores saturadas porém harmoniosas, sombras em 2–3 tons, contornos escuros
  finos, céu luminoso, atmosfera com névoa colorida.
- Silhuetas legíveis: o personagem precisa ser reconhecível de longe (cabelo, capa, acessórios marcantes).
- Personagem principal: siga a imagem de referência em `design/reference/` se existir. Reproduza cores,
  penteado, roupa e acessórios com as primitivas do SCHEMA. Sem referência, crie um(a) aventureiro(a)
  original estilo anime.
- Não copie personagens, mapas ou marcas de jogos existentes. Inspiração de estilo sim, cópia não.
- Física secundária (cabelo, capa, fitas, saia) via `chains` é o que dá vida — use bem.
- VFX: partículas aditivas brilhantes para magia/dash, poeira suave para passos/aterrissagem.
- SFX: sons curtos, limpos, sem clipping (gain total ≤ 1). Variação de pitch para passos não soarem repetidos.

## Fluxo de trabalho

1. Leia `design/SCHEMA.md` inteiro.
2. Leia `design/notes/brief.md` se existir (pedido atual) e o pedido recebido.
3. Edite/crie os JSON em `design/`.
4. Rode `npm run validate:design` e corrija até passar sem erros.
   Para ver o resultado: `npm run dev` (http://localhost:5179). Screenshot sem interação:
   `node scripts/shot.mjs "http://localhost:5179/?autotest=2.3&mode=idle&cam=180" saida.png`
   (outros parâmetros: `&at=<local>`, `&view=dist,altura`, `&map=1`, `&debug=anchors` — SCHEMA §21;
   no navegador headless o jogo desenha um único quadro após o autotest)
   (`mode=idle|walk|run|sprint`, `cam` = graus ao redor da personagem; sem `mode`, `autotest=18` chega ao lago).
5. Registre decisões em `design/notes/changelog.md` (data, o que mudou, por quê — 1–3 linhas por item).

## Orçamentos (performance)

- Personagem: ≤ 80 partes, ≤ 12 chains.
- Prefab: ≤ 25 partes. Scatter total no mapa: ≤ 60 000 instâncias (árvores ≤ 6 000), ver SCHEMA §17.
- Estruturas de locais: ≤ 60k triângulos cada (uma âncora até 90k), soma ≤ 700k; pasta design/assets ≤ 300 MB (SCHEMA §18).
- Preset de VFX: ≤ 200 partículas vivas por emissor.
- SFX: duração ≤ 2 s por som (ambientes em loop são exceção, definidos no SCHEMA).
