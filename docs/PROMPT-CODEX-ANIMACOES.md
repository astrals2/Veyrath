# VEYRATH: ANIMAÇÕES, ATAQUES E ESPADA REFEITOS DO ZERO

Tarefa para o Codex com GPT-6.3 Astra em **modo persistente**. Leia este arquivo inteiro antes de agir e releia as partes 1 e 2 sempre que o
contexto for resumido.

| Parte | Conteúdo |
|---|---|
| 0 | Como o dono inicia e o que ele preenche |
| 1 | Meta, prova de conclusão e quando parar |
| 2 | Como trabalhar por muitas horas |
| 3 | Limites do que pode mudar |
| 4 | Direção de animação |
| 5 | Espada |
| 6 | Ataques, golpe a golpe |
| 7 | Corpo inteiro, criaturas e habitantes |
| 8 | Código que falta |
| 9 | Contrato técnico |
| 10 | Revisão: como olhar, medir e dar nota |
| 11 | Marcos |
| 12 | Referências pesquisadas |

---

## 0. Para o dono do jogo

**Mensagem para colar no Codex**, com o GPT-6.3 Astra e o modo persistente ligado:

```text
/goal Execute docs/PROMPT-CODEX-ANIMACOES.md até a condição de conclusão da parte 1. Você está autorizado a editar os arquivos da parte 3, rodar
Blender, Node, ffmpeg, testes e o jogo local, baixar movimento com a licença da parte 9, criar a branch design/animacoes-v2, fazer commits nela e
enviá-la ao GitHub. Não envie para a master. Não espere minha aprovação entre os marcos: decida, registre no plano e continue. Vou corrigir o rumo por
mensagem quando precisar.
```

**Seus pedidos.** Preencha o que tiver opinião. Linha vazia quer dizer "decida você".

- Espada (tamanho, forma, cor, sensação):
- Combo comum (quantos golpes, estilo, velocidade):
- Carregado, aéreo e corte na esquiva:
- Especiais (`azul`, `danca`, `solar`):
- Jeito de andar, correr e ficar parada:
- Referências de ritmo (jogos, cenas, vídeos):
- O que você não quer ver de jeito nenhum:

---

## 1. Meta

**Resultado:** quem abre o Veyrath sente que a Iara tem peso, intenção e personalidade, e que cada golpe responde na hora e acerta com força. As
animações, os ataques e a espada atuais são substituídos por versões novas, feitas do zero, sem perder nada do que o jogo já faz.

O jogo é um action-RPG 3D em mundo aberto, estilo anime (cel-shading), no navegador, com Three.js e Vite.

**A tarefa só está concluída quando tudo isto for verdade, com prova em arquivo:**

1. Todo papel de animação da Iara listado nas partes 6 e 7 usa clipe novo. Um script lista papel, arquivo e clipe, e nenhum aponta para os antigos.
2. A espada nova está no jogo: na mão, na bainha, no saque e na escrita no ar.
3. Os 12 inimigos têm clipes novos e os 28 habitantes foram revisados.
4. Todas as medidas da parte 10 estão no limite, ou têm exceção registrada com causa e três tentativas.
5. Cada movimento tem nota 3 ou mais em todos os critérios da parte 10, dada **depois** de assistir ao vídeo dentro do jogo.
6. `npm run validate:design`, `npm test` e `npm run build` passam, e a versão construída abre em `npx vite preview` sem erro no console.
7. O custo por quadro não piorou mais de 5% em relação à versão antiga, medido na mesma máquina.
8. Existe um vídeo lado a lado, antigo e novo, de cada movimento da Iara.

Achar que está pronto não é prova. Um teste passando não prova que a animação é boa, e um vídeo bonito não prova que o pé não desliza.

**Pare antes disso só se:**
- faltar algo que você não consegue obter e que trava **todos** os itens restantes, como o Blender não instalar;
- o limite de uso acabar. Nesse caso deixe a branch enviada, o jogo funcionando e o plano dizendo o próximo passo.

Se um item travar, registre e vá para outro. Primeira versão pronta não é motivo para parar: volte ao pior item da lista de notas e melhore.

---

## 2. Como trabalhar por muitas horas

### O plano vivo
Crie `design/notes/animacoes-v2/PLANO.md` antes do primeiro arquivo de arte. Quem ler só esse arquivo tem de conseguir continuar o trabalho. Seções:

- **Agora:** o que está em andamento e o próximo passo exato.
- **Progresso:** cada movimento, com estado (`intenção`, `poses`, `tempo`, `movimento`, `no jogo`, `aprovado`), notas, medidas e commit.
- **Decisões:** o que escolheu, por quê e o que descartou.
- **Descobertas:** o que surpreendeu, com a prova.
- **Bloqueios:** o que tentou três vezes e não saiu.
- **Resultado:** ao fim de cada marco, o que ficou bom e o que ainda incomoda.

Atualize a cada movimento, não só no fim do dia. Ao retomar ou depois de um resumo de contexto: releia as partes 1 e 2, o plano e `git log -5`.

