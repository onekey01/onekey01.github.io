// 지상 주차장의 차 (2026-12-02, 길가 시설 4단계)
// 무무 님: 「도로 위의 자동차는 지우고, 도로 주변에 있을 주차장과 같은 곳」
// 자료: OSM amenity=parking (지상만 — 지하·건물식 빼고), 앱에 넣은 bike/osmb/<코스>.json 의 p 에 들어 있음 → 인터넷 없이 나옴.
// 배치(Claude 판단): 주차장 가장 긴 변 방향으로 칸(폭 2.6 m × 길이 5.4 m)을 나누고 70 % 칸에 차, 길 중심 9 m 안·건물 자리는 비움.
// 색(Claude 판단): 흰색 35 %, 검정 20 %, 은색 20 %, 회색 13 %, 그 밖(남색·빨강·파랑·베이지) 12 %.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CARS = { slotW: 2.6, slotL: 5.4, fill: 0.7, minRoad: 9, max: 1500 };
const COLORS = [[0xf2f2f0, 35], [0x1c1d20, 20], [0xb9bcc0, 20], [0x6c7075, 13], [0x1f2d4a, 4], [0x9b1c1c, 3], [0x2a5ea8, 3], [0xcdbf9f, 2]];

function carGeometry() {
  const shade = (g, v) => { g = g.toNonIndexed(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3)); return g; };
  const body = shade(new THREE.BoxGeometry(4.5, 0.72, 1.8).translate(0, 0.62, 0), 1);
  const cabin = shade(new THREE.BoxGeometry(2.5, 0.58, 1.58).translate(-0.2, 1.27, 0), 0.32); // 유리창 느낌으로 어둡게
  const roof = shade(new THREE.BoxGeometry(2.1, 0.06, 1.5).translate(-0.25, 1.58, 0), 1);
  const wheels = [[-1.45, -0.82], [-1.45, 0.82], [1.45, -0.82], [1.45, 0.82]].map(([x, z]) => shade(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10).rotateX(Math.PI / 2).translate(x, 0.34, z), 0.08));
  return mergeGeometries([body, cabin, roof, ...wheels]);
}

function inPoly(pts, x, z) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** 주차장 자료 p: [[경도×1e6, 위도×1e6, Δ경도, Δ위도, …], …] → 차를 세움. 반환: { count, inLot(x,z) } */
export function buildParkedCars(group, lots, path, groundAt, taken, rand, opt = {}) { /* opt.minRoad: 길가 주차 칸(코스 바로 옆)은 작게 — 2026-12-24 강릉 해안로 */
  const polys = [], spots = [], slots = [];
  for (const r of lots) {
    let lo = r[0], la = r[1]; const ring = [path.ll(lo / 1e6, la / 1e6)];
    for (let i = 2; i + 1 < r.length; i += 2) { lo += r[i]; la += r[i + 1]; ring.push(path.ll(lo / 1e6, la / 1e6)); }
    if (ring.length < 3) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, best = 0, ang = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az);
      if (L > best) { best = L; ang = Math.atan2(bz - az, bx - ax); }
      x0 = Math.min(x0, ax); x1 = Math.max(x1, ax); z0 = Math.min(z0, az); z1 = Math.max(z1, az);
    }
    if (path.nearest((x0 + x1) / 2, (z0 + z1) / 2).dist > 450) continue;
    polys.push({ ring, x0, x1, z0, z1 });
    // 가장 긴 변 방향(u)과 그 직각(v) 격자: 차는 v 방향으로 길게(앞뒤), u 방향으로 나란히
    const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, z1 - z0) / 2 + 3;
    const half = (L, W, x, z, a, b) => [x + ux * a * W + vx * b * L, z + uz * a * W + vz * b * L];
    for (let j = 0, b = opt.oneRow ? 0 : -R; b <= R; j++, b = opt.oneRow ? Infinity : -R + j * CARS.slotL + Math.floor(j / 2) * 6) { // 두 줄마다 6 m 통로 (oneRow: 길가 한 줄 — 가운데에 맞춤)
      for (let a = -R; a <= R; a += CARS.slotW) {
        const x = cx + ux * a + vx * b, z = cz + uz * a + vz * b;
        // 차 네 귀퉁이가 모두 주차장 안
        let ok = true;
        for (const [p, q] of [[-0.45, -0.5], [0.45, -0.5], [-0.45, 0.5], [0.45, 0.5]]) { const [px, pz] = half(4.6, 2.0, x, z, p, q); if (!inPoly(ring, px, pz)) { ok = false; break; } }
        if (ok) slots.push([x, z, ux, uz, polys.length - 1]); /* 빈 칸까지 모두 — 바닥 칸 선 그리기(world.js) */
        if (!ok || rand() > CARS.fill) continue;
        if (path.nearest(x, z).dist < (opt.minRoad ?? CARS.minRoad) || (taken && taken(x, z, 0))) continue;
        spots.push([x, z, Math.atan2(vz, vx) + (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.06]);
      }
    }
  }
  const cell = new Map(); // 주차장 안인지 빨리 찾기 (20 m 칸)
  polys.forEach((P, k) => { for (let gx = Math.floor(P.x0 / 20); gx <= Math.floor(P.x1 / 20); gx++) for (let gz = Math.floor(P.z0 / 20); gz <= Math.floor(P.z1 / 20); gz++) { const key = gx * 100003 + gz; if (!cell.has(key)) cell.set(key, []); cell.get(key).push(k); } });
  const inLot = (x, z) => (cell.get(Math.floor(x / 20) * 100003 + Math.floor(z / 20)) || []).some((k) => inPoly(polys[k].ring, x, z));
  // 많으면 길에서 가까운 것부터
  if (spots.length > CARS.max) { spots.sort((A, B) => path.nearest(A[0], A[1]).dist - path.nearest(B[0], B[1]).dist); spots.length = CARS.max; }
  if (!spots.length) return { count: 0, inLot, polys, slots };
  const mesh = new THREE.InstancedMesh(carGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4, metalness: 0.2 }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const total = COLORS.reduce((a, c) => a + c[1], 0);
  spots.forEach(([x, z, a], i) => {
    q.setFromAxisAngle(up, -a); m.compose(new THREE.Vector3(x, groundAt(x, z).y, z), q, one); mesh.setMatrixAt(i, m);
    let r = rand() * total, hex = COLORS[0][0]; for (const [h, w] of COLORS) { if ((r -= w) < 0) { hex = h; break; } }
    mesh.setColorAt(i, col.setHex(hex));
  });
  mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  return { count: spots.length, inLot, mesh, polys, slots };
}
