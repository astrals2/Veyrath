"""Esgrima da Iara: guarda, golpes, especiais, saque e bainha. Gera anims/espada.glb e os tempos dos golpes em weapon.json
(o resto do arquivo, inclusive dano, efeitos e cores, fica como está). `python esgrima.py [tomada,tomada]` refaz só algumas.
`python esgrima.py --soma tomada,tomada` põe só essas no espada.glb publicado (novas ou no lugar das antigas); as outras ficam iguais.

Cada corte é um PLANO: a lâmina gira em torno de um eixo fixo com o fio sempre à frente; a mão anda num arco do mesmo plano.
A ordem é pés, quadris, tronco, mãos, lâmina, com atrasos pequenos. Cartas em cm e graus; `corpo.py` resolve os braços.
Punho relativo à pelve, sem girar com ela. Pés: posição da ponta (bola do pé) em relação ao lugar onde o golpe termina."""
import os,pickle,tempfile,time
from corpo import *
def E(yaw=0,pitch=0,roll=0):return Y(yaw)@X(pitch)@Z(roll)
def ease(u,k='s'):
    u=np.clip(u,0,1)
    if k=='s':return u*u*u*(u*(u*6-15)+10)          # parte e chega parado
    if k=='o':return 1-(1-u)**3*(1+.0*u)             # sai rápido, assenta
    if k=='i':return u**2.2*(1+1.2*(1-u)*u)
    if k=='c':return u**2.3/(u**2.3+(1-u)**1.7+1e-12) # chicotada: acelera, freia seco no fim
    if k=='l':return u
def norm(v):v=np.array(v,float);return v/np.linalg.norm(v)
def swordq(az,el,roll):return Y(az)@X(-el)@Z(90+roll)
class Plano:
    """Plano de corte: `c` = para onde a lâmina aponta no contato, `m` = para onde ela anda ali."""
    def __init__(s,c,m,centro=(0,20,6),raio=36):
        s.c=norm(c);m=np.array(m,float);s.m=norm(m-s.c*(m@s.c));s.n=np.cross(s.c,s.m);s.P=np.array(centro,float);s.R=raio
        s.S0=frame(V(-s.m),V(np.cross(s.c,-s.m)))
    def S(s,phi):return Quaternion(V(s.n),radians(phi))@s.S0
    def g(s,th):
        a=radians(th);R=s.R if np.isscalar(s.R) else float(np.interp(th,(-80,0,70),s.R));return s.P+R*(cos(a)*s.c+sin(a)*s.m)
CH=dict(hips=['x','y','z'],giro=['hy','hp','hr'],peito=['cy','cp','cr'],olhar=['ly','lp'])
REST=float(off['hips'].y*100)
BALL=V((0,off['leftToes'].y,off['leftToes'].z)) if 'leftToes' in off else V((0,-.0661,.1104))
SOLA=.078  # altura da bola do pé
class Tomada:
    def __init__(s,nome,dur,de=None,ate='guarda',avanco=None,laco=False):
        """de=(tomada, instante) de onde a pose parte; avanco=(início, metros, duração), igual ao `lunge` do jogo."""
        s.nome,s.dur,s.de,s.ate,s.avanco,s.laco=nome,dur,de,ate,avanco,laco
        s.mov=[];s.pes=dict(right=[],left=[]);s.ar=[];s.pesos=[];s.trilhos=[]
    def m(s,a,b,k='s',**alvos):
        """Move os canais dados de `a` a `b` segundos até os valores: hips, giro, peito, olhar, punho, espada, cabo, livre, ombros."""
        s.mov.append((a,b,k,alvos));return s
    def pe(s,lado,a,b,x,z,yaw,alto=7,ponta=26,voa=False):s.pes[lado].append((a,b,x,z,yaw,alto,ponta,voa));return s  # voa: vai junto com o corpo (avanço maior que a passada)
    def corte(s,P,ante,golpe,phi,theta,quadril,tronco,pelve,k='c',punho=.012,deriva=6,entra=0,via=0,solta=.04):
        """ante=fim da antecipação; golpe=(começa, termina); phi/theta/quadril/tronco=(armado, fim); pelve=(armada, no contato, fim) em cm."""
        t0,t1=golpe
        def esp(t):
            e=ease((t-t0)/(t1-t0),k)
            f=phi[0]+(phi[1]-phi[0])*e+deriva*ease((t-t1+.012)/.13,'o')*(1 if phi[1]>phi[0] else -1)
            return P.S(f)
        def mao(t):
            e=ease((t-t0+punho)/(t1-t0+.004),k if k!='c' else 's');return P.g(theta[0]+(theta[1]-theta[0])*e+deriva*.4*ease((t-t1)/.13,'o')*(1 if theta[1]>theta[0] else -1))
        s.m(entra,ante,'s',espada=esp);s.m(entra,ante-.004,'s',punho=mao)
        s.m(entra,ante-.012,'s',giro=(quadril[0],quadril[2] if len(quadril)>2 else 4,0));s.m(entra+.006,ante,'s',peito=tronco[0]);s.m(entra,ante,'s',hips=pelve[0])
        s.m(t0-.045,t1-.012,'s',giro=(quadril[1],6,0));s.m(t0-.028,t1+.004,'s',peito=tronco[1])
        s.m(t0-.03,t0+(t1-t0)*.6,'s',hips=pelve[1])
        if len(pelve)>2:s.m(t0+(t1-t0)*.6,t1+.12,'o',hips=pelve[2])
        s.pesos.append((t0-.01,t1+.008))
        return s
    def volta(s,a,b=None,pes=None):
        """Recolhe para a guarda, sem parar no meio."""
        b=b or s.dur;s.mov.append((a,b,'s',{'GUARDA':1}))
        s.rec=(a,b,pes);return s
class Estado:pass
SOL={}  # tomada -> dict de arrays resolvidos
def viagem(T,t):
    if not T.avanco:return 0.
    a,d,D=T.avanco;u=min(1,max(0,(t-a)/D));return d*(1-(1-u)**2)
def pega(nome,t):
    if nome=='casual':return casual()
    s=SOL[nome];i=int(round(min(t*HZ,len(s['t'])-1)));o=Estado()
    for k in ('hips','giro','peito','olhar','punho','cabo','ombros'):setattr(o,k,np.array(s[k][i],float))
    o.espada=Quaternion(s['espada'][i]);o.livreP=V(s['livreP'][i]);o.livreQ=Quaternion(s['livreQ'][i])
    o.eR=s['eR'][i];o.eL=s['eL'][i];o.rho=float(s['rho'][i])
    o.pes={l:tuple(np.array(v[i],float)) for l,v in s['pes'].items()}  # bola (x,y,z cm) + giro + inclinação, relativos à raiz
    return o
def livre(x,y,z,dedos,dorso):return V((x,y,z))*.01,frame(V(dedos),V(dorso))
LIVRE=dict(solta=livre(30,2,10,(.25,-.95,.2),(.9,.3,-.15)))
def fim_de(T):
    if T.ate=='casual':return casual()
    return pega('guarda',0) if T.ate=='guarda' and 'guarda' in SOL else None
