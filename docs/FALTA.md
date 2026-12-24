# Veyrath: tudo o que ainda falta

Escrito em 2026-12-24 para quem vai continuar o trabalho (pessoa ou IA). Não supõe conhecimento anterior.
A parte 1 trata das animações, a última etapa feita. A parte 2 junta as outras pendências registradas no projeto, sem nova conferência.

Para a parte de design, há um prompt pronto: [PROMPT-DESIGN-GPT.md](PROMPT-DESIGN-GPT.md). Para refazer do zero as animações, os ataques e a espada: [PROMPT-CODEX-ANIMACOES.md](PROMPT-CODEX-ANIMACOES.md).

## 0. Antes de começar

**O projeto:** jogo 3D de ação e aventura em mundo aberto, estilo anime (cel-shading), no navegador, com Three.js e Vite.
A protagonista é a Iara, que luta com espada. Visual, som e sensação de jogo ficam em `design/**/*.json`.

**Leia, nesta ordem:** `CLAUDE.md` (regras), `docs/CODEBASE_MAP.md` (onde fica cada coisa), `design/SCHEMA.md` §46 (campos de animação),
`docs/GOAL-animacoes.md` (critérios) e `design/notes/animacoes.md` (diário, causas e o que já foi tentado).

**Limites da etapa de animação:** não mexer em mapa, história, interface, modelos de NPC, dano ou vida. Não copiar personagens nem marcas de
jogos comerciais. Clipe de terceiros só com licença que permita redistribuir, anotada em `design/assets/CREDITS.md`.

**Comandos** (`npm run dev -- --port 5179 --strictPort` precisa estar rodando para os quatro últimos):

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

**A. Pulso torcido quando ela leva dano com a espada na mão**
- Medido: `hurtArmada` torce o pulso direito 97° (em 0,35 s) e antebraço mais mão somam 133°. `hurtBackArmada` dobra o pulso 94° (em 0,18 s) e
  torce 71°. Nos golpes a torção do pulso direito fica em até 42°.
- Causa provável, não confirmada: `hurt` e `hurtBack` foram feitos sem espada, e a lâmina é rígida no punho.
- Caminho: fazer versões armadas em `design/blender/protagonista_gestos.py`, partindo da guarda, e escolhê-las em `src/character/modelHero.js`.
- Pronto quando: torção e flexão ficarem no máximo no nível dos golpes (cerca de 42° e 71°), sem a lâmina tocar o corpo.

**B. Pé que ainda desliza**

| Situação | Cena | Deslize | Observação |
|---|---|---|---|
| Dor pelas costas, armada | `hurtBackArmada` | 22,8 cm | no quadro do impacto (0,08 s) |
| Saída da esquiva | `esquiva` | 14,4 cm | esquiva para freada, em 0,50 s |
| Golpe 5 isolado, saindo da guarda | `slash5` | 10,0 cm | dentro do combo não acontece |
| Degraus | `degraus` | 9,7 cm | medido depois da última correção; o JSON ainda traz 19,9 |
| Golpe 3 isolado, saindo da guarda | `slash3` | 9,5 cm | dentro do combo não acontece |
| Toque da queda alta | `quedaAlta` | 9,5 cm | em outra ordem de cenas deu quase 0 |
| Dor pela frente, armada | `hurtArmada` | 9,2 cm | na volta para a guarda (0,88 s) |
| Toque do pulo parado | `pular` | 8,7 cm | pé direito, ao tocar o chão |
| Primeiro passo na rampa | `rampa` | 8,3 cm | medido depois da última correção; o JSON traz 10,9 |
| Dor pelas costas, sem arma | `hurtBack` | 5,9 cm | no impacto |
| Saque emendado no combo | `saqueCombo` | 3,8 cm | na troca de golpe |
| Derrubada | `derrubada` | 3,2 cm | ao levantar |

- Onde mexer: `lock()` e `feet()` em `src/character/life.js`; tempos de transição em `animation.inertia` no `design/character/hero.json`.
- Quando o pé ainda está chegando ao chão, o certo é ele pousar no lugar final, e não travar no meio do caminho. Vale para pulo, queda e dor.
- **A medida depende da cena anterior.** Meça várias em sequência na mesma página, e não só uma: foi assim que uma parada "boa" de 2,4 cm
  revelou 84 cm.
- Já tentado e reprovado: soltar a sola pela velocidade também na freada levou a parada de 2,4 para 41 cm. Por isso `footBrush` só vale na meia-volta.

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

**G. Dragões e outras criaturas**
- Asas do dragão giram até 65° por quadro ao decolar e 46° ao morrer. Fonte: `design/blender/dragoes.py`.
- Braço do esqueleto gira 62° em um quadro ao levar golpe pelas costas. Fonte: `design/blender/golpes.py`.
- Golem e esqueleto não têm morte pelas costas (`DeathTras`) e usam a comum. Slimes e dragões também não têm, o que pode ser aceitável pelo corpo.
- Slimes e dragões não têm o clipe de vigia (`Vigia`).
- A passada dos dragões foi reajustada depois da última medição: medir de novo se a pata acompanha a velocidade.
- O aviso antes do golpe dura menos de 0,35 s no `corte2` do goblin (golpe emendado) e nos recuos. Conferir jogando se é justo.

**H. Terreno irregular**
- As reações (dor, queda, levantar, morte) não ajustam o corpo à inclinação do chão. Está anotado desde a etapa anterior e não foi refeito.
- Testar em rampa forte, escada da vila e beira de água.

### 1.3 Para chegar perto de AAA

**I. Naturalidade.** Tudo é feito por script. Falta a riqueza de captura de movimento: microajustes, assimetria, sobreposição de tronco e ombros,
troca de peso antes de cada passo. Duas saídas: captura própria ou biblioteca com licença livre, retargetada pelo sistema que já existe em
`modelHero.js`, ou uma passada manual de animador nos clipes principais (andar, correr, combo, dor).
A tentativa de usar outra biblioteca parou porque o site não era acessível do ambiente de trabalho.

**J. Mãos e dedos.** Os dedos têm basicamente aberto e fechado. Faltam poses para gestos, conversa, apoio no chão ao cair e levantar, e escalada.

**K. Rosto.** Existem piscar, olhar e humores simples. Faltam esforço no golpe, dor, medo e boca acompanhando a fala, também nos NPCs.

**L. Tecido e cabelo.** Usam molas e colisores simples. Conferir saia e cabelo contra o corpo nos giros, na queda e deitada.

**M. Pouca variação.** Há duas dores (frente e costas), duas variações de parada (cabelo e horizonte) e um pouso por altura. Faltam dor pela
esquerda e direita na heroína, dor leve e forte, mais paradas e variação de passo.

**N. Clipes antigos.** Natação, escalada, planador, barco e deslizar não foram refeitos nesta etapa. Precisam da mesma revisão: folha, medida e
crítica. As cenas de medição ainda não cobrem esses movimentos; criar em `scripts/anim/laboratorio.js`.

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

- **Cutscene de 30 a 45 s:** não começou. Pedido completo em `docs/PENDENTE.md`, seção 2. O texto fala do montante de jade, que saiu do jogo:
  decidir antes qual espada aparece. O vídeo de referência está só no computador do dono do projeto.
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
