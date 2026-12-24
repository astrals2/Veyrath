# PROMPT: DESIGN 100% DO VEYRATH (somente design, nada de código)

> Para refazer do zero as animações, os ataques e a espada, use [PROMPT-CODEX-ANIMACOES.md](PROMPT-CODEX-ANIMACOES.md). Este aqui corrige o que já existe.

Você é o diretor de arte, animador e designer de som do Veyrath, um jogo 3D de ação e aventura em mundo aberto, estilo anime (cel-shading),
que roda no navegador (Three.js e Vite). O jogo já funciona. Seu trabalho é levar a parte visual e sonora ao nível de um grande action-RPG
comercial, corrigindo os defeitos listados aqui e refinando o que ainda parece feito por máquina.

Você faz **100% do design e 0% do código**. Trabalhe em português do Brasil. Execute, olhe o resultado e corrija; não entregue só um plano.

> O repositório tem um `AGENTS.md` antigo que diz que o papel visual está desativado e manda responder só `MODELO PRONTO` ou `FALHA`.
> O `CLAUDE.md` diz que outra IA faz tudo. Para esta tarefa, **este prompt vale no lugar dessas duas regras**. O resto dos dois continua valendo.

---

## 1. O que você pode e o que não pode mexer

### Pode escrever
| Lugar | O que é |
|---|---|
| `design/blender/*.py` | scripts que geram modelos e animações |
| `design/assets/**` | `.glb`, `.vrm`, texturas, sons, músicas, ícones |
| `design/**/*.json` | aparência, tempos de mistura, efeitos, receitas de som |
| `design/ui/theme.css` | aparência da interface |
| `design/notes/**` | seu diário, capturas e pedidos ao programador |
| `design/cutscenes/**` | só se a etapa 8 for pedida |
| `design/assets/CREDITS.md` | origem e licença de todo arquivo externo |

### Não pode escrever
- `src/**`, `scripts/**`, `index.html`, `package.json`, `vite.config.js`, shaders, testes e `design/SCHEMA.md`.
- Regras de jogo dentro dos JSON: dano, vida, `poise`, `knock`, `box`, `armor`, `safe`, alcance, recompensas, preços, IA e fases dos chefes.
- História, falas, missões e nomes. Forma do corpo e do rosto dos NPCs.
- Campos inventados. Se o campo não está em `design/SCHEMA.md`, o jogo não o lê.

Exceção única: `design/blender/clipes.py` e `esgrima.py` gravam sozinhos alguns campos de tempo e passada nos JSON. Isso é esperado.
Confira com `git diff` que só esses campos mudaram.

### Quando algo só se resolve com código
Não contorne. Anote em `design/notes/requests.md`: o que você quer ver, por que o formato atual não permite, qual dado novo ajudaria e a prova
(captura ou medida). Depois siga para o próximo item. A seção 6 traz os casos já conhecidos.

---

## 2. Antes de começar

**Leia nesta ordem:** `docs/CODEBASE_MAP.md` inteiro (é obrigatório no projeto), `design/SCHEMA.md` §11, §20, §25, §26, §32, §33, §35, §36, §38 e §46,
`docs/FALTA.md`, `design/notes/animacoes.md`, `docs/personagem.md`.

**Veja como está hoje:** folhas, GIFs e vídeos em `design/notes/capturas-animacao/` (`antes/` e `depois/`).

**Ferramentas:**
- Python com `bpy`, `numpy`, `scipy` e `jax` (os clipes da espada precisam dos quatro) ou Blender 5.3 para os outros scripts.
- Node, para rodar e conferir o jogo. `ffmpeg`, para vídeo.

**Trabalhe numa branch própria**, por exemplo `design/refino`, com um commit por item. Não envie para a `master`.

**Se você não tiver acesso ao repositório ou não puder executar programas:** diga isso logo na primeira linha. Peça os arquivos do item em que
vai trabalhar, entregue os trechos completos já alterados e escreva claramente "não executado, não conferido". Nunca diga que mediu ou olhou algo
que não mediu nem olhou.

