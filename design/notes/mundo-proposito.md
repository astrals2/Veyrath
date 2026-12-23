# Diário: mundo, história e propósito

Objetivo e critérios: [docs/GOAL-mundo-proposito.md](../../docs/GOAL-mundo-proposito.md). Início: 2026-12-23, 18:07 UTC.

## Diagnóstico

Medido na branch `feature/mundo-proposito` (saída do `master` em `8ed2ce9`), no código e no navegador.

| Ponto | Resultado | Evidência |
|---|---|---|
| D1 | **confirmado** | No navegador, os 22 pontos (13 `interact`, 7 `item`, 2 `door`) foram acionados comparando save, vida, painel e cena antes e depois: 22 de 22 não mudam nada. `Game.interact` só trata `npc`, `puzzle` e `chest`; `main.js` toca `interact` |
| D2 | **confirmado** | `src/game/quests.js` sorteia tipo e alvo. No Moinho, Alda fala da fileira vermelha e oferece um enigma no Templo; Dinis fala da farinha e pede 3 presas de lobo |
| D3 | **confirmado** | `SequencePuzzle` embaralha com `Math.random`; três aberturas de `voto` deram três ordens. Nenhuma pista na cena |
| D4 | **confirmado** | Baú 40–120 mikis, enigma 100, chefe só `coins`; `SHOP` tem poção e três melhorias numéricas |
| D5 | **confirmado** | Luz igual depois de 60 s simulados, sem campo de hora em `map.json`; `BOSS_RESPAWN = 600` s |
| D6 | **confirmado** | `HUD.setHints` mostra 12 linhas de uma vez; não existe ação de travar mira em `input.js` |
| D7 | **confirmado** | Nome da espada em 9 arquivos de texto, no `.glb` e em uma captura; especial em `gameui.js`, `input.js` e notas |
| D8 | **parcial** | A pasta final tem **149 MB**, não 136 (a protagonista nova trouxe mais 13). As músicas sem compressão são 29 MB |
| D9 | **confirmado** | Dinis, Alda e Vicente e `espiga-1` a `espiga-4` estão no lugar. **Mas** a fileira vermelha e o poço das falas não existem na cena, e as pás já giram desde o início |
| D10 | **confirmado** | Falas lidas no painel de conversa e no balão, no navegador |

Ajuste por causa de D9: o T1 precisa construir a fileira vermelha, o poço e a placa, e começar com as pás paradas.

## Decisões criativas

- **Os nomes são deduzidos, não achados.** Cada nome tem 4 candidatos e 3 pistas. Cada pista elimina exatamente um
  candidato; só as três juntas deixam o certo (o validador e um teste provam). Errar seca a lâmina: é preciso reler uma pista para colher tinta de novo. Assim não dá para acertar no chute.
- **A espada é uma pena de escrever.** A lâmina passa a ter o canal e o olhal de uma pena, e a tinta corre nela (T9).
- **Ponte, farol, mina:** usam a geometria que já existe (vão no meio do tablado, cristal da lanterna, porta lacrada, trono).
- **Os vídeos de referência** não abrem neste ambiente (rede restrita); vale a descrição do pedido.
- **Bibliotecas** (Jolt, Recast, Effekseer): não entram. Física, busca de caminho e efeitos próprios já existem e são testados; cada uma traria
  de 0,3 a 2 MB de WASM sem resolver nenhum critério desta lista.
- **Skills de apoio:** já estão em `.claude/skills/veyrath-skill-combo/references/`; não há outra pasta para copiar.

## Bloqueios

Nenhum.

## Críticas

### T1, Moinho do Trigo Rubro

- **O que confunde:** a lista completa de controles ocupa um terço da tela e disputa atenção com a pista (`src/ui/hud.js`, `setHints`); um
  personagem ou carroça entre a câmera e a heroína tapa a placa (`src/game/npcs.js`); a faixa “A tinta escorre” ficava sobre o traço seguinte.
- **O que não se entende sem explicação:** por que o poço serve de mirante. A fala de Alda manda olhar de lá, e a câmera sobe sozinha.
- **O que parece sem propósito:** as quatro espigas soltas, até a mó pedir por elas depois do nome.
- **Correções:** placa movida para fora da rota da carroça (`cenario.json → placa-moinho`); personagem colado na câmera some; a faixa é
  recolhida ao começar um traço. A lista de controles sai no T8, que é onde ela é refeita.

### T2 e T3, pontos e enigmas

- **O que confunde:** o selo da Coroa estava deitado no chão, escondido pelo trono (`cenario.json → selo.posicao`); a lista de nomes
  aparecia com ícones de loja, como se um nome fosse uma poção (`theme.css`, regra por número de botões); o cartão de recompensa cobria a
  mensagem do enigma (`gameui.css → .g-reward`).
- **O que não se entende sem explicação:** a árvore e o altar pedem noite, e nada dizia como esperar. Agora os dois textos mandam falar com
  Inês, que faz a hora passar (`interacoes.json`).
- **O que parece sem propósito:** a mó, depois do pão, só cura. Aceitável: é o fim de uma linha que já pagou.
- **Correções:** selo de pé sobre a grade; ícones só na loja; cartão à esquerda da heroína; luz verde, vermelha e dourada sobre cada mecanismo.

### T4 e T5, missões e história

- **O que confunde:** com os nomes escritos fora de ordem, o rastreador ainda manda falar com Dinis. É coerente: ele não sabe que acabou, e a
  conversa fecha a missão na hora.
- **O que não se entende sem explicação:** nada grave. O caderno guarda cada pista lida, então dá para voltar dias depois.
- **O que parece sem propósito:** o final “Avelume” entardecia tão escuro que os estandartes sumiam (`tempo.json → finais.avelume.hora`). Clareado.

