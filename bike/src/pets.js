// 애완동물 (2026-11-28 무무 님 결정: 이름을 지어 줄 수 있고, 한 번에 한 마리가 함께함. 달릴 때도 옆에서 따라 뜀)
// 2026-12-05: 산 모델(CGTrader billl90 「LowPoly Cats pack」 15종 · 「LowPoly Dogs pack」 7종, Royalty Free License)로 바꿈. 네모난 시험용 동물·코드로 만든 인형 꼴은 없앰(무무 님: 「영원히 쓸 일 없으니 없애도록」).
// 좌표: 앞 = +z, 바닥 = y 0. update(dt, 속도 m/s): 서 있기 → 걷기 → 빠른 걸음 → 달리기
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { PET_KEY } from './petkey.js';
import { PET_KINDS, petBase } from './shop.js';
import { applyCoat } from './coat.js';
const loads = {};
/* 산 모델은 암호화한 묶음(pets/p/<이름>.bin)으로 실음 — 사용 조건: 사용자가 모델 파일을 꺼내 갈 수 없게(약관 21A.3). 묶는 도구: tools/bike/petbuild.sh → petpack.mjs. 원본·glb 는 저장소에 넣지 않음 */
async function loadPack(name) {
  const buf = await (await fetch(`pets/p/${name}.bin`)).arrayBuffer(), raw = new Uint8Array(PET_KEY.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
  return new GLTFLoader().parseAsync(plain, 'pets/p/');
}
const pack = (name) => (loads[name] ||= loadPack(name));
/* 품종(id = shop.js PET_KINDS 의 id). 고양이 15종은 뼈대가 같아 동작 묶음(cat_anim)을 함께 쓰고, 강아지는 품종마다 동작이 몸과 한 묶음. 동작 이름: [서 있기, 걷기, 빠른 걸음, 달리기] */
const CAT_CLIPS = ['Idle_1', 'Walk_F', 'Trot_F', 'Run_F'], DOG_CLIPS = ['idle_1', 'Walk_F', 'Trot_F', 'Run_F'];
/* 동작마다 「발이 땅을 미는 빠르기」(m/s)를 잼 — 제자리 동작이라, 땅에 닿아 있는 동안 발이 뒤로 가는 빠르기가 곧 그 동작이 어울리는 이동 속도.
   동물이 이 속도로 나아가면 발이 미끄러지지 않음. 품종·키마다 다르므로(코기와 셰퍼드) 표로 적지 않고 모델을 처음 받을 때 한 번 잼.
   (2026-12-07 무무 님: 「발이 미끄러져 나아가는 모양」, 「동물의 크기에 따라 다르게 적용」) */
function strideSpeeds(sc, clips, names, tall) {
  const inv = new THREE.Matrix4(), v = new THREE.Vector3(), mixer = new THREE.AnimationMixer(sc), out = {};
  sc.updateMatrixWorld(true); inv.copy(sc.matrixWorld).invert(); const k = sc.scale.y; // sc 기준 좌표로 재고 크기만 곱함(동물이 이미 어디 놓여 있든 상관없게)
  const bones = []; sc.traverse((o) => { if (o.isBone) bones.push(o); });
  const local = (o) => v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv).multiplyScalar(k).clone();
  const paws = bones.filter((o) => local(o).y < tall * 0.12 && !o.children.some((c) => c.isBone)); // 발끝 뼈: 서 있는 자세에서 바닥 가까이 있고 끝마디인 것
  for (const name of names.slice(1)) { const clip = clips.find((c) => c.name === name); if (!clip || !paws.length) continue;
    const act = mixer.clipAction(clip); act.play(); const N = 60, dt = clip.duration / N, track = paws.map(() => []);
    for (let i = 0; i <= N; i++) { mixer.setTime(i * dt); sc.updateMatrixWorld(true); paws.forEach((p, j) => track[j].push(local(p))); }
    act.stop(); const sp = [];
    for (const t of track) { const ys = t.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), lim = lo + (hi - lo) * 0.2; let sum = 0, n = 0;
      for (let i = 0; i < N; i++) if (t[i].y <= lim && t[i + 1].y <= lim) { sum += (t[i].z - t[i + 1].z) / dt; n++; } // 땅에 닿은 동안 뒤로(-z) 가는 빠르기
      if (n > 2 && sum / n > 0.05) sp.push(sum / n); }
    if (sp.length) { sp.sort((x, y) => x - y); out[name] = sp[sp.length >> 1]; }
    /* 네 발이 다 뜬 구간(체공): 발마다 「땅에 닿음」 = 그 발이 내려가는 가장 낮은 곳에서 20% 안. 어느 발도 닿지 않은 표본이 체공 */
    if (name === names[3]) { const lim = track.map((t) => { const ys = t.map((q) => q.y), lo = Math.min(...ys), hi = Math.max(...ys); return lo + (hi - lo) * 0.2; });
      out.footRange = track.map((t) => { const ys = t.map((q) => q.y); return Math.max(...ys) - Math.min(...ys); }).sort((a, b) => a - b)[track.length >> 1];
      out.air = []; for (let i = 0; i < N; i++) out.air.push(track.every((t, j) => t[i].y > lim[j]) ? 1 : 0); out.airFrac = out.air.reduce((a, b) => a + b, 0) / N;
      /* 앞뒤 발 간격(앞발 평균 z − 뒷발 평균 z): 가장 좁은 때가 「다리를 몸 아래로 모은」 순간. 앞발·뒷발은 한 바퀴 평균 z 의 부호로 가름 */
      const mz = track.map((t) => t.reduce((s, q) => s + q.z, 0) / t.length), F = track.filter((t, j) => mz[j] > 0), B = track.filter((t, j) => mz[j] <= 0);
      if (F.length && B.length) { out.sep = []; for (let i = 0; i < N; i++) out.sep.push(F.reduce((s, t) => s + t[i].z, 0) / F.length - B.reduce((s, t) => s + t[i].z, 0) / B.length); out.gather = out.sep.indexOf(Math.min(...out.sep)); } } }
  out.dur = names.map((n) => clips.find((c) => c.name === n)?.duration || 1);
  mixer.stopAllAction(); mixer.uncacheRoot(sc); return out;
}
const gaitCache = {};
/* 달리기 딛는 구간 빠르기 상한 (2026-12-08 무무 님: 「뚝뚝 끊기는 느낌」 → 실제 주행 화면 비교 영상 A·B·C 중 「일단 b로 해보자」).
   발이 안 미끄러지려면 25 km/h 에서 5.7배로 돌려야 해 장마다 다리 자세가 크게 건너뜀 → 4배까지만: 대신 빠를 때 발이 그만큼(25 km/h 에서 약 30 %) 미끄러짐 */
