// 길가 시설: 인도(연석 + 보도블록)와 가로등 — 실제 지형 코스의 시가지 구간에만 (2026-12-01)
// 무무 님: 「도로 주변의 물건들을 세워 줘」「가능하면 인도도 구현하도록」
// 시가지 판정(Claude 판단): 위성사진에서 길 양옆 12 m 지점이 초록(풀·숲)이 아닌 곳이 30 m 이상 이어지면 시가지.
// 산길은 인도 없이 갓길만 둠. 코스에 course.street 구간이 적혀 있으면 그대로(시가지·광장·공원길, 2026-12-02 현장 사진 참고). 가로등은 인도가 있는 쪽 바깥에 40 m 간격(양쪽을 엇갈려).
import * as THREE from 'three';
import { asphaltTexture } from './textures.js';
import * as RP from './roadpoly.js';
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
/** 나무 데크 (길 방향과 직각인 널) */
const deckTexture = () => canvasTex((g) => { for (let y = 0; y < 16; y++) { const v = 118 + ((y * 37) % 5) * 7; g.fillStyle = `rgb(${v + 14},${v - 4},${v - 26})`; g.fillRect(0, y * 16, 256, 15); g.fillStyle = '#4a3c30'; g.fillRect(0, y * 16 + 15, 256, 1); } });
/** 성곽 돌(한양도성): 다듬은 네모 돌을 줄 맞춰 쌓음 — 줄마다 높이가 다르고 돌 너비·색이 제각각, 이끼·물때 얼룩. 한 장 = 4.8 m */
let fortTex = null;
const fortressTexture = () => fortTex || (fortTex = canvasTex((g) => {
  const R = (() => { let s = 20261204; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  g.fillStyle = '#2f2c28'; g.fillRect(0, 0, 256, 256);
  const PAL = [[118, 112, 100], [104, 99, 90], [132, 124, 108], [92, 88, 82], [124, 114, 96], [110, 108, 102]];
  let y = 0; while (y < 256) { const h = Math.min(256 - y, 15 + R() * 13); let x = -R() * 20;
    while (x < 256) { const w = 20 + R() * 34, c = PAL[Math.floor(R() * PAL.length)], k = 0.85 + R() * 0.3;
      g.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.fillRect(x + 1, y + 1, w - 2, h - 2);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 1, y + 1, w - 2, 1.5); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 1, y + h - 3, w - 2, 2); /* 윗모서리 밝게·아랫모서리 어둡게 */
      if (R() < 0.3) { g.fillStyle = `rgba(${70 + R() * 20 | 0},${84 + R() * 20 | 0},${58 + R() * 10 | 0},0.3)`; g.fillRect(x + 2 + R() * w * 0.4, y + 2, w * (0.3 + R() * 0.4), h - 4); } /* 이끼 */
      x += w; } y += h; }
  for (let k = 0; k < 1800; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,250,235'},${0.04 + R() * 0.07})`; g.fillRect(R() * 256, R() * 256, 1 + R() * 2, 1 + R() * 2); }
}));
/** 자연석 쌓기 옹벽 */
const stoneTexture = () => canvasTex((g) => { /* 현장 사진(남산공원길 800~1600 m): 어둡고 누런 막돌을 불규칙하게 쌓은 벽, 틈은 검고 이끼·흙때. 전엔 밝은 회색 큰 네모라 새 블록 담처럼 보였음(양방향 비교 2026-12-04) */
  const R = (() => { let s = 7741; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  g.fillStyle = '#1f1c18'; g.fillRect(0, 0, 256, 256);
  let y = 0; while (y < 256) { const h = 15 + R() * 15; let x = -R() * 24; while (x < 256) { const w = 18 + R() * 30, v = 70 + R() * 52, j = () => (R() - 0.5) * 5;
    g.fillStyle = `rgb(${v | 0},${v - 5 | 0},${v - 16 | 0})`; g.beginPath(); g.moveTo(x + 3 + j(), y + 3 + j()); g.lineTo(x + w * 0.5, y + 1.5 + j()); g.lineTo(x + w - 3 + j(), y + 3 + j()); g.lineTo(x + w - 2 + j(), y + h - 3 + j()); g.lineTo(x + w * 0.45, y + h - 1.5 + j()); g.lineTo(x + 3 + j(), y + h - 3 + j()); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,245,225,0.08)'; g.fillRect(x + 4, y + 3, w - 8, 2);
    if (R() < 0.28) { g.fillStyle = `rgba(${62 + R() * 20 | 0},${78 + R() * 22 | 0},${48 + R() * 10 | 0},0.35)`; g.fillRect(x + 3, y + h * 0.45, w - 6, h * 0.5); }
    x += w; } y += h; }
  for (let k = 0; k < 1600; k++) { g.fillStyle = `rgba(${R() < 0.6 ? '0,0,0' : '230,215,180'},${0.05 + R() * 0.08})`; g.fillRect(R() * 256, R() * 256, 1 + R() * 2.5, 1 + R() * 2.5); }
});

/** 길가 모양 종류 (코스마다 course.street 로 구간을 정함, 없으면 위성사진으로 시가지만 1) */
export const STYLES = {
  1: { name: '회색 보도블록', w: 2.6, curb: 0.15, tex: 'gray', lamp: 30, trees: 8 },
  2: { name: '붉은 벽돌 광장', w: 3.6, curb: 0.15, tex: 'brick', lamp: 30, trees: 0 },
  3: { name: '공원길 보행로', w: 2.3, curb: 0.09, tex: 'park', lamp: 38, trees: 0, fence: true },
  4: { name: '나무 데크 쉼터', w: 5.5, curb: 0.12, tex: 'deck', lamp: 1e6, trees: 0 },
};
const KIND = { city: 1, plaza: 2, park: 3 };

/** 코스에 적어 둔 구간(street: [[끝 거리 m, 'city'|'plaza'|'park'], …])으로 양쪽 모양 정하기.
 *  park 는 보행로를 골짜기 쪽(땅이 낮은 쪽) 한쪽에만, 반대쪽(산 쪽)은 옹벽·숲 (2026-12-02 현장 사진로 남산공원길 확인) */
/* 보행 차로(길과 같은 높이의 갈색 차로 — 남산공원길): 모양 3 을 턱 없는 띠로 다룸. buildStreet 가 extras.flushWalk 로 켬
   (2026-12-02 양방향 현장 사진: 보행로가 따로 솟은 길이 아니라 노란 두 줄 옆의 갈색 차로이고 울타리는 그 바깥 가장자리) */
let FLUSH = false;
const SW = (st) => (FLUSH && st === 3 ? 0.3 : STYLES[st].w), SC = (st) => (FLUSH && st === 3 ? 0 : STYLES[st].curb), SL = (st) => (FLUSH && st === 3 ? 30 : STYLES[st].lamp);
export function planMask(path, groundAt, plan) {
  if (!Array.isArray(plan)) { // 쪽마다 따로 적은 계획(현장 사진로 100 m 마다 확인): { L: [[끝 m, 모양 0~4, 울타리 0|1]], R: […], forest: [[시작, 끝]] }
    const n = path.n, o = { L: new Uint8Array(n + 1), R: new Uint8Array(n + 1), park: new Uint8Array(n + 1), fenceL: new Uint8Array(n + 1), fenceR: new Uint8Array(n + 1) };
    for (let i = 0; i <= n; i++) { const d = i * path.step;
      for (const k of ['L', 'R']) { const sg = (plan[k] || []).find(([to]) => d < to); if (sg) { o[k][i] = sg[1]; o['fence' + k][i] = sg[2] ? 1 : 0; } }
      o.park[i] = (plan.forest || []).some(([a, b]) => d >= a && d <= b) ? 1 : 0; }
    return o;
  }
  const n = path.n, L = new Uint8Array(n + 1), R = new Uint8Array(n + 1), park = new Uint8Array(n + 1), low = new Float32Array(n + 1), forced = new Int8Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const d = i * path.step, kind = KIND[(plan.find(([to]) => d < to) || plan[plan.length - 1])[1]];
    const seg = plan.find(([to]) => d < to) || plan[plan.length - 1];
    if (kind !== 3) { L[i] = R[i] = kind; continue; }
    if (seg[2]) { park[i] = 1; forced[i] = seg[2] === 'L' ? 1 : -1; continue; } // 보행로 쪽을 코스에서 정함(현장 사진로 확인한 쪽)
    park[i] = 1;
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    low[i] = groundAt(path.x[i] + sx * 10, path.z[i] + sz * 10).y - groundAt(path.x[i] - sx * 10, path.z[i] - sz * 10).y; // + 이면 L 쪽이 높음
  }
  // 골짜기 쪽 고르기: 앞뒤 40 m 평균, 80 m 보다 짧게 바뀌면 앞 구간을 따름
  const win = Math.round(40 / path.step), minRun = Math.round(80 / path.step), sideL = new Int8Array(n + 1);
  for (let i = 0; i <= n; i++) if (park[i]) { let s = 0; for (let k = -win; k <= win; k++) { const j = i + k; if (j >= 0 && j <= n && park[j]) s += low[j]; } sideL[i] = s > 0 ? -1 : 1; } // L 이 높으면 보행로는 R
  for (let i = 0; i <= n;) { if (!park[i]) { i++; continue; } let j = i; while (j <= n && park[j] && sideL[j] === sideL[i]) j++; if (j - i < minRun && i > 0 && park[i - 1]) sideL.fill(sideL[i - 1], i, j); i = j; }
  for (let i = 0; i <= n; i++) if (park[i]) { if (forced[i]) sideL[i] = forced[i]; if (sideL[i] > 0) L[i] = 3; else R[i] = 3; }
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
export function buildStreet(group, path, groundAt, plan, extras = {}) {
  FLUSH = !!extras.flushWalk;
  const mask = plan ? planMask(path, groundAt, plan) : urbanMask(path, groundAt), n = path.n, S = STREET;
  const full = extras.union ? { L: mask.L.slice(), R: mask.R.slice() } : null; /* 갈림길로 끊기 전 인도 계획 — 옆길 모양대로 정확히 잘라 냄 */
  for (const [i0, i1, key, car] of extras.gaps || []) for (let i = Math.max(0, i0); i <= Math.min(n, i1); i++) { /* 갈림길과 만나는 자리: 울타리를 끊고, 찻길이면 인도 턱도 끊음 */
    if (!mask['fence' + key] && mask.park) mask['fence' + key] = mask[key].map((v) => (v === 3 ? 1 : 0)); if (mask['fence' + key]) mask['fence' + key][i] = 0; if (car) mask[key][i] = 0; }
  const gapAt = (i, key) => (extras.gaps || []).some(([a, b, k]) => k === key && i >= a && i <= b);
  const texs = { gray: pavingTexture, brick: brickTexture, park: parkPathTexture, deck: deckTexture }, mats = {};
  const walkMat = (st) => mats[st] || (mats[st] = new THREE.MeshStandardMaterial({ map: texs[STYLES[st].tex](), roughness: 0.92, side: THREE.DoubleSide }));
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.8, side: THREE.DoubleSide });
  const PW = {}, C = [], cx = [];
  const side = (i) => { const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l]; };
  if (extras.union) { /* 한 도형 방식(roadpoly.js): 인도 = 계획한 띠 − 옆 찻길, 모서리 둥글게, 둘레 전체에 옆면 */
    for (const [key, sg] of [['L', 1], ['R', -1]]) { const on = full[key], ok = (st) => st && !(FLUSH && st === 3), a = S.roadHalf, strip = (f, from) => RP.courseStrip(path, a, (i) => f(i), [sg], () => from, (i) => ok(on[i]));
      const wd = (i) => ok(on[i]) ? 0.2 + STYLES[on[i]].w : 0; let A = strip(wd, -0.06); if (!A.length) continue; if (extras.union.length) A = RP.diff(A, extras.union); A = RP.open(A, 0.7, 3); if (extras.solids) extras.solids.push(...A);
      const near = (x, z) => { const q = path.nearest(x, z); let i = q.i; if (!ok(on[i])) for (const d of [1, -1, 2, -2]) if (ok(on[i + d])) { i = i + d; break; } return [i, q]; }, yf = (x, z) => { const [i, q] = near(x, z); return RP.courseY(path, x, z, q) + 0.12 + (ok(on[i]) ? STYLES[on[i]].curb : 0.15); };
      const put = (P, I, m, uv, nm) => { if (!I.length) return; const o = new THREE.Mesh(RP.geo(P, I, uv), m); o.receiveShadow = true; o.name = nm; o.userData.walk = true; group.add(o); };
      const cs = RP.inter(A, strip((i) => ok(on[i]) ? 0.2 : 0, -0.08)), body = RP.diff(A, cs), ring = RP.mesh(A, yf, { wall: 1.7 }), M2 = RP.mesh(cs, (x, z) => yf(x, z) + 0.003); put(ring.W, ring.WI, curbMat, null, 'streetWalkEdge'); put(M2.P, M2.I, curbMat, null, 'streetCurb');
      for (const st of [1, 2, 4]) { const B = RP.inter(body, RP.courseStrip(path, a, () => STYLES[st].w + 1.5, [sg], () => 0, (i) => on[i] === st || (i > 0 && on[i - 1] === st && ok(on[i])))); /* 모양이 바뀌는 칸도 앞 모양으로 채움 — 비어서 인도가 2 m 끊겨 있었음(90 m, 2026-12-25) */ if (!B.length) continue; const M1 = RP.mesh(RP.grow(B, 0.004), yf), U = [];
        for (let k = 0; k < M1.P.length; k += 3) { const x = M1.P[k], z = M1.P[k + 2], q = path.nearest(x, z), j = Math.min(n - 1, Math.max(0, q.i)), tx = path.x[j + 1] - path.x[j], tz = path.z[j + 1] - path.z[j], l = Math.hypot(tx, tz) || 1; U.push((q.dist - a) / 2, (j * path.step + ((x - path.x[j]) * tx + (z - path.z[j]) * tz) / l) / 2); }
        put(M1.P, M1.I, walkMat(st), U, 'streetWalk'); } } }
  if (!extras.union) for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const on = mask[key];
    for (let i = 0; i < n; i++) {
      const st = on[i]; if (!st || on[i + 1] !== st || (FLUSH && st === 3)) continue;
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
  for (const st in PW) { const m = mk(PW[st].P, PW[st].ix, walkMat(+st), PW[st].UV); if (m) m.userData.walk = true; } /* walk: 밟고 설 수 있는 윗면 — 동물이 인도 턱 위로 올라설 때 높이를 잼(main.js walkY) */
  { const m = mk(C, cx, curbMat); if (m) m.userData.walk = true; } /* 연석 윗면도 밟는 자리 */
  if (mask.park) parkExtras(group, path, groundAt, mask, side, mk, extras.rwall, gapAt, !!extras.union, extras.union);
  if (plan) cityExtras(group, path, mask, side, mk, extras);

  const onU = extras.union && extras.union.length ? (x, z) => RP.inside(extras.union, x, z) : () => false; /* 옆길 아스팔트 위에는 울타리·가로등을 세우지 않음(남산 2.21 km, 2026-12-25) */
  // 가로등: 인도 바깥쪽 가장자리에서 0.5 m 안, 팔은 길 쪽으로
  const lamps = []; let lampHead = null, pools = null;
  for (const [key, sg, half] of [['L', 1, 0], ['R', -1, 0.5]]) { // 양쪽을 반 칸 엇갈림, 간격은 모양마다
    let next = 0;
    for (let i = 0; i <= n; i++) { const st = mask[key][i]; if (!st) continue; const gap = SL(st); if (next === 0) next = i * path.step + gap * half; if (i * path.step >= next) { const [lx, lz] = side(i), ld = S.roadHalf + 0.2 + (st >= 3 ? Math.max(0.5, SW(st) - 0.35) : 0.45); if (onU(path.x[i] + lx * sg * ld, path.z[i] + lz * sg * ld)) continue; lamps.push([i, sg]); next = i * path.step + gap; } }
  }
  if (lamps.length) {
    const { body, head } = lampGeometry();
    const bm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5, metalness: 0.6 }), lamps.length);
    const hm = new THREE.InstancedMesh(head, (lampHead = new THREE.MeshStandardMaterial({ color: 0xdedbd2, emissive: 0xfff2cc, emissiveIntensity: 0.25, roughness: 0.4 })), lamps.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    lamps.forEach(([i, sg], k) => {
      const [sx, sz] = side(i), d = S.roadHalf + 0.2 + (mask[sg > 0 ? 'L' : 'R'][i] >= 3 ? Math.max(0.5, SW(mask[sg > 0 ? 'L' : 'R'][i]) - 0.35) : 0.45), x = path.x[i] + sx * sg * d, z = path.z[i] + sz * sg * d;
      q.setFromAxisAngle(up, Math.atan2(-sx * sg, -sz * sg) - Math.PI / 2); // 팔(+x)이 길 쪽을 향함
      m.compose(new THREE.Vector3(x, path.y[i] + 0.12 + SC(mask[sg > 0 ? 'L' : 'R'][i]), z), q, one); bm.setMatrixAt(k, m); hm.setMatrixAt(k, m);
    });
    bm.castShadow = true; group.add(bm, hm);
  }
  if (lamps.length) { /* 밤에 켜지는 가로등 불빛: 등마다 진짜 조명을 달면 태블릿이 못 버텨, 길바닥에 번지는 둥근 빛(더하기 섞기)을 그려 넣음 */
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), gr = c.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.35, 'rgba(255,214,150,0.5)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    const tx = new THREE.CanvasTexture(cv), pm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false });
    const PP = [], PU = [], PI = [], K = Math.max(2, Math.round(7 / path.step)); /* 등 앞뒤 7 m: 길 면을 따라가는 띠(오르막에서도 길에 붙음) */
    for (const [i, sg] of lamps) { const st = mask[sg > 0 ? 'L' : 'R'][i], c = Math.min(S.roadHalf - 1.7, S.roadHalf + 0.2 + (st >= 3 ? Math.max(0.5, SW(st) - 0.35) : 0.45) - 1.6), a = Math.max(0, i - K), b = Math.min(n, i + K), base = PP.length / 3;
      for (let j = a; j <= b; j++) { const [sx, sz] = side(j), v = (j - (i - K)) / (2 * K); for (const [o, u] of [[c - 3.6, 0], [c + 3.6, 1]]) { const oo = o; /* 자르지 않음: 길 폭에서 잘라 빛 가장자리가 직선으로 끊겼음(무무 님 2026-12-02). 무늬가 가장자리에서 0 으로 흐려짐 */ PP.push(path.x[j] + sx * sg * oo, path.y[j] + 0.15, path.z[j] + sz * sg * oo); PU.push(u, v); } if (j < b) { const q = base + (j - a) * 2; PI.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(PP, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(PU, 2)); pg.setIndex(PI);
    pm.side = THREE.DoubleSide; pools = new THREE.Mesh(pg, pm); pools.visible = false; pools.frustumCulled = false; pools.renderOrder = 5; group.add(pools);
  }
  /** 밤낮에 맞춰 가로등을 켬: f 0(밤)~1(낮) */
  const setNight = (f) => { const on = 1 - Math.min(1, Math.max(0, (f - 0.15) / 0.4)); if (lampHead) lampHead.emissiveIntensity = 0.25 + on * 3.2; if (pools) { pools.visible = on > 0.02; pools.material.opacity = on * 0.34; } /* 은은하게(무무 님 2026-12-02: 조도를 줄일 것) — 0.6 → 0.34 */ };
  const lampAt = { L: lamps.filter((l) => l[1] > 0).map((l) => l[0]), R: lamps.filter((l) => l[1] < 0).map((l) => l[0]) };
  return { mask, lamps: lamps.length, lampAt, setNight };
}

/** 공원길 덧붙이: 보행로 바깥 나무 울타리(기둥 2 m 간격, 가로대 2줄)와 산 쪽 자연석 옹벽(산이 0.6 m 넘게 높은 곳) */
function parkExtras(group, path, groundAt, mask, side, mk, rwall, gapAt, smoothEnds, union) {
  const n = path.n, S = STREET, posts = [], R1 = [], ri = [], W = [], wuv = [], wi = [], bank = [];
  const every = Math.max(1, Math.round(2 / path.step));
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const on = mask[key], fen = mask['fence' + key] || on.map((v) => (v === 3 ? 1 : 0)), cAt = (i) => S.roadHalf + (on[i] ? 0.2 + SW(on[i]) - 0.08 : 0.7); // 보행로 바깥 가장자리, 보행로가 없으면 길 가장자리 0.7 m
    if (union && union.length) for (let i = 0; i <= n; i++) if (fen[i]) { const [sx, sz] = side(i), c = cAt(i); if (RP.inside(union, path.x[i] + sx * sg * c, path.z[i] + sz * sg * c)) fen[i] = 0; }
    for (let i = 0; i <= n; i++) if (fen[i] && i % every === 0) posts.push([i, sg, cAt(i)]);
    for (let i = 0; i < n; i++) if (fen[i] && fen[i + 1]) for (const h of [0.55, 1.0]) { // 가로대 두 줄 (얇은 띠 두 장)
      const base = R1.length / 3;
      for (const j of [i, i + 1]) { const c = cAt(j), [sx, sz] = side(j), y = path.y[j] + 0.12 + (on[j] ? SC(on[j]) : 0) + h; for (const dy of [0, 0.09]) R1.push(path.x[j] + sx * sg * c, y + dy, path.z[j] + sz * sg * c); }
      ri.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  // 돌 옹벽: 현장 사진에서 본 구간에만 (무무 님 2026-12-02: 「실제 현장 사진와 비교하여 있는 구간에만」) — rwall: [[시작, 끝, 'L'|'R', 높이 m]]
  for (const [d0, d1, key, hgt] of rwall || []) {
    const sg = key === 'R' ? -1 : 1, on = mask[key], i0 = Math.round(d0 / path.step), i1 = Math.min(n, Math.round(d1 / path.step));
    const extras_g = smoothEnds && gapAt, cutD = (j) => { for (let q = 0; q < 6; q++) if (gapAt(j - q, key) || gapAt(j + q, key)) return Math.max(0, q - 1); return 99; }; /* 갈림길 입구에서 끊기는 옹벽은 5 m 에 걸쳐 낮아지며 땅으로 들어감(뚝 끊겨 보였음) */
    for (let i = i0; i < i1; i++) {
      if (gapAt && (gapAt(i, key) || gapAt(i + 1, key))) continue; /* 갈림길 입구에는 옹벽 없음 */
      const base = W.length / 3;
      for (const j of [i, i + 1]) { const a = S.roadHalf + (on[j] ? 0.2 + SW(on[j]) + 0.2 : 0.6), ramp = Math.min(1, (j - i0) * path.step / 6, (i1 - j) * path.step / 6, extras_g ? cutD(j) * path.step / 5 + 0.12 : 1), h = Math.max(0.05, hgt * ramp), [sx, sz] = side(j), y = path.y[j] + 0.12;
        W.push(path.x[j] + sx * sg * a, y - 0.2, path.z[j] + sz * sg * a, path.x[j] + sx * sg * (a + 0.2), y + h, path.z[j] + sz * sg * (a + 0.2), path.x[j] + sx * sg * (a + 3.4), (smoothEnds ? (q => ramp < 1 ? Math.min(q, y + h + 3.2 * ramp) : q) : (q) => q)(Math.max(y - 0.3, groundAt(path.x[j] + sx * sg * (a + 3.4), path.z[j] + sz * sg * (a + 3.4)).y + 0.25)), path.z[j] + sz * sg * (a + 3.4)); /* 벽 위 흙은 3.4 m 뒤의 실제 땅 높이에 붙임(전엔 늘 벽 + 0.5 m 라 비탈과 어긋나 떠 보였음) */ wuv.push((j * path.step) / 2.2, 0, (j * path.step) / 2.2, h / 2.2, (j * path.step) / 2.2, h / 2.2 + 0.05); }
      wi.push(base, base + 3, base + 1, base + 1, base + 3, base + 4); bank.push(base + 1, base + 4, base + 2, base + 2, base + 4, base + 5); // 벽면 + 벽 위 흙 비탈
      if (smoothEnds) { const nb = W.length / 3; for (const f of [2, 5]) { const q = (base + f) * 3; W.push(W[q], W[q + 1] - 0.9, W[q + 2]); wuv.push(0, 0); } bank.push(base + 2, base + 5, nb, nb, base + 5, nb + 1); } /* 뒤쪽 끝은 땅속까지 내려 닫음(25~38 cm 떠 있었음) */
      /* 옆면(마구리) 막기 — 2026-12-07 무무 님: 「아직도 옹벽 측면에 막아지지 않아 구멍나 보이는 곳」. 벽은 앞면과 위 흙 비탈 두 장뿐이라, 갈림길 입구에서 끊기는 자리(위 gapAt)와 구간 양 끝에서는
         옆이 뚫려 흙 비탈 밑이 들여다보였음. 끊기는 쪽 단면(앞 아래·벽 머리·뒤 흙)을 세모로 막고 그 아래도 1.2 m 더 내려 덮음 */
      const cut = (k) => k < i0 || k >= i1 || (gapAt && (gapAt(k, key) || gapAt(k + 1, key)));
      for (const [open, o] of [[cut(i - 1), 0], [cut(i + 1), 3]]) { if (!open) continue; const f = base + o, nb = W.length / 3, P = (k, c) => W[(f + k) * 3 + c], y0 = P(0, 1), yb = Math.min(y0 - 1.2, P(2, 1) - 1.5);
        /* 돌 무늬가 늘어지지 않게 옆면은 제 꼭짓점을 따로 씀(무늬 좌표 = 벽에서 뒤로 간 거리, 높이) */
        W.push(P(0, 0), y0, P(0, 2), P(1, 0), P(1, 1), P(1, 2), P(2, 0), P(2, 1), P(2, 2), P(0, 0), y0 - 1.2, P(0, 2), P(2, 0), yb, P(2, 2));
        wuv.push(0, 0, 0.09, (P(1, 1) - y0) / 2.2, 1.55, (P(2, 1) - y0) / 2.2, 0, -1.2 / 2.2, 1.55, (yb - y0) / 2.2);
        wi.push(nb, nb + 1, nb + 2, nb + 3, nb, nb + 2, nb + 3, nb + 2, nb + 4); }
    }
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.9, side: THREE.DoubleSide });
  mk(R1, ri, wood);
  { const wm = mk(W, wi, new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 1, side: THREE.DoubleSide }), wuv); if (wm) wm.name = 'rwall'; } /* 이름: 떠 있음 점검이 옹벽(윗면이 높은 게 정상)을 이름으로 가려냄 */
  if (bank.length) { const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); g2.setIndex(bank); g2.computeVertexNormals(); const bm = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: smoothEnds ? 0x8c8162 : 0x6b5a45, roughness: 1, side: THREE.DoubleSide })); bm.name = 'rwallBank'; bm.receiveShadow = true; group.add(bm); }
  if (posts.length) {
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 2.75, 0.12).translate(0, -0.225, 0), wood, posts.length) /* 위 1.15 m + 땅속 1.6 m: 비탈 쪽에서 기둥 밑이 뜨지 않게 */, m = new THREE.Matrix4();
    posts.forEach(([i, sg, c], k) => { const [sx, sz] = side(i), st = mask[sg > 0 ? 'L' : 'R'][i]; m.makeTranslation(path.x[i] + sx * sg * c, path.y[i] + 0.12 + (st ? SC(st) : 0), path.z[i] + sz * sg * c); pm.setMatrixAt(k, m); });
    pm.castShadow = true; group.add(pm);
  }
}

