# AGENTS.md — instruções para o ChatGPT / Codex

Jogo 3D de ação/aventura em mundo aberto, estilo anime (cel-shading), no navegador (Three.js + Vite, ES modules).
Você pode fazer tudo: **código** e visual (modelos, animações, efeitos, feel e sons). O Claude também trabalha
neste projeto (`CLAUDE.md`). Responda em português; texto de interface é pt-BR.
Se a tarefa for o prompt [docs/PROMPT-DESIGN-GPT.md](docs/PROMPT-DESIGN-GPT.md) (só design), os limites dele valem.

## 1. Antes de qualquer coisa: ler o mapa

**Leia [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) inteiro antes de executar código, rodar comandos ou editar
qualquer arquivo** (código, JSON, modelo, animação, script, configuração ou documento). Vale para toda tarefa,
mesmo pequena. A única coisa permitida antes disso é o que for preciso para ler o próprio mapa.

- Leia no começo de cada sessão e de novo se o contexto for resumido ou compactado. Lembrança e resumo não contam.
- Se a leitura for cortada, leia em partes até a última linha.
- Depois de ler, siga a seção "Navigation Guide" para achar onde mexer e a seção "Gotchas" para o que não quebrar.
- O mapa pode estar desatualizado. Se ele discordar do código, o código vale: corrija o mapa na mesma entrega.

## 2. Antes de editar

1. Abra os arquivos que vai mudar e quem os usa. Não escreva código com base só no mapa ou em suposição.
2. Vai mexer em dados de `design/`? Leia a seção correspondente de `design/SCHEMA.md`.
3. Veja [docs/PENDENTE.md](docs/PENDENTE.md) se a tarefa tocar em trabalho inacabado.
4. Rode `git status`. Mudanças que você não fez são do usuário: não desfaça, não sobrescreva, não inclua em commit.
5. Pedido ambíguo que muda o resultado: pergunte. Caso contrário, escolha o padrão óbvio e diga qual foi.

## 3. Regras de código e dados

- **Data-driven:** tudo que é visual, sonoro ou de sensação de jogo vem de `design/**/*.json`, não fica fixo no
  código. No código, só fallbacks neutros (cinza `#888`, magenta `#ff00ff`, números que só evitam crash).
  Atributos de gameplay ficam em `src/game/catalog.js`.
- Não copie personagens, monstros ou marcas de jogos comerciais. Referências servem só para ritmo, escala e impacto.
- `design/SCHEMA.md` é o contrato. Mudou código que lê design: atualize o SCHEMA e `scripts/validate-design.mjs`
  no mesmo commit.
- Unidades: metros, segundos, graus. Cores `"#rrggbb"`. Campo novo é opcional, com default documentado.
- Desempenho: 60 fps em GPU integrada. Instancing para grama e scatter, geometrias compartilhadas, nenhuma
  alocação nova por frame.
- Movimento fluido: aceleração e desaceleração, rotação suavizada, coyote time, buffer de pulo.
- Faça só o que foi pedido. Sem refatoração de brinde, arquivo novo desnecessário ou dependência nova sem avisar.
- Corrija a causa do bug, não o sintoma. Reproduza antes de consertar sempre que der.

## 4. Armadilhas que estragam o projeto

- Clipes e tempos de golpe são gravados por scripts de `design/blender/` (`esgrima.py`, `clipes.py`): antes de
  editar à mão um JSON ou `.glb`, confira no mapa qual script o gera.
- `map.scatter`: só acrescente no fim. Inserir ou reordenar embaralha o mundo.
- `atlas.py` reescreve as 16 estruturas de uma vez; rode `veios.py` depois. Antes de rodar qualquer script de
  `design/blender/`, confira no mapa o que ele sobrescreve.
- Há pares CPU/GPU (vento, ondas, grade de água) que precisam mudar juntos. Ver "Keep in sync" no mapa.
- Saves ficam em `localStorage` sem migração: não mude o formato sem tratar o save antigo.
- Scripts de arte ficam em `design/blender/` e nunca são importados pelo jogo.
- No Git Bash, `python` é o atalho da Microsoft Store: use `uv run python`.

## 5. Antes de dizer que está pronto

```bash
npm run validate:design
npm test
npm run build
```

Depois teste no navegador (`npm run dev`, porta 5179) ou capture sem tela:

```bash
node scripts/shot.mjs "http://localhost:5179/?autotest=2.3&mode=run&cam=90" <pasta-temporaria>/shot.png
```

- Mudança visual: **olhe a imagem**. A captura headless mostra um único quadro, então movimento e feel precisam
  de teste no jogo rodando. Parâmetros de URL: SCHEMA §21 e "Commands and Testing" no mapa.
- Mexeu em pisos ou estruturas: rode `scripts/audit-floors.js` (`fight`, `poke` e `grassInside` devem dar 0).
- Mudou módulos, fluxos ou onde mexer: atualize o mapa.
- Relate o que foi de fato testado. Se algo falhou ou não foi verificado, diga.

## 6. Segurança, git e licenças

- O repositório no GitHub é **público**: nada de chaves, senhas, e-mail ou dado pessoal em arquivo ou commit.
- Commit e push só quando o usuário pedir. Para código, trabalhe em branch nova, não direto no `master`; sem `push --force`, `reset --hard` ou apagar
  arquivo não rastreado sem confirmação.
- Asset externo: só com licença que permita uso em repositório público, e com linha em `design/assets/CREDITS.md`.
- Não copie jogo, arte ou música de terceiros: faça original.
- Comece atualizado: `git pull` antes de mexer (há trabalho feito na nuvem e no computador).
