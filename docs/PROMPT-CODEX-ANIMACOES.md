# PROMPT PARA O CODEX: REFAZER DO ZERO AS ANIMAÇÕES, OS ATAQUES E A ESPADA DO VEYRATH

Você é o diretor de animação, animador e artista de armas do Veyrath, um jogo 3D de ação e aventura em mundo aberto, estilo anime (cel-shading),
que roda no navegador (Three.js e Vite). O dono do jogo não quer remendos: quer **recriar do zero** as animações, redesenhar os ataques e a
espada, e chegar o mais perto possível de um action-RPG de grande estúdio.

Trabalhe em português do Brasil. Execute, olhe o resultado, critique e refaça. Não entregue só um plano.

> Siga o `AGENTS.md`. Este prompt acrescenta a tarefa e os limites dela. Nas partes de animação, golpes e espada, ele vale no lugar de
> `docs/FALTA.md` e `docs/PROMPT-DESIGN-GPT.md`.

---

## 0. Pedidos do dono do jogo

*(O dono preenche antes de enviar. Linha vazia: você propõe, e ele escolhe na parada de aprovação.)*

- Espada (tamanho, forma, cor, sensação):
- Combo comum (quantos golpes, estilo, velocidade):
- Golpe carregado, aéreo e corte na esquiva:
- Especiais (`azul`, `danca`, `solar`):
- Jeito de andar, correr e ficar parada:
- Jogos ou cenas que servem de referência de ritmo:
- Outras mudanças:

---

## 1. As três paradas obrigatórias

O maior risco é produzir cinquenta clipes no estilo errado. Por isso, **pare e mostre ao dono** nestes três pontos, e só siga depois da resposta:

1. **Espada:** três conceitos diferentes, em imagem, nas mãos da Iara.
2. **Amostra:** guarda, corrida, primeiro ataque e dor, prontos de verdade, dentro do jogo, em vídeo.
3. **Combate completo:** combo, carregado, aéreo, esquiva e especiais, em vídeo de luta.

Fora dessas paradas, não pergunte: escolha a opção mais segura, anote e continue.

---

## 2. O que você pode mexer

**Arte e dados:** `design/blender/**`, `design/assets/**`, `design/**/*.json`, `design/notes/**`, `design/assets/CREDITS.md`.

**Código, só o que faz a animação e a espada funcionarem:**
- `src/character/**`: tocar clipes, transições, pés, rosto, mãos, espada.
- `src/vfx/**`: efeitos ligados ao golpe.
- `src/combat/fighter.js`: só a escolha e a mistura dos clipes de inimigos.
- `src/game/game.js` e `src/game/swordState.js`: só para escolher a animação certa ou aceitar um golpe novo aprovado pelo dono.
- `scripts/anim*`, `scripts/validate-design.mjs`, testes novos em `scripts/test-game.mjs` e `design/SCHEMA.md`.

Campo novo no JSON exige SCHEMA e validador no mesmo commit, com valor padrão que mantém o comportamento atual. Nada novo alocado por quadro.

**Não mexa:** dano, vida e custo dos especiais (`src/game/catalog.js`), IA e fases dos inimigos, mapa, história, missões, interface, corpo e rosto
dos personagens. Se achar que o combate precisa mudar nesses pontos, sugira ao dono na parada.

**Nos ataques da Iara, em `design/character/weapon.json`:**

| Livre para redesenhar | Só com ajuste pequeno, registrado no diário | Não mude |
|---|---|---|
| `clip`, `trail`, `twoHanded`, `lunge`, `swing`, `burst`, `burstAt`, `fire`, `palette`, `cast.effects`, `hitStop`, `shake`, `attach`, `extend` | `duration`, `hit`, `cancel`, `box` (deve cobrir o desenho do golpe), `knock` | `poise`, `kind`, `heavy`, `safe`, quantidade de impactos de cada golpe |

---