def monta(T):
    n=int(round(T.dur*HZ))+1;ts=np.arange(n)/HZ
    e=pega(*T.de) if T.de else T.inicio
    g=fim_de(T)
    D=viagem(T,1e9)*100
    A={k:np.zeros((n,len(getattr(e,k)) if np.ndim(getattr(e,k)) else 1)) for k in ('hips','giro','peito','olhar','punho','cabo','ombros')}
    esp=[];lp=[];lq=[];rigido=np.ones(n);solto=np.full(n,.045)
    for i,t in enumerate(ts):
        v={k:np.array(np.atleast_1d(getattr(e,k)),float) for k in A};S=e.espada.copy();LP=e.livreP.copy();LQ=e.livreQ.copy()
        for a,b,k,al in T.mov:  # o quadril vem antes: o trilho da bainha anda com ele
            w=float(ease((t-a)/max(1e-6,b-a),k))
            if w>0 and ('giro' in al or 'GUARDA' in al):
                x=g.giro if 'GUARDA' in al else al['giro'];v['giro']=v['giro']+(np.array(x,float)-v['giro'])*w
        hq=E(*v['giro'])
        val=lambda x:(x(t,hq) if x.__code__.co_argcount>1 else x(t)) if callable(x) else x
        for a,b,k,al in T.mov:
            w=float(ease((t-a)/max(1e-6,b-a),k))
            if w<=0:continue
            if 'GUARDA' in al:al=dict(hips=g.hips,giro=g.giro,peito=g.peito,olhar=g.olhar,punho=g.punho,cabo=g.cabo,ombros=g.ombros,espada=g.espada,livre=(g.livreP,g.livreQ))
            for c,x in al.items():
                if c=='giro':continue
                if c=='espada':
                    q=val(x)
                    q=q.copy()
                    if S.dot(q)<0:q.negate()
                    S=S.slerp(q,w)
                elif c=='livre':
                    p,q=val(x);q=q.copy()
                    if LQ.dot(q)<0:q.negate()
                    LP=LP.lerp(p,w);LQ=LQ.slerp(q,w)
                elif c=='trilho':rigido[i]=max(rigido[i],1+w*60);solto[i]=.045*(1-w)+.0004*w
                else:v[c]=v[c]+(np.atleast_1d(np.array(val(x),float))-v[c])*w
        for c in A:A[c][i]=v[c]
        esp.append(S);lp.append(LP);lq.append(LQ)
    # pés: cravados no chão entre passos; o avanço do jogo é descontado
    trav=np.array([viagem(T,t)*100 for t in ts]);P={}
    passos={l:list(v) for l,v in T.pes.items()}
    if getattr(T,'rec',None) and g is not None and T.rec[2]!='fica':
        a,b,modo=T.rec
        for l in (modo or ('left','right')):
            q=g.pes[l];i=('left','right').index(l) if modo is None else list(modo).index(l)
            meio=(b-a)/2;passos[l].append((a+i*meio*.9,a+i*meio*.9+meio*1.05,q[0],q[2],q[3],4,14,False))
    for l in ('right','left'):
        p0=np.array(e.pes[l],float);out=np.zeros((n,5))
        for i,t in enumerate(ts):
            at=p0.copy()
            for a,b,x,z,yaw,alto,ponta,voa in sorted(passos[l]):
                if t<=a:break
                u=min(1,(t-a)/(b-a));w=float(ease(u,'s'))*.7+u*.3
                to=np.array([x,SOLA*100,z+(0 if T.avanco and b<=T.avanco[0] else D),yaw,0.]);h=sin(pi*min(1,u))**.8 if u<1 else 0
                if voa:
                    va,vb=viagem(T,a)*100,viagem(T,b)*100;de=at.copy();de[2]-=va;pr=to.copy();pr[2]-=vb;at=de+(pr-de)*w;at[2]+=min(trav[i],vb)
                else:at=at+(to-at)*w
                at[1]=SOLA*100+alto*h
                at[4]=ponta*sin(pi*min(1,u/.62)) if u<.62 else -10*sin(pi*(u-.62)/.38)
            out[i]=at;out[i,2]-=trav[i]
        P[l]=out
    # no ar: pernas em relação à raiz do personagem
    for (a,b,sobe,desce,pose) in T.ar:
        for i,t in enumerate(ts):
            w=float(ease((t-a)/sobe)*ease((b-t)/desce))
            for l in ('right','left'):
                if l in pose:P[l][i]=P[l][i]*(1-w)+np.array(pose[l],float)*w
    cl=A['ombros']
    # pernas
    pernas=[];qs=[];esforco=0;raiz=np.zeros((n,3))
    for i in range(n):
        hq=E(*A['giro'][i]);root=V((A['hips'][i][0],A['hips'][i][1],A['hips'][i][2]))*.01;q={h:X(0) for h in names};q['hips']=hq;alvo={}
        # calcanhar levanta até a perna alcançar; se ainda faltar, a pelve desce
        for l in ('right','left'):
            b=P[l][i];j=root+hq@off[l+'UpperLeg'];pit=b[4]
            def tornozelo(pit):return V(b[:3])*.01-(Y(b[3])@X(pit))@BALL
            no_chao=b[1]<SOLA*100+.8
            while (tornozelo(pit)-j).length>.812 and pit<52 and no_chao:pit+=1
            P[l][i][4]=pit;alvo[l]=(tornozelo(pit),Y(b[3])@X(pit))
        for l in ('right','left'):
            t_=alvo[l][0];j=root+hq@off[l+'UpperLeg'];d=t_-j
            if d.length>.815:root.y=min(root.y,t_.y+sqrt(max(.01,.815**2-d.x**2-d.z**2))-(j.y-root.y))
        raiz[i]=root
    queda=(A['hips'][:,1]*.01-raiz[:,1]).max();T.queda=(float(round(queda*100,1)),round(float(ts[(A['hips'][:,1]*.01-raiz[:,1]).argmax()]),2))
    if n>9:  # suaviza a correção de altura
        c=raiz[:,1]-A['hips'][:,1]*.01;k=np.hanning(13);k/=k.sum();cs=np.convolve(np.pad(c,6,'edge'),k,'valid');raiz[:,1]=A['hips'][:,1]*.01+np.minimum(c,cs)
    for i in range(n):
        hq=E(*A['giro'][i]);root=V(raiz[i]);q={h:X(0) for h in names};q['hips']=hq
        for l,sg in (('left',1),('right',-1)):
            b=P[l][i];fq=Y(b[3])@X(b[4]);t_=V(b[:3])*.01-fq@BALL
            joelho=Y(b[3])@V((sg*.12,0,1))+hq@V((sg*.25,0,.8))
            esforco=max(esforco,ik(q,root,l,leg,t_,joelho,fq))
        p,_=fk(q,root);pernas.append([list(p[k]) for k in ('rightUpperLeg','rightLowerLeg','rightFoot','leftUpperLeg','leftLowerLeg','leftFoot')]);qs.append({k:v.copy() for k,v in q.items() if 'Leg' in k or 'Foot' in k or 'Toes' in k})
    corta=np.zeros(n)
    for a,b in T.pesos:corta=np.maximum(corta,((ts>=a)&(ts<=b))*1.)
    k=np.hanning(5);corta=np.convolve(np.pad(corta,2,'edge'),k/k.sum(),'valid')
    A['punhoAbs']=raiz+A['punho']*.01
    L=np.array([list(p) for p in lp])
    c=dict(root=raiz,hips=[list(E(*v)) for v in A['giro']],chest=np.radians(A['peito']),S=[list(q) for q in esp],grip=A['punhoAbs'],hilt=A['cabo'][:,0],
        lq=[list(q) for q in lq],lpos=raiz+L,cl=np.radians(cl),corta=corta,rigido=rigido,solto=solto,legs=pernas,fora=np.ones(n)*getattr(T,'fora',1.),
        refR=np.tile([-.55,-.75,-.35],(n,1)),refL=np.tile([.55,-.75,-.35],(n,1)),rho=np.zeros(n))
    return ts,{k:J.asarray(np.array(v,float)) for k,v in c.items()},P,qs,A,(lp,lq),e,g,esforco
