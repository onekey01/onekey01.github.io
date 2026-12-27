// 3D 세계: 코스 길·지형·나무·건물·바다·하늘·랜드마크
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TEX, roadTextureFor } from './textures.js';
import { roadRules } from './roads.js';
import { IMP, impostorTrees, TIME, KIND, GROUND_U, SEASON_HOOKS, SEASON } from './impostor.js';
import { ROCKS } from './rocks.js';
import { makeGrass } from './grass.js';
import { makeReeds, placeReeds } from './reeds.js';
import { buildSignatures } from './signature.js';
import { buildBridges, bridgeCells } from './bridges.js';
import { buildWillows } from './willow.js';
import { makeBanks, buildWalls, ivyMesh, buildTunnel, buildLead, buildRocks, buildStrips, buildPosts, buildStairs, buildTwin } from './bankwall.js';
import { fieldRings, inFields, buildFields, canopy, umbrella, buildGangway } from './parkfield.js';
import { demAt, satAt, landKind } from './terrain.js';
import { hiresPainter } from './hires.js';
import { buildStreet, STREET, STYLES } from './street.js';
import { buildParkedCars } from './cars.js';
import * as RP from './roadpoly.js';
import { buildSideRoads } from './sideroads.js';
import { NIGHT } from './daylight.js';
import { fetchBuildings, buildBuildings, BLDG, osmFeatures, footprintGrid, KR_FAKE, cellKey, applyBldgFix } from './bldg.js';
import { VWORLD_KEY } from './keys.js';

const DEFAULT_SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(150));
/** 산·고개 코스는 맑은 하늘, 나머지는 구름 낀 하늘 */
/* 「낮음」 그래픽: 숲 나무·숲 아래 덤불을 절반만 심음(길가 가로수·현장 사진로 놓은 것은 그대로) — main.js 가 세계를 짓기 전에 정함 */
let LOW_DETAIL = false; export const setLowDetail = (v) => { LOW_DETAIL = !!v; };
export const skyFor = (course) => (['alps', 'stelvio', 'ventoux', 'seorak', 'mountain'].includes(course.theme) ? 'clear' : 'cloudy');

// 테마: 지형 모양과 색, 나무·건물 수
const BROADLEAF = { coast: 0.6, hills: 0.35, seoulHill: 0.6, seoulFlat: 0.9, paris: 1, nyc: 0.85, jeju: 0.8, lake: 0.55 }; // 활엽수 비율 (나머지는 침엽수)
const THEMES = {
  coast: { sky: 0x9fd4f5, fog: 0xbfe2f7, fogFar: 1800, trees: 900, treeTint: [0x3f8f3a, 0x5aa646, 0x2f7a34], amp: 18, grass: 0x77b255 },
  hills: { sky: 0xa9cfe8, fog: 0xc8dde8, fogFar: 1400, trees: 2600, treeTint: [0x2e6b2f, 0x3d7d33, 0x24572a], amp: 32, grass: 0x5f9e45 },
  mountain: { sky: 0x8fbde6, fog: 0xc4d6e6, fogFar: 2600, trees: 1300, treeTint: [0x2a5a33, 0x335f2c, 0x1f4a2a], amp: 70, grass: 0x6c9a4a, rock: 230, snow: 300, treeLine: 240 },
  alps: { sky: 0x8cbfe8, fog: 0xc6d8e8, fogFar: 4500, trees: 2200, treeTint: [0x2a5a33, 0x335f2c, 0x1f4a2a], amp: 150, rise: 0.42, grass: 0x6c9a4a, rock: 2050, snow: 2450, treeLine: 1950 },
  stelvio: { sky: 0x86bbea, fog: 0xc9dbea, fogFar: 5000, trees: 1800, treeTint: [0x26502e, 0x2f5a2a], amp: 170, rise: 0.5, grass: 0x6f9550, rock: 2250, snow: 2600, treeLine: 2150 },
  ventoux: { sky: 0x93c4ec, fog: 0xd2dfe9, fogFar: 4500, trees: 2400, treeTint: [0x2f5d2c, 0x3b6a31, 0x4a7a3a], amp: 90, rise: 0.3, grass: 0x6a8f45, rock: 1450, rockColor: 0xe4dfd2, treeLine: 1450 },
  seorak: { sky: 0x9ac6ea, fog: 0xc9dae6, fogFar: 3500, trees: 3000, treeTint: [0x2a5a2e, 0x3a6b31, 0x23502a], amp: 170, rise: 0.55, grass: 0x557f3c, rock: 1000, rockColor: 0xa9a59c, treeLine: 1150, peaks: 0.9 },
  seoulHill: { sky: 0xa6cbe6, fog: 0xc9d6e0, fogFar: 2500, trees: 1600, treeTint: [0x2f6a2f, 0x3f7a33], grass: 0x5a8a3e, city: true, cityBase: 30, bld: { n: 1300, w: [12, 30], h: [10, 45], c: [0xd9d9d6, 0xbfc4c9, 0xe6e1d6, 0xa9b1ba] } },
  seoulFlat: { sky: 0xa6cbe6, fog: 0xc9d6e0, fogFar: 2200, trees: 1400, treeTint: [0x3a7a35, 0x4a8a3c], grass: 0x6a9a48, flat: true, ground: 0x8d9195, bld: { n: 900, w: [40, 60], d: [12, 16], h: [35, 80], c: [0xeeeeee, 0xd8dadc, 0xc9ced3] } },
  paris: { sky: 0xa9cdea, fog: 0xd3dde6, fogFar: 2200, trees: 900, treeTint: [0x4d7f36, 0x5a8c3c], grass: 0x7a9a55, flat: true, ground: 0xbdb6a6, rowTrees: true, bld: { n: 1000, w: [18, 34], d: [14, 28], h: [18, 26], c: [0xe9dfc8, 0xe2d6bc, 0xd8cbb0] } },
  nyc: { sky: 0xa3c8e8, fog: 0xcbd6e0, fogFar: 2600, trees: 2400, treeTint: [0x3c7a35, 0x4d8a3c, 0x2f6a2f], grass: 0x6a9e4a, flat: true, ground: 0x7f858b, bld: { n: 1400, w: [20, 40], h: [30, 170], c: [0x9b6b55, 0xb5a796, 0x7d8a96, 0xc8c2b8, 0x5d6670] } },
  jeju: { sky: 0x96d0f2, fog: 0xbfe0f2, fogFar: 2600, trees: 900, treeTint: [0x3f7f3a, 0x2f6e34], amp: 10, grass: 0x7aa24a, shore: 0x3b3b3b, seaColor: 0x1fa3b8, bld: { n: 260, w: [8, 14], h: [4, 8], c: [0xf2f2ee, 0xe8b25a, 0x6b8fb3] } },
  lake: { sky: 0xa2cbe8, fog: 0xc6d9e6, fogFar: 2600, trees: 2600, treeTint: [0x2f6a2f, 0x3d7a33], amp: 60, rise: 0.25, grass: 0x5e9343, seaColor: 0x3f7f9f, bld: { n: 160, w: [8, 14], h: [5, 9], c: [0xf0f0ea, 0xd8c9a8] } },
};

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const noise = (x, z) =>
  Math.sin(x * 0.004 + Math.cos(z * 0.003)) * 0.5 + Math.sin(z * 0.006 + x * 0.002) * 0.3 +
  Math.sin((x + z) * 0.011) * 0.2 + Math.sin(x * 0.023 - z * 0.019) * 0.1;
// 길가 세밀 굴곡용 값 노이즈 (위치만으로 정해지는 결정적 값)
const hash2 = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.03 + 17, z * 2.03 - 9) * 0.27 + vnoise(x * 4.1 - 3, z * 4.1 + 21) * 0.13 + vnoise(x * 8.3 + 7, z * 8.3 + 5) * 0.05;
const ridged = (x, z) => { const n = 1 - Math.abs(vnoise(x, z)), m = 1 - Math.abs(vnoise(x * 2.1 + 5, z * 2.1 - 7)); return n * n * 0.7 + m * m * 0.3; };
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 위도·경도 → 미터(동쪽 +x, 북쪽 -z) */
function projector(lon0, lat0) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), kz = 110540;
  return { fwd: (lon, lat) => [(lon - lon0) * kx, -(lat - lat0) * kz], inv: (x, z) => [lon0 + x / kx, lat0 - z / kz] };
}
/** 갔다가 되돌아오는 짧은 가지(길찾기 결과의 잡음) 지우기. 헤어핀처럼 긴 꺾임은 남김 */
function cleanPts(p, loop) {
  let a = p.filter((q, i) => i === 0 || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 1);
  for (let pass = 0; pass < 6; pass++) {
    const out = [a[0]];
    for (let i = 1; i < a.length - 1; i++) {
      const v1 = [a[i][0] - out[out.length - 1][0], a[i][1] - out[out.length - 1][1]], v2 = [a[i + 1][0] - a[i][0], a[i + 1][1] - a[i][1]];
      const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2), cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2 || 1);
      if (cos < -0.85 && Math.min(l1, l2) < 60) continue;
      out.push(a[i]);
    }
    out.push(a[a.length - 1]);
    if (out.length === a.length) break; a = out;
  }
  if (loop && Math.hypot(a[0][0] - a[a.length - 1][0], a[0][1] - a[a.length - 1][1]) < 30) a.pop();
  return a;
}

/** 닫힌 길을 5 m 간격으로 다시 찍고 앞뒤 ±20 m 평균을 두 번 → 40 m보다 짧은 지그재그만 사라지고 큰 굽이는 남음 */
function smoothLoop(pts, sharp = null) { /* sharp(x, z): 실제 교차로 모퉁이라 약하게(±5 m 한 번씩)만 펼 자리 */
  const out = [], n = pts.length; let carry = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = carry; t < L; t += 5) out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]);
    carry = (carry - L) % 5; if (carry < 0) carry += 5;
  }
  let cur = out;
  for (let pass = 0; pass < 2; pass++) {
    const m = cur.length, nx = new Array(m);
    for (let i = 0; i < m; i++) { let sx = 0, sz = 0; const w = sharp && sharp(cur[i][0], cur[i][1]) ? 1 : 4; for (let k = -w; k <= w; k++) { const q = cur[(i + k + m) % m]; sx += q[0]; sz += q[1]; } nx[i] = [sx / (2 * w + 1), sz / (2 * w + 1)]; }
    cur = nx;
  }
  return cur.filter((q, i) => i % 2 === 0 || (sharp && sharp(q[0], q[1]))); // 10 m 간격이면 곡선 만들기에 충분
}

export class Path {
  constructor(course) {
    this.step = 2;
    let pts;
    if (course.pts) {
      const pr = projector(course.pts[0][0], course.pts[0][1]);
      this.proj = pr;
      let flat = cleanPts(course.pts.map(([lo, la]) => pr.fwd(lo, la)), course.kind === 'loop');
      if (course.kind === 'loop') flat = smoothLoop(flat, course.sharpBox && ((B) => { const [x0, z1] = pr.fwd(B[0], B[1]), [x1, z0] = pr.fwd(B[2], B[3]); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; })(course.sharpBox)); // 도심·공원·해안 순환: 길찾기 자료의 잔물결(5~10 m 지그재그) 펴기 — 센트럴파크 초입 「폭탄 맞은 길」 제보
      // 길이 재기 표본 수(arcLengthDivisions)를 점 수의 10배로 (재발 방지, 2026-11-26 전체 코스 점검):
      // 기본값 200으로는 점 2,000개짜리 헤어핀 길(스텔비오)의 길이를 14% 짧게 재서, 세상 전체가 14% 늘어나고
      // 높이표가 앞으로 밀려 길이 실제 땅보다 최대 130 m 떠 있었음
      const DIV = Math.max(200, flat.length * 10);
      let curve = new THREE.CatmullRomCurve3(flat.map(([x, z]) => new THREE.Vector3(x, 0, z)), course.kind === 'loop', 'centripetal', 0.5);
      curve.arcLengthDivisions = DIV;
      const k = course.len / curve.getLength();
      curve = new THREE.CatmullRomCurve3(flat.map(([x, z]) => new THREE.Vector3(x * k, 0, z * k)), course.kind === 'loop', 'centripetal', 0.5);
      curve.arcLengthDivisions = DIV;
      this.scale = k;
      this.fwd = course.len;
      this.outback = course.kind === 'outback';
      this.n = Math.round(this.fwd / this.step);
      pts = curve.getSpacedPoints(this.n);
      this.elevF = course.elevFwd;
    } else {
      const pts2 = course.shape.map(([x, z]) => new THREE.Vector3(x, 0, z));
      let curve = new THREE.CatmullRomCurve3(pts2, true, 'centripetal');
      curve.arcLengthDivisions = Math.max(200, pts2.length * 10);
      const k = course.length / curve.getLength();
      curve = new THREE.CatmullRomCurve3(pts2.map((p) => p.multiplyScalar(k)), true, 'centripetal');
      curve.arcLengthDivisions = Math.max(200, pts2.length * 10);
      this.fwd = course.length; this.outback = false; this.scale = 1;
      this.n = Math.round(this.fwd / this.step);
      pts = curve.getSpacedPoints(this.n);
      this.elevF = course.elev;
    }
    this.length = this.outback ? this.fwd * 2 : this.fwd;
    const n = this.n;
    if (course.smoothLine) for (let r = 0; r < 3; r++) { const q = pts.map((p) => [p.x, p.z]), W = course.smoothLine; for (let i = 1; i < n; i++) { const w = Math.min(W, i, n - i); let a = 0, b = 0, c = 0; for (let j = -w; j <= w; j++) { const g = w + 1 - Math.abs(j); a += q[i + j][0] * g; b += q[i + j][1] * g; c += g; } pts[i].x = a / c; pts[i].z = b / c; } } /* 지도 선의 꺾인 점(한 걸음에 10~20°)을 앞뒤 몇 m 로 고르게 — 중앙선이 꺾여 보였음(남산 1.15 km, 2026-12-24) */
    this.x = new Float32Array(n + 1); this.y = new Float32Array(n + 1); this.z = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { this.x[i] = pts[i].x; this.z[i] = pts[i].z; this.y[i] = this.elevF(i / n); }
    this.cell = 100; this.grid = new Map();
    for (let i = 0; i < n; i += 5) {
      const key = Math.floor(this.x[i] / this.cell) * 100003 + Math.floor(this.z[i] / this.cell);
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(i);
    }
    this.coarse = []; for (let i = 0; i < n; i += 40) this.coarse.push(i);
    // 같은 길을 오가는 순환 코스(샹젤리제 등): 나란히 겹치는 구간의 높이를 하나로 맞춤 — 높이 자료가 달라 길이 두 겹으로 겹쳐 라이더가 묻혔음
    // ※ 방향이 나란한 곳만 (다리·고가처럼 엇갈려 지나는 곳은 그대로). 맞춘 뒤 아래에서 턱을 없앰
    const dirAt = (i) => { const a = Math.max(0, i - 2), b = Math.min(n, i + 2), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
    const full = new Map(); for (let i = 0; i <= n; i++) { const k = Math.floor(this.x[i] / 10) + ',' + Math.floor(this.z[i] / 10); if (!full.has(k)) full.set(k, []); full.get(k).push(i); }
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i <= n; i++) {
      const cx = Math.floor(this.x[i] / 10), cz = Math.floor(this.z[i] / 10), di = dirAt(i);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of full.get(cx + dx + ',' + (cz + dz)) || []) {
        if (Math.abs(i - j) < 60 || Math.hypot(this.x[i] - this.x[j], this.z[i] - this.z[j]) > 9) continue;
        const dj = dirAt(j); if (Math.abs(di[0] * dj[0] + di[1] * dj[1]) < 0.85) continue; // 엇갈려 지나는 길은 건드리지 않음
        const m = (this.y[i] + this.y[j]) / 2; this.y[i] = this.y[j] = m;
      }
    }
    // 턱 없애기 (재발 방지 규칙, 2026-11-26 「평지에서 멈춤」 제보):
    // 1) 순환 코스는 끝과 시작 높이를 이어 붙임  2) 살짝 매끈하게  3) 2 m마다 높이 차를 경사 15.5% 이하로 제한
    if (course.kind === 'loop' || !course.pts) { const gap = this.y[n] - this.y[0]; for (let i = 0; i <= n; i++) this.y[i] -= gap * (i / n); }
    { const src = this.y.slice(), W = 4; for (let i = 0; i <= n; i++) { let s2 = 0, c2 = 0; for (let k = -W; k <= W; k++) { const j = i + k; if (j >= 0 && j <= n) { s2 += src[j]; c2++; } } this.y[i] = s2 / c2; } }
    const maxStep = (course.kind === 'loop' ? 0.10 : 0.155) * this.step; // 순환(도심·공원·해안) 코스는 10%, 고개 코스는 15.5%
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i <= n; i++) this.y[i] = Math.min(this.y[i - 1] + maxStep, Math.max(this.y[i - 1] - maxStep, this.y[i]));
      for (let i = n - 1; i >= 0; i--) this.y[i] = Math.min(this.y[i + 1] + maxStep, Math.max(this.y[i + 1] - maxStep, this.y[i]));
    }
    /* 길 높이 바로잡기(course.elevFix: [[정방향 m, 높이 m]…] — 2026-12-24 강릉): 고도 자료에 나무·건물 높이가 섞여, 평평한 호숫가 길이 수면보다 0.4 m 낮거나 6 m 높게 나와 물가·돌·가로등이 다 떠 보였음 → 실제(수면보다 1~2 m 위, 해변 쪽만 조금 높음)대로 매끈하게 이음 */
    if (course.elevFix) { const E = course.elevFix, T = n * this.step, K = E.length; for (let i = 0; i <= n; i++) { const d0 = i * this.step, d = Math.min(T, Math.max(0, course.dir === 'rev' ? T - d0 : d0)); let k = 0; while (k < K && E[k][0] <= d) k++; const A = E[(k + K - 1) % K], B = E[k % K], da = k ? A[0] : A[0] - T, db = k < K ? B[0] : B[0] + T, t = Math.min(1, Math.max(0, (d - da) / (db - da || 1))); this.y[i] = A[1] + (B[1] - A[1]) * t * t * (3 - 2 * t); } }
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i <= n; i++) { minX = Math.min(minX, this.x[i]); maxX = Math.max(maxX, this.x[i]); minZ = Math.min(minZ, this.z[i]); maxZ = Math.max(maxZ, this.z[i]); }
    this.box = { minX, maxX, minZ, maxZ };
    // 순환 코스 속 같은 길로 되돌아 나오는 끝(분원리 등): 자료의 거리 근처 ±100 m에서 앞뒤 점이 가장 겹치는 곳을 실제 끝으로 잡음
    if (course.turns) this.turns = course.turns.map((T0) => {
      const N = n + 1, idx = (i) => ((i % N) + N) % N, i0 = Math.round(T0 / this.step), K = Math.round(10 / this.step); let bi = i0, bs = Infinity;
      for (let i = i0 - Math.round(100 / this.step); i <= i0 + Math.round(100 / this.step); i++) {
        let sc = 0; for (let k = 1; k <= 3; k++) { const a = idx(i - k * K), b = idx(i + k * K); sc += Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]); }
        if (sc < bs) { bs = sc; bi = i; }
      }
      return idx(bi) * this.step;
    });
  }
  wrap(d) { return ((d % this.length) + this.length) % this.length; }
  /** 거리 d(m) 위치의 점. 왕복 코스는 정상 뒤로 같은 길을 되돌아옴 */
  at(d, out = new THREE.Vector3()) {
    /* 2026-11-29: 왕복(고개) 코스에서 출발점 뒤(d<0)를 물으면 예전엔 끝에서 되감겨 「출발점 앞」이 나왔다 → 뒤따라오는 카메라가 라이더 앞에 서서 라이더가 안 보였음(남산 등).
       이제는 출발 방향을 뒤로 곧게 늘린 점을 준다. 규칙: 출발점 뒤·도착점 너머를 묻는 곳이 생기면 순환 코스와 왕복 코스 둘 다 시험한다(tools/bike/chase.test.js). */
    if (this.outback && d < 0) { const a = this.at(0), b = this.at(Math.min(5, this.fwd)), k = d / Math.max(1e-6, Math.hypot(b.x - a.x, b.z - a.z)); return out.set(a.x + (b.x - a.x) * k, a.y, a.z + (b.z - a.z) * k); }
    let u = this.wrap(d);
    if (this.outback && u > this.fwd) u = 2 * this.fwd - u;
    const f = Math.min(u / this.step, this.n), i = Math.min(Math.floor(f), this.n - 1), t = f - i, j = i + 1;
    return out.set(this.x[i] + (this.x[j] - this.x[i]) * t, this.y[i] + (this.y[j] - this.y[i]) * t, this.z[i] + (this.z[j] - this.z[i]) * t);
  }
  grade(d) { const a = this.at(d - 10), b = this.at(d + 10); return ((b.y - a.y) / 20) * 100; }
  nearest(x, z) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = Infinity, bi = -1;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = this.grid.get((cx + dx) * 100003 + cz + dz); if (!arr) continue;
      for (const i of arr) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    }
    if (bi < 0 || best > this.cell * this.cell) {
      for (const i of this.coarse) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    }
    /* 다듬기(2026-12-04): 위 칸에는 표본을 5개마다(10 m) 하나씩만 넣어 둬서 거리가 최대 5 m, 높이가 오르막에서 0.5 m 까지 틀렸음 — 갓길·옹벽·길 위 흙 문제의 숨은 뿌리.
       찾은 표본 앞뒤 6칸의 「선분」까지의 거리로 다시 재고, 그 자리 길 높이(y)도 사이값으로 돌려줌 */
    let fy = this.y[bi], fi = bi;
    for (let j = Math.max(0, bi - 6); j < Math.min(this.n, bi + 6); j++) {
      const ax = this.x[j], az = this.z[j], dx = this.x[j + 1] - ax, dz = this.z[j + 1] - az, L = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L)), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d <= best) { best = d; fi = t < 0.5 ? j : j + 1; fy = this.y[j] + (this.y[j + 1] - this.y[j]) * t; }
    }
    /* 순환 코스의 이음매(끝→출발): 한쪽 끝만 보면 몇 m 를 틀려 도착 아치 앞 길 위에 갈대가 났음(2026-12-24) → 반대쪽 끝 선분도 잼 */
    if (!this.outback && (bi < 7 || bi > this.n - 7) && Math.hypot(this.x[0] - this.x[this.n], this.z[0] - this.z[this.n]) < this.step * 2) for (let q = 0; q < 7; q++) {
      const j = bi < 7 ? this.n - 1 - q : q; if (j < 0 || j >= this.n) continue;
      const ax = this.x[j], az = this.z[j], dx = this.x[j + 1] - ax, dz = this.z[j + 1] - az, L = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L)), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d < best) { best = d; fi = t < 0.5 ? j : j + 1; fy = this.y[j] + (this.y[j + 1] - this.y[j]) * t; }
    }
    return { dist: this.extra ? Math.max(0, Math.sqrt(best) - this.extra[fi]) : Math.sqrt(best), i: fi, y: fy }; /* extra: 구간별로 넓은 길(course.widths)은 넓은 만큼 빼서 「길 가장자리 기준」 거리가 같게 */
  }
  /** 주변 길 높이를 거리 가중으로 섞은 값 — 헤어핀처럼 높이가 다른 길이 가까이 있을 때 지형이 계단처럼 끊기지 않게 함 */
  smoothY(x, z, near) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let sw = 0, sy = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = this.grid.get((cx + dx) * 100003 + cz + dz); if (!arr) continue;
      for (const i of arr) { const d = Math.hypot(this.x[i] - x, this.z[i] - z), w = Math.exp(-(d - near.dist) / 30); sw += w; sy += w * this.y[i]; }
    }
    if (sw > 0) return sy / sw;
    const C = this.coarse; for (let q = 0, sk = C.length > 500 ? 4 : 1; q < C.length; q += sk) { const i = C[q], dx = this.x[i] - x, dz = this.z[i] - z, w = Math.exp(-(Math.sqrt(dx * dx + dz * dz) - near.dist) / 150); sw += w; sy += w * this.y[i]; } // 먼 곳도 매끈하게
    return sy / sw;
  }
  inside(x, z) {
    let c = false; const idx = this.coarse;
    for (let a = 0, b = idx.length - 1; a < idx.length; b = a++) {
      const xi = this.x[idx[a]], zi = this.z[idx[a]], xj = this.x[idx[b]], zj = this.z[idx[b]];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  }
  /** 위도·경도 → 이 코스 좌표 */
  ll(lon, lat) { const [x, z] = this.proj.fwd(lon, lat); return [x * this.scale, z * this.scale]; }
  /** 세계 좌표(m) → [경도, 위도] */
  lonlat(x, z) { return this.proj.inv(x / this.scale, z / this.scale); }
}

