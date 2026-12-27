# OSM 길(Overpass 응답 JSON) → bike/osmb/<코스>.json 의 "r" 칸에 더함 (2026-12-02, 무무 님: 「시야각에 있는 갈림길은 보여야 내가 아는 동네길로 인식」)
# 쓰임: python3 tools/bike/osm_roads.py <길 overpass.json> <코스id>
# 받는 법(PC): way["highway"](남,서,북,동); out geom tags;  — 코스 상자에서 150 m 쯤 넓게
# "a": [[종류(0 찻길 마당·1 걷는 광장), 경도×1e6, 위도×1e6, Δ경도, Δ위도, …]] 닫힌 다각형 (2026-12-08 추가)
# "r": [[종류, 너비×10(dm), 경도×1e6, 위도×1e6, Δ경도, Δ위도, …]]  종류 0 큰 찻길 · 1 작은 찻길 · 2 걷는 길/자전거길 · 3 계단 · 4 나무 데크길
# 넣는 길: 코스에서 KEEP m 안을 지나는 길만, 코스에서 FAR m 넘게 벗어난 점은 자름(화면에 안 보임). 코스와 거의 겹치는 길(70 % 넘게 6 m 안)은 코스 자체이므로 뺌.
# 너비(Claude 판단): 큰 찻길 = 차로 수 × 3.2 m(모르면 4차로), 작은 찻길 5 m(track 3.5), 걷는 길 2.2 m(width 태그 있으면 그 값), 자전거길 2.5 m, 계단 2 m
import json, math, re, sys
KEEP, FAR = int(__import__('os').environ.get('KEEP_CAR', 45)), int(__import__('os').environ.get('FAR', 220))  # KEEP_CAR: 찻길을 남길 거리. 45 m 면 교차로 건너편 길이 통째로 빠져 끊겨 보임(2026-12-24 강릉 → 160)
KEEP_WALK = int(__import__('os').environ.get('KEEP_WALK', 45))  # 걷는 길만 따로(강릉 150)
# OSM 이 실제와 다른 길(현장 사진로 확인한 것만): {OSM 길 번호: (종류, 너비 m)}. 종류 1 이고 너비 5.5 m 이상이면 가운데 노란 선을 그음(sideroads.js)
FIX = {
    # 강릉 경포호 둘레 자전거길(2026-12-20): 흙길 색이 아니라 포장 길 → 작은 아스팔트 길로, 폭 3 m (Claude 판단)
    77738503: (1, 3.0), 77738493: (1, 3.0), 77738506: (1, 3.0), 631067560: (1, 3.0), 471365798: (1, 3.0), 631067562: (1, 3.0), 1323996387: (1, 3.0),
    320469375: (0, 9.0),  # 강릉 경포로(출발점 남쪽·서쪽): 차로 수 태그가 없어 4차로 12.8 m 로 그려졌음 — 현장 자료로는 3차로 안팎(2026-12-24, 폭 9 m 는 Claude 판단)
    # 강릉 경포로·해안로 북서쪽 갈림길(정방향 3,445~3,785 m 옆): 차로 수 태그가 없어 모두 12.8 m 였음 — 현장 자료 확인(2026-12-24) 2차로 7 m 안팎, 한 차로 연결로 5 m
    185200814: (0, 7.0), 185200839: (0, 7.0), 582369368: (0, 7.0), 669271013: (0, 7.0), 185201002: (0, 7.6), 185200790: (0, 5.0), 185200806: (0, 5.0),
    1291318530: (1, 6.0),  # 남산 정상: 「서울한양도성 3코스」는 OSM 에 걷는 길 폭 2 m 로 적혀 있지만 현장 사진(2026-12-08 확인)로는 코스 끝에서 서쪽으로 이어지는 2차로 포장길(노란 겹선, 왼쪽 성곽) — 무무 님 「길이 끊긴것으로 나오잖아. 실제로 그렇지 않는데」
}
src, cid = sys.argv[1], sys.argv[2]
import os
root = os.environ.get('BIKE_ROOT', '/home/claude/repo/bike/')  # 2026-12-21: 저장소 자리 바뀜(옛 /home/claude/onekey01.github.io)
OUT = os.environ.get('OSMB_OUT')  # 미리보기 자료는 tools/bike/pre-osmb/<코스>.json 으로 (실제 앱 bike/osmb 는 건드리지 않음)
d = json.load(open(src, encoding='utf-8-sig'))
# 지도 선이 실제와 다른 길을 항공사진에서 읽은 선으로 바꿈: tools/bike/osmfix_<코스>.json (2026-12-24 강릉 창해로 — OSM 이 15~20 m 서쪽)
_fx = os.path.join(os.path.dirname(os.path.abspath(__file__)), f'osmfix_{cid}.json')
if os.path.exists(_fx):
    F = json.load(open(_fx)); keep_ = []
    for w in d['elements']:
        k = str(w.get('id'))
        if k in F.get('drop', []): continue  # 코스가 그대로 지나는 길
        if k == '185200685' and k in F: w['geometry'] = F[k] + [g for g in w['geometry'] if g['lat'] > 37.80095]
        if k + '_head' in F: w['geometry'] = F[k + '_head'][::-1] + [g for g in w['geometry'][::-1] if g['lon'] > 128.9155] if w['geometry'][0]['lon'] > w['geometry'][-1]['lon'] else w['geometry']
        if k in F.get('south_from', {}):  # 코스와 겹치는 북쪽 절반은 빼고 교차로에서 시작(2026-12-24)
            c_ = F['south_from'][k]; g_ = [g for g in w['geometry'] if g['lat'] < c_['lat']]
            w['geometry'] = g_ + [c_['start']] if g_[0]['lat'] < g_[-1]['lat'] else [c_['start']] + g_
        keep_.append(w)
    d['elements'] = keep_