idle=readclip(0)
# ---------------------------------------------------------------- pose sem espada (começo do saque, fim da bainha) e trilho
_cas=[]
def casual():
    if _cas:return _cas[0]
    q,root=idle('Idle_Loop',0);p,w=fk(q,root);o=Estado()
    def ang(r):e_=r.to_euler('YXZ');return np.degrees([e_.y,e_.x,e_.z])
    o.hips=np.array(root)*100;o.giro=ang(q['hips']);o.peito=ang(w['upperChest']);o.olhar=ang(w['head'])[:2]
    H=w['rightHand'];S=H@Quaternion(HI['right']).inverted();o.espada=S
    o.punho=np.array(p['rightHand']+H@V(HOLD['offset'])-root)*100;o.cabo=np.array([0.]);o.livreP=p['leftHand']-root;o.livreQ=w['leftHand']
    o.ombros=np.zeros(4);o.rho=0.;o.pes={}
    for l in ('right','left'):
        r=w[l+'Foot'];e_=ang(r);b=p[l+'Foot']+r@BALL;o.pes[l]=(b.x*100,SOLA*100,b.z*100,e_[0],0)
    for k,l in (('eR','right'),('eL','left')):
        a=p[l+'UpperArm'];u=(p[l+'Hand']-a).normalized();d=p[l+'LowerArm']-a;d-=u*d.dot(u);setattr(o,k,np.array(d.normalized()))
    _cas.append(o);return o
SH=W['sheath']
def no_trilho(u,biki=0):
    """Empunhadura (relativa à pelve, no quadril) com a lâmina `u` fora da bainha (0 a 1), pelo arco do dorso."""
    di=V(SH['direction']).normalized();b_=frame(di,-V(SH['up']));th=(PT['tipSheathed']-PT['mouth'])*u/5.925;r=5.925;gap=PT['mouth']-PT['grip']
    vec=V((-gap*cos(th)-r*sin(th),r*(1-cos(th))+gap*sin(th),0));sw=b_@Z(-degrees(th));bl=sw@V((1,0,0));ed=sw@V((0,-1,0))
    return V(SH['position'])+b_@vec,frame(-ed,-bl.cross(ed))
def trilho(u):
    """Alvos de espada e punho presos à bainha; u = função do tempo."""
    return dict(espada=lambda t,h:h@no_trilho(u(t))[1],punho=lambda t,h:np.array(h@no_trilho(u(t))[0])*100)
def na_boca(t,h):
    """Mão esquerda na boca da bainha."""
    a=V(SH['direction']).normalized();anc=V(SH['position'])+a*(PT['sayaHold']-PT['mouth'])+V((.047,.009,.026));f=V((-.29,-1,.17));palm=frame(f-a*a.dot(f),a.cross(f))
    return h@(anc-palm@V((.068,-.005,.003))),h@palm
def liso(v,s,polos=None):
    r=int(3*s);k=np.exp(-.5*(np.arange(-r,r+1)/s)**2);k/=k.sum();p=np.pad(v,((r,r),(0,0)),'edge')
    return np.stack([np.convolve(p[:,i],k,'valid') for i in range(v.shape[1])],1)
