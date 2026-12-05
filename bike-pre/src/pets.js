// 애완동물 (2026-11-28 무무 님 결정: 고양이·강아지·토끼·병아리, 이름을 지어 줄 수 있고, 한 번에 한 마리가 함께함. 달릴 때도 옆에서 따라 뜀)
// 모양은 파일 없이 코드로 만든 둥근 인형 꼴(공·대롱·원뿔). 네발짐승 셋은 같은 뼈대(quad)에 치수·귀·꼬리만 다르게, 병아리는 따로.
// 좌표: 앞 = +z, 바닥 = y 0. update(dt, 속도 m/s): 속도가 있으면 달리고, 없으면 앉아서 두리번거림
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { PET_KEY } from './petkey.js';
// 종류 목록·값·레벨 규칙은 shop.js (PET_KINDS)
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0 });
const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; return o; };
const ball = (m, r, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 18, 14), m); o.scale.set(sx, sy, sz); return o; };
const put = (parent, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); parent.add(o); return o; };
const grp = (parent, x = 0, y = 0, z = 0) => put(parent, new THREE.Group(), x, y, z);
const DARK = 0x2a2420;
const SPEC = {
  cat: { col: 0xe9a24e, col2: 0xfff3df, bl: 0.17, bh: 0.085, bw: 0.078, legH: 0.115, legR: 0.022, hr: 0.08, muz: 0.4, ears: 'cat', tail: 'cat' },
  dog: { col: 0xd89a5c, col2: 0xfff6ea, bl: 0.2, bh: 0.1, bw: 0.092, legH: 0.155, legR: 0.028, hr: 0.092, muz: 0.62, ears: 'dog', tail: 'dog' },
  rabbit: { col: 0xf4f1ec, col2: 0xf3b7c2, bl: 0.13, bh: 0.092, bw: 0.085, legH: 0.055, legR: 0.024, hr: 0.074, muz: 0.36, ears: 'rabbit', tail: 'rabbit' },
};

