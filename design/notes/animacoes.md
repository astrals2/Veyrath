# Diário das animações

Objetivo e critérios: [docs/GOAL-animacoes.md](../../docs/GOAL-animacoes.md). Branch `feature/animacoes-aaa`.

## Pés e mãos (última rodada)
- Sola travava na pose do clipe e a inércia da transição, somada depois, arrastava o pé: agora a inércia vem antes dos pés.
- Largada em fase qualquer do ciclo: toda largada sai da fase 0 (`startPhase`).
- Passo de ajuste andava antes de levantar: sobe primeiro. Sola não afunda mais na freada. Trava inteira no primeiro quadro do pouso.
- Meia-volta: sola que roça o chão em velocidade não trava (`footBrush`). Usar isso na freada piorou de 2 para 41 cm; ficou só na meia-volta.
- Mão esquerda escorrega no máximo 1,8 cm no cabo; sem alcance, o ombro avança. O cotovelo precisa ser lido antes, senão estala (165° em um quadro).

## Ferramentas
- `anim-alocacoes.mjs [cenas] [filtro]`: quem aloca memória por quadro (demora de 1 a 2 minutos).
- `node scripts/anim-sheet.mjs <pasta> [cenas|tudo|lista]`: folha com os quadros em 4 vistas (frente 180, lado 90, costas 0, 3/4 45); `--video --gif` gera filme. Precisa do `npm run dev` em :5179.
- `node scripts/anim-metrics.mjs [cenas|tudo] [--json= --md=]`: mede giro, fio, punhos, mãos no cabo, folga da lâmina, saltos de pose e pés, no jogo de verdade.