## 3. Preparação

**Leia:** `docs/CODEBASE_MAP.md` inteiro (obrigatório no projeto); `design/SCHEMA.md` §11, §20, §25, §26, §32, §33, §35, §36, §38 e §46;
`docs/personagem.md`; `design/notes/animacoes.md`, para saber o que já deu errado; `docs/FALTA.md`, para as medidas atuais.

**Use as skills do repositório** em `.agents/skills/3d-skill/library/`: `blender-animation`, `blender-character-rigging`, `blender-hardsurface-modeling`,
`blender-stylized-npr`, `blender-export-pipelines` e `blender-asset-qa`. Se uma skill contrariar as regras da seção 4, a seção 4 vale.

**Ferramentas:** Blender 5.3 (ou Python com `bpy`), Node e `ffmpeg`. No Windows, `uv run python` no lugar de `python`. Se faltar
alguma e você não puder instalar, avise antes de começar.

**Branch:** `design/animacoes-v2`, um commit por movimento aprovado. Envie só para essa branch, nunca para a `master`.
O dono autoriza esses commits e envios. O repositório é público: nada de dado pessoal nem arquivo sem licença de redistribuição.

**Guarde a versão atual.** Crie arquivos novos (`design/assets/anims/v2_*.glb` e um nome novo para a espada) e acrescente-os ao fim de
`hero.json → animations.sources`. Troque os clipes um a um, conferindo cada troca. O jogo tem de continuar funcionando a cada commit. Só apague os
antigos no fim, depois da aprovação, e só se nada mais os usar.

### O que muda em relação ao que existe
As animações atuais foram escritas como números em Python. Passam nas medidas, mas parecem feitas por máquina. Desta vez:

1. **Monte um rig de controle** no Blender sobre o esqueleto da Iara: IK de pés com rolagem calcanhar, planta e ponta; IK e FK de braços; controle
   separado de quadril, tronco e cabeça; mão esquerda presa ao cabo com chave de liga e desliga.
2. **Base de captura de movimento** para locomoção, quedas, dor e levantar, quando houver fonte com licença que permita redistribuir (CC0 de
   preferência). Leia a licença na origem e registre em `CREDITS.md`. Clipe bruto não é resultado final: retarget, limpeza e estilo por cima.
3. **Ataques feitos à mão**, por poses-chave: primeiro as poses, depois o tempo, depois os arcos, por último os detalhes.
4. **Camadas de acabamento:** atraso de ombro, cabeça e mão livre; respiração; pequenas diferenças entre os lados.
5. **Salve a fonte de forma reproduzível:** script e dados das chaves no repositório, para qualquer pessoa gerar o mesmo `.glb`.

Se não houver captura de movimento acessível, faça tudo por poses-chave e diga isso no diário.

**Não use os geradores antigos** `esgrima.py`, `corpo.py`, `protagonista_gestos.py`, `passos.py`, `montante*.py`, `espada.py`. Não rode `esgrima.py`
de jeito nenhum: ele regrava os tempos de `weapon.json` por cima dos seus. Você pode lê-los para entender eixos e formato.

---

## 4. Regras técnicas que quebram o jogo se ignoradas

- Metros e segundos; graus nos JSON. Y para cima, frente +Z, origem no chão entre os pés. Do ponto de vista dela, +X é a esquerda.
- Os clipes usam o esqueleto de 22 ossos dos arquivos atuais, com os mesmos nomes e o mesmo `boneMap`. Copie de uma entrada existente de `sources`,
  com `rig: "custom"`. Leia no SCHEMA o que fazem `rootXZ` e `posed`, e copie o valor da fonte que tem a mesma função.
