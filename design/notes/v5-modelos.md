# Modelos v5 · 18/12/2026

## Integração em locations.json

Em cada `locations[].waypoint`, manter o modelo, posição, rotação e altura de apoio. Aplicar estes campos ao objeto existente.

```json
{
  "shading": "original",
  "collision": "mesh",
  "outline": false,
  "animate": false,
  "spin": [{ "node": "Agulha", "axis": [0, 1, 0], "speed": 24 }]
}
```

O Astrolábio da Andorinha tem frente +Z e base em Y = 0. A opala gira uma volta em 15 s. O halo e as asas ficam fixos. Para luz ou partículas, o centro da opala fica 2,153 m acima da base.

Manter `settle: true` nas estruturas com piso. O valor já é padrão. Usar `floor: "wood"` no cais e na ponte, `"dirt"` no acampamento e `"rock"` nos pátios pavimentados.

## Entrega e conferência

- O [astrolábio](../blender/astrolabio.py) mede 2,993 m de altura, 1,756 m de largura e 1,557 m de profundidade. Total de 10.856 triângulos com `COL_Marco`. O Blender assa a normal a partir da pedra subdividida e esculpida, a pintura do albedo e a oclusão em três mapas de 1024². O metal, o esmalte e as partes luminosas usam materiais separados. [Frente](provas/astrolabio-1.png) · [Três quartos](provas/astrolabio-2.png) · [Costas](provas/astrolabio-3.png)
- [Pisos em corte](provas/v5-pisos.png), da esquerda para a direita. Em cima, castelo, vila, farol e mina. Embaixo, orbe, bando, arena e flor. A laje contínua sustenta a paginação, com juntas 12 mm abaixo das peças. O salão ganhou cantaria clara, faixa central e estrelas. A praça da vila preserva as hortas. O observatório mantém o tablado a 6 m e ganhou piso embaixo.
- [Atlas](../blender/atlas.py) usa [pisos.py](../blender/pisos.py). Mantive os nós existentes, os pivôs, as portas e as cotas das escadas. Completei colisões de tapetes, canteiros, trilhos, dormentes, mosaicos, bordas da ponte e degraus. A maior estrutura, flor, tem 50.951 triângulos. Os 17 arquivos de estruturas somam 311.504 com colisores.
- A [nova fonte](../assets/anims/mare.glb) usa o mesmo mapa de 22 ossos de Iara, com pose de repouso do VRM. O arquivo original continua disponível para locomoção, dash e compatibilidade. Os três ciclos fecham quadro a quadro, sem deriva horizontal. Os ângulos procedurais já presentes nos clipes ficaram em zero.
- [Crawl e sprint](provas/v5-crawl.png) com uma entrada de cada punho por ciclo na linha de água de 1,075 m. Em velocidade estabilizada, o crawl percorre 2,88 m em 1,92 s e o sprint percorre 2,97 m em 1,32 s. A pulsação varia a velocidade durante a puxada. [Flutuação](provas/v5-flutuacao.png) em 2,48 s. [Salto e pouso](provas/v5-salto.png) com ápice em 48% do clipe e absorção em 0,40 s.

## Faces sobrepostas · 18/12/2026

Medi os 17 GLBs de `design/blender/_antes_v5/` passando os arquivos a [coplanares.py](../blender/coplanares.py). Repeti a medição em `design/assets/structures/` com `--grade` após a reexportação. O teste ignora os nós `COL_` e soma a interseção por par de triângulos de cores ou materiais diferentes, com normais no mesmo sentido e distância inferior a 12 mm. A área inclui faces ocultas e pode contar a mesma região mais de uma vez.

A coluna de topos é um subconjunto do total, com normal Y acima de 0,9 e distância inferior a 5 mm. Após a correção, esse subconjunto também ficou em zero em todos os modelos. Os totais somam os valores exibidos pelo medidor.

