"""Acabamento da Pena. Relevos e trançado, sem texturas ou materiais exclusivos."""
from math import sin, cos, pi

from laminadora import intervalo

# Ordem de tintas compartilhada pelas duas malhas em ferraria.
ACO, FIO, OURO, COURO, LUZ, LACA = range(6)


def rosa(m, x, y, z, raio, cor, luz, compr=1.0):
    """Rosa dos ventos lapidada, quatro pontos cardeais longos e quatro curtos."""
    sinal = 1 if z > 0 else -1
    aros = []
    for altura, fator in [(-1.35, .93), (.6, 1), (2, .72)]:
        aro = []
        for i in range(16):
            a = i*pi/8
            r = (1 if i % 4 == 0 else .61 if i % 2 == 0 else .265)*raio*fator
            aro.append((x + cos(a)*r*compr, y + sin(a)*r, z + sinal*altura))
        aros.append(aro)
    m.perfil(aros, cor)
    m.selo(x, y, z+sinal*1.82, .19*raio, .24*raio, 2.6, luz, 6)


def roda(m, x, y, z, a, b, largura, h, mat, n=24):
    m.friso([(x+a*cos(t), y+b*sin(t), z, largura, h) for t in intervalo(0, 2*pi, n)[:-1]], mat, 8, True)


def tranca(n):
    """Uma superfície contínua. As diagonais alternam altura a cada cruzamento."""
    aros, tintas = [], []
    for i, x in enumerate(intervalo(-470, -262, n*7)):
        aro, faixa = [], []
        for j in range(n):
            a = (j+.5)*2*pi/n
            d, e = a-2*pi*i/n, a+2*pi*i/n
            ad, ae = cos(d), cos(e)
            de = max(0, min(1, (ad-.58)*3.3))
            es = max(0, min(1, (ae-.58)*3.3))
            r = 14.35 + max(de*(1.25+.29*cos(a)), es*(1.25-.29*cos(a)))
            aro.append((x, r*cos(a), r*sin(a)))
            l = max(cos(d), cos(e+2*pi/n))
            rebite = i % (n//2) == 4 and j % (n//2) in (0, n//2-1)
            faixa.append(OURO if rebite else COURO if l > .62 else LACA)
        aros.append(aro)
        tintas.append(faixa)
    return aros, tintas


def pomo(m):
    # A agulha fica presa pelas pontas, deixando duas meias-luas vazias.
    roda(m, -503, 0, 0, 17.6, 19.8, 4, 6, OURO)
    m.selo(-503, 0, 0, 7.8, 18.8, 4.9, COURO, 4)
    for s in (-1, 1):
        m.selo(-503, 0, s*3.2, 5.4, 7.3, 3, LUZ, 4)


def plumagem(m):
    # Repetir a curva por dentro da asa. O ouro permanece exposto no limite e no bico.
    for lado in [1, -1]:
        for s in [-1, 1]:
            relevo = []
            for u in intervalo(.2, .92, 12):
                x = -242 + lado*(48*u**1.65 - 12*sin(pi*u))
                y = lado*(10+83*u)
                r = 9.6*(1-u*u)+1.2
                relevo.append((x, y, s*.89*r, (1-u)*7.3, 1.95-1.18*u))
            m.friso(relevo, COURO, 6)
            for u in (.3, .47, .625):
                x = -242 + lado*(48*u**1.65 - 12*sin(pi*u))
                y = lado*(10+83*u)
                m.selo(x, y, s*((9.6*(1-u*u)+1.2)*.89+1.04), 2.5-u, 4-u*2, 1.35, OURO, 4)
        # Um filete curto separado da asa, como o segundo vão entre as penas.
        m.friso([(-242+lado*x, y*lado, 0, r, r) for x, y, r in
                 [(-4, 20, 4.1), (-10, 31, 3.7), (-11, 43, 3.1), (-6, 56, 2.5), (4, 66, 1.6), (13, 70, .8)]], OURO)
    for s in (1, -1):
        m.selo(-242, 0, s*19.5, 14.2, 20.5, 3.2, LACA, 4)
        rosa(m, -242, 0, s*22.6, 16.7, OURO, LUZ, .72)
        # Filetes na base da lâmina, abertos para o canal.
        for lado in (1, -1):
            m.friso([(-214+t*92, -6.25*t+lado*(13.5*(1-t)**1.45+1.3), s*(5.18-.18*t),
                      1.15*(1-t)+.24, .7+.6*(1-t)) for t in intervalo(0, 1, 12)], OURO, 6)
        rosa(m, -189, -1.75, s*5.87, 8.1, OURO, LUZ, 1.94)


def cartografia(m, guia):
    def curva(x):
        return guia('pena', (x+221)/567)[0]
    # Fita de latão, duas linhas de latitude e a rosa que marca o ponto de suspensão.
    x0 = -114
    for s in (1, -1):
        y = curva(x0)
        roda(m, x0, y, s*12.9, 21, 21, 1.85, 1.8, OURO)
        rosa(m, x0, y, s*14.9, 23.8, OURO, LUZ, 1.85)
        for lado in (1, -1):
            m.friso([(x, curva(x)+lado*(7+10*sin(t*pi)**2), s*11.25,
                      1.35, 2.28) for t in intervalo(0, 1, 24) for x in [-94+420*t]], OURO, 6)
            # Duas ondas, em baixo relevo, na ponteira.
            m.friso([(x, curva(x)+lado*(4+14*t**1.4), s*11.81, .75+2*t,
                      1.2+.85*t) for t in intervalo(0, 1, 9) for x in [270+69*t]], OURO, 6)
            m.friso([(-204, lado*18-2, s*11, 2, 2.2), (-184, lado*16-4, s*11.5, 2.2, 2.1),
                     (-134, lado*6+y, s*12, 1.2, 1.6)], OURO, 6)
        for k in range(7):
            x = 45 + k*21
            a = (6.6 if k == 3 else 3.5 if k % 2 == 1 else 2.2)
            m.selo(x, curva(x), s*12.66, 1.65*a, a, 1.5, LUZ if k == 3 else OURO, 4)
