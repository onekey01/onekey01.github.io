# OSM 건물(Overpass 응답 JSON) → 앱에 넣는 작은 파일 bike/osmb/<코스>.json  (2026-12-01, 길가 시설 3단계)
# 쓰임: python3 tools/bike/osm_buildings.py <건물 overpass.json> <코스id> [<주차장 overpass.json>]
# 주차장(2026-12-02): amenity=parking 중 지상만 → "p": [[경도×1e6, 위도×1e6, Δ경도, Δ위도, …]] (cars.js 가 차를 세움)
# 파일 모양: { "credit": "...", "b": [[층수, 높이m, 경도×1e6, 위도×1e6, Δ경도, Δ위도, …], …] }  (층수·높이 모르면 0)
# OSM 자료는 ODbL — 출처(© OpenStreetMap 기여자)만 밝히면 앱에 넣어 배포 가능. 화면 출처 표시는 도로 출처 줄에 이미 있음.
# 받는 법: 길에서 400 m 안 격자 칸들로 Overpass 질의 (way["building"](칸);… out geom tags;) — PC 에서 받음(작업 공간은 Overpass 접속 불가)
import json, re, sys

src, cid = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding='utf-8-sig'))
num = lambda v: float(m.group()) if v and (m := re.search(r'\d+(\.\d+)?', v)) else 0
out, seen = [], set()
for w in d.get('elements', []):
    if w.get('type') != 'way' or w['id'] in seen or 'geometry' not in w: continue
    seen.add(w['id'])
    g = w['geometry']
    if len(g) < 4 or (g[0]['lat'], g[0]['lon']) != (g[-1]['lat'], g[-1]['lon']): continue
    t = w.get('tags', {})
    if t.get('building') in ('roof', 'construction', 'ruins') or t.get('layer', '0').startswith('-'): continue
    lv, h = int(num(t.get('building:levels'))), round(num(t.get('height')), 1)
    pts = [(round(p['lon'] * 1e6), round(p['lat'] * 1e6)) for p in g[:-1]]
    row = [lv, h, pts[0][0], pts[0][1]]
    for a, b in zip(pts, pts[1:]): row += [b[0] - a[0], b[1] - a[1]]
    out.append(row)
park = []
if len(sys.argv) > 3:
    for w in json.load(open(sys.argv[3], encoding='utf-8-sig')).get('elements', []):
        g, t = w.get('geometry'), w.get('tags', {})
        if not g or len(g) < 4 or (g[0]['lat'], g[0]['lon']) != (g[-1]['lat'], g[-1]['lon']): continue
        if t.get('parking', 'surface') not in ('surface', 'street_side', 'lane') and t.get('parking'): continue
        if t.get('layer', '0').startswith('-') or t.get('building'): continue
        pts = [(round(p['lon'] * 1e6), round(p['lat'] * 1e6)) for p in g[:-1]]
        row = [pts[0][0], pts[0][1]]
        for a, b in zip(pts, pts[1:]): row += [b[0] - a[0], b[1] - a[1]]
        park.append(row)
json.dump({'credit': '© OpenStreetMap 기여자 (ODbL)', 'b': out, 'p': park}, open(f'/home/claude/onekey01.github.io/bike/osmb/{cid}.json', 'w'), separators=(',', ':'))
print(cid, len(out), 'buildings', len(park), 'parking')