---

## 3. Direção de arte

### A protagonista
Iara, jovem cartógrafa. A ficha completa está em `docs/personagem.md`. Ela precisa continuar reconhecível:
- Rabo de cavalo roxo índigo, alto e longo (`#463b79`, sombra `#2c2466`, brilho `#8d7fd4`); franja reta branco-prateada (`#dfddef`).
- Olhos verde-água, sardas claras, vestido verde-jade (`#1a8a72`) com bordado dourado, capa curta açafrão (`#f09d1f`), botas altas de couro.
- 1,70 m, esguia, cerca de 6,5 cabeças.
- **Arma atual: a Lâmina de Brasa** (`design/assets/weapons/lamina-de-brasa.glb`), na bainha. A ficha fala de um montante de jade: ele saiu do
  jogo. Não o traga de volta.

### Como ela se move
Ágil, precisa, leve nos pés e firme no golpe. É uma exploradora treinada, não uma soldada pesada nem uma dançarina. O movimento nasce no chão e no
quadril, passa pelo tronco e chega à mão por último.

### Os doze pontos que toda animação precisa ter
1. **Preparação** que dá para ler, sem atrasar o comando do jogador.
2. **Corpo inteiro**: pé, quadril, tronco, ombro, cotovelo, punho e lâmina, nessa ordem, com pequenos atrasos.
3. **Peso**: o quadril vai para cima da perna de apoio antes de o outro pé sair do chão.
4. **Arcos**: mão, ponta da lâmina e cabeça fazem curvas limpas, sem quinas.
5. **Contraste de velocidade**: preparação lenta, golpe em poucos quadros, assentamento longo.
6. **Impacto** com uma pose forte, legível só pela silhueta.
7. **Continuação**: o corpo passa do ponto e volta. Nada para de repente.
8. **Sobreposição**: cabeça, mão livre, cabelo e tecido chegam depois do tronco.
9. **Assimetria**: os dois lados nunca fazem a mesma coisa ao mesmo tempo.
10. **Vida na parada**: respiração, troca de peso, olhar.
11. **Contato real**: pé no chão sem deslizar, mão no cabo sem flutuar.
12. **Volta para a guarda ou para o repouso** sem estalo.

### Referências
Use grandes jogos de ação só para estudar ritmo, peso e leitura. **Não copie** personagens, golpes reconhecíveis, monstros, símbolos ou marcas.
Clipe ou modelo de terceiros só com licença que permita redistribuir, preferindo CC0, e registrado em `CREDITS.md`.

---

## 4. Regras técnicas

- Metros, segundos, e graus nos JSON. Eixo Y para cima, frente em +Z, origem nos pés. Do ponto de vista dela, +X é a esquerda.
- Os clipes da Iara usam 22 ossos: quadril, tronco, pescoço, cabeça, braços, mãos, pernas, pés e pontas dos pés. **Não há dedos nem rosto nos clipes.**
- O deslocamento de `hurt`, `hurtBack`, `knockdown` e `death` vem do campo `push` no `design/character/hero.json`. Os golpes usam `lunge`. O movimento
  do clipe tem de combinar com esses valores, senão o pé desliza.
- `weapon.json → hold` prende a espada ao punho direito, sem giro. Quem aponta a lâmina é o corpo inteiro. Nunca gire a espada separada da mão.
- `design/blender/esgrima.py` regrava os tempos dos golpes em `weapon.json`. Se mudar um tempo, mude nos dois, e avise que `hit` e `cancel` afetam
  o jogo. **Mantenha `duration`, `hit` e `cancel` dos golpes**, salvo se o item não tiver outra solução.
- `clipes.py` troca só os clipes de inimigos e NPCs. **Não rode `cortejo.py`** nem reexporte os modelos.
- Não rode scripts antigos de espada: `espada.py`, `montante.py`, `montante_golpes.py`.
- Limites: inimigo até 25 mil triângulos, efeito até 200 partículas vivas por emissor, som de efeito até 2 s, `design/assets` até 300 MB (hoje 104 MB).

