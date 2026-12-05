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
function model(kind) {
  const K = PET_KINDS.find((k) => k.id === kind), cat = K.type === 'cat', tall = K.tall, names = cat ? CAT_CLIPS : DOG_CLIPS, g = new THREE.Group(); let mixer = null, acts = null, cur = null, dead = false;
  Promise.all([pack(K.pack), cat ? pack('cat_anim') : null]).then(([gltf, anim]) => { if (dead) return;
    const sc = cloneSkinned(gltf.scene); sc.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(sc, true), k = tall / (box.max.y - box.min.y);
    sc.scale.multiplyScalar(k); sc.position.y = -box.min.y * k; sc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); g.add(sc);
    mixer = new THREE.AnimationMixer(sc); acts = {}; for (const c of (anim || gltf).animations) acts[c.name] = mixer.clipAction(c);
  }).catch((e) => { console.warn('[pet]', e); window.__report?.('동물', e); });
  const play = (name, speed) => { const a = acts[name] || acts[names[0]]; if (!a) return; a.timeScale = speed; if (cur === a) return; a.reset().play(); if (cur) cur.crossFadeTo(a, 0.25, false); cur = a; };
  /* 속도에 맞는 동작: 0.4 m/s 아래 서 있기, 2.2 아래 걷기, 5 아래 빠른 걸음, 그 위 달리기. 발이 미끄러져 보이지 않게 동작 빠르기를 속도에 맞춤 */
  return { group: g, top: tall, update(dt, v) { if (!mixer) return; if (v < 0.4) play(names[0], 1); else if (v < 2.2) play(names[1], THREE.MathUtils.clamp(v / 1.2, 0.8, 2)); else if (v < 5) play(names[2], THREE.MathUtils.clamp(v / 3, 0.8, 1.8)); else play(names[3], THREE.MathUtils.clamp(v / 6.5, 0.9, 2.2)); mixer.update(dt); },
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
