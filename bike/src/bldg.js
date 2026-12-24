// 실제 건물 — 브이월드 건물 자료(LT_C_BLDGINFO)를 달릴 때마다 받아 세움 (2026-12-01, 길가 시설 3단계)
// 약관: 자료는 실행 중에만 받아 쓰고 저장하지 않음, 출처 표시(BLDG_CREDIT) 필수.
// 받지 못하면(오프라인·키 만료 등) 아무것도 바꾸지 않음 → 지금의 상자 건물이 그대로 남음.
// 높이(Claude 판단): height 값이 있으면 그 값, 없으면 지상 층수 × 3.2 m, 층수도 0이면 2층(6.4 m).
import * as THREE from 'three';
import { NIGHT } from './daylight.js';
import { VWORLD_KEY } from './keys.js';

export const BLDG_CREDIT = '건물: 브이월드(국토교통부) 공공저작물 출처표시';
export const BLDG = { reach: 400, minRoad: 7, /* 2026-12-21: 8 → 7 m — 길가에 바짝 붙은 상가·호텔이 통째로 빠져 빈 땅처럼 보였음(강릉 창해로, 현장 사진 대조). 찻길 4 + 인도 2.6 m 바깥이면 둠 */ cellLon: 0.004, cellLat: 0.003, maxPages: 3, parallel: 8, storey: 3.2 };
/** 격자 칸 이름 (브이월드를 받는 단위 = OSM·가짜 건물을 바꿔 끼우는 단위) */
export const cellKey = (lon, lat) => Math.floor(lon / BLDG.cellLon) + ',' + Math.floor(lat / BLDG.cellLat);

/** 길에서 reach m 안쪽을 덮는 격자 칸(경도·위도 상자) 목록 */
export function corridorBoxes(path) {
  const every = Math.max(1, Math.round(50 / path.step));
  const all = new Map();
  for (let i = 0; i <= path.n; i += every) {
    const [a0, b0] = path.lonlat(path.x[i] - BLDG.reach, path.z[i] + BLDG.reach), [a1, b1] = path.lonlat(path.x[i] + BLDG.reach, path.z[i] - BLDG.reach);
    for (let cx = Math.floor(a0 / BLDG.cellLon); cx <= Math.floor(a1 / BLDG.cellLon); cx++) for (let cy = Math.floor(b0 / BLDG.cellLat); cy <= Math.floor(b1 / BLDG.cellLat); cy++) all.set(cx + ',' + cy, [cx, cy]);
  }
  return [...all.values()].map(([cx, cy]) => [cx * BLDG.cellLon, cy * BLDG.cellLat, (cx + 1) * BLDG.cellLon, (cy + 1) * BLDG.cellLat]);
}

let cbN = 0;
/** 브이월드 자료 API 는 CORS 를 막아 JSONP 로만 받을 수 있음 */
function jsonp(url, ms = 12000) {
  return new Promise((ok, no) => {
    const name = '__vwb' + (++cbN) + '_' + Date.now().toString(36), s = document.createElement('script');
    const done = (f, v) => { clearTimeout(t); delete window[name]; s.remove(); f(v); };
    const t = setTimeout(() => done(no, new Error('시간 초과')), ms);
    window[name] = (d) => done(ok, d);
    s.onerror = () => done(no, new Error('받기 실패'));
    s.src = url + '&callback=' + name; document.head.appendChild(s);
  });
}