/** 코스별 덧붙이(현장 사진에서 본 것): 시가지 생울타리, 버스정류장(extras.bus: [거리 m, 'L'|'R']), 공원길 굽은 곳 중앙 주황 시선유도봉, 성곽 돌담(extras.wall: [[시작, 끝, 길에서 m]]) */
function cityExtras(group, path, mask, side, mk, extras) {
  const n = path.n, S = STREET, M = new THREE.Matrix4();
  // 생울타리: 회색 보도(1) 바깥 가장자리. 둥근 덤불을 겹쳐 이음 — 속이 빈 판 세 장이라 끝이 뚫리고 아래가 떠 보였음(2026-12-25 무무 님 사진 「경계수풀 옆에 뚫린 거」)
  const HB = []; for (const [key, sg] of [['L', 1], ['R', -1]]) for (let i = 0; i < n; i++) {
    if (mask[key][i] !== 1 || mask[key][i + 1] !== 1) continue;
    const c = S.roadHalf + 0.2 + SW(1) + 0.32, [sx, sz] = side(i), [ux, uz] = side(i + 1), K = Math.max(1, Math.round(path.step / 0.4));
    for (let q = 0; q < K; q++) { const t = q / K, x0 = path.x[i] + sx * sg * c, z0 = path.z[i] + sz * sg * c, x1 = path.x[i + 1] + ux * sg * c, z1 = path.z[i + 1] + uz * sg * c; HB.push([x0 + (x1 - x0) * t, path.y[i] + (path.y[i + 1] - path.y[i]) * t + 0.12 + SC(1), z0 + (z1 - z0) * t]); } }
  if (HB.length) { const hm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), HB.length), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c4 = new THREE.Color(), h1 = (k) => { const v = Math.sin(k * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
    HB.forEach(([x, y, z], k) => { const a = h1(k), b = h1(k + 5000), c = h1(k + 9000); q4.setFromAxisAngle(up, a * 6.28); M.compose(new THREE.Vector3(x + (a - 0.5) * 0.06, y + 0.08, z + (b - 0.5) * 0.06), q4, new THREE.Vector3(0.95 + b * 0.12, 1.25 + c * 0.14, 0.95 + a * 0.12)); hm.setMatrixAt(k, M); hm.setColorAt(k, c4.setHex(0x3f5a2f).offsetHSL((b - 0.5) * 0.03, 0, (c - 0.5) * 0.07)); });
    hm.castShadow = hm.receiveShadow = true; hm.name = 'hedge'; hm.frustumCulled = false; group.add(hm); }
  // 버스정류장: 지붕·뒷판·기둥·의자
  for (const [d, key] of extras.bus || []) {
    const i = Math.min(n, Math.round(d / path.step)), sg = key === 'L' ? 1 : -1, [sx, sz] = side(i), st = mask[key][i] || 1, off = S.roadHalf + 0.2 + SW(st) * 0.55;
    const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x3b4148, metalness: 0.5, roughness: 0.5 }), glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c2, transparent: true, opacity: 0.35 });
    const box = (w, h, dd, x, y, z, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat); b.position.set(x, y, z); b.castShadow = true; g.add(b); };
    box(4.2, 0.1, 1.6, 0, 2.5, 0, steel); box(4.0, 2.2, 0.05, 0, 1.3, -0.7, glass); box(0.08, 2.5, 0.08, -2, 1.25, -0.7, steel); box(0.08, 2.5, 0.08, 2, 1.25, -0.7, steel); box(2.6, 0.08, 0.45, 0, 0.45, -0.45, steel);
    g.position.set(path.x[i] + sx * sg * off, path.y[i] + 0.12 + SC(st), path.z[i] + sz * sg * off);
    g.rotation.y = Math.atan2(sx * sg, sz * sg); // 뒷판(-z)이 바깥, 앞이 차도 쪽
    group.add(g);
  }
  // 공원길 굽은 곳: 중앙선 위 주황 시선유도봉 5 m 간격 (앞뒤 10 m 방향이 25° 넘게 꺾이는 곳)
  const pts = [], w = Math.round(10 / path.step), gap = Math.max(1, Math.round(5 / path.step));
  for (let i = w; i <= n - w; i += gap) {
    if (!mask.park || !mask.park[i]) continue;
    const a0 = Math.atan2(path.z[i] - path.z[i - w], path.x[i] - path.x[i - w]), a1 = Math.atan2(path.z[i + w] - path.z[i], path.x[i + w] - path.x[i]);
    let da = Math.abs(a1 - a0); if (da > Math.PI) da = Math.PI * 2 - da;
    if (da > THREE.MathUtils.degToRad(25)) pts.push(i);
  }
  if (pts.length) {
    const geo = new THREE.CylinderGeometry(0.06, 0.09, 0.75, 8).translate(0, 0.375, 0), pm = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.6 }), pts.length);
    pts.forEach((i, k) => { M.makeTranslation(path.x[i], path.y[i] + 0.12, path.z[i]); pm.setMatrixAt(k, M); }); group.add(pm);
  }
  // 표지판: [거리 m(음수면 끝에서), 'L'|'R'|'W'(보행로 쪽), 글, 'brown'(관광·시설 이름)|'green'(방향)|'map'(코스 안내도), 작은 글]. {left} = 정상까지 남은 거리
  const total = (path.fwd || n * path.step);
  /* 교통 표지(현장 사진에서 본 것만): roadSigns: [[거리 m, 'L'|'R', 제한속도 숫자, 위에 주의 세모 붙임?]] — 기둥 + 빨간 테 둥근 판. 올라가는 쪽에서 읽힘 */
  for (const [d0, key, num, warn] of extras.roadSigns || []) {
    const i = Math.min(n - 1, Math.max(1, Math.round(d0 / path.step))), sg = key === 'R' ? -1 : 1, [sx, sz] = side(i), off = S.roadHalf + 0.9, x = path.x[i] + sx * sg * off, z = path.z[i] + sz * sg * off, y = path.y[i] + 0.12;
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d');
    if (warn) { c.fillStyle = '#f2b400'; c.strokeStyle = '#c8102e'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(64, 10); c.lineTo(118, 108); c.lineTo(10, 108); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#111'; c.font = 'bold 60px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', 64, 72); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 190, 58, 0, 7); c.fill(); c.strokeStyle = '#c8102e'; c.lineWidth = 13; c.beginPath(); c.arc(64, 190, 51, 0, 7); c.stroke(); c.fillStyle = '#12327a'; c.font = 'bold 58px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(num), 64, 194);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8).translate(0, 1.45, 0), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.6 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), new THREE.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: 0.5, roughness: 0.6 })); face.position.set(0, 2.3, 0.04);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), new THREE.MeshStandardMaterial({ map: tx, color: 0x777b80, alphaTest: 0.5, roughness: 0.7 })); back.position.set(0, 2.3, 0.035); back.rotation.y = Math.PI; /* 뒷면은 회색 판 */
    g.add(pole, face, back); g.position.set(x, y, z); const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); g.rotation.y = Math.atan2(path.x[i0] - path.x[i1], path.z[i0] - path.z[i1]); /* 판이 내려오는 쪽(올라가는 사람 정면)을 봄 */
    group.add(g);
  }
  /* 과속방지턱(현장 사진에서 본 자리만): bumps: [거리 m] — 노랑·흰 빗금 띠 3.6 m */
  for (const d0 of extras.bumps || []) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#e9b81c'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#f2f2ee'; for (let k = -2; k < 8; k++) { c.beginPath(); c.moveTo(k * 64, 128); c.lineTo(k * 64 + 32, 128); c.lineTo(k * 64 + 96, 0); c.lineTo(k * 64 + 64, 0); c.fill(); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const pp = [], uu = [], ii = [], i0 = Math.max(1, Math.round(d0 / path.step));
    const at = (d) => { const f = d / path.step, a = Math.min(n - 1, Math.floor(f)), t = f - a, [sx, sz] = side(a); return [path.x[a] + (path.x[a + 1] - path.x[a]) * t, path.y[a] + (path.y[a + 1] - path.y[a]) * t, path.z[a] + (path.z[a + 1] - path.z[a]) * t, sx, sz]; };
    [0, 0.9, 1.8, 2.7, 3.6].forEach((o, k) => { const [x, y, z, sx, sz] = at(i0 * path.step + o - 1.8), h = 0.135 + Math.sin((k / 4) * Math.PI) * 0.07; pp.push(x + sx * S.roadHalf, y + h, z + sz * S.roadHalf, x - sx * S.roadHalf, y + h, z - sz * S.roadHalf); uu.push(0, k / 4, 1, k / 4); if (k < 4) ii.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); g.setIndex(ii); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
  }
  for (const [d0, key, text, kind, sub] of extras.signs || []) {
    const d = d0 < 0 ? total + d0 : d0, i = Math.min(n - 1, Math.max(1, Math.round(d / path.step))), sg = key === 'R' ? -1 : key === 'L' ? 1 : mask.L[i] === 3 ? 1 : -1, [sx, sz] = side(i);
    const st = mask[sg > 0 ? 'L' : 'R'][i], off = S.roadHalf + 0.2 + (st ? SW(st) + 0.5 : 1.6), isMap = kind === 'map', BW = isMap ? 3.6 : 4.2, BH = isMap ? 2.5 : sub ? 1.85 : 1.3; /* 달리면서 읽히는 크기 */
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * BH / BW); const c = cv.getContext('2d'), CH = cv.height;
    const leftKm = Math.max(0, total - d), leftTxt = leftKm >= 1000 ? (leftKm / 1000).toFixed(1) + ' km' : Math.round(leftKm / 10) * 10 + ' m';
    c.fillStyle = isMap ? '#f4f1e6' : kind === 'green' ? '#0b6b3f' : '#6b4423'; c.fillRect(0, 0, 512, CH); c.strokeStyle = isMap ? '#5a4632' : '#fff'; c.lineWidth = 8; c.strokeRect(8, 8, 496, CH - 16);
    c.fillStyle = isMap ? '#2b2118' : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (isMap) { // 코스 선을 위에서 본 그림 + 출발·정상·현재 위치
      c.font = 'bold 34px sans-serif'; c.fillText(text, 256, 44, 470);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k <= n; k += 4) { x0 = Math.min(x0, path.x[k]); x1 = Math.max(x1, path.x[k]); z0 = Math.min(z0, path.z[k]); z1 = Math.max(z1, path.z[k]); }
      const sc = Math.min(430 / (x1 - x0), (CH - 130) / (z1 - z0)), px = (x) => 256 + (x - (x0 + x1) / 2) * sc, pz = (z) => 80 + (CH - 110) / 2 + (z - (z0 + z1) / 2) * sc;
      c.strokeStyle = '#c0392b'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); const nEnd = Math.round(total / path.step);
      for (let k = 0; k <= nEnd; k += 4) (k ? c.lineTo : c.moveTo).call(c, px(path.x[k]), pz(path.z[k])); c.stroke();
      const dot = (k, col, lab) => { c.fillStyle = col; c.beginPath(); c.arc(px(path.x[k]), pz(path.z[k]), 11, 0, 6.283); c.fill(); c.fillStyle = '#2b2118'; c.font = 'bold 24px sans-serif'; c.fillText(lab, px(path.x[k]), pz(path.z[k]) - 24); };
      dot(0, '#1f6fd0', '출발 국립극장'); dot(nEnd, '#1e8e3e', '정상'); c.font = '22px sans-serif'; c.fillStyle = '#2b2118'; c.fillText('거리 ' + (total / 1000).toFixed(1) + ' km · 지도 © OpenStreetMap 기여자', 256, CH - 26, 470);
    } else if (sub) { c.font = 'bold 74px sans-serif'; c.fillText(text.replace('{left}', leftTxt), 256, CH * 0.36, 470); c.font = 'bold 46px sans-serif'; c.fillText(sub, 256, CH * 0.76, 470); }
    else { c.font = 'bold 96px sans-serif'; c.fillText(text.replace('{left}', leftTxt), 256, CH / 2 + 4, 470); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.5, roughness: 0.5 }), bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const top = isMap ? 2.9 : 4.2;
    for (const r of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), bm); b.position.set(0, top - BH / 2, r ? -0.03 : 0.03); b.rotation.y = r; g.add(b); } // 앞뒤 두 장 (돌아올 때도 글이 뒤집히지 않게)
    for (const px of [-BW / 2 + 0.15, BW / 2 - 0.15]) { const po = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, top, 8), steel); po.position.set(px, top / 2, 0); po.castShadow = true; g.add(po); }
    const fx = path.x[i + 1] - path.x[i - 1], fz = path.z[i + 1] - path.z[i - 1];
    g.position.set(path.x[i] + sx * sg * off, path.y[i] + 0.12 + (st ? SC(st) : 0), path.z[i] + sz * sg * off); g.rotation.y = Math.atan2(-fx, -fz); // 판 앞면이 다가오는 라이더 쪽
    group.add(g);
  }
  // 넓은 포장 광장(버스 정류장 등): [시작, 끝, 'L'|'R', 폭 m, 버스 수] — 현장 사진 남산 2.0 km
  for (const [d0, d1, key, wd, nb] of extras.lot || []) {
    const A = [], ai = [], auv = [], sg = key === 'R' ? -1 : 1;
    if (extras.union) { /* 둥근 모서리 + 바깥 경계석(가장자리가 칼로 자른 듯했음 — 2026-12-24 밤) */ const ia = Math.round(d0 / path.step), ib = Math.min(n, Math.round(d1 / path.step)), only = (i) => i >= ia && i <= ib; let B = RP.courseStrip(path, S.roadHalf, () => wd, [sg], () => 0, only); B = RP.union(RP.grow(RP.grow(B, -3.5), 3.5), RP.courseStrip(path, S.roadHalf, () => 1.2, [sg], () => -0.1, only)); B = RP.fillHoles(RP.grow(RP.grow(B, 1.5), -1.5), 50);
      const yf = (x, z) => RP.courseY(path, x, z) + 0.1, M1 = RP.mesh(B, yf), o = new THREE.Mesh(RP.geo(M1.P, M1.I, M1.U), new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.88, side: THREE.DoubleSide })); o.receiveShadow = true; o.name = 'lotFloor'; group.add(o);
      let K = RP.diff(RP.grow(B, 0.18), B); K = RP.diff(K, RP.courseStrip(path, S.roadHalf, () => 0.3)); if (extras.union.length) K = RP.diff(K, extras.union); const M2 = RP.mesh(K, (x, z) => yf(x, z) + 0.13, { wall: 1.4 }), cm = new THREE.MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.85, side: THREE.DoubleSide }); for (const [P, I] of [[M2.P, M2.I], [M2.W, M2.WI]]) { const c = new THREE.Mesh(RP.geo(P, I), cm); c.receiveShadow = true; c.name = 'lotCurb'; group.add(c); } }
    else for (let i = Math.round(d0 / path.step); i < Math.min(n, Math.round(d1 / path.step)); i++) { const base = A.length / 3;
      for (const j of [i, i + 1]) { const [sx, sz] = side(j), y = path.y[j] + 0.1; A.push(path.x[j] + sx * sg * (S.roadHalf - 0.1), y, path.z[j] + sz * sg * (S.roadHalf - 0.1), path.x[j] + sx * sg * (S.roadHalf + wd), y, path.z[j] + sz * sg * (S.roadHalf + wd)); auv.push(0, (j * path.step) / 8, wd / 8, (j * path.step) / 8); }
      ai.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); }
    mk(A, ai, new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.88, side: THREE.DoubleSide }), auv); /* 길과 같은 아스팔트 사진(단색 회색 판이었음 — 무무 님 2026-12-03) */
    { /* 버스 주차 칸 흰 줄: 길과 나란한 긴 칸(약 13 m)을 나누는 가로줄 + 바깥 테두리 */
      const L = [], lix = [], band = (ia, ib, o0, o1) => { for (let i = ia; i < ib; i++) { const base = L.length / 3; for (const j of [i, i + 1]) { const [sx, sz] = side(j), y = path.y[j] + 0.115; L.push(path.x[j] + sx * sg * o0, y, path.z[j] + sz * sg * o0, path.x[j] + sx * sg * o1, y, path.z[j] + sz * sg * o1); } lix.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); } };
      const a0 = Math.round(d0 / path.step), a1 = Math.min(n, Math.round(d1 / path.step)), per = Math.max(2, Math.round(13 / path.step));
      const rd2 = extras.union ? 2 : 0; band(a0 + rd2, a1 - rd2, S.roadHalf + wd - 0.35, S.roadHalf + wd - 0.2); for (let i = a0 + rd2; i <= a1 - rd2; i += per) { /* 칸 나누는 가로줄: 폭 0.15 m */
        const j = Math.min(n - 1, i), [sx, sz] = side(j), tx = path.x[j + 1] - path.x[j], tz = path.z[j + 1] - path.z[j], tl = Math.hypot(tx, tz) || 1, ux = (tx / tl) * 0.15, uz = (tz / tl) * 0.15, y = path.y[j] + 0.115, base = L.length / 3;
        for (const [o, k] of [[S.roadHalf + 1.2, 0], [S.roadHalf + wd - 0.35, 0], [S.roadHalf + 1.2, 1], [S.roadHalf + wd - 0.35, 1]]) L.push(path.x[j] + sx * sg * o + ux * k, y, path.z[j] + sz * sg * o + uz * k);
        lix.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); }
      mk(L, lix, new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    }
    for (let b = 0; b < (nb || 0); b++) { /* 서 있는 버스(현장 사진: 초록 순환버스·노란 버스가 길과 나란히 섬). 상자 하나라 컨테이너처럼 보였음(무무 님 2026-12-02) → 차체·창·앞유리·바퀴·범퍼를 나눠 만듦. 상표·노선 번호 없음 */
      const i = Math.round((d0 + (d1 - d0) * (b + 0.7) / (nb + 0.4)) / path.step), [sx, sz] = side(i), off = S.roadHalf + wd * (b % 2 ? 0.72 : 0.38), g = new THREE.Group();
      const col = [0x3f9b4c, 0xe2b21c, 0x3f9b4c][b % 3], M = (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
      const paint = M(col), white = M(0xf2f2ee), dark = M(0x18212a, 0.2), black = M(0x15171a, 0.9);
      bx(2.5, 1.25, 10.8, paint, 0, 1.05, 0); bx(2.5, 1.2, 10.8, white, 0, 2.28, 0); bx(2.42, 0.22, 10.5, white, 0, 2.98, 0); /* 아래 차체 · 창 높이 차체 · 지붕 */
      for (const sxx of [-1, 1]) { bx(0.06, 0.82, 8.6, dark, sxx * 1.25, 2.3, -0.3); for (let k = 0; k < 6; k++) bx(0.08, 0.86, 0.1, white, sxx * 1.26, 2.3, -4.2 + k * 1.56); } /* 옆 창 띠 + 창살 */
      bx(2.2, 1.25, 0.06, dark, 0, 2.2, 5.41); bx(2.2, 0.8, 0.06, dark, 0, 2.35, -5.41); bx(2.5, 0.28, 0.2, black, 0, 0.52, 5.4); bx(2.5, 0.28, 0.2, black, 0, 0.52, -5.4); /* 앞유리 · 뒷유리 · 범퍼 */
      bx(0.5, 0.16, 0.05, M(0xfff3c4, 0.3), -0.8, 0.9, 5.42); bx(0.5, 0.16, 0.05, M(0xfff3c4, 0.3), 0.8, 0.9, 5.42); bx(0.9, 1.9, 0.07, dark, 0, 1.45, 0).position.set(-1.25, 1.45, 3.9); /* 전조등 · 앞문 */
      const wheel = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateZ(Math.PI / 2); for (const [wx, wz] of [[-1.12, 3.4], [1.12, 3.4], [-1.12, -3.2], [1.12, -3.2]]) { const w = new THREE.Mesh(wheel, black); w.position.set(wx, 0.5, wz); g.add(w); }
      g.position.set(path.x[i] + sx * sg * off, path.y[i] + 0.1, path.z[i] + sz * sg * off); g.rotation.y = Math.atan2(path.x[i + 1] - path.x[i - 1], path.z[i + 1] - path.z[i - 1]) + (b % 2 ? Math.PI : 0); group.add(g);
    }
    if (nb) { /* 나무 지붕 쉼터(현장 사진 2000 m, 내려가는 방향 화면): 갈색 기둥 4개 + 납작한 나무 지붕 + 긴 의자, 주차장 바깥 가장자리 */
      const i = Math.round((d0 + (d1 - d0) * 0.5) / path.step), [sx, sz] = side(i), off = S.roadHalf + wd + 2.2, g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.9 }), roof = new THREE.MeshStandardMaterial({ color: 0x4d3423, roughness: 0.95 });
      const bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); };
      for (const px of [-1.3, 1.3]) for (const pz of [-3.6, 3.6]) bx(0.2, 2.7, 0.2, wood, px, 1.35, pz);
      bx(3.6, 0.14, 8.6, roof, 0, 2.78, 0); for (let k = -4; k <= 4; k++) bx(3.5, 0.12, 0.14, wood, 0, 2.66, k * 0.95); bx(0.5, 0.08, 6.2, wood, -0.9, 0.48, 0); for (const pz of [-2.6, 0, 2.6]) bx(0.44, 0.46, 0.1, wood, -0.9, 0.23, pz);
      g.position.set(path.x[i] + sx * sg * off, path.y[i] + 0.1, path.z[i] + sz * sg * off); g.rotation.y = Math.atan2(path.x[i + 1] - path.x[i - 1], path.z[i + 1] - path.z[i - 1]); group.add(g);
    }
  }
  /* 성곽 돌담(한양도성 남산 구간): 높이 1.9 m·두께 1 m 몸체 + 살짝 내민 덮개돌. 현장 사진 1800 m — 크기가 제각각인 어두운 회갈색 다듬은 돌을 줄 맞춰 쌓음, 길에서 보이는 높이는 차 지붕 남짓.
     전엔 옹벽과 같은 무늬·WH m 라 성곽으로 안 읽혔음(무무 님 2026-12-04) */
  const WH = 1.9;
  const walls = []; for (const w of extras.wall || []) { const [d0, d1, off, key, up0] = w; if (!extras.union?.length) { walls.push(w); continue; } /* 옆 찻길이 지나는 자리는 담을 끊음(1.75 km: 담이 찻길을 가로막고 서 있었음) */
    const sg = key === 'R' ? -1 : 1; let a = null; const i1 = Math.min(n, Math.round(d1 / path.step)); for (let i = Math.round(d0 / path.step); i <= i1 + 1; i++) { let hit = i > i1; if (!hit) { const [sx, sz] = side(i); for (const o of [-0.3, 0.5, 1.3]) for (const t of [-0.8, 0, 0.8]) if (RP.inside(extras.union, path.x[i] + sx * sg * (off + o) - sz * t, path.z[i] + sz * sg * (off + o) + sx * t)) hit = true; } if (!hit && a === null) a = i; if (hit && a !== null) { if (i - 1 - a >= 3) walls.push([a * path.step, (i - 1) * path.step, off, key, up0]); a = null; } } }
  for (const [d0, d1, off, key, up0] of walls) { const j0 = Math.round(d0 / path.step), j1 = Math.min(n, Math.round(d1 / path.step)), wh = (j) => extras.union ? WH * Math.min(1, 0.3 + Math.min(j - j0, j1 - j) * path.step / 7) : WH; /* 양 끝 5 m 는 낮아지며 끝남 */
    const W = [], wi = [], uv = [], CP = [], ci = [];
    for (let i = Math.round(d0 / path.step); i < Math.min(n, Math.round(d1 / path.step)); i++) for (const [o0, o1, h0, h1] of [[off, off, -5, WH], [off, off + 1, WH, WH], [off + 1, off + 1, -5, WH]]) { /* 앞면·윗면·뒷면 — 뒷면이 없어 뒤에서 보면 속이 비어 보였음(무무 님 2026-12-02). 바닥은 5 m 아래까지 내려 비탈에서도 뜨지 않게 */
      const sg = key === 'R' ? -1 : key === 'L' ? 1 : mask.L[i] === 3 ? 1 : -1; // 'W' = 보행로 쪽
      const base = W.length / 3;
      for (const j of [i, i + 1]) { const [sx, sz] = side(j), y = path.y[j] + 0.12 + (up0 || 0); W.push(path.x[j] + sx * sg * o0, y + (h0 === WH ? wh(j) : h0) - (up0 && h0 !== WH ? up0 : 0), path.z[j] + sz * sg * o0, path.x[j] + sx * sg * o1, y + wh(j), path.z[j] + sz * sg * o1); uv.push((j * path.step) / 4.8, h0 / 4.8, (j * path.step) / 4.8, h1 / 4.8 + (o1 - o0) / 4.8); }
      wi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    for (const j of [Math.round(d0 / path.step), Math.min(n, Math.round(d1 / path.step))]) { /* 양 끝 마구리(옆이 열려 있었음 — 무무 님 2026-12-02) */
      const sg = key === 'R' ? -1 : key === 'L' ? 1 : mask.L[Math.min(j, n - 1)] === 3 ? 1 : -1, [sx, sz] = side(j), y = path.y[j] + 0.12 + (up0 || 0), base = W.length / 3;
      for (const [o, hh] of [[off, -5], [off + 1, -5], [off, WH], [off + 1, WH]]) { W.push(path.x[j] + sx * sg * o, y + (hh === WH ? wh(j) : hh) - (hh < 0 ? (up0 || 0) : 0), path.z[j] + sz * sg * o); uv.push((o - off) / 4.8, hh / 4.8); }
      wi.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    { /* 덮개돌: 앞뒤로 0.14 m 내밀고 0.22 m 두께 */
      const a0 = Math.round(d0 / path.step), a1 = Math.min(n, Math.round(d1 / path.step));
      for (let i = a0; i <= a1; i++) { const sg = key === 'R' ? -1 : key === 'L' ? 1 : mask.L[Math.min(i, n - 1)] === 3 ? 1 : -1, [sx, sz] = side(Math.min(i, n)), y = path.y[i] + 0.12 + (up0 || 0);
        for (const [o, hh] of [[off - 0.14, WH], [off - 0.14, WH + 0.22], [off + 1.14, WH + 0.22], [off + 1.14, WH]]) CP.push(path.x[i] + sx * sg * o, y + hh - WH + wh(i), path.z[i] + sz * sg * o);
        if (i < a1) { const q = (i - a0) * 4; for (const m of [0, 1, 2]) ci.push(q + m, q + 4 + m, q + m + 1, q + m + 1, q + 4 + m, q + 5 + m); } if (i === a0 || i === a1) { const q = (i - a0) * 4; ci.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
      mk(CP, ci, new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 1, side: THREE.DoubleSide }));
    }
    mk(W, wi, new THREE.MeshStandardMaterial({ map: fortressTexture(), roughness: 1, side: THREE.DoubleSide }), uv);
  }
}
