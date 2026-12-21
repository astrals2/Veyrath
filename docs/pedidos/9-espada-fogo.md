# Pedido 9: luta de espada de verdade, pegada e fogo

Leia `docs/CODEBASE_MAP.md` antes de editar qualquer coisa. Siga o `AGENTS.md`: não responda nada durante a
tarefa; ao final responda somente `MODELO PRONTO` ou `FALHA`.
Use a skill `$game-visual-master` (módulos `animation.md`, `art.md` para VFX e `validation.md`) e `caveman`.

O usuário reprovou a espada: "a mão da boneca está estranha segurando ela", "a animação de ataque é horrorosa, ela parece
que ataca com medo, fica recuando a espada", "quero lutas de verdade". Ele quer o estilo de luta do vídeo da imagem
`estilo.jpg` (quadros em ordem) e a espada pegando fogo como no vídeo da própria espada (`sheet02` a `sheet04`), com
efeitos de fogo nos ataques. Estude poses, ritmo e fogo; crie animações originais, sem copiar arquivos de ninguém.

O que se vê no vídeo de estilo: base baixa e larga, o corpo inteiro gira e puxa a lâmina, arcos enormes que passam de um
lado ao outro do corpo, a espada termina longe e fica lá, um golpe encadeia no outro sem voltar à guarda, cortes altos
com as duas mãos, giro e salto, rastro longo, explosão de fogo nos golpes fortes.

Formato: SCHEMA §25, §26 e **§32** (novo, leia inteiro: o código já está pronto).

Defeitos medidos no jogo (imagens `before_combo.png` e `before_hand.png`):
- Todo `slash` volta para `guard` logo depois do impacto (0,12 s), e o próximo começa dessa volta: é isso que parece medo.
  Agora o clipe pode terminar no acompanhamento. O início de `slashN+1` deve casar com `slashN` em `cancel`.
- Arco pequeno, tronco ereto, mão perto do corpo. O passo de ataque andava só 17 cm: use `lunge.distance`.
- Dedos atravessam o cabo e o polegar fura a tsuba; a mão livre fica dura e aberta. Use `weapon.grip` (dedos, `relaxed`,
  `palm`, `tilt`) e corrija `weapon.hold`. Afaste a mão da tsuba se precisar (`points.grip`).

Entregue:
1. **Pegada** correta, dedos envolvendo o cabo sem atravessar, polegar fechado por cima, nas duas mãos, e mão livre natural.
2. **Guarda e corrida** (`guard`, `carry`) de quem sabe lutar.
3. **Golpes refeitos**: `slash1`–`slash5`, `charge`, `charged`, `air`, `dashcut`, `iai`, `block`, `deflect`, e `draw`/`sheathe`
   se a nova pegada exigir. Responsivo: impacto do combo entre 0,12 e 0,30 s, `cancel` pouco depois do acompanhamento. Pés
   plantados, sem a lâmina atravessar o corpo, a cabeça ou a bainha. Preencha `lunge`, `hitStop`, `shake`, `recover`.
4. **Fogo** (`weapon.fire`, com `fire` e `burst` por golpe) como o do vídeo da espada: chama alta no dorso, fio
   incandescente, faíscas. Precisa ler bem de dia sobre grama verde. Não pode esconder a personagem nem o inimigo.
5. **Partículas** em `presets.json`: `swordEmber`, `slashEmber`, `swordIgnite`, `fireHit` e os eventos de `burst`. Refaça
   `attack1`–`attack5`, `iai`, `charged`, `airSlash` para combinarem com o fogo.
6. **Som** de acender (`swordIgnite`) e, se ajudar, os de `attack`/`chargedAttack` com fogo.

Escreva somente em `design/character/weapon.json`, `design/vfx/presets.json`, `design/sfx/sounds.json`,
`design/assets/sounds/` (arquivos novos), `design/assets/anims/espada.glb`, `design/assets/CREDITS.md` e
`design/blender/`. Outros pedidos do Astra estão mexendo em `hero.json`, `feel.json`, `props/`, `textures/` e `world/`
ao mesmo tempo: não toque neles nem nos scripts deles. O Claude está escrevendo `src/**`.

`design/blender/espada.py` gera o clipe e sobrescreve `weapon.json`: mantenha os dois coerentes. `prova_espada.py` repete
no Blender a pegada antiga do código; atualize para `weapon.grip` (fórmula em `src/character/weapon.js`, `hand`, `applyClip`
e `fingerQuat`). Renderize provas em sequência de cada golpe (frente, lado, câmera do jogo por trás) e da mão de perto por
quatro lados, olhe as imagens e corrija. Se o Chrome abrir no seu ambiente, confira no jogo (servidor já ligado):
`SHOT_EVAL="window.__moves=['slash1','slash2'];$(cat scripts/sword-sheet.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.3&mode=idle" saida.png`.
Rode `npm run validate:design` e `npm test` no fim.