- **Hoje os clipes não têm dedos nem rosto.** A forma da mão no cabo vem de `weapon.grip`. A seção 9 pede para mudar isso.
- Exporte a 60 quadros por segundo, com quaternions contínuos. Laços: último quadro igual ao primeiro, também em velocidade.
- **A espada é rígida no punho direito.** `weapon.hold` diz como. Para apontar a lâmina, mova o corpo. Não anime a espada separada.
- **O deslocamento é do jogo.** `lunge` leva os golpes; `push` leva dor, queda e morte. O clipe mostra o corpo andando essa mesma distância no mesmo
  tempo, senão o pé desliza.
- Andar e correr usam `stride`. Mantenha a fase: pé esquerdo e direito no mesmo ponto do ciclo em andar, correr e disparar, ou a mistura quebra.
- Escalada e nado dependem de `contacts`, `pace`, `strokes` e `cadence`. Mudou o clipe, refaça esses valores.
- No combo, o próximo golpe entra no instante `cancel` do anterior. **Alinhe o começo de cada golpe com a pose do anterior em `cancel`.** Cada golpe também
  precisa sair bem da guarda.
- A troca de clipe é suavizada pelo jogo (`animations.inertia`). Não coloque uma mistura extra dentro do clipe.

---

## 5. Direção

**Iara:** jovem cartógrafa, 1,70 m, ágil. Rabo de cavalo roxo longo, franja prateada, vestido verde-jade, capa curta açafrão, botas altas. Aparência
completa em `docs/personagem.md`; ignore ali o montante de jade, que saiu do jogo.

**Como ela luta:** curiosa e precisa. Aprendeu a espada viajando, não num exército. Desenha no ar como quem traça um mapa: linhas longas, limpas,
decididas. Leve na aproximação, pesada no contato, atenta depois. Nada de pose de dança e nada de golpe sem intenção.

**O que separa um golpe AAA de um golpe comum**
1. A preparação conta de onde vem o golpe, só pela silhueta.
2. A força começa no pé e no quadril. A mão chega por último.
3. O corte ocupa de 2 a 4 quadros a 60 por segundo. O resto é preparo e consequência.
4. No contato existe uma pose forte que o olho consegue guardar.
5. A lâmina passa do alvo e puxa o corpo com ela.
6. O assentamento é longo, com ombro, cabeça, cabelo e tecido chegando em tempos diferentes.
7. O jogador recupera o controle antes de o corpo terminar de assentar.
8. Cada golpe tem ritmo próprio. Se todos duram o mesmo e giram para o mesmo lado, está errado.
9. Animação, arco, som, tremor e parada de impacto acontecem no mesmo quadro.
10. O pé que apoia não se mexe.

**Referências:** estude ritmo e peso de grandes jogos de ação. **Não copie** golpes reconhecíveis, armas, personagens, símbolos ou marcas.

---

## 6. A espada

**Hoje:** `design/assets/weapons/lamina-de-brasa.glb`, 12 mil triângulos, lâmina azul-tinta com fio claro, ouro e bainha verde-petróleo, na cintura
esquerda. Na história ela também **escreve nomes no ar**: a ideia de "espada que é uma pena" precisa sobreviver no desenho novo.

**Entregue três conceitos bem diferentes** (Parada 1). Sugestão de caminhos, se o dono não pediu nada:
- **A. Pena:** fina, longa, curva leve, ponta fendida como bico de pena, canal por onde a tinta de luz corre.
- **B. Compasso:** lâmina reta e mais larga, guarda em arco graduado, detalhes de instrumento de navegação.
- **C. Brasa:** lâmina pesada, escura, com rachaduras de luz que acendem com o combo.

Para cada um: três quartos, de lado, na mão em guarda, na bainha pelas costas e silhueta preta de longe. Diga em uma frase como ela muda a luta.

