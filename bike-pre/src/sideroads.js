// 갈림길(옆길): 코스에서 보이는 실제 옆길을 바닥에 깔아 줌 — 들어갈 수는 없고 보이기만 함
// (2026-12-02 무무 님: 「시야각에 있는 갈림길은 보여야 진짜 내가 아는 동네길로 인식이 될 거야」)
// 자료: bike/osmb/<코스>.json 의 "r" (tools/bike/osm_roads.py 가 OSM 에서 만듦, 앱에 들어 있어 인터넷 없이 나옴)
// 돌려주는 것: hit(x,z,r) = 옆길 위인지(나무·가짜 건물이 피함), gaps = [[i0,i1,'L'|'R',찻길?]] 코스와 만나는 자리(울타리·옹벽·인도 턱을 끊음)
import * as THREE from 'three';
import { asphaltTexture } from './textures.js';

const COL = [0x35363a, 0x3a3b3f, 0x6b5a45, 0x7d7468, 0x735638]; /* 걷는 길 = 다져진 흙길 색(회색 콘크리트처럼 보여 산길로 안 읽혔음 — 무무 님 2026-12-03) */ // 큰 찻길 · 작은 찻길 · 걷는 길 · 계단 · 나무 데크
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildSideRoads(group, rows, path, groundAt, roadHalf, surfAt = (x, z) => groundAt(x, z).y, walkW = () => 0) {
  // 찻길(아스팔트 무늬) · 걷는 길(색) · 가운데 노란 선 — 세 묶음
  const CAR = { P: [], U: [], I: [] }, FOOT = { P: [], C: [], I: [] }, LP = [], li = [], cells = new Set(), G = 2, gaps = [], col = new THREE.Color(); let inside = 0;
  const mark = (x, z, r) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) cells.add(gx * 100003 + gz); };
  const sideOf = (i, x, z) => { const i0 = Math.max(0, i - 1), i1 = Math.min(path.n, i + 1); return (x - path.x[i]) * (path.z[i1] - path.z[i0]) - (z - path.z[i]) * (path.x[i1] - path.x[i0]) > 0 ? 'L' : 'R'; };
  const flat = new Map(), acc = new Map(); /* 1 m 칸 → [찻길 높이, 세기 0~1]. acc 는 모으는 중(겹치는 길은 평균 — 먼저 온 길 높이만 쓰면 겹친 자리에서 다른 길이 2 m 까지 떴음) */
  const STEP = 1.25, LIFT = 0.07; /* 1.25 m 마다 + 폭 방향 3~5점: 세밀 지형(칸 2.4 m)의 잔굴곡까지 따라가게. 전엔 2.5 m·양 끝 2점에 잔굴곡을 빼고 재서 비탈에서 판처럼 떴음(무무 님 2026-12-03 사진) */
  for (const r of [...(rows || [])].sort((a, b) => (a[0] < 2 ? 0 : 1) - (b[0] < 2 ? 0 : 1))) { /* 찻길 먼저: 걷는 길이 찻길을 건널 때 고른 땅 높이를 알 수 있게 */
    const kind = r[0], w = kind >= 2 ? Math.min(r[1] / 10, 1.8) : r[1] / 10, hw = w / 2, car = kind < 2, raw = []; let lo = r[2], la = r[3]; raw.push(path.ll(lo / 1e6, la / 1e6)); /* 걷는 길은 1.8 m 까지만(산길) */
    for (let k = 4; k + 1 < r.length; k += 2) { lo += r[k]; la += r[k + 1]; raw.push(path.ll(lo / 1e6, la / 1e6)); }
    const pts = [raw[0]];
    for (let k = 1; k < raw.length; k++) { const [ax, az] = raw[k - 1], [bx, bz] = raw[k], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / STEP)); for (let j = 1; j <= n; j++) pts.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]); }
    const near = pts.map(([x, z]) => path.nearest(x, z)), edgeMin = car ? roadHalf - 0.15 : roadHalf + 1.0, /* 걷는 길은 길 가장자리 1 m 밖에서 끊음(갓길·턱 위로 조각이 올라오지 않게) */ seen = new Set(), M = car ? 5 : 3, B = car ? CAR : FOOT;
    /* 찻길 높이 = 가운데 땅 높이를 길 따라 ±6 m 로 고른 값. 땅은 world.js 가 이 높이에 맞춰 고름(yAt) — 길을 땅 굴곡에 얹으면 단처럼 솟거나 묻혔음(무무 님 2026-12-04 사진: 「미관이 이건 아니지」) */
    let hs = null; if (car) { const raw0 = pts.map(([x, z]) => groundAt(x, z).y), W = 5; hs = raw0.map((_, k) => { let a = 0, c = 0; for (let j = Math.max(0, k - W); j <= Math.min(raw0.length - 1, k + W); j++) { a += raw0[j]; c++; } return a / c; }); }
    let prev = null, len = 0, was = false;
    for (let k = 0; k < pts.length; k++) {
      const [x, z] = pts[k], nr = near[k]; len += STEP;
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      // 이 단면의 점들 — 하나라도 코스 길 면 안에 들어가면 그 단면은 그리지 않음(띠의 「가장자리」가 코스 위로 올라오지 않게: 가운데 선만 보고 자르면 비스듬히 만나는 길이 차로를 덮음)
      const eMin = car ? edgeMin : edgeMin + walkW(nr.i, sideOf(nr.i, x, z)); /* 걷는 길: 그 자리 인도 폭만큼 더 밖에서 끊음(벽돌 인도 턱 위에 조각이 걸쳤음) */
      const sec = []; let ok = nr.dist >= eMin;
      for (let m = 0; m < M && ok; m++) { const o = -hw + (w * m) / (M - 1), ex = x + tz * o, ez = z - tx * o, d = m === (M - 1) / 2 ? nr : path.nearest(ex, ez); if (d.dist < eMin) { ok = false; break; } sec.push([ex, ez, d, o]); }
      const kc0 = smooth(roadHalf + 1, roadHalf + 4.5, nr.dist); let top = car && ok ? groundAt(x, z).y + (hs[k] - groundAt(x, z).y) * kc0 + 0.07 : 0; /* 코스 갓길 가까이는 땅을 못 고르므로 그 자리 땅 높이 그대로 */ /* 찻길은 가로로 수평(가운데 땅 높이 — 산 쪽은 땅에 묻히고 골짜기 쪽은 옆 비탈면이 받침. 가장 높은 땅에 맞추면 길이 단처럼 솟았음): 점마다 땅을 따라가면 비탈에서 가장자리가 땅에 묻혀 들쭉날쭉했음 */
      if (!ok) { if (prev !== null || was) { /* 방금까지 그리다가 코스에 닿음 = 만나는 자리 */ } prev = null;
        if (k > 0 && near[k - 1].dist >= edgeMin && nr.dist < roadHalf + hw + 1.5 || k + 1 < pts.length && near[k + 1].dist >= edgeMin && nr.dist < roadHalf + hw + 1.5) {
          const i0 = Math.max(0, nr.i - 1), i1 = Math.min(path.n, nr.i + 1), px = path.x[i1] - path.x[i0], pz = path.z[i1] - path.z[i0];
          const cross = Math.abs(px * tz - pz * tx) / (Math.hypot(px, pz) || 1); // 0 나란히 ~ 1 직각
          const m = Math.floor((hw + (car ? 1.2 : 0.6)) / path.step), key = sideOf(nr.i, x, z);
          if (cross > 0.3 && !seen.has(nr.i + key) && Math.abs(surfAt(x, z) - path.y[nr.i]) < 1.0 && Math.abs(surfAt(...pts[Math.max(0, Math.min(pts.length - 1, near[Math.max(0, k - 1)].dist >= edgeMin ? k - 7 : k + 7))]) - path.y[nr.i]) < 1.5) { /* 높이가 비슷한 곳만 진짜 입구 */ seen.add(nr.i + key); gaps.push([nr.i - m, nr.i + m, key, car]); } } // 코스와 나란히 붙어 가는 길(인도)은 입구가 아님
        continue; }
      const lv = (q) => { const j = Math.max(0, Math.min(pts.length - 1, q)); return Math.abs(surfAt(pts[j][0], pts[j][1]) - path.y[near[j].i]) < 1.5; }, level = car && lv(k - 7) && lv(k + 7); /* 앞뒤 9 m 도 코스와 높이가 비슷해야 「이어지는 길」 — 비탈 아래를 지나가는 길은 잇지 않음 */
      const base = B.P.length / 3;
      if (!car) { col.setHex(COL[kind]); if (kind === 3) col.multiplyScalar(Math.floor(len / 0.5) % 2 ? 0.82 : 1.05); else col.multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(len * 0.37))); } // 계단: 디딤판 줄무늬 · 흙길: 살짝 얼룩
      for (const [ex, ez, d, o] of sec) { const ry = path.y[d.i] + 0.1, fa = car ? null : acc.get(Math.floor(ex) * 100003 + Math.floor(ez)), fq = fa ? [fa[0] / fa[2], fa[1]] : null, s0 = car ? 0 : surfAt(ex, ez), sy = car ? top : (fq ? s0 + (fq[0] - s0) * fq[1] : s0) + LIFT, t = car && level && Math.abs(sy - ry) < 0.9 ? smooth(roadHalf, roadHalf + 3, d.dist) : 1, y = ry + (sy - ry) * t; /* 찻길만, 땅 높이가 코스와 0.9 m 안으로 비슷할 때만 코스 높이로 이어 줌(높이가 다른 길을 억지로 이으면 울타리 옆에 판이 떴음). 걷는 길은 늘 땅 높이 */ // 코스에 붙은 3 m 는 코스 높이에서 땅 높이로
        if (d.dist < roadHalf - 0.2) inside++;
        B.P.push(ex, y, ez); if (car) B.U.push((o + hw) / 8, len / 8); else B.C.push(col.r, col.g, col.b); }
      if (prev !== null) { for (let m = 0; m < M - 1; m++) B.I.push(prev + m, base + m, prev + m + 1, prev + m + 1, base + m, base + m + 1);
 }
      if (kind === 0) { const lb = LP.length / 3, cy = B.P[(base + (M - 1) / 2) * 3 + 1]; for (const o of [-0.12, 0.12]) LP.push(x + tz * o, cy + 0.03, z - tx * o); if (prev !== null && lb >= 2) li.push(lb - 2, lb, lb - 1, lb - 1, lb, lb + 1); } // 큰 찻길 가운데 노란 선
      if (car) { const yy = B.P[(base + (M - 1) / 2) * 3 + 1], kc = smooth(roadHalf + 1, roadHalf + 4.5, nr.dist); /* 코스 갓길 안쪽은 건드리지 않음 */
        for (let o = -(hw + 2.6); o <= hw + 2.6; o += 0.7) for (const a of [-0.6, 0, 0.6]) { const ex = x + tz * o + tx * a, ez = z - tx * o + tz * a, wgt = kc * (Math.abs(o) < hw + 0.7 ? 1 : Math.max(0, 1 - (Math.abs(o) - hw - 0.7) / 1.9)), key = Math.floor(ex) * 100003 + Math.floor(ez), cur = acc.get(key); if (wgt <= 0) continue; if (!cur) acc.set(key, [yy * wgt, wgt, wgt]); else { cur[0] += yy * wgt; cur[1] = Math.max(cur[1], wgt); cur[2] += wgt; } } }
      mark(x, z, hw + 1.2); prev = base; was = true;
    }
  }
  for (const [k, c] of acc) flat.set(k, [c[0] / c[2], c[1]]);
  for (let i = 0; i < CAR.P.length; i += 3) { const q = flat.get(Math.floor(CAR.P[i]) * 100003 + Math.floor(CAR.P[i + 2])); if (q && q[1] > 0.5) CAR.P[i + 1] += (q[0] + 0.07 - CAR.P[i + 1]) * q[1]; } /* 찻길 꼭짓점도 고른 땅 높이(평균)에 다시 맞춤 — 땅과 길이 같은 값을 봄 */
  const OFF = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 };
  const add = (B, mat, name) => { if (!B.I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); if (B.U) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2)); if (B.C) g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setIndex(B.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = name; group.add(m); };
  add(CAR, new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.88, ...OFF }), 'sideRoads'); /* 찻길: 코스 길과 같은 아스팔트 사진 */
  add(FOOT, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, ...OFF }), 'sidePaths');
  if (li.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); g.setIndex(li); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })));
  }
  const hit = (x, z, r = 0) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) if (cells.has(gx * 100003 + gz)) return true; return false; };
  const yAt = (x, z) => flat.get(Math.floor(x) * 100003 + Math.floor(z)) || null; /* 그 자리 땅을 고를 찻길 높이 */
  return { hit, gaps, yAt, count: (rows || []).length, inside }; /* inside: 코스 길 면 안에 들어간 꼭짓점 수 — 0 이어야 함(시험이 봄) */
}
