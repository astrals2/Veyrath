"""Corpo inteiro por otimização: a carta diz por onde a lâmina, a pelve, o peito e os pés passam; aqui saem ombros,
cotovelos e punhos dentro do que um corpo faz (Gauss-Newton com faixa, em JAX). Metros, radianos, 120 quadros por segundo.
Referencial do personagem: +Z frente, +X esquerda dela. Espada: Z = lâmina, -X = fio. Requer `jax`, `scipy` e `mathutils`."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from gesto import *
import jax,jax.numpy as J
from scipy.linalg import solveh_banded
jax.config.update('jax_enable_x64',True)
jax.config.update('jax_compilation_cache_dir','/tmp/jax-esgrima');jax.config.update('jax_persistent_cache_min_compile_time_secs',.2)
HZ=120
W=json.loads((OUT.parent/'character/weapon.json').read_text(encoding='utf8'))
HOLD=W['hold'];PT=W['points']
LEN=PT['tip']-PT['grip'];GUARDA=PT['bladeBase']-PT['grip'];CABO=PT['grip']-PT['leftGrip']
aq=lambda q:J.array([q.w,q.x,q.y,q.z]);av=lambda v:J.array([v[0],v[1],v[2]],dtype=float)
# ---------------------------------------------------------------- álgebra
def qm(a,b):
    w,x,y,z=a;W_,X_,Y_,Z_=b
    return J.stack([w*W_-x*X_-y*Y_-z*Z_,w*X_+x*W_+y*Z_-z*Y_,w*Y_-x*Z_+y*W_+z*X_,w*Z_+x*Y_-y*X_+z*W_])
def qc(a):return a*J.array([1.,-1,-1,-1])
def rot(q,v):
    t=2*J.cross(q[1:],v);return v+q[0]*t+J.cross(q[1:],t)
def ax(i,a):
    v=[J.cos(a/2),0.*a,0.*a,0.*a];v[i+1]=J.sin(a/2);return J.stack(v)
def nz(v):return v/J.sqrt(J.sum(v*v)+1e-12)
def mat2q(m):
    # estável para qualquer rotação: escolhe o maior termo
    t=J.array([m[0,0]+m[1,1]+m[2,2],m[0,0]-m[1,1]-m[2,2],m[1,1]-m[0,0]-m[2,2],m[2,2]-m[0,0]-m[1,1]])
    c=J.stack([J.stack([1+t[0],m[2,1]-m[1,2],m[0,2]-m[2,0],m[1,0]-m[0,1]]),J.stack([m[2,1]-m[1,2],1+t[1],m[0,1]+m[1,0],m[0,2]+m[2,0]]),
        J.stack([m[0,2]-m[2,0],m[0,1]+m[1,0],1+t[2],m[1,2]+m[2,1]]),J.stack([m[1,0]-m[0,1],m[0,2]+m[2,0],m[1,2]+m[2,1],1+t[3]])])
    return nz(c[J.argmax(t)])
def fr(x,y):
    x=nz(x);z=nz(J.cross(x,y));return mat2q(J.stack([x,J.cross(z,x),z],1))
# ---------------------------------------------------------------- medidas do corpo
O={h:av(v) for h,v in off.items()}
SIDE=dict(right=1,left=-1)
base={}
for s in ('right','left'):
    n=V((0,1 if s=='right' else -1,0))
    base[s]=[aq(frame(off[s+b],n).inverted()) for b in ('LowerArm','Hand')]
    base[s+'L']=(off[s+'LowerArm'].length,off[s+'Hand'].length)
_h=frame(-V(HOLD['edge']),V(HOLD['blade']).cross(-V(HOLD['edge'])))
HI=dict(right=aq(_h.inverted()))
_bl=V((-HOLD['blade'][0],HOLD['blade'][1],HOLD['blade'][2]));_ed=V((-HOLD['edge'][0],HOLD['edge'][1],HOLD['edge'][2]))
HI['left']=aq(frame(-_ed,_bl.cross(-_ed)).inverted())  # mão esquerda em espelho, fio para o mesmo lado: o giro no cabo é livre
OFS=dict(right=av(HOLD['offset']),left=av([-HOLD['offset'][0],*HOLD['offset'][1:]]))
NV=16  # correções: punho(3) fio(1) tórax(3) claviculas(2+2) cotovelos(2) giro da esquerda no cabo(1) ponta(2)
def torso(c,x):
    """Quadris, coluna e tórax de um quadro. c: dicionário com as trilhas."""
    root=c['root'];hq=c['hips']
    yaw,pit,rol=c['chest']+x[4:7]
    dest=qm(ax(1,yaw),qm(ax(0,pit),ax(2,rol)))
    d=qm(qc(hq),dest);d=d*J.where(d[0]<0,-1.,1.)
    p=root;w=hq;out=[]
    prev=J.array([1.,0,0,0])
    for b,k in (('spine',.42),('chest',.76),('upperChest',1.)):
        t=nz(J.array([1.,0,0,0])*(1-k)+d*k)
        q=qm(qc(prev),t);prev=t
        p=p+rot(w,O[b]);w=qm(w,q);out.append(q)
    return p,w,out
def arm_(side,p,w,clav,wrist,hand,ref,sw):
    s=SIDE[side]
    cq=qm(ax(1,s*clav[0]),ax(2,-s*clav[1]))            # avança e sobe
    a=p+rot(w,O[side+'Shoulder']);cw=qm(w,cq);o=a+rot(cw,O[side+'UpperArm'])
    l,r=base[side+'L'];d=wrist-o;D=J.sqrt(J.sum(d*d)+1e-9);u=d/D
    L=J.minimum(D,(l+r)*.9985);f=(L*L+l*l-r*r)/(2*L)
    e1=nz(ref-u*J.dot(ref,u));e2=J.cross(u,e1);side_=e1*J.cos(sw)+e2*J.sin(sw)
    joint=u*f+side_*J.sqrt(J.maximum(1e-8,l*l-f*f));dist=u*L-joint
    n=J.cross(joint,dist)
    up=qm(fr(joint,n),base[side][0]);lo=qm(fr(dist,n),base[side][1])
    rel=qm(qc(lo),hand);rel=rel*J.where(rel[0]<0,-1.,1.)
    tw=2*J.arctan2(rel[1],rel[0]+1e-9)
    sw_=qm(qc(ax(0,tw)),rel)
    # flexão lateral (y) e dorsal/palmar (z) do punho, em radianos
    k=2*J.arctan2(J.sqrt(sw_[2]**2+sw_[3]**2+1e-12),J.abs(sw_[0]))/J.sqrt(sw_[2]**2+sw_[3]**2+1e-12)
    ru=qm(qc(cw),up);ru=ru*J.where(ru[0]<0,-1.,1.)
    return dict(clav=cq,o=o,elbow=o+joint,up=up,lo=lo,cw=cw,tw=tw,dev=s*sw_[2]*k,flex=s*sw_[3]*k,far=D/(l+r),over=D-L,utw=2*J.arctan2(ru[1],ru[0]+1e-9))
def body(c,x):
    p,w,sp=torso(c,x)
    S=qm(qm(c['S'],qm(ax(0,x[14]),ax(1,x[15]))),ax(2,x[3]))
    grip=c['grip']+x[:3]
    hand=qm(S,HI['right']);wr=grip-rot(hand,OFS['right'])
    R=arm_('right',p,w,x[7:9],wr,hand,c['refR'],x[11])
    lh=qm(S,qm(ax(2,x[13]+c['rho']),HI['left']));bl=rot(S,J.array([0.,0,1]))
    lw=grip-bl*CABO-rot(lh,OFS['left'])
    k=c['hilt'];free=c['lq']*J.where(J.dot(c['lq'],lh)<0,-1.,1.)
    lh=nz(lh*k+free*(1-k));lw=lw*k+c['lpos']*(1-k)
    Lf=arm_('left',p,w,x[9:11],lw,lh,c['refL'],x[12])
    return dict(p=p,w=w,spine=sp,S=S,grip=grip,hand=hand,wr=wr,lh=lh,lw=lw,R=R,L=Lf,blade=bl)
def hinge(v,lo,hi,s):return (J.maximum(0,v-hi)+J.minimum(0,v-lo))/s
def capsule(pt,a,b,r):
    d=b-a;t=J.clip(J.dot(pt-a,d)/(J.dot(d,d)+1e-9),0,1);return J.sqrt(J.sum((pt-a-d*t)**2)+1e-9)-r
R_=radians
def residual(x,c):
    b=body(c,x);r=[]
    for A,k,hand in ((b['R'],1.,1),(b['L'],c['hilt']*.9+.1,0)):
        r+=[k*hinge(A['tw'],-R_(70),R_(70),R_(8)),k*A['tw']/R_(160),k*hinge(A['dev'],-R_(38),R_(22),R_(6)),k*hinge(A['flex'],-R_(48),R_(48),R_(6)),
            k*A['flex']/R_(110),k*hinge(A['far'],.36,.95,.02),k*A['over']/.004,k*hinge(A['utw'],-R_(85),R_(85),R_(14))]
        # cotovelo fora do tronco e abaixo da linha do ombro, a não ser que a mão suba
        rel=rot(qc(b['w']),A['elbow']-b['p']);out=(-rel[0] if hand else rel[0])
        r+=[k*hinge(J.sqrt(J.maximum(0,out)**2+J.maximum(0,rel[2])**2+1e-9),.15,9,.03),k*hinge(out,-.02,9,.03),k*hinge(rel[1]-.10-J.maximum(0,rot(qc(b['w']),(b['wr'] if hand else b['lw'])-b['p'])[1]-.12),-9,.04,.12),k*hinge(rel[2],-.26,9,.05)]
    # lâmina longe do corpo
    neck=b['p']+rot(b['w'],O['neck']);head=neck+rot(b['w'],J.array([0,.17,.02]))
    legs=c['legs']
    for u in (.02,.22,.42,.62,.82,1.):
        pt=b['grip']+b['blade']*(GUARDA+(LEN-GUARDA)*u);k=c['fora']
        r+=[k*hinge(capsule(pt,c['root'],neck,.14),.05,9,.02),k*hinge(capsule(pt,neck,head,.15),.05,9,.02),
            k*hinge(capsule(pt,legs[0],legs[1],.09),.04,9,.02),k*hinge(capsule(pt,legs[1],legs[2],.07),.04,9,.02),
            k*hinge(capsule(pt,legs[3],legs[4],.09),.04,9,.02),k*hinge(capsule(pt,legs[4],legs[5],.07),.04,9,.02),
            k*hinge(capsule(pt,b['L']['o'],b['L']['elbow'],.045),.03,9,.02),hinge(pt[1],.05,9,.015)]
    ec=c['corta']
    r+=[x[0]/c['solto'],x[1]/c['solto'],x[2]/c['solto'],x[3]*(1/R_(75)*(1-ec)+ec/R_(7))*c['rigido'],hinge(x[3],-R_(14),R_(14),R_(2))*ec,
        x[4]/R_(15),x[5]/R_(10),x[6]/R_(8),
        (x[7]-c['cl'][0])/R_(16),(x[8]-c['cl'][1])/R_(16),(x[9]-c['cl'][2])/R_(16),(x[10]-c['cl'][3])/R_(16),x[14]*((1-ec)/R_(20)+ec/R_(1.5))*c['rigido'],x[15]*((1-ec)/R_(20)+ec/R_(1.5))*c['rigido'],x[11]/R_(120),x[12]/R_(120),x[13]/R_(45),hinge(x[13],-R_(50),R_(50),R_(8))]
    return J.stack([J.asarray(v,dtype=float) for v in r])
SUAVE=np.array([.0012]*3+[.012]+[.006]*3+[.01]*4+[.02,.02,.012]+[.008]*2)  # aceleração aceita por quadro nas correções
def trip(x3,c3):
    e=[]
    f=[body(jax.tree_util.tree_map(lambda v:v[i],c3),x3[i]) for i in range(3)]
    for k in ('R','L'):e.append((f[0][k]['elbow']-2*f[1][k]['elbow']+f[2][k]['elbow'])/.006)
    return J.concatenate(e)
_res=jax.jit(jax.vmap(residual));_jac=jax.jit(jax.vmap(jax.jacfwd(residual)))
_tr=jax.jit(jax.vmap(trip));_tj=jax.jit(jax.vmap(jax.jacfwd(trip)))
corpos=jax.jit(jax.vmap(body))
PAD=360
def pad(c,n):
    m=PAD if n<=PAD else n
    return {k:J.concatenate([v,J.repeat(v[-1:],m-n,0)]) if m>n else v for k,v in c.items()},m
def triples(a):return jax.tree_util.tree_map(lambda v:J.stack([v[:-2],v[1:-1],v[2:]],1),a)
def solve(c,x0,fix0=None,fix1=None,iters=40,loop=False,verbose=''):
    """fix0/fix1: correções obrigatórias no primeiro e no último quadro (continuidade com a tomada anterior ou com a guarda)."""
    n=len(x0);cp,m=pad(c,n);bw=NV*3
    x=np.array(x0)
    mask=np.zeros(m);mask[:n]=1
    D=np.zeros((n-2,n));i=np.arange(n-2);D[i,i]=1;D[i,i+1]=-2;D[i,i+2]=1
    DD=D.T@D
    c3=triples(cp)
    def full(x):return J.asarray(np.concatenate([x,np.repeat(x[-1:],m-n,0)]))
    def cost(x):
        X=full(x);r=np.array(_res(X,cp))[:n];t=np.array(_tr(triples(X),c3))[:n-2]
        s=(D@x)/SUAVE
        e=(r**2).sum()+(t**2).sum()+(s**2).sum()
        if fix0 is not None:e+=(((x[0]-fix0)*300)**2).sum()
        if fix1 is not None:e+=(((x[-1]-fix1)*300)**2).sum()
        return e
    lam=1e-2;E=cost(x)
    for it in range(iters):
        X=full(x);r=np.array(_res(X,cp))[:n];Jr=np.array(_jac(X,cp))[:n]
        t=np.array(_tr(triples(X),c3))[:n-2];Jt=np.array(_tj(triples(X),c3))[:n-2].reshape(n-2,-1,3*NV)
        ab=np.zeros((bw,n*NV));g=np.zeros((n,NV))
        H=[np.zeros((n,NV,NV)) for _ in range(3)]
        H[0]+=np.einsum('nri,nrj->nij',Jr,Jr);g+=np.einsum('nri,nr->ni',Jr,r)
        JJ=np.einsum('nri,nrj->nij',Jt,Jt);gt=np.einsum('nri,nr->ni',Jt,t).reshape(n-2,3,NV)
        for a in range(3):
            g[a:n-2+a]+=gt[:,a]
            for b in range(a,3):H[b-a][a:n-2+a]+=JJ[:,a*NV:(a+1)*NV,b*NV:(b+1)*NV]
        iS=1/SUAVE**2
        for k in range(3):
            dv=np.diagonal(DD,k);H[k][:len(dv)]+=dv[:,None,None]*np.diag(iS)
        g+=(DD@x)*iS
        if fix0 is not None:H[0][0]+=np.eye(NV)*9e4;g[0]+=(x[0]-fix0)*9e4
        if fix1 is not None:H[0][-1]+=np.eye(NV)*9e4;g[-1]+=(x[-1]-fix1)*9e4
        # monta a faixa superior
        up=bw-1
        for k in range(3):
            for a in range(NV):
                for b in range(NV):
                    if k==0 and b<a:continue
                    o=k*NV+b-a
                    col=(np.arange(n-k)+k)*NV+b
                    ab[up-o,col]=H[k][:n-k,a,b]
        ok=False
        for _ in range(7):
            M=ab.copy();M[up]+=lam*(ab[up]+1e-3)
            dx=-solveh_banded(M,g.ravel()).reshape(n,NV)
            dx*=min(1,.5/np.abs(dx).max())
            y=x+dx;F=cost(y)
            if F<E:
                ok=True;gain=(E-F)/E;x=y;E=F;lam=max(1e-6,lam/4);break
            lam*=5
        if not ok or gain<2e-4:break
    if verbose:print(verbose,'custo',round(E/n,2),'passos',it+1,end=' | ')
    return x
def seed(c,n):
    """Primeiro palpite: cotovelos e giro da mão esquerda por programação dinâmica numa grade, a cada 4 quadros."""
    ix=np.unique(np.r_[np.arange(0,n,4),n-1]);k_=len(ix);m=96
    cp={k:np.repeat(np.array(v)[np.r_[ix,np.full(max(0,m-k_),ix[-1])]][:max(m,k_)],1,0) for k,v in c.items()}
    m=len(cp['cl'])
    def viterbi(cost,wrap,ang,k):
        G=len(ang);d=np.abs(ang[:,None]-ang[None,:])
        if wrap:d=np.minimum(d,2*np.pi-d)
        st=(d/k)**2;tot=cost[0].copy();back=[]
        for i in range(1,len(cost)):
            a=tot[None]+st;j=a.argmin(1);back.append(j);tot=a[np.arange(G),j]+cost[i]
        k=int(tot.argmin());p=[k]
        for b in reversed(back):p.append(int(b[p[-1]]))
        return np.array(p[::-1])
    x0=np.zeros((m,NV));x0[:,7:11]=cp['cl']
    ang=np.linspace(-np.pi,np.pi,30,endpoint=False);rho=np.radians(np.linspace(-55,55,7))
    C=np.zeros((k_,30));CC=np.zeros((k_,7,30))
    for i,a in enumerate(ang):
        for j,q in enumerate(rho):
            x=x0.copy();x[:,11]=a;x[:,12]=a
            r=np.minimum(np.array(_res(x,{**cp,'rho':np.full(m,q)}))[:k_]**2,60);CC[:,j,i]=r[:,12:24].sum(1)
        C[:,i]=r[:,:12].sum(1)
    sr=ang[viterbi(C,True,ang,.8)]
    pr=viterbi(CC.min(2),False,rho,.4);sl=ang[viterbi(CC[np.arange(k_),pr],True,ang,.8)]
    t=np.arange(n)
    return [np.interp(t,ix,v) for v in (np.unwrap(sr),np.unwrap(sl),rho[pr])]
