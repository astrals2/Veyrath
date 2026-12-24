"""Três estudos de espada para Iara. Blender -b --factory-startup -P ferraria.py -- <pasta> [--salvar]."""
from math import sin, cos, pi
from pathlib import Path
import argparse
import json
import sys

import bpy
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from laminadora import Chapa, pigmento, elipse, intervalo, bisel, exportar
from filigrana import ACO, FIO, OURO, COURO, LUZ, LACA, tranca, pomo, plumagem, cartografia

# A posição do pulso e o intervalo entre as mãos são os mesmos nos três estudos.
FIM = dict(pena=645., compasso=614., brasa=598.)
INICIO, CURTA = -221., 346.
PALETAS = {
    'pena': ('303363', 'd9f7ff', 'eba655', '126867', '54edfb', '151934'),
    'compasso': ('426481', 'fff3ce', 'ecad53', '793636', '65fabe', '193e53'),
    'brasa': ('382331', 'f7a24b', 'b95930', '421f2e', 'ffdb61', '1a162a'),
}
MATERIAIS = [('Aço de anil', .65), ('Gume de lua', .82), ('Ouro de bordo', .85),
             ('Couro de maré', .04), ('Tinta polar', .05), ('Laca noturna', .2)]


def guia(nome, t):
    """Centro, meia largura e espessura. A ponta da pena fecha sobre o eixo da escrita."""
    if nome == 'pena':
        return -19*sin(pi*t), np.interp(t, [0, .08, .6, .784, .86, .94, 1], [21.5, 18, 16, 23, 19, 11, 1.8]), 5.7-2.8*t
    if nome == 'compasso':
        return 0, np.interp(t, [0, .1, .72, .9, 1], [30, 25, 24, 19, 1]), 6-3*t
    y = np.interp(t, [0, .1, .34, .7, .88, .95, 1], [0, 2, -4, 0, 5, 3, 0])
    return y, np.interp(t, [0, .1, .34, .68, .71, .75, .87, .9, 1], [34, 29, 31, 37, 34, 42, 43, 40, 1.5]), 9-3*t


def lamina(m, nome, detalhe):
    # Duas peles, dorso e gume. O canal de tinta é parte das próprias faces.
    # Na pena as faces centrais cedem lugar a uma abertura real, com paredes internas.
    pena, brasa = nome == 'pena', nome == 'brasa'
    passos = 48 if detalhe else 23
    ts = sorted(set(intervalo(0, 1, passos) + ([.75, .765, .785, .803, .94, .98] if pena else [])))
    ts = [t for i, t in enumerate(ts) if i == 0 or t-ts[i-1] > .002]
    inicio_fenda = ts.index(.765) if pena else len(ts)
    frente, tras = [], []
    for i, t in enumerate(ts):
        centro, a, b = guia(nome, t)
        x = INICIO + t*(FIM[nome]-INICIO)
        if brasa:
            k = .29 + .21*sin(56*t) + .04*cos(t*21)
        else:
            k = .13 if pena else 0.
        d = .086 if pena else .065
        if pena:
            d = np.interp(t, [0, .73, .765, .785, .803, .86, .98, 1], [.089, .074, .057, .25, .16, .06, .105, .29])
        faixa = [(-1, .068), (-.765, .63), (-.62, .91), (k-d-.136, 1), (k-d-.046, .97),
                 (k-d, .865), (k+d, .865), (k+d+.046, .97), (.78, .97), (.947, .64), (1, .12)]
        if nome == 'compasso':
            faixa = [(-1, .08), (-.72, .7), (-.65, .94), (-.31, .97), (-.12, 1),
                     (-.07, .91), (.07, .91), (.12, 1), (.65, .94), (.72, .7), (1, .08)]
        for sinal, face in [(1, frente), (-1, tras)]:
            face.append([m.ponto((x, centro+y*a, sinal*z*b)) for y, z in faixa])
    for i in range(len(ts)-1):
        aberto = i >= inicio_fenda
        for j in range(10):
            if j == 5 and aberto:
                continue
            cor = [FIO, FIO if brasa else ACO, ACO, ACO, LACA, LUZ, LACA, ACO, ACO, OURO][j]
            if nome == 'compasso' and j >= 8:
                cor = FIO
            if brasa and j == 9:
                cor = LACA
            for face in [frente, tras]:
                m.face(cor, face[i][j], face[i+1][j], face[i+1][j+1], face[i][j+1])
        for j in ([0, 5, 6, 10] if aberto else [0, 10]):
            m.face(FIO if j == 0 else LUZ if j in (5, 6) else ACO, frente[i][j], tras[i][j], tras[i+1][j], frente[i+1][j])
    for i in [0, -1] + ([inicio_fenda] if pena else []):
        for j in range(10):
            if (i == inicio_fenda and j != 5) or (i == -1 and pena and j == 5):
                continue
            m.face(FIO if i != inicio_fenda else LUZ, frente[i][j], frente[i][j+1], tras[i][j+1], tras[i][j])


