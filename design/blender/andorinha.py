"""Andorinha • casco de tabuado trincado, roda de cabos e cofre do cais."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import costao as a
from costao import *
from math import atan2,hypot
gold='edb452';brass='b77037';rim='ffe1a0';blue='14344a';lagoon='087b80';sea='34c4ad';red='e74736';wine='82283c';dark='422537';rope='ebbc7c'
def kit():
    global cedar,metal,painted,lit
    if not all((studio/p).exists() for p in ('cedro.jpg','cedro_n.jpg')):timber()
    start();cedar=timbermat(a.doc,a.buf);metal=pigment('Latão escovado',.42,.36);painted=pigment('Laca');lit=pigment('Âmbar',0,.4,'f99437')
def stick(m,c,P,r,n=8,axis=None,smooth=True):
    if not axis:axis=np.eye(3)[np.argmin(abs(vec(P[-1])-P[0]))].tolist()
    if np.isscalar(r):r=[r]*len(P)
    mesh(m,c,pathmesh(P,r,n=n,axis=axis),'wood' if m==cedar else None,smooth)
def ring(m,c,pt,r,d,n=32,plane='z',ratio=1):
    P=[]
    for t in np.linspace(0,tau,n+1):
        x,y=r*cos(t),r*ratio*sin(t)
        P.append(vec(pt)+({'z':(x,y,0),'y':(x,0,y),'x':(0,x,y)}[plane]))
    stick(m,c,P,d,7,{'z':(0,0,1),'y':(0,1,0),'x':(1,0,0)}[plane])
def turn(m,c,x,z,profile,n=12):
    mesh(m,c,loft([oval(x,h,z,r,r,n) for h,r in profile]),'wood' if m==cedar else None,True)
def strip(m,c,lines,uv=None):
    n=len(lines[0]);f=[]
    for j in range(len(lines)-1):
        for i in range(n-1):
            k=j*n+i;f.extend([(k,k+1,k+n),(k+1,k+1+n,k+n)])
    mesh(m,c,([p for line in lines for p in line],f),uv)
def plate(m,c,P,r=.004):
    pts=vec(P);o=pts.mean(0);o[2]+=r
    mesh(m,c,([*P,o],[(k,(k+1)%len(P),len(P)) for k in range(len(P))]))
def boat():
    kit()
    # Each station defines half breadth, rocker and sheer at the gunwale.
    rows=[(-2.58,.35,.34,.29),(-2.32,.667,.16,.15),(-1.92,.846,.06,.082),(-1.41,.962,.021,.031),(-.87,1.016,.004,.008),(-.33,1.035,0,0),(.31,1.029,.01,.012),(.89,.955,.037,.056),(1.42,.798,.086,.13),(1.87,.588,.147,.223),(2.26,.357,.24,.347),(2.56,.136,.36,.534),(2.73,.034,.445,.688)]
    def hull(s,k,y,w,lip=0):
        z,b,r,h=rows[k]
        return (s*(b*w+lip),y+r+(h-r)*max(0,y+.33),z)
    planks=[(-.39,.12),(-.28,.57),(-.134,.779),(.036,.9),(.207,.963),(.369,.994),(.519,1),(.62,.976)]
    N=len(rows)
    for s in [-1,1]:
        for j,((y,w),(Y,W),c) in enumerate(zip(planks,planks[1:],['482737','623044','8c4133','ac5638','b46c41','915035','653442'])):
            lines=[[hull(s,k,yy,ww,d) for k in range(N)] for yy,ww,d in [(y,w,.014),(Y-.018,W,.002),(Y,W,-.004)]]
            strip(cedar,c,lines,[(z/3.85+j*.23,.19*j+t) for t in [0,.121,.134] for z,*_ in rows])
            stick(painted,dark,lines[0],.009,5,(0,1,0))
        # Lacquer band, hand-laid sheer stripe, ribbed inwale
        for y,Y,w,W,c,m in [(.365,.515,.995,1,lagoon,painted),(.507,.546,1,1,gold,metal),(.331,.367,.992,.996,rim,painted),(.073,.117,.924,.948,red,painted)]:
            strip(m,c,[[hull(s,k,v,b,.019) for k in range(N)] for v,b in [(y,w),(Y,W)]])
        strip(cedar,'9d5536',[[hull(s,k,v,b,-.046) for k in range(N)] for v,b in [(.63,.976),(.295,.974),(.08,.916)]],'wood')
        for y,d,c,m in [(.617,.061,blue,painted),(.661,.024,gold,metal),(.635,.018,sea,painted)]:
            stick(m,c,[hull(s,k,y,.973,.046 if c==sea else 0) for k in range(N)],d,8,(0,1,0))
        for k in range(1,11):
            stick(cedar,'e2a464',[hull(s,k,v,b,-.075) for v,b in [(.24,.904),(.37,.99),(.584,.979)]],.035,7,(0,0,1))
            x,y,z=hull(s,k,.445,1,.028)
            stick(metal,gold,[(x-s*.026,y,z),(x+s*.014,y,z),(x+s*.022,y,z)],[.042,.043,.021],8)
        # Sweep of a gilded flying fish on the bow.
        for j in range(3):
            path=[hull(s,k,.375+.056*j+.015*(k-8),1,.052) for k in range(7+j,13)]
            stick(metal,rim if j==1 else gold,path,np.linspace(.004,.023,len(path)),6,(0,1,0))
        for k in (2,7):
            x,y,z=hull(s,k,.665,.975)
            turn(metal,brass,x,z,[(y-.07,.057),(y+.07,.037),(y+.092,.078),(y+.114,.071)])
            for j in range(3):ring(painted,rope,(x,y+j*.019,z),.047,.01,14,'y')
        # Stowed sweeps in the rowlocks
        P=[(s*x,y,z) for x,y,z in [(.79,.625,-1.98),(.865,.675,-1.54),(.904,.71,-1.18),(.916,.696,.49),(.849,.72,1.37)]]
        stick(cedar,'da9853',P,[.028,.034,.031,.028,.037],9,(0,1,0))
        mesh(cedar,'d77c3b',pathmesh(P[:3],[.089,.103,.028],[.021,.026,.029],9),'wood')
        for z in [-1.18,.48]:
            for k in range(4):ring(painted,rope,(s*.91,.707,z+k*.02),.04,.012,12)
    # Brightwork closes the stern, keel and lifted prow.
    for k in [0,N-1]:
        strip(cedar,'864431',[[hull(s,k,y,w) for s in [-1,1]] for y,w in planks],'wood')
        stick(metal,gold,[hull(s,k,.625,.98) for s in [-1,1]],.041)
    strip(cedar,'402838',[[hull(s,k,-.39,.12) for k in range(N)] for s in [-1,1]],'wood')
    # Carvel deck fitted to each station, narrow caulked seams, no centre post near the pilot.
    for j in range(11):
        X=[-1+2*j/11+.004,-1+2*(j+1)/11-.004]
        for base,top in [(-.009,False),(0,True)]:
            L=[[(q*w*.936,.31+base+max(0,h-.12)*.88,z) for z,w,r,h in rows] for q in (X if top else [X[0]-.005,X[1]+.005])]
            if not top and j>0:continue
            if not top:L=[[(q*w*.94,.299+max(0,h-.12)*.88,z) for z,w,r,h in rows] for q in [-1,1]]
            strip(cedar,['dca15a','e4ad68','cd884f','eda960'][j%4] if top else '4f2932',L,[(z/3.2+j*.17,q*.65) for q in X for z,*_ in rows])
    # Triangular raised foredeck
    for k in range(8,12):
        z,b,_,h=rows[k];Z,B,_,H=rows[k+1]
        for j in range(3):
            lines=[]
            for u in [j/3+.004,(j+1)/3-.004]:
                w=(b+(B-b)*u)*.951
                lines.append([(s*w,.565+h+(H-h)*u,z+(Z-z)*u) for s in (-1,1)])
            strip(cedar,['dd9453','c8804d','db914f'][j],lines,'wood')
    strip(cedar,'905038',[[(-.755,y,1.42),(.755,y,1.42)] for y in [.32,.694]],'wood')
    # Raked cutwater with twin lacquered swallow feathers.
    stick(cedar,'713744',[(0,.05,2.7),(0,.8,2.73),(0,1.33,2.768),(0,1.53,2.69),(0,1.64,2.52)],[.052,.082,.1,.073,.024],10,(1,0,0))
    for s in [-1,1]:
        for j,c in enumerate([blue,lagoon,gold]):
            P=[(s*.036,1.16+.07*j,2.73),(s*.142,1.26+.093*j,2.54),(s*(.225-.029*j),1.34+.12*j,2.26),(s*(.339-.071*j),1.49+.128*j,2.03+.105*j)]
            mesh(painted,c,pathmesh(P,[.028,.04,.028,.002],[.04,.089,.062,.002],8,(1,0,0)))
    stick(metal,gold,[(0,.23,2.762),(0,.89,2.813),(0,1.36,2.846),(0,1.524,2.748),(0,1.64,2.528)],[.02,.025,.034,.042,.016],7,(1,0,0))
    # Rope coil and painted transverse thwart.
    for j in range(5):ring(painted,rope,(-.393,.335+.011*(j%2),.218),.088+j*.036,.02,29,'y',1.24)
    for z in [.802,1.009]:
        profile=[(-.094,-.037),(.094,-.037),(.102,-.027),(.102,.029),(.09,.038),(-.09,.038),(-.102,.028),(-.102,-.027)]
        mesh(cedar,'df924f',loft([[(s*.922,.573+y,z+dz) for dz,y in profile] for s in (1,-1)]),'wood')
    # Wheel and binnacle. Hand span matches brisa.helm, standing on the aft planks.
    z=-.704
    turn(cedar,'803832',0,z+.136,[(.31,.173),(.361,.176),(.435,.113),(.935,.081),(1.12,.104),(1.414,.086),(1.47,.04)],10)
    for h in [.392,1.067,1.386]:turn(metal,gold,0,z+.136,[(h,.116),(h+.035,.116)])
    cy=1.423
    for j in range(8):
        t=tau*j/8
        P=[(r*cos(t),cy+r*sin(t),z) for r in [.036,.172,.236,.286,.303]]
        stick(cedar,'9e4f28',P,[.021,.012,.018,.021,.01],8,(0,0,1))
        stick(metal,gold,P[3:],.019,8,(0,0,1))
    ring(cedar,'8d4231',(0,cy,z),.218,.027,40)
    ring(metal,gold,(0,cy,z-.023),.219,.007,40)
    stick(metal,gold,[(0,cy,z-.057),(0,cy,z-.022),(0,cy,z+.189)],[.05,.075,.059],10)
    stick(painted,sea,[(0,cy,z-.078),(0,cy,z-.055)],[.017,.046],8)
    # Port lantern, hood, suspension and forked wind ribbons.
    x=.49;z=-2.21
    stick(cedar,'914a32',[(x,.37,z),(x,1.61,z),(x,1.916,z+.06)],[.053,.035,.021])
    stick(metal,brass,[(x,1.654,z-.08),(x,1.78,z+.05),(x,1.82,z+.38),(x,1.783,z+.45)],[.023,.031,.025,.01])
    ring(metal,gold,(x,1.727,z+.369),.081,.009,16,'x')
    turn(lit,'fece71',x,z+.369,[(1.271,.076),(1.34,.141),(1.54,.141),(1.64,.085)],10)
    for h,r in [(1.259,.106),(1.352,.143),(1.532,.143),(1.62,.17)]:
        turn(metal,brass,x,z+.369,[(h,r),(h+.023,r+.004),(h+.049 if h>1.6 else h+.027,.082 if h>1.6 else r)])
    for k in range(6):
        t=tau*k/6
        stick(painted,blue,[(x+r*sin(t),h,z+.369+r*cos(t)) for r,h in [(.088,1.274),(.143,1.35),(.144,1.546),(.103,1.64)]],.011,5,(1,0,0))
    for j,c in enumerate([red,gold]):
        strip(painted,c,[[(x+.1*sin(u*5)+u*.27,1.86-.27*u-.091*j+v*.088*(1-u*.98)+.062*sin(u*7),z+.041-u*(.545-j*.14)) for u in np.linspace(0,1,11)] for v in [0,1]])
    node('Andorinha',24000)
    (OUT/'boats').mkdir(exist_ok=True);save(OUT/'boats/andorinha.glb',a.doc,a.buf)
    dump('world/boats.json',dict(model='assets/boats/andorinha.glb',length=5.52,width=2.13,seat=[0,.31,-1.16],speed=9.6,acceleration=3.85,turnSpeed=1.26,licenseNpc='agulhas/barqueiro',boats=[dict(position=[x,z],rotation=r) for x,z,r in [(-125.8,395.62,-78),(-114.1,395.67,78),(-285,387,-71),(-30,353,71),(164,348,77),(406,349.45,-60)]]))
def chest():
    kit()
    def shell(x,w,rad,m,c):
        def curve(x):
            return [(x,.014,-rad),(x,.014,rad)]+[(x,.37+rad*.82*sin(t),rad*cos(t)) for t in np.linspace(0,pi,13)]
        def planks(p,n):
            x,y,z=p.transpose(2,0,1)
            side=(abs(n[:,0])>.9)[:,None]
            return np.stack([np.where(side,z,x)/1.95,np.where(side,-y,np.where(y>.369,np.arctan2(y-.37,z)*.23+.37,y))/.92],axis=2)
        mesh(m,c,loft([curve(x-w/2),curve(x+w/2)]),planks if m==cedar else None)
    shell(0,.93,.264,cedar,'ce753d')
    for x in [-.421,-.269,.269,.421]:
        shell(x,.061,.275,painted,blue)
        for s in [-1,1]:shell(x+s*.027,.012,.279,metal,gold)
    for s in [-1,1]:
        for h,r,c in [(.058,.03,brass),(.339,.026,blue),(.374,.011,gold)]:
            stick(metal,c,[(-.471,h,s*.265),(.471,h,s*.265)],r,6)
        for j in (range(1,6) if s==1 else ()):
            t=pi*j/6
            stick(painted,dark,[(-.462,.37+.216*sin(t),.264*cos(t)),(.462,.37+.216*sin(t),.264*cos(t))],.004,5)
        for x in [-.42,-.268,.268,.42]:
            for y in [.123,.289,.417]:stick(metal,gold,[(x,y,s*.266),(x,y,s*.292)],[.02,.012],7)
        ring(metal,brass,(s*.48,.246,0),.077,.013,16,'x')
        stick(metal,gold,[(s*.45,.321,0),(s*.497,.321,0)],.027,8)
    for c,r,z in [(gold,.146,.294),(blue,.116,.306),(sea,.065,.316)]:
        plate(metal if c==gold else painted,c,[(r*sin(t),.337+r*cos(t),z) for t in np.arange(4)*pi/2],.018)
    node('Cofre',6000);save(OUT/'props/cofre.glb',a.doc,a.buf)
if __name__=='__main__':boat();chest()
