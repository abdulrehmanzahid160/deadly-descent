# Puts a voice-over onto the trailer's music: python mix.py voice.wav track.wav out.wav [second]. Each line of the voice is moved to its picture; the music goes down while somebody speaks.
import sys, subprocess, wave, numpy as np, imageio_ffmpeg
from scipy.signal import butter, sosfilt
SR=48000; FF=imageio_ffmpeg.get_ffmpeg_exe(); voice,track,out=sys.argv[1:4]; TEMPO=1.06
# start and end of each line in the voice file, where it starts in the video
LINES=[(0,2.50,.10),(2.90,5.80,2.50),(5.98,8.50,5.35),(8.58,12.18,8.00),(12.33,14.55,11.50),(14.70,16.58,14.50),(16.68,18.85,16.15),(19.10,21.58,18.10),(21.69,24.18,20.90),(24.26,29.00,24.20)]
if sys.argv[4:5]==['second']: LINES=[(.04,2.16,.2),(2.34,3.5,2.5),(3.85,7.58,3.95),(7.87,9.08,7.7),(9.32,11.02,9.0),(11.33,14.28,11.3),(14.58,16.58,14.4),(16.96,19.4,16.65),(19.71,21.74,19.3),(21.99,23.2,21.5),(23.47,26.03,22.8),(26.3,27.42,25.5)] # The second video.
def read(path,ch,extra=()): 
    b=subprocess.run([FF,'-loglevel','error','-i',path,*extra,'-ac',str(ch),'-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout; return np.frombuffer(b,np.float32).reshape(-1,ch).T.astype(float)
M=read(track,2); N=M.shape[1]; V=np.zeros(N)
for a,b,at in LINES:
    x=read(voice,1,('-af',f'atrim={a}:{b},asetpts=N/SR/TB,atempo={TEMPO}'))[0]; n=int(.02*SR); x[:n]*=np.linspace(0,1,n); x[-n:]*=np.linspace(1,0,n); i=int(at*SR); k=min(len(x),N-i); V[i:i+k]+=x[:k]; print(f'{at:5.2f} - {at+len(x)/SR:5.2f}')
f=lambda kind,hz,x:sosfilt(butter(2,hz,kind,fs=SR,output='sos'),x)
V=f('high',75,V); V=V+.35*f('band',[2200,5200],V)+.22*f('band',[110,240],V) # Clear, with some chest.
def follow(x,up,down,step=48):
    e=np.abs(x[:len(x)//step*step]).reshape(-1,step).max(1); y=np.zeros_like(e); v=0; ku,kd=np.exp(-step/SR/up),np.exp(-step/SR/down)
    for i,q in enumerate(e): v=q+(v-q)*(ku if q>v else kd); y[i]=v
    return np.interp(np.arange(len(x)),np.arange(len(y))*step,y)
V/=np.abs(V).max(); e=follow(V,.005,.12); V*=np.minimum(1,(np.maximum(e,1e-4)/.28)**-.55); V/=np.percentile(np.abs(V[np.abs(V)>.02]),99) # Even loudness.
talk=np.clip(follow(V,.03,.35)/.22,0,1); duck=1-talk*.66 # About 9 dB down.
mid=(M[0]+M[1])/2; dip=f('band',[500,3500],mid)*talk*.35; M=M*duck-dip*duck
mix=np.stack([M[0]*.80+V*.62,M[1]*.80+V*.62]); mix=np.tanh(mix*1.02); mix*=.89/np.abs(mix).max()
on=talk>.6; r=lambda x:20*np.log10(np.sqrt((x**2).mean())); print('voice over music while speaking: %.1f dB'%(r(V[on]*.62)-r(M[0][on]*.80)))
with wave.open(out,'wb') as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((mix.T*32767).astype('<i2').tobytes())