### Ritmo
- **Um movimento por vez**, do começo ao fim, e um commit para cada um aprovado. O jogo funciona em todo commit.
- **Ordem pela visibilidade:** o que o jogador vê mais vem primeiro. Se tudo parar no meio, o que existe já tem valor.
- **Verificação do tamanho da mudança:** clipe trocado pede vídeo e medidas daquela cena e das vizinhas. Código pede `npm test`. A bateria completa
  fica para o fim de cada marco.
- **Espera sem gasto:** para render e build longos, espere o processo terminar. Não fique perguntando.
- **Paralelo:** subagentes podem cuidar de criaturas diferentes, de pesquisa ou de uma crítica independente. Nunca dois no mesmo arquivo. `weapon.json`,
  `hero.json` e `modelHero.js` têm um só responsável. No máximo 3 navegadores de teste ao mesmo tempo.

### Decisões
O dono pode mandar mensagem a qualquer momento. A mensagem dele vale mais que este arquivo. Sem mensagem, não espere: escolha, registre e deixe a
escolha fácil de trocar. Ao fim de cada marco, escreva um resumo curto com o caminho dos vídeos e continue.

---

## 3. O que pode mudar

**Arte e dados:** `design/blender/**`, `design/assets/**`, `design/**/*.json`, `design/notes/**`, `design/assets/CREDITS.md`.

**Código, só o que faz animação e espada funcionarem:**
- `src/character/**`: clipes, transições, pés, rosto, mãos, espada;
- `src/vfx/**`: efeitos ligados ao golpe;
- `src/combat/fighter.js`: escolha e mistura dos clipes de inimigos;
- `src/game/game.js` e `src/game/swordState.js`: só a escolha da animação;
- `scripts/anim*`, `scripts/validate-design.mjs`, testes novos em `scripts/test-game.mjs`, `design/SCHEMA.md` e `docs/CODEBASE_MAP.md`.

**Não mexa:** dano, vida e custo dos especiais (`src/game/catalog.js`), IA e fases dos inimigos, mapa, história, missões, interface, corpo e rosto dos
personagens, formato do save.

**Dentro de `weapon.json → moves`:**

| Livre | Ajuste pequeno, anotado no plano | Não mude |
|---|---|---|
| `clip`, `trail`, `twoHanded`, `lunge`, `swing`, `burst`, `burstAt`, `fire`, `palette`, `cast.effects`, `hitStop`, `shake`, `attach`, `extend` | `duration`, `hit`, `cancel` (até 0,06 s), `box` (deve cobrir o desenho do golpe), `knock` | `poise`, `kind`, `heavy`, `safe`, número de impactos |

Se o dono pediu na parte 0 algo que passa destes limites, o pedido dele vale para aquele ponto.

Campo novo em JSON é opcional, tem valor padrão que mantém o jogo como está, e entra no SCHEMA e no validador no mesmo commit. Teste e validador nunca são
afrouxados para passar. O repositório é público: nada de dado pessoal, chave ou arquivo sem licença de redistribuição.

---

## 4. Direção de animação

### Quem é ela
Iara, jovem cartógrafa, 1,70 m, esguia. Rabo de cavalo roxo e longo, franja prateada, vestido verde-jade, capa curta açafrão, botas altas. Aparência em
`docs/personagem.md`; ignore ali o montante de jade, que saiu do jogo.

**Ideia central: ela luta como quem traça um mapa.** Linhas longas, limpas, decididas. Aprendeu viajando, não num exército. Leve na aproximação, pesada no
contato, atenta depois. Curiosa quando parada. Nunca pose de dança, nunca golpe sem intenção, nunca enfeite que atrase a resposta.

### O que separa um golpe comum de um grande golpe

1. **A silhueta conta de onde vem.** Pinte a pose de preto: ainda dá para saber o lado e a altura do corte?
2. **A força sobe do chão.** Pé, joelho, quadril, peito, ombro, cotovelo, punho, lâmina. O quadril lidera a mão por 2 a 4 quadros.
3. **Preparação na medida.** Curta demais, o golpe não tem peso; longa demais, tira o controle do jogador. No golpe comum da heroína, 5 a 9 quadros a 60
   por segundo. Quem precisa de preparação longa é o inimigo, porque o jogador tem de ler.
4. **O corte é quase invisível.** De 2 a 4 quadros entre o preparo e o contato, com a maior distância entre quadros logo antes do contato.
5. **O contato é uma pose**, não uma passagem. Braço esticado, quadril aberto, olhar no alvo.
6. **A lâmina passa do alvo** e puxa o ombro, o tronco e às vezes o pé.
7. **O assentamento é longo e em camadas:** quadril para primeiro, peito depois, cabeça, mão livre, cabelo e tecido por último.
8. **O controle volta antes de o corpo parar.** `cancel` chega cedo; quem não aperta nada vê o final inteiro.
9. **Pose nunca congela.** Se segura uma pose, ela continua andando 1 a 2 cm, respirando.
10. **Contraste.** Dois golpes seguidos nunca têm o mesmo plano, a mesma duração e o mesmo pé na frente.
11. **Tudo no mesmo quadro:** contato, arco de luz, som, tremor e parada de impacto.
12. **O pé de apoio não se mexe.** O outro sai do chão de verdade.

