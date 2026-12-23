# Diário do combate AAA

Estado: EM ANDAMENTO
Próximo passo: medir fps em placa real com `?bench` e ouvir os sons; o resto está em "Limites conhecidos"

## Marcos
- [x] M1. Diagnóstico e plano
- [x] M2. Arquitetura comum de combate (src/combat/)
- [x] M3. Espada, especiais, medidor de foco, shaders e presets de energia e fogo
- [x] M4. Dragões (dragon e dragon_young)
- [x] M5. 12 tipos de inimigos
- [x] M6. 28 NPCs
- [x] M7. Câmera, feel, sons e HUD
- [x] M8. Polimento
- [x] M9. Crítica final
- [x] M10. Pontas soltas: contornar, desempenho, tecido, som

## M1. Diagnóstico (2026-12-23)

**Base de partida:** `validate:design` OK, 0 avisos; `test-game.mjs` 27/27; captura sem erros.

| Área | Estado encontrado | Lacuna |
|---|---|---|
| Inimigos (`src/game/enemies.js`) | uma máquina de estados igual para todos, 1 golpe, dano por distância no fim do windup | sem golpes por dados, sem poise, fases, grupo, fuga; telegraph é só um anel vermelho |
| Projéteis | esferas magenta de depuração | sem rastro, sem visual |
| Dragões | voam e cospem a mesma esfera; 15 mil triângulos | sem fases, sopro, mergulho, nova, barra de boss |
| Clipes dos inimigos | Idle, Move, Run, Attack, Hit, Death | faltam um clipe por golpe, stagger, queda, levantar |
| NPCs (`src/game/npcs.js`) | 1 clipe Idle, parados, giram o corpo inteiro | sem pernas no rig, sem rotina, cabeça, fuga, saudação |
| Espada (`weapon.json`) | 5 golpes, carregado, ar, iai, defesa; fogo laranja | sem foco e sem especiais; rastro laranja (pedido: azul-gelo com núcleo branco); janela de desvio 0,158 s |
| VFX | partículas por preset e fogo da lâmina | sem ondas, novas, sopro, raios, poças, marcas no chão, telegraph |
| HUD | nome e barra sempre visíveis em cima de todo inimigo | falta barra só quando ferido, barra de boss, foco |
| Câmera | órbita fixa | sem enquadramento de luta |

**Os modelos são gerados por código** (`design/blender/*.py`, com `pip install bpy`), e a regeneração reproduz os
arquivos atuais. Clipe novo = pose nova em Python. Isso evita depender de assets de terceiros.

### Decisões
- **Jolt Physics: não.** MIT, mas 3,2 MB de JS só na versão compat. O jogo já tem cápsula contra BVH, e nenhum golpe
  pedido precisa de corpo rígido. Knockback, arremesso e queda são parábolas simples.
- **Recast Navigation: não.** 1 MB de JS (ou 340 KB de wasm) mais gerar a malha de um mapa de 1 km a cada carga. As lutas
  são em campo aberto: seguir, separar e contornar (`src/combat/steer.js`) resolve.
- **Effekseer: não.** Não está no npm e exige editor próprio para os arquivos de efeito. Os efeitos ficam em
  `src/vfx/` com shaders próprios e presets em JSON.
- **fastnoise-lite, Terrain3D, Voxel Tools: não.** O ruído próprio (`src/util/noise.js`) basta; os dois últimos são de Godot.
- **`/caveman`:** a skill não existe neste ambiente; ignorada.
- O texto da missão termina no título da seção 12. Para assets vale SCHEMA §10 e `CREDITS.md`.
- Fogo e energia convivem na espada: rastro e golpes comuns em azul-gelo, laranja só em Dança de Fogo e no golpe aéreo.

### Plano
`src/combat/`: `actor.js` (vida, poise, estados, reação), `moves.js` (golpe por dados e hitbox), `brain.js` (escolha),
`steer.js`, `focus.js`. `EnemyManager` fica com corpo, spawn e acampamentos. Efeitos de combate em `src/vfx/combatFx.js`
(telegraph, ondas, novas, sopro, raios, poças), todos por preset.

Capturas: `node scripts/combat-shots.mjs <pasta> [cena,cena*]` carrega o jogo uma vez e roda as cenas de
`scripts/combat-scenes.js` (cerca de 2 s por cena).

## Bloqueios
(nenhum)

## Críticas

