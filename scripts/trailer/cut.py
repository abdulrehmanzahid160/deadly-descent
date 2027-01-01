# Cuts the trailer: python cut.py <part k of n> <film folder> <cards folder> <art> <out.mp4>. 30 pictures a second, 1080 x 1920.
import sys, subprocess, math, numpy as np, imageio_ffmpeg
from PIL import Image, ImageFilter
k,n=map(int,sys.argv[1].split('/')); film,cards,art,out=sys.argv[2:6]; FF=imageio_ffmpeg.get_ffmpeg_exe(); W,H,FPS=1080,1920,30
# name, start and end in the trailer (s), where the shot begins in its own film (s), caption
CUTS=[('boss',0,2,0),('mansion',2,3.5,.1),('security',3.5,5,.1),('car',5,6.5,.1),('motorcade',6.5,8,.1),('stateone',8,9,.1),('formation',9,10,.1),('cabin',10,11,.1),('capital',11,12,.1),('beach',12,13,.1),('boat',13,14,.18),('rescue',14,15,.1),('warroom',15,16,.1),('interceptors',16,17,.05),('intercept',17,18,.1),('launch',18,20,.1),('ultra',20,22,.0),('dogfight',22,24,.65)]
GRADE={'boss':(1.08,1.12,1.12),'mansion':(1.12,1.18,1.34),'car':(1.08,1.15,1.16),'security':(1.08,1.16,1.14),'interceptors':(1.08,1.2,1.3),'intercept':(1.08,1.2,1.2),'motorcade':(1.08,1.15,1.32),'stateone':(1.12,1.2,1.22),'formation':(1.1,1.2,1.6),'cabin':(1.05,1.08,1.05),'capital':(1.08,1.15,1.45),'beach':(1.08,1.15,1.08),'boat':(1.1,1.2,1.05),'rescue':(1.08,1.18,1.06),'warroom':(1.08,1.15,1.42),'launch':(1.1,1.15,1.03),'ultra':(1.1,1.2,1.42),'dogfight':(1.1,1.2,1.16)} # contrast, colour, light
HITS=[(17.3,12),(17.7,10),(17.93,8),(18,26),(20.28,14),(20.95,9),(23.10,16),(23.32,14)] # Camera shake: when, how many pixels.
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); vig=(1-.17*np.clip(((xx/W-.5)**2*1.5+(yy/H-.5)**2*1.15)*2.0,0,1)**1.3)[...,None]
low=(1-.30*np.clip((yy-1180)/420,0,1)*np.clip((1920-yy)/300+.35,0,1))[...,None] # A soft shade behind the caption.
both=vig*low; LUT={}
def grade(a,name):
    if name not in LUT:
        c,s,l=GRADE[name]; x=np.arange(256)/255.; y=np.clip(1-(1-x)**(l) if l>1 else x**(1/l),0,1); y=np.clip((y-.5)*c+.5,0,1); y=y*y*(3-2*y)*.22+y*.78; LUT[name]=(y*255).astype(np.float32),s
    lut,s=LUT[name]; b=lut[a]; g=b@np.array([.299,.587,.114],np.float32); g=g[...,None]*(1-s); b*=s; b+=g
    b[...,0]+=2.5; b[...,2]-=1.5; return b
def layer(path): a=np.asarray(Image.open(path).convert('RGBA')).astype(np.float32); return a
def over(f,a,x,y,alpha=1):
    h,w=a.shape[:2]; x0,y0=max(0,x),max(0,y); x1,y1=min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0 or alpha<=0: return
    s=a[y0-y:y1-y,x0-x:x1-x]; m=s[...,3:]*(alpha/255); f[y0:y1,x0:x1]=f[y0:y1,x0:x1]*(1-m)+s[...,:3]*m
def zoom(a,z,dx=0,dy=0,rot=0):
    w,h=W/z,H/z; cx,cy=W/2+dx,H/2+dy; x0=min(max(0,cx-w/2),W-w); y0=min(max(0,cy-h/2),H-h); return np.asarray(Image.fromarray(a).resize((W,H),Image.BICUBIC,box=(x0,y0,x0+w,y0+h)))
