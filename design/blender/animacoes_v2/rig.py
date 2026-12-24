"""Rig de Iara. Executar no Blender, sem depender de um arquivo .blend ou clipe anterior.

Controles FK no espaço de repouso do VRM. Os alvos de IK são independentes da
pelve. O exportador lê a pose avaliada, incluindo IK e drivers, a 60 Hz.
"""
import json
import math
from pathlib import Path
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion as Q, Vector as V

PASTA = Path(__file__).resolve().parent
DESIGN = PASTA.parents[1]
FPS = 60
HERO = json.loads((DESIGN / 'character/hero.json').read_text(encoding='utf8'))
ARMA = json.loads((DESIGN / 'character/weapon.json').read_text(encoding='utf8'))
MAPA = HERO['animations']['sources'][0]['boneMap']
NOMES = {valor: nome for nome, valor in MAPA.items()}
JUNTAS = tuple(NOMES)
I = Q()
X = lambda a: Q((1, 0, 0), math.radians(a))
Y = lambda a: Q((0, 1, 0), math.radians(a))
Z = lambda a: Q((0, 0, 1), math.radians(a))
B = X(90)  # glTF (Y para cima, +Z frente) para Blender (Z para cima, -Y frente)


def ler(caminho):
    bruto = Path(caminho).read_bytes()
    tag, versao, total, n, tipo = struct.unpack_from('<4s4I', bruto)
    assert (tag, versao, total, tipo) == (b'glTF', 2, len(bruto), 0x4e4f534a)
    return json.loads(bruto[20:20+n]), bruto[28+n:]


def ossos():
    avatar, _ = ler(DESIGN / HERO['model']['file'])
    ids = avatar['extensions']['VRMC_vrm']['humanoid']['humanBones']
    inverso = {ids[h]['node']: h for h in JUNTAS}
    filhos = {h: [] for h in JUNTAS}
    pai, dist = {}, {}
    for i, h in inverso.items():
        no = avatar['nodes'][i]
        assert no.get('rotation', [0, 0, 0, 1]) == [0, 0, 0, 1]
        dist[h] = V(no['translation'])
        for k in no.get('children', []):
            if k in inverso:
                filhos[h].append(inverso[k])
                pai[inverso[k]] = h
    assert len(pai) == 21 and len(JUNTAS) == 22
    return pai, filhos, dist


PAI, FILHOS, OFF = ossos()


def fk(rota, raiz):
    pos, mundo = {}, {}
    for h in JUNTAS:
        pai = PAI.get(h)
        pos[h] = pos[pai] + mundo[pai] @ OFF[h] if pai else raiz
        mundo[h] = mundo.get(pai, I) @ rota.get(h, I)
    return pos, mundo


def eixos(x, y):
    x = x.normalized()
    z = x.cross(y).normalized()
    if z.length < .99:
        raise ValueError('Eixos colineares')
    return Matrix((x, z.cross(x), z)).transposed().to_quaternion()


REPOUSO = fk({}, OFF['hips'])[0]
# Inverter exatamente Source.measureRest e prepareRetarget de modelHero.js.
BASE = eixos(REPOUSO['leftUpperLeg'] - REPOUSO['rightUpperLeg'],
             REPOUSO['head'] - REPOUSO['hips']).inverted()
FATOR = (BASE @ (REPOUSO['hips'] - REPOUSO['leftFoot'])).y / (REPOUSO['hips'] - REPOUSO['leftFoot']).y
CORR = {h: I for h in JUNTAS}
for h, filhos in FILHOS.items():
    if filhos:
        d = OFF[filhos[0]].normalized()
        CORR[h] = d.rotation_difference(BASE @ d)


def codificar(rota, raiz):
    mundo = fk(rota, raiz)[1]
    alinhado = {h: BASE.inverted() @ mundo[h] @ CORR[h].inverted() @ BASE for h in JUNTAS}
    local = {h: (alinhado[PAI[h]].inverted() @ alinhado[h] if h in PAI else alinhado[h]).normalized() for h in JUNTAS}
    return local, OFF['hips'] + BASE.inverted() @ ((raiz - OFF['hips']) * FATOR)


