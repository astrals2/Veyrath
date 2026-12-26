"""Veyrath • partituras e sonoplastia originais. Python + NumPy, sem samples.
Execute com 'musica', 'titulo' ou 'efeitos'. Compassos de quatro tempos, alturas MIDI.
A cauda dos instrumentos e a sala são circulares em todas as peças: o laço não tem emenda.
Depois: ffmpeg -i <nome>.wav -c:a libvorbis -q:a 5 <nome>.ogg
"""
import sys, wave
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1]/'assets'
R = 32000
tau = np.pi*2
sin,exp = np.sin,np.exp
rng = np.random.default_rng(4617)
def time(d): return np.arange(round(R*d))/R
def curve(t,*a): return np.interp(t,a[::2],a[1::2])
def band(t,lo,hi):
    f=np.fft.rfftfreq(len(t),1/R)
    w=np.fft.rfft(rng.normal(size=len(t)))
    w*=np.minimum(1,f/lo)**2/(1+(f/hi)**4)
    y=np.fft.irfft(w,n=len(t))
    return y/(np.std(y)+1e-8)
def hz(n): return 440*2**((n-69)/12)
def save(name,x,peak):
    x=x-x.mean(axis=0)
    x*=peak/np.max(np.abs(x))
    print(name,round(len(x)/R,3),'s',round(10*np.log10(np.mean(x*x)),2),'dBFS',flush=True)
    with wave.open(str(OUT/(name+'.wav')),'wb') as w:
        w.setparams((1 if x.ndim==1 else 2,2,R,0,'NONE',''))
        w.writeframes((x*32766).round().astype('<i2').tobytes())

def room(x,d,wet,loop):
    n=len(x)
    t=time(d)
    ir=band(t,340,4300)*exp(-6*t/d)*np.minimum(1,t/.042)
    ir*=wet/np.linalg.norm(ir)
    for delay,amount in [(0,1),(.023,.12),(.038,-.1),(.059,.08),(.081,.052)]:
        ir[int(R*delay)]+=amount
    size=1<<(n+len(ir)-1).bit_length()
    y=np.fft.irfft(np.fft.rfft(x,size)*np.fft.rfft(ir,size),size)
    if loop:y[:len(ir)]+=y[n:n+len(ir)]
    return y[:n]

def drum(t,f):
    a=tau*f*(t+.014*(1-exp(-100*t))+.018*(1-exp(-22*t)))
    return (sin(a)+.54*sin(a*1.57+.24)*exp(-6*t)+.28*sin(2.11*a)*exp(-7*t)+
            .25*band(t,700,2900)*exp(-60*t)+.28*band(t,120,520)*exp(-15*t))*exp(-6.5*t)*np.minimum(1,t*1200)
def bell(t,f,metal=False):
    partials=[(1,1,5),(2.014,.39,7),(2.62,.18,11),(4.03,.08,15),(5.45,.064,21)]
    if metal: partials=[(1,.55,12),(1.53,.34,15),(2.417,.29,10),(3.13,.22,16),(4.82,.34,9),(6.1,.17,22),(7.19,.11,16)]
    return np.minimum(1,t*580)*sum(a*sin(tau*f*k*t+.3*exp(-90*t))*exp(-q*t) for k,a,q in partials if k*f<14500)