export function buildWorld(scene, course, renderer, sky, terr, hires, osmB) {
  const SUN_DIR = sky?.sun || DEFAULT_SUN;
  const thName = course.theme, th = THEMES[thName];
  const path = new Path(course);
  /* 코스 자료의 구간(ranges)은 늘 정방향 거리로 적음 → 반대 방향(dir rev)이면 뒤집어 씀 (2026-12-21: 강릉 시계 방향에서 보도·벚나무 구간이 엉뚱한 자리에 깔렸음) */
  const fwdR = (R) => course.dir !== 'rev' ? R : R.map(([a, b, ...r]) => [path.n * path.step - b, path.n * path.step - a, ...r]);
  /* 물 위 데크(course.piers) 자리 — 갈대·나무·풀이 바닥을 뚫고 올라오지 않게 비움. 처음 쓸 때 한 번 계산 */
  let pierBoxes = null; const onPier = (x, z, r = 0.3) => { if (!(course.piers || course.viewDecks) || !lakes.length) return false;
    if (!pierBoxes) pierBoxes = [...(course.piers || []), ...(course.viewDecks || []).map((V) => { const R = V.kind === 'oct' ? 3.6 : 2.6; return { d: V.d, w: R * 2, out: R * 1.6, lo: R * 1.2 }; })].map((V) => { const [[a]] = fwdR([[V.d, V.d]]), i = Math.min(n, Math.round(a / path.step)), i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      for (let q = 3; q < 40; q += 0.25) for (const s2 of [1, -1]) if (lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q)) return [path.x[i], path.z[i], sx * s2, sz * s2, q + (V.out || 7), (V.w || 12) / 2, V.lo ? q - V.lo : 0]; return null; }).filter(Boolean);
    return pierBoxes.some(([px, pz, ox, oz, D, hw, lo]) => { const dx = x - px, dz = z - pz, o = dx * ox + dz * oz, u = dx * oz - dz * ox; return o > lo && o < D + r && Math.abs(u) < hw + r; }); };
  /* 옆 찻길이 자전거길보다 높은 둑 위에 있는 구간(course.roadLift: { h m, taper m, ranges 정방향 }) — 앞뒤 taper m 에서 서서히 오르내림 */
  const roadLiftAt = (i) => { const RL = course.roadLift; if (!RL) return 0; const d = i * path.step, tp = RL.taper || 30; let k = 0; for (const [a, b] of fwdR(RL.ranges)) k = Math.max(k, Math.min(1, Math.max(0, Math.min((d - a) / tp + 1, (b - d) / tp + 1)))); return RL.h * k * k * (3 - 2 * k); };
  /* 호수 쪽 보도(course.walk side:'lake')가 있는 자리의 보도 폭 — 바윗돌·난간·갈대가 보도 위에 겹치지 않게 그만큼 바깥으로(2026-12-24) */
  const lakeWalks = [].concat(course.walk || []).filter((w) => w.side === 'lake').map((w) => [fwdR(w.ranges), w.w || 2.5]);
  const landWalks = [].concat(course.walk || []).filter((w) => w.side === 'land').map((w) => [fwdR(w.ranges), w.w || 2.5]), landWalkW = (i) => { const d = i * path.step; for (const [R, w] of landWalks) if (R.some(([a, b]) => d >= a && d <= b)) return w; return 0; }, lakeWalkW = (i) => { const d = i * path.step; for (const [R, w] of lakeWalks) if (R.some(([a, b]) => d >= a && d <= b)) return w; return 0; };
  /* 구간별 길 폭(course.widths: [[정방향 끝 m, 반폭 m]…], 2026-12-21 강릉 — 자전거길 3 m, 해변·북쪽은 찻길 8 m — 현장 자료): 기본 반폭(roadHalf)보다 넓은 만큼을 path.extra 에.
     path.nearest 는 거리에서 extra 를 빼서 돌려주므로 「길에서 몇 m」 판단(나무·갈대·갓길·지형)이 그 구간 폭을 저절로 따름. 길 면·치마는 extra 만큼 넓게 그림 */
  if (course.widths) { const base = course.roadHalf || 4, L = path.n * path.step, rev = course.dir === 'rev'; path.extra = new Float32Array(path.n + 1);
    for (let i = 0; i <= path.n; i++) { const d0 = i * path.step, d = rev ? L - d0 : d0, w = (course.widths.find(([e]) => d < e) || course.widths[course.widths.length - 1])[1]; path.extra[i] = Math.max(course.narrow ? -0.6 : 0, w - base); }
    for (let k = 0; k < 3; k++) { const e = path.extra.slice(); const W = Math.round(12 / path.step); for (let i = 0; i <= path.n; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - W); j <= Math.min(path.n, i + W); j++) { a += e[j]; c++; } path.extra[i] = a / c; } } /* 폭이 바뀌는 자리는 약 25 m 에 걸쳐 서서히 */
  }
  const group = new THREE.Group();
  // 하늘: 실제 하늘 사진(HDRI) — 배경과 반사광에 같이 씀
  const envTex = null;
  scene.background = sky?.bg || new THREE.Color(th.fog);
  scene.environment = sky?.env || null; scene.environmentIntensity = 0.9; scene.backgroundIntensity = 1.0;
  scene.fog = new THREE.Fog(sky?.fog ?? th.fog, 700, th.fogFar * 1.8); // 먼 산이 지평선 색으로 흐려지는 대기 원근감
  const sea = course.sea || (thName === 'coast' ? null : null);
  /* 경도·위도 다각형 안인지 (모래사장·솔숲 — 2026-12-20 강릉 「해변 솔숲·모래사장」) */
  const llIn = (P, lo, la) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > la) !== (yj > la) && lo < ((xj - xi) * (la - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const sandIn = course.sandPolys ? (lo, la) => course.sandPolys.some((P) => llIn(P, lo, la)) : null;
  const parkInside = !!course.parkInside;

  // 지형 높이
  const b = path.box;
  const W0 = b.maxX - b.minX, D0 = b.maxZ - b.minZ;
  const margin = Math.max(700, Math.min(2500, Math.max(W0, D0) * 0.35));
  const W = W0 + margin * 2, D = D0 + margin * 2;
  const SEGMAX = terr ? 470 : 340; // 실제 지형은 더 촘촘히 (큰 코스에서 산비탈이 넓은 평면으로 보이지 않게)
  const segX = Math.min(SEGMAX, Math.max(60, Math.round(W / 13))), segZ = Math.min(SEGMAX, Math.max(60, Math.round(D / 13)));
  const cell = Math.max(W / segX, D / segZ);
  // 실제 지형은 길가만 살짝 깎아 맞춤 (넓게 깎으면 헤어핀 위 비탈이 계단처럼 보임)
  const blend0 = terr ? Math.max(18, cell * 1.6) : Math.max(24, cell * 1.9), blend1 = blend0 + (terr ? 40 : 90), blend0W = blend0, blend1W = blend1;
  /* 길가 좌우 비탈(무무 님 2026-12-02: 「좌우로 경사져 있는데 평지로 구현」): 원인은 길 양옆 18 m 이상을 길 높이로 깎아 선반을 만든 것(거친 지형 그물 칸이 13 m 라 넓게 깎았음).
     course.bank 가 켜진 코스는 길 가장자리 + shelf(기본 2.5 m)부터 실제 지형으로 돌아가게 함 — 가까운 세밀 지형 조각과 길가 물건에 적용. 먼 거친 지형은 내려가는 쪽만 낮춤(올라가는 쪽을 올리면 칸이 커서 길이 묻힘) */
  GROUND_U.bare.value = terr && course.real && course.country === 'KR' && course.street?.forest ? 1 : 0; GROUND_U.bank.value = course.bankGrass ? 1 : 0; GROUND_U.test.value = window.__grayTest ? +window.__grayTest : 0; /* 숲 구간이 있는 국내 코스만 */
  const bankOn = !!(terr && course.bank), blend0N = (course.roadHalf || 4) + (course.shelf ?? 4.5), blend1N = blend0N + 18; /* 갓길 4.5 m: 울타리·가로등·불빛이 평지에 서게(2.5 m 일 땐 난간 밑이 떴음 — 무무 님 2026-12-02) */
  /* 길 옆 포장 광장(주차장·정류장)은 땅을 평평하게: 그 구간·그 쪽은 광장 폭 + 7 m 까지 길 높이 (정류장이 비탈 위에 떠 있었음) */
  const lots = (course.streetExtras?.lot || []).map(([d0, d1, key, wd]) => [d0 - 12, d1 + 12, key === 'R' ? -1 : 1, (course.roadHalf || 4) + wd + 7]);
  for (const [key, sg] of [['L', 1], ['R', -1]]) { let from = 0; for (const [end, st] of (Array.isArray(course.street?.[key]) ? course.street[key] : [])) { const w = [0, 2.6, 3.6, 0, 5.5][st] || 0; if (w > 3) lots.push([from - 6, Math.min(end, 1e7) + 6, sg, (course.roadHalf || 4) + w + 3]); from = end; } } /* 넓은 인도(3.6 m)·데크(5.5 m) 밑도 평평하게 — 바깥 가장자리가 비탈 위에 떠 있었음(전수 점검) */
  for (const [fr, w] of course.flatSide || []) for (const [a, b] of fwdR(fr)) for (const sg of [1, -1]) lots.push([a, b, sg, (course.roadHalf || 4) + w]); /* 상가 거리: 보도와 건물 사이 땅을 길 높이로 고름 — 지형 잔굴곡이 보도 위로 톱니처럼 솟았음(2026-12-24 강릉 해변) */
  const lotFlat = (near, x, z) => { if (!lots.length) return 0; const d = near.i * path.step; for (const [a, b, sg, w] of lots) if (d >= a && d <= b) { const i0 = Math.max(0, near.i - 1), i1 = Math.min(path.n, near.i + 1); if (((x - path.x[near.i]) * (path.z[i1] - path.z[i0]) - (z - path.z[near.i]) * (path.x[i1] - path.x[i0])) * sg > 0) return w; } return 0; };
  const bankK = (i) => { const d = i * path.step; let k = 1; for (const [a, b] of course.bankOff || []) k = Math.min(k, d < a ? Math.min(1, (a - d) / 30) : d > b ? Math.min(1, (d - b) / 30) : 0); return k; }; /* bankOff: [[시작, 끝]] — 주차장·광장처럼 길 옆이 실제로 평평한 구간(앞뒤 30 m 에 걸쳐 이어 줌) */
  const narrowAt = (x, z, w, near) => { const k = bankK(near.i); return k <= 0 ? w : w + (heightAt(x, z, blend0N, blend1N, near) - w) * k; };

  // 실제 지형: 길 높이 자료와 지형 자료의 차이를 길 따라 부드럽게 맞춤 (두 자료의 오차로 길가에 턱이 생기지 않게)
  let demOff = null;
  if (terr) {
    const raw = new Float32Array(path.n + 1); for (let i = 0; i <= path.n; i++) { const [lo, la] = path.lonlat(path.x[i], path.z[i]); raw[i] = path.y[i] - demAt(terr, lo, la); }
    demOff = new Float32Array(path.n + 1); const Wn = 150; /* trueDem: 길 높이를 해발 실제 값으로 따로 정한 코스 — 지형 자료를 길에 맞춰 올리고 내리지 않음(한강: 고가 높이가 섞인 자료라 땅이 통째로 꺼졌음) */ let acc = 0, cnt = 0;
    for (let i = -Wn; i <= path.n + Wn; i++) { const a = i + Wn, b2 = i - Wn - 1; if (a >= 0 && a <= path.n) { acc += raw[a]; cnt++; } if (b2 >= 0 && b2 <= path.n) { acc -= raw[b2]; cnt--; } if (i >= 0 && i <= path.n) demOff[i] = course.trueDem ? 0 : acc / Math.max(1, cnt); }
  }
  // 호수 물 (2026-11-27 의암호·보문호): 위성사진만으로는 호수가 땅처럼 보였음 → OSM 물 모양(course.lakes: { level(지형 자료 기준 m), rings: [[[경도,위도]...]] })으로
  // 물 아래 땅은 수면 1.2 m 아래로 내리고, 수면은 판으로 덮음. 넓은 바다판(sea)과 달리 모양대로만 덮어 댐 아래 낮은 땅이 잠기지 않음
  const lakes = (terr && course.lakes ? course.lakes : []).map((lk) => {
    const toXZ = (r) => r.map(([lo, la]) => { const [x, z] = path.proj.fwd(lo, la); return [x * path.scale, z * path.scale]; });
    /* 물가 당기기(course.shorePull: { to m, taper m, ranges 정방향 }): 지도(OSM) 물 모양이 실제보다 길에서 먼 구간 — 물가 점을 길 중심선에서 to m 자리로 옮김(앞뒤 taper m 에서 서서히). 바다는 그대로 */
    const pull = (R) => { const SP = course.shorePull; if (!SP || lk.sea) return R; const T = path.n * path.step, out = [];
      for (let k = 0; k < R.length; k++) { const A = R[k], Bq = R[(k + 1) % R.length], m = Math.max(1, Math.ceil(Math.hypot(Bq[0] - A[0], Bq[1] - A[1]) / 3));
        for (let j = 0; j < m; j++) { let x = A[0] + (Bq[0] - A[0]) * j / m, z = A[1] + (Bq[1] - A[1]) * j / m; const nr = path.nearest(x, z); let w = 0;
          if (nr.dist < (SP.max || 30) && nr.dist > SP.to) { const d0 = nr.i * path.step, d = course.dir === 'rev' ? T - d0 : d0, tp = SP.taper || 15; for (const [a, b] of SP.ranges) w = Math.max(w, Math.min(1, Math.max(0, Math.min((d - a) / tp + 1, (b - d) / tp + 1)))); }
          if (w > 0) { w = w * w * (3 - 2 * w); /* 가장 가까운 「선분 위의 점」에서 당김(표본점에서 당기니 점이 뭉쳐 수면에 구멍이 났음 — 2026-12-24) */
            let bd = 1e9, px = 0, pz = 0; for (let q = Math.max(0, nr.i - 4); q < Math.min(path.n, nr.i + 4); q++) { const dx = path.x[q + 1] - path.x[q], dz = path.z[q + 1] - path.z[q], t = Math.max(0, Math.min(1, ((x - path.x[q]) * dx + (z - path.z[q]) * dz) / (dx * dx + dz * dz || 1))), cx = path.x[q] + dx * t, cz = path.z[q] + dz * t, dd = Math.hypot(x - cx, z - cz); if (dd < bd) { bd = dd; px = cx; pz = cz; } }
            const f = 1 - w * Math.max(0, bd - SP.to) / (bd || 1); x = px + (x - px) * f; z = pz + (z - pz) * f; } else if (j) continue; /* 안 옮기는 변은 점을 늘리지 않음 */
          const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.4) out.push([x, z]); } }
      return out; };
    const rings = lk.rings.map(toXZ).map(pull), holes = (lk.holes || []).map(toXZ); // holes: 호수 안 섬
    const all = rings.flat(), bx = { x0: Math.min(...all.map((p) => p[0])), x1: Math.max(...all.map((p) => p[0])), z0: Math.min(...all.map((p) => p[1])), z1: Math.max(...all.map((p) => p[1])) };
    const cxz = [(bx.x0 + bx.x1) / 2, (bx.z0 + bx.z1) / 2], nr = path.nearest(cxz[0], cxz[1]);
    /* 수면 높이 자동(level: null, 2026-12-14 강릉): 물가 꼭짓점의 지형 높이 중 아래쪽 20 % 값 — 수면은 경사 없이 한 높이(무무 님 12-08: 「수면은 경사 없이 평평해야」) */
    let lv = lk.level; if (lv == null) { const hs = lk.rings.flat().map(([lo, la]) => demAt(terr, lo, la)).sort((p, q) => p - q); lv = hs[Math.floor(hs.length * 0.2)] ?? 0; }
    return { rings, holes, bx, sea: !!lk.sea, name: lk.name || '', C: lk.C || 8, level: course.lakeAbs != null && !lk.sea ? course.lakeAbs : lk.sea ? lv : lv + (demOff ? demOff[nr.i] * Math.exp(-nr.dist / 1500) : 0) };
  });
  // 빠른 판정: 호수마다 8 m 칸 지도를 한 번 그려 둠 (풀·나무를 심을 때 매번 다각형 수천 점을 도는 대신) — 줄마다 변과 만나는 점을 찾아 짝수-홀수 규칙으로 칠함(섬은 자동으로 빠짐)
  for (const L of lakes) {
    const C = L.C, nx = Math.ceil((L.bx.x1 - L.bx.x0) / C) + 1, nz = Math.ceil((L.bx.z1 - L.bx.z0) / C) + 1, m = new Uint8Array(nx * nz), xs = [];
    for (let k = 0; k < nz; k++) { const zc = L.bx.z0 + (k + 0.5) * C; xs.length = 0;
      for (const r of [...L.rings, ...L.holes]) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > zc) !== (zj > zc)) xs.push(xi + ((xj - xi) * (zc - zi)) / (zj - zi)); }
      xs.sort((p, q) => p - q);
      for (let t = 0; t + 1 < xs.length; t += 2) { const a = Math.max(0, Math.ceil((xs[t] - L.bx.x0) / C - 0.5)), e = Math.min(nx - 1, Math.floor((xs[t + 1] - L.bx.x0) / C - 0.5)); for (let q = a; q <= e; q++) m[k * nx + q] = 1; } }
    /* 물까지 거리(m) 칸 지도 (2026-12-14 강릉): 두 번 훑는 거리 변환(3-4 가중치). 물가 경사·물가 나무 거리에 씀 — 8 방향 점 찍어 보기로는 칸 크기(4~8 m)보다 정밀하지 못했음 */
    const D = new Float32Array(nx * nz); for (let i = 0; i < D.length; i++) D[i] = m[i] ? 0 : 1e6;
    const rel = (i, j, w) => { if (D[j] + w < D[i]) D[i] = D[j] + w; };
    for (let k = 0; k < nz; k++) for (let q = 0; q < nx; q++) { const i = k * nx + q; if (q > 0) rel(i, i - 1, 3); if (k > 0) { rel(i, i - nx, 3); if (q > 0) rel(i, i - nx - 1, 4); if (q < nx - 1) rel(i, i - nx + 1, 4); } }
    for (let k = nz - 1; k >= 0; k--) for (let q = nx - 1; q >= 0; q--) { const i = k * nx + q; if (q < nx - 1) rel(i, i + 1, 3); if (k < nz - 1) { rel(i, i + nx, 3); if (q < nx - 1) rel(i, i + nx + 1, 4); if (q > 0) rel(i, i + nx - 1, 4); } }
    for (let i = 0; i < D.length; i++) D[i] *= C / 3;
    Object.assign(L, { C, nx, nz, m, D });
    /* 매끈한 물가(course.smoothShore — 2026-12-27 한강): 칸 단위(3 m) 물 판정으로 땅을 뚝 떨어뜨리면 물가가 톱니처럼 보임 → 물가 선까지의 정확한 거리(물 안은 −)를 칸마다 적어 사이값으로 읽음 */
    if (course.smoothShore) { const F = new Float32Array(nx * nz).fill(1e6), RR = 9; for (const r of [...L.rings, ...L.holes]) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, az] = r[j], [bx, bz] = r[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; for (let k = Math.max(0, Math.floor((Math.min(az, bz) - RR - L.bx.z0) / C)); k <= Math.min(nz - 1, Math.ceil((Math.max(az, bz) + RR - L.bx.z0) / C)); k++) for (let q = Math.max(0, Math.floor((Math.min(ax, bx) - RR - L.bx.x0) / C)); q <= Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + RR - L.bx.x0) / C)); q++) { const x = L.bx.x0 + (q + 0.5) * C, z = L.bx.z0 + (k + 0.5) * C, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t), o = k * nx + q; if (d < F[o]) F[o] = d; } }
      for (let i = 0; i < F.length; i++) F[i] = m[i] ? -Math.min(F[i], 9) : F[i] > 9 ? Math.max(9, D[i]) : F[i]; L.F = F; }
  }
  /** 가장 가까운 물까지 거리(m, 물 안이면 0)와 그 물 — 칸 지도 밖이면 Infinity */
  const waterDist = (x, z) => { let best = Infinity, BL = null; for (const L of lakes) { const fq = (x - L.bx.x0) / L.C - 0.5, fk = (z - L.bx.z0) / L.C - 0.5, q = Math.floor(fq), k = Math.floor(fk);
      if (q < 0 || k < 0 || q >= L.nx - 1 || k >= L.nz - 1) continue; const tx = fq - q, tz = fk - k, i = k * L.nx + q, D = L.D;
      const v = (D[i] * (1 - tx) + D[i + 1] * tx) * (1 - tz) + (D[i + L.nx] * (1 - tx) + D[i + L.nx + 1] * tx) * tz; if (v < best) { best = v; BL = L; } } return [best, BL]; };
  /** 물가 선까지 거리(m, 물 안은 −) */
  const shoreS = (x, z) => { let best = Infinity, BL = null; for (const L of lakes) { if (!L.F) continue; const fq = (x - L.bx.x0) / L.C - 0.5, fk = (z - L.bx.z0) / L.C - 0.5, q = Math.floor(fq), k = Math.floor(fk); if (q < 0 || k < 0 || q >= L.nx - 1 || k >= L.nz - 1) continue; const tx = fq - q, tz = fk - k, i = k * L.nx + q, F = L.F, v = (F[i] * (1 - tx) + F[i + 1] * tx) * (1 - tz) + (F[i + L.nx] * (1 - tx) + F[i + L.nx + 1] * tx) * tz; if (v < best) { best = v; BL = L; } } return [best, BL]; };
  const lakeAt = (x, z) => { for (const L of lakes) { const q = Math.floor((x - L.bx.x0) / L.C), k = Math.floor((z - L.bx.z0) / L.C); if (q >= 0 && k >= 0 && q < L.nx && k < L.nz && L.m[k * L.nx + q]) return L; } return null; };
  const natural = (x, z, near) => {
    if (terr) { const [lo, la] = path.lonlat(x, z), h = demAt(terr, lo, la) + demOff[near.i] * Math.exp(-near.dist / 1500), L = lakes.length ? lakeAt(x, z) : null; if (L) return Math.min(h, L.level - 1.2);
      /* 물가 경사 (2026-12-14 강릉): 물 바로 밖 땅이 수면보다 훨씬 높으면 지형 칸(약 13 m) 단위로 톱니처럼 꺾인 물가가 보였음 → 물에서 15 m 안은 수면 + 0.15 m 에서 시작하는 완만한 비탈 아래로 */
      if (lakes.length) { const [wd, WL] = waterDist(x, z); if (wd < 15) return Math.min(h, WL.level + 0.15 + wd * 0.22); } return h; }
    const n = noise(x, z), nearY = near.sy;
    if (thName === 'coast') { const inn = path.inside(x, z); return inn ? 8 + n * th.amp + Math.max(0, near.dist - 60) * 0.05 : 4 + n * 6 - Math.max(0, near.dist - 70) * 0.09; }
    if (thName === 'hills') return 45 + n * th.amp;
    if (thName === 'mountain') return 50 + n * th.amp + Math.max(0, near.dist - 60) * 0.32 + Math.abs(Math.sin(x * 0.0021) * Math.cos(z * 0.0017)) * 160;
    if (sea) { // 바다·호수 쪽은 낮게, 반대쪽은 높게
      const along = (x - path.x[near.i]) * sea.dir[0] + (z - path.z[near.i]) * sea.dir[1];
      const land = nearY + n * (th.amp || 10) * 0.5 + Math.max(0, -along - 40) * (th.rise || 0.04);
      return along > 30 ? Math.min(land, sea.level + 2 - (along - 30) * 0.08) : land;
    }
    if (th.city) return Math.max(th.cityBase, nearY - Math.max(0, near.dist - 40) * 0.35) + n * 10;
    if (th.flat) return nearY + n * 1.5;
    // 산악: 길에서 멀어질수록 솟는 산 + 봉우리
    const ridge = Math.abs(Math.sin(x * 0.0019 + 1.3) * Math.cos(z * 0.0016)) * th.amp * 1.4;
    const peaks = th.peaks ? Math.max(0, noise(x * 3.1, z * 2.7)) ** 2 * 400 * th.peaks : 0;
    return nearY + n * th.amp + Math.max(0, near.dist - 60) * th.rise + ridge * smoothstep(80, 600, near.dist) + peaks * smoothstep(150, 700, near.dist);
  };
  const STREET_RH = course.roadHalf || 4;
  const hooks = []; let capL = null; const capR = () => capL || (capL = course.groundCap.flatMap((C) => fwdR(C.ranges).map(([a, b]) => ({ ...C, a, b }))));
  /* 옆 지형 단면(course.banks, bankwall.js) */
  const BK = terr && course.banks ? makeBanks(course.banks, course.dir) : null, BKrev = course.dir === 'rev', BKd = (i) => BKrev ? (path.n - i) * path.step : i * path.step;
  const FR = terr && course.parks ? fieldRings(course.parks, path) : null, FL = FR ? FR.filter((F) => F.kind !== 'pier') : null;
  /* 운동장·놀이터 자리는 땅을 한 높이로(가운데 높이). 바닥 밑 잔굴곡도 없앰 */
  const heightAt = (x, z, b0, b1, nr) => { if (FL) for (const F of FL) { if (x < F.b[0] - 6 || x > F.b[1] + 6 || z < F.b[2] - 6 || z > F.b[3] + 6) continue; if (F.lv === undefined) { let t = 0; for (const [a, b] of F.R) t += heightAt0(a, b) / F.R.length; F.lv = t; } const h = heightAt0(x, z, b0, b1, nr); return inFields([F], x, z, 2.6) ? F.lv : inFields([F], x, z, 5) ? (F.lv + h) / 2 : h; } return heightAt0(x, z, b0, b1, nr); };
  const heightAt0 = (x, z, blend0 = blend0W, blend1 = blend1W, near = path.nearest(x, z)) => {
    const lf = lotFlat(near, x, z); if (lf > blend0) { blend0 = lf; blend1 = Math.max(blend1, lf + 30); }
    near.sy = near.dist < blend0 || (terr && near.dist >= blend1) ? path.y[near.i] : path.smoothY(x, z, near); /* 실제 지형은 섞는 띠 밖에서 이 값을 안 씀(여는 시간 줄임) */
    const roadY = path.y[near.i] - 0.45, farY = near.sy - 0.45;
    const t = smoothstep(blend0, blend1, near.dist);
    const h = roadY + (natural(x, z, near) - roadY) * t + (farY - roadY) * Math.min(1, t * 2) * (1 - t);
    // 실제 지형 재발 방지: 길가 땅이 길보다 급하게 솟지 않게 (도시 지형 자료엔 건물 높이가 섞여 길이 묻혔음)
    const e = Math.max(0, near.dist - blend0); // 길가 상한을 매끈한 곡선으로 (꺾인 직선이면 비탈에 일직선 주름이 생겼음)
    let hT = terr ? Math.min(h, roadY + e * 0.3 + e * e * 0.025) : h;
    /* 땅 높이 상한(course.groundCap: [{ ranges 정방향, from, slope, top, to }] — 2026-12-24 강릉): 지형 자료에 건물·숲 높이가 섞여 큰 건물 자리가 10~20 m 솟은 가짜 언덕이 됐음(흰 탑 호텔이 언덕에 묻힘).
       길 높이에서 slope 로만 오르고 top 까지만 — to m 밖은 서서히 풀어 줌 */
    if (terr && course.groundCap) for (const C of capR()) { const d = near.i * path.step; if (d < C.a || d > C.b || near.dist > C.to + 60) continue; if (C.side) { const a0 = Math.max(0, near.i - 1), a1 = Math.min(path.n, near.i + 1), sd = ((x - path.x[near.i]) * (path.z[a1] - path.z[a0]) - (z - path.z[near.i]) * (path.x[a1] - path.x[a0])) * (course.dir === 'rev' ? -1 : 1); if ((sd > 0 ? 'L' : 'R') !== C.side) continue; } const cp = path.y[near.i] + 0.1 + Math.min(C.top, Math.max(0, near.dist - C.from) * C.slope) + Math.max(0, near.dist - C.to) * 0.5; if (hT > cp) hT = cp + Math.min(0.6, (hT - cp) * 0.05); }
    // 호숫가 길: 길가 높이 맞춤 구간도 물 안에서는 수면 아래로 (길 옆 6 m 까지만 둑처럼 남김) — 의암호 서쪽 길이 물에서 80 m 떨어져 보였음 (2026-11-27)
    if (BK && near.dist < 64) { const a0 = Math.max(0, near.i - 1), a1 = Math.min(path.n, near.i + 1), sd = (x - path.x[near.i]) * (path.z[a1] - path.z[a0]) - (z - path.z[near.i]) * (path.x[a1] - path.x[a0]), b = BK(BKd(near.i), (sd > 0) !== BKrev, near.dist - STREET_RH); if (b) hT += (path.y[near.i] - 0.06 + b[0] - hT) * b[1]; }
    if (course.smoothShore && near.dist > STREET_RH + 1.6) { const [sd, SL] = shoreS(x, z); if (SL && sd < 15) { const wl = SL.level + 0.25; if (sd <= 0) return Math.min(hT, wl + Math.max(-1.5, sd * 0.35)); return Math.max(Math.min(hT, wl + sd * 0.3 + Math.max(0, 9 - near.dist) * 0.3 * Math.min(1, sd)), Math.min(course.landMin ?? 1e9, wl + sd * 0.12)); } return course.landMin && terr ? Math.max(hT, course.landMin) : hT; }
    if (course.shorePull && near.dist > STREET_RH + 1.6) { const L = lakeAt(x, z); if (L && !L.sea) return Math.min(hT, L.level - 0.3 - Math.min(0.9, (near.dist - STREET_RH - 1.6) * 0.12)); } /* 물이 길 바로 옆인 코스: 물속 땅은 언제나 수면 아래(길가 높이 맞춤이 물 위로 솟았음 — 2026-12-24) */
    if (lakes.length && near.dist > 6) { const L = lakeAt(x, z); if (L) return Math.min(hT, L.level - 1.2 + Math.max(0, 12 - near.dist) * 0.35);
      /* 물가 경사는 길가 높이 맞춤 뒤에도 (2026-12-14 강릉): 길 둘레 58 m 는 땅을 길 높이로 맞춰서, 물 밖 꼭짓점이 수면보다 1~2 m 높아 지형 칸 단위 톱니 물가가 보였음 */
      const [wd, WL] = waterDist(x, z); if (wd < 15) { let hw = Math.min(hT, WL.level + 0.15 + wd * 0.22 + Math.max(0, 9 - near.dist) * 0.3); if (course.ribbon && !WL.sea && wd < 7) hw = Math.max(hw, WL.level + 0.2 + Math.min(wd, 4) * 0.16); return course.landMin ? Math.max(hw, Math.min(course.landMin, WL.level + 0.3 + wd * 0.08)) : hw; } } /* 물 바로 밖 땅이 수면보다 낮으면 물판 끝이 공중에 뜸 → 둑처럼 수면 위로(2026-12-24) */
    if (course.landMin && terr) hT = Math.max(hT, course.landMin); /* 물이 아닌 땅은 이 높이 아래로 안 내려감(고도 자료를 낮춘 뒤 모래밭이 바다 밑으로 꺼졌음 — 강릉) */
    return hT;
  };

  // 지형 메쉬 + 색
  const geo = new THREE.PlaneGeometry(W, D, segX, segZ); geo.rotateX(-Math.PI / 2);
  geo.translate((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), spl = new Float32Array(pos.count * 4), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z); if (!bankOn) { pos.setY(i, h); continue; } const near = path.nearest(x, z), k = bankK(near.i), b0 = Math.max(blend0N, cell * 1.05); pos.setY(i, k > 0 ? Math.min(h, h + (heightAt(x, z, b0, b0 + 18, near) - h) * k) : h); if (BK && near.dist < cell * 1.6) pos.setY(i, Math.min(pos.getY(i), path.y[near.i] - 0.4)); } /* 먼 거친 지형: 길에서 한 칸(약 13 m) 바깥부터만 낮춤 — 길에 붙은 꼭짓점이 내려가면 멀리서 울타리 밑이 뜸 */
  geo.computeVertexNormals();
  const nor = geo.attributes.normal, white = new THREE.Color(1, 1, 1), grassTint = new THREE.Color(th.grass).offsetHSL(0, 0.12, 0.04);
  const steepRock = !th.flat && !th.city && thName !== 'coast' && thName !== 'jeju';
  const forestV = new Float32Array(pos.count);
  if (terr) { // 위성사진 색으로 풀밭·숲·눈 판단, 사진 좌표 붙이기
    const uvA = geo.attributes.uv, B = terr.box;
    for (let i = 0; i < pos.count; i++) {
      const [lo, la] = path.lonlat(pos.getX(i), pos.getZ(i)); uvA.setXY(i, (lo - B.w) / (B.e - B.w), (la - B.s) / (B.n - B.s));
      const k = landKind(satAt(terr, lo, la)); forestV[i] = k.forest;
      if (sandIn && sandIn(lo, la)) { spl.set([0, 0, 1, 0], i * 4); forestV[i] = 0; } // 모래사장(course.sandPolys, 2026-12-20 강릉)
      else spl.set([k.grass, 1 - k.grass - k.snow, 0, k.snow], i * 4); col.set([1, 1, 1], i * 3);
    }
  }
  for (let i = 0; i < pos.count && !terr; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), ny = nor.getY(i);
    const jitter = (noise(x * 7.1, z * 6.3) + 1) * 0.05;
    let w = [1, 0, 0, 0]; c.copy(grassTint);                                   // 잔디
    if ((thName === 'coast' && h < 2.2) || (sea && thName !== 'jeju' && h < sea.level + 2.5)) { w = [0, 0, 1, 0]; c.copy(white); }   // 모래
    else if (thName === 'jeju' && h < sea.level + 2.5) { w = [0, 1, 0, 0]; c.setHex(0x55524e); }  // 제주 현무암 해안
    else if (th.snow && h > th.snow) { w = [0, 0.15, 0, 0.85]; c.copy(white); }                        // 눈
    else if (th.rock && h > th.rock) { w = [0, 1, 0, 0]; c.setHex(th.rockColor ?? 0xd8d4cc); }       // 바위
    else if (steepRock && ny < 0.8) { const k = Math.min(1, (0.8 - ny) * 5); w = [1 - k, k, 0, 0]; c.copy(grassTint).lerp(new THREE.Color(0xd0ccc4), k); } // 가파른 비탈
    else if (th.flat && !(parkInside && path.inside(x, z))) { w = [0, 1, 0, 0]; c.setHex(th.ground).lerp(white, 0.35); }          // 도시 바닥
    else if (th.city && h < th.cityBase + 8) { w = [0, 1, 0, 0]; c.setHex(0x9a9ea3); }
    c.offsetHSL(0, 0, jitter - 0.05); c.toArray(col, i * 3); spl.set(w, i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aSplat', new THREE.BufferAttribute(spl, 4));
  const patchU = { value: new THREE.Vector4(0, 0, 0, 0) }; // 세밀 지형 조각 자리 (그 안의 거친 지형은 그리지 않음)
  const terrain = new THREE.Mesh(geo, terr ? satMaterial(terr.sat, patchU) : terrainMaterial()); terrain.receiveShadow = true; group.add(terrain);
  // 실제로 그려진 지형 삼각형의 높이 (나무·바위·풀이 뜨거나 묻히지 않게) + 잔디 비율
  const gx0 = (b.minX + b.maxX) / 2 - W / 2, gz0 = (b.minZ + b.maxZ) / 2 - D / 2, gdx = W / segX, gdz = D / segZ, row = segX + 1;
  const groundAt0 = (x, z) => {
    const fx0 = (x - gx0) / gdx, fz0 = (z - gz0) / gdz;
    const k = Math.min(segX - 1, Math.max(0, Math.floor(fx0))), j = Math.min(segZ - 1, Math.max(0, Math.floor(fz0)));
    const fx = Math.min(1, Math.max(0, fx0 - k)), fz = Math.min(1, Math.max(0, fz0 - j));
    const ia = j * row + k, ib = ia + row, ic = ib + 1, id = ia + 1, Y = (i) => pos.getY(i);
    const y = fx + fz <= 1 ? Y(ia) + fx * (Y(id) - Y(ia)) + fz * (Y(ib) - Y(ia)) : Y(ic) + (1 - fx) * (Y(ib) - Y(ic)) + (1 - fz) * (Y(id) - Y(ic));
    const gw = (spl[ia * 4] * (1 - fx) + spl[id * 4] * fx) * (1 - fz) + (spl[ib * 4] * (1 - fx) + spl[ic * 4] * fx) * fz;
    const fo = terr ? (forestV[ia] * (1 - fx) + forestV[id] * fx) * (1 - fz) + (forestV[ib] * (1 - fx) + forestV[ic] * fx) * fz : 1;
    const ny = (nor.getY(ia) + nor.getY(id) + nor.getY(ib) + nor.getY(ic)) / 4;
    return { y, grass: gw, forest: fo, ny };
  };
  // 길가 세밀 굴곡 (실제 지형 코스): 풀밭은 잔잔한 둔덕, 숲은 조금 더, 가파른 비탈은 바위가 튀어나온 능선. 길 바로 옆은 평평 + 얕은 도랑
  // ※ 실제 측량이 아니라 경사·위성사진 색에 맞춰 그럴듯하게 만든 굴곡
  let srY = null; let srLow = () => 0;
  const pEnds = [[0, 1], [path.n, path.n - 1]].map(([e, j]) => { const ox = path.x[e] - path.x[j], oz = path.z[e] - path.z[j], l = Math.hypot(ox, oz) || 1; return [path.x[e], path.z[e], ox / l, oz / l]; });
  const endBeh = (x, z) => pEnds.some(([ex, ez, ox, oz]) => (x - ex) * ox + (z - ez) * oz > 0.5 && Math.hypot(x - ex, z - ez) < 40); /* 코스 끝 너머(삼거리) — sideroads.js 의 beh 와 같은 뜻 */
  /* 주차장 바닥 고르기(course.flatLots — 2026-12-24 강릉): 지형 자료에 건물·나무 높이가 섞여 주차장이 3~6 m 씩 울퉁불퉁하고 차가 비탈에 섰음.
     OSM 주차장 모양 안은 기울기 2 % 이하의 한 평면으로, 바깥 10 m 에 걸쳐 원래 땅으로. 코스 25 m 안 주차장은 코스 길 높이에 맞춤. 멀리(120 m 밖) 있는 것은 그대로 */
  let lotG = null; const lotPlane = (x, z) => { if (!course.flatLots || !osmB?.p) return null;
    if (!lotG) { lotG = new Map(); for (const r of osmB.p) { let lo = r[0], la = r[1]; const R = [path.ll(lo / 1e6, la / 1e6)]; for (let k = 2; k + 1 < r.length; k += 2) { lo += r[k]; la += r[k + 1]; R.push(path.ll(lo / 1e6, la / 1e6)); } if (R.length < 3) continue;
        const x0 = Math.min(...R.map((q) => q[0])), x1 = Math.max(...R.map((q) => q[0])), z0 = Math.min(...R.map((q) => q[1])), z1 = Math.max(...R.map((q) => q[1])), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = { R, cx, cz, a: 0, b: 0, c: 0 };
        const sd = (px, pz) => { let ins = false, d = 1e9; for (let i = 0, k = R.length - 1; i < R.length; k = i++) { const [ax, az] = R[k], [bx, bz] = R[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(px - ax - dx * t, pz - az - dz * t)); if ((az > pz) !== (bz > pz) && px < (ax - bx) * (pz - bz) / (az - bz) + bx) ins = !ins; } return ins ? -d : d; }; L.sd = sd;
        let nN = 0, sx = 0, sz = 0, sy = 0, near = null; const P = []; for (let px = x0; px <= x1; px += 5) for (let pz = z0; pz <= z1; pz += 5) if (sd(px, pz) <= 0) { const q = path.nearest(px, pz); if (!near || q.dist < near.dist) near = { dist: q.dist, y: q.y ?? path.y[q.i], px, pz }; const y = groundAt0(px, pz).y; P.push([px - cx, pz - cz, y]); }
        if (!P.length || near.dist > 120) continue; P.sort((A, B) => A[2] - B[2]); const Q = P.slice(0, Math.max(3, Math.ceil(P.length * 0.6))); /* 솟은 쪽(건물·나무)은 빼고 낮은 60 % 로 평면을 맞춤 */
        for (const [u, w, y] of Q) { nN++; sx += u; sz += w; sy += y; } const mx = sx / nN, mz = sz / nN, my = sy / nN; let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0; for (const [u, w, y] of Q) { const a = u - mx, b = w - mz, c = y - my; xx += a * a; zz += b * b; xz += a * b; xy += a * c; zy += b * c; }
        const D = xx * zz - xz * xz; if (D > 1e-3) { L.a = (xy * zz - zy * xz) / D; L.b = (zy * xx - xy * xz) / D; const g = Math.hypot(L.a, L.b); if (g > 0.02) { L.a *= 0.02 / g; L.b *= 0.02 / g; } } L.c = my - L.a * mx - L.b * mz;
        if (near.dist < 25) L.c += near.y - 0.12 - (L.a * (near.px - cx) + L.b * (near.pz - cz) + L.c);
        for (let gx = Math.floor((x0 - 10) / 20); gx <= Math.floor((x1 + 10) / 20); gx++) for (let gz = Math.floor((z0 - 10) / 20); gz <= Math.floor((z1 + 10) / 20); gz++) { const k = gx * 100003 + gz; if (!lotG.has(k)) lotG.set(k, []); lotG.get(k).push(L); } } }
    let W = 0, Y = 0; for (const L of lotG.get(Math.floor(x / 20) * 100003 + Math.floor(z / 20)) || []) { const d = L.sd(x, z); if (d >= 10) continue; const w = d <= 0.5 ? 1 : 1 - smoothstep(0.5, 10, d); if (w > W) { W = w; Y = L.a * (x - L.cx) + L.b * (z - L.cz) + L.c; } } return W ? [Y, W] : null; };
  const groundRaw = bankOn ? (x, z) => { const g = groundAt0(x, z), near = path.nearest(x, z); if (near.dist < blend1W && near.dist > blend0N - 1) { const w = heightAt(x, z, blend0W, blend1W, near), nw = narrowAt(x, z, w, near); g.y += nw - Math.min(w, nw); }
    /* 갓길 올리기(무무 님 2026-12-04: 낙엽이 뜨고 옹벽과 길 사이에 틈): 길 옆 땅은 길 면보다 0.45 m 낮게 깔리는데 낙엽·옹벽·울타리는 길 높이에 맞춰 놓아 그 사이가 도랑처럼 비었음 → 갓길(길 가장자리 + shelf) 안은 길 면 바로 아래(−0.07 m)까지 올리고 그 밖 4 m 에 걸쳐 원래 땅으로 */
    /* 갓길 높이. 길 면 아래는 0.45 m 낮게 그대로 두고(땅이 길 위로 솟지 않게), 길 가장자리 바깥 1.3 m 에 걸쳐 「길 높이 − 0.07」까지 올림 → 갓길 끝(sh)까지 유지 → 그 밖 4 m 에 걸쳐 원래 땅.
       (2026-12-04 저녁: 길 면 아래까지 올렸다가 출발부 오르막에서 흙이 길 위로 솟았음 — 무무 님 사진. 길 가장자리 틈은 길 옆 비탈면(roadSkirt)이 가림) */
    const RH = course.roadHalf || 4, sh = lotFlat(near, x, z) || blend0N;
    if (near.dist < sh + 4) { const ER = course.edgeRise ?? 1.3, tgt = near.y - 0.45 + 0.38 * smoothstep(RH - 0.3, RH + ER, near.dist); /* edgeRise: 길 가장자리에서 갓길 높이까지 오르는 폭. 평지 자전거길(강릉 0.3, 2026-12-21)은 짧게 — 길었으면 치마가 「턱」으로 보였음 */ g.y += (tgt - g.y) * (1 - smoothstep(sh - 0.6, sh + 4, near.dist)); }
    { const q = lotPlane(x, z); if (q && !(lakes.length && lakeAt(x, z))) g.y += (q[0] - g.y) * q[1] * smoothstep(RH + 1.5, RH + 4, near.dist); }
    if (srY) { const q = srY(x, z); if (q) g.y += (q[0] - (course.roadPoly ? 0.03 : 0.07 + 0.1 * (1 - smoothstep(RH + 4, RH + 11, near.dist))) - g.y) * q[1] * (endBeh(x, z) ? 1 : smoothstep(RH + 0.6, RH + 3, near.dist)); if (course.roadPoly) g.y -= srLow(x, z); } /* 옆 찻길 자리는 땅을 그 길 높이로 고름 (sideroads.js) — 코스 길 가까이는 건드리지 않음 */
    if (near.dist < RH + 0.3) g.y = Math.min(g.y, near.y - 0.3); /* 마지막 안전판: 길 면 아래 땅은 늘 길보다 0.3 m 넘게 낮음 */
    if (course.shorePull && near.dist > RH + 1.6) { const L = lakeAt(x, z); if (L && !L.sea) g.y = Math.min(g.y, L.level - 0.3 - Math.min(0.9, (near.dist - RH - 1.6) * 0.12)); } /* 갓길 올리기 뒤에도 물속은 수면 아래 */
    return g; } : groundAt0; /* 거친 지형은 이미 min(넓게, 좁게) 라서 올라가는 쪽 차이만 더함 */
  /* 큰 호수가 있는 쪽(1·-1, 없으면 0): 양쪽에 다 물(호수 + 작은 못)이 있는 둑길에서 물 쪽 판정이 좌우로 튀어 난간이 길을 가로지르고 바윗돌이 산책로에 앉았음(2026-12-24 무무 님 「길이 막혀있지를 않나」) */
  const bigLake = lakes.length ? lakes.filter((l) => !l.sea).map((l) => [l, l.bx ? (l.bx.x1 - l.bx.x0) * (l.bx.z1 - l.bx.z0) : 0]).sort((a, b) => b[1] - a[1])[0]?.[0] : null, sideMemo = new Map();
  const lakeSide1 = course.lakeLeft ? () => course.dir === 'rev' ? -1 : 1 : (i) => { /* lakeLeft: 강이 줄곧 왼쪽인 코스(물이 100 m 넘게 떨어진 곳도 있어 재서 알 수 없음) */ let v = sideMemo.get(i); if (v !== undefined) return v; v = 0; const i0 = Math.max(0, i - 1), i1 = Math.min(path.n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    for (let q = 2; q < 40 && !v; q += 1) for (const s2 of [1, -1]) if (!v && lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q) === bigLake && bigLake) v = s2; sideMemo.set(i, v); return v; };
  const sideMaj = new Map(), lakeSideOf = !course.ribbon ? lakeSide1 : (i) => { let v = sideMaj.get(i); if (v !== undefined) return v; let a = 0; for (let k = -12; k <= 12; k += 3) a += lakeSide1(((i + k) % path.n + path.n) % path.n); v = Math.sign(a); sideMaj.set(i, v); return v; }; /* 앞뒤 24 m 다수결 — 한두 자리에서 좌우가 바뀌어 보도가 반대쪽에 튀어나왔음(3.15 km) */
  /* ===== 길가 땅 띠(course.ribbon — 2026-12-24 무무 님 「경계가 붕 떠있어 · 경계면 마감」) =====
     까닭: 땅 그물이 2.4 m 간격이라 길·보도 바로 옆에서 땅이 꺼지는 곳마다 톱니처럼 파여 보도·물가가 떠 보였음.
     길 가장자리(보도가 있으면 보도 바깥)에서 14 m 까지를 길을 따라가는 촘촘한 띠로 따로 만듦: 어깨 → 비탈 → 물이면 물속까지 이어짐.
     땅 높이를 묻는 모든 것(나무·돌·가로등·옆길)이 이 띠 높이를 쓰고, 2.4 m 그물은 띠 밑으로 0.35 m 내려가 숨음 */
  const RIB = course.ribbon && bankOn ? { out: 14, E: [0, 0.35, 0.8, 1.4, 2.1, 3, 4, 5.2, 6.6, 8.2, 10, 12, 14], memo: [new Map(), new Map()] } : null;
  const walkOut = (i, sg) => { let w = 0; const d = i * path.step; for (const W2 of [].concat(course.walk || [])) { if (!W2.rr) W2.rr = {}; const key = course.dir || 'fwd', R = W2.rr[key] || (W2.rr[key] = fwdR(W2.ranges)); if (!R.some(([a, b]) => d >= a - 1 && d <= b + 1)) continue; const ls = lakeSideOf(i); if (W2.side && ls && (W2.side === 'lake') !== (sg === ls)) continue; if (W2.side && !ls) continue; w = Math.max(w, W2.w || 2.5); }
    if (course.curbPark && lakeSideOf(i) && sg !== lakeSideOf(i) && fwdR(course.curbPark.ranges).some(([a, b]) => d >= a && d <= b)) w += course.curbPark.depth || 5.2; return w; };
  const raisedW = (i, sg) => { const d = i * path.step; return [].concat(course.walk || []).some((W2) => !W2.flat && !W2.side && (W2.rr?.[course.dir || 'fwd'] || fwdR(W2.ranges)).some(([a, b]) => d >= a && d <= b)); }; /* 턱 있는 보도 옆은 땅을 보도 바로 밑까지 올림 */
  const ribN = (i) => { const i0 = Math.max(0, i - 1), i1 = Math.min(path.n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l]; };
  const ribEdge = (i, sg) => (course.roadHalf || 4) + (path.extra ? path.extra[i] : 0) + walkOut(i, sg); /* 띠가 시작하는 자리(길 가운데에서 m) */
  const ribWater = (i, sg) => { const K = RIB.wm || (RIB.wm = [new Map(), new Map()]), M = K[sg > 0 ? 0 : 1]; let v = M.get(i); if (v !== undefined) return v; v = null; const [sx, sz] = ribN(i), h = ribEdge(i, sg); for (let q = (course.roadHalf || 4) + (path.extra ? path.extra[i] : 0) + 0.2; q < h + 15; q += 0.25) { const L = lakeAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q); if (L && !L.sea) { v = [q - h, L.level + 0.25]; break; } } M.set(i, v); return v; }; /* 띠 시작에서 물까지 m, 수면 높이 */
  const wrapI = (i) => course.kind === 'loop' ? ((i % path.n) + path.n) % path.n : Math.max(0, Math.min(path.n, i));
  const ribProf = (i, sg) => { const M = RIB.memo[sg > 0 ? 0 : 1]; let v = M.get(i); if (v) return v; const y0 = path.y[i] - 0.06 + (raisedW(i, sg) ? 0.16 : 0), h = ribEdge(i, sg), Y = RIB.E.map(() => 0);
    /* 물가 자리: 앞뒤 10 m 를 고르게(물 판정이 2 m 칸이라 들쭉날쭉) */
    let a = 0, c = 0, ws = 0, near = 0; for (let k = -5; k <= 5; k++) { const w = ribWater(wrapI(i + k), sg); if (w) { a += w[0]; ws += w[1]; c++; if (Math.abs(k) < 2) near++; } }
    const wet = c / 11, wl = c ? Math.max(1.1, a / c) : 0, WS = c ? ws / c : 0;
    RIB.E.forEach((e, k) => { let dry = 0, m = 0; for (const q of [-2, -1, 0, 1, 2]) { const j = wrapI(i + q), [sx, sz] = ribN(j), hh = ribEdge(j, sg); const L = lakeAt(path.x[j] + sx * sg * (hh + e), path.z[j] + sz * sg * (hh + e)); let g = groundRaw(path.x[j] + sx * sg * (hh + e), path.z[j] + sz * sg * (hh + e)).y; dry += g; m++; } dry /= m;
      const t = smoothstep(0.3, 6.5, e); let y = y0 + (dry - y0) * t; y = Math.min(y, Math.max(dry, y0 + e * 0.25)); y = Math.max(y, y0 - Math.max(0, e - 0.35) * 0.62); /* 마른 쪽: 1 : 1.6 보다 가파르지 않은 비탈 */
      if (c) { const sh = Math.min(1.1, wl * 0.35); let yw; if (e <= sh) yw = y0 - 0.06 * e; else if (e <= wl) { const u = (e - sh) / Math.max(0.3, wl - sh); yw = (y0 - 0.06 * sh) + (WS - (y0 - 0.06 * sh)) * (u * u * (3 - 2 * u) * 0.35 + u * 0.65); } else yw = WS - (e - wl) * 0.55; /* 물속으로 이어 내려감 */ yw = Math.max(yw, WS - 2.2); y = y + (yw - y) * smoothstep(0.1, 0.75, wet); }
      if (BK) { const b = BK(BKd(i), (sg > 0) !== BKrev, h - (course.roadHalf || 4) - (path.extra ? path.extra[i] : 0) + e); if (b) y += (path.y[i] - 0.06 + b[0] - y) * b[1]; }
      Y[k] = y; }); M.set(i, Y); return Y; };
  /** 띠 안이면 { y, k(1 안쪽 ~ 0 바깥 끝) }, 아니면 null */
  const ribAt = (x, z, near = path.nearest(x, z)) => { if (!RIB || near.dist > 24) return null; let bi = near.i, bt = 0, bd = 1e9; for (const j of [near.i - 1, near.i]) { if (j < 0 || j >= path.n) continue; const dx = path.x[j + 1] - path.x[j], dz = path.z[j + 1] - path.z[j], t = Math.max(0, Math.min(1, ((x - path.x[j]) * dx + (z - path.z[j]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - path.x[j] - dx * t, z - path.z[j] - dz * t); if (d < bd) { bd = d; bi = j; bt = t; } }
    const dx = path.x[bi + 1] - path.x[bi], dz = path.z[bi + 1] - path.z[bi], sg = (x - path.x[bi]) * dz - (z - path.z[bi]) * dx > 0 ? 1 : -1, ha = ribEdge(bi, sg), hb = ribEdge(bi + 1, sg), h = ha + (hb - ha) * bt, e = bd - h; if (e > RIB.out) return null;
    const rd = path.y[bi] + (path.y[bi + 1] - path.y[bi]) * bt; if (e <= 0) return { y: rd - 0.06 - (bd < (course.roadHalf || 4) + (path.extra ? path.extra[bi] : 0) + 0.05 ? 0.3 : 0), k: 1, e, i: bi, sg };
    const A = ribProf(bi, sg), B = ribProf(bi + 1, sg); let q = 0; while (q < RIB.E.length - 2 && RIB.E[q + 1] < e) q++; const u = (e - RIB.E[q]) / (RIB.E[q + 1] - RIB.E[q]), ya = A[q] + (A[q + 1] - A[q]) * u, yb = B[q] + (B[q + 1] - B[q]) * u;
    return { y: ya + (yb - ya) * bt, k: 1 - smoothstep(RIB.out - 4, RIB.out - 0.3, e), e, i: bi, sg }; };
  let lotDig = 0; /* 주차장 바닥판을 다 깐 뒤에는 그 밑 땅을 내려, 성긴 지형 그물이 바닥판 위로 흙 얼룩처럼 비치지 않게(강릉 2.68 km, 2026-12-25) */
  const groundAt = RIB ? (x, z) => { const g = groundRaw(x, z), r = ribAt(x, z); if (!r) { g.y -= srLow(x, z); return g; } let y = g.y + (r.y - g.y) * r.k; const lk = lakes.length && lakeAt(x, z);
    if (r.e > 0 && !lk) { const q = lotPlane(x, z); if (q) y += (q[0] - y) * q[1] * smoothstep(0.2, 2.5, r.e); }
    if (srY && r.e > -0.5) { const q = srY(x, z); if (q) y += (q[0] - 0.03 - y) * q[1] * smoothstep(-0.3, 2.2, r.e + walkOut(r.i, r.sg)) - srLow(x, z); /* 보도가 옆길 입구로 잘린 자리는 코스 가장자리에서부터 셈 */ } /* 옆 찻길이 지나는 자리는 그 길 높이로 */
    if (r.e <= 0 && srY) { const q = srY(x, z), nq = path.nearest(x, z); if (q && nq.dist > (course.roadHalf || 4)) y = Math.min(y, q[0] - 0.25 * q[1]); } /* 보도가 잘린 옆길 입구: 옆길이 내려가면 땅도 같이 */
    if (lotDig && r.e > 0.3 && !lk) { const q = lotPlane(x, z); if (q && q[1] > 0.99) y -= lotDig; }
    g.y = y; g.rib = r.k; return g; } : groundRaw;
  const detailAt = (x, z, g = groundAt(x, z)) => { if (FL && inFields(FL, x, z, 5)) return 0; const d = detailAt0(x, z, g), q = srY && srY(x, z); return (q ? d * (1 - q[1]) : d) * (1 - (g.rib || 0)); }; /* 옆 찻길 자리는 잔굴곡도 없앰 */
  const detailAt0 = (x, z, g = groundAt(x, z), dist = path.nearest(x, z).dist) => {
    if (!terr) return 0; if (course.shorePull && lakeAt(x, z)) return 0; if (course.smoothShore) { const sd = shoreS(x, z)[0]; if (sd < 7) return sd <= 0.2 ? 0 : detailRaw(x, z, g, dist) * Math.min(1, (sd - 0.2) / 6.8); } return detailRaw(x, z, g, dist); };
  const detailRaw = (x, z, g, dist) => { { const q = lotPlane(x, z); if (q && q[1] > 0.5) return 0; }
    if (lots.length) { const nr = path.nearest(x, z), lf = lotFlat(nr, x, z); if (lf && nr.dist < lf - 1) return 0; } /* 주차장·정류장 바닥 밑은 잔굴곡 없음 */
    const dOff = bankOn ? Math.max(0, blend0N + 1.2 - 5.2) : 0; /* 갓길이 넓은 코스는 잔굴곡·도랑도 그만큼 바깥에서 시작(인도·낙엽 띠 밑이 도랑으로 꺼져 떠 보였음 — 전수 점검) */
    const steep = 1 - smoothstep(0.62, 0.9, g.ny), mask = smoothstep(5.2 + dOff, 16 + dOff, dist);
    const meadow = fbm(x / 18, z / 18) * (0.8 + g.forest * 0.5) + vnoise(x / 5, z / 5) * 0.22;
    const rock = ((ridged(x / 11, z / 11) - 0.45) * 6 + fbm(x / 7, z / 7) * 1.8) * steep; // 비탈 높이 수십 m에 맞춘 바위 굴곡 (±1 m로는 안 보였음)
    const ditch = -0.28 * Math.exp(-(((dist - 6.4 - dOff) / 1.1) ** 2)) * (1 - steep);
    return (meadow * (1 - steep * 0.5) + rock) * mask + ditch;
  };
  /** 화면에 실제로 그려지는 땅 높이(라이더 둘레 세밀 지형 = 2.4 m 그물, 삼각형 사이는 곧은 면). groundAt 은 그물 사이의 계산값이라 물가·턱에서 1 m 넘게 달랐고, 그 값에 놓은 돌이 공중에 떴음(2026-12-24).
      물 위에 서는 것이 아니면 길가 소품은 이 값에 앉힐 것. rad: 밑넓이 반지름(그 안에서 가장 낮은 곳) */
  const seenC = new Map(), seenV = (a, b) => { const k = a * 1000003 + b; let v = seenC.get(k); if (v === undefined) { const x = a * 2.4, z = b * 2.4, g = groundAt(x, z); v = g.y + detailAt(x, z, g) - 0.35 * (g.rib || 0); seenC.set(k, v); } return v; };
  const seen1 = (x, z) => { if (RIB) { const g = groundAt(x, z); if (g.rib > 0.03) return g.y; } const fx = x / 2.4, fz = z / 2.4, a = Math.floor(fx), b = Math.floor(fz), u = fx - a, w = fz - b, B = seenV(a, b + 1), D = seenV(a + 1, b); return u + w < 1 ? seenV(a, b) * (1 - u - w) + D * u + B * w : seenV(a + 1, b + 1) * (u + w - 1) + B * (1 - u) + D * (1 - w); };
  const seenY = (x, z, rad = 0) => { let y = seen1(x, z); if (rad) for (const [c, d] of [[rad, 0], [-rad, 0], [0, rad], [0, -rad]]) y = Math.min(y, seen1(x + c, z + d)); return y; };
  const groundObj = (x, z) => { const g = groundAt(x, z); let y = g.y + Math.min(0, detailAt(x, z, g)); if (bankOn) { for (const [ox, oz] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) y = Math.min(y, groundAt(x + ox, z + oz).y); y -= 0.25; } return y; }; /* 비탈에서는 둘레 1.3 m 중 가장 낮은 땅 − 0.25 m (밑동이 떠 보였음) */ // 나무·바위는 굴곡 위로 뜨지 않게
  const groundFine = (x, z) => { const g = groundAt(x, z); return { ...g, y: g.y + detailAt(x, z, g) }; };

  if (thName === 'coast' || (sea && !lakes.some((L) => L.sea))) { /* 바다 모양(lakes 의 sea)이 있으면 끝없는 바다판은 안 깖 — 바다판이 수면 높이(0.6 m)보다 낮은 호숫가·들판까지 잠기게 했음(강릉 2026-12-14) */
    const lvl = sea ? sea.level : 0.6;
    const wm = new THREE.MeshStandardMaterial({ color: th.seaColor ?? 0x2f86c4, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.93, normalMap: TEX.water || null, normalScale: new THREE.Vector2(0.35, 0.35) });
    if (wm.normalMap) { wm.normalMap = wm.normalMap.clone(); wm.normalMap.repeat.set(W / 40, D / 40); wm.normalMap.needsUpdate = true; }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W * 3, D * 3), wm); water.userData.flow = true;
    water.rotation.x = -Math.PI / 2; water.position.set((b.minX + b.maxX) / 2, lvl + 0.6, (b.minZ + b.maxZ) / 2); group.add(water);
  }

  for (const L of lakes) { // 호수 수면: 물 모양 그대로
    const wm = new THREE.MeshStandardMaterial({ color: th.seaColor ?? 0x3f7f9f, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.93, normalMap: TEX.water || null, normalScale: new THREE.Vector2(0.35, 0.35) });
    if (wm.normalMap) { wm.normalMap = wm.normalMap.clone(); wm.normalMap.repeat.set(1 / 40, 1 / 40); wm.normalMap.needsUpdate = true; }
    for (const r of L.rings) { const sh = new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, -z))); sh.holes = L.holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z)))); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), wm); m.rotation.x = -Math.PI / 2; m.position.y = L.level + 0.25; m.userData.flow = true; m.name = L.sea ? 'water_sea' : 'water_lake'; group.add(m);
      if (course.ribbon && !L.sea) { /* 물판 테두리: 바깥으로 2.6 m 더 내어 땅속에 묻음 — 물가 선은 「땅과 물이 만나는 자리」가 됨(전엔 물판 끝이 종잇장처럼 떠 보였음) */
        let ar = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b2 = r[(i + 1) % r.length]; ar += a[0] * b2[1] - b2[0] * a[1]; } const o = ar > 0 ? 1 : -1, CP = [], CI = [], nrm = r.map((_, i) => { const a = r[(i + r.length - 1) % r.length], b2 = r[(i + 1) % r.length], dx = b2[0] - a[0], dz = b2[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l * o, -dx / l * o]; });
        r.forEach(([x, z], i) => { const b2 = r[(i + 1) % r.length], k = CP.length / 3, A = nrm[i], B2 = nrm[(i + 1) % r.length]; if (Math.hypot(b2[0] - x, b2[1] - z) < 0.05) return; CP.push(x, 0, z, b2[0], 0, b2[1], x + A[0] * 2.6, 0, z + A[1] * 2.6, b2[0] + B2[0] * 2.6, 0, b2[1] + B2[1] * 2.6); o > 0 ? CI.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) : CI.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); });
        const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(CP, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(CP.map((_, q) => q % 3 === 1 ? 1 : 0), 3)); const uvc = []; for (let q = 0; q < CP.length; q += 3) uvc.push(CP[q], -CP[q + 2]); cg.setAttribute('uv', new THREE.Float32BufferAttribute(uvc, 2)); cg.setIndex(CI); const cm = new THREE.Mesh(cg, wm); cm.position.y = L.level + 0.248; cm.name = 'water_rim'; cm.userData.flow = true; group.add(cm); } }
  }

  // 길 (한 방향 표본으로 한 번만 그림)
  STREET.roadHalf = course.roadHalf || 4; // 코스마다 길 폭(남산공원길은 약 6.4 m — 현장 사진)
  const tex = roadTextureFor(roadRules(course)); const n = path.n, half = STREET.roadHalf; // 나라별 차선 색
  const rp = new Float32Array((n + 1) * 9), uv = new Float32Array((n + 1) * 6), idx = []; /* 가운데 점까지 셋(2026-12-24): 둘이면 폭이 바뀌는 자리에서 세모꼴 무늬 늘어남 때문에 중앙선이 구불거렸음 */
  for (let i = 0; i <= n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1);
    let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    const y = path.y[i] + 0.12;
    const hw = half + (path.extra ? path.extra[i] : 0); rp.set([path.x[i] + sx * hw, y, path.z[i] + sz * hw, path.x[i], y, path.z[i], path.x[i] - sx * hw, y, path.z[i] - sz * hw], i * 9);
    { const v = (i * path.step) / 16; uv.set([0, v, 0.5, v, 1, v], i * 6); }
    if (i < n) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  rg.setIndex(idx); rg.computeVertexNormals();
  const mkRoadMat = (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const roadMat = mkRoadMat(tex), roadMats = [roadMat];
  { /* 갈색 보행 차로 구간(road.pedLane): 같은 길 면에 무늬만 다른 재질을 씀 — 구간별로 묶음을 나눔 */
    const pl = (course.road?.pedLane || []).map(([d0, d1, key]) => [Math.max(0, Math.round(d0 / path.step)), Math.min(n, Math.round(d1 / path.step)), key]).sort((a, b) => a[0] - b[0]); let at = 0;
    for (const [a, b, key] of pl) { if (a > at) rg.addGroup(at * 12, (a - at) * 12, 0); roadMats.push(mkRoadMat(roadTextureFor({ ...roadRules(course), ped: key }))); rg.addGroup(a * 12, (b - a) * 12, roadMats.length - 1); at = b; }
    if (pl.length && at < n) rg.addGroup(at * 12, (n - at) * 12, 0);
    if (course.roadSkin) { rg.clearGroups(); let from = 0; for (const [end, o] of course.roadSkin) { const e2 = Math.min(n, Math.round(end / path.step)); if (e2 <= from) continue; roadMats.push(mkRoadMat(roadTextureFor({ ...roadRules(course), ...o }))); rg.addGroup(from * 12, (e2 - from) * 12, roadMats.length - 1); from = e2; } } /* roadSkin: [[정방향 끝 m, 덮어쓸 줄 모양]…] — 자전거길 가장자리 줄 빛깔이 구간마다 다름 */
  }
  const road = new THREE.Mesh(rg, roadMats.length > 1 ? roadMats : roadMat); road.receiveShadow = true; road.name = 'courseRoad'; group.add(road);
  if (bankOn && !course.roadPoly && !course.ribbon) { /* 길 옆 비탈면: 길 가장자리에서 0.9 m 밖·0.2 m 아래 갓길까지 잇는 자갈빛 띠 + 그 아래 0.5 m 치마. 길과 갓길 사이 틈이 보이지 않게 */
    const kp = [], ki = [];
    for (const sg of [1, -1]) { const b0 = kp.length / 3; for (let i = 0; i <= n; i++) { const a0 = Math.max(0, i - 1), a1 = Math.min(n, i + 1); let sx = path.z[a1] - path.z[a0], sz = -(path.x[a1] - path.x[a0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        const kw = Math.min(0.9, (course.edgeRise ?? 1.3) * 0.7); const hx = half + (path.extra ? path.extra[i] : 0); for (const [o, dy] of [[hx - 0.02, 0.115], [hx + kw, -0.08], [hx + kw, -0.6]]) kp.push(path.x[i] + sx * sg * o, path.y[i] + dy, path.z[i] + sz * sg * o);
        if (i < n) { const q = b0 + i * 3; ki.push(q, q + 3, q + 1, q + 1, q + 3, q + 4, q + 1, q + 4, q + 2, q + 2, q + 4, q + 5); } } }
    const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setIndex(ki); kg.computeVertexNormals();
    const km = new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ color: 0x6a6157, roughness: 1, side: THREE.DoubleSide })); km.receiveShadow = true; km.name = 'roadSkirt'; group.add(km);
  }
  const rand = rng(course.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  const up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), s = new THREE.Vector3(), quat = new THREE.Quaternion(), tint = new THREE.Color();
  const spanX = b.maxX - b.minX + 600, spanZ = b.maxZ - b.minZ + 600;
  const randPt = () => [b.minX - 300 + rand() * spanX, b.minZ - 300 + rand() * spanZ];

  // 인도·가로등 — 실제 지형 코스의 시가지 구간만 (street.js)
  if (course.ribbon) { path.sideW = 12; path.wetAt = (x, z) => { const L = lakeAt(x, z); return !!L && !L.sea; }; path.noLines = (course.noLines || []).map(([lo, la, q]) => [...path.ll(lo, la), q]); }
  else if (course.roadPoly) { path.sideW = 6; path.noLines = []; path.flatPlaza = !!course.flatPlaza; } /* 산길 코스: 찻길을 한 도형으로만(물가 띠·평지 고르기는 없음). 남산 2026-12-24 밤 */
  if (course.noShop) path.noShop = (x, z) => { const d = path.nearest(x, z).i * path.step; return course.noShop.some(([a, b]) => d >= a && d <= b); }; path.bankIn = course.bankIn; path.footCol = course.footCol; path.noSideWalk = !!course.noSideWalk; /* 자동차 전용 도로(올림픽대로) 옆에는 인도가 없음 */ const sideRoads = terr && course.real && osmB?.r ? buildSideRoads(group, osmB.r, path, groundAt, STREET.roadHalf, (x, z) => { const g = groundAt(x, z); return g.y + detailAt(x, z, g); }, (i, key) => { const pl = course.street?.[key]; if (!Array.isArray(pl)) return 0; const d = i * path.step; for (const [end, st] of pl) if (d <= end) return [0, 2.9, 3.9, course.streetExtras?.flushWalk ? 0.5 : 2.6, 5.8][st] || 0; return 0; } /* 인도 모양별 폭(+턱) */, course.extraAreas ? [...(osmB.a || []), ...course.extraAreas] : osmB.a, course.roadLift ? roadLiftAt : null) : null; /* 갈림길 (sideroads.js) — 인도보다 먼저: 만나는 자리의 울타리·인도 턱을 끊어야 함 */
  if (sideRoads && bankOn) { srY = sideRoads.yAt; if (sideRoads.low) srLow = sideRoads.low; } /* 여기부터 땅 높이가 옆 찻길에 맞춰짐(세밀 지형 조각·나무·건물 놓을 자리) */
  const solids = []; const street = terr ? buildStreet(group, path, groundAt, course.street, { ...(course.streetExtras || {}), gaps: sideRoads?.gaps, union: course.roadPoly ? sideRoads?.union || [] : null, solids }) : null;
  /* 길 옆 비탈면(한 도형 방식): 옆길·모퉁이 자리를 정확히 빼고, 양 끝까지 옆면으로 닫음. 전에는 코스 처음부터 끝까지 이어진 띠라 옆길 입구마다 아스팔트 위로 얇게 올라와
     「도로 틈으로 흙이 보이는」 줄이 됐고, 출발점에서는 끊긴 인도처럼 보였음(2026-12-25 무무 님 사진). 길 바로 옆 30 cm 는 콘크리트 측구, 그 밖은 흙빛 비탈 */
  let fillSeams = null; if (bankOn && (course.roadPoly || course.ribbon)) { const RH = STREET.roadHalf, cut = RP.union([...(sideRoads?.solid || []), ...solids]), kw = course.ribbon ? Math.min(0.9, (course.edgeRise ?? 1.3) * 0.7) : 0.9, ex = (x, z) => { const q = path.nearest(x, z); return [q.dist - RH, RP.courseY(path, x, z, q)]; };
    const put = (A, yf, wall, color, nm) => { if (cut.length) A = RP.diff(A, cut); A = A.filter((p) => p.length > 2); const M = RP.mesh(A, yf, { L: 2, wall }), mt = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }); if (!M.I.length) return; for (const [p, i, nn] of [[M.P, M.I, nm], [M.W, M.WI, nm + 'Edge']]) { const o = new THREE.Mesh(RP.geo(p, i), mt); o.receiveShadow = true; o.name = nn; group.add(o); } };
    const S = (o0, o1) => RP.courseStrip(path, RH, () => o1, [1, -1], () => o0);
    if (!course.ribbon) put(S(-0.05, 0.3), (x, z) => { const [e, y] = ex(x, z); return y + (e < 0.01 ? 0.1 : 0.115); }, 0.3, 0x8f8d86, 'gutter');
    if (course.ribbon) put(S(-0.05, kw), (x, z) => { const [e, y] = ex(x, z); return y + 0.115 - 0.195 * Math.max(0, Math.min(1, e / kw)); }, 0.52, 0x6a6157, 'roadSkirt');
    else put(S(0.28, kw), (x, z) => { const [e, y] = ex(x, z); return y + 0.1 - 0.18 * Math.max(0, Math.min(1, (e - 0.3) / (kw - 0.3))); }, 0.55, 0x7d7359, 'roadSkirt');
    /* 틈 메움: 찻길·인도·측구·광장이 만나는 자리에 끼인 폭 1.4 m 미만의 맨땅을 모두 찾아 같은 높이의 콘크리트로 채움(어떤 모양으로 만나든 틈이 남지 않게) */
    fillSeams = () => { for (const nm of ['lotFloor', 'lotGravel']) group.traverse((o) => { if (o.name !== nm) return; const p = o.geometry.attributes.position, I = o.geometry.index.array; for (let q = 0; q < I.length; q += 3) { const t = [0, 1, 2].map((e) => [p.getX(I[q + e]), p.getZ(I[q + e])]); if (path.nearest(t[0][0], t[0][1]).dist < 45) solids.push(RP.poly(t)); } });
    /* 주차장 바닥판 둘레에 옆면(두께 없는 판이라 최대 52 cm 떠 보였음 — 강릉 2.68 km) */
      { const E = new Map(), WP = [], WI = []; group.traverse((o) => { if (o.name !== 'lotFloor' && o.name !== 'lotGravel') return; const p = o.geometry.attributes.position, I = o.geometry.index.array, key = (v) => Math.round(p.getX(v) * 50) + ',' + Math.round(p.getZ(v) * 50); for (let q = 0; q < I.length; q += 3) for (const [a, b] of [[I[q], I[q + 1]], [I[q + 1], I[q + 2]], [I[q + 2], I[q]]]) { const A = key(a), B = key(b); if (A === B) continue; const k = A < B ? A + '|' + B : B + '|' + A; if (E.has(k)) E.set(k, null); else E.set(k, [p.getX(a), p.getY(a), p.getZ(a), p.getX(b), p.getY(b), p.getZ(b)]); } });
        for (const e of E.values()) if (e && path.nearest(e[0], e[2]).dist < 90) { const b = WP.length / 3; WP.push(e[0], e[1], e[2], e[3], e[4], e[5], e[0], e[1] - 0.9, e[2], e[3], e[4] - 0.9, e[5]); WI.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        if (WI.length) { const o = new THREE.Mesh(RP.geo(WP, WI), new THREE.MeshStandardMaterial({ color: 0x6b6a66, roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; o.name = 'lotEdge'; group.add(o); } }
      const all = RP.union(RP.grow(RP.union([...(sideRoads?.solid || []), ...solids, ...S(-RH, course.ribbon ? 0 : 0.3)]), 0.004)), gap = RP.open(RP.diff(RP.grow(RP.grow(all, 0.7), -0.7), all), 0.012, 0.01), road = RP.grow(RP.union([...(sideRoads?.union || []), ...S(-RH, 0)]), 0.12), G2 = RP.union(RP.grow(gap, 0.03)).filter((p) => p.length > 2), touch = RP.inter(G2, road).map((q) => { const v = q[0], w = q[q.length >> 1]; return [(v.X + w.X) / 2, (v.Y + w.Y) / 2, v]; }), onR = new Set(G2.filter((p) => { let a = 1e15, b = -1e15, c = 1e15, d = -1e15; for (const v of p) { a = Math.min(a, v.X); b = Math.max(b, v.X); c = Math.min(c, v.Y); d = Math.max(d, v.Y); } return touch.some(([, , v]) => v.X >= a - 2 && v.X <= b + 2 && v.Y >= c - 2 && v.Y <= d + 2 && RP.near(p, v)); })), isRoad = (p) => onR.has(p); /* 한꺼번에 겹쳐 보고 조각마다 나눔 — 조각 하나마다 찻길 전체와 겹쳐 봐서 큰 코스에서 15초 걸렸음 */
    const lv = (x, z) => { const [e, y] = ex(x, z); return e < 1.3 || !sideRoads?.surf ? y + 0.118 : e < 4.5 ? y + 0.1 + (sideRoads.surf(x, z) - y - 0.1) * smoothstep(1.3, 4.5, e) : sideRoads.surf(x, z) + 0.012; };
    /* 찻길에 닿은 조각은 찻길 높이, 인도끼리만 닿은 조각(모퉁이 안쪽)은 인도 높이. 옆면은 땅속까지 */
    for (const [A, up] of [[G2.filter(isRoad), 0], [G2.filter((p) => !isRoad(p)), course.ribbon ? 0 : 0.13]]) { const M = RP.mesh(A, (x, z) => lv(x, z) + up, { L: 1.5, wall: 1.6 }); if (M.I.length) for (const [p, i, nn] of [[M.P, M.I, 'gutter'], [M.W, M.WI, 'gutterEdge']]) { const o = new THREE.Mesh(RP.geo(p, i), new THREE.MeshStandardMaterial({ color: 0x8f8d86, roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; o.name = nn; group.add(o); } } }; }

  const kr = !!terr && course.real && course.country === 'KR';
  const bldgLo = (course.roadHalf || 4) <= 2 ? course.roadHalf + 2.8 : 0;
  let osmFeats = kr && osmB ? osmFeatures(osmB) : null; applyBldgFix(osmFeats, course.bldgFix);
  /* 눈에 띄는 건물(코스에서 정함): 그 자리의 상자 건물을 빼고 모양을 따로 지음. landmarks: [{ at: [경도, 위도], kind: 'colonnade', h }]
     colonnade = 기둥이 둘러선 넓은 지붕 건물(국립극장 해오름극장 — 출발점 정면, 현장 사진). 건물 자리·크기는 OSM 바닥 모양에서 가져옴 */
  const marks = [], cen = (f) => { let x = 0, z = 0; for (const [lo, la] of f.rings[0]) { const q = path.ll(lo, la); x += q[0]; z += q[1]; } return [x / f.rings[0].length, z / f.rings[0].length]; };
  const inMark = (f) => { const [x, z] = cen(f); if (marks.some((m) => Math.hypot(x - m.x, z - m.z) < m.r)) return true; const nr = path.nearest(x, z), d = nr.i * path.step; return (course.bldgClear || []).some(([a, b, r]) => d >= a && d <= b && nr.dist < r); }; /* bldgClear: [[시작, 끝, 거리]] — 현장 사진에 없는데 길 바로 옆에 서는 건물을 뺌 */
  for (const L of (osmFeats && course.landmarks) || []) {
    const [lx, lz] = path.ll(L.at[0], L.at[1]); let best = null, bd = 30; for (const f of osmFeats) { const [x, z] = cen(f), d = Math.hypot(x - lx, z - lz); if (d < bd) { bd = d; best = f; } }
    if (!best) continue;
    const ring = best.rings[0].map(([lo, la]) => path.ll(lo, la)); let ei = 0, el = 0; for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > el) { el = l; ei = k; } }
    const a = ring[ei], b = ring[(ei + 1) % ring.length], ux = (b[0] - a[0]) / el, uz = (b[1] - a[1]) / el; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of ring) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, W = u1 - u0, D = v1 - v0, cx = cu * ux - cv * uz, cz = cu * uz + cv * ux, H = L.h || 20; let gy = 1e9; for (const [x, z] of ring) gy = Math.min(gy, groundAt(x, z).y);
    const g = new THREE.Group(); g.position.set(cx, gy - 0.5, cz); g.rotation.y = Math.atan2(-uz, ux);
    const stone = new THREE.MeshStandardMaterial({ color: 0xd8d0bd, roughness: 0.85 }), glass = new THREE.MeshStandardMaterial({ color: 0x5a6670, roughness: 0.3, metalness: 0.4 }), box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
    const IN = 4.5; /* 기둥 줄에서 벽까지 들여 넣은 깊이 */
    box(W - IN * 2, H - 1.5, D - IN * 2, glass, 0, (H - 1.5) / 2, 0); box(W + 3, 2.4, D + 3, stone, 0, H - 0.3, 0); box(W + 1, 1.2, D + 1, stone, 0, 0.6, 0); /* 안쪽 벽(어두운 유리) · 넓은 지붕 · 기단 */
    const cols = [], nu = Math.max(2, Math.round(W / 5.5)), nv = Math.max(2, Math.round(D / 5.5));
    for (let k = 0; k <= nu; k++) for (const sv of [-1, 1]) cols.push([-W / 2 + (W * k) / nu, (sv * D) / 2]);
    for (let k = 1; k < nv; k++) for (const su of [-1, 1]) cols.push([(su * W) / 2, -D / 2 + (D * k) / nv]);
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, H - 1.2, 1.1), stone, cols.length), m4 = new THREE.Matrix4(); cols.forEach(([x, z], k) => cm.setMatrixAt(k, m4.makeTranslation(x, (H - 1.2) / 2 + 1.2, z))); cm.castShadow = true; g.add(cm);
    group.add(g); marks.push({ x: cx, z: cz, r: Math.hypot(W, D) / 2 });
  }
  if (course.signature) group.add(buildSignatures(course.signature, path, groundAt, marks)); /* 하나씩 직접 지은 눈에 띄는 건물(signature.js) */
  const osmAll = osmFeats; if (osmFeats && (marks.length || course.bldgClear)) osmFeats = osmFeats.filter((f) => !inMark(f));
  // OSM 건물은 격자 칸마다 따로 만들어, 그 칸의 브이월드 건물이 오면 그 칸만 뺌
  const osmCells = new Map(); let osmCount = 0;
  if (osmFeats) {
    const by = new Map(); for (const f of osmFeats) { const k = cellKey(...f.rings[0][0]); if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
    const r4 = rng(4242); for (const [k, fs] of by) { const m = buildBuildings(fs, path, groundAt, r4, bldgLo); if (m) { group.add(m); osmCells.set(k, m); osmCount += m.userData.count; } }
  }
  const taken0 = osmAll ? footprintGrid(osmAll, path, 6) : null;
  const taken = sideRoads ? (x, z, r) => (taken0 ? taken0(x, z, r) : false) || sideRoads.hit(x, z, Math.min(r || 0, 3)) : taken0; /* 나무·가짜 건물은 건물 자리와 갈림길을 함께 피함 */
  const parked = kr && osmB?.p ? buildParkedCars(group, course.parkSkip ? osmB.p.filter((r) => !course.parkSkip.some(([lo, la]) => Math.abs(r[0] / 1e6 - lo) < 0.0012 && Math.abs(r[1] / 1e6 - la) < 0.0012)) : osmB.p, path, (x, z) => ({ y: seenY(x, z) }), taken0, rng(5151), { minRoad: course.parkMinRoad }) : null; // 지상 주차장의 차 (cars.js)
  /* 밭(course.fields: [{ poly }]) — 이랑과 고랑이 번갈아 보이는 흙밭. 항공사진에서 밭인데 맨 모래땅이던 자리(2026-12-24) */
  for (const F of (path.proj && course.fields) || []) { const R = F.poly.map(([lo, la]) => path.ll(lo, la)), V = [], K = [], I2 = [], ins = (x, z) => { let c = false; for (let i = 0, k = R.length - 1; i < R.length; k = i++) if ((R[i][1] > z) !== (R[k][1] > z) && x < (R[k][0] - R[i][0]) * (z - R[i][1]) / (R[k][1] - R[i][1]) + R[i][0]) c = !c; return c; };
    const [dx, dz] = F.dir, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, mx = R.reduce((q, r) => q + r[0], 0) / R.length, mz = R.reduce((q, r) => q + r[1], 0) / R.length;
    for (let b = -60; b <= 60; b += 1.4) { const crop = F.crop && Math.floor((b + 60) / 14) % 3 === 1; let prev = -1; for (let a = -70; a <= 70; a += 2.4) { const x = mx + ux * a - uz * b, z = mz + uz * a + ux * b; if (!ins(x, z) || (sideRoads?.yAt?.(x, z)?.[1] > 0.3)) { prev = -1; continue; } const k0 = V.length / 3, y = seenY(x, z);
      for (const [o, h, s] of [[-0.7, 0.03, 0.62], [-0.32, 0.3, 1], [0.32, 0.3, 1], [0.7, 0.03, 0.62]]) { V.push(x - uz * o, y + h, z + ux * o); const c = crop && h > 0.1 ? [0.36, 0.45, 0.22] : [0.47, 0.36, 0.25]; K.push(c[0] * s, c[1] * s, c[2] * s); }
      if (prev >= 0) for (let q = 0; q < 3; q++) I2.push(prev + q, k0 + q, prev + q + 1, prev + q + 1, k0 + q, k0 + q + 1); prev = k0; } }
    if (I2.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I2); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'field'; group.add(m); } }
  /* 주차장 바닥(2026-12-24 무무 님 「빈 땅 채우기」): 차만 서 있고 바닥이 모래땅이라 넓은 공터로 보였음 → 아스팔트 면 + 흰 칸 선. 흙 주차장(course.dirtLots: 정방향 m 구간)은 그대로 */
  if (parked && course.flatLots) { const LP = [], LI = [], WP = [], WI = [], isDirt = (P, set = course.dirtLots) => { const nr = path.nearest((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2), d = nr.i * path.step; return nr.dist < 60 && fwdR(set || []).some(([a, b]) => d >= a && d <= b); }, dirt = parked.polys.map((P) => isDirt(P)), GP = [], GI = [], grav = parked.polys.map((P) => isDirt(P, course.gravelLots)); /* 자갈 주차장: 밝은 바닥, 칸 선 없음 */
    const yAt = (x, z) => { const q = lotPlane(x, z); return Math.max(q && q[1] > 0.9 ? q[0] : -1e9, seenY(x, z)); };
    parked.polys.forEach((P, k) => { if (dirt[k]) return; const LPq = grav[k] ? GP : LP, LIq = grav[k] ? GI : LI; const R = P.ring.slice(); if (R.length > 3 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) < 0.3) R.pop(); const memo = new Map(), vid = (x, z) => { const key = x.toFixed(2) + ',' + z.toFixed(2); let v = memo.get(key); if (v === undefined) { v = LPq.length / 3; LPq.push(x, yAt(x, z) + 0.08, z); memo.set(key, v); } return v; };
      const cut = (a, c, e, dep) => { const l = [Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(c[0] - e[0], c[1] - e[1]), Math.hypot(e[0] - a[0], e[1] - a[1])], mx = Math.max(...l); if (mx < 3 || dep > 14) { const up = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) < 0; up ? LIq.push(vid(...a), vid(...c), vid(...e)) : LIq.push(vid(...a), vid(...e), vid(...c)); return; } /* 가장 긴 변을 반으로 — 땅 높낮이를 따라가게 3 m 아래로 잘게 */
        const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (l[0] === mx) { const h = m(a, c); cut(a, h, e, dep + 1); cut(h, c, e, dep + 1); } else if (l[1] === mx) { const h = m(c, e); cut(a, c, h, dep + 1); cut(a, h, e, dep + 1); } else { const h = m(e, a); cut(a, c, h, dep + 1); cut(h, c, e, dep + 1); } };
      for (const [a, c, e] of THREE.ShapeUtils.triangulateShape(R.map(([x, z]) => new THREE.Vector2(x, z)), [])) cut(R[a], R[c], R[e], 0); });
    for (const [x, z, ux, uz, k] of parked.slots) { if (dirt[k] || grav[k] || path.nearest(x, z).dist < 3) continue; for (const s of [-1, 1]) { const mx = x + ux * s * 1.3, mz = z + uz * s * 1.3, b = WP.length / 3; for (const [a, c] of [[-0.05, -2.5], [0.05, -2.5], [-0.05, 2.5], [0.05, 2.5]]) { const px = mx + ux * a - uz * c, pz = mz + uz * a + ux * c; WP.push(px, yAt(px, pz) + 0.1, pz); } WI.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
    for (const [V, I2, col, nm, off] of [[LP, LI, 0x6a6b6c, 'lotFloor', -1], [GP, GI, 0xa9a59b, 'lotGravel', -1], [WP, WI, 0xe4e4e0, 'lotLines', -2]]) if (I2.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(V.map((_, q) => q % 3 === 1 ? 1 : 0), 3)); g.setIndex(I2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off })); m.receiveShadow = true; m.name = nm; group.add(m); }
  }
  /* 길가 주차 칸(course.curbPark — 2026-12-24 현장 자료 북쪽 해안로 3.1 km: 호수 반대쪽 차로 가장자리에 비스듬한 주차 칸이 줄지어 있고 차가 서 있음): 코스 가장자리 바깥 depth m 띠를 40 m 토막 주차장으로 만들어 차를 채움 */
  const curbIn = (i, sg) => { const C3 = course.curbPark; if (!C3) return false; const d = i * path.step; return C3.sideOf?.[i] === sg && fwdR(C3.ranges).some(([a, b]) => d >= a && d <= b); };
  if (kr && course.curbPark) { const C3 = course.curbPark, lots2 = []; C3.sideOf = new Int8Array(n + 1);
    for (const [a, b] of fwdR(C3.ranges)) for (let d = a; d < b; d += 40) { const i = Math.min(n, Math.round(d / path.step)), j = Math.min(n, Math.round(Math.min(b, d + 38) / path.step)); let sx = path.z[Math.min(n, i + 1)] - path.z[Math.max(0, i - 1)], sz = -(path.x[Math.min(n, i + 1)] - path.x[Math.max(0, i - 1)]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      let lake = 0; for (const s2 of [1, -1]) for (const q of [10, 20, 30, 40]) { const LL = lakes.length && lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q); if (!lake && LL && !LL.sea) lake = s2; } const sg = -(lake || 1);
      for (let k = i; k <= j; k++) C3.sideOf[k] = sg;
      const ring = []; for (const [kk, oo] of [[i, 0.3], [j, 0.3], [j, C3.depth || 5.2], [i, C3.depth || 5.2]]) { const h0 = STREET.roadHalf + (path.extra ? path.extra[kk] : 0) + oo; let tx = path.z[Math.min(n, kk + 1)] - path.z[Math.max(0, kk - 1)], tz = -(path.x[Math.min(n, kk + 1)] - path.x[Math.max(0, kk - 1)]); const tl = Math.hypot(tx, tz) || 1; ring.push(path.lonlat(path.x[kk] + tx / tl * sg * h0, path.z[kk] + tz / tl * sg * h0)); }
      const r = [Math.round(ring[0][0] * 1e6), Math.round(ring[0][1] * 1e6)]; for (let k = 1; k < 4; k++) r.push(Math.round(ring[k][0] * 1e6) - Math.round(ring[k - 1][0] * 1e6), Math.round(ring[k][1] * 1e6) - Math.round(ring[k - 1][1] * 1e6)); lots2.push(r); }
    buildParkedCars(group, lots2, path, groundAt, null, rng(5252), { minRoad: 0.3, oneRow: true });
    if (RIB) { const P = [], I2 = [], WP = [], WI = []; /* 길가 주차 칸 바닥과 칸 선(차가 모래 위에 서 있었음) */ for (const [a, b] of fwdR(C3.ranges)) { let prev = -1; for (let d = a; d <= b; d += path.step) { const i = Math.min(n, Math.round(d / path.step)), sg = C3.sideOf[i]; if (!sg) { prev = -1; continue; } const [sx, sz] = ribN(i), h0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0), k = P.length / 3; for (const o of [h0 - 0.05, h0 + (C3.depth || 5.2) + 0.05]) P.push(path.x[i] + sx * sg * o, path.y[i] + (o < h0 ? 0.1 : 0.06), path.z[i] + sz * sg * o); if (prev >= 0) sg > 0 ? I2.push(prev, prev + 1, k, prev + 1, k + 1, k) : I2.push(prev, k, prev + 1, prev + 1, k, k + 1); prev = k;
        if (Math.round((d - a) / path.step) % 1 === 0 && prev >= 0) { const w = WP.length / 3, tx = -sz * sg, tz = sx * sg; for (const [o, t] of [[h0 + 0.2, -0.05], [h0 + 0.2, 0.05], [h0 + (C3.depth || 5.2) - 0.2, -0.05], [h0 + (C3.depth || 5.2) - 0.2, 0.05]]) WP.push(path.x[i] + sx * sg * o + tx * t, path.y[i] + 0.12, path.z[i] + sz * sg * o + tz * t); if (i % 5 < 2 || true) if ((i * path.step) % 2.6 < path.step) WI.push(w, w + 1, w + 2, w + 1, w + 3, w + 2); } } }
      for (const [V, K2, c] of [[P, I2, 0x6a6b6c], [WP, WI, 0xe4e4e0]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(V.map((_, q) => q % 3 === 1 ? 1 : 0), 3)); for (let q = 0; q < K2.length; q += 3) { const [A, B, C] = [K2[q], K2[q + 1], K2[q + 2]].map((v) => [V[v * 3], V[v * 3 + 2]]); if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0) { const t = K2[q + 1]; K2[q + 1] = K2[q + 2]; K2[q + 2] = t; } } g.setIndex(K2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'curbFloor'; group.add(m); } } }
  /* 버스 주차장(streetExtras.lot) 위인가 — 나무·덤불·풀이 아스팔트를 뚫고 섰음(남산 1.96 km, 2026-12-24) */
  const inBusLot = (x, z) => { const L = course.roadPoly && course.streetExtras?.lot; if (!L) return false; const q = path.nearest(x, z), d = q.i * path.step, a = Math.max(0, q.i - 1), b = Math.min(path.n, q.i + 1), rt = (path.x[b] - path.x[a]) * (z - path.z[q.i]) - (path.z[b] - path.z[a]) * (x - path.x[q.i]) > 0; return L.some(([d0, d1, key, wd]) => d > d0 - 2 && d < d1 + 2 && rt === (key === 'R') && q.dist < (course.roadHalf || 4) + wd + 1); };
  const onAsph2 = (x, z) => { const v = srLow(x, z); return v === 0.15 || v === 0.05; };
  const onWalk = (x, z) => { if (!street) return false; if (course.roadPoly && (onAsph2(x, z) || inBusLot(x, z))) return true; const nr = path.nearest(x, z); return nr.dist < STREET.roadHalf + 0.2 + 3.6 + 0.6 && (street.mask.L[nr.i] || street.mask.R[nr.i]); }; // 인도 위인가

  const underB0 = course.bridges ? bridgeCells(course.bridges, path) : null, clearR = (course.clear || []).map(([a, b, r]) => [...path.ll(a, b), r]), underBridge = underB0 || FR ? (x, z) => (underB0 && underB0(x, z)) || (FR && inFields(FR, x, z)) || clearR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r) : null; if (course.bridges && terr) group.add(buildBridges(course.bridges, path, groundAt, lakeAt, STREET.roadHalf));
  if (terr && course.walls) { const w = buildWalls(course.walls, path, STREET.roadHalf, fwdR, BKrev); group.add(w.group); if (course.rocks) { const k = buildRocks(course.rocks, path, STREET.roadHalf, fwdR, BKrev); group.add(k.group); w.ivy.push(...k.ivy); } if (w.ivy.length) { const tint = { spring: 0x6f9a48, summer: 0x3f7a35, autumn: 0x9a5a34, winter: 0x6e5a45 }, iv = ivyMesh(w.ivy, 0xffffff), tn = (se) => iv.material.color.setHex(tint[se] || 0x3f7a35); tn(SEASON); SEASON_HOOKS.add(tn); hooks.push(tn); group.add(iv); } }
  if (terr && course.strips) group.add(buildStrips(course.strips, path, STREET.roadHalf, fwdR, BKrev));
  if (terr && course.posts) { const g = buildPosts(course.posts, path, STREET.roadHalf, fwdR, BKrev); if (g) group.add(g); }
  if (terr && course.stairs) group.add(buildStairs(course.stairs, path, STREET.roadHalf, fwdR, BKrev));
  if (terr && course.gangway) group.add(buildGangway(course.gangway, path, path.y[BKrev ? 0 : path.n] + 0.115));
  if (terr && course.willows) { const L = [], put = (x, z, s) => { const sd = lakes.length ? shoreS(x, z)[0] : 99; if (sd < 1.2 || path.nearest(x, z).dist < STREET.roadHalf + 3.2 || (sideRoads?.yAt?.(x, z)?.[1] > 0.4) || clearR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + 1.5) || L.some((t) => Math.hypot(t[0] - x, t[2] - z) < 5.5)) return; L.push([x, groundObj(x, z) - 0.05, z, s]); };
    for (const [lo, la, s] of course.willows.at || []) put(...path.ll(lo, la), s); for (const W2 of course.willows.rows || []) for (const [a, b] of fwdR([W2.r])) for (let d = a, k = 0; d < b; d += W2.gap, k++) { const h2 = Math.abs(Math.sin(d * 12.9898 + 7.7) * 43758.5453) % 1, h3 = Math.abs(Math.sin(d * 78.233 + 3.1) * 43758.5453) % 1, i = Math.min(n, Math.round((d + (h2 - 0.5) * W2.gap * 0.6) / path.step)), [sx, sz] = ribN(i), sg = ((W2.side === 'L') !== BKrev) ? 1 : -1, o = (course.roadHalf || 4) + W2.from + h3 * (W2.to - W2.from); put(path.x[i] + sx * sg * o, path.z[i] + sz * sg * o, 0.85 + h2 * 0.35); }
    group.add(buildWillows(L, hooks)); }
  for (const T of (terr && course.twins) || []) { /* 올 때는 이 길로(main.js laneAt 이 path.back 을 읽음): 코스 표본마다 갈라진 길까지 옆 거리 */
    const Q = T.pts.map(([a, b]) => path.ll(a, b)), O = new Float32Array(path.n + 1), K0 = new Float32Array(path.n + 1), i0 = path.nearest(...Q[0]).i, i1 = path.nearest(...Q[Q.length - 1]).i, lo = Math.min(i0, i1), hi = Math.max(i0, i1), at2 = (i) => { let b2 = 1e9; for (let k = 1; k < Q.length; k++) { const [ax, az] = Q[k - 1], [bx, bz] = Q[k], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((path.x[i] - ax) * dx + (path.z[i] - az) * dz) / (dx * dx + dz * dz || 1))); b2 = Math.min(b2, Math.hypot(path.x[i] - ax - dx * t, path.z[i] - az - dz * t)); } return b2; }; const m = Math.round(16 / path.step); for (let i = Math.max(0, lo - m); i <= Math.min(path.n, hi + m); i++) { O[i] = at2(Math.max(lo, Math.min(hi, i))); K0[i] = Math.min(1, Math.max(0, Math.min(i - lo + m, hi + m - i) / (m * 1.5))); } for (let r = 0; r < 6; r++) for (let i = lo - m + 1; i < Math.min(path.n, hi + m); i++) O[i] = (O[i - 1] + 2 * O[i] + O[i + 1]) / 4; path.back = { o: O, k: K0 };
    group.add(buildTwin(Q, path, T.half, mkRoadMat(roadTextureFor({ ...roadRules(course), ...T.skin })))); }
  for (const T of (terr && course.tunnels) || []) group.add(buildTunnel(T, path, STREET.roadHalf, fwdR, BKrev));
  if (FR) group.add(buildFields(FR, (x, z) => { const g = groundAt(x, z); return g.y + detailAt(x, z, g); }, [path.x[BKrev ? 0 : path.n], path.z[BKrev ? 0 : path.n]]));
  for (const [at, L] of terr && course.lead ? [[BKrev ? path.n : 0, course.lead.start], [BKrev ? 0 : path.n, course.lead.end]] : []) if (L) { const P = L.map(([a, b]) => path.ll(a, b)); P[0] = [path.x[at], path.z[at]]; const lg = buildLead(P, path.y[at] + 0.119, STREET.roadHalf, (x, z) => { const g = groundAt(x, z); return g.y; }, { road: roadMats[at === 0 ? Math.min(1, roadMats.length - 1) : roadMats.length - 1] }); group.add(lg); }
  // 나무
  const count = th.trees;
  const leafy = BROADLEAF[thName] ?? 0; // 산악 코스는 침엽수만
  // 실사 나무 사진판(임포스터)이 있으면 그것으로, 없으면 예전 도형 나무로
  const PINE = course.country === 'KR' ? ['pine_a', 'pine_b', 'pine_c'].filter((k) => IMP[k]) : []; // 국내 코스 침엽수는 한국 소나무(코드로 만들어 구운 사진판, 2026-12-02)
  const CONIF = PINE.length ? PINE : ['fir_a', 'fir_b', 'fir_c'].filter((k) => IMP[k]), KB = course.country === 'KR' ? ['broad_c', 'broad_d'].filter((k) => IMP[k]) : [], BROAD = KB.length ? KB : ['broad_a', 'broad_b'].filter((k) => IMP[k]); // 국내: 키 크고 가는 산길 활엽수(같은 뼈대의 잎 진 나무와 짝)
  const useImp = CONIF.length > 0, impMesh = {}, impN = {};
  const cap = (street?.mask.park ? count * 3 : count) + (course.denseForest ? 17000 : 0); // 공원길 숲 띠를 따로 심을 자리
  for (const k of [...CONIF, ...BROAD]) { impMesh[k] = impostorTrees(k, cap, TIME); impN[k] = 0; }
  const fm = new THREE.InstancedMesh(pineGeo(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), useImp ? 1 : count);
  const bm2 = new THREE.InstancedMesh(broadGeo(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), useImp ? 1 : count);
  const tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x5b4230, roughness: 1 }), useImp ? 1 : count * 2);
  let nPine = 0, nBroad = 0;
  let placed = 0, tries = 0;
  const treeRefs = []; // [사진판 종류, 번호, x, z] — 브이월드 건물이 늦게 오면 그 안에 든 나무를 숨기려고
  const kindHash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
  let treeSeq = 0;
  const putTree = (x, z, sc, yAt, forceBroad, kind, maxH) => {
    { const lw = srLow(x, z); if (lw === 0.15 || lw === 0.05) return; } /* 합친 찻길 아스팔트 위에는 나무 없음(1.32 km 교차로 한가운데 서 있었음) */
    if (inBusLot(x, z) || underBridge?.(x, z)) return; /* 버스 주차장 안·다리와 고가 밑에는 나무 없음 */
    if (course.flatLots && parked && parked.inLot(x, z)) return; /* 주차장 안에는 나무 없음 */
    if (LOW_DETAIL && yAt === undefined && (treeSeq++ & 1)) return; /* 낮음: 숲 나무는 하나 걸러 하나 */
    const h = yAt ?? groundObj(x, z), broad = forceBroad ?? rand() < leafy; // forceBroad: true 활엽수, false 침엽수, 빈칸이면 테마 비율
    quat.setFromAxisAngle(up, rand() * 6.28);
    if (useImp) { // 실제 크기: 침엽수 9~17 m(소나무 9~15 m), 활엽수 7~12 m
      const list = broad && BROAD.length ? BROAD : CONIF, k = list[Math.floor(rand() * list.length)], I = IMP[k];
      const tall = (list === CONIF ? 9 + (PINE.length ? 6 : 8) * Math.min(1, (sc - 0.7) / 0.8) : (KB.length ? 11 : 7) + (KB.length ? 6 : 5) * Math.min(1, (sc - 0.7) / 0.8)) * (0.9 + rand() * 0.2), f = Math.min(tall, maxH ?? 99) / I.H;
      s.set(f, f * (0.92 + rand() * 0.16), f); m.compose(new THREE.Vector3(x, h - 0.15, z), quat, s);
      tint.setRGB(1, 1, 1).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.1);
      if (impN[k] >= impMesh[k].instanceMatrix.count) return;
      impMesh[k].setMatrixAt(impN[k], m); impMesh[k].setColorAt(impN[k], tint); if (yAt == null) treeRefs.push([k, impN[k], x, z]);
      // 나무 종류(계절마다 다르게 변함): 가로수는 은행나무, 그 밖의 활엽수는 국내 코스에서 벚나무 20 %·단풍나무 25 %·참나무 55 % (Claude 판단)
      const kh = kindHash(x, z), kd = list === CONIF ? 0 : kind ?? (!kr ? KIND.oak : kh < 0.2 ? KIND.cherry : kh < 0.45 ? KIND.maple : KIND.oak);
      impMesh[k].geometry.attributes.aKind.setX(impN[k], kd); impN[k]++; placed++; return;
    }
    if (placed >= count) return;
    const sy = sc * (0.8 + rand() * 0.5);
    s.set(sc, sy, sc);
    m.compose(new THREE.Vector3(x, h - 0.3, z), quat, s);
    tint.setHex(th.treeTint[Math.floor(rand() * th.treeTint.length)]).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08);
    if (broad) { tint.offsetHSL(0.03, 0.05, 0.06); bm2.setMatrixAt(nBroad, m); bm2.setColorAt(nBroad, tint); nBroad++; }
    else { fm.setMatrixAt(nPine, m); fm.setColorAt(nPine, tint); nPine++; }
    s.set(sc, sy * (broad ? 3.2 : 3.6), sc); m.compose(new THREE.Vector3(x, h - 0.3, z), quat, s); tm.setMatrixAt(placed, m);
    placed++;
  };
  if (th.rowTrees) { // 가로수
    for (let i = 0; i < n && placed < count * 0.5; i += 6) {
      const i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i], sz = -(path.x[i1] - path.x[i]); const l = Math.hypot(sx, sz) || 1;
      for (const sgn of [-1, 1]) putTree(path.x[i] + (sx / l) * 11 * sgn, path.z[i] + (sz / l) * 11 * sgn, 0.75);
    }
  }
  // 국내 시가지 가로수: 인도 바깥쪽 가장자리 0.7 m 안(나무 그늘이 차도로 덜 넘어오게), 모양마다 간격(회색 보도 8 m — 현장 사진 장충단로 은행나무), 가로등 6 m 안은 건너뜀
  if (street && kr) {
    for (const [key, sg] of [['L', 1], ['R', -1]]) {
      const lampI = street.lampAt[key], near6 = 6 / path.step; let next = 0;
      for (let i = 0; i <= n; i++) {
        const st = street.mask[key][i], T = STYLES[st]; if (!st || !T.trees) continue;
        if (i * path.step < next) continue; next = i * path.step + T.trees;
        if (lampI.some((li) => Math.abs(li - i) < near6)) continue;
        const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1;
        const d = STREET.roadHalf + 0.2 + T.w - 0.7, x = path.x[i] + (sx / l) * d * sg, z = path.z[i] + (sz / l) * d * sg;
        if (taken && taken(x, z, 0)) continue;
        putTree(x, z, 0.75 + rand() * 0.2, path.y[i] + 0.12 + T.curb, true, KIND.ginkgo);
      }
    }
  }
  // 벚나무 줄(course.cherryRow — 2026-12-20 강릉 경포호 「자전거·보행길 + 벚나무 줄」): 코스 양쪽 길가에 gap m 마다 엇갈려 심음.
  // 물 쪽에 걸린 나무는 아래 「물 위·물가 나무 거두기」가 뺌. ranges = [[시작 m, 끝 m]…] (없으면 코스 전체)
  for (const C of [].concat(course.cherryRow || [])) { /* 배열이면 구간마다 따로(roadOnly: 찻길이 나란한 쪽 띠에만 — 4.1 km 현장 자료, 2026-12-24) */
    const gap = C.gap || 10, off = STREET.roadHalf + (C.off ?? 2.2);
    for (const [a, b] of fwdR(C.ranges || [[0, path.n * path.step]])) for (const sg of [-1, 1]) for (let d = a + (sg > 0 ? 0 : gap / 2); d < b; d += gap) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1;
      const isLake = lakes.length && [6, 10, 14, 20].some((q) => lakeAt(path.x[i] + (sx / l) * sg * q, path.z[i] + (sz / l) * sg * q)), lw = isLake ? lakeWalkW(i) : landWalkW(i); /* 보도 위에 나무가 서지 않게 그쪽 보도 바깥으로 */
      const o = off + (lw ? Math.max(0, lw + 0.6 - (off - STREET.roadHalf)) : 0) + (path.extra ? path.extra[i] : 0) + rand() * 0.8, x = path.x[i] + (sx / l) * o * sg, z = path.z[i] + (sz / l) * o * sg;
      if (roadLiftAt(i) > 0.1 && !(lakes.length && [6, 10, 14, 20].some((q) => lakeAt(path.x[i] + (sx / l) * sg * q, path.z[i] + (sz / l) * sg * q)))) continue; /* 높은 찻길 쪽 나무는 둔덕 위에 따로(bankRoad) */
      if (C.roadOnly && sideRoads?.yAt && ![6, 9, 12, 15].some((q) => { const yq = sideRoads.yAt(path.x[i] + (sx / l) * sg * q, path.z[i] + (sz / l) * sg * q); return yq && yq[1] > 0.2; })) continue;
      if (path.nearest(x, z).dist < STREET.roadHalf + 1.2 || onPier(x, z, 0.8) || (C.strip ? ((taken0 && taken0(x, z, 0)) || sideRoads?.onCar(x, z, 0.4)) : (taken && taken(x, z, 0)))) continue; /* strip: 자전거길과 나란한 찻길 사이 띠(옆길 칸이 띠까지 덮어 다 빠졌음 — 2026-12-24) */
      if (C.pine && rand() < C.pine) putTree(x, z, 0.9 + rand() * 0.3, groundObj(x, z), false); /* 소나무 섞기(현장 자료 동·남쪽 둘레 — 큰 소나무가 벚나무 사이사이) */
      else putTree(x, z, 0.8 + rand() * 0.25, groundObj(x, z), true, KIND.cherry);
    }
  }
  // 띠 가로등(course.stripLamp — 2026-12-24 현장 자료 서쪽 경포로: 자전거길과 찻길 사이 띠에 회색 가로등이 찻길 쪽으로 팔을 뻗음): 찻길이 나란한 쪽에만
  const onAsph = (x, z) => !!(sideRoads?.union && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => RP.inside(sideRoads.union, x + a, z + b))); /* 합친 찻길 위인지(모퉁이 둥근 부분까지) */
  if (course.stripLamp && sideRoads) {
    const SL = course.stripLamp, LP2 = [];
    for (const [a, b] of fwdR(SL.ranges)) for (let d = a; d < b; d += SL.gap || 30) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      for (const sg of [-1, 1]) { let road = false; for (const q of [6, 9, 12, 15]) { const yq = sideRoads.yAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q); if (yq && yq[1] > 0.2) { road = true; break; } } if (SL.side) road = sg === ((SL.side === 'L') !== (course.dir === 'rev') ? 1 : -1); if (!road) continue;
        const o = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + (SL.off ?? 1.9), x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o; if (sideRoads.onCar(x, z, 0.15) || onAsph(x, z)) continue; LP2.push([x, groundObj(x, z), z, Math.atan2(sx * sg, sz * sg)]); } }
    if (LP2.length) { const slim = SL.slim, gm = new THREE.MeshStandardMaterial({ color: slim ? 0x34383c : 0xb4b9bd, roughness: 0.45, metalness: 0.3 }), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      const pole = new THREE.InstancedMesh((slim ? new THREE.CylinderGeometry(0.06, 0.08, 5.4, 8).translate(0, 2.7, 0) : new THREE.CylinderGeometry(0.09, 0.14, 8, 8).translate(0, 4, 0)), gm, LP2.length), arm = new THREE.InstancedMesh((slim ? new THREE.BoxGeometry(0.06, 0.05, 0.6).translate(0, 5.38, 0.25) : new THREE.BoxGeometry(0.1, 0.1, 2.2).translate(0, 7.9, 1.1)), gm, LP2.length), head = new THREE.InstancedMesh((slim ? new THREE.BoxGeometry(0.2, 0.07, 0.85).rotateX(-0.12).translate(0, 5.42, 0.75) : new THREE.BoxGeometry(0.36, 0.14, 0.8).translate(0, 7.85, 2.2)), slim ? gm : new THREE.MeshStandardMaterial({ color: 0xd8dcdf, emissive: 0xfff0c8, emissiveIntensity: 0.15 }), LP2.length);
      LP2.forEach(([x, y, z, ry], k) => { q4.setFromAxisAngle(up, ry); m4.compose(new THREE.Vector3(x, y, z), q4, one); pole.setMatrixAt(k, m4); arm.setMatrixAt(k, m4); head.setMatrixAt(k, m4); });
      for (const o of [pole, arm, head]) { o.name = 'stripLamp'; o.castShadow = o === pole; group.add(o); } }
  }
  // 경계수(course.hedge — 2026-12-21 무무 님 현장 자료 비교 「도로와 자전거길 사이에 경계수가 분명 있다」): 코스와 나란한 찻길(옆길) 쪽에만,
  // 길 가장자리에서 off m 밖에 낮은 생울타리(높이 0.7 m·폭 0.8 m, 늘푸른 회양목 빛). 옆길이 가로지르는 자리(입구)는 비움. ranges = [[시작 m, 끝 m]…]
  for (const H of [].concat(course.hedge || [])) { if (!sideRoads) break;
    const off = STREET.roadHalf + (H.off ?? 1.0), seg = 2.0, pos = [];
    for (const [a, b] of fwdR(H.ranges || [[0, path.n * path.step]])) for (let d = a; d < b; d += seg) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      for (const sg of [-1, 1]) {
        let road = false; for (const q of [5, 8, 11, 14, 17, 20]) { const yq = sideRoads.yAt && sideRoads.yAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q); if (yq && yq[1] > 0.2) { road = true; break; } } /* 찻길(yAt 은 찻길만)만 — 보행로 옆에는 두지 않음 */
        if (!road && !H.any) continue; /* any: 찻길이 없어도(담장·잔디밭 앞 생울타리) */
        const oo = off + (path.extra ? path.extra[i] : 0), x = path.x[i] + sx * sg * oo, z = path.z[i] + sz * sg * oo;
        if ((sideRoads.gaps || []).some(([g0, g1]) => i >= g0 - 2 && i <= g1 + 2) || (taken0 && taken0(x, z, 0.5))) continue; /* 옆길 입구만 비움(hit 칸은 3 m 단위라 길가 전체가 걸렸음) */
        pos.push([x, z, Math.atan2(path.x[i1] - path.x[i0], path.z[i1] - path.z[i0])]);
      }
    }
    if (pos.length) {
      const hg = new THREE.CapsuleGeometry(0.42, seg - 0.4, 4, 10).rotateX(Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.33, 0), /* 둥근 덤불 띠(각진 상자였음 — 무무 님 사진) */ hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ color: 0x5b7a45, roughness: 0.95 }), pos.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), c4 = new THREE.Color();
      pos.forEach(([x, z, ry], k) => { q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry); m4.compose(new THREE.Vector3(x, (RIB ? seenY(x, z, 0.3) : groundObj(x, z)) - 0.05, z), q4, new THREE.Vector3(1, 0.9 + rand() * 0.2, 1)); hm.setMatrixAt(k, m4); hm.setColorAt(k, c4.setHex(0x5b7a45).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06)); });
      hm.castShadow = hm.receiveShadow = true; hm.name = 'hedge'; group.add(hm);
    }
  }
  // 물가 바윗돌(course.riprap — 현장 자료 남쪽 가운데: 자전거길 물가 쪽 가장자리에 둥근 바윗돌이 줄지어 있음): 물 쪽에서 물가 선을 찾아
  // 1.2 m 마다 바윗돌 1~2개(지름 0.5~1 m, 회색). ranges = 정방향 [[시작 m, 끝 m]…]
  if (course.riprap && lakes.length) {
    const RR = course.riprap, st = [];
    for (const [a, b] of fwdR(RR.ranges || [])) for (let d = a; d < b; d += 1.2) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      for (const sg of [1, -1]) { let edge = 0; for (let q = STREET.roadHalf + 0.6; q < 14; q += 0.3) if (lakeAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q)) { edge = q; break; }
        if (!edge || (lakeSideOf(i) && sg !== lakeSideOf(i))) continue; const k2 = 1 + (rand() < 0.5 ? 1 : 0);
        for (let k = 0; k < k2; k++) { const wq = RIB ? ribWater(i, sg) : null, q = STREET.roadHalf + lakeWalkW(i) + (path.extra ? path.extra[i] : 0) + (k && wq ? Math.max(1.2, Math.min(wq[0], 6) - 0.5) + rand() * 0.5 : 0.55 + k * 0.7 + rand() * 0.5), /* 둘째 돌은 물가 선에 */ /* 길 바로 옆(영상: 길 가장자리에 붙어 줄지음 — 물가 끝에 두니 갈대에 가려 안 보였음) */ x = path.x[i] + sx * sg * q + (rand() - 0.5) * 0.4, z = path.z[i] + sz * sg * q + (rand() - 0.5) * 0.4; st.push([x, z, 0.8 + rand() * 0.5]); } }
    }
    if (st.length) { const g = new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.62, 0.85), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xa29d92, roughness: 0.95, flatShading: true }), st.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), c4 = new THREE.Color();
      st.forEach(([x, z, sc], k) => { /* 돌은 화면에 보이는 땅(seenY)에 앉힘. groundObj(나무용: 둘레 최저 − 0.25 m)는 묻히고, 길 높이에 맞추면 물 쪽에서 공중에 떴음(무무 님 2026-12-24 「돌이 공중에 떠있는건 아니지 않아?」) */
        const y = seenY(x, z, sc * 0.5); q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28); m4.compose(new THREE.Vector3(x, y + sc * 0.06, z), q4, new THREE.Vector3(sc * 1.2, sc * 1.25, sc * 0.92)); /* 늘 땅(물속이면 물속 바닥)에 앉히고 3분의 1 넘게 박음. 수면에 맞춰 올리면 물에 뜬 돌이 됨(12-24 저녁 무무 님 지적) */ m.setMatrixAt(k, m4); m.setColorAt(k, c4.setHex(0xa29d92).offsetHSL(0, 0, (rand() - 0.5) * 0.14)); });
      m.castShadow = m.receiveShadow = true; m.name = 'riprap'; group.add(m); }
  }
  // 전망데크(course.viewDecks — 2026-03 「달빛품은 호수정원」 사진: 물가에서 물 위로 나온 네모·팔각 나무데크, 갈색 난간): 정방향 d m 의 물 쪽 물가에 놓음
  if (course.viewDecks && lakes.length) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e4c38, roughness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.9 });
    for (const V of course.viewDecks) {
      const [[a]] = fwdR([[V.d, V.d + 1]]); const i = Math.min(n, Math.round(a / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1);
      let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      let sg = 0, edge = 0; for (const s2 of lakeSideOf(i) ? [lakeSideOf(i)] : [1, -1]) for (let q = 3; q < 40 && !sg; q += 0.5) if (lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q)) { sg = s2; edge = q; }
      if (!sg) continue;
      const R = V.kind === 'oct' ? 3.6 : 2.6, ext = V.kind === 'oct' ? R : R * 0.8, q0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + lakeWalkW(i) + 0.25, cq = Math.max(edge + R * 0.55, q0 + ext + 0.6), /* 데크도 이음 판도 길 가장자리 밖에서만 — 판이 자전거길을 덮었음(2026-12-24) */ cx = path.x[i] + sx * sg * cq, cz = path.z[i] + sz * sg * cq, wet = lakeAt(cx, cz), y = Math.max(groundObj(path.x[i] + sx * sg * (edge - 1), path.z[i] + sz * sg * (edge - 1)), wet ? wet.level : 0) + 0.55, ry = Math.atan2(sx * sg, sz * sg);
      const g = new THREE.Group(); g.position.set(cx, y, cz); g.rotation.y = ry; g.name = 'viewDeck';
      const floor = V.kind === 'oct' ? new THREE.CylinderGeometry(R, R, 0.18, 8) : new THREE.BoxGeometry(R * 2, 0.18, R * 1.6); const fm = new THREE.Mesh(floor, wood); fm.receiveShadow = fm.castShadow = true; g.add(fm);
      /* 기둥(물속까지)·난간: 둘레를 따라 1.2 m 마다, 물가 쪽 1칸은 드나드는 입구로 비움 */
      const ring = []; if (V.kind === 'oct') { for (let k = 0; k < 8; k++) { const t = (k + 0.5) / 8 * Math.PI * 2; ring.push([Math.sin(t) * R * 0.97, Math.cos(t) * R * 0.97]); } } else { const w = R * 0.97, h2 = R * 0.78; ring.push([-w, -h2], [-w, h2], [w, h2], [w, -h2]); }
      for (let k = 0; k < ring.length; k++) { const [x0, z0] = ring[k], [x1, z1] = ring[(k + 1) % ring.length], len = Math.hypot(x1 - x0, z1 - z0), mid = [(x0 + x1) / 2, (z0 + z1) / 2];
        if (Math.abs(Math.atan2(mid[0], mid[1])) > Math.PI * 0.8) continue; /* 물가 쪽(-z) 한 칸 비움 */
        const steps = Math.max(1, Math.round(len / 1.2)); for (let s2 = 0; s2 <= steps; s2++) { const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), dark); p2.position.set(x0 + (x1 - x0) * s2 / steps, 0.5, z0 + (z1 - z0) * s2 / steps); g.add(p2); }
        for (const hh of [0.5, 0.95]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), wood); bar.position.set(mid[0], hh, mid[1]); bar.rotation.y = Math.atan2(x1 - x0, z1 - z0); g.add(bar); } }
      for (const [px, pz] of [[-R * 0.6, -R * 0.5], [R * 0.6, -R * 0.5], [-R * 0.6, R * 0.5], [R * 0.6, R * 0.5]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6), dark); leg.position.set(px, -1.1, pz); g.add(leg); }
      /* 물가와 잇는 짧은 판 다리: 길 가장자리(q0)부터 데크 끝까지 */ const bl = cq - ext - q0 + 0.2, br = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.15, bl), wood); br.position.set(0, -0.02, -ext - bl / 2 + 0.2); br.receiveShadow = true; g.add(br);
      if (V.kind === 'oct' && useImp) putTree(cx, cz, 0.7, y, true, KIND.cherry); /* 팔각 데크 가운데 나무(사진) */
      group.add(g);
    }
  }
  // 길 색 입히기(course.tint: [{ color, op, ranges }]) — 아스팔트 결은 비치게 얇은 색 띠를 길 위에 얹음. 현장 자료: 돌 화단 옆은 붉은 갈색 포장
  for (const TN of course.tint || []) { const P3 = [], I3 = []; for (const [a, b] of fwdR(TN.ranges)) { let prev = -1;
      for (let i = Math.max(0, Math.round(a / path.step)); i <= Math.min(n, Math.round(b / path.step)); i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; const hw = STREET.roadHalf + (path.extra ? path.extra[i] : 0), b0 = P3.length / 3;
        for (const o of [hw, -hw]) P3.push(path.x[i] + sx * o, path.y[i] + 0.135, path.z[i] + sz * o); if (prev >= 0) I3.push(prev, prev + 1, b0, b0, prev + 1, b0 + 1); prev = b0; } }
    if (!I3.length) continue; const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g3.setIndex(I3); g3.computeVertexNormals();
    const tm3 = new THREE.Mesh(g3, new THREE.MeshStandardMaterial({ color: TN.color, transparent: true, opacity: TN.op ?? 0.5, roughness: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); tm3.receiveShadow = true; tm3.renderOrder = 1; tm3.name = 'roadTint'; group.add(tm3); }
  // 둥근 등 가로등(course.globeLamps: [{ d, side: 'lake'|'land', off }]) — 붉은 갈색 기둥에 흰 둥근 등 두 개(현장 자료)
  if (course.globeLamps && lakes.length) { const L4 = []; for (const V0 of course.globeLamps) for (const mv of [0, 3, -3, 6, -6, 9, -9, 12, -12]) { const V = { ...V0, d: V0.d + mv }; const [[a]] = fwdR([[V.d, V.d]]), i = Math.min(n, Math.round(a / path.step)), i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      const lk = [6, 10, 14, 20].some((q) => lakeAt(path.x[i] + sx * q, path.z[i] + sz * q)) ? 1 : -1, sg = V.side === 'lake' ? lk : -lk, o = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + (V.side === 'lake' ? lakeWalkW(i) : 0) + (V.off ?? 0.9), x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o; if (onAsph(x, z)) continue; /* 옆길 입구에 걸리면 3 m 씩 비켜 세움 */ L4.push([x, seenY(x, z, 0.2) - 0.05, z, Math.atan2(sx, sz)]); break; }
    const br = new THREE.MeshStandardMaterial({ color: 0x7a3e28, roughness: 0.6, metalness: 0.2 }), gl = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, emissive: 0xffe8b0, emissiveIntensity: 0.25, roughness: 0.4 }), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const [geo, mat] of [[new THREE.CylinderGeometry(0.08, 0.13, 5.4, 10).translate(0, 2.7, 0), br], [new THREE.CylinderGeometry(0.17, 0.2, 0.5, 10).translate(0, 0.25, 0), br], [new THREE.BoxGeometry(0.07, 0.07, 1.5).translate(0, 5.2, 0), br], [new THREE.SphereGeometry(0.25, 14, 10).translate(0, 5.45, 0.7), gl], [new THREE.SphereGeometry(0.25, 14, 10).translate(0, 5.45, -0.7), gl]]) { const o = new THREE.InstancedMesh(geo, mat, L4.length); L4.forEach(([x, y, z, ry], k) => { q4.setFromAxisAngle(up, ry); m4.compose(new THREE.Vector3(x, y, z), q4, one); o.setMatrixAt(k, m4); }); o.castShadow = true; o.name = 'globeLamp'; group.add(o); } }
  // 길에서 바로 이어지는 물 위 나무 데크(course.piers: { d, w 길 따라 폭, out 물가에서 나간 길이 }) — 현장 자료 정방향 약 305 m
  for (const V of course.piers || []) { if (!lakes.length) break;
    const [[a]] = fwdR([[V.d, V.d]]), i = Math.min(n, Math.round(a / path.step)), i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    let sg = 0, edge = 0; for (const s2 of [1, -1]) for (let q = 3; q < 40 && !sg; q += 0.25) if (lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q)) { sg = s2; edge = q; }
    if (!sg) continue; const q0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + lakeWalkW(i) + 0.15, D = edge + (V.out || 7) - q0, wd = V.w || 12, wet = lakeAt(path.x[i] + sx * sg * (edge + 1), path.z[i] + sz * sg * (edge + 1)), y = path.y[i] + 0.06;
    const g = new THREE.Group(); g.position.set(path.x[i] + sx * sg * q0, y, path.z[i] + sz * sg * q0); g.rotation.y = Math.atan2(sx * sg, sz * sg); g.name = 'pier'; /* 안쪽 좌표: x = 길 따라, z = 물 쪽 */
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5138, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x3f2d22, roughness: 0.9 }), pale = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.9 });
    const np = Math.round(D / 0.3), pl = new THREE.InstancedMesh(new THREE.BoxGeometry(wd, 0.08, D / np - 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), np), m4 = new THREE.Matrix4(), c4 = new THREE.Color();
    for (let k = 0; k < np; k++) { m4.makeTranslation(0, -0.04, (k + 0.5) * D / np); pl.setMatrixAt(k, m4); pl.setColorAt(k, c4.setHex(0x7a5138).offsetHSL(0, 0, (rand() - 0.5) * 0.05)); } pl.receiveShadow = true; g.add(pl);
    const add = (gx, gy, gz, mat, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(gx, gy, gz), mat); o.position.set(x, yy, z); o.castShadow = true; g.add(o); };
    const low = (wet ? wet.level : y - 1) - y - 1.2; for (const x of [-wd / 2, wd / 2]) add(0.12, 0.22, D, dark, x, -0.18, D / 2); add(wd, 0.22, 0.12, dark, 0, -0.18, D);
    for (const [ax, az, bx, bz] of [[-wd / 2, 0.6, -wd / 2, D], [-wd / 2, D, wd / 2, D], [wd / 2, D, wd / 2, 0.6]]) { const L2 = Math.hypot(bx - ax, bz - az), k2 = Math.max(1, Math.round(L2 / 1.6)); for (let k = 0; k <= k2; k++) { const x = ax + (bx - ax) * k / k2, z = az + (bz - az) * k / k2; add(0.12, 0.95 - low, 0.12, dark, x, (0.95 + low) / 2, z); } for (const h of [0.45, 0.92]) add(Math.abs(bx - ax) || 0.08, 0.08, Math.abs(bz - az) || 0.08, dark, (ax + bx) / 2, h, (az + bz) / 2); }
    for (const x of [-wd * 0.22, wd * 0.22]) { add(1.8, 0.1, 0.5, pale, x, 0.45, D * 0.55); for (const s2 of [-0.7, 0.7]) add(0.12, 0.42, 0.4, pale, x + s2, 0.21, D * 0.55); }
    group.add(g); }
  // 돌 화단과 의자(course.planters: { ranges, off }) — 땅 쪽 길가에 화단(다듬은 돌 4.2 m + 낮은 관목)과 나무 의자를 번갈아. 현장 자료 정방향 345~395 m
  if (course.planters && lakes.length) { const PB = course.planters, bx = [], sb = [], be = [];
    for (const [a, b] of fwdR(PB.ranges)) for (let d = a, k = 0; d < b; d += k++ % 2 ? 2.6 : 5) { const len = k % 2 ? 1.8 : 4.2, i = Math.min(n, Math.round((d + len / 2) / path.step)), i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      const sg = [6, 10, 14, 20].some((q) => lakeAt(path.x[i] + sx * q, path.z[i] + sz * q)) ? -1 : 1, o = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + (PB.off ?? 0.5) + 0.6, x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o, y = seenY(x, z, k % 2 ? 0.7 : 0.6) - 0.02, ry = Math.atan2(sx * sg, sz * sg);
      if (sideRoads?.onCar?.(x, z, 0.8)) continue; if (k % 2) be.push([x, y, z, ry]); else { bx.push([x, y, z, ry]); for (let q = -4; q <= 4; q++) sb.push([x + Math.cos(ry) * q * 0.44, y + 0.62, z - Math.sin(ry) * q * 0.44]); } }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), c4 = new THREE.Color(), put = (geo, mat, list, nm) => { const o = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, ry], k) => { q4.setFromAxisAngle(up, ry); m4.compose(new THREE.Vector3(x, y, z), q4, one); o.setMatrixAt(k, m4); }); o.castShadow = o.receiveShadow = true; o.name = nm; group.add(o); };
    if (bx.length) { /* 층층이 쌓은 다듬은 돌 */ for (let r2 = 0; r2 < 4; r2++) put(new THREE.BoxGeometry(4.2 - (r2 % 2) * 0.05, r2 ? 0.145 : 0.645, 1.2 - (r2 % 2) * 0.05).translate(0, r2 ? 0.075 + r2 * 0.15 : -0.175, 0), new THREE.MeshStandardMaterial({ color: [0xb3a78f, 0x9c9180, 0xbcb09a, 0xa59a86][r2], roughness: 0.95 }), bx, 'planter');
      const s3 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), sb.length); sb.forEach(([x, y, z], k) => { q4.setFromAxisAngle(up, rand() * 6.28); m4.compose(new THREE.Vector3(x, y, z), q4, new THREE.Vector3(0.75, 0.55 + rand() * 0.15, 0.95)); s3.setMatrixAt(k, m4); s3.setColorAt(k, c4.setHex(0x5c5a36).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.08)); }); s3.castShadow = true; s3.name = 'planterBush'; group.add(s3); }
    if (be.length) { const wd = new THREE.MeshStandardMaterial({ color: 0x5b3a28, roughness: 0.85 }), dk = new THREE.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.7 }); put(new THREE.BoxGeometry(1.8, 0.08, 0.5).translate(0, 0.45, 0), wd, be, 'planterSeat'); put(new THREE.BoxGeometry(1.8, 0.42, 0.06).translate(0, 0.72, 0.26), wd, be, 'planterSeat'); for (const s2 of [-0.75, 0.75]) put(new THREE.BoxGeometry(0.08, 0.45, 0.46).translate(s2, 0.22, 0), dk, be, 'planterSeat'); } }
  // 언덕 돌담(course.hillWall — 2026-12-24 현장 자료 출발점 경포대 앞: 찻길 건너편이 풀 언덕이고 밑동에 돌 옹벽): 찻길이 나란한 쪽에서 찻길 바깥 끝을 찾아
  // 1 m 밖에 높이 h m 돌담 + 그 뒤로 올라가는 풀 비탈(폭 slope m, 높이 rise m)과 소나무. ranges = 정방향 [[시작 m, 끝 m]…]
  for (const HW of [].concat(course.hillWall || [])) { if (!HW.pathSide && !(sideRoads && sideRoads.yAt)) continue; /* 배열이면 구간마다 따로. pathSide: 찻길 없이 자전거길 바로 옆(땅 쪽) 돌 옹벽 — 현장 자료 2.9 km */
    const h = HW.h ?? 1.6, sw = HW.slope ?? 14, rise = HW.rise ?? 7, seg = 2.0, segs = [], prof = (t) => HW.berm ? (t < 0.6 ? rise * Math.sin(t / 0.6 * Math.PI / 2) : rise - (rise + h + 0.3) * ((t - 0.6) / 0.4)) : rise * Math.sin(t * Math.PI / 2); /* berm: 바깥 끝이 땅으로 내려오는 둔덕(뒤에 찻길이 있을 때) */
    for (const [a, b] of fwdR(HW.ranges || [])) for (let d = a; d < b; d += seg) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      for (const sg of [-1, 1]) {
        if (lakes.length && lakeAt(path.x[i] + sx * sg * 8, path.z[i] + sz * sg * 8)) continue;
        if (HW.pathSide && lakes.length && [12, 20, 30].some((q) => lakeAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q))) continue;
        let inRoad = false, edge = HW.pathSide ? STREET.roadHalf + (path.extra ? path.extra[i] : 0) + (HW.off ?? 1.2) - 1.0 : 0; if (!HW.pathSide) for (let q = 4; q < 40; q += 0.5) { const yq = sideRoads.yAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q), on = !!(yq && yq[1] > 0.2); if (on) inRoad = true; else if (inRoad) { edge = q; break; } }
        if (!edge) continue;
        /* pathSide: 옆 찻길까지 남은 폭 안에만(담 자리·둔덕 폭을 자리마다 맞춤 — 그냥 두니 둔덕이 찻길을 덮었음, 2026-12-24) */
        let oo = edge + 1.0, swi = sw; if (HW.pathSide) { const hw = STREET.roadHalf + (path.extra ? path.extra[i] : 0); let gap = 99; if (sideRoads?.onCar) for (let q = hw + 0.1; q < hw + 9; q += 0.1) if (sideRoads.onCar(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q)) { gap = q; break; }
          if (gap - hw < 0.9) continue; oo = Math.min(oo, gap - 0.45); swi = Math.max(0.25, Math.min(sw, gap - oo - 0.35)); }
        const x = path.x[i] + sx * sg * oo, z = path.z[i] + sz * sg * oo;
        if ((sideRoads.gaps || []).some(([g0, g1]) => i >= g0 - 1 && i <= g1 + 1) || (taken0 && taken0(x, z, 0.5))) continue;
        segs.push([x, z, sx * sg, sz * sg, Math.atan2(path.x[i1] - path.x[i0], path.z[i1] - path.z[i0]), d, sg, swi, i]);
      }
    }
    if (segs.length) {
      const wg = new THREE.BoxGeometry(0.6, h, seg + 0.1).translate(0, h / 2, 0), wm = new THREE.InstancedMesh(wg, new THREE.MeshStandardMaterial({ color: 0x8e8778, roughness: 0.98, map: TEX.rock || null }), segs.length);
      /* 비탈: 이어지는 돌담 위 가장자리 → 바깥 sw m·높이 +rise m 를 잇는 한 장의 띠(조각 쐐기는 계단처럼 보였음 — 2026-12-24 확인) */
      const vtx = [], col = [], idx = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), c4 = new THREE.Color(), K = 4;
      let prev = null;
      segs.forEach(([x, z, ox, oz, ry, d, sg, swi, pi], k) => {
        const y = HW.pathSide ? Math.max(groundObj(x, z), path.y[pi] - 0.1) : groundObj(x, z), kr = swi / sw; q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        m4.compose(new THREE.Vector3(x, y - 0.1, z), q4, HW.pathSide ? new THREE.Vector3(0.5, 0.8, 1) : new THREE.Vector3(1, 0.95 + rand() * 0.1, 1)); wm.setMatrixAt(k, m4);
        const base = vtx.length / 3;
        for (let j = 0; j <= K; j++) { const t = j / K, w = (HW.pathSide ? -0.12 : 0.3) + t * (swi + (HW.pathSide ? 0.42 : 0)), px = x + ox * w, pz = z + oz * w, py = Math.max(y + h - 0.1 + (HW.berm && t < 0.6 ? prof(t) * kr : HW.berm ? rise * kr - (rise * kr + h + 0.3) * ((t - 0.6) / 0.4) : prof(t)) + (j && j < K ? (rand() - 0.5) * 0.12 : 0), groundObj(px, pz) + (HW.berm && j === K ? -0.1 : 0.05)); vtx.push(px, py, pz); c4.setHex(0x7e8a55).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.06); col.push(c4.r, c4.g, c4.b); }
        if (prev && prev.sg === sg && Math.abs(prev.d - d) <= 2.6) for (let j = 0; j < K; j++) { const a0 = prev.base + j, a1 = a0 + 1, b0 = base + j, b1 = b0 + 1; if (sg > 0) idx.push(a0, a1, b0, a1, b1, b0); else idx.push(a0, b0, a1, a1, b0, b1); } /* 앞뒤 면을 같은 꼭짓점으로 겹쳐 넣으면 법선이 서로 지워져 매끈한 판처럼 보였음 — 한 면만 + DoubleSide */
        prev = { base, sg, d };
        if (useImp && k % (HW.berm ? 5 : 3) === 0 && swi > 1.2) { const t = 0.3 + rand() * 0.6, tx = x + ox * (0.3 + t * swi), tz = z + oz * (0.3 + t * swi); putTree(tx, tz, 0.8 + rand() * 0.4, y + h + prof(t) - 0.3, rand() < (HW.berm ? 0.8 : 0.4), rand() < 0.4 ? KIND.cherry : undefined); }
      });
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); rg.setIndex(idx); rg.computeVertexNormals();
      const smm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
      if (HW.pathSide) { /* 회색 막돌을 층층이 쌓은 낮은 담(영상 2.8~2.9 km) — 뒤 상자는 틈을 메우는 속 */
        const rows = Math.max(2, Math.round(h / 0.27)), N = segs.length * rows * 5, st = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), N); let q = 0;
        for (const [x, z, ox, oz, ry, , , , pi] of segs) { const y = Math.max(groundObj(x, z), path.y[pi] - 0.1), tx = -oz, tz = ox; for (let a = 0; a < rows; a++) for (let b = 0; b < 5; b++) { const u = (b + (a % 2) * 0.5 - 2.2) * 0.42 + (rand() - 0.5) * 0.08, w = -0.27 + rand() * 0.06;
          q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry + (rand() - 0.5) * 0.3); m4.compose(new THREE.Vector3(x + tx * u + ox * w, y + (a + 0.45) * h / rows, z + tz * u + oz * w), q4, new THREE.Vector3(0.3, h / rows * 1.2, 0.42 + rand() * 0.12)); st.setMatrixAt(q, m4); st.setColorAt(q, c4.setHex(0x6f6b62).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.14)); q++; } }
        st.castShadow = st.receiveShadow = true; st.name = 'hillStone'; group.add(st); wm.material.map = null; wm.material.color.setHex(0x5a5650); }
      wm.castShadow = wm.receiveShadow = smm.receiveShadow = true; wm.name = 'hillWall'; smm.name = 'hillSlope'; group.add(wm, smm);
    }
  }
  // 둑 위 찻길 옆(course.roadLift): 자전거길 → 낮은 막돌담 → 짧은 풀 비탈 → 산울타리·벚나무 띠 → 찻길. 현장 자료 확인(2026-12-24 무무 님 「돌담 위로 도로가 왜 있는거야?」 —
  // 찻길이 위에 있는 것은 실제와 같으나, 같은 높이에 너무 넓게 그려 울타리·나무 띠가 없어졌던 것)
  if (course.roadLift && sideRoads?.onCar) {
    const RL = course.roadLift, wallH = RL.wall ?? 0.85, rowsV = [], H = [], S = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), c4 = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), vtx = [], col = [], idx = []; let prev = -1, pd = 0, nTree = 3; const gapMemo = new Map(), gapAtD = (d) => { let v = gapMemo.get(d); if (v !== undefined) return v; v = null; if (d >= 0 && d <= n * path.step) { const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; const hw = STREET.roadHalf + (path.extra ? path.extra[i] : 0); for (const s2 of [1, -1]) for (let q = hw + 0.4; q < hw + 12 && !v; q += 0.2) if (sideRoads.onCar(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q)) v = [s2, q - hw]; } gapMemo.set(d, v); return v; };
    for (let d = 0; d <= n * path.step; d += 1) { const i = Math.min(n, Math.round(d / path.step)), L = roadLiftAt(i); if (L < 0.12) { prev = -1; continue; }
      const fi = Math.min(n - 1e-6, d / path.step), j = Math.floor(fi), f = fi - j, px = path.x[j] + (path.x[j + 1] - path.x[j]) * f, pz = path.z[j] + (path.z[j + 1] - path.z[j]) * f, py = path.y[j] + (path.y[j + 1] - path.y[j]) * f;
      const i0 = Math.max(0, i - 2), i1 = Math.min(n, i + 2); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; const hw = STREET.roadHalf + (path.extra ? path.extra[i] : 0);
      let sg = 0, gap = 0; for (const s2 of [1, -1]) for (let q = hw + 0.4; q < hw + 12 && !sg; q += 0.1) if (sideRoads.onCar(px + sx * s2 * q, pz + sz * s2 * q)) { sg = s2; gap = q; }
      { const G = []; for (let e = -12; e <= 12; e += 2) { const v = gapAtD(d + e); if (v && (!sg || v[0] === sg)) G.push(v); } if (G.length >= 6) { G.sort((a, b) => a[1] - b[1]); const md = G[G.length >> 1]; if (!sg || gap - hw < md[1] - 0.5) { sg = md[0]; gap = hw + md[1]; } } } /* 한두 자리만 좁거나 빈 곳은 앞뒤에 맞춰 담을 이음 */
      if (!sg || gap - hw < 0.8) { prev = -1; continue; }
      const ox = sx * sg, oz = sz * sg, top = sideRoads.topAt(px + ox * (gap + 0.3), pz + oz * (gap + 0.3)) ?? py + L, w0 = Math.max(hw + 0.45, Math.min(gap - 1.35, hw + 1.3)), h = Math.min(wallH, Math.max(0.1, top - py)), ry = Math.atan2(-oz, ox) + Math.PI / 2;
      const sec = [[w0, py - 0.25, 0x4d4a44], [w0 + 0.02, py + h - 0.06, 0x4d4a44], [w0 + 0.05, py + h - 0.04, 0x77714f], [Math.min(w0 + 0.55, gap - 0.4), top - 0.03, 0x7b7a4c], [gap - 0.2, top - 0.01, 0x8a7550], [gap - 0.19, top + 0.1, 0xa9a8a3], [gap - 0.02, top + 0.1, 0xa9a8a3], [gap, top - 0.1, 0xa9a8a3]], b0 = vtx.length / 3;
      for (const [w, y, c] of sec) { vtx.push(px + ox * w, y, pz + oz * w); c4.setHex(c).offsetHSL(0, 0, (rand() - 0.5) * 0.04); col.push(c4.r, c4.g, c4.b); }
      if (prev >= 0 && d - pd < 1.5) for (let k = 0; k < sec.length - 1; k++) idx.push(prev + k, b0 + k, prev + k + 1, prev + k + 1, b0 + k, b0 + k + 1);
      prev = b0; pd = d;
      const nr = Math.max(1, Math.round(h / 0.26)); for (let a = 0; a < nr; a++) for (let b = 0; b < 3; b++) { const u = (b + (a % 2) * 0.5 - 1.2) * 0.36 + (rand() - 0.5) * 0.06; S.push([px + ox * (w0 - 0.02) - oz * u, py + (a + 0.45) * h / nr - 0.03, pz + oz * (w0 - 0.02) + ox * u, ry + (rand() - 0.5) * 0.3, h / nr * 1.2, 0.36 + rand() * 0.12]); }
      if (L > RL.h * 0.35) { H.push([px + ox * Math.min(w0 + 0.55, gap - 0.55), top - 0.05, pz + oz * Math.min(w0 + 0.55, gap - 0.55), ry]); if (useImp && ++nTree >= 8) { nTree = 0; const wt = Math.min(w0 + 1.0, gap - 0.4); putTree(px + ox * wt, pz + oz * wt, 0.8 + rand() * 0.25, top - 0.1, true, KIND.cherry); } }
    }
    if (idx.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const bm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); bm.receiveShadow = true; bm.name = 'roadBank'; group.add(bm);
      const st = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), S.length);
      S.forEach(([x, y, z, ry, sy, sw], k) => { q4.setFromAxisAngle(up, ry); m4.compose(new THREE.Vector3(x, y, z), q4, new THREE.Vector3(sw, sy, 0.24)); st.setMatrixAt(k, m4); st.setColorAt(k, c4.setHex(0x6f6b62).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.14)); }); st.castShadow = st.receiveShadow = true; st.name = 'roadBankStone'; group.add(st);
      const hm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), H.length * 3); let q = 0;
      for (const [x, y, z, ry] of H) for (let b = 0; b < 3; b++) { const u = (b - 1) * 0.34; q4.setFromAxisAngle(up, ry + rand()); m4.compose(new THREE.Vector3(x + Math.cos(ry) * u, y + 0.42, z - Math.sin(ry) * u), q4, new THREE.Vector3(0.78, 1.0 + rand() * 0.1, 0.78)); hm.setMatrixAt(q, m4); hm.setColorAt(q++, c4.setHex(0x44592f).offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.07)); }
      hm.castShadow = hm.receiveShadow = true; hm.name = 'hedge'; group.add(hm);
    }
  }
  // 호숫가 난간(course.rail — 2026-12-21 현장 자료: 동쪽 다리 옆·북서쪽 경포로 호수 쪽에 붉은 갈색 나무 난간): 물 쪽에만, 길 가장자리에서 off m 밖. 기둥 2 m 마다 + 가로대 2줄
  for (const R2 of [].concat(course.rail || [])) { /* 배열이면 구간마다 따로(both: 양쪽) */
    const off = STREET.roadHalf + (R2.off ?? 0.6), posts = [], bars = [];
    for (const [a, b] of fwdR(R2.ranges || [])) { let prev = null, prev2 = null, psg = 0, psg0 = 0;
      for (let d = a; d <= b; d += 2) { const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        let sg = 0; if (lakes.length) { const ls = lakeSideOf(i); for (const s2 of ls ? [ls] : [1, -1]) for (const q of [6, 10, 14]) if (!sg && lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q)) sg = s2; } if (RIB && !sg) sg = lakeSideOf(i); if (sg !== psg) { prev = null; prev2 = null; psg = sg; } /* 쪽이 바뀌면 잇지 않음 — 길을 가로막음 */
        if (RIB && !sg && psg0) sg = psg0; psg0 = sg || psg0;
        if (!sg || (sideRoads?.gaps || []).some(([g0, g1, key, car]) => !(RIB && car === false) && i >= g0 - 1 && i <= g1 + 1 && (R2.both || (key === 'L' ? 1 : -1) === sg))) { prev = null; prev2 = null; continue; }
        if (R2.both) { /* 양쪽 난간(둑길 — 현장 자료 남서쪽 습지 사이 둑길, 2026-12-24) */ const oo2 = off + (path.extra ? path.extra[i] : 0), x2 = path.x[i] - sx * sg * oo2, z2 = path.z[i] - sz * sg * oo2, y2 = Math.max(groundObj(x2, z2), path.y[i] - 0.3); posts.push([x2, y2, z2]); if (prev2) bars.push([prev2, [x2, y2, z2]]); prev2 = [x2, y2, z2]; }
        const oo = off + lakeWalkW(i) + (path.extra ? path.extra[i] : 0), x = path.x[i] + sx * sg * oo, z = path.z[i] + sz * sg * oo, y = Math.max(groundObj(x, z), path.y[i] - 0.3);
        posts.push([x, y, z]); if (prev) bars.push([prev, [x, y, z]]); prev = [x, y, z]; } }
    if (posts.length) {
      const wire = R2.kind === 'wire', wood = new THREE.MeshStandardMaterial(wire ? { color: R2.color ?? 0x9aa09f, roughness: 0.6, metalness: 0.2 } : { color: 0x8a4b3c, roughness: 0.85 }), pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.75, 0.12).translate(0, 0.175, 0) /* 아래로 0.7 m 더 박음 — 땅이 낮은 둑길 바깥에서 떠 보였음(float.audit 0.47 m) */, wood, posts.length), m4 = new THREE.Matrix4();
      posts.forEach(([x, y, z], k) => { m4.makeTranslation(x, y, z); pm.setMatrixAt(k, m4); }); pm.castShadow = true; pm.name = 'rail'; group.add(pm);
      const bm = new THREE.InstancedMesh(wire ? new THREE.BoxGeometry(0.028, 0.028, 1) : new THREE.BoxGeometry(0.07, 0.08, 1), wood, bars.length * 3), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); let k = 0;
      for (const [[ax, ay, az], [bx, by, bz]] of bars) { const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az); q4.setFromAxisAngle(up, ry);
        for (const h of wire ? [0.35, 0.65, 0.95] : [0.55, 1.0]) { m4.compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2), q4, new THREE.Vector3(1, 1, L)); bm.setMatrixAt(k++, m4); } }
      bm.count = k; bm.name = 'rail'; group.add(bm);
      if (R2.top) { const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.06, 1), new THREE.MeshStandardMaterial({ color: R2.top, roughness: 0.8 }), bars.length); bars.forEach(([[ax, ay, az], [bx, by, bz]], q) => { const L = Math.hypot(bx - ax, bz - az); q4.setFromAxisAngle(up, Math.atan2(bx - ax, bz - az)); tm.setMatrixAt(q, m4.compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2 + 1.07, (az + bz) / 2), q4, new THREE.Vector3(1, 1, L))); }); tm.castShadow = true; tm.name = 'rail'; group.add(tm); }
    }
  }
  // 찻길 구간 보도(course.walk — 2026-12-21 현장 자료: 해안로·창해로 양옆 회색 보도블록): 길 가장자리 + 연석 0.12 m, 폭 w. 옆길 입구는 끊음
  if (RIB) for (const W2 of [].concat(course.walk || [])) { /* 평지 코스: 보도를 한 도형으로 — 옆 찻길 모양대로 정확히 잘라 내고, 둘레(길 쪽·바깥쪽·양 끝) 전체에 옆면을 세움(2026-12-24 저녁 무무 님: 길과 인도 틈으로 땅이 보임, 인도 끝 옆면이 뚫려 보임) */
    const R0 = fwdR(W2.ranges), inR = (i, m = 0) => { const d = i * path.step; return R0.some(([a, b]) => d >= a - m && d <= b + m); };
    const sideOk = (i, sg) => { if (!inR(i, path.step)) return false; if (!W2.side || !lakes.length) return true; let lk = false; if (lakeSideOf(i)) lk = sg === lakeSideOf(i); else for (const q of [5, 9, 14, 20]) if (lakeAt(path.x[i] + ribN(i)[0] * sg * q, path.z[i] + ribN(i)[1] * sg * q)) { lk = true; break; } return lk === (W2.side === 'lake'); };
    const base = (i, sg) => curbIn(i, sg) ? (course.curbPark.depth || 5.2) : 0, w = W2.w || 2.5; let A = RP.courseStrip(path, STREET.roadHalf, (i, sg) => sideOk(i, sg) ? base(i, sg) + w : null, [1, -1], (i, sg) => base(i, sg) - 0.08);
    if (!A.length) continue; if (sideRoads?.union && !(W2.flat && W2.side === 'lake')) A = RP.open(RP.diff(A, sideRoads.union), 0.4, 2); solids.push(...A);
    const up = W2.flat ? 0.045 : 0.24, yf = (x, z) => RP.courseY(path, x, z) + up, col = new THREE.Color(W2.color ?? 0xb8b5ae), put = (g, m, nm) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = nm; o.userData.walk = true; group.add(o); };
    const cs = W2.flat ? [] : RP.inter(A, RP.courseStrip(path, STREET.roadHalf, (i, sg) => sideOk(i, sg) ? base(i, sg) + 0.17 : null, [1, -1], (i, sg) => base(i, sg) - 0.1)), pv = cs.length ? RP.diff(A, cs) : A, M1 = RP.mesh(pv, yf, { wall: 1.3 });
    put(RP.geo(M1.P, M1.I), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }), 'courseWalk'); put(RP.geo(M1.W, M1.WI), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.72), roughness: 0.95, side: THREE.DoubleSide }), 'courseWalkEdge');
    if (cs.length) { const M2 = RP.mesh(cs, (x, z) => yf(x, z) + 0.004, { wall: 0.6 }), cm = new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.8), roughness: 0.95, side: THREE.DoubleSide }); put(RP.geo(M2.P, M2.I), cm, 'courseCurb'); put(RP.geo(M2.W, M2.WI), cm, 'courseCurb'); } }
  if (!RIB) for (const W2 of [].concat(course.walk || [])) { /* 배열이면 구간마다 따로: side 'lake'|'land' 한쪽만, flat 연석 없이, color (벽돌 보도 — 현장 자료) */
    const P2 = [], I2 = [], C2 = [], cc = new THREE.Color();
    for (const [a, b] of fwdR(W2.ranges)) for (const sg of [1, -1]) { let prev = -1, pv2 = -1e9;
      for (let d = a; d <= b; d += path.step) { const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        if (!(W2.flat && W2.side === 'lake') /* 호수 쪽 산책 보도는 샛길이 와도 이어짐(3.40 km 에서 6 m 끊겼음) */ && (sideRoads?.gaps || []).some(([g0, g1, key, car]) => !(RIB && car === false) /* 걷는 길이 와도 보도는 이어짐 */ && i >= g0 && i <= g1 && (key === 'L' ? 1 : -1) === sg)) { prev = -1; continue; } /* 그쪽 입구만 끊음 — 땅 쪽 샛길 때문에 호수 쪽 보도까지 끊겼음(2026-12-24) */
        if (W2.side && lakes.length) { let lk = false; if (lakeSideOf(i)) lk = sg === lakeSideOf(i); else for (const q of [5, 9, 14, 20]) if (lakeAt(path.x[i] + sx * sg * q, path.z[i] + sz * sg * q)) { lk = true; break; } if (lk !== (W2.side === 'lake')) { prev = -1; continue; } }
        const h0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0) + (curbIn(i, sg) ? (course.curbPark.depth || 5.2) : 0), y = path.y[i] + (W2.flat ? 0.04 : 0.24), base = P2.length / 3; /* 길가 주차 칸이 있는 쪽은 보도가 그 바깥 */
        for (const o of [h0, h0 + (W2.w || 2.5)]) { P2.push(path.x[i] + sx * sg * o, y, path.z[i] + sz * sg * o); cc.setHex(W2.color ?? 0xb8b5ae).offsetHSL(0, 0, ((d * 7) % 3) * 0.01); C2.push(cc.r, cc.g, cc.b); }
        if (prev >= 0) I2.push(prev, base, prev + 1, prev + 1, base, base + 1); prev = base;
        if (RIB) { const b3 = P2.length / 3, o = h0 + (W2.w || 2.5); for (const [oo, yy] of [[o, y], [o + 0.06, y - 0.42]]) { P2.push(path.x[i] + sx * sg * oo, yy, path.z[i] + sz * sg * oo); C2.push(cc.r * 0.72, cc.g * 0.72, cc.b * 0.72); } if (pv2 === d - path.step) I2.push(b3 - 4, b3, b3 - 3, b3 - 3, b3, b3 + 1); pv2 = d; } } } /* 바깥 옆면(두께) — 종잇장처럼 보이지 않게 */
    if (I2.length) { const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); g2.setIndex(I2); g2.computeVertexNormals();
      const wm = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); wm.receiveShadow = true; wm.name = 'courseWalk'; wm.userData.walk = true; group.add(wm); }
  }
  /* 보도가 끊긴 옆길 입구 바닥: 옆길이 비스듬하면 보도 끝과 옆길 사이에 흙 조각이 남았음(2.37 km, 2026-12-24) → 보도 자리를 아스팔트로 이어 깖(보도 밑으로 2 m 씩 들어감) */
  if (!RIB && course.walk && sideRoads?.gaps) { const AP = [], AI = []; for (const W2 of [].concat(course.walk)) if (!W2.flat) for (const [a, b] of fwdR(W2.ranges)) for (const [g0, g1, key, car] of sideRoads.gaps) { if (car === false) continue; const s0 = Math.max(g0 - 1, Math.round(a / path.step)), s1 = Math.min(g1 + 1, Math.round(b / path.step), n - 1), sg = key === 'L' ? 1 : -1; let prev = -1;
      for (let i = Math.max(1, s0); i <= s1; i++) { let sx = path.z[i + 1] - path.z[i - 1], sz = -(path.x[i + 1] - path.x[i - 1]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; const h0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0), k = AP.length / 3; for (const [o, dy] of [[h0 - 0.1, 0.05], [h0 + (W2.w || 2.5) + 1.2, -0.02]]) AP.push(path.x[i] + sx * sg * o, path.y[i] + dy, path.z[i] + sz * sg * o); if (prev >= 0) sg > 0 ? AI.push(prev, k, prev + 1, prev + 1, k, k + 1) : AI.push(prev, prev + 1, k, prev + 1, k + 1, k); prev = k; } } /* 앞면이 위로 오게 — 뒤집히면 바닥이 검게 나옴 */
    { const V = (q) => [AP[q * 3], AP[q * 3 + 2]]; for (let q = 0; q < AI.length; q += 3) { const [A, B, C] = [V(AI[q]), V(AI[q + 1]), V(AI[q + 2])]; if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0) { const t = AI[q + 1]; AI[q + 1] = AI[q + 2]; AI[q + 2] = t; } } }
    if (AI.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(AP, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(AP.map((_, q) => q % 3 === 1 ? 1 : 0), 3)); g.setIndex(AI); const sr = group.getObjectByName('sideRoads'), uv = []; for (let q = 0; q < AP.length; q += 3) uv.push(AP[q] / 8, AP[q + 2] / 8); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const mt = sr ? sr.material.clone() : new THREE.MeshStandardMaterial({ color: 0x5c5d5e, roughness: 0.9 }); mt.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mt); m.receiveShadow = true; m.name = 'mouthApron'; group.add(m); } }
  fillSeams?.(); lotDig = 0.2;
  // 호숫가 산책 띠(course.prom — 2026-12-21 현장 자료 북쪽 해안로: 호수 쪽 잔디 띠에 쌍등 장식 가로등 25 m 마다 + 다듬은 소나무): 물 쪽에만
  if (course.prom && useImp) {
    const PR = course.prom, lampP = [];
    for (const [a, b] of fwdR(PR.ranges)) for (let d = a; d <= b; d += 6) {
      const i = Math.min(n, Math.round(d / path.step)), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      let sg = 0; for (const s2 of [1, -1]) for (const q of [10, 16, 24, 32, 40, 50]) if (!sg && lakes.length) { const LL = lakeAt(path.x[i] + sx * s2 * q, path.z[i] + sz * s2 * q); if (LL && !LL.sea) sg = s2; } /* 바다(동해)는 빼고 호수 쪽만 */ if (!sg) continue;
      const h0 = STREET.roadHalf + (path.extra ? path.extra[i] : 0);
      if (Math.round(d - a) % 24 < 6) { const o = RIB ? ribEdge(i, sg) + 0.45 : h0 + (course.walk ? (course.walk.w || 2.5) + 0.8 : 1.2), x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o; if (RIB || !lakeAt(x, z)) lampP.push([x, RIB ? seenY(x, z) - 0.05 : groundObj(x, z), z, Math.atan2(sx, sz)]); } /* 옆길 칸(3 m 단위)은 호숫가 산책로까지 덮어 가로등이 다 빠졌음 — 물만 피함 */
      else if (rand() < 0.5) { const o = h0 + (course.walk ? (course.walk.w || 2.5) : 0) + 2.5 + rand() * 4, x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o; if (!lakeAt(x, z) && !(sideRoads?.yAt?.(x, z)?.[1] > 0.5)) putTree(x, z, 0.75 + rand() * 0.2, groundObj(x, z), false); }
    }
    if (lampP.length) { const dark = new THREE.MeshStandardMaterial({ color: 0x5a3a2c, roughness: 0.6, metalness: 0.3 }), glow = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffe8b0, emissiveIntensity: 0.25 });
      const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8).translate(0, 2.1, 0), dark, lampP.length), arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.06, 0.06).translate(0, 4.0, 0), dark, lampP.length), glb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), glow, lampP.length * 2), m4 = new THREE.Matrix4();
      lampP.forEach(([x, y, z, ry = 0], k) => { const c = Math.sin(ry) || 0, q = Math.cos(ry); /* 팔을 길과 직각으로(전엔 늘 동서 방향) */ m4.makeRotationY(ry - Math.PI / 2).setPosition(x, y, z); pole.setMatrixAt(k, m4); arm.setMatrixAt(k, m4); m4.makeTranslation(x - 0.48 * c, y + 4.25, z - 0.48 * q); glb.setMatrixAt(k * 2, m4); m4.makeTranslation(x + 0.48 * c, y + 4.25, z + 0.48 * q); glb.setMatrixAt(k * 2 + 1, m4); });
      for (const o of [pole, arm, glb]) { o.name = 'promLamp'; group.add(o); } }
  }
  // 자전거길 입구(course.entry — 2026-12-21 현장 자료 출발점: 찻길과 만나는 자리에 볼라드 1개 + 노란 점자블록 띠): 자전거길 구간(extra≈0)의 옆길 입구마다
  if (Array.isArray(course.entry)) {
    const bl = [], tk = [];
    const Lc = n * path.step, idxOf = (d) => Math.round((course.dir === 'rev' ? Lc - d : d) / path.step); /* 자리는 정방향 거리로 적음(현장 자료로 본 곳) */
    for (const d of course.entry) { const ic = idxOf(d);
      for (const ie of [ic]) { const i = Math.max(1, Math.min(n - 1, ie)); let sx = path.z[i + 1] - path.z[i - 1], sz = -(path.x[i + 1] - path.x[i - 1]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        bl.push([path.x[i] - sx * 0.35, path.y[i] + 0.12, path.z[i] - sz * 0.35]); tk.push([i, sx, sz]); } }
    if (bl.length) { const m4 = new THREE.Matrix4(), bm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.8, 10).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: 0x2c3e66, roughness: 0.5 }), bl.length);
      bl.forEach(([x, y, z], k) => { m4.makeTranslation(x, y, z); bm.setMatrixAt(k, m4); }); bm.name = 'bollard'; bm.castShadow = true; group.add(bm);
      const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(STREET.roadHalf * 2 - 0.2, 0.02, 0.6), new THREE.MeshStandardMaterial({ color: 0xe0b52a, roughness: 0.8 }), tk.length), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      tk.forEach(([i, sx, sz], k) => { q4.setFromAxisAngle(up, Math.atan2(sx, sz) + Math.PI / 2); m4.compose(new THREE.Vector3(path.x[i] + (path.x[i + 1] - path.x[i]) * 0.6, path.y[i] + 0.135, path.z[i] + (path.z[i + 1] - path.z[i]) * 0.6), q4, new THREE.Vector3(1, 1, 1)); tm.setMatrixAt(k, m4); }); tm.name = 'tactile'; group.add(tm); }
  }
  /* 코스 길 가장자리(찻길 구간은 넓은 폭 + 보도)에서 떨어진 거리 — 자전거길 폭으로만 재면 넓은 찻길·보도 위에 나무가 섰음(2026-12-24) */
  const clearOf = (x, z) => { const nr = path.nearest(x, z); return nr.dist /* 넓은 구간의 더한 폭은 이미 빠진 거리 */ - STREET.roadHalf - Math.max(lakeWalkW(nr.i), landWalkW(nr.i), path.extra && path.extra[nr.i] > 0.5 ? 2.7 : 0); };
  // 길 따라 이어지는 숲(course.woods: [{ ranges 정방향, from·to 길 중심에서 m, sp 간격, pine 소나무 비율, side 'land'|'lake' }]) — 항공사진에서 숲인데 듬성듬성했던 자리(2026-12-24 무무 님 「공터도 너무 많고」). 간격·비율은 Claude 판단
  for (const V of (useImp && course.groves) || []) { const R = V.poly.map(([lo, la]) => path.ll(lo, la)), xs = R.map((q) => q[0]), zs = R.map((q) => q[1]), ins = (x, z) => { let c = false; for (let i = 0, k = R.length - 1; i < R.length; k = i++) if ((R[i][1] > z) !== (R[k][1] > z) && x < (R[k][0] - R[i][0]) * (z - R[i][1]) / (R[k][1] - R[i][1]) + R[i][0]) c = !c; return c; }; /* 자리를 그려 준 솔숲(course.groves: { poly, sp }) */
    for (let gx = Math.min(...xs); gx <= Math.max(...xs); gx += V.sp) for (let gz = Math.min(...zs) + 1; gz <= Math.max(...zs); gz += V.sp) { const x = gx + (rand() - 0.5) * V.sp * 0.5, z = gz + (rand() - 0.5) * Math.min(3, V.sp * 0.5); if ((V.keep && rand() > V.keep) || !ins(x, z) || clearOf(x, z) < 1.4 || (parked && parked.inLot(x, z)) || (sideRoads?.yAt?.(x, z)?.[1] > 0.3)) continue; putTree(x, z, 0.95 + rand() * 0.4, undefined, rand() >= (V.pine ?? 1)); } }
  if (course.woods && useImp) for (const V of course.woods) for (const [a, b] of fwdR(V.ranges)) for (let d = a; d < b; d += V.sp) for (let o = V.from; o < V.to; o += V.sp) {
    const i = Math.min(n, Math.max(0, Math.round((d + (rand() - 0.5) * V.sp * 0.9) / path.step))), i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; const ls = lakeSideOf(i); if (!ls) continue;
    const sg = V.side === 'lake' ? ls : -ls, q = o + (rand() - 0.5) * V.sp * 0.9, x = path.x[i] + sx * sg * q, z = path.z[i] + sz * sg * q; if (lakeAt(x, z) || clearOf(x, z) < 0.9 || (taken && taken(x, z, 1)) || (parked && parked.inLot(x, z))) continue; if (sideRoads?.yAt?.(x, z)?.[1] > 0.3) continue;
    putTree(x, z, 0.7 + rand() * 0.45, groundObj(x, z), rand() >= V.pine); }
  // 해변 솔숲(course.pinePolys): 다각형 안에 약 spacing m 간격으로 소나무를 빽빽이. 길·옆길·건물 자리는 피함
  if (course.pinePolys && useImp) {
    const sp = course.pineSpacing || 6;
    for (const P of course.pinePolys) {
      const XY = P.map(([lo, la]) => { const [a, b2] = path.proj.fwd(lo, la); return [a * path.scale, b2 * path.scale]; });
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of XY) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let z = z0; z < z1; z += sp) for (let x = x0; x < x1; x += sp) {
        const jx = x + (rand() - 0.5) * sp * 0.8, jz = z + (rand() - 0.5) * sp * 0.8; const [lo, la] = path.lonlat(jx, jz);
        if (!llIn(P, lo, la) || (sandIn && sandIn(lo, la)) || clearOf(jx, jz) < 1.2 || (taken && taken(jx, jz, 1))) continue;
        putTree(jx, jz, 0.75 + rand() * 0.5, groundObj(jx, jz), false);
      }
    }
  }
  // 공원(course.parkPolys, 2026-12-21 강릉 무무 님 「공원이 허허벌판」): OSM 공원 다각형 안에 나무를 듬성듬성(sp m 간격) — 활엽수(벚·단풍·참나무)와 소나무 섞어,
  // 보행로·찻길·건물·주차장·물가는 피함. 길가에는 벤치를 띄엄띄엄. 간격·섞는 비율은 Claude 판단(현장 사진 대조 전)
  if (course.parkPolys && useImp) {
    const wetHere = (x, z) => { try { return !!lakeAt(x, z) || waterDist(x, z)[0] < 6; } catch (e) { return false; } };
    for (const pk of course.parkPolys) {
      const P = pk.P, sp = pk.sp || 11, pine = pk.pine ?? 0.35;
      const XY = P.map(([lo, la]) => { const [a, b2] = path.proj.fwd(lo, la); return [a * path.scale, b2 * path.scale]; });
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of XY) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let z = z0; z < z1; z += sp) for (let x = x0; x < x1; x += sp) {
        const jx = x + (rand() - 0.5) * sp * 0.9, jz = z + (rand() - 0.5) * sp * 0.9; const [lo, la] = path.lonlat(jx, jz);
        if (!llIn(P, lo, la) || (sandIn && sandIn(lo, la)) || clearOf(jx, jz) < 1.5 || (taken && taken(jx, jz, 2)) || (parked && parked.inLot(jx, jz)) || wetHere(jx, jz)) continue;
        const r = rand(); putTree(jx, jz, 0.75 + rand() * 0.5, groundObj(jx, jz), r >= pine, r < pine ? undefined : (r < pine + 0.25 ? KIND.cherry : undefined));
      }
    }
  }
  // 공원길 숲 띠: 남산공원길은 길 양옆이 바로 숲(소나무·참나무 섞임, 가지가 길 위로 드리움) — 현장 사진로 확인, 위성사진 초록 판정과 상관없이 심음 (Claude 판단: 3 m 마다 양쪽 2그루, 길에서 7~50 m, 가까울수록 빽빽)
  if (street?.mask.park) {
    const stepI = Math.max(1, Math.round(3 / path.step));
    for (let i = 0; i <= n; i += stepI) {
      if (!street.mask.park[i]) continue; // 숲 구간(코스 계획의 forest)
      const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      const dHere = i * path.step, clr = (course.streetExtras?.clear || []).filter(([a, b]) => dHere >= a && dHere <= b).map((c) => c[2]).join('');
      for (const [key, sg] of [['L', 1], ['R', -1]]) for (let k = 0; k < 3; k++) {
        if (clr.includes(key) || clr.includes('B')) continue; // 전망·성곽·광장 구간은 그쪽 나무를 비움
        // k = 2: 길가 첫 줄 — 공터가 보이지 않게 길 바로 옆(가장자리에서 1.6~4.6 m)에 줄지어, 겨울에도 막히도록 소나무 절반 (무무 님 2026-12-02: 「공터가 너무 많이 보인다」)
        const stK = street.mask[key][i], base = STREET.roadHalf + (stK ? 0.2 + STYLES[stK].w + 0.9 : 1.6), first = k === 2;
        const lat = first ? base + rand() * 3 : base + Math.pow(rand(), 1.7) * 45, fwd = (rand() - 0.5) * 3;
        const x = path.x[i] + sx * sg * lat - sz * fwd, z = path.z[i] + sz * sg * lat + sx * fwd; // 옆으로 lat, 앞뒤로 fwd
        if (path.nearest(x, z).dist < STREET.roadHalf + 1.4 || (taken && taken(x, z, 0)) || (parked && parked.inLot(x, z))) continue;
        putTree(x, z, first ? 0.9 + rand() * 0.6 : 0.75 + rand() * 0.75, undefined, rand() < (first ? 0.5 : 0.6), lat < 16 ? (kindHash(x, z) < 0.2 ? KIND.cherry : kindHash(x, z) < 0.45 ? KIND.maple : KIND.oak) : undefined); // 활엽수 60 %·침엽수 40 % (남산 소나무 숲), 길가 16 m 안 활엽수는 벚나무 20 %·단풍나무 25 %·참나무 55 % (현장 사진 4월: 대부분 잎 없는 나무에 개나리만 노람 → 벚꽃을 줄임)
      }
    }
  }
  const bandN = placed; // 숲 띠·가로수는 따로 세고, 나머지 땅에는 원래 수만큼 심음
  while (placed < count + bandN && tries++ < count * 14) {
    const [x, z] = randPt();
    const near = path.nearest(x, z); if (near.dist < (street?.mask.park?.[near.i] ? (street.mask.L[near.i] === 3 || street.mask.R[near.i] === 3 ? 7.2 : 6) : 9)) continue; // 공원길은 숲이 길가까지 (현장 사진 남산공원길)
    if (near.dist > 160 && rand() < 0.55) continue;
    if (th.flat && parkInside && !path.inside(x, z)) continue; // 공원 안에만 나무
    if (th.flat && !parkInside && near.dist > 60) continue;
    const h = heightAt(x, z);
    if (sea && h < sea.level + 2) continue;
    if (lakes.length && lakeAt(x, z)) continue; // 호수 위에 나무가 떠 있지 않게
    if (thName === 'coast' && h < 3) continue;
    if (th.treeLine && h > th.treeLine && !terr) continue;
    if (terr) { const g = groundAt(x, z); if (g.grass < 0.5 || rand() > 0.12 + g.forest * 0.88) continue; } // 위성사진의 숲에 빽빽이, 풀밭엔 드문드문
    if (th.city && h < th.cityBase + 8) continue;
    if (taken && taken(x, z, 0)) continue; // 실제 건물 자리에 나무가 박히지 않게
    if (parked && parked.inLot(x, z)) continue; // 주차장 안
    putTree(x, z, 0.7 + rand() * 0.8);
  }
  /* 출발점·끝점 너머(코스 선 밖): 나무를 코스 선을 따라서만 심어, 출발점에서 뒤를 보면 건너편이 비어 있었음(무무 님 2026-12-02).
     왕복 코스의 양 끝 바깥 반원(반지름 230 m)에 나무를 채움 — 건물·갈림길·주차장 자리는 피함. 내려올 때는 이쪽이 정면 */
  if (kr && path.outback) for (const [ie, dir] of [[0, -1], [path.n, 1]]) {
    const j = ie === 0 ? 1 : path.n - 1; let tx = (path.x[ie] - path.x[j]), tz = (path.z[ie] - path.z[j]); const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; /* 코스 바깥쪽 방향 */
    for (let k = 0, put = 0; k < 4000 && put < 1000; k++) { /* 1000그루(약 9 m 간격): 300그루로는 18 m 에 한 그루라 건너편이 민둥 흙바닥으로 보였음(무무 님 2026-12-04) */
      const a = (rand() - 0.5) * Math.PI * 1.15, r = 9 + Math.pow(rand(), 0.62) * 220, cx = Math.cos(a), sn = Math.sin(a), x = path.x[ie] + (tx * cx - tz * sn) * r, z = path.z[ie] + (tz * cx + tx * sn) * r;
      if (path.nearest(x, z).dist < 9 || (taken && taken(x, z, 2)) || (parked && parked.inLot(x, z))) continue;
      putTree(x, z, 0.8 + rand() * 0.7, undefined, rand() < 0.6); put++;
    }
  }
  /* 큰 찻길 인도의 가로수(9 m 간격) — 찻길만 덩그러니 놓여 길로 안 읽혔음(무무 님 2026-12-04) */
  const takenT = osmAll && sideRoads?.trees?.length ? footprintGrid(osmAll, path, 1.5) : null; /* 나무 띠는 건물 벽 바로 앞까지 */
  if (kr) for (const [x, z, y, row] of sideRoads?.trees || []) { if (row && ((takenT && takenT(x, z, 0)) || (parked && parked.inLot(x, z)))) continue; putTree(x, z, row ? 0.9 + rand() * 0.5 : 0.8 + rand() * 0.25, row ? undefined : y, row ? rand() < 0.5 : true); } /* row 1 = 인도 뒤 나무 띠(6 m 간격, 소나무 섞음): 현장 사진에서 큰길 건너편은 나무에 가려 건물 윗부분만 보임 */
  // 길가 덤불 (실사 사진판)
  const SHR = ['shrub_b', 'shrub_c'].filter((k) => IMP[k]);
  const BUSH = ['bush_a', 'bush_b'].filter((k) => IMP[k]); // 코드로 만든 개나리 꼴 덤불
  if (street?.mask.park && BUSH.length) for (const k of BUSH) if (!SHR.includes(k)) SHR.push(k);
  const cleared = (i, key) => { const d = i * path.step; return (course.streetExtras?.clear || []).some(([a, b, k]) => d >= a && d <= b && (k === key || k === 'B')); };
  const parkShrub = useImp && SHR.length && street?.mask.park; // 공원길: 산 쪽 길가 덤불 줄(개나리 — 현장 사진 남산공원길)
  if (useImp && SHR.length && (!th.city || parkShrub)) {
    for (const k of SHR) { impMesh[k] = impostorTrees(k, Math.ceil(count * 0.3) + (parkShrub ? Math.ceil(n * path.step * 3.2) : 0) + (course.denseForest ? 14000 : 0), TIME); impN[k] = 0; }
    if (parkShrub) {
      // 숲 아래층: 늘푸른 덤불로 나무 밑 빈 땅을 메움 (2.2 m 마다 양쪽 2개씩, 길에서 5.6~32 m, 가까울수록 빽빽)
      const EV = BUSH.length ? BUSH : SHR.filter((k) => k.startsWith('shrub')); /* 사진판 덤불(shrub_b·c)은 비탈 위에서 올려다보면 검은 잔가지 조각으로만 나와 숲 아래층이 사실상 안 보였음(옆에서 찍어 확인, 2026-12-04) → 코드로 만든 덤불(bush_a·b)로 */
      if (EV.length) for (let dd = 0; dd < n * path.step; dd += 2.2) {
        const i = Math.min(n, Math.round(dd / path.step)); if (!street.mask.park[i]) continue;
        const i1 = Math.min(n, i + 1), i0 = Math.max(0, i - 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        for (const [key, sg] of [['L', 1], ['R', -1]]) for (let q = 0; q < (LOW_DETAIL ? 2 : 5); q++) { /* 한쪽 2 → 5개: 현장 사진의 비탈은 잡목 덤불로 덮여 있는데 우리는 맨땅에 드문드문했음(겨울 비교 2026-12-04) */
          const st = street.mask[key][i], lat = STREET.roadHalf + (st ? 0.2 + STYLES[st].w + 1.1 : 1.6) + Math.pow(rand(), 1.5) * 26, fw = (rand() - 0.5) * 2.2, x = path.x[i] + sx * sg * lat - sz * fw, z = path.z[i] + sz * sg * lat + sx * fw;
          if (cleared(i, key) || path.nearest(x, z).dist < STREET.roadHalf + 1.3 || (taken && taken(x, z, 0)) || (parked && parked.inLot(x, z))) continue;
          const k = EV[Math.floor(rand() * EV.length)], br = q >= 1 || rand() < 0.7, f = (br ? 0.8 + rand() * 1.0 : 1.1 + rand() * 1.3) / IMP[k].H; quat.setFromAxisAngle(up, rand() * 6.28); /* q 0 = 늘푸른 덤불, 나머지 = 잎 지는 잡목 */
          s.set(f * (br ? 1.7 : 1.25), f, f * (br ? 1.7 : 1.25)); m.compose(new THREE.Vector3(x, groundObj(x, z) - 0.1, z), quat, s); tint.setRGB(1, 1, 1).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.12);
          if (impN[k] < impMesh[k].instanceMatrix.count) { impMesh[k].setMatrixAt(impN[k], m); impMesh[k].setColorAt(impN[k], tint); impMesh[k].geometry.attributes.aKind.setX(impN[k], br ? KIND.brush : KIND.evergreen); impN[k]++; }
        }
      }
      for (let dd = 0, last = -1; dd < n * path.step; dd += 1.8 + rand() * 1.4) {
        const i = Math.min(n, Math.round(dd / path.step)); if (!street.mask.park[i] || i === last) continue; last = i;
        if (street.mask.L[i] && street.mask.R[i]) continue; const sg = street.mask.L[i] ? -1 : 1, i1 = Math.min(n, i + 1), i0 = Math.max(0, i - 1); // 보행로 반대쪽 = 산 쪽
        let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1;
        const lat = 5.0 + rand() * 1.6, x = path.x[i] + (sx / l) * lat * sg, z = path.z[i] + (sz / l) * lat * sg;
        if ((taken && taken(x, z, 0)) || cleared(i, sg > 0 ? 'L' : 'R')) continue;
        const KB2 = BUSH.length ? BUSH : SHR, k = KB2[Math.floor(rand() * KB2.length)], f = (1.2 + rand() * 0.6) / IMP[k].H; quat.setFromAxisAngle(up, rand() * 6.28);
        s.set(f * 1.2, f, f * 1.2); m.compose(new THREE.Vector3(x, Math.max(groundObj(x, z), path.y[i] + 0.12) - 0.1, z), quat, s);
        tint.setRGB(1, 1, 1).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.1);
        if (impN[k] < impMesh[k].instanceMatrix.count) { impMesh[k].setMatrixAt(impN[k], m); impMesh[k].setColorAt(impN[k], tint); impMesh[k].geometry.attributes.aKind.setX(impN[k], kindHash(x, z) < 0.9 ? KIND.forsythia : KIND.azalea); impN[k]++; } // 길가 덤불: 개나리 90 %·진달래 10 %
      }
    }
    for (let t = 0, nS = 0; nS < count * 0.5 && t < count * 4; t++) {
      const i = Math.floor(rand() * (path.n + 1)), sg = rand() < 0.5 ? -1 : 1, i1 = Math.min(path.n, i + 1), i0 = Math.max(0, i - 1);
      let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1;
      const lat = 6.5 + Math.pow(rand(), 1.6) * 35, x = path.x[i] + (sx / l) * lat * sg, z = path.z[i] + (sz / l) * lat * sg;
      const gr = groundAt(x, z); if (gr.grass < 0.5 || path.nearest(x, z).dist < 6 || onWalk(x, z)) continue; // 인도 위 덤불 금지
      if (taken && taken(x, z, 0)) continue;
      if (lakes.length && lakeAt(x, z)) continue;
      if (th.flat && parkInside && !path.inside(x, z)) continue;
      if (th.treeLine && gr.y > th.treeLine + 150) continue;
      const k = SHR[Math.floor(rand() * SHR.length)], f = (0.8 + rand() * 1.1) / IMP[k].H; quat.setFromAxisAngle(up, rand() * 6.28);
      s.set(f, f * (0.85 + rand() * 0.3), f); m.compose(new THREE.Vector3(x, groundObj(x, z) - 0.1, z), quat, s);
      tint.setRGB(1, 1, 1).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.12);
      if (impN[k] < impMesh[k].instanceMatrix.count) { impMesh[k].setMatrixAt(impN[k], m); impMesh[k].setColorAt(impN[k], tint); impMesh[k].geometry.attributes.aKind.setX(impN[k], kr && kindHash(x, z) < 0.3 ? KIND.azalea : KIND.evergreen); impN[k]++; nS++; }
    }
  }
  /* 울창한 숲(course.denseForest — 2026-12-26 무무 님 「실제로 이 구역엔 나무가 울창한데 듬성듬성 있어서 괴리감이 굉장히 커」): 전에는 길가 첫 줄만 100 ㎡ 에 5그루이고 8 m 뒤부터 1그루,
     30 m 뒤 0.5그루라 산비탈이 맨땅이었음(잎 진 계절 항공사진을 보고 「숲 아님」으로 판정한 탓). 이미 심은 나무 사이를 메워 산 전체를 숲으로 덮음.
     전망 구간(streetExtras.clear)은 길 옆을 비우고, 그 너머는 눈높이를 막지 않는 키로만 심음. 성곽(wall)은 바깥쪽부터 */
  if (course.denseForest && useImp && street) { const DF = course.denseForest, C = 6, G3 = new Map(), gk = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C), r3 = rng(9091), addG = (x, z) => { const k = gk(x, z), L = G3.get(k); if (L) L.push(x, z); else G3.set(k, [x, z]); };
    { const mm = new THREE.Matrix4(); for (const k of [...CONIF, ...BROAD]) for (let i = 0; i < impN[k]; i++) { impMesh[k].getMatrixAt(i, mm); addG(mm.elements[12], mm.elements[14]); } }
    const close = (x, z, q) => { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const L = G3.get(gk(x + a * C, z + c * C)); if (L) for (let e = 0; e < L.length; e += 2) if (Math.hypot(L[e] - x, L[e + 1] - z) < q) return true; } return false; };
    const X = course.streetExtras || {}, minY = path.y[0] + (DF.up ?? 5), far = DF.far || 420; let nF = 0;
    const PV = RP.grow(RP.union([...(sideRoads?.solid || []), ...solids]), 0.35), paved = (x, z, nd) => nd < 26 && RP.inside(PV, x, z); /* 인도·광장·주차장에 걸치는 나무·덤불 막기 */
    for (const k of ['bush_a', 'bush_b', 'shrub_b', 'shrub_c']) if (impMesh[k]) { const mm = new THREE.Matrix4(), z0 = new THREE.Vector3(0, 0, 0); for (let i = 0; i < impN[k]; i++) { impMesh[k].getMatrixAt(i, mm); const x = mm.elements[12], z = mm.elements[14]; if (paved(x, z, path.nearest(x, z).dist)) { mm.scale(z0); impMesh[k].setMatrixAt(i, mm); } } }
    /* [길에서 부터, 까지, 간격]: 가까운 곳은 5 m 안팎(100 ㎡ 에 4~5그루), 멀수록 성기게(멀리서는 겹쳐 보여 빽빽함) */
    for (const [d0, d1, sp] of [[0, 22, 4.1], [22, 55, 4.8], [55, 110, 6.2], [110, 230, 8.5], [230, far, 12]]) for (let gx = b.minX - 290; gx < b.maxX + 290; gx += sp) for (let gz = b.minZ - 290; gz < b.maxZ + 290; gz += sp) {
      const x = gx + (r3() - 0.5) * sp * 0.85, z = gz + (r3() - 0.5) * sp * 0.85, nr = path.nearest(x, z), i = nr.i; if (nr.dist < d0 || nr.dist >= d1) continue;
      const e = nr.dist - STREET.roadHalf, a0 = Math.max(0, i - 1), a1 = Math.min(n, i + 1), key = (path.x[a1] - path.x[a0]) * (z - path.z[i]) - (path.z[a1] - path.z[a0]) * (x - path.x[i]) > 0 ? 'R' : 'L', d = i * path.step, st = street.mask[key][i];
      if (e < (st ? 0.2 + STYLES[st].w + 0.9 : 1.6) || onWalk(x, z) || close(x, z, sp * 0.62) || paved(x, z, nr.dist)) continue;
      const h = heightAt(x, z); if (nr.dist > 130 && h < minY) continue; /* 산 아래 시가지는 비움 */
      if ((taken && taken(x, z, 1.5)) || (parked && parked.inLot(x, z))) continue;
      const wl = (X.wall || []).find(([w0, w1, , k]) => d >= w0 - 4 && d <= w1 + 4 && k === key); if (wl && nr.dist < wl[2] + 2.4 + (wl[2] < 9 ? 1 : 0)) continue;
      let maxH; if ((X.clear || []).some(([c0, c1, k]) => d >= c0 && d <= c1 && (k === key || k === 'B'))) { const open = wl ? 0 : DF.open ?? 9; if (e < open) continue; if (nr.dist < 60 && !wl) { maxH = path.y[i] + (DF.eye ?? 1.2) + Math.max(0, nr.dist - 25) * 0.12 - h; if (maxH < 3.4) continue; } }
      const grove = vnoise(x / 38 + 7.3, z / 38 - 2.1), n0 = placed; putTree(x, z, 0.75 + r3() * 0.75, undefined, r3() < (grove > 0.12 ? 0.3 : 0.76), undefined, maxH); if (placed > n0) { addG(x, z); nF++; } /* 소나무 숲·참나무 숲이 덩어리로 번갈아(남산 소나무림), 전체로는 활엽수 60 % 안팎 */
    }
    /* 숲 바닥 덤불: 나무 밑 비탈이 모래밭처럼 드러났음. 길에서 50 m 까지 잡목·늘푸른 덤불로 덮음. 전망 구간의 맨 둔덕도 낮은 관목으로(시야는 그대로) */
    const BB = ['bush_a', 'bush_b'].filter((k) => IMP[k] && impMesh[k]); let nB = 0;
    if (BB.length) for (const [d0, d1, sp] of [[0, 24, 2.7], [24, 54, 4.2]]) for (let gx = b.minX - 60; gx < b.maxX + 60; gx += sp) for (let gz = b.minZ - 60; gz < b.maxZ + 60; gz += sp) {
      if (LOW_DETAIL && r3() < 0.5) continue; const x = gx + (r3() - 0.5) * sp * 0.9, z = gz + (r3() - 0.5) * sp * 0.9, nr = path.nearest(x, z), i = nr.i; if (nr.dist < d0 || nr.dist >= d1) continue;
      const e = nr.dist - STREET.roadHalf, a0 = Math.max(0, i - 1), a1 = Math.min(n, i + 1), key = (path.x[a1] - path.x[a0]) * (z - path.z[i]) - (path.z[a1] - path.z[a0]) * (x - path.x[i]) > 0 ? 'R' : 'L', d = i * path.step, st = street.mask[key][i];
      if (e < (st ? 0.2 + STYLES[st].w + 1.3 : 2.1) || onWalk(x, z) || (taken && taken(x, z, 1)) || (parked && parked.inLot(x, z)) || paved(x, z, nr.dist)) continue;
      const wl = (X.wall || []).find(([w0, w1, , k]) => d >= w0 - 4 && d <= w1 + 4 && k === key); if (wl && nr.dist < wl[2] + 2.2) continue; /* 성곽 앞 잔디는 그대로 */
      const rw = (X.rwall || []).find(([w0, w1, k]) => d >= w0 - 2 && d <= w1 + 2 && k === key); if (rw && e < 2.6) continue; /* 옹벽 앞·위 턱은 비움 */
      const ever = r3() < 0.16, k = BB[Math.floor(r3() * BB.length)], f = (ever ? 0.9 + r3() * 0.9 : 0.6 + r3() * 0.7) / IMP[k].H, q = impN[k]; if (q >= impMesh[k].instanceMatrix.count) continue;
      quat.setFromAxisAngle(up, r3() * 6.28); s.set(f * (ever ? 1.3 : 2), f, f * (ever ? 1.3 : 2)); m.compose(new THREE.Vector3(x, groundObj(x, z) - 0.05, z), quat, s); tint.setRGB(1, 1, 1).offsetHSL((r3() - 0.5) * 0.05, 0, (r3() - 0.5) * 0.12);
      impMesh[k].setMatrixAt(q, m); impMesh[k].setColorAt(q, tint); impMesh[k].geometry.attributes.aKind.setX(q, ever ? KIND.evergreen : KIND.brush); impN[k]++; nB++;
    }
    if (typeof window !== 'undefined') window.__df = { add: nF, bush: nB, minY }; }
  /* 물 위·물가 나무·덤불 거두기 (2026-12-14 강릉, 무무 님 12-08: 「물 위나 물가에 나무가 서는 일을 막을 방법」): 나무를 심는 길이 여러 갈래(숲 띠·가로수·옆길 나무·덤불·흩뿌림)라
     갈래마다 검사를 넣는 대신 다 심은 뒤 한곳에서 거둠 — 줄기 자리가 물 안이거나 물가 shore m(코스 값, 현장 사진로 구간마다 정하기 전 임시 2) 안이면 뺌. 앞으로 새 갈래를 더해도 여기서 걸러짐 */
  const SHORE = course.shore ?? 2, shoreAt = (x, z) => { if (!course.shoreBy) return SHORE; const d0 = path.nearest(x, z).i * path.step, d = course.dir === 'rev' ? path.n * path.step - d0 : d0; let from = 0; /* shoreBy 는 정방향 거리 */ for (const [end, v] of course.shoreBy) { if (d >= from && d < end) return v; from = end; } return SHORE; }; /* 구간별 물가 거리(코스 거리 기준, 가장 가까운 코스 지점으로 정함) */
  const wetAt = (x, z) => !!lakeAt(x, z) || waterDist(x, z)[0] < shoreAt(x, z);
  let wetCut = 0;
  if (useImp && lakes.length) for (const k in impMesh) { const M = impMesh[k], kA = M.geometry.attributes.aKind, mm = new THREE.Matrix4(), cc = new THREE.Color(); let w = 0;
    for (let i = 0; i < impN[k]; i++) { M.getMatrixAt(i, mm); const x = mm.elements[12], z = mm.elements[14]; if (wetAt(x, z)) { wetCut++; continue; }
      if (w !== i) { M.setMatrixAt(w, mm); if (M.instanceColor) { M.getColorAt(i, cc); M.setColorAt(w, cc); } if (kA) kA.setX(w, kA.getX(i)); } w++; }
    impN[k] = w; }
  if (typeof window !== 'undefined') window.__wet = { cut: wetCut, shore: SHORE, lakes: lakes.map((L) => ({ name: L.name, sea: L.sea, level: +L.level.toFixed(2) })), at: (x, z) => !!lakeAt(x, z), wet: (x, z) => !!wetAt(x, z), dist: (x, z) => waterDist(x, z)[0] }; /* 시험용 */
  if (useImp) { for (const k in impMesh) { impMesh[k].count = impN[k]; if (impN[k]) group.add(impMesh[k]); else impMesh[k].geometry.dispose(); } }
  else { fm.count = nPine; bm2.count = nBroad; tm.count = placed;
    for (const o of [fm, bm2, tm]) { o.castShadow = true; o.receiveShadow = true; }
    group.add(fm, bm2, tm); }

  // 바위: 산악 코스는 길가·비탈에 많이, 평지·도시는 조금
  if (ROCKS.length) {
    const mtn = ['alps', 'stelvio', 'ventoux', 'seorak', 'mountain'].includes(thName);
    const nR = mtn ? 520 : thName === 'jeju' || thName === 'coast' ? 260 : th.city || th.flat ? 25 : 160;
    const rm = ROCKS.map((r) => { const o = new THREE.InstancedMesh(r.geo, r.mat, nR); o.count = 0; o.castShadow = true; o.receiveShadow = true; o.userData.shared = true; return o; });
    for (let t = 0, k = 0; k < nR && t < nR * 12; t++) {
      const i = Math.floor(rand() * (path.n + 1)), sg = rand() < 0.5 ? -1 : 1, i1 = Math.min(path.n, i + 1), i0 = Math.max(0, i - 1);
      let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
      const far = rand() < 0.35, lat = far ? 25 + rand() * 120 : 5.5 + Math.pow(rand(), 1.5) * 22;
      const x = path.x[i] + sx * lat * sg, z = path.z[i] + sz * lat * sg;
      if (path.nearest(x, z).dist < 5.5) continue;
      const gr = groundAt(x, z); if (sea && gr.y < sea.level + 0.5 && thName !== 'jeju') continue;
      if (lakes.length && lakeAt(x, z)) continue;
      if (th.flat && parkInside && !path.inside(x, z)) continue;
      const big = far && mtn ? 2.5 + rand() * 5 : 0.35 + Math.pow(rand(), 2.2) * (mtn ? 2.6 : 1.4);
      quat.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.4, rand() * 6.28, (rand() - 0.5) * 0.4));
      s.set(big * (0.8 + rand() * 0.4), big * (0.6 + rand() * 0.6), big * (0.8 + rand() * 0.4));
      m.compose(new THREE.Vector3(x, groundObj(x, z) - big * 0.18, z), quat, s);
      const o = rm[k % rm.length]; tint.setRGB(0.78, 0.78, 0.8).multiplyScalar(thName === 'jeju' ? 0.45 : thName === 'ventoux' ? 1.3 : 0.85 + rand() * 0.25); // 사진 질감이 붉어 회색 쪽으로
      o.setMatrixAt(o.count, m); o.setColorAt(o.count, tint); o.count++; k++;
    }
    for (const o of rm) if (o.count) group.add(o);
  }

  // 길가 풀숲 (라이더 주변만)
  const satCol = terr ? (x, z) => { const [lo, la] = path.lonlat(x, z), c = satAt(terr, lo, la); return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); } : null;
  const grassBase = terr ? (lakes.length ? (x, z) => { const g = groundFine(x, z); return lakeAt(x, z) ? { ...g, grass: 0 } : g; } : groundFine) : groundAt;
  const grassFn = street?.mask.park ? (x, z) => { const g = grassBase(x, z), nr = path.nearest(x, z); return street.mask.park[nr.i] && nr.dist > 5 ? { ...g, grass: g.grass * 0.3 } : g; } : grassBase; // 공원길 숲 바닥은 낙엽·흙이라 풀잎을 확 줄임
  const gc = new THREE.Color(th.grass), grass = makeGrass(path, grassFn, { colorAt: satCol,
    base: gc.clone().multiplyScalar(0.62).getHex(), tip: gc.clone().offsetHSL(-0.015, 0.06, 0.0).getHex(), max: 7000,
    avoid: (x, z) => (sea && groundAt(x, z).y < sea.level + 1.2) || (th.flat && parkInside && !path.inside(x, z)) || !!sideRoads?.onCar(x, z, 0.1) || onAsph2(x, z) || inBusLot(x, z) || (course.roadPoly && onWalk(x, z)) || onPier(x, z), /* 찻길 아스팔트 위에 풀이 났음(2026-12-24) */
  }, TIME);
  grass.mesh.userData.shared = false; group.add(grass.mesh);

  // 갈대밭 띠 (course.reeds — 2026-12-20 강릉 경포호): 호숫가 띠 + 습지 안. 길에서 roadHalf + 2.5 m 안에는 두지 않음
  const noReed = (i) => { const d = i * path.step; return fwdR(course.reeds?.none || []).some(([a, b]) => d >= a && d <= b); }; /* 갈대가 없는 물가(정방향 m) */
  if (course.reeds && lakes.length) {
    const R = course.reeds, fwd = (lo, la) => { const [a, b] = path.proj.fwd(lo, la); return [a * path.scale, b * path.scale]; };
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
    const nearC = new Set(); if (R.near) { for (let i = 0; i <= n; i += 4) { for (let a = -R.near; a <= R.near; a += 16) for (let c2 = -R.near; c2 <= R.near; c2 += 16) nearC.add(Math.floor((path.x[i] + a) / 16) * 100003 + Math.floor((path.z[i] + c2) / 16)); grow(path.x[i] - R.near, path.z[i] - R.near); grow(path.x[i] + R.near, path.z[i] + R.near); } } else /* near: 큰 강(8 × 5 km)은 코스에서 near m 안만 훑음 — 강 전체를 1.5 m 칸으로 훑어 화면이 1분 넘게 멈췄음(2026-12-27 한강) */
    for (const L of lakes) if (!L.sea) { grow(L.bx.x0, L.bx.z0); grow(L.bx.x0 + L.nx * L.C, L.bx.z0 + L.nz * L.C); }
    for (const P of R.polys || []) for (const [lo, la] of P) grow(...fwd(lo, la));
    const landOf = (i, x, z) => { const q = lakeSideOf(i); if (!q) return false; const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); return ((x - path.x[i]) * (path.z[i1] - path.z[i0]) - (z - path.z[i]) * (path.x[i1] - path.x[i0])) * q < 0; }; /* 호수 반대쪽(찻길 건너) */
    const half = (STREET.roadHalf || 4) + 1.2;
    const spots = placeReeds({ polys: R.polys, band: R.band || [0.3, 6], bandIf: R.bandIf, bandFar: R.bandFar, wide: R.wide, wetFar: R.wetFar, wideDense: R.wideDense, waterDist: (x, z) => { if (R.near && !nearC.has(Math.floor(x / 16) * 100003 + Math.floor(z / 16))) return [Infinity]; const w = waterDist(x, z); return w[1] && w[1].sea ? [Infinity] : w; }, lakeAt: (x, z) => lakeAt(x, z), fwd, inv: (x, z) => path.lonlat(x, z),
      ground: (x, z) => groundFine(x, z).y, bbox: (() => { const g = 10 + (R.bandFar || 0); return { x0: x0 - g, x1: x1 + g, z0: z0 - g, z1: z1 + g }; })(), /* 넓은 갈대밭(bandFar)은 호수 상자 밖까지 — 서쪽 물가가 호수 상자 끝이라 안 깔렸음 */ step: (R.step || 1.5) * (LOW_DETAIL ? 1.45 : 1), max: R.max || 24000,
      avoid: (x, z) => ((nr) => nr.dist < half || (nr.dist < half + 2.6 && lakeWalkW(nr.i) > 0) || (nr.dist < 45 && noReed(nr.i)) || (R.landNone && nr.dist < 160 && landOf(nr.i, x, z) && R.landNone(...path.lonlat(x, z))))(path.nearest(x, z)) || onPier(x, z) || !!sideRoads?.hit(x, z, 1.2) || !!(parked && parked.inLot(x, z)) }); /* 주차장 안에는 갈대 없음(2.1 km 흙 주차장 — 현장 자료 2026-12-24) */
    if (spots.length) group.add(makeReeds(spots, TIME));
    if (typeof window !== 'undefined') window.__reeds = spots.length / 6;
  }

  // 건물 (실제 국내 코스는 아래에서 브이월드 실제 건물로 바꿈 — fakeB 는 그때 길 가까운 상자를 숨기려고 남겨 둠)
  let fakeB = null; const fakeNear = [], fakeKey = [];
  // 인터넷이 없을 때를 위해 앱에 넣어 둔 OSM 실제 건물 (bike/osmb/<코스>.json) — 먼저 세우고, 그 자리에는 가짜 상자를 두지 않음
  if (th.bld) {
    const B = th.bld, bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), buildingMaterial(thName === 'paris' ? 2.9 : thName === 'jeju' || thName === 'lake' ? 2.6 : 3.3, kr), B.n);
    let k = 0; tries = 0;
    const lim = thName === 'jeju' || thName === 'lake' ? 400 : 700;
    while (k < B.n && tries++ < B.n * 20) {
      const [x, z] = randPt(); const near = path.nearest(x, z);
      const kc = kr ? KR_FAKE.pick(rand(), near.dist) : null; // 국내 실제 코스: 한국식 (낮은 집·상가·아파트)
      const w = kc ? kc.w[0] + rand() * (kc.w[1] - kc.w[0]) : B.w[0] + rand() * (B.w[1] - B.w[0]), d = kc ? (kc.d ? kc.d[0] + rand() * (kc.d[1] - kc.d[0]) : w * (0.6 + rand() * 0.6)) : B.d ? B.d[0] + rand() * (B.d[1] - B.d[0]) : w * (0.6 + rand() * 0.6);
      if (near.dist < (parkInside ? 90 : 14) + Math.max(w, d) * 0.6 || near.dist > lim) continue; // 공원 순환로는 공원 안쪽 길이라 건물과 거리를 둠
      if (parkInside && path.inside(x, z)) continue;
      const h0 = terr ? groundAt(x, z).y : heightAt(x, z);
      if (sea && h0 < sea.level + 3) continue;
      if (lakes.length && lakeAt(x, z)) continue;
      if (terr) { const g = groundAt(x, z); if (g.grass > 0.35) continue; } // 위성사진에서 시가지(초록 아닌 곳)에만
      else if (th.city && h0 > th.cityBase + 10) continue;
      if (taken && taken(x, z, Math.max(w, d) * 0.6)) continue; // OSM 실제 건물 자리
      if (street?.mask.park?.[near.i] && near.dist < 150) continue; // 숲 구간 길가에는 가짜 건물을 두지 않음 (현장 사진: 남산공원길에 상자 건물 없음)
      const far = smoothstep(40, 500, near.dist);
      const hgt = kc ? kc.h[0] + rand() * (kc.h[1] - kc.h[0]) : B.h[0] + rand() * (B.h[1] - B.h[0]) * (thName === 'nyc' ? 0.3 + far * 0.7 : 1);
      const i0 = near.i, i1 = Math.min(path.n, i0 + 2);
      quat.setFromAxisAngle(up, Math.atan2(path.x[i1] - path.x[i0], path.z[i1] - path.z[i0]));
      m.compose(new THREE.Vector3(x, h0 - 1, z), quat, new THREE.Vector3(w, hgt + 1, d)); bm.setMatrixAt(k, m);
      tint.setHex(kc ? kc.c[Math.floor(rand() * kc.c.length)] : B.c[Math.floor(rand() * B.c.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.08); bm.setColorAt(k, tint); fakeNear.push(near.dist); fakeKey.push(cellKey(...path.lonlat(x, z))); k++;
    }
    bm.count = k; bm.castShadow = bm.receiveShadow = true; group.add(bm); fakeB = bm;
  }


  // 실제 건물: 국내 실제 코스에서 브이월드 자료를 받아 세우고, 길 가까운 가짜 상자는 숨김 (bldg.js)
  let gone = false; const realB = { state: 'none', count: 0, osm: osmCount, cells: 0 };
  if (terr && course.real && course.country === 'KR' && VWORLD_KEY) {
    realB.state = 'loading';
    const rb = rng((course.seed || 7) + 991), zero = new THREE.Vector3(0, 0, 0), mm = new THREE.Matrix4();
    let pend = [], keys = [], timer = 0;
    const flush = () => { // 받아 둔 칸들을 한꺼번에 바꿔 끼움 (그물 수를 줄이려고 약 1.5초마다)
      timer = 0; if (gone || !keys.length) return;
      const feats = marks.length || course.bldgClear ? pend.filter((f) => !inMark(f)) : pend, ks = new Set(keys); pend = []; keys = []; /* 따로 지은 눈에 띄는 건물 자리는 건너뜀 */
      applyBldgFix(feats, course.bldgFix);
      const mesh = feats.length ? buildBuildings(feats, path, groundAt, rb, bldgLo) : null;
      if (mesh) { group.add(mesh); realB.count += mesh.userData.count; if (realB.state !== 'ok') { realB.state = 'ok'; realB.onReady?.(); } }
      for (const k of ks) { const m = osmCells.get(k); if (m) { group.remove(m); m.geometry.dispose(); m.material.dispose(); osmCells.delete(k); } } // 그 칸의 OSM 건물 빼기
      if (fakeB) { let ch = false; for (let i = 0; i < fakeB.count; i++) if (ks.has(fakeKey[i])) { fakeB.getMatrixAt(i, mm); mm.scale(zero); fakeB.setMatrixAt(i, mm); ch = true; } if (ch) fakeB.instanceMatrix.needsUpdate = true; } // 그 칸의 가짜 건물 숨김
      if (feats.length) { const inB = footprintGrid(feats, path, 1.5), touched = new Set(); // 새 건물 안에 든 나무 숨김
        for (const [k, idx, x, z] of treeRefs) if (inB(x, z, 0)) { impMesh[k].getMatrixAt(idx, mm); mm.scale(zero); impMesh[k].setMatrixAt(idx, mm); touched.add(k); }
        for (const k of touched) impMesh[k].instanceMatrix.needsUpdate = true; }
      realB.cells += ks.size;
    };
    realB.ready = fetchBuildings(path, window.__vwFetch, (fs, key) => { pend.push(...fs); keys.push(key); if (!timer) timer = setTimeout(flush, 1500); })
      .then((feats) => { clearTimeout(timer); flush(); realB.raw = feats.length; if (realB.state === 'loading') realB.state = 'empty'; })
      .catch((e) => { clearTimeout(timer); flush(); if (realB.state === 'loading') realB.state = 'fail'; realB.err = String(e.message || e); });
  }

  // 가을 낙엽 띠: 차도 가장자리 안쪽 1.1 m 와 바깥 1.2 m 에 낙엽 무늬 (가을에만 보임, 겨울엔 옅은 갈색으로 조금) — 국내 실제 코스
  let litterHook = null;
  if (kr) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const lg = cv.getContext('2d'), lr = rng(777);
    const LC = ['#c8401a', '#d98a1c', '#e0b422', '#8a5a24', '#b3301a', '#d6a02a'];
    for (let k = 0; k < 420 * (course.litter ?? 1); k++) { const u = lr(), x = lr() * 256, y = lr() * 256; if (u > 1 - Math.abs(x / 256 - 0.5) * 1.7) continue; // 띠 가운데(도로 끝선)에 몰림
      lg.fillStyle = LC[Math.floor(lr() * LC.length)]; lg.beginPath(); lg.ellipse(x, y, 3 + lr() * 3, 1.6 + lr() * 1.6, lr() * 3.14, 0, 6.283); lg.fill(); }
    const lt = new THREE.CanvasTexture(cv); lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 4;
    const LP = [], LUV = [], LI = [];
    const bare = fwdR(course.noLitter || []); for (const sg of [1, -1]) for (let i = 0; i < n; i++) { if (bare.some(([a, b]) => i * path.step >= a && i * path.step <= b)) continue; /* 나무가 없는 구간(고가 밑) */
      const base = LP.length / 3;
      for (const j of [i, i + 1]) { const j0 = Math.max(0, j - 1), j1 = Math.min(n, j + 1); let sx = path.z[j1] - path.z[j0], sz = -(path.x[j1] - path.x[j0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
        const onW = street && street.mask[sg > 0 ? 'L' : 'R'][j], y = path.y[j] + 0.135;
        for (const [o0, dy, u] of [[2.9, 0, 0], [3.98, 0, 0.47], [4.22, onW ? 0.16 : 0, 0.53], [5.3, onW ? 0.16 : -0.05, 1]]) { const o = o0 - 4 + STREET.roadHalf; /* 길 폭에 맞춤(전엔 반폭 4 m 로 고정) */ const gx = path.x[j] + sx * sg * o, gz = path.z[j] + sz * sg * o; LP.push(gx, !onW && o > STREET.roadHalf ? groundAt(gx, gz).y + 0.05 : y + dy, gz); /* 인도 없는 쪽 바깥 띠는 그 자리 땅 높이에(공중에 떠 있었음 — 무무 님 2026-12-04) */ LUV.push(u, (j * path.step) / 2.4); } }
      for (const q of [0, 2]) LI.push(base + q, base + 4 + q, base + 1 + q, base + 1 + q, base + 4 + q, base + 5 + q); // 차도 쪽 띠와 바깥 띠 (연석 옆면은 건너뜀)
    }
    const lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); lgeo.setAttribute('uv', new THREE.Float32BufferAttribute(LUV, 2)); lgeo.setIndex(LI); lgeo.computeVertexNormals();
    const lmat = new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const litter = new THREE.Mesh(lgeo, lmat); litter.receiveShadow = true; group.add(litter);
    litterHook = (se) => { litter.visible = se === 'autumn' || se === 'winter'; lmat.color.setHex(se === 'winter' ? 0x6b5a48 : 0xffffff); lmat.alphaTest = se === 'winter' ? 0.5 : 0.5; };
    litterHook(SEASON); SEASON_HOOKS.add(litterHook);
  }

  // 출발·정상 표지, 랜드마크
  const startGate = gate(path, 0.5, course.kind === 'outback' ? '출발 · 도착' : '출발 · 도착', 0xff7a1a); group.add(startGate);
  if (course.summitAt !== undefined) {
    const d = course.real ? path.fwd - 6 : course.summitAt * path.length;
    group.add(gate(path, d, '⛰ ' + course.summit, 0xd62d50));
  }
  for (const T of path.turns || []) group.add(gate(path, T - 8, '↩ ' + (course.turnName || '반환점'), 0xd62d50)); // 순환 코스 속 반환점 표지
  if (course.cityFar && terr) group.add(cityFar(path, course.cityFar.gy ? (x, z) => lakeAt(x, z) ? { y: 999 } : groundAt(x, z) : groundAt, { gy: course.cityFar.gy, x0: b.minX - margin, x1: b.maxX + margin, z0: b.minZ - margin, z1: b.maxZ + margin }));
  if (course.landmark && path.proj) {
    const [lx, lz] = path.ll(...course.landmark.ll), ly = heightAt(lx, lz);
    group.add(landmark(course.landmark.type, lx, ly, lz));
  }
  /* 태양광 지붕 주차장(course.carports: [{ ll, w, d, ry }]) — 항공사진 2.5 km 버스·승용차 주차장 두 동. 옥상이 아니라 옆에서 보이는 기둥과 처마가 주인공 */
  for (const V of (path.proj && course.carports) || []) { const [cx, cz] = path.ll(V.ll[0], V.ll[1]), y0 = seenY(cx, cz), g = new THREE.Group(), st = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.5, metalness: 0.4 }), pv = new THREE.MeshStandardMaterial({ color: 0x1d2b45, roughness: 0.35, metalness: 0.3 });
    const add = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); };
    add(V.w, 0.12, V.d, pv, 0, 3.9, 0, 0.07); for (const s2 of [-1, 1]) add(V.w, 0.22, 0.12, st, 0, 3.85 - s2 * V.d * 0.035, s2 * V.d / 2);
    for (let x = -V.w / 2 + 1; x <= V.w / 2 - 1; x += 5.2) { add(0.22, 3.9, 0.3, st, x, 1.95, 0); add(0.16, 0.24, V.d * 0.9, st, x, 3.72, 0, 0.07); }
    g.position.set(cx, y0, cz); g.rotation.y = V.ry || 0; g.name = 'carport'; group.add(g); }
  /* 둥근 꽃정원(course.roundGarden: { ll, r }) — 항공사진 정방향 1.6 km: 가운데 돌마당, 부채꼴 화단, 살 모양 길, 바깥 둥근 길. 화단 둘레는 낮은 덤불 */
  for (const V of (path.proj && [].concat(course.roundGarden || [])) || []) { const [cx, cz] = path.ll(V.ll[0], V.ll[1]), R = V.r, P4 = [], C4 = [], I4 = [], NA = 120, NR = Math.round(R / 0.9), c5 = new THREE.Color(), NS2 = 10, bush = [], onLand = (x, z) => { if (clearOf(x, z) < 0.7 || lakeAt(x, z)) return false; const nr = path.nearest(x, z), i0 = Math.max(0, nr.i - 1), i1 = Math.min(n, nr.i + 1), sd = (x - path.x[nr.i]) * (path.z[i1] - path.z[i0]) - (z - path.z[nr.i]) * (path.x[i1] - path.x[i0]), ls = lakeSideOf(nr.i); return !ls || Math.sign(sd) !== ls; }; /* 길 건너 호숫가 쪽으로 정원이 넘어가지 않게 */
    const kind = (q, a) => { const f = ((a / (Math.PI * 2)) * NS2) % 1, w = 1.0 / Math.max(3, q) * NS2 / (Math.PI * 2); return q > R * 0.87 ? 1 : q < R * 0.27 ? 3 : q < R * 0.44 ? 2 : f < w || f > 1 - w ? 1 : 0; }, KC = [0x6f7f4c, 0xd9cba6, 0xa8a39a, 0x8f9a72];
    for (let k = 0; k <= NR; k++) for (let a = 0; a < NA; a++) { const q = R * k / NR, t = a / NA * Math.PI * 2, x = cx + Math.cos(t) * q, z = cz + Math.sin(t) * q; P4.push(x, seenY(x, z) + 0.07, z); c5.setHex(KC[kind(q, t)]).offsetHSL(0, 0, (rand() - 0.5) * 0.03); C4.push(c5.r, c5.g, c5.b);
      if (k < NR) { const b = k * NA + a, b2 = k * NA + (a + 1) % NA, mx = cx + Math.cos(t + 0.026) * (q + R / NR / 2), mz = cz + Math.sin(t + 0.026) * (q + R / NR / 2); if (onLand(mx, mz)) I4.push(b, b2, b + NA, b + NA, b2, b2 + NA); } }
    if (I4.length) { const g4 = new THREE.BufferGeometry(); g4.setAttribute('position', new THREE.Float32BufferAttribute(P4, 3)); g4.setAttribute('color', new THREE.Float32BufferAttribute(C4, 3)); g4.setIndex(I4); g4.computeVertexNormals(); const m5 = new THREE.Mesh(g4, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m5.receiveShadow = true; m5.name = 'roundGarden'; group.add(m5); }
    for (let s2 = 0; s2 < NS2; s2++) for (const q of [R * 0.48, R * 0.83]) { const L = q * Math.PI * 2 / NS2 - 2.6; for (let u = 0; u < L; u += 0.75) { const t = (s2 / NS2) * Math.PI * 2 + (1.3 + u) / q, x = cx + Math.cos(t) * q, z = cz + Math.sin(t) * q; if (clearOf(x, z) > 1.2 && onLand(x, z)) bush.push([x, z, 1]); } for (let u = 0; u < 5; u++) { const qq = R * (0.52 + rand() * 0.27), t = ((s2 + 0.15 + rand() * 0.7) / NS2) * Math.PI * 2, x = cx + Math.cos(t) * qq, z = cz + Math.sin(t) * qq; if (clearOf(x, z) > 1.2 && onLand(x, z)) bush.push([x, z, 0]); } }
    if (bush.length) { const bm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.45, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), bush.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), FL = [0x7a5b3a, 0x9a7b4a, 0x6c4a3c, 0x7f7a45];
      bush.forEach(([x, z, e], k) => { m4.compose(new THREE.Vector3(x, seenY(x, z) + 0.2, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28), new THREE.Vector3(1, e ? 0.95 : 0.8 + rand() * 0.5, 1)); bm.setMatrixAt(k, m4); bm.setColorAt(k, c5.setHex(e ? 0x56703f : FL[Math.floor(rand() * 4)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06)); }); bm.castShadow = bm.receiveShadow = true; bm.name = 'gardenBush'; group.add(bm); } }
  /* 편의시설(course.facilities — 2026-12-21 무무 님 「화장실, 샤워장 등」): 공중화장실·샤워장을 작은 단층 건물로. 문 쪽이 가장 가까운 길을 봄 */
  for (const F of (path.proj && course.facilities) || []) {
    const [fx, fz] = path.ll(F.ll[0], F.ll[1]), nr = path.nearest(fx, fz); if (nr.dist < STREET.roadHalf + 4) continue;
    const g = F.kind === 'canopy' ? canopy() : F.kind === 'umbrella' ? umbrella() : facility(F.kind); g.position.set(fx, groundObj(fx, fz) + 0.05, fz); g.rotation.y = Math.atan2(path.x[nr.i] - fx, path.z[nr.i] - fz); group.add(g);
  }

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x55603f, 0.5); group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.8);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 600 });
  group.add(sun, sun.target);
  /** 해와 그림자 범위를 내 캐릭터 주변으로 옮김 */
  // 라이더 둘레 세밀 지형 조각: 480 m 네모를 2.4 m 간격으로 다시 그림, 50 m 넘게 움직이면 옮겨 그림
  let patch = null;
  if (terr) {
    const HALF = 240, NS = 200, cellP = (HALF * 2) / NS;
    const pg = new THREE.PlaneGeometry(HALF * 2, HALF * 2, NS, NS); pg.rotateX(-Math.PI / 2);
    pg.setAttribute('aSplat', new THREE.Float32BufferAttribute(new Float32Array((NS + 1) ** 2 * 4), 4));
    const painter = hires ? hiresPainter(course.id, hires, path, terr, hires.size || 2048) : null; // 국내 코스: 고해상도 항공사진
    const pmat = satMaterial(painter ? painter.tex : terr.sat, { value: new THREE.Vector4(0, 0, 0, 0) }); pmat.polygonOffset = true; pmat.polygonOffsetFactor = -1; pmat.polygonOffsetUnits = -1;
    const pm = new THREE.Mesh(pg, pmat); pm.receiveShadow = true; pm.frustumCulled = false; pm.visible = false; group.add(pm);
    if (RIB) { /* 길가 땅 띠 그리기: 색은 둘레 땅과 같은 항공사진·재질을 그대로 이어 씀(이음매가 안 보이게) */
      const P = [], I2 = [], NE = RIB.E.length, loop = course.kind === 'loop';
      for (const sg of [1, -1]) { const b0 = P.length / 3; for (let i = 0; i <= path.n; i++) { const [sx, sz] = ribN(i), h = ribEdge(i, sg), rh = (course.roadHalf || 4) + (path.extra ? path.extra[i] : 0);
          for (const o of [rh - 0.1, Math.max(rh + 0.02, h - 0.02), ...RIB.E.slice(1).map((e) => h + e)]) { const x = path.x[i] + sx * sg * o, z = path.z[i] + sz * sg * o, nr = path.nearest(x, z), far = Math.min(Math.abs(nr.i - i), loop ? path.n - Math.abs(nr.i - i) : 1e9) > 14, g = groundAt(x, z), e = o - h; P.push(x, far ? g.y - 0.6 : e > RIB.out - 1 ? Math.min(g.y, groundRaw(x, z).y + detailAt(x, z)) - 0.25 : e < 0.1 ? (k2 => k2 && o > rh ? Math.min(path.y[i] - 0.05, k2[0] - 0.25 * k2[1]) : path.y[i] - 0.05)(srY ? srY(x, z) : null) : g.y, z); } }
        for (let i = 0; i < path.n; i++) for (let k = 0; k < NE; k++) { const a = b0 + i * (NE + 1) + k, b = a + NE + 1; sg > 0 ? I2.push(a, a + 1, b, b, a + 1, b + 1) : I2.push(a, b, a + 1, a + 1, b, b + 1); } }
      if (!loop) for (const [i, dirS] of [[0, -1], [path.n, 1]]) { /* 출발·도착 너머 반원: 띠가 끝 선에서 칼로 자른 듯 끊겨 땅이 한 단 낮아 보였음(2026-12-27 무무 님 사진) */
        const [sx, sz] = ribN(i), tx = -sz * dirS, tz = sx * dirS, NA = 12, OF = [0, course.roadHalf || 4, ...RIB.E.map((e) => (course.roadHalf || 4) + e + 0.02)], b0 = P.length / 3; for (let a = 0; a <= NA; a++) { const th2 = a / NA * Math.PI, cx2 = Math.cos(th2), sn = Math.sin(th2); for (const o of OF) { const x = path.x[i] + (sx * cx2 + tx * sn) * o, z = path.z[i] + (sz * cx2 + tz * sn) * o, g = groundAt(x, z), last = o > (course.roadHalf || 4) + RIB.out - 1; P.push(x, o <= (course.roadHalf || 4) + 0.05 ? path.y[i] - 0.08 : last ? Math.min(g.y, groundRaw(x, z).y + detailAt(x, z)) - 0.25 : g.y, z); } }
        const W = OF.length; for (let a = 0; a < NA; a++) for (let k = 0; k < W - 1; k++) { const q = b0 + a * W + k; I2.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); } }
      { const V = (q) => [P[q * 3], P[q * 3 + 2]]; for (let q = 0; q < I2.length; q += 3) { const [A, B2, C] = [V(I2[q]), V(I2[q + 1]), V(I2[q + 2])]; if ((B2[0] - A[0]) * (C[1] - A[1]) - (B2[1] - A[1]) * (C[0] - A[0]) > 0) { const t = I2[q + 1]; I2[q + 1] = I2[q + 2]; I2[q + 2] = t; } } }
      const rgx = new THREE.BufferGeometry(); rgx.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const NP = P.length / 3, uvx = new Float32Array(NP * 2), spx = new Float32Array(NP * 4); for (let q = 0; q < NP; q++) { spx[q * 4] = 1; if (!painter) { const [lo, la] = path.lonlat(P[q * 3], P[q * 3 + 2]); uvx[q * 2] = (lo - terr.box.w) / (terr.box.e - terr.box.w); uvx[q * 2 + 1] = (la - terr.box.s) / (terr.box.n - terr.box.s); } }
      rgx.setAttribute('uv', new THREE.BufferAttribute(uvx, 2)); rgx.setAttribute('aSplat', new THREE.BufferAttribute(spx, 4)); rgx.setIndex(I2); rgx.computeVertexNormals();
      const rm = satMaterial(painter ? painter.tex : terr.sat, { value: new THREE.Vector4(0, 0, 0, 0) }), obc = rm.onBeforeCompile; rm.side = THREE.DoubleSide;
      rm.onBeforeCompile = (sh, rr) => { obc(sh, rr); sh.uniforms.uPc = patchU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uPc;').replace('#include <uv_vertex>', `#include <uv_vertex>\n${painter ? `{ vec3 wq = (modelMatrix * vec4(position, 1.0)).xyz; vMapUv = vec2((wq.x - uPc.x + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}, 1.0 - (wq.z - uPc.y + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}); }` : ''}`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uPc;').replace('#include <map_fragment>', '').replace(/if \(uPatch\.w > 0\.5[^;]*discard;/, 'if (abs(vWPos.x - uPc.x) > uPc.z || abs(vWPos.z - uPc.y) > uPc.z) discard; #MAPF'); sh.fragmentShader = sh.fragmentShader.replace('#MAPF', '\n#include <map_fragment>\n'); };
      rm.customProgramCacheKey = () => 'sat-ribbon' + (painter ? 1 : 0); const rmesh = new THREE.Mesh(rgx, rm); rmesh.receiveShadow = true; rmesh.name = 'ribbon'; group.add(rmesh);
    }
    const base = pg.attributes.position.array.slice(), B = terr.box, NV = (NS + 1) ** 2;
    const nY = new Float32Array(NV), nUV = new Float32Array(NV * 2), nS = new Float32Array(NV * 4), nN = new Float32Array(NV * 3), IDX = pg.index.array, NT = IDX.length / 3;
    let at = null, job = null, paintDone = true; // 다시 그리기를 여러 프레임에 나눠 함 (한 번에 하면 태블릿에서 0.15초 넘게 멈칫)
    const finish = (j) => {
      const P = pg.attributes.position;
      for (let i = 0; i < NV; i++) P.setXYZ(i, j.cx + base[i * 3], nY[i], j.cz + base[i * 3 + 2]);
      pg.attributes.normal.array.set(nN); pg.attributes.normal.needsUpdate = true; // 법선은 work()에서 프레임마다 나눠 미리 계산
      pg.attributes.uv.array.set(nUV); pg.attributes.aSplat.array.set(nS);
      P.needsUpdate = pg.attributes.uv.needsUpdate = pg.attributes.aSplat.needsUpdate = true;
      patchU.value.set(j.cx, j.cz, HALF - 1.5, 1); pm.visible = true; at = { x: j.cx, z: j.cz };
    };
    const work = (budget) => {
      const t0 = performance.now(), j = job;
      while (j.i < NV) {
        const i = j.i++, lx = base[i * 3], lz = base[i * 3 + 2], x = j.cx + lx, z = j.cz + lz, g = groundAt(x, z);
        const edge = 1 - smoothstep(HALF - 45, HALF - 3, Math.max(Math.abs(lx), Math.abs(lz)));
        nY[i] = g.y + detailAt(x, z, g) * edge - 0.35 * (g.rib || 0); if (BK && g.rib) { const nr = path.nearest(x, z), e = nr.dist - STREET.roadHalf - (path.extra ? path.extra[nr.i] : 0); if (e < 11) nY[i] = Math.min(nY[i], path.y[nr.i] - 0.45); } /* 옹벽·가파른 비탈: 2.4 m 칸이 벽 앞으로 뾰족하게 삐져나옴 → 띠가 덮는 안쪽은 길보다 낮게 */ /* 길가 띠 밑으로 숨음 */
        if (painter) { nUV[i * 2] = (lx + HALF) / (2 * HALF); nUV[i * 2 + 1] = 1 - (lz + HALF) / (2 * HALF); } // 조각 그림 좌표
        else { const [lo, la] = path.lonlat(x, z); nUV[i * 2] = (lo - B.w) / (B.e - B.w); nUV[i * 2 + 1] = (la - B.s) / (B.n - B.s); } nS[i * 4] = g.grass; nS[i * 4 + 1] = 1 - g.grass;
        if ((i & 255) === 0 && performance.now() - t0 > budget) return;
      }
      // 법선도 나눠서 계산 (재발 방지, 2026-11-26 남산 「오르막·내리막에서 순간순간 걸림」 제보):
      // 예전엔 다 그린 순간 computeVertexNormals(삼각형 8만 개)를 한 번에 돌려 50 m마다 한 프레임이 멈칫했음.
      // 같은 방식(삼각형 넓이만큼 가중한 면 법선 합)을 프레임마다 예산 안에서 조금씩 함
      if (j.t === undefined) { j.t = 0; nN.fill(0); }
      while (j.t < NT) {
        const t = j.t++, a = IDX[t * 3], b = IDX[t * 3 + 1], c = IDX[t * 3 + 2];
        // three.js computeVertexNormals와 똑같이: (C−B) × (A−B)
        const ux = base[c * 3] - base[b * 3], uy = nY[c] - nY[b], uz = base[c * 3 + 2] - base[b * 3 + 2];
        const vx = base[a * 3] - base[b * 3], vy = nY[a] - nY[b], vz = base[a * 3 + 2] - base[b * 3 + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const v of [a, b, c]) { nN[v * 3] += nx; nN[v * 3 + 1] += ny; nN[v * 3 + 2] += nz; }
        if ((t & 1023) === 0 && performance.now() - t0 > budget) return;
      }
      if (j.k === undefined) j.k = 0;
      while (j.k < NV) { const k = j.k++, l = Math.hypot(nN[k * 3], nN[k * 3 + 1], nN[k * 3 + 2]) || 1; nN[k * 3] /= l; nN[k * 3 + 1] /= l; nN[k * 3 + 2] /= l; }
      if (!paintDone) return; // 사진 조각이 다 그려질 때까지 기다렸다가 함께 바꿈
      job = null; finish(j); painter?.commit();
    };
    patch = {
      update(p, force) {
        if (job) { work(force ? 1e9 : 5); return; }
        if (!force && at && Math.hypot(p.x - at.x, p.z - at.z) < 50) return;
        job = { cx: Math.round(p.x / cellP) * cellP, cz: Math.round(p.z / cellP) * cellP, i: 0 };
        if (painter) { paintDone = false; const first = !at; const pr = painter.paint(job.cx, job.cz, HALF); if (first) { paintDone = true; painter.commit(); pr.then(() => painter.commit()); } else pr.then(() => { paintDone = true; }); }
        work(force || !at ? 1e9 : 5); // 처음(코스 열 때)은 한 번에, 달리는 중에는 프레임마다 조금씩
      },
    };
  }
  /* 별·달·노을 (무무 님 2026-12-04). 하늘 사진은 낮 사진이라 밤엔 어둡게만 했음 → 그 위에 덧그림. 라이더를 따라다님(followSun)
     별: 점 900개(윗반구), 밤에만.  달: 둥근 판 + 달무리, 해 반대쪽 하늘.  노을: 해 쪽 지평선이 주황, 위로 갈수록 분홍 → 투명한 둥근 지붕 */
  const skyFx = new THREE.Group(); skyFx.renderOrder = -5; scene.add(skyFx);
  const sunAz = Math.atan2(SUN_DIR.x, SUN_DIR.z), srng = rng(4242), SP = [], SC = [];
  /* 구름 뒤 별은 가림: 하늘 사진에서 그 방향이 구름(밝고 채도 낮음)인지 읽어 별 밝기를 줄임 — 별이 구름을 뚫고 보였음(무무 님 2026-12-04) */
  let skyPx = null; try { const im = sky?.bg?.image; if (im) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, 512, 256); skyPx = cx.getImageData(0, 0, 512, 256).data; } } catch (e) { skyPx = null; }
  const cloudAt = (dx, dy, dz) => { if (!skyPx) return 0; const u = Math.atan2(dz, dx) / (Math.PI * 2) + 0.5, v = Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5, px = Math.min(511, Math.floor(u * 512)), py = Math.min(255, Math.floor((1 - v) * 256)), i = (py * 512 + px) * 4;
    const r = skyPx[i] / 255, g = skyPx[i + 1] / 255, b = skyPx[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0; return smoothstep(0.34, 0.14, sat) * smoothstep(0.35, 0.62, mx); };
  for (let k = 0; k < 900; k++) { const u = srng(), az = srng() * Math.PI * 2, el = Math.asin(0.06 + u * 0.94), r = 2600, b0 = 0.45 + srng() ** 3 * 0.9, t = srng(), b = b0 * (1 - cloudAt(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))) ** 2; SP.push(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r); SC.push(b * (0.85 + t * 0.15), b * 0.92, b * (1 - t * 0.2)); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); sgeo.setAttribute('color', new THREE.Float32BufferAttribute(SC, 3));
  const stars = new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending })); stars.frustumCulled = false; skyFx.add(stars);
  const mcv = document.createElement('canvas'); mcv.width = mcv.height = 256; { const c = mcv.getContext('2d'), g1 = c.createRadialGradient(128, 128, 30, 128, 128, 128); g1.addColorStop(0, 'rgba(215,225,255,0.55)'); g1.addColorStop(0.32, 'rgba(190,205,255,0.16)'); g1.addColorStop(1, 'rgba(180,200,255,0)'); c.fillStyle = g1; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#f4f1e6'; c.beginPath(); c.arc(128, 128, 40, 0, 7); c.fill(); c.fillStyle = 'rgba(150,150,150,0.28)'; for (const [x, y, r] of [[116, 116, 11], [140, 124, 8], [124, 142, 9], [144, 146, 5], [108, 134, 5]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
  const mtex = new THREE.CanvasTexture(mcv); mtex.colorSpace = THREE.SRGBColorSpace;
  const moonS = new THREE.Sprite(new THREE.SpriteMaterial({ map: mtex, transparent: true, opacity: 0, fog: false, depthWrite: false })); moonS.scale.setScalar(560); { const az = sunAz + Math.PI * 0.82, el = 0.62, r = 2500; moonS.position.set(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r); } skyFx.add(moonS);
  const duskMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, uniforms: { uK: { value: 0 }, uAz: { value: sunAz } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK, uAz; varying vec3 vD;
      void main(){ float h = clamp(vD.y, 0.0, 1.0), az = atan(vD.x, vD.z), dAz = abs(atan(sin(az - uAz), cos(az - uAz))) / 3.14159;
        float toSun = 1.0 - smoothstep(0.0, 0.75, dAz);                       /* 해 쪽 1 → 반대쪽 0 */
        vec3 low = mix(vec3(0.95, 0.5, 0.42), vec3(1.0, 0.52, 0.16), toSun);  /* 지평선: 해 쪽 주황, 반대쪽 분홍 */
        vec3 hi = mix(vec3(0.42, 0.34, 0.6), vec3(0.95, 0.45, 0.5), toSun);   /* 위: 보라~분홍 */
        vec3 col = mix(low, hi, smoothstep(0.0, 0.42, h));
        float a = min(1.0, (1.0 - smoothstep(0.02, 0.72, h)) * (0.55 + 0.6 * toSun) * uK * 1.2) * step(-0.02, vD.y);
        gl_FragColor = vec4(col, a); }` });
  const duskDome = new THREE.Mesh(new THREE.SphereGeometry(2700, 32, 16), duskMat); duskDome.frustumCulled = false; duskDome.visible = false; skyFx.add(duskDome);
  const skyNight = () => { const nt = 1 - Math.min(1, Math.max(0, (day.f - 0.08) / 0.4)), clear = wxNow === 'clear' ? 1 : wxNow === 'cloudy' ? 0.55 : 0; /* 흐림·비·눈·안개에는 별·달·노을이 안 보임 */
    stars.material.opacity = nt * clear; stars.visible = stars.material.opacity > 0.01; moonS.material.opacity = nt * (clear * 0.9 + 0.1 * (wxNow === 'overcast' ? 1 : 0)); moonS.visible = moonS.material.opacity > 0.01;
    duskMat.uniforms.uK.value = Math.min(1, day.warm * 1.25) * clear * 0.85; duskDome.visible = duskMat.uniforms.uK.value > 0.01; };
  const followSun = (p) => { skyFx.position.copy(p); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN_DIR, 300); patch?.update(p); grass.update(p); };
  followSun(path.at(0));

  scene.add(group);
  /** 날씨 반영: 해 세기, 하늘빛, 안개 거리, 젖은 길 */
  const fogBase = { near: scene.fog.near, far: scene.fog.far };
  /* 날씨 + 밤낮을 함께 반영. 밤낮(daylight.js): f 0(밤)~1(낮), warm 노을 기운. 밤은 「길은 잘 보이는 밤」(무무 님 2026-12-02) — 달빛 같은 푸른 빛을 남김 */
  const fogCol0 = scene.fog.color.clone(), sunCol0 = sun.color.clone(), hemiSky0 = hemi.color.clone(), hemiGnd0 = hemi.groundColor.clone(), day = { f: 1, warm: 0 }; let wxNow = 'clear';
  const moon = new THREE.Color(0x8fa6e6), dusk = new THREE.Color(0xff9a5c), nightSky = new THREE.Color(0x5c6ea8), nightGnd = new THREE.Color(0x1c2236), lerp = (a, b, t) => a + (b - a) * t;
  const applyLight = () => {
    const kind = wxNow, f = day.f, w = day.warm * (kind === 'clear' || kind === 'cloudy' ? 1 : 0.3);
    const L = { clear: [3.05, 0.45, 0.72], cloudy: [2.1, 0.55, 0.9], /* 맑음·구름 조금: 해는 조금 세게, 둘러싼 빛은 약하게 → 길 위 나무 그림자가 또렷(현장 사진는 그림자가 길을 덮음, 2026-12-04). 전 값 2.8/0.5/0.9 · 2.0/0.6/1.0 */ overcast: [0.55, 0.9, 1.25], fog: [0.45, 0.9, 1.2], rain: [0.4, 0.85, 1.15], snow: [0.6, 1.0, 1.3] }[kind] || [2.8, 0.5, 0.9];
    sun.intensity = lerp(0.42, L[0] * lerp(1, 0.7, w), f); sun.color.copy(moon).lerp(sunCol0, f).lerp(dusk, w * 0.85);
    hemi.intensity = lerp(0.55, L[1], f); hemi.color.copy(nightSky).lerp(hemiSky0, f).lerp(dusk, w * 0.25); hemi.groundColor.copy(nightGnd).lerp(hemiGnd0, f);
    scene.environmentIntensity = L[2] * lerp(0.2, 1, f); scene.backgroundIntensity = lerp(0.06, 1, f) * lerp(1, 0.8, w);
    sun.castShadow = (kind === 'clear' || kind === 'cloudy') && f > 0.5;
    scene.fog.color.copy(fogCol0).multiplyScalar(lerp(0.09, 1, f)).lerp(dusk, w * 0.22 * f);
    const F = { fog: [15, 260], rain: [60, 900], snow: [40, 600], overcast: [300, fogBase.far * 0.8] }[kind] || [fogBase.near, fogBase.far];
    scene.fog.near = F[0]; scene.fog.far = F[1];
    const wet = kind === 'rain'; for (const rm of roadMats) { rm.roughness = wet ? 0.22 : 0.85; rm.color.setScalar(wet ? 0.5 : 1); rm.envMapIntensity = wet ? 1.6 : 1; } // 젖은 길: 어둡고 하늘이 비침
    street?.setNight?.(f);
  };
  const setWeather = (kind) => { wxNow = kind; applyLight(); skyNight(); };
  const setDaylight = (d) => { day.f = d.f; day.warm = d.warm; NIGHT.value = 1 - Math.min(1, Math.max(0, (d.f - 0.1) / 0.45)); applyLight(); skyNight(); };
  return { startGate, seenY, ribAt, lakeAt, lakes, path, group, street, sideRoads, satCol, realB, parked, heightAt, groundAt, surfAt: (x, z) => { const g = groundAt(x, z); return g.y + detailAt(x, z, g); }, sun, followSun, grass, setWeather, setDaylight, patch, dispose() { gone = true; scene.remove(skyFx); if (litterHook) SEASON_HOOKS.delete(litterHook); for (const h of hooks) SEASON_HOOKS.delete(h); scene.remove(group); envTex?.dispose(); group.traverse((o) => { if (o.userData.shared) return; o.geometry?.dispose(); for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { if (m.map && m.map !== TEX.road && !m.map.userData?.keep) m.map.dispose(); m.dispose?.(); } /* 재질이 여러 개(보행 차로가 있는 길 = 재질 2개)면 배열이라 .map 이 배열 함수로 읽혀 여기서 죽었음 → 코스를 다시 불러올 때마다 세계가 통째로 비었음(S23 Ultra, 2026-12-05) */ o.customDepthMaterial?.dispose(); }); } };
}

function roadTexture() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.06)`; g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
  g.fillStyle = '#eeeeee'; g.fillRect(4, 0, 4, 256); g.fillRect(120, 0, 4, 256);
  g.fillStyle = '#ffc928'; g.fillRect(62, 0, 4, 150);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gate(path, d, text, color) {
  const g = new THREE.Group();
  const p = path.at(d), q = path.at(d + 2);
  const mat = new THREE.MeshLambertMaterial({ color });
  for (const sx of [-5.2, 5.2]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), mat); post.position.set(sx, 1.5, 0); /* 아래로 3 m 더 박음 — 물가 비탈에서 기둥 밑이 떴음 */ g.add(post); }
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160;
  const c = cv.getContext('2d'); c.fillStyle = '#' + color.toString(16).padStart(6, '0'); c.fillRect(0, 0, 1024, 160);
  c.fillStyle = '#fff'; c.font = 'bold 84px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 512, 84, 980);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  banner.position.set(0, 6, 0); banner.rotation.y = Math.PI; g.add(banner);
  g.position.copy(p); g.lookAt(q.x, p.y, q.z);
  return g;
}