ease=lambda x:1-(1-min(1,max(0,x)))**3
frames={}
class Film:
    def __init__(s,name,start): s.p=subprocess.Popen([FF,'-loglevel','quiet','-ss',f'{start:.3f}','-i',f'{film}/{name}.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE); s.last=None
    def next(s):
        b=s.p.stdout.read(W*H*3)
        if len(b)==W*H*3: s.last=np.frombuffer(b,np.uint8).reshape(H,W,3)
        return s.last
    def close(s): s.p.stdout.close(); s.p.wait()
TOTAL=29*FPS; first,last=TOTAL*k//n,TOTAL*(k+1)//n
enc=subprocess.Popen([FF,'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','fast','-crf','17','-threads','4','-rc-lookahead','12','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-g','30','-bf','2',out],stdin=subprocess.PIPE)
poster=Image.open(f'{art}/tall.png').convert('RGB'); ph=round(poster.height*W*1.12/poster.width); poster=poster.resize((round(W*1.12),ph),Image.LANCZOS); cur=None; caps={}
end={n_:layer(f'{cards}/end-{n_}.png') for n_ in ('logo','tag','pill')}; logo=Image.open(f'{cards}/end-logo.png').convert('RGBA')
for i in range(first,last):
    T=i/FPS
    if T<24:
        name,a,b,start=next(c for c in CUTS if c[1]<=T<c[2]); t=T-a
        if cur is None or cur[0]!=name:
            if cur: cur[1].close()
            cur=(name,Film(name,start+t))
        im=cur[1].next(); z=1.0+.07*(1-ease(t/.27))+.022*t/(b-a); dx=dy=0
        for when,power in HITS:
            q=T-when
            if 0<=q<.6: amp=power*math.exp(-q*7); dx+=amp*math.sin(q*95); dy+=amp*math.sin(q*121+1); z+=amp/420
        im=zoom(im,max(1.0005,z),dx,dy); f=grade(im,name); f*=both
        if name=='warroom': f[...,0]+=34*max(0,math.sin(2*math.pi*t*2-1.2))*(1-.3*(yy/H)) # The alarm light, twice a second.
        cap=caps.setdefault(name,layer(f'{cards}/cap-{name}.png')); e=ease((t-.05)/.22); gone=1-ease((t-(b-a-.1))/.1)
        over(f,cap,round(-170*(1-e)+6*t),1000,min(1,max(0,(t-.03)/.12))*gone)
        white=0
        if T>=18: white=max(0,1-(T-18)/.2)*.95
        if T>23.72: white=max(white,((T-23.72)/.28)**2)
        if t<.07 and T>.1 and T!=18: white=max(white,.20*(1-t/.07))
    else:
        t=T-24; z=1+.055*ease(t/5)*1.6; w=min(poster.width,poster.height*W/H)/z; h=w*H/W; x0=(poster.width-w)/2; y0=0
        f=np.asarray(poster.resize((W,H),Image.BICUBIC,box=(x0,y0,x0+w,y0+h))).astype(np.float32)*vig; f*=(1-.36*np.clip((700-yy)/600,0,1))[...,None]
        q=ease(t/.22); s=1.9-.9*q+.012*t
        lw,lh=round(W*s),round(H*s); L=np.asarray(logo.crop((0,150,W,530)).resize((lw,round(380*s)),Image.BICUBIC)).astype(np.float32); shake=10*math.exp(-t*8)*math.sin(t*90) if t>.15 else 0
        over(f,L,round((W-lw)/2+shake),round(340-190*s),min(1,t/.1+.2))
        for nm,at in (('tag',.5),('pill',.75)):
            e=ease((t-at)/.25); over(f,end[nm],0,round(36*(1-e)),min(1,max(0,(t-at)/.18)))
        white=max(0,1-t/.5)**1.6
        if t>4.55: f*=max(0,1-(t-4.55)/.4)
    if white>0: f*=1-min(1,white); f+=255*min(1,white)
    enc.stdin.write(np.clip(f,0,255,out=f).astype(np.uint8).tobytes())
if cur: cur[1].close()
enc.stdin.close(); enc.wait(); print(k,'done',last-first)