def effects():
    def start(d):
        nonlocal y
        y=np.zeros(round(R*d))
    def layer(at,a,z):
        i=round(at*R); n=min(len(z),len(y)-i)
        if n>0:y[i:i+n]+=z[:n]*a
    def ring(at,f,a=1,steel=False,k=1):
        t=time(1.5)
        layer(at,a,bell(t*k,f/k,steel))
    def blow(at,f,a=1): layer(at,a,drum(time(.8),f))
    def air(at,d,lo,hi,a,p=.18):
        t=time(d)
        layer(at,a,band(t,lo,hi)*curve(t,0,0,p*d,1,d,0)**2)
    def bend(at,d,a,f,end):
        t=time(d)
        layer(at,a,sin(tau*t*(f+(end-f)*t/(2*d)))*np.sin(np.pi*t/d)**1.7)
    def finish(name,wet=.16):
        z=room(y,.61,wet,False);z=np.tanh(z*1.6/np.max(np.abs(z)))
        z[-800:]*=np.linspace(1,0,800)
        z[:40]*=np.linspace(0,1,40)
        save('sfx/'+name,z,.82)
    y=None
    for i in range(3):
        start(.53);q=[1,.86,1.13][i]
        air(0,.30*q,125,580,.62,.38);air(.055,.18*q,1200,4700,.24,.31)
        bend(.025,.21*q,.29,860/q,130);bend(.05,.23,.38,245,75)
        ring(.11*q,1240*q,.17,True); finish('corte'+str(i+1))
        start(.46);blow(0,94+12*i);air(0,.126,700,4900,.71,.026)
        for j in range(7):air(.013*j,.038,900,6700,.21/(1+j*.24))
        ring(.006,548+159*i,.46,True);blow(.025,152,.43);finish('impacto'+str(i+1),.1)
    start(1.18);blow(0,79);air(.03,.75,90,830,.51)
    for i in range(25):
        a=rng.uniform(.02,.55);ring(a,rng.uniform(850,4200),.22*(1-a),False,2.9)
    bend(0,.42,.34,448,78);finish('dissolver',.32)
    start(.67);blow(0,66);air(0,.26,330,1460,.45,.06);bend(0,.31,.49,193,54)
    air(.045,.23,2100,6200,.14);finish('ferida')
    start(1.94);blow(.004,59,.88);air(0,1.55,120,930,.28,.1)
    for j,n in enumerate([69,65,64,57,50]):ring(.09+j*.205,hz(n),.55,False,.52)
    finish('ocaso',.42)
    start(.61);ring(0,1444,.46,True);ring(.057,1975,.59);ring(.068,1986,.21);air(0,.051,2800,5200,.13);finish('miki',.09)
    start(.92)
    for i in range(7):bend(i*.047,.071,.29,410+60*i,710+110*i)
    air(.04,.42,600,2900,.09,.35);ring(.22,880,.31);ring(.31,1318,.22);finish('orvalho')
    for name,notes,step in [('compra',[86,81,90],.062),('contrato',[69,76,78,81],.088),
                            ('retorno',[81,85,88,93],.14),('erro',[64,58,52],.145),
                            ('revelacao',[74,81,86,88,90,93,98],.108),('folha',[91,98],.017)]:
        start(.17 if name=='folha' else len(notes)*step+.69)
        air(0,.078,800,4200,.23)
        if name in ('contrato','erro'):blow(0,197,.63)
        for j,n in enumerate(notes):ring(j*step,hz(n),.62-j*.041,False,4 if name=='folha' else .95)
        finish(name,.18)
    for opening in (True,False):
        start(.86)
        for i in range(11):
            v=i if opening else 10-i
            air(.031*i,.068,840+v*240,1850+v*471,.12)
            ring(.03*i,867+v*73,.11,True,2)
        if opening:
            ring(.017,968,.68,True);ring(.28,1680,.48,True,.47)
        else:blow(.327,218);air(.325,.08,1700,4800,.45,.04);ring(.326,577,.56,True)
        finish('saque' if opening else 'bainha')
    for sharp in (False,True):
        start(1.14 if sharp else .57)
        blow(0,103 if sharp else 161,.81);air(.001,.14,980,6300,.47,.02)
        ring(.001,1263 if sharp else 556,1,True,.41 if sharp else 1.32)
        ring(.009,1804 if sharp else 771,.72,True,.54 if sharp else 1.07)
        if sharp:ring(.023,2022,.41,False,.62);bend(.002,.126,.31,3170,1020)
        finish('desvio' if sharp else 'guarda',.28 if sharp else .09)
    start(1.18);air(0,.74,180,1830,.27,.81)
    for j in range(3):bend(.08*j,.63,.16,118*(j+1),440*(j+1))
    ring(.61,1175,.49);finish('tensao')
    start(.97);air(0,.42,160,1220,.84,.18);air(.06,.37,910,5400,.31)
    blow(.077,51,1.35);bend(0,.41,.65,581,82);ring(.09,921,.71,True,.6)
    finish('vendaval',.27)

