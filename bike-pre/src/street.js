// 길가 시설: 인도(연석 + 보도블록)와 가로등 — 실제 지형 코스의 시가지 구간에만 (2026-12-01)
// 무무 님: 「도로 주변의 물건들을 세워 줘」「가능하면 인도도 구현하도록」
// 시가지 판정(Claude 판단): 위성사진에서 길 양옆 12 m 지점이 초록(풀·숲)이 아닌 곳이 30 m 이상 이어지면 시가지.
// 산길은 인도 없이 갓길만 둠. 코스에 course.street 구간이 적혀 있으면 그대로(시가지·광장·공원길, 2026-12-02 로드뷰 참고). 가로등은 인도가 있는 쪽 바깥에 40 m 간격(양쪽을 엇갈려).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const STREET = { roadHalf: 4, curbH: 0.15, walkW: 2.6, lampGap: 40, urbanGrass: 0.38 };

/** 길 표본마다 시가지 여부(0/1, 양쪽 따로) */
export function urbanMask(path, groundAt) {
  const n = path.n, L = new Float32Array(n + 1), R = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1);
    let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    for (const [arr, sg] of [[L, 1], [R, -1]]) {
      let g = 0; for (const d of [9, 13, 18]) g += groundAt(path.x[i] + sx * sg * d, path.z[i] + sz * sg * d).grass;
      arr[i] = g / 3 < STREET.urbanGrass ? 1 : 0;
    }
  }
  // 고르게: 앞뒤 12 m 평균이 절반 넘으면 시가지, 그리고 30 m 보다 짧은 토막은 버림
  const win = Math.max(1, Math.round(12 / path.step)), minRun = Math.round(30 / path.step);
  const smooth = (a) => {
    const o = new Uint8Array(n + 1);
    for (let i = 0; i <= n; i++) { let s = 0, c = 0; for (let k = -win; k <= win; k++) { const j = i + k; if (j < 0 || j > n) continue; s += a[j]; c++; } o[i] = s / c > 0.5 ? 1 : 0; }
    for (let i = 0; i <= n;) { if (!o[i]) { i++; continue; } let j = i; while (j <= n && o[j]) j++; if (j - i < minRun) o.fill(0, i, j); i = j; }
    return o;
  };
  return { L: smooth(L), R: smooth(R) };
}

function canvasTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 회색 보도블록 (25 cm, 줄마다 반 칸 어긋남) */
const pavingTexture = () => canvasTex((g) => {
  g.fillStyle = '#8f8a84'; g.fillRect(0, 0, 256, 256);
  const cols = ['#a9a39b', '#b3aca3', '#9e978f', '#a39c94', '#b8b1a8'];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const ox = (y % 2) * 16; g.fillStyle = cols[(x * 7 + y * 3) % cols.length];
    g.fillRect(((x * 32 + ox) % 256) + 1.5, y * 32 + 1.5, 29, 29); if ((x * 32 + ox) % 256 > 224) g.fillRect(((x * 32 + ox) % 256) - 256 + 1.5, y * 32 + 1.5, 29, 29);
  }
});
/** 붉은 벽돌 보도 (20 × 10 cm 헤링본 대신 엇갈림 쌓기, 국립극장 앞 광장 느낌) */
const brickTexture = () => canvasTex((g) => {
  g.fillStyle = '#6e4a3c'; g.fillRect(0, 0, 256, 256);
  const cols = ['#9a5e47', '#a8694f', '#8f5541', '#b07257', '#955a45', '#a36650'];
  for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const ox = (y % 2) * 16; g.fillStyle = cols[(x * 5 + y * 7 + 99) % cols.length]; g.fillRect(x * 32 + ox + 1, y * 16 + 1, 30, 14); }
});
/** 공원길 보행로: 적갈색 칠한 아스팔트 (남산공원길) */
const parkPathTexture = () => canvasTex((g) => {
  g.fillStyle = '#8a5a4a'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 2600; k++) { const v = 110 + Math.random() * 50; g.fillStyle = `rgba(${v + 30},${v - 15},${v - 35},0.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
});
/** 자연석 쌓기 옹벽 */
const stoneTexture = () => canvasTex((g) => {
  g.fillStyle = '#4c4842'; g.fillRect(0, 0, 256, 256);
  let y = 0; while (y < 256) { const h = 26 + Math.random() * 22; let x = -Math.random() * 30; while (x < 256) { const w = 34 + Math.random() * 40, v = 110 + Math.random() * 60;
    g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.beginPath(); g.moveTo(x + 4, y + 3); g.lineTo(x + w - 3, y + 2 + Math.random() * 4); g.lineTo(x + w - 2, y + h - 3); g.lineTo(x + 3, y + h - 2 - Math.random() * 4); g.closePath(); g.fill(); x += w; } y += h; }
});

/** 길가 모양 종류 (코스마다 course.street 로 구간을 정함, 없으면 위성사진으로 시가지만 1) */
export const STYLES = {
  1: { name: '회색 보도블록', w: 2.6, curb: 0.15, tex: 'gray', lamp: 30, trees: 8 },
  2: { name: '붉은 벽돌 광장', w: 3.6, curb: 0.15, tex: 'brick', lamp: 30, trees: 0 },
  3: { name: '공원길 보행로', w: 2.3, curb: 0.09, tex: 'park', lamp: 38, trees: 0, fence: true },
};
const KIND = { city: 1, plaza: 2, park: 3 };

/** 코스에 적어 둔 구간(street: [[끝 거리 m, 'city'|'plaza'|'park'], …])으로 양쪽 모양 정하기.
 *  park 는 보행로를 골짜기 쪽(땅이 낮은 쪽) 한쪽에만, 반대쪽(산 쪽)은 옹벽·숲 (2026-12-02 카카오 로드뷰로 남산공원길 확인) */
export function planMask(path, groundAt, plan) {
  const n = path.n, L = new Uint8Array(n + 1), R = new Uint8Array(n + 1), park = new Uint8Array(n + 1), low = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const d = i * path.step, kind = KIND[(plan.find(([to]) => d < to) || plan[plan.length - 1])[1]];
    if (kind !== 3) { L[i] = R[i] = kind; continue; }
    park[i] = 1;
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    low[i] = groundAt(path.x[i] + sx * 10, path.z[i] + sz * 10).y - groundAt(path.x[i] - sx * 10, path.z[i] - sz * 10).y; // + 이면 L 쪽이 높음
  }
  // 골짜기 쪽 고르기: 앞뒤 40 m 평균, 80 m 보다 짧게 바뀌면 앞 구간을 따름
  const win = Math.round(40 / path.step), minRun = Math.round(80 / path.step), sideL = new Int8Array(n + 1);
  for (let i = 0; i <= n; i++) if (park[i]) { let s = 0; for (let k = -win; k <= win; k++) { const j = i + k; if (j >= 0 && j <= n && park[j]) s += low[j]; } sideL[i] = s > 0 ? -1 : 1; } // L 이 높으면 보행로는 R
  for (let i = 0; i <= n;) { if (!park[i]) { i++; continue; } let j = i; while (j <= n && park[j] && sideL[j] === sideL[i]) j++; if (j - i < minRun && i > 0 && park[i - 1]) sideL.fill(sideL[i - 1], i, j); i = j; }
  for (let i = 0; i <= n; i++) if (park[i]) { if (sideL[i] > 0) L[i] = 3; else R[i] = 3; }
  return { L, R, park, hillSign: sideL };
}

function lampGeometry() {
  const pole = new THREE.CylinderGeometry(0.06, 0.09, 8, 10).translate(0, 4, 0);
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 10).translate(0, 0.25, 0);
  const arm = new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8).rotateZ(Math.PI / 2).translate(0.8, 7.95, 0);
  const head = new THREE.BoxGeometry(0.62, 0.14, 0.26).translate(1.6, 7.9, 0);
  const g = mergeGeometries([pole, base, arm].map((x) => x.toNonIndexed()));
  return { body: g, head };
}

/** 인도·가로등을 만들어 group 에 붙임. 반환: { mask } (다른 물건이 인도 위에 서지 않게 쓸 수 있음) */
export function buildStreet(group, path, groundAt, plan) {
  const mask = plan ? planMask(path, groundAt, plan) : urbanMask(path, groundAt), n = path.n, S = STREET;
  const texs = { gray: pavingTexture, brick: brickTexture, park: parkPathTexture }, mats = {};
  const walkMat = (st) => mats[st] || (mats[st] = new THREE.MeshStandardMaterial({ map: texs[STYLES[st].tex](), roughness: 0.92, side: THREE.DoubleSide }));
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.8, side: THREE.DoubleSide });
  const PW = {}, C = [], cx = [];
  const side = (i) => { const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l]; };
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const on = mask[key];
    for (let i = 0; i < n; i++) {
      const st = on[i]; if (!st || on[i + 1] !== st) continue;
      const T = STYLES[st], W = PW[st] || (PW[st] = { P: [], UV: [], ix: [] });
      const quad = (arr, idx, a0, a1, h0, h1, uv) => { // i→i+1 구간에 길에서 a0~a1 m 떨어진 띠 (높이 h0,h1)
        const base = arr.length / 3;
        for (const j of [i, i + 1]) {
          const [sx, sz] = side(j), y = path.y[j] + 0.12;
          arr.push(path.x[j] + sx * sg * a0, y + h0, path.z[j] + sz * sg * a0, path.x[j] + sx * sg * a1, y + h1, path.z[j] + sz * sg * a1);
          if (uv) uv.push(0, (j * path.step) / 2, T.w / 2, (j * path.step) / 2);
        }
        idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      };
      const a = S.roadHalf, b = a + 0.2, c = a + 0.2 + T.w;
      quad(W.P, W.ix, b, c, T.curb, T.curb, W.UV); // 보도 윗면
      quad(C, cx, a, a, 0, T.curb); // 연석 길 쪽 면
      quad(C, cx, a, b, T.curb, T.curb); // 연석 윗면
      quad(C, cx, c, c, T.curb, -1.6); // 바깥 치마 (땅이 낮아도 틈이 안 보이게)
    }
    // 인도가 시작·끝나는 곳 마구리 (단면이 뚫려 보이지 않게)
    for (let i = 0; i <= n; i++) {
      const st = on[i]; if (!st) continue;
      const s0 = i < n && on[i + 1] === st && (i === 0 || on[i - 1] !== st), e0 = i > 0 && on[i - 1] === st && (i === n || on[i + 1] !== st);
      if (!s0 && !e0) continue;
      const T = STYLES[st], [sx, sz] = side(i), y = path.y[i] + 0.12, base = C.length / 3, a = S.roadHalf, c = a + 0.2 + T.w;
      for (const [o, h] of [[a, T.curb], [c, T.curb], [a, -1.6], [c, -1.6]]) C.push(path.x[i] + sx * sg * o, y + h, path.z[i] + sz * sg * o);
      cx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const mk = (arr, idx, mat, uv) => { if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); return m; };
  for (const st in PW) mk(PW[st].P, PW[st].ix, walkMat(+st), PW[st].UV);
  mk(C, cx, curbMat);
  if (mask.park) parkExtras(group, path, groundAt, mask, side, mk);

  // 가로등: 인도 바깥쪽 가장자리에서 0.5 m 안, 팔은 길 쪽으로
  const lamps = [];
  for (const [key, sg, half] of [['L', 1, 0], ['R', -1, 0.5]]) { // 양쪽을 반 칸 엇갈림, 간격은 모양마다
    let next = 0;
    for (let i = 0; i <= n; i++) { const st = mask[key][i]; if (!st) continue; const gap = STYLES[st].lamp; if (next === 0) next = i * path.step + gap * half; if (i * path.step >= next) { lamps.push([i, sg]); next = i * path.step + gap; } }
  }
  if (lamps.length) {
    const { body, head } = lampGeometry();
    const bm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5, metalness: 0.6 }), lamps.length);
    const hm = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ color: 0xdedbd2, emissive: 0xfff2cc, emissiveIntensity: 0.25, roughness: 0.4 }), lamps.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    lamps.forEach(([i, sg], k) => {
      const [sx, sz] = side(i), d = S.roadHalf + 0.2 + (mask[sg > 0 ? 'L' : 'R'][i] === 3 ? STYLES[3].w - 0.35 : 0.45), x = path.x[i] + sx * sg * d, z = path.z[i] + sz * sg * d;
      q.setFromAxisAngle(up, Math.atan2(-sx * sg, -sz * sg) - Math.PI / 2); // 팔(+x)이 길 쪽을 향함
      m.compose(new THREE.Vector3(x, path.y[i] + 0.12 + STYLES[mask[sg > 0 ? 'L' : 'R'][i]].curb, z), q, one); bm.setMatrixAt(k, m); hm.setMatrixAt(k, m);
    });
    bm.castShadow = true; group.add(bm, hm);
  }
  const lampAt = { L: lamps.filter((l) => l[1] > 0).map((l) => l[0]), R: lamps.filter((l) => l[1] < 0).map((l) => l[0]) };
  return { mask, lamps: lamps.length, lampAt };
}

/** 공원길 덧붙이: 보행로 바깥 나무 울타리(기둥 2 m 간격, 가로대 2줄)와 산 쪽 자연석 옹벽(산이 0.6 m 넘게 높은 곳) */
function parkExtras(group, path, groundAt, mask, side, mk) {
  const n = path.n, S = STREET, posts = [], R1 = [], ri = [], W = [], wuv = [], wi = [];
  const every = Math.max(1, Math.round(2 / path.step));
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const on = mask[key], c = S.roadHalf + 0.2 + STYLES[3].w - 0.08;
    for (let i = 0; i <= n; i++) if (on[i] === 3 && i % every === 0) posts.push([i, sg, c]);
    for (let i = 0; i < n; i++) if (on[i] === 3 && on[i + 1] === 3) for (const h of [0.55, 1.0]) { // 가로대 두 줄 (얇은 띠 두 장)
      const base = R1.length / 3;
      for (const j of [i, i + 1]) { const [sx, sz] = side(j), y = path.y[j] + 0.12 + STYLES[3].curb + h; for (const dy of [0, 0.09]) R1.push(path.x[j] + sx * sg * c, y + dy, path.z[j] + sz * sg * c); }
      ri.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    // 산 쪽(보행로 반대쪽) 옹벽
    const other = key === 'L' ? mask.R : mask.L;
    for (let i = 0; i < n; i++) {
      if (!mask.park[i] || !mask.park[i + 1] || on[i] || on[i + 1] || other[i] !== 3) continue;
      const hs = [i, i + 1].map((j) => { const [sx, sz] = side(j); return groundAt(path.x[j] + sx * sg * 7, path.z[j] + sz * sg * 7).y - (path.y[j] + 0.12); });
      if (Math.min(...hs) < 0.6) continue;
      const base = W.length / 3, a = S.roadHalf + 0.35;
      for (const [k, j] of [[0, i], [1, i + 1]]) { const [sx, sz] = side(j), y = path.y[j] + 0.12, h = Math.min(1.6, hs[k]); W.push(path.x[j] + sx * sg * a, y - 0.2, path.z[j] + sz * sg * a, path.x[j] + sx * sg * (a + 0.25), y + h, path.z[j] + sz * sg * (a + 0.25)); wuv.push((j * path.step) / 2.2, 0, (j * path.step) / 2.2, h / 2.2); }
      wi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.9, side: THREE.DoubleSide });
  mk(R1, ri, wood);
  mk(W, wi, new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 1, side: THREE.DoubleSide }), wuv);
  if (posts.length) {
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.15, 0.12).translate(0, 0.575, 0), wood, posts.length), m = new THREE.Matrix4();
    posts.forEach(([i, sg, c], k) => { const [sx, sz] = side(i); m.makeTranslation(path.x[i] + sx * sg * c, path.y[i] + 0.12 + STYLES[3].curb, path.z[i] + sz * sg * c); pm.setMatrixAt(k, m); });
    pm.castShadow = true; group.add(pm);
  }
}
