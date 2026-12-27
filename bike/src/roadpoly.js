// 옆 찻길·보도를 「한 장의 도형」으로 합쳐 그리기 (2026-12-24 저녁 무무 님: 도로와 인도 틈으로 땅이 보임 / 인도 끝 옆면이 뚫림 / 만나는 자리에 아스팔트 조각)
// 전에는 길마다 띠를 따로 그려 겹쳐 놓았음 → 겹친 끝이 조각처럼 보이고, 인도는 두께 없는 판이라 옆·끝이 뚫렸음.
// 지금은 ① 찻길 띠를 모두 합집합 ② 만나는 모퉁이를 둥글게 ③ 코스 길 면을 정확히 빼고 ④ 인도 = (찻길+폭) − 찻길 − 코스, 둘레 전체에 옆면(턱)을 세움.
import * as THREE from 'three';
import ClipperLib from 'clipper-lib';
const S = 1000, C = ClipperLib, CT = C.ClipType, PT = C.PolyType, NZ = C.PolyFillType.pftNonZero;
/* 계산기 안의 차례표 두 개(훑는 줄·시작점)가 한 줄로 이어 붙인 목록이라, 점이 많으면 끼워 넣을 때마다 처음부터 걸어갔음 → 힙·한 번에 정렬로 바꿈(순서는 같음, 2026-12-27) */
for (const Pr of [C.ClipperBase.prototype, C.Clipper.prototype]) {
  Pr.InsertScanbeam = function (Y) { let H = this._sb; if (!H || this.m_Scanbeam === null) { H = this._sb = []; this._sy = new Set(); this.m_Scanbeam = { Y: 0, Next: null }; } if (this._sy.has(Y)) return; this._sy.add(Y); let k = H.length; H.push(Y); while (k > 0) { const q = (k - 1) >> 1; if (H[q] >= Y) break; H[k] = H[q]; k = q; } H[k] = Y; };
  Pr.PopScanbeam = function (Y) { const H = this._sb; if (this.m_Scanbeam === null || !H || !H.length) { Y.v = 0; return false; } const top = H[0], x = H.pop(), n = H.length; this._sy.delete(top); if (n) { let k = 0; for (;;) { let c = k * 2 + 1; if (c >= n) break; if (c + 1 < n && H[c + 1] > H[c]) c++; if (H[c] <= x) break; H[k] = H[c]; k = c; } H[k] = x; } Y.v = top; return true; };
  Pr.InsertLocalMinima = function (m) { (this._lm || (this._lm = [])).push(m); this.m_MinimaList = m; };
  const R0 = Pr.Reset; Pr.Reset = function () { const L = this._lm; if (L && L.length) { const K = L.map((m, k) => [m.Y, k, m]).sort((x, y) => y[0] - x[0] || x[1] - y[1]); for (let k = 0; k < K.length; k++) K[k][2].Next = k + 1 < K.length ? K[k + 1][2] : null; this.m_MinimaList = K[0][2]; this.m_CurrentLM = K[0][2]; } return R0.call(this); };
}
const toI = (P) => P.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }));
export const poly = (P) => { const p = toI(P); if (C.Clipper.Area(p) < 0) p.reverse(); return p; };
/* 빠르게(2026-12-27 한강: 동서로 6 km 뻗은 코스에서 길 합치기가 1분 넘게 걸려 화면이 멈췄음): 계산기는 Y 방향으로 훑으며 그 줄에 걸친 변을 모두 봄
   → 긴 쪽이 Y 가 되게 X·Y 를 바꿔 넣고(걸치는 변이 크게 줄어듦), 도형도 그 순서로 늘어놓음(차례 끼워 넣기가 바로 끝남). 결과 모양은 같음 */