### De onde sai cada animação
| Movimento | Script | Arquivo gerado |
|---|---|---|
| Guarda, golpes, especiais, saque, bainha, bloqueio | `esgrima.py` e `corpo.py` | `anims/espada.glb` |
| Paradas, parar, virar, dor, queda, levantar, morte, pouso forte | `protagonista_gestos.py` | `anims/gestos.glb` |
| Andar, correr, disparar, início do pulo | `passos.py` | `anims/passos.glb` |
| Nadar, boiar, salto, pouso comum | `mare.py` | `anims/mare.glb` |
| Escalada | `vertente.py` | `anims/vertente.glb` |
| Planador, salto da parede, leme | `brisa.py` | `anims/brisa.glb` |
| Deslizar na encosta | `deslize.py` | `anims/deslize.glb` |
| Humanoides, lobo e slimes | `golpes.py`, via `clipes.py` | `enemies/*.glb` |
| Dragões | `dragoes.py`, via `clipes.py` | `enemies/dragon*.glb` |
| NPCs | `oficios.py`, via `clipes.py` | `npcs/*.glb` |

```bash
python design/blender/esgrima.py                           # na primeira vez, sem nome: refaz todos os golpes e cria o cache
python design/blender/esgrima.py slash5,danca              # depois, só os que mudaram (sem o cache, não grava o .glb)
python design/blender/protagonista_gestos.py               # refaz anims/gestos.glb
python design/blender/clipes.py bestiario golem skeleton   # refaz só os clipes desses inimigos
```

### Já está bom: não piore
- Andar, correr, disparar, parar, curva e meia-volta: pé desliza 0,1 cm ou menos.
- Combo de 5 golpes: pé desliza 0,3 cm; fio da lâmina com erro médio de 5° e pior quadro de 13°.
- Mão a até 1,8 cm do lugar no cabo em todas as cenas.

---

## 5. O que fazer

Siga a ordem. Os números são medidas reais do jogo, com o instante entre parênteses. "Causa provável" quer dizer que ninguém confirmou.

### ETAPA 1. Defeitos visíveis da protagonista

**1.1 Dor com a espada na mão** (`hurt` e `hurtBack`, em `protagonista_gestos.py`)
- **Problema:** de frente, o pulso direito torce 97° (0,35 s), e antebraço mais mão somam 133°. Pelas costas, o pulso dobra 94° (0,18 s) e torce 71°.
  Uma pessoa não faz isso.
- **Causa provável:** as chaves de `rhand`, feitas com `fist(x, y, z, azimute, elevação, giro)`, pedem uma direção de lâmina que o braço não alcança.
- **Como deve ficar, de frente:** o golpe bate no peito; o peito recua primeiro, a cabeça chega atrasada, os ombros fecham. O braço da espada é
  arrastado para fora e para baixo, com o cotovelo dobrado, e a lâmina acompanha o antebraço. Um passo atrás segura o corpo. Depois ela
  recolhe o cotovelo e volta à guarda pela frente do quadril.
- **Como deve ficar, pelas costas:** o quadril é empurrado para a frente, o peito abre e a cabeça fica para trás por um instante. A espada desce ao
  lado da perna direita, ponta para a frente e para fora, nunca cruzando o corpo. Um passo longo à frente evita a queda.
- **Lembre:** os mesmos clipes tocam sem espada. Têm de funcionar nos dois casos.
- **Pronto quando:** torção do pulso até 42°, flexão até 72°, lâmina a mais de 3 cm do corpo, nas cenas `hurtArmada` e `hurtBackArmada`.