/** 응답 하나 → [{ id, h, rings:[[ [lon,lat],… ]] }] */
export function parseFeatures(d) {
  const r = d?.response; if (!r || r.status !== 'OK') return { list: [], pages: 0 };
  const fs = r.result?.featureCollection?.features || [], out = [];
  for (const f of fs) {
    const p = f.properties || {}, g = f.geometry; if (!g) continue;
    const polys = g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
    const fl = +p.grnd_flr || 0, hh = +p.height || 0;
    const h = hh > 2 ? hh : fl > 0 ? fl * BLDG.storey : 2 * BLDG.storey;
    for (const poly of polys) if (poly[0]?.length >= 4) out.push({ id: f.id || p.gid || p.pnu, h, fl, use: String(p.usability || ''), rings: [poly[0]] }); /* use: 건축물 주용도 코드(15000 숙박, 03000·04000 근린생활, 07000 판매, 02000 공동주택 …) */
  }
  return { list: out, pages: +(r.page?.total || 1) };
}

/** 길 주변 건물 전부 받기. fetcher(url) 는 시험 때 바꿔 끼울 수 있음.
 *  onBox(칸의 건물들, 칸 이름) — 칸 하나를 다 받을 때마다 부름(출발점 가까운 칸부터). 브라우저에서 한 번에 6~10초씩 걸려 전부 기다리면 2~3분이라 받는 대로 바꿔 끼움 (2026-12-02 실측) */
export async function fetchBuildings(path, fetcher = jsonp, onBox = null) {
  if (!VWORLD_KEY) return [];
  const boxes = corridorBoxes(path), seen = new Set(), out = [];
  const one = async (b) => {
    const mine = [];
    for (let page = 1; page <= BLDG.maxPages; page++) {
      const url = `https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_C_BLDGINFO&key=${VWORLD_KEY}&format=json&size=1000&page=${page}` +
        `&geomFilter=BOX(${b.map((v) => v.toFixed(6)).join(',')})&domain=https://tongdol.kr`;
      const { list, pages } = parseFeatures(await fetcher(url));
      for (const f of list) { const k = f.id + ':' + f.rings[0][0].join(','); if (seen.has(k)) continue; seen.add(k); out.push(f); mine.push(f); }
      if (page >= pages) break;
    }
    onBox?.(mine, cellKey(b[0] + BLDG.cellLon / 2, b[1] + BLDG.cellLat / 2));
  };
  let i = 0, fails = 0;
  await Promise.all(Array.from({ length: BLDG.parallel }, async () => { while (i < boxes.length) { const b = boxes[i++]; try { await one(b); } catch { fails++; } } }));
  if (fails === boxes.length) throw new Error('브이월드 건물 자료를 받지 못함');
  return out;
}

/** 앱에 넣어 둔 OSM 건물 파일 → buildBuildings 가 받는 모양. 파일 모양: { b: [[층수, 높이m, 경도×1e6, 위도×1e6, Δ경도, Δ위도, …]] } */
export function osmFeatures(d) {
  const out = [];
  for (const r of d?.b || []) {
    const ring = []; let lo = r[2], la = r[3]; ring.push([lo / 1e6, la / 1e6]);
    for (let i = 4; i + 1 < r.length; i += 2) { lo += r[i]; la += r[i + 1]; ring.push([lo / 1e6, la / 1e6]); }
    const fl = r[0] || 0, h = r[1] > 2 ? r[1] : fl > 0 ? fl * BLDG.storey : null; // null = 모름 → 바닥 넓이로 짐작
    out.push({ h, fl, rings: [ring] });
  }
  return out;
}

/** 앱에 넣어 둔 OSM 건물 파일 읽기 (없으면 null) */
export async function loadOsmBuildings(id) {
  try { const r = await fetch('osmb/' + id + '.json'); return r.ok ? await r.json() : null; } catch { return null; }
}

