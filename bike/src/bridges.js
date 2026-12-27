// 다리·고가도로 (2026-12-27 한강): 지도 선(OSM)을 따라 바닥판·다리발·위 뼈대를 직접 만듦
// kind: beam(보) · truss(양옆 철골 삼각 뼈대) · arch(양옆 아치). top: 길바닥 해발 높이, w 폭, th 두께, gap 다리발 간격, ends: [시작, 끝]을 땅 높이로 이을지
import * as THREE from 'three';
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
function pen() {
  const P = [], N = [], C = [], I = [], u = new THREE.Vector3(), v = new THREE.Vector3();
  /** 네모 한 면. out: 바깥쪽을 가리키는 방향(뒤집힘 방지) */
  const quad = (a, b, c, d, col, out) => { u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); v.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); u.cross(v).normalize(); const flip = u.x * out[0] + u.y * out[1] + u.z * out[2] < 0; if (flip) u.negate(); const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) { N.push(u.x, u.y, u.z); C.push(col[0], col[1], col[2]); } flip ? I.push(k, k + 2, k + 1, k, k + 3, k + 2) : I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  /** 두 점을 잇는 각재(가로 굵기 w, 세로 굵기 h) */
  const bar = (p, q, w, h, col) => { let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const L = Math.hypot(dx, dy, dz); if (L < 0.05) return; dx /= L; dy /= L; dz /= L; let sx = dz, sz = -dx; const l = Math.hypot(sx, sz); if (l < 0.02) { sx = 1; sz = 0; } else { sx /= l; sz /= l; } const ux = -sz * dy, uy = sz * dx - sx * dz, uz = sx * dy; /* 위쪽 = 진행 × 옆 */
    const at = (r, a, b) => [r[0] + sx * a * w / 2 + ux * b * h / 2, r[1] + uy * b * h / 2, r[2] + sz * a * w / 2 + uz * b * h / 2], K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let e = 0; e < 4; e++) { const A = K[e], B = K[(e + 1) % 4], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; quad(at(p, ...A), at(p, ...B), at(q, ...B), at(q, ...A), e === 0 ? col.map((c) => c * 0.75) : col, [sx * m[0] + ux * m[1], uy * m[1], sz * m[0] + uz * m[1]]); } };
  /** 기둥(n각). 위 반지름 r1 */
  const post = (x, z, y0, y1, r0, r1, n, col, a0 = 0) => { for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.28318, b = a0 + (k + 1) / n * 6.28318, m = (a + b) / 2, p = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)]; quad(p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), col, [Math.cos(m), 0, Math.sin(m)]); } if (y1 > y0) { for (let k = 1; k < n - 1; k += 2) { const p = (t) => [x + r1 * Math.cos(a0 + t / n * 6.28318), y1, z + r1 * Math.sin(a0 + t / n * 6.28318)]; quad(p(0), p(k), p(k + 1), p(Math.min(n - 1, k + 2)), col, [0, 1, 0]); } } };
  const mesh = (mat, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; return m; };
  return { quad, bar, post, mesh };
}
/** 고가 밑 판정 칸(2 m): 나무·풀이 바닥판을 뚫고 올라오지 않게 */
export function bridgeCells(list, path) {
  const S = new Map(), key = (a, b) => a * 100003 + b;
  for (const B of list) { const R = []; for (let k = 0; k + 1 < B.line.length; k += 2) R.push(path.ll(B.line[k], B.line[k + 1]));
    for (let k = 1; k < R.length; k++) { const [ax, az] = R[k - 1], [bx, bz] = R[k], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 1.5)), nx = (bz - az) / (L || 1), nz = -(bx - ax) / (L || 1), hw = B.w / 2 + 1.6; for (let j = 0; j <= n; j++) for (let o = -hw; o <= hw; o += 1.5) S.set(key(Math.floor((ax + (bx - ax) * j / n + nx * o) / 2), Math.floor((az + (bz - az) * j / n + nz * o) / 2)), 1); } }
  return (x, z) => S.has(key(Math.floor(x / 2), Math.floor(z / 2)));
}
export function buildBridges(list, path, groundAt, waterAt, roadHalf) {
  const G = new THREE.Group(); G.name = 'bridges'; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }), ASPH = [0.09, 0.093, 0.1], CONC = [0.42, 0.41, 0.385], lin = (c) => c.map((v) => v < 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (const B of list) {
    const R = []; for (let k = 0; k + 1 < B.line.length; k += 2) R.push(path.ll(B.line[k], B.line[k + 1]));
    const D = [0]; for (let k = 1; k < R.length; k++) D.push(D[k - 1] + Math.hypot(R[k][0] - R[k - 1][0], R[k][1] - R[k - 1][1])); const T = D[D.length - 1];
    const at = (s) => { s = Math.max(0, Math.min(T, s)); let k = 1; while (k < R.length - 1 && D[k] < s) k++; const u = (s - D[k - 1]) / (D[k] - D[k - 1] || 1); return [R[k - 1][0] + (R[k][0] - R[k - 1][0]) * u, R[k - 1][1] + (R[k][1] - R[k - 1][1]) * u]; };
    const dir = (s) => { const a = at(s - 4), b = at(s + 4), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const gy = [0, T].map((s) => { const p = at(s); return waterAt(p[0], p[1]) ? B.top : groundAt(p[0], p[1]).y + 0.12; }), tp = B.taper || 60;
    const Y = (s) => { let y = B.top; if (B.ends?.[0]) y = gy[0] + (y - gy[0]) * sm(0, B.taper0 || tp, s); if (B.ends?.[1]) y = gy[1] + (y - gy[1]) * sm(0, tp, T - s); return y; };
    const gap = B.gap || 40, np = Math.max(1, Math.round(T / gap)), g1 = T / np, col = lin(B.c), dark = B.cu ? lin(B.cu) : col.map((c) => c * 0.62), hw = B.w / 2, K = pen();
    const depth = (s) => { let t = B.th; if (B.haunch) { const q = Math.abs(((s / g1) % 1) - 0.5) * 2; t += B.haunch * (1 - q) * (1 - q) * (1 - q); } return t; };
    const ds = B.haunch ? g1 / 14 : R.length > 2 ? 6 : 20, ns = Math.max(1, Math.ceil(T / ds)), sec = (s) => { const [x, z] = at(s), [dx, dz] = dir(s), y = Y(s), d = depth(s), p = (o, h) => [x + dz * o, y + h, z - dx * o]; return { p, d, n: [dz, 0, -dx] }; };
    let A = sec(0); for (let k = 1; k <= ns; k++) { const E = sec(T * k / ns), rl = B.kind === 'truss' ? 0 : 0.95;
      K.quad(A.p(-hw + 0.3, 0), A.p(hw - 0.3, 0), E.p(hw - 0.3, 0), E.p(-hw + 0.3, 0), ASPH, [0, 1, 0]); K.quad(A.p(-hw * 0.8, -A.d), A.p(hw * 0.8, -A.d), E.p(hw * 0.8, -E.d), E.p(-hw * 0.8, -E.d), dark, [0, -1, 0]); /* 윗면·밑면 */
      for (const q of [-1, 1]) { const o = [A.n[0] * q, -0.2, A.n[2] * q], i2 = [-A.n[0] * q, 0, -A.n[2] * q]; K.quad(A.p(hw * q, -0.55), E.p(hw * q, -0.55), E.p(hw * q, rl), A.p(hw * q, rl), B.kind === 'beam' && B.rail ? lin(B.rail) : col, o); /* 바깥 턱 */ K.quad(A.p(hw * 0.8 * q, -A.d), E.p(hw * 0.8 * q, -E.d), E.p(hw * 0.88 * q, -0.55), A.p(hw * 0.88 * q, -0.55), col, o); K.quad(A.p(hw * 0.88 * q, -0.55), E.p(hw * 0.88 * q, -0.55), E.p(hw * q, -0.55), A.p(hw * q, -0.55), dark, [0, -1, 0]);
        if (rl) { K.quad(A.p((hw - 0.3) * q, 0), E.p((hw - 0.3) * q, 0), E.p((hw - 0.3) * q, rl), A.p((hw - 0.3) * q, rl), col, i2); K.quad(A.p((hw - 0.3) * q, rl), E.p((hw - 0.3) * q, rl), E.p(hw * q, rl), A.p(hw * q, rl), col, [0, 1, 0]); } else K.quad(A.p((hw - 0.3) * q, 0), E.p((hw - 0.3) * q, 0), E.p(hw * q, 0), A.p(hw * q, 0), col, [0, 1, 0]); }
      A = E; }
    for (const s of [0, T]) { const S = sec(s), [dx, dz] = dir(s), o = s ? [dx, 0, dz] : [-dx, 0, -dz]; K.quad(S.p(-hw, 0), S.p(hw, 0), S.p(hw * 0.8, -S.d), S.p(-hw * 0.8, -S.d), col, o); } /* 양 끝 옆면 */
    /* 다리발: 코스 길 위에 서지 않게 앞뒤로 옮겨 보고, 안 되면 뺌 */
    const rad = B.pier === 'oct' ? 1.35 : B.w > 12 ? 1.5 : 1.25, offs = B.po ? B.po : B.pier === 'wall' ? [0] : B.w > 12 ? [-B.w * 0.29, B.w * 0.29] : [0], clr = (x, z, r) => path.nearest(x, z).dist > roadHalf + r + 1.1;
    for (let k = 0; k < np; k++) { for (const sh of [0, 4, -4, 8, -8, 12, -12]) { const s = (k + 0.5) * g1 + sh, S = sec(s), [dx, dz] = dir(s), yb = Y(s) - depth(s), pts = offs.map((o) => S.p(o, 0)); const [cx, cz] = at(s), gm = groundAt(cx, cz).y; if (yb - gm < 1.2 && !waterAt(cx, cz)) break; /* 땅에 닿은 자리 */
        if (B.pier === 'wall' ? ![-0.35, 0, 0.35].every((q) => clr(...[0, 2].map((e) => S.p(B.w * q, 0)[e]), 1.2)) : !pts.every((p) => clr(p[0], p[2], rad))) continue;
        const wt = waterAt(cx, cz), base = (x, z) => waterAt(x, z) ? waterAt(x, z).level - 4 : groundAt(x, z).y - 1.6, cc = CONC;
        if (B.pier === 'wall') { const a = S.p(-B.w * 0.36, 0), b = S.p(B.w * 0.36, 0), y0 = base(cx, cz), h = yb - y0; for (const [w, u0, u1, ex] of [[2.2, 0, 1, 0], ...(wt ? [[4.4, 0, (wt.level + 1.1 - y0) / h, 0.05]] : [])]) K.bar([a[0] + (a[0] - b[0]) * ex, y0 + h * (u0 + u1) / 2, a[2] + (a[2] - b[2]) * ex], [b[0] + (b[0] - a[0]) * ex, y0 + h * (u0 + u1) / 2, b[2] + (b[2] - a[2]) * ex], w, h * (u1 - u0), cc); for (const p of [a, b]) K.post(p[0], p[2], y0, yb, 1.1, 1.1, 10, cc); if (wt) for (const p of [a, b]) K.post(p[0] + (p[0] - cx) * 0.14, p[2] + (p[2] - cz) * 0.14, y0, wt.level + 1.1, 2.2, 2.2, 12, cc); }
        else { const n = B.pier === 'oct' ? 8 : 14, cap = B.kind === 'truss' ? 0.9 : 1.3; for (const p of pts) { const y0 = base(p[0], p[2]); K.post(p[0], p[2], y0, yb - cap * 0.5, B.kind === 'truss' ? 1.9 : rad, B.kind === 'truss' ? 1.6 : rad, n, cc, 0.3927); if (waterAt(p[0], p[2])) K.post(p[0], p[2], y0, waterAt(p[0], p[2]).level + 0.9, rad * 1.9, rad * 1.8, 14, cc); } const a = S.p(-B.w * 0.4, 0), b = S.p(B.w * 0.4, 0); K.bar([a[0], yb - cap / 2, a[2]], [b[0], yb - cap / 2, b[2]], 2.2, cap, cc); const d0 = S.p(-B.w * 0.4, 0), d1 = S.p(B.w * 0.4, 0); for (const [e, q] of [[d0, -1], [d1, 1]]) K.quad([e[0] - dx * 1.1, yb - cap, e[2] - dz * 1.1], [e[0] + dx * 1.1, yb - cap, e[2] + dz * 1.1], [e[0] + dx * 1.1, yb, e[2] + dz * 1.1], [e[0] - dx * 1.1, yb, e[2] - dz * 1.1], cc, [S.n[0] * q, 0, S.n[2] * q]); }
        break; } }
    if (B.kind === 'truss') { const n = Math.round(T / (B.panel || 9)), Hk = (k) => B.h + (B.hump ? B.hump * (1 - ((((k * T / n) % gap) / gap) * 2 - 1) ** 2) : 0), pn = Math.round(gap / (T / n)), skip = (k) => B.slant && k % pn === 0, q0 = hw - 0.35, pt = (k, q, h) => { const s = T * k / n, S = sec(s); return S.p(q0 * q, h); };
      for (let k = 0; k <= n; k++) { for (const q of [-1, 1]) { if (k < n) { if (!skip(k) && !skip(k + 1)) K.bar(pt(k, q, Hk(k)), pt(k + 1, q, Hk(k + 1)), 0.5, 0.55, col); if (skip(k)) K.bar(pt(k, q, 0.1), pt(k + 1, q, Hk(k + 1)), 0.45, 0.5, col); else if (skip(k + 1)) K.bar(pt(k, q, Hk(k)), pt(k + 1, q, 0.1), 0.45, 0.5, col); else K.bar(pt(k, q, k % 2 ? Hk(k) : 0.1), pt(k + 1, q, k % 2 ? 0.1 : Hk(k + 1)), 0.34, 0.42, col); K.bar(pt(k, q, 0.1), pt(k + 1, q, 0.1), 0.45, 0.7, col); K.bar(pt(k, q, 1.35), pt(k + 1, q, 1.35), 0.08, 0.08, col); } if (!skip(k)) K.bar(pt(k, q, 0.1), pt(k, q, Hk(k)), 0.34, 0.34, col); } if (!skip(k)) K.bar(pt(k, -1, Hk(k)), pt(k, 1, Hk(k)), 0.3, 0.4, col); K.bar(pt(k, -1, -0.6), pt(k, 1, -0.6), 0.4, 0.7, dark); if (k < n && !skip(k) && !skip(k + 1)) K.bar(pt(k, k % 2 ? -1 : 1, Hk(k)), pt(k + 1, k % 2 ? 1 : -1, Hk(k + 1)), 0.2, 0.2, col); } }
    if (B.kind === 'arch') { const N = 14, s0 = B.s0 || 0, m = B.n || Math.floor((T - s0) / gap + 0.2), q0 = hw + 0.35; for (let a = 0; a < m; a++) { const e0 = s0 + a * gap + 1, e1 = Math.min(T, s0 + (a + 1) * gap) - 1, h = (k) => { const u = k / N * 2 - 1; return 0.4 + B.rise * (1 - u * u); }, pt = (k, q, y) => sec(e0 + (e1 - e0) * k / N).p(q0 * q, y);
        for (let k = 0; k < N; k++) for (const q of [-1, 1]) { K.bar(pt(k, q, h(k)), pt(k + 1, q, h(k + 1)), 0.75, 0.95, col); if (k) { K.bar(pt(k, q, -0.4), pt(k, q, h(k)), 0.4, 0.4, col); if (B.rise * 0.5 < h(k)) K.bar(pt(k, q, h(k) * 0.99), pt(k + 1, q, h(k + 1) * 0.55), 0.22, 0.22, col); } }
        for (let k = 3; k <= N - 3; k++) { K.bar(pt(k, -1, h(k)), pt(k, 1, h(k)), 0.4, 0.45, col); if (k < N - 3) K.bar(pt(k, k % 2 ? -1 : 1, h(k)), pt(k + 1, k % 2 ? 1 : -1, h(k + 1)), 0.24, 0.24, col); } } }
    G.add(K.mesh(mat, 'bridge_' + B.kind));
  }
  return G;
}