def resolve(T):
    t0=time.time();ts,c,P,qs,A,(lp,lq),e,g,esf=monta(T);n=len(ts)
    sr,sl,rho=seed(c,n)
    x=np.zeros((n,NV));x[:,7:11]=np.array(c['cl']);x[:,11]=sr;x[:,12]=sl
    c['rho']=J.asarray(rho);cp,m=pad(c,n)
    b=corpos(cp,J.asarray(np.concatenate([x,np.repeat(x[-1:],m-n,0)])))
    refs={}
    for k,W_ in (('R','wr'),('L','lw')):
        o=np.array(b[k]['o'])[:n];w=np.array(b[W_])[:n];el=np.array(b[k]['elbow'])[:n];u=(w-o)/np.linalg.norm(w-o,axis=1)[:,None]
        d=el-o;d-=u*(d*u).sum(1)[:,None];d/=np.linalg.norm(d,axis=1)[:,None]
        refs[k]=d
    ini=getattr(e,'eR',None) is not None
    
    def ponta(v,a,b_,s=7):
        w=np.exp(-(np.arange(n)/s)**2)[:,None];v=liso(v,4)
        if a is not None:v=v*(1-w)+a*w
        if b_ is not None:v=v*(1-w[::-1])+b_*w[::-1]
        return v
    gg=g
    c['refR']=J.asarray(ponta(refs['R'],e.eR if ini else None,gg.eR if gg else None));c['refL']=J.asarray(ponta(refs['L'],e.eL if ini else None,gg.eL if gg else None))
    r=rho[:,None]
    if ini:r=r+0
    rg=None
    if gg:rg=gg.rho+2*np.pi*np.round((r[-1,0]-gg.rho)/(2*np.pi))
    c['rho']=J.asarray(ponta(r,e.rho if ini else None,rg)[:,0])
    x[:,11:]=0
    f0=np.r_[np.zeros(7),np.radians(e.ombros),np.zeros(5)] if ini else None
    f1=np.r_[np.zeros(7),np.radians(gg.ombros),np.zeros(5)] if gg else None
    x=solve(c,x,f0,f1,verbose=T.nome)
    cp,m=pad(c,n);b=jax.tree_util.tree_map(np.array,corpos(cp,J.asarray(np.concatenate([x,np.repeat(x[-1:],m-n,0)]))))
    # estado final (totais), para a próxima tomada partir daqui
    S=dict(t=ts,hips=np.array(c['root'])*100,giro=A['giro'],peito=np.degrees(np.array(c['chest'])+x[:,4:7]),olhar=A['olhar'],punho=(b['grip'][:n]-np.array(c['root']))*100,cabo=A['cabo'],
        ombros=np.degrees(x[:,7:11]),espada=b['S'][:n],livreP=[list(v) for v in lp],livreQ=[list(v) for v in lq],rho=np.array(c['rho'])+x[:,13],pes=P,corta=np.array(c['corta']))
    for k,W_ in (('R','wr'),('L','lw')):
        o=b[k]['o'][:n];w=b[W_][:n];el=b[k]['elbow'][:n];u=(w-o)/np.linalg.norm(w-o,axis=1)[:,None];d=el-o;d=d-u*(d*u).sum(1)[:,None];S['e'+k]=d/np.linalg.norm(d,axis=1)[:,None]
    # ossos
    q=[]
    # mão esquerda solta: a torção pedida pela pose é cortada em ±65° e alisada (a mão gira com o braço, não sozinha)
    solta=liso(1.-np.clip(A['cabo'],0,1),4)[:,0];solta=np.minimum(1,solta*1.6);tl=np.degrees(np.asarray(b['L']['tw'][:n],float))
    tl2=tl+(liso(np.clip(tl,-65,65)[:,None],8)[:,0]-tl)*solta
    for i in range(n):
        h=E(*A['giro'][i]);d={**qs[i],'hips':h};Qn=lambda a:Quaternion(a).normalized()
        for j,k in enumerate(('spine','chest','upperChest')):d[k]=Qn(b['spine'][j][i])
        w=Qn(b['w'][i]);ly,lp_=A['olhar'][i];alvo=Y(ly)@X(lp_)
        if w.dot(alvo)<0:alvo.negate()
        rel=w.inverted()@alvo;nk=X(0).slerp(rel if rel.w>0 else -rel,.45);d['neck']=nk;d['head']=nk.inverted()@rel
        for l,k in (('right','R'),('left','L')):
            a=b[k];up=Qn(a['up'][i]);tt=degrees(float(a['tw'][i])) if l=='right' else tl2[i];l0=Qn(a['lo'][i]);lo=l0@X(tt*.55);hd=Qn((b['hand'] if l=='right' else b['lh'])[i])
            if l=='left':hd=l0@X(tt-tl[i])@l0.inverted()@hd
            d[l+'Shoulder']=Qn(a['clav'][i]);d[l+'UpperArm']=Qn(a['cw'][i]).inverted()@up;d[l+'LowerArm']=up.inverted()@lo;d[l+'Hand']=lo.inverted()@hd
        q.append({k:tuple(v) for k,v in d.items()})
    S['q']=q;S['dbg']=dict(b=b,legs=np.array(c['legs']),x=x,root=np.array(c['root']))
    dg=np.degrees;R,Lf=b['R'],b['L'];k2=A['cabo'][:,0]>.95
    def pior(v,mk=None):
        v=np.abs(v[:n]);v=v if mk is None else np.where(mk,v,0);i=int(v.argmax());return f'{v[i]:.0f}@{ts[i]:.2f}'
    cut=S['corta']>.9
    print(f"D torção {pior(dg(R['tw']))} desvio {pior(dg(R['dev']))} flexão {pior(dg(R['flex']))} | E {pior(dg(Lf['tw']),k2)} {pior(dg(Lf['dev']),k2)} {pior(dg(Lf['flex']),k2)} | braço {R['far'][:n].max():.2f} {Lf['far'][:n].max():.2f} | punho solto {np.linalg.norm(x[:,:3],axis=1).max()*100:.1f} cm ponta {dg(np.abs(x[:,14:])).max():.0f} fio {dg(np.abs(x[:,3])).max():.0f} (corte {dg(np.abs(x[cut,3])).max() if cut.any() else 0:.0f}) perna {esf*100:.1f} cm pelve cai {T.queda} | {time.time()-t0:.0f}s",flush=True)
    return S
# ================================================================== guarda
# Chudan: pé direito à frente, calcanhar de trás solto, mãos na altura do cinto, ponta para a garganta do inimigo.
def kissaki(az,el,roll=0):return swordq(az,el,roll)
T=Tomada('guarda',1.5,laco=True)  # ida; a volta é o espelho no tempo
i=Estado();i.hips=np.array([0,90.,1.]);i.giro=np.array([-14.,4,0]);i.peito=np.array([-20.,8,0]);i.olhar=np.array([2.,2.]);i.punho=np.array([-6.,9,27]);i.cabo=np.array([1.]);i.ombros=np.array([6.,0,6,0])
i.espada=kissaki(7,26);i.livreP,i.livreQ=LIVRE['solta'];i.pes=dict(right=(-10,7.8,30,-6,0),left=(13,7.8,-13,38,14))
T.inicio=i
GUARDA_=T
T.m(0,1.5,hips=(1.1,89.1,1.6),peito=(-19,9.4,.6),punho=(-6,8.2,27.4),espada=kissaki(6,24))
TOMADAS=dict(guarda=T)
def toma(nome,dur,**k):t=Tomada(nome,dur,**k);TOMADAS[nome]=t;return t
# ================================================================== combo
KESA=Plano((-.06,.16,1),(.72,-.69,0),(-4,13,6),(30,38,34))
t=toma('slash1',.68,de=('guarda',0),avanco=(.08,.95,.17))
t.corte(KESA,.105,(.128,.196),(-138,62),(-80,58),(-34,24,-3),((-46,-2,-9),(28,22,4)),((-3,91,-7),(1,82,4),(2,79,7)))
t.pe('right',.06,.175,-10,40,-4,9,20).pe('left',.12,.25,14,-24,42,5,30)
t.volta(.40)
# 2. Revés de uma mão: a esquerda larga o cabo e abre para trás enquanto a lâmina atravessa da esquerda para a direita.
GYAKU=Plano((.06,.16,1),(-.95,.31,0),(-6,15,5),(34,43,43))
t=toma('slash2',.66,de=('slash1',.31),avanco=(.07,.95,.17))
t.m(.03,.13,'s',cabo=0).m(.02,.10,'s',livre=livre(24,14,24,(-.2,-.3,.9),(.9,.3,.2))).m(.115,.23,'s',livre=livre(43,16,-16,(.75,-.45,-.45),(.4,.85,-.2)))
t.corte(GYAKU,.098,(.12,.188),(-112,44),(-72,60),(32,-20,6),((46,14,8),(-36,6,-4)),((3,79,-3),(-1,84,5),(-2,84,7)))
t.pe('left',.045,.165,11,38,4,10,30).pe('right',.13,.25,-15,-25,-42,5,30)
t.volta(.40)
# 3. Ascendente: a lâmina desce por trás da direita, o corpo agacha e explode para cima. A esquerda volta ao cabo no alto.
SUBIDA=Plano((-.10,.18,1),(.84,.54,0),(-9,20,5),(38,42,38))
t=toma('slash3',.84,de=('slash2',.3),avanco=(.10,.95,.18))
t.m(.03,.14,'s',livre=livre(30,14,24,(.1,-.1,1),(.8,.6,0))).m(.165,.27,'s',livre=livre(36,22,-10,(.7,-.3,-.6),(.5,.8,0))).m(.40,.62,'s',cabo=1)
t.corte(SUBIDA,.152,(.166,.238),(-124,8),(-70,44),(-36,26,6),((-50,22,-10),(34,-4,6)),((-4,74,-6),(1,88,4),(2,95,5)),deriva=16)
t.pe('right',.08,.21,-10,36,-4,9,30).pe('left',.085,.30,14,-24,42,12,40,True)
t.volta(.50)
# 4. Do ombro esquerdo para a direita baixa, com o peso caindo sobre o pé esquerdo.
QUEDA=Plano((.06,.12,1),(-.75,-.66,0),(2,15,6),(32,39,36))
t=toma('slash4',.90,de=('slash3',.365),avanco=(.17,1.1,.2))
t.m(.02,.13,'s',cabo=1)
t.corte(QUEDA,.2,(.245,.318),(-140,62),(-80,60),(36,-26,-2),((54,-6,9),(-38,26,-6)),((3,94,-7),(-1,80,4),(-3,74,8)),deriva=8)
t.pe('left',.13,.285,12,42,4,12,32).pe('right',.235,.37,-16,-26,-44,5,34)
t.volta(.58)
# 5. Salto curto, lâmina atrás da cabeça, e o corte vertical até quase o chão.
TALHO=Plano((-.01,.02,1),(0,-1,0),(-2,16,5),(40,42,40))
t=toma('slash5',1.08,de=('slash4',.44),avanco=(.12,1.7,.26))
t.corte(TALHO,.22,(.292,.372),(-132,36),(-100,46),(-10,2,-6),((-12,-12,0),(2,34,0)),((-1,100,-4),(0,80,4),(0,70,6)),deriva=5)
t.pe('right',.075,.345,-11,42,-4,18,34,True).pe('left',.09,.40,13,-30,40,16,46,True)
t.volta(.72)
# ================================================================== carregado e corte da esquiva
HASSO=lambda a,e=62:swordq(180+a,e,180)  # ao lado do ombro direito, lâmina para cima e para trás
VARRE=Plano((-.05,.10,1),(.95,-.22,0),(-3,14,7),(30,40,37))
def armada(t,a,b,fundo=0):
    """Waki: a espada escondida atrás do quadril direito, o corpo enrolado sobre a perna de trás."""
    return t.m(a,b,'s',espada=VARRE.S(-134),punho=(-26,8-fundo*.3,-2)).m(a,b-.05,'s',giro=(-42,4,0)).m(a+.02,b,'s',peito=(-62,14+fundo*.5,-6)).m(a,b,'s',hips=(-3,76-fundo,-8))