def guarda(m, nome, detalhe):
    if nome == 'pena':
        # Uma asa que sobe na direção do bico e outra que protege os nós dos dedos.
        for lado in [1, -1]:
            caminho = []
            for u in intervalo(0, 1, 20 if detalhe else 9):
                x = -242 + lado*(48*u**1.65 - 12*sin(pi*u))
                y = lado*(10+83*u)
                caminho.append((x, y, 0, 9.9*(1-u**1.75)+1.6, 9.6*(1-u**2)+1.2))
            m.friso(caminho, OURO)
        for s in [-1, 1]:
            m.selo(-242, 0, s*16, 13.7 if detalhe else 18, 24, 4, OURO, 4)
            if not detalhe:
                m.selo(-242, 0, s*20, 10, 16, 3, LUZ, 4)
    elif nome == 'compasso':
        # Limbo graduado aberto para a ponta.
        def x(ang):
            return -175 - 88*cos(ang)
        for k in (1, -1):
            m.friso([(x(ang), 102*sin(ang), k*13, 5.1, 4.6) for ang in intervalo(-1.35, 1.35, 32)], OURO)
            for ang in intervalo(-1.31, 1.31, 16):
                y = 102*sin(ang)
                m.friso([(x(ang), y, k*13, 2, 2.4), (x(ang)+cos(ang)*10, y-9*sin(ang), k*13, 1.6, 2.3)], FIO, 6)
        m.aro(-243, 15, 84, 16, ACO, c=4, n=8, expo=.89)
        for s in [-1, 1]:
            m.selo(-241, 0, s*16, 17, 17, 7, OURO, 12)
            m.selo(-241, 0, s*22, 8, 15, 5, LUZ, 4)
    else:
        m.perfil([[(x, y, z) for y, z in bisel(a, b, c)] for x, a, b, c in
                  [(-264, 50, 16, 7), (-255, 58, 23, 9), (-245, 68, 23, 7), (-227, 69, 14, 5)]], LACA)
        for s in [-1, 1]:
            m.friso([(-250, 39*s, 0, 15, 18), (-246, 74*s, 0, 16, 15), (-208, 88*s, 0, 6, 7)], OURO)
            m.selo(-248, 0, s*20, 19, 25, 7, LUZ, 4)


def empunhadura(m, detalhe):
    # Uma superfície do pomo ao colar. As guarnições não têm tampas escondidas no couro.
    secoes = [(-514, 2, 2, LUZ), (-501, 13, 10, LUZ), (-494, 13, 10, LUZ),
              (-488, 10, 8, OURO), (-486, 16, 13, OURO), (-484, 18.5, 15, OURO),
              (-473, 18.5, 15, OURO), (-470, 15, 11, COURO), (-460, 14.3, 10.7, COURO),
              (-371, 13.7, 10.2, COURO), (-280, 14.6, 10.7, COURO), (-262, 15, 11, OURO),
              (-260, 18, 14, OURO), (-254.5, 18, 14, LACA), (-251, 25, 17, LACA),
              (-236, 25, 17, OURO), (-234, 26, 16, OURO), (-228, 25, 15, OURO),
              (-225, 22, 11.5, OURO), (-218, 22, 11.5, OURO), (-216, 20, 10, OURO)]
    n = 20 if detalhe else 16
    if detalhe:
        secoes = [(-487, 11, 8.5, OURO), *secoes[4:7], *secoes[12:-3],
                  (-225, 24.4, 11.8, OURO), (-218, 23.5, 11.8, OURO), (-216, 20, 10, OURO)]
    aros = [elipse(x, 0, 0, a, b, n, 1 if x < -254 else .76, pi/n) for x, a, b, _ in secoes]
    cores = [[cor]*n for x, a, b, cor in secoes]
    if detalhe:
        couro, fios = tranca(n)
        aros[4:4] = couro
        cores[4:4] = fios
    m.perfil(aros, lambda i, j: cores[i][j], tampas=OURO)