/** 공중화장실·샤워장 (현장 사진: 흰 판벽 단층 + 파란 띠, 짙은 회색 지붕). 상호·글자는 없이 그림 표지만 */
let facTex = null;
function facility(kind) {
  const g = new THREE.Group(), M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (!facTex && typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#1f5fa8'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#fff';
    const man = (cx, skirt) => { x.beginPath(); x.arc(cx, 14, 7, 0, 7); x.fill(); if (skirt) { x.beginPath(); x.moveTo(cx - 12, 50); x.lineTo(cx + 12, 50); x.lineTo(cx + 5, 24); x.lineTo(cx - 5, 24); x.fill(); } else x.fillRect(cx - 7, 24, 14, 26); x.fillRect(cx - 6, 50, 4, 10); x.fillRect(cx + 2, 50, 4, 10); };
    man(40, false); man(88, true); facTex = new THREE.CanvasTexture(c); facTex.colorSpace = THREE.SRGBColorSpace; }
  if (kind === 'shower') { // 지붕 있는 개방형 샤워장: 콘크리트 바닥 + 기둥 넷 + 지붕 + 샤워 기둥 셋
    add(new THREE.BoxGeometry(6, 0.2, 3.4), M(0xbdbab2), 0, 0.1, 0);
    for (const sx of [-2.8, 2.8]) for (const sz of [-1.5, 1.5]) add(new THREE.BoxGeometry(0.15, 2.6, 0.15), M(0x8d949b), sx, 1.4, sz);
    add(new THREE.BoxGeometry(6.4, 0.18, 3.8), M(0x2f6fb0), 0, 2.75, 0);
    for (const sx of [-1.6, 0, 1.6]) { add(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), M(0xc9ced3), sx, 1.2, -1.2); add(new THREE.CylinderGeometry(0.12, 0.05, 0.08, 8), M(0xc9ced3), sx, 2.25, -1.0); }
    return g;
  }
  // 화장실: 8 × 5 m 흰 판벽 단층, 파란 띠, 짙은 회색 지붕, 문 둘(어두운 칸) + 그림 표지
  const W = 8, D = 5, H = 3.1;
  add(new THREE.BoxGeometry(W, H, D), M(0xeeeeea), 0, H / 2, 0);
  add(new THREE.BoxGeometry(W + 0.02, 0.35, D + 0.02), M(0x2f6fb0), 0, H - 0.5, 0);
  add(new THREE.BoxGeometry(W + 0.8, 0.25, D + 0.8), M(0x55595e), 0, H + 0.12, 0);
  for (const sx of [-2, 2]) add(new THREE.BoxGeometry(1.1, 2.2, 0.06), M(0x3a3f45), sx, 1.1, D / 2 + 0.01);
  if (facTex) { const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: facTex })); sign.position.set(0, 2.15, D / 2 + 0.03); g.add(sign); }
  return g;
}
/** 산 아래 멀리 펼쳐진 시내(전망 쪽이 빈 언덕이었음 — 남산 1.44 km, 2026-12-25). 실제 건물 자료가 닿지 않는 먼 곳만 채우는 배경: 네모 건물 + 창 무늬(밤에는 불빛). 실제 배치가 아니라 분위기를 내는 것 */
function cityFar(path, groundAt, B) {
  const S = 128, mk = (night) => { const c = document.createElement('canvas'); c.width = S; c.height = S * 2; const g = c.getContext('2d'); g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, S, S * 2); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let y = 0; y < 20; y++) for (let x = 0; x < 9; x++) { const v = r(); if (night) { if (v < 0.42) continue; g.fillStyle = v > 0.8 ? '#ffe3b0' : v > 0.6 ? '#ffd08a' : '#cfe0ff'; } else g.fillStyle = v > 0.5 ? '#8b98a3' : '#a3aeb6'; g.fillRect(3 + x * 14, 5 + y * 12.6, 9, 7.4); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  let s = 90210; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [], cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2; const inT = (x, z) => x > B.x0 + 15 && x < B.x1 - 15 && z > B.z0 + 15 && z < B.z1 - 15;
  for (let k = 0; k < 30000 && L.length < 2600; k++) { const a = R() * 6.28318, rr = 500 + 2300 * Math.pow(R(), 0.8), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, nd = path.nearest(x, z).dist; if (nd < 520) continue; let y = B.gy ? 12 : 34; if (inT(x, z)) { const g = groundAt(x, z); if (g.y > 88 || g.forest > 0.35) continue; if (Math.abs(groundAt(x + 25, z).y - g.y) > 5 || Math.abs(groundAt(x, z + 25).y - g.y) > 5) continue; y = g.y; } else if (x > B.x0 - 40 && x < B.x1 + 40 && z > B.z0 - 40 && z < B.z1 + 40) continue;
    const hi = Math.sin(x * 0.0021 + 1.3) * Math.sin(z * 0.0024 + 0.4) > 0.25, h = hi ? 40 + R() * 90 : R() < 0.75 ? 9 + R() * 14 : 25 + R() * 35, w = h > 38 ? 18 + R() * 16 : 11 + R() * 16; L.push([x, y, z, w, h, h > 38 ? 14 + R() * 12 : 10 + R() * 12, Math.floor(x / 420 + z / 610) * 0.37]); }
  const day = mk(false), nit = mk(true), geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = new THREE.MeshLambertMaterial({ map: day }); mat.onBeforeCompile = (sh) => { sh.uniforms.uNight = NIGHT; sh.uniforms.tNit = { value: nit }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp = normal.y;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform sampler2D tNit; varying float vTp;').replace('#include <map_fragment>', 'if (vTp < 0.5) { diffuseColor *= texture2D(map, vMapUv); } diffuseColor.rgb *= 1.0 - 0.62 * uNight;').replace('#include <emissivemap_fragment>', 'if (vTp < 0.5) totalEmissiveRadiance += texture2D(tNit, vMapUv).rgb * uNight * 0.75;'); };
  const im = new THREE.InstancedMesh(geo, mat, L.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pal = [0xdad9d5, 0xc6cacd, 0xe2dccf, 0xb4bbc1, 0xcdb9a6].map((c) => new THREE.Color(c)); L.forEach(([x, y, z, w, h, d, ry], k) => { q.setFromAxisAngle(up, ry); im.setMatrixAt(k, m.compose(new THREE.Vector3(x, y - 3, z), q, new THREE.Vector3(w, h + 3, d))); im.setColorAt(k, pal[Math.floor(R() * 5)]); }); im.name = 'cityFar'; im.frustumCulled = false;
  const g = new THREE.Group(); g.name = 'cityFar'; g.add(im); const gd = new THREE.Mesh(new THREE.RingGeometry(300, 7000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8f918c })); gd.position.set(cx, B.gy ?? 26, cz); gd.name = 'cityGround'; g.add(gd); return g;
}
function landmark(type, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const M = (c) => new THREE.MeshLambertMaterial({ color: c });
  if (type === 'arc') { // 개선문
    const st = M(0xe6dbc1);
    for (const sx of [-14.5, 14.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(16, 36, 22), st); p.position.set(sx, 18, 0); g.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(45, 14, 22), st); top.position.y = 43; g.add(top);
  } else if (type === 'tower') { // 남산타워
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4, 6, 135, 12), M(0xe8e8e8)); body.position.y = 67; g.add(body);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(12, 9, 16, 16), M(0xd7dde3)); pod.position.y = 125; g.add(pod);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.5, 60, 6), M(0xd23b3b)); ant.position.y = 163; g.add(ant);
  } else if (type === 'jeongja') { // 경포대 같은 누각(2026-12-21 강릉): 돌 기단 + 붉은 기둥 + 들어 올린 마루 + 단청 띠 + 끝이 들린 기와지붕(팔작지붕을 단순화)
    const W = 17, D = 11, stone = M(0xb9b2a3), col = M(0x8a2f22), wood = M(0x6b4a32), dan = M(0x2e6a57), tile = M(0x3b3f45);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    add(new THREE.BoxGeometry(W + 4, 1.4, D + 4), stone, 0, 0.2, 0); // 기단
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 3; j++) { if (j > 0 && j < 3 && i > 0 && i < 5) continue; add(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 10), col, -W / 2 + (W * i) / 5, 3.5, -D / 2 + (D * j) / 3); }
    add(new THREE.BoxGeometry(W + 0.6, 0.35, D + 0.6), wood, 0, 2.1, 0); // 들어 올린 마루
    add(new THREE.BoxGeometry(W + 0.8, 0.7, D + 0.8), dan, 0, 6.2, 0); // 기둥 위 단청 띠
    // 지붕: 처마가 넓게 나온 낮은 사각뿔 + 용마루. 네 귀를 살짝 들어 올림
    const rg = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1, false); rg.rotateY(Math.PI / 4); const pos = rg.attributes.position;
    for (let k = 0; k < pos.count; k++) { if (pos.getY(k) < 0) { pos.setX(k, pos.getX(k) * (W + 6) / Math.SQRT2); pos.setZ(k, pos.getZ(k) * (D + 6) / Math.SQRT2); pos.setY(k, -0.5 + 0.35); } else { pos.setX(k, pos.getX(k) * 0); } }
    rg.computeVertexNormals(); const roof = add(rg, tile, 0, 8.3, 0); roof.scale.set(1, 3.4, 1);
    add(new THREE.BoxGeometry(W * 0.62, 0.45, 0.5), tile, 0, 10.05, 0); // 용마루
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const tip = add(new THREE.ConeGeometry(0.35, 1.4, 6), tile, sx * (W + 6) / 2 * 0.98, 7.4, sz * (D + 6) / 2 * 0.98); tip.rotation.z = -sx * 0.9; } // 들린 귀
  } else if (type === 'antenna') { // 몽 방투 기상 관측탑
    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 10, 14), M(0xf0f0f0)); base.position.y = 5; g.add(base);
    for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 8, 12), M(i % 2 ? 0xd8322f : 0xffffff)); seg.position.y = 14 + i * 8; g.add(seg); }
  }
  return g;
}

