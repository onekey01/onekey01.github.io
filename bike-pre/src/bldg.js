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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; varying float vUp; varying vec4 vS; uniform float uNight;\nfloat bhash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat bbox(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p)); return s.x * s.y; }')
      .replace('#include <map_fragment>', `
        if (vUp < 0.5) { /* 2026-12-24 무무 님 「건물 겉모습」: 창틀·유리·커튼·창턱 그늘·벽 줄눈·빗물 자국, 1층 가게 진열창과 문. 모두 우리가 만든 무늬(남의 사진 없음).
             vS.x 정수: 0 주택·사무실 1 상가 2 숙박 4 간판 글자 5 무늬 없음 / 소수: 건물마다 다른 씨앗. vS.yzw: 간판 색 */
          float st = floor(vS.x + 0.0005), sd = floor(fract(vS.x) * 100.0) * 0.01 + 0.005; /* 보간 오차로 창에 점점이 잡티가 생겨서 끊어 읽음 */
          float SH = ${BLDG.storey.toFixed(2)};
          vec2 g = vec2(vW.x / 3.0, vW.y / SH), ci = floor(g), c = fract(g), w = fwidth(g) + 0.0008;
          float hc = bhash(ci + sd * 57.0), far = clamp(1.4 - max(w.x, w.y) * 9.0, 0.0, 1.0);
          vec3 wall = diffuseColor.rgb;
          if (st < 3.5) {
            /* 벽: 줄눈(타일·벽돌·미장은 씨앗으로 나눔) + 빗물 자국 + 층 사이 띠 */
            float jy = sd < 0.35 ? 0.3 : sd < 0.6 ? 0.6 : 3.2, ly = abs(fract(vW.y / jy) - 0.5) * jy, jf = clamp(1.0 - fwidth(vW.y) * 14.0, 0.0, 1.0);
            wall *= 1.0 - 0.13 * (1.0 - smoothstep(0.012, 0.03, 0.5 * jy - ly)) * jf;
            if (jy < 0.7) { float ro = mod(floor(vW.y / jy), 2.0) * 0.5, lx = abs(fract(vW.x / (jy * 2.0) + ro) - 0.5) * jy * 2.0; wall *= 1.0 - 0.09 * (1.0 - smoothstep(0.012, 0.03, jy - lx)) * jf; }
            wall *= 0.95 + 0.07 * bhash(floor(vec2(vW.x * 0.4, vW.y * 0.23) + sd * 31.0));
            wall *= 1.0 - 0.13 * smoothstep(0.25, 0.0, c.y) * step(0.45, bhash(vec2(floor(vW.x * 1.7), sd * 9.0))) * step(1.0, ci.y);
            wall = mix(wall, wall * 1.13 + 0.02, bbox(vec2(0.5, c.y), vec2(-1.0, 0.0), vec2(2.0, 0.05), w) * step(1.0, ci.y) * step(0.3, sd)); /* 층 띠 */
            wall *= mix(1.0, 0.68, 1.0 - smoothstep(0.45, 0.6, vW.y)); /* 밑돌 */
            bool gfl = ci.y < 0.5; vec3 em = vec3(0.0); float glass = 0.0; vec2 q = c;
            vec2 a = vec2(0.17, 0.3), b = vec2(0.83, 0.8); /* 창 자리 */
            if (st > 1.5) { a = vec2(0.09, 0.05); b = vec2(0.91, 0.84); } else if (sd > 0.72) { a = vec2(0.26, 0.2); b = vec2(0.74, 0.84); } else if (sd > 0.5) { a = vec2(0.06, 0.36); b = vec2(0.94, 0.8); }
            if (gfl && st < 0.5) { a = vec2(0.2, 0.4); b = vec2(0.8, 0.8); if (bhash(vec2(ci.x, sd)) > 0.8) { a = vec2(0.28, 0.02); b = vec2(0.72, 0.76); } }
            bool shop = gfl && st > 0.5 && st < 1.5, lob = gfl && st > 1.5;
            if (shop || lob) { a = vec2(0.035, 0.09); b = vec2(0.965, 0.79); if (hc > 0.72) { a.y = 0.01; } }
            float skip = (!gfl && hc < 0.06 && st < 1.5) ? 0.0 : 1.0; /* 군데군데 막힌 칸 */
            float frm = bbox(c, a - vec2(0.025), b + vec2(0.025), w) * skip, gls = bbox(c, a, b, w) * skip;
            /* 창대(밝은 턱)와 인방 그늘 */
            wall = mix(wall, wall * 1.22 + 0.03, bbox(c, vec2(a.x - 0.05, a.y - 0.06), vec2(b.x + 0.05, a.y - 0.022), w) * skip * step(0.5, float(!shop && !lob && a.y > 0.1)));
            vec3 fc = sd < 0.45 ? vec3(0.86, 0.86, 0.84) : sd < 0.8 ? vec3(0.2, 0.21, 0.23) : vec3(0.42, 0.33, 0.26);
            vec2 t = (c - a) / (b - a);
            float nM = shop ? (hc > 0.72 ? 2.0 : 1.0) : (b.x - a.x > 0.7 ? 3.0 : 2.0), mx = abs(fract(t.x * nM) - 0.5) / nM * (b.x - a.x), mull = 1.0 - smoothstep(0.012, 0.012 + w.x * 1.5, 0.5 / nM * (b.x - a.x) - mx);
            float tr = shop || lob ? 0.0 : 1.0 - smoothstep(0.012, 0.012 + w.y * 1.5, abs(c.y - mix(a.y, b.y, 0.3)));
            vec3 V = normalize(vViewPosition); float fres = pow(1.0 - abs(dot(V, normalize(vNormal))), 3.0);
            vec3 gc = mix(vec3(0.07, 0.1, 0.13), vec3(0.3, 0.4, 0.48), t.y * 0.7 + 0.25 * bhash(ci + 3.0)); /* 위로 갈수록 하늘빛 */
            float lit = step(0.6, bhash(ci + sd * 13.0));
            if (!shop && !lob) { /* 커튼·블라인드 */
              float cu = step(0.5, bhash(ci * 1.7 + sd)), side = step(t.x, 0.22 + 0.2 * hc) + step(0.8 - 0.2 * hc, t.x);
              gc = mix(gc, vec3(0.62, 0.58, 0.5) * (0.85 + 0.15 * sin(t.x * 70.0) * far), cu * clamp(side, 0.0, 1.0) * 0.55);
              gc = mix(gc, vec3(0.7, 0.69, 0.65), step(0.78, hc) * step(0.45, t.y) * 0.5);
              em += vec3(1.0, 0.8, 0.5) * lit * uNight * 0.5;
            } else { /* 가게·로비 안: 따뜻한 속, 진열대, 천장 등 */
              vec3 inn = mix(vec3(0.05, 0.045, 0.045), vec3(0.42, 0.29, 0.17), smoothstep(0.15, 1.0, t.y)) * (0.7 + 0.6 * hc);
              vec2 sg = vec2(floor(t.x * 9.0), floor(t.y * 6.0)); vec3 pc = 0.12 + 0.7 * vec3(bhash(sg + ci), bhash(sg + ci + 7.0), bhash(sg + ci + 17.0));
              if (shop) inn = mix(inn, pc, step(t.y, 0.52) * step(0.45, bhash(sg * 1.3 + ci)) * step(0.12, fract(t.x * 9.0)) * step(0.2, fract(t.y * 6.0)) * 0.75 * far);
              inn += vec3(1.0, 0.85, 0.6) * smoothstep(0.035, 0.015, abs(t.y - 0.9)) * step(0.4, fract(t.x * 3.0)); /* 천장 등 */
              if (shop && hc > 0.3 && hc < 0.55) { float po = bbox(t, vec2(0.08, 0.2), vec2(0.27, 0.72), w * 1.5); inn = mix(inn, mix(vec3(0.92, 0.9, 0.84), vS.yzw, step(0.45, t.y)), po); } /* 유리에 붙인 포스터 */
              gc = mix(inn, gc, 0.18); em += (inn * 0.35 + vec3(0.12, 0.09, 0.05)) * (1.0 - uNight) * 0.6 + (inn * 1.15 + vec3(0.16, 0.12, 0.07) * (0.4 + t.y)) * uNight * (0.3 + 0.7 * step(0.3, hc)); /* 밤: 속이 비쳐 보이게 안쪽 빛깔대로 밝힘(한 가지 빛으로 채우니 종이처럼 보였음) */
            }
            gc = mix(gc, vec3(0.55, 0.66, 0.75), fres * (shop || lob ? 0.22 : 0.55) + 0.1 * smoothstep(0.02, 0.0, abs(fract(t.x * 0.7 + t.y * 0.5 + hc) - 0.5) - 0.08) * far);
            gc *= mix(0.62, 1.0, smoothstep(1.0, 0.9, t.y)); /* 윗틀 그늘 */
            float inFrame = clamp(mull + tr, 0.0, 1.0);
            wall = mix(wall, fc, frm); wall = mix(wall, mix(gc, fc, inFrame * 0.9), gls); glass = gls * (1.0 - inFrame);
            if (shop && hc > 0.72) wall = mix(wall, vec3(0.78, 0.8, 0.82), bbox(t, vec2(0.44, 0.38), vec2(0.47, 0.6), w * 1.5) * gls); /* 문 손잡이 */
            if (shop && c.y > 0.83 && vW.y < SH) { wall = mix(vS.yzw * 0.8, vS.yzw, 0.5); em += vS.yzw * uNight * 0.3; } /* 간판 띠(먼 건물 — 가까운 건물은 튀어나온 간판이 덮음) */
            totalEmissiveRadiance += em * glass; diffuseColor.rgb = wall;
          } else if (st < 4.5) { /* 간판 글자처럼 보이는 획 무늬(상호 없음) — vW.x: 간판 가운데에서 잰 m, vW.y: 간판 아래에서 0~1 */
            vec3 ink = dot(diffuseColor.rgb, vec3(0.33)) > 0.55 ? vec3(0.12, 0.13, 0.16) : vec3(0.97, 0.96, 0.92);
            float nL = 3.0 + floor(sd * 4.0), lx = vW.x / 0.66 + nL * 0.5, li = floor(lx); vec2 lc = vec2(fract(lx), vW.y); vec2 lw = vec2(fwidth(vW.x) / 0.66, fwidth(vW.y)) + 0.001;
            if (li >= 0.0 && li < nL) { vec2 gg = vec2((lc.x - 0.12) / 0.76, (lc.y - 0.12) / 0.76); float k1 = bhash(vec2(li, sd * 91.0)), k2 = bhash(vec2(li + 5.0, sd * 47.0)); float on = 0.0; vec2 gw = lw * 1.4;
              on = max(on, bbox(gg, vec2(0.0, 0.82), vec2(0.6, 1.0), gw)); on = max(on, bbox(gg, vec2(0.0, 0.5), vec2(k1 > 0.5 ? 0.18 : 0.6, 0.9), gw)); on = max(on, bbox(gg, vec2(0.0, 0.45), vec2(0.6, 0.6), gw));
              on = max(on, bbox(gg, vec2(0.78, k2 > 0.4 ? 0.35 : 0.0), vec2(0.94, 1.0), gw)); if (k2 > 0.4) on = max(on, bbox(gg, vec2(0.12, 0.0), vec2(0.94, 0.16), gw)); else on = max(on, bbox(gg, vec2(0.62, 0.62), vec2(0.8, 0.76), gw)); if (k2 > 0.7) on = max(on, bbox(gg, vec2(0.12, 0.0), vec2(0.28, 0.32), gw));
              diffuseColor.rgb = mix(diffuseColor.rgb, ink, on * 0.95); }
            totalEmissiveRadiance += diffuseColor.rgb * (0.04 + uNight * 0.3);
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
    { /* 밀어낸 점이 촘촘히 남은 곧은 벽을 한 장으로: 간판·발코니가 2 m 씩 끊기지 않게 */
      for (let pass = 0; pass < 3; pass++) for (let k = 0; k < ring.length && ring.length > 4; k++) { const a = ring[(k + ring.length - 1) % ring.length], q = ring[k], b = ring[(k + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.1) continue; const d = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L; if (d < (f._cut ? 0.3 : 0.05)) { ring.splice(k, 1); k--; } } }
    const U0 = f.use || '', look0 = !!f.look, sty = look0 ? 5 : U0 === '15000' ? 2 : /^(03|04|07|16|28)000$/.test(U0) || !U0 && fl <= 3 && a2 < 1500 && a2 > 25 && path.nearest(cx, cz).dist < 40 ? 1 : 0; /* 숙박 = 2, 근린생활·판매·위락·관광휴게 = 1, 용도 모르는 길가 낮은 건물 = 1(Claude 판단), 그 밖 0. 직접 모양을 정한 건물(look)은 5 = 무늬 없음 */
    const seed = Math.floor(rand() * 98) / 100 + 0.005, sc = new THREE.Color(SIGN[Math.floor(rand() * SIGN.length)]), ky = fl * BLDG.storey / Math.max(2, y1 - gmin); /* 층 높이를 벽 높이에 딱 맞춤 */
    const plain = [], letter = []; /* 무늬 없는 조각·간판 글자 조각의 꼭짓점 번호 범위 */
    // 벽
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len, base = P.length / 3;
      P.push(ax, y0, az, bx, y0, bz, ax, y1, az, bx, y1, bz);
      for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); C.push(col.r, col.g, col.b); }
      { const nc = Math.max(1, Math.round(len / 3)) * 3; W.push(u, (y0 - gmin) * ky, u + nc, (y0 - gmin) * ky, u, (y1 - gmin) * ky, u + nc, (y1 - gmin) * ky); u += nc; } /* 벽마다 창 칸이 딱 떨어지게(모서리에서 창이 잘렸음) */
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      if (!look0 && len > 3.2) { const mx = (ax + bx) / 2, mz = (az + bz) / 2, nr = path.nearest(mx, mz); if (nr.dist < 42 && (nx * (path.x[nr.i] - mx) + nz * (path.z[nr.i] - mz)) > 0.25 * Math.hypot(path.x[nr.i] - mx, path.z[nr.i] - mz)) { /* 코스에서 보이는 가까운 벽에만 튀어나온 것을 붙임 */
        const dx1 = (bx - ax) / len, dz1 = (bz - az) / len, SH = BLDG.storey / ky, room = nr.dist - (lo ? lo - 1.4 : 5);
        const box = (u0, u1, v0, v1, d0, d1, c, lt) => { /* 벽 좌표 상자: 앞·위·아래·양옆 */
          const p = (a, v, d) => [ax + dx1 * a + nx * d, gmin + v, az + dz1 * a + nz * d], F = (q, n3, k, wv) => { const b0 = P.length / 3; for (const v of q) P.push(...v); for (let e = 0; e < 4; e++) { N.push(...n3); C.push(c[0] * k, c[1] * k, c[2] * k); } W.push(...(wv || [0, 0, 0, 0, 0, 0, 0, 0])); idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2); (wv ? letter : plain).push([b0, b0 + 4]); }, m = (u1 - u0) / 2;
          F([p(u0, v0, d1), p(u1, v0, d1), p(u0, v1, d1), p(u1, v1, d1)], [nx, 0, nz], 1, lt ? [-m, 0, m, 0, -m, 1, m, 1] : null);
          F([p(u0, v1, d1), p(u1, v1, d1), p(u0, v1, d0), p(u1, v1, d0)], [0, 1, 0], 1.05); F([p(u0, v0, d0), p(u1, v0, d0), p(u0, v0, d1), p(u1, v0, d1)], [0, -1, 0], 0.6);
          F([p(u0, v0, d0), p(u0, v0, d1), p(u0, v1, d0), p(u0, v1, d1)], [-dx1, 0, -dz1], 0.85); F([p(u1, v0, d1), p(u1, v0, d0), p(u1, v1, d1), p(u1, v1, d0)], [dx1, 0, dz1], 0.85); };
        const cw = [col.r, col.g, col.b], lite = cw.map((v) => Math.min(1, v * 1.15 + 0.05)), dk = [0.2, 0.21, 0.23], SC = () => { const q = new THREE.Color(SIGN[Math.floor(rand() * SIGN.length)]); return [q.r, q.g, q.b]; };
        if (sty === 1) { /* 상가: 가게마다 튀어나온 간판 + 차양 + 돌출간판 */
          const nS = Math.max(1, Math.round(len / 7)), sw = len / nS, up = Math.min(SH * 1.02, y1 - gmin - 0.8); for (let q = 0; q < nS; q++) { const a = q * sw + 0.25, b = (q + 1) * sw - 0.25, k = q === 0 ? [sc.r, sc.g, sc.b] : SC(); box(a, b, up - 0.72, up, 0, 0.2, k, 1);
            if (rand() < 0.55 && room > 0.4) box(a + 0.1, b - 0.1, up - 0.92, up - 0.84, 0, 0.95, rand() < 0.5 ? k : [0.82, 0.8, 0.74]);
            if (fl >= 2 && rand() < 0.5) { const v = SH * 1.35, t = SC(); box(b - 0.18, b, v, v + Math.min(1.9, SH * 0.62 * Math.min(3, fl - 1)), 0.12, 0.92, t); } }
        }
        if (sty === 2) { /* 숙박: 층마다 발코니(바닥판 + 난간 + 칸막이), 1층 현관 처마 */
          if (room > 0.2) for (let k = 1; k < fl; k++) { const v = k * SH; box(0.35, len - 0.35, v - 0.12, v + 0.03, 0, 0.95, lite); { const nb = Math.max(1, Math.round((len - 0.7) / 1.5)), bw = (len - 0.7) / nb; if (fl <= 8) for (let t = 0; t < nb; t++) box(0.35 + t * bw + 0.04, 0.35 + (t + 1) * bw - 0.04, v + 0.14, v + 0.96, 0.89, 0.92, seed < 0.5 ? [0.42, 0.53, 0.57] : [0.8, 0.8, 0.78]); else box(0.35, len - 0.35, v + 0.14, v + 0.96, 0.89, 0.92, seed < 0.5 ? [0.42, 0.53, 0.57] : [0.8, 0.8, 0.78]); } box(0.35, len - 0.35, v + 1.0, v + 1.06, 0.85, 0.97, dk); if (fl <= 12) for (let t = 6; t < len - 1; t += 6) box(t - 0.06, t + 0.06, v, v + SH - 0.15, 0, 0.9, lite); }
          if (len > 8) { const m = len / 2, w2 = Math.min(3.4, len * 0.3), dp = Math.max(0.6, Math.min(2.2, room + 0.9)); box(m - w2, m + w2, SH * 0.92, SH * 0.92 + 0.42, 0, dp, [sc.r, sc.g, sc.b], 1); }
        }
        if (sty === 0 && fl >= 5) for (let k = 1; k < fl; k++) for (let t = 0; t + 6 <= len + 0.5; t += 6) box(t + 0.5, Math.min(len - 0.3, t + 5.5), k * SH - 0.06, k * SH + 0.95, 0, 0.32, lite); /* 아파트·큰 주택: 얕은 발코니 턱 */
        if (sty < 2) for (let k = 1; k < Math.min(fl, 6); k++) for (let t = 0; t < len / 3 - 0.5; t++) if (rand() < 0.16) { const a = (t + 0.32) * 3 * len / (Math.max(1, Math.round(len / 3)) * 3); box(a, a + 0.8, k * SH + 0.12, k * SH + 0.72, 0, 0.34, [0.8, 0.81, 0.8]); } /* 에어컨 실외기 */
        box(0, len, 0, 0.38, 0, 0.07, cw.map((v) => v * 0.55)); /* 밑돌 턱 */
      } }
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
    { const n0 = S.length / 4; for (let k = n0; k < P.length / 3; k++) S.push(sty + (sty < 5 ? seed : 0), sc.r, sc.g, sc.b); /* 정수 = 용도, 소수 = 건물 씨앗 */
      for (const [a, b] of plain) for (let k = a; k < b; k++) S[k * 4] = 5; for (const [a, b] of letter) { const q = 4 + Math.floor(rand() * 98) / 100 + 0.005; for (let k = a; k < b; k++) S[k * 4] = q; }
      f._sty = sty; }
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
