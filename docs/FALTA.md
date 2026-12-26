# Veyrath: tudo o que ainda falta

Escrito em 2026-12-24 e atualizado em 2026-12-26 para quem vai continuar o trabalho (pessoa ou IA). Não supõe conhecimento anterior.
O que a revisão geral achou e mudou está em [AUDITORIA.md](AUDITORIA.md).
A parte 1 trata das animações, a última etapa feita. A parte 2 junta as outras pendências registradas no projeto, sem nova conferência.

Para a parte de design, há um prompt pronto: [PROMPT-DESIGN-GPT.md](PROMPT-DESIGN-GPT.md). Para refazer do zero as animações, os ataques e a espada: [PROMPT-CODEX-ANIMACOES.md](PROMPT-CODEX-ANIMACOES.md).

## 0. Antes de começar

**O projeto:** jogo 3D de ação e aventura em mundo aberto, estilo anime (cel-shading), no navegador, com Three.js e Vite.
A protagonista é a Iara, que luta com espada. Visual, som e sensação de jogo ficam em `design/**/*.json`.

**Leia, nesta ordem:** `CLAUDE.md` (regras), `docs/CODEBASE_MAP.md` (onde fica cada coisa), `design/SCHEMA.md` §46 (campos de animação),
`docs/GOAL-animacoes.md` (critérios) e `design/notes/animacoes.md` (diário, causas e o que já foi tentado).

**Limites da etapa de animação:** não mexer em mapa, história, interface, modelos de NPC, dano ou vida. Não copiar personagens nem marcas de
jogos comerciais. Clipe de terceiros só com licença que permita redistribuir, anotada em `design/assets/CREDITS.md`.

**Comandos** (`npm run dev` precisa estar rodando na porta 5179 para os quatro últimos):

```bash
npm run validate:design && npm test && npm run build
node scripts/anim-metrics.mjs combo5,parar        # medidas; "tudo" mede todas as cenas
node scripts/anim-sheet.mjs <pasta> combo5        # folha de quadros; --video --gif gera filme
node scripts/anim-criaturas.mjs <pasta> goblin,wolf --medidas   # ou "inimigos", "npcs"
node scripts/anim-alocacoes.mjs slash1 .          # quem aloca memória; demora de 1 a 2 minutos
```

- `?demo` no endereço do jogo mostra as animações uma a uma.
- Antes e depois: `design/notes/capturas-animacao/`. Os números abaixo são de `depois/medidas.json`, salvo aviso.
- Limites pedidos: mão a até 2 cm do cabo, fio a até 20° da direção do corte, pé deslizando menos de 3 cm por passada.

**Já está bom, não estrague:** andar, correr, disparar, parar, curva e meia-volta deslizam 0,1 cm ou menos; combo de 5, 0,3 cm. A mão fica a
até 1,8 cm do lugar no cabo em todas as cenas. Fio do combo: média de 5°, pior quadro 13°. Meça de novo depois de cada mudança.

## 1. Animações

### 1.1 Prioridade alta

**A. Reações com a espada na mão: resolvido em 2026-12-25**
- Ela agora tem clipes próprios de quem está armada: `golpeada`, `golpeadaTras` e `guardaQuebrada` (cenas de medição com os mesmos nomes).

**B. Pé que desliza: resolvido, sobram dois casos pequenos**

O pé da heroína passou a ser um apoio de verdade (`src/character/sole.js`, SCHEMA §49). Deslize em centímetros, antes e agora:

| Cena | Antes | Agora | Cena | Antes | Agora |
|---|---|---|---|---|---|
| `esquiva` | 14,4 | 0,2 | `hurtBack` | 5,9 | 0,6 |
| `slash5` | 10,0 | 0,1 | `saqueCombo` | 3,8 | 0,3 |
| `degraus` | 19,9 | 0,4 | `hurt` | 0,9 | 1,9 |
| `slash3` | 9,5 | 0,1 | `derrubada` | 3,2 | 3,2 |
| `rampa` | 8,3 | 4,3 | andar, correr, parar, curva, pulos | até 9,5 | até 0,3 |

