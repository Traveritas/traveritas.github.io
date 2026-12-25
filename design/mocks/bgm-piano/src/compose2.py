# v2: 槽位 1 = 8 小节开场 + 循环两遍 (160 拍)。槽位 0 的第一版不动。
import random,json
from live import Live
L=Live(); I,N=32.0,64.0
C=[((43,50),(59,66,69)),((42,50),(57,64,66)),((40,47),(55,62,66)),((47,54),(57,62,64)),
   ((43,50),(59,62,66)),((42,49),(57,61,64)),((40,47),(55,57,62)),((45,52),(55,59,62))]
CI=[((47,54),(57,62,64)),((40,47),(55,62,66)),((42,49),(57,61,64)),((45,52),(55,59,62))]
def mk(R,o,end):
    def n(p,t,d,v,j=.018):
        t=max(0,t+R.uniform(0,j)); return dict(pitch=p,start_time=round(o+t,4),duration=round(min(d,end-t-.01),4),velocity=int(max(1,min(127,v+R.randint(-3,3)))))
    return n
def loop(o):
    n=mk(random.Random(7),o,N);W,WP,D,DP,DB=[],[],[],[],[]
    for i,(lo,up) in enumerate(C):
        b=i*8.0;q=-4 if i in(3,7) else 0
        W+=[n(lo[0],b,7.7,54+q),n(lo[1],b+.06,7.6,46+q)]
        W+=[n(p,b+1+k*(.05 if i%2==0 else 1),6.6-k*(i%2),51+q+k*2) for k,p in enumerate(up)]
        # 第二小节用中音轻轻托住，避免每两小节塌一次
        W+=[n(lo[1],b+4,3.7,42),n(up[0],b+4.5,3.2,41),n(up[1],b+5.25,2.6,43),n(up[2],b+6,1.9,42)]
        WP+=[n(p,b,7.95,46,0) for p in(lo[1],up[0],up[1])]
        DP+=[n(p-12,b,7.95,62,0) for p in(lo[0]+12,)+up]
        for k,(p,t) in enumerate(zip((lo[1],)+up,(0.5,2.0,3.5,5.75))): D.append(n(p,b+t,6,(41 if i==0 and k==0 else 46)-k*2,.06))
    W+=[n(*m) for m in[(78,9.5,1,64),(76,10.5,1,58),(69,11.5,3.8,55),(78,25.5,1,60),(76,26.5,1,56),(71,27.5,3.8,53),
        (76,41.5,1,63),(73,42.5,1,57),(69,43.5,1.5,54),(71,45.5,2.2,52),(76,58,1.5,53),(74,59.5,4,50)]]
    DB+=[n(*m,.05) for m in[(78,9.5,2,50),(76,11.5,2,46),(69,13.5,4,44),(71,20,2,36),(76,22,2,38),(78,24.5,4,40),
        (76,41.5,2,50),(73,43.5,2,46),(69,45.5,4,42),(81,52,3,30),(76,58,2,40),(74,60,3.9,38)]]
    return W,WP,D,DP,DB
def intro():
    n=mk(random.Random(11),0,I);W,WP,D,DP,DB=[],[],[],[],[]
    # 醒: 先是独自的动机，再有低音，再有和弦
    W+=[n(*m) for m in[(78,1.5,1,56),(76,2.5,1,52),(69,3.5,4.4,52),
        (40,8,7.7,46),(47,8.06,7.6,40),(66,9,6.5,44),(62,12,3.8,38),
        (42,16,7.7,49),(49,16.06,7.6,42),(57,17,6.6,45),(61,18,5.6,46),(64,19,4.6,48),(76,21.5,1,54),(73,22.5,1.4,50),
        (45,24,7.7,50),(52,24.06,7.6,44),(55,25,6.6,46),(59,26,5.6,46),(62,27,4.6,48),(71,28.5,3.3,46)]]
    for i,(lo,up) in enumerate(CI):
        b=i*8.0
        WP+=[n(p,b,7.95,46,0) for p in((lo[1],up[0]) if i<2 else(lo[1],up[0],up[1]))]
        DP+=[n(p,b,7.95,62,0) for p in((lo[0],lo[1]) if i==0 else (lo[0],up[0]-12,up[1]-12) if i==1 else(lo[0],)+tuple(x-12 for x in up))]
        if i: D+=[n(p,b+t,6,40+i*2-k*2,.06) for k,(p,t) in enumerate(list(zip((lo[1],)+up,(0.5,2,3.5,5.75)))[:1+i])]
    # 梦: 动机从倒影开始
    DB+=[n(*m,.05) for m in[(69,1,4,40),(71,5,4,34),(76,11,2,38),(78,13,4,38),(76,21.5,2,44),(73,23.5,2,40),(71,28,3.9,36)]]
    return W,WP,D,DP,DB
P=[a+b+c for a,b,c in zip(intro(),loop(I),loop(I+N))]
json.dump({m:min(x['start_time'] for t in ix for x in P[t]) for m,ix in(('wake',(0,)),('dream',(2,4)))},open('first2.json','w'))
for t,notes in zip(range(4,9),P):
    tr=L('get_track_info',track_index=t);assert tr['name'][0] in'醒梦'
    if tr['clip_slots'][1]['has_clip']:L('clear_notes_from_clip',track_index=t,clip_index=1)
    else:L('create_clip',track_index=t,clip_index=1,length=I+2*N)
    L('add_notes_to_clip',track_index=t,clip_index=1,notes=notes);L('set_clip_name',track_index=t,clip_index=1,name=tr['name'][0]+' v2 开场+循环×2');print(t,len(notes))
