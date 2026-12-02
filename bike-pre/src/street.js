// 길가 시설: 인도(연석 + 보도블록)와 가로등 — 실제 지형 코스의 시가지 구간에만 (2026-12-01)
// 무무 님: 「도로 주변의 물건들을 세워 줘」「가능하면 인도도 구현하도록」
// 시가지 판정(Claude 판단): 위성사진에서 길 양옆 12 m 지점이 초록(풀·숲)이 아닌 곳이 30 m 이상 이어지면 시가지.
// 산길·공원길은 인도 없이 갓길만 둠. 가로등은 인도가 있는 쪽 바깥에 40 m 간격(양쪽을 엇갈려).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const STREET = { roadHalf: 4, curbH: 0.15, walkW: 2.6, lampGap: 40, urbanGrass: 0.38 };

/** 길 표본마다 시가지 여부(0/1, 양쪽 따로) */
export function urbanMask(path, groundAt) {
  const n = path.n, L = new Float32Array(n + 1), R = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1);
    let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l;
    for (const [arr, sg] of [[L, 1], [R, -1]]) {
      let g = 0; for (const d of [9, 13, 18]) g += groundAt(path.x[i] + sx * sg * d, path.z[i] + sz * sg * d).grass;
      arr[i] = g / 3 < STREET.urbanGrass ? 1 : 0;
    }
  }
  // 고르게: 앞뒤 12 m 평균이 절반 넘으면 시가지, 그리고 30 m 보다 짧은 토막은 버림
  const win = Math.max(1, Math.round(12 / path.step)), minRun = Math.round(30 / path.step);
  const smooth = (a) => {
    const o = new Uint8Array(n + 1);
    for (let i = 0; i <= n; i++) { let s = 0, c = 0; for (let k = -win; k <= win; k++) { const j = i + k; if (j < 0 || j > n) continue; s += a[j]; c++; } o[i] = s / c > 0.5 ? 1 : 0; }
    for (let i = 0; i <= n;) { if (!o[i]) { i++; continue; } let j = i; while (j <= n && o[j]) j++; if (j - i < minRun) o.fill(0, i, j); i = j; }
    return o;
  };
  return { L: smooth(L), R: smooth(R) };
}

function pavingTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#8f8a84'; g.fillRect(0, 0, 256, 256);
  const cols = ['#a9a39b', '#b3aca3', '#9e978f', '#a39c94', '#b8b1a8'];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { // 보도블록 32 px = 25 cm, 줄마다 반 칸 어긋남
    const ox = (y % 2) * 16; g.fillStyle = cols[(x * 7 + y * 3) % cols.length];
    g.fillRect(((x * 32 + ox) % 256) + 1.5, y * 32 + 1.5, 29, 29); if ((x * 32 + ox) % 256 > 224) g.fillRect(((x * 32 + ox) % 256) - 256 + 1.5, y * 32 + 1.5, 29, 29);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function lampGeometry() {
  const pole = new THREE.CylinderGeometry(0.06, 0.09, 8, 10).translate(0, 4, 0);
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 10).translate(0, 0.25, 0);
  const arm = new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8).rotateZ(Math.PI / 2).translate(0.8, 7.95, 0);
  const head = new THREE.BoxGeometry(0.62, 0.14, 0.26).translate(1.6, 7.9, 0);
  const g = mergeGeometries([pole, base, arm].map((x) => x.toNonIndexed()));
  return { body: g, head };
}

