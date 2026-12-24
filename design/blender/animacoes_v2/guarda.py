"""Vigia do horizonte. Ao soltar o ar, afundar no joelho esquerdo e apontar o bico para a margem direita."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from armada import *


def guarda():
    t=np.arange(133)
    def arco(*p):
        return curva(t,[*p,[132,*p[0][1:]]],True,True)
    centro=arco([0,-.035,.884,-.042],[32,-.070,.897,-.089],[51,-.067,.898,-.083],
                 [76,.026,.867,.047],[91,.053,.846,.075],[103,.044,.853,.057],[117,.004,.869,.007])
    pelve=arco([0,-25,4,2],[39,-34,3,4],[60,-31,4,1],[87,-15,7,-4],[109,-17,6,-1])
    peito=arco([0,-18,12,-2],[44,-27,7,4],[58,-25,8,2],[95,-7,17,-6],[117,-12,15,-3])
    olhar=arco([0,0,-4,1],[30,4,-4,0],[45,1,-3,-1],[59,-10,0,-4],[85,-5,-1,-2],[109,2,-5,1])
    mao=arco([0,-.140,1.037,.324],[43,-.196,1.099,.295],[56,-.188,1.102,.303],[87,-.057,1.008,.449],
             [98,-.048,.996,.459],[115,-.089,1.016,.409])
    pena=arco([0,-57,-9,71],[31,-64,-17,68],[50,-63,-21,67],[64,-59,-18,72],[86,-45,-8,81],
              [98,-43,-4,85],[110,-49,-5,83],[123,-55,-8,75])
    linhas=[]
    for i in t:
        linhas.append(dict(raiz=centro[i],pelve=pelve[i],peito=peito[i],olhar=olhar[i],
            cabo=mao[i],lamina=pena[i],D=[-.20,0,-.242,-34,0],E=[.145,0,.225,6,0],
            ombros=[14,-4,20,2],rigido=3.25))
    return resolver(linhas,laco=True,ver=True)


if __name__=='__main__':
    import json
    args=sys.argv[sys.argv.index('--')+1:]
    print('@@JSON@@'+json.dumps(exportar(args[0],'guarda',guarda(),True,'--salvar' in args)))
