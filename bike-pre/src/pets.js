// 애완동물 (2026-11-28 무무 님 결정: 이름을 지어 줄 수 있고, 한 번에 한 마리가 함께함. 달릴 때도 옆에서 따라 뜀)
// 2026-12-05: 산 모델(CGTrader billl90 「LowPoly Cats pack」 15종 · 「LowPoly Dogs pack」 7종, Royalty Free License)로 바꿈. 네모난 시험용 동물·코드로 만든 인형 꼴은 없앰(무무 님: 「영원히 쓸 일 없으니 없애도록」).
// 좌표: 앞 = +z, 바닥 = y 0. update(dt, 속도 m/s): 서 있기 → 걷기 → 빠른 걸음 → 달리기
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { PET_KEY } from './petkey.js';
import { PET_KINDS } from './shop.js';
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
    if (sp.length) { sp.sort((x, y) => x - y); out[name] = sp[sp.length >> 1]; } }
  out.dur = names.map((n) => clips.find((c) => c.name === n)?.duration || 1);
  mixer.stopAllAction(); mixer.uncacheRoot(sc); return out;
}
const gaitCache = {};
function model(kind) {
  const K = PET_KINDS.find((k) => k.id === kind), cat = K.type === 'cat', tall = K.tall, names = cat ? CAT_CLIPS : DOG_CLIPS, g = new THREE.Group(); let mixer = null, acts = null, cur = null, dead = false, gait = 0, nat = null, cut = null, lim = 3, rate = 1;
  Promise.all([pack(K.pack), cat ? pack('cat_anim') : null]).then(([gltf, anim]) => { if (dead) return;
    const sc = cloneSkinned(gltf.scene); sc.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(sc, true), k = tall / (box.max.y - box.min.y);
    sc.scale.multiplyScalar(k); sc.position.y = -box.min.y * k; sc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); g.add(sc);
    const clips = (anim || gltf).animations;
    /* 걸음 기준 (2026-12-07 무무 님: 「달리기 모션 적용 속도를 훨씬 낮춰야」, 「구간별로 나눠서」, 「동물의 크기에 따라 다르게」)
       nat[i] = 그 걸음 동작이 어울리는 속도(잰 값, 크기에 비례 — 고양이 걷기 0.29 · 빠른 걸음 0.71 · 달리기 1.21 m/s / 리트리버 0.45 · 0.62 · 1.34).
       cut = 걸음을 올리는 속도: ① 다리 길이 L(키의 0.58, Claude 어림)로 본 자연스러운 경계 — 프루드 수 v²/(g·L) 0.5 에서 걷기→빠른 걸음, 2.5 에서 →달리기 —
            ② 아래 걸음을 1.7배보다 빨리 돌려야 하는 속도 — 둘 중 낮은 쪽. 이 모델 동작은 느린 속도에 맞춰져 있어 실제로는 ②가 정함(고양이: 1.8 km/h 부터 빠른 걸음, 4.3 km/h 부터 달리기).
       lim = 달리기 동작을 돌리는 가장 빠른 배수: 발 구르는 횟수가 작은 동물 초당 5.2번 ~ 큰 동물 4.2번을 넘지 않게(그보다 빠르면 다리가 떨리는 것처럼 보임) */
    const L = tall * 0.58, sp = (gaitCache[kind] ||= strideSpeeds(sc, clips, names, tall)), fr = (f) => Math.sqrt(f * 9.8 * L);
    nat = [0, sp[names[1]] || fr(0.06), sp[names[2]] || fr(0.2), sp[names[3]] || fr(0.7)];
    cut = [0.3, Math.min(fr(0.5), nat[1] * 1.7), Math.min(fr(2.5), nat[2] * 1.7)];
    lim = THREE.MathUtils.clamp(5.2 - (tall - 0.34) / 0.36, 4.2, 5.2) * sp.dur[3];
    (window.__petGait ||= {})[kind] = { nat: nat.map((x) => +x.toFixed(2)), cut: cut.map((x) => +x.toFixed(2)), lim: +lim.toFixed(2), measured: Object.keys(sp).length - 1 };
    mixer = new THREE.AnimationMixer(sc); acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c);
  }).catch((e) => { console.warn('[pet]', e); window.__report?.('동물', e); });
  const play = (name, speed) => { const a = acts[name] || acts[names[0]]; if (!a) return; a.timeScale = speed; if (cur === a) return; a.reset().play(); if (cur) cur.crossFadeTo(a, 0.3, false); cur = a; };
  /* 속도 → 걸음(0 서 있기 · 1 걷기 · 2 빠른 걸음 · 3 달리기). 경계에서 왔다 갔다 하지 않게 내려갈 때는 12% 낮은 속도에서 바뀜.
     동작 빠르기 = 속도 ÷ 그 동작이 어울리는 속도 → 발이 땅을 미는 빠르기가 이동 속도와 같아져 미끄러지지 않음.
     달리기는 lim 의 80% 까지는 그대로 따라가고, 그 위로는 천천히만 빨라지다 lim 에서 멈춤 — 자전거 속도(시속 20~40 km)를 발 구름만으로 맞추려면 초당 8~12번을 굴러야 해 떨림처럼 보이므로,
     그 구간에서는 「빨라질수록 더 빨리 구르되 자연스러운 한계까지만」으로 함(발이 조금 미끄러지는 것은 받아들임, Claude 판단) */
  return { group: g, top: tall, get gait() { return gait; }, get rate() { return rate; }, update(dt, v) { if (!mixer) return;
      let up = gait; while (up < 3 && v >= cut[up]) up++; while (up > 0 && v < cut[up - 1] * 0.88) up--; gait = up;
      const r = gait ? v / nat[gait] : 1, knee = lim * 0.8; rate = !gait ? 1 : gait < 3 ? THREE.MathUtils.clamp(r, 0.55, 1.9) : r <= knee ? Math.max(r, 0.6) : Math.min(lim, knee + (r - knee) * 0.25);
      play(names[gait], rate); mixer.update(dt); },
    kill() { dead = true; mixer?.stopAllAction(); } };
}

/** 동물 하나 만들기 → { group, update(dt, 속도), setName(이름), dispose() }. 이름표는 머리 위에 뜨는 작은 글자(앉아 있을 때만 보임) */
export function makePet(kind) {
  const p = model(kind);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); label.scale.set(0.5, 0.125, 1); label.position.y = p.top + 0.07; label.visible = false; p.group.add(label);
  let named = false;
  return { group: p.group, kind,
    update(dt, v) { p.update(dt, v); label.visible = named && v < 0.4; },
    setName(name) { named = !!name; const x = cv.getContext('2d'); x.clearRect(0, 0, 256, 64); if (!name) { tex.needsUpdate = true; return; }
      x.font = '700 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = Math.min(240, x.measureText(name).width + 28);
      x.fillStyle = 'rgba(15,20,28,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 10, w, 44, 22); x.fill(); x.fillStyle = '#fff'; x.fillText(name, 128, 33, 220); tex.needsUpdate = true; },
    dispose() { p.kill(); tex.dispose(); label.material.dispose(); } };
}
