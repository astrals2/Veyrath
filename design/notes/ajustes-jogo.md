# Ajustes do jogo: NPCs antigos, tela cheia, mapa e painel de administrador

Critérios em `docs/GOAL-ajustes-jogo.md`. Capturas em `design/notes/capturas-ajustes/`.

## Diagnóstico

- **NPCs**: o merge 8ed2ce9 ficou com os 28 `.glb` de `romaria.py`. Os antigos (`.vrm`, commit 1b70b16) só tinham parado, conversar e saudar; não havia andar, fugir, esconder, golpe nem ofício.
- **Celular**: o jogo só anda com o ponteiro travado (pointer lock), que não existe no celular. Sem controles de toque não dá para testar nada lá.

- **Barra preta**: reproduzida no código antigo em dois casos. Girar o celular durante o carregamento (imagem de 390x700 numa tela de 844x390) e girar quando o navegador avisa com o tamanho antigo (802x333 em 393x727). O tamanho vinha de `innerWidth/innerHeight`, medido só no evento `resize`. Também faltava `viewport-fit=cover`.
- **Interrogações**: vinham do mapa grande e do minimapa (`drawBadge` desenhava todo lugar não descoberto, mais os teleportes). No mundo, o "?" só aparece na cabeça de quem espera a entrega; conferido com a missão do moinho.

## Decisões

- Só vieram de `personagem-v2` os 28 `.vrm`, `povo.glb` e a escolha de clipes parados por NPC. Nomes, falas, papéis, rotas e posições são os atuais.
- Os movimentos que faltavam ficam em `povo-rotina.glb` (`scripts/povo-rotina.mjs`): andar vem de `passos.glb`; corrida e poses são próprias.
- `.vrm` usa as molas do próprio modelo; `skirt.js` só entra em `.glb`. Nunca os dois.
- O contorno do `.vrm` virou malha separada: some além de 16 m e não entra na sombra; os detalhes do rosto somem além de 30 m.

- `src/core/tela.js` é o único que mede e redimensiona; o CSS decide o tamanho.
- Controles de toque (`src/ui/toque.js`) entraram porque sem eles nada disto se testa no celular. Ao escrever um nome, a tela inteira vira a pena.
- O painel de administrador mexe no jogo por fora, embrulhando métodos. Desligado, nem o arquivo é baixado.

## Medidas

| O quê | Antes | Depois |
|---|---|---|
| `dist/` | 60 MB | 72 MB (79 sem WebP); com tela, toque e painel continua em 72 MB. O painel pesa 34 KB, só com `?admin=1` |
| Chamadas de desenho na praça de Avelume, 8 NPCs | 682 | 1022 com o VRM puro, 893 com o contorno separado |

## Críticas em aberto

- A guardiã luta sem lança: o modelo antigo não tem uma. O golpe é uma estocada de mão.
- Tudo foi medido em navegador sem placa de vídeo. Falta sentir os controles e os quadros por segundo num celular de verdade, e o iPhone (Safari) não foi testado.
- A tela cheia foi conferida pelo estado do navegador (entra e sai); a janela do teste não muda de tamanho.
- Com o painel aberto em pé, a imagem sobe e o cabeçalho do jogo fica apertado.

## Bloqueios

Nenhum até agora.

## Iterações

data | mudança | passou | falhou
---|---|---|---
2026-12-23 | 28 NPCs antigos com a rotina atual, compactados | validate, 53 testes, build, captura dos 28 no build | chamadas de desenho subiram 31% na praça
2026-12-23 | Tela medida num lugar só, tela cheia, área segura | 9 cenários de tamanho, tela cheia entra e sai | tela cheia não muda o tamanho da janela no teste
2026-12-23 | Mapa: lugar desconhecido oculto, indício a 120 m, sem sobreposição | testes de regra, capturas em 3 zooms e no meio do jogo | -
2026-12-23 | Controles de toque | começar, andar, olhar, mapa, pausa, conversar, caderno, escrever um nome | o traço ficava atrás do aviso e dos botões: corrigido
2026-12-23 | Painel de administrador | 6 abas no desktop, em pé e deitado; 60 testes; o publicado sem `?admin=1` não tem painel | recado cobria a lista e a tira cobria botões: corrigido
2026-12-23 | Revisão 1 (celular, em pé e deitado, no build) | fluxo inteiro sem erro no console | "Matar todos" acusou 1 vez: era grupo novo nascendo; 316 inimigos dos 12 tipos conferidos, nenhum sobrou
2026-12-23 | Revisão 2 (desktop, no build, com a rotina dos NPCs) | andar, espada, mapa, caderno, painel, NPCs na paz e na luta | nada grave
