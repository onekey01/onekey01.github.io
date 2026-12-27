import json
d=json.load(open('roads.json'));keep=[]
exec(open('b.py').read().split("rows=[]")[0])
import builtins,pickle
K=LineString(pickle.load(open('k.pkl','rb'))[0])
CUT=json.load(open('cut.json'))
for w in d['elements']:
    if str(w['id']) in CUT: w['geometry']=[{'lon':a,'lat':b} for a,b in CUT[str(w['id'])]]
    t=w.get('tags',{})
    if not w.get('geometry') or w['id'] in(320797964,320797973,320797974):continue
    L=LineString(geo(w)) if len(w['geometry'])>1 else None
    if L is None: continue
    if t.get('bridge') not in (None,'no') and (L.length>65 or t.get('layer','0') not in('0','1')): continue
    if '한강남자전거길' in t.get('name','') and L.distance(C)<20 and L.interpolate(0.5,normalized=True).distance(C)<16: continue
    if not t.get('lanes') and t.get('highway') in('primary','secondary','tertiary','trunk'): t['lanes']='2'
    if not t.get('lanes') and t.get('highway','').endswith('_link'): t['lanes']='1.5'
    if t.get('highway') in('trunk','primary','secondary','trunk_link','primary_link') and L.distance(K)<27 and (t.get('bridge') in(None,'no')): # 올림픽대로가 자전거길에 너무 붙은 자리: 둑 비탈이 들어갈 만큼 바깥으로(지도 선·폭 어림 오차)
        G=[]; n=max(2,int(L.length/8)); L=LineString(geo(w)); mv=0
        for k in range(n+1):
            q=L.interpolate(k/n,normalized=True); c=K.interpolate(K.project(q)); D=max(0.5,q.distance(c)); need=float(t['lanes'])*1.6+1.9+14
            if D<need and 5<K.project(q)<K.length-5: q=Point(c.x+(q.x-c.x)*need/D,c.y+(q.y-c.y)*need/D); mv=max(mv,need-D)
            a,b=g(q.x,q.y); G.append({'lon':a,'lat':b})
        w['geometry']=G; builtins.print('찻길 비킴',w['id'],round(mv,1))
    keep.append(w)
d['elements']=keep;json.dump(d,open('roads2.json','w'));builtins.print(len(keep))
