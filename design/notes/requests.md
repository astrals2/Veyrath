# 17/12/2026 — Interface de entrada

O fundo de `hint` também cobre a tela de entrada. Com uma cor no formato `#rrggbb`, a paisagem desaparece por completo. Por enquanto, o HUD herda o fundo translúcido padrão da engine.

Separar o fundo das dicas do fundo de entrada e permitir opacidade de 0 a 1 em `hint.opacity` e `overlay.opacity`. Assim podemos escurecer a área dos controles sem esconder a vista do lago.

**Feito (programador):** `hint.opacity`, `overlay.background` e `overlay.opacity` em hud.json (SCHEMA §9).

## 17/12/2026 · Atlas da Aurora

- **Capturas.** Em renderização por software, `shot.mjs` chegou a registrar `[autotest] ready` e travar em `Page.captureScreenshot`. Aplicar o timeout também à captura e encerrar a árvore de processos daquele perfil no `finally`. Seria útil congelar a simulação depois do primeiro quadro completo.
- **Mapa.** A captura final com `map=1` já esconde o minimapa e as dicas. Uma opção `hud.map.fitWorld` ajudaria a conferir as seis regiões numa vista só, inclusive os trechos de ponte e passarela que a imagem de relevo omite.
- **Câmera.** Em `autotest=5`, uma quina chegou a esconder parte de Iara. Afastei a casa leste. Para outras passagens estreitas, testar uma margem lateral de colisão da câmera (`camera.collisionRadius` de 0,25 m) nas estruturas.
- **Missões futuras.** Prever `structures[].visibleUntil` ou troca de nó por estado. Hoje a porta da mina e as grades da gaiola têm colisão permanente. Para libertar o prisioneiro, a mesma transição deve retirar a colisão das grades.
