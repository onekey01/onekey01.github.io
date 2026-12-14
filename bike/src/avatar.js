// 아바타 (2026-11-27 무무 님 결정: VRoid CC0 모델 — 마비노기처럼 꾸밀 수 있는 애니풍 사람)
// 모델: bike/avatar/*.glb = VRoid Studio 초기판의 CC0 모델(Base_Male·Base_Female·HairSample_*)을 tools/avatar/shrink_vrm.py 로 가볍게 줄인 것
// 하는 일: 모델을 자전거 크기에 맞추고, 매 프레임 뼈대를 굽혀 안장에 앉아 핸들을 잡고 페달을 밟게 함 (rider.js 의 도형 사람을 대신함)
// 좌표: 모두 「상자(box)」 좌표 = rider.body 좌표 (앞 = +z, 위 = +y). 모델 뼈는 쉬는 자세에서 회전이 없어 방향 계산이 단순함
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Xax = V(1, 0, 0), Zf = V(0, 0, 1);
const rad = Math.PI / 180;
/** 두 마디 IK: a(시작)에서 c(끝)까지, 길이 l1·l2, pole 쪽으로 굽음 → 가운데 관절 (rider.js 와 같은 식) */
function ik(a, c, l1, l2, pole) {
  const d = new THREE.Vector3().subVectors(c, a), dist = Math.min(d.length(), l1 + l2 - 1e-4); d.normalize();
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d))).normalize();
  return a.clone().addScaledVector(d, x).addScaledVector(p, h);
}
const bn = (part, side) => `J_Bip_${side || 'C'}_${part}`;

// 얼굴 조절 값(모프) 이름 → 번호. 모델마다 순서가 달라 원본 VRM 의 targetNames 에서 옮김 (가볍게 줄인 .glb 에는 이름이 안 남음)
const MORPH_NAMES = {
  m1: 'ALL_Neutral ALL_Fun ALL_Sorrow ALL_Angry ALL_Joy ALL_Surprised BRW_Fun BRW_Sorrow BRW_Angry BRW_Joy BRW_Surprised EYE_Close EYE_Close_R EYE_Close_L EYE_Fun EYE_Joy EYE_Joy_R EYE_Joy_L EYE_Angry EYE_Sorrow EYE_Surprised EYE_Spread EYE_Iris_Hide EYE_Highlight_Hide MTH_Natural MTH_Close MTH_Up MTH_Down MTH_A MTH_I MTH_U MTH_E MTH_O MTH_Angry MTH_Fun MTH_Joy MTH_Sorrow MTH_Surprised',
  f1: 'ALL_Neutral ALL_Angry ALL_Fun ALL_Joy ALL_Sorrow ALL_Surprised BRW_Angry BRW_Fun BRW_Joy BRW_Sorrow BRW_Surprised EYE_Natural EYE_Angry EYE_Close EYE_Close_R EYE_Close_L EYE_Fun EYE_Joy EYE_Joy_R EYE_Joy_L EYE_Sorrow EYE_Surprised EYE_Spread EYE_Iris_Hide EYE_Highlight_Hide EYE_Extra MTH_Up MTH_Down MTH_Angry MTH_Neutral MTH_Fun MTH_Joy MTH_Sorrow MTH_Surprised MTH_SkinFung MTH_SkinFung_R MTH_SkinFung_L MTH_A MTH_I MTH_U MTH_E MTH_O',
};
const PROC_HAIR = ['buzz', 'bald', 'pony', 'bun']; // 코드로 만드는 머리 모양 (파일 없음)
const hairCache = {};
/** 헤어스타일 파일 불러오기 (한 번 받은 것은 담아 둠) */
export function loadHair(id) {
  return (hairCache[id] ||= new Promise((ok, no) => new GLTFLoader().load(`avatar/${id}.glb`, (g) => { g.scene.userData.face = g.parser.json.extras.face; ok(g.scene); }, undefined, no)));
}
/** 여자 모델 발을 남자 발로 (2026-12-09 무무 님: 「발은 남자랑 똑같이 해줘. 자전거를 타는데 힐을 신진 않을꺼잖아. 여자모델과 남자모델의 차이는 가슴, 골반, 헤어스타일 정도면 충분」 — 1안 「남자 발 모양을 여자에게 옮겨 쓰기」)
 *  여자 발은 굽 신발용(뒤꿈치가 들리고 뒤꿈치 쪽 맨살 면이 없음)이라, 남자 모델에서 떼어 둔 발목 아래 발(avatar/foot_m1.json: 꼭짓점·면·뼈 무게, tools 로 뽑음)을
 *  여자 발목 자리로 옮기고 발 길이 비율로 줄여 붙이고, 여자 발목 아래 맨살 면은 숨김. 피부 그림 자리(UV)는 가장 가까운 여자 발 꼭짓점 것을 빌려 살색·피부색 바꾸기가 그대로 먹음 */