const wide = (L) => { let a = 1e15, b = -1e15, c = 1e15, d = -1e15, n = 0; for (const A of L) for (const p of A || []) for (let k = 0; k < p.length; k += 4) { const q = p[k]; n++; if (q.X < a) a = q.X; if (q.X > b) b = q.X; if (q.Y < c) c = q.Y; if (q.Y > d) d = q.Y; } return n > 60 && b - a > d - c; };
const flip = (A) => A.map((p) => { const o = new Array(p.length); for (let k = 0; k < p.length; k++) { const q = p[p.length - 1 - k]; o[k] = { X: q.Y, Y: q.X }; } return o; }); /* 뒤집으며 순서도 거꾸로 → 도는 방향이 그대로 */
const order = (A) => { if (A.length < 8) return A; const K = A.map((p) => { let m = -1e15; for (const q of p) if (q.Y > m) m = q.Y; return [m, p]; }); K.sort((x, y) => x[0] - y[0]); return K.map((q) => q[1]); };
/* 많은 도형 합치기는 이웃끼리 먼저(64개씩) 합친 뒤 묶음끼리 합침 — 한꺼번에 넣으면 도형 수의 제곱으로 느려짐 */
const pts = (A) => { let n = 0; for (const p of A) n += p.length; return n; };
export const op = (type, A, B) => {
  if (type === CT.ctUnion) { if (B && B.length) { A = A.concat(B); B = null; } if (A.length > 90) { const K = A.map((p) => [p[0].X, p[0].Y, p]), G = 100000, H = new Map(); for (const q of K) { const k = Math.floor(q[0] / G) * 100003 + Math.floor(q[1] / G); let L = H.get(k); if (!L) H.set(k, L = []); L.push(q[2]); } if (H.size > 1 && H.size < A.length * 0.6) { const M = []; for (const L of H.values()) { if (L.length > 1) for (const p of op1(type, L)) M.push(p); else M.push(L[0]); } A = M; } } }
  const o = op1(type, A, B); return pts(o) > 4000 ? o.map((p) => (p.length > 60 ? tidy(p, 1.5) : p)).filter((p) => p.length > 2) : o; };
const op1 = (type, A, B) => { const w = wide([A, B]); if (w) { A = flip(A); if (B) B = flip(B); } const c = new C.Clipper(); c.AddPaths(order(A), PT.ptSubject, true); if (B && B.length) c.AddPaths(order(B), PT.ptClip, true); const o = new C.Paths(); c.Execute(type, o, NZ, NZ); return w ? flip(o) : o; };
export const union = (A, B) => op(CT.ctUnion, A, B), diff = (A, B) => B.length ? op(CT.ctDifference, A, B) : A, inter = (A, B) => op(CT.ctIntersection, A, B);
export const grow = (A, r) => { const w = wide([A]); if (w) A = flip(A); A = order(A); const o = new C.ClipperOffset(2, 0.03 * S), out = new C.Paths(); o.AddPaths(A, C.JoinType.jtRound, C.EndType.etClosedPolygon); o.Execute(out, r * S); return w ? flip(out) : out; };
export const line = (P, hw) => { const o = new C.ClipperOffset(2, 0.03 * S), out = new C.Paths(); o.AddPath(toI(P), C.JoinType.jtRound, C.EndType.etOpenButt); o.Execute(out, hw * S); return out; };
export const disc = (x, z, r, N = 20) => poly(Array.from({ length: N }, (_, k) => [x + Math.cos(k / N * 6.28318) * r, z + Math.sin(k / N * 6.28318) * r]));
/** 가는 조각(폭 2r 미만)과 작은 조각을 없앰 */
export const open = (A, r, minA = 0) => { const o = grow(grow(A, -r), r); return minA ? inter(A, o).filter((p) => Math.abs(C.Clipper.Area(p)) > minA * S * S) : inter(A, o); };
/** 작은 구멍(길 사이에 낀 손바닥만 한 흙)은 메움 */
export const fillHoles = (A, a) => A.filter((p) => { const q = C.Clipper.Area(p); return q > 0 || -q > a * S * S; });

/** 점 줄이기: 원래 선에서 4 mm 넘게 벗어나는 점은 절대 빼지 않음. 전에는 Clipper 의 CleanPolygons(2 cm)를 썼는데, 이웃만 보고 하나씩 빼서 완만한 굽은 길에서는
    오차가 쌓여 가장자리가 12 cm 까지 옆으로 밀렸음 → 도로와 경계석 사이로 땅이 보이던 틈의 뿌리(남산 474~490 m 등, 2026-12-25) */
