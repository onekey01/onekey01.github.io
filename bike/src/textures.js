// 실사 재질 사진 (Poly Haven, CC0) — 앱 시작 때 한 번만 불러옴
import * as THREE from 'three';

export const TEX = {};
const FILES = { asphalt: 'asphalt_02', grass: 'leafy_grass', grassFar: 'aerial_grass_rock', rock: 'rocky_terrain_02', sand: 'coast_sand_01', snow: 'snow_02' };

export function loadTextures(renderer) {
  const loader = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const imgs = {};
  return Promise.all(Object.entries(FILES).map(([k, f]) => new Promise((res) => {
    loader.load('tex/' + f + '.jpg', (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
      TEX[k] = t; imgs[k] = t.image; res();
    }, undefined, () => res()); // 실패해도 앱은 계속
  }))).then(() => {
    asphaltImg = imgs.asphalt; anisoV = aniso;
    TEX.road = roadTextureFor({ code: 'KR', center: '#f2c230', dash: 9.4, edge: '#e9e9e4' });
    TEX.water = waterNormal();
    return TEX;
  });
}

/** 아스팔트 사진 위에 나라별 차선(중앙선 색·점선 길이, 가장자리 선)을 그린 길 재질. 나라마다 한 번만 만들어 둠 */
let asphaltImg = null, anisoV = 4; const roadCache = {};
export function roadTextureFor(rules) {
  const key = rules.code + rules.center + rules.dash + rules.edge + (rules.double ? 'D' : '') + (rules.ped || '') + [rules.lanes, rules.base, rules.bars, rules.zebra, rules.in2, rules.plain].map((v) => v || '').join('|'); if (roadCache[key]) return roadCache[key];
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; // 세로 1024 px = 길 16 m
  const g = cv.getContext('2d');
  if (asphaltImg) { g.drawImage(asphaltImg, 0, 0, 512, 512); g.drawImage(asphaltImg, 0, 512, 512, 512); g.fillStyle = 'rgba(40,42,46,.35)'; g.fillRect(0, 0, 512, 1024); }
  else { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 512, 1024); }
  if (rules.ped) { /* 갈색 보행 차로를 길 무늬 안에 칠함(u 0 = 왼쪽). 따로 덮는 띠로 만들었을 땐 굽은 오르막에서 길 면과 8 mm 차이로 어긋나 아스팔트가 조각조각 비쳐 올라왔음(무무 님 2026-12-03 사진) */
    g.globalAlpha = 0.88; g.fillStyle = '#6c4a3b'; /* 현장 사진는 바랜 어두운 갈색 — 전 색(#8a5a45)은 햇빛 아래 연어색으로 떴음(양방향 비교 2026-12-04) */ if (rules.ped === 'L') g.fillRect(0, 0, 238, 1024); else g.fillRect(274, 0, 238, 1024); }
  if (rules.plain) { g.globalAlpha = 0.8; g.fillStyle = rules.plain; g.fillRect(0, 0, 512, 1024); g.globalAlpha = 0.3; g.fillStyle = '#333'; for (let y = 0; y < 1024; y += 256) g.fillRect(0, y, 512, 4); }
  if (rules.base) { g.globalAlpha = 0.82; g.fillStyle = rules.base; g.fillRect(30, 0, 452, 1024); g.globalAlpha = 0.2; g.fillStyle = '#1c1416'; for (let k = 0; k < 900; k++) g.fillRect(30 + (k * 197) % 450, (k * 613) % 1024, 2, 3); } /* 붉은 미끄럼 막이 포장(자전거길) */
  if (rules.bars) { g.globalAlpha = 0.75; g.fillStyle = rules.bars; for (const x of [84, 340]) g.fillRect(x, 0, 88, 1024); g.globalAlpha = 0.35; g.fillStyle = '#223'; for (let y = 0; y < 1024; y += 26) for (const x of [84, 340]) g.fillRect(x, y, 88, 5); }
  if (rules.zebra) { g.globalAlpha = 0.9; if (rules.zebra === 'y') { g.fillStyle = '#d3a03c'; g.fillRect(30, 0, 452, 1024); } g.fillStyle = '#e9e9e4'; for (let x = 52; x < 460; x += 92) g.fillRect(x, 0, 46, 1024); }
  g.globalAlpha = 0.92;
  if (rules.in2) { g.fillStyle = rules.edge; g.fillRect(rules.in2 === 'L' ? 42 : 456, 0, 14, 1024); } /* 보도 쪽 흰 두 줄 */
  if (rules.lanes) { g.fillStyle = '#e9e9e4'; for (const x of [123, 378]) for (const y of [0, 512]) g.fillRect(x, y, 9, 190); } /* 한 방향 두 차로 */
  if (!rules.plain) { g.fillStyle = rules.edge; if (rules.ped !== 'L') g.fillRect(14, 0, 14, 1024); if (rules.ped !== 'R') g.fillRect(484, 0, 14, 1024); } /* 보행 차로 쪽은 흰 가장자리 줄 없음(현장 사진) */
  g.fillStyle = rules.center;
  if (rules.zebra) { /* 건널목: 가운데 줄 없음 */ } else if (rules.double) { g.fillRect(240, 0, 11, 1024); g.fillRect(261, 0, 11, 1024); } // 노란 두 줄 실선(추월 금지 — 남산공원길)
  else g.fillRect(249, 0, 14, Math.round((Math.min(16, rules.dash) / 16) * 1024));
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisoV; t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  return (roadCache[key] = t);
}

/** 줄 없는 아스팔트 무늬(주차장·옆 찻길 바닥용): 길과 같은 사진·같은 어둡기. 한 장 = 8 m */
let asphaltTile = null;
export function asphaltTexture() {
  if (asphaltTile) return asphaltTile;
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
  if (asphaltImg) { g.drawImage(asphaltImg, 0, 0, 512, 512); g.fillStyle = 'rgba(40,42,46,.35)'; g.fillRect(0, 0, 512, 512); } else { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 512, 512); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisoV; t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  return (asphaltTile = t);
}

/** 물결용 노멀 재질 (사인파 합성) */
function waterNormal() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), im = g.createImageData(N, N);
  const h = (x, y) => Math.sin((x / N) * Math.PI * 2 * 3 + Math.sin((y / N) * Math.PI * 2 * 2)) * 0.5 + Math.sin((y / N) * Math.PI * 2 * 5 + (x / N) * 6.28 * 2) * 0.3 + Math.sin(((x + y) / N) * Math.PI * 2 * 7) * 0.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const nx = -dx * 2, ny = -dy * 2, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * N + x) * 4;
    im.data[i] = (nx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
