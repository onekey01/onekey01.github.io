# 한강 코스 자료 만들기 (2026-12-27): OSM(ODbL) 길·강·다리 → bike/src/hangang.js
import json,math,sys
exec(open('hangang_load.py').read().split("import collections")[0].replace("print","(lambda *a,**k:0)"))
import builtins;p=builtins.print
from shapely.ops import substring,nearest_points
WY={w['id']:w for w in R+A if w.get('geometry')}
Ln=lambda i:LineString(geo(WY[i]))
# 1) 코스 선: 한강남자전거길에 맞춤
cl=[v for v in cyc.values() if v.distance(C)<16]
cyU=unary_union(cl); S=[]
d=0
while d<C.length:
    q=C.interpolate(d); 
    if d<6440:
        n=nearest_points(cyU,q)[0]; e=n.distance(q); k=min(1,(6440-d)/120)
        if 0.3<e<14: q=Point(q.x+(n.x-q.x)*k,q.y+(n.y-q.y)*k)
    S.append((q.x,q.y)); d+=4
S.append(C.coords[-1])
# 되돌아가는 점 빼기 + 고르기
T=[S[0]]
for a in S[1:]:
    if math.hypot(a[0]-T[-1][0],a[1]-T[-1][1])<1.5: continue
    s_=C.project(Point(a)); a0=C.interpolate(max(0,s_-3)); a1=C.interpolate(s_+3)
    if (a[0]-T[-1][0])*(a1.x-a0.x)+(a[1]-T[-1][1])*(a1.y-a0.y)<=0: continue
    T.append(a)
for _ in range(6): T=[T[0]]+[((T[i-1][0]+2*T[i][0]+T[i+1][0])/4,(T[i-1][1]+2*T[i][1]+T[i+1][1])/4) for i in range(1,len(T)-1)]+[T[-1]]
c2=LineString(T); 
turn=[]
for i in range(1,len(T)-1):
    a1=math.atan2(T[i][1]-T[i-1][1],T[i][0]-T[i-1][0]);a2=math.atan2(T[i+1][1]-T[i][1],T[i+1][0]-T[i][0]);t=abs((a2-a1+math.pi)%(2*math.pi)-math.pi)
    turn.append((round(math.degrees(t)),round(c2.project(Point(T[i])))))
p('가장 큰 꺾임',sorted(turn)[-12:],'길이',round(C.length),round(c2.length))
c3=c2.simplify(0.15); PTS=[g(*q) for q in c3.coords]; p('점',len(PTS))
K=c3
v=[(t_,d_) for t_,d_ in turn if d_>6400]; dm=[d_ for t_,d_ in v if t_>15]; lo,hi=min(dm)-22,max(dm)+22
A0,A1,B0,B1=K.interpolate(lo-4),K.interpolate(lo),K.interpolate(hi),K.interpolate(hi+4); L_=math.dist(A1.coords[0],B0.coords[0])*0.42
u=((A1.x-A0.x)/4,(A1.y-A0.y)/4); w=((B1.x-B0.x)/4,(B1.y-B0.y)/4); Q=[A1.coords[0],(A1.x+u[0]*L_,A1.y+u[1]*L_),(B0.x-w[0]*L_,B0.y-w[1]*L_),B0.coords[0]]
cur=[tuple((1-t)**3*Q[0][z]+3*(1-t)**2*t*Q[1][z]+3*(1-t)*t*t*Q[2][z]+t**3*Q[3][z] for z in(0,1)) for t in [k/14 for k in range(15)]]
K=LineString(list(substring(K,0,lo-1).coords)+cur+list(substring(K,hi+1,K.length).coords)); p('끝 모퉁이 둥글게',round(lo),round(hi),round(K.length)); PTS=[g(*q) for q in K.coords]
rv0=unary_union(W_)
wet=[d for d in range(6300,int(K.length)) if rv0.contains(K.interpolate(d))]; p('끝에서 물 위',wet[:1],wet[-1:],len(wet))
if wet:
    e=wet[0]
    K=substring(K,0,e-6); PTS=[g(*q) for q in K.coords]; p('코스 끝을 물가 앞에서',round(K.length))
# 2) 강
bb=box(-4480,-2640,4630,3410)
rv=unary_union(W_).intersection(box(-4300,-2000,4200,2850)).buffer(0)
if rv.geom_type!='Polygon': rv=max(rv.geoms,key=lambda z:z.area)
BP=Polygon(geo([w for w in A if w['id']==248405787][0])).buffer(0).intersection(box(-4300,-2000,4200,2850)); rv=unary_union([rv,BP.buffer(0.6)]); rv=max(getattr(rv,'geoms',[rv]),key=lambda z:z.area) # 반포천 어귀
rv=rv.simplify(0.5); p('강',round(rv.area),len(rv.exterior.coords),len(rv.interiors))
ring=lambda r:[list(g(*q)) for q in list(r.coords)[:-1]]
RIV=dict(level=5,C=3,name='한강',rings=[ring(rv.exterior)],holes=[ring(i) for i in rv.interiors if Polygon(i).area>1000])
# 3) 다리
BR=[]
pl=lambda L:[v for q in L.simplify(0.3).coords for v in g(*q)]
def add(kind,L,w,top,**o): BR.append(dict(kind=kind,w=w,top=top,line=pl(L),**o))
def orient(L,near=K):  # 코스(남쪽) 쪽이 시작
    a,b=Point(L.coords[0]),Point(L.coords[-1]); return L if a.distance(near)<=b.distance(near) else LineString(list(L.coords)[::-1])
