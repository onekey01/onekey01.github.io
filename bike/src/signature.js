// 코스의 인상을 정하는 건물을 하나씩 직접 지음 (2026-12-24 무무 님 「눈에 띄는 건물」 — 강릉)
// 원칙: 빛깔·비례·큰 덩어리만 닮게 단순화해서 새로 만든 모양. 상호·간판·로고 없음, 남의 입체 모델·사진 없음, 옥상 시설 없음.
import * as THREE from 'three';
import { wallMaterial, BLDG } from './bldg.js';
import { NIGHT } from './daylight.js';

/** 벽·판을 모아 한 덩어리로 만드는 틀 */
function kit() {
  const P = [], N = [], C = [], W = [], S = [], I = [];
  const face = (a, b, y0, y1, n, c, wv, sty) => { const k = P.length / 3; P.push(a[0], y0, a[1], b[0], y0, b[1], a[0], y1, a[1], b[0], y1, b[1]);
    for (let q = 0; q < 4; q++) { N.push(n[0], n[1], n[2]); C.push(...c); S.push(sty, 1, 1, 1); } W.push(...wv); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); };
  /** 바닥 모양(ring: [[x, z]…])을 y0~y1 로 세움. o.win: 창 무늬(2 숙박, 0 사무), o.fl: 층 높이 */
  const prism = (ring0, y0, y1, c, o = {}) => {
    let ar = 0; const ring = ring0.slice(); for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; ar += a[0] * b[1] - b[0] * a[1]; } if (ar < 0) ring.reverse();
    const top = o.top ? o.top.slice() : ring; if (o.top && ar < 0) top.reverse(); /* 기울어진 벽: 윗모양을 따로 */
    let u = 0; for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length, a = ring[i], b = ring[j], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.02) continue;
      const n = [(b[1] - a[1]) / len, 0, -(b[0] - a[0]) / len], k = P.length / 3, nc = Math.max(1, Math.round(len / (o.bay || 3))) * 3, ky = BLDG.storey / (o.fl || BLDG.storey), w0 = o.win != null ? BLDG.storey : 0, wy = (y1 - y0) * ky + w0;
      face(a, b, y0, y1, n, c, o.win != null ? [u, w0, u + nc, w0, u, wy, u + nc, wy] : [0, 0, 0, 0, 0, 0, 0, 0], o.win != null ? o.win + (o.seed ?? 0.305) : 5); u += nc;
      if (o.top) { const ta = top[i], tb = top[j]; P[k * 3 + 6] = ta[0]; P[k * 3 + 8] = ta[1]; P[k * 3 + 9] = tb[0]; P[k * 3 + 11] = tb[1]; } }
    const tri = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [R, y, ny] of [[top, y1, 1], [ring, y0, -1]]) { if (ny < 0 && !o.under) continue; const k = P.length / 3, m = ny > 0 ? 0.9 : 0.62; for (const [x, z] of R) { P.push(x, y, z); N.push(0, ny, 0); C.push(c[0] * m, c[1] * m, c[2] * m); W.push(0, 0); S.push(5, 1, 1, 1); } for (const [a, b, d] of tri) ny > 0 ? I.push(k + a, k + d, k + b) : I.push(k + a, k + b, k + d); } };
  const mesh = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wuv', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('wsty', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, wallMaterial()); m.castShadow = m.receiveShadow = true; m.name = 'signature'; return m; };
  return { prism, mesh };
}
/** 네 귀가 둥근 네모(u0~u1, v0~v1). r0·r1: 왼쪽·오른쪽 끝의 둥글기, g: 바깥으로 넓힘 */
function round(u0, u1, v0, v1, r0, r1, g = 0) {
  u0 -= g; u1 += g; v0 -= g; v1 += g; const cap = Math.min((v1 - v0) / 2, 99); r0 = Math.min(r0 + g, cap); r1 = Math.min(r1 + g, cap); const out = [];
  for (const [cx, cy, r, a0] of [[u1 - r1, v1 - r1, r1, 0], [u0 + r0, v1 - r0, r0, 1], [u0 + r0, v0 + r0, r0, 2], [u1 - r1, v0 + r1, r1, 3]]) { const n = Math.max(1, Math.ceil(r * 1.57 / 3)); for (let k = 0; k <= n; k++) { const a = (a0 + k / n) * Math.PI / 2; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
}
const box = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const WHITE = [0.93, 0.93, 0.91], GLASS = [0.36, 0.47, 0.52], GREEN = [0.36, 0.52, 0.5], DARK = [0.2, 0.22, 0.24];

const ngon = (r, n, cx = 0, cz = 0, a0 = 0) => Array.from({ length: n }, (_, k) => [cx + r * Math.cos(a0 + k / n * 6.28318), cz + r * Math.sin(a0 + k / n * 6.28318)]);
const KINDS = {
  /** 금빛 유리 고층: 아래가 넓게 벌어지고 위로 곧게 선 판 모양. 빛깔·비례만 닮게 단순화, 로고 없음(2026-12-27 한강) */
  goldtower(K, T, h) { const G = [0.66, 0.47, 0.2], R = (u, v) => T(box(-u, u, -v, v)), S = [[33, 21.5, 0], [30, 18.5, 14], [27.5, 16, 34], [26, 14.5, 62], [25.2, 13.8, 110], [25, 13.5, h]];
    for (let k = 0; k + 1 < S.length; k++) K.prism(R(S[k][0], S[k][1]), S[k][2], S[k + 1][2], G, { top: R(S[k + 1][0], S[k + 1][1]), win: 0, fl: 4, bay: 2.6, seed: 0.42 }); K.prism(R(33.5, 22), -4, 0.4, [0.55, 0.53, 0.5]);
    for (const u of [-1, 1]) for (const v of [-1, 1]) for (let k = 0; k + 1 < S.length; k++) K.prism(T(box(u * S[k][0] - 0.5, u * S[k][0] + 0.5, v * S[k][1] - 0.5, v * S[k][1] + 0.5)), S[k][2], S[k + 1][2], [0.5, 0.36, 0.17], { top: T(box(u * S[k + 1][0] - 0.5, u * S[k + 1][0] + 0.5, v * S[k + 1][1] - 0.5, v * S[k + 1][1] + 0.5)) }); },
  /** 각진 유리 덩어리 건물(물에 뜬 바닥판 위): 바깥으로 기운 푸른 유리벽 두 덩이. 단순화, 이름·글자 없음(2026-12-28 한강 도착점) */
  facetglass(K, T, h, L) { const a = L.a, b = L.b, E = (r, q = 28) => T(Array.from({ length: q }, (_, k) => [a * r * Math.cos(k / q * 6.28318), b * r * Math.sin(k / q * 6.28318)])), R = [1, 0.93, 1.04, 0.9, 1.02, 0.96, 1.05, 0.9, 1], F = (r, sx = 1, cx = 0) => T(R.map((v, k) => [a * (cx + r * v * sx * Math.cos(k / 9 * 6.28318 + 0.3)), b * r * v * Math.sin(k / 9 * 6.28318 + 0.3)])), G = [0.24, 0.42, 0.5], D = [0.17, 0.32, 0.41];
    K.prism(E(1), -1.6, 1.2, [0.42, 0.42, 0.42], { under: true }); K.prism(E(0.985), 1.2, 1.4, [0.5, 0.4, 0.34]);
    /* 유리판을 한 장씩 붙임: 판마다 푸른 빛깔이 조금씩 다르고 사이로 어두운 틀이 보임 */
    const skin = (r0, r1, sx0, sx1, cx, y0, y1, c, top) => { const pts = (r, sx, g = 0) => R.map((v, k) => [a * (cx + r * v * sx * Math.cos(k / 9 * 6.28318 + 0.3)) * 1 + g * Math.cos(k / 9 * 6.28318 + 0.3), b * r * v * Math.sin(k / 9 * 6.28318 + 0.3) + g * Math.sin(k / 9 * 6.28318 + 0.3)]), A = pts(r0, sx0), B = pts(r1, sx1); K.prism(T(A), y0, y1, [0.13, 0.17, 0.2], { top: T(B) }); if (top) K.prism(T(pts(r1, sx1, 0.3)), y1, y1 + 0.5, [0.7, 0.74, 0.76], { under: true });
      const mx = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], rows = Math.round((y1 - y0) / 2.1); for (let e = 0; e < 9; e++) { const f = (e + 1) % 9, len = Math.hypot(A[f][0] - A[e][0], A[f][1] - A[e][1]), cols = Math.max(2, Math.round(len / 2.4)), nx = (A[f][1] - A[e][1]) / len, nz = -(A[f][0] - A[e][0]) / len, sg = nx * (A[e][0] - a * cx) + nz * A[e][1] > 0 ? 1 : -1; for (let q = 0; q < rows; q++) for (let w = 0; w < cols; w++) { const P4 = (v, o) => [w + 0.06, w + 0.94].map((u) => { const g = mx(mx(A[e], B[e], v), mx(A[f], B[f], v), u / cols); return [g[0] + nx * sg * o, g[1] + nz * sg * o]; }), v0 = (q + 0.05) / rows, v1 = (q + 0.95) / rows, lo = [...P4(v0, 0.1), ...P4(v0, -0.05).reverse()], hi = [...P4(v1, 0.1), ...P4(v1, -0.05).reverse()], m = 0.78 + Math.abs(Math.sin(e * 12.9 + q * 78.2 + w * 37.7) * 43758.5) % 1 * 0.5; K.prism(T(lo), y0 + (y1 - y0) * v0, y0 + (y1 - y0) * v1, [c[0] * m, c[1] * m, c[2] * m], { top: T(hi) }); } } };
    skin(0.6, 0.7, 0.62, 0.62, 0.22, 1.4, 1.4 + h * 0.55, G); skin(0.7, 0.66, 0.62, 0.6, 0.22, 1.4 + h * 0.55, 1.4 + h, G, true); skin(0.56, 0.68, 0.6, 0.62, -0.27, 1.4, 1.4 + h * 0.5, D); skin(0.68, 0.6, 0.62, 0.56, -0.27, 1.4 + h * 0.5, 1.4 + h * 0.82, D, true); },
  /** 다리 곁 전망 쉼터: 가는 기둥 위로 갈수록 벌어지는 유리 고깔 + 납작 지붕(이름·글자 없음, 2026-12-27 한강) */
  conecafe(K, T) { const C = (r, n = 28) => T(ngon(r, n)); K.prism(C(4.4), -2, 9.4, [0.66, 0.66, 0.64]); const F = [[4.6, 9.2], [6.2, 12.4], [7.4, 15.6], [8.1, 18.6]]; for (let k = 0; k < 3; k++) { K.prism(C(F[k][0]), F[k][1], F[k + 1][1], [0.4, 0.52, 0.58], { top: C(F[k + 1][0]), under: true, win: 0, fl: 3.2, bay: 1.9 }); K.prism(C(F[k + 1][0] + 0.25), F[k + 1][1] - 0.35, F[k + 1][1] + 0.1, WHITE, { under: true }); } K.prism(C(8.9), 18.6, 19.5, WHITE, { under: true }); for (let q = 0; q < 14; q++) { const a = q / 14 * 6.28318; for (let k = 0; k < 3; k++) K.prism(T(ngon(0.12, 4, (F[k][0] + 0.06) * Math.cos(a), (F[k][0] + 0.06) * Math.sin(a), a)), F[k][1], F[k + 1][1], WHITE, { top: T(ngon(0.12, 4, (F[k + 1][0] + 0.06) * Math.cos(a), (F[k + 1][0] + 0.06) * Math.sin(a), a)) }); } },
  /** 물에 뜬 유리 건물: 떠 있는 바닥판 + 꽃봉오리처럼 부푼 둥근 유리벽 + 흰 살대. h: 높이, a·b: 바닥 반지름 */
  floatglass(K, T, h, L) { const a = L.a, b = L.b, E = (r, q = 28) => T(Array.from({ length: q }, (_, k) => [a * r * Math.cos(k / q * 6.28318), b * r * Math.sin(k / q * 6.28318)])), F = [[0.62, 0], [0.74, 0.22], [0.8, 0.45], [0.76, 0.68], [0.6, 0.88], [0.36, 1]];
    K.prism(E(1), -1.6, 1.2, [0.42, 0.42, 0.42], { under: true }); K.prism(E(0.985), 1.2, 1.4, [0.62, 0.56, 0.47]); for (let k = 0; k + 1 < F.length; k++) K.prism(E(F[k][0]), 1.4 + F[k][1] * h, 1.4 + F[k + 1][1] * h, [0.42, 0.55, 0.62], { top: E(F[k + 1][0]), win: 0, fl: 3.6, bay: 2.2 });
    const N = 30, P = (r, t, w) => T([[a * r * Math.cos(t) - w, b * r * Math.sin(t) - w], [a * r * Math.cos(t) + w, b * r * Math.sin(t) - w], [a * r * Math.cos(t) + w, b * r * Math.sin(t) + w], [a * r * Math.cos(t) - w, b * r * Math.sin(t) + w]]); for (let q = 0; q < N; q++) for (let k = 0; k + 1 < F.length; k++) { const sw = (s) => (q + s * 1.6) / N * 6.28318; for (const m of [1, -1]) K.prism(P(F[k][0] * 1.01, sw(m * F[k][1]), 0.2), 1.4 + F[k][1] * h, 1.4 + F[k + 1][1] * h, WHITE, { top: P(F[k + 1][0] * 1.01, sw(m * F[k + 1][1]), 0.2) }); } },
  /** 산꼭대기 전망탑: 둥근 단 + 낮은 건물 + 흰 기둥 + 여러 층 전망대 + 붉고 흰 격자 철탑(전체 약 236 m). 빛깔·비례만 닮게 단순화(2026-12-25 남산) */
  ntower(K, T) {
    const N = 24, C = (r, n = N) => T(ngon(r, n)), ST = [0.62, 0.6, 0.57], RED = [0.74, 0.2, 0.17], SH = [0.9, 0.9, 0.88], band = (r0, r1, y0, y1, c, o = {}) => K.prism(C(r0), y0, y1, c, { top: C(r1), under: true, ...o });
    K.prism(C(16), -6, 0.9, ST); K.prism(C(16.3), 0.9, 1.15, [0.78, 0.77, 0.74], { under: true }); /* 둥근 단 */
    K.prism(C(11.5), 0.9, 10.4, GLASS, { win: 0, fl: 4.7, bay: 2.4 }); for (const y of [0.9, 5.4, 10]) K.prism(C(12.3), y, y + 0.7, WHITE, { under: true }); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28318, x = 11.9 * Math.cos(a), z = 11.9 * Math.sin(a); K.prism(T(ngon(0.32, 6, x, z)), 0.9, 10.2, WHITE); } K.prism(C(12.9), 10.6, 11.4, WHITE, { under: true }); /* 아래쪽 유리 건물 */
    band(6.2, 5.6, 10.4, 30, SH); band(5.6, 4.9, 30, 70, SH); band(4.9, 4.5, 70, 106, SH); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28318 + 0.2; K.prism(T(ngon(0.42, 4, 6.05 * Math.cos(a), 6.05 * Math.sin(a), a)), 11, 106, [0.8, 0.8, 0.79], { top: T(ngon(0.36, 4, 4.45 * Math.cos(a), 4.45 * Math.sin(a), a)) }); } /* 기둥과 세로 골 */
    band(4.5, 9.2, 106, 111.5, [0.84, 0.84, 0.83]); /* 받침 갓 */
    let y = 111.5; for (const [r, h, w] of [[9.6, 3.4, 10.5], [11.4, 3.6, 12.4], [12.3, 3.8, 13.2], [11.7, 3.6, 12.6], [9.8, 3.2, 10.6]]) { K.prism(C(w), y, y + 0.7, WHITE, { under: true }); K.prism(C(r), y + 0.7, y + h, GLASS, { win: 0, fl: h - 0.7, bay: 1.7 }); for (let k = 0; k < 24; k++) { const a = k / 24 * 6.28318; K.prism(T(ngon(0.14, 4, (r + 0.1) * Math.cos(a), (r + 0.1) * Math.sin(a), a)), y + 0.7, y + h, WHITE); } y += h; } /* 층마다 다른 넓이의 전망대 + 창틀 */
    K.prism(C(10.6), y, y + 0.8, WHITE, { under: true }); band(8.4, 5.2, y + 0.8, y + 4.5, SH); band(3.6, 3.3, y + 4.5, y + 11, SH); K.prism(C(4.6), y + 10.6, y + 11.3, WHITE, { under: true }); y += 11.3;
    /* 격자 철탑: 모서리 기둥 네 개 + 가로대 + 엇갈린 살. 칸마다 붉은색·흰색 */
    const top = 230, seg = 15, wd = (q) => 2.7 * (1 - q) + 0.45 * q, bar = (a, b, y0, y1, r, c) => K.prism(T(ngon(r, 4, a[0], a[1], 0.785)), y0, y1, c, { top: T(ngon(r, 4, b[0], b[1], 0.785)) });
    for (let k = 0; k < seg; k++) { const y0 = y + (top - y) * k / seg, y1 = y + (top - y) * (k + 1) / seg, w0 = wd(k / seg), w1 = wd((k + 1) / seg), c = Math.floor(k / 2) % 2 ? WHITE : RED, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4]; bar([A[0] * w0, A[1] * w0], [A[0] * w1, A[1] * w1], y0, y1, 0.27, c); bar([A[0] * w0, A[1] * w0], [B[0] * w1, B[1] * w1], y0, y1, 0.13, c); bar([B[0] * w0, B[1] * w0], [A[0] * w1, A[1] * w1], y0, y1, 0.13, c); }
      if (k % 4 === 0) K.prism(T(box(-w0 - 0.5, w0 + 0.5, -w0 - 0.5, w0 + 0.5)), y0, y0 + 0.35, c, { under: true }); }
    K.prism(C(0.3, 6), top, 236.7, RED);
  },
  /** 여덟모 정자: 돌 단 + 붉은 기둥 + 난간 + 초록 띠 + 여덟모 기와지붕 + 꼭지 */
  palgak(K, T) {
    const O = (r) => T(ngon(r, 8, 0, 0, 0.3927)), RED = [0.55, 0.2, 0.15], TILE = [0.27, 0.29, 0.31], DAN = [0.2, 0.42, 0.35], ST = [0.66, 0.64, 0.6], at = (r, k) => { const a = 0.3927 + k * 0.7854; return [r * Math.cos(a), r * Math.sin(a)]; };
    K.prism(O(8.6), -4, 0.5, ST); K.prism(O(7.6), 0.5, 1.1, ST); for (let k = 0; k < 8; k++) { const [x, z] = at(6.4, k), [x2, z2] = at(6.4, k + 1), [x3, z3] = at(3.2, k); K.prism(T(ngon(0.32, 8, x, z)), 1.1, 6.2, RED); K.prism(T(ngon(0.26, 8, x3, z3)), 1.1, 7, RED);
      const dx = x2 - x, dz = z2 - z, l = Math.hypot(dx, dz), nx = -dz / l * 0.12, nz = dx / l * 0.12, rail = (y0, y1, c, m = 1) => K.prism(T([[x + nx * m, z + nz * m], [x2 + nx * m, z2 + nz * m], [x2 - nx * m, z2 - nz * m], [x - nx * m, z - nz * m]]), y0, y1, c, { under: true }); if (k % 2) { rail(1.5, 1.62, RED); rail(1.95, 2.1, RED); } rail(5.3, 5.62, DAN, 1.2); rail(5.75, 6.25, [0.5, 0.24, 0.17], 1.6); }
    K.prism(O(8.3), 6.15, 6.5, [0.42, 0.25, 0.19], { under: true }); K.prism(O(9.1), 6.5, 6.75, TILE, { top: O(9.1), under: true }); K.prism(O(9.1), 6.75, 8.2, TILE, { top: O(5.4) }); K.prism(O(5.4), 8.2, 10.6, TILE, { top: O(0.7) }); /* 처마는 완만하고 위로 갈수록 가파름 */
    for (let k = 0; k < 8; k++) { const a = at(9.2, k), b = at(5.4, k), c = at(0.6, k), rib = (p, q, y0, y1) => K.prism(T(ngon(0.2, 4, p[0], p[1])), y0, y0 + 0.3, [0.36, 0.38, 0.4], { top: T(ngon(0.2, 4, p[0], p[1])) }) || K.prism(T(ngon(0.17, 4, p[0], p[1])), y0, y1, [0.36, 0.38, 0.4], { top: T(ngon(0.17, 4, q[0], q[1])) }); rib(a, b, 6.8, 8.35); rib(b, c, 8.25, 10.75); }
    K.prism(O(0.8), 10.6, 11.2, ST); K.prism(T(ngon(0.5, 8)), 11.2, 12.4, ST, { top: T(ngon(0.1, 8)) });
  },
  /** 큰 공연장: 넓은 계단 위에 흰 기둥이 줄지어 선 앞면, 안쪽 유리벽, 두껍고 넓은 처마, 뒤에 높은 무대 탑. u: 앞면 방향, v>0: 앞마당 쪽 */
  theater(K, T, h) {
    const CR = [0.9, 0.88, 0.83], CR2 = [0.8, 0.78, 0.73], W = 36, B = -62;
    for (let k = 0; k < 6; k++) K.prism(T(box(-W - 2, W + 2, B, 7.6 - k * 0.8)), -5, -0.3 + k * 0.3, [0.72, 0.7, 0.66]); /* 넓은 계단 */
    K.prism(T(box(-W + 4, W - 4, -10, -3.4)), 1.2, h - 1.6, GLASS, { win: 0, fl: 5.4, bay: 3.4 }); K.prism(T(box(-W + 1, W - 1, B, -8)), -5, h - 1.6, CR);
    for (const v of [-3.3]) for (const q of [0.3, 0.62]) K.prism(T(box(-W + 4, W - 4, v, v + 0.4)), h * q, h * q + 0.5, CR2); for (let u = -W + 4; u <= W - 4; u += 3.4) K.prism(T(box(u - 0.12, u + 0.12, -3.4, -3)), 1.2, h - 1.6, CR2); /* 유리벽 틀 */
    for (let k = 0; k <= 12; k++) { const u = -W + 0.6 + (2 * W - 1.2) * k / 12; K.prism(T(box(u - 0.55, u + 0.55, 2, 3.4)), 1.2, h - 1.4, CR, { top: T(box(u - 0.95, u + 0.95, 1.2, 4.2)) }); } /* 앞 기둥 줄(위로 갈수록 넓어짐) */
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const v = -6 - k * 7.4; K.prism(T(box(s * (W + 1.4) - 0.6, s * (W + 1.4) + 0.6, v - 0.55, v + 0.55)), -5, h - 1.4, CR); if (k < 7) for (const y of [3.2, 9, 14.6]) K.prism(T(box(s * (W - 0.9) - 0.12, s * (W - 0.9) + 0.12, v - 5.6, v - 1.8)), y, y + 2.6, DARK); } /* 옆 기둥과 창 */
    K.prism(T(box(-W - 3, W + 3, B - 2, 6)), h - 1.4, h + 1.3, CR, { under: true }); K.prism(T(box(-W - 3.6, W + 3.6, B - 2.6, 6.6)), h + 1.3, h + 1.9, CR2, { under: true }); /* 두꺼운 처마 */
    K.prism(T(box(-20, 20, B + 8, -30)), h, h + 11, CR2); K.prism(T(box(-20.8, 20.8, B + 7.2, -29.2)), h + 11, h + 11.8, CR, { under: true }); /* 무대 탑 */
    for (let k = 0; k < 5; k++) K.prism(T(box(-7.4 + k * 3, -5 + k * 3, -3.2, -2.9)), 1.2, 4.2, DARK); K.prism(T(box(-9, 9, -3, 1)), 4.6, 5.1, CR, { under: true }); /* 드나드는 문과 처마 */
  },
  /** 호숫가 쌍둥이 탑 호텔: 흰 두 동(바깥 끝이 둥긂) + 맨 위를 잇는 다리 + 유리 기단. u: 두 동을 잇는 방향, v>0: 호수 쪽 */
  twin(K, T, h) {
    const pod = 13, top = h * 0.83, fl = (top - pod) / 15;
    K.prism(T(round(-68, 68, -13, 13, 11, 11)), -3, pod - 0.6, GREEN); for (const y of [0.4, 4.4, 8.4, pod - 0.6]) K.prism(T(round(-68, 68, -13, 13, 11, 11, 1.1)), y, y + 0.6, WHITE, { under: true });
    for (let u = -56; u <= 56; u += 4) for (const s of [-1, 1]) K.prism(T(box(u - 0.2, u + 0.2, s * 13 - 0.35, s * 13 + 0.35)), 0, pod, WHITE);
    for (const s of [-1, 1]) { const o = s < 0 ? [-61, -15, 10, 2] : [15, 61, 2, 10], R = (g) => T(round(o[0], o[1], -10.5, 10.5, o[2], o[3], g));
      K.prism(R(0), pod, top, WHITE, { win: 2, fl, seed: 0.305 }); for (let k = 0; k <= 15; k++) K.prism(R(1), pod + k * fl - 0.18, pod + k * fl + 0.18, WHITE, { under: true }); /* 층마다 흰 테라스 띠 */
      for (let u = Math.ceil((o[0] + 10) / 5.4) * 5.4; u < o[1] - 1; u += 5.4) for (const q of [-1, 1]) if (u > o[0] + (s < 0 ? 9 : 1) && u < o[1] - (s < 0 ? 1 : 9)) K.prism(T(box(u - 0.22, u + 0.22, q * 11 - 0.55, q * 11 + 0.55)), pod, top, WHITE);
      K.prism(T(round(s < 0 ? -66 : 10, s < 0 ? -10 : 66, -13.5, 13.5, s < 0 ? 13.5 : 4, s < 0 ? 4 : 13.5)), top + 7.2, top + 11.6, GLASS); for (const y of [top + 6.6, top + 11.4]) K.prism(T(round(s < 0 ? -66 : 10, s < 0 ? -10 : 66, -13.5, 13.5, s < 0 ? 13.5 : 4, s < 0 ? 4 : 13.5, 1.2)), y, y + 0.9, WHITE, { under: true }); } /* 배처럼 밖으로 나온 둥근 테 */
    K.prism(T(round(-62, 62, -10, 10, 9, 9)), top, top + 6.8, GLASS, { under: true }); for (const y of [top - 0.4, top + 3.2]) K.prism(T(round(-62, 62, -10, 10, 9, 9, 1)), y, y + 0.8, WHITE, { under: true }); /* 두 동을 잇는 다리 */
  },
  /** 바닷가 언덕의 흰 탑 호텔: 막힌 흰 벽 한 장 + 바다 쪽 격자 테라스 탑 + 낮은 날개. u: 긴 쪽(남남동), v>0: 뭍 쪽 */
  slab(K, T, h) {
    const fl = h / 15.5;
    K.prism(T(box(-17, 17, -9, 7)), -4, h, [0.86, 0.87, 0.86], { win: 2, fl, seed: 0.305 });
    for (let k = 1; k <= 15; k++) K.prism(T(box(-18.2, 18, -11.2, 7)), k * fl - 0.2, k * fl + 0.2, WHITE, { under: true });
    for (let u = -18; u <= 18; u += 6) K.prism(T(box(u - 0.25, u + 0.25, -11.2, -8.8)), fl, h, WHITE); for (const v of [-11, -5, 1, 6.6]) K.prism(T(box(-18.2, -16.8, v - 0.25, v + 0.25)), fl, h, WHITE);
    K.prism(T(box(-19.5, 19.5, 7, 9.6)), -4, h + 4.5, WHITE); /* 하늘로 솟은 흰 벽 */
    for (let k = 0; k < 9; k++) K.prism(T(box(-13 + (k * 7) % 26, -11.2 + (k * 7) % 26, 9.5, 9.68)), h * (0.24 + k * 0.075), h * (0.24 + k * 0.075) + 2.6, DARK); /* 벽에 난 가는 창 */
const R = (r) => T(r.map(([u, v]) => { const a = 0.3, x = u - 17, c = Math.cos(a), q = Math.sin(a); return [17 + x * c - v * q, x * q + v * c]; })); /* 날개는 탑보다 17° 남쪽으로 틀어짐(바닥 자료) */
    K.prism(R([[13, -12], [58, -12], [58, 2], [50, 7], [13, 7]]), -5, fl * 5, [0.86, 0.87, 0.86], { win: 2, fl, seed: 0.305 }); for (let k = 1; k <= 5; k++) K.prism(R([[13, -13.6], [59.4, -13.6], [59.4, 2.6], [50.6, 8], [13, 8]]), k * fl - 0.2, k * fl + 0.2, WHITE, { under: true }); /* 낮은 날개 */
  },
  /** 흰 담벼락 같은 낮은 안내소 + 찻길을 건너지르는 긴 처마(호텔 들머리). u: 길 방향, v>0: 안쪽 */
  gate(K, T, h) {
    K.prism(T(box(-8, 12, -12, 10)), -3, h, WHITE); K.prism(T(box(-9.5, 13.5, -13.5, 11.5)), h, h + 0.5, WHITE, { under: true }); K.prism(T(box(-8.12, -7.9, -6, 6)), 0.9, h - 0.5, GLASS);
    for (let u = -4; u < 12; u += 4) K.prism(T(box(u - 0.04, u + 0.04, -12.06, -11.9)), 0.2, h - 0.1, [0.7, 0.7, 0.69]); /* 흰 판 이음매 */
    K.prism(T(box(-30, 0, -4, 2)), h + 1.1, h + 1.9, WHITE, { under: true }); for (const [u, v] of [[-29, -3.2], [-29, 1.2], [-1, -3.2], [-1, 1.2]]) K.prism(T(box(u - 0.35, u + 0.35, v - 0.35, v + 0.35)), -2, h + 1.2, WHITE);
  },
  /** 흰 틀에 큰 유리를 낀 낮은 집(전시·연회동) */
  pavilion(K, T, h) {
    K.prism(T(box(-15, 15, -13, 13)), -4, h - 1.2, GLASS); K.prism(T(box(-17, 17, -15, 15)), h - 1.4, h, WHITE, { under: true }); K.prism(T(box(-16.5, 16.5, -14.5, 14.5)), -4, 0.6, WHITE);
    for (let u = -15; u <= 15; u += 5) for (const s of [-1, 1]) K.prism(T(box(u - 0.28, u + 0.28, s * 13.6 - 0.28, s * 13.6 + 0.28)), 0, h - 1, WHITE); for (let v = -8; v <= 8; v += 5.3) for (const s of [-1, 1]) K.prism(T(box(s * 15.6 - 0.28, s * 15.6 + 0.28, v - 0.28, v + 0.28)), 0, h - 1, WHITE);
    K.prism(T(box(-15.3, 15.3, -13.3, 13.3)), h * 0.48, h * 0.48 + 0.5, WHITE); K.prism(T(box(-15.4, -4, -13.4, 13.4)), 0, h - 1, WHITE); /* 한쪽은 막힌 흰 벽 */
  },
  /** 비스듬히 기운 흰 타일 벽의 박물관(길 쪽 두 팔 + 안마당). u: 두 팔을 잇는 방향, v>0: 길 쪽 뒤 */
  tilt(K, T, h) {
    const T2 = (r) => T(r); const leg = (u0, u1, v0, v1, lean) => { const b = [[u0 - lean, v0], [u1 + lean, v0], [u1 + lean, v1 + lean * 1.4], [u0 - lean, v1 + lean * 1.4]], t = [[u0, v0 + 1], [u1, v0 + 1], [u1, v1 - 2], [u0, v1 - 2]]; K.prism(T2(b), -3, h, WHITE, { top: T2(t) }); };
    leg(-21, -10, -12, 26, 1.8); leg(8, 21, -12, 24, 1.8); leg(-14, 14, -13, -2, 0.6);
    for (const [u0, u1, v1] of [[-21, -10, 26], [8, 21, 24]]) K.prism(T([[u0 - 1.8, v1 + 1.6], [u1 + 1.8, v1 + 1.6], [u1 + 1.8, v1 + 2.8], [u0 - 1.8, v1 + 2.8]]), -3, h + 0.2, [0.45, 0.2, 0.16], { top: T([[u0, v1 - 2.9], [u1, v1 - 2.9], [u1, v1 - 1.7], [u0, v1 - 1.7]]) }); /* 주차장 쪽 붉은 갈색 기운 벽 */
    for (const v of [-7, 3, 13]) { K.prism(T(box(20.2, 22.4, v, v + 6)), h * 0.5, h * 0.5 + 3.2, WHITE, { under: true }); K.prism(T(box(20.4, 22.46, v + 0.45, v + 5.55)), h * 0.5 + 0.4, h * 0.5 + 2.8, [0.2, 0.4, 0.58]); } /* 길 쪽으로 튀어나온 창틀과 파란 유리 */
    K.prism(T(box(-20.6, -10.4, -10.6, 22)), h, h + 1.0, [0.45, 0.68, 0.82]); K.prism(T(box(8.4, 20.6, -10.6, 20)), h, h + 1.0, [0.45, 0.68, 0.82]); /* 하늘색 유리 난간 */
  },
  /** 정류장 겸 쉼터: 유리벽 + 앞으로 나온 납작 처마 */
  stop(K, T, h) { K.prism(T(box(-8, 8, -2.4, 1.4)), -2, h, GLASS); K.prism(T(box(-9, 9, -3, 3.6)), h, h + 0.45, WHITE, { under: true }); for (let u = -8; u <= 8; u += 4) K.prism(T(box(u - 0.12, u + 0.12, 1.3, 1.6)), 0, h, DARK); K.prism(T(box(-8.1, -4, -2.5, 1.5)), -2, h, [0.82, 0.8, 0.75]); },
  /** 베이지 벽 + 짙은 기와빛 모임지붕의 2층집 박물관. u: 앞면 방향, v>0: 앞 */
  house(K, T, h) {
    const BE = [0.84, 0.74, 0.55], RF = [0.24, 0.26, 0.28], hip = (u0, u1, v0, v1, y, r, k) => K.prism(T(box(u0, u1, v0, v1)), y, y + r, RF, { top: T(box(u0 + k, u1 - k, v0 + k, v1 - k)), under: true });
    K.prism(T(box(-8.6, 8.6, -8, 7)), -3, h, BE, { win: 0, fl: h / 2, seed: 0.655 }); K.prism(T(box(-13.3, 13.3, -7, 6)), -3, h * 0.5, BE, { win: 0, fl: h / 2, seed: 0.655 }); /* 가운데 2층, 양옆 1층 */
    hip(-10, 10, -9.4, 8.4, h, 3.4, 6.6); hip(-14.7, 14.7, -8.2, 7.2, h * 0.5, 1.6, 2.4); K.prism(T(box(-3.4, 3.4, 6.8, 9.6)), h * 0.46, h * 0.46 + 0.9, [0.92, 0.88, 0.78], { under: true }); /* 현관 처마 */
    for (const u of [-3.1, 3.1]) K.prism(T(box(u - 0.3, u + 0.3, 9, 9.6)), 0, h * 0.46, [0.92, 0.88, 0.78]); K.prism(T(box(-1.6, 1.6, 6.9, 7.2)), 0, h * 0.38, GLASS);
    K.prism(T([[-4.2, 8.3], [4.2, 8.3], [4.2, 0], [-4.2, 0]]), h, h + 2.6, [0.88, 0.8, 0.62], { top: T([[-0.2, 8.3], [0.2, 8.3], [0.2, 0], [-0.2, 0]]) }); for (const u of [-7.4, 7.4]) { K.prism(T(box(u - 0.7, u + 0.7, -3, -1.6)), h, h + 4.4, BE); K.prism(T(box(u - 1, u + 1, -3.3, -1.3)), h + 4.4, h + 5, RF, { under: true }); } /* 가운데 세모 박공, 양쪽 굴뚝 */
  },
  /** 붉은 갈색 벽 + 둥근 유리 통 + 비스듬한 흰 처마의 박물관. u: 앞면 방향, v>0: 앞 */
  drum(K, T, h) {
    K.prism(T(box(-25, 9, -9, 7)), -3, h, [0.52, 0.27, 0.22]); K.prism(T(box(-25.3, -14, -9.2, 7.3)), -3, h + 1.2, [0.86, 0.85, 0.81], { win: 0, fl: 3.7, seed: 0.305 }); /* 왼쪽은 흰 벽 */ K.prism(T(box(-12.4, 8.4, 6.9, 7.15)), h * 0.66, h * 0.84, DARK); K.prism(T(box(-12.4, 4, 6.9, 7.2)), 0.2, h * 0.36, GLASS); K.prism(T(box(-13.5, 6, 7, 10.5)), h * 0.38, h * 0.38 + 0.4, WHITE, { under: true });
    for (let u = -12; u <= 4; u += 2.7) K.prism(T(box(u - 0.1, u + 0.1, 7.1, 7.35)), 0.2, h * 0.36, DARK);
    const c = (r) => { const o = []; for (let k = 0; k < 20; k++) o.push([12 + r * Math.cos(k * 0.31416), 2 + r * Math.sin(k * 0.31416)]); return T(o); };
    K.prism(c(8), -3, h * 1.02, GREEN); for (const q of [0.02, 0.32, 0.62, 0.98]) K.prism(c(8.6), h * q, h * q + 0.45, [0.8, 0.8, 0.78], { under: true }); for (let k = 0; k < 20; k++) { const a = k * 0.31416, x = 12 + 8.15 * Math.cos(a), z = 2 + 8.15 * Math.sin(a); K.prism(T(box(x - 0.12, x + 0.12, z - 0.12, z + 0.12)), 0, h, [0.8, 0.8, 0.78]); }
    K.prism(T([[-11, -3], [8, 5], [8, 7.6], [-11, -0.4]]), h + 0.8, h + 1.5, WHITE, { under: true }); for (const [u, v] of [[-9, -1.5], [6, 5]]) K.prism(T(box(u - 0.2, u + 0.2, v - 0.2, v + 0.2)), h, h + 0.9, WHITE);
  }
};

