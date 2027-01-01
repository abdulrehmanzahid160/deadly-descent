# The trailer's own music and sounds, all made from scratch here: nobody else's recording is in it. 120 beats a minute, 29 s, stereo.
import numpy as np, wave, sys
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; T=29.0; N=int(SR*T); rng=np.random.default_rng(7); L=np.zeros(N); R=np.zeros(N); WET=np.zeros(N)
def f(kind,hz,x,order=2): return sosfilt(butter(order,hz,kind,fs=SR,output='sos'),x)
def t(d): return np.arange(int(SR*d))/SR
def put(x,at,vol=1,pan=0,wet=0):
    i=int(at*SR)
    if i<0: x=x[-i:]; i=0
    n=min(len(x),N-i)
    if n<=0: return
    a=(pan+1)*np.pi/4; L[i:i+n]+=x[:n]*vol*np.cos(a)*1.3; R[i:i+n]+=x[:n]*vol*np.sin(a)*1.3; WET[i:i+n]+=x[:n]*vol*wet
def noise(d): return rng.standard_normal(int(SR*d))
def kick(d=.42,deep=46):
    x=t(d); p=2*np.pi*(deep*x+ (150-deep)*.032*(1-np.exp(-x/.032))); return np.tanh(2.2*np.sin(p)*np.exp(-x/.15))+.25*f('high',2500,noise(d))*np.exp(-x/.004)
def snare(d=.32):
    x=t(d); return f('band',[900,7500],noise(d))*np.exp(-x/.075)*.8+np.sin(2*np.pi*190*x)*np.exp(-x/.05)*.6
def hat(d=.06): return f('high',7500,noise(d))*np.exp(-t(d)/.017)
def boom(d=2.6,low=36):
    x=t(d); p=2*np.pi*(low*x+70*.09*(1-np.exp(-x/.09))); return np.tanh(1.8*np.sin(p)*np.exp(-x/.75))+f('low',900,noise(d))*np.exp(-x/.22)*.7
def blast(d=1.9):
    x=t(d); b=f('low',1500,noise(d))*np.exp(-x/.35)+f('band',[80,400],noise(d))*np.exp(-x/.6)*1.5; return np.tanh(1.5*b)*np.minimum(1,x/.004)
def whoosh(d=.5,up=True,lo=400,hi=5000):
    x=np.linspace(0,1,int(SR*d)); n=noise(d); out=np.zeros_like(n); k=12
    for i in range(k):
        c=lo*(hi/lo)**((i if up else k-1-i)/(k-1)); w=np.exp(-((x*(k-1)-i)**2)/1.1); out+=f('band',[c*.7,min(c*1.4,22000)],n)*w
    return out*np.sin(np.pi*x)**.7
def saw(hz,d,det=(0,.006,-.006,.011,-.01)):
    x=t(d); return sum(2*((hz*(1+k)*x+rng.random())%1)-1 for k in det)/len(det)
def brass(hz,d,cut=1700):
    x=t(d); env=np.minimum(1,x/.03)*np.exp(-x/(d*.7)); return np.tanh(2.4*f('low',cut,saw(hz,d)+.6*saw(hz/2,d)))*env
def pad(notes,d,cut=900):
    x=t(d); e=np.minimum(1,x/.25)*np.minimum(1,(d-x)/.25); return f('low',cut,sum(saw(n,d) for n in notes))/len(notes)*e
def bass(hz,d):
    x=t(d); return np.tanh(2.5*f('low',420,saw(hz,d,(0,.004))+np.sin(2*np.pi*hz*x)))*np.minimum(1,x/.004)*np.exp(-x/(d*1.2))
def pluck(hz,d=.3):
    x=t(d); return f('low',3200,2*((hz*x)%1)-1)*np.exp(-x/.085)