/** 침엽수: 원뿔 세 겹 (높이 약 9 m) */
function pineGeo() {
  const parts = [[2.5, 4.2, 3.4], [2.0, 3.8, 5.4], [1.35, 3.2, 7.3]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 9, 1).translate(0, y, 0));
  const g = mergeGeometries(parts); jitter(g, 0.18, 11); g.computeVertexNormals(); return g;
}
/** 활엽수: 울퉁불퉁한 공 세 덩이 (높이 약 8 m) */
function broadGeo() {
  const parts = [[2.6, 0, 5.4, 0], [2.0, 1.4, 6.6, 0.6], [1.9, -1.2, 6.4, -0.8], [1.7, 0.2, 7.6, -0.3]].map(([r, x, y, z]) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z));
  const g = mergeGeometries(parts); jitter(g, 0.35, 7); g.computeVertexNormals(); return g;
}
function jitter(g, amt, seed) { const r = rng(seed), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + (r() - 0.5) * amt, p.getY(i) + (r() - 0.5) * amt * 0.6, p.getZ(i) + (r() - 0.5) * amt); }

/** 지형 재질: 잔디·바위·모래·눈 사진을 높이·경사에 따라 섞음 */
function terrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  if (!TEX.grass) return mat;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGrass: { value: TEX.grass }, tGrassFar: { value: TEX.grassFar || TEX.grass }, tRock: { value: TEX.rock || TEX.grass }, tSand: { value: TEX.sand || TEX.grass }, tSnow: { value: TEX.snow || TEX.grass } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSplat; varying vec4 vSplat; varying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrass, tGrassFar, tRock, tSand, tSnow; varying vec4 vSplat; varying vec3 vWPos;')
      .replace('#include <map_fragment>', `
        vec2 tp = vWPos.xz;
        vec3 tg = vec3(dot(mix(texture2D(tGrass, tp / 5.0).rgb, texture2D(tGrassFar, tp / 48.0).rgb, 0.45), vec3(0.3, 0.59, 0.11))) * 1.75; // 사진 명암 + 테마 초록
        vec3 tr = texture2D(tRock, tp / 13.0).rgb * 0.6 + texture2D(tRock, tp / 71.0).rgb * 0.4;
        vec3 ts = texture2D(tSand, tp / 7.0).rgb;
        vec3 tn = texture2D(tSnow, tp / 11.0).rgb;
        vec4 sw = vSplat / max(dot(vSplat, vec4(1.0)), 0.001);
        diffuseColor.rgb *= (tg * sw.x + tr * sw.y + ts * sw.z + tn * sw.w) * 1.35;`);
  };
  return mat;
}