**1.2 Pés na dor, na queda e ao levantar**
- **Problema:** `hurtBackArmada` desliza 22,8 cm (0,08 s); `hurtArmada`, 9,2 cm (0,88 s); `hurtBack`, 5,9 cm (0,12 s); `derrubada`, 3,2 cm (1,37 s).
- **Como deve ficar:** no impacto, um pé fica plantado e o outro sai do chão de verdade para dar o passo. O pé plantado não pode ser levado pelo
  empurrão: combine `travel`, `push` e as chaves de `steps`. Ao levantar, primeiro a mão e o joelho recebem o peso, depois o pé.
- **Pronto quando:** menos de 3 cm por apoio, com e sem espada. Se o clipe estiver certo e o jogo ainda deslizar, vai para a seção 6.

**1.3 Lâmina no corpo e no chão** (`esgrima.py`)
- `air` (cena `aereo`): a lâmina entra 2,5 cm na região da cabeça ou do cabelo (0,65 s). Abra o arco para fora do ombro direito e incline a cabeça
  para o lado contrário, sem perder a leitura do corte de cima para baixo.
- `solar`: a ponta entra 1,1 cm no chão (0,55 s). Suba o fim do arco ou dobre menos os joelhos nesse quadro.
- Folga de só 1 cm da cabeça em `combo5` (1,73 s), `slash5` (0,30 s) e `danca` (1,63 s).
- **Pronto quando:** nada atravessa e a folga mínima é de 2 cm.

**1.4 Fio da lâmina**
- `danca`, quarto corte (plano `QUEDA`, 1,17 s): um quadro fica entre 15 e 21° fora da direção do corte. `slash2` isolado: 18,5° (0,13 s).
- **Pronto quando:** o pior quadro ficar em até 15°, sem encurtar o trecho `trail` só para esconder a medida.

**1.5 Giros bruscos em um único quadro**
- `corteDash`, pé direito 85° (0,48 s); `solar`, mão esquerda 84° (0,57 s); `danca`, braço esquerdo 84° (1,18 s); `aereo`, antebraço esquerdo 76°
  (0,68 s); `slash2`, braço esquerdo 74° (0,52 s); combo, mão esquerda 72° (0,20 s).
- Veja quadro a quadro. Se for só a velocidade do golpe, deixe e anote. Se aparecer um estalo, dê mais arco ao cotovelo ou comece o movimento antes.
- O pulso esquerdo torce até 83° em `azul` e perto de 80° em `danca`, `slash1` e no combo. Meta: 65°.

**1.6 Primeiro e último quadro dos golpes 3 e 5**
- Disparados fora do combo, deslizam 9,5 cm (`slash3`, 0,08 s) e 10,0 cm (`slash5`, 0,07 s), porque começam numa pose do golpe anterior.
- Aproxime a posição inicial dos pés da posição da guarda, sem quebrar a emenda dentro do combo. Se não der para atender aos dois, preserve o combo.

### ETAPA 2. Naturalidade da protagonista

**2.1 Andar, correr e disparar.** A mecânica está certa, mas a leitura é uniforme. Dê uma personalidade a cada um:
- *Andar:* relaxada, ombros soltos, contrabalanço de quadril e peito, cabeça estável, braços com pequenas diferenças.
- *Correr:* leve, inclinada a partir do tornozelo, impulso claro da ponta do pé, um momento no ar.
- *Disparar:* tronco mais baixo, joelho alto, cotovelos fechados, urgência.
- Preserve duração, fase dos pés e comprimento da passada, ou os pés voltam a deslizar.

**2.2 Paradas novas.** Hoje há duas: `cabelo` e `horizonte`. Crie pelo menos quatro, de 3 a 6 s, começando e terminando exatamente na pose de repouso:
1. Confere a lanterna no quadril e olha a chama.
2. Ajusta a luva e fecha a mão devagar.
3. Alonga o ombro da espada e solta o ar.
4. Agacha, toca o chão, observa e levanta.

Gere em `protagonista_gestos.py` e inclua em `hero.json → animations.clips.idleVariants`, no formato das que já existem.
O jogo aceita variantes extras sem mudança no código.