- Sobram `rampa` (últimos quadros do pouso) e `derrubada` (ao levantar, 1,37 s).
- **A medida depende da cena anterior.** Meça várias em sequência na mesma página, e não só uma: foi assim que uma parada "boa" de 2,4 cm
  revelou 84 cm.

**C. 60 quadros por segundo nunca foram confirmados**
- A máquina de teste não tem placa de vídeo. Só se sabe que a animação da heroína custa cerca de 2 ms de processador por quadro lá.
- Fazer: abrir o jogo com `?bench` num computador comum, de preferência com vídeo integrado, na vila, na floresta e em luta com vários inimigos.
- Pronto quando: houver números de uma máquina real anotados no diário.

### 1.2 Prioridade média

**D. Lâmina encostando no corpo**
- `aereo`: entra 2,5 cm na região da cabeça ou do cabelo (0,65 s).
- `solar`: a ponta entra 1,1 cm no chão (0,55 s).
- Folga de só cerca de 1 cm da cabeça em `combo5` (1,73 s), `slash5` (0,30 s) e `danca` (1,63 s).
- Onde: tomadas `air`, `solar`, `slash5` e `danca` em `design/blender/esgrima.py`. Depois de gerar o clipe, rever o fio.

**E. Fio da lâmina**
- `danca`: um quadro entre 15 e 21°, conforme a medição, em 1,17 s (quarto corte, plano `QUEDA`).
- `slash2` isolado: 18,5° em 0,13 s, perto do limite.
- Nos golpes 2 e 3 o rastro passou a acender mais tarde, então os quadros de armação saíram da janela medida. Parte da melhora do pior quadro
  (de 26 para 13°) vem disso, e não de mudança no movimento.

**F. Braço esquerdo e outros giros bruscos em um quadro**
- `corteDash`: pé direito 85° (0,48 s). `solar`: mão esquerda 84° (0,57 s). `danca`: braço esquerdo 84° (1,18 s). `aereo`: antebraço esquerdo
  76° (0,68 s). `slash2`: braço esquerdo 74° (0,52 s). Combo: mão esquerda 72° (0,20 s).
- Parte é a velocidade do próprio golpe. Olhar quadro a quadro e só corrigir onde houver estalo visível.
- A torção do pulso esquerdo chega a 83° (`azul`) e a cerca de 80° (`danca`, `slash1`, combo). O gerador corta em 65° só com a mão solta.

**G. Dragões e outras criaturas: resolvido, sobram golpes rápidos**
- As asas giravam até 65° por quadro porque o gerador misturava direções quase opostas. Agora mistura giros (`dragoes.py`): decolar 30°, morrer 17°,
  rugir 23°. Golem e esqueleto ganharam morte pelas costas; dragões deitam e gosmas olham em volta quando não há ninguém (`Vigia`).
- Os maiores giros que restam são a velocidade do próprio golpe: `estocada` do esqueleto (60°), `bote` do lobo (52°, osso pequeno da pata),
  flechas do arqueiro (45°). Olhe quadro a quadro antes de mexer.

**H. Terreno irregular: resolvido**
- Inimigos e NPCs dobram as pernas conforme o chão; lobo, gosma e dragão inclinam o corpo; caído ou morto deita na ladeira
  (`src/character/footing.js`, SCHEMA §49).

### 1.3 Para chegar perto de AAA

**I. Naturalidade.** Tudo é feito por script. Falta a riqueza de captura de movimento: microajustes, assimetria, sobreposição de tronco e ombros,
troca de peso antes de cada passo. Duas saídas: captura própria ou biblioteca com licença livre, retargetada pelo sistema que já existe em
`modelHero.js`, ou uma passada manual de animador nos clipes principais (andar, correr, combo, dor).
A tentativa de usar outra biblioteca parou porque o site não era acessível do ambiente de trabalho.

**J. Mãos e dedos.** Os dedos têm basicamente aberto e fechado. Faltam poses para gestos, conversa, apoio no chão ao cair e levantar, e escalada.

**K. Rosto: resolvido na heroína** (esforço, dor e foco na luta). Os NPCs falam por sílabas e gestos; os modelos deles não têm boca que mexa.

**L. Tecido e cabelo.** Usam molas e colisores simples. Conferir saia e cabelo contra o corpo nos giros, na queda e deitada.