const RUN_CAP = 4;
/* 고속 달리기 계획 (2026-12-07 무무 님 23:11: 「펫이 더 팔딱거리는데?? 뛴 후 앞뒤발이 모일 때의 시간이 너무 짧게 느껴지는게 실제 고양이가 달릴때의 동작을 이해 못하고 있는 것 아니야?」)
   잰 결과(고양이 달리기 0.58초, 60장): ① 0~23장 앞발로 딛음 ② 24~31장 앞뒤 발이 몸 아래로 모임(간격 0~3 cm, 한 발씩 땅에 닿아 있음) ③ 32~52장 뒷발로 차고 나감 ④ 53~58장 네 발을 쭉 편 채 뜸.
   전에는 ④만 늘리고 ②를 딛는 구간으로 보아 5~6배로 빨리 돌림 → 모이자마자 펴짐(팔딱). 고양이·개가 빨리 달릴 때 오래 떠 있는 것은 ② 다리를 모은 채 뜬 때.
   그래서: 늘어난 시간의 70% 를 ②(모임) 창에, 30% 를 ④(편 채 뜸) 창에 씀. 창 안에서는 빠르기를 코사인으로 r → x → r 로 바꾸고, 몸을 그만큼 띄움(창 안에서 땅에 닿던 발도 떠 보이게).
   창 밖(①③ 딛는 구간)은 r = 속도 ÷ 그 동작이 어울리는 속도 → 발이 미끄러지지 않음. 한 바퀴 시간 = 동작 길이 ÷ 한계(lim). r ≤ lim 이면 늘이지 않음(동작 그대로).
   계획은 한 바퀴의 「동작 시각 ↔ 흐른 시간」 표(240칸)로 만들어 두고, 매 장면 흐른 시간만 더해 표에서 동작 시각을 찾음 — 장면이 끊겨도 정확함 */