## Inventário
| arquivo | origem | clipes (duração em s) | quem usa |
|---|---|---|---|
| anims/passos.glb | passos.py (sobre a Universal Animation Library 1, CC0) | Idle_Loop 2.50, Walk_Loop 1.33, Jog_Fwd_Loop 0.93, Sprint_Loop 0.67, Jump_Start 1.33, Jump_Loop 2.50 | protagonista: locomoção, pulo; esquiva usa um trecho de Sprint_Loop |
| anims/mare.glb | mare.py | Crawl 1.92, Corrente 1.32, Boiar 2.48, Salto 0.68, Pouso 0.40 | protagonista: nado, salto e pouso na água |
| anims/espada.glb | espada.py | slash1 0.68, slash2 0.66, slash3 0.84, slash4 0.90, slash5 1.08, charge 0.42, charged 1.14, air 1.10, dashcut 0.72, azul 2.10, danca 2.30, solar 1.30, block 0.20, deflect 0.36, draw 0.91, iai 0.69, sheathe 2.85 | protagonista: golpes, guarda, saque, bainha |
| anims/brisa.glb | brisa.py | glide 2.80, climbIdle 2.60, climb 0.80, mantle 0.68, leap 0.93, helm 3.84 | protagonista: planador, barco, escalada antiga |
| anims/vertente.glb | vertente.py | climbIdle 2.85, climb 0.95, climbSide 0.65, climbGrab 0.54, climbJump 0.60, mantle 1.63 | protagonista: escalada |
| anims/deslize.glb | deslize.py | slide 1.50 | protagonista: deslizar em rampa |
| anims/gestos.glb | protagonista_gestos.py | cabelo 3.30, horizonte 4.00, stop 0.78, turnL 0.46, turnR 0.46, hurt 0.80, hurtBack 0.86, knockdown 1.20, getup 1.42, death 2.70 | protagonista: idles, parar, virar, reações, morte |
| anims/iara.glb | biblioteca original (CC0) | Idle_Loop 2.50, Jog_Fwd_Loop 0.93, Jump_Land 1.27, Jump_Loop 2.50, Jump_Start 1.33, Roll 1.47, Sprint_Loop 0.67, Swim_Fwd_Loop 1.33, Swim_Idle_Loop 3.33, Walk_Loop 1.33 | protagonista: fonte de `passos.glb` (lida por `passos.py` e `movimento.py`), o jogo não carrega |
| enemies/dragon.glb | dragoes.py | Idle 4.00, Move 1.50, Run 0.80, Fly 1.15, Glide 3.00, Takeoff 0.90, Land 0.90, Hit 0.30, Stagger 1.60, Death 2.20, Garra 1.60, Sopro 2.60, Investida 2.20, Mergulho 2.40, Nova 2.80, Cauda 1.80, Rugido 2.00 | chefe |
| enemies/dragon_young.glb | dragoes.py | Idle 4.00, Move 1.50, Run 0.80, Fly 1.15, Glide 3.00, Takeoff 0.90, Land 0.90, Hit 0.30, Stagger 1.60, Death 2.20, Garra 1.60, Sopro 2.60, Investida 2.20, Mergulho 2.40, Nova 2.80, Cauda 1.80, Rugido 2.00 | chefe |
| enemies/goblin.glb | golpes.py/bestiario_v7.py | Idle 2.52, Move 0.72, Run 0.50, Attack 1.20, Corte1 1.30, Corte2 1.30, Corte3 1.30, Empurrao 1.30, Recuo 1.30, Grito 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_archer.glb | golpes.py/bestiario_v7.py | Idle 2.48, Move 0.71, Run 0.49, Attack 1.20, Flecha 1.30, Recuo 1.30, Empurrao 1.30, Grito 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_armored.glb | golpes.py/bestiario_v7.py | Idle 3.01, Move 0.86, Run 0.60, Attack 1.20, InvestidaEscudo 1.80, GolpePesado 2.00, Varrida 1.30, Grito 1.60, Block 0.35, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_chief.glb | golpes.py/bestiario_v7.py | Idle 2.94, Move 0.84, Run 0.58, Attack 1.20, Duplo1 1.30, Duplo2 1.30, InvestidaChefe 2.00, Grito 1.60, Giro 1.80, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/golem.glb | golpes.py/bestiario_v7.py | Idle 3.99, Move 1.14, Run 0.79, Attack 1.20, Soco 2.20, Pisao 2.00, Arremesso 2.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/skeleton.glb | golpes.py/bestiario_v7.py | Idle 2.84, Move 0.81, Run 0.56, Attack 1.20, Estocada 1.30, Arco 1.30, Descendente 1.30, Block 0.35, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_blue.glb | golpes.py/bestiario_v7.py | Idle 2.41, Move 0.69, Run 0.48, Attack 1.20, Respingo 1.50, Salto 1.60, Rodopio 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_green.glb | golpes.py/bestiario_v7.py | Idle 2.84, Move 0.81, Run 0.56, Attack 1.20, Respingo 1.50, Salto 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_red.glb | golpes.py/bestiario_v7.py | Idle 2.17, Move 0.62, Run 0.43, Attack 1.20, Respingo 1.50, Salto 1.60, Investida 1.30, Rodopio 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/wolf.glb | golpes.py/bestiario_v7.py | Idle 2.17, Move 0.62, Run 0.43, Attack 1.20, Uivo 2.00, Bote 1.30, Mordida 1.30, Rasgo 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| npcs/*.glb (28) | povo_v7.py + oficios.py | Idle 4.2 a 5.5, Olhar 4.40, Maos 3.20, Gesto 3.40, Talk 3.60, Greet 2.00, Hide 1.60, Walk 0.98 ou 1.02, Flee 0.60 | todos |
| | | extras: Mexer 1.60, Esfregar 1.80, Carregar 3.60 | aprendiz |
| | | extras: só os comuns | arquivista, barqueira, barqueiro, batedora, caseiro, druida, eremita, espectro, espirito, faroleira, feirante, ferreira, juiza, lavradora, lia, mercador, mestra-ines, mestre, nilo, prisioneiro, romeira, sacerdote |
| | | extras: Estocada 1.10 | guardia |
| | | extras: Carregar 3.60 | moleiro |
| | | extras: Mexer 1.60 | oleiro |
| | | extras: Esfregar 1.80 | peixeira, tomas |

## Medidas de "antes"
Graus, cm e segundos; `valor@instante`. "fio" é o desvio entre o fio e a direção do corte na fase de golpe.

| cena | giro | virada | voltas | fio méd/pior | punho D t/f | ante D | punho E t/f | cabo | corpo | cabeça | pernas | chão | salto | osso | pé |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| parada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.0@2.08 head | 0@2.43 rightLowerLeg | 2.4@4.00 left |
| andar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 3.1@2.08 rightFoot | 11@0.05 rightLowerLeg | 4.8@1.68 right |
| correr | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 8.2@0.43 rightFoot | 31@1.80 leftLowerLeg | 0.4@1.48 right |
| disparar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 10.9@1.40 leftFoot | 36@1.10 rightLowerLeg | 0.0@0.00 |
| parar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 34.6@0.82 leftFoot | 38@0.82 leftUpperLeg | 62.3@1.70 left |
| virar180 | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 49.6@0.83 leftFoot | 45@0.82 leftUpperLeg | 30.7@0.87 right |
| curva | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 8.2@0.43 rightFoot | 31@1.80 leftLowerLeg | 19.5@0.15 left |
| pular | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 42.3@0.72 leftHand | 40@0.07 rightLowerLeg | 29.6@1.20 left |
| pularCorrendo | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 49.9@1.17 leftHand | 47@1.15 leftUpperArm | 19.5@0.15 left |
| quedaAlta | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 50.1@0.67 leftHand | 37@0.65 leftUpperArm | 30.4@1.60 left |
| esquiva | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 43.8@0.42 rightFoot | 39@0.07 rightLowerLeg | 75.5@0.90 left |
| guarda | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -21@2.15 / 23@0.47 | -42@2.13 | 26@1.37 / 35@0.52 | 0.0@1.18 | 25@0.58 | 38@0.63 | 37@0.35 | – | 0.0@1.35 head | 0@1.67 rightLowerArm | 1.5@2.20 left |
| andarArmada | 1092@0.07 | 0@0.05 | 0.5 | 0/0@0.00 | 92@0.22 / 41@0.12 | -172@0.20 | 26@0.00 / 36@0.00 | 0.0@0.00 | 20@2.00 | 37@0.03 | 17@1.65 | 30@0.85 | 7.1@1.68 rightFoot | 177@0.22 rightLowerArm | 0.4@0.92 right |
| rampa | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 6.1@0.92 leftFoot | 44@0.02 rightFoot | 55.1@1.17 right |
| degraus | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 67.4@0.03 leftFoot | 52@0.02 rightLowerLeg | 34.3@1.30 left |
| combo5 | 3204@1.30 | 133@0.10 | 5.9 | 49/126@0.57 | -76@0.72 / 86@0.27 | -154@0.72 | 158@0.40 / 108@0.78 | 3.7@0.03 | 16@1.57 | 3@1.60 | 11@0.78 | 19@0.75 | 32.1@0.05 leftHand | 154@1.22 leftUpperArm | 129.5@1.17 right |
| saqueCombo | 4342@0.33 | 134@0.55 | 6.8 | 52/136@0.38 | -76@1.17 / 87@0.72 | -154@1.17 | 158@0.85 / 108@1.23 | 0.0@3.27 | 16@2.02 | 3@2.05 | 10@1.23 | 18@1.20 | 56.4@0.48 leftHand | 166@1.67 leftUpperArm | 129.5@1.62 right |
| saque | 813@0.72 | 8@0.72 | 0.3 | 0/0@0.00 | 27@0.68 / 73@0.80 | 52@0.68 | 27@1.22 / 36@1.22 | 0.0@1.22 | 26@1.32 | 35@0.68 | 31@0.93 | 94@0.93 | 11.6@0.03 rightHand | 64@0.93 rightLowerArm | 44.1@1.32 left |
| iai | 4341@0.33 | 40@0.33 | 1.0 | 79/139@0.38 | -73@0.72 / 83@0.32 | -103@0.72 | 26@1.10 / 37@1.00 | 0.1@1.00 | 25@0.98 | 32@0.28 | 37@1.00 | 95@0.72 | 34.2@0.28 rightHand | 129@0.28 rightHand | 91.7@1.10 right |
| guardar | 2045@1.13 | 150@0.05 | 3.6 | 0/0@0.00 | 27@1.65 / 94@0.32 | 51@1.65 | 37@0.03 / 49@0.03 | 2.5@0.92 | 11@0.37 | 5@1.02 | 10@0.47 | 28@0.75 | 42.7@0.05 rightHand | 87@0.03 rightUpperArm | 39.6@3.15 left |
| slash1 | 2705@0.28 | 133@0.10 | 1.4 | 20/89@0.27 | 49@0.33 / 86@0.27 | 96@0.33 | 137@0.37 / 56@0.18 | 4.1@0.03 | 17@0.03 | 22@0.10 | 21@0.03 | 31@0.28 | 31.7@0.05 leftHand | 89@0.03 rightUpperArm | 80.2@0.98 right |
| slash2 | 3848@0.03 | 87@0.10 | 1.3 | 68/124@0.25 | -93@0.68 / 76@0.17 | -130@0.68 | 134@0.08 / 88@0.22 | 8.7@0.03 | 19@0.03 | 38@0.00 | 16@0.03 | 68@0.07 | 56.4@0.03 leftFoot | 104@0.03 rightUpperArm | 121.8@0.10 left |
| slash3 | 3129@0.03 | 109@0.13 | 1.3 | 84/111@0.30 | -65@0.12 / 63@0.27 | -129@0.12 | 82@0.50 / 102@0.17 | 0.0@1.15 | 20@0.12 | 25@0.90 | 11@0.17 | 25@0.15 | 27.9@0.05 rightHand | 68@0.03 rightUpperArm | 72.4@1.15 left |
| slash4 | 3245@0.32 | 56@0.05 | 2.3 | 46/120@0.40 | -97@0.92 / 84@0.30 | -139@0.52 | 171@0.23 / 103@0.33 | 4.6@0.03 | 25@0.12 | 31@0.10 | 28@0.23 | 72@0.92 | 51.0@0.03 leftFoot | 150@0.23 leftUpperArm | 184.0@0.18 right |
| slash5 | 3217@0.03 | 61@0.07 | 1.2 | 27/45@0.38 | -46@0.42 / 61@0.37 | -93@0.42 | 83@0.48 / 67@0.37 | 0.0@1.38 | 16@0.13 | 5@0.18 | 17@0.48 | 30@0.45 | 31.5@0.05 rightHand | 71@0.03 rightUpperArm | 94.3@1.38 right |
| carregado | 2771@1.18 | 147@0.05 | 3.0 | 52/112@1.18 | -74@0.78 / 92@1.17 | -150@0.78 | 147@1.38 / 104@0.90 | 6.0@0.03 | 17@0.03 | 31@0.17 | 19@0.03 | 60@0.43 | 30.1@0.05 rightHand | 104@1.93 rightLowerArm | 200.8@2.25 right |
| aereo | 7385@0.68 | 173@0.45 | 2.3 | 75/166@0.67 | -70@0.67 / 70@0.48 | -142@0.67 | -128@0.67 / 138@0.60 | 5.7@0.43 | 13@0.48 | 5@0.52 | 17@1.02 | 16@0.88 | 83.7@0.68 rightHand | 124@0.68 leftHand | 71.4@0.73 right |
| corteDash | 6733@0.33 | 174@0.35 | 2.0 | 57/117@0.53 | 89@0.20 / 95@0.53 | -173@0.18 | 136@0.65 / 77@0.42 | 0.1@1.33 | 16@0.07 | 25@0.07 | 18@0.32 | 45@0.32 | 39.9@0.33 rightFoot | 176@0.20 rightLowerArm | 111.4@1.38 right |
| azul | 2821@1.42 | 142@0.05 | 2.0 | 76/136@1.40 | -71@1.22 / 84@1.40 | -144@0.37 | -124@1.20 / 104@1.27 | 6.3@0.03 | 17@0.03 | 30@1.77 | 19@1.13 | 38@1.22 | 30.3@0.05 rightHand | 87@0.03 rightUpperArm | 77.0@2.40 right |
| danca | 3431@1.22 | 153@0.10 | 7.1 | 51/177@0.08 | -76@0.73 / 95@0.98 | -153@0.73 | 141@0.28 / 108@0.78 | 3.1@0.03 | 16@1.43 | 4@1.47 | 4@0.27 | 19@0.75 | 32.2@0.05 leftHand | 143@0.48 leftUpperArm | 215.3@0.87 left |
| solar | 4181@0.60 | 121@0.05 | 2.5 | 54/111@0.57 | -65@0.20 / 83@0.55 | -131@0.20 | 144@0.53 / 122@0.67 | 5.3@0.03 | 17@0.03 | 15@0.58 | 10@0.52 | 33@0.52 | 28.4@0.05 rightHand | 86@0.03 rightUpperArm | 637.5@1.60 left |
| bloqueio | 1370@0.03 | 81@0.05 | 0.4 | 0/0@0.00 | -22@1.12 / 43@0.80 | -43@1.12 | 64@0.18 / 63@0.40 | 6.2@0.03 | 18@0.03 | 25@0.38 | 20@0.03 | 96@0.03 | 30.4@0.05 rightHand | 90@0.03 rightUpperArm | 40.3@1.20 left |
| aparada | 1743@0.53 | 138@0.53 | 1.4 | 0/0@0.00 | -35@0.50 / 58@0.52 | -74@0.50 | 67@0.25 / 65@0.22 | 6.1@0.03 | 17@0.03 | 23@0.22 | 20@0.03 | 95@0.03 | 30.5@0.05 rightHand | 88@0.03 rightUpperArm | 41.2@1.30 left |
| hurt | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 21.6@0.07 rightHand | 40@0.07 rightHand | 43.9@0.22 left |
| hurtBack | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 16.9@0.08 rightHand | 47@0.07 rightHand | 46.6@0.23 right |
| hurtArmada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -67@0.33 / 47@0.37 | -50@0.37 | 28@0.08 / 56@0.33 | 0.0@0.78 | 18@0.33 | 26@0.35 | 28@0.33 | 80@0.23 | 7.4@0.25 hips | 32@0.07 rightUpperArm | 16.9@1.15 right |
| hurtBackArmada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -57@0.38 / 43@0.58 | -48@0.90 | 33@0.10 / 64@0.42 | 0.0@0.85 | 9@0.40 | 13@0.38 | 24@0.22 | 74@0.23 | 9.1@0.28 head | 30@0.32 rightLowerLeg | 27.8@0.17 right |
| derrubada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 13.0@0.03 rightHand | 74@0.35 rightLowerArm | 50.2@2.03 right |
| morte | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 19.8@0.07 rightHand | 44@0.07 rightHand | 22.1@0.17 left |
| idle:cabelo | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.5@0.38 leftHand | 11@1.80 leftHand | 3.7@3.60 right |
| idle:horizonte | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.6@0.35 leftHand | 10@3.77 rightLowerLeg | 3.9@4.30 right |


## Causas do giro estranho
1. `sheathe.twirl`: o código girava a espada 2 voltas sobre a palma, com o braço parado, em cima do clipe.
2. O gerador (`espada.py`, `solve`) trocava a direção do fio por conforto do punho: a lâmina cortava de prancha ou de costas (desvio médio de 49° no combo, pior 126°).
3. Antebraço torcido além do corpo (até 173°) e cotovelo que troca de lado: ossos com 150 a 177° num só quadro.
4. A guarda era pose por IK e o golpe era clipe: a passagem em 36 ms dava um tranco em todo começo de golpe.
5. Voltas de 360° sem os pés girarem (slash4, dança, carregado) e avanço maior que a passada: pés patinando 1 a 6 m.

O que NÃO era: hemisfério de quatérnio dentro dos clipes (as chaves já eram contínuas).

## Decisões
- Clipes próprios, feitos por script. Nenhum clipe de terceiros novo.

## Bloqueios
- quaternius.com fora da rede permitida; repositórios com a biblioteca UAL2 não liberados. Seguido sem eles.

## Iterações
- M1: ferramentas, inventário, folhas, filmes e medidas de "antes".
- M2: espada presa ao punho; esgrima por plano de corte com otimizador (`esgrima.py`, `corpo.py`); troca de clipe por inércia. Fio do combo: 49° → 6° em média, pior 126° → 25° (um quadro).
- Corrida armada com a espada no ombro, golpe aéreo sem pirueta.
- Iai, dança, carregado e pés dos golpes ajustados.
- Locomoção: pé apoiado travado no chão, passo curto quando a pose foge, laço de queda alta e pouso forte.
- Porte da corrida: o braço estalava 103° no fim de cada laço (a tomada começava em alta velocidade e o vai e volta virava nesse ponto). Cortado o trecho e volta em cosseno: 2° por chave.
- Azul: o pé de trás soltava tarde para um avanço de 1 m. Fio 14/40° → 6/10°.
- Pouso do golpe aéreo: o pouso forte tocava de novo com ela já em pé. Deslize 48 → 1,9 cm.
- Queda alta e derrubada: troca de cotovelo em um quadro (69° e 74°) espalhada pelos vizinhos: 20° e 24°.
- Criaturas: interpolação cúbica monótona (antes parava em cada pose), pé apoiado em velocidade constante, `stride` medido no jogo a menos de 2% dos dados. Trote, galope, manqueira, bamboleio e pisada pesada próprios.
- Reações por lado (frente, costas, esquerda, direita), mortes próprias, morte pelas costas, vigia sem inimigo à vista, tremor do peito em corpo pesado.
- Dragões: cabeça, cauda e dedos da asa chegam depois do corpo.
- NPCs: conversa com três coreografias, cotovelo sem troca (era 48° por quadro), respiração, laços começando em pontos diferentes.
- `modelHero.update` sem listas novas a cada quadro; mesmas medidas antes e depois, custo igual (cerca de 2 ms por quadro com renderização por software na máquina de teste).

## Medidas de depois (piores valores por cena)
| cena | fio méd/pior | mão no cabo | deslize do pé |
|---|---|---|---|
| combo de 5 | 5/13° | 1,4 cm | 0,3 cm |
| saque emendado no combo | 5/13° | 1,8 | 3,8 |
| iai | 3/6° | 0,6 | 0,0 |
| carregado | 4/10° | 1,8 | 0,1 |
| aéreo | 4/8° | 1,8 | 0,0 |
| corte na esquiva | 5/14° | 1,2 | 0,2 |
| azul | 6/10° | 1,8 | 0,0 |
| dança | 4/20° | 1,8 | 0,3 |
| solar | 4/13° | 1,2 | 0,0 |
| andar, correr, parar, curva, meia-volta | – | – | 0,1 ou menos |
| pulo, queda alta, esquiva | – | – | 8,7 / 9,5 / 14,4 (no toque) |

Tabela inteira em `capturas-animacao/depois/medidas.json` (gravada antes do último ajuste de rampa e degraus).
As medidas anteriores de parada e curva (2,4 e 4,0) eram sorte: medindo cenas em sequência, a parada chegava a 84 cm e a largada a 21.

## Ferramentas
- `node scripts/anim-sheet.mjs <pasta> [cenas|tudo|lista]`: folha com os quadros em 4 vistas (frente 180, lado 90, costas 0, 3/4 45); `--video --gif` gera filme. Precisa do `npm run dev` em :5179.
- `node scripts/anim-metrics.mjs [cenas|tudo] [--json= --md=]`: mede giro, fio, punhos, mãos no cabo, folga da lâmina, saltos de pose e pés, no jogo de verdade.

## Inventário
| arquivo | origem | clipes (duração em s) | quem usa |
|---|---|---|---|
| anims/passos.glb | passos.py (sobre a Universal Animation Library 1, CC0) | Idle_Loop 2.50, Walk_Loop 1.33, Jog_Fwd_Loop 0.93, Sprint_Loop 0.67, Jump_Start 1.33, Jump_Loop 2.50 | protagonista: locomoção, pulo; esquiva usa um trecho de Sprint_Loop |
| anims/mare.glb | mare.py | Crawl 1.92, Corrente 1.32, Boiar 2.48, Salto 0.68, Pouso 0.40 | protagonista: nado, salto e pouso na água |
| anims/espada.glb | espada.py | slash1 0.68, slash2 0.66, slash3 0.84, slash4 0.90, slash5 1.08, charge 0.42, charged 1.14, air 1.10, dashcut 0.72, azul 2.10, danca 2.30, solar 1.30, block 0.20, deflect 0.36, draw 0.91, iai 0.69, sheathe 2.85 | protagonista: golpes, guarda, saque, bainha |
| anims/brisa.glb | brisa.py | glide 2.80, climbIdle 2.60, climb 0.80, mantle 0.68, leap 0.93, helm 3.84 | protagonista: planador, barco, escalada antiga |
| anims/vertente.glb | vertente.py | climbIdle 2.85, climb 0.95, climbSide 0.65, climbGrab 0.54, climbJump 0.60, mantle 1.63 | protagonista: escalada |
| anims/deslize.glb | deslize.py | slide 1.50 | protagonista: deslizar em rampa |
| anims/gestos.glb | protagonista_gestos.py | cabelo 3.30, horizonte 4.00, stop 0.78, turnL 0.46, turnR 0.46, hurt 0.80, hurtBack 0.86, knockdown 1.20, getup 1.42, death 2.70 | protagonista: idles, parar, virar, reações, morte |
| anims/iara.glb | biblioteca original (CC0) | Idle_Loop 2.50, Jog_Fwd_Loop 0.93, Jump_Land 1.27, Jump_Loop 2.50, Jump_Start 1.33, Roll 1.47, Sprint_Loop 0.67, Swim_Fwd_Loop 1.33, Swim_Idle_Loop 3.33, Walk_Loop 1.33 | protagonista: fonte de `passos.glb` (lida por `passos.py` e `movimento.py`), o jogo não carrega |
| enemies/dragon.glb | dragoes.py | Idle 4.00, Move 1.50, Run 0.80, Fly 1.15, Glide 3.00, Takeoff 0.90, Land 0.90, Hit 0.30, Stagger 1.60, Death 2.20, Garra 1.60, Sopro 2.60, Investida 2.20, Mergulho 2.40, Nova 2.80, Cauda 1.80, Rugido 2.00 | chefe |
| enemies/dragon_young.glb | dragoes.py | Idle 4.00, Move 1.50, Run 0.80, Fly 1.15, Glide 3.00, Takeoff 0.90, Land 0.90, Hit 0.30, Stagger 1.60, Death 2.20, Garra 1.60, Sopro 2.60, Investida 2.20, Mergulho 2.40, Nova 2.80, Cauda 1.80, Rugido 2.00 | chefe |
| enemies/goblin.glb | golpes.py/bestiario_v7.py | Idle 2.52, Move 0.72, Run 0.50, Attack 1.20, Corte1 1.30, Corte2 1.30, Corte3 1.30, Empurrao 1.30, Recuo 1.30, Grito 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_archer.glb | golpes.py/bestiario_v7.py | Idle 2.48, Move 0.71, Run 0.49, Attack 1.20, Flecha 1.30, Recuo 1.30, Empurrao 1.30, Grito 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_armored.glb | golpes.py/bestiario_v7.py | Idle 3.01, Move 0.86, Run 0.60, Attack 1.20, InvestidaEscudo 1.80, GolpePesado 2.00, Varrida 1.30, Grito 1.60, Block 0.35, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/goblin_chief.glb | golpes.py/bestiario_v7.py | Idle 2.94, Move 0.84, Run 0.58, Attack 1.20, Duplo1 1.30, Duplo2 1.30, InvestidaChefe 2.00, Grito 1.60, Giro 1.80, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/golem.glb | golpes.py/bestiario_v7.py | Idle 3.99, Move 1.14, Run 0.79, Attack 1.20, Soco 2.20, Pisao 2.00, Arremesso 2.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/skeleton.glb | golpes.py/bestiario_v7.py | Idle 2.84, Move 0.81, Run 0.56, Attack 1.20, Estocada 1.30, Arco 1.30, Descendente 1.30, Block 0.35, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_blue.glb | golpes.py/bestiario_v7.py | Idle 2.41, Move 0.69, Run 0.48, Attack 1.20, Respingo 1.50, Salto 1.60, Rodopio 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_green.glb | golpes.py/bestiario_v7.py | Idle 2.84, Move 0.81, Run 0.56, Attack 1.20, Respingo 1.50, Salto 1.60, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/slime_red.glb | golpes.py/bestiario_v7.py | Idle 2.17, Move 0.62, Run 0.43, Attack 1.20, Respingo 1.50, Salto 1.60, Investida 1.30, Rodopio 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| enemies/wolf.glb | golpes.py/bestiario_v7.py | Idle 2.17, Move 0.62, Run 0.43, Attack 1.20, Uivo 2.00, Bote 1.30, Mordida 1.30, Rasgo 1.30, Hit 0.30, Stagger 1.20, Knockdown 0.70, Getup 0.80, Death 1.20 | inimigo |
| npcs/*.glb (28) | povo_v7.py + oficios.py | Idle 4.2 a 5.5, Olhar 4.40, Maos 3.20, Gesto 3.40, Talk 3.60, Greet 2.00, Hide 1.60, Walk 0.98 ou 1.02, Flee 0.60 | todos |
| | | extras: Mexer 1.60, Esfregar 1.80, Carregar 3.60 | aprendiz |
| | | extras: só os comuns | arquivista, barqueira, barqueiro, batedora, caseiro, druida, eremita, espectro, espirito, faroleira, feirante, ferreira, juiza, lavradora, lia, mercador, mestra-ines, mestre, nilo, prisioneiro, romeira, sacerdote |
| | | extras: Estocada 1.10 | guardia |
| | | extras: Carregar 3.60 | moleiro |
| | | extras: Mexer 1.60 | oleiro |
| | | extras: Esfregar 1.80 | peixeira, tomas |

## Medidas de "antes"
Graus, cm e segundos; `valor@instante`. "fio" é o desvio entre o fio e a direção do corte na fase de golpe.

| cena | giro | virada | voltas | fio méd/pior | punho D t/f | ante D | punho E t/f | cabo | corpo | cabeça | pernas | chão | salto | osso | pé |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| parada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.0@2.08 head | 0@2.43 rightLowerLeg | 2.4@4.00 left |
| andar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 3.1@2.08 rightFoot | 11@0.05 rightLowerLeg | 4.8@1.68 right |
| correr | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 8.2@0.43 rightFoot | 31@1.80 leftLowerLeg | 0.4@1.48 right |
| disparar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 10.9@1.40 leftFoot | 36@1.10 rightLowerLeg | 0.0@0.00 |
| parar | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 34.6@0.82 leftFoot | 38@0.82 leftUpperLeg | 62.3@1.70 left |
| virar180 | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 49.6@0.83 leftFoot | 45@0.82 leftUpperLeg | 30.7@0.87 right |
| curva | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 8.2@0.43 rightFoot | 31@1.80 leftLowerLeg | 19.5@0.15 left |
| pular | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 42.3@0.72 leftHand | 40@0.07 rightLowerLeg | 29.6@1.20 left |
| pularCorrendo | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 49.9@1.17 leftHand | 47@1.15 leftUpperArm | 19.5@0.15 left |
| quedaAlta | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 50.1@0.67 leftHand | 37@0.65 leftUpperArm | 30.4@1.60 left |
| esquiva | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 43.8@0.42 rightFoot | 39@0.07 rightLowerLeg | 75.5@0.90 left |
| guarda | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -21@2.15 / 23@0.47 | -42@2.13 | 26@1.37 / 35@0.52 | 0.0@1.18 | 25@0.58 | 38@0.63 | 37@0.35 | – | 0.0@1.35 head | 0@1.67 rightLowerArm | 1.5@2.20 left |
| andarArmada | 1092@0.07 | 0@0.05 | 0.5 | 0/0@0.00 | 92@0.22 / 41@0.12 | -172@0.20 | 26@0.00 / 36@0.00 | 0.0@0.00 | 20@2.00 | 37@0.03 | 17@1.65 | 30@0.85 | 7.1@1.68 rightFoot | 177@0.22 rightLowerArm | 0.4@0.92 right |
| rampa | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 6.1@0.92 leftFoot | 44@0.02 rightFoot | 55.1@1.17 right |
| degraus | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 67.4@0.03 leftFoot | 52@0.02 rightLowerLeg | 34.3@1.30 left |
| combo5 | 3204@1.30 | 133@0.10 | 5.9 | 49/126@0.57 | -76@0.72 / 86@0.27 | -154@0.72 | 158@0.40 / 108@0.78 | 3.7@0.03 | 16@1.57 | 3@1.60 | 11@0.78 | 19@0.75 | 32.1@0.05 leftHand | 154@1.22 leftUpperArm | 129.5@1.17 right |
| saqueCombo | 4342@0.33 | 134@0.55 | 6.8 | 52/136@0.38 | -76@1.17 / 87@0.72 | -154@1.17 | 158@0.85 / 108@1.23 | 0.0@3.27 | 16@2.02 | 3@2.05 | 10@1.23 | 18@1.20 | 56.4@0.48 leftHand | 166@1.67 leftUpperArm | 129.5@1.62 right |
| saque | 813@0.72 | 8@0.72 | 0.3 | 0/0@0.00 | 27@0.68 / 73@0.80 | 52@0.68 | 27@1.22 / 36@1.22 | 0.0@1.22 | 26@1.32 | 35@0.68 | 31@0.93 | 94@0.93 | 11.6@0.03 rightHand | 64@0.93 rightLowerArm | 44.1@1.32 left |
| iai | 4341@0.33 | 40@0.33 | 1.0 | 79/139@0.38 | -73@0.72 / 83@0.32 | -103@0.72 | 26@1.10 / 37@1.00 | 0.1@1.00 | 25@0.98 | 32@0.28 | 37@1.00 | 95@0.72 | 34.2@0.28 rightHand | 129@0.28 rightHand | 91.7@1.10 right |
| guardar | 2045@1.13 | 150@0.05 | 3.6 | 0/0@0.00 | 27@1.65 / 94@0.32 | 51@1.65 | 37@0.03 / 49@0.03 | 2.5@0.92 | 11@0.37 | 5@1.02 | 10@0.47 | 28@0.75 | 42.7@0.05 rightHand | 87@0.03 rightUpperArm | 39.6@3.15 left |
| slash1 | 2705@0.28 | 133@0.10 | 1.4 | 20/89@0.27 | 49@0.33 / 86@0.27 | 96@0.33 | 137@0.37 / 56@0.18 | 4.1@0.03 | 17@0.03 | 22@0.10 | 21@0.03 | 31@0.28 | 31.7@0.05 leftHand | 89@0.03 rightUpperArm | 80.2@0.98 right |
| slash2 | 3848@0.03 | 87@0.10 | 1.3 | 68/124@0.25 | -93@0.68 / 76@0.17 | -130@0.68 | 134@0.08 / 88@0.22 | 8.7@0.03 | 19@0.03 | 38@0.00 | 16@0.03 | 68@0.07 | 56.4@0.03 leftFoot | 104@0.03 rightUpperArm | 121.8@0.10 left |
| slash3 | 3129@0.03 | 109@0.13 | 1.3 | 84/111@0.30 | -65@0.12 / 63@0.27 | -129@0.12 | 82@0.50 / 102@0.17 | 0.0@1.15 | 20@0.12 | 25@0.90 | 11@0.17 | 25@0.15 | 27.9@0.05 rightHand | 68@0.03 rightUpperArm | 72.4@1.15 left |
| slash4 | 3245@0.32 | 56@0.05 | 2.3 | 46/120@0.40 | -97@0.92 / 84@0.30 | -139@0.52 | 171@0.23 / 103@0.33 | 4.6@0.03 | 25@0.12 | 31@0.10 | 28@0.23 | 72@0.92 | 51.0@0.03 leftFoot | 150@0.23 leftUpperArm | 184.0@0.18 right |
| slash5 | 3217@0.03 | 61@0.07 | 1.2 | 27/45@0.38 | -46@0.42 / 61@0.37 | -93@0.42 | 83@0.48 / 67@0.37 | 0.0@1.38 | 16@0.13 | 5@0.18 | 17@0.48 | 30@0.45 | 31.5@0.05 rightHand | 71@0.03 rightUpperArm | 94.3@1.38 right |
| carregado | 2771@1.18 | 147@0.05 | 3.0 | 52/112@1.18 | -74@0.78 / 92@1.17 | -150@0.78 | 147@1.38 / 104@0.90 | 6.0@0.03 | 17@0.03 | 31@0.17 | 19@0.03 | 60@0.43 | 30.1@0.05 rightHand | 104@1.93 rightLowerArm | 200.8@2.25 right |
| aereo | 7385@0.68 | 173@0.45 | 2.3 | 75/166@0.67 | -70@0.67 / 70@0.48 | -142@0.67 | -128@0.67 / 138@0.60 | 5.7@0.43 | 13@0.48 | 5@0.52 | 17@1.02 | 16@0.88 | 83.7@0.68 rightHand | 124@0.68 leftHand | 71.4@0.73 right |
| corteDash | 6733@0.33 | 174@0.35 | 2.0 | 57/117@0.53 | 89@0.20 / 95@0.53 | -173@0.18 | 136@0.65 / 77@0.42 | 0.1@1.33 | 16@0.07 | 25@0.07 | 18@0.32 | 45@0.32 | 39.9@0.33 rightFoot | 176@0.20 rightLowerArm | 111.4@1.38 right |
| azul | 2821@1.42 | 142@0.05 | 2.0 | 76/136@1.40 | -71@1.22 / 84@1.40 | -144@0.37 | -124@1.20 / 104@1.27 | 6.3@0.03 | 17@0.03 | 30@1.77 | 19@1.13 | 38@1.22 | 30.3@0.05 rightHand | 87@0.03 rightUpperArm | 77.0@2.40 right |
| danca | 3431@1.22 | 153@0.10 | 7.1 | 51/177@0.08 | -76@0.73 / 95@0.98 | -153@0.73 | 141@0.28 / 108@0.78 | 3.1@0.03 | 16@1.43 | 4@1.47 | 4@0.27 | 19@0.75 | 32.2@0.05 leftHand | 143@0.48 leftUpperArm | 215.3@0.87 left |
| solar | 4181@0.60 | 121@0.05 | 2.5 | 54/111@0.57 | -65@0.20 / 83@0.55 | -131@0.20 | 144@0.53 / 122@0.67 | 5.3@0.03 | 17@0.03 | 15@0.58 | 10@0.52 | 33@0.52 | 28.4@0.05 rightHand | 86@0.03 rightUpperArm | 637.5@1.60 left |
| bloqueio | 1370@0.03 | 81@0.05 | 0.4 | 0/0@0.00 | -22@1.12 / 43@0.80 | -43@1.12 | 64@0.18 / 63@0.40 | 6.2@0.03 | 18@0.03 | 25@0.38 | 20@0.03 | 96@0.03 | 30.4@0.05 rightHand | 90@0.03 rightUpperArm | 40.3@1.20 left |
| aparada | 1743@0.53 | 138@0.53 | 1.4 | 0/0@0.00 | -35@0.50 / 58@0.52 | -74@0.50 | 67@0.25 / 65@0.22 | 6.1@0.03 | 17@0.03 | 23@0.22 | 20@0.03 | 95@0.03 | 30.5@0.05 rightHand | 88@0.03 rightUpperArm | 41.2@1.30 left |
| hurt | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 21.6@0.07 rightHand | 40@0.07 rightHand | 43.9@0.22 left |
| hurtBack | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 16.9@0.08 rightHand | 47@0.07 rightHand | 46.6@0.23 right |
| hurtArmada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -67@0.33 / 47@0.37 | -50@0.37 | 28@0.08 / 56@0.33 | 0.0@0.78 | 18@0.33 | 26@0.35 | 28@0.33 | 80@0.23 | 7.4@0.25 hips | 32@0.07 rightUpperArm | 16.9@1.15 right |
| hurtBackArmada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | -57@0.38 / 43@0.58 | -48@0.90 | 33@0.10 / 64@0.42 | 0.0@0.85 | 9@0.40 | 13@0.38 | 24@0.22 | 74@0.23 | 9.1@0.28 head | 30@0.32 rightLowerLeg | 27.8@0.17 right |
| derrubada | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 13.0@0.03 rightHand | 74@0.35 rightLowerArm | 50.2@2.03 right |
| morte | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 19.8@0.07 rightHand | 44@0.07 rightHand | 22.1@0.17 left |
| idle:cabelo | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.5@0.38 leftHand | 11@1.80 leftHand | 3.7@3.60 right |
| idle:horizonte | 0@0.00 | 0@0.00 | 0.0 | 0/0@0.00 | 0@0.00 / 0@0.00 | – | 0@0.00 / 0@0.00 | 0.0@0.00 | – | – | – | – | 0.6@0.35 leftHand | 10@3.77 rightLowerLeg | 3.9@4.30 right |


## Causas do giro estranho
1. `sheathe.twirl`: o código girava a espada 2 voltas sobre a palma, com o braço parado, em cima do clipe.
2. O gerador (`espada.py`, `solve`) trocava a direção do fio por conforto do punho: a lâmina cortava de prancha ou de costas (desvio médio de 49° no combo, pior 126°).
3. Antebraço torcido além do corpo (até 173°) e cotovelo que troca de lado: ossos com 150 a 177° num só quadro.
4. A guarda era pose por IK e o golpe era clipe: a passagem em 36 ms dava um tranco em todo começo de golpe.
5. Voltas de 360° sem os pés girarem (slash4, dança, carregado) e avanço maior que a passada: pés patinando 1 a 6 m.

O que NÃO era: hemisfério de quatérnio dentro dos clipes (as chaves já eram contínuas).

## Decisões
- Clipes próprios, feitos por script. Nenhum clipe de terceiros novo.

## Bloqueios
- quaternius.com fora da rede permitida; repositórios com a biblioteca UAL2 não liberados. Seguido sem eles.

## Iterações
- M1: ferramentas, inventário, folhas, filmes e medidas de "antes".
- M2: espada presa ao punho; esgrima por plano de corte com otimizador (`esgrima.py`, `corpo.py`); troca de clipe por inércia. Fio do combo: 49° → 6° em média, pior 126° → 25° (um quadro).
- Corrida armada com a espada no ombro, golpe aéreo sem pirueta.
- Iai, dança, carregado e pés dos golpes ajustados.
- Locomoção: pé apoiado travado no chão, passo curto quando a pose foge, laço de queda alta e pouso forte.
- Porte da corrida: o braço estalava 103° no fim de cada laço (a tomada começava em alta velocidade e o vai e volta virava nesse ponto). Cortado o trecho e volta em cosseno: 2° por chave.
- Azul: o pé de trás soltava tarde para um avanço de 1 m. Fio 14/40° → 6/10°.
- Pouso do golpe aéreo: o pouso forte tocava de novo com ela já em pé. Deslize 48 → 1,9 cm.
- Queda alta e derrubada: troca de cotovelo em um quadro (69° e 74°) espalhada pelos vizinhos: 20° e 24°.
- Criaturas: interpolação cúbica monótona (antes parava em cada pose), pé apoiado em velocidade constante, `stride` medido no jogo a menos de 2% dos dados. Trote, galope, manqueira, bamboleio e pisada pesada próprios.
- Reações por lado (frente, costas, esquerda, direita), mortes próprias, morte pelas costas, vigia sem inimigo à vista, tremor do peito em corpo pesado.
- Dragões: cabeça, cauda e dedos da asa chegam depois do corpo.
- NPCs: conversa com três coreografias, cotovelo sem troca (era 48° por quadro), respiração, laços começando em pontos diferentes.
- `modelHero.update` sem listas novas a cada quadro; mesmas medidas antes e depois, custo igual (cerca de 2 ms por quadro com renderização por software na máquina de teste).

## Medidas de depois (piores valores por cena)
| cena | fio méd/pior | mão no cabo | deslize do pé |
|---|---|---|---|
| combo de 5 | 6/25° | 1,8 cm | 1,8 cm |
| iai | 3/7° | 1,0 | 2,1 |
| carregado | 4/8° | 2,1 | 2,1 |
| aéreo | 4/8° | 4,0 (durante o armar) | 1,9 |
| corte na esquiva | 5/14° | 1,2 | 2,9 |
| azul | 6/10° | 1,0 | 1,9 |
| dança | 4/15° | 3,7 (um quadro) | 1,7 |
| solar | 5/13° | 1,0 | 1,6 |
| andar, correr, parar, curva, meia-volta | – | – | 0,1 / 0,0 / 2,4 / 4,0 / 6,4 |

## Ferramentas
- `anim-sheet.mjs`, `anim-metrics.mjs` (protagonista no jogo) e `anim-criaturas.mjs` (palco das criaturas): folhas, vídeos e medidas.
- Um `timeout` deixava o Chrome aberto e afogava a máquina; `navegador.mjs` agora fecha o que abriu.

## Críticas visuais
- 1ª (graves): parada quase estática; braços em T no fim do pulo; criatura caída se levantava para morrer. Corrigidos: `weightShift`, chaves do salto em `mare.py`, `die(…, lying)`.
- 2ª (sem grave): meia-lua do golpe 4 deitada enquanto a lâmina descia na diagonal; todas passaram a seguir o plano de corte (`roll` = inclinação do plano), sem anel de 300° em corte que não gira.
- 4ª (sem grave), depois da rodada de pés e mãos: locomoção, dor, queda, golpes e combo na luta do jogo.
- 3ª (sem grave): combo, dança e investida na luta do jogo; arcos e lâmina coincidem.

## Rodada de 2026-12-25
- Pé da heroína: era comparado com o chão errado (o do corpo, não o debaixo dele). Virou apoio próprio com altura e inclinação (`sole.js`).
- Asas: a interpolação passava por direções quase opostas e virava de uma vez. Trocada por giros (quatérnios), com o lado espelhado.
- Dragão deitado: barriga, queixo e cauda foram resolvidos por conta até ficarem de 1 a 5 cm do chão. A primeira versão parecia agachada, e a cauda
  subia reta no ar: a folha do laboratório não mostrou, a captura no jogo sim.
- Transição de clipe dos inimigos: só o giro dos ossos era suavizado; o quadril mudava de altura num quadro e as patas ficavam até 1 m no ar.
  Agora a posição entra na mesma conta. O dragão leva 1,2 a 1,6 s para levantar (`ai.rise`).
- Ladeira: `footing.js` para inimigos e NPCs.

## O que ainda não é AAA / próximo passo
- Clipes feitos por script: não têm a riqueza de captura de movimento, principalmente dedos, rosto e tecido.
- Um quadro da dança com fio perto de 20°; pouso na rampa ainda desliza 4 cm.
- Números temporários por quadro, a maior parte dentro da Three.js.
- Conferir 60 fps em uma placa de vídeo de verdade.
