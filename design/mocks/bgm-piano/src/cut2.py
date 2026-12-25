import subprocess,numpy as np,base64,json,re
R='D:/Documents/HTA/My Projects/personal-website/';O=R+'design/mocks/bgm-piano/';B=40000;I=32*B;N=64*B;F=9600
def ff(*a,**k): return subprocess.run(['ffmpeg','-v','error','-y',*a],check=True,capture_output=True,**k).stdout
def rd(f): return np.frombuffer(ff('-i',f,'-ac','2','-ar','48000','-f','f32le','-'),np.float32).reshape(-1,2)
def wr(f,x,c='pcm_s24le'): ff('-f','f32le','-ar','48000','-ac','2','-i','-','-c:a',c,f,input=x.astype(np.float32).tobytes())
def lufs(f): return float(re.findall(r'I:\s+(-?[\d.]+)',subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',f,'-af','ebur128=framelog=quiet','-f','null','-'],capture_output=True,text=True,encoding='utf8').stderr)[-1])
db=lambda q:float(20*np.log10(np.sqrt((q**2).mean())+1e-9)); out={}
from live import Live
def align(x,m,ts=None):
    # 用整首的音符起点与录音的能量突变匹配，找下拍位置
    L=Live();on=np.array([n['start_time']/1.2 for t in(ts or {'wake':(4,),'dream':(6,8)}[m]) for n in L('get_clip_notes',track_index=t,clip_index=1)['notes']])
    v=x.mean(1);w,h=1024,96;fl=[];prev=None
    for i in range(0,len(v)-w,h*2):
        q=np.log1p(300*abs(np.fft.rfft(v[i:i+w]*np.hanning(w)))[2:60]);fl.append(0 if prev is None else np.maximum(q-prev,0).sum());prev=q
    fl=np.array(fl)-np.mean(fl);ds=np.arange(0,7,.004);sc=[]
    for d in ds:
        i=((on+d)*250).astype(int);sc.append(fl[i[i<len(fl)]].mean())
    k=int(np.argmax(sc));return round(float(ds[k])+.008,3),round(float(sc[k]/np.std(sc)),1)
for m in('wake','dream'):
    x=rd(f'full2_{m}.wav');dn,sc=align(x,m);print(m,'对齐',dn,sc,'分轨核对',[(t,align(x,m,(t,))) for t in({'wake':(4,),'dream':(6,8)}[m])]);s=int(dn*48000)-1440
    if s<0:x=np.vstack([np.zeros((-s,2),np.float32),x]);s=0
    assert s+I+2*N<=len(x),(s,len(x));y=x[s:s+I+2*N].copy()
    k=np.linspace(0,1,F)[:,None];y[-F:]=y[-F:]*np.cos(k*np.pi/2)**2+y[I+N-F:I+N]*np.sin(k*np.pi/2)**2   # 循环尾 -> 循环头
    wr('r.wav',y);g=-16.5-lufs('r.wav');z=y*10**(g/20);pk=20*np.log10(abs(z).max())
    wr('p.wav',np.vstack([z,z[I+N:I+N+48000]]),'pcm_f32le');ff('-i','p.wav','-af','alimiter=limit=0.84:attack=5:release=120:level=false:latency=true','-c:a','pcm_f32le','q.wav');z=rd('q.wav')[:len(y)]
    op,lp=z[:I+N],z[I+N:];print(m,'下拍',round((s+1440)/48000,3),'增益',round(g,1),'限幅前峰值',round(float(pk),1))
    for n,q in(('open',op),('loop',lp)):
        f=O+f'{m}-{n}';wr(f+'.wav',q);ff('-i',f+'.wav','-c:a','libmp3lame','-q:a','4',f+'.mp3');print(' ',n,'LUFS',lufs(f+'.wav'),'峰值',round(float(20*np.log10(abs(q).max())),1),'mp3样本',len(rd(f+'.mp3')),len(q),'每小节',[round(db(q[i*4*B:(i+1)*4*B])) for i in range(len(q)//(4*B))]);out[(m,n)]=f+'.mp3'
    st=lambda a,b:round(float(abs(a-b).max()),4);print('  接缝 开场→循环',st(op[-1],lp[0]),'循环→循环',st(lp[-1],lp[0]),'平时p99',round(float(np.percentile(abs(np.diff(z,axis=0)),99)),4),'开头每秒',[round(db(op[i*48000:(i+1)*48000])) for i in range(10)])
b=lambda f:base64.b64encode(open(f,'rb').read()).decode();P=R+'public/audio/'
S=lambda f:[[b(f(m,n)) for n in('open','loop')] for m in('wake','dream')]
open(O+'data.js','w').write('const BGM='+json.dumps({'new':S(lambda m,n:out[(m,n)]),'old':S(lambda m,n:P+f'{m}-{n}.mp3')}))
