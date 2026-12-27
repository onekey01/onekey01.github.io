// 갈림길(옆길): 코스에서 보이는 실제 옆길을 바닥에 깔아 줌 — 들어갈 수는 없고 보이기만 함
// (2026-12-02 무무 님: 「시야각에 있는 갈림길은 보여야 진짜 내가 아는 동네길로 인식이 될 거야」)
// 자료: bike/osmb/<코스>.json 의 "r" (tools/bike/osm_roads.py 가 OSM 에서 만듦, 앱에 들어 있어 인터넷 없이 나옴)
// 돌려주는 것: hit(x,z,r) = 옆길 위인지(나무·가짜 건물이 피함), gaps = [[i0,i1,'L'|'R',찻길?]] 코스와 만나는 자리(울타리·옹벽·인도 턱을 끊음)
import * as THREE from 'three';
import { asphaltTexture } from './textures.js';
import * as RP from './roadpoly.js';

const COL = [0x35363a, 0x3a3b3f, 0x6b5a45, 0x7d7468, 0x735638]; /* 걷는 길 = 다져진 흙길 색(회색 콘크리트처럼 보여 산길로 안 읽혔음 — 무무 님 2026-12-03) */ // 큰 찻길 · 작은 찻길 · 걷는 길 · 계단 · 나무 데크
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 광장 돌판 무늬: 60×40 cm 돌판 엇갈려 깔기 + 줄눈, 판마다 밝기 조금씩. 한 장 = 3 m × 3 m */
let pavTex = null;
function pavingTexture() { if (pavTex) return pavTex; const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  x.fillStyle = '#9a958c'; x.fillRect(0, 0, S, S); const pw = S / 5, ph = S / 7.5; let r = 7;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 6; i++) { r = (r * 9301 + 49297) % 233280; const l = 228 + Math.floor((r / 233280) * 24) - 12; x.fillStyle = `rgb(${l},${l - 3},${l - 9})`; x.fillRect(i * pw + (j % 2) * pw / 2 + 1.5, j * ph + 1.5, pw - 3, ph - 3); }
  pavTex = new THREE.CanvasTexture(cv); pavTex.wrapS = pavTex.wrapT = THREE.RepeatWrapping; pavTex.colorSpace = THREE.SRGBColorSpace; pavTex.anisotropy = 4; return pavTex; }