/** 실제 건물이 차지한 자리 (가짜 상자가 겹쳐 서지 않게): taken(x, z, 반지름) */
/** 현장 사진에서 직접 본 건물의 높이·색을 덮어씀(무무 님 2026-12-04: 「건물 높이를 짐작할 땐 현장 사진을 참고해」). fix = [[경도, 위도, 높이 m, 색]] — 그 점을 품은 건물 */
export function applyBldgFix(feats, fix) {
  if (!feats || !fix) return feats;
  for (const [lo, la, h, colr, look] of fix) for (const f of feats) { const R = f.rings[0]; let inn = false;
    for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > la) !== (R[j][1] > la) && lo < (R[j][0] - R[i][0]) * (la - R[i][1]) / (R[j][1] - R[i][1]) + R[i][0]) inn = !inn;
    if (!inn) { let ax = 0, ay = 0; for (const q of R) { ax += q[0]; ay += q[1]; } inn = Math.hypot((ax / R.length - lo) * 88000, (ay / R.length - la) * 111000) < 5; } /* 꼭짓점 평균점으로 적어 둔 좌표(오목한 건물은 그 점이 바닥 밖일 수 있음) */
    if (inn && h !== null && h <= 0) { f.gone = true; continue; }
    if (inn) { if (h && (!f.h || look)) { f.h = h; f.fl = Math.round(h / BLDG.storey); } /* 모양(look)까지 정해 준 건물은 확인한 높이를 따름(씨마크호텔: OSM 20층 → 실제 15층) */ /* 실제 층수 자료(브이월드)가 있으면 그쪽이 우선 */ if (colr) f.col = colr; if (look) f.look = look; } }
  for (let q = feats.length - 1; q >= 0; q--) if (feats[q].gone) feats.splice(q, 1); /* 높이 0 = 현장 사진에 없는 건물 → 뺌 */
  return feats;
}

export function footprintGrid(feats, path, pad) {
  const G = 8, cells = new Set();
  for (const f of feats) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const R = [];
    for (const [lo, la] of f.rings[0]) { const [x, z] = path.ll(lo, la); R.push([x, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    /* 건물 「바닥 모양」에 닿는 칸만 표시. 전엔 바닥을 둘러싼 네모 전체를 막아, 비스듬히 놓인 긴 건물(출발점 건너편 호텔) 앞마당이 통째로 나무 없는 흙바닥이 됐음(무무 님 2026-12-04) */
    const reach = pad + G * 0.71;
    for (let gx = Math.floor((x0 - pad) / G); gx <= Math.floor((x1 + pad) / G); gx++) for (let gz = Math.floor((z0 - pad) / G); gz <= Math.floor((z1 + pad) / G); gz++) {
      const cx = (gx + 0.5) * G, cz = (gz + 0.5) * G; let inn = false, near = false;
      for (let i = 0, j = R.length - 1; i < R.length && !near; j = i++) { const [ax, az] = R[i], [bx, bz] = R[j];
        if ((az > cz) !== (bz > cz) && cx < (bx - ax) * (cz - az) / (bz - az) + ax) inn = !inn;
        const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L)); if (Math.hypot(cx - ax - t * dx, cz - az - t * dz) < reach) near = true; }
      if (inn || near) cells.add(gx * 100003 + gz); }
  }
  return (x, z, r) => {
    for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) for (let gz = Math.floor((z - r) / G); gz <= Math.floor((z + r) / G); gz++) if (cells.has(gx * 100003 + gz)) return true;
    return false;
  };
}

const COL = {
  apt: [0xf2efe8, 0xe9e6df, 0xefe9dc, 0xdfe3e6],
  mid: [0xb9b2a6, 0xc4b6a0, 0xa9aeb0, 0xcabfa9, 0xb59f84, 0xa39b90, 0x9fa7a0], /* 한낮 햇빛에 하얗게 뜨지 않도록 한 톤 어둡게 */
  low: [0xb07a5e, 0x9c6b52, 0xc9b8a0, 0xd8d0c2, 0xa9a39a, 0xbf9f7f],
};