/** list: [{ kind, at: [경도, 위도], dir: [동쪽, 남쪽] u 방향, h: 높이 m, clear: [[경도, 위도, 반지름]] 그 자리 상자 건물 빼기 }]. marks 에 뺄 자리를 더함 */
export function buildSignatures(list, path, groundAt, marks) {
  const g = new THREE.Group(); g.name = 'signatures';
  for (const L of list || []) {
    const [cx, cz] = path.ll(L.at[0], L.at[1]), dl = Math.hypot(L.dir[0], L.dir[1]), ux = L.dir[0] / dl, uz = L.dir[1] / dl, sv = L.flip ? -1 : 1, T = (r) => r.map(([u, v]) => [cx + u * ux - v * sv * uz, cz + u * uz + v * sv * ux]);
    const K = kit(); KINDS[L.kind](K, T, L.h, L); const m = K.mesh(); let gy = 0, n = 0; for (const [u, v] of [[0, 0], [12, 0], [-12, 0], [0, 10], [0, -10]]) { const [q] = T([[u, v]]); gy += groundAt(q[0], q[1]).y; n++; }
    m.position.y = L.abs ?? gy / n + (L.up || 0); g.add(m);
    if (L.kind === 'ntower') { /* 밤 조명: 기둥과 전망대에 은은한 푸른빛. 우리가 만든 빛깔 단계 */ const sh = (r0, r1, y0, y1, k) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 32, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: NIGHT, uK: { value: k } }, vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vY = uv.y; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float uNight, uK; varying vec3 vN, vV; varying float vY; void main(){ float f = 0.45 + 0.55 * abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(mix(vec3(0.1, 0.42, 0.85), vec3(0.2, 0.75, 0.8), vY) * f * uK * uNight, 1.0); }' })); q.position.set(cx, m.position.y + (y0 + y1) / 2, cz); q.name = 'towerGlow'; q.renderOrder = 2; g.add(q); }; sh(6.6, 5.0, 11.5, 106, 0.34); sh(5.2, 9.8, 106, 111.5, 0.5); }
    for (const [lo, la, r] of L.clear || []) { const [x, z] = path.ll(lo, la); marks.push({ x, z, r }); }
  }
  return g;
}
