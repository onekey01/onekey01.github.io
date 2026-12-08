// 나무 사진판 하나를 길을 따라 다가가며 보는 시험 장면 (2026-12-02, 「거리에 따라 나무 모양이 바뀜」 조사)
import * as THREE from 'three';
import { loadImpostors, impostorTrees, TIME } from '../../../bike/src/impostor.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(480, 480); document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0xbfd4e6);
sc.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(30, 50, 20); sc.add(sun);
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 500);
window.ready = (async () => {
  await loadImpostors(r);
  const name = new URLSearchParams(location.search).get('t') || 'broad_a';
  const m = impostorTrees(name, 1, TIME); const mm = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1.5, 1.5, 1.5)); m.setMatrixAt(0, mm); m.count = 1; sc.add(m);
  return name;
})();
/** 길 위 d m 지점(나무는 길에서 6 m 옆)에서 나무를 화면 가운데 같은 크기로 보이게 찍음 */
window.shot = (d) => {
  const p = new THREE.Vector3(6, 1.5, d); cam.position.copy(p); cam.lookAt(0, 4, 0);
  const dist = p.distanceTo(new THREE.Vector3(0, 4, 0)); cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(7 / dist)); cam.updateProjectionMatrix();
  r.render(sc, cam);
};