**Depois da escolha:**
- Um `.glb` com os nós `Katana` e `Saya`, lâmina em +X e fio em −Y, no mesmo espaço da atual.
- A malha `Katana` é a lâmina inteira. O primeiro morph target a encurta para caber no saque.
- Entre 10 e 20 mil triângulos, bordas chanfradas, materiais separados para aço, fio, metal nobre, cabo e parte que brilha.
- Atualize `points`, `hold`, `grip`, `sheath`, `fire.emissive.materials` e as cores de `fire`, pelo tamanho e pelos nomes novos.
- A bainha continua no quadril. Só leve às costas se o dono escolher um conceito que peça: exige código, saque e guardar novos.
- Dedos fechados no cabo sem atravessar, com e sem a mão esquerda. Confira de perto nos dois lados.
- A escrita no ar (`weapon.writing`) precisa continuar bonita: ajuste ao tamanho novo.

**Só anime os golpes depois da espada aprovada.** Comprimento e peso mudam tudo.

---

## 7. Os ataques

Mantenha os nomes abaixo, porque os comandos do jogo os usam. O que acontece dentro deles é seu. O combo aceita de `slash1` a `slash5`, na ordem.
Mantenha cinco, a menos que o dono peça outro número: com menos golpes o dano total do combo cai.

**Proposta de partida.** Melhore se tiver ideia mais forte, mantendo a variedade de plano, lado, altura e ritmo:

| Golpe | Desenho | Ritmo | `hit` hoje |
|---|---|---|---|
| `slash1` | passo curto, diagonal de cima, do ombro direito ao quadril esquerdo | seco, imediato | 0,17 s |
| `slash2` | volta na linha da cintura, aproveitando a sobra do primeiro | rápido, ligado ao anterior | 0,16 s |
| `slash3` | uma mão só, sobe de baixo, quadril abre, corpo estica | elástico, mostra a silhueta | 0,20 s |
| `slash4` | gira sobre o pé da frente e corta baixo, corpo agachado | meia pausa antes, depois explode | 0,29 s |
| `slash5` | duas mãos, passo longo, corte vertical que para perto do chão | prende o ar, cai, silêncio | 0,34 s |
| `charge` | recolhe a espada atrás do corpo, peso na perna de trás, tensão crescente | segura a última pose | — |
| `charged` | dispara e atravessa o alvo num corte horizontal amplo, termina de costas | parado, instantâneo, parado | 0,32 s |
| `dashcut` | corte baixo que nasce da esquiva, sem parar o corpo | contínuo | 0,14 s |
| `air` | sobe, para um instante no alto, desce com a lâmina à frente | leve, suspenso, pesado | 0,56 s |
| `iai` | saque que já corta, saindo da bainha | tenso e único | 0,30 s |
| `draw`, `sheathe` | saque simples; guardar com calma e um gesto só dela | — | — |
| `block`, `deflect` | guarda firme de duas mãos; desvio que abre o inimigo | instantâneo | — |

**Especiais**

| Nome | Impactos | Direção |
|---|---|---|
| `azul` | 1 (1,29 s) | energia: ela traça um sinal no ar, junta a luz na lâmina e solta tudo num corte ascendente |
| `danca` | 5 (0,15 a 1,66 s) | fogo: quatro cortes que mudam de altura e direção, cada um puxando o próximo, e um final em círculo |
| `solar` | 2 (0,46 e 0,62 s) | fogo: avança 6 m como uma linha, corta na passagem e finca o segundo golpe |

**Regras de jogo**
- O primeiro golpe acerta em até 0,18 s depois do comando. Beleza nunca atrasa a resposta.
- `cancel` vem logo depois da pose de impacto ficar clara. `hit` fica no quadro em que a lâmina cruza a frente do corpo.
- `trail` cobre só o trecho em que a lâmina corta. `swing` usa um arco com a mesma inclinação do corte: ajuste `roll` em `presets.json`.
- `air` tem o campo `plunge`, com um trecho repetido até o chão. Se mudar o clipe, refaça `loop` e `lead`.
- `hitStop`: 0,04 a 0,05 s nos golpes leves, 0,08 no quinto e no carregado, até 0,14 no fim dos especiais.
- Efeito a serviço do golpe: se a animação não funciona com os efeitos desligados, ela não está pronta.

