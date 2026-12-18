# 17/12/2026 — Primeira entrega · Mirante da Aurora

- **Iara, cartógrafa da aurora.** Sem imagem em `design/reference/`, criei uma viajante de cabelo índigo, lenço açafrão e broche de jade. As 73 partes incluem as camadas dos olhos que piscam. Oito correntes animam cabelo, lenço e casaco.
- **Paisagem.** No campo de 180 × 180 m, a clareira inicial fica a 4,6 m acima da água. A trilha se divide entre o mirante, a praia e a volta do lago. A luz lateral quente e a névoa azul separam os planos da paisagem.
- **Marcos e vegetação.** Distribuí 35 objetos à mão e reservei 2.378 instâncias para os grupos de vegetação e rochas. Os 13 prefabs incluem três árvores, flores de três cores e o anel solar. Árvores, rochas, ruínas e postes têm colisão.
- **Movimento e HUD.** A câmera preserva o ângulo escolhido pelo jogador. Ajustei a passada para 3,05 m por ciclo, o dash para 3,85 m em 0,24 s e a resistência para permitir atravessar o lago nadando. O anel de resistência muda de jade para laranja ao esgotar.
- **Efeitos.** Separei poeira de contato, impactos e respingos. O dash combina faíscas douradas e estrelas de jade. Pólen, folhas e vagalumes têm emissão contínua. O maior limite individual é de 82 partículas.
- **Som.** Criei 12 receitas com ganho somado de até 0,88 por som antes do volume. Os quatro passos variam em altura, e o canto de pássaro usa intervalos irregulares para evitar repetição.
- **Verificação.** O validador passou sem avisos. No LibreWolf, a tela inicial ficou opaca e o clique não revelou a cena. Removi a cor de fundo das dicas para herdar a transparência padrão. A conferência visual após o ajuste e a escuta em jogo ficaram pendentes.

## 17/12/2026 · Atlas da Aurora

- **Créditos.** Conferi as 65 peças herdadas com os arquivos de origem, inclusive os ingredientes de cada efeito sonoro. A [tabela de créditos](../assets/CREDITS.md) identifica os originais do projeto e as fontes externas CC0.
- **Mundo.** O mapa passou para 1.024 × 1.024 m, com células de 1 m, água a 0 m e visibilidade de 760 m. As seis regiões têm vegetação e paletas próprias. O orçamento de dispersão inclui 4.698 árvores em 29.564 instâncias.
- **Arte.** Modelei 17 GLBs no Blender, incluindo o arco repetido na subida e o marco de teleporte. A bússola da Tecedeira reaparece na fonte e no observatório. [Prancha de modelagem](provas/atlas.png).
- **Exploração.** Distribuí 135 âncoras e 12 pontos de teleporte pelos 15 locais. A menor distância entre centros é de 116 m. A ponte tem um vão de 2 m e uma trilha ao baú na margem oeste.
- **Interface.** Os 18 SVGs usam tinta azul, marfim e latão. O losango de jade marca os teleportes. A seta açafrão identifica Iara mesmo sobre a neve.
- **Movimento.** Troquei o rolamento por um recorte de 0,36 s do sprint, com impulso de 4,42 m em 0,29 s e quatro pós-imagens. A passada usa medição automática e o caminhar recebe ajuste de fase.
- **Som.** Sete eventos novos usam variações do mesmo motivo de sinos. A abertura sobe uma quinta e o fechamento inverte o intervalo.

### Pontos de missão

X cresce para leste, Z para sul. A altura é a base local em metros acima do mar. As âncoras dos interiores e dos andares altos têm cotas explícitas em [locations.json](../world/locations.json).

| Local | ID | X | Z | Altura | Âncoras | Teleporte |
|---|---|---:|---:|---:|---:|---|
| Vila de Avelume | `avelume` | -140 | 158 | 14 | 14 | Praça |
| Coroa Partida | `coroa-partida` | -66 | -124 | 66 | 18 | Portão |
| Templo das Quatro Fontes | `quatro-fontes` | -350 | 245 | 2,4 | 11 | Passarela |
| Santuário da Primeira Neve | `primeira-neve` | 207 | -402 | 143 | 6 | Cume |
| Praça da Tecedeira | `tecedeira` | 197 | 26 | 32 | 4 | Oferendas |
| Vale do Quinto Voto | `voto` | 234 | -84 | 15 | 9 | Não |
| Farol do Pavio Azul | `pavio` | 321 | 365 | 34 | 5 | Base |
| Ponte da Fenda | `fenda` | 72 | 54 | 18 | 6 | Não |
| Reduto das Raposas | `raposas` | 330 | 164 | 13 | 13 | Não |
| Mina de Sal Violeta | `sal-violeta` | -320 | -337 | 40 | 8 | Boca da mina |
| Cais das Agulhas | `agulhas` | -120 | 360 | 1,35 | 8 | Píer |
| Árvore das Mil Cartas | `mil-cartas` | -372 | -90 | 22 | 6 | Raízes |
| Arena da Nona Lua | `nona-lua` | 343 | -125 | 34 | 10 | Portão sul |
| Moinho do Trigo Rubro | `trigo` | -335 | 77 | 14 | 9 | Estrada |
| Observatório do Meridiano | `meridiano` | -86 | -387 | 88 | 8 | Escadaria |

