// 갈림길(옆길): 코스에서 보이는 실제 옆길을 바닥에 깔아 줌 — 들어갈 수는 없고 보이기만 함
// (2026-12-02 무무 님: 「시야각에 있는 갈림길은 보여야 진짜 내가 아는 동네길로 인식이 될 거야」)
// 자료: bike/osmb/<코스>.json 의 "r" (tools/bike/osm_roads.py 가 OSM 에서 만듦, 앱에 들어 있어 인터넷 없이 나옴)
// 돌려주는 것: hit(x,z,r) = 옆길 위인지(나무·가짜 건물이 피함), gaps = [[i0,i1,'L'|'R',찻길?]] 코스와 만나는 자리(울타리·옹벽·인도 턱을 끊음)
import * as THREE from 'three';

const COL = [0x35363a, 0x3a3b3f, 0x7f796f, 0x76726a, 0x735638]; // 큰 찻길 · 작은 찻길 · 걷는 길 · 계단 · 나무 데크
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildSideRoads(group, rows, path, groundAt, roadHalf) {
  const P = [], C = [], ix = [], LP = [], li = [], cells = new Set(), G = 2, gaps = [], col = new THREE.Color();
  const mark = (x, z, r) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) cells.add(gx * 100003 + gz); };
  const sideOf = (i, x, z) => { const i0 = Math.max(0, i - 1), i1 = Math.min(path.n, i + 1); return (x - path.x[i]) * (path.z[i1] - path.z[i0]) - (z - path.z[i]) * (path.x[i1] - path.x[i0]) > 0 ? 'L' : 'R'; };
  for (const r of rows || []) {
    const kind = r[0], w = r[1] / 10, hw = w / 2, car = kind < 2, raw = []; let lo = r[2], la = r[3]; raw.push(path.ll(lo / 1e6, la / 1e6));
    for (let k = 4; k + 1 < r.length; k += 2) { lo += r[k]; la += r[k + 1]; raw.push(path.ll(lo / 1e6, la / 1e6)); }
    // 2.5 m 마다 다시 찍음 (땅 굴곡을 따라가게)
    const pts = [raw[0]];
    for (let k = 1; k < raw.length; k++) { const [ax, az] = raw[k - 1], [bx, bz] = raw[k], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.5)); for (let j = 1; j <= n; j++) pts.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]); }
    const near = pts.map(([x, z]) => path.nearest(x, z)), inRoad = car ? roadHalf - 0.25 : roadHalf + hw + 0.5; /* 걷는 길은 띠 폭까지 코스 밖에서 끊음 — 갈색 차로 위에 회색 조각(화살표처럼 보임)이 올라왔음(무무 님 2026-12-02 사진) */ // 코스 길 안쪽은 그리지 않음 (찻길은 가장자리에 0.25 m 겹침)
    const seen = new Set();
    let prev = null, len = 0;
    for (let k = 0; k < pts.length; k++) {
      const [x, z] = pts[k], nr = near[k];
      if (nr.dist < inRoad) { prev = null; continue; }
      if (nr.dist < roadHalf + 12 && Math.abs(groundAt(x, z).y - path.y[nr.i]) > 1.0 + 0.3 * (nr.dist - roadHalf)) { prev = null; continue; } /* 코스 바로 옆인데 땅 높이가 크게 다른 곳(비탈 아래·위 길)은 그리지 않음 — 공중에 뜬 판처럼 보였음(2026-12-02 양방향 비교 2100·2200 m) */
      if (k > 0 && near[k - 1].dist < inRoad || k + 1 < pts.length && near[k + 1].dist < inRoad) { // 코스와 만나는 자리
        const i0 = Math.max(0, nr.i - 1), i1 = Math.min(path.n, nr.i + 1), px = path.x[i1] - path.x[i0], pz = path.z[i1] - path.z[i0], qa = pts[Math.max(0, k - 2)], qb = pts[Math.min(pts.length - 1, k + 2)];
        const cross = Math.abs(px * (qb[1] - qa[1]) - pz * (qb[0] - qa[0])) / ((Math.hypot(px, pz) || 1) * (Math.hypot(qb[0] - qa[0], qb[1] - qa[1]) || 1)); // 0 나란히 ~ 1 직각
        const m = Math.floor((hw + (car ? 1.2 : 0.6)) / path.step), key = sideOf(nr.i, x, z);
        if (cross > 0.3 && !seen.has(nr.i + key)) { seen.add(nr.i + key); gaps.push([nr.i - m, nr.i + m, key, car]); } } // 코스와 나란히 붙어 가는 길(인도)은 입구가 아님
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const t = smooth(roadHalf, roadHalf + 4, nr.dist), ry = path.y[nr.i] + 0.1; // 코스에 붙은 4 m 는 코스 높이에서 땅 높이로 이어 줌, 그 밖은 양쪽 가장자리가 각자 땅을 따라감(비탈에서 뜨지 않게)
      const cy = ry + (groundAt(x, z).y + 0.1 - ry) * t;
      const e = [[x + tz * hw, z - tx * hw], [x - tz * hw, z + tx * hw]].map(([ex, ez]) => [ex, ry + (groundAt(ex, ez).y + 0.1 - ry) * t, ez]);
      const base = P.length / 3; col.setHex(COL[kind]); if (kind === 3) col.multiplyScalar(Math.floor(len / 0.6) % 2 ? 0.8 : 1.05); // 계단: 디딤판 줄무늬
      for (const v of e) { P.push(v[0], v[1], v[2]); C.push(col.r, col.g, col.b); }
      if (prev !== null) ix.push(prev, base, prev + 1, prev + 1, base, base + 1);
      if (kind === 0) { const lb = LP.length / 3; for (const o of [-0.12, 0.12]) LP.push(x + tz * o, cy + 0.03, z - tx * o); if (prev !== null && LP.length >= 12) li.push(lb - 2, lb, lb - 1, lb - 1, lb, lb + 1); } // 큰 찻길 가운데 노란 선
      mark(x, z, hw + 1.2); prev = base; len += 2.5;
    }
  }
  if (P.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.name = 'sideRoads'; group.add(m);
  }
  if (li.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); g.setIndex(li); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })));
  }
  const hit = (x, z, r = 0) => { for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) if (cells.has(gx * 100003 + gz)) return true; return false; };
  return { hit, gaps, count: (rows || []).length };
}