function makePlan(r0, lim, dur, wins, tall, foot = 0, cap = Infinity) {
  const r = Math.min(r0, cap); /* cap: 딛는 구간 빠르기 상한(시험용 비교) — 넘으면 발이 그만큼 미끄러짐 */
  const M = 240, bump = (u) => 0.5 - 0.5 * Math.cos(2 * Math.PI * u), inW = (t, w) => { for (const s of [0, dur, -dur]) { const u = (t + s - (w.c - w.half)) / (2 * w.half); if (u >= 0 && u < 1) return u; } return -1; };
  const rateAt = (t, xs) => { for (let k = 0; k < wins.length; k++) { const u = inW(t, wins[k]); if (u >= 0) return r + (xs[k] - r) * bump(u); } return r; };
  const Tw = (k, x) => { const w = wins[k], S = 64; let s = 0; for (let i = 0; i < S; i++) { const u = (i + 0.5) / S; s += (2 * w.half) / S / (r + (x - r) * bump(u)); } return s; };
  const xs = wins.map(() => r), want = r0 > lim ? dur / lim : dur / r0, base = dur / r, extra = Math.max(0, want - base);
  if (extra > 1e-4) wins.forEach((w, k) => { const goal = Tw(k, r) + extra * w.share; let lo = 0.06, hi = r; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (Tw(k, m) > goal) lo = m; else hi = m; } xs[k] = (lo + hi) / 2; });
  const ph = new Float32Array(M + 1), tt = new Float32Array(M + 1), lift = new Float32Array(M + 1); let T = 0;
  for (let i = 0; i <= M; i++) { const t = i / M * dur; ph[i] = t; tt[i] = T; if (i < M) T += dur / M / rateAt(t + dur / M / 2, xs); }
  /* 몸 띄우기: 뜬 시간 h 의 포물선 높이 g·h²/8. ② 모임 창은 동작에서 한 발이 땅에 살짝(0~0.5 cm) 닿아 있으므로, 느리게 돌리면 그 발이 미끄러져 보임 → 발 들림 높이의 30% 만큼 띄워 네 발이 다 떠 보이게(모은 채 뜸).
     얼마나 느려졌는지(1 − x/r)에 비례해 0 → 전부로 커짐: 느려지지 않는 속도에서는 띄우지 않음 */
  const amp = wins.map((w, k) => { const s = Math.min(1, Math.max(0, (1 - xs[k] / r) / 0.5)), ball = 9.8 * Math.pow(0.7 * Tw(k, xs[k]), 2) / 8;
    return s * Math.min(tall * 0.1, w.share > 0.5 ? Math.max(ball, foot * 0.3) : ball); });
  for (let i = 0; i <= M; i++) { let l = 0; wins.forEach((w, k) => { const u = inW(ph[i], w); if (u >= 0) l += amp[k] * bump(u); }); lift[i] = l; }
  return { r, T, ph, tt, lift, xs, M, dur, hang: wins.map((w, k) => +Tw(k, xs[k]).toFixed(3)), amp: amp.map((a) => +(a * 100).toFixed(1)) };
}
/** 계획 표에서: 흐른 시간 t(0~T) → 동작 시각, 동작 시각 → 흐른 시간 */
function planPh(P, t) { let lo = 0, hi = P.M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.tt[m] <= t) lo = m; else hi = m; } const f = (t - P.tt[lo]) / ((P.tt[hi] - P.tt[lo]) || 1); return { ph: P.ph[lo] + (P.ph[hi] - P.ph[lo]) * f, lift: P.lift[lo] + (P.lift[hi] - P.lift[lo]) * f }; }
function planT(P, ph) { const i = Math.min(P.M - 1, Math.max(0, Math.floor(ph / P.dur * P.M))), f = ph / P.dur * P.M - i; return P.tt[i] + (P.tt[i + 1] - P.tt[i]) * f; }
/** 창 [W0, W1] 안에서 0→1 로 가는 자리(창이 동작 끝을 넘어 감겨도 됨), 밖이면 -1 */
function phaseIn(t, W0, W1, D) { for (const s of [0, D, -D]) { const tt = t + s; if (tt >= W0 && tt < W1) return (tt - W0) / (W1 - W0); } return -1; }
/** 달리기 동작을 넘기는 빠르기: 창 밖은 r, 창 안은 코사인으로 r → x(가운데) → r */
function warpRate(t, r, x, W0, W1) { const u = phaseIn(t, W0, W1, warpRate.D || 1); if (u < 0) return r; const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * u); return r + (x - r) * w; }
/** 꼭짓점마다 털(1)·눈동자(2)·그대로(0) 가르기 — 색판의 같은 색 칸을 쓰는 꼭짓점끼리 묶어, 머리 앞의 작은 묶음(눈·코·입·귀 안쪽)과 발바닥은 그대로,
 *  그중 흰색·검정·분홍이 아니고 양 귀만큼 넓지 않은 묶음 가운데 가장 높이 있고 짙은 것을 눈동자로 봄(2026-12-08 고양이·강아지 5종 색판을 재서 정함). 모델(품종)마다 한 번 */
