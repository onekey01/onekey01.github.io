// 갈대밭 띠 (2026-12-20 강릉 경포호, 무무 님 「갈대밭 띠」).
// 호숫가·습지에 키 1.6~2.6 m 갈대 다발: 가는 줄기 + 긴 잎 + 꼭대기 이삭. 계절은 풀과 같은 값(GRASS_TINT·GRASS_DRY)을 따르되
// 갈대는 늘 조금 마른 빛(이삭은 늘 갈색)이라 마른 정도를 0.35 아래로 내리지 않음.
// 자리는 한 번만 정해 그대로 둠(움직이지 않음). 멀어지면 땅으로 스며들 듯 줄어들어 끝이 티 나지 않게.
import * as THREE from 'three';
import { GRASS_TINT, GRASS_DRY } from './impostor.js';
import { WIND } from './weather.js';

function hash(i) { let s = (i * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** 갈대 다발 하나(높이 1 기준): 줄기 6개, 줄기마다 잎 2장, 꼭대기 이삭(납작한 마름모 두 장 엇갈림). aT = 높이 비율, aP = 이삭(1)/줄기·잎(0) */
function reedGeo() {
  const r = hash(11), P = [], T = [], K = [], I = [];
  const quad = (pts, ts, ks) => { const b = P.length / 3; for (const p of pts) P.push(...p); T.push(...ts); K.push(...ks); I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); };
  for (let s = 0; s < 5; s++) {
    const a = r() * Math.PI * 2, rad = r() * 0.34, h = 0.75 + r() * 0.25, lean = 0.05 + r() * 0.1, la = r() * Math.PI * 2;
    const bx = Math.cos(a) * rad, bz = Math.sin(a) * rad, tx = bx + Math.cos(la) * lean, tz = bz + Math.sin(la) * lean;
    const f = r() * Math.PI, fx = Math.cos(f) * 0.012, fz = Math.sin(f) * 0.012;
    // 줄기(두 토막)
    for (let k = 0; k < 2; k++) {
      const t0 = k / 2, t1 = (k + 1) / 2, x0 = bx + (tx - bx) * t0 * t0, z0 = bz + (tz - bz) * t0 * t0, x1 = bx + (tx - bx) * t1 * t1, z1 = bz + (tz - bz) * t1 * t1;
      quad([[x0 - fx, h * t0, z0 - fz], [x0 + fx, h * t0, z0 + fz], [x1 - fx, h * t1, z1 - fz], [x1 + fx, h * t1, z1 + fz]], [t0, t0, t1, t1], [0, 0, 0, 0]);
    }
    // 잎 2장: 줄기 중간에서 비스듬히 뻗어 끝이 처짐
    for (let l = 0; l < 1; l++) {
      const t = 0.3 + r() * 0.35, y = h * t, sx = bx + (tx - bx) * t * t, sz = bz + (tz - bz) * t * t, la2 = r() * Math.PI * 2, L = 0.28 + r() * 0.18;
      const ex = sx + Math.cos(la2) * L, ez = sz + Math.sin(la2) * L, ey = y + L * 0.25, w = 0.022, px = -Math.sin(la2) * w, pz = Math.cos(la2) * w;
      quad([[sx - px, y, sz - pz], [sx + px, y, sz + pz], [ex, ey - 0.06, ez], [ex, ey - 0.06, ez]], [t, t, t + 0.1, t + 0.1], [0, 0, 0, 0]);
    }
    // 이삭: 꼭대기에 길이 0.22 의 깃털 모양, 엇갈린 두 장
    for (const rot of [0, Math.PI / 2]) {
      const c = Math.cos(f + rot) * 0.03, d = Math.sin(f + rot) * 0.03, y0 = h - 0.02, y1 = h + 0.26;
      quad([[tx - c, y0 + 0.04, tz - d], [tx + c, y0 + 0.04, tz + d], [tx + lean * 0.6, y1, tz + lean * 0.3], [tx + lean * 0.6, y1, tz + lean * 0.3]], [1, 1, 1.2, 1.2], [1, 1, 1, 1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('aP', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  return g;
}

/** spots: [x, y, z, 크기, 돌림, 색흔들림] 을 이어 붙인 배열 → 150 m 칸마다 따로 묶어(보이는 칸만 그림) THREE.Group 으로 돌려줌 */
export function makeReeds(spots, time) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWind: WIND, uTime: time, sGrass: GRASS_TINT, sDry: GRASS_DRY });
    sh.vertexShader = 'attribute float aT, aP; uniform float uTime, uWind; varying float vT, vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vT = aT; vP = aP; vec3 ip = instanceMatrix[3].xyz;
      float wv = sin(uTime * 1.3 + ip.x * 0.09 + ip.z * 0.07) * 0.7 + sin(uTime * 2.6 + ip.z * 0.3) * 0.2;
      wv *= 0.5 + uWind * 2.6; transformed.x += wv * 0.16 * aT * aT; transformed.z += wv * 0.07 * aT * aT;
      float fd = distance(ip, cameraPosition); transformed.y *= 1.0 - smoothstep(230.0, 300.0, fd);`);
    sh.fragmentShader = 'uniform vec3 sGrass; uniform float sDry; varying float vT, vP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float dry = max(sDry, 0.35);
      vec3 green = mix(vec3(0.16, 0.22, 0.08), vec3(0.36, 0.42, 0.2), clamp(vT, 0.0, 1.0)) * sGrass;
      vec3 straw = mix(vec3(0.26, 0.2, 0.12), vec3(0.56, 0.46, 0.3), clamp(vT, 0.0, 1.0));
      vec3 plume = mix(vec3(0.3, 0.22, 0.17), vec3(0.5, 0.45, 0.38), dry); // 이삭: 여름 갈색, 가을·겨울 은빛 (너무 하얗게 뜨던 것 낮춤)
      diffuseColor.rgb *= mix(mix(green, straw, dry), plume, vP) * 0.8;`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'reed2';
  const geo = reedGeo(), tiles = new Map(), T = 150;
  for (let o = 0; o < spots.length; o += 6) { const k = Math.floor(spots[o] / T) + ',' + Math.floor(spots[o + 2] / T); let a = tiles.get(k); if (!a) tiles.set(k, (a = [])); a.push(o); }
  const grp = new THREE.Group(); grp.name = 'reeds';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const list of tiles.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => {
      q.setFromAxisAngle(up, spots[o + 4]); s.set(spots[o + 3] * 1.1, spots[o + 3], spots[o + 3] * 1.1); v.set(spots[o], spots[o + 1] - 0.05, spots[o + 2]);
      m.compose(v, q, s); mesh.setMatrixAt(i, m); c.setRGB(1, 1, 1).offsetHSL(0, 0, (spots[o + 5] - 0.5) * 0.14); mesh.setColorAt(i, c);
    });
    mesh.receiveShadow = true; mesh.castShadow = false; mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 4; grp.add(mesh);
  }
  return grp;
}

/** 갈대 자리 고르기. opt: { polys: [[[경도, 위도]…]…] 습지 안 전부, band: [안쪽 m, 바깥 m] 호숫가 띠, bandIf(lon, lat): 띠를 둘 호숫가인지,
 *  avoid(x, z): 길 등 피할 곳, waterDist, lakeAt, ground(x,z)→y, fwd(lon,lat)→[x,z], inv(x,z)→[lon,lat], bbox: {x0,x1,z0,z1}, step: 간격 m, max } */
export function placeReeds(opt) {
  const out = [], r = hash(5), st = opt.step || 1.7, max = opt.max || 16000;
  const polys = (opt.polys || []).map((p) => p.map(([lo, la]) => opt.fwd(lo, la)));
  const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const { x0, x1, z0, z1 } = opt.bbox;
  for (let z = z0; z < z1 && out.length / 6 < max; z += st) for (let x = x0; x < x1 && out.length / 6 < max; x += st) {
    const jx = x + (r() - 0.5) * st * 0.9, jz = z + (r() - 0.5) * st * 0.9;
    const wet = opt.lakeAt(jx, jz);
    let ok = false, dens = 1, y = null;
    if (wet) { // 물속 가장자리(물가에서 약 3 m 안): 갈대가 물에 발을 담근 모습 — 물높이에 세움
      const e = 3; if (!(wet.sea) && (!opt.lakeAt(jx + e, jz) || !opt.lakeAt(jx - e, jz) || !opt.lakeAt(jx, jz + e) || !opt.lakeAt(jx, jz - e))) {
        const [lo, la] = opt.inv(jx, jz); if (!opt.bandIf || opt.bandIf(lo, la)) { ok = true; dens = 0.85; y = Math.max(wet.level - 0.3, opt.ground(jx, jz) - 0.05); /* 물 모양 안이어도 갓길이 덮은 땅이면 땅 위에(묻혀 안 보였음, 2026-12-21) */ } }
      if (!ok && opt.wide && opt.wetFar) { const [lo, la] = opt.inv(jx, jz); if (opt.wide(lo, la)) { const e2 = opt.wetFar * (0.55 + r() * 0.45); /* 넓은 갈대밭 물가: 물 쪽으로도 wetFar m 까지 갈대가 섬(지도 물 모양이 갈대밭까지 물로 그려져 있음 — 강릉 서쪽, 현장 자료 대조 2026-12-21) */
          if (!opt.lakeAt(jx + e2, jz) || !opt.lakeAt(jx - e2, jz) || !opt.lakeAt(jx, jz + e2) || !opt.lakeAt(jx, jz - e2)) { ok = true; dens = 0.9; y = Math.max(wet.level - 0.3, opt.ground(jx, jz) - 0.05); /* 물 모양 안이어도 갓길이 덮은 땅이면 땅 위에(묻혀 안 보였음, 2026-12-21) */ } } }
      if (!ok) continue;
    }
    const wd = ok ? 0 : opt.waterDist(jx, jz)[0];
    if (!ok && wd >= opt.band[0] && wd < Math.max(opt.band[1], opt.bandFar || 0)) { const [lo, la] = opt.inv(jx, jz); /* bandFar·wide(lon, lat): 넓은 갈대밭 물가(2026-12-21 강릉 서쪽 — 현장 자료: 자전거길에서 물까지 15~30 m 가 갈대밭) */
      const far = opt.wide && opt.wide(lo, la) ? opt.bandFar : opt.band[1];
      if (wd < far) { ok = !opt.bandIf || opt.bandIf(lo, la) || (opt.wide && opt.wide(lo, la)); dens = far > opt.band[1] ? 0.95 : 1 - (wd - opt.band[0]) / (opt.band[1] - opt.band[0]) * 0.6; } }
    if (!ok) for (const P of polys) if (inPoly(jx, jz, P)) { ok = true; dens = 0.75; break; }
    if (!ok || r() > dens || opt.avoid(jx, jz)) continue;
    out.push(jx, y ?? opt.ground(jx, jz), jz, 1.6 + r() * 1.0, r() * 6.28, r());
    if (opt.wide && opt.wideDense) { const [lo, la] = opt.inv(jx, jz); if (opt.wide(lo, la)) for (let k = 1; k < opt.wideDense; k++) { const kx = jx + (r() - 0.5) * st, kz = jz + (r() - 0.5) * st; if (opt.avoid(kx, kz)) continue; /* 넓은 갈대밭은 빽빽이(현장 자료: 갈색 덩어리로 보임) */
        out.push(kx, opt.lakeAt(kx, kz) ? Math.max(opt.lakeAt(kx, kz).level - 0.3, opt.ground(kx, kz) - 0.05) : opt.ground(kx, kz), kz, 1.8 + r() * 0.9, r() * 6.28, r()); } }
  }
  return out;
}
