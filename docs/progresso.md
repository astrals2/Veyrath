# Progresso: reconstrução da protagonista (branch `personagem-v2`)

> **Junção de 2026-12-23:** ficaram a protagonista, os gestos e a vitrine; o combate, a espada, os inimigos e os NPCs são os da branch
> `feature/combate-aaa`. O montante, o fogo azul, os 28 NPCs em VRM, `povo.glb` e os 6 inimigos novos saíram dos arquivos do jogo e continuam na
> branch `personagem-v2` (commit `1b70b16`). Onde este texto fala deles, vale para aquela branch.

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

- Roupa: vestido repintado a partir da textura CC0 original (`pintar_roupa.py`), com mapa de normal; bolsa nova no
  quadril direito; aros e filetes soltos removidos; broche da amarra menor.
- Física: colisores em pernas, quadril, antebraços e mãos para saia, fitas, cabelo e lanterna; fita do cabelo e brincos
  com molas. Dedos fecham no cabo da espada e na barra da asa delta.
- Fase 5: aura fresnel com ruído na lâmina (`weapon.fire.aura`) e anel de distorção nos golpes pesados
  (`weapon.shockwave`).
- Medido em captura headless com GPU: 23,0 ms por quadro (modelo antigo: 22,5 ms). Não confirma 60 fps; falta medir no
  navegador em uso normal.

## Falta
- Materiais: pele e olhos são os da base; sem mapa de rugosidade ou metal (o material toon não usa).
- Modelo: sem volume novo em costuras e peças separadas do vestido (o relevo é pintado).
- Bainha nas costas parece uma placa chapada; faz parte de `montante.glb`, que não deve ser remodelado.
- Animações: caminhada, corrida, natação e escalada antigas; reações não se ajustam à inclinação do terreno; pé arrasta
  ao levantar.

## Decisões
- Base: modelo anterior só para rosto, corpo, esqueleto e molas (CC0). Geometria nova é gerada por script.
- Sem add-on VRM: o pipeline injeta geometria e pesos direto no arquivo (`atelier.py`).

## Como reproduzir
    blender -b --factory-startup -P design/blender/iara_v9.py
    blender -b --factory-startup -P design/blender/estudio.py -- design/assets/characters/iara.vrm folha.png
`iara_v9.py` parte de `design/blender/.v6-cache/iara9/base.vrm` (fora do git). Para recriar:
    git show 4f61a6a:design/assets/characters/iara.vrm > design/blender/.v6-cache/iara9/base.vrm
`estudio.py` serve também para NPCs e inimigos (`--part full|face|waist|hands`).

Vestido: rodar `uv run --with pillow --with numpy python design/blender/pintar_roupa.py` antes do `iara_v9.py`
(precisa do `Victoria_Rubin.vrm` CC0 em `%TEMP%/iara-art-v2/`; endereço em `design/assets/CREDITS.md`).