function transplantFeet(vrm, F) {
  const bodies = []; vrm.scene.traverse((o) => { if (o.isSkinnedMesh && /Body_00_SKIN/.test([].concat(o.material)[0].name)) bodies.push(o); }); if (!bodies.length) return;
  let body = bodies[0], best = -1; for (const b of bodies) { const P = b.geometry.attributes.position, I = b.geometry.index; let c = 0; for (let t = 0; t < I.count; t += 3) if (P.getY(I.getX(t)) < 0.1 && P.getY(I.getX(t + 1)) < 0.1 && P.getY(I.getX(t + 2)) < 0.1) c++; if (c > best) { best = c; body = b; } }
  const sk = body.skeleton, bi = (n) => sk.bones.findIndex((b) => b.name === n), bp = (n) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[bi(n)]).invert());
  const ank = { L: bp('J_Bip_L_Foot'), R: bp('J_Bip_R_Foot') }, toe = { L: bp('J_Bip_L_ToeBase'), R: bp('J_Bip_R_ToeBase') };
  const lenF = ank.L.distanceTo(toe.L), lenM = Math.hypot(F.toe.L[0] - F.ank.L[0], F.toe.L[1] - F.ank.L[1], F.toe.L[2] - F.ank.L[2]), k = lenF / lenM;
  const G = body.geometry, P = G.attributes.position, UV = G.attributes.uv, CUT = Math.min(ank.L.y, ank.R.y) - 0.012;
  // 여자 발목 아래 맨살 면 숨김 (모든 맨살 조각에서)
  const fv = []; for (let i = 0; i < P.count; i++) if (P.getY(i) < CUT + 0.03 && Math.abs(P.getX(i)) > 0.008) fv.push(i);
  for (const b of bodies) { const Gb = b.geometry, Pb = Gb.attributes.position, I = Gb.index, keep = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (v.some((i) => Pb.getY(i) < CUT && Math.abs(Pb.getX(i)) > 0.008)) continue; /* 2026-12-14: 하나라도 발목 아래면 숨김 — 「모두」일 때는 걸친 세모의 아랫부분이 발 겉면과 겹쳐 이음매에 선이 보였음 */ keep.push(...v); } Gb.setIndex(keep); }
  // 남자 발을 여자 발목 자리로
  const n = F.pos.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(F.nor), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = F.pos[i * 3], s = x < 0 ? 'L' : 'R', mA = F.ank[s], fA = ank[s];
    pos[i * 3] = fA.x + (x - mA[0]) * k; pos[i * 3 + 1] = F.pos[i * 3 + 1] * (fA.y / mA[1]); /* 높이는 바닥(0)~발목을 맞춤 — 발목 기준으로만 줄였더니 발바닥이 4 cm 떠 고무신 테가 어긋났음 */ pos[i * 3 + 2] = fA.z + (F.pos[i * 3 + 2] - mA[2]) * k;
    let bd = 1e9, bj = fv[0]; for (const j of fv) { const d = (P.getX(j) - pos[i * 3]) ** 2 + (P.getY(j) - pos[i * 3 + 1]) ** 2 + (P.getZ(j) - pos[i * 3 + 2]) ** 2; if (d < bd) { bd = d; bj = j; } }
    if (UV && bj !== undefined) { uv[i * 2] = UV.getX(bj); uv[i * 2 + 1] = UV.getY(bj); }
    F.bones[i].forEach((bn2, j) => { if (j < 4) { si[i * 4 + j] = Math.max(0, bi(bn2)); sw[i * 4 + j] = F.wts[i][j]; } }); }
  const ex = { p: [], n: [], s: [], w: [], t: [], u: [] }; /* 이음 띠 꼭짓점·면 */
  /* 발목 잇기 (2026-12-09 21:30 무무 님 「발목이 끊긴게 보이는데?」): 남자 발 윗가장자리(열린 고리)를 여자 다리 아랫가장자리 고리에 각도별로 그대로 붙이고(자리·면 방향·뼈 가중치 모두),
     그 아래 3.5 cm 는 점점 덜 옮겨 매끈하게 이음. 처음엔 크기만 맞춰 겹쳐 두어 둘레·면 방향이 달라 끊긴 금이 보였음 */
  { const keepB = body.geometry.index, PB = body.geometry.attributes.position, NB = body.geometry.attributes.normal, SIB = body.geometry.attributes.skinIndex, SWB = body.geometry.attributes.skinWeight;
    const wk = (x, y, z) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
    const bnd = (getP, idxArr, pick) => { const id = new Map(), rep = []; const gid = (i) => { const k = wk(...getP(i)); if (!id.has(k)) { id.set(k, rep.length); rep.push(i); } return id.get(k); };
      const ec = new Map(); for (let t = 0; t < idxArr.length; t += 3) { const v = [idxArr[t], idxArr[t + 1], idxArr[t + 2]]; if (!v.every(pick)) continue; const g3 = v.map(gid); for (const [x, y] of [[g3[0], g3[1]], [g3[1], g3[2]], [g3[2], g3[0]]]) { const k = x < y ? x + ',' + y : y + ',' + x; ec.set(k, (ec.get(k) || 0) + 1); } }
      const out = new Set(); for (const [k, c] of ec) if (c === 1) for (const g4 of k.split(',')) out.add(rep[+g4]); return [...out]; };
    const ringIn = [], fIdx = keepB.array, fGet = (i) => [PB.getX(i), PB.getY(i), PB.getZ(i)], mIdx = F.idx, mGet = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (const s of ['L', 'R']) { const sg = s === 'L' ? -1 : 1, side = (x) => Math.sign(x) === sg;
      const fb = bnd(fGet, fIdx, (i) => side(PB.getX(i)) && PB.getY(i) < CUT + 0.1).filter((i) => PB.getY(i) < CUT + 0.065); /* 2026-12-14: 걸친 세모를 숨겨 다리 아랫가장자리가 CUT 위 0~6 cm 로 올라감 → 고리를 그만큼 넓게 찾음(전 값이면 고리 일부가 빠져 이음 띠에 실금 — 어두운 피부에서 흰 점으로 보였음) */
      const mb = bnd(mGet, mIdx, (i) => side(pos[i * 3])).filter((i) => pos[i * 3 + 1] > CUT - 0.03);
      if (fb.length < 6 || mb.length < 6) continue;
      const ctr = (arr, g5) => arr.reduce((c, i) => { const q = g5(i); c[0] += q[0] / arr.length; c[1] += q[1] / arr.length; c[2] += q[2] / arr.length; return c; }, [0, 0, 0]);
      const cf = ctr(fb, fGet), cm = ctr(mb, mGet), ang = (q, c) => Math.atan2(q[0] - c[0], q[2] - c[2]);
      const near = (list, g5, c, an) => { let b = list[0], bd = 9; for (const i of list) { let d = Math.abs(ang(g5(i), c) - an); if (d > Math.PI) d = 2 * Math.PI - d; if (d < bd) { bd = d; b = i; } } return b; };
      const topY = Math.max(...mb.map((i) => pos[i * 3 + 1])), BAND = 0.05;
      ringIn.push([fb, cf, mb, cm]);
      /* 각도별 고리 모양(반지름·높이)을 이웃 두 점 사이로 고르게 이어 씀 — 가장 가까운 꼭짓점 하나에 맞추니 계단처럼 꺾여 발목 옆선이 패어 보였음 */
      const prof = (list, g5, c) => { const seen = new Set(); return list.map((i) => g5(i)).filter((q) => { const k = wk(...q); if (seen.has(k)) return false; seen.add(k); return true; })
        .map((q) => ({ a: Math.atan2(q[0] - c[0], q[2] - c[2]), r: Math.hypot(q[0] - c[0], q[2] - c[2]), y: q[1] })).sort((x, y) => x.a - y.a); };
      const at = (pr, t) => { const L2 = pr.length; let j = pr.findIndex((q) => q.a > t); if (j < 0) j = 0; const b = pr[j], a2 = pr[(j - 1 + L2) % L2]; let span = b.a - a2.a; if (span <= 0) span += 2 * Math.PI; let d = t - a2.a; if (d < 0) d += 2 * Math.PI; const u = Math.min(1, d / span); return { r: a2.r + (b.r - a2.r) * u, y: a2.y + (b.y - a2.y) * u }; };
      const pf = prof(fb, fGet, cf), pm = prof(mb, mGet, cm);
      for (let i = 0; i < n; i++) { if (!side(pos[i * 3])) continue; const y = pos[i * 3 + 1], isB = mb.includes(i), w = isB ? 1 : THREE.MathUtils.smoothstep(y, topY - BAND, topY); if (w <= 0) continue;
        const t = Math.atan2(pos[i * 3] - cm[0], pos[i * 3 + 2] - cm[2]), r = Math.hypot(pos[i * 3] - cm[0], pos[i * 3 + 2] - cm[2]), F2 = at(pf, t), M2 = at(pm, t);
        const nr = isB ? F2.r : r * (1 + w * (F2.r / (M2.r || 1) - 1)), cx = cm[0] + (cf[0] - cm[0]) * w, cz = cm[2] + (cf[2] - cm[2]) * w;
        pos[i * 3] = cx + Math.sin(t) * nr; pos[i * 3 + 2] = cz + Math.cos(t) * nr; pos[i * 3 + 1] = isB ? F2.y : y + w * (F2.y - M2.y);
        const jf = near(fb, fGet, cf, t); for (let d = 0; d < 3; d++) nor[i * 3 + d] = nor[i * 3 + d] * (1 - w) + NB.getComponent(jf, d) * w; if (UV) { uv[i * 2] = UV.getX(jf); uv[i * 2 + 1] = UV.getY(jf); } /* 2026-12-14: 이음 띠의 발 꼭짓점 그림 자리 = 붙는 다리 꼭짓점 자리(외곽선 굵기 0) — 발 외곽선이 이음매에 짧은 선으로 남았음 */
        if (w > 0.6) for (let q = 0; q < 4; q++) { si[i * 4 + q] = SIB.getComponent(jf, q); sw[i * 4 + q] = SWB.getComponent(jf, q); } } }
    /* 이음 띠: 다리 아랫가장자리 고리와 발 윗가장자리 고리를 각도 순으로 세모 띠로 꿰맴 — 맞대기만 하니 꼭짓점 수가 달라 생긴 틈으로 외곽선이 비쳐 붉은 금이 보였음.
       (다리를 안으로 밀어 숨기는 방법은 옆에서 보면 발목이 잘록하게 패어 뺌) */
    for (const [fb, cf, mb, cm] of ringIn) { const uq = (arr, g5) => { const seen = new Set(); return arr.filter((i) => { const k = wk(...g5(i)); if (seen.has(k)) return false; seen.add(k); return true; }); };
      const A = uq(fb, fGet).map((i) => ({ i, a: Math.atan2(PB.getX(i) - cf[0], PB.getZ(i) - cf[2]) })).sort((x, y) => x.a - y.a), B = uq(mb, mGet).map((i) => ({ i, a: Math.atan2(pos[i * 3] - cf[0], pos[i * 3 + 2] - cf[2]) })).sort((x, y) => x.a - y.a);
      const base = n + ex.p.length / 3; for (const q of A) { ex.p.push(PB.getX(q.i), PB.getY(q.i), PB.getZ(q.i)); ex.n.push(NB.getX(q.i), NB.getY(q.i), NB.getZ(q.i)); ex.u.push(UV ? UV.getX(q.i) : 0, UV ? UV.getY(q.i) : 0); /* 이음 띠 그림 자리 = 그 다리 꼭짓점 자리(외곽선 굵기 0 인 곳) — 전에는 (0,0) */ for (let k = 0; k < 4; k++) { ex.s.push(SIB.getComponent(q.i, k)); ex.w.push(SWB.getComponent(q.i, k)); } }
      let ia = 0, ib = 0; const LA = A.length, LB = B.length, va = (k) => base + (k % LA), vb = (k) => B[k % LB].i, an = (arr, k) => arr[k % arr.length].a + 2 * Math.PI * Math.floor(k / arr.length);
      const tri = (x, y, z) => { const P3 = (v) => v < n ? [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]] : ex.p.slice((v - n) * 3, (v - n) * 3 + 3), p1 = P3(x), p2 = P3(y), p3 = P3(z);
        const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2], vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2], nx = uy * vz - uz * vy, nz = ux * vy - uy * vx, ox = p1[0] - cf[0], oz = p1[2] - cf[2];
        if (nx * ox + nz * oz < 0) ex.t.push(x, z, y); else ex.t.push(x, y, z); };
      while (ia < LA || ib < LB) { if (ib >= LB || (ia < LA && an(A, ia + 1) < an(B, ib + 1))) { tri(va(ia), va(ia + 1), vb(ib)); ia++; } else { tri(va(ia), vb(ib + 1), vb(ib)); ib++; } } } }
  /* 발목 옅은 선 (2026-12-14, 12-09 「남은 것: 아주 가까이 보면 발목에 머리카락 굵기 선」): 원인 = 다리 아랫가장자리 2 cm 띠의 피부 그림에 어두운 줄(원래 모델 그림의 발목 주름)이 있음.
     그림을 빼고 찍으면 선이 사라지고, 외곽선·발 그물을 빼도 남는 것으로 확인. → 그 띠 꼭짓점의 그림 자리를 바로 위(+2.5~4.5 cm) 같은 각도 꼭짓점의 자리로 바꿔 발 색(같은 높이에서 뽑음)과 이어지게.
     그림 섬이 갈리는 자리(다리 뒤 이음매)에서 다른 섬 자리를 집으면 그림이 찢어지므로, 그림 자리가 가까운(0.06 안) 꼭짓점만 고름 */
  if (UV) { const lo = CUT + 0.022, h1 = CUT + 0.025, h2 = CUT + 0.045;
    for (const sg of [-1, 1]) { const src = [], dst = [];
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); if (Math.sign(x) !== sg || Math.abs(x) < 0.008) continue; if (y >= CUT - 0.08 && y < lo) dst.push(i); else if (y >= h1 && y < h2) src.push(i); }
      if (!src.length) continue; let cx = 0, cz = 0; for (const j of src) { cx += P.getX(j) / src.length; cz += P.getZ(j) / src.length; }
      const an = (i) => Math.atan2(P.getX(i) - cx, P.getZ(i) - cz);
      for (const i of dst) { const a = an(i); let bj = -1, bd = 9; for (const j of src) { if (Math.hypot(UV.getX(j) - UV.getX(i), UV.getY(j) - UV.getY(i)) > 0.06) continue; let d = Math.abs(an(j) - a); if (d > Math.PI) d = 2 * Math.PI - d; d += (P.getY(j) - h1) * 2; if (d < bd) { bd = d; bj = j; } }
        if (bj >= 0) UV.setXY(i, UV.getX(bj), UV.getY(bj)); } }
    UV.needsUpdate = true; }
  /* 발목 외곽선 끄기: 다리 아랫가장자리(열린 가장자리)는 외곽선 껍질 안쪽이 붉은 금으로 비쳤음 → 그 자리 피부 그림 좌표에만 외곽선 굵기 0 (outlineWidthMultiplyTexture) */
  try { const om = [].concat(body.material).find((m) => /Outline/.test(m.name) && 'outlineWidthMultiplyTexture' in m); if (om && UV) { const S2 = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S2; const x3 = cv.getContext('2d'); x3.fillStyle = '#fff'; x3.fillRect(0, 0, S2, S2); x3.fillStyle = '#000';
      if (om.outlineWidthMultiplyTexture?.image) x3.drawImage(om.outlineWidthMultiplyTexture.image, 0, 0, S2, S2);
      { const vs = []; for (const b of bodies) { const Pb = b.geometry.attributes.position, Ub = b.geometry.attributes.uv; if (!Ub) continue; for (let i = 0; i < Pb.count; i++) { const y = Pb.getY(i); if (y < CUT + 0.2 && y > CUT - 0.08 && Math.abs(Pb.getX(i)) > 0.008) vs.push([y, Ub.getX(i), Ub.getY(i)]); } } vs.sort((a, b) => b[0] - a[0]);
        /* 2026-12-14: 발 외곽선을 끈 대신 다리 외곽선을 이음매(+8 cm 까지)에서 0, +18 cm 에서 원래 굵기로 점점 — 딱 끊으면 발목 옆 윤곽에 턱이 보였음. 높은 데서부터 칠해 아래(가는 값)가 덮음.
           맨살 그물이 여러 조각(Bodybaked·_1~_5)이라 모든 조각의 발목 꼭짓점을 칠하고 모든 조각 외곽선에 씀(전에는 한 조각만 바꿔 다른 조각의 외곽선이 발목에 남았음) */
        for (const [y, u, v0] of vs) { const k = THREE.MathUtils.clamp((y - CUT - 0.08) / 0.1, 0, 1), v = Math.round(255 * k * k * (3 - 2 * k)); x3.fillStyle = `rgb(${v},${v},${v})`; x3.beginPath(); x3.arc(u * S2, v0 * S2, 7, 0, 7); x3.fill(); } }
      const tx = new THREE.CanvasTexture(cv); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; for (const b of bodies) for (const m2 of [].concat(b.material)) if (/Outline/.test(m2.name) && 'outlineWidthMultiplyTexture' in m2) { m2.outlineWidthMultiplyTexture = tx; m2.needsUpdate = true; } } } catch (e) { console.warn('[feet outline]', e); }
  const cat = (A2, B2, T) => { const o = new T(A2.length + B2.length); o.set(A2); o.set(B2, A2.length); return o; }, ne = ex.p.length / 3;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cat(pos, ex.p, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(nor, ex.n, Float32Array), 3)); if (UV) g.setAttribute('uv', new THREE.BufferAttribute(cat(uv, ex.u, Float32Array), 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(cat(si, ex.s, Uint16Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cat(sw, ex.w, Float32Array), 4)); const IDX = F.idx.concat(ex.t); g.setIndex(IDX); if (Array.isArray(body.material)) body.material.forEach((mm, mi) => { if (!/Outline/.test(mm.name)) g.addGroup(0, IDX.length, mi); }); /* 2026-12-14: 발 그물에는 외곽선을 그리지 않음 — 이음 띠·발목의 꺾인 면에서 외곽선 껍질이 비쳐 발목에 짧은 선이 여러 개 보였음(발 외곽선만 끄면 사라짐을 확인). 대신 다리 외곽선이 이음매 쪽으로 점점 가늘어지게(아래) */ /* 만화풍 재질은 [몸, 외곽선] 두 개 — 묶음이 없으면 안 그려짐 */
  /* 살색: 남자 발 면에 여자 피부 그림 자리를 빌리면 얼룩덜룩(그림 이음매·다른 부위 색)했음 → 정강이 피부 그림의 색 한 가지로 칠함. 피부색 바꾸기는 applyLook 에서 이 색에 곱함 */
  let base = new THREE.Color(0xf2d3c0); try { const mm = [].concat(body.material)[0], im = mm.map?.image; if (im && UV) { let sj = -1; for (let i = 0; i < P.count; i++) if (P.getY(i) > CUT + 0.015 && P.getY(i) < CUT + 0.04 && Math.abs(P.getX(i)) > 0.03) { sj = i; break; } /* 발목 바로 위 피부 색 — 정강이 색을 쓰니 이음매에서 밝기가 달라 금처럼 보였음 */
      const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x2 = cv.getContext('2d'); x2.drawImage(im, 0, 0); const px = Math.floor(UV.getX(sj) * im.width), py = Math.floor((mm.map.flipY ? 1 - UV.getY(sj) : UV.getY(sj)) * im.height), d = x2.getImageData(px - 2, py - 2, 5, 5).data;
      let r = 0, gg = 0, b2 = 0; for (let q = 0; q < d.length; q += 4) { r += d[q]; gg += d[q + 1]; b2 += d[q + 2]; } const c = d.length / 4; base = new THREE.Color().setRGB(r / c / 255, gg / c / 255, b2 / c / 255, THREE.SRGBColorSpace); } } catch (e) { console.warn('[feet]', e); }
  const mats = [].concat(body.material).map((mm) => { const c = mm.clone(); c.name = mm.name.replace('_SKIN', '_FEETM'); if ('map' in c && !/Outline/.test(mm.name)) { c.map = null; c.shadeMultiplyTexture = null; } c.userData.feetBase = base.clone(); c.color?.copy(base); c.shadeColorFactor?.copy(base).multiplyScalar(0.82); return c; });
  const m = new THREE.SkinnedMesh(g, Array.isArray(body.material) ? mats : mats[0]); m.name = 'Bodybaked_feetM'; m.bind(sk, body.bindMatrix); m.frustumCulled = false; m.castShadow = true; body.parent.add(m);
}
export function loadAvatar(url) {
  const L = new GLTFLoader(); L.register((p) => new VRMLoaderPlugin(p));
  const t0 = performance.now();
  const id0 = url.match(/(\w+)\.glb/)?.[1], js = (f) => fetch(url.replace(/\w+\.glb$/, f)).then((r) => r.json()).catch(() => null), footP = js('foot_m1.json'), gomuP = js('gomu_m1.json');
  return new Promise((ok, no) => L.load(url, async (g) => { try { const foot = await footP, gomu = await gomuP; if (foot && id0 === 'f1') transplantFeet(g.userData.vrm, foot); /* 여자 모델에 남자 발(아래 transplantFeet) */
    if (foot && gomu) g.userData.vrm.scene.userData.gomuJ = [gomu, foot];
    const t1 = performance.now(), a = new Avatar(g.userData.vrm); if (foot && gomu) a.addGomusin(gomu, foot); a.modelId = url.match(/(\w+)\.glb/)?.[1]; a.ownHair = { m1: 'hair1', f1: 'hair3' }[a.modelId]; /* 이 모델의 원래 머리와 같은 헤어스타일 번호 */ a.loadMs = [Math.round(t1 - t0), Math.round(performance.now() - t1)]; ok(a); } catch (e) { no(e); } }, undefined, no)); // loadMs: [받기·읽기, 몸 맞추기·옷·헬멧] (느린 기기 점검용)
}

export class Avatar {
  static GESTURES = [['idle', 4], ['cross', 4.5], ['idle', 3.5], ['stretch', 3.2], ['idle', 4], ['hips', 4]]; // [몸짓, 초]
  constructor(vrm) {
    this.vrm = vrm; VRMUtils.rotateVRM0(vrm); // VRM 0.x 는 뒤(-z)를 보고 있어 돌려 세움
    this.box = new THREE.Group(); this.box.add(vrm.scene);
    const B = this.B = {}; this.headParts = [];
    vrm.scene.traverse((o) => { if (/^J_/.test(o.name)) B[o.name] = o; o.frustumCulled = false; // 뼈로 크게 움직여서 시야 판정이 틀어짐
      if (o.isMesh) { o.castShadow = true; }
      if (/^(Face|Hair)/.test(o.name)) this.headParts.push(o); });
    this.bindLocal = new Map(); for (const bo of Object.values(B)) this.bindLocal.set(bo, { q: bo.quaternion.clone(), p: bo.position.clone() }); // 묶음 자세 (체형을 바꿀 때 되돌릴 기준)
    this.shape = { fat: 1, sh: 1, leg: 1, head: 1 }; this.bindP0 = new Map(); this.measure();
    this.makeOutfit(); this.makeHelmet(); this.makeGoggles(); this.makeShoes(); this.setColors({ shirt: 0xf2f2f2, shorts: 0x2b3a55 }); // 캐릭터를 만들기 전의 임시 색 (흰 티 + 남색 바지)
    // 기본 옷(무지 반팔티 + 무지 반바지)을 몸에서 만들어 입힘 — 모델의 원래 옷은 숨김
    this.scale = 1; this.blinkT = 2; this.EYE = [0.24, -0.06]; this.fpPitch = 20; // 1인칭: 눈 자리(머리뼈에서 위·앞, m)와 숙이는 각도(°)
  }
  /** 기본 옷 만들기 (2026-11-27 무무 님 결정: 무지 반팔티 + 무지 반바지, 색은 캐릭터 만들 때 고름)
   *  방법: 맨몸(피부) 표면에서 상체·위팔 절반(티), 골반·허벅지(바지)의 삼각형을 골라 몇 mm 띄운 껍데기를 만듦.
   *  몸과 같은 뼈·가중치를 쓰므로 페달을 밟거나 체형을 바꿔도 옷이 몸을 따라감. 모델의 원래 옷(Tops·Bottoms·넥타이 등 장식)은 숨기고 신발은 둠.
   *  기준점은 모델의 뼈 위치(묶음 자세)에서 재므로 다른 모델(여성 등)에도 그대로 씀 */
  makeOutfit() {
    const skins = [], hide = [], shoeSrc = []; /* shoeSrc: 고무신 껍데기는 원래 신발 면에서도 뜸 — 여자 모델은 뒤꿈치 쪽 발이 신발 면에만 있어 맨살 면만 쓰면 뒤꿈치가 빠졌음 */
    this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const n = [].concat(o.material)[0].name;
      if (/Body_00_(SKIN|FEETM)/.test(n)) skins.push(o); /* FEETM: 여자 모델에 옮겨 붙인 남자 발 */ else if (/(Tops|Bottoms|Accessory)/.test(n)) hide.push(o); else if (/Shoes/.test(n)) shoeSrc.push(o); });
    if (!skins.length) return;
    const tmpl = hide.find((o) => /Tops/.test([].concat(o.material)[0].name)) || skins[0]; // 옷감 재질의 본(만화풍 MToon + 외곽선)
    // 묶음 자세에서의 뼈 위치 (그물 좌표와 같은 공간)
    const sk = skins[0].skeleton, bp = {};
    sk.bones.forEach((b, i) => { bp[b.name] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); });
    const g = (n) => bp[`J_Bip_${n}`], hipsY = g('C_Hips').y, kneeY = g('L_LowerLeg').y, legY = g('L_UpperLeg').y, neck = g('C_Neck');
    const gomuSole = new Map(), footZ = g('L_Foot').z, toeF = Math.abs(g('L_ToeBase').z - g('L_Foot').z); /* 고무신: 발목·발가락뼈 앞뒤 자리 */
    let heelLift = 9; for (const sm of skins) { const P = sm.geometry.attributes.position, fx = Math.abs(g('L_Foot').x), fr = Math.sign(g('L_ToeBase').z - g('L_Foot').z) || -1; /* 뒤꿈치 발바닥 높이 */
      for (let i = 0; i < P.count; i++) { if (Math.abs(Math.abs(P.getX(i)) - fx) < 0.04 && (P.getZ(i) - footZ) * fr < -0.035 && P.getY(i) < 0.15) heelLift = Math.min(heelLift, P.getY(i)); } } if (heelLift > 1) heelLift = 0;
    const soleY = new Map(); for (const sm of skins) { const P = sm.geometry.attributes.position, fx = Math.abs(g('L_Foot').x), fr = Math.sign(g('L_ToeBase').z - g('L_Foot').z) || -1; /* 고무신 테 높이의 기준: 발 앞뒤 자리(1cm 칸)마다 발바닥 높이 — 여자 모델은 뒤꿈치 발바닥이 6cm 높아 고정 높이로는 뒤꿈치가 드러났음 */
      for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)), y = P.getY(i); if (Math.abs(x - fx) > 0.06 || y > 0.15) continue; const k = Math.round((P.getZ(i) - footZ) * fr * 100); soleY.set(k, Math.min(soleY.get(k) ?? 9, y)); } }
    const soleAt = (z) => { const k = Math.round((z - footZ) * (Math.sign(g('L_ToeBase').z - g('L_Foot').z) || -1) * 100); let v = 9; for (let d = -1; d <= 1; d++) v = Math.min(v, soleY.get(k + d) ?? 9); return v > 1 ? 0 : v; };
    const hX = Math.abs(g('L_Hand').x), i2X = Math.abs((g('L_Index2') || g('L_Hand')).x), hY = g('L_Hand').y; /* 장갑(2026-12-08): 손목·검지 둘째 마디 */
    const shX = Math.abs(g('L_UpperArm').x), elX = Math.abs(g('L_LowerArm').x), front = Math.sign(g('L_ToeBase').z - g('L_Foot').z) || -1;
    const R = {
      shirt: (x, y, z) => { const ax = Math.abs(x); if (y < hipsY - 0.035) return false;
        if (ax > shX && y > neck.y - 0.25) return ax < shX + 0.48 * (elX - shX); // 반소매: 위팔 절반쯤 (팔 높이에서만 — 골반이 어깨보다 넓은 여자 모델은 옆구리 아래가 이 조건에 걸려 옷이 뚫렸음, 2026-11-28)
        if (y > neck.y + 0.01) return false; // 목뼈 위(목 살갗)는 뺌
        const r = Math.hypot(x - neck.x, z - neck.z), fr = (z - neck.z) * front > 0; // 둥근 목: 목 둘레를 둥글게 파고 앞을 조금 더 깊게
        return !(r < (fr ? 0.056 : 0.052) && y > neck.y - (fr ? 0.028 : 0.008)); },
        // ※ 2026-11-27: 처음엔 높이로만 잘라 어깨가 드러난 옷이 됨 → 목 둘레 원으로 팜. 고치면 목 가까이 사진(정면)을 꼭 다시 볼 것
      /* 장갑 (2026-12-08 아이템샵): 쉬는 자세(T자)에서 손은 어깨 높이 옆으로 뻗어 있어 x 로 가름. 반장갑 = 손목 ~ 손가락 둘째 마디(손끝은 드러남), 긴장갑 = 손목 ~ 손끝 */
      gloveHalf: (x, y) => { const ax = Math.abs(x); return ax > hX - 0.012 && ax < i2X + 0.004 && Math.abs(y - hY) < 0.09; },
      gloveLong: (x, y) => { const ax = Math.abs(x); return ax > hX - 0.022 && Math.abs(y - hY) < 0.1; },
      /* 검정 고무신 (2026-12-09, 무무 님 참고 사진): 발 겉면을 그대로 부풀린 고무 껍데기 — 발바닥·옆 테(높이 4.2 cm)와 발가락 덮개(발가락뼈 3 cm 뒤부터 앞)만, 발등~뒤꿈치 위는 트임(입구).
         발 단면을 재서 새로 빚는 방식은 슬리퍼·나막신처럼 되고 체격·모델마다 어긋났음 → 옷처럼 몸 겉면을 따르는 껍데기로 바꿈 */
      gomu: (x, y, z) => { const fz = (z - footZ) * front, k = Math.round(fz * 100); let b = 9; for (let d = -2; d <= 2; d++) b = Math.min(b, gomuSole.get(k + d) ?? 9); if (b > 1) return false; return y < b + 0.046 || (fz > toeF - 0.03 && y < b + 0.095); }, /* 테 높이 = 그 자리(1 cm 칸) 발바닥 + 4.6 cm — 발바닥은 지금 만드는 그 몸 조각에서 잼(아래 gomuSole). 여자 모델에 옮겨 붙인 발은 발바닥이 2 cm 높아 다른 조각 기준으로는 뒤꿈치 벽이 낮았음 */
      /* 3단계(2026-12-08 아이템샵): 사이클 저지 = 몸에 붙고(티보다 얇게 띄움) 소매가 조금 길고 목이 높은 크루넥 + 앞 지퍼 줄 / 빕숏 = 무릎 바로 위까지 내려오는 쫄바지(멜빵은 상의 속이라 안 보여 생략) */
      jersey: (x, y, z) => { const ax = Math.abs(x); if (y < hipsY - 0.035) return false; /* 밑단을 티보다 내렸더니 반바지가 비쳐 얼룩졌음 → 티와 같게 */
        if (ax > shX && y > neck.y - 0.25) return ax < shX + 0.6 * (elX - shX);
        if (y > neck.y + 0.01) return false; return !(Math.hypot(x - neck.x, z - neck.z) < 0.047 && y > neck.y - 0.004); },
      jerseyZip: (x, y, z) => Math.abs(x - neck.x) < 0.0045 && (z - neck.z) * front > 0 && y < neck.y - 0.002 && y > hipsY - 0.055 && Math.abs(x) < shX,
      bib: (x, y) => Math.abs(x) < shX * 1.8 && y < hipsY + 0.075 && y > kneeY + 0.12 * (legY - kneeY),
      shorts: (x, y) => Math.abs(x) < shX * 1.8 && y < hipsY + 0.075 && y > kneeY + 0.38 * (legY - kneeY), // 허리 ~ 무릎 위. 옆 폭은 넉넉히(어깨 폭으로 자르면 골반 바깥에 구멍이 남 — 2026-11-27 확인). 쉬는 자세에서 팔은 어깨 높이라 섞이지 않음
    };
    this.outfit = {};
    this.outfitMesh = {};
    for (const [key, inR, off] of [['shorts', R.shorts, 0.013], ['shirt', R.shirt, 0.018], ['gloveHalf', R.gloveHalf, 0.0045], ['gloveLong', R.gloveLong, 0.0045], ['bib', R.bib, 0.010], ['jersey', R.jersey, 0.0175], ['jerseyZip', R.jerseyZip, 0.0175], ...(this.vrm.scene.userData.gomuJ ? [] : [['gomu', R.gomu, 0.008]])]) { /* 고무신은 Blender 로 빚은 모양(addGomusin)을 쓰고, 못 받았을 때만 몸 껍데기 고무신 */ let rim = null; /* rim: 고무신 입구 테 (껍데기를 만든 뒤 아래에서 두름) */
      const mats = [].concat(tmpl.material).map((m) => { const c = m.clone(); for (const k of ['map', 'shadeMultiplyTexture', 'normalMap', 'emissiveMap', 'rimMultiplyTexture', 'matcapTexture']) if (k in c) c[k] = null; return c; });
      const collar = []; // 티셔츠 목둘레 가장자리 점들 (깃을 두르는 데 씀). 목뼈에서 9cm 안쪽만 — 소매 끝도 같은 높이라 섞이면 고리가 어깨까지 퍼짐
      for (const sm of key === 'gomu' && this.footFix ? [...skins, ...shoeSrc] : skins) { /* 신발 면은 여자 모델에서만(남자는 맨살 면만으로 고무신이 매끈함 — 신발 면을 섞으면 구두 띠가 드러났음) */
        if (key === 'gomu') { gomuSole.clear(); const P0 = sm.geometry.attributes.position, I0 = sm.geometry.index, fx = Math.abs(g('L_Foot').x); if (I0) for (let t = 0; t < I0.count; t++) { const i = I0.getX(t), y = P0.getY(i); if (y > 0.12 || Math.abs(Math.abs(P0.getX(i)) - fx) > 0.06) continue; const k = Math.round((P0.getZ(i) - footZ) * front * 100); gomuSole.set(k, Math.min(gomuSole.get(k) ?? 9, y)); } if (Math.min(9, ...gomuSole.values()) > 0.06) gomuSole.clear(); } /* 발이 아닌 조각(여자 모델의 다리 — 발을 숨겨 끝이 발목)은 고무신을 만들지 않음: 발목에 검은 띠가 생겼음 */
        const G = sm.geometry, P = G.attributes.position, N = G.attributes.normal, I = G.index, keep = [];
        const ok = new Uint8Array(P.count); for (let i = 0; i < P.count; i++) ok[i] = inR(P.getX(i), P.getY(i), P.getZ(i)) ? 1 : 0;
        // 가장자리 다듬기 (2026-11-28): 처음엔 세 꼭짓점이 모두 안쪽인 세모만 남겨, 목선·밑단이 세모 크기대로 톱니처럼 뜯겨 보였음(여자 밑단은 살이 드러날 만큼)
        // → 경계에 걸친 세모도 남기고, 바깥 꼭짓점을 안쪽 이웃과 잇는 선 위의 경계 자리(이분법으로 찾음)로 옮김. 같은 자리에 겹친 꼭짓점(이음매)은 한 자리로 모아 틈이 안 생기게 함
        const SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, cut = new Map(), pk = (i) => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
        const cross = (i, o) => { let ax = P.getX(i), ay = P.getY(i), az = P.getZ(i), bx = P.getX(o), by = P.getY(o), bz = P.getZ(o);
          for (let k = 0; k < 9; k++) { const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2; if (inR(mx, my, mz)) { ax = mx; ay = my; az = mz; } else { bx = mx; by = my; bz = mz; } }
          const k = pk(o), c = cut.get(k) || cut.set(k, [0, 0, 0, 0, new Map()]).get(k); c[0] += ax; c[1] += ay; c[2] += az; c[3]++;
          // 뼈 가중치도 옮긴 자리에 맞게 섞음: 바깥 꼭짓점의 가중치를 그대로 두면(예: 허벅지 뼈) 자리는 밑단인데 다리를 따라 돌아, 자전거에 앉으면 밑단이 뜯겨 올라감 (2026-11-28 타는 자세 뒤 사진에서 확인)
          const t = Math.hypot(ax - P.getX(i), ay - P.getY(i), az - P.getZ(i)) / (Math.hypot(P.getX(o) - P.getX(i), P.getY(o) - P.getY(i), P.getZ(o) - P.getZ(i)) || 1);
          for (let q = 0; q < 4; q++) { c[4].set(SI.getComponent(i, q), (c[4].get(SI.getComponent(i, q)) || 0) + (1 - t) * SW.getComponent(i, q)); c[4].set(SI.getComponent(o, q), (c[4].get(SI.getComponent(o, q)) || 0) + t * SW.getComponent(o, q)); } };
        for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], n = ok[v[0]] + ok[v[1]] + ok[v[2]]; if (!n) continue;
          keep.push(v[0], v[1], v[2]); if (n < 3) for (const o of v) if (!ok[o]) for (const i of v) if (ok[i]) cross(i, o); }
        if (!keep.length) continue;
        const ng = new THREE.BufferGeometry(), pos = P.clone();
        // 띄우는 방향은 같은 자리에 겹친 꼭짓점들의 평균 법선 — 이음매(몸 한가운데 등)에서 꼭짓점마다 법선이 달라 제각각 띄우면 옷이 갈라져 금이 보였음 (2026-11-28)
        const nrm = new Map(); for (let i = 0; i < P.count; i++) { if (!ok[i] && !cut.has(pk(i))) continue; const k = pk(i), n = nrm.get(k) || nrm.set(k, [0, 0, 0]).get(k); n[0] += N.getX(i); n[1] += N.getY(i); n[2] += N.getZ(i); }
        for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const k = pk(i);
          if (!ok[i]) { const c = cut.get(k); if (!c) continue; x = c[0] / c[3]; y = c[1] / c[3]; z = c[2] / c[3]; } // 바깥 꼭짓점 → 경계 위로
          const n = nrm.get(k), hug = !ok[i] && (key === 'shirt' || key === 'jersey') && y > neck.y - 0.05 ? 0.45 : 1, l = off * hug / (Math.hypot(n[0], n[1], n[2]) || 1); // 목둘레 가장자리는 목에 붙임(1.8cm 떠 있으면 깃이 들떠 물결쳐 보임). 밑단은 바지 위에 있어야 하므로 그대로
          pos.setXYZ(i, x + n[0] * l, y + n[1] * l, z + n[2] * l); } // 몸에서 띄움
        // 옷감처럼 펴기 (2026-11-28): 살갗을 그대로 띄운 껍질이라 쇄골·명치·배의 골이 옷에 그대로 찍혀 금처럼 보였음 → 이웃 평균으로 몇 번 고르게 폄(가장자리는 고정 — 가장자리끼리 평균 내 봤더니 일부만 움직여 밑단이 오히려 너덜너덜해짐)
        // 펴면 볼록한 곳이 살 밑으로 꺼질 수 있어, 마지막에 살갗에서 최소 smin만큼은 떠 있게 되밀어 냄
        { const gid = new Map(), gi = new Int32Array(P.count).fill(-1); let gn = 0;
          for (const i of keep) if (gi[i] < 0) { const k = pk(i); if (!gid.has(k)) gid.set(k, gn++); gi[i] = gid.get(k); }
          const adj = Array.from({ length: gn }, () => new Set()), gp = new Float32Array(gn * 3), g0 = new Float32Array(gn * 3), gnr = new Float32Array(gn * 3), fix = new Uint8Array(gn);
          for (let t = 0; t < keep.length; t += 3) { const a = gi[keep[t]], b = gi[keep[t + 1]], c = gi[keep[t + 2]]; adj[a].add(b).add(c); adj[b].add(a).add(c); adj[c].add(a).add(b); }
          for (const i of keep) { const j = gi[i] * 3, n = nrm.get(pk(i)), l = Math.hypot(n[0], n[1], n[2]) || 1; gp[j] = pos.getX(i); gp[j + 1] = pos.getY(i); gp[j + 2] = pos.getZ(i);
            gnr[j] = n[0] / l; gnr[j + 1] = n[1] / l; gnr[j + 2] = n[2] / l; g0[j] = gp[j] - gnr[j] * off; g0[j + 1] = gp[j + 1] - gnr[j + 1] * off; g0[j + 2] = gp[j + 2] - gnr[j + 2] * off; if ((!ok[i] && key !== 'gomu') || ((key === 'shorts' || key === 'bib') && P.getY(i) > hipsY - 0.05)) fix[gi[i]] = 1; } /* 고무신은 가장자리도 폄 — 고정하면 테두리만 솟아 테(관)가 떠 보였음 */ // 바지의 티셔츠 밑에 들어가는 부분은 펴지 않음(펴다가 티셔츠 밖으로 삐져나옴)
          const smin = key === 'shirt' || key === 'jersey' ? off * 0.86 : key === 'gomu' ? off * 0.75 : off * 0.6, /* 티셔츠는 바지(0.013)보다 항상 바깥에 있어야 허리에서 바지가 비치지 않음 */ tmp = new Float32Array(gn * 3);
          for (let it = 0; it < (key === 'gomu' ? 18 : 4); it++) { tmp.set(gp); /* 고무신은 많이 펴서 발가락 굴곡이 안 보이게(4번만 펴니 발가락이 그대로 드러나 양말·슬리퍼 같았음, 2026-12-09) */
            for (let v = 0; v < gn; v++) { if (fix[v] || !adj[v].size) continue; let sx = 0, sy = 0, sz = 0; for (const u of adj[v]) { sx += gp[u * 3]; sy += gp[u * 3 + 1]; sz += gp[u * 3 + 2]; }
              const m = adj[v].size, j = v * 3; tmp[j] = gp[j] + 0.5 * (sx / m - gp[j]); tmp[j + 1] = gp[j + 1] + 0.5 * (sy / m - gp[j + 1]); tmp[j + 2] = gp[j + 2] + 0.5 * (sz / m - gp[j + 2]); }
            gp.set(tmp);
            for (let v = 0; v < gn; v++) { if (fix[v]) continue; const j = v * 3, d = (gp[j] - g0[j]) * gnr[j] + (gp[j + 1] - g0[j + 1]) * gnr[j + 1] + (gp[j + 2] - g0[j + 2]) * gnr[j + 2];
              if (d < smin) { gp[j] += gnr[j] * (smin - d); gp[j + 1] += gnr[j + 1] * (smin - d); gp[j + 2] += gnr[j + 2] * (smin - d); } } }
          if (key === 'gomu') { /* 밑창 띠: 발바닥에서 1.1 cm 높이까지 3 mm 더 바깥으로 — 옆에서 보면 밑창 둘레 선(참고 사진) */
            for (let v = 0; v < gn; v++) { const j = v * 3, h = Math.hypot(gnr[j], gnr[j + 2]) || 1, e = 0.003 * (1 - THREE.MathUtils.smoothstep(g0[j + 1], 0.010, 0.0125)); gp[j] += gnr[j] / h * e; gp[j + 2] += gnr[j + 2] / h * e; }
            /* 입구 테: 껍데기 가장자리(한 면에만 쓰이는 모서리)를 이어 고리로 */
            const ec = new Map(); for (let t = 0; t < keep.length; t += 3) for (const [x, y] of [[gi[keep[t]], gi[keep[t + 1]]], [gi[keep[t + 1]], gi[keep[t + 2]]], [gi[keep[t + 2]], gi[keep[t]]]]) { if (x === y) continue; const k2 = x < y ? x + ',' + y : y + ',' + x; ec.set(k2, (ec.get(k2) || 0) + 1); }
            const nb = new Map(); for (const [k2, c] of ec) if (c === 1) { const [x, y] = k2.split(',').map(Number); (nb.get(x) || nb.set(x, []).get(x)).push(y); (nb.get(y) || nb.set(y, []).get(y)).push(x); }
            const seen = new Set(), rep2 = new Map(); for (const i of keep) if (!rep2.has(gi[i])) rep2.set(gi[i], i); rim = [];
            for (const st of nb.keys()) { if (seen.has(st)) continue; const loop = [st]; seen.add(st); let cur = st, prev = -1;
              for (;;) { const nx = (nb.get(cur) || []).find((q) => q !== prev && !seen.has(q)); if (nx === undefined) break; loop.push(nx); seen.add(nx); prev = cur; cur = nx; }
              if (loop.length > 12) rim.push(loop.map((v) => ({ p: [gp[v * 3], gp[v * 3 + 1], gp[v * 3 + 2]], n: [gnr[v * 3], gnr[v * 3 + 1], gnr[v * 3 + 2]], i: rep2.get(v) }))); } }
          for (const i of keep) { const j = gi[i] * 3; pos.setXYZ(i, gp[j], gp[j + 1], gp[j + 2]); } }
        const si = SI.clone(), sw = SW.clone(); // 옮긴 꼭짓점의 뼈 가중치: 큰 것 4개만 남겨 합이 1이 되게
        for (const i of new Set(keep)) { if (ok[i]) continue; const c = cut.get(pk(i)); if (!c) continue; const top = [...c[4]].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0) || 1;
          for (let q = 0; q < 4; q++) { si.setComponent(i, q, top[q] ? top[q][0] : 0); sw.setComponent(i, q, top[q] ? top[q][1] / sum : 0); } }
        if (key === 'shirt') for (const i of new Set(keep)) if (!ok[i] && pos.getY(i) > neck.y - 0.05 && Math.hypot(pos.getX(i) - neck.x, pos.getZ(i) - neck.z) < 0.09) collar.push({ p: [pos.getX(i), pos.getY(i), pos.getZ(i)], si: [0, 1, 2, 3].map((q) => si.getComponent(i, q)), sw: [0, 1, 2, 3].map((q) => sw.getComponent(i, q)), sm });
        ng.setAttribute('position', pos); ng.setAttribute('skinIndex', si); ng.setAttribute('skinWeight', sw); for (const k of ['normal', 'uv']) if (G.attributes[k]) ng.setAttribute(k, G.attributes[k]);
        ng.setIndex(keep); mats.forEach((_, mi) => ng.addGroup(0, keep.length, mi));
        if (key === 'gomu') { /* 편 모양에 맞는 면 방향(원래 발 면 방향을 쓰면 발가락 굴곡 명암이 그대로 남음) — 같은 자리 꼭짓점끼리 평균 */
          ng.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.count * 3), 3)); ng.computeVertexNormals(); const Nn = ng.attributes.normal, acc = new Map(), kk = (i) => `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`;
          for (const i of new Set(keep)) { const k2 = kk(i), s2 = acc.get(k2) || acc.set(k2, [0, 0, 0]).get(k2); s2[0] += Nn.getX(i); s2[1] += Nn.getY(i); s2[2] += Nn.getZ(i); }
          for (const i of new Set(keep)) { const s2 = acc.get(kk(i)), l = Math.hypot(...s2) || 1; Nn.setXYZ(i, s2[0] / l, s2[1] / l, s2[2] / l); } }
        if (key === 'gomu' && rim) for (const loop of rim) { /* 입구 테(말린 고무 테두리): 고리 점을 고르게 편 뒤 두께 3 mm 관을 두름 — 뼈 가중치는 그 자리 껍데기 꼭짓점 것 */
          const L = loop.length, P2 = loop.map((q) => q.p.slice()); /* 고리를 펴면 안쪽으로 줄어 테가 입구 안에 떠 보였음 → 펴지 않음(껍데기에서 이미 폄) */
          const RS = 8, rp = [], rs = [], rw = [], ri = [], r = 0.0032;
          for (let k = 0; k <= L; k++) { const q = loop[k % L], p0 = P2[k % L], tg = new THREE.Vector3(...P2[(k + 1) % L]).sub(new THREE.Vector3(...P2[(k + L - 1) % L])).normalize(), u = new THREE.Vector3(...q.n).projectOnPlane(tg).normalize(), w2 = new THREE.Vector3().crossVectors(tg, u);
            for (let j = 0; j < RS; j++) { const an = (j / RS) * Math.PI * 2, d = u.clone().multiplyScalar(Math.cos(an) * r).addScaledVector(w2, Math.sin(an) * r); rp.push(p0[0] + d.x - u.x * 0.001, p0[1] + d.y - u.y * 0.001, p0[2] + d.z - u.z * 0.001);
              for (let qq = 0; qq < 4; qq++) { rs.push(si.getComponent(q.i, qq)); rw.push(sw.getComponent(q.i, qq)); } } }
          for (let k = 0; k < L; k++) for (let j = 0; j < RS; j++) { const a0 = k * RS + j, a1 = k * RS + (j + 1) % RS, b0 = a0 + RS, b1 = a1 + RS; ri.push(a0, b0, a1, a1, b0, b1); }
          const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(rs, 4)); rg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(rw, 4)); rg.setIndex(ri); rg.computeVertexNormals();
          const rm = new THREE.SkinnedMesh(rg, mats[0]); rm.name = 'outfit_gomuRim'; rm.frustumCulled = false; rm.castShadow = true; rm.visible = false; rm.bind(sm.skeleton, sm.bindMatrix); sm.parent.add(rm); (this.outfitMesh.gomu ||= []).push(rm); }
        const m = new THREE.SkinnedMesh(ng, mats.length > 1 ? mats : mats[0]); m.name = `outfit_${key}`; m.frustumCulled = false; m.castShadow = true; (this.outfitMesh[key] ||= []).push(m); if (/^(glove|bib|jersey|gomu)/.test(key)) m.visible = false;
        m.bind(sm.skeleton, sm.bindMatrix); sm.parent.add(m);
      }
      // 깃(목 테두리) (2026-11-28): 목둘레 가장자리는 그물 세모가 커서 선이 물결치고 가운데가 패어 보였음 → 가장자리 점들을 목 둘레 각도 순으로 고르게 다듬어, 그 위에 도톰한 고리(라운드 티의 목 시보리)를 두름
      //  고리의 각 점은 가장 가까운 가장자리 점의 뼈 가중치를 그대로 받아 옷과 함께 움직임
      if (key === 'shirt' && collar.length > 8) { const M = 48, RS = 8, ring = [];
        const pts = collar.map((c) => ({ ...c, a: Math.atan2(c.p[0] - neck.x, c.p[2] - neck.z), r: Math.hypot(c.p[0] - neck.x, c.p[2] - neck.z) }));
        for (let m = 0; m < M; m++) { const a = -Math.PI + (m / M) * 2 * Math.PI; let w = 0, r = 0, y = 0;
          for (const q of pts) { let d = Math.abs(q.a - a); if (d > Math.PI) d = 2 * Math.PI - d; const gw = Math.exp(-d * d / 0.18); w += gw; r += gw * q.r; y += gw * q.p[1]; }
          ring.push(new THREE.Vector3(neck.x + Math.sin(a) * (r / w + 0.002), y / w, neck.z + Math.cos(a) * (r / w + 0.002))); }
        const curve = new THREE.CatmullRomCurve3(ring, true), tg = new THREE.TubeGeometry(curve, M, 0.0065, RS, true), TP = tg.attributes.position, sI = new Uint16Array(TP.count * 4), sW = new Float32Array(TP.count * 4);
        for (let i = 0; i <= M; i++) { const c = curve.getPointAt((i % M) / M); let best = pts[0], bd = Infinity; for (const q of pts) { const d = (q.p[0] - c.x) ** 2 + (q.p[1] - c.y) ** 2 + (q.p[2] - c.z) ** 2; if (d < bd) { bd = d; best = q; } }
          for (let j = 0; j <= RS; j++) { const v = i * (RS + 1) + j; for (let q = 0; q < 4; q++) { sI[v * 4 + q] = best.si[q]; sW[v * 4 + q] = best.sw[q]; } } }
        tg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); tg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4)); tg.clearGroups(); mats.forEach((_, mi) => tg.addGroup(0, tg.index.count, mi));
        const sm = pts[0].sm, cm = new THREE.SkinnedMesh(tg, mats.length > 1 ? mats : mats[0]); cm.name = 'outfit_collar'; (this.outfitMesh.shirt ||= []).push(cm); cm.frustumCulled = false; cm.castShadow = true; cm.bind(sm.skeleton, sm.bindMatrix); sm.parent.add(cm); }
      this.outfit[key] = mats;
    }
    for (const o of hide) o.visible = false;
    
  }
  /** 기본 헬멧 (2026-11-27 무무 님 결정: 라이딩에 헬멧은 필수, 기본은 「바가지」 = 박을 반으로 갈라 만든 진짜 박 바가지. 진짜 헬멧은 레벨 보상)
   *  ※ 처음에 「바가지형 헬멧(반구 헬멧)」으로 잘못 알아듣고 만들었음 — 무무 님이 박 바가지 사진으로 바로잡음. 이름이 가리키는 물건은 짐작하지 말고 확인할 것
   *  모양: 바깥 주황빛 갈색 껍질, 안쪽 밝은 황토색 속, 들쭉날쭉한 테두리. 턱끈 없음
   *  ① 크기·자리는 머리카락 상자로 정함 ② 앞을 5° 들어 이마에 걸침(12°는 뒤로 젖혀 쓴 듯 보였음)(눈을 가리지 않게)
   *  ③ 헬멧 안쪽 높이의 머리카락은 헬멧 안으로 눌러 넣음(모자 쓴 머리) — 안 하면 머리카락이 헬멧을 뚫고 나옴. 헬멧 아래 앞머리·옆머리는 그대로
   *  머리뼈에 붙여 고개와 같이 움직이고, 1인칭에서는 머리뼈를 줄여 숨기므로 헬멧도 함께 숨음
   *  ※ 2026-11-27: 머리카락 위에 얹으면 떠 보이고, 그냥 내리면 눈을 가리고 머리카락이 뚫고 나옴 → 이 세 가지를 함께 해야 함. 고치면 옆·정면 사진을 꼭 볼 것 */
  makeHelmet() {
    const head = this.B[bn('Head')]; if (!head) return;
    const hairs = []; this.vrm.scene.traverse((o) => { if (o.isSkinnedMesh && /HAIR/.test([].concat(o.material)[0].name)) hairs.push(o); });
    if (!hairs.length) return;
    const box = new THREE.Box3(); for (const h of hairs) { h.geometry.computeBoundingBox(); box.union(h.geometry.boundingBox); }
    const sk = hairs[0].skeleton, hi = sk.bones.findIndex((b) => b.name === bn('Head'));
    const hp = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[hi]).invert()); // 묶음 자세의 머리뼈 자리
    const bindPos = (n) => { const i = sk.bones.findIndex((b) => b.name === n); return new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); };
    // 앞 방향(z 부호)은 헬멧이 붙는 「모델 원래 좌표」에서 잼. ※ 2026-11-27: 돌려 세운 자세(rest)로 쟀더니 앞뒤가 반대라 박 꼭지 입이 얼굴을 덮었음
    const sz = box.getSize(new THREE.Vector3()), front = Math.sign(bindPos(bn('ToeBase', 'L')).z - bindPos(bn('Foot', 'L')).z) || -1;
    // 크기·자리는 얼굴(피부) 크기로 잼 — 머리카락 상자로 재면 양갈래처럼 넓게 퍼진 머리에서 바가지가 커짐 (2026-11-28 무무 님: 여자 바가지가 큼)
    //  비율은 무무 님이 「잘 맞는다」고 한 남자 모델에서 잰 값: 반지름 = 얼굴 반폭 × 1.51, 중심 = 얼굴 꼭대기 10.2cm 아래·얼굴 뒤쪽 끝, 세로 = 반지름 × 1.086
    const faceB = new THREE.Box3(); this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh || !/Face_00_SKIN/.test([].concat(o.material)[0].name)) return; const P = o.geometry.attributes.position, I = o.geometry.index; if (!I || I.count < 2000) return;
      for (let k = 0; k < I.count; k++) { const i = I.getX(k); faceB.expandByPoint(new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i))); } });
    const fw = faceB.isEmpty() ? 0.0905 : (faceB.max.x - faceB.min.x) / 2, k = fw / 0.0905;
    const C = faceB.isEmpty() ? new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + sz.y * 0.5, (box.min.z + box.max.z) / 2)
      : new THREE.Vector3((faceB.min.x + faceB.max.x) / 2, faceB.max.y - 0.102 * k + 0.02, front < 0 ? faceB.max.z : faceB.min.z); // +0.02: 아래 C.y -= 0.02 와 짝
    const rx = sz.x * 0.5 * 1.05, rz = sz.z * 0.5 * 1.05, ry = (box.max.y - C.y) * 0.95, tilt = -front * 5 * rad;
    const q = new THREE.Quaternion().setFromAxisAngle(Xax, tilt), qi = q.clone().invert();
    const base = [].concat(this.outfit?.shirt || [])[0];
    const mk = (hex, side) => { const m = base ? base.clone() : new THREE.MeshToonMaterial(); if (m.map !== undefined) m.map = null;
      if (m.color) m.color.setHex(hex); if (m.shadeColorFactor) m.shadeColorFactor.setHex(hex).multiplyScalar(0.7); if (m.outlineColorFactor) m.outlineColorFactor.setHex(hex).multiplyScalar(0.4); m.side = side; return m; };
    // 무늬 (그림을 코드로 그려서 파일이 늘지 않음). 무무 님 참고 사진 기준:
    //  껍질 = 얼룩 없이 매끈한 주황 갈색, 위는 밝고 아래로 갈수록 진함 + 작은 흰 긁힘 몇 개 / 속살 = 크림색에 거친 섬유 결
    const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'));
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const peelTex = canvas(64, 256, (x) => { const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#dc9a4c'); gr.addColorStop(0.55, '#c97a31'); gr.addColorStop(1, '#a85a1b');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 256); x.fillStyle = '#f3dfba';
      for (let i = 0; i < 10; i++) { x.globalAlpha = 0.35 + Math.random() * 0.4; x.beginPath(); x.arc(Math.random() * 64, 60 + Math.random() * 190, 0.6 + Math.random() * 1.2, 0, 7); x.fill(); } });
    const fleshTex = canvas(128, 128, (x) => { x.fillStyle = '#ecd3a5'; x.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 1400; i++) { x.globalAlpha = 0.18 + Math.random() * 0.35; x.fillStyle = Math.random() < 0.6 ? '#b4864c' : '#fff3dc';
        const px = Math.random() * 128, py = Math.random() * 128; x.fillRect(px, py, 1 + Math.random() * 2, 3 + Math.random() * 7); } }); // 세로로 긴 점 = 섬유 결
    fleshTex.repeat.set(4, 2);
    const outer = mk(0xffffff, THREE.FrontSide), inner = mk(0xffffff, THREE.BackSide), rimM = mk(0xf0dcb4, THREE.DoubleSide);
    outer.map = peelTex; inner.map = fleshTex;
    for (const m of [outer, inner]) { if (m.shadeColorFactor) m.shadeColorFactor.setHex(0xa8a8a8); if (m.shadeMultiplyTexture !== undefined) m.shadeMultiplyTexture = m.map; }
    // 박 바가지 모양 — 진짜 박처럼 만든 뒤 비스듬히 잘라 냄 (2026-11-27 무무 님 사진 기준, 「입체로 이해 못 한 것 같다」는 지적 뒤 다시 만듦)
    //  ① 박 = 둥근 몸통 + 뒤로 가며 좁아지는 목. 뒤(목 쪽)를 축으로 돌린 회전체라 위에서 보면 물방울 모양
    //  ② 잘린 면은 비스듬한 평면: 앞(이마)은 높고 목 쪽(뒤)으로 갈수록 낮음 → 좁아진 목을 비스듬히 자르며 뒤에 뾰족한 「입」이 저절로 생김
    //  ③ 쓴 모습은 바가지를 뒤집은 것: 둥근 몸통이 정수리, 입은 뒤통수 쪽
    //  ※ 처음엔 둥근 그릇의 테두리 한 곳만 당겨 「입 달린 사발」이 됐고, 앞뒤도 반대였음. 고치면 bike 시험의 바가지 단독 사진(사진과 같은 각도)과 쓴 모습 사진을 꼭 볼 것
    const BACK = -front, Rm = 1.51 * fw, sy = 1.086; // 머리 크기에 꼭 맞게 (2026-11-28 무무 님: 「머리 사이즈에 핏하게」 — 머리카락 상자보다 작게 잡고 머리카락을 더 눌러 넣음) // 뒤 방향 z 부호, 몸통 반지름(m), 세로 납작함
    // 박의 단면: sb = 몸통 중심에서 뒤쪽으로 잰 거리(몸통 반지름 = 1). 몸통은 원, 0.6 뒤부터 목으로 좁아지며 끝이 닫힘.
    //  목은 뒤로 갈수록 아래로 휨(바가지 사진에서 입이 위로 솟은 것을 뒤집은 모양) — 그래서 잘린 면이 목을 비스듬히 지나며 뾰족한 입이 생김
    const ss = THREE.MathUtils.smoothstep, SB = 1.3; // SB: 목 끝
    const radius = (sb) => (sb <= 0.55 ? Math.sqrt(1 - sb * sb) : THREE.MathUtils.lerp(0.835, 0.42, ss(sb, 0.55, 0.9))) * (1 - 0.97 * ss(sb, 1.05, SB));
    const neckY = (sb) => sb <= 0.55 ? 0 : -0.7 * (sb - 0.55) ** 1.2; // 목 중심선 높이
    const cutY = (sb) => -0.02 - 0.36 * sb; // 잘린 평면: 앞(sb=-1) 0.28(이마), 옆 -0.08(귀 위), 뒤로 갈수록 낮아짐. ※ 0.05 일 땐 얕아서 머리 위에 얹힌 듯 보였음
    const above = (sb, f) => neckY(sb) + Math.sin(f) * radius(sb) - cutY(sb); // > 0 이면 남기는 쪽
    // 잘린 면을 매끈하게: 둘레 방향 줄(f)마다 남는 구간 [s0, s1] 을 찾아 그 안을 고르게 나눔 → 가장자리가 평면 위에 정확히 놓임
    // ※ 처음엔 고른 격자에서 평면 아래 삼각형을 버려서 톱니 모양 가장자리가 됐음
    // 머리카락 눌러 넣기: 헬멧 좌표(기울기 되돌림)에서 바가지 잘린 면보다 위이고 껍데기(0.93배) 밖이면 안쪽으로 당김
    // ※ 테두리 높이를 실제 잘린 면으로 씀 — 고정 높이로 하면 바가지가 깊어졌을 때 그 사이 머리카락이 뚫고 나옴(2026-11-27)
    C.y -= 0.02; // 바가지가 놓이는 중심 — 머리카락 눌러 넣기와 바가지 위치가 같은 점을 써야 함 (2026-11-28: 2cm 어긋나 머리카락이 뚫고 나옴)
    // 눌러 넣기 함수로 묶어 둠 — 다른 모델에서 가져온 헤어스타일(setHair)에도 같은 것을 씀
    this.squash = (P) => { const v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(C).applyQuaternion(qi);
        if (v.y / (Rm * sy) < cutY((v.z * BACK) / Rm) - 0.02) continue; const e = Math.hypot(v.x / Rm, v.y / (Rm * sy), v.z / Rm); if (e < 0.88) continue; // 바가지 껍데기(두께 포함) 안쪽으로
        v.multiplyScalar(0.88 / e).applyQuaternion(q).add(C); P.setXYZ(i, v.x, v.y, v.z); }
      P.needsUpdate = true; };
    { const done = new Set(); for (const h of hairs) { const P = h.geometry.attributes.position; if (done.has(P)) continue; done.add(P); this.squash(P); h.geometry.computeBoundingBox(); } }
    this.helm = { C: C.clone(), Rm, sy }; // 바가지 중심·반지름 — 코드로 만드는 머리 모양(procHair)이 머리 크기의 기준으로 씀
    this.hairs = hairs; this.headBind = hp.clone(); this.faceW = fw; this.frontZ = front; // 모델 원래 좌표에서 앞 방향의 z 부호
    const NS = 60, NF = 96, pos = [], idx = [], cols = [];
    const edge = (f, a0, b0) => { for (let k = 0; k < 30; k++) { const m = (a0 + b0) / 2; if ((above(a0, f) > 0) === (above(m, f) > 0)) a0 = m; else b0 = m; } return (a0 + b0) / 2; };
    const span = (f) => { let first = null, last = null; for (let k = 0; k <= 400; k++) { const sb = -1 + (SB + 1) * (k / 400); if (above(sb, f) > 0) { if (first === null) first = k; last = k; } }
      if (first === null) return null; const st = (SB + 1) / 400;
      return [first ? edge(f, -1 + st * (first - 1), -1 + st * first) : -1, last < 400 ? edge(f, -1 + st * last, -1 + st * (last + 1)) : SB]; };
    // 남는 부분이 있는 둘레 범위 [fa, fb] 만 나눔 (꼭대기 f = 90° 에서 양쪽으로 넓혀 찾음). 양 끝에서는 구간이 한 점으로 모임
    // ※ 처음엔 0~360° 전체를 나누고 빈 줄에 다른 줄 값을 빌려 써서 엉뚱한 겉면 조각이 안쪽에 겹쳤음
    const fEdge = (fin, fout) => { for (let k = 0; k < 30; k++) { const m = (fin + fout) / 2; if (span(m)) fin = m; else fout = m; } return fin; };
    let fa = Math.PI / 2, fb = Math.PI / 2; while (fa > Math.PI / 2 - Math.PI && span(fa - 0.05)) fa -= 0.05; while (fb < Math.PI / 2 + Math.PI && span(fb + 0.05)) fb += 0.05;
    fa = fEdge(fa, fa - 0.05); fb = fEdge(fb, fb + 0.05);
    for (let j = 0; j <= NF; j++) { const f = fa + (fb - fa) * (j / NF), sp = span(f) || [0, 0]; cols.push([f, sp[0], sp[1]]); }
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NF; j++) { const [f, s0, s1] = cols[j], sb = s0 + (s1 - s0) * (i / NS), R = Math.max(0, radius(sb));
      pos.push(Math.cos(f) * R * Rm, (neckY(sb) + Math.sin(f) * R) * Rm * sy, sb * Rm * BACK); }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NF; j++) { const a0 = i * (NF + 1) + j, a1 = a0 + 1, b0 = a0 + NF + 1, b1 = b0 + 1; idx.push(a0, b0, a1, a1, b0, b1); }
    const keep = pos.map(() => true);
    // 바깥쪽이 앞면이 되게 삼각형 방향 확인 (몸통 꼭대기 법선이 위를 보아야 함)
    const mkGeo = (scale) => { const gg = new THREE.BufferGeometry(), pp = pos.slice(); for (let k = 0; k < pp.length; k += 3) { pp[k] *= scale; pp[k + 1] *= scale; }
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); gg.setIndex(idx.slice());
      const uv = []; for (let i = 0; i <= NS; i++) for (let j = 0; j <= NF; j++) uv.push(j / NF, 1 - i / NS); // (껍질 그림은 세로 방향 색 변화라 대략이면 됨) gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      gg.computeVertexNormals(); return gg; };
    let geo = mkGeo(1); { const n = geo.attributes.normal; let top = -1, ty = -1e9; for (let k = 0; k < n.count; k++) if (geo.attributes.position.getY(k) > ty) { ty = geo.attributes.position.getY(k); top = k; }
      if (n.getY(top) < 0) { for (let t = 0; t < idx.length; t += 3) { const q0 = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q0; } geo = mkGeo(1); } }
    const g = new THREE.Group(), TH = 0.93; g.name = 'helmet'; // TH: 안쪽 면 = 가로로 조금 작게 → 껍질 두께 (잘린 면이 또렷하게)
    g.add(new THREE.Mesh(geo, outer)); g.add(new THREE.Mesh(mkGeo(TH), inner));
    // 잘린 면: 첫 줄(s0 쪽)과 끝 줄(s1 쪽) 꼭짓점 = 평면 위 가장자리. 바깥과 안쪽(TH배)을 잇는 크림색 띠
    const rp = [], ri = []; for (const row of [0, NS]) for (let j = 0; j < NF; j++) { const p0 = row * (NF + 1) + j, p1 = p0 + 1, o = rp.length / 3;
      for (const pi of [p0, p1]) rp.push(pos[pi * 3], pos[pi * 3 + 1], pos[pi * 3 + 2], pos[pi * 3] * TH, pos[pi * 3 + 1] * TH, pos[pi * 3 + 2]);
      ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    g.add(new THREE.Mesh(rg, rimM));
    g.position.copy(C).sub(hp); g.quaternion.copy(q); // 머리뼈 기준 자리 (뼈의 쉬는 회전이 없어서 묶음 좌표 차이를 그대로 씀)
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    head.add(g); this.helmet = { group: g, mats: [] }; // 박 바가지는 색을 바꾸지 않음 (진짜 헬멧부터 색 고르기)
    // 자전거 헬멧 (상점에서 사는 물건, 2026-11-28 무무 님 결정: 색 + 자전거 헬멧 1종). 박 바가지와 같은 자리·기울기에 씌우고, 고른 쪽만 보임(setHelmet)
    //  모양: 앞뒤로 조금 긴 타원 껍데기를 박 바가지와 거의 같은 비스듬한 면에서 자름(그보다 낮게 덮으면 눌러 넣지 않은 머리카락이 뚫고 나옴). 뒤는 살짝 좁아지는 물방울 꼴
    //  바람구멍은 그림으로 그림(앞뒤로 긴 검은 홈 5줄 + 옆 홈) — 색을 입혀도 홈은 검게 남음. 안쪽은 어두운 면, 테두리는 어두운 띠로 두께를 냄
    { const NS2 = 44, NF2 = 44, EX = 1.04, ZL = 1.12, brim = (sb) => 0.03 - 0.33 * sb, rho = (sb) => Math.sqrt(Math.max(0, 1 - sb * sb));
      let sA = -0.99; for (let k = 0; k < 400 && rho(sA) < brim(sA); k++) sA += 0.0025; // 앞 끝: 껍데기가 자르는 면 위로 올라오기 시작하는 곳
      const P2 = [], U2 = [], I2 = [], FM = [];
      for (let i = 0; i <= NS2; i++) { const sb = sA + (0.999 - sA) * (i / NS2), r0 = rho(sb), fm = Math.acos(THREE.MathUtils.clamp(brim(sb) / Math.max(r0, 1e-4), -1, 1)), tp = 1 - 0.16 * ss(sb, 0.15, 1); FM.push(fm);
        for (let j = 0; j <= NF2; j++) { const f = -fm + 2 * fm * (j / NF2); P2.push(Math.sin(f) * r0 * tp, Math.cos(f) * r0, sb); U2.push(0.5 + f / (2 * Math.PI), (sb + 1) / 2); } }
      for (let i = 0; i < NS2; i++) for (let j = 0; j < NF2; j++) { const a0 = i * (NF2 + 1) + j, b0 = a0 + NF2 + 1; I2.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      const shell = (k2, flip) => { const gg = new THREE.BufferGeometry(), pp = []; for (let k = 0; k < P2.length; k += 3) pp.push(P2[k] * Rm * EX * k2, P2[k + 1] * Rm * sy * EX * k2, P2[k + 2] * Rm * ZL * EX * k2 * BACK);
        gg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2));
        const ii = I2.slice(); if (flip) for (let t = 0; t < ii.length; t += 3) { const q0 = ii[t + 1]; ii[t + 1] = ii[t + 2]; ii[t + 2] = q0; } gg.setIndex(ii); gg.computeVertexNormals(); return gg; };
      let og = shell(1, false); { const n = og.attributes.normal, mid = Math.floor(NS2 / 2) * (NF2 + 1) + NF2 / 2; if (n.getY(mid) < 0) og = shell(1, true); } // 바깥이 앞면이 되게
      const flipped = og.index.getX(1) !== I2[1], TH2 = 0.955;
      const ventTex = canvas(256, 256, (x) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#17191c';
        const slot = (u, v0, v1, w) => { x.beginPath(); x.roundRect((u - w / 2) * 256, v0 * 256, w * 256, (v1 - v0) * 256, w * 128); x.fill(); };
        for (const du of [0, 0.075, -0.075, 0.15, -0.15]) { const sh = Math.abs(du) * 0.5; slot(0.5 + du, 0.17 + sh, 0.47, 0.03); slot(0.5 + du, 0.53, 0.83 - sh, 0.03); }
        for (const du of [0.225, -0.225]) slot(0.5 + du, 0.36, 0.66, 0.026); });
      const rOut = mk(0xffffff, THREE.FrontSide), rIn = mk(0x1c1e22, THREE.BackSide), rRim = mk(0x1c1e22, THREE.DoubleSide); rOut.map = ventTex; if (rOut.shadeMultiplyTexture !== undefined) rOut.shadeMultiplyTexture = ventTex;
      const rgp = new THREE.Group(); rgp.name = 'helmet_road'; rgp.add(new THREE.Mesh(og, rOut)); rgp.add(new THREE.Mesh(shell(TH2, flipped), rIn));
      const ep = [], ei = [], op = og.attributes.position; // 테두리 띠: 양 끝 줄(j = 0, NF2)의 바깥 점과 안쪽 점(TH2배)을 이음
      for (const j of [0, NF2]) for (let i = 0; i < NS2; i++) { if (FM[i + 1] > Math.PI - 0.02) continue; /* 뒤쪽은 껍데기가 한 바퀴 닫혀 테두리가 없음 — 띠를 그리면 뒤통수에 검은 점이 생김 */ const a0 = i * (NF2 + 1) + j, a1 = a0 + NF2 + 1, o = ep.length / 3;
        for (const pi of [a0, a1]) ep.push(op.getX(pi), op.getY(pi), op.getZ(pi), op.getX(pi) * TH2, op.getY(pi) * TH2, op.getZ(pi) * TH2); ei.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setIndex(ei); eg.computeVertexNormals(); rgp.add(new THREE.Mesh(eg, rRim));
      rgp.position.copy(g.position); rgp.quaternion.copy(q); rgp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); rgp.visible = false; head.add(rgp);
      this.helmets = { gourd: g, road: rgp, roadMat: rOut }; }
  }
  /** 검정 고무신 (2026-12-13 무무 님 「VRoid 유지 + 아이템은 3D 툴로」): Blender 에서 남자 맨발로 틀을 잡아 빚은 모양(avatar/gomu_m1.json, tools/bike/blender/gomu.py).
   *  뼈 무게는 남자 발(foot_m1.json)의 가장 가까운 점에서 받고, 여자는 transplantFeet 와 같은 식(발 길이 비율·발목 높이 비율)으로 옮겨 신김 — 여자 발도 남자 발이라 한 켤레로 둘 다 맞음 */
  addGomusin(G, F) { let body = null; this.vrm.scene.traverse((o) => { if (!body && o.isSkinnedMesh && /Body_00_SKIN/.test([].concat(o.material)[0].name) && o.geometry.attributes.position.count > 2000) body = o; }); if (!body) return;
    const sk = body.skeleton, bi = (n) => sk.bones.findIndex((b) => b.name === n), bp = (n) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[bi(n)]).invert());
    const ank = { L: bp('J_Bip_L_Foot'), R: bp('J_Bip_R_Foot') }, toe = bp('J_Bip_L_ToeBase'), k = ank.L.distanceTo(toe) / Math.hypot(F.toe.L[0] - F.ank.L[0], F.toe.L[1] - F.ank.L[1], F.toe.L[2] - F.ank.L[2]);
    const n = G.pos.length / 3, m = F.pos.length / 3, pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const x = G.pos[i * 3], y = G.pos[i * 3 + 1], z = G.pos[i * 3 + 2], s = x < 0 ? 'L' : 'R', mA = F.ank[s], fA = ank[s];
      let bd = 1e9, bj = 0; for (let j = 0; j < m; j++) { if ((F.pos[j * 3] < 0) !== (x < 0)) continue; const d = (F.pos[j * 3] - x) ** 2 + (F.pos[j * 3 + 1] - y) ** 2 + (F.pos[j * 3 + 2] - z) ** 2; if (d < bd) { bd = d; bj = j; } }
      pos[i * 3] = fA.x + (x - mA[0]) * k; pos[i * 3 + 1] = y * (fA.y / mA[1]); pos[i * 3 + 2] = fA.z + (z - mA[2]) * k;
      F.bones[bj].forEach((b, q) => { if (q < 4) { si[i * 4 + q] = Math.max(0, bi(b)); sw[i * 4 + q] = F.wts[bj][q]; } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(G.nor), 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(G.idx);
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshPhysicalMaterial({ color: 0x1b1b1e, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 })); mesh.userData.rub = true; /* 광택 있는 검은 고무 */
    mesh.name = 'outfit_gomusin'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.visible = false; mesh.bind(sk, body.bindMatrix); body.parent.add(mesh);
    (this.outfitMesh ||= {}).gomu = [mesh]; if (this.shoes?.kind === 'gomusin') mesh.visible = true; }
  /** 지금 자세에서 보이는 몸·신발의 가장 낮은 세계 높이 — 발 근처(쉬는 자세 높이 0.3 m 아래) 꼭짓점만 봄 */
  lowestY() { let lo = Infinity; const v = new THREE.Vector3(); this.vrm.scene.updateMatrixWorld(true);
    this.vrm.scene.traverse((m) => { if (!m.isSkinnedMesh || !m.visible || /^outfit_(shirt|collar|glove)/.test(m.name)) return; const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { if (P.getY(i) > 0.3) continue; m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < lo) lo = v.y; } });
    for (const g of this.shoes?.gomu || []) if (g.visible) { const bb = new THREE.Box3().setFromObject(g); if (!bb.isEmpty()) lo = Math.min(lo, bb.min.y); }
    return lo; }
  /** 상의·하의 종류 바꾸기: tee|jersey, shorts|bib — 같은 색 자리, 껍데기만 바꿔 보임 */
  setKinds(top, bottom) { const M = this.outfitMesh || {}, show = (k, v) => { for (const m of M[k] || []) m.visible = v; };
    const j = top === 'jersey', b = bottom === 'bib'; show('shirt', !j); show('jersey', j); show('jerseyZip', j); show('shorts', !b); show('bib', b); }
  /** 신발 (2026-12-08 아이템샵 3단계): 운동화 = 모델 신발 무늬 그대로 + 색을 반쯤 입힘 / 클릿 = 무늬 없는 매끈한 한 색 + 발등 벨크로 띠 3줄(흰색) + 앞꿈치 밑 클릿(검정)
   *  띠 자리·크기는 신발 메시 겉면을 z 단면마다 재서 정함(PLAN 규칙: 뼈가 아니라 겉면). 발뼈에 붙어 페달 밟는 발과 같이 움직임 */
  makeShoes() {
    const meshes = []; this.vrm.scene.traverse((o) => { if (o.isSkinnedMesh && [].concat(o.material).some((m) => /Shoes/.test(m.name))) meshes.push(o); }); if (!meshes.length) return;
    const orig = new Map(), cleat = new Map();
    for (const o of meshes) { const ms = [].concat(o.material); orig.set(o, o.material); cleat.set(o, (() => { const c = ms.map((m) => { const k = m.clone(); if (!/Outline/.test(m.name)) { for (const t of ['map', 'shadeMultiplyTexture']) if (t in k) k[t] = null; } return k; }); return Array.isArray(o.material) ? c : c[0]; })()); }
    const sk = meshes[0].skeleton, bp = (b) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert());
    const strapM = new THREE.MeshToonMaterial({ color: 0xf2f2f2 }), plateM = new THREE.MeshToonMaterial({ color: 0x1c1c1e }), deco = [], gomu = [], rubM = new THREE.MeshPhysicalMaterial({ color: 0x18181a, roughness: 0.32, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide }); /* 고무 광택 */
    for (const s of ['L', 'R']) { const foot = this.B[bn('Foot', s)], toe = this.B[bn('ToeBase', s)]; if (!foot || !toe || !sk.bones.includes(foot)) continue;
      const fp = bp(foot), tp = bp(toe), F = Math.sign(tp.z - fp.z) || -1, pts = [];
      for (const o of meshes) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(x - fp.x) < 0.08 && y < fp.y + 0.04 && Math.sign(x) === Math.sign(fp.x || 1)) pts.push([x, y, z]); } }
      if (pts.length < 20) continue;
      const ySole = Math.min(...pts.map((p) => p[1])), zs = pts.map((p) => F * p[2]), zMin = Math.min(...zs), zMax = Math.max(...zs), g = new THREE.Group();
      for (const f of [0.55, 0.66, 0.77]) { /* 0.42 는 발목 구멍 옆 높은 테두리를 재서 띠가 발목까지 솟았음(2026-12-08) → 발등(앞쪽 절반)에만 */ const zt = F * (zMin + (zMax - zMin) * f), sl = pts.filter((p) => Math.abs(p[2] - zt) < 0.007); if (sl.length < 4) continue;
        const x0 = Math.min(...sl.map((p) => p[0])), x1 = Math.max(...sl.map((p) => p[0])), yT = Math.max(...sl.map((p) => p[1])), cx = (x0 + x1) / 2, rx = (x1 - x0) / 2 + 0.003, yC = Math.max(...sl.filter((p) => Math.abs(p[0] - cx) < 0.012).map((p) => p[1]), ySole + 0.02), ry = yC - ySole - 0.012 + 0.0045, /* 높이는 가운데(발등) 겉면 기준 — 옆 테두리 최고점을 쓰면 띠가 솟거나 낮게 잡으면 신발 속에 묻힘 */ yb = ySole + 0.012;
        const arc = []; for (let k = 0; k <= 12; k++) { const t = Math.PI * (k / 12); arc.push(new THREE.Vector3(cx - Math.cos(t) * rx, yb + Math.sin(t) * ry, zt)); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 16, 0.0042, 5, false), strapM)); }
      const zc = F * (zMin + (zMax - zMin) * 0.72), plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, 0.04), plateM); plate.position.set(fp.x, ySole - 0.0025, zc); g.add(plate);
      g.position.copy(fp).negate(); g.visible = false; g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); foot.add(g); deco.push(g);
    }
    this.shoes = { meshes, orig, cleat, deco, gomu, strapM, rubM }; this.buildGomu();
  }
  /** 검정 고무신 모양 (2026-12-09 무무 님 참고 사진): 발 모양을 따라 매끈하게 감싸는 플랫 — 둥근 앞코(아주 살짝 들림), 발등~뒤꿈치 타원 입구(테 높이 고름).
   *  지금 「쉬는 자세」의 발(양말·맨발) 꼭짓점을 몸 상자 좌표로 재서 빚고 발뼈에 붙임 → 발 펴기(footFix)를 한 여자 모델도 발에 꼭 맞음.
   *  처음엔 구두 겉면을 재서 뾰족한 코로 늘였다가 체격이 다른 캐릭터에서 길고 납작하게 찌그러졌음. 단면(뒤꿈치→앞코)마다 둘레 고리 하나: 바닥·벽은 늘 있고, 윗덮개는 앞 40%(발가락 덮개)에서만 펼쳐짐(= 입구) */
  buildGomu() {
    const S = this.shoes; if (!S) return; for (const k of S.gomu) { k.parent?.remove(k); k.traverse((o) => o.geometry?.dispose()); } S.gomu.length = 0;
    this.box.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(this.box.matrixWorld).invert(), v = new THREE.Vector3();
    for (const s of ['L', 'R']) { const foot = this.B[bn('Foot', s)], toe = this.B[bn('ToeBase', s)]; if (!foot || !toe) continue;
      const fp = this.boxPos(foot), tp = this.boxPos(toe), F = Math.sign(tp.z - fp.z) || -1, src = [];
      this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh || S.meshes.includes(o) || /^outfit/.test(o.name) || !o.skeleton.bones.includes(foot)) return; const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) { if (P.getY(i) > 0.25) continue; o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (Math.abs(v.x - fp.x) < 0.07 && v.x * fp.x > 0 && v.y < fp.y + 0.01) src.push([v.x, v.y, v.z]); } }); /* 반대쪽 발이 섞이지 않게(여자 모델은 두 발 사이가 좁아 섞였음) */
      if (src.length < 30) continue;
      const fz = src.map((p) => F * p[2]), z0 = Math.min(...fz) - 0.008, z1 = Math.max(...fz) + 0.008, L = z1 - z0, yB = Math.min(...src.map((p) => p[1])) - 0.011;
      const N = 26, M = 36, sx = [], sw = [], st = [];
      for (let i = 0; i <= N; i++) { const zt = F * (z0 + L * i / N), sl = src.filter((p) => Math.abs(p[2] - zt) < 0.01);
        sx.push(sl.length ? (Math.min(...sl.map((p) => p[0])) + Math.max(...sl.map((p) => p[0]))) / 2 : NaN); sw.push(sl.length ? (Math.max(...sl.map((p) => p[0])) - Math.min(...sl.map((p) => p[0]))) / 2 : NaN); st.push(sl.length ? Math.max(...sl.map((p) => p[1])) : NaN); }
      const fill = (A) => { for (let i = 0; i <= N; i++) if (isNaN(A[i])) { let j = i; while (j <= N && isNaN(A[j])) j++; let k = i; while (k >= 0 && isNaN(A[k])) k--; A[i] = k < 0 ? A[j] : j > N ? A[k] : A[k] + (A[j] - A[k]) * (i - k) / (j - k); } };
      fill(sx); fill(sw); fill(st); for (let r = 0; r < 4; r++) for (const A of [sx, sw, st]) { const B = A.slice(); for (let i = 1; i < N; i++) A[i] = (B[i - 1] + 2 * B[i] + B[i + 1]) / 4; }
      const Wmax = Math.max(...sw), pos = [], idx = [], toeH = Math.max(...st.filter((_, i) => i / N > 0.72 && i / N < 0.9)) + 0.008; /* 발가락 덮개 높이 = 발가락 부분 발 윗면 최고점 + 1 cm (단면마다 따로 맞추니 고르면서 낮아져 발가락이 비져나왔음) */
      for (let i = 0; i <= N; i++) { const t = i / N;
        const round = t < 0.14 ? Math.sqrt(Math.max(0, 1 - ((0.14 - t) / 0.14) ** 2)) : t > 0.72 ? Math.pow(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2.4), 0.5) : 1;
        const W = Math.max(0.002, Math.max(sw[i] + 0.006, Wmax * (t < 0.5 ? 0.78 : 0.9)) * round), cx = sx[i], up = 0.007 * Math.max(0, (t - 0.8) / 0.2) ** 2;
        const yb = yB + up, H = 0.042 + 0.006 * (1 - t), yTop = Math.max(yb + H, THREE.MathUtils.lerp(toeH, yb + 0.02, THREE.MathUtils.smoothstep(t, 0.86, 1.0))), /* 발가락 덮개 높이 상한 6.8 cm — 여자 발은 단면 최고점에 발등 높은 곳이 섞여 덮개가 불룩했음 */ k = THREE.MathUtils.smoothstep(t, 0.52, 0.64); /* 입구는 발 가운데쯤에서 끝남(참고 사진) */
        for (let j = 0; j <= M; j++) { const u = j / M; let x, y;
          if (u <= 0.5) { const ang = Math.PI * (u / 0.5), c = -Math.cos(ang), s2 = Math.sin(ang); x = cx + W * c * (1.0 + 0.05 * s2 * s2); y = yb + H * (1 - Math.pow(s2, 0.22)); }
          else { const q = (u - 0.5) / 0.5, archX = cx + W * 0.94 * Math.cos(Math.PI * q), archY = yb + H + (yTop - yb - H) * Math.pow(Math.sin(Math.PI * q), 0.45), /* 둥근 지붕을 옆까지 불룩하게 — 낮으면 발가락 옆이 비져나왔음 */ colX = cx + W * (q < 0.5 ? 1 : -1);
            x = THREE.MathUtils.lerp(colX, archX, k); y = THREE.MathUtils.lerp(yb + H, archY, k); }
          pos.push(x, y, F * (z0 + L * t)); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a0 = i * (M + 1) + j, b0 = a0 + M + 1; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
      const k = new THREE.Group(), mesh = new THREE.Mesh(gg, S.rubM); k.add(mesh); mesh.castShadow = true; mesh.frustumCulled = false;
      /* 몸 상자 좌표로 빚었으니, 발뼈 좌표로 옮겨 붙임(지금 쉬는 자세 기준) */
      k.matrixAutoUpdate = false; k.matrix.copy(foot.matrixWorld).invert().multiply(this.box.matrixWorld); k.visible = !!S.gomuOn; foot.add(k); S.gomu.push(k); }
  }
  setShoes(kind, color) { const S = this.shoes; if (!S) return; S.kind = kind; for (const o of S.meshes) o.visible = kind !== 'gomusin'; /* 고무신은 새로 빚은 모양을 쓰고 구두는 숨김 */ const gm = kind === 'gomusin', cl = kind === 'cleat' || gm, c = new THREE.Color(gm ? 0x1a1a1c : color ?? 0xffffff); /* 고무신은 무늬 없는 한 색(클릿과 같은 매끈한 재질) */
    for (const o of S.meshes) { o.material = cl ? S.cleat.get(o) : S.orig.get(o);
      for (const m of [].concat(o.material)) { if (/Outline/.test(m.name)) continue; const t = cl ? c.clone() : new THREE.Color(0xffffff).lerp(c, color == null ? 0 : 0.55);
        m.color?.copy(t); m.shadeColorFactor?.copy(t).multiplyScalar(cl ? 0.7 : 0.85); } }
    for (const g of S.deco) g.visible = cl && !gm; for (const g of S.gomu) g.visible = false; S.gomuOn = false; /* 예전 빚은 고무신은 쓰지 않음 */
    for (const m of this.outfitMesh?.gomu || []) { m.visible = gm; if (!m.userData.rub) { m.userData.rub = true; m.material = new THREE.MeshPhysicalMaterial({ color: 0x1b1b1e, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide }); } } /* 광택 있는 검은 고무(만화풍 재질은 광이 안 나 천처럼 보였음) */ S.strapM?.color.setHex(c.r * 0.3 + c.g * 0.55 + c.b * 0.15 > 0.3 ? 0x2a2c30 : 0xf2f2f2); /* 띠는 신발과 반대 밝기 */ }
  /** 고글·선글라스 (2026-12-08 아이템샵): 눈뼈(J_Adj_*_FaceEye) 앞에 코드로 만든 안경. 머리뼈에 붙어 고개와 같이 움직임
   *  sport = 한 장으로 휘어 감싸는 렌즈 + 위 테 + 귀까지 다리 / sun = 둥근 두 알 + 테 + 코다리 + 다리. 테 색 = 아이템 색, 렌즈는 어둡게 비침 */
  makeGoggles() {
    const head = this.B[bn('Head')], eL = this.B.J_Adj_L_FaceEye, eR = this.B.J_Adj_R_FaceEye; if (!head || !eL || !eR || !this.helm) return;
    let sk = null; this.vrm.scene.traverse((o) => { if (!sk && o.isSkinnedMesh && o.skeleton.bones.includes(eL) && o.skeleton.bones.includes(head)) sk = o.skeleton; }); if (!sk) return;
    const bp = (b) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert());
    const hp = bp(head), L = bp(eL), Rr = bp(eR), F = this.frontZ, C = this.helm.C, half = Math.max(Math.abs(L.x - Rr.x) / 2, (this.faceW || 0) * 0.4) /* 눈뼈는 눈알 회전축이라 실제 눈보다 안쪽(±2.2cm) — 얼굴 폭으로 보정 */, ey = (L.y + Rr.y) / 2, ex = (L.x + Rr.x) / 2;
    const base = [].concat(this.outfit?.shirt || [])[0], frameM = base ? base.clone() : new THREE.MeshToonMaterial(); if (frameM.map !== undefined) frameM.map = null; frameM.side = THREE.DoubleSide;
    const lensM = new THREE.MeshPhysicalMaterial({ color: 0x1a2430, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.78, clearcoat: 1, side: THREE.DoubleSide });
    /* 렌즈가 지나는 원기둥 반지름: 눈뼈는 눈알 가운데(얼굴 속)라 쓰면 안경이 얼굴에 묻힘(2026-12-08 첫 시험). 얼굴 메시 겉면을 눈 높이에서 재서 앞·옆 모두 1.2cm 띄움 */
    const zc = C.z; let rFace = Math.abs((L.z + Rr.z) / 2 - zc) + 0.03;
    this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh || !/face/i.test(o.name)) return; const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) - ex, y = P.getY(i), d = F * (P.getZ(i) - zc); if (Math.abs(y - ey) > 0.018 || d <= 0 || Math.abs(x) > half + 0.035) continue; rFace = Math.max(rFace, Math.hypot(x, d) + 0.012); } });
    const band = (a0, a1, y0, y1, r, mat, n = 28) => { const pos = [], idx = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n), bow = 1 - Math.pow(Math.abs(a) / Math.max(Math.abs(a0), Math.abs(a1)), 2) * 0.25;
        const x = ex + Math.sin(a) * r, z = zc + F * Math.cos(a) * r; pos.push(x, y0, z, x, y0 + (y1 - y0) * bow, z); if (i) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
      const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setIndex(idx); gm.computeVertexNormals(); return new THREE.Mesh(gm, mat); };
    const sport = new THREE.Group(), A = Math.asin(Math.min(0.95, (half + 0.045) / rFace));
    sport.add(band(-A, A, ey - 0.03, ey + 0.02, rFace, lensM)); /* 감싸는 렌즈 */
    sport.add(band(-A * 1.02, A * 1.02, ey + 0.018, ey + 0.026, rFace + 0.001, frameM)); /* 위 테 */
    for (const s of [-1, 1]) sport.add(band(s * A, s * Math.PI * 0.62, ey + 0.004, ey + 0.016, rFace + 0.002, frameM, 12)); /* 다리: 관자놀이 → 귀 */
    const sun = new THREE.Group(), lr = 0.021, zf = zc + F * rFace;
    for (const x of [ex - half, ex + half]) { const lens = new THREE.Mesh(new THREE.CircleGeometry(lr, 28), lensM); lens.scale.y = 0.82; lens.position.set(x, ey - 0.002, zf); lens.rotation.y = F < 0 ? Math.PI : 0; sun.add(lens);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(lr, 0.0028, 6, 28), frameM); rim.scale.y = 0.82; rim.position.copy(lens.position); sun.add(rim); }
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, Math.max(0.004, half * 2 - lr * 2), 6), frameM); br.rotation.z = Math.PI / 2; br.position.set(ex, ey + 0.006, zf); sun.add(br);
    const As = Math.asin(Math.min(0.95, (half + lr) / rFace)); for (const s of [-1, 1]) sun.add(band(s * As, s * Math.PI * 0.62, ey + 0.004, ey + 0.010, rFace + 0.001, frameM, 12));
    for (const g of [sport, sun]) { g.position.copy(hp).negate(); g.visible = false; g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } }); head.add(g); }
    this.goggles = { sport, sun, frameM };
  }
  setGoggles(kind, color) { const G = this.goggles; if (!G) return; G.sport.visible = kind === 'sport'; G.sun.visible = kind === 'sun'; const c = color ?? 0x26282c; G.frameM.color?.setHex(c); G.frameM.shadeColorFactor?.setHex(c).multiplyScalar(0.7); G.frameM.outlineColorFactor?.setHex(c).multiplyScalar(0.4); }
  setGloves(kind, color) { const M = this.outfitMesh || {}; for (const [k, v] of [['gloveHalf', 'half'], ['gloveLong', 'long']]) for (const m of M[k] || []) m.visible = kind === v;
    for (const k of ['gloveHalf', 'gloveLong']) for (const m of [].concat(this.outfit?.[k] || [])) { const c = color ?? 0x26282c; m.color?.setHex(c); m.shadeColorFactor?.setHex(c).multiplyScalar(0.72); } }
  /** 쓰는 헬멧 고르기: 'gourd'(박 바가지, 기본) · 'road'(자전거 헬멧). color = 자전거 헬멧 색(16진 숫자) */
  setHelmet(kind, color) {
    const H = this.helmets; if (!H) return; const road = kind === 'road';
    H.gourd.visible = !road; H.road.visible = road; this.helmet.group = road ? H.road : H.gourd;
    const c = color ?? 0xf4f4f4; H.roadMat.color.setHex(c); H.roadMat.shadeColorFactor?.setHex(c).multiplyScalar(0.72); H.roadMat.outlineColorFactor?.setHex(c).multiplyScalar(0.4);
  }
  /** 헤어스타일 바꾸기 (2026-11-28): 다른 VRoid 모델에서 떼어 낸 머리(avatar/hairN.glb, tools/avatar/extract_hair.py)를 이 캐릭터 머리에 맞춰 씌움
   *  맞추기: 원래 모델의 머리뼈 자리를 이 모델의 머리뼈 자리에 겹치고, 얼굴 반폭 비율만큼 크기를 맞춤 (모델 8종에서 (얼굴 꼭대기-머리뼈)/반폭이 2.15~2.21 로 거의 같음을 확인)
   *  바가지 안쪽 머리카락은 같은 방식(squash)으로 눌러 넣음. id 가 없거나 이 모델의 원래 머리(ownHair)면 원래 머리를 보임 */
  async setHair(id) {
    if (!this.hairs) return; const own = !id || id === this.ownHair; if ((this.hairId || null) === (own ? null : id)) return;
    this.hairId = own ? null : id;
    let g = null;
    if (!own && PROC_HAIR.includes(id)) g = this.procHair(id);
    else if (!own) { const src = await loadHair(id); if (this.hairId !== id) return; // 불러오는 사이 다른 것을 고름
      const f = src.userData.face, k = this.faceW / f.fw, hd = new THREE.Vector3(...f.head), base = [].concat(this.hairs[0].material)[0];
      g = new THREE.Group(); g.name = 'hairStyle';
      src.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone(), P = geo.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(hd).multiplyScalar(k).add(this.headBind); P.setXYZ(i, v.x, v.y, v.z); }
        this.squash(P); geo.computeBoundingSphere();
        const m = base.clone(); m.name = 'style_HAIR'; m.map = o.material.map; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = o.material.map; m.userData = {};
        m.alphaTest = 0.2; m.transparent = false; m.depthWrite = true; m.needsUpdate = true; // 잘라내기 기준을 0.5 → 0.2 로: 그림을 512 로 줄이면서 가는 머리 가닥의 투명값이 옅어져 0.5 로는 양갈래가 통째로 사라졌음(2026-11-28)
        const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.castShadow = true; g.add(mesh); });
      g.position.copy(this.headBind).negate(); } // 머리뼈 기준 자리 (뼈의 쉬는 회전이 없음)
    if (this.hairG) { this.hairG.parent?.remove(this.hairG); this.hairG.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
    this.hairG = g; if (g) this.B[bn('Head')].add(g);
    for (const h of this.hairs) h.visible = own && !this.fp;
    this.ownHairOn = own;
  }
  /** 눈·입 모양 (2026-11-28 무무 님: 「눈, 코, 입모양을 설정할 수 있어야」) — 얼굴에 들어 있는 표정 조절 값을 「타고난 생김새」로 늘 켜 둠
   *  eye·mouth = { 조절 값 이름: 세기(0~1) } (looks.js 의 EYESHAPES·MOUTHS). 눈 깜빡임과 겹치지 않게 tick 에서 깜빡이는 동안 눈 모양을 잠깐 풂 */
  setFace(eye = {}, mouth = {}) {
    const names = (MORPH_NAMES[this.modelId] || '').split(' '), idx = (o) => Object.entries(o).map(([k, w]) => [names.indexOf(k), w]).filter(([i]) => i >= 0);
    this.faceEye = idx(eye); this.faceMouth = idx(mouth); this.closeIdx = names.indexOf('EYE_Close');
    if (!this.faceMeshes) { this.faceMeshes = []; this.vrm.scene.traverse((o) => { if (o.isMesh && o.morphTargetInfluences && /^Face/.test(o.name)) this.faceMeshes.push(o); }); this.faceUsed = new Set(); }
    this.applyFace(0);
  }
  applyFace(blink) { // 표정 계산(em.update) 뒤에 부름: 전에 켰던 값은 지우고, 고른 생김새 값을 덧씌움
    if (!this.faceMeshes) return; const now = [...(this.faceEye || []).map(([i, w]) => [i, w * (1 - blink)]), ...(this.faceMouth || [])];
    for (const m of this.faceMeshes) { const I = m.morphTargetInfluences;
      for (const i of this.faceUsed) if (!now.some(([j]) => j === i)) I[i] = 0;
      for (const [i, w] of now) if (i < I.length) I[i] = Math.max(i === this.closeIdx ? I[i] : 0, w); }
    for (const [i] of now) this.faceUsed.add(i);
  }
  /** 코 크기 (모델에 코 조절 값이 없어 코 둘레 꼭짓점을 직접 옮김): size 1 = 원래, 작게 < 1 < 크게.  high > 0 이면 코끝을 앞·위로 세움(오뚝)
   *  코끝 = 얼굴 피부에서 가장 앞으로 나온 점. 그 둘레 2.6cm(얼굴 크기에 비례) 안을, 코 뿌리 쪽 한 점을 중심으로 부드럽게 키움·줄임 */
  setNose(size = 1, high = 0) {
    if (!this.noseP) { this.noseP = []; const seen = new Set(); let tip = null;
      this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh || !/Face_00_SKIN/.test([].concat(o.material)[0].name)) return; const P = o.geometry.attributes.position, I = o.geometry.index; if (!I || I.count < 2000 || seen.has(P)) return; seen.add(P);
        this.noseP.push({ P, orig: P.array.slice() }); for (let k = 0; k < I.count; k++) { const i = I.getX(k), z = P.getZ(i); if (Math.abs(P.getX(i)) < 0.02 && (!tip || z * this.frontZ > tip.z * this.frontZ)) tip = new THREE.Vector3(P.getX(i), P.getY(i), z); } });
      this.noseTip = tip; }
    if (!this.noseTip) return; const k = (this.faceW || 0.09) / 0.0905, R = 0.026 * k, tip = this.noseTip, base = tip.clone().add(V(0, 0.004 * k, -this.frontZ * 0.014 * k)), v = new THREE.Vector3();
    for (const { P, orig } of this.noseP) { P.array.set(orig);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const d = v.distanceTo(tip); if (d > R) continue; const w = (1 - (d / R) ** 2) ** 2;
        v.add(v.clone().sub(base).multiplyScalar((size - 1) * w)).add(V(0, 0.35, this.frontZ).multiplyScalar(high * 0.006 * k * w)); P.setXYZ(i, v.x, v.y, v.z); }
      P.needsUpdate = true; }
  }
  /** 코드로 만든 머리 모양 (2026-11-28 무무 님이 고름: 스포츠 머리 buzz · 민머리 bald · 포니테일 pony · 똥머리 bun)
   *  머리통 = 바가지 중심에 둔 타원체(바가지보다 조금 작게). 살색 머리통 위에, 머리카락 색 덮개(이마선 위·귀 뒤·목덜미까지)를 씌우고, 포니테일·똥머리는 뒤에 꼬리·뭉치를 붙임
   *  이마선은 꼭짓점을 잘라내지 않고 선 위로 끌어올려 매끈하게 함. 모두 머리뼈에 붙어 고개와 같이 움직임 */
  procHair(id) {
    const { C, Rm, sy } = this.helm, F = this.frontZ, g = new THREE.Group(); g.name = 'hairStyle';
    // 머리통 크기: 앞은 눈알보다 뒤(바가지 중심에서 앞으로 5.8cm)까지만 — 얼굴 그물이 이마·정수리 앞쪽을 이미 덮고 있어서 머리통은 옆·뒤만 채우면 됨
    //  ※ 2026-11-28: 바가지 중심의 둥근 공으로 잡았더니 앞이 눈알보다 튀어나와 눈이 가려졌음(검은 눈). 고치면 바가지를 벗긴 정면·옆 사진을 꼭 볼 것
    const k0 = Rm / 0.137, zFront = C.z + F * 0.058 * k0, zBack = C.z - F * 0.86 * Rm;
    const R = new THREE.Vector3(0.76 * Rm, 0.86 * Rm * sy, Math.abs(zBack - zFront) / 2), ctr = new THREE.Vector3(C.x, C.y - 0.012, (zFront + zBack) / 2); // 머리통 반지름·중심
    const ss = THREE.MathUtils.smoothstep;
    const dome = (k, line) => { const geo = new THREE.SphereGeometry(1, 44, 30), P = geo.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const l = Math.hypot(v.x, v.z) || 1, h = line((v.z / l) * F, Math.abs(v.x) / l); // 선 높이는 「어느 쪽을 보는 점인가(방위)」로 정함 — 좌표값 그대로 쓰면 아래쪽 꼭짓점이 옆으로 잘못 계산돼 앞이 턱까지 내려옴(2026-11-28)
        if (v.y < h) { const r = Math.sqrt(Math.max(0, 1 - h * h)); v.set((v.x / l) * r, h, (v.z / l) * r); } // 선 아래 꼭짓점은 선 위로 끌어올림
        P.setXYZ(i, ctr.x + v.x * R.x * k, ctr.y + v.y * R.y * k, ctr.z + v.z * R.z * k); }
      geo.computeVertexNormals(); return geo; };
    // 살색 머리통: 얼굴 피부 재질을 그대로 쓰고, 그림 좌표는 이마 한 점으로 모음(민무늬 살색) → 피부색을 바꾸면 같이 바뀜
    let skinMesh = null; this.vrm.scene.traverse((o) => { if (o.isSkinnedMesh && /Face_00_SKIN/.test([].concat(o.material)[0].name) && o.geometry.index?.count > 2000) skinMesh = o; });
    if (skinMesh) { const P = skinMesh.geometry.attributes.position, U = skinMesh.geometry.attributes.uv; let best = 0;
      for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.012 && P.getY(i) > P.getY(best)) best = i; // 이마 가운데 맨 위
      const geo = dome(1, () => -0.62), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, U.getX(best), U.getY(best) - 0.02);
      const m = [].concat(skinMesh.material)[0].clone(); m.name = 'skull_SKIN'; m.userData = {}; g.add(new THREE.Mesh(geo, m)); }
    if (id !== 'bald') {
      const tex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, 128, 128);
        for (let i = 0; i < (id === 'buzz' ? 2600 : 420); i++) { x.globalAlpha = 0.12 + Math.random() * 0.25; x.fillStyle = Math.random() < 0.5 ? '#8a8a8a' : '#ffffff';
          if (id === 'buzz') x.fillRect(Math.random() * 128, Math.random() * 128, 1.3, 1.3); else x.fillRect(Math.random() * 128, 0, 1 + Math.random() * 1.5, 128); } // 스포츠 머리 = 잔 점, 묶은 머리 = 빗어 넘긴 결
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(id === 'buzz' ? 5 : 3, 1); return t; })();
      const hm = [].concat(this.hairs[0].material)[0].clone(); hm.name = 'style_HAIR'; hm.userData = {}; hm.map = tex; if ('shadeMultiplyTexture' in hm) hm.shadeMultiplyTexture = tex;
      hm.alphaTest = 0; hm.transparent = false; hm.side = THREE.DoubleSide; hm.color.setHex(0x34343c); hm.shadeColorFactor?.setHex(0x1e1e24); hm.needsUpdate = true;
      // 덮개 선: 이마(앞)는 높게, 옆은 귀 위, 뒤는 목덜미까지. 스포츠 머리는 머리통에 바짝, 묶은 머리는 조금 도톰
      const line = (f, ax) => THREE.MathUtils.lerp(-0.5, 0.36, ss(f, -0.15, 0.8)) + 0.1 * ss(ax, 0.75, 1) * ss(f, 0, 0.5);
      g.add(new THREE.Mesh(dome(id === 'buzz' ? 1.025 : 1.07, line), hm));
      // 앞·옆 머리선 (2026-11-28): 덮개는 얼굴 그물 뒤에 있어 앞에서는 전혀 안 보였음 → 바가지 아래로 이마·관자놀이가 통째로 살색이라 대머리처럼 보임
      // → 진짜 머리 살갗(얼굴 그물의 이마 윗부분·관자놀이·구레나룻 + 몸 그물에 딸린 뒤통수 두피)을 본떠 살짝 띄운 머리카락 껍질을 씌움
      //  ※ 뒤통수 두피는 「몸」 그물의 한 조각(Body_00_SKIN, 목 위쪽)임. 얼굴 그물만 본떴더니 정수리~귀 위로 살색 줄이 남았음 — 살색이 보이면 어느 그물인지부터 목록으로 확인할 것
      { const k = this.faceW / 0.0905, parts = [], off = id === 'buzz' ? 0.0018 : 0.0035;
        const face = (x, y, z) => { const ax = Math.abs(x - C.x) / k, yy = (y - C.y) / k, zf = (z - C.z) * F / k;
          if (yy > 0.047 - 0.047 * ss(ax, 0.05, 0.09)) return true; // 이마선: 가운데는 높고(바가지 테두리 바로 아래로 1cm쯤 보임), 관자놀이로 갈수록 내려와 귀 위에서 끝남
          return ax > 0.079 && ax < 0.093 && zf > 0.018 && zf < 0.05 && yy > -0.03; }; // 구레나룻: 귀 앞 좁은 띠
        const scalp = (x, y) => (y - C.y) / k > -0.072; // 뒤통수: 목덜미 선 위는 모두 머리카락
        this.vrm.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const n = [].concat(o.material)[0].name, G = o.geometry;
          if (/Face_00_SKIN/.test(n)) parts.push({ g: G, inR: face });
          else if (/Body_00_SKIN/.test(n)) { G.computeBoundingBox(); const I = G.index, P = G.attributes.position, s0 = G.groups[0]?.start ?? 0, n3 = G.groups[0]?.count ?? I.count; let lo = Infinity;
            for (let t = s0; t < s0 + n3; t++) lo = Math.min(lo, P.getY(I.getX(t))); if (lo > C.y - 0.12 * k) parts.push({ g: G, inR: scalp }); } }); // 몸 그물 조각 중 머리 높이에만 있는 것 = 두피
        const fg = this.hairShell(parts, off); if (fg) g.add(new THREE.Mesh(fg, hm)); }
      const back = (y, out) => new THREE.Vector3(ctr.x, ctr.y + y * R.y, ctr.z - F * out * R.z); // 뒤통수 쪽 한 점
      if (id === 'bun') { const b = new THREE.Mesh(new THREE.SphereGeometry(0.047 * (Rm / 0.137), 20, 14), hm); b.position.copy(back(-0.42, 1.12)); b.scale.set(1, 0.92, 0.95); g.add(b); }
      if (id === 'pony') { // 꼬리: 뒤통수 아래에서 뒤로 살짝 솟았다가 등 쪽으로 늘어지는 굵기가 변하는 대롱
        const k = Rm / 0.137, pts = [back(-0.35, 0.95), back(-0.42, 1.25), back(-0.8, 1.42), back(-1.5, 1.38), back(-2.15, 1.22)], cv = new THREE.CatmullRomCurve3(pts);
        const N = 24, M = 12, pos = [], uv = [], idx = [], side = new THREE.Vector3(1, 0, 0);
        for (let i = 0; i <= N; i++) { const t = i / N, p = cv.getPoint(t), tan = cv.getTangent(t), up = new THREE.Vector3().crossVectors(tan, side).normalize();
          const r = k * (0.012 + 0.03 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2) * (1 - ss(t, 0.55, 1) * 0.95));
          for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2; pos.push(p.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r, p.y + (up.y * Math.sin(a)) * r, p.z + (up.z * Math.sin(a)) * r); uv.push(j / M, t); }
          if (i < N) for (let j = 0; j < M; j++) { const a0 = i * (M + 1) + j, b0 = a0 + M + 1; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); } }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, hm));
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.02 * k, 0.006 * k, 8, 16), new THREE.MeshToonMaterial({ color: 0xd94f4f })); band.position.copy(pts[1]); band.rotation.x = Math.PI / 2 - 0.5 * F; g.add(band); } // 머리끈
    }
    g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
    g.position.copy(this.headBind).negate(); return g;
  }
  /** 살갗 그물 여러 조각에서 「머리카락 자리」(inR)만 본떠 off만큼 띄운 껍질 하나로 만듦 (코드로 만든 머리의 앞·옆·뒤 머리선). 좌표는 묶음 자세
   *  ① 같은 자리의 꼭짓점은 조각이 달라도 하나로 합침 → 조각 사이에 금이 안 생김  ② 경계에 걸친 세모는 바깥 꼭짓점을 경계 위로 옮겨 선을 매끈하게 함(옷 가장자리와 같은 방법)
   *  parts = [{ g: 그물, inR: (x, y, z) => 머리카락 자리인가 }] */
  hairShell(parts, off) {
    const id = new Map(), X = [], Nn = [], ok = [], tris = [], seen = new Set();
    for (const { g, inR } of parts) { const P = g.attributes.position, N = g.attributes.normal, I = g.index; if (!I) continue;
      const s0 = g.groups[0]?.start ?? 0, n3 = g.groups[0]?.count ?? I.count, own = new Map(); // 같은 세모를 본 재질·외곽선 재질로 두 번 가리키므로 첫 묶음만 씀
      const vid = (i) => { let v = own.get(i); if (v !== undefined) return v; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`; v = id.get(key);
        if (v === undefined) { v = ok.length; id.set(key, v); X.push(x, y, z); Nn.push(0, 0, 0); ok.push(inR(x, y, z) ? 1 : 0); }
        Nn[v * 3] += N.getX(i); Nn[v * 3 + 1] += N.getY(i); Nn[v * 3 + 2] += N.getZ(i); own.set(i, v); return v; };
      for (let t = s0; t < s0 + n3; t += 3) { const a = vid(I.getX(t)), b = vid(I.getX(t + 1)), c = vid(I.getX(t + 2)); if (a === b || b === c || a === c) continue;
        const key = [a, b, c].sort((p, q) => p - q).join(','); if (!seen.has(key)) { seen.add(key); tris.push([a, b, c, inR]); } } }
    const cut = new Map(), keep = [];
    const cross = (i, o, inR) => { let ax = X[i * 3], ay = X[i * 3 + 1], az = X[i * 3 + 2], bx = X[o * 3], by = X[o * 3 + 1], bz = X[o * 3 + 2];
      for (let q = 0; q < 9; q++) { const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2; if (inR(mx, my, mz)) { ax = mx; ay = my; az = mz; } else { bx = mx; by = my; bz = mz; } }
      const c = cut.get(o) || cut.set(o, [0, 0, 0, 0]).get(o); c[0] += ax; c[1] += ay; c[2] += az; c[3]++; };
    for (const [a, b, c, inR] of tris) { const v = [a, b, c], n = ok[a] + ok[b] + ok[c]; if (!n) continue;
      keep.push(a, b, c); if (n < 3) for (const o of v) if (!ok[o]) for (const i of v) if (ok[i]) cross(i, o, inR); }
    if (!keep.length) return null;
    const pos = new Float32Array(X.length), uv = new Float32Array(ok.length * 2);
    for (const i of new Set(keep)) { let x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; const edge = !ok[i];
      if (edge) { const c = cut.get(i); x = c[0] / c[3]; y = c[1] / c[3]; z = c[2] / c[3]; }
      const nx = Nn[i * 3], ny = Nn[i * 3 + 1], nz = Nn[i * 3 + 2], l = (edge ? off * 0.35 : off) / (Math.hypot(nx, ny, nz) || 1); // 가장자리는 살에 바짝 붙여 떠 보이지 않게
      pos[i * 3] = x + nx * l; pos[i * 3 + 1] = y + ny * l; pos[i * 3 + 2] = z + nz * l; uv[i * 2] = x / 0.03; uv[i * 2 + 1] = y / 0.1; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(keep); geo.computeVertexNormals(); return geo;
  }
  /** 캐릭터 모습 입히기 (캐릭터 만들기 화면에서 고른 값) — look = { skin, hair, eye, shirt, shorts } (16진 색 숫자, 없으면 그대로) */
  applyLook(look = {}) {
    if (look.shape) this.setShape(look.shape);
    this.setFace(look.eyeM, look.mouthM); this.setNose(look.noseS ?? 1, look.noseH ?? 0);
    const want = !look.hairStyle || look.hairStyle === this.ownHair ? null : look.hairStyle;
    if (want !== (this.hairId || null)) { this.lookNow = look; this.setHair(look.hairStyle).then(() => { if (this.lookNow === look) this.applyLook(look); }).catch((e) => console.warn('[hair]', e)); } // 머리를 불러온 뒤 색을 다시 입힘
    this.setColors({ shirt: look.shirt, shorts: look.shorts }); this.setHelmet(look.helmet, look.helmetColor); this.setGoggles(look.gogglesKind, look.gogglesColor); this.setGloves(look.gloveKind, look.gloveColor); this.setKinds(look.topKind, look.bottomKind); this.setShoes(look.shoeKind, look.shoeColor);
    const mats = (re) => { const out = new Set(); this.vrm.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (re.test(m.name)) out.add(m); }); return [...out]; };
    if (look.skin !== undefined) for (const m of mats(/_FEETM/)) if (!/Outline/.test(m.name) && m.userData.feetBase) { const c = m.userData.feetBase.clone().multiply(new THREE.Color(look.skin)); m.color?.copy(c); m.shadeColorFactor?.copy(c).multiplyScalar(0.82); } /* 옮겨 붙인 남자 발(여자 모델) */
    if (look.skin !== undefined) for (const m of mats(/_SKIN/)) { m.color?.setHex(look.skin); m.shadeColorFactor?.setHex(look.skin).multiplyScalar(0.82); } // 피부: 원래 살색 그림에 곱함
    this.tintLight(mats(/HAIR|FaceBrow/), look.hair); // 머리·눈썹 (없으면 모델 원래 색으로 되돌림 — 미리 보기 뒤 「취소」해도 원래대로)
    this.tintLight(mats(/EyeIris/), look.eye);
  }
  /** 어두운 그림은 색을 곱해도 안 바뀌어서(2026-11-27 시험) 한 번 밝은 회색으로 바꾼 뒤 색을 곱함 */
  tintLight(mats, hex) {
    for (const m of mats) {
      if (hex === undefined || hex === null) { const o = m.userData.orig; if (o) { m.map = o.map; if (o.shade !== undefined) m.shadeMultiplyTexture = o.shade; m.color.copy(o.color); m.shadeColorFactor?.copy(o.shadeC); m.userData.lit = false; m.userData.orig = null; m.needsUpdate = true; } continue; }
      if (!m.userData.lit && m.map?.image) { m.userData.orig = { map: m.map, shade: 'shadeMultiplyTexture' in m ? m.shadeMultiplyTexture : undefined, color: m.color.clone(), shadeC: m.shadeColorFactor?.clone() }; const img = m.map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height), a = d.data; let mx = 1;
        for (let i = 0; i < a.length; i += 4) mx = Math.max(mx, 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]);
        for (let i = 0; i < a.length; i += 4) { const l = (0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]) / mx, v = 255 * (0.28 + 0.72 * l); a[i] = a[i + 1] = a[i + 2] = v; }
        x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = m.map.flipY; t.colorSpace = m.map.colorSpace; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
        m.map = t; if ('shadeMultiplyTexture' in m && m.shadeMultiplyTexture) m.shadeMultiplyTexture = t; m.userData.lit = true; m.needsUpdate = true; }
      m.color?.setHex(hex); m.shadeColorFactor?.setHex(hex).multiplyScalar(0.6);
    }
  }
  /** 옷 색 바꾸기 { shirt, shorts } (16진 색). 그늘색은 같은 색을 조금 어둡게 */
  setColors(c) {
    c = { ...c }; if (c.shirt !== undefined) c.jersey = c.shirt; if (c.shorts !== undefined) c.bib = c.shorts; c.jerseyZip = 0xe9e9e9; /* 저지·빕숏은 티·반바지와 같은 색 자리를 씀 */
    const all = { ...(this.outfit || {}), ...(this.helmet ? { helmet: this.helmet.mats } : {}) };
    for (const [k, mats] of Object.entries(all)) { if (c[k] === undefined) continue;
      for (const m of mats) { if (m.color) m.color.setHex(c[k]); if (m.shadeColorFactor) m.shadeColorFactor.setHex(c[k]).multiplyScalar(0.72); if (m.outlineColorFactor) m.outlineColorFactor.setHex(c[k]).multiplyScalar(0.35); } }
  }
  /** 쉬는 자세(T자)에서 뼈 자리·길이를 잼 — 처음과 체형을 바꿀 때마다 (자전거 맞추기·팔다리 계산이 이 값을 씀) */
  measure() {
    for (const [bo, r] of this.bindLocal) { bo.quaternion.copy(r.q); bo.position.copy(r.p); }
    this.gripped = false; this.box.updateMatrixWorld(true);
    /* 발 펴기 (2026-12-09 무무 님: 「여자 모델 발이 뒤꿈치가 들릴 필요가 없는데. 발은 남자랑 똑같이」 — 여자 모델 발은 굽 신발용으로 발등이 앞으로 꺾여 있음).
       발목을 footFix° 꺾어 발바닥을 평평하게 — 이 자세를 「쉬는 자세」로 삼아 서기·페달 자세가 모두 이 발로 */
    if (this.footFix) for (const s of ['L', 'R']) { const f = this.B[bn('Foot', s)], t = this.B[bn('ToeBase', s)]; if (!f || !t) continue;
      this.setQ(f, new THREE.Quaternion().setFromAxisAngle(Xax, this.footFix * rad).multiply(this.qBox(f))); this.box.updateMatrixWorld(true); } /* 발목만 꺾음 — 발가락까지 되꺾었더니 발끝이 위로 들렸음(재 보니 발목만 꺾어야 발바닥이 평평) */
    this.rest = {}; for (const [n, b] of Object.entries(this.B)) this.rest[n] = { p: this.boxPos(b), q: this.qBox(b) };
    const d = (a, b) => this.rest[a].p.distanceTo(this.rest[b].p);
    this.len = { thigh: d(bn('UpperLeg', 'L'), bn('LowerLeg', 'L')), shin: d(bn('LowerLeg', 'L'), bn('Foot', 'L')), upArm: d(bn('UpperArm', 'L'), bn('LowerArm', 'L')), foreArm: d(bn('LowerArm', 'L'), bn('Hand', 'L')) };
    const toe = this.rest[bn('ToeBase', 'L')].p.clone().sub(this.rest[bn('Foot', 'L')].p); this.foot = { fwd: toe.z, down: -toe.y, ankleH: this.rest[bn('Foot', 'L')].p.y };
    // 크기를 1로 되돌린 값으로 바꿔 둠 (fit 이 모델 전체 크기를 곱함). 자리는 상자 좌표 = 이미 크기가 곱해진 값이라 나눔
    const s = this.vrm.scene.scale.x || 1; if (s !== 1) { for (const r of Object.values(this.rest)) r.p.divideScalar(s); for (const k in this.len) this.len[k] /= s; this.foot = { fwd: this.foot.fwd / s, down: this.foot.down / s, ankleH: this.foot.ankleH / s }; }
  }
  /** 체형 바꾸기 (마비노기처럼 막대로) — sh = { fat 체격, sh 어깨 넓이, leg 다리 길이, head 머리 크기 }, 모두 1 = 원래
   *  뼈 굵기(길이 방향이 아닌 두 축)와 길이를 바꾸고, 자식 뼈는 부모 배율을 나눠 손·발·손가락이 커지지 않게 함.
   *  옷(몸에서 만든 껍데기)·헬멧은 같은 뼈를 따라 함께 변함. 바꾼 뒤 길이를 다시 재고 자전거에 다시 맞춤 */
  setShape(sh = {}) {
    const S = { fat: 1, sh: 1, leg: 1, head: 1, ...sh }; if (JSON.stringify(S) === JSON.stringify(this.shape)) return; this.shape = S; this.shaped = Object.values(S).some((v) => Math.abs(v - 1) > 1e-3);
    const B = this.B, T = new Map(), set = (n, x, y, z) => B[n] && T.set(B[n], new THREE.Vector3(x, y, z));
    const f = S.fat, arm = 0.5 + 0.5 * f;
    // ※ 한쪽으로만 늘리는 배율은 「그 뼈의 자식이 크게 꺾이지 않는」 뼈에만 씀 — 골반·허벅지·팔처럼 자식이 크게 꺾이는 뼈에 쓰면 비틀려 팔다리가 짧아짐(2026-11-28: 손이 핸들에, 발이 페달에 안 닿았음)
    const hf = 1 + 0.5 * (f - 1), u = 1 + 0.5 * (f - 1), shinY = 1 + (S.leg - 1) * 1.85; // 골반·허벅지는 고르게, 다리 길이는 정강이로
    set(bn('Hips'), hf, hf, hf); set(bn('Spine'), f, 1, f); set(bn('Chest'), f, 1, f); set(bn('UpperChest'), f, 1, f); set(bn('Neck'), 0.6 + 0.4 * f, 1, 0.6 + 0.4 * f); set(bn('Head'), S.head, S.head, S.head);
    for (const s of ['L', 'R']) {
      set(bn('UpperLeg', s), u, u, u); set(bn('LowerLeg', s), 0.4 + 0.6 * f, shinY * u, 0.4 + 0.6 * f); set(bn('Foot', s), 1, 1, 1);
      // 팔은 모든 방향으로 고르게 (한쪽만 늘리면 팔을 굽힐 때 비틀려 실제 팔이 짧아지고 손이 핸들에 안 닿음 — 2026-11-28 확인). 길이 변화는 measure 가 다시 잼
      set(bn('UpperArm', s), arm, arm, arm); set(bn('LowerArm', s), arm, arm, arm); set(bn('Hand', s), 1, 1, 1);
    }
    const one = new THREE.Vector3(1, 1, 1);
    for (const bo of Object.values(B)) bo.scale.set(1, 1, 1);
    for (const [bo, t] of T) { let p = bo.parent; while (p && !T.has(p)) p = p.parent; const pt = p ? T.get(p) : one; bo.scale.set(t.x / pt.x, t.y / pt.y, t.z / pt.z); }
    for (const s of ['L', 'R']) { const bo = B[bn('UpperArm', s)], r = this.bindLocal.get(bo); if (r) r.p.copy(this.bindP0.get(bo) || (this.bindP0.set(bo, r.p.clone()), r.p)).multiply(new THREE.Vector3(S.sh, 1, 1)); } // 어깨 넓이: 팔이 붙는 자리를 옆으로
    this.headLocal = B[bn('Head')].scale.clone(); this.measure(); if (this.G) this.fit(this.G);
  }
  /** 상자 좌표에서의 위치·회전 (모델이 자전거와 함께 세계에서 움직여도 변하지 않는 값) */
  boxPos(o) { const v = new THREE.Vector3(); o.getWorldPosition(v); return this.box.worldToLocal(v); }
  qBox(o) { const q = new THREE.Quaternion(); for (let n = o; n && n !== this.box; n = n.parent) q.premultiply(n.quaternion); return q; }
  setQ(bone, qb) { bone.quaternion.copy(this.qBox(bone.parent).invert().multiply(qb)); }
  /** 쉬는 방향 a 를 목표 방향 b 로 돌린 자세 (상자 좌표) */
  aimQ(name, from, to) { return new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()).multiply(this.rest[name].q); }
  pitchQ(name, deg) { return new THREE.Quaternion().setFromAxisAngle(Xax, deg * rad).multiply(this.rest[name].q); } // 앞으로 숙이기 = x축 +
  sync() { this.vrm.scene.updateWorldMatrix(false, true); }
  /** 자전거 치수에 맞추기 — 체형이 달라져도(나중의 체형 조절 포함) 항상 페달에 발이 닿고 핸들에 손이 닿도록 여기서 계산함
   *  ① 크기: 페달이 가장 멀 때 다리가 96% 펴지게(무릎이 살짝 굽은 정상 안장 높이)  ② 숙임: 팔이 94% 펴진 채 손목이 핸들에 닿게 */
  fit(G) {
    this.G = G; const hipX = Math.abs(this.rest[bn('UpperLeg', 'L')].p.x - this.rest[bn('Hips')].p.x), leg = this.len.thigh + this.len.shin;
    let s = G.legLen / leg;
    for (let k = 0; k < 3; k++) { let far = 0; // 발 크기가 s 에 따라 달라지므로 몇 번 되풀이
      for (let a = 0; a < 6.283; a += 0.1) far = Math.max(far, this.ankleAt(a, 1, s).distanceTo(V(hipX * s, G.hipMid.y, G.hipMid.z)));
      s = far / (leg * 0.96); }
    this.scale = s; this.vrm.scene.scale.setScalar(s);
    const arm = (this.len.upArm + this.len.foreArm) * s; let lo = 0.6, hi = 1.7; // 숙임 배율: 클수록 어깨가 핸들에 가까워짐
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; this.torso(m);
      if (this.boxPos(this.B[bn('UpperArm', 'L')]).distanceTo(this.wrist(1)) > arm * 0.94) lo = m; else hi = m; }
    this.leanK = (lo + hi) / 2; this.pose(0);
  }
  /** 손목 자리: 손바닥이 후드(브레이크 손잡이 덮개) 위에 얹히도록 후드에서 손 길이만큼 뒤·위 */
  wrist(sx) { return this.G.hood(sx).add(V(sx * 0.012, 0.042 * this.scale, -0.058 * this.scale)); }
  /** 크랭크 각 a 에서 발목 자리와 발바닥 기울기 (a: 0 = 페달 맨 아래, 90° = 앞, 180° = 맨 위, 270° = 뒤)
   *  발바닥 기울기 th(발끝이 내려가면 +): 실제 페달링처럼 앞·아래로 밟을 때 가장 평평하고(4°), 뒤로 끌어올릴 때 발끝이 가장 내려감(38°).
   *  발볼(발가락 뿌리)이 페달 축 위에 오도록 발목 자리를 거꾸로 계산함.
   *  ※ 2026-11-27 무무 님 지적: 도형 사람용 식(발끝이 늘 들림)을 그대로 써서, 페달이 뒤에 있을 때 발목이 43°까지 접혔음 → 사람 모델은 이 식을 씀.
   *    고칠 때는 발목 점검 tools/avatar/ankle-check.js (정강이–발바닥 각이 75°~115° 안)을 꼭 다시 돌릴 것. 모델 발뼈는 원래 29° 아래로 비스듬하니 발바닥 각은 그만큼 빼고 잼 */
  ankleAt(a, sx, s = this.scale) {
    const G = this.G, pedal = V(sx * G.pedX, G.BB.y - Math.cos(a) * G.CRANK, G.BB.z + Math.sin(a) * G.CRANK);
    const th = (21 + 17 * Math.cos(a - 245 * rad)) * rad; // 4°(앞·아래) ~ 38°(뒤) — 뒤에서 발끝을 내려야 발목이 덜 접힘
    const ball = V(0, -this.foot.ankleH, this.foot.fwd * 0.92).multiplyScalar(s).applyAxisAngle(Xax, th); // 발목 → 발볼 바닥
    const p = pedal.add(V(0, 0.012, 0)).sub(ball); p.th = th; return p;
  }
  /** 몸통: 골반을 숙이고 두 다리 관절의 가운데를 안장 위 정해진 자리에, 등은 위로 갈수록 더 숙여 둥글게, 목·머리는 들어 앞을 봄 */
  torso(m) {
    const G = this.G, B = this.B, s = this.scale, L = G.lean, lean = [L[0] * m, L[1] * m, L[2] * m, L[3] * m, L[4], L[5]];
    this.box.updateWorldMatrix(true, false);
    const hips = B[bn('Hips')]; this.setQ(hips, this.pitchQ(bn('Hips'), lean[0]));
    const mid = this.rest[bn('UpperLeg', 'L')].p.clone().add(this.rest[bn('UpperLeg', 'R')].p).multiplyScalar(0.5).sub(this.rest[bn('Hips')].p).multiplyScalar(s).applyAxisAngle(Xax, lean[0] * rad);
    const hp = G.hipMid.clone().sub(mid); hips.position.copy(hips.parent.worldToLocal(this.box.localToWorld(hp)));
    this.setQ(B[bn('Spine')], this.pitchQ(bn('Spine'), lean[1])); this.setQ(B[bn('Chest')], this.pitchQ(bn('Chest'), lean[2]));
    if (B[bn('UpperChest')]) this.setQ(B[bn('UpperChest')], this.pitchQ(bn('UpperChest'), lean[3]));
    this.setQ(B[bn('Neck')], this.pitchQ(bn('Neck'), lean[4])); this.setQ(B[bn('Head')], this.pitchQ(bn('Head'), lean[5]));
    for (const S of ['L', 'R']) this.setQ(B[bn('Shoulder', S)], this.pitchQ(bn('Shoulder', S), lean[3]));
    this.sync();
  }
  /** 뼈가 향할 방향 a(뼈 길이 방향)와 b(손등·팔 바깥쪽)를 정해 주는 자세 — 팔·손이 돌아가는 정도(비틀림)까지 정함 */
  basisQ(name, sx, a, b) {
    const m = (x, y) => { const X = x.clone().normalize(), Z = X.clone().cross(y).normalize(), Y = Z.clone().cross(X); return new THREE.Matrix4().makeBasis(X, Y, Z); };
    const q = new THREE.Quaternion().setFromRotationMatrix(m(a, b).multiply(m(V(sx, 0, 0), V(0, 1, 0)).transpose())); return q.multiply(this.rest[name].q);
  }
  /** 1인칭(바이커 시선): 카메라가 눈 자리에 있으므로 머리 전체(얼굴·머리카락·두피)를 머리뼈째 줄여서 숨김 — 그물(mesh)만 끄면 몸 쪽에 붙은 두피가 남아 화면을 가림(2026-11-27 확인) */
  /** 1인칭 때 목·머리 쪽을 잘라 내는 면 (2026-12-01 무무 님 사진: 두 팔 사이에 살색이 뾰족하게 솟음 — 머리뼈를 아주 작게 줄이면 목 피부가 한 점으로 끌려가 원뿔이 생김).
   *  목뼈 높이 위쪽은 아예 그리지 않음. 매 장면 fpClipUpdate() 로 높이를 맞춤. 규칙: 1인칭 숨김을 바꾸면 고개 숙임 0°·14°·34° 세 가지로 사진을 찍어 볼 것 */
  fpClipUpdate() {
    /* 2026-12-07 무무 님: 「팔꿈치 쪽에 잘린것과 같이 단면이 보이네… 팔을 어깨까지 구현해야」 → 자르는 면 세 장(어깨 앞 12 cm·손 아래 12 cm·어깨 위)으로 몸을 숨기던 방식을 버림.
       그 면들이 팔도 함께 잘라, 화면이 넓으면(PC 창) 잘린 단면이 보였음. 이제: 팔만 따로 뗀 그물(fpArms — 위팔·아래팔·손 뼈에 절반 넘게 붙은 세모만)을 그리고,
       원래 몸은 「전부 잘라 내는 면」 한 장으로 화면에서만 지움(그림자는 자르지 않으므로 길 위의 몸 그림자는 그대로). 팔 그물의 재질은 원래 것의 사본 — 밤낮에 따라 바뀌는 색·그림을 매 장면 따라감 */
    const kill = (this.fpKill ||= new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e6)), on = !!this.fp, arms = new Set(this.fpArms || []);
    this.box.traverse((o) => { if (!o.isMesh || arms.has(o)) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const want = on ? 1 : 0; if ((m.clippingPlanes?.length || 0) !== want) { m.clippingPlanes = on ? [kill] : null; m.needsUpdate = true; } } });
    for (const o of arms) for (const c of [].concat(o.material)) { const m = c.userData.fpSrc; if (!m) continue; for (const k of ['map', 'shadeMultiplyTexture', 'emissiveMap', 'normalMap']) if (k in m && c[k] !== m[k]) { c[k] = m[k]; c.needsUpdate = true; }
      for (const k of ['color', 'shadeColorFactor', 'emissive']) if (m[k]?.isColor && c[k]?.isColor) c[k].copy(m[k]); if ('opacity' in m) c.opacity = m.opacity; }
  }
  /** 바이커 시선용 팔 그물 만들기/없애기. 옷(소매·장갑)도 같은 기준으로 함께 뗌. 들어갈 때마다 새로 만듦(옷·체형이 그사이 바뀌었을 수 있음) */
  fpArmsBuild(on) {
    for (const o of this.fpArms || []) { o.parent?.remove(o); o.geometry.dispose(); for (const c of [].concat(o.material)) c.dispose(); } this.fpArms = [];
    if (!on) return; const ARM = /_(UpperArm|LowerArm|Hand|Thumb\d|Index\d|Middle\d|Ring\d|Little\d)(_end)?$/, src = [];
    this.box.traverse((o) => { if (o.isSkinnedMesh && o.visible && !this.headParts?.includes(o)) src.push(o); });
    for (const o of src) { const g = o.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!SI || !SW || !g.index) continue;
      const arm = o.skeleton.bones.map((bo) => ARM.test(bo.name)), n = SI.count, keep = new Uint8Array(n);
      for (let i = 0; i < n; i++) { let w = 0; if (arm[SI.getX(i)]) w += SW.getX(i); if (arm[SI.getY(i)]) w += SW.getY(i); if (arm[SI.getZ(i)]) w += SW.getZ(i); if (arm[SI.getW(i)]) w += SW.getW(i); keep[i] = w >= 0.5 ? 1 : 0; }
      const ix = g.index.array, out = [], groups = [], G = g.groups.length ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }];
      for (const gr of G) { const s0 = out.length; for (let t = gr.start; t < gr.start + gr.count; t += 3) if (keep[ix[t]] && keep[ix[t + 1]] && keep[ix[t + 2]]) out.push(ix[t], ix[t + 1], ix[t + 2]); if (out.length > s0) groups.push({ start: s0, count: out.length - s0, materialIndex: gr.materialIndex }); }
      if (!out.length) continue; const ng = new THREE.BufferGeometry(); for (const k in g.attributes) ng.setAttribute(k, g.attributes[k]); ng.setIndex(out); if (g.groups.length) for (const gr of groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
      const mats = [].concat(o.material).map((m) => { const c = m.clone(); c.clippingPlanes = null; c.userData = { fpSrc: m }; return c; }), mesh = new THREE.SkinnedMesh(ng, Array.isArray(o.material) ? mats : mats[0]);
      mesh.bind(o.skeleton, o.bindMatrix); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = o.receiveShadow; mesh.renderOrder = o.renderOrder; mesh.name = 'fpArm';
      o.parent.add(mesh); this.fpArms.push(mesh); }
  }
  setFP(fp) { if (this.fp === fp) return; this.fp = fp; this.fpArmsBuild(fp); for (const o of this.headParts) o.visible = !fp && !(this.hairs?.includes(o) && this.ownHairOn === false); const h = this.B[bn('Head')]; if (fp) h.scale.setScalar(0.001); else h.scale.copy(this.headLocal || new THREE.Vector3(1, 1, 1)); } // 1인칭이 끝나면 체형 막대로 정한 머리 크기로 되돌림
  /** 1인칭 카메라 자리 (상자 좌표): 얼굴 바로 앞 눈높이. 머리뼈에서 재므로 숙임·체형이 달라져도 따라감.
   *  ※ 2026-11-27: 도형 사람처럼 머리 위·뒤에 두었더니 후드 모자가 화면 아래를 가림 → 옷(후드·모자·머리카락)이 있는 머리 뒤쪽에는 두지 말 것.
   *    대신 고개를 더 숙여(fpPitch) 손·핸들이 화면 아래에 들어오게 함. 고칠 때는 1인칭 사진(VIEW=fp)을 꼭 다시 찍어 볼 것 */
  eye() { return this.boxPos(this.B[bn('Head')]).add(V(0, this.EYE[0], this.EYE[1]).multiplyScalar(this.scale)); }
  /** 1인칭 시선 방향: 몸 앞쪽을 보고 fpPitch 만큼 숙임 (main.js 의 FP_LOOK 과 같은 방식) */
  fpLook() { if (this._fpq?.d !== this.fpPitch) { this._fpq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.fpPitch * rad, Math.PI, 0, 'YXZ')); this._fpq.d = this.fpPitch; } return this._fpq; }
  /** 자연스럽게 서 있는 자세 (첫 화면·캐릭터 만들기 — 2026-11-28 무무 님: 「차렷 자세 말고 자연스럽게 서 있는 포즈」)
   *  오른다리에 몸무게를 싣고(골반이 그쪽으로 조금 밀리고 올라감) 왼무릎은 살짝 굽혀 발을 앞·바깥으로,
   *  골반과 어깨는 서로 반대로 살짝 기울이고, 팔은 몸에서 조금 떨어뜨려 느슨하게 굽히고, 고개는 살짝 갸웃 */
  poseStand() {
    if (!this.G) return; const B = this.B, s = this.scale;
    for (const [bo, r] of this.bindLocal) { bo.quaternion.copy(r.q); bo.position.copy(r.p); }
    this.box.updateWorldMatrix(true, false); this.sync();
    const rq = (name, x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * rad, y * rad, z * rad, 'YXZ')).multiply(this.rest[name].q); // 상자 좌표 기준 기울기(°)
    const hips = B[bn('Hips')];
    this.setQ(hips, rq(bn('Hips'), 0, 7, -4)); // 오른쪽 골반이 올라가고 몸이 살짝 왼쪽(쉬는 다리 쪽)으로 열림
    const hp = this.rest[bn('Hips')].p.clone().multiplyScalar(s).add(V(-0.022 * s, -0.012 * s, 0)); hips.position.copy(hips.parent.worldToLocal(this.box.localToWorld(hp)));
    const g = this.gesture(), st = g.name === 'stretch' ? g.w : 0; // 기지개: 등을 젖히고 위를 봄
    this.setQ(B[bn('Spine')], rq(bn('Spine'), 1 - 6 * st, 5, -1)); this.setQ(B[bn('Chest')], rq(bn('Chest'), 1 - 9 * st, 3, 2));
    if (B[bn('UpperChest')]) this.setQ(B[bn('UpperChest')], rq(bn('UpperChest'), 0, 2, 3));
    this.setQ(B[bn('Neck')], rq(bn('Neck'), -2 - 9 * st, -3, 1)); this.setQ(B[bn('Head')], rq(bn('Head'), -3 - 20 * st, -8 * (1 - st), 5 * (1 - st) + 6 * st)); /* 기지개 때 고개를 뒤로 젖히고 살짝 갸웃 */
    for (const S of ['L', 'R']) this.setQ(B[bn('Shoulder', S)], rq(bn('Shoulder', S), 0, 2, 3 - 10 * st));
    this.sync();
    // 다리: 오른발(R, 몸무게)은 골반 아래 곧게, 왼발(L)은 앞·바깥으로 내밀어 무릎이 살짝 굽음. 발바닥은 바닥에 평평하게
    for (const [S, sx, off, yaw] of [['R', -1, V(-0.005, 0, 0.0), -8], ['L', 1, V(0.05, 0, 0.11), 18]]) {
      const hip = this.boxPos(B[bn('UpperLeg', S)]), foot = this.rest[bn('Foot', S)].p.clone().multiplyScalar(s).add(off.clone().multiplyScalar(s));
      for (let it = 0, tg = foot.clone(); it < 3; it++) {
        const knee = ik(hip, tg, this.len.thigh * s, this.len.shin * s, V(sx * 0.15, 0, 1)), dn = V(0, -1, 0);
        this.setQ(B[bn('UpperLeg', S)], this.aimQ(bn('UpperLeg', S), dn, knee.clone().sub(hip)));
        this.setQ(B[bn('LowerLeg', S)], this.aimQ(bn('LowerLeg', S), dn, tg.clone().sub(knee)));
        this.setQ(B[bn('Foot', S)], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw * rad).multiply(this.rest[bn('Foot', S)].q)); // 발끝을 살짝 바깥으로
        B[bn('UpperLeg', S)].updateWorldMatrix(false, true); tg.add(foot.clone().sub(this.boxPos(B[bn('Foot', S)])));
      }
    }
    // 팔: 몸에서 조금 떨어뜨려 내리고 팔꿈치를 느슨하게 굽힘 (왼팔이 조금 더 앞)
    for (const [S, sx, fw] of [['L', 1, 0.08], ['R', -1, -0.02]]) {
      this.setQ(B[bn('UpperArm', S)], this.aimQ(bn('UpperArm', S), V(sx, 0, 0), V(sx * 0.24, -1, fw)));
      this.setQ(B[bn('LowerArm', S)], this.aimQ(bn('LowerArm', S), V(sx, 0, 0), V(sx * 0.1, -1, 0.28 + fw)));
      this.setQ(B[bn('Hand', S)], this.aimQ(bn('Hand', S), V(sx, 0, 0), V(sx * 0.02, -1, 0.2 + fw)));
      for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of [1, 2, 3]) { const b = B[`J_Bip_${S}_${f}${j}`]; if (b) b.rotation.set(0, 0, (S === 'L' ? 1 : -1) * [0, 0.3, 0.45, 0.35][j]); }
    }
    if (g.w > 0) this.armGesture(g); // 몸짓 (팔짱·기지개·허리에 손) — 편히 선 팔과 섞어 부드럽게 바뀜
    this.gripped = false; // 자전거에 오르면 다시 핸들 쥐는 손가락으로
  }
  /** 서 있을 때 몸짓 순서 (2026-11-28 무무 님: 「팔짱을 낀다던지, 기지개를 켠다던지」 — 허리에 손은 Claude가 더함). 초 단위 */
  gesture() {
    const SEQ = Avatar.GESTURES, total = SEQ.reduce((a, x) => a + x[1], 0); let t = (this.gT || 0) % total;
    for (const [name, d] of SEQ) { if (t < d) { if (name === 'idle') return { name, w: 0 }; const e = Math.min(t, d - t) / 0.7; return { name, w: e >= 1 ? 1 : e * e * (3 - 2 * e) }; } t -= d; }
    return { name: 'idle', w: 0 };
  }
  /** 몸짓 팔 자세: 손 목표를 몸 기준으로 정해 팔을 풀고, 편히 선 팔 자세와 비율(w)로 섞음 */
  armGesture(g) {
    const B = this.B, s = this.scale, chest = this.boxPos(B[bn('UpperChest')] || B[bn('Chest')]), head = this.boxPos(B[bn('Head')]);
    for (const [S, sx] of [['L', 1], ['R', -1]]) {
      const ua = B[bn('UpperArm', S)], la = B[bn('LowerArm', S)], hd = B[bn('Hand', S)], idle = [ua.quaternion.clone(), la.quaternion.clone(), hd.quaternion.clone()];
      let tg, pole;
      /* 기지개 (2026-12-01 무무 님: 「보디빌딩 포즈 중 업도미널 같아」 + 기지개 사진 2장 — 두 팔을 머리 위로 V자로 쭉 뻗고 팔꿈치는 살짝만, 주먹은 위로, 고개는 뒤로)
         예전: 두 손을 머리 위에서 마주 대게 했더니 팔이 닿지 않아 팔꿈치가 옆으로 벌어져 머리 뒤에 손을 댄 모양이 됨 → 손 목표를 어깨에서 팔 길이의 94% 거리, 위·바깥으로 둠 */
      if (g.name === 'stretch') { const sh0 = this.boxPos(ua); tg = sh0.clone().addScaledVector(V(sx * 0.36, 1, -0.08).normalize(), (this.len.upArm + this.len.foreArm) * s * 0.94); pole = V(sx * 0.6, -0.2, -0.8); }
      else { tg = this.boxPos(B[bn('UpperLeg', S)]).add(V(sx * 0.075, 0.075, 0.0).multiplyScalar(s)); pole = V(sx * 0.8, 0, -0.6); } // 허리에 손: 팔꿈치는 바깥·뒤로
      const sh = this.boxPos(ua);
      if (g.name === 'cross') { // 팔짱 (2026-11-28 무무 님: 「팔짱이 부자연스러워」 — 손 목표로 풀었더니 두 손이 어깨까지 올라가 X자로 껴안은 모양이 됨)
        // 팔 방향을 직접 정함: 위팔은 몸 옆에서 아래·살짝 앞, 아래팔은 가슴 아래에서 거의 수평으로 가로질러 겹침(오른팔이 위·앞), 손은 반대쪽 위팔을 감쌈
        const up = sx > 0 ? V(0.22, -1, 0.5) : V(-0.2, -1, 0.62), fore = sx > 0 ? V(-1, 0.04, 0.22) : V(1, 0.14, 0.12);
        const elbow = sh.clone().addScaledVector(up.normalize(), this.len.upArm * s), wrist = elbow.clone().addScaledVector(fore.clone().normalize(), this.len.foreArm * s);
        this.setQ(ua, this.aimQ(bn('UpperArm', S), V(sx, 0, 0), elbow.clone().sub(sh)));
        this.setQ(la, this.aimQ(bn('LowerArm', S), V(sx, 0, 0), wrist.clone().sub(elbow)));
        this.setQ(hd, this.aimQ(bn('Hand', S), V(sx, 0, 0), fore.clone().add(V(0, -0.1, -0.7)))); // 손목을 몸 쪽으로 꺾어 위팔을 감쌈
        for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of [1, 2, 3]) { const b = B[`J_Bip_${S}_${f}${j}`]; if (b) b.rotation.z = THREE.MathUtils.lerp(b.rotation.z, (S === 'L' ? 1 : -1) * [0, 0.7, 0.9, 0.6][j], g.w); }
        ua.quaternion.copy(idle[0].slerp(ua.quaternion, g.w)); la.quaternion.copy(idle[1].slerp(la.quaternion, g.w)); hd.quaternion.copy(idle[2].slerp(hd.quaternion, g.w));
        ua.updateWorldMatrix(false, true); continue;
      }
      const elbow = ik(sh, tg, this.len.upArm * s, this.len.foreArm * s, pole);
      this.setQ(ua, this.aimQ(bn('UpperArm', S), V(sx, 0, 0), elbow.clone().sub(sh)));
      this.setQ(la, this.aimQ(bn('LowerArm', S), V(sx, 0, 0), tg.clone().sub(elbow)));
      // 손: 기지개는 손끝이 반대쪽을 향하고 손바닥이 하늘을 봄(깍지 낀 모양) — 방향만 정하면 손목이 제멋대로 돌아가 어색했음(2026-11-28 무무 님 지적) → 손등 방향까지 정함
      if (g.name === 'stretch') this.setQ(hd, this.basisQ(bn('Hand', S), sx, tg.clone().sub(elbow).add(V(-sx * 0.15, 0.1, 0)), V(0, 0, -1))); /* 주먹이 위를 향하고 손등은 뒤로 */
      else this.setQ(hd, this.aimQ(bn('Hand', S), V(sx, 0, 0), tg.clone().sub(elbow)));
      if (g.name === 'stretch') for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of [1, 2, 3]) { const b = B[`J_Bip_${S}_${f}${j}`]; if (b) b.rotation.z = THREE.MathUtils.lerp(b.rotation.z, (S === 'L' ? 1 : -1) * [0, 1.25, 1.45, 1.0][j], g.w); } /* 기지개: 주먹 */
      if (g.name === 'stretch') { const k = S === 'L' ? 1 : -1, t1 = B[`J_Bip_${S}_Thumb1`], t2 = B[`J_Bip_${S}_Thumb2`], t3 = B[`J_Bip_${S}_Thumb3`]; /* 엄지도 감아 주먹 — 안 감으면 엄지척처럼 보임 */
        if (t1) t1.rotation.set(0, k * 0.8 * g.w, 0); if (t2) t2.rotation.set(0, k * 0.6 * g.w, 0); if (t3) t3.rotation.set(0, k * 0.5 * g.w, 0); } /* 축은 사진 4장을 비교해 고름(y축이 손바닥 쪽으로 감김) */
      ua.quaternion.copy(idle[0].slerp(ua.quaternion, g.w)); la.quaternion.copy(idle[1].slerp(la.quaternion, g.w)); hd.quaternion.copy(idle[2].slerp(hd.quaternion, g.w));
      ua.updateWorldMatrix(false, true);
    }
  }
  /** 크랭크 각도 crank(라디안)에 맞춰 온몸 자세 잡기 */
  pose(crank) {
    const G = this.G, B = this.B, s = this.scale; if (!G) return;
    this.torso(this.leanK || 1);
    for (const [S, sx, ph] of [['L', 1, Math.PI], ['R', -1, 0]]) { // 모델의 왼쪽 = +x. 페달 위상은 rider.js 와 같게(-x 쪽이 0)
      // 팔: 어깨 → 팔꿈치 → 손목. 손은 후드를 위에서 감싸 쥠(손끝은 앞·아래, 손등은 위·바깥, 엄지는 안쪽)
      // 체형을 바꾸면 뼈가 한쪽으로만 늘어난 상태라 팔다리를 굽힐 때 살짝 비틀려 손·발이 목표에서 어긋남(2026-11-28 확인)
      // → 실제로 간 자리를 재서 차이만큼 목표를 옮겨 다시 풂 (체형이 원래면 한 번만)
      const sh = this.boxPos(B[bn('UpperArm', S)]), hand = this.wrist(sx), back = V(sx * 0.5, 0.85, 0.1), N = 3; // back: 손등이 향하는 쪽. N: 보정 횟수 — 원래 체형도 다리뼈가 쉬는 자세에서 완전히 수직이 아니라 한 번에 풀면 발 5cm·손 3cm 어긋났음(2026-11-28) → 늘 3번
      for (let it = 0, tg = hand.clone(); it < N; it++) {
        const elbow = ik(sh, tg, this.len.upArm * s, this.len.foreArm * s, V(sx * 0.5, -0.5, -0.5));
        this.setQ(B[bn('UpperArm', S)], this.aimQ(bn('UpperArm', S), V(sx, 0, 0), elbow.clone().sub(sh)));
        this.setQ(B[bn('LowerArm', S)], this.basisQ(bn('LowerArm', S), sx, tg.clone().sub(elbow), back));
        this.setQ(B[bn('Hand', S)], this.basisQ(bn('Hand', S), sx, V(0, -0.22, 1), back));
        if (N > 1) { B[bn('UpperArm', S)].updateWorldMatrix(false, true); tg.add(hand.clone().sub(this.boxPos(B[bn('Hand', S)]))); } // 팔 뼈만 다시 계산 (몸 전체는 느림)
      }
      // 다리: 엉덩관절 → 무릎 → 페달 위 발목
      const hip = this.boxPos(B[bn('UpperLeg', S)]), ankle = this.ankleAt(crank + ph, sx);
      for (let it = 0, tg = ankle.clone(); it < N; it++) {
        const knee = ik(hip, tg, this.len.thigh * s, this.len.shin * s, V(sx * 0.1, 0.2, 1)), dn = V(0, -1, 0);
        this.setQ(B[bn('UpperLeg', S)], this.aimQ(bn('UpperLeg', S), dn, knee.clone().sub(hip)));
        this.setQ(B[bn('LowerLeg', S)], this.aimQ(bn('LowerLeg', S), dn, tg.clone().sub(knee)));
        this.setQ(B[bn('Foot', S)], this.pitchQ(bn('Foot', S), ankle.th / rad));
        if (N > 1) { B[bn('UpperLeg', S)].updateWorldMatrix(false, true); tg.add(ankle.clone().sub(this.boxPos(B[bn('Foot', S)]))); }
      }
    }
    if (!this.gripped) { this.gripped = true; // 손가락: 한 번만 굽혀 둠. 뼈 기준으로 왼손은 z축 +, 오른손은 − 가 손바닥 쪽 (모델을 앞으로 돌려 세워서 화면의 좌우와 뼈의 좌우가 반대 — 2026-11-27 반대로 넣었다가 손가락이 손등 쪽으로 꺾여 확인함)
      for (const [S, k] of [['L', 1], ['R', -1]]) {
        for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of [1, 2, 3]) { const b = B[`J_Bip_${S}_${f}${j}`]; if (b) b.rotation.set(0, 0, k * [0, 0.75, 1.0, 0.6][j]); }
        const t1 = B[`J_Bip_${S}_Thumb1`], t2 = B[`J_Bip_${S}_Thumb2`]; if (t1) t1.rotation.set(-0.5, 0, 0); if (t2) t2.rotation.set(-0.3, 0, 0); } }
  }
  /** 매 프레임: 눈 깜빡임 */
  tick(dt) {
    this.gT = (this.gT || 0) + dt; // 몸짓 시간
    const em = this.vrm.expressionManager; if (!em) return;
    this.blinkT -= dt; const t = this.blinkT; if (t < -0.14) this.blinkT = 2.5 + Math.random() * 3;
    const bl = t < 0 ? Math.sin((-t / 0.14) * Math.PI) : 0; em.setValue('blink', bl); em.update(); this.applyFace(bl);
  }
}