### M3 (espada)
1. Energia de carga invisível: `env()` de `combatFx.js` media a entrada pela vida do efeito, infinita nos contínuos. Corrigido.
2. Explosão preta e facetada: a esfera deslocada de `blast` virou 34 cartões com ruído. Corrigido.
3. Clarão estourava o cabelo: `luzFogo`, `luzAzul` e `luzSolar` mais fracas e mais altas (`presets.json`). Corrigido.
4. Lâmina Azul fina vista de lado: onda inclinada 38° e com `body`. Corrigido.
5. Rachaduras pareciam favo branco: ruído quebra as bordas e a cor parou no laranja. Corrigido.

### M4 (dragões)
1. Modelo antigo parecia mascote: refeito em `design/blender/dragoes.py` (24,9 mil e 21,8 mil triângulos, 17 clipes).
2. Fendas quase invisíveis: bordas de brasa nas placas que caem sobre os veios. Corrigido.
3. Preparo pintava o corpo inteiro de laranja: `look.hot` escuro nos dragões. Corrigido.
4. Morte: corpo flutuava, sombra sobrava e a explosão vinha antes da queda. Corrigido (`soft` em `vigilia.py`, `fallBurst`).
5. Raios saíam brancos contra o céu: paleta RAIO e `cover` .75. Corrigido.
Ainda abaixo do pedido: o sopro é estreito para o tamanho do Ancião (`soproDeFogo`), revisar no M8.

### M5 (outros 10 inimigos)
1. Todo golpe usava o mesmo clipe: `design/blender/golpes.py` traz poses-chave com IK de mãos e pés, um clipe por golpe.
2. Corpo levantava do chão quando a lâmina descia: arma, escudo e pedra não contam mais no apoio (`soft` em `vigilia.py`).
3. Preparo lavava o modelo de laranja: brilho só na borda (`skin.js`). Corrigido.
4. Recuo do golpe leve não se via: pico em 20% do clipe `Hit`. Corrigido.
5. Lâminas pretas e aviso verde sobre grama: aço claro e `avisoAcido` com núcleo escuro. Corrigido.

### M6 (28 NPCs)
1. Avental e saia torciam fora da pose parada: joelho fora do eixo quadril-tornozelo (`romaria.py`, osso `Canela`). Corrigido.
2. Joelho furava o manto ao ajoelhar: peso da saia nas pernas (`cloth`) e agachamento menor para saias longas. Corrigido.
3. Painel cobria quem fala: imagem sobe 24% da tela (`feel.camera.talkLift`). Corrigido.
4. Efeito dos místicos nascia no chão, escondido: partículas saem do peito, círculo fica no piso. Corrigido.
5. Avental ainda dobra seco na corrida (sem física de tecido). Aceito, visto de perto só na fuga.
Decisão: durante a conversa o painel é o texto do diálogo; o balão aparece na saudação, no chamado e no susto.

### M7 (câmera, feel, sons, HUD)
1. Heroína cobria o inimigo pequeno: câmera de luta desloca 0,55 m para o lado (`feel.camera.fight.side`). Corrigido.
2. Dragão não cabia de perto: distância 1,64x e mira mais alta; sopro e investida 1,3x a mais. Corrigido.
3. Golpes do mesmo inimigo repetiam som: 18 receitas novas em `sounds.json`; teste cobra som próprio e até 2 s. Corrigido.
4. Reações sem voz: `hurtSound`, `staggerSound`, `enemyKnockdown`. Corrigido.
5. Marcas da barra de chefe: 3 fases = 2 losangos internos + o losango da ponta direita (início da fase 1). Mantido.
Hit stop: 0,04 nos cortes 1 a 3, 0,05 no 4, 0,08 no 5 e no carregado, 0,12 no fim dos especiais.

### M8 (polimento)
1. Meia-lua azul no meio da Investida Solar: `presets.luaX2` dourada. Corrigido.
2. Lâmina sem brilho na carga: tipo de efeito `blade`, efeitos `brilho*` em `weapon.json`. Corrigido.
3. Parede de fogo estourada em branco: `wall` em `combatFx.js` e limiar do bloom 1,0 em `map.json`. Corrigido.
4. Meias-luas terminavam cinza: `crescent` esfria para a cor funda, campo `back`. Corrigido.
5. Sopro do Ancião estreito e antes de a cabeça descer: `soproDeFogo` maior, rola no chão, clipe `Sopro` refeito. Corrigido.

