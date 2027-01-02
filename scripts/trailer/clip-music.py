# Music and sounds of one short clip, made from scratch with the instruments of music.py: python clip-music.py <number of the clip> <track.wav>
import json, os, sys, wave
import numpy as np
here=os.path.dirname(os.path.abspath(__file__)); num,out=sys.argv[1:3]; clip=next(v for k,v in json.load(open(os.path.join(here,'clips.json'),encoding='utf8')).items() if k.split(' ')[0]==num)
LAST=sum(c[2] for c in clip['cuts']); src=open(os.path.join(here,'music.py'),encoding='utf8').read().split('# Chords, one each bar')[0].replace('T=29.0',f'T={LAST:.4f}').replace('default_rng(7)',f'default_rng({int(num)+20})'); exec(src)
def fade(x,a=.05,b=.1): n=len(x); i,j=min(n,int(a*SR)),min(n,int(b*SR)); x=x.copy(); x[:i]*=np.linspace(0,1,i); x[n-j:]*=np.linspace(1,0,j); return x
def siren(d,lo=620,hi=1180,rate=.62): x=t(d); hz=lo+(hi-lo)*(.5-.5*np.cos(2*np.pi*rate*x)); p=2*np.pi*np.cumsum(hz)/SR; return f('band',[500,3400],np.tanh(2.2*np.sin(p)+.5*np.sin(2*p)))
def rotor(d): x=t(d); return f('low',620,noise(d)+.8*np.sin(2*np.pi*52*x))*(.28+.72*(.5+.5*np.sin(2*np.pi*12.5*x))**3)
def air(d,lo,hi): x=t(d); return f('band',[lo,hi],noise(d))*(.75+.25*np.sin(2*np.pi*.7*x))
def rocket(d,big=False): x=t(d); y=f('low',900 if big else 1700,noise(d))*1.2+f('band',[800,6000],noise(d))*.4; return y*np.minimum(1,x/.03)*(np.exp(-x/2.6) if big else np.exp(-x/.45))
STYLE={'war':([(50,57,62,65),(46,58,62,65),(43,55,58,62)],'brass',1.0),'boss':([(50,57,62,65),(46,58,62,65),(53,57,60,65),(48,55,60,64)],'brass',.9),'drive':([(45,57,60,64),(41,57,60,65),(48,55,60,64),(43,55,59,62)],'pluck',1.05),'rise':([(48,55,60,64),(45,57,60,64),(41,57,60,65),(43,55,59,62)],'pluck',.9)}
chords,lead,hard=STYLE[clip['music']]; B=.5; key=[0,0,2,-2,0,1,-1,3,2,-2,0][int(num)]; chords=[tuple(n+key for n in c) for c in chords]
put(boom(2.6,33),0,1.15,0,.4); put(brass(A(chords[0][0]-12),1.9,1200),0,.5,0,.4); put(brass(A(chords[0][0]),1.9,1500),0,.3,0,.4)
ask=clip['ask'][2]; drop=round(clip['cuts'][0][2]/B)*B
for q in range(int(LAST/B)+1):
    s=q*B; c=chords[(q//4)%len(chords)]
    if s>=LAST-.05: break
    full=s>=drop-1e-6; put(kick(.42,45),s,(.95 if full else .6)*hard)
    if q%2 and full: put(snare(),s,.46*hard,0,.2)
    for e in range(4):
        if full or e%2==0: put(hat(),s+e*B/4,(.19 if e==0 else .10)*hard,.35*(-1)**e)
        put(bass(A(c[0]-12),.13),s+e*B/4,((.46 if e==0 else .31) if full else .22)*hard)
        if lead=='pluck': put(pluck(A([c[1],c[2],c[3],c[2]+12][(q*4+e)%4]+12),.3),s+e*B/4,.17 if full else .11,.45*np.sin((q*4+e)*1.3),.4)
    if q%4==0: put(pad([A(k) for k in c],min(2.1,LAST-s),1600),s,.2,-.3,.5); put(pad([A(k+12) for k in c[1:]],min(2.1,LAST-s),2000),s,.12,.3,.5)
    if lead=='brass' and full and q%4 in (0,3): put(brass(A(c[2]),.6,2500),s,.28,-.15,.3); put(brass(A(c[2]-12),.6,1700),s,.22,.15,.3)
at=0
for i,c in enumerate(clip['cuts']):
    if i: put(whoosh(.4),at-.28,.28,(-1)**i*.5,.15); put(boom(.9,46),at,.45)
    at+=c[2]
put(whoosh(.5,True,300,9000),ask-.35,.3,0,.2); put(boom(1.8,36),ask,.85,0,.35); put(brass(A(chords[0][2]),1.2,2400),ask,.26,0,.5) # The question.
for name,when,*more in clip['sounds']:
    d=more[0] if more else 1; d=min(d,LAST-when) if more else d
    if name=='siren': put(fade(siren(d),.2,.3),when,.15,-.1,.35)
    elif name=='sirenfar': put(fade(siren(d,560,1040,.55),.2,.4),when,.06,.3,.5)
    elif name=='rotor': put(fade(rotor(d),.4,.15),when,.36,.1,.1)
    elif name=='tracks':
        x=t(d); rum=f('low',260,saw(38,d,(0,.01,-.008))+.7*noise(d)*(.6+.4*np.sign(np.sin(2*np.pi*19*x)))); put(fade(np.tanh(2*rum),.1,.2),when,.38,0,.05)
        for q in np.arange(0,d-.1,.075): put(f('band',[1400,5200],noise(.03))*np.exp(-t(.03)/.008),when+q,.14,.3*(-1)**int(q/.075),.1)
    elif name=='gun': put(blast(2.2),when,1.25,0,.35); put(boom(2.6,30),when,1.25,0,.35)
    elif name=='bricks':
        put(blast(1.6),when,.95,.1,.3); put(boom(2.,38),when,.9,0,.3)
        for i in range(56): a=when+.02+(rng.random()**1.6)*1.8; put(f('band',[500+rng.random()*900,2600+rng.random()*2500],noise(.05))*np.exp(-t(.05)/(.006+.012*rng.random())),a,.28*(1-.4*(a-when)),rng.uniform(-.8,.8),.2)
    elif name=='servo': x=t(d); put(fade(f('band',[300,2600],np.tanh(2*np.sin(2*np.pi*np.cumsum(190+60*np.sin(np.pi*x/d))/SR))),.15,.25),when,.10,0,.2)
    elif name=='jet': put(fade(whoosh(d,True,250,6500),.05,.2),when,.34,-.2,.2); put(fade(air(d,120,900),.2,.3),when,.20,.1,.1)
    elif name=='jetsoft': put(fade(air(d,120,1400),.15,.3),when,.20,0,.1)
    elif name=='cabin': put(fade(f('low',300,noise(d)),.1,.1),when,.16); put(np.sin(2*np.pi*880*t(.5))*np.exp(-t(.5)/.16),when+.1,.14,.2,.5); put(np.sin(2*np.pi*698*t(.6))*np.exp(-t(.6)/.2),when+.42,.14,.2,.5)
    elif name=='lock':
        for q in np.arange(0,d,.16): put(fade(np.sin(2*np.pi*1480*t(.07)),.004,.01),when+q,.10,.4,.1)
        put(fade(np.sin(2*np.pi*1480*t(.35)),.004,.02),when+d,.13,.4,.1)
    elif name=='rocket': put(rocket(d),when,.48,.2,.15)
    elif name=='rocketbig': put(fade(rocket(d,True),.03,.3),when,.62,0,.2); put(fade(f('low',90,noise(d)),.1,.3),when,.55)
    elif name=='blast': put(blast(),when,1.05,0,.3); put(boom(2.,38),when,.6,0,.3)
    elif name=='blastfar': put(f('low',900,blast()),when,.75,rng.uniform(-.6,.6),.5)
    elif name=='raid':
        x=t(d); howl=300+330*np.minimum(1,x/1.0)**.8; put(fade(f('band',[250,2600],np.tanh(3*(np.sin(2*np.pi*np.cumsum(howl)/SR)+.4*np.sin(4*np.pi*np.cumsum(howl)/SR)))),.15,.9),when,.19,0,.5)
    elif name=='beep':
        for q in np.arange(0,d,.5): put(fade(np.sin(2*np.pi*1040*t(.14)),.004,.02),when+q,.15,.3,.2)
    elif name=='click': put(f('band',[900,5000],noise(.04))*np.exp(-t(.04)/.007),when,.9,0,.25); put(kick(.2,70),when,.5)
    elif name=='hammer':
        for i in range(34): a=when+d*(i/34)**.85; put(f('band',[500,3500],noise(.07))*np.exp(-t(.07)/.014)+.5*np.sin(2*np.pi*(180+14*i)*t(.07))*np.exp(-t(.07)/.03),a,.24,.45*(-1)**i,.3)
        x=t(d); rise=65*2**(x/d*2.2); put(fade(f('low',2400,2*((np.cumsum(rise)/SR)%1)-1),.3,.05)*(x/d)**1.4,when,.15,0,.4)
    elif name=='fireworks':
        for i in range(7):
            a=when+i*d/7+rng.random()*.12; put(f('low',1800,blast(1.2)),a,.42,rng.uniform(-.6,.6),.5)
            for k in range(14): put(f('high',3000,noise(.02))*np.exp(-t(.02)/.004),a+.12+rng.random()*.6,.16,rng.uniform(-.8,.8),.3)
    elif name=='engine': lo,hi=more[1:3]; x=t(d); hz=lo+(hi-lo)*(x/d)**.7; p=np.cumsum(hz)/SR; put(fade(np.tanh(2*f('low',1700,2*(p%1)-1+.5*(2*((p*.5)%1)-1))),.06,.08),when,.20)
    elif name=='splash': put(fade(f('high',1800,noise(d)),.1,.2),when,.07,0,.1)
    elif name=='wind': put(fade(air(d,250,3200),.02,.08),when,.34,0,.1)
    elif name=='windsoft': put(fade(air(d,200,1500),.3,.4),when,.12,0,.2)
    elif name=='canopy': put(whoosh(.45,False,200,4200),when-.1,.7,0,.2); put(boom(1.,55),when+.12,.8,0,.25); put(f('band',[300,2000],noise(.25))*np.exp(-t(.25)/.05),when+.1,.7,0,.2)
    elif name=='sea': x=t(d); put(fade(f('band',[250,3800],noise(d))*(.5+.5*np.sin(2*np.pi*.45*x)**2),.3,.3),when,.14,0,.2)
    else: raise SystemExit('unknown sound '+name)
d=2.0; x=t(d)
for ch,seed in ((0,1),(1,2)):
    ir=np.random.default_rng(seed).standard_normal(len(x))*np.exp(-x/.45)*np.minimum(1,x/.01); ir=f('low',5200,ir); ir/=np.sqrt((ir**2).sum()); w=f('high',160,fftconvolve(WET,ir)[:N])
    if ch==0: L+=w*.5
    else: R+=w*.5
M=np.stack([f('high',28,c) for c in (L,R)]); M/=np.percentile(np.abs(M),99.7); M=np.tanh(M*1.05); k=int(.3*SR); M[:,-k:]*=np.linspace(1,0,k)**1.2; M*=.89/np.abs(M).max()
with wave.open(out,'wb') as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((M.T*32767).astype('<i2').tobytes())
n=max(1,int(LAST)); print(num,clip['music'],f'{LAST:.2f} s','loudness each second:',*[int(round(20*np.log10(np.sqrt((M[:,i*SR:(i+1)*SR]**2).mean())))) for i in range(n)])