export function buildSideRoads(group, rows, path, groundAt, roadHalf, surfAt = (x, z) => groundAt(x, z).y, walkW = () => 0, areas = [], liftAt = null) { /* liftAt(i): 코스 표본 i 옆 찻길을 땅보다 몇 m 높일지(찻길이 자전거길보다 높은 둑 위에 있는 자리) */
  const RH = () => roadHalf; /* path.nearest().dist 는 넓은 구간의 더한 폭(path.extra)을 이미 뺀 값 — 여기서 또 더하면 골목이 그만큼 짧게 끊김(2026-12-24 실수) */
  const crossAt = (i, tx, tz) => { const i0 = Math.max(0, i - 2), i1 = Math.min(path.n, i + 2), px = path.x[i1] - path.x[i0], pz = path.z[i1] - path.z[i0]; return Math.abs(px * tz - pz * tx) / (Math.hypot(px, pz) || 1); };
  const liftOf = (nr) => liftAt ? liftAt(nr.i) * (1 - smooth(26, 46, nr.dist)) : 0, carLift = [], carLow = []; /* carLow: 코스 면 아래로 내린 꼭짓점 */
  // 찻길(아스팔트 무늬) · 걷는 길(색) · 가운데 노란 선 — 세 묶음
  const CAR = { P: [], U: [], I: [] }, FOOT = { P: [], C: [], I: [] }, LP = [], li = [], cells = new Set(), G = 2, gaps = [], col = new THREE.Color(); let inside = 0;
  const asph = new Map(); /* 실제로 그린 찻길 아스팔트 조각(8 m 칸 → [x0,z0,x1,z1,반폭]) — onCar 가 씀 */
  const mark = (x, z, r) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) cells.add(gx * 100003 + gz); };
  const sideOf = (i, x, z) => { const i0 = Math.max(0, i - 1), i1 = Math.min(path.n, i + 1); return (x - path.x[i]) * (path.z[i1] - path.z[i0]) - (z - path.z[i]) * (path.x[i1] - path.x[i0]) > 0 ? 'L' : 'R'; };
  const flat = new Map(), acc = new Map(); /* 1 m 칸 → [찻길 높이, 세기 0~1]. acc 는 모으는 중(겹치는 길은 평균 — 먼저 온 길 높이만 쓰면 겹친 자리에서 다른 길이 2 m 까지 떴음) */
  /* 큰 찻길 꾸밈(무무 님 2026-12-04 「시작점 뒷배경이 아직도 안 됐어」): 흰 차선·횡단보도·양쪽 인도·가로수. 코스 끝(출발점·반환점)에 큰 찻길이 닿으면 그 자리가 삼거리 */
  const WHT = { P: [], I: [] }, SWK = { P: [], C: [], I: [] }, trees = [], bigCells = new Set(), JR = 13, ZR = 17.5;
  const ends = [[0, 1], [path.n, path.n - 1]].map(([e, j]) => { const ox = path.x[e] - path.x[j], oz = path.z[e] - path.z[j], l = Math.hypot(ox, oz) || 1; return { x: path.x[e], z: path.z[e], ox: ox / l, oz: oz / l, i: e, big: false }; });
  const endD = (x, z) => Math.min(...ends.map((e) => Math.hypot(x - e.x, z - e.z)));
  /* 코스 끝 4 m 안쪽에 걸치는 찻길 점은 자르지 않음: 출발점이 큰 찻길 가장자리에 붙어 있어, 「코스에 닿는 단면은 통째로 뺀다」는 규칙이 삼거리 한복판을 흙바닥 구멍으로 만들었음. 겹치는 점은 코스 면 아래로 내림 */
  const beh = (x, z) => ends.some((e) => (x - e.x) * e.ox + (z - e.z) * e.oz > 0.5 && Math.hypot(x - e.x, z - e.z) < 40); /* 코스 끝 너머(삼거리 쪽) — 여기는 코스 갓길이 없으니 땅을 찻길 높이로 고름 */
  const joints = [], lights = [];
  const atEnd = (d) => d.i * path.step <= 4 || (path.n - d.i) * path.step <= 4;
  const bigMark = (x, z, r) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) bigCells.add(gx * 100003 + gz); };
  const STEP = 1.25, LIFT = 0.07; /* 1.25 m 마다 + 폭 방향 3~5점: 세밀 지형(칸 2.4 m)의 잔굴곡까지 따라가게. 전엔 2.5 m·양 끝 2점에 잔굴곡을 빼고 재서 비탈에서 판처럼 떴음(무무 님 2026-12-03 사진) */
  const laid = new Map(), runs = []; let rid = 0; const own = { W: [], S: [], L: [] }; /* 세모마다 어느 길 것인지 — 교차로에서 다른 길 위에 걸친 인도·차선을 지울 때 씀 */
  for (const r of [...(rows || [])].sort((a, b) => (a[0] < 2 ? 0 : 1) - (b[0] < 2 ? 0 : 1))) { /* 찻길 먼저: 걷는 길이 찻길을 건널 때 고른 땅 높이를 알 수 있게 */
    const rowId = ++rid, kind = r[0], w = kind >= 2 ? Math.min(r[1] / 10, 1.8) : r[1] / 10, hw = w / 2, car = kind < 2, raw = []; let lo = r[2], la = r[3]; raw.push(path.ll(lo / 1e6, la / 1e6)); /* 걷는 길은 1.8 m 까지만(산길) */
    for (let k = 4; k + 1 < r.length; k += 2) { lo += r[k]; la += r[k + 1]; raw.push(path.ll(lo / 1e6, la / 1e6)); }
    /* 찻길 끝이 코스 길 바로 앞(10 m 안)에서 멈추면 코스 가운데까지 곧게 이음: 지도 선이 몇 m 짧아 갈림길이 끊겨 보였음(2026-12-24) */
    if ((car || path.sideW) && raw.length > 1) for (const e of [0, 1]) { /* 평지 코스(sideW)는 걷는 길 끝도 이음 — 코스 8 m 앞에서 뚝 끊겨 보였음(3.44 km) */ const E = e ? raw[raw.length - 1] : raw[0], B4 = e ? raw[raw.length - 2] : raw[1], q = path.nearest(E[0], E[1]); if (q.dist <= RH(q.i) - 0.5 || q.dist > RH(q.i) + (car ? 10 : 14)) continue;
      const ux = E[0] - B4[0], uz = E[1] - B4[1], ul = Math.hypot(ux, uz) || 1, vx = path.x[q.i] - E[0], vz = path.z[q.i] - E[1], vl = Math.hypot(vx, vz) || 1; if ((ux * vx + uz * vz) / ul / vl < 0.45) continue; const P0 = [path.x[q.i], path.z[q.i]]; if (e) raw.push(P0); else raw.unshift(P0); }
    const pts = [raw[0]];
    for (let k = 1; k < raw.length; k++) { const [ax, az] = raw[k - 1], [bx, bz] = raw[k], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / STEP)); for (let j = 1; j <= n; j++) pts.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]); }
    const near = pts.map(([x, z]) => path.nearest(x, z)), edgeAt = (i) => car ? RH(i) - 0.15 : RH(i) + 1.0, /* 걷는 길은 길 가장자리 1 m 밖에서 끊음(갓길·턱 위로 조각이 올라오지 않게) */ seen = new Set(), M = car ? 5 : 3, B = car ? CAR : FOOT;
    /* 찻길 높이 = 가운데 땅 높이를 길 따라 ±6 m 로 고른 값. 땅은 world.js 가 이 높이에 맞춰 고름(yAt) — 길을 땅 굴곡에 얹으면 단처럼 솟거나 묻혔음(무무 님 2026-12-04 사진: 「미관이 이건 아니지」) */
    let hs = null, offL = null; if (car) { const raw0 = pts.map(([x, z]) => groundAt(x, z).y), W = path.sideW || 5, avg = (R0) => R0.map((_, k) => { let a = 0, c = 0; for (let j = Math.max(0, k - W); j <= Math.min(R0.length - 1, k + W); j++) { a += R0[j]; c++; } return a / c; }); hs = avg(raw0); if (path.sideW) { hs = avg(hs);
      /* 먼저 놓인 찻길 위로 들어서는 자리는 그 길 높이에 맞추고 앞뒤 30 m 에 걸쳐 풀어 줌 — 언덕에서 내려오는 길이 큰길보다 높은 채 겹쳐, 땅이 큰길 위로 솟았음(4.70 km, 2026-12-24) */
      const off = pts.map(([x, z], k) => { for (const [ax, az, bx, bz, h, h0, h1] of laid.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; if (t >= -0.02 && t <= 1.02 && Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(l2) < h) return h0 + (h1 - h0) * t - hs[k]; } return null; });
      offL = off; const on = off.map((v, k) => v === null ? -1 : k).filter((k) => k >= 0); if (on.length) hs = hs.map((h, k) => { if (off[k] !== null) return h + off[k]; let lo = -1, hi = -1; for (const q of on) { if (q < k) lo = q; else { hi = q; break; } } const TP = 24, wl = lo >= 0 ? 1 - smooth(0, TP, k - lo) : 0, wh = hi >= 0 ? 1 - smooth(0, TP, hi - k) : 0; return h + (wl + wh > 1e-4 ? ((wl * (lo >= 0 ? off[lo] : 0) + wh * (hi >= 0 ? off[hi] : 0)) / Math.max(1, wl + wh)) : 0); });
      for (let k = 1; k < pts.length; k++) { const S = [pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], hw, hs[k - 1], hs[k]]; for (let a1 = Math.floor((Math.min(S[0], S[2]) - hw) / 8); a1 <= Math.floor((Math.max(S[0], S[2]) + hw) / 8); a1++) for (let b1 = Math.floor((Math.min(S[1], S[3]) - hw) / 8); b1 <= Math.floor((Math.max(S[1], S[3]) + hw) / 8); b1++) { const K1 = a1 * 100003 + b1; let L1 = laid.get(K1); if (!L1) laid.set(K1, L1 = []); L1.push(S); } } } } /* path.sideW: 평지 코스는 앞뒤 ±15 m 로 두 번 고름(찻길이 울퉁불퉁 — 2026-12-24) */
    /* 코스 보도·난간을 끊을 자리(갈림길 입구): 찻길 가운데 선이 코스 가장자리 2.6 m 안에 처음 들어올 때 한 번 */
    let gIn = -99; const gapAt = (k, x, z, nr, tx, tz) => { if (k - gIn < 6) { gIn = k; return; } const far = pts[Math.max(0, k - 7)], fn = near[Math.max(0, k - 7)], fb = pts[Math.min(pts.length - 1, k + 7)], fbn = near[Math.min(pts.length - 1, k + 7)], out = fn.dist > fbn.dist ? [far, fn] : [fb, fbn]; gIn = k; if (out[1].dist < nr.dist + 1) return;
      const i0 = Math.max(0, nr.i - 1), i1 = Math.min(path.n, nr.i + 1), px = path.x[i1] - path.x[i0], pz = path.z[i1] - path.z[i0], cross = Math.abs(px * tz - pz * tx) / (Math.hypot(px, pz) || 1); if (cross < 0.2) return;
      const m = Math.ceil((hw + 1.4) / Math.max(cross, 0.4) / path.step), key = sideOf(nr.i, out[0][0], out[0][1]); if (!seen.has('g' + Math.round(nr.i / 4) + key)) { seen.add('g' + Math.round(nr.i / 4) + key); gaps.push([nr.i - m, nr.i + m, key, car]); } };
    let f0 = -1, f0l = 0; const footEnd = () => { if (!car && path.sideW && f0 >= 0 && len - f0l < 25) FOOT.I.length = f0; f0 = -1; }; /* 25 m 도 안 되게 토막 난 산길은 지움(남산 0.01·1.20·1.85 km) */
    const endRow = path.flatPlaza && [pts[0], pts[pts.length - 1]].some(([x, z]) => Math.hypot(x - path.x[path.n], z - path.z[path.n]) < 10); /* 코스 끝 너머로 이어지는 길: 겹줄이 외줄로 끊겨 보여 가운데 선을 안 그림 */
    let run = null; let prev = null, len = 0, was = false, wprev = null, sprev = [null, null], treeAt = 4, ylast = -9; const big = kind === 0, nl = big ? Math.max(2, Math.round(w / 3.2)) : 0;
    for (let k = 0; k < pts.length; k++) {
      const [x, z] = pts[k], nr = near[k]; len += STEP;
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      // 이 단면의 점들 — 하나라도 코스 길 면 안에 들어가면 그 단면은 그리지 않음(띠의 「가장자리」가 코스 위로 올라오지 않게: 가운데 선만 보고 자르면 비스듬히 만나는 길이 차로를 덮음)
      const eMin = car ? edgeAt(nr.i) : edgeAt(nr.i) + walkW(nr.i, sideOf(nr.i, x, z)); /* 걷는 길: 그 자리 인도 폭만큼 더 밖에서 끊음(벽돌 인도 턱 위에 조각이 걸쳤음) */
      let LF = 0; const sec = []; /* 찻길은 단면 일부가 코스 길 안에 들어가도 그림(그 점은 코스 면 아래로 내림) — 전엔 한 점만 닿아도 단면을 통째로 빼서 비스듬히 만나는 갈림길이 길 폭만큼 떨어져 끊겨 보였음(2026-12-24) */ const join = car && liftOf(nr) < 0.01 /* 둑 위로 높인 찻길 구간은 잇지 않음 */ && Math.abs(groundAt(x, z).y - path.y[nr.i]) < 1.3 && nr.dist < RH(nr.i) + hw + 3 && crossAt(nr.i, tx, tz) > (hw < 2.6 ? 0.06 : Math.abs(groundAt(x, z).y - path.y[nr.i]) < 0.35 ? 0.24 : 0.3) /* 좁은 샛길은 비스듬히 합쳐져도 이음(2.69 km 물가 길), 큰길은 높이가 비슷할 때만 완만한 각도까지. */ /* 코스와 나란히 겹쳐 가는 길은 잇지 않음(길 가장자리가 2.8 m 까지 꺾였음) */; let ok = nr.dist >= eMin || (car && atEnd(nr)) || join; if (kind !== 0 && path.wetAt && path.wetAt(x, z)) ok = false; if (offL && offL[k] === null && liftOf(nr) > 0.05 && nr.dist < RH(nr.i) + 6 && crossAt(nr.i, tx, tz) > 0.4) ok = false; /* 둑 위 큰길을 지나 자전거길 쪽으로 튀어나온 샛길 끝은 안 그림(돌담·생울타리가 끊겼음) */ if (!car && path.sideW && ok && nr.dist < 120 && Math.max(Math.abs(surfAt(x + tz * 1.5, z - tx * 1.5) - surfAt(x - tz * 1.5, z + tx * 1.5)), Math.abs(surfAt(x + tx * 1.5, z + tz * 1.5) - surfAt(x - tx * 1.5, z - tz * 1.5))) > 1.3) ok = false; /* 가파른 비탈의 산길은 땅에 반쯤 묻혀 갈색 조각만 보였음(4.70 km) */ /* 물 위로 지나가는 작은 길은 안 그림(지도 선과 물가가 몇 m 어긋나 물에 잠긴 판이 보였음) */ if (!car && bigCells.has(Math.floor(x / G) * 100003 + Math.floor(z / G))) ok = false; /* 큰 찻길·그 인도 위의 걷는 길(OSM 의 인도·횡단보도 선)은 그리지 않음 — 아스팔트 위에 흙길 띠가 갈지자로 얹혔음 */
      for (let m = 0; m < M && ok; m++) { const o = -hw + (w * m) / (M - 1), ex = x + tz * o, ez = z - tx * o, d = m === (M - 1) / 2 ? nr : path.nearest(ex, ez); if (d.dist < eMin && !(car && atEnd(d)) && !join) { ok = false; break; } sec.push([ex, ez, d, o]); } if (ok && join && !atEnd(nr) && sec.length === M && sec.every(([, , d]) => d.dist < RH(d.i) - 1.45)) ok = false; /* 온통 코스 안이면 뺌 — 가장자리 안쪽 한 단면(1.25 m)은 남겨 코스 밑으로 겹치게(안 겹치면 1~2 m 틈으로 흙이 보였음) */ if (car && join && nr.dist < RH(nr.i) + 2.6 + hw * 0.6) gapAt(k, x, z, nr, tx, tz);
      const kc0 = smooth(RH(nr.i) + 1, RH(nr.i) + 4.5, nr.dist); let top = car && ok ? groundAt(x, z).y + (hs[k] - groundAt(x, z).y) * kc0 + 0.07 + (LF = liftOf(nr)) : 0; /* 코스 갓길 가까이는 땅을 못 고르므로 그 자리 땅 높이 그대로 */ /* 찻길은 가로로 수평(가운데 땅 높이 — 산 쪽은 땅에 묻히고 골짜기 쪽은 옆 비탈면이 받침. 가장 높은 땅에 맞추면 길이 단처럼 솟았음): 점마다 땅을 따라가면 비탈에서 가장자리가 땅에 묻혀 들쭉날쭉했음 */
      if (path.sideW && car) { if (ok) { if (!run) runs.push(run = { id: rowId, hw, big, P: [] }); run.P.push([x, z, top, LF]); } else run = null; }
      if (!car && ok && path.sideW && (asph.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []).some(([ax, az, bx, bz, h]) => { const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); return Math.hypot(x - ax - ex * t, z - az - ez * t) < h - 0.2; })) ok = false; /* 흙길이 아스팔트 위에 얹히지 않게 */
      if (!car) { if (!ok) footEnd(); else if (f0 < 0) { f0 = FOOT.I.length; f0l = len; } }
      if (!ok) { if (prev !== null || was) { /* 방금까지 그리다가 코스에 닿음 = 만나는 자리 */ } prev = null; wprev = null; sprev = [null, null];
        if (k > 0 && near[k - 1].dist >= edgeAt(near[k - 1].i) && nr.dist < RH(nr.i) + hw + 1.5 || k + 1 < pts.length && near[k + 1].dist >= edgeAt(near[k + 1].i) && nr.dist < RH(nr.i) + hw + 1.5) {
          const i0 = Math.max(0, nr.i - 1), i1 = Math.min(path.n, nr.i + 1), px = path.x[i1] - path.x[i0], pz = path.z[i1] - path.z[i0];
          const cross = Math.abs(px * tz - pz * tx) / (Math.hypot(px, pz) || 1); // 0 나란히 ~ 1 직각
          const m = Math.floor((hw + (car ? 1.2 : 0.6)) / path.step), key = sideOf(nr.i, x, z);
          if (cross > 0.3 && !seen.has(nr.i + key) && Math.abs(surfAt(x, z) - path.y[nr.i]) < 1.0 && Math.abs(surfAt(...pts[Math.max(0, Math.min(pts.length - 1, near[Math.max(0, k - 1)].dist >= edgeAt(near[Math.max(0, k - 1)].i) ? k - 7 : k + 7))]) - path.y[nr.i]) < 1.5) { /* 높이가 비슷한 곳만 진짜 입구 */ seen.add(nr.i + key); gaps.push([nr.i - m, nr.i + m, key, car]); } } // 코스와 나란히 붙어 가는 길(인도)은 입구가 아님
        continue; }
      const lv = (q) => { const j = Math.max(0, Math.min(pts.length - 1, q)); return Math.abs(surfAt(pts[j][0], pts[j][1]) - path.y[near[j].i]) < 1.5; }, level = car && lv(k - 7) && lv(k + 7); /* 앞뒤 9 m 도 코스와 높이가 비슷해야 「이어지는 길」 — 비탈 아래를 지나가는 길은 잇지 않음 */
      const base = B.P.length / 3;
      if (!car) { col.setHex(kind === 2 && path.footCol ? path.footCol : COL[kind]); if (kind === 3) col.multiplyScalar(Math.floor(len / 0.5) % 2 ? 0.82 : 1.05); else col.multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(len * 0.37))); } // 계단: 디딤판 줄무늬 · 흙길: 살짝 얼룩
      for (const [ex, ez, d, o] of sec) { const ry = path.y[d.i] + 0.1, fa = car ? null : acc.get(Math.floor(ex) * 100003 + Math.floor(ez)), fq = fa ? [fa[0] / fa[2], fa[1]] : null, s0 = car ? 0 : surfAt(ex, ez), sy = car ? top : (fq ? s0 + (fq[0] - s0) * fq[1] : s0) + LIFT, t = car && level && Math.abs(sy - ry) < 0.9 ? Math.max(smooth(RH(d.i), RH(d.i) + 3, d.dist), smooth(0, 0.3, LF)) : 1, y0 = ry + (sy - ry) * t, eo = car && atEnd(d), y = !eo ? (car && d.dist < RH(d.i) + 0.12 ? path.y[d.i] - 0.12 : y0) : d.dist < roadHalf + 0.2 && (d.i > 0 && d.i < path.n) ? path.y[d.i] - 0.06 : d.dist < roadHalf + 0.2 ? Math.min(ry + (sy - ry) * smooth(roadHalf + 1, roadHalf + 8, d.dist), path.y[d.i] + 0.09) : ry + (sy - ry) * smooth(roadHalf + 1, roadHalf + 8, d.dist); /* 코스 끝 바로 너머로 이어지는 길(남산 정상 2026-12-08): 코스 길 면보다 높지 않게 */ /* 코스 끝: 코스 면 안은 그 아래로(겹쳐 떨리지 않게), 끝 너머는 코스 높이에서 8 m 에 걸쳐 땅 높이로 */ /* 찻길만, 땅 높이가 코스와 0.9 m 안으로 비슷할 때만 코스 높이로 이어 줌(높이가 다른 길을 억지로 이으면 울타리 옆에 판이 떴음). 걷는 길은 늘 땅 높이 */ // 코스에 붙은 3 m 는 코스 높이에서 땅 높이로
        if (d.dist < RH(d.i) - 0.2 && !eo && y > path.y[d.i] - 0.05) inside++;
        if (car && LF > 0.01) carLift[B.P.length / 3] = 1; if (car && !eo && d.dist < RH(d.i) + 0.12) carLow[B.P.length / 3] = 1;
        B.P.push(ex, y, ez); if (car) B.U.push((o + hw) / 8, len / 8); else B.C.push(col.r, col.g, col.b); }
      if (prev !== null && car && k > 0) { const S = [pts[k - 1][0], pts[k - 1][1], x, z, hw, B.P[(prev + (M - 1) / 2) * 3 + 1], B.P[(base + (M - 1) / 2) * 3 + 1], rowId], c0 = Math.floor((Math.min(S[0], x) - hw) / 8), c1 = Math.floor((Math.max(S[0], x) + hw) / 8), e0 = Math.floor((Math.min(S[1], z) - hw) / 8), e1 = Math.floor((Math.max(S[1], z) + hw) / 8); for (let a1 = c0; a1 <= c1; a1++) for (let b1 = e0; b1 <= e1; b1++) { const K1 = a1 * 100003 + b1; let L1 = asph.get(K1); if (!L1) asph.set(K1, L1 = []); L1.push(S); } }
      if (prev !== null) { for (let m = 0; m < M - 1; m++) B.I.push(prev + m, base + m, prev + m + 1, prev + m + 1, base + m, base + m + 1);
 }
      const jd = big ? endD(x, z) : 1e9; if (big && jd < JR) for (const e of ends) { const dd = Math.hypot(x - e.x, z - e.z); if (dd < JR) { e.big = true; if (!e.box || dd < e.box[0]) e.box = [dd, x, z, tx, tz, B.P[(base + (M - 1) / 2) * 3 + 1], hw]; } }
      if (big) { /* 흰 선: 가장자리 실선 + 차로 사이 점선(3 m 긋고 5 m 띔). 횡단보도 구간(삼거리에서 13~17.5 m)은 굵은 띠, 삼거리 안은 선 없음 */
        const yO = (o) => { const f = (o + hw) / w * (M - 1), a = Math.max(0, Math.min(M - 2, Math.floor(f))), q = f - a; return B.P[(base + a) * 3 + 1] * (1 - q) + B.P[(base + a + 1) * 3 + 1] * q + 0.03; };
        const zeb = jd >= JR && jd < ZR, none = jd < JR, wb = WHT.P.length / 3, offs = [];
        if (zeb) for (let o = -hw + 0.5; o + 0.45 <= hw - 0.4; o += 0.95) offs.push([o, o + 0.45, 1]);
        else if (!none) { offs.push([-hw + 0.25, -hw + 0.4, 1], [hw - 0.4, hw - 0.25, 1]); for (let q = 1; q < nl; q++) if (q * 2 !== nl) offs.push([-hw + w * q / nl - 0.06, -hw + w * q / nl + 0.06, (len % 8) < 3 ? 1 : 0]); }
        for (const [o0, o1] of offs) { WHT.P.push(x + tz * o0, yO(o0), z - tx * o0, x + tz * o1, yO(o1), z - tx * o1); }
        if (zeb && !(wprev && wprev.sig[0] === 'z')) lights.push([x, z, tx, tz, B.P[(base + (M - 1) / 2) * 3 + 1], hw]);
        const sig = (zeb ? 'z' : 'l') + offs.length;
        if (wprev && wprev.sig === sig) offs.forEach(([, , on], q) => { if (on && wprev.on[q]) { const a = wprev.b + q * 2, b = wb + q * 2; WHT.I.push(a, b, a + 1, a + 1, b, b + 1); if (sig[0] === 'l') own.W[WHT.I.length / 3 - 1] = own.W[WHT.I.length / 3 - 2] = rowId; } });
        wprev = { b: wb, sig, on: offs.map((v) => v[2]) };
        /* 양쪽 인도(회색 블록 2.6 m, 턱 13 cm) — 삼거리 안과 코스 가까이는 뺌 */
        const yy0 = B.P[(base + (M - 1) / 2) * 3 + 1];
        [-1, 1].forEach((sg, si) => { const o0 = sg * hw, o1 = sg * (hw + 2.6), x1 = x + tz * o1, z1 = z - tx * o1;
          if (jd < JR - 1 || path.nearest(x1, z1).dist < roadHalf + 2.2 || path.nearest(x + tz * o0, z - tx * o0).dist < roadHalf + 2.2) { sprev[si] = null; return; }
          const sb = SWK.P.length / 3, sh = 0.9 + 0.1 * (Math.floor(len / 1.25) % 2); SWK.P.push(x + tz * o0, yy0 - 0.02, z - tx * o0, x + tz * o0, yy0 + 0.13, z - tx * o0, x1, yy0 + 0.13, z1, x1, yy0 - 1.0, z1); SWK.C.push(0.55, 0.55, 0.53, 0.56 * sh, 0.3 * sh, 0.24 * sh, 0.56 * sh, 0.3 * sh, 0.24 * sh, 0.36, 0.34, 0.31); /* 붉은 벽돌 인도 + 회색 턱(현장 사진: 장충단로 인도는 붉은 벽돌) */ /* 넷째 점 = 바깥 가장자리 아래 1 m 받침면: 땅이 낮은 자리에서 인도 판이 떠 보이지 않게(전수조사 0.52 m) */
          if (sprev[si] !== null) { const a = sprev[si]; SWK.I.push(a, sb, a + 1, a + 1, sb, sb + 1, a + 1, sb + 1, a + 2, a + 2, sb + 1, sb + 2, a + 2, sb + 2, a + 3, a + 3, sb + 2, sb + 3); for (const v of [sprev[si], sb]) own.S[v / 4] = rowId; } sprev[si] = sb;
          if (len >= treeAt && jd > ZR + 2) { const ox = sg * (hw + 0.9); const txx = x + tz * ox, tzz = z - tx * ox; if (path.nearest(txx, tzz).dist > roadHalf + 6) trees.push([txx, tzz, yy0 + 0.13]); } });
        if (Math.floor(len / 6) !== Math.floor((len - STEP) / 6)) for (const sg of [-1, 1]) for (const rw of [0, 1, 2]) { /* 세 줄(5.4·8.2·11 m 밖, 엇갈림): 두 줄로는 건너편 건물이 훤히 보였음 — 현장 사진는 나무 벽 */ const ox = sg * (hw + 5.4 + rw * 2.8 + (Math.floor(len / 6) % 2) * 1.2), al = (rw % 2) * 3, bx = x + tz * ox + tx * al, bz = z - tx * ox + tz * al; if (endD(bx, bz) > JR + 3 && path.nearest(bx, bz).dist > roadHalf + 6) trees.push([bx, bz, 0, 1]); }
        if (len >= treeAt) treeAt = len + 9;
        bigMark(x, z, hw + 3.2); }
      if ((kind === 0 && jd >= ZR) || (kind === 1 && !endRow && w >= 5.5 && nr.dist > roadHalf + 1.5)) { const lb = LP.length / 3, cy = B.P[(base + (M - 1) / 2) * 3 + 1]; for (const o of [-0.12, 0.12]) LP.push(x + tz * o, cy + 0.03, z - tx * o); if (prev !== null && lb >= 2 && ylast === k - 1) { li.push(lb - 2, lb, lb - 1, lb - 1, lb, lb + 1); own.L[li.length / 3 - 1] = own.L[li.length / 3 - 2] = rowId; } ylast = k; } // 큰 찻길·2차로 작은 찻길(osm_roads.py FIX) 가운데 노란 선
      if (car) { const yy = B.P[(base + (M - 1) / 2) * 3 + 1], kc = beh(x, z) ? 1 : smooth(RH(nr.i) + 1, RH(nr.i) + 4.5, nr.dist); /* 코스 갓길 안쪽은 건드리지 않음 */
        if (k === 0 || k === pts.length - 1) joints.push([x, z, yy, hw]);
        const ext = big ? 2.8 : 1.9; /* 고르는 폭을 길 가장자리 밖 2.6 m(지형 칸 2.4 m 한 칸)까지 온전히: 0.7 m 뿐이면 비탈에서 지형 삼각형이 길 가장자리 위로 솟아 길이 찢어진 것처럼 보였음(호텔 진입로, 2026-12-04) */ for (let o = -(hw + 2.6 + ext); o <= hw + 2.6 + ext; o += 0.7) for (const a of [-0.6, 0, 0.6]) { const ex = x + tz * o + tx * a, ez = z - tx * o + tz * a, wgt = kc * (Math.abs(o) < hw + 0.7 + ext ? 1 : Math.max(0, 1 - (Math.abs(o) - hw - 0.7 - ext) / 1.9)), key = Math.floor(ex) * 100003 + Math.floor(ez), cur = acc.get(key); if (join && LF < 0.01) { /* 갈림길 입구: 코스 가장자리부터 3 m 에 걸쳐 코스 높이 → 길 높이로 땅도 함께 맞춤(전엔 갓길 4.5 m 를 안 건드려 흙이 입구를 덮었음, 2026-12-24) */ const cn = path.nearest(ex, ez); if (cn.dist < RH(cn.i) - 0.6) continue; if (cn.dist < RH(cn.i) + 5) { const w3 = Math.abs(o) < hw + 0.7 + ext ? 1 : 0.3, yc = path.y[cn.i] + 0.02, yj = yc + (top - 0.07 - yc) * smooth(RH(cn.i), RH(cn.i) + 4, cn.dist); if (Math.abs(top - yc) < 1.3) { const k3 = Math.floor(ex) * 100003 + Math.floor(ez), c3 = acc.get(k3); if (!c3) acc.set(k3, [yj * w3 * 3, w3, w3 * 3]); else { c3[0] += yj * w3 * 3; c3[1] = Math.max(c3[1], w3); c3[2] += w3 * 3; } continue; } } } if (wgt <= 0) continue; const yv = LF > 0.01 && path.nearest(ex, ez).dist < nr.dist - hw + 1.3 ? yy - LF : yy; /* 높인 찻길: 자전거길 쪽 땅은 그대로 낮게(담·둔덕이 가림) */ if (!cur) acc.set(key, [yv * wgt, wgt, wgt]); else { cur[0] += yv * wgt; cur[1] = Math.max(cur[1], wgt); cur[2] += wgt; } } }
      mark(x, z, hw + (big ? 2.8 : 1.2)); prev = base; was = true;
    }
    footEnd();
  }
  /* 교차로 정리(2026-12-24 무무 님 「연결도 이상한 부분이 한두군데가 아니네」): 길마다 따로 그린 인도·흰 선·노란 선이 만나는 길의 아스팔트를 가로질러 덮고 있었음 → 다른 길 아스팔트 위에 놓인 세모는 지움(길 끝의 둥근 부분은 빼고 셈 — 이어지는 같은 길의 선이 끊기지 않게) */
  if (path.sideW) { const onOther = (x, z, id, mg) => (asph.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []).some(([ax, az, bx, bz, h, , , rr]) => { if (rr === id) return false; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; return t >= 0 && t <= 1 && Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(l2) < h - mg; });
    for (const [I, P, O, mg] of [[WHT.I, WHT.P, own.W, 0.35], [li, LP, own.L, 0.35]]) { const N = []; for (let q = 0; q < I.length; q += 3) { const id = O[q / 3]; if (id) { let cx = 0, cz = 0; for (let e = 0; e < 3; e++) { cx += P[I[q + e] * 3] / 3; cz += P[I[q + e] * 3 + 2] / 3; } if (onOther(cx, cz, id, mg) || path.noLines.some(([nx, nz, q2]) => Math.hypot(cx - nx, cz - nz) < q2)) continue; } N.push(I[q], I[q + 1], I[q + 2]); } I.length = 0; for (const v of N) I.push(v); }
    for (let q = trees.length - 1; q >= 0; q--) if (onOther(trees[q][0], trees[q][1], -1, -0.6)) trees.splice(q, 1); }
  /* 길 조각이 만나는 자리(OSM 은 갈림길마다 길을 끊음): 꺾여 만나면 바깥쪽에 쐐기 모양 빈틈이 생겨 삼거리 한가운데 흙이 보였음 → 둥근 아스팔트 판으로 메움 */
  for (let a = 0; a < joints.length; a++) for (let b = a + 1; b < joints.length; b++) { const A = joints[a], Bj = joints[b]; if (!A || !Bj || Math.hypot(A[0] - Bj[0], A[1] - Bj[1]) > 1.6) continue;
    const cx = (A[0] + Bj[0]) / 2, cz = (A[1] + Bj[1]) / 2, cy = (A[2] + Bj[2]) / 2 - 0.01, R = Math.max(A[3], Bj[3]) * 1.14 + 0.2, b0 = CAR.P.length / 3, N = 20; joints[b] = null;
    CAR.P.push(cx, cy, cz); CAR.U.push(cx / 8, cz / 8);
    for (let q = 0; q < N; q++) { const an = q / N * Math.PI * 2, px = cx + Math.cos(an) * R, pz = cz + Math.sin(an) * R; CAR.P.push(px, cy, pz); CAR.U.push(px / 8, pz / 8); CAR.I.push(b0, b0 + 1 + q, b0 + 1 + (q + 1) % N); }
    const kc = beh(cx, cz) ? 1 : smooth(roadHalf + 1, roadHalf + 4.5, path.nearest(cx, cz).dist);
    for (let ox = -R - 1; ox <= R + 1; ox += 0.7) for (let oz = -R - 1; oz <= R + 1; oz += 0.7) { const dd = Math.hypot(ox, oz); if (dd > R + 1) continue; const wgt = kc * (dd < R ? 1 : 0.5), key = Math.floor(cx + ox) * 100003 + Math.floor(cz + oz), cur = acc.get(key); if (wgt <= 0) continue; if (!cur) acc.set(key, [cy * wgt, wgt, wgt]); else { cur[0] += cy * wgt; cur[1] = Math.max(cur[1], wgt); cur[2] += wgt; } }
    mark(cx, cz, R + 1); }
  /* 칸 높이 고르기(2026-12-24 무무 님 「도로면이 왜 반듯하지 않고 울퉁불퉁하지?」): 1 m 칸마다 값이 따로라 길이 계단처럼 물결쳤음 → 둘레 ±3 m 를 두 번 평균 내고, 읽을 때도 네 칸 사이를 이어 읽음(rd) */
  { /* 이웃 칸 번호를 한 번만 찾아 두고(대칭이라 반만) 배열로 평균 — 긴 코스에서 여기만 4초 걸렸음(2026-12-27) */
    const n = acc.size, ix = new Map(), key = new Array(n), wt = new Float64Array(n), PA = [], PB = []; let H = new Float64Array(n), q0 = 0; for (const [k, c] of acc) { ix.set(k, q0); key[q0] = k; H[q0] = c[0] / c[2]; wt[q0] = c[1]; q0++; }
    const off = []; for (let a = 0; a <= 3; a++) for (let b = -3; b <= 3; b++) if (a * a + b * b <= 10 && (a > 0 || b > 0)) off.push(a * 100003 + b);
    for (let i = 0; i < n; i++) for (const o of off) { const j = ix.get(key[i] + o); if (j !== undefined) { PA.push(i); PB.push(j); } }
    for (let pass = 0; pass < 2; pass++) { const T = new Float64Array(n), W = new Float64Array(n); for (let i = 0; i < n; i++) { T[i] = H[i] * wt[i]; W[i] = wt[i]; } for (let e = 0; e < PA.length; e++) { const i = PA[e], j = PB[e], d = H[i] - H[j]; if (d > 1.2 || d < -1.2) continue; T[i] += H[j] * wt[j]; W[i] += wt[j]; T[j] += H[i] * wt[i]; W[j] += wt[i]; } const N = new Float64Array(n); for (let i = 0; i < n; i++) N[i] = W[i] > 0 ? T[i] / W[i] : H[i]; H = N; }
    for (let i = 0; i < n; i++) flat.set(key[i], [H[i], wt[i]]); }
  const rd = (x, z) => { const fx = x - 0.5, fz = z - 0.5, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b; let t = 0, w = 0, m = 0; for (const [i, j, q] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const c = flat.get((a + i) * 100003 + b + j); if (c) { t += c[0] * q * c[1]; w += q * c[1]; m += q * c[1]; } } return w > 1e-4 ? [t / w, m] : undefined; };
  for (let i = 0; i < CAR.P.length; i += 3) { if (carLift[i / 3] || carLow[i / 3]) continue; const q = rd(CAR.P[i], CAR.P[i + 2]); if (q && q[1] > 0.5) CAR.P[i + 1] += (q[0] + 0.07 - CAR.P[i + 1]) * q[1]; } /* 찻길 꼭짓점도 고른 땅 높이(평균)에 다시 맞춤 — 땅과 길이 같은 값을 봄 */
  for (let i = 0; i < CAR.P.length; i += 3) { const nr = path.nearest(CAR.P[i], CAR.P[i + 2]); if ((nr.i === 0 || nr.i === path.n) && nr.dist < roadHalf + 0.2) CAR.P[i + 1] = Math.min(CAR.P[i + 1], path.y[nr.i] + 0.09); else if (nr.dist < RH(nr.i) - 0.2 && nr.i * path.step > 4 && (path.n - nr.i) * path.step > 4) CAR.P[i + 1] = Math.min(CAR.P[i + 1], path.y[nr.i] - 0.12); /* 이음판 등 나중에 더한 점도 코스 면 아래로 */ } /* 코스 끝 바로 너머로 이어지는 찻길은 코스 길 면보다 높지 않게(남산 정상, 2026-12-08 roadface) */
  for (let q = trees.length - 1; q >= 0; q--) if (trees[q][3]) { const f = flat.get(Math.floor(trees[q][0]) * 100003 + Math.floor(trees[q][1])); if (f && f[1] > 0.3) trees.splice(q, 1); } /* 다른 찻길·인도 위에 선 나무 띠는 뺌(1 m 칸으로 정확히) */
  const under = new Map();
  /** 찻길 조각들을 한 도형으로(roadpoly.js 설명 참고) */
  function onePiece() {
    const near = (x, z) => path.nearest(x, z), Rh = (i) => roadHalf; /* nearest 는 넓은 구간의 더한 폭을 이미 뺌 */
    const lifted = (q) => q[3] > 0.01;
    for (const R of runs) for (const q of R.P) if (!lifted(q)) { const f = rd(q[0], q[1]); if (f && f[1] > 0.5) q[2] += (f[0] + 0.07 - q[2]) * f[1]; }
    /* 높이: 둘레 찻길 단면들의 무게 평균(가까울수록 무겁게) — 겹치는 길끼리 저절로 이어짐 */
    const idx = new Map(), MR = path.bankIn != null ? 12 : 6; for (const R of runs) for (let k = 1; k < R.P.length; k++) { const a = R.P[k - 1], b = R.P[k], m = R.hw + MR, sg = [a[0], a[1], a[2], b[0], b[1], b[2], R.hw]; for (let gx = Math.floor((Math.min(a[0], b[0]) - m) / 8); gx <= Math.floor((Math.max(a[0], b[0]) + m) / 8); gx++) for (let gz = Math.floor((Math.min(a[1], b[1]) - m) / 8); gz <= Math.floor((Math.max(a[1], b[1]) + m) / 8); gz++) { const K = gx * 100003 + gz; let L = idx.get(K); if (!L) idx.set(K, L = []); L.push(sg); } }
    /* 조각마다 길이 제곱·끝까지 거리를 미리 셈해 두고, 먼 조각은 제곱근 없이 거름(칸이 수십만이라 여기가 가장 오래 걸렸음) */
    for (const L of idx.values()) for (const g of L) { const dx = g[3] - g[0], dz = g[4] - g[1]; g[7] = dx; g[8] = dz; g[9] = 1 / (dx * dx + dz * dz || 1); g[10] = g[6] + MR; g[11] = g[10] * g[10]; }
    const H0 = (x, z) => { const L = idx.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)); if (!L) return null; let t = 0, w = 0; for (let k = 0; k < L.length; k++) { const g = L[k], px = x - g[0], pz = z - g[1]; let u = (px * g[7] + pz * g[8]) * g[9]; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = px - g[7] * u, ez = pz - g[8] * u, d2 = ex * ex + ez * ez; if (d2 >= g[11]) continue; let q = 1 - Math.sqrt(d2) / g[10]; q *= q; q *= q; t += (g[2] + (g[5] - g[2]) * u) * q; w += q; } return w > 1e-9 ? t / w : null; };
    /* 코스 끝 너머(그리고 끝선 안쪽 30 cm): 코스 면과 같은 높이로 맞대고 5 m 에 걸쳐 큰길 높이로 — 전엔 6 cm 낮아 끝선에 단이 졌음 */
    const endOf = (x, z) => { for (const q of ends) { const dx = x - q.x, dz = z - q.z, a = dx * q.ox + dz * q.oz; if (a > -0.3 && a < 7 && Math.abs(dx * q.oz - dz * q.ox) < roadHalf - 0.02 + Math.max(0, a) * 0.5) return { i: q.i, a: Math.max(0, a) }; } return null; };
    const H = (x, z) => { const h = H0(x, z), n = near(x, z), e = n.dist - Rh(n.i); if (h === null) return groundAt(x, z).y + 0.05; const EN = endOf(x, z); if (EN) { const yc = path.y[EN.i]; return Math.abs(h - yc) > 1.6 ? h : yc + 0.1 + (h - yc - 0.1) * smooth(2.9, 7, EN.a); } if (e > 4.5 || liftOf(n) > 0.05) return h; const yc = RP.courseY(path, x, z, n) + (e < 0 ? 0.06 : 0.09); return Math.abs(h - yc) > 1.6 && e > 0.3 ? h : yc + (h - yc) * smooth(0, 4.5, e); };
    for (const [k, c] of flat) { const gx = Math.round(k / 100003), gz = k - gx * 100003, x = gx + 0.5, z = gz + 0.5, n = near(x, z); if (liftOf(n) > 0.01 && n.dist < 9) continue; const h = H0(x, z); if (h !== null) flat.set(k, [H(x, z) - 0.07, c[1]]); } /* 땅도 같은 높이를 봄 */
    /* 찻길과 코스 사이 좁은 땅: 인도 바깥 옆면이 60 cm 씩 드러났음 → 찻길 가장자리에서 6 m 까지 땅을 찻길 높이 쪽으로 이음(코스 가까이는 H 가 이미 코스 높이) */
    for (const [K, L] of idx) { const cx = Math.round(K / 100003), cz = K - cx * 100003; for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const x = cx * 8 + a + 0.5, z = cz * 8 + b + 0.5, k = (cx * 8 + a) * 100003 + cz * 8 + b, c = flat.get(k); if (c && c[1] > 0.98) continue; const n = near(x, z); if (n.dist > 90 || n.dist < -0.5 || (liftOf(n) > 0.01 && n.dist < 9)) continue; if (path.wetAt && path.wetAt(x, z)) continue; let d = 99; for (const [ax, az, , bx, bz, , hw] of L) { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u) - hw); } let w = 1 - smooth(path.bankIn ?? 4.4, path.bankIn != null ? 12 : 7, d); if (path.bankIn != null) w = 1 - Math.sqrt(1 - w); /* 땅 계산에서 두 번 먹으므로 반만 */ /* bankIn: 높은 찻길 옆 둑 — 평평한 어깨 없이 바로 비탈(어깨 끝이 절벽이 됐음, 한강 2.44 km) */ if (w > (c ? c[1] : 0)) flat.set(k, [H(x, z) - 0.07, w]); } }
    /* 도형 */
    const strips = [], bigs = [], wide = [], J = [], mouths = [], ep = [];
    for (const R of runs) { if (R.P.length < 2) continue; const L = RP.line(R.P, R.hw); strips.push(...L); if (R.big) { bigs.push(...L); if (!path.noSideWalk) wide.push(...RP.line(R.P, R.hw + 2.6)); }
      for (const e of [0, 1]) { const A = e ? R.P[R.P.length - 1] : R.P[0], B = e ? R.P[R.P.length - 2] : R.P[1], n = near(A[0], A[1]); let tx = A[0] - B[0], tz = A[1] - B[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        if (n.dist < Rh(n.i) + 2.2 && !lifted(A) && Math.abs(A[2] - path.y[n.i]) < 1.6) { /* 코스와 만나는 끝: 두 모서리에서 코스 가운데까지 이어 붙여 비스듬한 틈이 없게 */
          const c = (o) => { const x = A[0] + tz * o, z = A[1] - tx * o, m = near(x, z); return [[x, z], [path.x[m.i], path.z[m.i]]]; }, [a0, a1] = c(-R.hw), [b0, b1] = c(R.hw); if (Math.hypot(a0[0] - a1[0], a0[1] - a1[1]) < R.hw * 2 + 8 && Math.hypot(b0[0] - b1[0], b0[1] - b1[1]) < R.hw * 2 + 8) { strips.push(RP.poly([a0, a1, [A[0], A[1]]]), RP.poly([A, a1, b1]), RP.poly([A, b1, b0])); } mouths.push([A[0], A[1], R.hw + 4.5]); }
        else ep.push([A[0], A[1], R.hw, R.big, R.id]); } }
    for (let a = 0; a < ep.length; a++) for (let b = a + 1; b < ep.length; b++) if (Math.hypot(ep[a][0] - ep[b][0], ep[a][1] - ep[b][1]) < 1.6) { const r2 = Math.min(ep[a][2], ep[b][2]), D = RP.disc(ep[a][0], ep[a][1], r2, 28); strips.push(D); if (ep[a][3] && ep[b][3]) { bigs.push(D); if (!path.noSideWalk) wide.push(RP.disc(ep[a][0], ep[a][1], r2 + 2.6, 28)); } J.push([ep[a][0], ep[a][1], 10]); }
    for (const R of runs) { let last = null; for (let k = 1; k < R.P.length; k++) { const [x, z] = R.P[k], dx = x - R.P[k - 1][0], dz = z - R.P[k - 1][1], l = Math.hypot(dx, dz) || 1; const on = (asph.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []).some(([ax, az, bx, bz, h, , , rr]) => { if (rr === R.id) return false; const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = ((x - ax) * ex + (z - az) * ez) / l2; return t >= 0 && t <= 1 && Math.abs((x - ax) * ez - (z - az) * ex) / Math.sqrt(l2) < h && Math.abs(dx * ez - dz * ex) / l / Math.sqrt(l2) > 0.2; }); if (on && (!last || Math.hypot(x - last[0], z - last[1]) > 6)) J.push(last = [x, z, 9 + R.hw]); } }
    let U = RP.union(strips); const strip = RP.courseStrip(path, roadHalf, () => 0);
    if (J.length) U = RP.union(U, RP.inter(RP.grow(RP.grow(U, 3), -3), J.map(([x, z, r]) => RP.disc(x, z, r)))); /* 모퉁이를 둥글게 */
    if (mouths.length) U = RP.union(U, RP.inter(RP.grow(RP.grow(RP.union(U, strip), 2.6), -2.6), mouths.map(([x, z, r]) => RP.disc(x, z, r))));
    U = RP.fillHoles(RP.union(U), 14);
    const roads = U; U = RP.open(RP.diff(U, RP.grow(RP.fillHoles(strip, 5), -0.15)), 0.3, 3); /* 코스 길 가장자리 밑으로 15 cm 들어감 → 틈 없음. 옆뿐 아니라 코스 양 끝도(2026-12-25: 끝은 딱 맞대기만 해서 출발점에 흙 줄이 가로로 보였음) */
    const bigEnd = (i) => ends.some((q) => q.big && Math.abs(q.i - i) * path.step <= 16);
    const keep = RP.courseStrip(path, roadHalf, (i, sg) => (liftAt && liftAt(i) > 0.05 ? 7 : bigEnd(i) ? 0.02 : 2.2 + walkW(i, sg > 0 ? 'L' : 'R')));
    /* 큰길과 만나는 코스 끝의 모퉁이 인도: 큰길 인도가 모퉁이를 돌아 코스 인도(또는 길가)까지 이어짐. 전에는 모퉁이에서 몇 m 씩 비워 「도로와 인도가 끊어진」 맨흙이었음(2026-12-25 무무 님) */
    for (const q of ends) if (q.big) wide.push(...RP.inter(RP.grow(RP.inter(roads, [RP.disc(q.x, q.z, 24, 40)]), 2.6), [RP.disc(q.x, q.z, 18, 40)]));
    const walkAll = RP.open(RP.diff(RP.diff(RP.union(RP.grow(RP.union(wide), 0.004)), roads), keep), 0.65, 5), curb = RP.inter(walkAll, RP.grow(roads, 0.2)), walk = RP.diff(walkAll, curb);
    /* 찻길·인도 밑의 땅은 조금 더 내려 둠 — 지형 그물이 성겨 흙이 아스팔트 위로 얇게 비쳤음(1.91 km) */ RP.cells(RP.grow(U, -0.5), (a, b) => under.set(a * 100003 + b, 0.05)); RP.cells(RP.grow(U, -1.8), (a, b) => under.set(a * 100003 + b, 0.15)); /* 가장자리 1.8 m 는 조금만 — 옆 땅까지 끌려 내려가 길 옆면이 드러났음(4.60 km) */ RP.cells(walkAll, (a, b) => under.set(a * 100003 + b, 0.3));
    const UU = RP.grow(U, 0.06), M1 = RP.mesh(UU, H, { wall: 1.3 });
    /* 실제로 그려지는 아스팔트 면의 높이: 선은 이 값 위에 얹음(H 는 매끈한 식이고 그려지는 면은 세모라 최대 몇 cm 어긋나 노란 선이 찢겨 보였음 — 2026-12-25) */
    const gi = new Map(), P = M1.P, I = M1.I; for (let q = 0; q < I.length; q += 3) { const xs = [0, 1, 2].map((e) => P[I[q + e] * 3]), zs = [0, 1, 2].map((e) => P[I[q + e] * 3 + 2]); for (let a = Math.floor(Math.min(...xs) / 3); a <= Math.floor(Math.max(...xs) / 3); a++) for (let b = Math.floor(Math.min(...zs) / 3); b <= Math.floor(Math.max(...zs) / 3); b++) { const k = a * 100003 + b; let L = gi.get(k); if (!L) gi.set(k, L = []); L.push(q); } }
    const surf = (x, z) => { for (const q of gi.get(Math.floor(x / 3) * 100003 + Math.floor(z / 3)) || []) { const [a, b, c] = [I[q] * 3, I[q + 1] * 3, I[q + 2] * 3], D = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(D) < 1e-9) continue; const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / D, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / D; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; return P[a + 1] * u + P[b + 1] * v + P[c + 1] * (1 - u - v); } return H(x, z); };
    return { U: UU, H, M1, surf, walk: RP.grow(walk, 0.01), curb, boxes: [] };
  }
  const dive = () => { if (!path.sideW) return; for (let q = 0; q * 12 < SWK.P.length; q++) if (own.S[q]) for (let e = 0; e < 4; e++) { const j = q * 12 + e * 3, x = SWK.P[j], z = SWK.P[j + 2]; if ((asph.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []).some(([ax, az, bx, bz, h, , , rr]) => { if (rr === own.S[q]) return false; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; return t >= 0 && t <= 1 && Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(l2) < h; })) SWK.P[j + 1] -= 0.45; } }; /* 다른 길 위에 걸친 인도 점은 아스팔트 밑으로 내림 — 아스팔트 가장자리가 깨끗한 경계가 됨(세모를 지우면 톱니가 남았음) */
  const resnap = (P, lift) => { for (let i = 0; i < P.length; i += 3) { const q = rd(P[i], P[i + 2]); if (q && q[1] > 0.5) P[i + 1] += (q[0] + 0.07 + lift - P[i + 1]) * q[1]; } };
  resnap(LP, 0.03); resnap(WHT.P, 0.03);
  for (let i = 0; i < SWK.P.length; i += 12) { const q = rd(SWK.P[i], SWK.P[i + 2]); if (q && q[1] > 0.5) { const dy = (q[0] + 0.07 - 0.02 - SWK.P[i + 1]) * q[1]; SWK.P[i + 1] += dy; SWK.P[i + 4] += dy; SWK.P[i + 7] += dy; SWK.P[i + 10] += dy; } }
  dive();
  const PX = path.sideW ? onePiece() : null; /* 한 장으로 합친 찻길·인도(평지 코스). 높이 PX.H 를 선·가로수도 같이 씀 */
  if (PX) { for (const B of [LP, WHT.P]) for (let i = 0; i < B.length; i += 3) B[i + 1] = PX.surf(B[i], B[i + 2]) + 0.02; for (const t of trees) if (!t[3]) t[2] = PX.H(t[0], t[1]) + 0.13; }
  /* 삼거리 노란 빗금 상자(정차 금지 지대 — 현장 사진 2026-07: 출발점 앞 큰길 한가운데): 큰길 방향 10 m × 차로 폭, 테두리 + 빗금 */
  for (const e of ends) if (e.box) { const [, bx0, bz0, tx, tz, by, bh] = e.box, L = 4.5, Wd = (bh - 1.0) / 2, th = 0.09, sd = (e.x - bx0) * tz - (e.z - bz0) * tx > 0 ? 1 : -1, bx = bx0 + tz * sd * (Wd + 0.3), bz = bz0 - tx * sd * (Wd + 0.3); /* 현장 사진: 상자는 큰길에서 코스 입구 바로 앞쪽 절반(현장 사진 139°: 횡단보도 바로 너머에서 시작) */
    const YB = PX ? [] : null, seg = (a0, o0, a1, o1) => { if (YB) { const at = (a, o) => [bx + tx * a + tz * o, bz + tz * a - tx * o]; YB.push(...RP.line([at(a0, o0), at(a1, o1)], th)); return; } const dx = a1 - a0, dz = o1 - o0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * th, nz = dx / l * th, b = LP.length / 3;
      for (const [a, o] of [[a0 + nx, o0 + nz], [a0 - nx, o0 - nz], [a1 + nx, o1 + nz], [a1 - nx, o1 - nz]]) LP.push(bx + tx * a + tz * o, by + 0.035, bz + tz * a - tx * o);
      li.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); };
    seg(-L, -Wd, L, -Wd); seg(-L, Wd, L, Wd); seg(-L, -Wd, -L, Wd); seg(L, -Wd, L, Wd);
    for (let q = -L - 2 * Wd + 2.2; q < L; q += 2.2) { const a0 = Math.max(-L, q), a1 = Math.min(L, q + 2 * Wd); if (a1 > a0) seg(a0, -Wd + (a0 - q), a1, -Wd + (a1 - q)); }
    if (YB) { const M = RP.mesh(RP.inter(RP.union(YB), RP.grow(PX.U, -0.35)), (x, z) => PX.surf(x, z) + 0.02, { L: 0.5 }), b = LP.length / 3; for (const v of M.P) LP.push(v); for (const v of M.I) li.push(b + v); } } /* 아스팔트 안쪽만, 0.5 m 마다 실제 면에 얹음(전엔 10 m 짜리 판 한 장이라 굴곡에 묻혀 찢기고 인도·흙 위까지 나갔음) */
  if (!PX) resnap(LP, 0.03);
  /* 코스 입구 횡단보도: 큰 찻길과 만나는 코스 끝에서 1.5~5.5 m (현장 사진: 삼거리 네 방향 모두 횡단보도) */
  for (const e of ends) if (e.big) { const s = e.i === 0 ? 1 : -1, i0 = e.i + s * Math.round(1.5 / path.step), i1 = e.i + s * Math.round(5.5 / path.step);
    for (let o = -roadHalf + 0.45; o + 0.45 <= roadHalf - 0.35; o += 0.95) { const b = WHT.P.length / 3;
      for (const i of [i0, i1]) { const ia = Math.max(0, i - 1), ib = Math.min(path.n, i + 1); let tx = path.x[ib] - path.x[ia], tz = path.z[ib] - path.z[ia]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; for (const q of [o, o + 0.45]) WHT.P.push(path.x[i] + tz * q, path.y[i] + 0.135, path.z[i] - tx * q); }
      WHT.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
  /* 신호등(현장 사진: 삼거리 횡단보도마다 기둥 + 가로 팔 + 신호 상자). 횡단보도가 시작되는 자리의 인도 가장자리에 하나씩 */
  if (lights.length) { const mp = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.6, metalness: 0.4 }), mb = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.7 }), ml = [0xd8362c, 0xe0a41c, 0x2fae5a].map((c, q) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: q === 2 ? 1.6 : 0.25 }));
    const box = (w, h, d, m, x, y, z, ry) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.name = 'signal'; group.add(o); };
    lights.forEach(([x, z, tx, tz, y, hw], q) => { const sg = q % 2 ? -1 : 1, px = x + tz * sg * (hw + 0.7), pz = z - tx * sg * (hw + 0.7), ry = Math.atan2(tx, tz), arm = hw * 0.9, ax = px - tz * sg * arm / 2, az = pz + tx * sg * arm / 2, ex = px - tz * sg * arm, ez = pz + tx * sg * arm;
      box(0.2, 7.4, 0.2, mp, px, y + 3.2, pz, ry); box(arm, 0.14, 0.14, mp, ax, y + 6.6, az, ry); box(1.5, 0.5, 0.3, mb, ex, y + 6.2, ez, ry);
      ml.forEach((m, k) => box(0.3, 0.3, 0.34, m, ex + tz * (k - 1) * 0.45, y + 6.2, ez - tx * (k - 1) * 0.45, ry)); }); }
  /* 광장(포장된 넓은 마당, osmb "a") — 2026-12-08 무무 님 「정상 반환지점 이후의 배경이 … 길이 끊긴 것으로 나오잖아. 실제로 그렇지 않는데」.
     남산 정상: 코스가 끝나는 버스 정류장 너머가 N서울타워 광장인데, 광장 자료를 안 넣고 그 자리에 나무를 채워 길이 숲에서 끊긴 것처럼 보였음.
     1.5 m 칸마다 가운데가 다각형 안이면 네모 한 장(네 귀퉁이 땅 높이를 따로 재서 비탈을 따라감) + 나무가 피하게 칸 표시. 코스 길 면 안 칸은 뺌 */
  /* 2026-12-08 마감 손질: ① 칸 네모를 그대로 깔아 가장자리가 계단처럼 들쭉날쭉 → 걸친 칸은 다각형으로 잘라(사각 창으로 다각형 자르기) 가장자리가 자료 선을 따라감
     ② 흰 판 한 색이라 눈밭처럼 보임 → 돌판 무늬(줄눈) 사진 + 따뜻한 회색 ③ 이어지는 찻길 위를 광장이 덮어 하얀 얼룩 → 광장은 찻길보다 뒤에 그려지게(polygonOffset 약하게)
     ④ 광장 안을 지나는 흙색 걷는 길 띠는 지움(광장 자체가 포장이라 갈색 띠가 얼룩처럼 보였음) */
  const PLZ = { shape: [], P: [], C: [], I: [], U: [] }, AC = 1.5, plazaPolys = [];
  const clipRect = (poly, x0, z0, x1, z1) => { let out = poly; for (const [ax, sgn, c] of [[0, 1, x0], [0, -1, x1], [1, 1, z0], [1, -1, z1]]) { const inp = out; out = []; if (!inp.length) break;
      for (let i = 0; i < inp.length; i++) { const A = inp[i], B = inp[(i + 1) % inp.length], ia = (A[ax] - c) * sgn >= 0, ib = (B[ax] - c) * sgn >= 0;
        if (ia) out.push(A); if (ia !== ib) { const t = (c - A[ax]) / (B[ax] - A[ax]); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } } return out; };
  for (const a of areas || []) { let lo = a[1], la = a[2]; const poly = [path.ll(lo / 1e6, la / 1e6)]; for (let k = 3; k + 1 < a.length; k += 2) { lo += a[k]; la += a[k + 1]; poly.push(path.ll(lo / 1e6, la / 1e6)); }
    const inP = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
    plazaPolys.push(inP); const xs = poly.map((q) => q[0]), zs = poly.map((q) => q[1]), base = a[0] === 0 ? [0.34, 0.34, 0.35] : [0.5, 0.47, 0.43]; /* 너무 밝으면 먼 데서 눈밭·흰 벽처럼 보임 */
    for (let x = Math.floor(Math.min(...xs) / AC) * AC; x < Math.max(...xs); x += AC) for (let z = Math.floor(Math.min(...zs) / AC) * AC; z < Math.max(...zs); z += AC) {
      const cx = x + AC / 2, cz = z + AC / 2; if (path.nearest(cx, cz).dist < roadHalf + 8) continue;
      const corners = [[x, z], [x + AC, z], [x, z + AC], [x + AC, z + AC]], nIn = corners.filter(([qx, qz]) => inP(qx, qz)).length + (inP(cx, cz) ? 1 : 0);
      if (!nIn) { if (!poly.some(([px, pz]) => px >= x && px <= x + AC && pz >= z && pz <= z + AC)) continue; }
      if (nIn < 5) { /* 가장자리에 걸친 칸: 다각형을 이 칸으로 잘라 세모로 나눔 */
        const piece = clipRect(poly, x, z, x + AC, z + AC); if (piece.length < 3) continue; const b = PLZ.P.length / 3, v = 0.94 + ((Math.floor(x / AC) * 7 + Math.floor(z / AC) * 13) % 5) * 0.025;
        for (const [qx, qz] of piece) { PLZ.P.push(qx, surfAt(qx, qz) + 0.06, qz); PLZ.C.push(base[0] * v, base[1] * v, base[2] * v); PLZ.U.push(qx / 3, qz / 3); }
        for (const t of THREE.ShapeUtils.triangulateShape(piece.map(([qx, qz]) => new THREE.Vector2(qx, qz)), [])) PLZ.I.push(b + t[0], b + t[2], b + t[1]);
        mark(cx, cz, AC * 0.6); continue; } /* 코스 둘레 비탈(땅을 길에 맞춰 깎고 돋움) 안은 뺌 — 처음에 0.3 m 로 했다가 광장이 3.5 m 떠 있었음(float.audit) */
      const b = PLZ.P.length / 3, v = 0.94 + ((Math.floor(x / AC) * 7 + Math.floor(z / AC) * 13) % 5) * 0.025; /* 돌판 몇 장씩 밝기를 살짝 다르게 */
      for (const [qx, qz] of corners) { PLZ.P.push(qx, surfAt(qx, qz) + 0.06, qz); PLZ.C.push(base[0] * v, base[1] * v, base[2] * v); PLZ.U.push(qx / 3, qz / 3); }
      PLZ.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); mark(cx, cz, AC * 0.6); } }
  if (PX && path.flatPlaza && PLZ.I.length) { /* 광장도 한 도형으로: 땅 굴곡을 펴서 고르게 하고(찻길 높이는 그대로 물려받음) 둘레에 돌 턱. 전에는 땅 굴곡에 얹은 판이라 울퉁불퉁하고 흙이 구멍처럼 비쳤음(2026-12-25) */
    let A = []; for (const a of areas) { let lo = a[1], la = a[2]; const q = [path.ll(lo / 1e6, la / 1e6)]; for (let k = 3; k + 1 < a.length; k += 2) { lo += a[k]; la += a[k + 1]; q.push(path.ll(lo / 1e6, la / 1e6)); } A.push(RP.poly(q)); }
    A = RP.union(A); { const c = RP.grow(RP.grow(RP.union(A, PX.U), 3), -3); A = RP.fillHoles(RP.union(A, RP.inter(RP.diff(c, PX.U), RP.grow(A, 5))), 40); } /* 광장과 찻길 사이에 낀 가는 흙 띠도 포장 */ const V = new Map(), fix = new Set(); RP.cells(RP.grow(A, 4), (x, z) => { const k = x * 100003 + z, f = flat.get(k), n = path.nearest(x + 0.5, z + 0.5); if (n.dist < roadHalf + 0.5 && n.i < path.n - 1) { V.set(k, path.y[n.i]); fix.add(k); return; } if (f && f[1] > 0.98) { V.set(k, f[0]); fix.add(k); return; } V.set(k, surfAt(x + 0.5, z + 0.5)); });
    const O = new Map(V), kk = [...V.keys()].filter((k) => !fix.has(k)); for (let it = 0; it < 90; it++) for (const k of kk) { let t = 0, c = 0; for (const d of [100003, -100003, 1, -1]) { const v = V.get(k + d); if (v !== undefined) { t += v; c++; } } V.set(k, (t / c) * 0.97 + O.get(k) * 0.03); }
    for (const k of kk) { flat.set(k, [V.get(k) - 0.04, 1]); under.set(k, under.get(k) || 0.12); }
    const yP = (x, z) => { const fx = x - 0.5, fz = z - 0.5, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b, c = V.get(a * 100003 + b) ?? surfAt(x, z), g = (i, j) => V.get((a + i) * 100003 + b + j) ?? c; return (c * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v + 0.07; };
    const D = RP.open(RP.diff(RP.diff(A, PX.U), RP.courseStrip(path, roadHalf, (i, sg) => 1.2 + walkW(i, sg > 0 ? 'L' : 'R'))), 0.5, 8), _u = RP.cells(RP.grow(D, -0.2), (x, z) => under.set(x * 100003 + z, 0.3)), M3 = RP.mesh(D, yP, { wall: 0.7, L: 2.5, uv: 3 }), o = new THREE.Mesh(RP.geo(M3.P, M3.I, M3.U), new THREE.MeshStandardMaterial({ map: pavingTexture(), color: new THREE.Color(0.43, 0.405, 0.37), roughness: 0.92 })), w = new THREE.Mesh(RP.geo(M3.W, M3.WI), new THREE.MeshStandardMaterial({ color: 0x8d8981, roughness: 0.95, side: THREE.DoubleSide })); o.name = 'plazas'; w.name = 'plazaEdge'; o.receiveShadow = w.receiveShadow = true; group.add(o, w); PLZ.I = []; PLZ.shape = D; }
  for (let i = 0; i < PLZ.P.length; i += 3) { const q = rd(PLZ.P[i], PLZ.P[i + 2]); if (q && q[1] > 0) PLZ.P[i + 1] += (q[0] + 0.06 - PLZ.P[i + 1]) * q[1]; } /* 찻길에 맞춰 고른 땅 위에서는 그 높이로(광장이 떠 있었음) */
  const OFF = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 };
  if (PX) { const M1 = PX.M1, am = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.88, ...OFF }), put = (g, m, nm) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = nm; group.add(o); };
    put(RP.geo(M1.P, M1.I, M1.U), am, 'sideRoads'); put(RP.geo(M1.W, M1.WI), new THREE.MeshStandardMaterial({ color: path.bankIn != null ? 0x67694c : 0x4a4b4c, roughness: 0.95, side: THREE.DoubleSide }), 'sideRoadEdge'); CAR.I = [];
    const top = (x, z) => { const n = path.nearest(x, z); return PX.H(x, z) + 0.13 + (ends.some((q) => q.big && Math.hypot(x - q.x, z - q.z) < 20) ? 0.035 * (1 - smooth(0, 6, n.dist - roadHalf - 3)) : 0); }, /* 코스 인도와 맞닿는 모퉁이는 턱 높이도 거의 같게(코스 인도 밑으로 1.5 cm 낮게 깔려 둥근 모서리 틈을 메움) */ brick = RP.mesh(PX.walk, top, { wall: 1.6 }), curb = RP.mesh(PX.curb, (x, z) => top(x, z) + 0.004, { wall: 0.75 });
    put(RP.geo(brick.P, brick.I), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.53, 0.285, 0.228), roughness: 0.95 }), 'sideWalks'); put(RP.geo(brick.W, brick.WI), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.36, 0.34, 0.31), roughness: 0.95, side: THREE.DoubleSide }), 'sideWalkEdge');
    const cm = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.5, 0.48), roughness: 0.95, side: THREE.DoubleSide }); put(RP.geo(curb.P, curb.I), cm, 'sideCurb'); put(RP.geo(curb.W, curb.WI), cm, 'sideCurb'); SWK.I = []; }
  const add = (B, mat, name) => { if (!B.I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); if (B.U) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2)); if (B.C) g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setIndex(B.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = name; group.add(m); };
  add(CAR, new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.88, ...OFF }), 'sideRoads'); /* 찻길: 코스 길과 같은 아스팔트 사진 */
  if (plazaPolys.length) { const I = [], P = FOOT.P; for (let t = 0; t < FOOT.I.length; t += 3) { let x = 0, z = 0; for (let q = 0; q < 3; q++) { x += P[FOOT.I[t + q] * 3] / 3; z += P[FOOT.I[t + q] * 3 + 2] / 3; } if (!plazaPolys.some((f) => f(x, z))) I.push(FOOT.I[t], FOOT.I[t + 1], FOOT.I[t + 2]); } FOOT.I = I; }
  add(FOOT, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, ...OFF }), 'sidePaths');
  add(SWK, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 'sideWalks');
  add(PLZ, new THREE.MeshStandardMaterial({ map: pavingTexture(), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 }), 'plazas');
  if (WHT.I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(WHT.P, 3)); g.setIndex(WHT.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe6e6e0, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })); m.name = 'sideLines'; group.add(m); }
  if (li.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); g.setIndex(li); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })));
  }
  const hit = (x, z, r = 0) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) if (cells.has(gx * 100003 + gz)) return true; return false; };
  const yAt = (x, z) => rd(x, z) || null; /* 그 자리 땅을 고를 찻길 높이 */
  /* 진짜 아스팔트 위인지(r m 여유). hit 은 칸 단위라 길가 띠까지 막고, yAt 은 땅을 고르는 둘레까지 포함 — 「아스팔트 위에 무엇을 놓지 않기」에는 이것을 씀(2026-12-24) */
  const onCar = (x, z, r = 0) => { for (let gx = Math.floor((x - r) / 8); gx <= Math.floor((x + r) / 8); gx++) for (let gz = Math.floor((z - r) / 8); gz <= Math.floor((z + r) / 8); gz++) for (const [ax, az, bx, bz, h] of asph.get(gx * 100003 + gz) || []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < h + r) return true; } return false; };
  /* 아스팔트 윗면 높이(그 위가 아니면 null) */
  const topAt = (x, z) => { for (const [ax, az, bx, bz, h, y0, y1] of asph.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8)) || []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < h) return y0 + (y1 - y0) * t; } return null; };
  return { union: PX ? PX.U : null, surf: PX ? PX.surf : null, solid: PX ? RP.union([...PX.U, ...PX.walk, ...PX.curb, ...PLZ.shape]) : null, /* 찻길 + 큰길 인도 전부 */ low: (x, z) => under.get(Math.floor(x) * 100003 + Math.floor(z)) || 0, hit, onCar, topAt, gaps, yAt, trees, count: (rows || []).length, inside, plazaCells: PLZ.I.length / 6 }; /* inside: 코스 길 면 안에 들어간 꼭짓점 수 — 0 이어야 함(시험이 봄) */
}
