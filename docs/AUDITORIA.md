# Auditoria do Veyrath: o que foi achado, o que mudou e o que falta

Feita em dezembro de 2026, na branch `claude/nice-volta-oedfh2`. Revisão do código, dos dados e do jogo rodando, seguida das correções e melhorias.
As medidas vêm de um contêiner sem placa de vídeo. Elas servem para comparar antes e depois, e não dizem quantos quadros por segundo um computador comum faz.

## 1. Resumo

| Área | Antes | Agora |
|---|---|---|
| Testes automáticos | 53 | 109 |
| Processador para preparar um quadro (vila e floresta) | 24 ms | 11,3 ms |
| Triângulos por quadro: campo / floresta / vila | 3,16 / 2,83 / 1,97 milhões | 2,39 / 2,14 / 1,48 milhões |
| Pé da heroína deslizando na esquiva | 14,4 cm | 0,2 cm |
| Asas do dragão ao decolar, maior giro em um quadro | 65° | 30° |
| Falas de moradores | 33 | 93 |
| Cenas dirigidas | nenhuma | abertura, quatro chefes, três finais com créditos |

## 2. Erros achados e corrigidos

| Gravidade | Erro | Onde |
|---|---|---|
| Alta | Matar um inimigo caído lançava uma exceção: não contava moeda, missão nem chefe | `combat/fighter.js` |
| Alta | Setas e controle não moviam o foco em nenhum menu | `ui/foco.js` |
| Alta | Toque curto se perdia quando o quadro demorava | `core/input.js` |
| Alta | O motor recalculava a posição de mais de dez mil objetos parados a cada quadro | `util/parado.js`, `world/props.js` |
| Média | O ambiente do lugar inicial ficava mudo, e podia tocar depois da saída | `sfx/audio.js` |
| Média | Câmera do controle girava mais rápido em telas de mais hertz | `core/input.js` |
| Média | O navegador respondia tarde à captura do mouse e fechava o menu recém-aberto | `main.js` |
| Média | Grama ficava preta à noite; chão pontilhado entre as faixas de luz | `render/grass.js`, `terrainMaterial.js` |
| Média | Colunas de ar usavam a posição da jogadora como relógio | `world/cenario.js` |
| Média | Goblin arqueiro disparava do osso errado | `design/game/enemies.json` |
| Média | Corpo lançado pelo último golpe caía com duas gravidades | `combat/fighter.js` |
| Baixa | Fios pontilhados nas copas: folhas vistas de perfil | `render/materials.js` |
| Baixa | Marcas de areia e simulação da água dependiam da taxa de quadros | `world/sandField.js`, `waterField.js` |
| Baixa | Partículas caíam no piso do jogador, e não no delas | `vfx/particles.js` |
| Baixa | Câmera voltava num salto depois de uma parede | `player/camera.js` |

## 3. Melhorias

- **Combate:** esquiva perfeita com câmera lenta e contra-ataque, postura e golpe final com câmera própria, golpes que derrubam, inimigos que enxergam e ouvem,
  aviso de golpe fora da tela e o golpe Reticências (SCHEMA §47).
- **Inimigos:** doze elites cobertos de tinta, cada um com um nome roubado, três poderes e prêmios (§48).
- **História:** abertura, entrada dos chefes, três finais, créditos e falas que mudam com o capítulo (§50).
- **Animação:** apoio real de cada pé, corpos que seguem a ladeira, reações com a espada na mão, rosto na luta, asas e morte refeitas (§46, §49).
- **Imagem:** bordas suaves, grama iluminada, penhascos contínuos, luz de figura à noite e traço de tinta em volta de heroína, moradores e inimigos (§24, §52).
- **Interface e som:** tela de título, opções, três dificuldades, menus e mapa por teclado ou controle, vibração, nomes sem sobreposição, som posicional e tema próprio (§51).
- **Desempenho:** sombra feita por uma malha leve por corpo, árvores com três níveis de detalhe e objetos parados fora da conta (§37, §52).

O jogo tinha dois nomes na tela, "Atlas da Aurora" e "GameNew". Passou a mostrar **Veyrath, A tinta que fugiu**. Para trocar, edite `hud.json → titulo`.
Para pôr o seu nome nos créditos, edite `hud.json → creditos`.

## 4. Movimentos antigos, revistos por folha de quadros

Nado (parado, normal e rápido), escalada (subir e de lado), planador (abrir, planar e curva) e deslize: poses contínuas, mãos e pés no lugar, sem estalo visível.
No barco, as mãos ficam no leme, e os seis barcos navegam. Nenhum desses movimentos foi refeito. Faltam medidas de contato para eles em
`scripts/anim/laboratorio.js`.

## 5. O que não foi possível provar aqui

- **60 quadros por segundo:** abra o jogo com `?bench` num computador comum e anote o resultado.
- **Som:** o tema do título e os sons novos foram feitos por script e conferidos por volume, pico e cliques. Ninguém ouviu ainda.
- **Controle físico:** testado com um controle simulado. A vibração de verdade precisa de um aparelho.
- **Corte da esquiva no instante zero:** o defeito foi achado lendo o código. O teste passa com a correção, mas o "antes" dele falhava por outro motivo.

## 6. O que falta

| Prioridade | Item |
|---|---|
| 1 | Medir numa máquina real e jogar 15 minutos com som, anotando o que incomoda |
| 2 | Naturalidade dos movimentos: captura própria ou biblioteca com licença livre (é o que mais separa o jogo de um AAA) |
| 3 | Dedos com mais poses; dor da heroína pela esquerda e pela direita |
| 4 | Lâmina encosta no cabelo em `aereo` (2,5 cm) e no chão em `solar` (1,1 cm); pé desliza no pouso em rampa (4,3 cm) e ao levantar da queda (3,2 cm) |
| 5 | Aviso "Local descoberto" pode cobrir a barra do chefe em janelas muito baixas |
| 6 | Modo foto |

A lista técnica completa continua em [FALTA.md](FALTA.md).