function quad(S) {
  const M = mat(S.col), M2 = mat(S.col2), MD = mat(DARK), g = new THREE.Group(), standY = S.legH + S.bh, sitY = S.legH + 0.956 * S.bh - 0.245 * S.bl, len = S.legH + 0.5 * S.bh;
  const body = grp(g, 0, standY, 0);
  put(body, ball(M, 1, S.bw, S.bh, S.bl)); put(body, ball(M2, 1, S.bw * 0.78, S.bh * 0.8, S.bl * 0.62), 0, -S.bh * 0.28, S.bl * 0.3); // 몸통 + 밝은 가슴·배
  const neck = grp(body, 0, S.bh * 0.75, S.bl * 0.78), head = grp(neck, 0, S.hr * 0.55, S.hr * 0.25);
  put(head, ball(M, S.hr, 1, 0.92, 0.96));
  put(head, ball(M2, S.hr * 0.46, 1.15, 0.8, S.muz / 0.4), 0, -S.hr * 0.22, S.hr * (0.62 + S.muz * 0.35)); put(head, ball(MD, S.hr * 0.11, 1.3, 0.9, 1), 0, -S.hr * 0.12, S.hr * (0.98 + S.muz * 0.72)); // 주둥이 + 코
  const eyes = [-1, 1].map((sx) => put(head, ball(MD, S.hr * 0.115), sx * S.hr * 0.4, S.hr * 0.16, S.hr * 0.8));
  const ears = [-1, 1].map((sx) => { const e = grp(head, sx * S.hr * (S.ears === 'rabbit' ? 0.3 : 0.55), S.hr * (S.ears === 'rabbit' ? 0.8 : 0.66), -S.hr * 0.05);
    if (S.ears === 'rabbit') { put(e, mesh(new THREE.CapsuleGeometry(S.hr * 0.2, S.hr * 1.5, 4, 10), M), 0, S.hr * 0.85, 0).scale.z = 0.5; put(e, mesh(new THREE.CapsuleGeometry(S.hr * 0.11, S.hr * 1.2, 4, 8), M2), 0, S.hr * 0.85, S.hr * 0.07).scale.z = 0.4; e.rotation.z = -sx * 0.14; }
    else { const k = S.ears === 'cat' ? 1 : 0.85; put(e, mesh(new THREE.ConeGeometry(S.hr * 0.36 * k, S.hr * 0.62 * k, 4), M), 0, S.hr * 0.2, 0).rotation.y = Math.PI / 4; put(e, mesh(new THREE.ConeGeometry(S.hr * 0.2 * k, S.hr * 0.4 * k, 4), M2), 0, S.hr * 0.17, S.hr * 0.07).rotation.y = Math.PI / 4; e.rotation.z = -sx * 0.25; }
    return e; });
  if (S.ears === 'cat') for (const sx of [-1, 1]) for (const a of [-0.18, 0.12]) { const w = put(head, mesh(new THREE.CylinderGeometry(0.0016, 0.0016, S.hr * 0.75, 4), M2), sx * S.hr * 0.72, -S.hr * 0.2, S.hr * 0.78); w.rotation.z = Math.PI / 2 + sx * a; w.castShadow = false; } // 수염
  const leg = (sx, sz) => { const p = grp(body, sx * S.bw * 0.6, -S.bh * 0.5, sz * S.bl * 0.62); put(p, mesh(new THREE.CapsuleGeometry(S.legR, len - S.legR * 2, 4, 8), M), 0, -len / 2, 0); put(p, ball(M2, S.legR * 1.25, 1, 0.7, 1.3), 0, -len + S.legR * 0.7, S.legR * 0.5); return p; };
  const fl = [leg(-1, 1), leg(1, 1)], hl = [leg(-1, -1), leg(1, -1)];
  const tail = grp(body, 0, S.bh * 0.35, -S.bl * 0.92), tseg = [];
  if (S.tail === 'cat') { let p = tail; for (let i = 0; i < 5; i++) { const s = grp(p, 0, i ? 0.05 : 0, 0); put(s, mesh(new THREE.CapsuleGeometry(0.014 - i * 0.0012, 0.05, 4, 8), M), 0, 0.03, 0); tseg.push(s); p = s; } tail.rotation.x = -1.0; }
  else if (S.tail === 'dog') { const s = grp(tail); put(s, mesh(new THREE.TorusGeometry(0.045, 0.02, 8, 14, Math.PI * 1.25), M), 0, 0.05, -0.01).rotation.y = Math.PI / 2; tseg.push(s); }
  else put(tail, ball(M2 === M ? M : mat(0xffffff), 0.038), 0, -S.bh * 0.25, -0.01);
  let t = Math.random() * 10, ph = 0, sit = 1;
  const update = (dt, v) => {
    t += dt; const run = v > 0.4; sit += ((run ? 0 : 1) - sit) * Math.min(1, dt * 6);
    const hop = S.ears === 'rabbit', A = run ? Math.min(0.95, 0.4 + v * 0.05) : 0; if (run) ph += dt * Math.min(22, 7 + v * 1.6);
    const up = hop ? Math.max(0, Math.sin(ph)) * 0.07 : Math.abs(Math.sin(ph)) * 0.014 * (run ? 1 : 0);
    body.position.y = THREE.MathUtils.lerp(standY, sitY, sit) + (run ? up : Math.sin(t * 2.2) * 0.0025);
    body.rotation.x = -0.42 * sit + (run ? Math.sin(ph + 0.6) * (hop ? 0.16 : 0.07) : 0);
    const f = Math.sin(ph) * A, h = Math.sin(ph + (hop ? Math.PI : 2.4)) * A * 1.1;
    fl[0].rotation.x = f + 0.42 * sit; fl[1].rotation.x = (hop ? f : Math.sin(ph + 0.5) * A) + 0.42 * sit; // 앞다리: 앉으면 몸이 젖혀진 만큼 되돌려 곧게 섬
    hl[0].rotation.x = h - 1.28 * sit; hl[1].rotation.x = (hop ? h : Math.sin(ph + 2.9) * A * 1.1) - 1.28 * sit; // 뒷다리: 앉으면 앞으로 접음
    neck.rotation.x = 0.42 * sit - (run ? 0.12 : 0); head.rotation.y = run ? 0 : Math.sin(t * 0.55) * 0.5 * sit; head.rotation.z = run ? 0 : Math.sin(t * 0.31 + 1) * 0.12;
    const blink = (t % 3.7) < 0.13 ? 0.12 : 1; for (const e of eyes) e.scale.y = blink;
    ears.forEach((e, i) => { const sx = i ? 1 : -1; if (hop) { e.rotation.x = run ? -0.9 : -0.12 + Math.sin(t * 0.8 + i) * 0.08; } else e.rotation.x = ((t + i * 1.3) % 5.1) < 0.15 ? 0.35 : 0; e.rotation.z = -sx * (hop ? 0.14 : 0.25); });
    if (S.tail === 'cat') { tail.rotation.x = run ? -1.5 : -0.7 + 0.42 * sit; tseg.forEach((s, i) => { s.rotation.z = Math.sin(t * (run ? 9 : 1.6) - i * 0.7) * (run ? 0.12 : 0.22); s.rotation.x = run ? 0 : 0.28; }); }
    if (S.tail === 'dog') tseg[0].rotation.z = Math.sin(t * (run ? 14 : 9)) * (run ? 0.3 : 0.55);
  };
  return { group: g, update, top: standY + S.bh * 0.75 + S.hr * (S.ears === 'rabbit' ? 3.2 : 1.7) }; // 이름표를 띄울 높이(앉았을 때 머리 위)
}