/** 국내 실제 코스의 가짜 건물(실제 자료가 없는 곳): 낮은 집 55 %, 상가 35 %, 아파트 10 %(길에서 120 m 밖) (Claude 판단) */
export const KR_FAKE = {
  low: { w: [9, 16], h: [6, 12], c: COL.low },
  mid: { w: [12, 22], h: [13, 26], c: COL.mid },
  apt: { w: [30, 50], d: [12, 16], h: [35, 70], c: COL.apt },
  pick(r, dist) { return r < 0.55 ? this.low : r < 0.9 || dist < 120 ? this.mid : this.apt; }, // 아파트는 길에서 120 m 밖에만
};

function wallMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wuv; attribute vec4 wsty; varying vec2 vW; varying float vUp; varying vec4 vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = wuv; vUp = normal.y; vS = wsty;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; varying float vUp; varying vec4 vS; uniform float uNight;')
      .replace('#include <map_fragment>', `
        if (vUp < 0.5) {
          vec2 cell = fract(vec2(vW.x / 3.0, vW.y / ${BLDG.storey.toFixed(2)}));
          float win = step(0.24, cell.x) * step(cell.x, 0.76) * step(0.34, cell.y) * step(cell.y, 0.78) * step(2.8, vW.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.43, 0.5), win * 0.6); /* 창문을 작고 옅게: 벽 색이 살아 보이게 */
          { vec2 ci = floor(vec2(vW.x / 3.0, vW.y / ${BLDG.storey.toFixed(2)})); float lit = step(0.6, fract(sin(dot(ci, vec2(12.9898, 78.233))) * 43758.5453)); totalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * win * lit * uNight * 0.8; } /* 밤: 창 열에 넷쯤 불 켜짐 */
          diffuseColor.rgb *= 0.93 + 0.07 * step(0.5, fract(vW.y / ${BLDG.storey.toFixed(2)}));
          /* 건물 용도별 겉모습(2026-12-21 무무 님 「호텔, 2층 상가… 최소한의 디테일」). vS.x: 0 아파트·기본, 1 상가, 2 호텔 / vS.yzw: 간판 색 */
          if (vS.x > 0.5 && vS.x < 1.5 && vW.y > 0.05) {
            float gf = ${BLDG.storey.toFixed(2)} + 0.4; /* 상가 1층 높이 */
            if (vW.y < gf - 0.95) { /* 1층 가게: 3.6 m 칸마다 통유리 + 문틀 */
              float cx = fract(vW.x / 3.6), fr = step(0.06, cx) * step(cx, 0.94) * step(0.35, vW.y);
              vec3 glass = vec3(0.1, 0.13, 0.16) + vec3(0.14, 0.17, 0.2) * smoothstep(gf * 0.55, gf, vW.y); /* 위로 갈수록 하늘이 비친 유리 */
              diffuseColor.rgb = mix(diffuseColor.rgb * 0.55, glass, fr); /* 문틀은 벽보다 어둡게 */
              totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * fr * (0.06 + 0.94 * uNight) * 0.55 * step(0.35, fract(sin(floor(vW.x / 3.6) * 12.7) * 91.3)); /* 가게 안 불빛: 낮엔 아주 조금, 밤엔 환하게 */
            } else if (vW.y < gf - 0.1) { /* 간판 띠: 상호 없는 색 판 */
              float edge = step(0.06, fract(vW.x / 7.2)) * step(fract(vW.x / 7.2), 0.97);
              diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, vS.yzw, edge);
              totalEmissiveRadiance += vS.yzw * edge * uNight * 0.6;
            }
          } else if (vS.x > 1.5 && vW.y > 2.0) { /* 호텔: 층마다 가로로 길게 이어진 창 + 발코니 턱 */
            float cy = fract(vW.y / ${BLDG.storey.toFixed(2)});
            float rib = step(0.3, cy) * step(cy, 0.88);
            diffuseColor.rgb = mix(diffuseColor.rgb * 1.05, vec3(0.3, 0.4, 0.47), rib * 0.75);
            totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * rib * uNight * 0.35 * step(0.55, fract(sin(floor(vW.x / 4.0) * 7.31 + floor(vW.y / ${BLDG.storey.toFixed(2)}) * 3.17) * 437.5));
          }
        }`);
  };
  return mat;
}

