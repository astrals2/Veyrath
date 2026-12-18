"""Pintura UV de Iara. Pesponto, rosa dos ventos, seda cambiante e íris de maré."""
import numpy as np
from math import pi
def pigment(i,c,x,y):
    def mix(color,a):
        a=np.clip(a,0,1)[...,None]
        c[:]=c*(1-a)+a*color
    def spot(x,y,w,h):
        return np.exp(-((x/w)**2+(y/h)**2))
    if i==9:
        u=(abs(x-.5)-.25)/.116;v=(y-.5)/.26
        r=np.hypot(u,v);a=np.arctan2(v,u)
        mix([.06,.095,.234],.88)
        mix([.035,.58,.565],(v+.7)*.77)
        mix([.30,.99,.81],spot(u,v-.61,.79,.47))
        mix([.88,1,.66],np.exp(-((r-.78)/.11)**2)*np.maximum(0,v)*(.52+.34*np.cos(25*a+4*r)+.13*np.cos(53*a)))
        mix([.06,.085,.205],np.clip((r-.85)*7,0,.96))
        mix([.012,.067,.15],np.clip((.5-np.hypot(u*1.12,(v+.05)*.86))*16,0,1))
        mix([.07,.44,.53],spot(u,v-.39,.265,.15))
        mix([1,.92,.585],spot(u+.38,v-.38,.09,.09)*2)
        mix([1,1,1],(abs(u-.34)*1.65+abs(v+.26)<.17)*.95)
        mix([.78,1,1],spot(u-.54,v+.11,.043,.045)*2)
    elif i==11:
        u=abs(x-.5);v=y-.62
        mix([.88,.40,.42],.15*spot(u-.183,v,.071,.033))
        mix([1,.79,.67],.28*spot(u-.175,v-.02,.062,.018))
        for a,b in [(.142,.009),(.166,-.004),(.181,.016),(.208,.001),(.198,-.018),(.109,.02)]:
            mix([.69,.26,.18],.45*spot(u-a,v-b,.0034,.0031))
        mix([.89,.31,.35],.27*spot(u,y-.755,.045,.008))
        mix([1,.95,.80],.6*spot(u-.008,y-.676,.009,.004))
        mix([.54,.24,.34],.14*spot(u-.158,y-.487,.095,.031))
    elif i==15:
        # Dedos das luvas usam ilhas UV entre as pernas.
        mask=(y>.77)&(abs(x-.5)<.26)
        mix([.18,.105,.17],mask*.88)
        mix([.44,.23,.20],mask*(.24+.2*np.cos(x*160+y*16)))
        mix([.34,.25,.36],(y>.535)*(y<.65)*(.085+.042*np.sin(110*x+62*y)*np.cos(110*x-62*y)))
    elif i in (22,25):
        z=y+.033*np.cos(x*32)+.021*np.sin(244*x)
        c[:]*=(.88+.067*np.cos(x*652+y*3)+.034*np.sin(x*1251-y*5))[...,None]
        mix([1,1,1],.88*np.exp(-((z-.53)/.061)**2))
        c[:]*=1-.28*np.exp(-((z-.62)/.029)**2)[...,None]
        c[:]*=np.array([1.17,1.12,1.06])
    elif i==17:
        # Variação tonal nas pregas, fios de trama e costuras em ponto corrido.
        silk=np.sin(2*pi*x*16+1.4*np.cos(y*14))*.088+.054*np.sin(x*201-y*14)
        c[:]*=(1+np.where(y>.524,silk-.15*np.exp(-((y-.546)/.078)**2),silk*.38)
              +.012*np.sin(2800*x)*np.sin(3300*y))[...,None]
        sleeve=abs(x-.5)>.239
        mix([.86,.59,.25],sleeve*(abs(y-.398-.009*np.cos(122*x))<.0025)*.93)
        mix([1,.90,.61],sleeve*(abs(y-.444)<.002)*(np.sin(x*484)>.0)*.95)
        mix([1,.81,.38],(abs(y-.547)<.002)*(np.cos(x*480)>-.25)*.92)
        for k in range(2):
            u=(x*12+.5+k*.5)%1-.5;v=(y-.692-.055*k)*12
            d=np.abs(u)+np.abs(v)*.61
            mix([.93,.76,.38],(abs(d-.117)<.014)*.82)
            mix([1,.94,.68],(d<.05)*.96)
            mix([.58,.84,.7],(abs(v-.26+.085*np.cos(2*pi*u))<.014)*.38)
        u=(x*8+.5)%1-.5;v=(y-.811)*8
        mix([1,.81,.39],(abs(v+.16*np.cos(2*pi*u))<.012)*.82)
        mix([1,.83,.48],(abs(v+.21*np.cos(2*pi*u))<.007)*.62)
        mix([.8,.96,.8],(abs(v+.254*np.cos(2*pi*u))<.008)*(np.sin(x*740)>.0)*.7)