def bainha(m, nome, detalhe):
    # Longarina vazada sem faces sobrepostas na boca. Fundo fechado 5 mm após a ponta.
    n = 16 if detalhe else 12
    a = dict(pena=24, compasso=30, brasa=43)[nome]
    b = dict(pena=6, compasso=6, brasa=9)[nome]
    secoes = []
    def aro(x, y, r, h, material):
        secoes.append((elipse(x, y, 0, r, h, n, .68, pi/n), material))
    aro(351, 0, a+1, b+2, LACA)
    ts = intervalo(0, 1, 24 if detalhe else 14)
    for t in reversed(ts):
        # A boca acolhe o colar e o primeiro trecho dá folga ao relevo da rosa.
        h = (6 if t == 0 else 2.55 if t < .057 else 0) if detalhe else 0
        aro(INICIO+t*(CURTA-INICIO), guia(nome, t)[0], a+2.6, b+3+h, LACA)
    f = 6 if detalhe else 0
    aro(-224, 0, a+2.6, b+3+f, OURO)
    aro(-227, 0, a+4, b+5+f, OURO)
    aro(-227, 0, a+8, b+9+f*.67, OURO)
    aro(-224, 0, a+10, b+11+f*.62, OURO)
    aro(-206, guia(nome, .026)[0], a+10, b+11, OURO)
    aro(-203, guia(nome, .032)[0], a+6, b+7, LACA)
    for t in ts:
        x = INICIO+t*(CURTA-INICIO)
        if -199 < x < 333:
            aro(x, guia(nome, t)[0], a+6, b+7, LACA)
    aro(336, 0, a+6, b+7, OURO)
    aro(340, 0, a+8, b+9, OURO)
    aro(353, 0, a+8, b+9, OURO)
    aro(360, 0, a+6, b+8, OURO)
    aro(380, 0, 10, 8, OURO)
    aro(384, 0, 4, 3, OURO)
    def material(i, j):
        if i >= len(ts)+6 and secoes[i][1] == LACA and j in (1, 2, n-3, n-2):
            return COURO
        return secoes[i][1]
    m.perfil([a[0] for a in secoes], material, tampas=OURO)


def gerar(nome, pasta, detalhe, salvar):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tintas = [pigmento(n, cor, metal) for (n, metal), cor in zip(MATERIAIS, PALETAS[nome])]
    espada, estojo = Chapa('Katana', tintas), Chapa('Saya', tintas)
    lamina(espada, nome, detalhe)
    guarda(espada, nome, detalhe)
    empunhadura(espada, detalhe)
    bainha(estojo, nome, detalhe)
    if detalhe:
        assert nome == 'pena', 'O acabamento é da Pena'
        pomo(espada)
        plumagem(espada)
        cartografia(estojo, guia)
    def curta(x):
        return x if x < INICIO else INICIO + (x-INICIO)*(CURTA-INICIO)/(FIM[nome]-INICIO)
    objetos = [espada.construir(curta), estojo.construir()]
    return exportar(pasta, nome if not detalhe else 'v2_'+nome, objetos, salvar)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('pasta')
    p.add_argument('--modelo', choices=FIM)
    p.add_argument('--salvar', action='store_true')
    p.add_argument('--detalhe', action='store_true')
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:])
    nomes = [args.modelo] if args.modelo else ['pena'] if args.detalhe else FIM
    resultados = [gerar(n, args.pasta, args.detalhe, args.salvar) for n in nomes]
    print('@@JSON@@'+json.dumps(resultados, ensure_ascii=False))
