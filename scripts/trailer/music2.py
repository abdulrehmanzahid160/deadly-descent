# Music and sounds of the second video (the motorcade in the rain), made from scratch with the instruments of music.py: python music2.py track.wav
import os, sys, wave
import numpy as np
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'music.py'),encoding='utf8').read().split('# Chords, one each bar')[0].replace('T=29.0','T=27.6'); exec(src)
chords=[(50,57,62,65),(46,58,62,65),(53,57,60,65),(48,55,60,64)]; war=[(50,57,62,65),(46,58,62,65),(43,55,58,62)]
def siren(d,lo=620,hi=1180,rate=.62): x=t(d); hz=lo+(hi-lo)*(.5-.5*np.cos(2*np.pi*rate*x)); p=2*np.pi*np.cumsum(hz)/SR; return f('band',[500,3400],np.tanh(2.2*np.sin(p)+.5*np.sin(2*p)))
def rotor(d): x=t(d); return f('low',620,noise(d)+.8*np.sin(2*np.pi*52*x))*(.28+.72*(.5+.5*np.sin(2*np.pi*12.5*x))**3)
def rain(d): return f('high',1600,noise(d))*.5+f('band',[300,900],noise(d))*.25
# ---- 0..7.5 s: the motorcade. Siren and rotor come first, the beat drops when the picture goes up to the helicopter.
x=t(7.5); put(rain(7.5)*np.minimum(1,x/.05)*np.minimum(1,(7.5-x)/.1),0,.11,0,.1)
x=t(7.5); near=np.exp(-((x-2.3)/.9)**2)+.34+.25*(x>2.45); put(rotor(7.5)*near,0,.34,.15,.1)
x=t(2.6); put(siren(2.6)*(.25+.75*np.minimum(1,x/2.35)**2)*np.minimum(1,(2.6-x)/.12),0,.20,-.1,.35); x=t(4.9); put(siren(4.9,560,1040,.55)*np.exp(-x/2.6),2.6,.085,.35,.5)
put(boom(2.6,33),0,1.15,0,.4); put(brass(A(38),2.2,1100),0,.5,0,.4); put(brass(A(26),2.2,900),0,.4,0,.3)
for q in (1,2,): put(boom(.9,44),q*.98-.25,.5,0,.2)
x=t(.9); put(np.tanh(2*f('low',900,saw(62,.9)))*np.sin(np.pi*x/.9)**2,1.85,.5,-.3,.1); put(whoosh(.8,True,200,7000),1.72,.5,-.2,.2) # The police car rushes past.
B=.5; drop=2.45
def groove(a,b,notes,hard=1.0,lead=True):
    n=int(round((b-a)/B))
    for q in range(n):
        s=a+q*B; c=notes[(q//4)%len(notes)]
        put(kick(.42,45),s,.95*hard)
        if q%2: put(snare(),s,.48*hard,0,.2)
        for e in range(4): put(bass(A(c[0]-12),.13),s+e*B/4,(.48 if e==0 else .33)*hard); put(hat(),s+e*B/4,(.2 if e==0 else .11)*hard,.35*(-1)**e)
        if q%4==0: put(pad([A(k) for k in c],min(2.1,b-s+.05),1700),s,.2,-.3,.5); put(pad([A(k+12) for k in c[1:]],min(2.1,b-s+.05),2100),s,.12,.3,.5)
        if lead and q%4 in (0,3): put(brass(A(c[2]),.6,2500),s,.30,-.15,.3); put(brass(A(c[2]-12),.6,1700),s,.24,.15,.3)
put(boom(2.8,32),drop,1.2,0,.35); groove(drop,7.45,chords)
# ---- 7.5..11.1 s: the tank
x=t(3.6); rum=f('low',260,saw(38,3.6,(0,.01,-.008))+.7*noise(3.6)*(.6+.4*np.sign(np.sin(2*np.pi*19*x)))); put(np.tanh(2*rum)*np.minimum(1,x/.1)*np.minimum(1,(3.6-x)/.2),7.5,.42,0,.05)
for q in np.arange(0,1.4,.075): put(f('band',[1400,5200],noise(.03))*np.exp(-t(.03)/.008),7.5+q,.16,.3*(-1)**int(q/.075),.1) # Tracks.
groove(7.45,8.95,[war[0]],.85,False); put(boom(1.4,40),7.5,.7,0,.3)
GUN,WALL=9.14,9.96
put(blast(2.2),GUN,1.25,0,.35); put(boom(2.6,30),GUN,1.25,0,.35)
put(blast(1.6),WALL,.95,.1,.3); put(boom(2.,38),WALL,.9,0,.3)
for i in range(46): at=WALL+.02+(rng.random()**1.6)*1.1; put(f('band',[500+rng.random()*900,2600+rng.random()*2500],noise(.05))*np.exp(-t(.05)/(.006+.012*rng.random())),at,.30*(1-.5*(at-WALL)),rng.uniform(-.8,.8),.2)
put(whoosh(.9,False,200,3000),WALL+.1,.3,0,.2)
# ---- 11.1..16.5 s: jets and missiles
put(boom(2.4,32),11.1,1.0,0,.3); groove(11.1,16.6,war,1.0)
for a,p in ((11.1,-.5),(11.9,.5)): put(whoosh(1.1,False,250,6500),a,.42,p,.2)
x=t(1.5); put(f('low',1300,noise(1.5))*np.minimum(1,x/.05)*(.5+.5*x/1.5)*np.minimum(1,(1.5-x)/.05),12.25,.42,.1,.1)
HITS=[(13.55,1.1,0),(15.25,.7,-.3),(15.62,.75,.4),(15.95,.7,0)]
for a,v,p in HITS: put(blast(),a,v,p,.3)
for a in (14.25,14.55): x=t(1.); put((f('low',1700,noise(1.))*1.2+f('band',[800,6000],noise(1.))*.5)*np.minimum(1,x/.03)*np.exp(-x/.36),a,.42,.3,.15)
# ---- 16.5..19.15 s: the tower grows; everything climbs with it
TW=16.5; x=t(2.6); rise=70*2**(x/2.6*2.2); put(f('low',2600,2*((np.cumsum(rise)/SR)%1)-1+.6*(2*((np.cumsum(rise*1.5)/SR)%1)-1))*(x/2.6)**1.3,TW,.20,0,.4)
for i in range(20): at=TW+2.5*(i/20)**.8; put(f('band',[500,3500],noise(.07))*np.exp(-t(.07)/.014)+.5*np.sin(2*np.pi*(180+18*i)*t(.07))*np.exp(-t(.07)/.03),at,.30,.4*(-1)**i,.3); put(kick(.25,52),at,.42)
for i in range(16): put(pluck(A([50,57,62,65][i%4]+12+12*(i//8)),.3),TW+i*.16,.15,.4*(-1)**i,.5)
put(whoosh(1.0,True,300,9000),18.2,.42,0,.25)
# ---- 19.15..21.2 s: the good life, full speed
put(boom(2.6,32),19.15,1.25,0,.35); groove(19.15,21.15,[chords[0]],1.05)
x=t(.9); rev=120+130*(x%.45)/.45; put(np.tanh(2*f('low',1700,2*((np.cumsum(rev)/SR)%1)-1+.5*(2*((np.cumsum(rev*.5)/SR)%1)-1)))*np.minimum(1,x/.03)*np.minimum(1,(.9-x)/.1),19.15,.32); put(f('band',[300,4000],noise(.65)),20.6,.14)
for i,c in enumerate((2.45,4.8,6.3,7.5,8.9,11.1,12.6,14.2,15.2,16.5,19.15,20.0,20.6)): put(whoosh(.4),c-.28,.26,(-1)**i*.5,.15)
# ---- 21.2..27.6 s: play it
E0=21.2; put(boom(4,30),E0,1.3,0,.45)
for n,v in ((38,.5),(50,.42),(57,.3),(62,.28),(66,.22)): put(brass(A(n),3.4,1800),E0,v,0,.5)
put(pad([A(k) for k in (50,57,62,66,69)],6.2,1500),E0,.24,0,.6)
for q in range(8): put(kick(.4,46),E0+.5+q*.5,.6); put(hat(),E0+.75+q*.5,.16,.3*(-1)**q); put(pluck(A([74,78,81,86][q%4]),.7),E0+.5+q*.5,.12,.35*(-1)**q,.6)
put(boom(1.6,38),24.45,.8,0,.35); put(f('band',[1800,6000],noise(.03))*np.exp(-t(.03)/.006),24.4,.5,0,.2); put(brass(A(62),1.6,2400),24.45,.34,0,.5)
d=2.2; x=t(d)
for ch,seed in ((0,1),(1,2)):
    ir=np.random.default_rng(seed).standard_normal(len(x))*np.exp(-x/.5)*np.minimum(1,x/.01); ir=f('low',5200,ir); ir/=np.sqrt((ir**2).sum()); w=f('high',160,fftconvolve(WET,ir)[:N])
    if ch==0: L+=w*.55
    else: R+=w*.55
M=np.stack([f('high',28,c) for c in (L,R)]); M/=np.percentile(np.abs(M),99.7); M=np.tanh(M*1.05); tail=np.ones(N); k=int(1.1*SR); tail[-k:]=np.linspace(1,0,k)**1.4; M*=tail; M*=.89/np.abs(M).max()
with wave.open(sys.argv[1],'wb') as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((M.T*32767).astype('<i2').tobytes())
for a,b in ((0,2.45),(2.45,7.5),(7.5,11.1),(11.1,16.5),(16.5,19.1),(19.1,21.2),(21.2,27.6)): q=M[:,int(a*SR):int(b*SR)]; print(a,b,'rms dB',round(20*np.log10(np.sqrt((q**2).mean())),1))