function chick() {
  const Y = mat(0xffd94a), O = mat(0xf08a24), MD = mat(DARK), g = new THREE.Group(), body = grp(g, 0, 0.105, 0);
  put(body, ball(Y, 0.075, 1, 0.95, 1.08)); put(body, ball(Y, 0.035, 0.6, 0.7, 1.2), 0, 0.02, -0.075); // 몸 + 꽁지
  const head = grp(body, 0, 0.085, 0.035); put(head, ball(Y, 0.056));
  const beak = put(head, mesh(new THREE.ConeGeometry(0.018, 0.035, 8), O), 0, -0.005, 0.062); beak.rotation.x = Math.PI / 2;
  const eyes = [-1, 1].map((sx) => put(head, ball(MD, 0.0085), sx * 0.03, 0.012, 0.046));
  put(head, ball(Y, 0.012, 0.6, 1.4, 0.6), 0, 0.058, -0.005); // 머리 깃
  const wings = [-1, 1].map((sx) => { const w = grp(body, sx * 0.068, 0.012, -0.005); put(w, ball(Y, 0.045, 0.35, 0.8, 1.05), sx * 0.008, -0.012, 0); return w; });
  const legs = [-1, 1].map((sx) => { const p = grp(g, sx * 0.03, 0.05, 0); put(p, mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 6), O), 0, -0.025, 0); put(p, ball(O, 0.016, 1, 0.3, 1.5), 0, -0.047, 0.01); return p; });
  let t = Math.random() * 10, ph = 0;
  const update = (dt, v) => { t += dt; const run = v > 0.4; if (run) ph += dt * Math.min(30, 12 + v * 1.8);
    const peck = !run && (t % 6.3) < 0.9 ? Math.sin(((t % 6.3) / 0.9) * Math.PI) : 0;
    body.position.y = 0.105 + (run ? Math.abs(Math.sin(ph)) * 0.012 : Math.sin(t * 2.6) * 0.002); body.rotation.z = run ? Math.sin(ph) * 0.2 : 0; body.rotation.x = peck * 0.5 + (run ? 0.18 : 0);
    head.rotation.x = peck * 0.7; head.rotation.y = run ? 0 : Math.sin(t * 0.9) * 0.6 * (1 - peck);
    legs[0].rotation.x = run ? Math.sin(ph) * 0.9 : 0; legs[1].rotation.x = run ? -Math.sin(ph) * 0.9 : 0;
    wings.forEach((w, i) => { const sx = i ? 1 : -1; w.rotation.z = sx * (run ? 0.5 + Math.sin(ph * 2) * 0.45 : ((t % 4.4) < 0.5 ? 0.6 * Math.sin(((t % 4.4) / 0.5) * Math.PI * 3) ** 2 : 0)); });
    const blink = (t % 3.1) < 0.12 ? 0.12 : 1; for (const e of eyes) e.scale.y = blink; };
  g.scale.setScalar(1.25); // 너무 작아 달릴 때 안 보여서 조금 키움
  return { group: g, update, top: 0.3 };
}