def palma(esquerda=False):
    """Transformação da mão em relação ao centro da empunhadura direita."""
    a, p = ARMA['hold'], ARMA['points']
    s = -1 if esquerda else 1
    vetor = lambda v: V((v[0]*s, v[1], v[2]))
    q = eixos(vetor(a['blade']), -vetor(a['edge'])).inverted()
    centro = V((p['leftGrip'] - p['grip'] if esquerda else 0, 0, 0))
    return Matrix.LocRotScale(centro - q @ vetor(a['offset']), q, None)


def controla(obj, chave, valor, texto):
    obj[chave] = valor
    obj.id_properties_ui(chave).update(min=0., max=1., description=texto)


def ligar(obj, c, chave):
    d = c.driver_add('influence').driver
    d.type = 'AVERAGE'
    v = d.variables.new()
    v.name = 'peso'
    v.type = 'SINGLE_PROP'
    v.targets[0].id = obj
    v.targets[0].data_path = f'["{chave}"]'


def montar():
    cena = bpy.context.scene
    cena.render.fps, cena.render.fps_base = FPS, 1.
    cena.unit_settings.system, cena.unit_settings.scale_length = 'METRIC', 1.
    arm = bpy.data.armatures.new('Iara.22')
    rig = bpy.data.objects.new('Iara.Controles', arm)
    cena.collection.objects.link(rig)
    rig.show_in_front = True
    arm.display_type = 'STICK'
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    grupos = {g: arm.collections.new(g) for g in ('Corpo', 'FK', 'IK', 'Apoios', 'Exportar')}
    assert bpy.ops.object.mode_set(mode='EDIT') == {'FINISHED'}

    def osso(nome, cabeca, ponta, grupo, pai=None):
        b = arm.edit_bones.new(nome)
        b.head, b.tail = B @ cabeca, B @ ponta
        b.use_deform = grupo == 'Exportar'
        if pai:
            b.parent = arm.edit_bones[pai]
        grupos[grupo].assign(b)
        return b

    for prefixo in ('', 'FK.'):
        for h in JUNTAS:
            p = REPOUSO[h]
            s = -1 if h.startswith('right') else 1
            fim = V((.095*s, 0, 0)) if h.endswith('Hand') else V((0, 0, .075)) if h.endswith('Toes') else V((0, .15, 0))
            grupo = 'Exportar' if not prefixo else 'Corpo' if h in JUNTAS[:6] else 'FK'
            osso(prefixo + NOMES[h], p, REPOUSO[FILHOS[h][0]] if FILHOS[h] else p + fim,
                 grupo, prefixo + NOMES[PAI[h]] if h in PAI else None)
    for lado, suf, s in [('left', 'L', 1), ('right', 'R', -1)]:
        pe, dedo = REPOUSO[lado+'Foot'], REPOUSO[lado+'Toes']
        x = pe.x
        anterior = None
        for nome, z in [('Base', pe.z), ('Calcanhar', pe.z-.045), ('Ponta', dedo.z+.085), ('Planta', dedo.z)]:
            p = V((x, 0, z))
            n = f'{nome}.{suf}'
            osso(n, p, p + V((0, .056, 0)), 'Apoios', anterior)
            anterior = n
        osso('Pe.'+suf, pe, dedo, 'IK', anterior)
        mao = REPOUSO[lado+'Hand']
        osso('Mao.'+suf, mao, mao + V((s*.095, 0, 0)), 'IK')
        for n, p in [('Joelho', REPOUSO[lado+'LowerLeg'] + V((s*.08, 0, .6))),
                     ('Cotovelo', REPOUSO[lado+'LowerArm'] + V((s*.04, -.38, -.38)))]:
            osso(n+'.'+suf, p, p+V((0, .07, 0)), 'IK')
    pomo = palma().inverted() @ palma(True)
    p = REPOUSO['rightHand'] + pomo.translation
    osso('Pomo', p, p+pomo.to_quaternion() @ V((.095, 0, 0)), 'Apoios', 'FK.hand_r')
    arm.edit_bones['Pomo'].align_roll(B @ (pomo.to_quaternion() @ (B.inverted() @ arm.edit_bones['Mao.L'].z_axis)))
    assert bpy.ops.object.mode_set(mode='OBJECT') == {'FINISHED'}
    grupos['Exportar'].is_visible = False
    poses = rig.pose.bones

    def alvo(nome, tipo, dest):
        c = poses[nome].constraints.new(tipo)
        c.target, c.subtarget = rig, dest
        return c

    for h in JUNTAS:
        n = NOMES[h]
        alvo(n, 'COPY_TRANSFORMS', 'FK.'+n)
    controla(rig, 'pomo', 0., 'Fixar o alvo de IK da mão esquerda à empunhadura direita')
    ligar(rig, alvo('Mao.L', 'COPY_TRANSFORMS', 'Pomo'), 'pomo')
    for lado, suf in [('left', 'L'), ('right', 'R')]:
        for cadeia, baixo, fim, controle, polo in [
                ('perna', 'LowerLeg', 'Foot', 'Pe', 'Joelho'),
                ('braco', 'LowerArm', 'Hand', 'Mao', 'Cotovelo')]:
            ultimo, dest = 'FK.'+NOMES[lado+baixo], controle+'.'+suf
            k = 'ik_'+cadeia+'_'+suf
            controla(rig, k, 0., 'Interpolar de FK a IK sem estirar os ossos')
            c = alvo(ultimo, 'IK', dest)
            c.chain_count, c.use_stretch, c.iterations = 2, False, 80
            c.pole_target, c.pole_subtarget = rig, polo+'.'+suf
            # Roll calibrado na cadeia real de Iara. O leve arco de repouso de
            # cada tíbia aponta para trás. Usar só o eixo X local inverte o joelho.
            polos = {'perna': (-140., -40.), 'braco': (-158., -22.)}
            c.pole_angle = math.radians(polos[cadeia][suf == 'R'])
            ligar(rig, c, k)
            ligar(rig, alvo('FK.'+NOMES[lado+fim], 'COPY_ROTATION', dest), k)
    bpy.context.view_layer.update()
    return rig