/** 위성사진 지형 재질: 사진 색 위에, 가까운 땅만 풀·흙 사진의 결을 겹쳐 흐릿함을 줄임 */
function satMaterial(sat, patchU) {
  const mat = new THREE.MeshStandardMaterial({ map: sat, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGrass: { value: TEX.grass || null }, tRock: { value: TEX.rock || null }, uPatch: patchU, gA: GROUND_U.a, gB: GROUND_U.b, gC: GROUND_U.c, gAmt: GROUND_U.amt, gPine: GROUND_U.pine, gPineAmt: GROUND_U.pineAmt, gSnow: GROUND_U.snow, gBare: GROUND_U.bare, gBank: GROUND_U.bank, gTest: GROUND_U.test, gFloor: GROUND_U.floor });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSplat; varying vec4 vSplat; varying vec3 vWPos; varying float vSteep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vWPos = (modelMatrix * vec4(position, 1.0)).xyz; vSteep = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrass, tRock; uniform vec4 uPatch; uniform vec3 gA, gB, gC, gPine; uniform float gAmt, gPineAmt, gSnow, gBare, gTest, gBank; uniform vec3 gFloor; varying vec4 vSplat; varying vec3 vWPos; varying float vSteep;\nfloat gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y); }')
      .replace('#include <map_fragment>', `if (uPatch.w > 0.5 && abs(vWPos.x - uPatch.x) < uPatch.z && abs(vWPos.z - uPatch.y) < uPatch.z) discard; // 세밀 조각이 대신 그림
        #include <map_fragment>
        vec2 tp = vWPos.xz; float dcam = distance(vWPos, cameraPosition);
        { // 계절 칠(2026-12-02 무무 님: 「항공사진도 계절에 맞춰 수종에 따라 색깔을」): 사진에서 초록인 곳만, 약 15 m 덩어리마다 수종을 달리함
          vec3 c0 = diffuseColor.rgb; if (gTest > 0.5) { float l0 = dot(c0, vec3(0.3, 0.59, 0.11)); c0 = vec3(l0 * 1.06, l0, l0 * 0.94) * 1.5; diffuseColor.rgb = c0; } // 시험용: 잎 진 계절에 찍은 항공사진(회갈색)을 흉내
          float veg = smoothstep(0.0, 0.035, c0.g - max(c0.r, c0.b) * 0.93);
          // 잎 진 숲: 국내 고해상도 항공사진은 잎이 없을 때 찍어 숲 바닥이 회갈색 → 초록이 아니라 계절 칠이 안 먹어 「회색 맨바닥」으로 보였음(무무 님 2026-12-02 사진). 채도 낮고 중간 밝기인 곳을 숲 바닥으로 보고 계절 색을 입힘
          float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b)), l1 = dot(c0, vec3(0.3, 0.59, 0.11));
          float bare = (1.0 - smoothstep(0.18, 0.38, (mx - mn) / max(mx, 0.001))) * /* 채도는 밝기에 대한 비율로(절댓값으로 재면 밝은 회색이 빠졌음) */ smoothstep(0.004, 0.02, l1) * gBare * (1.0 - veg);
          float kn = gn(tp / 15.0) * 0.7 + gn(tp / 5.0) * 0.3, pn = gn(tp / 38.0 + 7.3) * 0.65 + gn(tp / 11.0) * 0.35;
          float pine = smoothstep(0.52, 0.6, pn); // 소나무 덩어리(약 40 %)는 늘푸름
          vec3 sc = kn < 0.42 ? gA : (kn < 0.62 ? gB : gC);
          float lum = dot(c0, vec3(0.3, 0.59, 0.11));
          vec3 broad = sc * clamp(0.5 + lum * 2.2, 0.55, 1.1), ever = mix(c0, gPine * (0.6 + lum * 2.0), gPineAmt);
          diffuseColor.rgb = mix(c0, mix(mix(c0, broad, gAmt), ever, pine), veg);
          diffuseColor.rgb = mix(diffuseColor.rgb, gFloor * clamp(0.5 + l1 * 2.0, 0.55, 0.95) * (0.85 + 0.3 * kn), bare * 0.92); /* 밝기 값은 선형 색이라 작음(어두운 사진 0.05 안팎) — 아래쪽 문턱을 높게 잡아 칠이 안 먹었었음 */ /* 밝기 위쪽은 자르지 않음: 실제 화면의 비탈은 꽤 밝은 회백색이었음 */
          { /* 둑 비탈·물빛 얼룩(2026-12-27 한강): 위에서 찍은 사진이 가파른 비탈에 길게 늘어나고, 사진 속 강물이 땅에 파랗게 비쳤음 → 풀밭 색으로 */
            float bk = max((1.0 - smoothstep(0.78, 0.94, vSteep)) * 0.85, smoothstep(0.012, 0.06, c0.b - c0.r) * 0.95) * gBank; diffuseColor.rgb = mix(diffuseColor.rgb, mix(gFloor, sc, 0.45) * (0.75 + 0.45 * kn), bk); }
          float sn = smoothstep(0.5, 0.72, gn(tp / 7.0 + 3.1) * 0.6 + gn(tp / 2.2) * 0.4) * smoothstep(0.75, 0.95, vSteep); // 겨울 잔설: 평평한 풀밭·숲 바닥에 얼룩으로
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), sn * gSnow * veg);
        }
        diffuseColor.rgb *= 1.25; // 위성사진은 실제 반사율보다 살짝 어두움
        const vec3 LW = vec3(0.3, 0.59, 0.11);
        // 결의 밝기를 그 사진의 평균 밝기(가장 작은 밉맵)로 나눔 → 평균 1 (상수로 나누면 색 공간에 따라 어긋나 결이 사라졌음)
        float ag = max(dot(textureLod(tGrass, vec2(0.5), 12.0).rgb, LW), 1e-3), ar = max(dot(textureLod(tRock, vec2(0.5), 12.0).rgb, LW), 1e-3);
        float lg = dot(texture2D(tGrass, tp / 5.0).rgb, LW) / ag * 0.6 + dot(texture2D(tGrass, tp / 41.0).rgb, LW) / ag * 0.4;
        float lr = dot(texture2D(tRock, tp / 9.0).rgb, LW) / ar * 0.55 + dot(texture2D(tRock, tp / 63.0).rgb, LW) / ar * 0.45;
        float steep = 1.0 - smoothstep(0.55, 0.85, vSteep);
        float det = mix(lr, lg, clamp(vSplat.x, 0.0, 1.0) * (1.0 - steep * 0.7));
        float k = 0.75 * (1.0 - smoothstep(300.0, 1400.0, dcam)); // 가까울수록 땅 결을 진하게 (사진 1칸 = 약 4 m 라서)
        det = 1.0 + (det - 1.0) * 2.6; // 풀·바위 사진 자체의 명암 차이가 작아서 키움 (디버그 색으로 확인: 그대로면 0.85~1.0)
        diffuseColor.rgb *= mix(1.0, clamp(det, 0.4, 1.7), k);`);
  };
  mat.customProgramCacheKey = () => 'sat-terrain12';
  return mat;
}