function furMask(mesh) {
  const G = mesh.geometry; if (G.attributes.aFur) return; const map = mesh.material.map, im = map?.image, uv = G.attributes.uv, P = G.attributes.position, N = P.count, f = new Float32Array(N).fill(1);
  if (im && uv) { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, im.width, im.height).data;
    G.computeBoundingBox(); const bb = G.boundingBox, sz = new THREE.Vector3().subVectors(bb.max, bb.min), S = new Map(), key = new Array(N);
    for (let i = 0; i < N; i++) { const px = Math.min(im.width - 1, Math.floor(uv.getX(i) * im.width)), py = Math.min(im.height - 1, Math.floor((map.flipY ? 1 - uv.getY(i) : uv.getY(i)) * im.height)), o = (py * im.width + px) * 4;
      const k = (D[o] >> 3) + ',' + (D[o + 1] >> 3) + ',' + (D[o + 2] >> 3); key[i] = k; let s = S.get(k); if (!s) S.set(k, s = { c: [D[o], D[o + 1], D[o + 2]], mn: [1, 1, 1], mx: [0, 0, 0], idx: [] }); s.idx.push(i);
      const q = [(P.getX(i) - bb.min.x) / sz.x, (P.getY(i) - bb.min.y) / sz.y, (P.getZ(i) - bb.min.z) / sz.z]; for (let a = 0; a < 3; a++) { s.mn[a] = Math.min(s.mn[a], q[a]); s.mx[a] = Math.max(s.mx[a], q[a]); } }
    let eye = null, best = -1;
    for (const s of S.values()) { const feat = (s.mn[2] > 0.8 && s.mx[1] - s.mn[1] < 0.3) || s.mx[1] < 0.06; if (!feat) continue; for (const i of s.idx) f[i] = 0;
      const [r, g, b] = s.c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
      if (s.mx[1] < 0.06 || mn > 200 || mx < 30 || (r > 200 && g < 175 && b > 60) /* 분홍(코·혀)만 — 노란·주황 눈(파랑 0)은 남김: 처음엔 빠져 러시안 블루·브리티시·스핑크스 눈을 못 찾았음 */ || s.mx[0] - s.mn[0] > 0.85) continue;
      const sc = (s.mn[1] + s.mx[1]) / 2 + 0.3 * sat; if (sc > best) { best = sc; eye = s; } }
    if (eye) for (const i of eye.idx) f[i] = 2; }
  G.setAttribute('aFur', new THREE.BufferAttribute(f, 1));
}
function model(kind) {
  kind = petBase(kind); /* `cat-Simple#2` 같은 마리 번호는 떼고 품종으로 */ const K = PET_KINDS.find((k) => k.id === kind), cat = K.type === 'cat', tall = K.tall, names = cat ? CAT_CLIPS : DOG_CLIPS, g = new THREE.Group(); let mixer = null, acts = null, cur = null, dead = false, gait = 0, nat = null, cut = null, lim = 3, rate = 1, hang = 0, inner = null, baseY = 0, dur3 = 1, ph3 = 0, gaitWarp = {}, runWins = [], oldWin = [], plan = null, air = { n: 60, start: 0, len: 0 };
  Promise.all([pack(K.pack), cat ? pack('cat_anim') : null]).then(([gltf, anim]) => { if (dead) return;
    const sc = cloneSkinned(gltf.scene); sc.updateMatrixWorld(true); furMesh = null; sc.traverse((o) => { if (o.isSkinnedMesh || o.isMesh) furMesh ||= o; }); const box = new THREE.Box3().setFromObject(sc, true), k = tall / (box.max.y - box.min.y);
    sc.scale.multiplyScalar(k); sc.position.y = -box.min.y * k; inner = sc; baseY = sc.position.y; sc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); g.add(sc);
    const clips = (anim || gltf).animations;
    (window.__petDbg ||= {})[kind] = { sc, clips, names }; /* 시험용: 동작을 한 장면씩 재 보는 데 씀(화면에는 영향 없음) */
    /* 걸음 기준 (2026-12-07 무무 님: 「달리기 모션 적용 속도를 훨씬 낮춰야」, 「구간별로 나눠서」, 「동물의 크기에 따라 다르게」)
       nat[i] = 그 걸음 동작이 어울리는 속도(잰 값, 크기에 비례 — 고양이 걷기 0.29 · 빠른 걸음 0.71 · 달리기 1.21 m/s / 리트리버 0.45 · 0.62 · 1.34).
       cut = 걸음을 올리는 속도: ① 다리 길이 L(키의 0.58, Claude 어림)로 본 자연스러운 경계 — 프루드 수 v²/(g·L) 0.5 에서 걷기→빠른 걸음, 2.5 에서 →달리기 —
            ② 아래 걸음을 1.7배보다 빨리 돌려야 하는 속도 — 둘 중 낮은 쪽. 이 모델 동작은 느린 속도에 맞춰져 있어 실제로는 ②가 정함(고양이: 1.8 km/h 부터 빠른 걸음, 4.3 km/h 부터 달리기).
       lim = 달리기 동작을 돌리는 가장 빠른 배수: 발 구르는 횟수가 작은 동물 초당 5.2번 ~ 큰 동물 4.2번을 넘지 않게(그보다 빠르면 다리가 떨리는 것처럼 보임) */
    const L = tall * 0.58, sp = (gaitCache[kind] ||= strideSpeeds(sc, clips, names, tall)), fr = (f) => Math.sqrt(f * 9.8 * L);
    nat = [0, sp[names[1]] || fr(0.06), sp[names[2]] || fr(0.2), sp[names[3]] || fr(0.7)];
    cut = [0.3, Math.min(fr(0.5), nat[1] * 1.7), Math.min(fr(2.5), nat[2] * 1.7)];
    lim = THREE.MathUtils.clamp(5.2 - (tall - 0.34) / 0.36, 4.2, 5.2) * sp.dur[3];
    dur3 = sp.dur[3]; warpRate.D = dur3;
    { const N = (sp.air || []).length || 60, fr = dur3 / N, W = []; if (sp.gather >= 0) W.push({ c: (sp.gather + 0.5) * fr, half: N * 0.09 * fr, share: 0.7 }); /* ② 모임: 가장 좁은 장 ±5장쯤 */
      const A = sp.air || []; let best = 0, s0 = 0; for (let i = 0; i < A.length; i++) if (A[i]) { let j = i; while (j < A.length && A[j]) j++; if (j - i > best) { best = j - i; s0 = i; } i = j; }
      if (best) W.push({ c: (s0 + best / 2) * fr, half: (best / 2 + 1) * fr, share: W.length ? 0.3 : 1 }); /* ④ 편 채 뜸: 뜬 장 + 앞뒤 한 장 */ runWins = W; oldWin = best ? [{ c: (s0 + best / 2) * fr, half: best * 1.5 * fr, share: 1 }] : []; /* oldWin: 12-07 22:23 판 방식(편 채 뜬 구간만 넓게) — 비교 사진용 */ } { const A = sp.air || []; let best = 0, s0 = 0; for (let i = 0; i < A.length; i++) if (A[i]) { let j = i; while (j < A.length && A[j]) j++; if (j - i > best) { best = j - i; s0 = i; } i = j; } air = { n: A.length || 60, start: s0, len: best }; } /* 가장 긴 체공 구간 하나 */
    (window.__petGait ||= {})[kind] = { nat: nat.map((x) => +x.toFixed(2)), cut: cut.map((x) => +x.toFixed(2)), lim: +lim.toFixed(2), measured: Object.keys(sp).length - 1, airFrac: sp.airFrac, air: (sp.air || []).join('') };
    if (coat) setCoat(coat);
    mixer = new THREE.AnimationMixer(sc); acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c);
  }).catch((e) => { console.warn('[pet]', e); window.__report?.('동물', e); });
  let furMesh = null, coat = null, origMat = null; /* 펫 모습(무늬·색·눈) — 고르기 전(coat 없음)에는 모델 원래 모습 */
  const setCoat = (c) => { coat = c; if (!furMesh) return; origMat ||= furMesh.material;
    if (!c) { furMesh.material = origMat; return; } furMask(furMesh); if (furMesh.material === origMat) furMesh.material = origMat.clone();
    furMesh.geometry.computeBoundingBox(); const wk = (c.white ?? (['cow', 'calico'].includes(c.type) ? 50 : 0)) / 100; /* 막대 값(0~100) → 셰이더 값. 크기 50 = 보통(fine 1), 흰 부분 = 양말·가슴·입·배 + 젖소·삼색 흰 칸 */
    applyCoat(furMesh.material, furMesh.geometry.boundingBox, { ...c, seed: c.seed ?? 3.1, fine: 1.5 - (c.size ?? 50) / 100, whiteK: wk, white: [wk * 0.6, wk * 0.9, wk * 0.8, wk * 0.9].map((v) => (wk < 0.05 ? 0 : v)) }); };
  const play = (name, speed) => { const a = acts[name] || acts[names[0]]; if (!a) return; a.timeScale = speed; if (cur === a) return; a.reset().play(); if (cur) cur.crossFadeTo(a, 0.3, false); cur = a; };
  /* 속도 → 걸음(0 서 있기 · 1 걷기 · 2 빠른 걸음 · 3 달리기). 경계에서 왔다 갔다 하지 않게 내려갈 때는 12% 낮은 속도에서 바뀜.
     동작 빠르기 = 속도 ÷ 그 동작이 어울리는 속도 → 발이 땅을 미는 빠르기가 이동 속도와 같아져 미끄러지지 않음.
     달리기가 한계(lim: 초당 발 구름 4.2~5.2번)를 넘는 속도일 때 — 2026-12-07 무무 님: 「더 빠르게 하지 말고 대신 한계를 넘을 시 양발이 다 떠있는 시간(체공시간)을 늘려 정말로 달리는듯한 느낌을」:
       땅을 딛는 구간은 속도에 맞는 빠르기(r)로 돌려 발이 미끄러지지 않게 하고, 네 발이 다 뜬 구간(동작의 7~10%, strideSpeeds 가 잼)은 천천히(x) 돌려 한 바퀴 시간이 한계에 머물게 함.
       (1−a)/r + a/x = 1/lim → x = a ÷ (1/lim − (1−a)/r). 뜬 시간이 길어진 만큼 몸도 더 높이 뜸: 높이 = 1.5 × 중력 × 뜬 시간² ÷ 8 (던진 물체의 꼭대기 높이에 조금 과장), 키의 1/4 까지.
       예) 고양이 시속 25 km: 딛는 구간 5.7배·뜬 구간 0.5배 → 뜬 시간 0.05 → 0.10초. 그 전(lim 에서 묶고 발이 미끄러지게 둠)과 달리 발이 미끄러지지 않음 */
  /* 뒤돌아보기: 산 묶음에 그런 동작이 없어(68개 중 없음) 달리는 동작 위에 가슴·목·머리 뼈를 덧돌림 — 가슴 25° + 목 50° + 머리 55° = 130°, 자전거 쪽(동물의 왼쪽 = +x)으로.
     0.35초에 돌리고 1.1초 보고 0.45초에 되돌림. 뼈 이름은 고양이(spine_05)·강아지(Spine_05) 모두 같음(대소문자만 다름) */
  const LOOK = [[/^spine_05$/i, 25], [/^neck$/i, 50], [/^head$/i, 55]], qp = new THREE.Quaternion(), qy = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0); let lookT = -1, lookBones = null;
  const applyLook = (dt) => { if (lookT < 0) return; lookT += dt; const T = 1.9; if (lookT > T) { lookT = -1; return; }
    const e = lookT < 0.35 ? lookT / 0.35 : lookT < 1.45 ? 1 : (T - lookT) / 0.45, k = e * e * (3 - 2 * e);
    lookBones ||= LOOK.map(([re, deg]) => { let b = null; g.traverse((o) => { if (o.isBone && re.test(o.name)) b = o; }); return b && [b, deg * Math.PI / 180]; }).filter(Boolean);
    for (const [b, a] of lookBones) { b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qp); qy.setFromAxisAngle(UP, a * k); b.quaternion.premultiply(qp.clone().invert().multiply(qy).multiply(qp)); } };
  return { setCoat, group: g, top: tall, get gait() { return gait; }, get rate() { return rate; }, get hang() { return hang; }, get looking() { return lookT >= 0; }, lookBack() { lookT = 0; }, /* 시험용: 속도 v 에서 한 바퀴를 n 등분한 [동작 시각, 몸 높이] */ debugAt(v, ts, cap) { const r = v / nat[3], P = makePlan(Math.max(r, 0.6), lim, dur3, runWins, tall, gaitCache[kind]?.footRange || 0, cap); return { T: P.T, f: ts.map((t) => { const s = planPh(P, ((t % P.T) + P.T) % P.T); return [s.ph, s.lift]; }) }; }, debugPlan(v, n = 12, onlyAir) { const r = v / nat[3], P = makePlan(Math.max(r, 0.6), lim, dur3, onlyAir ? oldWin : runWins, tall, onlyAir ? 0 : gaitCache[kind]?.footRange || 0); return { T: P.T, hang: P.hang, amp: P.amp, wins: runWins, dur: dur3, sep: gaitCache[kind]?.sep, air: gaitCache[kind]?.air, frames: [...Array(n)].map((_, i) => { const s = planPh(P, i / n * P.T); return [s.ph, s.lift]; }) }; }, update(dt, v) { if (!mixer) return;
      let up = gait; while (up < 3 && v >= cut[up]) up++; while (up > 0 && v < cut[up - 1] * 0.88) up--; gait = up;
      const r = gait ? v / nat[gait] : 1; let lift = 0; hang = 0;
      if (gait < 3) { rate = gait ? THREE.MathUtils.clamp(r, 0.55, 1.9) : 1; play(names[gait], rate); }
      else { /* 달리기: 위 makePlan 의 계획 표대로 (② 모임 70% · ④ 편 채 뜸 30%) */
        const A = acts[names[3]]; if (cur !== A) ph3 = 0; play(names[3], 0); rate = Math.max(r, 0.6);
        const key = Math.round(rate * 20); if (!plan || plan.key !== key) { plan = makePlan(rate, lim, dur3, runWins, tall, gaitCache[kind]?.footRange || 0, RUN_CAP); plan.key = key; }
        const frz = window.__petFreeze; if (frz) { ph3 = frz.ph; lift = frz.lift; } else { let t = planT(plan, ph3) + dt; t %= plan.T; const s = planPh(plan, t); ph3 = s.ph; lift = s.lift; }
        A.time = ph3; hang = plan.hang[0] || 0; }
      mixer.update(dt); if (inner) inner.position.y = baseY + lift; applyLook(dt); },
    kill() { dead = true; mixer?.stopAllAction(); } };
}