t=toma('charge',.42,de=('guarda',0),ate=None);armada(t,0,.34,3)
t.pe('left',.02,.22,14,-26,44,4,16)
t=toma('charged',1.14,de=('charge',.42),avanco=(.07,2.6,.27))
t.corte(VARRE,.10,(.272,.352),(-142,50),(-84,60),(-48,34,2),((-70,16,-8),(44,14,6)),((-3,74,-10),(1,82,2),(2,70,8)),deriva=9)
t.pe('right',.06,.295,-12,46,-2,16,30,True).pe('left',.065,.36,15,-32,46,20,46,True)
t.volta(.74)
t=toma('dashcut',.72,de=('charge',.42),avanco=(0,2.1,.24))
t.corte(VARRE,.065,(.106,.176),(-128,48),(-80,60),(-38,32,6),((-56,24,-6),(40,14,6)),((-3,76,-4),(1,78,4),(2,72,8)),deriva=8)
t.pe('right',.0,.15,-12,46,-2,10,24,True).pe('left',.0,.23,15,-32,46,12,46,True)
t.volta(.40)
# ================================================================== especiais
# Lâmina Azul: 1,2 s recolhendo, cada vez mais baixa; um arco inteiro que sobe e solta a onda.
ONDA=Plano((-.06,.16,1),(.90,.42,0),(-6,18,6),(36,43,39))
t=toma('azul',2.1,de=('guarda',0),avanco=(1.19,1.0,.2));armada(t,0,.26,0)
t.pe('left',.03,.24,16,-34,48,5,18).m(.26,1.14,'s',hips=(-4,68,-11),peito=(-72,24,-8),punho=(-28,3,-6),olhar=(4,-2))
t.corte(ONDA,1.20,(1.246,1.326),(-136,16),(-78,48),(-46,32,8),((-74,24,-10),(42,-6,7)),((-3,68,-8),(1,86,4),(3,93,7)),deriva=16,entra=1.12)
t.pe('right',1.15,1.295,-11,42,-4,13,30,True).pe('left',1.17,1.40,15,-30,44,12,42,True)
t.volta(1.74)
# Dança de Fogo: talho, revés, ascendente, queda e o salto que abre a nova. Sem piruetas: os pés trocam a cada corte.
t=toma('danca',2.3046,de=('guarda',0))
t.corte(KESA,.095,(.115,.183),(-138,62),(-80,58),(-34,24,-3),((-46,-2,-9),(28,22,4)),((-3,91,-7),(1,82,4),(2,79,7)))
t.pe('right',.05,.16,-12,34,-4,9,20).pe('left',.12,.24,14,-24,42,5,24)
t.m(.27,.37,'s',cabo=0).m(.26,.36,'s',livre=livre(24,14,24,(-.2,-.3,.9),(.9,.3,.2))).m(.48,.60,'s',livre=livre(43,16,-16,(.75,-.45,-.45),(.4,.85,-.2)))
t.corte(GYAKU,.445,(.488,.558),(-112,44),(-72,60),(36,-24,6),((50,14,8),(-40,6,-4)),((3,77,-3),(-1,84,5),(-2,84,7)),entra=.27)
t.pe('left',.38,.52,12,36,4,11,28).pe('right',.45,.60,-15,-24,-42,6,28)
t.m(.60,.70,'s',livre=livre(30,14,24,(.1,-.1,1),(.8,.6,0))).m(.77,.88,'s',livre=livre(36,22,-10,(.7,-.3,-.6),(.5,.8,0)))
t.corte(SUBIDA,.752,(.768,.84),(-124,8),(-70,44),(-36,26,6),((-50,22,-10),(34,-4,6)),((-4,74,-6),(1,88,4),(2,95,5)),deriva=16,entra=.60)
t.pe('right',.68,.80,-12,34,-4,10,28).pe('left',.76,.88,14,-24,42,6,28)
t.m(.92,1.04,'s',cabo=1)
t.corte(QUEDA,1.085,(1.137,1.207),(-140,62),(-80,60),(38,-28,-2),((56,-6,9),(-40,26,-6)),((3,96,-6),(-1,80,4),(-3,73,7)),deriva=8,entra=.92)
t.pe('left',1.02,1.17,12,36,4,13,30).pe('right',1.10,1.25,-16,-26,-44,6,30)
ERGUE=swordq(-40,40,20)
t.m(1.20,1.38,'s',espada=ERGUE,punho=(-14,20,18),peito=(-24,4,0))  # a ponta sobe pela frente
t.corte(TALHO,1.54,(1.612,1.69),(-132,36),(-100,46),(-10,2,-6),((-14,-16,0),(2,38,0)),((-1,104,-4),(0,80,3),(0,66,5)),deriva=5,entra=1.32)
t.pe('right',1.36,1.67,-12,38,-4,30,34).pe('left',1.39,1.72,13,-28,40,30,40)
t.ar.append((1.38,1.70,.12,.10,dict(right=(-10,40,18,0,10),left=(12,44,-24,20,50))))
t.volta(1.93)
# Investida Solar: seis metros rasantes e dois talhos em X.
t=toma('solar',1.3,de=('guarda',0),avanco=(.2,6,.26));armada(t,0,.17,3)
t.pe('left',.0,.15,14,-34,46,4,16)
t.corte(KESA,.40,(.428,.494),(-138,62),(-80,58),(-34,26,4),((-46,16,-9),(30,28,4)),((-3,74,0),(1,78,4),(2,74,7)),entra=.24)
t.pe('right',.20,.42,-12,42,-4,10,24,True).pe('left',.205,.455,15,-34,44,12,48,True)
t.corte(GYAKU,.562,(.584,.654),(-112,44),(-72,60),(32,-24,6),((46,16,8),(-40,12,-4)),((3,74,0),(-1,80,5),(-2,78,8)),entra=.505)
t.m(.50,.56,'s',cabo=0).m(.50,.57,'s',livre=livre(26,14,22,(-.2,-.3,.9),(.9,.3,.2))).m(.58,.70,'s',livre=livre(43,16,-16,(.75,-.45,-.45),(.4,.85,-.2)))
t.pe('left',.50,.625,12,36,4,9,26).pe('right',.55,.70,-15,-30,-42,6,28)
t.volta(.93)
# ================================================================== aéreo: a espada sobe acima da cabeça, segura na queda, e o talho encontra o chão
t=toma('air',1.1,de=('guarda',0))
t.m(0,.16,'s',espada=TALHO.S(-104),punho=(-7,52,14),peito=(-10,-12,0),olhar=(-2,16),hips=(0,98,0),giro=(-8,-2,0)).m(.16,.46,'l',peito=(-11,-15,0))
t.corte(TALHO,.525,(.535,.598),(-120,36),(-96,46),(-6,2,-2),((-8,-10,0),(2,38,0)),((0,96,0),(0,80,3),(0,64,5)),deriva=5,entra=.462)
no_ar=dict(right=(-10,50,16,0,14),left=(12,40,-22,14,52))
t.ar.append((-.02,.60,.12,.07,no_ar))
t.pe('right',.40,.575,-12,38,-6,4,10).pe('left',.40,.585,13,-28,40,4,30)
t.volta(.84)
# ================================================================== defesa
t=toma('block',.2,de=('guarda',0),ate=None)
t.m(0,.12,'o',espada=swordq(62,34,-62),punho=(-17,29,33),peito=(-6,4,2),giro=(-10,4,0),hips=(0,83,-3),olhar=(0,4)).m(.12,.2,'s',hips=(0,82,-4))
t=toma('deflect',.36,de=('block',.2),ate='guarda')
t.m(0,.05,'s',punho=(-14,26,28),peito=(8,8,3)).m(.045,.115,'s',espada=swordq(34,58,-78),punho=(-24,38,36),peito=(-26,2,-3),hips=(-1,86,2),giro=(-18,4,0))
t.pe('right',.03,.12,-12,36,-6,5,14)
t.volta(.17)
# ================================================================== golpe final
# Arremate: enrola baixo, atravessa o inimigo num talho só e fica na pose, de costas para ele. O dano chega depois, no silêncio (`hit`).
t=toma('arremate',1.86,de=('guarda',0),avanco=(.28,4.4,.18));armada(t,0,.25,4)
t.pe('left',.02,.20,15,-30,46,4,18)
t.corte(VARRE,.285,(.325,.40),(-140,60),(-84,66),(-46,40,2),((-72,20,-8),(50,16,8)),((-3,70,-10),(1,76,4),(3,62,11)),deriva=12,entra=.25)
t.pe('right',.275,.44,-13,52,-2,14,36,True).pe('left',.28,.50,16,-40,48,22,52,True)
t.m(.50,1.02,'s',hips=(3,60,12),olhar=(0,-4))
SECO=Plano((-.30,.02,1),(.62,-.78,0),(-16,12,8),(30,38,38))  # sacode a tinta da lâmina antes de voltar à guarda
t.m(1.02,1.20,'s',hips=(1,76,5),peito=(6,10,2),giro=(4,6,0))
t.m(1.00,1.17,'s',espada=lambda t:SECO.S(-62),punho=lambda t:SECO.g(-44)).m(1.18,1.27,'c',espada=lambda t:SECO.S(40),punho=lambda t:SECO.g(48),peito=(-12,14,-2))
t.pe('left',1.12,1.36,14,-20,42,5,24)
t.volta(1.40)
# ================================================================== golpes recebidos com a espada na mão: o cabo não sai da direita
t=toma('golpeada',.80,de=('guarda',0),avanco=(0,-.52,.26))
t.m(0,.07,'o',peito=(2,-15,-5),giro=(-8,-8,-2),hips=(-1,90,-6),olhar=(8,-13)).m(0,.10,'o',punho=(-13,19,21),espada=kissaki(-10,50,-10))
t.m(.02,.12,'s',cabo=0).m(.02,.13,'s',livre=livre(38,24,14,(.75,.3,.45),(.1,.7,-.7)))
t.m(.12,.30,'s',peito=(-14,24,3),giro=(-12,10,0),hips=(0,79,-2),olhar=(2,8),punho=(-15,7,27),espada=kissaki(12,10,-6)).m(.17,.34,'s',livre=livre(24,10,26,(-.35,-.2,.9),(.8,.5,.25)))
t.m(.38,.56,'s',cabo=1)
t.pe('left',0,.13,14,-20,40,7,20).pe('right',.10,.26,-10,14,-6,6,18).pe('left',.25,.40,14,-32,42,5,16)
t.volta(.44)
t=toma('golpeadaTras',.84,de=('guarda',0),avanco=(0,.56,.28))
t.m(0,.07,'o',peito=(-15,-18,4),giro=(-12,-8,0),hips=(0,91,6),olhar=(-4,-18)).m(0,.10,'o',punho=(-12,15,28),espada=kissaki(8,34,0))
t.m(.02,.12,'s',cabo=0).m(.02,.13,'s',livre=livre(38,22,2,(.8,.2,-.1),(.1,.9,.3)))
t.m(.12,.32,'s',peito=(-20,29,0),giro=(-14,14,0),hips=(0,77,6),olhar=(0,10),punho=(-14,5,29),espada=kissaki(10,2,-6)).m(.19,.37,'s',livre=livre(26,8,26,(-.3,-.3,.9),(.8,.5,.2)))
t.m(.42,.60,'s',cabo=1)
t.pe('left',0,.15,13,10,34,8,24).pe('right',.13,.30,-10,34,-5,9,22).pe('left',.31,.47,13,-14,42,5,22)
t.volta(.50)
# Guarda quebrada por um golpe pesado: a lâmina é jogada para o lado, dois passos para trás e o fôlego antes de armar de novo.
t=toma('guardaQuebrada',1.05,de=('block',.2),avanco=(0,-.95,.36))
t.m(0,.09,'o',peito=(-30,-14,-8),giro=(-20,-8,-2),hips=(-2,88,-8),olhar=(10,-10)).m(0,.13,'o',punho=(-34,20,10),espada=swordq(-70,36,40))
t.m(.02,.12,'s',cabo=0).m(.02,.16,'s',livre=livre(38,26,16,(.7,.35,.5),(.1,.7,-.7)))
t.m(.18,.44,'s',peito=(-26,24,-2),giro=(-18,10,0),hips=(-1,76,-4),olhar=(4,8),punho=(-24,4,20),espada=kissaki(-20,-6,4)).m(.26,.50,'s',livre=livre(24,8,26,(-.3,-.3,.9),(.8,.5,.2)))
t.m(.60,.80,'s',cabo=1)
t.pe('left',0,.11,15,15,42,7,20).pe('right',.08,.22,-12,23,-8,7,22).pe('left',.20,.36,14,-27,42,7,20).pe('right',.37,.51,-12,10,-6,4,12)
t.volta(.64)
# ================================================================== saque, iai e bainha
def cruza(bl,ed):bl=norm(bl);ed=np.array(ed,float);ed=norm(ed-bl*(bl@ed));return frame(-V(ed),-V(bl).cross(V(ed)))
# a caminho do cabo a mão passa diante da barriga com o polegar para cima, sem torcer o antebraço
MEIO=dict(espada=cruza((.1,1,-.25),(1,0,.45)),punho=(-13,13,20))
seat=dict(hips=(0,96,0),giro=(-15,3,0),peito=(24,10,1),olhar=(6,10))
fora=dict(hips=(0,88,3),giro=(-24,6,0),peito=(24,26,6),olhar=(2,6))
t=toma('draw',.91,de=('casual',0))
t.m(0,.15,'s',**MEIO).m(.07,.22,'s',**trilho(lambda t:0)).m(0,.22,'s',**seat).m(0,.17,'s',livre=na_boca)
u=lambda t:float(ease((t-.31)/.255,'s'))*1.02
t.m(.18,.22,'s',trilho=1,**trilho(u)).m(.30,.56,'s',**fora)
t.m(.555,.70,'s',espada=swordq(80,4,-90),punho=(-13,33,48),trilho=0).m(.60,.80,'s',livre=livre(24,10,24,(-.3,-.2,.9),(.8,.5,.2))).m(.70,.86,'s',cabo=1)
t.pe('right',.33,.55,-11,30,-6,6,18).pe('left',.56,.74,13,-13,38,4,18)
t.volta(.66)
t=toma('iai',.69,de=('casual',0),avanco=(.17,1.5,.19))
t.m(0,.08,'s',**MEIO).m(.035,.115,'s',**trilho(lambda t:0)).m(0,.115,'s',**dict(seat,hips=(0,82,-2),peito=(34,20,2))).m(0,.10,'s',livre=na_boca)
ui=lambda t:float(ease((t-.15)/.10,'i'))*1.02
t.m(.08,.115,'s',trilho=1,**trilho(ui)).m(.16,.25,'s',hips=(0,80,2),peito=(30,16,4),giro=(-6,6,0))
IAI=Plano((-.02,.08,1),(-1,.02,0),(-6,29,5),(50,49,43))
t.m(.246,.262,'s',trilho=0)
t.corte(IAI,.268,(.262,.332),(-134,46),(-8,62),(-4,-26,6),((28,12,4),(-42,8,-4)),((0,80,2),(-1,79,5),(-2,78,8)),entra=.243)
t.pe('right',.12,.29,-12,42,-6,10,24).pe('left',.19,.34,14,-32,44,8,40,True)
t.m(.47,.60,'s',cabo=1);t.volta(.45)
# Bainha: um golpe seco para o lado sacode a brasa; a ponta acha a boca e a lâmina desce devagar.
t=toma('sheathe',2.3,de=('guarda',0),ate='casual')
SACODE=Plano((-.35,.05,1),(-.70,-.70,0),(-14,12,6),(28,36,38))
t.m(.02,.16,'s',cabo=0).m(0,.24,'s',livre=livre(28,4,14,(.2,-.7,.7),(.9,.3,0)))
t.corte(SACODE,.20,(.25,.335),(-70,46),(-40,56),(0,-16,4),((4,4,4),(-24,10,-4)),((1,92,0),(0,88,1),(0,88,2)),deriva=5)
t.m(.58,.92,'s',espada=swordq(52,14,-66),punho=(-14,29,42),peito=(4,12,2),giro=(-8,4,0),hips=(0,90,1),olhar=(12,18)).m(.62,.95,'s',livre=na_boca)
us=lambda t:1.02*(1-float(ease((t-1.24)/.62,'s')))
t.m(.90,1.18,'s',**trilho(us),**dict(fora,olhar=(16,22))).m(1.10,1.18,'s',trilho=1).m(1.24,1.84,'s',**dict(seat,olhar=(16,20)))
t.pe('right',.62,.86,-11,22,-6,4,14)
t.m(1.98,2.06,'s',trilho=0).m(2.0,2.17,'s',**MEIO).m(2.05,2.30,'s',GUARDA=1);t.rec=(2.05,2.28,None)
# Porte: correndo de espada na mão, só o braço direito. Cotovelo dobrado, lâmina para cima e para trás, rente ao ombro:
# o antebraço fica neutro, a lâmina não passa pelas pernas e daí sai qualquer golpe.
t=toma('porte',.4667,de=('casual',0),ate=None)
t.m(-1,-.01,'s',cabo=0,punho=(-27,36,15),espada=HASSO(14,32),giro=(0,2,0),peito=(0,6,0)).m(0,.4667,'s',punho=(-28,33,19),espada=HASSO(10,36))
def exporta(nomes):
    j=dict(asset=dict(version='2.0',generator='Mirante / Esgrima'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[]);d=bytearray()
    escreve(j,d,nomes);save(OUT/'anims/espada.glb',j,d)
def soma(nomes):
    """Só estas tomadas mudam no arquivo publicado: os dados das outras são copiados como estão."""
    j,d=load(OUT/'anims/espada.glb');j['animations']=[a for a in j['animations'] if a['name'] not in nomes];escreve(j,d,nomes)
    usa=sorted({s[k] for a in j['animations'] for s in a['samplers'] for k in ('input','output')});onde={v:i for i,v in enumerate(usa)}
    j['accessors']=[j['accessors'][i] for i in usa]
    for a in j['animations']:
        for s in a['samplers']:s['input'],s['output']=onde[s['input']],onde[s['output']]
    save(OUT/'anims/espada.glb',j,compact(j,d))
def escreve(j,d,nomes):
    for nome in nomes:
        s=SOL[nome];T=TOMADAS[nome];poses=[]
        for i,t in enumerate(s['t']):
            q={k:Quaternion(v) for k,v in s['q'][i].items()};root=V(s['dbg']['root'][i])
            if getattr(T,'gira',None):
                a,b,g=T.gira;r=Y(g*min(1,max(0,(t-a)/(b-a))));q['hips']=r@q['hips'];root=r@root
            poses.append(carry3(q,root))
        ts=s['t']
        if nome=='porte': # o começo da tomada ainda carrega o ajuste do ombro: fica de fora, e a ida e volta para suave nas pontas
            util=poses[12:];n=len(poses);poses=[]
            for k in range(n):
                u=(len(util)-1)*(.5-.5*cos(pi*k/(n-1)));i=min(int(u),len(util)-2);a,b=util[i],util[i+1];poses.append(({h:a[0][h].slerp(b[0][h],u-i) for h in a[0]},a[1]))
        if nome in('guarda','porte'):poses=poses+poses[-2::-1];ts=np.arange(len(poses))/HZ
        anim=dict(name=nome,samplers=[],channels=[]);j['animations'].append(anim);tm=acc(j,d,ts.astype('f'),'SCALAR');limits(j['accessors'][tm],ts.astype('f')[:,None])
        for i,h in enumerate(names):
            if nome=='porte' and h not in('rightShoulder','rightUpperArm','rightLowerArm','rightHand'):continue
            qs=np.array([list(q.get(h,X(0))) for q,r in poses])[:,[1,2,3,0]]
            for k in range(1,len(qs)):
                if qs[k-1]@qs[k]<0:qs[k]*=-1
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path='rotation')));anim['samplers'].append(dict(input=tm,output=acc(j,d,qs,'VEC4'),interpolation='LINEAR'))
        if nome!='porte':
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=0,path='translation')));anim['samplers'].append(dict(input=tm,output=acc(j,d,[list(p) for q,p in poses],'VEC3'),interpolation='LINEAR'))
def grupos(quais):
    """Tomadas em ondas: cada onda só depende das anteriores."""
    falta=list(quais);out=[]
    while falta:
        on=[n for n in falta if not(TOMADAS[n].de and TOMADAS[n].de[0] in falta) and (n=='guarda' or 'guarda' not in falta)];out.append(on);falta=[n for n in falta if n not in on]
    return out