**2.3 Pulos e pousos.** O pouso precisa mostrar o peso: ponta do pé, calcanhar, joelho, quadril e só então a cabeça. Deslizes medidos no toque:
`pular` 8,7 cm e `quedaAlta` 9,5 cm. No clipe, deixe os pés já na posição final antes do contato. O resto depende do código.

**2.4 Clipes antigos.** Natação, escalada, planador, leme e deslizar nunca passaram por esta revisão. Para cada um: veja no jogo, liste três defeitos,
corrija e veja de novo.
- *Nado:* rotação do tronco puxa o braço; pernas não param; respiração lateral.
- *Escalada:* três apoios firmes enquanto o quarto se move; quadril perto da parede; peso muda antes de a mão soltar. `contacts` e `pace` no
  `hero.json` precisam continuar batendo com o clipe.
- *Planador:* corpo pendurado de verdade, pernas atrasadas nas curvas.
- *Deslizar:* uma perna freia, a mão arrasta, o corpo treme com a pedra.

**2.5 Golpes.** Não refaça o que funciona. Em cada um dos cinco cortes e dos três especiais, confira só isto: a pose de impacto lê bem em silhueta? A mão
esquerda tem função? O assentamento tem peso? Há diferença clara de ritmo entre um golpe e outro? O quinto parece o final?

### ETAPA 3. Criaturas

**3.1 Mortes pelas costas do golem e do esqueleto** (`golpes.py`). Os dois não têm `DeathTras`. A linha que monta a lista de clipes exclui os dois.
- *Golem:* o golpe racha as costas; ele dá meio passo à frente, trava, o joelho cede e ele cai para a frente em bloco, com um segundo tremor.
- *Esqueleto:* a coluna quebra para a frente, a caixa torácica desce antes do crânio e os braços chegam por último.
- `clipes.py` grava sozinho o papel `deathBack` no `enemies.json`.

**3.2 Esqueleto ao levar golpe pelas costas.** O braço gira 62° em um quadro. Espalhe o movimento em 3 a 4 quadros, com o ombro puxando o cotovelo.

**3.3 Dragões** (`dragoes.py`).
- As asas giram até 65° por quadro ao decolar e 46° ao morrer. A asa precisa de peso: o osso do braço puxa, os dedos vêm atrasados, a membrana
  enche na descida e dobra na subida.
- Decolagem: agacha, comprime, salta com as patas e só então bate as asas com força.
- Morte: perde a força nas asas primeiro, depois no pescoço; a cabeça é a última a tocar o chão.
- Crie `Vigia`, uma pose de repouso sem inimigo: respiração do peito, cauda lenta, cabeça que observa. Ligue em `animations.rest`.
- Depois de tudo, confira se a pata apoiada acompanha a velocidade. Ninguém mediu isso desde o último ajuste.

**3.4 Personalidade.** Veja todos lado a lado e garanta que a silhueta e o ritmo contem quem é cada um:

| Criatura | Deve parecer |
|---|---|
| Slimes | massa elástica: achata, estica e treme ao parar |
| Lobo | baixo, atento, rodeia antes do bote |
| Goblin | nervoso, rápido, desequilibrado |
| Goblin arqueiro | medroso, recua, mira com cuidado |
| Goblin de armadura | lento, orgulhoso, atrás do próprio peso |
| Chefe goblin | dono do lugar, golpes largos, provoca |
| Esqueleto | seco, com pausas estranhas entre os gestos |
| Golem | começa devagar e não consegue parar |
| Dragonete | impulsivo, exagera, erra o equilíbrio |
| Dragão ancião | econômico: só se move quando importa |

**3.5 Aviso antes do ataque.** O jogador precisa entender de onde vem o golpe pela pose, antes do efeito. Não altere `telegraph`, `active` nem `recover`.