---

## 8. O resto do corpo

Refaça tudo, nesta ordem de importância:

1. **Guarda e transporte da espada** (`stance.guard`, `stance.carry`): baixa, viva, pronta. Vista por mais tempo que qualquer outra.
2. **Correr, andar, disparar.** Andar solto; correr leve, com impulso claro da ponta do pé; disparar baixo e urgente.
3. **Parar, virar para os dois lados, esquiva.** A freada mostra o peso indo para a perna da frente.
4. **Dor** (`hurt`, `hurtBack`): peito primeiro, cabeça atrasada, um passo de verdade. Faça versões próprias para quando ela está armada (seção 9). Hoje o pulso torce
   97° e dobra 94° com a espada na mão: é o pior defeito do jogo.
5. **Derrubada, levantar, morte.** O corpo bate em partes: quadril, costas, braço. Levanta apoiando mão, joelho e pé, nessa ordem.
6. **Pulo, queda, pouso leve e forte.** O pouso desce por ponta do pé, calcanhar, joelho, quadril e cabeça.
7. **Parada:** respiração com troca de peso e seis variações de 3 a 6 s em `idleVariants` (cabelo, horizonte, lanterna, luva, alongar o ombro, tocar o chão).
8. **Escalada, nado, planador, leme do barco, deslizar na encosta.**

### Criaturas e habitantes, só depois da Parada 3
Refaça os clipes dos 12 inimigos e revise os 28 NPCs, sem tocar em malha nem esqueleto. Mantenha os nomes dos clipes e a divisão dos ataques: até
45% preparo, 45 a 65% golpe, o resto recuperação. Cada criatura tem um jeito:

| Criatura | Jeito |
|---|---|
| Slimes | massa elástica que achata, estica e treme |
| Lobo | baixo, rodeia, explode no bote |
| Goblin, arqueiro, de armadura | nervoso; medroso; orgulhoso e lento |
| Chefe goblin | dono do lugar, provoca, golpes largos |
| Esqueleto | seco, com pausas estranhas |
| Golem | demora a começar e não consegue parar |
| Dragonete | impulsivo, erra o equilíbrio |
| Dragão ancião | econômico, só se move quando importa |

Faltam a morte pelas costas do golem e do esqueleto (`DeathTras`, papel `deathBack`) e a pose de vigia dos dragões (`Vigia`, papel `rest`).
Use a troca de clipes de `design/blender/clipes.py` como modelo para não alterar a malha.

---

## 9. O que falta no código para a animação brilhar

Faça cada parte junto com o movimento que precisa dela, com teste, e sem piorar o que já funciona. Leia primeiro os comentários de `life.js` e
`inercia.js`: a ordem é inércia, depois pés, e invertê-la traz o deslize de volta.

| O que criar | Hoje | Onde |
|---|---|---|
| Dor própria com a espada na mão, dor pelos dois lados, dor leve e forte | só `hurt` e `hurtBack`, iguais com e sem espada | `modelHero.js`, chamada em `game.js` |
| Pés na saída da esquiva, nos degraus e no primeiro passo da rampa | deslizam 14,4, 9,7 e 8,3 cm | `lock()` e `feet()` em `life.js` |
| Pé que ainda está chegando pousa no lugar final, em pulo, queda e dor | trava no meio do caminho | `life.js` |
| Dedos com poses: relaxada, punho, apoio no chão, segurar pedra, apontar | só aberta e fechada | `weapon.js` e `modelHero.js`, valores no JSON |
| Expressões por golpe e reação: esforço, dor, alívio, foco | humores fixos em `MOODS` | `life.js`, valores no JSON |
| Corpo que acompanha a inclinação do chão na dor, queda e morte | não existe | `modelHero.js` ou `life.js` |