/** 받은 건물로 그물(mesh) 하나 만들기. 길·인도에 걸치는 건물과 너무 먼 건물은 뺌 */
export function buildBuildings(feats, path, groundAt, rand = Math.random, lo = 0) { /* lo: 폭 좁은 코스(강릉)에서 건물이 길로 다가올 수 있는 한계 m(보도 바깥선). 0 이면 전부 minRoad — 2026-12-24: 해변 도로 바로 옆 식당 네 채가 「가운데가 길 위」로 빠져 공터가 됐음 */
  const P = [], N = [], C = [], W = [], S = [], idx = [], col = new THREE.Color(), roof = new THREE.Color();
  const SIGN = [0xc0392b, 0x1f6fb2, 0xe0a224, 0x2e8b57, 0x7d3c98, 0xd35400, 0x16a085, 0xf5f5f0]; /* 간판 색(상호 없이 색 판만) */
  let kept = 0;
  for (const f of feats) {
    const v0 = P.length / 3;
    const ring = f.rings[0].map(([lo, la]) => path.ll(lo, la));
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    if (ring.length < 3) continue;
    let cx = 0, cz = 0, near = Infinity, gmin = Infinity, gmax = -Infinity;
    for (const [x, z] of ring) { cx += x; cz += z; }
    cx /= ring.length; cz /= ring.length;
    const cd = path.nearest(cx, cz).dist, edge = lo && cd < BLDG.minRoad + 2.5 ? Math.max(lo, Math.min(BLDG.minRoad, cd - 2.5)) : BLDG.minRoad; if (cd < (lo ? 3 : BLDG.minRoad + 2) || cd > BLDG.reach) continue; /* 가운데가 길 위·너무 먼 건물만 뺌 */
    /* 길·인도로 삐져나온 꼭짓점은 인도 바깥선(minRoad)까지 밀어냄(2026-12-21) — 예전엔 한 점만 닿아도 건물을 통째로 빼서, 길이 좁은 상가 거리(강릉 창해로)가 빈 땅이 됐음.
       실제 길(지도 선)과 건물 자료 사이에 몇 m 어긋남이 흔해, 길가 건물을 살리는 쪽을 고름(Claude 판단) */
    /* 2026-12-24 무무 님 「건물을 뚫고 가지를 않나」: 꼭짓점만 밀면 긴 벽은 그대로 길을 가로질렀고, 길 건너편에 떨어진 꼭짓점은 건너편으로 밀렸음
       → 길 가까운 벽은 2 m 마다 점을 더하고, 모든 점을 「건물 가운데가 있는 쪽」으로 밂 */
    { const dense = []; for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); dense.push(a); const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (L > 2.5 && path.nearest(mx, mz).dist < L / 2 + edge + 1) { const m = Math.ceil(L / 2); for (let q = 1; q < m; q++) dense.push([a[0] + (b[0] - a[0]) * q / m, a[1] + (b[1] - a[1]) * q / m, 1]); } }
      const side = (i, x, z) => { const i0 = Math.max(0, i - 1), i1 = Math.min(path.x.length - 1, i + 1); return Math.sign((path.x[i1] - path.x[i0]) * (z - path.z[i]) - (path.z[i1] - path.z[i0]) * (x - path.x[i])) || 1; }; let moved = false;
      for (const q of dense) { const nr = path.nearest(q[0], q[1]), i = nr.i, half = edge; near = Math.min(near, Math.max(nr.dist, half)); if (nr.dist > 40) continue;
        const cs = side(i, cx, cz), over = side(i, q[0], q[1]) !== cs; if (nr.dist >= half && !over) continue; if (over && nr.dist > 25) continue; /* 멀리 돌아가는 길의 반대쪽은 건드리지 않음 */
        const i0 = Math.max(0, i - 1), i1 = Math.min(path.x.length - 1, i + 1), tx = path.x[i1] - path.x[i0], tz = path.z[i1] - path.z[i0], tl = Math.hypot(tx, tz) || 1; const ho = half + (path.extra ? path.extra[i] || 0 : 0); /* nearest().dist 는 넓은 구간 폭을 뺀 값이라 실제 자리에는 다시 더함 */ q[0] = path.x[i] - tz / tl * cs * ho; q[1] = path.z[i] + tx / tl * cs * ho; q[2] = 0; moved = true; }
      const out = dense.filter((q, k) => { if (q[2] === 1) return false; const p0 = dense[(k + dense.length - 1) % dense.length]; return Math.hypot(q[0] - p0[0], q[1] - p0[1]) > 0.05; }).map((q) => [q[0], q[1]]); if (out.length < 3) continue; ring.length = 0; ring.push(...out); if (moved) f._cut = 1; }
    for (const [x, z] of ring) { const y = groundAt(x, z).y; gmin = Math.min(gmin, y); gmax = Math.max(gmax, y); }
    // 시계 방향 맞추기 (벽 법선이 바깥으로)
    let area = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (Math.abs(area) < 8) continue; // 2 m² 보다 작은 조각은 버림 (부호 있는 면적의 2배)
    if (area < 0) ring.reverse();
    // 높이를 모르면(OSM 대부분) 바닥 넓이로 짐작 (Claude 판단): 150 m² 미만 2층, 600 m² 미만 4층, 그 위 6층
    const a2 = Math.abs(area) / 2, fl = f.fl || (f.h ? Math.round(f.h / BLDG.storey) : a2 < 150 ? 2 : a2 < 600 ? 4 : 6);
    const h = (f.h || fl * BLDG.storey) * (path.scale || 1), y0 = gmin - 1.2, y1 = gmax + h;
    const pal = fl >= 10 ? COL.apt : fl >= 4 ? COL.mid : COL.low;
    col.setHex(pal[Math.floor(rand() * pal.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    if (f.col) col.setHex(f.col); /* 현장 사진에서 본 색(코스의 bldgFix) */
    roof.copy(col).multiplyScalar(0.62); if (fl <= 5 && rand() < 0.45) roof.setHex(0x6e9a78); // 낮은 건물 옥상 초록 방수칠
    // 벽
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len, base = P.length / 3;
      P.push(ax, y0, az, bx, y0, bz, ax, y1, az, bx, y1, bz);
      for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); C.push(col.r, col.g, col.b); }
      W.push(u, y0 - gmin, u + len, y0 - gmin, u, y1 - gmin, u + len, y1 - gmin); u += len;
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      if (f.look === 'fins' && len > 5) { /* 세로 콘크리트 기둥 날개(현장 사진: 출발 삼거리 건너편 호텔 — 창문 격자 상자가 아니라 기둥이 늘어선 모양) */
        const n = Math.max(1, Math.round(len / 5.5)), fw = 1.1, fd = 1.6, fk = 0.9, dxu = (bx - ax) / len, dzu = (bz - az) / len;
        for (let q = 0; q < n; q++) { const t0 = (q + 0.5) / n * len - fw / 2, hTop = y1 + 1.2 + ((q * 7) % 3) * 1.1;
          const c = [[ax + dxu * t0, az + dzu * t0], [ax + dxu * (t0 + fw), az + dzu * (t0 + fw)]], o = c.map(([x, z]) => [x + nx * fd, z + nz * fd]);
          for (const [[p0, p1], [qx, qz]] of [[[c[0], o[0]], [-dxu, -dzu]], [[o[0], o[1]], [nx, nz]], [[o[1], c[1]], [dxu, dzu]]]) { const fb = P.length / 3;
            P.push(p0[0], y0, p0[1], p1[0], y0, p1[1], p0[0], hTop, p0[1], p1[0], hTop, p1[1]);
            for (let k = 0; k < 4; k++) { N.push(qx, 0, qz); C.push(col.r * fk, col.g * fk, col.b * fk); W.push(0, 0); }
            idx.push(fb, fb + 1, fb + 2, fb + 1, fb + 3, fb + 2); } } }
      if ((f.look === 'meier' || f.look === 'skybay') && len > 3) { /* 흰 건물 + 층마다 가로 통유리 띠(2026-12-20 씨마크호텔 — 리처드 마이어의 흰 건축, 대부분 통유리): 벽보다 5 cm 앞에 유리 띠 */
        const flo = Math.max(1, Math.round((y1 - y0 - 1.2) / BLDG.storey)), sh = (y1 - y0 - 1.2) / flo, inset = Math.min(0.9, len * 0.08), gx = nx * 0.05, gz = nz * 0.05, dxu = (bx - ax) / len, dzu = (bz - az) / len;
        const sx = ax + dxu * inset + gx, sz = az + dzu * inset + gz, ex = bx - dxu * inset + gx, ez = bz - dzu * inset + gz, gc = [0.36, 0.45, 0.52];
        for (let q = 1; q < flo; q++) { const pod = f.look === 'skybay' && q <= 3; /* 스카이베이: 아래 세 층은 초록빛 통유리 기단(현장 사진) */
          const ya = y0 + 1.2 + q * sh + (pod ? 0.1 : 0.55), yb = ya + sh - (pod ? 0.2 : 1.1), gb = P.length / 3, cc = pod ? [0.34, 0.55, 0.52] : gc;
          P.push(sx, ya, sz, ex, ya, ez, sx, yb, sz, ex, yb, ez); for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); C.push(...cc); W.push(0, 0); }
          idx.push(gb, gb + 1, gb + 2, gb + 1, gb + 3, gb + 2); } }
      if (fl >= 3) { /* 옥상 난간 턱(0.9 m, 한 톤 어둡게): 벽이 지붕과 칼같이 만나 상자처럼 보였음(무무 님 2026-12-04) */
        const pb = P.length / 3, pk = 0.74; P.push(ax, y1, az, bx, y1, bz, ax, y1 + 0.9, az, bx, y1 + 0.9, bz);
        for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); C.push(col.r * pk, col.g * pk, col.b * pk); W.push(0, 0); }
        idx.push(pb, pb + 1, pb + 2, pb + 1, pb + 3, pb + 2); }
    }
    // 지붕
    const tri = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []), base = P.length / 3;
    for (const [x, z] of ring) { P.push(x, y1, z); N.push(0, 1, 0); C.push(roof.r, roof.g, roof.b); W.push(0, 0); }
    for (const [a, b, c] of tri) idx.push(base + a, base + c, base + b);
    { /* 용도별 겉모습: 숙박 = 호텔, 근린생활·판매·위락·관광휴게 = 상가, 용도 모름 + 3층 이하 + 바닥 1,500 m² 미만 + 코스 길에서 40 m 안 = 길가 상가로 봄(Claude 판단), 그 밖 = 기본 */
      const U = f.use || '', a2b = Math.abs(area) / 2, look = !!f.look;
      const sty = look ? 0 : U === '15000' ? 2 : /^(03|04|07|16|28)000$/.test(U) || !U && fl <= 3 && a2b < 1500 && a2b > 25 && path.nearest(cx, cz).dist < 40 ? 1 : 0;
      const sc = new THREE.Color(SIGN[Math.floor(rand() * SIGN.length)]);
      for (let k = v0; k < P.length / 3; k++) S.push(sty, sc.r, sc.g, sc.b);
      f._sty = sty;
    }
    kept++;
  }
  if (!kept) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wuv', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('wsty', new THREE.Float32BufferAttribute(S, 4));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, wallMaterial()); m.castShadow = m.receiveShadow = true; m.userData.count = kept;
  return m;
}
