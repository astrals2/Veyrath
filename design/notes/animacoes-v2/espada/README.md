# Três instrumentos para Iara

![De cima para baixo, Pena, Compasso e Brasa. Perfil, três quartos, guarda, bainha e silhueta a 10 m](conceitos.jpg)

A mão e o ombro vêm da mesma pose de guarda nas três linhas. Desliguei o fogo para separar o contorno real da chama. Cada pasta contém os cinco estudos em resolução original, o detalhe da bainha e cinco poses do combo em 58d976d. Os GLB são malhas de estudo próprias com o mesmo contrato de saque da arma jogável.

| Estudo | A 10 m | História | Roupa | Originalidade | Cortes | Total /20 | Malha |
|---|---:|---:|---:|---:|---:|---:|---|
| [Pena](pena/) | 3 | 4 | 4 | 4 | 4 | **19** | [3.388 triângulos](pena.glb) |
| [Compasso](compasso/) | 3 | 4 | 3 | 3 | 3 | 16 | [4.836 triângulos](compasso.glb) |
| [Brasa](brasa/) | 4 | 2 | 3 | 3 | 2 | 14 | [2.916 triângulos](brasa.glb) |

![Cada estudo na mão, cortes 1 a 5](golpes.jpg)

- **Pena.** A fenda deixa ver o fundo quando o terceiro corte aponta para o chão. A lâmina descreve uma curva que se prolonga no braço no quinto corte. O gume fica fino demais de perfil no segundo. Na versão detalhada mantive o aço escuro, clareei o fio e reduzi a chama em guarda. O bico tem dois dentes separados até a extremidade.
- **Compasso.** O arco de medição vazado se lê de perto. O cobre compete com o jade e as duas escalas se sobrepõem ao punho. Levei a ideia de orientação para uma rosa dos ventos em relevo na Pena.
- **Brasa.** A ponta pesada ganha na silhueta, mas promete mais inércia do que os dois primeiros golpes permitem. A rachadura acesa se perde quando a lâmina vira de lado no segundo golpe.

## Reprodução

Em Blender 5.3, na raiz do projeto, criar a pasta temporária fora da árvore observada pelo Vite. Depois de iniciar o Vite de desenvolvimento

```sh
blender -b --factory-startup -P design/blender/animacoes_v2/ferraria.py -- /tmp/estudos --salvar
node scripts/anim-espada.mjs /tmp/estudos/vistas /tmp/estudos/pena.glb /tmp/estudos/compasso.glb /tmp/estudos/brasa.glb
blender -b --factory-startup -P design/blender/animacoes_v2/ferraria.py -- /tmp/definitiva --modelo pena --detalhe --salvar
```

As poses mudam quando a coreografia é substituída. A primeira série foi feita com os dados da revisão `0b40c10`, antes da mudança de empunhadura e de clipes. Nenhum estudo intermediário entra no pacote do jogo.