# Cordas em divisi, arco curto, trompa, flauta de bambu, harpa de três ordens e lâminas.
def sound(inst,n,d):
    f=hz(n)
    if inst=='taiko':return drum(time(.93),f)
    if inst=='pele':
        t=time(.42)
        return drum(t,f)*.63+band(t,1400,6600)*exp(-17*t)*.39*np.minimum(1,900*t)
    if inst in ('seda','prato'):
        t=time(d)
        return band(t,5400,11000)*curve(t,0,0,.003,1,d,0)**3
    if inst=='sino':return bell(time(2),f,False)
    if inst=='harpa':
        t=time(min(d+1.3,3.45))
        a=tau*f*t
        z=sum(w*sin(a*k*(1+.00012*k*k)+.13*k)*exp(-(1.46+k*.81)*t)
              for k,w in enumerate([0,1,.51,.23,.08,.12,.07,.014,.022],0) if w and k*f<14500)
        z+=.16*band(t,850,3200)*exp(-93*t)
        return z*np.minimum(1,390*t)*np.minimum(1,(t[-1]-t)*6)
    t=time(d+.25)
    if inst=='sopro':return band(t,1500,7200)*curve(t,0,0,d,1,d+.25,0)**2.4
    phase=rng.uniform(0,tau)
    vib=sin(tau*rng.uniform(4.6,5.45)*t+phase)*np.minimum(1,t*3.6)
    a=tau*f/R*np.cumsum(1+.0033*vib-.016*exp(-38*t))
    if inst=='flauta':
        env=curve(t,0,0,.04,.83,.11,1,d,.78,d+.14,0)
        z=sin(a)+.22*sin(2*a+.4)+.062*sin(3*a)+.038*sin(4*a)
        z+=band(t,1200,3600)*(.034+.13*exp(-36*t))
        return z*env*(1+.043*vib)
    if inst=='coro': # quatro vozes em "a": harmônicos pesados pelas formantes
        z=np.zeros_like(a)
        for j in [-1.5,-.5,.5,1.5]:
            angle=a*(1+j*.0024)+.35*sin(phase+j+tau*(.41+.12*j)*t)+rng.uniform(-3,3)
            for k in range(1,24):
                q=k*f
                if q>5200:break
                z+=k**-.8*(exp(-((q-720)/230)**2)+.6*exp(-((q-1180)/270)**2)+.2*exp(-((q-2650)/420)**2)+.07)*sin(angle*k+.7*k*j)
        return z*.5*curve(t,0,0,min(d*.45,.7),1,d,.82,d+.25,0)
    short=inst=='arco'
    horn=inst=='trompa'
    env=curve(t,0,0,min(d*.32,.019 if short else .16),1,d,.34 if short else .83,d+(.086 if short else .24),0)
    z=np.zeros_like(a)
    for j in [-1,0,1]:
        angle=a*(1+j*(.0018 if horn else .0033))+(.2+j*.68)*sin(phase+tau*(.55+j*.14)*t)+rng.uniform(-1,1)
        for k,w in enumerate([0,.8,1,.69,.45,.24,.12,.064,.036] if horn else [0,1,.61,.38,.28,.24,.13,.145,.083,.048,.058,.042,.035]):
            if w and k*f<13400:z+=w*sin(angle*k+.39*k)*(.52+.48*env if k>3 else 1)/3
    if not horn:z+=.044*band(t,700,3700)*(.46+exp(-21*t))
    return z*env

