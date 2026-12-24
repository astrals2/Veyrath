# Entrega curta · Pena, guarda e primeiro corte

[Sequência na câmera do jogo](jogo.mp4) · [Comparação com 58d976d](comparacao.mp4) · [Preview da compilação](preview.png)

O laboratório usa o controle, o avatar, os clipes e a arma do jogo sobre piso de referência. O vídeo normal une saque, guarda e comando do primeiro golpe. A comparação alinha as tomadas de saque, guarda, primeiro golpe e retorno à bainha em 25°, a 30 quadros por segundo. Sem áudio. Os índices abaixo começam em zero na simulação a 60 Hz.

## O que mudou

- O encaixe acompanha a curva da lâmina. A bainha recua durante a retirada, com encurtamento sincronizado da ponta. A rosa dos ventos ganhou folga interna. No ensaio anterior o aço escapava pelo fundo nos quadros 10 e 11 do saque e 49 a 61 da volta a 30 Hz.
- A guarda transfere o peso da perna direita para a esquerda enquanto a ponta procura a margem. O apoio usa a orientação do clipe. O porte em movimento continua na fonte anterior.
- O primeiro golpe parte da guarda e tenta abrir a linha em diagonal. Mantive o instante de contato, o cancelamento e o dano. O avanço passou de 95 cm em 170 ms para 46 cm em 100 ms a partir de 66 ms, para chegar com o contato. É a segunda revisão, ainda reprovada. A primeira aproximou as mãos e mudou a orientação do fio. A segunda diminuiu o giro de preparação e distribuiu a torção no antebraço. O movimento fica disponível para inspeção nesta branch.

## Picos medidos

| Cena | Deslize em cm | Erro no cabo em cm | Torção D / E em graus absolutos | Flexão D em graus |
|---|---:|---:|---:|---:|
| Saque | 0,38 | 1,80 | 18,08 / 27,90 | 62,04 |
| Guarda | < 0,01 | 0,17 | 23,70 / 30,79 | 64,38 |
| Primeiro corte isolado | 0,484 | 1,80 | 22,29 / 32,89 | 141,78 |
| Pelo comando | 0,455 | 1,68 | 22,29 / 40,86 | 141,74 |
| Guardar | 7,54 | 0,25 | 27,39 / 19,06 | 61,96 |

A guarda chega a 2,89° por quadro no osso mais rápido. Na tomada de comando o impacto ocorre no quadro 10 (0,167 s). A simulação manteve a lâmina a pelo menos 13,22 cm de corpo, cabeça, pernas, cabelo e piso no corte isolado.

## Defeitos abertos

1. Quadro 10 do corte. Flexão do pulso direito de 141,78°, limite 72°.
2. Quadro 12 do corte. O fio se afasta 117° da direção de deslocamento, limite 15°. Pelo comando o desvio também ocorre, com 115,24°. Encerrado após duas rodadas.
3. Quadro 5 de guardar. O apoio direito arrasta 7,54 cm na entrada do clipe anterior, limite 3 cm. A intervenção nessa cena se limitou à passagem da lâmina.

## Testes

Validação de design sem avisos, 56 testes aprovados, build concluído e preview no Chromium com nove fontes, 17 movimentos e zero erros. O teste de duração agora verifica cada nome na fonte declarada pelo movimento. Para repetir as medidas, usar o Vite na porta 5179 e executar `node scripts/anim-metrics.mjs guarda,slash1,comando,saque,guardar`. Para conferir as superfícies, usar `node scripts/anim-prova-arma.mjs /tmp/pena`.

## Conferência das superfícies

O teste de interseção entre os triângulos da espada e da bainha cobriu todos os 80 quadros do saque e os 157 da volta. Zero interseções. Na guarda, as duas luvas foram examinadas em todos os 133 quadros, sem cruzar o cabo. A verificação das luvas no corte isolado também terminou sem falhas em 60 quadros.

Na comparação, a guarda antiga quase não muda a altura do bico. A nova baixa o apoio, abre o espaço à direita do rosto e conduz a ponta para fora. Nos quadros 4 a 6 do vídeo do golpe a ponta passa à frente da cabeça, e o clarão encobre parte do punho. O erro de flexão foi identificado pelos ossos do avatar.