# Tempos no weapon.json. Dano, efeitos e cores não são tocados; `trail` cobre só o corte; `twoHanded` = a esquerda no cabo.
AMBAS=[-1,9]
TEMPOS=dict(
    slash1=dict(hit=.165,cancel=.31,trail=[.12,.215],twoHanded=AMBAS,hitStop=.05),
    slash2=dict(hit=.155,cancel=.30,trail=[.125,.205],twoHanded=None,hitStop=.05),
    slash3=dict(hit=.2,cancel=.365,trail=[.19,.255],twoHanded=None,hitStop=.07),
    slash4=dict(hit=.285,cancel=.44,trail=[.238,.335],twoHanded=[.12,9],hitStop=.07),
    slash5=dict(hit=.34,cancel=.60,trail=[.285,.39],twoHanded=AMBAS,hitStop=.12),
    charge=dict(twoHanded=AMBAS),
    charged=dict(hit=.315,cancel=.68,trail=[.264,.372],twoHanded=AMBAS,hitStop=.13),
    air=dict(cancel=.82,trail=[.545,.62],twoHanded=AMBAS),
    dashcut=dict(hit=.135,cancel=.32,trail=[.09,.186],twoHanded=AMBAS,hitStop=.06),
    azul=dict(hit=1.29,cancel=1.72,trail=[1.238,1.346],twoHanded=AMBAS,hitStop=.13),
    danca=dict(hit=[.152,.525,.812,1.175,1.656],cancel=1.914,trail=[[.107,.2],[.48,.575],[.765,.862],[1.13,1.224],[1.604,1.71]],twoHanded=[[-1,.27],[1.04,9]],hitStop=[.05,.05,.06,.07,.14]),
    solar=dict(hit=[.462,.622],cancel=.92,trail=[[.42,.512],[.576,.672]],twoHanded=[-1,.5],hitStop=[.05,.12]),
    arremate=dict(hit=.80,cancel=1.36,trail=[.318,.42],twoHanded=AMBAS,hitStop=.16),
    golpeada=dict(cancel=.46,twoHanded=[[-1,.03],[.52,9]]),golpeadaTras=dict(cancel=.5,twoHanded=[[-1,.03],[.56,9]]),guardaQuebrada=dict(cancel=.7,twoHanded=[[-1,.03],[.76,9]]),
    block=dict(twoHanded=AMBAS),deflect=dict(trail=[.045,.12],twoHanded=AMBAS),
    draw=dict(attach=.275,extend=[.565,.67],twoHanded=[.86,9]),
    iai=dict(hit=.295,cancel=.45,trail=[.255,.35],attach=.13,extend=[.247,.268],twoHanded=[.6,9],hitStop=.07),
    sheathe=dict(trail=[.245,.35],attach=2.03,extend=[1.24,1.12],twoHanded=[-1,.02]))
