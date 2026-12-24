"""Abre a linha. Quadril inicia no quarto quadro, direita pousa no décimo."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from armada import *

def golpe():
    t=np.arange(42)
    # centro, rotações de bacia e peito, punho, orientação da Pena
    k=curva(t,[
        [0,-.035,.884,-25,-18,12,-.14,1.037,.324,-57,-9,71],
        [4,-.054,.85,-42,-54,8,-.29,1.29,.245,-72,-6,65],
        [6,-.05,.844,-26,-44,6,-.31,1.34,.287,-83,4,67],
        [8,-.042,.821,2,-14,14,-.192,1.29,.411,-89,23,45],
        [10,-.026,.804,23,24,22,.085,1.1,.50,-72,33,11],
        [13,-.012,.812,33,51,26,.30,.955,.355,-47,29,-19],
        [17,-.008,.834,37,62,22,.352,.92,.237,-13,10,-27],
        [24,-.016,.855,28,47,17,.338,.962,.27,-12,14,-23],
        [41,-.04,.863,17,26,14,.282,1.021,.357,-28,9,-16]])
    poses=[]
    for i,(x,y,h,c,b,a,d,z,u,v,r) in enumerate(k):
        f=1-(1-limitar((i-4)/6))**2
        s=suave((i-1)/9)
        poses.append(dict(raiz=[x,y,-.042+.095*s],pelve=[h,5,0],peito=[c,b,-4+9*s],
          olhar=[0,-3,1],cabo=[a,d,z],lamina=[u,v,r],
          D=[-.20+.05*s,.105*sin(pi*s),-.242+.942*s-.46*f,-34+38*s,0],
          E=[.145,0,.225-.46*f,6,0],ombros=[14,-4,20,2],rigido=2,giroR=.71,corte=float(8<=i<=12)))
    return resolver(poses,ver=True)

if __name__=='__main__':
    import json
    print('@@JSON@@'+json.dumps(exportar(sys.argv[sys.argv.index('--')+1],'slash1',golpe())))