const tidy = (p, tol = 4) => { const n = p.length, o = []; if (n < 4) return p; for (let k = 0; k < n; k++) { const q = p[k], a = o[o.length - 1]; if (a && Math.hypot(q.X - a.X, q.Y - a.Y) < 6) continue; o.push(q); }
  const r = [o[0]]; let i = 0; while (i < o.length - 1) { let j = i + 1; while (j + 1 < o.length && j - i < 24) { const A = o[i], B = o[j + 1], dx = B.X - A.X, dz = B.Y - A.Y, l = Math.hypot(dx, dz) || 1; let ok = l < 12000; for (let q = i + 1; q <= j && ok; q++) { const t = (o[q].X - A.X) * dx + (o[q].Y - A.Y) * dz; if (t < 0 || t > l * l || Math.abs((o[q].X - A.X) * dz - (o[q].Y - A.Y) * dx) / l > tol) ok = false; } if (!ok) break; j++; } r.push(o[j]); i = j; }
  return r; };

/** 도형 → 삼각형 그물. yf(x,z) 높이, 삼각형 변은 L m 아래로 나눔. wall > 0 이면 둘레 전체에 그만큼 내려가는 옆면 */
export function mesh(paths, yf, { L = 4, wall = 0, uv = 8, wallUp = 0 } = {}) {
  let tp = paths.map(tidy).filter((p) => p.length > 2); const sw = wide([tp]); if (sw) tp = flip(tp); const tree = new C.PolyTree(), c = new C.Clipper(); c.AddPaths(order(tp), PT.ptSubject, true); c.Execute(CT.ctUnion, tree, NZ, NZ);
  const ex = C.JS.PolyTreeToExPolygons(tree), P = [], I = [], W = [], WI = [], id = new Map();
  const vid = (x, z) => { const k = Math.round(x * S) + ',' + Math.round(z * S); let v = id.get(k); if (v === undefined) { v = P.length / 3; id.set(k, v); P.push(x, yf(x, z), z); } return v; };
  const len = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]), mid = (a, b) => { if (a > b) { const t = a; a = b; b = t; } return vid((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); };
  const push = (a, b, d) => { /* 앞면이 위로 */ const cr = (P[b * 3] - P[a * 3]) * (P[d * 3 + 2] - P[a * 3 + 2]) - (P[b * 3 + 2] - P[a * 3 + 2]) * (P[d * 3] - P[a * 3]); if (Math.abs(cr) < 1e-7) return; if (cr > 0) I.push(a, d, b); else I.push(a, b, d); };
  /* 가장 긴 변부터 하나씩 반으로: L 보다 긴 변은 어느 쪽 삼각형에서 보든 결국 같은 가운데 점에서 나뉘므로 이웃과 늘 맞물림 */
  const split = (a, b, d, dep) => { const x = len(a, b), y = len(b, d), z = len(d, a); if (dep > 40 || Math.max(x, y, z) <= L) return push(a, b, d);
    if (x >= y && x >= z) { const m = mid(a, b); split(a, m, d, dep + 1); split(m, b, d, dep + 1); } else if (y >= z) { const m = mid(b, d); split(a, b, m, dep + 1); split(a, m, d, dep + 1); } else { const m = mid(d, a); split(a, b, m, dep + 1); split(m, b, d, dep + 1); } };
  const edge = (a, b, dep = 0) => { if (len(a, b) > L && dep < 14) { const m = mid(a, b); edge(a, m, dep + 1); edge(m, b, dep + 1); return; } const k = W.length / 3; for (const v of [a, b]) { W.push(P[v * 3], P[v * 3 + 1] + wallUp, P[v * 3 + 2], P[v * 3], P[v * 3 + 1] - wall, P[v * 3 + 2]); } WI.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); };
  for (const e of ex) { const f = (p) => p.map((q) => sw ? new THREE.Vector2(q.Y / S, q.X / S) : new THREE.Vector2(q.X / S, q.Y / S)), o = f(e.outer), h = e.holes.map(f), all = [o, ...h].flat(); let T; try { T = THREE.ShapeUtils.triangulateShape(o, h); } catch (_) { continue; }
    const V = all.map((q) => vid(q.x, q.y)); for (const [a, b, d] of T) split(V[a], V[b], V[d], 0);
    if (wall) for (const r of [o, ...h]) for (let k = 0; k < r.length; k++) { const q = r[(k + 1) % r.length]; edge(vid(r[k].x, r[k].y), vid(q.x, q.y)); } }
  const U = []; for (let k = 0; k < P.length; k += 3) U.push(P[k] / uv, P[k + 2] / uv);
  return { P, I, U, W, WI };
}
export function geo(P, I, U) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
/** 점이 도형 안이나 둘레(3 mm 안)에 있는지 */
export const near = (p, v) => { if (C.Clipper.PointInPolygon(v, p)) return true; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], dx = b.X - a.X, dy = b.Y - a.Y, t = Math.max(0, Math.min(1, ((v.X - a.X) * dx + (v.Y - a.Y) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(v.X - a.X - dx * t, v.Y - a.Y - dy * t) < 3) return true; } return false; };
export const inside = (A, x, z) => { let w = 0; const p = { X: x * S, Y: z * S }; for (const q of A) if (C.Clipper.PointInPolygon(p, q)) w += C.Clipper.Area(q) > 0 ? 1 : -1; return w > 0; };