### O estilo anime
- Poses mais abertas e linhas de ação mais fortes que na vida real, mas com peso real.
- Exagere no espaço (poses extremas), não no tempo. O golpe não fica mais lento para ficar bonito.
- Pode segurar uma pose forte por 2 a 3 quadros e saltar para a próxima. Isso vale para golpe; andar e correr ficam contínuos.
- O arco de luz faz o papel do borrão. Nada de esticar ossos.

### Corte de verdade
- O fio olha para onde a lâmina anda. Lâmina que anda de lado parece um remo.
- As duas mãos dirigem a ponta: a direita empurra, a esquerda puxa o pomo.
- O passo e o corte terminam juntos. Passo que chega depois mata o golpe.
- A lâmina continua para uma guarda, não para um lugar qualquer. O fim de um golpe é o começo do próximo.

### Erros que denunciam animação feita por máquina
Procure e elimine: os dois lados do corpo mudando no mesmo quadro; velocidade constante; braço que gira e tronco que não responde; cabeça colada no
peito; quadril que não sai do lugar; joelho que nunca estica nem dobra de verdade; mão livre parada no ar; todas as poses com o mesmo tempo; volta à guarda
em linha reta; respiração igual em todo mundo.

---

## 5. A espada

**Hoje:** `design/assets/weapons/lamina-de-brasa.glb`, 12 mil triângulos, lâmina azul-tinta de fio claro, ouro e bainha verde-petróleo no quadril esquerdo.
Na história ela **escreve nomes no ar**: é uma espada que também é pena. Essa ideia sobrevive no desenho novo.

**Faça três conceitos bem diferentes** em malha simples, na mão da Iara:

| Conceito | Forma | Sensação |
|---|---|---|
| **Pena** | fina, longa, curva leve, ponta fendida como bico de pena, canal por onde a tinta de luz corre | rápida, elegante, precisa |
| **Compasso** | reta, mais larga, guarda em arco graduado, detalhes de instrumento de navegação | equilibrada, inteligente |
| **Brasa** | escura, pesada, com rachaduras de luz que acendem no combo | bruta, quente |

Renderize cada um de lado, em três quartos, em guarda, na bainha vista de costas e em silhueta a 10 m. Dê nota por: leitura de longe, ligação com a
história, harmonia com a roupa, originalidade e como fica nos golpes da parte 6. Escolha o melhor, guarde os outros dois em
`design/notes/animacoes-v2/espada/` e continue. Se o dono descreveu uma espada na parte 0, os três conceitos são variações dela.

**Requisitos do modelo final**
- `.glb` novo, com os nós `Katana` e `Saya` no mesmo espaço da atual: lâmina em +X, fio em −Y.
- A malha `Katana` é a lâmina inteira; o primeiro morph target a encurta para o saque (SCHEMA §33).
- 10 a 20 mil triângulos, bordas chanfradas que pegam luz, materiais separados para aço, fio, metal nobre, cabo e parte que brilha.
- Ajuste `points`, `hold`, `grip`, `sheath`, `writing`, `fire.colors` e `fire.emissive.materials`.
- Dedos fechados no cabo, sem atravessar, com uma e com duas mãos. Veja de perto dos dois lados.
- A bainha fica no quadril, sem bater na perna ao correr.

A espada vem antes dos golpes, porque comprimento e peso mudam tudo.

---

## 6. Os ataques

Os nomes são fixos, porque os comandos do jogo os usam. O combo usa `slash1` a `slash5` na ordem e o dano tem um valor para cada: mantenha cinco.
Quadros a 60 por segundo. "Hoje" traz contato e `cancel` atuais; mantenha perto disso.

As cartas abaixo são o ponto de partida. Se tiver uma ideia mais forte, use, desde que o combo continue variado e as regras da parte 4 valham.

### Combo comum: uma frase com começo, meio e fim
Curto, curto, abre, **respira**, fecha. O quarto golpe quebra o ritmo de propósito, para o quinto pesar.

**`slash1`: abre a linha** (hoje: contato 10, `cancel` 19, total 41)
- *Sente:* "respondeu na hora."
- *Preparo, 6 quadros:* o peso já está indo para a frente; o ombro direito recua pouco e o punho sobe à altura da orelha. O quadril gira antes da mão.
- *Contato:* diagonal, do ombro direito dela ao quadril esquerdo. Pé direito à frente, joelho dobrado, mão esquerda no pomo.
- *Depois:* a ponta termina baixa, à esquerda e atrás. A cabeça nunca sai do alvo.

**`slash2`: devolve** (contato 9, `cancel` 18, total 40)
- *Sente:* "o primeiro ainda não acabou."
- *Preparo, 5 quadros:* não recolhe. A sobra do primeiro vira a carga do segundo, e o quadril já puxa de volta.
- *Contato:* quase horizontal, na linha da cintura, da esquerda para a direita. Pé esquerdo passa à frente.
- *Depois:* a mão esquerda solta e abre para equilibrar. A lâmina vai longe à direita.