/** 건물 재질: 창문 무늬를 미터 단위로 그림 (층 높이 storey m) */
function buildingMaterial(storey, kr) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vONormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 bsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vLoc = position * bsc; vONormal = normal; vRoofK = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) + step(18.0, bsc.y);')
      .replace('varying vec3 vONormal;', 'varying vec3 vONormal; varying float vRoofK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vONormal; varying float vRoofK; uniform float uNight;')
      .replace('#include <map_fragment>', `
        if (vONormal.y < 0.5) {
          float bu = abs(vONormal.x) > 0.5 ? vLoc.z : vLoc.x;
          vec2 cell = fract(vec2(bu / 3.0, vLoc.y / ${storey.toFixed(2)}));
          float win = step(0.2, cell.x) * step(cell.x, 0.8) * step(0.28, cell.y) * step(cell.y, 0.82) * step(3.5, vLoc.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${kr ? 'vec3(0.36, 0.43, 0.5), win * 0.6' : 'vec3(0.22, 0.27, 0.33), win * 0.8'});
          diffuseColor.rgb *= 0.92 + 0.08 * step(0.5, fract(vLoc.y / ${storey.toFixed(2)}));
          { vec2 ci = floor(vec2(bu / 3.0, vLoc.y / ${storey.toFixed(2)})) + floor(vLoc.xz * 0.01); float lit = step(0.6, fract(sin(dot(ci, vec2(12.9898, 78.233))) * 43758.5453)); totalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * win * lit * uNight * 0.8; }
        } else { ${kr ? 'if (vRoofK < 0.45) diffuseColor.rgb = vec3(0.43, 0.6, 0.47); else ' : ''}diffuseColor.rgb *= 0.62; }`); // 국내: 낮은 건물 옥상 초록 방수칠
  };
  return mat;
}
