"""Foley original para Brisa. Síntese modal do bambu, dobras, bolhas e grãos de rocha."""
import wave,math
from pathlib import Path
import numpy as np
out=Path(__file__).resolve().parents[1]/'assets/sfx'
rate=32000
rng=np.random.default_rng(4378)
U=rng.uniform
def begin(dur):
    global mix
    mix=np.zeros(round(rate*dur))
def layer(start,sig):
    i=round(start*rate);j=min(len(mix),i+len(sig))
    if i<j:mix[i:j]+=sig[:j-i]
def air(start,dur,f,band,level,attack=.14,decay=2,flap=0):
    n=round(rate*dur);x=np.arange(n)/n
    hz=np.fft.rfftfreq(n,1/rate)
    a=np.fft.irfft(np.fft.rfft(rng.normal(size=n))*np.exp(-.5*((hz-f)/band)**2)*(1-np.exp(-(hz/100)**2)),n)
    env=np.minimum(x/attack,1)**1.45*np.minimum((1-x)/(1-attack),1)**decay
    env*=1+.26*np.sin(2*math.pi*(x*flap+.23*np.sin(8*x))) if flap else 1
    layer(start,level*env*a/np.std(a))
def mode(start,f,d,level,bend=0,rise=.001):
    t=np.arange(round(rate*d*7))/rate
    amp=np.exp(-t/d)*(1-np.exp(-t/rise))
    phase=2*math.pi*f*(t+bend*d*(1-np.exp(-t/d)))
    layer(start,level*np.sin(phase)*amp)
def wood(t,f,amp):
    air(t,.034,2340,1850,.16*amp,.045,3)
    for a,b,c in [(1,.045,.62),(2.66,.022,.32),(4.79,.013,.21),(6.34,.008,.08)]:
        mode(t,f*a,b,c*amp,.055)
def finish(name):
    mix[:200]*=np.linspace(0,1,200);mix[-950:]*=np.linspace(1,0,950)
    # Reflexos curtos com amortecimento de agudos.
    early=np.convolve(mix,[.15,.22,.26,.22,.15],'same')
    for delay,vol in [(.026,.103),(.051,-.067),(.074,.045),(.109,-.032),(.157,.017)]:
        n=round(delay*rate);mix[n:]+=vol*early[:-n]
    x=np.tanh(mix*.9/np.quantile(np.abs(mix),.9995))
    x*=.84/max(abs(x))
    with wave.open(str(out/(name+'.wav')),'wb') as f:
        f.setparams((1,2,rate,0,'NONE',''))
        f.writeframes(np.int16(x*32767).astype('<i2').tobytes())
    print(name,round(len(x)/rate,2),'s',round(10*np.log10(np.mean(x*x)),2),'dB RMS')
def silk(t,d,a,reverse):
    for i in range(14):
        u=i/14;f=1-u if reverse else u
        air(t+u*d,.085+f*.051,550+f*2650,440+f*1360,a*(.29+.71*math.sin(u*math.pi)),.38,2,3)
    for i in range(26):
        u=U()
        air(t+u*d,U(.009,.043),U(2850,6500),1900,U(.12,.45)*a,.13,1.5)
begin(.97)
silk(.002,.201,.089,False)
wood(.011,509,.51);wood(.046,670,.27)
air(.018,.723,272,170,.229,.24,2.6,2)
air(.136,.441,1180,650,.103,.15,3)
air(.167,.145,175,103,.32,.072,3)
wood(.181,382,.86);wood(.204,622,.62)
mode(.185,92,.075,.61,1.4);mode(.208,1180,.124,.094,.005);mode(.224,1766,.088,.05)
finish('tsuru_abrir')
begin(.64)
air(.002,.393,580,344,.138,.15,1.9);silk(.001,.18,.074,True)
wood(.033,633,.34);wood(.138,481,.47);wood(.161,322,.72)
mode(.152,131,.046,.43,.43);air(.173,.261,2080,1510,.093,.03,3,4)
finish('tsuru_recolher')
for k in range(1,3):
    begin(1.14)
    air(.002,.65,223,138,.263,.109,2.8)
    air(.014,.6,870,650,.136,.2,2.2,3)
    air(.063,.68,4100,2110,.097,.16,3.4,4)
    mode(.008,73,.068,.6,1.25)
    for i in range(240):
        u=U()**1.65;f=U(213,1630)*(1+u*1.35)
        t=.016+u*.827
        mode(t,f,U(.004,.027),U(.027,.2)*(1-u)**.65,U(-.46,-.15),.0014)
        air(t,U(.007,.048),f*2,1562,U(.023,.099)*(1-u)**.56,.09,2)
    for i in range(18):
        t=U(.094,.58)
        air(t,U(.034,.14),U(1600,6200),1760,U(.023,.078),.29,2.71)
    finish('romper_0'+str(k))
for k in range(1,4):
    begin(.55)
    air(.002,.16,1420,900,.115,.22,1.6,4)
    air(.016,.178,270,161,.293,.105,2.2)
    mode(.019,U(98,126),.044,.57,.66)
    air(.066,.261,602,476,.094,.31,2.4,5)
    for i in range(54):
        u=U()**1.6;t=.021+u*.277
        air(t,U(.003,.024),U(870,6200),U(400,2300),U(.031,.12)*(1-u)**.7,.081,2.27)
        mode(t,U(484,3070),U(.002,.006),U(.034,.147)*(1-u),.18,.00034)
    for t in [U(.12,.18),U(.205,.29),U(.323,.39)]:
        mode(t,U(790,1890),.008,.124,.14)
        air(t,.041,2620,1850,.038,.04,2.6)
    finish('apoio_0'+str(k))