# progressão, melodia e resposta por compasso. A pausa é parte da frase.
chords={
'd':(38,57,62,65,69,76),'b':(34,53,58,62,69,72),'f':(41,57,60,65,69,72),
'c':(36,55,60,64,67,74),'g':(31,55,58,62,65,69),'a':(33,52,57,61,64,67),
'h':(33,52,57,60,64,69),'e':(39,55,58,63,67,74),'s':(36,55,60,62,67,72),
'i':(35,54,59,62,66,69),'j':(43,55,59,62,67,69),'m':(40,55,59,64,67,74)}
tide=[
 '69:1.5 72:.5 74:2','76:1 77:1 74:1.5 72:.5','69:2 65:1 67:1','64:3 -:1',
 '62:1 65:.5 69:.5 72:1 74:1','70:1.5 69:.5 67:1 65:1','64:1 62:1 60:1 64:1','69:2.5 -:1.5',
 '77:1.5 76:.5 74:1 69:1','72:2 74:.5 76:.5 79:1','81:2 79:1 77:1','76:2.5 72:.5 69:1',
 '70:1 74:1 77:1 81:1','79:1.5 76:.5 74:1 72:1','69:2 67:1 64:1','62:3 -:1']
battle=[
 '74:.75 69:.25 74:.5 76:.5 77:1 76:.5 74:.5','70:1.5 74:.5 77:1 81:1',
 '79:.5 77:.5 76:.5 74:.5 72:1 67:1','69:1.5 73:.5 76:1 -:1',
 '74:1 77:.5 79:.5 81:1.5 77:.5','82:1 81:1 77:1 74:1',
 '79:1 77:.5 76:.5 74:.75 72:.25 67:1','69:2 -:1 72:.5 73:.5',
 '74:1.5 76:.5 77:.5 81:.5 84:1','82:2 81:.5 77:.5 74:1',
 '79:1.5 81:.5 79:1 76:1','77:1 76:1 72:1 69:1',
 '67:.75 70:.25 74:1 77:1.5 74:.5','76:1.5 79:.5 84:1 79:1',
 '81:.5 79:.5 77:.5 76:.5 74:1 76:1','73:2.5 -:1.5']
crown=[
 '62:1.5 69:.5 74:2','75:.75 74:.25 70:1 67:1 63:1','65:1 69:1 74:1 77:1','76:1.5 73:.5 69:2',
 '70:1 69:.5 65:.5 62:2','67:1.5 70:.5 74:1 79:1','75:1 74:1 70:1 67:1','69:2 -:1 61:1',
 '74:.5 76:.5 77:1 81:2','82:1 81:.5 79:.5 77:1 74:1','75:1.5 79:.5 82:1 86:1','85:1 81:1 76:2',
 '82:1.5 81:.5 77:1 74:1','79:.75 77:.25 76:1 72:1 67:1','69:1 73:1 76:1 79:1','81:3 -:1']

def desk(bpm,bars):
    """Pista estéreo em laço e a mão que põe as notas: o que passa do fim volta ao começo."""
    beat=60/bpm
    frames=round(R*beat*4*bars)
    mix=np.zeros((frames,2))
    def put(inst,at,n,length,level,pan=0):
        i=round((at*beat+rng.uniform(-.009,.009))*R)%frames
        z=sound(inst,n,length*beat)*level*rng.uniform(.93,1.07)
        z=z[:,None]*np.sqrt([1-pan,1+pan])*.707
        cut=min(len(z),frames-i)
        mix[i:i+cut]+=z[:cut]
        if cut<len(z):mix[:len(z)-cut]+=z[cut:]
    return mix,put