s = open(root + 'src/realpts.js', encoding='utf-8').read()
pts = json.loads(re.search(r'"%s":\{"len":\d+,"pts":(\[\[.*?\]\])' % cid, s).group(1))
if len(sys.argv) > 3: pts = json.load(open(sys.argv[3]))  # 코스 선을 따로 줄 때([[경도, 위도]…]) — realcourses.js 에서 고친 코스(예: 강릉 자전거길, 2026-12-20)
kx, ky = 111320 * math.cos(math.radians(pts[0][1])), 110540
P = [(p[0] * kx, p[1] * ky) for p in pts]
def dist(q):
    best = 1e9
    for a, b in zip(P, P[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]; L = dx * dx + dy * dy or 1
        t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)); best = min(best, math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy))
    return best
num = lambda v: float(m.group()) if v and (m := re.search(r'\d+(\.\d+)?', v)) else 0
out, areas = [], []
for w in d['elements']:
    if w.get('type') != 'way' or 'geometry' not in w: continue
    t = w.get('tags', {}); hw = t.get('highway')
    if t.get('tunnel') in ('yes', 'building_passage') or t.get('layer', '0').startswith('-'): continue
    if t.get('area') == 'yes':  # 광장(포장된 넓은 마당): 2026-12-08 무무 님 「정상 반환지점 이후의 배경이 … 길이 끊긴 것으로 나오잖아」 — 남산 정상 광장이 빠져 길이 숲에서 끝났음
        if hw in ('pedestrian', 'footway', 'service') and 'geometry' in w:
            g = [(p['lon'], p['lat']) for p in w['geometry']]
            if min(dist((lo * kx, la * ky)) for lo, la in g) <= FAR:
                q = [(round(lo * 1e6), round(la * 1e6)) for lo, la in g]; row = [0 if hw == 'service' else 1, q[0][0], q[0][1]]
                for a, b in zip(q, q[1:]): row += [b[0] - a[0], b[1] - a[1]]
                areas.append(row)
        continue
    if hw in ('primary', 'secondary', 'tertiary', 'trunk', 'primary_link', 'secondary_link', 'tertiary_link'): kind, wd = 0, (num(t.get('lanes')) or 4) * 3.2
    elif hw in ('residential', 'unclassified', 'service', 'living_street', 'track'): kind, wd = 1, 3.5 if hw == 'track' else 5
    elif hw in ('path', 'footway', 'pedestrian', 'cycleway'): kind, wd = (4 if t.get('surface') == 'wood' or (t.get('bridge') and hw != 'cycleway') else 2), num(t.get('width')) or (2.5 if hw == 'cycleway' else 2.2)  # 걷는 다리(bridge) = 나무 데크길(2026-12-21 강릉 습지 다리, Claude 판단)
    elif hw == 'steps': kind, wd = 3, 2
    else: continue
    if w['id'] in FIX: kind, wd = FIX[w['id']]
    elif kind == 0 and not num(t.get('lanes')):  # 어림 폭 알림 — 코스 옆이면 현장 자료로 확인하고 FIX 에 적을 것
        near_ = min(dist((p['lon'] * kx, p['lat'] * ky)) for p in w['geometry'])
        if near_ < 40: print(f"  [확인 필요] 차로 수 없는 큰 찻길 way {w['id']} ({hw}) 코스에서 {near_:.0f} m — 12.8 m 로 어림함")
    g = [(p['lon'], p['lat']) for p in w['geometry']]; ds = [dist((lo * kx, la * ky)) for lo, la in g]
    cut = [False] * len(g)
    if w['id'] in FIX:  # 넓힌 길이 코스와 나란히 겹치는 부분은 뺌(코스 면을 덮었음 — roadface 시험) — 코스에서 4 m 넘게 떨어진 점과 그 바로 옆 점만 남기고, 빠진 자리에서 길을 끊음
        cut = [not (ds[i] > 4 or (i > 0 and ds[i - 1] > 4) or (i + 1 < len(g) and ds[i + 1] > 4)) for i in range(len(g))]
    keep = KEEP_WALK if kind in (2, 3, 4) else KEEP  # 공원 안 보행로·데크는 코스에서 멀어도 보임(2026-12-21 강릉 「공원이 허허벌판」)
    if min(ds) > keep or sum(1 for x in ds if x < 6) / len(ds) > 0.7: continue
    run = []
    def flush():
        if len(run) >= 2:
            q = [(round(lo * 1e6), round(la * 1e6)) for lo, la in run]; row = [kind, round(wd * 10), q[0][0], q[0][1]]
            for a, b in zip(q, q[1:]): row += [b[0] - a[0], b[1] - a[1]]
            out.append(row)
        run.clear()
    for i, (p, x) in enumerate(zip(g, ds)):
        if not cut[i] and (x <= FAR or (i > 0 and ds[i - 1] <= FAR) or (i + 1 < len(g) and ds[i + 1] <= FAR)): run.append(p)
        else: flush()
    flush()