**`slash3`: sobe** (contato 12, `cancel` 22, total 50)
- *Sente:* elástico, o corpo inteiro se estica.
- *Preparo, 8 quadros:* agacha de leve, a ponta desenha uma curva por baixo. Uma mão só.
- *Contato:* de baixo, à direita, para cima, à esquerda. Calcanhar de trás sai do chão, peito abre, braço comprido.
- *Depois:* 2 a 3 quadros quase suspensa no alto. É a silhueta do cartaz do jogo.

**`slash4`: respira e corta baixo** (contato 17, `cancel` 26, total 54)
- *Sente:* a surpresa. Uma pausa, e então some.
- *Preparo, 12 quadros:* gira sobre o pé da frente e o corpo desce. No quadro 8 quase para.
- *Contato:* horizontal, na altura do joelho, corpo agachado, perna de trás esticada.
- *Depois:* o giro sobra no quadril e ela se levanta já carregando o último.

**`slash5`: fecha** (contato 20, `cancel` 36, total 65)
- *Sente:* peso. Depois, silêncio.
- *Preparo, 15 quadros:* passo longo, duas mãos acima da cabeça, coluna em arco, ar preso.
- *Contato:* vertical, de cima até a altura do joelho. Quadril cai junto com a lâmina e os dois pés batem no chão no mesmo quadro.
- *Depois:* a lâmina para perto do chão sem tocar, segura 4 a 6 quadros viva e ela volta devagar. É o golpe com a maior parada de impacto do combo.

### Fora do combo

**`charge` e `charged`** (preparo 25; contato 19, `cancel` 41, total 68; avança 2,6 m)
- *Carga:* peso todo na perna de trás, lâmina escondida atrás do corpo, ombro esquerdo apontado para o alvo. O tremor cresce. A última pose segura viva.
- *Golpe:* some e aparece do outro lado. Corte horizontal amplo que atravessa. Termina de costas para o alvo, lâmina estendida, um instante parada.

**`dashcut`** (contato 8, `cancel` 19, total 43; avança 2,1 m)
- Nasce da inércia da esquiva, sem quadro de parada. Corpo baixo, corte rente, o pé de trás arrasta e solta. Termina de lado, pronta para correr.

**`air`** (contato 34, `cancel` 49, total 66)
- Sobe encolhendo, para um instante no alto com a lâmina atrás da cabeça, desce com o corpo inteiro atrás do fio. Pousa em três tempos: pé, joelho, mão
  livre no chão. O campo `plunge` repete um trecho até o chão: refaça `loop` e `lead`.

**`iai`** (sai da bainha no quadro 8, contato 18, `cancel` 27, total 41)
- Quieta, mão na bainha, polegar solta a guarda. A mão esquerda recua a bainha enquanto a direita tira a lâmina. Corte reto na horizontal. O contrário
  do `slash1`: tensão em vez de fluxo.

**`draw` e `sheathe`** (55 e 138 quadros)
- *Sacar:* prático, sem corte, já entrando na guarda.
- *Guardar:* o momento dela. Um gesto curto para limpar a tinta de luz, a lâmina acha a bainha pelo tato, desliza devagar e fecha com um toque. Precisa
  funcionar andando: nesse caso só tronco e braços tocam o clipe.

**`block` e `deflect`** (12 e 22 quadros)
- *Defesa:* duas mãos, lâmina na diagonal à frente do rosto, joelhos dobrados, olhos por cima do fio. Pronta no quadro 5.
- *Desvio:* um estalo de punho e quadril que joga a arma do inimigo para fora. Abre o peito dela, não o do inimigo. O melhor momento defensivo do jogo.

### Especiais: três ideias diferentes, não três versões da mesma

**`azul`: o traço** (contato 77, `cancel` 103, total 126; energia)
- *Intenção:* ela escreve no ar e o traço vira corte.
- 0 a 25, quietude: a lâmina desce, a cabeça baixa, o cabelo começa a subir. 25 a 60, a ponta desenha um sinal grande com o corpo todo, como um pincel. 60 a
  72, recolhe o sinal para a lâmina, pose enrolada. 72 a 77, explode num corte ascendente. 77 a 126, braço no alto, a luz se afasta, o corpo esvazia.

**`danca`: a espiral** (contatos 9, 32, 49, 70 e 99; `cancel` 115, total 138; fogo)
- *Intenção:* cada corte é empurrado pelo anterior, e o fogo acelera com ela.
- 1, diagonal alta. 2, meia-volta e corte na cintura. 3, giro rápido, subindo. 4, salto curto e queda com as duas mãos. 5, aterrissa enrolada e abre num
  círculo rente ao chão.
- A altura muda a cada golpe. Os giros nunca somam mais de uma volta e meia seguidas no mesmo sentido. O rosto volta ao alvo entre os cortes.

