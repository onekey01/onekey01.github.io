import json
d=json.load(open('roads.json'));keep=[]
exec(open('b.py').read().split("rows=[]")[0])
import builtins
CUT=json.load(open('cut.json'))
for w in d['elements']:
    if str(w['id']) in CUT: w['geometry']=[{'lon':a,'lat':b} for a,b in CUT[str(w['id'])]]
    t=w.get('tags',{})
    if not w.get('geometry'):continue
    L=LineString(geo(w)) if len(w['geometry'])>1 else None
    if L is None: continue
    if t.get('bridge') not in (None,'no') and (L.length>65 or t.get('layer','0') not in('0','1')): continue
    if '한강남자전거길' in t.get('name','') and L.distance(C)<20 and L.interpolate(0.5,normalized=True).distance(C)<16: continue
    if not t.get('lanes') and t.get('highway') in('primary','secondary','tertiary','trunk'): t['lanes']='2'
    if not t.get('lanes') and t.get('highway','').endswith('_link'): t['lanes']='1.5'
    keep.append(w)
d['elements']=keep;json.dump(d,open('roads2.json','w'));builtins.print(len(keep))
