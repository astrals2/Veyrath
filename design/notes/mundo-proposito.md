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

- **Os nomes são deduzidos, não achados.** Cada nome tem 4 candidatos e 3 pistas. Cada pista deixa dois candidatos de pé; só as três juntas
  deixam um. Errar seca a lâmina: é preciso reler uma pista para colher tinta de novo. Assim não dá para acertar no chute.
- **A espada é uma pena de escrever.** A lâmina passa a ter o canal e o olhal de uma pena, e a tinta corre nela (T9).
- **Ponte, farol, mina:** usam a geometria que já existe (vão no meio do tablado, cristal da lanterna, porta lacrada, trono).
- **Os vídeos de referência** não abrem neste ambiente (rede restrita); vale a descrição do pedido.
- **Bibliotecas** (Jolt, Recast, Effekseer): não entram. Física, busca de caminho e efeitos próprios já existem e são testados; cada uma traria
  de 0,3 a 2 MB de WASM sem resolver nenhum critério desta lista.
- **Skills de apoio:** já estão em `.claude/skills/veyrath-skill-combo/references/`; não há outra pasta para copiar.

## Bloqueios

Nenhum.

## Críticas

## Progresso

| Data | O que mudou | O que passou | O que falhou |
|---|---|---|---|
| 2026-12-23 | M1: objetivo, diário e diagnóstico | D1 a D10 verificados | D8 estava desatualizado; D9 tem falas sobre coisas que não existem na cena |