def join(ids): 
    m=linemerge([Ln(i) for i in ids]); return m if m.geom_type=='LineString' else max(m.geoms,key=lambda z:z.length)
clip=box(-4300,-2300,4400,3000)
CON=[0.62,0.61,0.58]
# 원효대교: 2차로 둘 — 아래가 둥근 콘크리트 보
for i in(452567350,204683967): # 둔치 위 앞부분은 파란 철보(현장 자료), 물 위는 콘크리트 보
    L=orient(Ln(i)).intersection(clip); q=230
    add('beam',substring(L,0,q),9.6,16.5,th=1.9,gap=46,pier='wall',c=[0.22,0.42,0.63],ends=[1,0]); add('beam',substring(L,q,L.length),9.6,16.5,th=2.0,haunch=4.2,gap=100,pier='wall',c=CON,ends=[0,1])
CUT={}
def extend(L,me): # 고가 끝이 코스 바로 옆(28 m 안)이면 이어지는 찻길을 따라 더 내어, 코스를 다 건넌 뒤 땅에 닿게
    for q in(-1,0):
        cs=list(L.coords); cs=cs if q==-1 else cs[::-1]; e=cs[-1]; 
        TH=28 if q==-1 else 16
        if K.distance(Point(e))>TH: continue
        for w in R:
            if not w.get('geometry') or w['id']==me or w['tags'].get('highway')!='trunk' or w['tags'].get('bridge'): continue
            G=geo(w); 
            if math.dist(G[-1],e)<0.5: G=G[::-1]
            if math.dist(G[0],e)>=0.5: continue
            NL=LineString(G); x=4; far=0
            while x<min(NL.length-5,330):
                far=far+1 if K.distance(NL.interpolate(x))>TH else 0
                if far>5 or (q==0 and x>=130): break
                x+=4
            A_=substring(NL,0,x);B_=substring(NL,x-1,NL.length); cs=cs+list(A_.coords)[1:]; CUT[w['id']]=[g(*c) for c in B_.coords]; p('고가 늘림',me,q,round(x)); break
        L=LineString(cs if q==-1 else cs[::-1])
    return L
# 노량대교: 코스 왼쪽 위로 나란한 고가 세 줄
for i,w in((228476242,18.6),(228476234,9.6),(1384129336,9.6)):
    L=Ln(i); L=L if K.project(Point(L.coords[0]))<K.project(Point(L.coords[-1])) else LineString(list(L.coords)[::-1])
    L=extend(L,i); add('beam',L,w,14.2,th=2.2,gap=30,pier='oct',c=[0.56,0.55,0.52],ends=[1,1],taper=36,**(dict(taper0=95) if i==228476242 else {}))
# 노들로 고가(땅 쪽)
for i,w in((469332627,10),(623373675,10)): add('beam',Ln(i),w,17,th=1.8,gap=35,pier='round',c=CON,ends=[1,1])
# 자전거길을 덮는 고가(땅 쪽 바닥판): 다리발이 길 양옆에 섬 — 현장 자료(2026-11 모습) 3.25~3.35, 4.06~4.2 km
for a,b in((3252,3348),(4056,4206)):
    n=int((b-a)/6); Q=[]
    for k in range(n+1):
        d=a+(b-a)*k/n; p0=K.interpolate(d-3);p1=K.interpolate(d+3);l=p0.distance(p1);q=K.interpolate(d);Q.append((q.x+(p1.y-p0.y)/l*3.2,q.y-(p1.x-p0.x)/l*3.2))
    add('beam',LineString(Q),12,14.2,th=1.9,gap=30,pier='round',po=[-5.2],c=[0.56,0.55,0.52],ends=[0,0])
# 한강철교 네 줄: 다리 바닥 도형의 긴 축
GR=[[0.16,0.33,0.27],[0.62,0.65,0.64],[0.47,0.66,0.56],[0.47,0.66,0.56]];RB=[]
for i in(880050987,880050988,880050989,880050990):
    P=Polygon(geo(WY[i])); rr=list(P.minimum_rotated_rectangle.exterior.coords); e=sorted(((math.dist(rr[k],rr[k+1]),k) for k in range(4)))
    k=e[0][1]; a=((rr[k][0]+rr[k+1][0])/2,(rr[k][1]+rr[k+1][1])/2); b=((rr[(k+2)%4][0]+rr[(k+3)%4][0])/2,(rr[(k+2)%4][1]+rr[(k+3)%4][1])/2); w=e[0][0]
    L=orient(LineString([a,b])); s,t=L.coords; ux,uy=(s[0]-t[0])/L.length,(s[1]-t[1])/L.length
    L=LineString([(s[0]+ux*45,s[1]+uy*45),t]); p('철교',WY[i]['tags'].get('name'),round(w,1),round(L.length),'코스 교차',round(K.project(L.intersection(K))) if L.intersects(K) else None)
    RB.append((K.project(L.intersection(K)) if L.intersects(K) else 9e9,L,round(min(w,10),1)))