def gravar_pose(rig, f, rota, raiz):
    """Amostra de FK já resolvida. IK nativa pode ser ligada por membro ao editar."""
    for h in JUNTAS:
        p = rig.pose.bones['FK.'+NOMES[h]]
        e = p.bone.matrix_local.to_quaternion().inverted() @ B
        q = e @ rota.get(h, I) @ e.inverted()
        q.make_compatible(p.rotation_quaternion)
        p.rotation_quaternion = q
        p.keyframe_insert('rotation_quaternion', frame=f)
        if h == 'hips':
            p.location = e @ (raiz - OFF[h])
            p.keyframe_insert('location', frame=f)


def ler_pose(obj):
    globais, locais = {}, {}
    for h in JUNTAS:
        p = obj.pose.bones[NOMES[h]]
        q = B.inverted() @ p.matrix.to_quaternion() @ p.bone.matrix_local.to_quaternion().inverted() @ B
        globais[h] = q.normalized()
        locais[h] = globais.get(PAI.get(h), I).inverted() @ globais[h]
    return locais, B.inverted() @ obj.pose.bones['pelvis'].matrix.translation


def amostrar(rig, nome, final):
    cena = bpy.context.scene
    cena.frame_start, cena.frame_end = 0, final
    acao = rig.animation_data.action
    acao.name, acao.use_fake_user = nome, True
    quadros = []
    for f in range(final+1):
        cena.frame_set(f)
        quadros.append(ler_pose(rig.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    return quadros


def glb(destino, tomadas):
    """Escreve só a hierarquia e canais aceitos pelo carregador, sem roll do editor."""
    dados = bytearray()
    j = dict(asset=dict(version='2.0', generator='Veyrath · Iara v2'), scene=0, scenes=[dict(nodes=[0])],
             nodes=[], animations=[], accessors=[], bufferViews=[])
    for h in JUNTAS:
        no = dict(name=NOMES[h], translation=list(OFF[h]))
        if FILHOS[h]:
            no['children'] = [JUNTAS.index(c) for c in FILHOS[h]]
        j['nodes'].append(no)

    def canal(valores, tipo):
        a = np.asarray(valores, dtype='<f4')
        assert np.all(np.isfinite(a))
        v = dict(buffer=0, byteOffset=len(dados), byteLength=a.nbytes)
        dados.extend(a.tobytes())
        j['bufferViews'].append(v)
        j['accessors'].append(dict(bufferView=len(j['bufferViews'])-1, componentType=5126,
                                   count=len(a), type=tipo, min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist()))
        return len(j['accessors'])-1

    for nome, poses in tomadas.items():
        amostras = [codificar(*pose) for pose in poses]
        t = canal([[f/FPS] for f in range(len(poses))], 'SCALAR')
        anim = dict(name=nome, channels=[], samplers=[])
        j['animations'].append(anim)

        def trilha(i, prop, valores, tipo):
            saida = canal(valores, tipo)
            anim['channels'].append(dict(sampler=len(anim['samplers']), target=dict(node=i, path=prop)))
            anim['samplers'].append(dict(input=t, output=saida, interpolation='LINEAR'))

        trilha(0, 'translation', [list(v) for _, v in amostras], 'VEC3')
        for i, h in enumerate(JUNTAS):
            a = np.array([[q[h].x, q[h].y, q[h].z, q[h].w] for q, _ in amostras])
            for k in range(1, len(a)):
                if a[k-1].dot(a[k]) < 0:
                    a[k] *= -1
            trilha(i, 'rotation', a, 'VEC4')
    j['buffers'] = [dict(byteLength=len(dados))]
    b = json.dumps(j, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    b += b' '*(-len(b)%4)
    destino = Path(destino)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(struct.pack('<4s4I', b'glTF', 2, 28+len(b)+len(dados), len(b), 0x4e4f534a)
                        + b + struct.pack('<II', len(dados), 0x004e4942) + dados)
    teste, binario = ler(destino)
    assert len(binario) == len(dados) and len(teste['animations']) == len(tomadas)


def testar_controles(rig):
    """Um fechamento a duas mãos, liberação do pomo e rolagem nos três apoios."""
    def atualizar():
        rig.update_tag()
        bpy.context.view_layer.update()
        return fk(*ler_pose(rig.evaluated_get(bpy.context.evaluated_depsgraph_get())))

    def alvo(nome, pos, q=I):
        p = rig.pose.bones[nome]
        p.matrix = Matrix.LocRotScale(B @ pos, B @ q @ B.inverted() @ p.bone.matrix_local.to_quaternion(), None)

    for k in ['ik_braco_R', 'ik_braco_L', 'pomo']:
        rig[k] = 1.
    atualizar()
    cabo, fio = V((-.042, 1.16, .372)), eixos(V((-.2, .4, 1)), V((0, 1, -.4)))
    alvo('Mao.R', cabo + fio @ palma().translation, fio @ palma().to_quaternion())
    pos, roto = atualizar()
    erro = 0.
    for lado in ['right', 'left']:
        m = palma(lado == 'left')
        chave = lado+'Hand'
        erro = max(erro, (pos[chave] - cabo - fio @ m.translation).length)
        assert abs(roto[chave].dot(fio @ m.to_quaternion())) > .99999
    assert erro < .001
    rig['pomo'] = 0.
    atualizar()
    solta = V((.33, 1.17, .16))
    alvo('Mao.L', solta)
    assert (atualizar()[0]['leftHand']-solta).length < .001
    for k in ['ik_braco_R', 'ik_braco_L']:
        rig[k] = 0.
    for suf in 'RL':
        rig.pose.bones['Mao.'+suf].matrix_basis = Matrix.Identity(4)
    for base in ('Calcanhar', 'Planta', 'Ponta'):
        apoio = rig.pose.bones[base+'.R']
        apoio.rotation_quaternion = Q((1, 0, 0), math.radians(8))
        atualizar()
        pe = rig.pose.bones['Pe.R']
        d = pe.bone.head_local - apoio.bone.head_local
        assert (pe.head - apoio.head - apoio.rotation_quaternion @ d).length < .0001
        apoio.rotation_quaternion = I
        atualizar()
    return erro


def prova(saida, salvar=False):
    rig = montar()
    erro_cabo = testar_controles(rig)
    # Uma reverência curta. O quadril inicia o gesto e a cabeça é a última a subir.
    for lado in 'LR':
        rig['ik_perna_'+lado] = 1.
    rig.update_tag()
    # Primeiro recolhe o braço ao peito, depois dobra no quadril para saudar.
    # O braço livre recua e a mão direita só volta à coxa depois do olhar.
    for f, z, y, giro, dobra, peito, olhar, livres, mao in [
            (0, 0, -.019, 0, 0, 0, -2, 71, 0),
            (7, -.006, -.023, -5, -2, 0, -1, 70, .32),
            (14, -.028, -.034, -8, 8, 5, 1, 68, .9),
            (23, -.081, -.056, -5, 27, 9, 8, 62, 1),
            (29, -.087, -.059, -4, 29, 10, 12, 59, 1.02),
            (34, -.081, -.054, -4, 27, 10, 12, 59, 1),
            (48, -.015, -.025, -1, 3, 2, 6, 70, .83),
            (57, .002, -.016, 1, -1, 0, -3, 72, .23),
            (66, 0, -.019, 0, 0, 0, -2, 71, 0)]:
        r = dict(hips=Y(giro) @ X(dobra), spine=X(peito*.45), chest=X(peito*.55),
                 neck=X(olhar*.58), head=Y(-giro*.6) @ X(olhar*.42),
                 leftUpperArm=X(-dobra*.23) @ Z(-livres), leftLowerArm=Y(-14+mao*6),
                 rightShoulder=Y(8*mao), rightUpperArm=Z(72).slerp(
                     Q((.86053, .04774, .15428, .48312)).normalized(), min(1, mao)),
                 rightLowerArm=Y(21).slerp(Q((.4749, -.00428, .87956, -.02868)).normalized(),
                                           min(1, mao)) @ X(-45*mao),
                 rightHand=I.slerp(X(45) @ Q((.80403, -.49802, .06756, .31773)).normalized(), min(1, mao)))
        gravar_pose(rig, f, r, OFF['hips']+V((.002*giro, y, z)))
    poses = amostrar(rig, 'Saudacao', 66)
    pasta = Path(saida)
    glb(pasta / 'v2_prova.glb', {'Saudacao': poses})
    esperado = [dict(hips=list(p), q={h: [q.x, q.y, q.z, q.w] for h, q in r.items()}) for r, p in poses]
    (pasta / 'esperado.json').write_text(json.dumps(esperado), encoding='utf8')
    if salvar:
        assert bpy.ops.wm.save_as_mainfile(filepath=str(pasta.absolute()/'controles.blend')) == {'FINISHED'}
    plantas = [[(fk(r, p)[0][s+'Foot'] - REPOUSO[s+'Foot']).length for r, p in poses] for s in ('left', 'right')]
    avanco = min(fk(r, p)[0][lado+'LowerLeg'].z for lado in ['left', 'right'] for r, p in poses)
    assert avanco > .04 and max(map(max, plantas)) < .001, (avanco, plantas)
    return dict(blender=bpy.app.version_string, fps=FPS, kneeMinZ=avanco, gripErrorM=erro_cabo, bones=len(rig.data.bones), deform=sum(b.use_deform for b in rig.data.bones),
                frames=len(poses), footErrorM=max(map(max, plantas)), bytes=(pasta/'v2_prova.glb').stat().st_size)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    print('@@JSON@@'+json.dumps(prova(args[0], '--salvar' in args)))
