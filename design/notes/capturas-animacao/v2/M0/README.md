# M0 · Prova de ida e volta

[Reverência em duas vistas](rig.mp4) · [GLB de teste](v2_prova.glb) · [Referências da base](inventario.md) · [Medição inicial](medidas.md) · [Filmes de 58d976d](base/)

A intenção do teste é transferir uma saudação com os dois pés presos ao chão. O clipe de laboratório fica fora de `design/assets`. Nenhum comando do jogo o usa.

## Como repetir

Com Blender 5.3, NumPy, Chromium, ffmpeg e o Vite de desenvolvimento na porta 5179, na raiz do projeto

```sh
blender -b --factory-startup -P design/blender/animacoes_v2/rig.py -- /tmp/vey-rig --salvar
node scripts/anim-rig.mjs /tmp/vey-rig
node scripts/anim-inventario.mjs --md=/tmp/vey-rig/inventario.md
node scripts/anim-metrics.mjs tudo --md=/tmp/vey-rig/medidas.md
node scripts/anim-sheet.mjs /tmp/vey-rig/base guarda,correr,slash1,hurtArmada,combo5 --video --w=416 --h=480 --az=25
```

A opção `--salvar` grava o rig local editável. O vídeo acima reúne duas passagens do mesmo teste, a −18° e −54°. Para a segunda, mudar o azimute na chamada de `foto` de `estudio.js`. A medição compara a pose avaliada no Blender com os ossos normalizados no VRM real logo após `retarget`, antes da camada de chão, da empunhadura e das molas. O filme inclui a roupa e a espada. A comparação de jogo com o mundo carregado usa os scripts do laboratório separadamente.

## Resultado técnico

| Item | Resultado |
|---|---:|
| Blender da prova | 5.3.1 |
| Ossos no rig / exportados | 61 / 22 |
| Quadros de 0 a 66 | 67 a 60 Hz |
| Distância máxima dos tornozelos ao alvo | 0,0474 mm |
| Erro máximo da trava das duas mãos | 0,0399 mm |
| Avanço mínimo de joelho em Z | 6,12 cm |
| Maior erro angular Blender → Three.js | 0,000031° no braço direito, Q63 |
| Erro máximo da raiz | 0,000037 mm |

A checagem do cabo é uma pose adicional com IK dos dois braços. Ela solta a esquerda e verifica se a mão alcança um alvo separado. Também gira cada pivô do pé direito e confere a posição resultante. O teste de pose compara 1.474 rotações e 67 translações. Nenhum quadro foi descartado.

## Revisão do estudo

- Q18–29 da primeira versão. A tíbia dobrava para trás e deformava a saia. Recalibrei o ângulo dos polos e acrescentei um limite mínimo para o avanço do joelho.
- Q10–28 da segunda. A crítica independente leu uma flexão de joelhos. Recuar o quadril e inclinar o corpo a partir dele tornou a intenção reconhecível.
- Q66 → Q0. O lenço trocava de posição por começar sem velocidade. O vídeo agora aquece as molas por duas repetições e mostra os mesmos 67 quadros do teste.
- Q14–34 da terceira. A mão subia junto à orelha. Reorientei a cadeia inteira para a mão chegar sobre o peito.
- Na tomada de perfil a crítica ainda via a mão sobre o cabo nos Q9–11 e Q50–52, a cauda do cabelo um pouco rígida nos Q25–33 e os dois pés quase sobrepostos. Incluí a vista frontal para distinguir as distâncias. A física original do cabelo continua em uso.

No perfil final, a crítica independente deu 3 em leitura, força do gesto, ritmo, contato, personagem e emenda, 2 em peso e vida. Resposta a comando não se aplica a este ensaio. O ensaio comprova a transferência do rig e fica fora das aprovações de movimentos jogáveis.

## Base completa

[Índice dos 58 vídeos](base/README.md) · [Um quadro de cada cena](indice.jpg) · [Build no Chromium](preview.png)

Os 3.724 quadros de referência foram capturados no jogo de `58d976d` com os instrumentos desta branch, azimute de 25°, fogo ativo, na ordem dos lotes. A segunda leva inclui o chão inclinado, degraus, superfície d'água e parede nas coordenadas usadas pelo controlador. A grade é uma referência de escala. A câmera segue a altura da personagem. Algumas pontas de efeito e parte da asa do planador saem do recorte vertical. Nos estudos, conferir também o plano aberto e o perfil.

Na bateria de M0, `npm run validate:design` registrou zero avisos, `npm test` passou 53/53 e `npm run build` terminou. O primeiro preview acusou um pedido automático de `/favicon.ico` com status 404. O dono autorizou uma linha em `index.html` para o ícone `pena.svg`. Repeti a bateria. Em `npx vite preview`, `node scripts/anim-preview.mjs /tmp/preview.png http://127.0.0.1:4173` encontrou 7 fontes, 17 movimentos, a arma original, contexto WebGL válido e zero erros de console ou rede.