**`solar`: a linha** (contatos 28 e 37, `cancel` 55, total 78; avança 6 m; fogo)
- *Intenção:* uma linha reta desenhada no chão.
- Base baixa e parada, lâmina apontada. No quadro 12 parte como uma flecha. Corta na passagem, no 28. Trava os pés, a inércia continua no tronco, e o segundo
  corte desce pesado no 37. O chão responde depois do corpo.

### Efeito, som e câmera
- Primeiro anime com os efeitos desligados. Se o golpe não funciona sem luz, não está pronto.
- `trail` acende só no trecho que corta. `swing` usa um arco na mesma inclinação do corte: ajuste `roll` em `presets.json`.
- Golpes comuns em azul-gelo; `danca` e `solar` em laranja e dourado. Branco só no miolo do impacto.
- `hitStop` de partida: 0,04 a 0,05 s nos golpes 1 e 2; 0,06 a 0,07 s no 3 e no 4; 0,12 s no 5; 0,13 a 0,14 s no fim dos especiais. Parar em todo golpe por igual
  deixa a luta lenta e tira a importância dos fortes.
- Som em três camadas nos golpes fortes: ataque seco, corpo grave e cauda curta. Se você não ouviu, diga que não ouviu.

---

## 7. O resto do movimento

### Iara, por ordem de visibilidade

1. **Guarda** (`stance.guard`): baixa, assimétrica, lâmina viva. Respira pelo peito, não pelos ombros. O peso troca de perna sem os pés saírem.
   **Transporte** (`stance.carry`): o braço da espada acompanha a corrida, e a lâmina nunca balança como brinquedo.
2. **Correr** (5,35 m/s): inclina a partir do tornozelo, empurra com a ponta do pé, um momento no ar. **Andar** (1,42 m/s): relaxada, quadril e peito em
   sentidos opostos, cabeça estável. **Disparar** (8,15 m/s): tronco baixo, joelho alto, cotovelo fechado.
3. **Parar, virar, esquivar.** Na freada, o pé da frente trava, o quadril ultrapassa e volta, a capa passa à frente. Na virada, a cabeça olha antes, o
   pé pivota, o tronco segue. A esquiva cobre 4,4 m, começa em 2 quadros e termina pronta para correr ou cortar.
4. **Dor.** O peito recebe, a cabeça chega 2 a 3 quadros depois, um passo de verdade segura o corpo. Hoje, armada, o pulso torce 97° e dobra 94°: é o pior
   defeito do jogo. Versões armadas mantêm a lâmina para fora do corpo.
5. **Derrubada, levantar, morte.** Bate em partes: quadril, costas, braço, cabeça. Levanta com mão, joelho e pé, nessa ordem, já procurando o inimigo.
   A morte tira a força aos poucos, sem teatro.
6. **Pulo, queda, pouso.** Pé, calcanhar, joelho, quadril, cabeça. O pouso forte põe a mão no chão.
7. **Parada.** Seis variações de 3 a 6 s em `idleVariants`, todas começando e terminando no repouso: prende o cabelo, olha o horizonte, confere a chama
   da lanterna, ajusta a luva, alonga o ombro, agacha e toca o chão.
8. **Escalada:** três apoios firmes enquanto o quarto procura; o peso muda antes de a mão soltar. **Nado:** o giro do tronco puxa o braço; as pernas não param.
   **Planador:** pendurada de verdade, pernas atrasadas na curva. **Leme:** lê a água. **Deslizar:** uma perna freia, a mão arrasta.

### Inimigos: o corpo conta o ataque
O jogador lê a pose, não o efeito. Os clipes de ataque são normalizados pelo jogo: até 45% preparo, 45 a 65% golpe, o resto recuperação. Mantenha nomes de
clipes, malha e esqueleto.

| Criatura | Jeito | Atenção |
|---|---|---|
| Slimes | massa elástica: achata, estica, treme | volume constante |
| Lobo | baixo, rodeia, explode no bote | a coluna dobra; as patas não patinam |
| Goblin | nervoso, desequilibrado, quase cai depois de bater | assimetria |
| Goblin arqueiro | medroso, recua, prende o ar ao mirar | mão na corda até soltar |
| Goblin de armadura | orgulhoso, lento, atrás do próprio peso | o escudo lidera |
| Chefe goblin | dono do lugar, provoca, golpes largos | duas armas com ritmos diferentes |
| Esqueleto | seco, com pausas estranhas | braço gira 62° num quadro ao apanhar por trás |
| Golem | demora a começar e não consegue parar | pedra não se dobra: gira em blocos |
| Dragonete | impulsivo, exagera, corrige no ar | erro de equilíbrio |
| Dragão ancião | econômico, só se move quando importa | asa gira até 65° num quadro ao decolar |

**Criar o que falta:** morte pelas costas do golem e do esqueleto (`DeathTras`, papel `deathBack`) e pose de vigia dos dragões (`Vigia`, papel `rest`). Na asa,
o osso do braço puxa, os dedos atrasam, a membrana enche na descida e dobra na subida.