# Tela inicial: o motivo da viagem (lá, dó, ré) nasce na harpa, a flauta o canta e as cordas o levam ao alto.
name=[
 '69:1.5 72:.5 74:2','-:4','69:1.5 72:.5 67:2','-:4',
 '69:1.5 72:.5 74:1 77:1','77:1.5 74:.5 70:2','72:1.5 70:.5 69:2','69:1 67:1 64:2',
 '74:2 77:1 76:1','79:1.5 76:.5 72:2','74:1.5 72:.5 69:2','72:1 69:1 67:2',
 '70:1.5 72:.5 74:1 70:1','77:2 76:1 74:1','76:1.5 74:.5 72:1 67:1','73:2.5 -:1.5',
 '69:1.5 72:.5 74:2','76:1.5 74:.5 72:1 69:1','77:1.5 79:.5 81:2','79:1 77:1 72:2',
 '82:1.5 81:.5 79:1 77:1','74:1.5 77:.5 76:1 74:1','73:1 76:1 79:2','69:3 -:1']
def title(score='dbfcdgbabcdfgbcadhbfgbaa',bpm=66):
    mix,put=desk(bpm,len(score))
    for b,key in enumerate(score):
        root,*c=chords[key]
        start=4*b; part=b//8; bar=b%8 # três partes de oito compassos: harpa, flauta, cordas
        def play(inst,at,n,d,l,pan=0):put(inst,at+start,n,d,l,pan)
        play('corda',0,root,3.9,[.19,.24,.33][part])
        for j in range(3):
            if part or j!=1:play('corda',j*.05,c[j],3.8,[.085,.125,.15][part],[-.6,.25,.62][j])
        if part or bar>3:
            for j in range(2):play('coro',.02+j*.06,c[j+1],3.9,[.05,.075,.115][part],[-.36,.4][j])
        for j,k in enumerate([0,2,3,1] if not part else [0,1,2,3,4,3,2,1]):
            play('harpa',j*(1 if not part else .5),c[k],1.2,(.2 if j==0 else .13)*(1 if part<2 else .86),-.42+.17*k)
        if part==0 and bar in [1,3]: # o eco do motivo, longe
            for at,n in [(0,81),(1.5,84),(2,86 if bar==1 else 79)]:play('sino',at,n,1,.058,.45)
        if part and bar in [3,7]:play('sino',2.5,c[3]+12,1,.05,.42)
        if part==2 and bar%2==0:play('taiko',0,36,1,.2 if bar else .3,-.1)
        if (part,bar) in [(0,7),(1,7),(2,7)]:play('sopro',.6,60,3.3,[.02,.034,.02][part],.1)
        t=0
        for token in name[b].split():
            note,d=token.split(':'); d=float(d)
            if note!='-':
                n=int(note)
                if part==0:play('harpa',t,n,d,.36,-.1)
                if part==0 and bar>3:play('flauta',t,n,d*.95,.12,.2)
                if part==1:play('flauta',t,n,d*.95,.25,-.12)
                if part==2:
                    play('corda',t,n,d*.96,.3,.18);play('flauta',t,n,d*.95,.12,-.25)
                    if d>=1:play('trompa',t,n-12,d*.95,.17,-.3)
            t+=d
        assert t==4
    for channel in range(2):mix[:,channel]=room(mix[:,channel],3,.38,True)
    save('music/titulo',np.tanh(mix*(.19/np.std(mix))),.83)