| Modelo | Pares antes | Antes (m²) | Topos antes (m²) | Pares depois | Depois (m²) |
|---|---:|---:|---:|---:|---:|
| `arco.glb` | 6 | 0,1799955 | 0,0000000 | 0 | 0 |
| `arena.glb` | 3672 | 112,0917912 | 9,2963268 | 0 | 0 |
| `bando.glb` | 460 | 3,4919351 | 0,8060819 | 0 | 0 |
| `cais.glb` | 228 | 33,2063652 | 3,4362719 | 0 | 0 |
| `castelo.glb` | 1710 | 472,1601844 | 52,8008739 | 0 | 0 |
| `cume.glb` | 42 | 0,4046608 | 0,0024407 | 0 | 0 |
| `farol.glb` | 785 | 137,1700434 | 50,2218777 | 0 | 0 |
| `flor.glb` | 437 | 124,9314290 | 1,2360390 | 0 | 0 |
| `mae.glb` | 76 | 0,9178619 | 0,7770238 | 0 | 0 |
| `mina.glb` | 37 | 1,7145134 | 0,0000000 | 0 | 0 |
| `moinho.glb` | 243 | 24,3281887 | 0,6283999 | 0 | 0 |
| `orbe.glb` | 624 | 33,0218159 | 0,1500034 | 0 | 0 |
| `ponte.glb` | 62 | 0,9086268 | 0,0000000 | 0 | 0 |
| `templo.glb` | 420 | 68,2727489 | 25,2450578 | 0 | 0 |
| `vigias.glb` | 76 | 0,5566576 | 0,2340697 | 0 | 0 |
| `vila.glb` | 1772 | 164,0314164 | 1,7883050 | 0 | 0 |
| `waypoint.glb` | 1164 | 2,5291218 | 1,6242169 | 0 | 0 |
| **Total** | **11.814** | **1.179,9173560** | **148,2469884** | **0** | **0** |

O [recorte](../blender/encaixes.py) conserva a superfície externa e dá prioridade ao acabamento quando duas peças têm a mesma cota. A última revisão do Atlas deslocou verticalmente 348 vértices da copa de `flor.glb` em até 3,4 cm. Só foi preciso reexportar a flor e a mina. Os 17 arquivos preservam nós e pivôs. A única mudança nos colisores foi a margem dos dormentes.

### Mina de Sal Violeta

Ao converter a colisão para coordenadas de mundo em float32, quatro bordas dos dormentes recuavam até 0,012 mm. Ampliei o `COL_Piso` dos 38 dormentes em 0,05 mm por lado em X e Z. O piso permanece em Y = 40,00 m, os dormentes em 40,17 m e os trilhos em 40,305 m. Nenhum degrau novo.

Reproduzi no Blender a grade de 0,5 m com deslocamento de (0,17, 0,23) m e raios verticais sobre os triângulos de colisão em coordenadas de mundo. Das 162 amostras nos dormentes, 20 ficavam sem apoio a menos de 12 cm abaixo do topo. Agora 135 atingem a madeira e 27 atingem os trilhos. A estimativa de falha caiu de **5,0 m² para 0 m²**, inclusive em Z = −324,77 m, de X = −321,33 a −319,83 m.

## Limites da verificação

O [controle local](../blender/controle_v5.py) mede faces superiores próximas ao solo a cada 25 cm. Na flor, mina, orbe, ponte, templo, vigias e mãe, nenhuma amostra diferiu mais de 3 cm. Na arena e no farol, há juntas rebaixadas a 3,1 cm do apoio. A varredura também inclui saliências de objetos dentro de volumes sólidos. Persistem diferenças em amostras de frisos, caixas, cercas, bases e adereços na vila, castelo, bando, cais, cume e moinho. Não converti esses detalhes em degraus.

Os renders mostram as malhas no Blender. A verificação dos arquivos reexportados não inclui terreno, movimento da cápsula nem execução no navegador. A conferência em jogo fica com o programador.
