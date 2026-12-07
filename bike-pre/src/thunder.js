// 천둥번개 (2026-12-07 무무 님: 「천둥번개 만들자」)
// 실제 날씨가 뇌우일 때만(날씨 기호에 thunder 가 들어 있을 때) — 8~25초에 한 번: 보는 쪽 하늘에 번개 줄기 + 주변이 두 번 번쩍 + 1~4초 뒤 천둥소리.
// 값은 전부 Claude 가 정함(무무 님 확인 필요): 간격 8~25초, 거리 300~1,300 m(소리는 거리 ÷ 초속 343 m 만큼 늦게, 멀수록 작게), 번쩍임 0.5초(센 빛 → 잠깐 어두움 → 다시 → 스러짐)
// 번쩍임 = 흰 푸른 빛(AmbientLight, 세기 2.0)을 잠깐 켬 + 하늘 그림 밝기 +0.45 + 노출 1.5배(처음 값 2.6·0.9·1.9배는 트인 곳에서 화면이 하얗게 날아가 줄임)
// (옛 설명) 번쩍임 = 흰 푸른 빛(AmbientLight)을 잠깐 켬 + 화면 밝기(톤 매핑 노출)를 잠깐 올림 → 밤에도 길·나무가 한순간 드러남.
import * as THREE from 'three';

/* 번개 줄기: 하늘(높이 260 m)에서 땅까지 지그재그로 내려오는 띠 + 곁가지 한둘. 띠는 보는 사람 쪽을 향하게 만듦 */
function boltGeometry(top, ground, toCam, rnd, w0) {
  const pos = [], idx = [], side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toCam).normalize();
  const strip = (a, b, w, steps, jit) => { let prev = null; const p = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) { const t = i / steps; p.lerpVectors(a, b, t); if (i && i < steps) { p.addScaledVector(side, (rnd() - 0.5) * jit); p.y += (rnd() - 0.5) * jit * 0.4; }
      const ww = w * (1 - t * 0.5), n = pos.length / 3; pos.push(p.x - side.x * ww, p.y, p.z - side.z * ww, p.x + side.x * ww, p.y, p.z + side.z * ww);
      if (prev !== null) idx.push(prev, prev + 1, n, prev + 1, n + 1, n); prev = n; if (i && i < steps && rnd() < 0.16 && w > w0 * 0.6) { const e = p.clone().addScaledVector(side, (rnd() - 0.5) * 160); e.y -= 40 + rnd() * 60; strip(p.clone(), e, w * 0.45, 5, jit * 0.6); } } };
  strip(top, ground, w0, 14, 46);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function makeThunder(scene, renderer, onSound) {
  const light = new THREE.AmbientLight(0xcfdcff, 0); scene.add(light);
  const mat = new THREE.MeshBasicMaterial({ color: 0xf4f7ff, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), mat); bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 30; scene.add(bolt);
  const base = renderer.toneMappingExposure; let wait = 6 + Math.random() * 8, t = -1, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dir = new THREE.Vector3(), top = new THREE.Vector3(), gnd = new THREE.Vector3(), toCam = new THREE.Vector3();
  const api = { count: 0, last: null,
    /** 한 번 침. camera 가 보는 쪽 ±26° 안(화면 안에 들어오게), 300~1,300 m 밖 */
    strike(camera) { seed = (Math.random() * 2147483646 | 0) + 1; camera.getWorldDirection(dir); dir.y = 0; dir.normalize(); const a = (rnd() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a), dist = 300 + rnd() * 1000;
      gnd.set(camera.position.x + (dir.x * c - dir.z * s) * dist, camera.position.y - 30, camera.position.z + (dir.x * s + dir.z * c) * dist); top.copy(gnd); top.y = camera.position.y + 260; top.x += (rnd() - 0.5) * 120; top.z += (rnd() - 0.5) * 120;
      toCam.copy(camera.position).sub(gnd).setY(0).normalize(); bolt.geometry.dispose(); bolt.geometry = boltGeometry(top, gnd, toCam, rnd, dist * 0.0035); /* 줄기 굵기는 거리에 비례 — 멀어도 화면에서 같은 굵기(약 0.4°)로 보이게. 고정 2 m 로는 800 m 밖에서 1~2 화소라 안 보였음 */ bolt.visible = true; t = 0; api.count++; api.last = { dist: Math.round(dist), delay: +(dist / 343).toFixed(2) };
      onSound?.(dist / 343, THREE.MathUtils.clamp(1.2 - dist / 2000, 0.55, 1)); /* 가까울수록 크게: 300 m 1.0 · 1,300 m 0.55 */ },
    update(dt, camera, on) {
      if (on) { wait -= dt; if (wait <= 0) { wait = 8 + Math.random() * 17; api.strike(camera); } }
      if (t < 0) return; t += dt;
      /* 번쩍임 세기: 0~0.07초 가장 셈 → 0.13초까지 잠깐 약함 → 0.22초까지 다시 → 0.5초에 스러짐. 줄기는 처음 0.25초만 보임 */
      const f = t < 0.07 ? 1 : t < 0.13 ? 0.25 : t < 0.22 ? 0.85 : Math.max(0, 0.85 * (1 - (t - 0.22) / 0.3));
      light.intensity = 2.0 * f; renderer.toneMappingExposure = base * (1 + 0.5 * f); scene.backgroundIntensity += 0.45 * f; /* 하늘 그림도 함께 밝힘 — world 가 매 장면 하늘 밝기를 다시 정하므로 그 위에 더함(밤하늘은 0.06 이라 노출만 올려서는 그대로 검었음) */ mat.opacity = t < 0.25 ? (t < 0.07 || (t > 0.13 && t < 0.22) ? 1 : 0.35) : 0; bolt.visible = t < 0.25;
      api.flash = f; if (t > 0.55) { t = -1; light.intensity = 0; renderer.toneMappingExposure = base; bolt.visible = false; api.flash = 0; } },
    dispose() { scene.remove(light, bolt); bolt.geometry.dispose(); mat.dispose(); renderer.toneMappingExposure = base; } };
  return api;
}