A=lambda n:440*2**((n-69)/12)
# Chords, one each bar of 2 s: D minor, B flat, F, C; then darker in the war.
chords=[(50,57,62,65),(46,58,62,65),(53,57,60,65),(48,55,60,64)]; war=[(50,57,62,65),(46,58,62,65),(43,55,58,62)]
# ---- 0..16 s: the good life
put(boom(),0,.9,0,.3); put(brass(A(38),1.9,1300),0,.55,0,.4); put(brass(A(50),1.9,1500),0,.3,0,.4)
for b in range(8):
    c=chords[b%4]; s=b*2; full=b>=1
    put(pad([A(k) for k in c],2.1,700+b*130),s,.20,-.25,.5); put(pad([A(k+12) for k in c[1:]],2.1,900+b*150),s,.11,.3,.5)
    for q in range(4):
        if full or q==0: put(kick(),s+q*.5,.85)
        if full and q%2: put(snare(),s+q*.5,.42,0,.18)
    if full:
        for e in range(8): put(bass(A(c[0]-12),.24),s+e*.25,.36)
        for e in range(16): put(hat(),s+e*.125,.10 if e%2 else .17,.3*(-1)**e)
    for e in range(16): put(pluck(A([c[1],c[2],c[3],c[2]+12][e%4]+12)),s+e*.125,.10+.006*b,.5*np.sin(e*1.3),.35)
    if b in (2,4,6): put(brass(A(c[0]),.9),s,.3,0,.35); put(brass(A(c[2]),.9,2100),s,.18,.2,.35)
# The good life ends at 15 s.
k=int(15*SR); n=int(.03*SR)
for c in (L,R,WET): c[k-n:k]*=np.linspace(1,0,n); c[k:]=0
# A swish on each cut.
cuts=[2,3.5,5,6.5,8,9,10,11,12,13,14]
for i,c in enumerate(cuts): put(whoosh(.42),c-.30,.24,(-1)**i*.5,.15); put(boom(.8,48),c,.28)
# Engine, siren and rotor under their pictures.
x=t(1.5); rev=90+95*(x%.75)/.75; eng=np.tanh(2*f('low',1400,2*((np.cumsum(rev)/SR)%1)-1+.5*(2*((np.cumsum(rev*.5)/SR)%1)-1)))*np.minimum(1,x/.05)*np.minimum(1,(1.5-x)/.1); put(eng,5,.20)
for q in range(6): put(f('band',[300,2200],noise(.12))*np.exp(-t(.12)/.03),3.5+q*.25,.16,.2*(-1)**q,.25) # Boots.
x=t(2.5); put(f('band',[200,2500],noise(2.5))*(.35+.65*np.sin(np.pi*x/2.5)),8,.17,.2,.2)
x=t(1.); put(f('low',700,noise(1.))*(.5+.5*np.sign(np.sin(2*np.pi*13*x)))*np.minimum(1,(1-x)/.1),14,.30)
put(f('band',[300,4000],noise(1.))*np.minimum(1,t(1.)/.2)*np.minimum(1,(1-t(1.))/.2),13,.12)
# ---- 15..18 s: the alarm, the music holds its breath; then the interceptors go up and hit
put(boom(2.4,33),15,1.0,0,.4); x=t(3.05); up=np.minimum(1,x/1.0); howl=300+330*up**.8; env=np.minimum(1,x/.2)*np.minimum(1,(3.05-x)/.05)*(1-.5*np.clip((x-1)/.2,0,1))
put(f('band',[250,2600],np.tanh(3*(np.sin(2*np.pi*np.cumsum(howl)/SR)+.4*np.sin(4*np.pi*np.cumsum(howl)/SR))))*env,15,.25,0,.5)
for q in (0,.5): put(np.sin(2*np.pi*1040*t(.16))*np.minimum(1,t(.16)/.004)*np.minimum(1,(.16-t(.16))/.02),15+q,.14,.4,.2)
for q in np.arange(0,3,.5): put(kick(.5,40),15+q,.6)
put(boom(1.2,42),16,.6,0,.2)
for i,a in enumerate((16.04,16.39,16.62)): x=t(1.1); put((f('low',1600,noise(1.1))*1.2+f('band',[800,6000],noise(1.1))*.5)*np.minimum(1,x/.03)*np.exp(-x/.38),a,.42-.1*(i>1),.5*(-1)**i,.15)
for a,v,p in ((17.3,.8,-.1),(17.7,.65,.4),(17.93,.5,-.3)): put(blast(),a,v,p,.3)
for i,q in enumerate(np.concatenate([np.arange(2,2.5,.125),np.arange(2.5,2.98,.0625)])): put(snare(.12),15+q,.12+.02*i)
put(whoosh(1.0,True,300,9000),17.0,.34,0,.2)
# ---- 18..24 s: war
put(boom(3,32),18,1.25,0,.35); put(blast(2.4),18,.5,0,.3)
for b in range(3):
    c=war[b]; s=18+b*2
    put(pad([A(k) for k in c],2.1,2200),s,.22,-.3,.5); put(pad([A(k+12) for k in c[1:]],2.1,2600),s,.14,.3,.5)
    for q in range(4): put(kick(.4,44),s+q*.5,1.0)
    for q in (.75,1.75): put(kick(.3,50),s+q,.6)
    for q in (.5,1.5): put(snare(),s+q,.62,0,.22)
    for e in range(16): put(bass(A(c[0]-12),.12),s+e*.125,.36 if e%4 else .5); put(hat(),s+e*.125,.14 if e%2 else .22,.35*(-1)**e)
    for q,n in ((0,c[2]),(.75,c[2]),(1.0,c[3]),(1.5,c[1])): put(brass(A(n),.6,2600),s+q,.34,-.15,.3); put(brass(A(n-12),.6,1800),s+q,.26,.15,.3)