# 손으로 더하는 길(현장 사진로 확인한 것만): {코스: [(종류, 너비 m, [(코스 끝에서 동쪽 m, 북쪽 m), …])]} — 좌표는 코스 마지막 점 기준
EXTRA = {
    # (2026-12-08 처음엔 남산 코스 끝 → 성곽길 이음 길을 여기 더했으나, 항공사진와 겹쳐 보니 코스 마지막 64 m 가 OSM 의 「개인 차량 진입로」(숲속)였음 → 코스 끝을 성곽길 위로 옮겨(realpts.js) 이음 길은 필요 없어짐)
}
for kind, wd, rel in EXTRA.get(cid, []):
    q = [(round((pts[-1][0] + ex / kx) * 1e6), round((pts[-1][1] + ny / ky) * 1e6)) for ex, ny in rel]; row = [kind, round(wd * 10), q[0][0], q[0][1]]
    for a, b in zip(q, q[1:]): row += [b[0] - a[0], b[1] - a[1]]
    out.append(row)
f = OUT or root + f'osmb/{cid}.json'; j = json.load(open(f, encoding='utf-8')); j['r'] = out + (F.get('extra_r', []) if os.path.exists(_fx) else []);  # extra_r: 항공사진에서 읽은 산책로
j['a'] = areas
json.dump(j, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
import os; print(cid, len(out), '길', len(areas), '광장', os.path.getsize(f), 'bytes', {k: sum(1 for r in out if r[0] == k) for k in range(5)})