/** 인도·가로등을 만들어 group 에 붙임. 반환: { mask } (다른 물건이 인도 위에 서지 않게 쓸 수 있음) */
export function buildStreet(group, path, groundAt) {
  const mask = urbanMask(path, groundAt), n = path.n, S = STREET;
  const tex = pavingTexture();
  const walkMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.8, side: THREE.DoubleSide });
  const P = [], UV = [], C = [], ix = [], cx = [];
  const side = (i) => { const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1); let sx = path.z[i1] - path.z[i0], sz = -(path.x[i1] - path.x[i0]); const l = Math.hypot(sx, sz) || 1; return [sx / l, sz / l]; };
  for (const [key, sg] of [['L', 1], ['R', -1]]) {
    const on = mask[key];
    for (let i = 0; i < n; i++) {
      if (!on[i] || !on[i + 1]) continue;
      const quad = (arr, idx, a0, a1, h0, h1, u0, u1) => { // i→i+1 구간에 길에서 a0~a1 m 떨어진 띠 (높이 h0,h1)
        const base = arr.length / 3;
        for (const j of [i, i + 1]) {
          const [sx, sz] = side(j), y = path.y[j] + 0.12;
          arr.push(path.x[j] + sx * sg * a0, y + h0, path.z[j] + sz * sg * a0, path.x[j] + sx * sg * a1, y + h1, path.z[j] + sz * sg * a1);
          if (idx === ix) UV.push(u0, (j * path.step) / 2, u1, (j * path.step) / 2);
        }
        idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      };
      const a = S.roadHalf, b = a + 0.2, c = a + 0.2 + S.walkW;
      quad(P, ix, b, c, S.curbH, S.curbH, 0, S.walkW / 2); // 보도 윗면
      quad(C, cx, a, a, 0, S.curbH); // 연석 길 쪽 면
      quad(C, cx, a, b, S.curbH, S.curbH); // 연석 윗면
      quad(C, cx, c, c, S.curbH, -1.6); // 바깥 치마 (땅이 낮아도 틈이 안 보이게)
    }
    // 인도가 시작·끝나는 곳 마구리 (단면이 뚫려 보이지 않게)
    for (let i = 0; i <= n; i++) {
      const st = on[i] && i < n && on[i + 1] && (i === 0 || !on[i - 1]), en = on[i] && i > 0 && on[i - 1] && (i === n || !on[i + 1]);
      if (!st && !en) continue;
      const [sx, sz] = side(i), y = path.y[i] + 0.12, base = C.length / 3, a = S.roadHalf, c = a + 0.2 + S.walkW;
      for (const [o, h] of [[a, S.curbH], [c, S.curbH], [a, -1.6], [c, -1.6]]) C.push(path.x[i] + sx * sg * o, y + h, path.z[i] + sz * sg * o);
      cx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const mk = (arr, idx, mat, uv) => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); };
  mk(P, ix, walkMat, UV); mk(C, cx, curbMat);

  // 가로등: 인도 바깥쪽 가장자리에서 0.5 m 안, 팔은 길 쪽으로
  const lamps = [];
  const every = Math.max(1, Math.round(S.lampGap / path.step));
  for (const [key, sg, off] of [['L', 1, 0], ['R', -1, Math.round(every / 2)]]) {
    for (let i = off; i <= n; i += every) if (mask[key][i]) lamps.push([i, sg]);
  }
  if (lamps.length) {
    const { body, head } = lampGeometry();
    const bm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5, metalness: 0.6 }), lamps.length);
    const hm = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ color: 0xdedbd2, emissive: 0xfff2cc, emissiveIntensity: 0.25, roughness: 0.4 }), lamps.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    lamps.forEach(([i, sg], k) => {
      const [sx, sz] = side(i), d = S.roadHalf + 0.2 + 0.45, x = path.x[i] + sx * sg * d, z = path.z[i] + sz * sg * d;
      q.setFromAxisAngle(up, Math.atan2(-sx * sg, -sz * sg) - Math.PI / 2); // 팔(+x)이 길 쪽을 향함
      m.compose(new THREE.Vector3(x, path.y[i] + 0.12 + S.curbH, z), q, one); bm.setMatrixAt(k, m); hm.setMatrixAt(k, m);
    });
    bm.castShadow = true; group.add(bm, hm);
  }
  return { mask, lamps: lamps.length };
}
