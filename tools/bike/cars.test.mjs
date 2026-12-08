// 주차장 차 규칙 점검 (2026-12-02). all_tests.sh 가 *.test.mjs 로 돌림
import * as THREE from 'three';
import { buildParkedCars, CARS } from '../../bike/src/cars.js';
const fail = [], ok = (c, m) => { if (!c) fail.push(m); else console.log('정상', m); };
// 길: z = 0 직선. 주차장: 길 옆 0~60 m × 40 m (길 중심 9 m 안쪽은 비워야 함)
const path = { ll: (lo, la) => [lo, la], nearest: (x, z) => ({ dist: Math.abs(z), i: Math.max(0, Math.round(x)) }) };
const lots = [[0, 0, 60e6, 0, 0, 40e6, -60e6, 0]]; // 시험에서는 ll 이 그대로라 「경도×1e6」 = 미터×1e6
let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const g = new THREE.Group();
const r = buildParkedCars(g, lots, path, () => ({ y: 0 }), null, rand);
ok(r.count > 20, '주차장에 차가 줄지어 섬: ' + r.count + '대');
const mm = new THREE.Matrix4(); let near = 0, out = 0;
for (let k = 0; k < r.count; k++) { r.mesh.getMatrixAt(k, mm); const x = mm.elements[12], z = mm.elements[14]; if (Math.abs(z) < CARS.minRoad) near++; if (x < 0 || x > 60 || z < 0 || z > 40) out++; }
ok(near === 0, '길 중심 9 m 안에는 차가 없음 (도로 위 차 금지)');
ok(out === 0, '모든 차가 주차장 안');
ok(r.inLot(30, 20) && !r.inLot(80, 20), '주차장 안인지 알아봄 (나무를 심지 않으려고)');
const taken = (x) => x < 30; const g2 = new THREE.Group();
const r2 = buildParkedCars(g2, lots, path, () => ({ y: 0 }), (x, z) => taken(x), rand);
let inB = 0; for (let k = 0; k < r2.count; k++) { r2.mesh.getMatrixAt(k, mm); if (mm.elements[12] < 30) inB++; }
ok(inB === 0, '건물 자리에는 차를 두지 않음');
if (fail.length) { console.log('실패', fail.length, fail); process.exit(1); } else console.log('모두 정상');