def tempos(so=None):
    f=OUT.parent/'character/weapon.json';w=json.loads(f.read_text(encoding='utf8'))
    for n,x in TEMPOS.items():
        if so and n not in so:continue
        m=w['moves'].setdefault(n,{});T=TOMADAS[n];m['duration']=T.dur;m['clip']=dict(source=2,clip=n,speed=1)
        for k in ('keys','twirl'):m.pop(k,None)
        for k,v in x.items():
            if v is None:m.pop(k,None)
            else:m[k]=v
        if T.avanco:m['lunge']=dict(t=T.avanco[0],distance=T.avanco[1],duration=T.avanco[2])
    w['stance']=dict(source=2,guard='guarda',carry='porte')
    for k in ('guard','carry'):w.pop(k,None)
    f.write_text(json.dumps(w,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
CACHE=Path(tempfile.gettempdir())/'esgrima';CACHE.mkdir(exist_ok=True)
def le(n):SOL[n]=pickle.load(open(CACHE/f'{n}.pkl','rb'))
if __name__=='__main__':
    # um processo por tomada, em ondas (o bpy não deixa usar um pool)
    if '--uma' in sys.argv:
        nome=sys.argv[-1];dep={'guarda',(TOMADAS[nome].de or ('guarda',))[0]}-{nome,'casual'}
        for n in dep:le(n)
        pickle.dump(resolve(TOMADAS[nome]),open(CACHE/f'{nome}.pkl','wb'));sys.stdout.flush();os._exit(0)
    import subprocess
    arq=[a for a in sys.argv[1:] if not a.startswith('-')];quais=arq[0].split(',') if arq else list(TOMADAS)
    for onda in grupos(quais):
        fila=list(onda);viva=[]
        while fila or viva:
            while fila and len(viva)<3:n=fila.pop(0);viva.append((n,subprocess.Popen([sys.executable,__file__,'--uma',n],env={**os.environ,'XLA_FLAGS':'--xla_cpu_multi_thread_eigen=false'})))
            for v in list(viva):
                if v[1].poll() is not None:
                    viva.remove(v)
                    if v[1].returncode:raise SystemExit(f'falhou: {v[0]}')
            time.sleep(.05)
    if '--soma' in sys.argv:
        for n in quais:le(n)
        soma(quais);tempos(quais);print('somadas:',*quais)
    elif '--sem-glb' not in sys.argv and all((CACHE/f'{n}.pkl').exists() for n in TOMADAS):
        for n in TOMADAS:le(n)
        exporta(list(TOMADAS));tempos();print('espada.glb e tempos gravados')