### Habitantes
Os 28 ficam com o mesmo corpo. Reveja parado, andar, conversar, saudar, fugir e o gesto de ofício. Em três segundos sem texto dá para saber a profissão?
Ninguém respira ou saúda no mesmo ritmo do vizinho. Ferramenta não atravessa mão, roupa ou chão.

---

## 8. Código que falta

Faça cada parte junto com o movimento que precisa dela, com teste.

| O que criar | Hoje | Onde |
|---|---|---|
| Dor armada, dor pelos dois lados, leve e forte | só `hurt` e `hurtBack`, iguais com e sem espada | `modelHero.js`, chamada em `game.js` |
| Pé firme na saída da esquiva, nos degraus e no primeiro passo da rampa | desliza 14,4, 9,7 e 8,3 cm | `lock()` e `feet()` em `life.js` |
| Pé que ainda está chegando pousa no lugar final, em pulo, queda e dor | trava no meio do caminho | `life.js` |
| Dedos: relaxada, punho, apoio no chão, segurar pedra, apontar | só aberta e fechada | `weapon.js` e `modelHero.js`, valores no JSON |
| Rosto por golpe e reação: esforço, dor, alívio, foco | humores fixos em `MOODS` | `life.js`, valores no JSON |
| Corpo que acompanha o chão inclinado em dor, queda e morte | não existe | `modelHero.js` ou `life.js` |

**O que já foi tentado e deu errado**
- Dentro de `Life.update`, a inércia roda **antes** dos pés. Invertido, o deslize volta.
- Soltar a sola pela velocidade também na freada levou a parada de 2,4 para 41 cm. `footBrush` só vale na meia-volta.
- Em `weapon.js → leftToHilt`, o plano do cotovelo é lido antes de o ombro avançar. Depois, o braço estala 165°.
- Uma parada que media 2,4 cm sozinha media 84 cm depois de outra cena. Meça em sequência.

---

## 9. Contrato técnico

**Leia antes de editar:** `AGENTS.md`; `docs/CODEBASE_MAP.md` inteiro; `design/SCHEMA.md` §11, §20, §25 a §27, §32, §33, §35, §36, §38 e §46;
`design/notes/animacoes.md`; `docs/FALTA.md`.

### Regras que quebram o jogo se ignoradas
- Metros, segundos, graus nos JSON. Y para cima, frente +Z, origem no chão entre os pés, +X à esquerda dela.
- Clipes da Iara usam o esqueleto de 22 ossos dos arquivos atuais, com os mesmos nomes e `boneMap`. Copie `rig`, `rootXZ` e `posed` da fonte com a mesma função.
- 60 quadros por segundo, quaternions sem troca de sinal. Laço: último quadro igual ao primeiro, também em velocidade.
- A espada é rígida no punho direito (`weapon.hold`). Quem aponta a lâmina é o corpo.
- O deslocamento é do jogo: `lunge` nos golpes, `push` em dor, queda e morte. O corpo do clipe anda essa distância nesse tempo, senão o pé desliza.
- Andar, correr e disparar têm o pé esquerdo e o direito no mesmo ponto do ciclo.
- O próximo golpe entra no `cancel` do anterior: alinhe a pose inicial com a do anterior nesse quadro. Cada golpe também sai bem da guarda.
- `animations.inertia` já suaviza a troca. Não ponha mistura dentro do clipe.
- Pesos que não somam 1 dentro de um arquivo misturam a pose T: confira ao criar papel novo.
- Escalada e nado: refaça `contacts`, `pace`, `strokes` e `cadence` junto com o clipe.

### Produção
1. **Rig de controle** no Blender sobre o esqueleto da Iara: IK de pés com rolagem calcanhar, planta e ponta; IK e FK de braços; quadril, tronco e cabeça
   separados; mão esquerda presa ao cabo com chave de liga e desliga. Prove o caminho inteiro com um clipe simples antes de animar o resto.
2. **Ataques por poses-chave**, feitos à mão: poses, tempo, arcos, acabamento.
3. **Movimento capturado como base** para locomoção, dor, queda e levantar, se a licença permitir. Clipe bruto não é entrega: retarget, limpeza e estilo.
4. **Fonte reproduzível** no repositório: script e dados das chaves que geram cada `.glb`. Não versione `.blend` grande.

As animações atuais saíram de números escritos em Python, sem olhar pose por pose. Passam nas medidas e parecem máquina. Não repita o caminho.

**Troca segura:** arquivos novos `design/assets/anims/v2_*.glb`, acrescentados ao **fim** de `animations.sources`, porque os índices são usados por número. Um
clipe trocado por vez. Os antigos saem só no fim, se nada mais os usar.

**Não rode** `esgrima.py` (regrava os tempos de `weapon.json`), `protagonista_gestos.py`, `passos.py`, `espada.py`, `montante*.py`, `lamina.py` nem
`cortejo.py`. Ler pode. Para inimigos, siga a troca de clipes de `clipes.py`, que não toca na malha.