### Conferência e pendências

- **Geometria.** As estruturas somam 244.266 triângulos no validador. Os 100 arquivos de arte e som ocupam 40.013.522 bytes. Conferi os centros das âncoras contra os volumes `COL_` e tirei cinco pontos das raízes.
- **Rotas.** Ajustei as curvas do castelo, da serra e da trilha do baú. A maior inclinação estimada no eixo das rotas foi 33,8°, por amostragem das formas sem o ruído de fundo. Falta percorrer manualmente todas as rotas e escadas com o controle do jogo.
- **Capturas.** [Provas visuais](provas/) dos 15 locais, do mapa e dos testes de 5 e 18 segundos. Usei o Edge no `shot.mjs` para evitar outro Chrome. As imagens do castelo e da fazenda vieram do teste paralelo do programador. As vistas documentam a revisão, algumas antes dos ajustes.
- **Ajustes visuais.** Afastei a casa leste e girei a saída de Iara para 193°. Abri clareiras, desloquei a fogueira do centro do acampamento e acrescentei flores pendentes à copa ancestral.
- **Próxima etapa.** NPCs, baús, desafios e inimigos são pontos de missão. O comportamento e a abertura de portas dependem da programação. Ver [pedidos de engine](requests.md). A mixagem ainda precisa de escuta em jogo.

## 17/12/2026 · Atlas da Aurora — mapa e câmera

- O mapa abre com as seis regiões na tela. Pisos, pontes e passarelas usam areia clara (`#f2c995`) no mapa e no minimapa para destacar travessias sobre a água azul.
- A câmera ganhou 0,25 m de margem de colisão para reduzir a obstrução de Iara nas quinas.
- Validação sem avisos. Conferência visual pendente porque o Chrome e o Edge não responderam ao `shot.mjs` antes da navegação.

## 18/12/2026 · v5 — Cais das Agulhas, água, areia e pisos

- Troquei os cortes retangulares por uma enseada com baixios, duas pontas rochosas e um canal de atracação. Mantive a base do armazém a 1,35 m e rebaixei 18 cm sob a entrada do píer para liberar as tábuas.
- A areia tem uma faixa irregular de transição, pegadas de até 5,6 cm na configuração base, recuperação de 48 s e arrasto de 8,5% na corrida. Separei grãos de passo, aterrissagem, deslizamento e salto.
- O mar combina quatro ondas, espuma nas margens, reflexo do céu, ondulação local e coroa de impacto. Oito eventos distinguem entrada, jato, braçadas, pernadas, esteira, travessia rasa e gotejamento.
- Apliquei 53 pinturas nos 15 locais e ajustei o terreno sob passarelas, pisos circulares e soleiras. O som segue o piso predominante de cada GLB. A engine ainda precisa distinguir materiais dentro de modelos mistos.
- Reservei as duas gravações de splash para impactos fortes. Passos em tábuas e areia escorrendo usam síntese com variação de tom. A mixagem precisa de escuta em tempo real.
- Registrei [nos créditos](../assets/CREDITS.md) a textura `textures/marulho_n.png`, um mapa de normais RGB periódico de 512 × 512 com quatro escalas de ondulação.
- Nos 12 marcos de viagem, preservei os materiais do astrolábio e ativei a colisão da malha. Só a Agulha gira, uma volta a cada 15 s.
- Conferi o porto, o templo, o castelo, a corrida, a queda do píer e o nado em capturas, além dos testes de 5 e 18 s. Nas três embarcações medi 3,61 a 3,90 m de profundidade em 15 amostras. Reduzi a coroa de água para preservar a silhueta.
- Auditoria de 18 estruturas, sem marcos de viagem, com os GLBs disponíveis durante o teste. Grama sob teto, sobreposição e terreno atravessando pisos chegaram a 0 m². O indicador `noCol` ainda soma 559,8 m², com 281,3 m² em `mae.glb` e 154 m² em `castelo.glb`. Conferir as faces e a colisão desses modelos.
