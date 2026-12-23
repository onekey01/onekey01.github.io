import json,glob,numpy as np
from PIL import Image
from scipy.optimize import minimize
from scipy.spatial import cKDTree
D='/tmp/claude-tool-results/669d87a9-6070-5608-8a17-75f8214ef6e2/'
names={'1.2':'8m61jy','1.6':'vbkep7','2.2':'b3swcv','2.5':'7e752x','2.9':'nctqqd','3.1':'9lt6de'}
g=json.load(open('/tmp/gk9.json')); P=np.array(g['pts'],float); lat0=37.797
M=np.c_[(P[:,0]-128.9045)*88200,-(P[:,1]-lat0)*111000]
s=np.r_[0,np.cumsum(np.hypot(*np.diff(M,axis=0).T))]; tot=s[-1]
u=np.arange(0,tot,4); C=np.c_[np.interp(u,s,M[:,0]),np.interp(u,s,M[:,1])]
masks=[];dots={}
for k,n in names.items():
    a=np.array(Image.open(glob.glob(D+f'*{n}*')[0]).convert('RGB')).astype(int)
    r,gg,b=a[...,0],a[...,1],a[...,2]
    o=(r>190)&(gg>110)&(gg<190)&(b<90); y,x=np.nonzero(o); dots[k]=(x.mean(),y.mean(),len(x))
    w=(a.min(2)>215); w[:14]=False; masks.append(w)
W=np.sum(masks,0)>=4; y,x=np.nonzero(W); Q=np.c_[x,y].astype(float)
print('outline px',len(Q),Q.min(0),Q.max(0)); print(dots)
# 영상은 호숫가 한 바퀴: 윤곽 픽셀이 코스선에서 떨어진 거리 최소(잘라낸 평균: 동쪽 해변 구간은 다를 수 있음)
T=cKDTree(C)
def tf(p,Q): 
    c_,s_=np.cos(p[3]),np.sin(p[3]); q=(Q-[54,65])*p[0]; return np.c_[q[:,0]*c_-q[:,1]*s_+p[1],q[:,0]*s_+q[:,1]*c_+p[2]]
Cs=C[(u<2100)|(u>3500)] # 호숫가 구간(찻길 구간은 영상과 다를 수 있어 제외)
def cost(p):
    if not 8<p[0]<30 or abs(p[3])>.35: return 1e3
    q=tf(p,Q); d1=np.sort(T.query(q)[0]); d2=np.sort(cKDTree(q).query(Cs)[0])
    return d1[:int(.8*len(d1))].mean()+d2[:int(.9*len(d2))].mean()
best=None
for sc in (12,15,18,21,24):
  for tx in (-400,-150,100,350):
    for ty in (-300,-50,200):
      r=minimize(cost,[sc,tx,ty,0],method='Nelder-Mead',options=dict(maxiter=600,initial_simplex=np.array([[sc,tx,ty,0],[sc*1.1,tx,ty,0],[sc,tx+80,ty,0],[sc,tx,ty+80,0],[sc,tx,ty,.06]])))
      if best is None or r.fun<best.fun: best=r
print('fit scale m/px,tx,ty,rot',best.x,'mean err m',best.fun)
for k in sorted(dots,key=float):
    q=tf(best.x,np.array([dots[k][:2]])); d,i=T.query(q); print('video km',k,'fwd',round(u[i[0]]),'rev',round(tot-u[i[0]]),'off m',round(d[0]))

q=tf(best.x,Q)
from PIL import ImageDraw
im=Image.new('RGB',(900,900),'white');d=ImageDraw.Draw(im);f=lambda p:((p[0]+1000)*.42,(p[1]+1000)*.42)
d.line([f(p) for p in C],fill='blue',width=2)
for p in q: x,y=f(p); d.ellipse([x-2,y-2,x+2,y+2],fill='gray')
for k in dots: x,y=f(tf(best.x,np.array([dots[k][:2]]))[0]); d.ellipse([x-6,y-6,x+6,y+6],fill='orange'); d.text((x+8,y),k,fill='red')
for m in range(0,4800,200): x,y=f(C[int(m/4)]); d.text((x-20,y-12),str(m),fill='blue')
im.save('/tmp/fit.png')