**M. Pouca variação.** Há duas dores (frente e costas), duas variações de parada (cabelo e horizonte) e um pouso por altura. Faltam dor pela
esquerda e direita na heroína, dor leve e forte, mais paradas e variação de passo.

**N. Clipes antigos.** Natação, escalada, planador e deslizar foram revistos por folha de quadros em 2026-12-26 e estão bons. Faltam o barco e as
cenas de medição desses movimentos, a criar em `scripts/anim/laboratorio.js`.

### 1.4 Limpeza técnica

- **Memória por quadro:** o perfil ainda mostra números temporários, na maior parte dentro de `multiplyMatrices`, da Three.js, e da física de
  cabelo do three-vrm. O rastro sem fogo (`updateTrail`, em `src/character/weapon.js`) cria vetores, mas só roda se a arma não tiver fogo.
- **Medidas gravadas:** `depois/medidas.json` é anterior ao último ajuste de rampa e degraus. Gerar de novo com `--json=`.
- **`?demo`:** a tela não foi reaberta depois da última mudança, que esconde a heroína quando uma criatura aparece. Conferir.
- **Vídeos:** a comparação cobre combo, carregado, dança, aéreo, guardar e parar. Faltam azul, solar, iai e corte na esquiva.
- **Críticas:** as avaliações visuais foram por folhas de quadros e capturas. Falta alguém jogar e avaliar o ritmo com o controle na mão.

### 1.5 Armadilhas conhecidas

- `esgrima.py` regrava os tempos dos golpes em `design/character/weapon.json`. Mudou um tempo no JSON, mude também no script.
- `design/blender/clipes.py` troca só as animações dentro dos `.glb` de inimigos e NPCs. Não reexporte o modelo inteiro.
- A inércia das transições roda antes da trava dos pés, dentro de `Life.update`. Inverter a ordem traz o deslize de volta.
- O plano do cotovelo esquerdo é lido antes de o ombro avançar (`leftToHilt`, em `weapon.js`). Depois, o braço estala 165°.
- Salvar em `src/` ou `design/` durante uma captura recarrega a página e quebra a captura.
- Use no máximo 3 navegadores de teste ao mesmo tempo em máquina com 4 núcleos e sem placa de vídeo.

## 2. Outras pendências do projeto

Vêm de documentos anteriores e não foram conferidas de novo agora.

- **Cutscene:** resolvido. Abertura, entrada dos chefes e finais estão em `design/game/cenas.json` (SCHEMA §50). O pedido antigo, com o montante de
  jade, está em `docs/PENDENTE.md`, seção 2, e só vale se essa espada voltar.
- **Montante (espada gigante):** saiu do jogo e está na branch `personagem-v2`. A seção 1 de `docs/PENDENTE.md` só vale se ele voltar.
- **Protagonista:** pele e olhos ainda são os da base; costuras do vestido são pintadas, sem volume (`docs/progresso.md`).
- **Som:** conferido por análise de sinal. Falta uma pessoa ouvir a mixagem.
- **Desvio de obstáculos:** 1 de 57 pares de pontos testados falhou, perto de quatro-fontes (-343,7, 234,7).
- **Colisão de piso:** 1,5 m² sem colisão, divididos entre 5 marcos (`design/notes/combate-aaa.md`).
- **Sugestões antigas:** margem lateral da câmera em passagem estreita e mapa com todas as regiões numa vista (`design/notes/requests.md`).
  Não verifiquei se já foram atendidas.

## 3. Ordem sugerida

1. Medir 60 fps numa máquina real e jogar 15 minutos anotando o que incomoda (C).
2. Reações armadas (A) e, junto, o pé no impacto (parte de B).
3. Saída da esquiva, pulo e degraus (resto de B).
4. Lâmina no cabelo e no chão (D) e quadro da dança (E).
5. Dragões e mortes que faltam (G).
6. Naturalidade, rosto, mãos e clipes antigos (I a N).

Para cada item: mudar uma coisa, medir, **olhar a folha**, anotar três defeitos, corrigir e repetir. Só marcar como pronto com validação, testes e
build passando e com a captura conferida. Se três tentativas falharem no mesmo ponto, registrar no diário e seguir.
