"""Gestos e reações da Iara: idles, parar, virar, levar dano, cair, levantar, morrer. Gera anims/gestos.glb.
Cada membro tem suas próprias chaves (tempos diferentes = sobreposição). Centímetros, graus e segundos, com os pés no
mundo; o deslocamento que o jogo faz (`push` no hero.json, frenagem e virada do controlador) é descontado no fim."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from gesto import *
import punho
cfg=json.loads((OUT.parent/'character/weapon.json').read_text(encoding='utf8'))
H=punho.hold(cfg['grip']);P=cfg['points'];LEN=P['tip']-P['grip']
hi=frame(V(H['blade']),-V(H['edge'])).inverted()
idle=readclip(0)
def smooth(t):
    u=max(0,min(1,t));return u*u*(3-2*u)
def curve(keys,t):
    """Hermite monótona: passa pelas chaves do meio sem parar e não estoura."""
    a=np.array(keys,float)
    if t<=a[0,0]:return a[0,1:]
    if t>=a[-1,0]:return a[-1,1:]
    i=max(0,min(len(a)-2,int(np.searchsorted(a[:,0],t))-1))
    b,c=a[i:i+2];d=c[0]-b[0];u=(t-b[0])/d
    def tangent(i):
        if i<=0 or i>=len(a)-1:return np.zeros(len(b))
        p=(a[i]-a[i-1])/(a[i,0]-a[i-1,0]);r=(a[i+1]-a[i])/(a[i+1,0]-a[i,0])
        return np.where(p*r>0,2*p*r/np.where(p*r>0,p+r,1),0.)
    u2=u*u;u3=u2*u
    return ((2*u3-3*u2+1)*b+(u3-2*u2+u)*d*tangent(i)+(3*u2-2*u3)*c+(u3-u2)*d*tangent(i+1))[1:]
def turnkeys(keys):
    """Quatérnios de uma trilha sempre pelo arco menor."""
    out=[]
    for t,q in keys:
        q=np.array(list(q))
        if out and out[-1][1:]@q<0:q=-q
        out.append(np.r_[t,q])
    return out
def spinat(keys,t):
    v=curve(keys,t);return Quaternion(v/np.linalg.norm(v))
def E(yaw=0,pitch=0,roll=0):return Y(yaw)@X(pitch)@Z(roll)
# Mãos: a esquerda por dedos e dorso; a direita sempre como se segurasse o cabo (a espada pode estar nas costas).
def palm(x,y,z,fingers,back):return V((x,y,z))*.01,frame(V(fingers),V(back))
def palmR(x,y,z,fingers,back):return V((x,y,z))*.01,frame(-V(fingers),V(back))
def fist(x,y,z,az,el,roll=0):
    r=Y(az)@X(-el)@Z(90+roll)
    hand=frame(r@V((0,0,1)),-(r@V((-1,0,0))))@hi
    return V((x,y,z))*.01-hand@V(H['offset']),hand
def ground(u,x,y,z,yaw=0,pitch=0):return V((x,y,z))*.01,E(yaw,pitch)
rest0,_r=idle('Idle_Loop',0);p0,w0=fk(rest0,_r)
IL=(p0['leftFoot'],w0['leftFoot']);IR=(p0['rightFoot'],w0['rightFoot'])
HR=(p0['rightHand'],w0['rightHand']);HL=(p0['leftHand'],w0['leftHand'])
HIPS=tuple(np.array(p0['hips'])*100)
def shift(k,z,x=0):return k[0]+V((x,0,z))*.01,k[1]
GUARD=fist(-23,12,34,-62,-19,22)
clips={}
def clip(name,dur,**c):clips[name]=dict(dur=dur,**c)
def solve(name,t):
    c=clips[name];end=c['dur']
    base,broot=idle('Idle_Loop',(t*.85)%2.5 if c.get('overlay') else 0)
    q={h:v.copy() for h,v in base.items()}
    if c.get('overlay'):
        bp,bw=fk(base,broot)
        d=curve(c['body'],t)
        root=broot+V(d[:3])*.01
        q['hips']=E(*d[3:6])@base['hips']
        s=curve(c['torso'],t)
        for bone,f in [('spine',.4),('chest',.35),('upperChest',.25)]:q[bone]=base[bone]@Z(s[2]*f)@X(s[1]*f)@Y(s[0]*f)
        h=curve(c['head'],t)
        q['neck']=base['neck']@E(*(h*.45));q['head']=base['head']@E(*(h*.55))
        feet={'left':(bp['leftFoot'],bw['leftFoot']),'right':(bp['rightFoot'],bw['rightFoot'])}
    else:
        root=V(curve(c['hips'],t))*.01;q['hips']=spinat(c['_turn'],t)
        s=curve(c['torso'],t);prev=X(0)
        for bone,f in [('spine',.46),('chest',.83),('upperChest',1)]:
            r=Z(s[2]*f)@X(s[1]*f)@Y(s[0]*f);q[bone]=prev.inverted()@r;prev=r
        h=curve(c['head'],t);q['neck']=E(*(h*.45));q['head']=E(*(h*.55))
        feet={}
    def track(key):
        """(tempo, posição, quatérnio) no espaço da trilha: 'root' (pelve sem girar), 'hips', 'head' ou 'world'."""
        k=c['_'+key];pos=V(curve(k['pos'],t));rot=spinat(k['rot'],t)
        return place(k['space'],pos,rot,q,root)
    for side in ('left','right'):
        if side[0]+'foot' in c:feet[side]=track(side[0]+'foot')
    if not c.get('fall'):
        # A pelve desce até as duas pernas alcançarem o chão.
        for side,(target,_) in feet.items():
            joint=q['hips']@off[side+'UpperLeg'];d=target-root-joint
            root.y=min(root.y,target.y-joint.y+sqrt(max(.01,.822**2-d.x**2-d.z**2)))
    for s,side in ((1,'left'),(-1,'right')):
        target,sole=feet[side]
        toe=sole@V((0,0,1));toe.y=0
        # O joelho segue a ponta do pé, com um pouco da direção da pelve.
        front=q['hips']@V((s*.22,0,1))
        pole=front if c.get('fall') else front+toe*.8
        if side[0]+'knee' in c:pole=pole+q['hips']@V((s*float(curve(c[side[0]+'knee'],t)[0]),0,0))
        strain[name]=max(strain.get(name,(0,0)),(round(ik(q,root,side,leg,target,pole,sole),3),round(t,2)))
    back=0
    if 'home' in c:
        # O corpo assenta no idle; a mão direita continua na guarda, onde a espada precisa estar.
        back=smooth((t-c['home'])/(end-c['home']))
        for h in q:q[h]=q[h].slerp(base.get(h,X(0)),back)
        root=root.lerp(broot+V((0,0,c['travel'](end)[0])),back)
    p,w=fk(q,root)
    for s,side in ((1,'left'),(-1,'right')):
        if side[0]+'hand' not in c:continue
        u=float(curve(c[side[0]+'weight'],t)[0]) if side[0]+'weight' in c else 1
        if side=='left':u*=1-back
        if u<=0:continue
        before={h:q[side+h].copy() for h in arm}
        target,rot=track(side[0]+'hand')
        # Clavícula acompanha a mão que sobe ou avança.
        rel=w['upperChest'].inverted()@(target-p[side+'UpperArm'])
        q[side+'Shoulder']=Y(-s*max(-14,min(20,rel.z*38)))@Z(s*max(-4,min(20,rel.y*42)))
        q[side+'Shoulder']=base[side+'Shoulder'].slerp(q[side+'Shoulder'],u)
        p,w=fk(q,root)
        pole=w['upperChest']@V(c.get(side[0]+'elbow',(s*.8,-.8,-.5)))
        ik(q,root,side,arm,target,pole,rot)
        # Metade da torção do punho vai para o antebraço.
        r=q[side+'Hand'];a=(degrees(2*math.atan2(r.x,r.w))+180)%360-180
        half=Quaternion(off[side+'Hand'].normalized(),s*.85*sin(radians(a)))
        q[side+'LowerArm']=q[side+'LowerArm']@half;q[side+'Hand']=half.inverted()@q[side+'Hand']
        for h in arm:q[side+h]=before[h].slerp(q[side+h],smooth(u))
        p,w=fk(q,root)
    low[name]=min(low.get(name,(9,)),min((round(p[h].y,3),h,round(t,2)) for h in p if h!='hips'))
    if 'rhand' in c:
        tip=p['rightHand']+w['rightHand']@(V(H['offset'])+V(H['blade'])*LEN)
        blade[name]=min(blade.get(name,(9,)),(round(tip.y,3),round(t,2)))
    if 'travel' in c:
        z,yaw=c['travel'](t);r=Y(-yaw)
        root=r@(root-V((0,0,z)));q['hips']=r@q['hips']
    return q,root
strain={};low={};blade={}
def place(space,pos,rot,q,root):
    if space=='world':return pos,rot
    if space=='root':return root+pos,rot
    if space=='hips':return root+q['hips']@pos,q['hips']@rot
    p,w=fk(q,root);return p[space]+w[space]@pos,w[space]@rot
def prepare():
    for name,c in clips.items():
        if 'turn' in c:c['_turn']=turnkeys(c['turn'])
        for limb in ('lfoot','rfoot','lhand','rhand'):
            if limb not in c:continue
            space=c.get(limb+'Space','world' if 'foot' in limb else 'root')
            keys=[]
            for t,(pos,rot),*src in c[limb]:
                src=src[0] if src else space
                if src!=space:
                    # Chave dada noutro espaço: converte pela pelve naquele instante.
                    root=V(curve(c['hips'],t))*.01;hq=spinat(c['_turn'],t);qq={h:X(0)for h in names};qq['hips']=hq
                    pos,rot=place(src,pos,rot,qq,root)
                    if space=='root':pos=pos-root
                    if space=='hips':pos=hq.inverted()@(pos-root);rot=hq.inverted()@rot
                keys.append((t,pos,rot))
            c['_'+limb]=dict(space=space,pos=[(t,*p)for t,p,r in keys],rot=turnkeys([(t,r)for t,p,r in keys]))
def steps(first,*moves):
    """Pé cravado entre passos: moves=(sai, pousa, (posição, rotação), altura em cm[, ponta para baixo na saída, calcanhar na chegada])."""
    keys=[(0,first)];at=first
    for a,b,to,up,*tilt in moves:
        off_,on=tilt or (28,-12)
        if a>keys[-1][0]:keys.append((a,at))
        m=a+(b-a)*.3;n=a+(b-a)*.8
        keys.append((m,(at[0].lerp(to[0],.3)+V((0,up*.01,0)),at[1].slerp(to[1],.3)@X(off_))))
        keys.append((n,(at[0].lerp(to[0],.93)+V((0,up*.0045,0)),at[1].slerp(to[1],.93)@X(on))))
        keys.append((b,to));at=to
    return keys
def slide(d,T):return lambda t:(d*(1-(1-min(1,t/T))**2),0)

# ------------------------------------------------------------------ idles
# Cabelo: o peso cai na perna direita, a mão sobe por fora, penteia a mecha para trás da orelha e solta com a cabeça.
clip('cabelo',3.3,overlay=True,
    body=[(0,0,0,0,0,0,0),(.55,-2.6,-.9,-.4,4,0,-2.6),(1.5,-3.2,-1.2,0,6,0,-3.2),(2.2,-1.6,-.5,.2,2,0,-1.4),(3.3,0,0,0,0,0,0)],
    torso=[(0,0,0,0),(.5,-5,2,2),(1.05,-8,1,4.5),(1.6,-3,-2,1),(2.1,3,-1,-1),(3.3,0,0,0)],
    head=[(0,0,0,0),(.45,6,5,-3),(1.02,14,9,-13),(1.42,10,3,-15),(1.72,-9,-7,5),(2.05,-7,-3,3),(2.6,-2,0,0),(3.3,0,0,0)],
    lhand=[(0,palm(25,-22,20,(.15,-.7,.7),(.95,.25,.1))),(.62,palm(25,-9,20,(-.25,.85,-.05),(.75,.1,.65))),(.98,palm(16.5,2,14,(-.42,.86,-.28),(.74,.2,.62))),
        (1.18,palm(17,1.5,9,(-.38,.78,-.5),(.86,.12,.45))),(1.42,palm(18.5,-3,3.5,(-.42,.72,-.55),(.88,.32,-.25))),(1.62,palm(20,-9,5,(-.3,.4,-.86),(.95,.1,-.25))),
        (1.95,palm(27,-20,17,(.2,-.2,.95),(.8,.55,.05))),(2.4,palm(25,-32,18,(.15,-.8,.6),(.95,.25,.1)))],lhandSpace='head',lelbow=(.72,-.75,.35),
    lweight=[(0,0),(.12,0),(.62,1),(1.75,1),(2.45,0),(3.3,0)])
# Horizonte: a cartógrafa faz sombra com a mão e varre a paisagem com os olhos, depois o corpo.
clip('horizonte',4.0,overlay=True,
    body=[(0,0,0,0,0,0,0),(.6,2.2,-.7,1.2,5,0,2),(1.3,2.8,-.6,2,9,0,2.4),(2.4,-1.2,-.5,2,-8,0,-1.4),(3.1,-1,-.3,.6,-3,0,-.6),(4.0,0,0,0,0,0,0)],
    torso=[(0,0,0,0),(.55,6,4,-1),(1.25,13,5,-2),(1.6,12,5,-2),(2.4,-13,4,2),(2.75,-12,3,2),(3.4,-2,0,0),(4.0,0,0,0)],
    head=[(0,0,0,0),(.4,10,-3,0),(.95,22,-6,3),(1.45,24,-5,3),(2.15,-20,-6,-3),(2.65,-23,-4,-3),(3.1,-7,3,0),(4.0,0,0,0)],
    lhand=[(0,palm(26,-20,22,(.1,-.4,.9),(.9,.4,.1))),(.5,palm(25,0,24,(-.45,.75,.2),(.45,.35,.8))),(.88,palm(15.5,14,15,(-.95,.2,.12),(.12,.9,.42))),
        (2.7,palm(15.5,14.5,15.5,(-.95,.19,.1),(.12,.9,.42))),(3.0,palm(23,6,26,(-.5,.35,.75),(.35,.9,.2))),(3.4,palm(26,-22,23,(.1,-.6,.8),(.9,.4,.1)))],lhandSpace='head',lelbow=(.9,-.35,.3),
    lweight=[(0,0),(.1,0),(.62,1),(2.75,1),(3.5,0),(4.0,0)])
# ------------------------------------------------------------------ parar e virar
brake=lambda t:((5.35*min(t,.1672)-16*min(t,.1672)**2),0)
S=44.7
def rel(k,x,y,z):return k
clip('stop',.78,travel=brake,home=.36,
    hips=[(0,0,94,-2),(.07,0,90,25),(.14,1,84,31),(.23,1,81.5,37),(.36,1,88,47),(.5,0,95,47),(.78,HIPS[0],HIPS[1],HIPS[2]+S)],
    turn=[(0,E(0,6,0)),(.09,E(10,-9,2)),(.2,E(7,2,1)),(.36,E(-2,6,-1)),(.78,rest0['hips'])],
    torso=[(0,0,9,0),(.09,-14,-7,2),(.2,-9,10,2),(.33,5,16,-1),(.5,2,5,0),(.78,0,0,0)],
    head=[(0,0,-12,0),(.1,5,8,0),(.26,1,-13,0),(.42,-2,-9,0),(.78,0,0,0)],
    lfoot=[(0,ground(0,12,28,34,0,-8)),(.075,ground(0,17,17,66,-4,-20)),(.13,shift(IL,S)),(.78,shift(IL,S))],
    rfoot=[(0,ground(0,-11,30,-34,-6,52)),(.13,ground(0,-13,21,-14,-14,44)),(.24,ground(0,-15,19,20,-30,18)),(.34,shift(IR,S)),(.78,shift(IR,S))],
    lhand=[(0,palm(26,4,-14,(.1,-.75,.6),(.95,.2,.1))),(.1,palm(37,14,14,(.65,-.35,.65),(.35,.9,.1))),(.24,palm(31,20,33,(.35,-.1,.93),(.45,.9,0))),(.44,palm(29,6,24,(.2,-.7,.7),(.9,.3,.1))),(.78,palm(28.5,8,19,(.1,-.9,.4),(.95,.1,.1)))],
    rhand=[(0,palmR(-24,14,26,(0,.2,1),(-.95,.2,0))),(.1,palmR(-39,16,-2,(-.75,-.4,.4),(-.3,.9,.1))),(.24,palmR(-33,18,26,(-.35,-.15,.92),(-.45,.9,0))),(.44,palmR(-28,4,10,(-.15,-.8,.5),(-.95,.2,.1))),(.78,palmR(-27.5,5,-15,(-.1,-.95,.1),(-.95,.1,.1)))])
# Meia-volta: planta o pé de fora à frente, a pelve já cai para o novo lado, a cabeça vai antes e o peito por último.
def pivot(t):
    z=5.35*t-18.5*t*t if t<.289 else -5.35*(t-.289)
    return z,180*(1-math.exp(-15*t))
def world(yaw,lean=0,roll=0):return Y(yaw)@X(lean)@Z(roll)
clip('turnL',.46,travel=pivot,
    hips=[(0,0,93,0),(.07,-1,86,24),(.14,0,80,27),(.21,1,80,20),(.29,1,87,-6),(.38,0,93,-50),(.46,0,92,-92)],
    turn=[(0,world(0,5)),(.06,world(62,-8,4)),(.12,world(128,2,5)),(.2,world(172,14,2)),(.3,world(183,15)),(.46,world(180,8))],
    torso=[(0,0,8,0),(.07,-26,2,4),(.14,-28,12,5),(.23,-10,19,1),(.34,8,13,0),(.46,0,9,0)],
    head=[(0,4,-8,0),(.06,42,-4,-3),(.14,34,-10,-2),(.24,8,-16,0),(.46,0,-12,0)],
    rfoot=[(0,ground(0,-8,27,30,10,-10)),(.055,ground(0,-9,15.5,50,42,-8)),(.08,ground(0,-9,14.4,51,58,0)),(.2,ground(0,-9,15,51,96,8)),(.27,ground(0,-8,22,46,138,44)),(.36,ground(0,9,38,0,180,48)),(.46,ground(0,10,34,-70,180,10))],
    lfoot=[(0,ground(0,11,27,-34,0,55)),(.09,ground(0,20,27,0,58,42)),(.16,ground(0,17,22,8,128,26)),(.23,ground(0,-9,15.5,-22,172,-10)),(.27,ground(0,-9,14.4,-24,180,0)),(.37,ground(0,-9,16,-24,180,14)),(.46,ground(0,-10,30,-38,180,52))],
    lhand=[(0,palm(25,6,20,(0,.1,1),(.95,.2,0)),'hips'),(.1,palm(36,20,8,(.8,.1,.5),(.1,.95,0)),'hips'),(.22,palm(27,16,24,(0,.3,.95),(.9,.2,0)),'hips'),(.34,palm(23,24,24,(-.1,.6,.8),(.9,.1,0)),'hips'),(.46,palm(25,6,-14,(.1,-.7,.6),(.95,.2,0)),'hips')],
    rhand=[(0,palmR(-25,6,-14,(-.1,-.7,.6),(-.95,.2,0)),'hips'),(.1,palmR(-37,20,14,(-.7,0,.7),(-.3,.95,0)),'hips'),(.22,palmR(-32,8,-8,(-.4,-.7,.5),(-.8,.5,0)),'hips'),(.34,palmR(-27,4,-18,(-.1,-.8,.5),(-.95,.2,0)),'hips'),(.46,palmR(-23,20,22,(.1,.5,.85),(-.9,.1,0)),'hips')],
    lhandSpace='hips',rhandSpace='hips')
clips['turnR']=dict(dur=.46,mirror='turnL')
# ------------------------------------------------------------------ reações
D=-52
clip('hurt',.8,push=(.52,.26),travel=slide(-.52,.26),home=.46,
    hips=[(0,0,95.5,0),(.05,-1,94,-9),(.13,-2,90,-33),(.25,-1,84,-50),(.38,0,86,-54),(.56,0,94,-51.5),(.8,HIPS[0],HIPS[1],HIPS[2]+D)],
    turn=[(0,rest0['hips']),(.05,E(-12,-9,-2)),(.14,E(-22,-6,-3)),(.28,E(-10,10,0)),(.48,E(-2,5,0)),(.8,rest0['hips'])],
    torso=[(0,0,0,0),(.045,-22,-13,-5),(.11,-31,-19,-7),(.2,-16,2,-3),(.31,-2,21,1),(.45,2,15,1),(.62,0,4,0),(.8,0,0,0)],
    head=[(0,0,4,0),(.05,8,12,3),(.12,20,-24,9),(.2,14,-14,5),(.33,3,-10,0),(.55,0,-9,0),(.8,0,0,0)],
    rfoot=steps(IR,(.03,.17,shift(IR,D-9,-3),12,10,-4),(.44,.6,shift(IR,D),4,16,-4)),
    lfoot=steps(IL,(.17,.34,shift(IL,D),10,6,-14)),
    lhand=[(0,HL,'world'),(.06,palm(38,22,16,(.75,.3,.55),(.1,.7,-.7))),(.14,palm(42,34,12,(.75,.6,.3),(.1,.4,-.9))),(.28,palm(17,20,27,(-.75,.35,.4),(.45,.3,.85))),(.45,palm(18,16,26,(-.75,.2,.5),(.5,.4,.75))),(.66,palm(28,9,20,(.1,-.7,.7),(.95,.2,.1))),(.8,palm(28.5,8,19,(.1,-.9,.4),(.95,.1,.1)))],
    rhand=[(0,fist(-25,10,30,-66,-18,20)),(.06,fist(-37,13,14,-98,-10,25)),(.15,fist(-43,15,-6,-124,-8,28)),(.3,fist(-35,8,20,-92,-19,24)),(.52,fist(-26,11,33,-66,-19,22)),(.8,GUARD)])
D2=56
clip('hurtBack',.86,push=(.56,.28),travel=slide(.56,.28),home=.52,
    hips=[(0,0,95.5,0),(.05,0,94,14),(.13,1,91,40),(.25,1,84,59),(.38,0,83,62),(.6,0,93,57),(.86,HIPS[0],HIPS[1],HIPS[2]+D2)],
    turn=[(0,rest0['hips']),(.05,E(8,6,0)),(.13,E(12,-6,2)),(.27,E(4,16,0)),(.45,E(0,12,0)),(.86,rest0['hips'])],
    torso=[(0,0,0,0),(.05,10,-14,3),(.12,18,-23,4),(.22,8,4,1),(.34,-2,27,0),(.5,-3,18,0),(.7,0,4,0),(.86,0,0,0)],
    head=[(0,0,4,0),(.05,-4,-20,0),(.13,-10,-28,-4),(.24,-4,10,0),(.38,0,9,0),(.56,0,-10,0),(.86,0,0,0)],
    lfoot=steps(IL,(.03,.18,shift(IL,D2+9,1),12,14,-16),(.5,.66,shift(IL,D2),4,10,-6)),
    rfoot=steps(IR,(.17,.36,shift(IR,D2),13,34,-12)),
    lhand=[(0,HL,'world'),(.06,palm(39,15,-4,(.8,-.1,-.4),(.2,.9,.3))),(.14,palm(43,30,-10,(.85,.45,-.2),(-.3,.8,.3))),(.3,palm(27,2,32,(.2,-.5,.85),(.4,.85,.3))),(.48,palm(22,3,30,(-.1,-.45,.9),(.55,.8,.3))),(.86,palm(28.5,8,19,(.1,-.9,.4),(.95,.1,.1)))],
    rhand=[(0,fist(-25,10,30,-66,-18,20)),(.06,fist(-39,16,6,-92,-6,24)),(.15,fist(-44,22,2,-88,4,28)),(.32,fist(-30,-2,35,-58,-14,24)),(.56,fist(-26,8,34,-62,-18,22)),(.86,GUARD)])
# Derrubada: arrancada do chão pelo peito, meia-volta no ar em torno do próprio eixo, bate de bruços, quica e desliza.
K=-2.1
def air(pitch,roll):return X(pitch)@Y(roll)
prone=dict(lfoot=ground(0,-13,9.5,78,176,152),rfoot=ground(0,12,9,81,188,152))
clip('knockdown',1.2,push=(2.1,.74),travel=slide(K,.74),fall=True,hold=True,
    hips=[(0,0,95.5,0),(.05,0,93,-12),(.13,0,97,-48),(.23,1,99,-92),(.33,1,82,-131),(.43,0,46,-164),(.5,0,17,-184),(.58,0,24,-197),(.68,0,15.5,-206),(.8,0,14.5,-210),(1.2,0,14.5,-210)],
    turn=[(0,rest0['hips']),(.05,air(-14,-6)),(.13,air(-38,6)),(.23,air(-60,48)),(.33,air(-76,104)),(.43,air(-85,152)),(.5,air(-90,177)),(.58,air(-86,184)),(.68,air(-91,180)),(1.2,air(-90,180))],
    torso=[(0,0,0,0),(.05,-16,24,-3),(.13,-10,34,-4),(.25,16,22,2),(.38,18,4,3),(.5,6,-14,0),(.59,0,4,0),(.7,3,-7,2),(.86,4,-3,2),(1.2,4,-4,2)],
    head=[(0,0,0,0),(.05,0,24,0),(.13,6,-8,4),(.3,24,-22,0),(.44,22,-26,0),(.52,20,10,0),(.6,30,-14,0),(.76,54,-5,4),(1.2,56,-3,4)],
    lfootSpace='hips',rfootSpace='hips',
    lfoot=[(0,IL,'world'),(.06,shift(IL,-1),'world'),(.16,(V((.10,-.66,.38)),X(24))),(.3,(V((.13,-.62,.32)),X(48))),(.42,(V((.11,-.74,.06)),X(62))),(.5,(V((.12,-.85,.08)),X(60))),(.59,(V((.13,-.72,-.18)),X(68))),(.7,prone['lfoot'] and (V((.13,-.862,.05)),X(66)@Y(-6))),(1.2,(V((.13,-.862,.05)),X(66)@Y(-6)))],
    rfoot=[(0,IR,'world'),(.06,(shift(IR,-3,0)[0],IR[1]@X(12)),'world'),(.16,(V((-.10,-.75,.16)),X(40))),(.3,(V((-.10,-.76,.02)),X(56))),(.42,(V((-.09,-.79,-.04)),X(64))),(.5,(V((-.10,-.85,.08)),X(62))),(.61,(V((-.11,-.76,-.10)),X(68))),(.72,(V((-.12,-.86,.055)),X(66)@Y(8))),(1.2,(V((-.12,-.86,.055)),X(66)@Y(8)))],
    lhandSpace='hips',rhandSpace='hips',lelbow=(.9,.1,-.5),relbow=(-.9,.1,-.5),
    lhand=[(0,HL,'world'),(.06,palm(34,24,34,(.4,.1,.9),(.4,.9,-.1))),(.15,palm(28,34,44,(.2,.4,.9),(.3,.8,-.4))),(.3,palm(40,46,16,(.8,.6,.2),(.2,-.2,-.95))),(.42,palm(34,58,12,(.3,.85,.4),(.3,.2,-.95))),(.5,palm(31,60,9,(-.05,.98,.12),(0,.1,-1))),(.7,palm(30,62,9.5,(-.25,.96,.06),(0,.05,-1))),(1.2,palm(30,62,9.5,(-.25,.96,.06),(0,.05,-1)))],
    rhand=[(0,fist(-25,105,30,-66,-18,20),'world'),(.06,fist(-34,108,14,-88,-4,25),'world'),(.16,fist(-42,120,-52,-104,18,34),'world'),(.28,fist(-30,112,-128,-150,30,52),'world'),(.38,fist(22,74,-182,-198,14,72),'world'),(.47,fist(42,24,-214,-208,1,86),'world'),(.54,fist(44,7,-226,-210,.6,90),'world'),(.6,fist(44,11,-236,-210,1.4,90),'world'),(.72,fist(45,7,-244,-211,0,90),'world'),(1.2,fist(45,7,-246,-211,0,90),'world')])
def last(name,limb):
    """Chave final de uma trilha em coordenadas do jogo (sem o deslocamento)."""
    prepare();c=clips[name];t=c['dur'];q={h:X(0)for h in names};q['hips']=spinat(c['_turn'],t);root=V(curve(c['hips'],t))*.01
    k=c['_'+limb];pos,rot=place(k['space'],V(curve(k['pos'],t)),spinat(k['rot'],t),q,root)
    return pos-V((0,0,c['travel'](t)[0])),rot
FL,FR,ML,MR=[last('knockdown',n)for n in ('lfoot','rfoot','lhand','rhand')]
# Levantar: braços empurram, um joelho entra por baixo, ela gira para o inimigo ainda agachada e só então cresce.
clip('getup',1.42,home=1.08,travel=lambda t:(0,0),fall=True,
    hips=[(0,0,14.5,0),(.12,0,16,1),(.26,0,30,6),(.42,0,46,9),(.58,3,55,8),(.74,4,60,5),(.92,2,72,2),(1.12,0,90,0),(1.42,*HIPS)],
    turn=[(0,E(180,90)),(.12,E(180,86)),(.26,E(178,66)),(.42,E(163,46,-4)),(.58,E(122,34,-5)),(.74,E(66,28,-3)),(.92,E(20,19,0)),(1.12,E(2,7,0)),(1.42,rest0['hips'])],
    torso=[(0,4,-4,2),(.12,3,-20,1),(.26,0,-18,0),(.42,-6,8,0),(.58,-14,20,0),(.74,-20,20,0),(.92,-14,16,0),(1.12,-6,8,0),(1.42,0,0,0)],
    head=[(0,56,-3,4),(.14,36,-16,0),(.3,4,-24,0),(.44,-22,-18,0),(.6,-32,-18,0),(.8,-16,-22,0),(1.0,-4,-14,0),(1.42,0,0,0)],
    lfoot=[(0,FL),(.12,FL),(.24,ground(0,-15,24,48,170,60)),(.36,ground(0,-15,15,14,150,8)),(.4,ground(0,-15,14.4,13,146,0)),(.58,ground(0,-15,14.4,13,140,0)),(.68,ground(0,6,24,6,70,18)),(.8,ground(0,18,15.5,21,8,-6)),(.85,IL),(1.42,IL)],
    rfoot=[(0,FR),(.18,FR),(.34,ground(0,13,13,58,182,82)),(.5,ground(0,13,12.5,52,160,68)),(.66,ground(0,12,14,44,118,34)),(.82,ground(0,11,14.6,40,82,12)),(.93,ground(0,-4,25,10,20,26)),(1.05,ground(0,-13,14,-14,-30,2)),(1.1,IR),(1.42,IR)],
    lknee=[(0,0),(.1,.6),(.22,2.6),(.34,1.6),(.44,.3),(.6,0),(1.42,0)],
    lhandSpace='world',rhandSpace='world',lelbow=(.95,.1,-.45),relbow=(-.9,-.2,-.6),
    lhand=[(0,ML),(.1,palm(-27,6,-42,(.1,0,-1),(0,1,0))),(.28,palm(-27,6,-42,(.1,0,-1),(0,1,0))),(.42,palm(-25,8,-38,(.1,-.1,-1),(0,1,0))),(.56,palm(2,40,-28,(.9,-.2,-.3),(.1,.9,-.3))),(.72,palm(35,58,8,(.8,-.5,.4),(.4,.85,.1))),(.92,palm(31,74,22,(.35,-.6,.7),(.85,.45,0))),(1.12,palm(29,98,22,(.2,-.7,.7),(.9,.3,.1))),(1.42,HL)],
    rhand=[(0,MR),(.14,fist(44,8,-34,-212,0,90)),(.28,fist(43,11,-30,-217,-.5,86)),(.42,fist(37,27,-8,-235,-5,72)),(.58,fist(35,47,20,-280,-8,52)),(.74,fist(15,62,40,-342,-11,36)),(.92,fist(-12,80,38,-395,-15,26)),(1.12,fist(-24,100,34,-415,-18,22)),(1.42,fist(-23,108,34,-422,-19,22))])
# Morte: o golpe entra, ela ainda segura um passo, os joelhos cedem, um instante de silêncio e o corpo vai para a frente.
D3=-40
clip('death',2.7,push=(.4,.3),travel=slide(-.4,.3),fall=True,hold=True,
    hips=[(0,0,95.5,0),(.06,-1,93,-10),(.18,-2,89,-32),(.36,-1,85,-44),(.52,0,83,-42),(.7,0,60,-38),(.8,0,47.5,-36),(.88,0,50,-36),(1.0,0,47.5,-37),(1.35,1,47,-38),(1.52,1,48,-33),(1.72,2,38,-12),(1.88,2,15.5,3),(1.97,2,18,5),(2.08,2,14.5,7),(2.7,2,14,7)],
    turn=[(0,rest0['hips']),(.06,E(-10,-8,-3)),(.18,E(-18,-7,-4)),(.4,E(-8,8,2)),(.7,E(-2,3,2)),(.85,E(0,-3,0)),(1.35,E(3,2,2)),(1.52,E(4,12,2)),(1.72,E(6,52,1)),(1.88,E(8,89,0)),(1.97,E(8,85,0)),(2.08,E(8,90,0)),(2.7,E(8,90,0))],
    torso=[(0,0,0,0),(.06,-22,-14,-4),(.16,-28,-20,-6),(.36,-6,20,3),(.55,2,24,3),(.8,2,8,0),(.9,0,24,0),(1.05,0,17,0),(1.35,3,22,2),(1.6,4,14,0),(1.8,0,-8,0),(1.9,0,-13,0),(1.99,0,2,0),(2.1,-3,-6,-2),(2.7,-3,-5,-2)],
    head=[(0,0,4,0),(.07,8,12,2),(.16,18,-26,8),(.36,0,8,0),(.6,0,-6,0),(.82,0,-16,0),(.93,2,20,0),(1.1,2,8,0),(1.38,4,26,3),(1.65,-6,-4,0),(1.88,-30,-14,0),(1.97,-34,8,0),(2.15,-58,-4,-4),(2.7,-60,-3,-4)],
    lfoot=steps(IL,(.2,.38,shift(IL,D3+4),7,6,-14),(.54,.74,ground(0,12,11,-80,-5,72),10,30,4))+[(1.5,ground(0,12,11,-80,-5,72)),(1.88,ground(0,13,9.5,-79,-6,66)),(2.7,ground(0,13,9.5,-79,-6,66))],
    rfoot=steps(IR,(.04,.2,shift(IR,D3-7,-2),12,10,-4),(.58,.78,ground(0,-12,11,-82,-10,72),9,20,4))+[(1.5,ground(0,-12,11,-82,-10,72)),(1.88,ground(0,-12,9.5,-81,8,66)),(2.7,ground(0,-12,9.5,-81,8,66))],
    lhandSpace='world',rhandSpace='world',lelbow=(.85,-.3,-.5),relbow=(-.85,-.4,-.5),
    lhand=[(0,HL),(.07,palm(38,116,2,(.75,.3,.55),(.1,.7,-.7))),(.18,palm(41,124,-18,(.7,.6,.35),(.1,.4,-.9))),(.4,palm(16,100,-14,(-.8,.2,.3),(.4,.3,.85))),(.62,palm(15,82,-8,(-.8,.1,.35),(.4,.35,.85))),(.82,palm(17,56,-6,(-.75,-.1,.4),(.4,.4,.8))),(1.1,palm(27,42,-20,(.1,-.95,.2),(.95,.1,.1))),(1.45,palm(28,38,-20,(.1,-.98,.1),(.95,.1,.1))),(1.7,palm(33,26,26,(.4,-.3,.85),(.2,.95,.2))),(1.86,palm(33,5.5,46,(.3,0,.95),(0,1,0))),(2.05,palm(33,5,50,(.25,0,.97),(0,1,0))),(2.7,palm(33,5,50,(.25,0,.97),(0,1,0)))],
    rhand=[(0,fist(-25,105,30,-66,-18,20)),(.07,fist(-37,108,6,-96,-10,25)),(.18,fist(-42,106,-26,-120,-9,30)),(.4,fist(-34,92,-14,-86,-17,24)),(.62,fist(-36,66,-6,-70,-15,30)),(.8,fist(-37,40,-8,-58,-10,44)),(.92,fist(-38,32,-8,-54,-9,56)),(1.1,fist(-38,33,-8,-53,-10,56)),(1.45,fist(-38,32,-6,-51,-9.5,60)),(1.7,fist(-42,22,24,-42,-6,72)),(1.86,fist(-45,6,42,-36,-.6,88)),(1.95,fist(-45,8,44,-36,.6,90)),(2.08,fist(-46,5,45,-35,0,90)),(2.7,fist(-46,5,45,-35,0,90))])

# ------------------------------------------------------------------ queda alta (laço) e pouso forte
# Queda: peito para baixo, braços abertos freando, pernas em tesoura; tudo oscila pouco e fora de fase.
def onda(t,f=0):return math.sin(2*math.pi*(t/1.2+f))
_t=[round(1.2*i/8,3) for i in range(9)]
clip('queda',1.2,fall=True,travel=lambda t:(0,0),
    hips=[(t,0,95+1.2*onda(t),0) for t in _t],turn=[(t,E(4*onda(t,.1),20+2.5*onda(t,.3),2.5*onda(t))) for t in _t],
    torso=[(t,-3*onda(t,.2),4+3*onda(t,.45),2.5*onda(t,.3)) for t in _t],head=[(t,2*onda(t,.4),6+2*onda(t,.5),0) for t in _t],
    lfootSpace='hips',rfootSpace='hips',lhandSpace='hips',rhandSpace='hips',
    lfoot=[(t,(V((.13,-.60+.03*onda(t,.15),.22+.03*onda(t,.4))),X(26+5*onda(t,.2)))) for t in _t],
    rfoot=[(t,(V((-.12,-.70+.03*onda(t,.6),-.22+.04*onda(t,.75))),X(52+5*onda(t,.7)))) for t in _t],
    lhand=[(t,palm(52,36+4*onda(t,.05),10+3*onda(t,.3),(.85,.45,.25),(-.2,.75,-.6))) for t in _t],
    rhand=[(t,palmR(-50,40+4*onda(t,.55),4+3*onda(t,.8),(-.85,.5,.1),(.2,.75,-.6))) for t in _t])
# Pouso forte: os pés chegam primeiro, o corpo inteiro cede, a mão esquerda apara no chão, um tempo parada, e só então cresce.
clip('pousoForte',.95,home=.6,travel=lambda t:(0,0),
    hips=[(0,0,86,0),(.05,0,66,1),(.12,0,45,-2),(.19,-1,40,-4),(.32,-1,42,-4),(.5,-.5,62,-1),(.7,0,88,0),(.95,*HIPS)],
    turn=[(0,E(0,6,0)),(.12,E(-14,22,-2)),(.2,E(-18,27,-2)),(.34,E(-18,24,-2)),(.55,E(-8,14,0)),(.95,rest0['hips'])],
    torso=[(0,0,-4,0),(.07,-3,8,0),(.17,-9,24,-3),(.28,-9,21,-3),(.42,-6,20,-1),(.62,-2,7,0),(.95,0,0,0)],
    head=[(0,0,8,0),(.08,0,2,0),(.2,8,14,0),(.36,12,-24,0),(.56,6,-14,0),(.95,0,0,0)],
    lfoot=[(0,ground(0,15,14.4,16,16,0)),(.6,ground(0,15,14.4,16,16,0)),(.68,ground(0,14,18,10,16,10)),(.76,IL),(.95,IL)],
    rfoot=[(0,ground(0,-15,17,-14,-24,18)),(.05,ground(0,-15,17,-15,-24,22)),(.16,ground(0,-15,20,-20,-22,42)),(.36,ground(0,-15,20,-20,-22,42)),(.55,ground(0,-14,16,-14,-22,14)),(.66,IR),(.95,IR)],
    lhandSpace='world',rhandSpace='world',lelbow=(.95,.1,-.3),relbow=(-.9,.25,-.5),
    lhand=[(0,palm(46,128,10,(.8,.5,.3),(-.3,.8,-.4))),(.08,palm(42,92,24,(.6,-.3,.7),(.2,.85,.4))),(.17,palm(22,10,36,(-.15,-.35,.93),(0,.95,.3))),(.34,palm(22,8,36,(-.15,-.2,.95),(0,.98,.2))),(.48,palm(27,34,34,(.2,-.5,.8),(.5,.8,.3))),(.68,palm(29,84,24,(.1,-.85,.5),(.95,.2,.1))),(.95,HL)],
    rhand=[(0,palmR(-46,130,4,(-.8,.5,.2),(.3,.8,-.4))),(.09,palmR(-50,96,-14,(-.75,.1,-.5),(-.2,.95,.1))),(.2,palmR(-52,74,-30,(-.6,.25,-.75),(-.3,.9,.2))),(.36,palmR(-49,72,-28,(-.6,.05,-.75),(-.4,.85,.2))),(.6,palmR(-33,86,-6,(-.3,-.8,.3),(-.9,.3,.1))),(.95,HR)])

def mirrored(q,pos):
    out={}
    for h,r in q.items():
        k='right'+h[4:] if h.startswith('left') else 'left'+h[5:] if h.startswith('right') else h
        out[k]=Quaternion((r.w,r.x,-r.y,-r.z))
    return out,V((-pos.x,pos.y,pos.z))
def bake(name,t):
    c=clips[name]
    return carry3(*(mirrored(*solve(c['mirror'],t)) if 'mirror' in c else solve(name,t)))
def sem_estalo(poses,limite=26,s=2.6):
    """Quando o cotovelo troca de lado em um quadro só, espalha a troca pelos vizinhos (braço e antebraço juntos)."""
    n=len(poses)
    for lado in('left','right'):
        ossos=[lado+'UpperArm',lado+'LowerArm'];a={h:np.array([list(q[h]) for q,_ in poses]) for h in ossos if h in poses[0][0]}
        if not a:continue
        vel=np.zeros(n-1)
        for v in a.values():
            for k in range(1,n):
                if v[k-1]@v[k]<0:v[k]*=-1
            vel=np.maximum(vel,np.degrees(2*np.arccos(np.clip(np.sum(v[1:]*v[:-1],axis=1),-1,1))))
        i=np.arange(n);w=np.zeros(n)
        for k in np.where(vel>limite)[0]:w=np.maximum(w,np.clip(1.6-abs(i-k-.5)/7,0,1))
        for h,v in a.items():
            G=np.exp(-((i[:,None]-i[None])/s)**2/2);m=(G/G.sum(1,keepdims=True))@v;v=v*(1-w[:,None])+m*w[:,None];v/=np.linalg.norm(v,axis=1)[:,None]
            for k in range(n):poses[k][0][h]=Quaternion(v[k])
    return poses
def export():
    prepare()
    j=dict(asset=dict(version='2.0',generator='Mirante / Gestos · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,c in clips.items():
        times=np.linspace(0,c['dur'],1+round(60*c['dur'])).astype('f')
        poses=sem_estalo([bake(name,float(t)) for t in times])
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times[:,None])
        worst=(1,)
        for i,h in enumerate(names):
            qs=np.array([list(q.get(h,X(0))) for q,r in poses])[:,[1,2,3,0]]
            for k in range(1,len(qs)):
                if qs[k-1]@qs[k]<0:qs[k]*=-1
            dots=np.sum(qs[1:]*qs[:-1],axis=1);worst=min(worst,(round(float(dots.min()),3),h,round(float(times[dots.argmin()]),2)))
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path='rotation')))
            anim['samplers'].append(dict(input=time,output=acc(j,d,qs,'VEC4'),interpolation='LINEAR'))
        anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=0,path='translation')))
        anim['samplers'].append(dict(input=time,output=acc(j,d,[list(p) for q,p in poses],'VEC3'),interpolation='LINEAR'))
        print(name,c['dur'],'perna',strain.get(name),'mais baixo',low.get(name),'ponta',blade.get(name),'giro',worst)
    save(OUT/'anims/gestos.glb',j,d)
if __name__=='__main__':export()
