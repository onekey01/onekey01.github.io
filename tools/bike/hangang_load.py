import json,math
from shapely.geometry import LineString,Polygon,box,Point,MultiPolygon
from shapely.ops import polygonize,unary_union,linemerge
from shapely import affinity
A=json.load(open('areas.json'))['elements'];R=json.load(open('roads.json'))['elements'];V=json.load(open('river.json'))['elements']
LA0=37.512;X=111320*math.cos(math.radians(LA0));Y=110990
f=lambda lo,la:((lo-126.965)*X,(la-LA0)*Y);g=lambda x,y:(round(x/X+126.965,6),round(y/Y+LA0,6))
s=open('/home/claude/repo/bike/src/realpts.js',encoding='utf8').read()
P=json.JSONDecoder().raw_decode(s[s.index('REALDATA = ')+11:])[0]['hangang']['pts']
C=LineString([f(*p) for p in P])
geo=lambda w:[f(p['lon'],p['lat']) for p in w['geometry']]
ways=[LineString(geo(w)) for w in V]
B=box(-4300,-2000,4200,2850)
clip=[w.intersection(B) for w in ways]
u=unary_union([c for c in clip if not c.is_empty]+[B.exterior])
polys=list(polygonize(u))
river=None
seed=[Point(f(126.955,37.5235)),Point(f(126.975,37.5120)),Point(f(126.948,37.5195))]
W=W_=[p for p in polys if any(p.contains(q) for q in seed)]
print('조각',len(polys),[round(p.area) for p in polys if p.area>5000][:20],'강',[round(p.area) for p in W],[len(p.interiors) for p in W])
for p in W: print([ (round(Polygon(i).area),g(*Polygon(i).centroid.coords[0])) for i in p.interiors])
cyc={w['id']:LineString(geo(w)) for w in R if w['tags'].get('highway')=='cycleway' and '한강' in w['tags'].get('name','')}
U=unary_union(list(cyc.values()))
import collections
for d in range(0,int(C.length),150):
    q=C.interpolate(d);a=U.distance(q);b=min((c.distance(q),k) for k,c in cyc.items())
    print(d,round(a,1),b[1],'물',round(min(w.exterior.distance(q) for w in W)),end=' | ')
print(C.length)
