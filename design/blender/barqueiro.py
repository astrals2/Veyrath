"""O prático das Agulhas. Regenera apenas o retrato novo e os dois sons de navegação."""
import sys,wave
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from costao import *
from vigilia import Model
from romaria import people,person
def pilot(model_only=False):
    key='agulhas/barqueiro'
    name='Damião, o barqueiro'
    line='Vê as duas andorinhas no fim do cais? Leve a que quiser. Só preciso carimbar sua licença antes de você soltar as amarras.'
    style=(3,2,'342632','barba','164557','e65b3e','casaco','remo')
    people[key]=(name,line,1.88,*style)
    m=Model('barqueiro');person(m,*style)
    # Alamar torcido sobre o ombro, medalha de piloto, tubo de licenças.
    b='Tronco'
    for k in range(3):
        m.path(b,'dba261',[(.194,1.384,-.052),(.245,1.364,.077),(.237,1.292,.161),(.202,1.221-k*.017,.178),(.144,1.208-k*.018,.178),(.09,1.25,.164)],.006,6)
    m.gem(b,.095,1.251,.185,.031,.043,'5cf2cb')
    for s in [-1,1]:
        m.path('Rosto','e8543a',[(s*.104,1.779,-.092),(s*.158,1.711,-.141),(s*.207,1.568,-.173),(s*.254,1.5,-.13)],[(.02,.009),(.023,.007),(.017,.004),(.001,.001)],7)
    m.path(b,'894333',[(.196,.841,.145),(.198,.856,.145),(.214,1.062,.145),(.215,1.081,.145),(.215,1.093,.145)],[.035,.04,.04,.044,.032],12,dye=['df9e45','623642','a84435','f5bf61','efe3b5'])
    from oficios import body
    data={key:dict(name=name,greeting=line,**body(m,1.88))}
    if model_only:return data
    npcs=read('game/npcs.json');npcs['npcs'].setdefault(key,{}).update(data[key]);dump('game/npcs.json',npcs)
    loc=read('world/locations.json');props=read('world/props.json')
    props['cofre']=dict(model='assets/props/cofre.glb',scale=1,castShadow=True,lodDistance=68,sinkDepth=0,shading='toon')
    for place in loc['locations']:
        if place['id']=='agulhas':
            place['anchors']=[b for b in place['anchors'] if b['id']!='barqueiro']
            place['anchors'].append(dict(id='barqueiro',kind='npc',position=[1.93,22.8],y=0,rotation=211,radius=2.05,label='Falar com Damião'))
        goods=place.setdefault('props',[])
        goods[:]=[p for p in goods if p['prefab']!='cofre']
        for anchor in place['anchors']:
            if anchor['kind']!='chest':continue
            x,z=anchor['position']
            y=anchor['y']+(.0725 if place['id']=='raposas' else 0)
            goods.append(dict(prefab='cofre',position=[x,z],y=round(y-.014,5),rotation=anchor.get('rotation',0 if z<=0 else 180)))
    dump('world/locations.json',loc);dump('world/props.json',props)
def foley():
    rng=np.random.default_rng(385);U=rng.uniform;rate=32000
    def begin(duration):
        global mix
        mix=np.zeros(round(rate*duration))
    def put(at,w):
        i=round(at*rate);n=min(len(w),len(mix)-i)
        mix[i:i+n]+=w[:n]
    def hit(t,f,d,a,bend=0,rise=.001):
        u=np.arange(round(7*d*rate))/rate
        put(t,a*np.sin(tau*f*(u+bend*d*(1-np.exp(-u/d))))*np.exp(-u/d)*(1-np.exp(-u/rise)))
    def air(t,d,f,b,a,attack=.1):
        n=round(rate*d);u=np.arange(n)/n;hz=np.fft.rfftfreq(n,1/rate)
        w=np.fft.irfft(np.fft.rfft(rng.normal(size=n))*np.exp(-.5*((hz-f)/b)**2)*np.minimum(1,hz/130),n)
        put(t,w/np.std(w)*a*sat(u/attack)*sat((1-u)/(1-attack))**2)
    def export(name):
        mix[-1660:]*=np.linspace(1,0,1660)
        x=np.tanh(mix*.9/np.quantile(abs(mix),.999));x*=.85/max(abs(x))
        with wave.open(str(OUT/'sfx'/(name+'.wav')),'wb') as out:
            out.setparams((1,2,rate,0,'NONE',''));out.writeframes((x*32767).astype('<i2').tobytes())
        print(name,len(x)/rate,round(10*np.log10(np.mean(x*x)),1))
    for k in range(2):
        begin(1.17)
        for t,f,amp in [(.014,144+9*k,1),(.131,213,.49),(.356,111,.23)]:
            air(t,.093,1900,1440,.15*amp)
            for fac,d,vol in [(1,.068,.81),(2.34,.041,.46),(4.16,.022,.36),(7.3,.018,.18)]:hit(t,f*fac,d,vol*amp,.061)
        for i in range(29):
            u=i/29;hit(.075+.304*u,342+102*sin(u*3.94)+U(-12,12),.019,.124*sin(pi*u),-.048)
        air(.09,.83,534,362,.21,.24);air(.158,.633,2260,1320,.086,.27)
        for i in range(42):hit(U(.18,.711),U(271,1740),U(.008,.031),U(.015,.074),-.42)
        export('embarque_'+str(k+1))
    begin(1.72);air(.002,.221,3590,2150,.113,.43);air(.046,.105,640,470,.32)
    for t,f,amp in [(.072,242,.73),(.096,483,.273)]:hit(t,f,.041,amp,.18)
    for t,f,amp in [(.116,587.33,.68),(.235,880,.49),(.34,1174.66,.55),(.354,1468.32,.32)]:
        for fac,d,vol in [(1,.27,.66),(2.012,.127,.25),(3.93,.071,.13),(5.22,.067,.061)]:
            hit(t,f*fac,d,amp*vol,.003,.004)
            hit(t+.06,f*fac*.998,d,.16*amp*vol,0,.019)
    export('selo_do_cais')
if __name__=='__main__':pilot();foley()