### M9 (crítica final)
Rodada 1, com problema grave: dragão que desistia da luta voltava para casa voando e nunca pousava (`fighter.js`, `updateFlight`). Corrigido; em casa ele também volta à fase 1.
Rodada 2, com problema grave: inimigos e NPCs atravessavam pedras e troncos, porque só a heroína consultava `Colliders`. Corrigido em `EnemyManager.moveBody`, `open` e projéteis. Medida `dentro_da_pedra` (60 s por tipo): antes, lobo 568, slime vermelho 800, goblin 979 e dragonete 89 quadros dentro da pedra; depois, 0. Também: nomes dos especiais cortados em tela estreita (`gameui.css`).
Rodada 3, sem problema grave: lutas completas contra os 12 tipos vencidas, todas as fases, sem NaN; NPCs, grupo, câmera e HUD olhados.
Rodada 4, sem problema grave: golpes refeitos com o código final, reações, volta para casa e pedras em 0.

### Limites conhecidos (leves)
- fps em placa de vídeo real não foi medido (o ambiente de teste não tem GPU). Para medir: abrir o jogo com `?bench` e ler o quadro na tela.
- Sons conferidos por análise do sinal, não por ouvido humano. A timbragem final merece uma escuta.
- `contornar`: 56 de 57 pares de pontos chegam ao herói; falha um perto de quatro-fontes (-343,7, 234,7).
- Auditoria de pisos: noCol 1,5 m² (0,3 em cada um de 5 marcos), anterior a esta branch.

## M10. Pontas soltas (decisões)
- **Contornar**: `src/world/nav.js`, A* em grade de 0,6 m lembrada, uma busca por quadro. Fuga de NPC não usa (precisa ser reta e rápida).
- **Desempenho**: cópias leves de longe (`far`, meshoptimizer, licença MIT), sombra em quadros alternados, nitidez que se ajusta sozinha para 60 fps
  (`map.json → performance`). Triângulos com sombra: avelume 6,10 → 2,90 mi; trigo 8,73 → 3,52 mi.
- **Tecido**: `src/character/skirt.js`, oito tiras de dois ossos por saia, empurradas por coxa, canela e piso; a capa descansa por cima. Números em `npcs.json → cloth`.
- **Som**: `scripts/audit-sounds.js` mede os 127 sons com o sintetizador do jogo. Corrigido: 25 receitas ganharam camada média (impactos sumiam em
  caixa de notebook), sinais fracos subiram (preparo −35 → −28, giro da clava −45 → −25), volume por função (alvos no SCHEMA). Pares parecidos (> 0,95): 10 → 1 a 4 (varia com o ruído sorteado).
- **Aura**: efeitos presos ao corpo leem a posição na hora do desenho (`track`); antes atrasavam um quadro no avanço.

## Progresso (uma linha por iteração: data | mudou | passou | falhou)
- 2026-12-23 | M1: diagnóstico, decisões, skill de apoio, captura em lote no Linux | validate, testes 27/27, captura | nada
- 2026-12-23 | M2: `src/combat/`, golpes por dados dos 12 inimigos, efeitos com shader, HUD de foco e chefe | validate, testes 34/34, cenas sem erro de console | clipes próprios de cada golpe ainda não existem (usam `Attack`) até o M5
- 2026-12-23 | M3: 5 golpes com peso próprio, 3 especiais, queda em espiral, foco, paletas da lâmina | validate, testes 34/34, build, capturas olhadas | nada
- 2026-12-23 | M4: dois dragões novos, IK nas patas, asas articuladas, 3 e 2 fases, raios, morte | validate, testes 34/34, build, capturas olhadas | nada
- 2026-12-23 | M5: clipe por golpe em 10 inimigos, escudo e carapaça que quebram, pedra do golem | validate, testes 34/34, build, capturas olhadas | nada
- 2026-12-23 | M6: pernas, 10+ clipes e gesto próprio nos 28 NPCs, rotina, saudação, fuga, guarda que luta | validate, testes 36/36, build, rotina de 60 s sem NaN | nada
- 2026-12-23 | M7: câmera de luta, 18 sons, vozes de reação, HUD conferido | validate, testes 38/38, build, medidas 12 inimigos sem NaN | nada
- 2026-12-23 | M8: brilho da lâmina, meias-luas, fogo, sopro do Ancião, bloom | validate, testes 38/38, build, medidas dos 12 inimigos | nada
- 2026-12-23 | M9: dragão pousa ao voltar, corpos e projéteis respeitam pedras e troncos, HUD estreito | validate, testes 39/39, build, 12 lutas completas, rotina dos NPCs, 2 rodadas limpas | grassInside 2 em orbe.glb, fora do escopo
- 2026-12-23 | M10: contornar cercas, LOD e nitidez automática, saias com física, 127 sons medidos | validate, testes 42/42, build, 12 lutas completas, rotina dos NPCs, auditoria de pisos | fps em GPU real sem medida
