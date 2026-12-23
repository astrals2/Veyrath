# Ajustes do jogo: NPCs antigos, tela cheia, mapa e painel de administrador

Critérios em `docs/GOAL-ajustes-jogo.md`. Capturas em `design/notes/capturas-ajustes/`.

## Diagnóstico

- **NPCs**: o merge 8ed2ce9 ficou com os 28 `.glb` de `romaria.py`. Os antigos (`.vrm`, commit 1b70b16) só tinham parado, conversar e saudar; não havia andar, fugir, esconder, golpe nem ofício.
- **Celular**: o jogo só anda com o ponteiro travado (pointer lock), que não existe no celular. Sem controles de toque não dá para testar nada lá.

## Decisões

- Só vieram de `personagem-v2` os 28 `.vrm`, `povo.glb` e a escolha de clipes parados por NPC. Nomes, falas, papéis, rotas e posições são os atuais.
- Os movimentos que faltavam ficam em `povo-rotina.glb` (`scripts/povo-rotina.mjs`): andar vem de `passos.glb`; corrida e poses são próprias.
- `.vrm` usa as molas do próprio modelo; `skirt.js` só entra em `.glb`. Nunca os dois.
- O contorno do `.vrm` virou malha separada: some além de 16 m e não entra na sombra; os detalhes do rosto somem além de 30 m.

## Medidas

| O quê | Antes | Depois |
|---|---|---|
| `dist/` | 60 MB | 72 MB (79 sem WebP) |
| Chamadas de desenho na praça de Avelume, 8 NPCs | 682 | 1022 com o VRM puro, 893 com o contorno separado |

## Críticas em aberto

- A guardiã luta sem lança: o modelo antigo não tem uma. O golpe é uma estocada de mão.

## Bloqueios

Nenhum até agora.

## Iterações

data | mudança | passou | falhou
---|---|---|---
2026-12-23 | 28 NPCs antigos com a rotina atual, compactados | validate, 53 testes, build, captura dos 28 no build | chamadas de desenho subiram 31% na praça
