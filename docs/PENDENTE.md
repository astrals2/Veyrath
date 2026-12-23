# Trabalho pendente (pausado em 2026-12-22)

> **Junção de 2026-12-23:** ficaram a protagonista, os gestos e a vitrine; o combate, a espada, os inimigos e os NPCs são os da branch
> `feature/combate-aaa`. O montante, o fogo azul, os 28 NPCs em VRM, `povo.glb` e os 6 inimigos novos saíram dos arquivos do jogo e continuam na
> branch `personagem-v2` (commit `1b70b16`). Onde este texto fala deles, vale para aquela branch.

Prontos: protagonista detalhada, bestiário (18 inimigos) e os 28 NPCs. Falta o montante e a cutscene.
Refs e capturas (fora do repo): `C:\Users\gusta\Downloads\refs\gamenew-v7\`.

## 1. Montante (parcial)

> 2026-12-23: golpes refeitos em `design/blender/montante_golpes.py` (ver [progresso.md](progresso.md)). O texto abaixo descreve o estado
> anterior; falta a avaliação do usuário.

Feito: lâmina maior, combo de 3 golpes, bainha nas costas. Defeitos vistos no jogo: embainhada, a lâmina desce até
quase o tornozelo; `tackle` ergue a espada no alto em vez de ombro à frente com a lâmina de escudo. Conferir o resto
item a item. Estado atual: `golpes_parcial_3.png`, `bainha_parcial_3.png`.

### Correções do usuário (2026-12-20, depois de ver o trabalho parcial) — PRIORIDADE

Palavras dele: "Na hora de guardar está estranho, o ritmo está estranho, os efeitos também estão no meio da espada ao
invés de estarem em volta dela. Faça os movimentos mais exagerados, robustos, uma luta estilo souls like, assim:
`C:\Users\gusta\Downloads\refs\a4e44adead9f8c787c3986003630ecac.mp4`."

Anexos (também em `C:\Users\gusta\Downloads\refs\gamenew-v7\refs\`):
- `luta_0-23s.jpg` e `luta_24-47s.jpg`: quadros a cada 1 s do vídeo de referência. Extraia mais quadros do `.mp4`
  (ele tem 56 s, 30 fps, vertical 480×854) e estude os golpes quadro a quadro, sobretudo de 0 a 17 s, 24 a 27 s e
  30 a 49 s.
- `golpes_atuais_reprovados.png`: `slash1`, `slash2`, `charged` e `sheathe` como estão hoje no jogo (8 quadros por
  golpe). É o que **não** deve ficar.

#### O que a referência mostra (Monster Hunter Wilds, Great Sword; decupagem)
- **Espada enorme**: a lâmina sozinha tem quase a altura da personagem, larga e pesada. Ela domina a silhueta.
- **Base muito baixa e larga**, joelhos dobrados, peso no pé da frente no impacto. O tronco torce mais de 90° na
  preparação e desenrola no golpe. O quadril puxa a lâmina, não o braço.
- **Carga**: a espada sobe por cima do ombro e fica atrás das costas, o corpo se enrola e treme. Uma energia se
  concentra no corpo e na lâmina, cresce a cada nível e pisca forte ao atingir cada nível (12–13 s, 30–31 s).
- **Soltura** (true charged slash): um arco enorme de cima para baixo ou em diagonal. Um crescente branco
  incandescente segue o fio inteiro, da guarda à ponta (7 s, 10 s, 32 s). No acerto há uma explosão de partículas
  no ponto de contato com o monstro (8–9 s, 16 s, 34 s) e um número de dano grande.
- **A lâmina bate no chão**: pedras, poeira e terra voam (2 s, 5 s, 14 s, 33 s). Ela termina cravada ou arrastada no
  chão, e só depois a personagem a arranca e recupera. É isso que dá peso.
- **Investida de ombro** com a lâmina de chapa à frente como escudo (3–4 s, 15 s, 18–20 s).
- **Varrida baixa e larga** rente ao chão (21–24 s, 42 s), com rastro longo.
- **Ritmo de souls-like**: preparação legível e segura → golpe explosivo e rápido (2–4 quadros) → impacto que
  "morde" (hit-stop) → acompanhamento longo em que a lâmina termina longe → recuperação pesada que puxa a espada de
  volta. Cada golpe tem tempo próprio; não há golpes "picotados" em sequência sem peso.

#### Entregue no lugar dos golpes atuais
1. **Tamanho**: aumente o montante para que **a lâmina tenha quase a altura da Iara** e o total (pomo à ponta) fique
   por volta da altura dela ou um pouco mais, com a lâmina larga. A leitura de longe deve ser "espada gigante". Ajuste
   `points`, `hold`, `grip` e a bainha ao novo tamanho. Ela continua sem arrastar no chão quando embainhada com a Iara
   de pé.
2. **Guardar (`sheathe`) refeito**: hoje termina com a espada pendurada ao lado da perna. Ela tem que ir **para as
   costas**, em diagonal, com o cabo acima do ombro. A mão leva a espada por cima do ombro e a encaixa na bainha
   ou nas presilhas, com um "clac" claro (som). Sem atravessar cabeça, cabelo ou braço, e sem teleporte visível. Confira
   a espada embainhada de costas, parada e correndo. Refaça também `draw`/`iai` saindo das costas, com o mesmo
   cuidado.
3. **Ritmo novo** em todos os golpes, conforme a referência. Preparação de 0,3 a 0,6 s, legível, com o corpo
   carregando. Golpe de 0,06 a 0,12 s. `hit` no fim do golpe. Acompanhamento longo, com a lâmina terminando no chão
   ou longe do corpo. Recuperação pesada. `hitStop` de 0,10 a 0,18 s nos golpes fortes; `shake` maior. Prefira um
   combo **curto e pesado** (3 golpes + um finalizador) a cinco golpes leves. `cancel` só depois do acompanhamento.
   Use `armor` (superarmadura) durante as preparações pesadas, como no souls-like.
4. **Movimentos exagerados e robustos**: base baixa e larga, torção grande do tronco, as **duas mãos** no cabo o tempo
   todo (exceto no saque e na guarda), passo pesado à frente no impacto (`lunge`). A espada arrasta e bate no chão.
   Os golpes da lista original continuam (`slash*`, `charge` com 3 níveis, `charged`, `tackle`, `air` com `slam`,
   `dashcut`, `block`, `deflect`, `iai`, `draw`, `sheathe`), mas no estilo da referência.
5. **Efeitos em volta da espada, não no meio**: hoje o arco de fogo começa em 38% da lâmina (`fire.arc.inner` 0,38)
   e as chamas ficam deslocadas, por isso parecem "no meio da espada". Quero:
   - a energia ou aura **envolvendo a lâmina inteira**, da guarda à ponta, dos dois lados;
   - o rastro do corte **seguindo o fio inteiro**, da base à ponta (`inner` perto de 0);
   - um crescente nítido e brilhante nos golpes fortes, como na referência.

   Revise `weapon.fire` (`height`, `under`, `arc.*`, `stretch`, `lag`) ou troque por outro tratamento. Conforme o golpe,
   os impactos (`burst`, `burstAt`, `fireHit`, `attack*`) nascem no ponto em que a lâmina encontra o inimigo ou o
   chão: poeira, pedras, rachadura ou faíscas no chão onde ela bate, explosão de partículas no inimigo. Eles não
   flutuam no ar. Na carga, a energia junta no corpo e na lâmina e pisca em cada nível (`chargeLevel1–3`).
6. **Som com peso**: deslocamento de ar grave, impacto seco, lâmina raspando e batendo no chão, "clac" ao embainhar.

Confira com a prancha `scripts/sword-sheet.js` (comando no fim desta seção) e compare lado a lado com
`golpes_atuais_reprovados.png` e os quadros da referência. Se parecer igual ao reprovado, não terminou.

### O que o usuário pediu (palavras dele)

"Substituir o modelo da espada que está no jogo atualmente, e melhorar o estilo de luta dela, é uma greatsword agora,
procure por lutas de jogos com greatswords para poder se basear e deixar o melhor possível."
"Utilize essa greatsword: `C:\Users\gusta\Downloads\refs\jade_sword.glb`. Deixe a espada de um bom tamanho, é uma
greatsword, ela deve poder ficar em uma bainha nas costas da protagonista."

### O modelo

- Fonte: `C:\Users\gusta\Downloads\refs\jade_sword.glb` — "Jade Sword" de Ole Gunnar Isager
  (https://sketchfab.com/3d-models/jade-sword-e17b04ace1f6446a9d7080ffd327fb4b), **CC-BY-4.0**: pode entrar no
  repositório com crédito em `design/assets/CREDITS.md`. Um nó de malha (`polySurface10`, material `MAT_Lowpoly`),
  8.166 triângulos, eixo longo em Y (de −48 a +50 unidades, escala de centímetros/FBX), **três PNG de ~15 MB**
  (provavelmente 4096²). Reduza as texturas para ≤ 2048² (JPEG/WebP onde não houver alfa) e o `.glb` final para
  poucos MB. Não deixe o original de 44 MB em `design/assets`.
- Escala: é um **montante de duas mãos**. Tamanho conforme as correções acima: lâmina com quase a altura da Iara,
  total por volta da altura dela (confira no `iara.vrm`); cabo longo o bastante para as duas mãos com folga. Decida a medida pela leitura em
  jogo (câmera a 4 m) e pela bainha nas costas: a ponta não pode arrastar no chão com ela de pé nem atravessar as
  pernas ao correr.
- **Bainha nas costas**: modele uma bainha própria para esse montante, no estilo da espada. O código prende a bainha a um
  osso (`weapon.sheath.bone`: use `upperChest` ou `chest`, §35) e a pose dela é relativa a esse osso. Uma lâmina de
  mais de 1 m não sai de uma bainha fechada puxada pelo ombro: escolha uma solução que funcione na animação
  (bainha aberta de lado, presilhas/garras, trava magnética, o que for, desde que pareça crível). Durante `iai`/`draw`
  a espada passa da bainha para a mão em `attach` (≈0,08 s, §26): a mão direita precisa estar no cabo, atrás do ombro,
  nesse instante. Correias/arnês sobre o corpo da Iara, se usar, fazem parte do `.glb` da arma só se acompanharem o
  osso da bainha; não edite o `iara.vrm`.
- Nós do `.glb`: nomeie como quiser e declare em `weapon.nodes` (§35). Contrato §25: lâmina em +X, fio para −Y,
  `points` medidos no espaço da espada. O morph de lâmina curta (§33) é opcional.
- Remova `design/assets/weapons/nichirin.glb` e a linha dele em `CREDITS.md` (era uso pessoal; o novo modelo é CC-BY).
  Os scripts antigos (`nichirin.py`, `ajuste_saya.py`, `alongar.py`, `espada.py`) ficam, marcados no topo como
  substituídos; crie `design/blender/montante.py` (modelo + bainha + exportação) e `design/blender/montante_golpes.py`
  (clipes + `weapon.json`), determinísticos, que regeram tudo do zero.

### Estilo de luta

Referências de luta de montante: **Monster Hunter** (Great Sword: saque que já é um golpe de cima para baixo, carga em
3 níveis com o corpo enrolado, "true charged slash", investida de ombro com superarmadura que mantém a carga, guarda
com a lâmina), **Elden Ring / Dark Souls** (golpes pesados com superarmadura, ataque pulando que despenca e quebra a
postura, varridas largas), **Final Fantasy VII Remake / XVI** e **Berserk** (o peso da lâmina arrasta o corpo, giros
de 360°, a espada pousa no ombro entre golpes), **Devil May Cry** (encadeamento fluido, lançar e girar).
Princípios: antecipação clara (o peso se vê antes do golpe), o corpo inteiro gira e o quadril puxa a lâmina, arco
enorme, impacto que "morde" (hit-stop maior que o da katana), acompanhamento longo em que a lâmina termina longe e o
próximo golpe nasce desse ponto (momento), pés plantados e base larga, recuperação legível. Pesado, mas nunca lento a
ponto de travar: o jogador precisa sentir controle.

### Entregue (`design/character/weapon.json`, clipes de corpo inteiro)

1. **Pegada** de montante: duas mãos no cabo (`twoHanded` com início negativo nos golpes de duas mãos, §33), dedos
   envolvendo sem atravessar (`weapon.grip`, `weapon.hold`), mão livre natural nos poucos momentos de uma mão.
2. **Guarda e corrida** (`guard`, `carry`): pose de quem carrega peso (por exemplo, lâmina apoiada no ombro ou baixa à
   frente). `carrySpeed` (§35) entre 0,7 e 0,9.
3. **Saque e guarda na bainha**: `iai` (sai das costas cortando), `draw`, `sheathe` (volta para as costas).
4. **Combo** curto e pesado (3 golpes + finalizador, ritmo das correções acima), cada golpe com identidade: corte
   vertical que crava no chão, varrida baixa e larga, subida diagonal ou giro de 360° (`arc: 360`), finalizador com
   impacto no chão (`burst`). Preencha `range`, `arc`, `armor` (superarmadura nas preparações), `lunge`, `knock`,
   `hitStop` (0,10–0,18 nos fortes), `shake`, `recover`, `cancel` (§32, §35).
5. **Carga em níveis**: `charge` com `levels` (3 tempos, §35) e superarmadura; a pose de carga fica mais tensa a cada
   nível. `charged`: o golpe mais forte do jogo, com `burst`.
6. **Investida** `tackle` (§35): ombro à frente, lâmina como escudo, `armor` cobrindo tudo, `lunge` de 1–2 m.
7. **Ataque aéreo** `air` com `slam` (§35): despenca e crava no chão, `arc: 360`, onda de choque em `burst`.
8. `dashcut` (saindo da esquiva), `block` (lâmina de chapa à frente, a mão esquerda apoiada na lâmina) e `deflect`.
9. **Efeitos** em `design/vfx/presets.json`: refaça `attack1`–`attack5`, `iai`, `charged`, `airSlash`, `block`,
   `deflect` e os `burst` para o montante, e crie os eventos novos do §35 `chargeLevel1`, `chargeLevel2`, `chargeLevel3`,
   `tackle`, `armorHit`. O fogo atual (`weapon.fire`, §32) foi feito para a katana: decida se a lâmina de jade continua
   com fogo, troca de cor/energia ou fica sem; o que escolher precisa combinar com o modelo e ler bem de dia sobre grama.
10. **Sons** em `design/sfx/sounds.json` (+ arquivos novos em `design/assets/sounds/` se precisar): golpes pesados com
   deslocamento de ar grave, impacto, `chargeLevel` (o código toca mais agudo a cada nível), `tackle`, `armorHit`,
   saque e guarda nas costas.

Os clipes podem ir num arquivo novo ou substituir `espada.glb`; mantenha `hero.json` e `weapon.json` coerentes.

### Conferência obrigatória

- Provas no Blender de cada golpe em sequência (frente, lado e câmera do jogo por trás) e das mãos no cabo de perto.
- No jogo (servidor ligado): `SHOT_GPU=1 SHOT_EVAL="window.__moves=['slash1','slash2','slash3'];$(cat scripts/sword-sheet.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.3&mode=idle" saida.png`
  para todos os golpes, e `?autotest=2.3&mode=run&cam=180` para ver a espada embainhada nas costas correndo.
- `npm run validate:design` e `npm test` precisam passar.

## 2. Cutscene (não começada)

### O que o usuário pediu (palavras dele)

"Irá fazer uma cutscene para que seja implementada no jogo futuramente, deixe ela apenas como um vídeo por enquanto."
"Quero que replique algo nesse estilo: `C:\Users\gusta\Downloads\refs\cutscene.mp4`, use a personagem principal do
jogo e não deixe de detalhar, baseie-se nessa cutscene, não replique exatamente ela."

### A referência (extraia quadros do vídeo e estude-o inteiro; quadros a cada 1 s anexados)

`cutscene.mp4`: 576×1024 (vertical, TikTok), 30 fps, 35 s; a cena de jogo ocupa ~31 s numa faixa horizontal
letterbox, com legenda e marca d'água do TikTok por cima (ignore-as). Pranchas: `cutscene_0-23s.jpg` e
`cutscene_24-35s.jpg` em `C:\Users\gusta\Downloads\refs\gamenew-v7\refs\`.

Decupagem:
| tempo | plano |
|---|---|
| 0–2 s | close extremo dos olhos sob a aba do chapéu, luz quente e baixa, quase imóvel |
| 3–5 s | primeiro plano 3/4, o personagem parado; pétalas vermelhas e brasas girando, névoa, lago ao fundo |
| 6 s | plano geral: figura minúscula de pé num lago raso imenso, névoa, pétalas ao vento |
| 7 s | uma relíquia (sino/lanterna) suspensa sobre a água, puxada por energia violeta-avermelhada |
| 8 s | perfil por cima do ombro: chapéu, espada nas costas; ele ergue o olhar |
| 9–10 s | plano geral: dispara correndo sobre a água, respingos; céu vermelho em chamas acima |
| 11–12 s | plongée (de cima): o passo abre na água uma ondulação em forma de rosa; câmera lenta; pétalas |
| 13–15 s | contra-plongée por trás, no meio da corrida; ao longe um poste/santuário com a relíquia; chama vermelha sobe |
| 16–17 s | salto horizontal pelo ar rumo ao poste, capa esvoaçando, câmera lenta |
| 18–22 s | macro: a mão enluvada alcança a relíquia ornamentada; uma esfera de aura vermelha se expande; tempo congela |
| 23–25 s | corte seco para um mundo frio e azul: flores de cristal luminosas, uma rachadura branco-azulada explode no ar e estilhaça; silhueta |
| 26–28 s | close de perfil em clave baixa, cabeça baixa, cabo da espada sobre o ombro, respiração |
| 29–31 s | de costas, diante de uma flor/cristal vermelho gigante brilhando, silhuetas de pagodes, água vermelha; fim |
Linguagem: letterbox cinemascope, rampas de câmera lenta, profundidade de campo rasa, muitas partículas (pétalas,
brasas, névoa), contraste vermelho × azul-petróleo, planos curtos e um respiro silencioso antes do clímax.

### Entregue

1. Um **roteiro original** (`design/cutscenes/despertar/roteiro.md`, decupado plano a plano com tempo, lente, câmera,
   ação, luz, som) inspirado na estrutura e na linguagem da referência, **sem replicá-la**: outra história, outros
   lugares, outra relíquia, ligados a este jogo (a Iara é a "cartógrafa da aurora"; o mundo tem o Templo das Quatro
   Fontes com um lago que "devolve as vozes de quem se afogou", a queda de uma estrela, a Mina de Sal Violeta, a
   Coroa Partida, o Farol do Pavio Azul — leia `design/world/locations.json` e `design/game/npcs.json`). Duração
   **30 a 45 s**, 12 a 18 planos. Pode renomear a pasta se o título mudar.
2. **A protagonista** de verdade: `assets/characters/iara.vrm` (versão detalhada atual) com o **montante de jade
   na bainha das costas** (`assets/weapons/`, seção 1) e, se o roteiro pedir, empunhado. Use as expressões VRM
   (piscar, olhar) e os spring bones (cabelo e roupa ao vento, na corrida e no salto: simule e asse no Blender).
   "Não deixe de detalhar": closes de rosto, olhos e mãos aguentam a tela inteira.
3. **Cenário, luz e efeitos** próprios da cutscene, no estilo visual do jogo (anime, cel-shading) levado ao nível
   cinematográfico: água com reflexo e ondulação, névoa volumétrica, partículas, bloom, gradação de cor.
4. **Som**: trilha e efeitos sincronizados (água, passos, vento, tecido, aura, estilhaço, silêncio dramático), mixados
   no próprio vídeo. Crie os sons você mesmo (síntese/gravação própria) ou use material CC0/CC-BY com crédito.
5. **Arquivos** em `design/cutscenes/despertar/`:
   - `despertar.mp4`: 1920×1080, 24 fps (ou 30), H.264 + AAC, letterbox 2,39:1 dentro do quadro 16:9; ≤ 80 MB.
   - `roteiro.md` (item 1) e `quadros/` com um still em PNG por plano (≤ 1280 px).
   - `despertar_cena.glb`: a câmera animada (com nome e lente por plano) e a animação da Iara, para que o Claude possa
     tocar a cutscene dentro do jogo no futuro. Mesmo esqueleto/nomes de ossos do `iara.vrm`.
   - O script `design/blender/cutscene_despertar.py`, determinístico, que monta a cena e renderiza o vídeo do zero a
     partir dos assets do repositório (registre no topo o que lê e escreve). Não comite `.blend` (grande demais);
     se precisar, guarde fora do repositório e anote o caminho no `roteiro.md`.
   - Créditos de qualquer material externo em `design/assets/CREDITS.md`.

### Restrições

- Não altere nada que o jogo carrega (`design/*.json`, `design/assets/**` exceto `CREDITS.md`): a cutscene é só vídeo
  por enquanto. A pasta `design/cutscenes/` não é lida pelo jogo.
- Proporção, rosto, cabelo, roupa e espada iguais aos do jogo: quem jogar precisa reconhecer a Iara.

### Conferência obrigatória

- Antes do render final, renderize os stills de todos os planos, olhe-os, corrija composição, luz, mãos e
  interpenetrações (cabelo × bainha, mão × relíquia, pés × água). Depois renderize uma prévia em baixa resolução,
  assista (extraia quadros a cada 0,5 s e confira), e só então o final.
- Confira o `.mp4` final: duração, resolução, áudio presente e sincronizado.
- `npm run validate:design` precisa continuar passando.