/** 동물 하나 만들기 → { group, update(dt, 속도), setName(이름), dispose() }. 이름표는 머리 위에 뜨는 작은 글자(앉아 있을 때만 보임) */
export function makePet(kind, coat = null) {
  const p = model(kind); if (coat) p.setCoat(coat);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); label.scale.set(0.5, 0.125, 1); label.position.y = p.top + 0.07; label.visible = false; p.group.add(label);
  let named = false, sayT = 0;
  /* 말풍선(「3 km!」「20분!」): 울음 알림 때 머리 위에 3초. 달리는 중에도 보임(이름표는 서 있을 때만) */
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 112; const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: btex, transparent: true, depthWrite: false, depthTest: false, fog: false, sizeAttenuation: false })); bubble.scale.set(0.2, 0.0875, 1); bubble.position.y = p.top + 0.3; /* sizeAttenuation 끔: 멀리 있어도(바이커 시선 2.6 m 앞, 뒤에서 보기 4 m 앞) 화면에서 같은 크기로 읽히게 */ bubble.visible = false; bubble.renderOrder = 20; p.group.add(bubble);
  return { group: p.group, kind, get gait() { return p.gait; }, get rate() { return p.rate; }, get hang() { return p.hang; }, get looking() { return p.looking; }, get saying() { return bubble.visible; }, lookBack: () => p.lookBack(), debugPlan: (...a) => p.debugPlan(...a), debugAt: (...a) => p.debugAt(...a), /* 말풍선 크기를 화면 시야각에 맞춤(바이커 시선은 105°로 넓어 같은 값이면 2.3배 작게 보였음): k = tan(시야각/2) ÷ tan(30°) */ setView(k) { bubble.scale.set(0.2 * k, 0.0875 * k, 1); },
    update(dt, v) { p.update(dt, v); label.visible = named && v < 0.4 && sayT <= 0; if (sayT > 0) { sayT -= dt; bubble.visible = sayT > 0; bubble.material.opacity = Math.min(1, sayT / 0.3); } },
    say(text, sec = 3) { const x = bc.getContext('2d'); x.clearRect(0, 0, 256, 112); x.font = '800 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = Math.min(248, x.measureText(text).width + 44);
      x.fillStyle = '#fff'; x.strokeStyle = 'rgba(15,20,28,.85)'; x.lineWidth = 5; x.beginPath(); x.roundRect(128 - w / 2, 6, w, 72, 30); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(112, 76); x.lineTo(128, 104); x.lineTo(146, 76); x.closePath(); x.fill(); x.stroke(); x.fillRect(110, 66, 40, 12); // 꼬리(테두리 이음매 덮음)
      x.fillStyle = '#16202b'; x.fillText(text, 128, 44, 230); btex.needsUpdate = true; sayT = sec; bubble.visible = true; },
    setCoat: (c) => p.setCoat(c),
    quiet(on) { if (on) { bubble.visible = false; label.visible = false; } }, /* 인증샷 찍는 순간: 말풍선·이름표가 사진에 떠 보이지 않게(다음 장면에 update 가 되살림) */
    setName(name) { named = !!name; const x = cv.getContext('2d'); x.clearRect(0, 0, 256, 64); if (!name) { tex.needsUpdate = true; return; }
      x.font = '700 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = Math.min(240, x.measureText(name).width + 28);
      x.fillStyle = 'rgba(15,20,28,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 10, w, 44, 22); x.fill(); x.fillStyle = '#fff'; x.fillText(name, 128, 33, 220); tex.needsUpdate = true; },
    dispose() { p.kill(); tex.dispose(); label.material.dispose(); btex.dispose(); bubble.material.dispose(); } };
}
