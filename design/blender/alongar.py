# Substituído por montante.py. Arquivo histórico.
"""Lâmina e bainha mais longas. Executar depois de ajuste_saya.py (uma vez; a marca no asset evita repetir).

A malha base da Katana é a lâmina longa. O morph `Embainhada` volta ao comprimento curto, o único que o braço consegue
tirar da cintura: a engine o usa enquanto a lâmina está dentro da bainha (SCHEMA §33).
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
COLAR=-.228          # daqui para a ponta a lâmina estica; guarda e cabo ficam intactos
CURTA=.75            # fração do modelo original deixada por ajuste_saya.py
LONGA=1.12           # fração nova
SHORT_TIP=.34455
def centre(s):return s*s/15.8+.003*s
def tip():return COLAR+(SHORT_TIP-COLAR)*LONGA/CURTA

def main():
    path=OUT/'weapons/nichirin.glb'
    j,d=load(path)
    extras=j['asset'].setdefault('extras',{})
    if extras.get('alongar'):return print('já alongada, ponta',round(tip(),5))
    root={n['name']:j['meshes'][n['mesh']] for n in j['nodes'] if 'mesh' in n}
    k=LONGA/CURTA;grow=LONGA-CURTA
    for prim in root['Katana']['primitives']:
        a=prim['attributes']
        v=arr(j,d,a['POSITION']).astype('<f4').copy();n=arr(j,d,a['NORMAL']).astype('<f4').copy();old=v.copy()
        on=v[:,0]>COLAR
        s=np.maximum(0,v[:,0]-COLAR)/CURTA
        v[:,0]=np.where(on,COLAR+s*LONGA,v[:,0]);v[:,1]+=grow*centre(s)
        n[:,0]=np.where(on,(n[:,0]-grow/CURTA*(s/7.9+.003)*n[:,1])/k,n[:,0])
        n/=np.maximum(1e-8,np.linalg.norm(n,axis=1)[:,None])
        a['POSITION']=acc(j,d,v);a['NORMAL']=acc(j,d,n)
        prim['targets']=[dict(POSITION=acc(j,d,old-v))]
    root['Katana']['weights']=[0];root['Katana'].setdefault('extras',{})['targetNames']=['Embainhada']
    # Bainha: boca, cordão e ponteira mantêm a forma; só o meio estica, sobre a mesma curva.
    extra=tip()-SHORT_TIP
    curve=lambda s:s*s/11.85+.003*s
    for prim in root['Saya']['primitives']:
        a=prim['attributes'];v=arr(j,d,a['POSITION']).astype('<f4').copy()
        s=v[:,0]-COLAR;new=s+extra*np.clip((s-.17)/.3,0,1)
        v[:,1]+=np.where(s>0,curve(new)-curve(s),0);v[:,0]=new+COLAR
        a['POSITION']=acc(j,d,v)
    extras['alongar']=LONGA
    save(path,j,d);print('ponta',round(tip(),5))
if __name__=='__main__':main()