/** 코스 길 면 도형. off(i, 쪽) 만큼 바깥(+)·안(−) */
export function courseStrip(path, roadHalf, off, sides = [1, -1], from = null, only = null) { const out = [], n = path.n, N = (i) => { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), sx = path.z[b] - path.z[a], sz = -(path.x[b] - path.x[a]), l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l]; };
  const pt = (i, sg, o) => { const [sx, sz] = N(i); return [path.x[i] + sx * sg * o, path.z[i] + sz * sg * o]; }, hw = (i) => roadHalf + (path.extra ? path.extra[i] : 0);
  for (let i = 0; i < n; i++) { if (only && !(only(i) && only(i + 1))) continue; for (const sg of sides) { const a = off(i, sg), b = off(i + 1, sg); if (a === null || b === null) continue; const q = [from ? pt(i, sg, hw(i) + from(i, sg)) : [path.x[i], path.z[i]], pt(i, sg, hw(i) + a), pt(i + 1, sg, hw(i + 1) + b), from ? pt(i + 1, sg, hw(i + 1) + from(i + 1, sg)) : [path.x[i + 1], path.z[i + 1]]]; out.push(poly(q)); } }
  return union(grow(union(out), 0.004)); }
/** 코스 길 높이(점과 점 사이를 이어 읽음) */
export const courseY = (path, x, z, nr = path.nearest(x, z)) => { let bd = 1e9, y = path.y[nr.i]; for (const j of [nr.i - 1, nr.i]) { if (j < 0 || j >= path.n) continue; const dx = path.x[j + 1] - path.x[j], dz = path.z[j + 1] - path.z[j], t = Math.max(0, Math.min(1, ((x - path.x[j]) * dx + (z - path.z[j]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - path.x[j] - dx * t, z - path.z[j] - dz * t); if (d < bd) { bd = d; y = path.y[j] + (path.y[j + 1] - path.y[j]) * t; } } return y; };
/** 도형 안의 1 m 칸을 모두 찾음(가로줄마다 변과 만나는 자리로 채움) */
export function cells(A, add) { const rows = new Map(); for (const p of A) for (let k = 0; k < p.length; k++) { let a = p[k], b = p[(k + 1) % p.length], w = 1; if (a.Y === b.Y) continue; if (a.Y > b.Y) { const t = a; a = b; b = t; w = -1; } for (let r = Math.ceil(a.Y / S - 0.5); (r + 0.5) * S < b.Y; r++) { const x = (a.X + (b.X - a.X) * ((r + 0.5) * S - a.Y) / (b.Y - a.Y)) / S; let L = rows.get(r); if (!L) rows.set(r, L = []); L.push([x, w]); } }
  for (const [r, L] of rows) { L.sort((a, b) => a[0] - b[0]); let w = 0; for (let k = 0; k < L.length - 1; k++) { w += L[k][1]; if (w) for (let c = Math.ceil(L[k][0] - 0.5); c + 0.5 < L[k + 1][0]; c++) add(c, r); } } }
