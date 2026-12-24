"""Convert authored controls into joint rotations with the game's anatomical solver."""
from oficina import *
sys.path.insert(0, str(DESIGN/'blender'))
import corpo as ik


def resolver(linhas, laco=False, iters=32, ver=False):
    """As entradas são poses da arma no espaço de Iara. Costurar o laço antes de recortar as pontas."""
    pad = min(20, len(linhas)-2) if laco else 0
    if pad:
        linhas = linhas[-1-pad:-1]+linhas+linhas[1:pad+1]
    n = len(linhas)
    poses, controles = [], []
    for a in linhas:
        q, raiz = corpo(a['raiz'], giro(*a['pelve']), giro(*a['peito']), giro(*a['olhar']))
        pernas(q, raiz, a['D'], a['E'], a.get('abrir', .14))
        pos, _ = fk(q, raiz)
        poses.append((q, raiz))
        controles.append(dict(
            root=raiz, hips=q['hips'], chest=np.radians(a['peito']), S=giro(*a['lamina']), grip=a['cabo'],
            cl=np.radians(a.get('ombros', [12,0,15,0])), corta=a.get('corte',0), rigido=a.get('rigido',1.3), solto=a.get('folga',.029),
            refR=a.get('refD', [-.6,-.72,-.33]), refL=a.get('refE',[.59,-.72,-.32]), rho=0., hilt=a.get('apoio',1.),
            lq=a.get('esquerda', I), lpos=a.get('solta',[.36,1.04,.08]), fora=a.get('fora',1),
            legs=[pos[l+h] for l in ('right','left') for h in ('UpperLeg','LowerLeg','Foot')]))
    c = {k: ik.J.asarray(np.array([p[k] for p in controles],dtype=float)) for k in controles[0]}
    sr,sl,rho = ik.seed(c,n)
    # O giro da palma é estimado de quatro em quatro quadros. Remover as
    # quinas desse primeiro palpite antes do ajuste anatômico fino.
    from scipy.ndimage import gaussian_filter1d
    rho = gaussian_filter1d(rho, 4 if laco else 1.65, mode='nearest')
    c['rho'] = ik.J.asarray(rho)
    x = np.zeros((n,ik.NV))
    x[:,7:11] = c['cl']
    x[:,11],x[:,12] = sr,sl
    x = ik.solve(c, x, iters=iters)
    # As margens têm os mesmos alvos. Fundir as correções articulares antes
    # de calcular as mãos evita dois mínimos locais diferentes na costura.
    x[:,13] += rho
    c['rho'] = ik.J.zeros(n)
    if pad:
        m = n-2*pad-1
        for i in range(2*pad+1):
            outro = x[m+i].copy()
            for k in (11,12,13):
                outro[k] += 2*pi*round((x[i,k]-outro[k])/(2*pi))
            u = suave(i/(2*pad))
            x[i] = x[m+i] = outro*(1-u) + x[i]*u
    cp,m = ik.pad(c,n)
    expandido = np.concatenate([x,np.repeat(x[-1:],m-n,0)])
    b = ik.jax.tree_util.tree_map(np.array, ik.corpos(cp,ik.J.asarray(expandido)))
    if ver:
        for lado in ('R','L'):
            print(lado, 'torção bruta',round(float(np.abs(np.degrees(b[lado]['tw'])).max()),2),
                  'excesso (cm)',round(float(b[lado]['over'].max()*100),2))
        print('ajuste do cabo (cm)',np.round(np.abs(x[:,:3]).max(0)*100,2))
    for i,(q,raiz) in enumerate(poses):
        for h,track in zip(('spine','chest','upperChest'),b['spine']):
            q[h] = Q(track[i])
        mirar(q, Q(b['w'][i]), giro(*linhas[i]['olhar']))
        for lado,ch,mao in [('right','R','hand'),('left','L','lh')]:
            braco = b[ch]
            cima,baixo = Q(braco['up'][i]), Q(braco['lo'][i])
            q[lado+'Shoulder'] = Q(braco['clav'][i])
            q[lado+'UpperArm'] = Q(braco['cw'][i]).inverted() @ cima
            q[lado+'LowerArm'] = cima.inverted() @ baixo
            q[lado+'Hand'] = baixo.inverted() @ Q(b[mao][i])
            distribuir(q,lado,linhas[i].get('giro'+ch,.59))
    return poses[pad:n-pad]