# Rockets leave, interceptors hit, jets fire.
x=t(2.); put(f('low',1100,noise(2.))*np.minimum(1,x/.15)*(.6+.4*x/2)*np.minimum(1,(2-x)/.1),18,.42,0,.1)
for a,v,p in ((20.28,.75,0),(20.62,.45,.5),(20.95,.55,-.5),(21.25,.4,.3),(21.6,.4,-.3)): put(blast(),a,v,p,.25)
for i in range(6): put(whoosh(.55,False,300,6000),22.0+i*.12,.22,(-1)**i*.6,.15)
for a,v,p in ((23.10,.85,-.2),(23.32,.75,.4)): put(blast(),a,v,p,.25)
put(whoosh(.8,True,200,9000),23.2,.45,0,.2)
# ---- 24..29 s: the name
put(boom(4,30),24,1.4,0,.45); put(blast(2.6),24,.6,0,.4)
for n,v in ((38,.5),(50,.42),(57,.3),(62,.28),(66,.22)): put(brass(A(n),3.6,1900),24,v,0,.5)
put(pad([A(k) for k in (50,57,62,66,69)],4.9,1500),24,.26,0,.6)
for i,n in enumerate((74,78,81,86)): put(pluck(A(n),.9),24.5+i*.25,.13,.3*(-1)**i,.6)
for q in (1.5,2.5,3.5): put(boom(1.4,40),24+q,.34,0,.3)
put(pluck(A(86),1.2),26.5,.14,.2,.7); put(pluck(A(90),1.2),26.75,.12,-.2,.7)
# A hall, then everything glued together and kept below the limit.
d=2.2; x=t(d)
for ch,seed in ((0,1),(1,2)):
    ir=np.random.default_rng(seed).standard_normal(len(x))*np.exp(-x/.5)*np.minimum(1,x/.01); ir=f('low',5200,ir); ir/=np.sqrt((ir**2).sum()); w=f('high',160,fftconvolve(WET,ir)[:N])
    if ch==0: L+=w*.55
    else: R+=w*.55
# The music ducks a little under each kick.
duck=np.ones(N)
for k in [s*.5 for s in range(4,32)]+[18+s*.5 for s in range(12)]:
    i=int(k*SR); n=int(.16*SR); seg=1-.28*np.exp(-np.arange(n)/SR/.06); duck[i:i+n]=np.minimum(duck[i:i+n],seg[:max(0,min(n,N-i))])
M=np.stack([L*duck,R*duck]); M=np.stack([f('high',28,c) for c in M])
M/=np.percentile(np.abs(M),99.7); M=np.tanh(M*1.05); tail=np.ones(N); k=int(1.3*SR); tail[-k:]=np.linspace(1,0,k)**1.4; M*=tail; M*=.89/np.abs(M).max()
with wave.open(sys.argv[1],'wb') as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((M.T*32767).astype('<i2').tobytes())
for a,b in ((0,2),(2,8),(8,15),(15,16),(16,18),(18,24),(24,27),(27,29)): q=M[:,int(a*SR):int(b*SR)]; print(a,b,'rms dB',round(20*np.log10(np.sqrt((q**2).mean())),1))