**Skills do repositório:** em `.agents/skills/3d-skill/library/`, use `blender-animation`, `blender-character-rigging`, `blender-hardsurface-modeling`,
`blender-stylized-npr`, `blender-export-pipelines` e `blender-asset-qa` quando a etapa pedir. Se contrariarem este arquivo, este arquivo vale.

**No Windows:** `uv run python` no lugar de `python`. Defina `SHOT_GPU=1` para as capturas usarem a placa de vídeo.

### Licença de movimento
Leia a licença na página de origem antes de baixar e registre endereço, autor e licença em `CREDITS.md`.

| Fonte | Situação encontrada na pesquisa |
|---|---|
| Quaternius, Universal Animation Library 1 e 2 | CC0. A versão grátis traz parte dos clipes. Há golpes de espada, combos separados e reações. **Primeira opção** |
| CMU Motion Capture | as fontes se contradizem sobre redistribuição: use só se a página oficial deixar claro |
| Mixamo | não pode publicar o arquivo bruto. **Não use**, o repositório é público |
| Ubisoft LAFAN1 | proíbe uso comercial e obra derivada. **Não use** |
| Bandai Namco Motion Dataset | proíbe uso comercial. **Não use** |

---

## 10. Revisão

### Ciclo de cada movimento
1. **Intenção** em uma frase.
2. **Poses:** preparo, contato, passagem, assentamento. Renderize em silhueta, pela câmera do jogo e de lado. Se não dá para ler, refaça agora: é barato.
3. **Tempo** com as poses paradas, sem interpolar.
4. **Movimento**, com os arcos da mão, da ponta e da cabeça desenhados por cima.
5. **No jogo**, em vídeo: velocidade normal pela câmera do jogador, um quarto da velocidade de lado, e emendado com o que vem antes e depois.
6. **Assista ao vídeo inteiro.** Escreva três defeitos, com o quadro de cada um, antes de dar nota.
7. **Corrija o pior** e repita. Meça no fim.

### Notas, de 0 a 4
0 quebrado; 1 parece máquina; 2 correto e sem graça; 3 bom, eu mostraria num trailer; 4 memorável.

| Critério | Pergunta |
|---|---|
| Leitura | a silhueta conta a ação em um quadro? |
| Peso | dá para dizer em que perna está o corpo, sempre? |
| Força | o movimento começa no quadril e chega na ponta? |
| Ritmo | há contraste entre lento e rápido? |
| Resposta | o jogador sente que obedeceu na hora? |
| Contato | pés, mãos e lâmina tocam de verdade? |
| Vida | há atraso, assimetria e respiração? |
| Personagem | só a Iara faria assim? |
| Emenda | entra e sai sem estalo? |

Nota sem defeito escrito não vale. Ao fim de cada marco, uma crítica independente: um subagente que não animou recebe só os vídeos e a tabela e tenta provar que
não está pronto. Compare sempre com a versão antiga lado a lado: se a nova não ganha com folga, não está pronta.

### Medidas

| Medida | Limite |
|---|---|
| Pé apoiado | desliza menos de 3 cm por apoio |
| Andar, correr, disparar, parar e combo | até 0,5 cm (hoje: 0,3 ou menos) |
| Mão no cabo | até 2 cm do lugar |
| Pulso direito | até 45° de torção e 72° de flexão |
| Pulso esquerdo | até 65° de torção |
| Fio da lâmina | até 15° da direção do corte |
| Lâmina com corpo, cabelo e chão | sem atravessar, 2 cm de folga |
| Primeiro golpe | contato em até 0,18 s depois do comando |
| Um osso em um quadro | acima de 60°, veja se é estalo ou velocidade |

### Comandos
```bash
npm run dev                                                        # porta 5179
node scripts/anim-sheet.mjs <pasta> combo5,golpeada --video --gif
node scripts/anim-metrics.mjs combo5,slash1,golpeada             # --json=arquivo guarda o resultado
node scripts/anim-criaturas.mjs <pasta> golem,dragon --video       # ou --medidas
node scripts/combat-shots.mjs <pasta>                              # luta dentro do jogo
node scripts/anim-alocacoes.mjs slash1 .                           # memória por quadro
```
Cenas: `parada, andar, correr, disparar, parar, curva, virar180, esquiva, pular, pularCorrendo, quedaAlta, rampa, degraus, guarda, andarArmada, saque, saqueCombo,
combo5, iai, slash1` a `slash5, carregado, aereo, corteDash, azul, danca, solar, bloqueio, aparada, guardar, hurt, hurtBack, golpeada, golpeadaTras, guardaQuebrada, arremate,
derrubada, morte, idle:<clipe>`. `?demo` mostra tudo um a um; `?bench` mede os quadros por segundo.

- Escalada, nado, planador e barco não têm cena de medição: crie em `scripts/anim/laboratorio.js`.
- Não salve em `src/` nem `design/` durante uma captura: a página recarrega.
- Lâmina com valor negativo em `cabeça`, `corpo`, `pernas` ou `chão` quer dizer que atravessou.

---

## 11. Marcos

