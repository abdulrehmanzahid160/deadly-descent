# Cuts the second video: python cut2.py <part k of n> <film folder> <cards folder> <out.mp4>. 30 pictures a second, 1080 x 1920, 27.6 s.
import math, subprocess, sys
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageFilter
k,n=map(int,sys.argv[1].split('/')); film,cards,out=sys.argv[2:5]; FF=imageio_ffmpeg.get_ffmpeg_exe(); W,H,FPS,END,LAST=1080,1920,30,21.2,27.6
CUTS=[('arrive',0,2.45,0),('follow',2.45,4.8,.04),('beside',4.8,6.3,.15),('above',6.3,7.5,.2),('tankroll',7.5,8.9,.12),('tankfire',8.9,9.75,.07),('smash',9.75,11.1,.04),('dogfight',11.1,12.6,1.15),('missile',12.6,14.2,.72),('interceptors',14.2,15.2,.1),('intercept',15.2,16.5,0),('tower',16.5,19.15,.06),('race',19.15,20.0,.2),('stateone',20.0,20.6,.5),('boat',20.6,21.2,.3)]
CAPS=[('1',.25,2.3),('2',2.5,3.75),('3',3.95,4.95),('4',4.98,5.95),('5',5.98,7.4),('6',7.65,8.85),('7',9.0,10.95),('8',11.3,13.1),('9',13.2,14.15),('10',14.4,16.35),('11',16.65,19.0),('12',19.3,21.15)]
HITS=[(2.45,14),(9.14,30),(9.96,24),(13.55,22),(15.25,10),(15.62,12),(15.95,10),(19.15,12)] # Camera shake: when, how many pixels.
# contrast, saturation, brightness, and warm (+) or cold (-)
GRADE={'arrive':(1.12,1.3,1.22,-5),'follow':(1.1,1.22,1.5,-3),'beside':(1.12,1.1,1.5,-9),'above':(1.1,1.25,1.5,-3),'tankroll':(1.12,1.14,1.06,5),'tankfire':(1.12,1.16,1.06,5),'smash':(1.12,1.16,1.08,5),'dogfight':(1.1,1.16,1.1,2),'missile':(1.08,1.14,1.05,2),'interceptors':(1.1,1.18,1.25,2),'intercept':(1.1,1.22,1.15,2),'tower':(1.1,1.2,1.15,0),'race':(1.14,1.22,1.18,3),'stateone':(1.12,1.2,1.15,3),'boat':(1.1,1.2,1.05,2)}
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); vig=(1-.17*np.clip(((xx/W-.5)**2*1.5+(yy/H-.5)**2*1.15)*2.0,0,1)**1.3)[...,None]; both=vig*(1-.30*np.clip((yy-1180)/420,0,1)*np.clip((1920-yy)/300+.35,0,1))[...,None]; LUT={}
def grade(a,name):
    if name not in LUT:
        c,s,l,_=GRADE[name]; x=np.arange(256)/255.; y=np.clip(1-(1-x)**l,0,1); y=np.clip((y-.5)*c+.5,0,1); y=y*y*(3-2*y)*.22+y*.78; LUT[name]=(y*255).astype(np.float32),s
    lut,s=LUT[name]; b=lut[a]; g=(b@np.array([.299,.587,.114],np.float32))[...,None]*(1-s); b*=s; b+=g; w=GRADE[name][3]; b[...,0]+=w; b[...,2]-=w; return b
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
        return s.last
    def close(s): s.p.stdout.close(); s.p.wait()