for k,(x,L,w) in enumerate(sorted(RB,key=lambda q:q[0])): add('truss',L,w,14.6,th=0.9,gap=62,pier='round',c=GR[k],h=8 if k==0 else 9.5,panel=7.75,ends=[0,0],**(dict(hump=3.2) if k==0 else dict(slant=1) if k>1 else {}))
# 한강대교: 남쪽 아치 + 노들섬 북쪽 보
SIL=[0.74,0.76,0.76]
for ids in((65370729,),(65370689,)):
    L=orient(Ln(ids[0])); p('한강대교',round(L.length),round(K.project(L.intersection(K))) if L.intersects(K) else None,round(L.distance(K)),'물',[round(L.project(Point(q))) for q in getattr(L.intersection(rv.boundary),'geoms',[])])
    add('arch',L,12.4,17.2,cu=[0.5,0.2,0.14],th=1.3,gap=round(L.length/6,2),pier='wall',c=SIL,rise=10.5,s0=0,n=6,ends=[0,0])
for i in(65370732,418241996): add('beam',orient(Ln(i)),13,17.2,th=2.2,gap=40,pier='wall',c=SIL,ends=[0,0])
# 동작대교: 양옆 찻길(파란 보) + 가운데 전철(파란 아치)
BL=[0.27,0.47,0.66]
for ids in((931397910,65390946,1571979560),(585352847,1571979561)):
    try:
        L=orient(join(ids)); add('beam',L.intersection(clip),14.5,17.5,th=2.6,gap=40,pier='round',c=BL,ends=[1,0]); p('동작',round(L.length),K.project(L.intersection(K)) if L.intersects(K) else round(L.distance(K)))
    except Exception as e: p(e)
M=Ln(65370644);N=Ln(640794437)
M=M if M.coords[0][1]<M.coords[-1][1] else LineString(list(M.coords)[::-1]);N=N if N.coords[0][1]<N.coords[-1][1] else LineString(list(N.coords)[::-1])
mid=LineString([((a.x+b.x)/2,(a.y+b.y)/2) for a,b in((M.interpolate(k/60,True),N.interpolate(k/60,True)) for k in range(61))])
qs=getattr(mid.intersection(rv.boundary),'geoms',[mid.intersection(rv.boundary)]);p('전철',round(mid.length),'물가',[round(mid.project(q)) for q in qs],'코스',round(mid.project(mid.intersection(K))))
w0=mid.project(qs[0]);add('arch',mid,11.2,19,th=2.4,gap=80,pier='round',c=[0.45,0.66,0.8],rise=11,s0=round(min(mid.project(q) for q in qs))+60,n=5,ends=[0,0])
# 서래섬으로 건너는 짧은 다리 셋
for i in(320797964,320797973,320797974):
    L=Ln(i); a,b=L.coords[0],L.coords[-1]; n_=L.length; ux,uy=(b[0]-a[0])/n_,(b[1]-a[1])/n_; L=LineString([(a[0]-ux*5,a[1]-uy*5),(b[0]+ux*5,b[1]+uy*5)]); add('beam',L,3.2,8.4,th=0.5,gap=11,pier='round',c=[0.63,0.61,0.57],ends=[1,1],taper=9)
# 반포대교(위)·잠수교(아래)
for i in(1091571409,1091571410): add('beam',orient(Ln(i)),13.5,19.5,th=2,gap=40,pier='round',c=[0.7,0.7,0.68],ends=[0,0])
add('beam',orient(Ln(596516315)),18,8.6,th=1.1,gap=15,pier='round',c=CON,ends=[0,0])
open('/home/claude/repo/bike/src/hangang.js','w',encoding='utf8').write('// 한강 코스 자료 (2026-12-27, tools/bike/hangang_gen.py 가 만듦 — 손으로 고치지 말 것)\n// 길·강·다리 자리: © OpenStreetMap contributors (ODbL). 다리 높이·굵기·빛깔은 현장 자료를 보고 정한 어림(Claude 판단)\nexport const HG_PTS = '+json.dumps(PTS)+';\nexport const HG_LAKES = '+json.dumps([RIV],ensure_ascii=False)+';\n/* line: [경도, 위도, …], top: 길바닥 높이(m, 해발), w: 폭, th: 두께, gap: 다리발 간격 */\nexport const HG_BRIDGES = '+json.dumps(BR)+';\n')
json.dump(CUT,open('cut.json','w'));import pickle;pickle.dump((list(K.coords),rv,BR),open('k.pkl','wb'))
# 거리표
for nm,L in(('원효',Ln(452567350)),('노량5',Ln(228476242)),('동작',Ln(585352847)),('4호',Ln(65370644))):
    if L.intersects(K): p(nm,round(K.project(L.intersection(K).centroid)))
