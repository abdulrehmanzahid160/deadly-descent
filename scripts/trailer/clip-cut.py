# Cuts one short clip: python clip-cut.py <number of the clip> <film folder> <cards folder> <track.wav> <out.mp4>. 30 pictures a second, 1080 x 1920.
import json, math, os, subprocess, sys
import imageio_ffmpeg
import numpy as np
from PIL import Image
num,film,cards,track,out=sys.argv[1:6]; clip=next(v for k,v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'clips.json'),encoding='utf8')).items() if k.split(' ')[0]==num)
FF=imageio_ffmpeg.get_ffmpeg_exe(); W,H,FPS=1080,1920,30; low=clip.get('low'); TOP=1000 if low else 190
CUTS=[]; at=0
for name,start,d in clip['cuts']: CUTS.append((name,at,at+d,start)); at+=d
LAST=at; ASK=clip['ask'][2]
# contrast, saturation, brightness, and warm (+) or cold (-)
GRADE={'tank':(1.12,1.15,1.08,5),'cars':(1.1,1.18,1.25,3),'jet':(1.1,1.16,1.1,2),'tower':(1.1,1.2,1.18,0),'sky':(1.1,1.22,1.25,2),'red':(1.1,1.18,1.1,0),'plane':(1.1,1.2,1.15,3),'plane-cabin':(1.14,1.05,.92,0),'plane-top':(1.12,1.25,1.5,2),'car':(1.12,1.2,1.12,3),'jump':(1.12,1.22,1.18,3),'home':(1.1,1.22,1.15,3),'cars-beside':(1.12,1.15,1.02,3)}
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); vig=1-.17*np.clip(((xx/W-.5)**2*1.5+(yy/H-.5)**2*1.15)*2.0,0,1)**1.3
shade=(1-.30*np.clip((yy-900)/260,0,1)) if low else 1-.34*np.clip((820-yy)/420,0,1) # A little darker behind the words.
foot=1-.34*np.clip((yy-1330)/180,0,1); LUT={}; vig=vig[...,None]; shade=shade[...,None]; foot=foot[...,None]
def grade(a,name):
    if name not in LUT:
        g=GRADE.get(name) or GRADE[name.split('-')[0]]; x=np.arange(256)/255.; y=np.clip(1-(1-x)**g[2],0,1); y=np.clip((y-.5)*g[0]+.5,0,1); y=y*y*(3-2*y)*.22+y*.78; LUT[name]=((y*255).astype(np.float32),g[1],g[3])
    lut,s,w=LUT[name]; b=lut[a]; g=(b@np.array([.299,.587,.114],np.float32))[...,None]*(1-s); b*=s; b+=g; b[...,0]+=w; b[...,2]-=w; return b
layer=lambda path: np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
def over(f,a,x,y,alpha=1):
    h,w=a.shape[:2]; x0,y0=max(0,x),max(0,y); x1,y1=min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0 or alpha<=0: return
    s=a[y0-y:y1-y,x0-x:x1-x]; m=s[...,3:]*(alpha/255); f[y0:y1,x0:x1]=f[y0:y1,x0:x1]*(1-m)+s[...,:3]*m
def zoom(a,z,dx=0,dy=0):
    w,h=W/z,H/z; x0=min(max(0,W/2+dx-w/2),W-w); y0=min(max(0,H/2+dy-h/2),H-h); return np.asarray(Image.fromarray(a).resize((W,H),Image.BICUBIC,box=(x0,y0,x0+w,y0+h)))
ease=lambda x:1-(1-min(1,max(0,x)))**3
class Film:
    def __init__(s,name,start): s.p=subprocess.Popen([FF,'-loglevel','quiet','-ss',f'{start:.3f}','-i',f'{film}/{name}.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE); s.last=None
    def next(s):
        b=s.p.stdout.read(W*H*3)
        if len(b)==W*H*3: s.last=np.frombuffer(b,np.uint8).reshape(H,W,3)
        else: s.short=getattr(s,'short',0)+1
        return s.last
    def close(s): s.p.stdout.close(); s.p.wait(); return getattr(s,'short',0)
enc=subprocess.Popen([FF,'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',track,'-c:v','libx264','-preset','medium','-crf','19','-maxrate','16M','-bufsize','24M','-threads','3','-rc-lookahead','20','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv','-af','loudnorm=I=-14:TP=-1.5:LRA=9','-ar','48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',out],stdin=subprocess.PIPE)
CAPS=[(layer(f'{cards}/{num}-{i}.png'),c[2],c[3]) for i,c in enumerate(clip['caps'])]+[(layer(f'{cards}/{num}-ask.png'),ASK,99)]; pill=layer(f'{cards}/pill.png'); cur=None; frozen=0
for i in range(round(LAST*FPS)):
    T=i/FPS+1e-6; k=next((k for k,c in enumerate(CUTS) if c[1]<=T<c[2]),len(CUTS)-1); name,a,b,start=CUTS[k]; t=T-a; white=0
    if cur is None or cur[0]!=k:
        if cur: frozen+=cur[1].close()
        cur=(k,Film(name,start+t))
    im=cur[1].next(); z=1.0+.06*(1-ease(t/.25))*(k>0)+.02*t/(b-a); dx=dy=0
    for when,power in clip['shake']:
        q=T-when
        if 0<=q<.6: amp=power*math.exp(-q*7); dx+=amp*math.sin(q*95); dy+=amp*math.sin(q*121+1); z+=amp/420
        if power>15 and 0<=q<.15: white=.45*(1-q/.15)
    f=grade(zoom(im,max(1.0005,z),dx,dy),name); f*=vig; words=max((min(1,(T-c0)/.1+(c0==0))*(1-ease((T-c1+.12)/.12)) for _,c0,c1 in CAPS if c0<=T<c1),default=0); p=ease((T-ASK-.25)/.25)
    if words>0: f*=1-(1-shade)*words
    if p>0: f*=1-(1-foot)*p
    for card,c0,c1 in CAPS:
        # The first words are there from the first picture on: that picture is the cover.
        if c0<=T<c1: t2=T-c0; over(f,card,0 if c0==0 else round(-170*(1-ease(t2/.2))),TOP,1*(1-ease((T-c1+.12)/.12)) if c0==0 else min(1,t2/.1+.05)*(1-ease((T-c1+.12)/.12)))
    if p>0: over(f,pill,0,1500-(0 if low else 40)+round(40*(1-p)),p)
    if k>0 and t<.07: white=max(white,.18*(1-t/.07))
    if white>0: f*=1-white; f+=255*white
    enc.stdin.write(np.clip(f,0,255,out=f).astype(np.uint8).tobytes())
frozen+=cur[1].close(); enc.stdin.close(); enc.wait(); print(num,f'{LAST:.2f} s',f'{os.path.getsize(out)/1e6:.1f} MB','pictures missing:',frozen)
