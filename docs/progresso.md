# Progresso: reconstrução da protagonista (branch `personagem-v2`)

## Feito
- Fase 0: ficha ([personagem.md](personagem.md)), backup no commit `4f61a6a`.
- Fase 1 (parcial): [referencias.md](referencias.md).
- Fase 2, cabelo: refeito do zero (`design/blender/cabelo.py` + `iara_v9.py`), 3 rodadas de crítica.
  Mechas em camadas com sulcos e pontas, gradiente roxo, anel de brilho, ligado às molas existentes.
  Custo medido em jogo: +3% de tempo de quadro.

- Cena de demonstração: `?demo` (`src/dev/demo.js`): ↑↓ escolhe, Enter repete, ←→ gira, +/- zoom, S lento.
  36 animações existentes (locomoção, natação, escalada e os golpes do montante).

- Fase 5 (parcial): arco do golpe com caminho em curva (Hermite) e paleta azul-violeta. Sequência em
  `personagem/v9_golpe.jpg`. Lâmina continua jade (arquivo da espada não alterado).

- Fase 4, animações: golpes refeitos (passos cravados, quadril que transfere peso, assentamento depois do impacto,
  recuperação pesada) e novos `guard`, `flourish`, `spin`, `counter` e `special`; gestos de idle, parar, virar, levar dano,
  cair, levantar e morrer (`protagonista_gestos.py`). Câmera por golpe, parada de impacto também no inimigo e no passo.
  Mãos: a espada é posicionada depois da respiração, então não descola mais da palma; na defesa a palma encosta na lâmina.
  Folhas em `personagem/anim_golpes.jpg`, `anim_especiais.jpg`, `anim_reacoes.jpg`, `anim_idle.jpg`, `anim_defesa.jpg` e `anim_camera.jpg`.

## Falta
- Modelo: roupa e acessórios novos, mãos.
- Materiais: pele, olhos, tecido/couro/metal, mapas de normal e rugosidade.
- Animações: caminhada, corrida, natação e escalada ainda são as antigas. As reações não se ajustam à inclinação do terreno.
- VFX: intensidade por tipo de golpe, ondas de impacto novas; a aura segue a antiga.

## Decisões
- Base: modelo anterior só para rosto, corpo, esqueleto e molas (CC0). Geometria nova é gerada por script.
- Sem add-on VRM: o pipeline injeta geometria e pesos direto no arquivo (`atelier.py`).

## Como reproduzir
    blender -b --factory-startup -P design/blender/iara_v9.py
    blender -b --factory-startup -P design/blender/estudio.py -- design/assets/characters/iara.vrm folha.png
`iara_v9.py` parte de `design/blender/.v6-cache/iara9/base.vrm` (fora do git). Para recriar:
    git show 4f61a6a:design/assets/characters/iara.vrm > design/blender/.v6-cache/iara9/base.vrm
`estudio.py` serve também para NPCs e inimigos (`--part full|face|hands`).