def piece(mode,bpm,score,melody):
    mix,put=desk(bpm,len(score))
    fight=mode!='explorar'; boss=mode=='coroa'
    for b,key in enumerate(score):
        root,*c=chords[key]
        start=4*b; section=b//8; bar=b%8
        def play(inst,at,n,d,l,pan=0):put(inst,at+start,n,d,l,pan)
        quiet=(not fight and section in [0,3]) or (fight and section==2)
        play('corda',0,root,3.86,.36 if fight else .235)
        for j in range(3):
            if quiet and j==1:continue
            play('corda',j*.047,c[j],3.78,.115 if quiet else .163,[-.62,.28,.66][j])
        if not fight:
            order=[[0,2,3,4,2,3],[1,2,4,3,2,0],[0,1,2,3,4,2],[2,3,1,2,0,1]][b%4]
            for j,k in enumerate(order):
                if quiet and j in [2,4]:continue
                play('harpa',[0,.52,1,1.52,2.5,3.52][j],c[k],1,.24 if j%3==0 else .155,-.39+.14*k)
            if section in [1,2,4] and bar in [1,3,6,7]:
                play('sino',2.5,c[3]+12,1,.074,.43)
                play('sino',3.5,c[2]+12,1,.054,.28)
            if section==3:
                play('harpa',0,root+12,2,.28)
                play('corda',1,c[2]+12,2.6,.17,.3)
            if section==2:
                play('taiko',0,42,1,.198)
                play('seda',2,.0,.45,.036,.44)
        else:
            pattern=[0,0,2,1,0,2,0,1] if not boss else [0,1,0,2,0,1,2,1]
            for j,k in enumerate(pattern):
                if quiet and j%2:continue
                accent=j in ([0,3,6] if boss else [0,3,4,7])
                play('arco',j*.5,c[k]-(12 if j%2==0 else 0),.41,.43 if accent else .245,-.48)
                if not quiet:play('harpa',j*.5,c[(k+b%2+1)%4]+(12 if b%4==2 else 0),.45,.16,.56)
                if j%2:play('seda',j*.5,60,.34,.055,.59)
            for at in ([0,1.5,3] if boss else [0,1.5,2.75]):
                if quiet and at>0:continue
                play('taiko',at,34 if at==0 else 41,.9,.67 if at==0 else .51,-.13)
                if boss:play('trompa',at,root+12,.63,.27,.27)
            if not quiet:
                for at in ([1,2.5,3.5] if boss else [1,3]):play('pele',at,50,.5,.285,.18)
            if bar in [3,7]:
                for j in range(4):play('taiko',3+.25*j,48-j*3,.5,.27+j*.06,.5-.27*j)
            if bar==0:play('prato',0,60,3,.145,-.32)
            if section in [1,3]:play('corda',.02,c[3],3.25,.21,.52)
        t=0
        line=melody[b%16]
        if not fight and section in [0,3] and bar in [0,1,4,5]:continue
        for token in line.split():
            note,d=token.split(':');d=float(d)
            if note!='-':
                n=int(note)
                if fight:
                    inst='trompa' if boss or quiet else 'corda'
                    play(inst,t,n-(12 if n>=74 and quiet else 0),d*.91,.4 if boss else .45,.13)
                    if section in [1,3]:play('flauta',t,n,d*.86,.165,-.24)
                    if boss and section==3:play('corda',t,n-12,d*.92,.24,-.34)
                else:
                    play('harpa' if quiet else 'flauta',t,n,d*.93,.34 if quiet else .254,-.13)
                    if section==4 and d>=1:play('corda',t,n-12,d,.174,.36)
            t+=d
        assert t==4
    for channel in range(2):
        mix[:,channel]=room(mix[:,channel],1.86 if fight else 2.62,.25 if fight else .34,True)
    mix=np.tanh(mix*(.204/np.std(mix)))
    save('music/'+mode,mix,.83)
if __name__=='__main__':
    if 'efeitos' in sys.argv:effects()
    if 'titulo' in sys.argv:title()
    if 'musica' in sys.argv:
        piece('explorar',80,'dbfcghcd'+'fbchgcad'+'dbfcghcd'+'fbchgcad'+'dbfcghcd',tide)
        piece('combate',128,'dbcadbca'+'dbcf gcha'.replace(' ','')+'dbcadbca'+'dbcfgcha',battle)
        piece('coroa',150,'dedabgea'+'dbeabcaa'+'dedabgea'+'dbeabcaa',crown)