Cada marco termina com jogo funcionando, vídeos em `design/notes/capturas-animacao/v2/`, plano atualizado, bateria completa, branch enviada e resumo curto. Depois,
siga para o próximo.

| Marco | Entrega | Prova |
|---|---|---|
| **M0. Base** | ferramentas, medidas e vídeos da versão atual, plano, rig de controle | um clipe simples vai do Blender ao jogo e volta igual |
| **M1. Espada** | três conceitos, escolha e modelo final | closes da mão, bainha, saque, escrita no ar |
| **M2. Amostra** | guarda, correr, `slash1`, dor armada | nota 3 em tudo. **Define o estilo do resto: não avance com nota 2** |
| **M3. Combo** | `slash1` a `slash5`, com efeito e som | vídeo de luta real contra três inimigos |
| **M4. Combate** | carregado, esquiva, aéreo, saque, guardar, defesa, desvio, três especiais | luta completa contra um chefe |
| **M5. Locomoção** | andar, disparar, parar, virar, esquivar, pular, pousar | percurso pela vila, com escada e rampa |
| **M6. Reações e vida** | dores, derrubada, levantar, morte, paradas, dedos, rosto | luta apanhando dos quatro lados |
| **M7. Travessia** | escalada, nado, planador, leme, deslizar | percurso contínuo |
| **M8. Criaturas** | 12 inimigos | cada um lutando 25 s |
| **M9. Habitantes** | 28 revisados | vídeo de cada gesto |
| **M10. Refino** | volta aos dez piores pontos das notas | antes e depois |
| **M11. Fechamento** | conclusão da parte 1 conferida item a item, limpeza, SCHEMA, mapa, créditos | tabela com a prova de cada item |

**Mensagem final:** o que está pronto, o que não está, o que **não** foi conferido e onde ver os vídeos. Não escreva "nível AAA": o dono julga.

---

## 12. Referências pesquisadas

Quem escreveu este arquivo pesquisou por busca e **não conseguiu abrir as páginas**; o que segue vem dos resumos dos resultados. Leia as de animação no M0, tire no
máximo cinco lições úteis para este jogo, escreva-as no plano e siga em frente. Estude princípios; não copie golpes, armas, personagens ou marcas.

| Fonte | O que buscar nela |
|---|---|
| [Os 12 princípios da animação em jogos](https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games), Jonathan Cooper | equilíbrio entre preparação e resposta; quadro em que o jogador retoma o controle antes do fim; trabalhar pose a pose |
| [12 princípios para animação de jogos](https://www.gamedeveloper.com/game-platforms/12-principles-for-game-animation) | teste da silhueta e pose vista de vários ângulos |
| [Fluid and Powerful Animation Within Frame Restrictions](https://www.gdcvault.com/play/1020017/Animation-Bootcamp-Fluid-and-Powerful), Mariel Cartwright, GDC 2014 ([vídeo](https://www.youtube.com/watch?v=Mw0h9WmBlsw)) | poses-chave fortes, preparação e tempo com poucos quadros |
| [Combat Canceled](https://www.gamedeveloper.com/game-platforms/combat-canceled-i-god-of-war-i-action-game-design), Eric Williams | cancelamento, comando guardado e resposta |
| [Anatomia de um ataque inimigo em Dark Souls 3](https://www.gamedeveloper.com/game-platforms/anatomy-of-an-enemy-attack-in-dark-souls-3) | preparação, ataque e recuperação do ponto de vista de quem se defende |
| [Ataques corpo a corpo em The Last of Us Part II](https://gamedeveloper.com/design/how-naughty-dog-defined-melee-attacks-and-behaviors-in-i-the-last-of-us-part-ii-i-) | eventos de contato e mira marcados na linha do tempo |
| [Sakurai sobre a parada de impacto](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/) | não parar igual em todo golpe; a vítima entra na pose de dor durante a parada, em cerca de quatro quadros |
| [O estilo de Guilty Gear Xrd](https://gdcvault.com/play/1022031/GuiltyGearXrd-s-Art-Style-The), Junya Motomura, GDC 2015 ([texto](https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf)) | poses feitas uma a uma em 3D com cara de anime |
| [Inertialization](https://gdcvault.com/play/1025165/Inertialization-High-Performance-Animation-Transitions), David Bollo, e [Dead Blending](https://theorangeduck.com/page/dead-blending), Daniel Holden | teoria das transições que `inercia.js` usa e uma alternativa |
| [Como funciona um corte](https://thearma.org/essays/howacutworks.htm) e [Mecânica do corte](https://science-and-fiction.org/swordfighting/cuts.html) | arco da ponta, cabo que avança, passo e alinhamento do fio |
| [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html), Quaternius | movimento CC0 para a base |
| [Trabalho longo](https://learn.chatgpt.com/docs/long-running-work), [Metas no Codex](https://learn.chatgpt.com/cookbook/examples/codex/using_goals_in_codex) e [Prompts para o Astra](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra) | guias da OpenAI que moldaram as partes 1 e 2 |

**Comece pelo M0.**