// ── 전문 제작 모델 (2026-11-28 무무 님: 「동물도 사람과 같이 전문 모델 없어?」 → 전문 모델로 바꾸기) ──
// Kenney 「Cube Pets 2.0」 (CC0, www.kenney.nl) — 사용 조건: bike/pets/License-Kenney-CubePets.txt. 한 종류에 glb 하나, 색 그림(Textures/colormap.png)은 함께 씀
// 동작이 파일에 들어 있음: idle(가만히)·walk(걷기)·run(달리기)·eat·dance 등 → 속도에 따라 골라 틂
const MODEL = { cat: ['animal-cat', 0.34], dog: ['animal-dog', 0.38], rabbit: ['animal-bunny', 0.4], chick: ['animal-chick', 0.27] }; // [파일, 키(m)]
// 비교 시험용 후보 (2026-11-28 17:13 무무 님: 「다른 모델 더 찾아봐, 이거 이상하잖아」 — 네모난 모양이 아닌 것): Quaternius 저폴리곤 동물(CC0). [파일, 키, 동작 이름(가만히·걷기·달리기)]
const TRY = { quat: { dog: ['quat/ShibaInu.gltf', 0.42, ['Idle', 'Walk', 'Gallop']], cat: ['quat/Husky.gltf', 0.5, ['Idle', 'Walk', 'Gallop']], rabbit: ['quat/rabbit.glb', 0.34, ['CharacterArmature|Idle', 'CharacterArmature|Walk', 'CharacterArmature|Run']] } };
const loads = {};
/* 산 모델(품종별 고양이·개)은 암호화한 묶음(pets/p/<이름>.bin)으로 실음 — 사용 조건: 사용자가 모델 파일을 꺼내 갈 수 없게. 묶는 도구: tools/bike/petpack.mjs */
async function loadPack(name) {
  const buf = await (await fetch(`pets/p/${name}.bin`)).arrayBuffer(), raw = new Uint8Array(PET_KEY.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
  return new GLTFLoader().parseAsync(plain, 'pets/p/');
}
/* 품종 목록(산 묶음이 오면 채움): id → [묶음 이름, 키(m), 동작 이름(가만히·걷기·달리기)] */
export const BREEDS = {};
function model(kind, style) {
  const br = BREEDS[kind], t = br ? null : TRY[style]?.[kind], [file, tall] = br ? ['p:' + br[0], br[1]] : t ? [t[0], t[1]] : [`${(MODEL[kind] || MODEL.cat)[0]}.glb`, (MODEL[kind] || MODEL.cat)[1]], names = br ? br[2] : t ? t[2] : ['idle', 'walk', 'run'], g = new THREE.Group(); let mixer = null, acts = null, cur = null, dead = false;
  (loads[file] ||= br ? loadPack(br[0]) : new GLTFLoader().loadAsync(`pets/${file}`)).then((gltf) => { if (dead) return;
    const sc = cloneSkinned(gltf.scene); sc.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(sc, true), k = tall / (box.max.y - box.min.y);
    sc.scale.multiplyScalar(k); sc.position.y = -box.min.y * k; sc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } if (/Carrot|Weapon/i.test(o.name)) o.visible = false; }); g.add(sc);
    mixer = new THREE.AnimationMixer(sc); acts = {}; for (const c of gltf.animations) acts[c.name] = mixer.clipAction(c);
  }).catch((e) => console.warn('[pet]', e));
  const play = (name, speed) => { const a = acts[name] || acts[names[0]]; if (!a) return; a.timeScale = speed; if (cur === a) return; a.reset().play(); if (cur) cur.crossFadeTo(a, 0.25, false); cur = a; };
  return { group: g, top: tall, update(dt, v) { if (!mixer) return; if (v < 0.4) play(names[0], 1); else if (v < 2.2) play(names[1], THREE.MathUtils.clamp(v / 1.2, 0.8, 2)); else play(names[2], THREE.MathUtils.clamp(v / 5, 1, 2.4)); mixer.update(dt); },
    kill() { dead = true; mixer?.stopAllAction(); } };
}

/** 동물 하나 만들기 → { group, update(dt, 속도), setName(이름), dispose() }. 이름표는 머리 위에 뜨는 작은 글자(앉아 있을 때만 보임) */
export function makePet(kind, style = 'model') { // style: 'model' = 전문 제작 모델(기본), 'code' = 코드로 만든 인형 꼴(비교용으로 남겨 둠)
  const p = style !== 'code' ? model(kind, style) : kind === 'chick' ? chick() : quad(SPEC[kind] || SPEC.cat);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); label.scale.set(0.5, 0.125, 1); label.position.y = p.top + 0.07; label.visible = false; p.group.add(label);
  let named = false;
  return { group: p.group, kind,
    update(dt, v) { p.update(dt, v); label.visible = named && v < 0.4; },
    setName(name) { named = !!name; const x = cv.getContext('2d'); x.clearRect(0, 0, 256, 64); if (!name) { tex.needsUpdate = true; return; }
      x.font = '700 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = Math.min(240, x.measureText(name).width + 28);
      x.fillStyle = 'rgba(15,20,28,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 10, w, 44, 22); x.fill(); x.fillStyle = '#fff'; x.fillText(name, 128, 33, 220); tex.needsUpdate = true; },
    dispose() { p.kill?.(); if (style !== 'code') return; p.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); } };
}