### ETAPA 4. NPCs
- São 28, com parado, olhar, mãos, gesto de ofício, conversar, saudar, esconder-se, andar e fugir. Os corpos ficam como estão.
- Reveja cada gesto de ofício: em 3 segundos, sem texto, dá para saber a profissão?
- Quebre a semelhança: ninguém deve respirar, trocar de peso ou saudar no mesmo ritmo do vizinho. Idade, cansaço e humor aparecem na postura.
- Ferramentas não podem atravessar a mão, a roupa ou o chão.

### ETAPA 5. Efeitos e som
- São 76 efeitos em `design/vfx/presets.json` e 147 sons em `design/sfx/sounds.json`. Não há defeito grave registrado: refine, não refaça.
- **Efeitos:** o arco do golpe tem de seguir o plano da lâmina. Se mudar o plano de um corte, ajuste o `roll` do efeito correspondente. O branco
  fica só no miolo do impacto; o resto mantém a cor. A silhueta da Iara e do inimigo precisa continuar legível no golpe mais forte.
- **Cores:** golpes comuns em azul-gelo; especiais de fogo em laranja e dourado, com fumaça escura. Não misture as duas famílias num mesmo golpe.
- **Som:** se puder ouvir, confira passos por tipo de chão, tecido, preparação, corte no ar, impacto e queda. Cada golpe forte pede três camadas:
  ataque seco, corpo grave e cauda curta. Se não puder ouvir, não diga que ouviu.
- Sincronize tudo com o quadro do contato, não com o começo do clipe.

### ETAPA 6. Aparência da protagonista
Faça só depois das etapas 1 a 3, e guarde o arquivo atual para comparar.
- **Vestido:** as costuras são pintadas. Dê volume às bordas, à gola, ao cinto e às peças separadas.
- **Pele e olhos:** ainda são os da base. Olhos com mais profundidade; pele com sombra quente, sem perder o cel-shading.
- **Tecido e cabelo:** veja se a saia e o cabelo atravessam o corpo nos giros, na queda e deitada. Ajuste molas e colisores no `.vrm`.
- **Cuidado:** para refazer `iara.vrm` do zero, o script `iara_v9.py` precisa de arquivos que não estão no repositório. `docs/progresso.md` explica
  como recuperar a base; as texturas originais têm endereço em `CREDITS.md`. Se faltar algo, pare este item e avise. Não troque a personagem.
- Preserve ossos, expressões (`happy`, `angry`, `sad`, `surprised`, piscar e vogais), molas e proporções.

### ETAPA 7. Revisão do mundo e da interface
Só revisão. Visite os locais de dia, de noite e com chuva, e abra mapa, inventário, conversa e combate. Procure peça flutuando, textura esticada,
superfície piscando, cor fora da paleta, texto difícil de ler. Corrija defeito visual claro por JSON, modelo ou `theme.css`. Não mude posição de
missão, caminho, colisão nem o desenho do mapa.

### ETAPA 8. Cutscene "Despertar" (opcional, só se o dono do projeto pedir)
Ainda não existe roteiro: ele é a primeira entrega. O pedido completo está em `docs/PENDENTE.md`, seção 2, e deve ir para `design/cutscenes/despertar/`. Onde o texto disser montante de
jade, considere a Lâmina de Brasa.

---

## 6. O que depende do programador

Não tente resolver isto. Registre em `design/notes/requests.md` com a sua recomendação artística.

| Assunto | O que o jogo faz hoje |
|---|---|
| Dor só para quando ela está armada, dor pelos lados, dor leve e forte | só existem `hurt` e `hurtBack` |
| Dedos com poses próprias | os clipes não têm dedos; a mão só abre ou fecha pelos valores de `weapon.grip` |
| Expressão de esforço, medo, boca na fala | os humores são fixos no código |
| Pé na saída da esquiva (14,4 cm), nos degraus (9,7 cm) e no primeiro passo da rampa (8,3 cm) | a trava dos pés é do código |
| Corpo que se ajusta à inclinação do chão na dor, na queda e na morte | não existe |
| Confirmar 60 quadros por segundo numa placa de vídeo real | nunca foi medido |