### T6 e T7, recompensas e mundo que muda

- **O que confunde:** os três panos de planador pareciam iguais; a tinta multiplicava a estampa colorida e sumia (`glider.js → tingir`). Agora
  o pano perde a cor antes de receber a nova.
- **O que não se entende sem explicação:** a Vela da Lua usa o botão de atacar no ar. A descrição diz, e o cartão mostra a descrição ao ganhar.
- **O que parece sem propósito:** o cartão dos golpes tinha uma barra cinza, como coisa por fazer (`recompensas.json → golpes.*.cor`). Corrigido.

### T8 e T9, ensino, mira e espada

- **O que confunde:** a dica “correr” ficava na tela com um goblin na frente. Dicas de luta, de ferida e de queda passam na frente.
- **O que não se entende sem explicação:** nada grave. A mira solta sozinha 1,4 s depois que uma parede entra na frente.
- **O que parece sem propósito:** a espada tinha nome novo e o modelo antigo, desenhado a partir de obra de terceiros. O modelo saiu; a
  Lâmina de Brasa é malha própria: bico de pena, olhal, canal por onde corre a tinta, guarda de cinco pétalas (cinco nomes) e pomo de tinteiro.
- **Exceção na busca de nomes:** o próprio texto do critério T9, que o pedido manda copiar sem mudar em `docs/GOAL-mundo-proposito.md`.

### T10, tamanho

| Parte | Antes | Depois | Como |
|---|---|---|---|
| Pasta final | 149 MB | **62 MB** | meta: 90 MB |
| Músicas | 29,6 MB | 3,5 MB | WAV → Vorbis q5; mesma duração em amostras, mesmo volume médio (-14,1 dB) |
| `iara.vrm` | 30,1 MB | 11,5 MB | PNG → WebP |
| Malhas `.glb` | 86,0 MB | 39,6 MB | meshopt só na build; 86 arquivos comparados vértice a vértice, 0,5 mm no pior caso |

Som medido no navegador, na versão de produção: explorar, combate e chefe tocam (RMS 0,032, 0,059 e 0,061) e o especial soa por cima (0,079).

### Críticas finais

1. **Partida completa, de Dinis ao rei, só com ações de jogador** (lutas dadas como vencidas). O rei continuava “sem nome” depois de receber um
   nome, Bento seguia “o prisioneiro” depois de solto, o dragão não mostrava o nome escrito. Corrigido (`missoes.json → moradas.nome`,
   `enemies.js → titulo`). Nada impedia o progresso.
2. **Teclado e mouse reais, sem modo de teste; save antigo.** **Grave:** um painel de resposta única só fechava com 1, Esc, J ou clique. Quem
   aperta F ou joga no controle ficava preso no prólogo. Agora F, espaço, Enter e o botão do controle confirmam, e as setas escolhem
   (`game.js → handleKeys`). Se o navegador recusa prender o mouse, aparece o aviso para clicar (`main.js`). O save antigo entra com mikis e poções.
3. **Versão de produção:** a história inteira outra vez, com o final “Ninguém”, mais oito inimigos em luta. Sem problema grave.
4. **Ângulos novos:** caderno no meio da missão, baú, árvore à noite, chuva no moinho, escrita do último nome, trono à noite. Sem problema grave.

Desempenho medido sem desenhar (não é GPU): 2,4 ms por quadro, igual ao `master`. Os dois alocam cerca de 140 KB por quadro, nas matrizes do
Three.js e na física de cabelo do three-vrm; os sistemas novos não aparecem na lista. Os 60 fps em placa integrada precisam ser vistos numa máquina real.

## Progresso

| Data | O que mudou | O que passou | O que falhou |
|---|---|---|---|
| 2026-12-23 | M1: objetivo, diário e diagnóstico | D1 a D10 verificados | D8 estava desatualizado; D9 tem falas sobre coisas que não existem na cena |
| 2026-12-23 | M2: nomes, escrita com a espada, cenário que muda, Moinho completo | 48 testes, validador (cada pista elimina um candidato), 12 capturas do Moinho, estado ao recarregar | a placa ficava atrás da carroça; o roteiro de captura parava longe do moleiro |
| 2026-12-23 | M3: 22 pontos com efeito, 5 enigmas com luz e pista, relógio do mundo (base de T7) | 51 testes; roteiro automático alcançou e usou os 22 pontos; 5 enigmas resolvidos e 1 errado de propósito | o selo ficava atrás do trono; a noite nasceu escura demais |
| 2026-12-23 | M4: 6 missões em cadeia, 6 nomes, 3 finais | cadeia inteira em teste e no navegador; “Ninguém” deixa a Coroa em noite ao meio-dia | o entardecer do final “Avelume” escondia os estandartes |
| 2026-12-23 | M5: 3 golpes, 6 tintas, 3 panos de planador, loja; dia, noite, vento e chuva; chefes não voltam | queda 2,8 → 2,1 m, vigor 7,8 → 4,3, puxão de 4,4 m, corrente +2,9 m; chefe ausente após recarregar | o pano não mudava de cor |
| 2026-12-23 | M6: dicas em etapas, trava de mira, espada e especial próprios | trava em inimigo e chefe, recusa através do moinho, solta em 1,45 s; busca de nomes limpa | dica de andar atrapalhava a luta; um script importava arquivo removido |
| 2026-12-23 | M7: músicas, texturas e malhas menores | 149 → 62 MB; produção testada com imagem e som | o áudio só liga com o clique inicial; o roteiro precisou chamar `start()` |
| 2026-12-23 | Revisão final: nomes que mudam nas pessoas e no chefe, painéis por teclado e controle | 52 testes, validador, build, 4 críticas (as 2 últimas limpas) | painel de resposta única não fechava com F nem no controle |