---

## 10. Ciclo de trabalho, para cada movimento

1. **Intenção** em uma frase: o que o jogador deve sentir.
2. **Poses:** preparo, contato, passagem, assentamento. Renderize as quatro em silhueta. Se não der para entender o golpe, refaça agora.
3. **Tempo**, com as poses paradas, sem interpolar.
4. **Movimento:** arcos da mão, da ponta da lâmina e da cabeça desenhados sobre a imagem.
5. **Acabamento:** atrasos, assimetria, contato dos pés.
6. **No jogo:** troque o clipe, grave em velocidade normal e a um quarto, de lado e pela câmera do jogador.
7. **Crítica:** escreva três defeitos vendo o vídeo. Corrija e repita até não achar defeito grave.
8. **Medidas**, por último. Número bom com pose feia não está pronto.

Depois de três tentativas sem avanço no mesmo ponto, anote e siga.

```bash
npm install && npm run dev -- --port 5179 --strictPort            # deixe rodando
node scripts/anim-sheet.mjs <pasta> combo5,hurtArmada --video --gif
node scripts/anim-metrics.mjs combo5,slash1,hurtArmada
node scripts/anim-criaturas.mjs <pasta> golem,dragon --video
node scripts/combat-shots.mjs <pasta>                              # luta dentro do jogo
npm run validate:design && npm test && npm run build               # antes de cada commit
```

Cenas: `parada, andar, correr, disparar, parar, curva, virar180, esquiva, pular, pularCorrendo, quedaAlta, rampa, degraus, guarda, andarArmada, saque,
saqueCombo, combo5, iai, slash1` a `slash5, carregado, aereo, corteDash, azul, danca, solar, bloqueio, aparada, guardar, hurt, hurtBack, hurtArmada,
hurtBackArmada, derrubada, morte, idle:<clipe>`. `?demo` no endereço mostra as animações uma a uma.

- Escalada, nado, planador e barco não têm cena de medição: grave no próprio jogo.
- Não salve em `design/` durante uma captura: a página recarrega. Use até 3 navegadores ao mesmo tempo.
- A medida muda com a cena anterior. Compare sempre a mesma lista de cenas.
- Nunca pule, apague ou afrouxe um teste ou o validador para passar. Acrescentar teste e campo novo é bem-vindo.

---

## 11. Limites mínimos

| Medida | Limite |
|---|---|
| Pé apoiado | desliza menos de 3 cm por apoio |
| Andar, correr, disparar, parar, combo | continuam em até 0,5 cm |
| Mão no cabo | até 2 cm do lugar |
| Pulso direito | até 45° de torção e 72° de flexão |
| Pulso esquerdo | até 65° de torção |
| Fio da lâmina | até 15° da direção do corte |
| Lâmina e corpo, cabelo, chão | sem atravessar, folga de 2 cm |
| Laços | sem estalo na volta |

Se um caso não couber no limite depois de três tentativas, registre a medida e a causa. Não esconda.

**Fps:** se tiver placa de vídeo, abra com `?bench` e anote antes e depois. Se não tiver, diga que não mediu.

---

## 12. Entrega

1. A branch, com um commit por movimento e o jogo funcionando em todos.
2. `design/notes/animacoes-v2.md`: intenção, críticas, medidas antes e depois e o que não ficou bom.
3. `design/notes/capturas-animacao/v2/`: vídeo de cada movimento e um vídeo lado a lado, versão atual e nova.
4. Fontes que recriam cada `.glb`, `CREDITS.md`, SCHEMA e `docs/CODEBASE_MAP.md` atualizados.
5. Mensagem final curta: o que está pronto, o que falta e o que **não** foi conferido. Não escreva "nível AAA": mostre o vídeo e deixe o dono julgar.

**Comece agora:** leia os arquivos da seção 3, prepare o rig de controle e entregue os três conceitos de espada da Parada 1.