# What runs on the laptop: shot, where it begins in its film, and the middle of the strip that is shown.
SCREEN=[('follow',.2,640),('smash',.25,960),('missile',1.5,960),('tower',1.3,900),('race',.1,1040),('arrive',1.4,1010)]; STEP=1.07
TOTAL=round(LAST*FPS); first,last=TOTAL*k//n,TOTAL*(k+1)//n
enc=subprocess.Popen([FF,'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','fast','-crf','16','-threads','3','-rc-lookahead','12','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv',out],stdin=subprocess.PIPE)
cur=None; caps={name:layer(f'{cards}/cap-{name}.png') for name,*_ in CAPS}; end=None
def source(key,start,name):
    global cur
    if cur is None or cur[0]!=key:
        if cur: cur[1].close()
        cur=(key,Film(name,start))
    return cur[1].next()
for i in range(first,last):
    T=i/FPS+1e-6; white=0
    if T<END:
        name,a,b,start=next(c for c in CUTS if c[1]<=T<c[2]); t=T-a; im=source(name,start+t,name); z=1.0+.06*(1-ease(t/.25))*(a>0)+.02*t/(b-a); dx=dy=0
        for when,power in HITS:
            q=T-when
            if 0<=q<.6: amp=power*math.exp(-q*7); dx+=amp*math.sin(q*95); dy+=amp*math.sin(q*121+1); z+=amp/420
        f=grade(zoom(im,max(1.0005,z),dx,dy),name); f*=both
        for cap,c0,c1 in CAPS:
            if c0<=T<c1: t2=T-c0; over(f,caps[cap],round(-170*(1-ease(t2/.2))+5*t2),960,min(1,t2/.1+.05)*(1-ease((T-c1+.12)/.12)))
        if a>0 and t<.07: white=.18*(1-t/.07)
        if 9.14<=T<9.3: white=max(white,.5*(1-(T-9.14)/.16))
        if 13.55<=T<13.7: white=max(white,.45*(1-(T-13.55)/.15))
        if T>END-.2: white=max(white,((T-END+.2)/.2)**2)
    else:
        if end is None:
            p=subprocess.run([FF,'-loglevel','quiet','-ss','2.6','-i',f'{film}/tower.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout; back=Image.fromarray(np.frombuffer(p,np.uint8).reshape(H,W,3)).filter(ImageFilter.GaussianBlur(16)); end={x:layer(f'{cards}/end-{x}.png') for x in ('logo','laptop','play','pill')}
        t=T-END; f=zoom(np.asarray(back),1.02+.02*t).astype(np.float32)*vig*.55
        j=min(len(SCREEN)-1,int(t/STEP)); name,start,mid=SCREEN[j]; im=source(('end',j),start+(t-j*STEP),name); strip=round(1080*494/860); y0=min(max(0,mid-strip//2),H-strip); shown=grade(np.asarray(Image.fromarray(im[y0:y0+strip]).resize((860,494),Image.LANCZOS)),name)
        rise=ease(t/.45); oy=round(140*(1-rise)); al=min(1,t/.2)
        y=518+oy; f[y:y+494,110:970]=f[y:y+494,110:970]*(1-al)+shown*al; over(f,end['laptop'],0,oy,al)
        s=1.35-.35*ease(t/.25); over(f,end['logo'] if s<1.001 else np.asarray(Image.fromarray(end['logo'].astype(np.uint8)).resize((W,H),Image.BICUBIC,box=(W/2-W/2/s,330-330/s,W/2+W/2/s,330+(H-330)/s))).astype(np.float32),0,0,min(1,t/.12))
        for nm,at in (('play',1.55),('pill',2.5)):
            e=ease((t-at)/.25); over(f,end[nm],0,round(40*(1-e)),min(1,max(0,(t-at)/.16)))
        white=max(0,1-t/.35)**1.6
        if 3.2<t<3.5: white=max(white,.3*(1-(t-3.2)/.3))
        if T>LAST-.3: f*=max(0,1-(T-LAST+.3)/.28)
    if white>0: f*=1-min(1,white); f+=255*min(1,white)
    enc.stdin.write(np.clip(f,0,255,out=f).astype(np.uint8).tobytes())
if cur: cur[1].close()
enc.stdin.close(); enc.wait(); print(k,'done',last-first)
