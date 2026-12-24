"""Ferramentas de pose. Vetores em metros, ângulos em graus, tempos em quadros a 60 Hz."""
from pathlib import Path
from math import acos, degrees, radians, pi, sin, cos, sqrt
import sys

import bpy
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from rig import (JUNTAS, OFF, REPOUSO, I, Q, V, X, Y, Z, PAI, ARMA, eixos, fk,
                 montar, gravar_pose, amostrar, glb, DESIGN, FPS)


def giro(yaw=0, pitch=0, roll=0):
    return Y(float(yaw)) @ X(float(pitch)) @ Z(float(roll))


def limitar(x, a=0, b=1):
    return max(a, min(x, b))


def suave(x):
    x = limitar(x)
    return x*x*(3-2*x)


def curva(t, chaves, laco=False, continua=False):
    """Chaves com tempo explícito. Extremos em repouso ou tangentes cíclicas."""
    a = np.array(chaves, dtype=float)
    f, v = a[:, 0], a[:, 1:]
    assert not np.any(np.diff(f) <= 0)
    if laco:
        assert np.allclose(v[0], v[-1])
        v[-1] = v[0]
        t = (np.asarray(t)-f[0]) % (f[-1]-f[0]) + f[0]
    if continua:
        fn = CubicSpline(f, v, bc_type='periodic' if laco else 'clamped')
    elif laco:
        n = f[-1]-f[0]
        fn = PchipInterpolator(np.r_[f[-2]-n, f, f[1]+n], np.vstack([v[-2], v, v[1]]))
    else:
        fn = PchipInterpolator(np.r_[f[0]-1, f, f[-1]+1], np.vstack([v[0], v, v[-1]]))
    return fn(np.clip(t, f[0], f[-1]))


def corpo(raiz, quadril, peito, cabeca, coluna=(.36, .75), pescoco=.45):
    """Alvos no espaço do corpo. Distribuir a rotação entre as articulações."""
    q = {'hips': quadril}
    dif = quadril.inverted() @ peito
    ant = I
    for n, k in zip(('spine', 'chest', 'upperChest'), (*coluna, 1)):
        g = I.slerp(dif, k)
        q[n] = ant.inverted() @ g
        ant = g
    mirar(q, peito, cabeca, pescoco)
    return q, V(raiz)


def mirar(q, peito, cabeca, parte=.45):
    virada = peito.inverted() @ cabeca
    q['neck'] = I.slerp(virada, parte)
    q['head'] = q['neck'].inverted() @ virada


def membro(q, raiz, lado, alvo, polo, fim, braco=False):
    cadeia = ('UpperArm', 'LowerArm', 'Hand') if braco else ('UpperLeg', 'LowerLeg', 'Foot')
    a, b, c = (lado+n for n in cadeia)
    p, w = fk(q, raiz)
    d = alvo - p[a]
    u = d.normalized()
    l, r = OFF[b].length, OFF[c].length
    comprimento = limitar(d.length, abs(l-r)+.0005, l+r-.00025)
    x = (l*l+comprimento**2-r*r)/(2*comprimento)
    v = (polo-u*polo.dot(u)).normalized()
    cotovelo = u*x + v*sqrt(max(0, l*l-x*x))
    ponta = u*comprimento-cotovelo
    normal = cotovelo.cross(ponta)
    repouso = V((0, 1 if lado == 'right' else -1, 0)) if braco else V((1, 0, 0))
    antes = eixos(cotovelo, normal) @ eixos(OFF[b], repouso).inverted()
    depois = eixos(ponta, normal) @ eixos(OFF[c], repouso).inverted()
    q[a] = w[PAI[a]].inverted() @ antes
    q[b] = antes.inverted() @ depois
    q[c] = depois.inverted() @ fim
    return d.length-comprimento


def apoio(lado, x, y, z, yaw=0, pitch=0, roll=0):
    """X/Z do tornozelo em repouso e elevação da sola. Pivô na frente da bota se o calcanhar sobe."""
    r = giro(yaw, pitch, roll)
    pivo = V((0, -.084, .111)) if pitch >= 0 else V((0, -.144, -.03))
    alvo = V((x, .144+y, z)) + Y(yaw) @ pivo - r @ pivo
    return alvo, r


def pernas(q, raiz, direito, esquerdo, afastar=.14, ajustar=True):
    pernas = [('right', direito, -1), ('left', esquerdo, 1)]
    alvos = {l: apoio(l, *v) for l, v, _ in pernas}
    excesso = 0
    for lado, v, sg in pernas:
        alvo, _ = alvos[lado]
        d = alvo - raiz - q['hips'] @ OFF[lado+'UpperLeg']
        limite = OFF[lado+'LowerLeg'].length + OFF[lado+'Foot'].length - .004
        if ajustar and d.y < 0 and d.length > limite:
            excesso = max(excesso, -d.y - sqrt(max(.01, limite**2-d.x*d.x-d.z*d.z)))
    raiz.y -= excesso
    for lado, v, sg in pernas:
        alvo, r = alvos[lado]
        polo = Y(v[3]) @ V((sg*afastar, 0, 1)) + q['hips'] @ V((sg*afastar*.65, 0, .48))
        erro = membro(q, raiz, lado, alvo, polo, r)
        if ajustar and erro > .002:
            raise ValueError(f'{lado} pé inatingível {erro*100:.2f} cm')
        q[lado+'Toes'] = X(-max(0, v[4])*.82)
    return excesso


def torcao(q):
    from math import atan2
    return (degrees(2*atan2(q.x, q.w))+180)%360-180


def distribuir(q, lado, parte=.59):
    """Pronação no antebraço em torno do eixo entre cotovelo e pulso, sem puxar a mão."""
    pulso, ante = lado+'Hand', lado+'LowerArm'
    eixo = OFF[pulso].normalized()
    k = Q(eixo, radians(torcao(q[pulso])*parte) * (-1 if eixo.x < 0 else 1))
    q[ante] = q[ante] @ k
    q[pulso] = k.inverted() @ q[pulso]


def selar(poses):
    """Fechar pose e derivada angular do laço, inclusive quando o bisel do pé troca de pivô."""
    q, r = poses[0]
    poses[-1] = ({h: a.copy() for h, a in q.items()}, r.copy())
    for j, i in [(1, 2), (-2, -3)]:
        p, t = poses[j]
        proximo, rp = poses[i]
        outro, ro = poses[-1-i]
        soma = (rp-ro)*.125 + (rp-r)*.25
        t[:] = r+soma
        for h in JUNTAS:
            a = q.get(h, I)
            der = (outro.get(h, I).inverted() @ proximo.get(h, I)).normalized()
            if der.w < 0: der.negate()
            p[h] = a.slerp(proximo.get(h, I), .25) @ I.slerp(der, .125)
    return poses


def exportar(pasta, nome, poses, laco=False, salvar=False):
    pasta = Path(pasta).resolve()
    pasta.mkdir(parents=True, exist_ok=True)
    assert len(poses) > 5
    if laco: selar(poses)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig = montar()
    for i, (rot, raiz) in enumerate(poses):
        gravar_pose(rig, i, rot, raiz)
    dados = amostrar(rig, nome, len(poses)-1)
    if laco: dados[-1] = dados[0]
    if salvar: bpy.ops.wm.save_as_mainfile(filepath=str(pasta/('v2_'+nome+'.blend')))
    saida = pasta/('v2_'+nome+'.glb')
    glb(saida, {nome: dados})
    return dict(clipe=nome, quadros=len(dados), arquivo=str(saida), bytes=saida.stat().st_size)