Você pode sugerir as poses e os valores que gostaria de ver. Não crie clipes para papéis que o jogo ainda não lê.

---

## 7. Como trabalhar cada item

1. **Olhe** a versão atual, em pelo menos dois ângulos. Escreva três defeitos.
2. **Mude uma coisa só.**
3. **Meça** e gere a folha de quadros.
4. **Olhe a folha.** Número bom com pose feia não está pronto.
5. **Escreva três defeitos** da versão nova. Corrija e repita.
6. **Pare quando** a medida passar e a crítica não achar defeito grave. Depois de três tentativas sem avanço no mesmo ponto, anote e siga.

```bash
npm run dev -- --port 5179 --strictPort                             # deixe rodando
node scripts/anim-metrics.mjs guarda,hurtArmada,hurtBackArmada      # medidas
node scripts/anim-sheet.mjs <pasta> hurtArmada --video --gif        # folha e filme
node scripts/anim-criaturas.mjs <pasta> golem,skeleton --medidas    # criaturas
node scripts/combat-shots.mjs <pasta>                               # luta dentro do jogo
npm run validate:design && npm test && npm run build                # sempre, antes de cada commit
```

Cenas que existem: `correr, andar, parada, disparar, parar, virar180, pular, curva, esquiva, pularCorrendo, quedaAlta, guarda, rampa, andarArmada,
degraus, saque, saqueCombo, combo5, iai, slash1` a `slash5, guardar, carregado, aereo, corteDash, azul, solar, danca, bloqueio, aparada, hurt, hurtBack,
hurtArmada, hurtBackArmada, derrubada, morte, idle:cabelo, idle:horizonte`. Com `?demo` no endereço, o jogo mostra as animações uma a uma.

**Cuidados**
- A medida depende da cena anterior. Meça várias em sequência e compare sempre com a mesma lista.
- Não salve nada em `design/` durante uma captura: a página recarrega e a captura quebra.
- Em `cabeça`, `corpo`, `pernas` e `chão`, número negativo significa que a lâmina atravessou.
- No máximo 3 navegadores de teste ao mesmo tempo.
- Nunca altere, pule ou afrouxe um teste ou o validador para passar.

---

## 8. Quando está pronto

- [ ] Pulso direito até 42° de torção e 72° de flexão em todas as cenas, inclusive dor.
- [ ] Pulso esquerdo até 65° de torção.
- [ ] Mão a até 2 cm do cabo; lâmina sem atravessar corpo, cabelo ou chão, com 2 cm de folga.
- [ ] Fio até 15° no pior quadro.
- [ ] Pé até 3 cm por apoio, menos nos casos da seção 6, que ficam registrados.
- [ ] Nada do que já estava bom piorou, com a comparação antes e depois.
- [ ] Quatro paradas novas aparecendo no jogo.
- [ ] Golem e esqueleto com morte pelas costas; dragões com asas sem estalo e pose de vigia.
- [ ] Clipes antigos e 28 NPCs revisados, com nota de cada um.
- [ ] `validate:design`, testes e build passando.
- [ ] Nenhum arquivo fora da lista da seção 1 alterado (`git diff --stat` confirma).
- [ ] `CREDITS.md` atualizado.

## 9. O que entregar

1. A branch com um commit por item, em português.
2. `design/notes/refino-design.md`: por item, os defeitos que viu, o que mudou, a medida antes e depois e o que não conseguiu.
3. Folhas e vídeos de antes e depois em `design/notes/capturas-animacao/refino/`.
4. Os pedidos ao programador em `design/notes/requests.md`.
5. Uma mensagem final curta: o que ficou pronto, o que falta, e o que você **não** conferiu. Sem exagero: se só mediu e não olhou, diga.

**Comece agora pela Etapa 1, item 1.1.** Se algo não estiver claro, escolha a opção mais segura, anote no diário e continue.
