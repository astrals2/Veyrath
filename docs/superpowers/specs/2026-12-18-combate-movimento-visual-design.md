# Design: combate, movimento, personagens, mundo e interface

Data: 2026-12-18. Estado: aguardando aprovação.

## Intenção

O jogo deve parecer um jogo comercial: nada de placeholder, nada incompleto, animações e modelos bem feitos.
Referências pedidas: Sekiro (combate) e Genshin (planador e interface).

## Divisão de trabalho

- **Astra** (`codex exec -m gpt-6.3-astra`): todo o visual e o som. Cada pedido manda usar as skills `caveman`,
  `game-development` e `frontend-design`.
- **Claude**: só código, contrato (`design/SCHEMA.md`), validador e testes.
- Se o limite do Codex acabar, o visual **espera**. Claude não modela nem anima no lugar do Astra.
  O código segue com fallbacks neutros.

## Abordagens consideradas (animações de espada)

| Abordagem | Troca |
|---|---|
| **Clipes animados pelo Astra no Blender, tocados pela engine (escolhida)** | Movimento de corpo inteiro e melhor acabamento. Exige código novo para sincronizar acerto, rastro e espada com o clipe. |
| Poses no `weapon.json`, ajustadas pelo Astra | Pouco código novo, mas o limite de qualidade é o que existe hoje. |
| Animações prontas de bibliotecas livres | Rápido, mas sem o estilo pedido e com risco de licença. |

As animações do Sekiro não podem ser copiadas. O Astra cria animações originais naquele estilo.

## Etapa 1: boneca e combate (primeira)

- **Mãos atravessando a roupa** (parada, andando, com espada, pulo, nado e dash). Claude acha a causa primeiro
  (retarget dos braços ou volume da roupa). A correção é feita no código, no modelo ou nos dois.
  Critério: nenhuma mão dentro da roupa em quadros capturados de todos esses estados.
- **Boneca:** mesma identidade e roupa, mais caprichada (rosto, cabelo, mãos, tecido, acabamento).
- **Combo** de 4 a 5 golpes, com postura baixa e recuperação.
- **Saque iai:** o primeiro golpe já corta saindo da bainha. Guardada lenta e precisa.
- **Ataque aéreo**, **golpe carregado** (segurar o botão) e **corte depois da esquiva**.
- **Defesa simples:** botão direito segura a guarda e reduz dano. Apertar no momento certo desvia com faíscas e
  atordoa o inimigo.

## Etapa 2: movimento

- **Planador** estilo Genshin: espaço no ar abre, espaço de novo fecha; gasta stamina e cai devagar.
  Visual de pipa japonesa (bambu e tecido pintado), com animação de abrir, planar, virar e pousar.
- **Água:** salto da superfície; nadando em corrida, salto maior de golfinho, voltando com impacto.
  Dá para abrir o planador no ar.
- **Escalada** de paredes com stamina, estilo Genshin, com animação própria.

## Etapa 3: inimigos e NPCs

- Estilo **fantasia sombria** para slimes (verde, azul, vermelho), lobo, goblins, goblin arqueiro, goblin de
  armadura, chefe goblin, esqueleto, golem, dragão jovem e dragão. NPCs no mesmo clima.
- Cada um com modelo e animações de parado, andar, atacar, levar dano e morrer.

## Etapa 4: mundo

- **Penhascos:** mistura de rocha em camadas (estratos, degraus, musgo) com rocha bruta (fendas, blocos, pontas).
  O terreno é um mapa de alturas e não faz saliências, então o relevo vem de malhas de rocha nas encostas, com
  colisão que permita escalar.
- **Madeiras:** pontes e cais; casas e vila; troncos e árvores; baús, caixas, cercas, moinho e barcos.
- **Barcos navegáveis.** Antes de navegar é preciso falar com um NPC e receber a licença. Por enquanto a licença
  é de graça; depois vira missão.

## Etapa 5: interface e áudio

- **Interface Genshin clara** em tudo: HUD, menu de pausa, mapa, diálogos, loja, missões e pop-ups. Painéis creme
  e azul-escuro, detalhes dourados, ícones desenhados.
- **Fonte** de fantasia parecida, com licença livre (a fonte do Genshin é proprietária).
- **Logo dos mikis.**
- **Sons** (espada, deflexão, moedas, inimigos, planador, barco, menus), **efeitos** (faíscas, impacto, morte,
  drop de moedas, espirros) e **música** (exploração, combate, chefe). A troca de música é código novo.

## Como cada etapa é feita

1. Claude define os dados novos no `SCHEMA.md` e no validador e escreve o código com testes.
2. Claude manda o pedido ao Astra.
3. Claude roda `npm test`, `npm run validate:design`, `npm run build` e captura telas.
4. O usuário joga e aprova antes da próxima etapa.

## Não fazer

- Não copiar arquivos, modelos, fontes ou animações de Sekiro ou Genshin.
- Não cair abaixo de 60 fps em GPU integrada.
- Não fazer commit sem pedido.

## Decisões do Claude (o usuário pode mudar)

- Ordem das etapas 2 a 5.
- Stamina gasta por planar e escalar.
- Barco: `E` para embarcar e desembarcar, `WASD` para pilotar; a licença é dada por um NPC no cais.
- Controles de defesa também mapeados no controle (gamepad).
- Valores de janela de deflexão e de tempo dos golpes ficam em `design/`; dano fica em `src/game/catalog.js`.
