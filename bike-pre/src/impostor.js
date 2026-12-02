// 실사 나무 「사진판」(임포스터): 실제 3D 나무 모델(Poly Haven, CC0)을 16방향에서 찍어 둔 그림을
// 카메라를 향한 판 한 장에 붙여 그림. 수백만 면짜리 나무를 판 한 장 값으로 수천 그루 그릴 수 있음.
// 판마다 방향별 법선(빛 받는 면) 그림이 있어서 해 방향이 바뀌어도 입체감이 맞음.
import * as THREE from 'three';
import { IMP_META } from './impmeta.js';
import { WIND } from './weather.js';

export const IMP = {};
const N = 16, COLS = 8, ROWS = N / COLS;

/** 계절(2026-12-02, 무무 님: 「봄엔 꽃나무, 여름엔 녹음, 가을엔 단풍, 겨울엔 활엽수 잎이 떨어져 있게 — 조금 더 디테일하게」)
 *  나무마다 종류(aKind)를 주고, 계절표가 종류별로 잎 색(col, 섞는 양 amt)·잎 남김(keep)·꽃(bloom, bloomAmt)을 정함.
 *  활엽수 종류: 0 참나무, 1 은행나무(가로수), 2 벚나무, 3 단풍나무 / 덤불: 0 개나리, 1 진달래, 2 늘푸른 덤불 / 침엽수: 0
 *  지금은 여름으로 고정(setSeason 을 부르면 바뀜). 색·비율은 Claude 판단으로 잡은 값 */
export const KIND = { oak: 0, ginkgo: 1, cherry: 2, maple: 3, forsythia: 0, azalea: 1, evergreen: 2 };
const GROUP = (name) => (name.startsWith('broad') ? 'broad' : name.startsWith('shrub') || name.startsWith('bush') ? 'shrub' : 'conif');
const V = (a) => new THREE.Vector3(...a), G = [0.2, 0.4, 0.12];
const U = () => ({ col: { value: [0, 1, 2, 3].map(() => V(G)) }, amt: { value: [0, 0, 0, 0] }, keep: { value: [1, 1, 1, 1] }, bloom: { value: [0, 1, 2, 3].map(() => V([1, 1, 1])) }, bloomAmt: { value: [0, 0, 0, 0] }, vary: { value: 0 }, twig: { value: 0 } });
export const SEASON_U = { broad: U(), conif: U(), shrub: U() };
const k4 = (v) => (Array.isArray(v) && !Array.isArray(v[0]) && v.length !== 4 ? [v, v, v, v] : v); // 색 하나만 쓰면 네 종류 모두
export const SEASONS = {
  summer: { // 짙은 녹음: 모든 잎을 짙은 녹색 쪽으로
    broad: { col: [[0.16, 0.4, 0.1], [0.24, 0.5, 0.12], [0.17, 0.41, 0.12], [0.19, 0.43, 0.11]], amt: [0.6, 0.6, 0.6, 0.6] },
    shrub: { col: [[0.16, 0.4, 0.1], [0.14, 0.34, 0.12], [0.12, 0.3, 0.1]], amt: [0.4, 0.4, 0.3, 0] } },
  spring: { // 벚꽃·개나리·진달래, 나머지는 연두 새잎(아직 덜 찬 잎)
    broad: { col: [[0.5, 0.66, 0.22], [0.55, 0.7, 0.25], [0.6, 0.62, 0.35], [0.62, 0.5, 0.25]], amt: [0.75, 0.75, 0.6, 0.7], keep: [0.8, 0.75, 0.95, 0.8], bloom: [[1, 1, 1], [1, 1, 1], [1.0, 0.79, 0.87], [1, 1, 1]], bloomAmt: [0, 0, 0.88, 0], vary: 0.2 },
    shrub: { col: [[0.5, 0.62, 0.2], [0.4, 0.55, 0.22], [0.14, 0.34, 0.12]], amt: [0.6, 0.6, 0.3, 0], bloom: [[1.0, 0.85, 0.1], [0.93, 0.38, 0.62], [1, 1, 1]], bloomAmt: [0.85, 0.7, 0, 0] } },
  autumn: { // 은행 노랑·단풍 빨강·벚나무 주황·참나무 갈색, 나무마다 물든 정도가 다름
    broad: { col: [[0.66, 0.34, 0.08], [1.1, 0.85, 0.05], [1.0, 0.4, 0.05], [0.95, 0.08, 0.04]], amt: [0.9, 1, 0.95, 1], keep: [0.9, 0.92, 0.8, 0.9], vary: 0.3 },
    shrub: { col: [[0.7, 0.55, 0.15], [0.7, 0.2, 0.1], [0.14, 0.32, 0.12]], amt: [0.8, 0.8, 0.3, 0], keep: [0.8, 0.8, 1, 1], vary: 0.4 } },
  winter: { // 활엽수는 잔가지만(참나무는 마른 잎 조금), 소나무는 푸름
    broad: { col: [[0.3, 0.2, 0.09], [0.3, 0.22, 0.1], [0.3, 0.22, 0.1], [0.32, 0.14, 0.07]], amt: [1, 1, 1, 1], keep: [0.07, 0, 0, 0.02], twig: 1 },
    shrub: { col: [[0.4, 0.3, 0.15], [0.4, 0.3, 0.15], [0.12, 0.27, 0.1]], amt: [1, 1, 0.5, 0], keep: [0, 0.03, 1, 1], twig: 1 },
    conif: { col: [[0.1, 0.24, 0.12]], amt: [0.35, 0.35, 0.35, 0.35] } },
};
export let SEASON = 'summer';
/** 길가 풀잎 색 곱하기 (grass.js 가 씀): 가을 누런 기, 겨울 마른 풀 */
export const GRASS_TINT = { value: new THREE.Vector3(1, 1, 1) };
const GRASS_BY = { summer: [1, 1, 1], spring: [1.05, 1.12, 0.8], autumn: [1.3, 0.98, 0.55], winter: [1.25, 0.98, 0.62] };
export function setSeason(name) {
  const S = SEASONS[name] || SEASONS.summer; SEASON = SEASONS[name] ? name : 'summer';
  for (const g in SEASON_U) { const v = S[g] || {}, u = SEASON_U[g];
    for (let k = 0; k < 4; k++) {
      u.col.value[k].set(...((v.col && (v.col[k] || v.col[0])) || G)); u.amt.value[k] = v.amt?.[k] ?? 0; u.keep.value[k] = v.keep?.[k] ?? 1;
      u.bloom.value[k].set(...((v.bloom && v.bloom[k]) || [1, 1, 1])); u.bloomAmt.value[k] = v.bloomAmt?.[k] ?? 0; }
    u.vary.value = v.vary ?? 0; u.twig.value = v.twig ?? 0; }
  GRASS_TINT.value.set(...GRASS_BY[SEASON]);
  return SEASON;
}
setSeason('summer');
/** 잎(초록 기운이 있는 곳)에만 계절을 입힘. 줄기·굵은 가지는 그대로. 잎이 진 자리에는 겨울에 잔가지 무늬를 남김 */
const SEASON_FRAG = `{ float leaf = smoothstep(0.0, 0.05, diffuseColor.g - diffuseColor.b) * smoothstep(-0.02, 0.04, diffuseColor.g - diffuseColor.r * 0.85);
  if (leaf > 0.5) {
    int kd = int(vKind + 0.5);
    vec2 px = floor(vMapUv * vec2(textureSize(map, 0)) / 3.0);
    float hs = fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453);
    float hc = fract(sin(dot(floor(px / 3.0), vec2(39.346, 11.135))) * 43758.5453); /* 꽃송이·잎 뭉치 크기 */
    if (hs > sKeep[kd]) {
      vec2 cu = fract(vMapUv * vec2(${COLS}.0, ${ROWS}.0)) - vec2(0.5, 0.32);
      float a = atan(cu.y, cu.x), r = length(cu);
      float tw = step(fract(a * 6.0 + sin(r * 31.0 + vHash * 20.0) * 0.3 + vHash), 0.06) + step(0.1, r) * step(fract(a * 15.0 + sin(r * 57.0 + vHash * 9.0) * 0.4), 0.04);
      if (sTwig < 0.5 || tw < 0.5) discard;
      diffuseColor.rgb = vec3(0.15, 0.125, 0.105) * (0.75 + 0.5 * hs);
    } else {
      float prog = clamp(sAmt[kd] + (vHash - 0.5) * sVary, 0.0, 1.0);
      float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, sCol[kd] * min(1.0, 0.45 + lum * 1.1) /* 너무 밝으면 색이 바래 파스텔이 됨 */, prog);
      diffuseColor.rgb = mix(diffuseColor.rgb, sBloom[kd] * (0.72 + 0.4 * hs), step(1.0 - sBloomAmt[kd], hc));
    }
  } }
`;
const SEASON_HEAD = 'uniform vec3 sCol[4]; uniform float sAmt[4]; uniform float sKeep[4]; uniform vec3 sBloom[4]; uniform float sBloomAmt[4]; uniform float sVary, sTwig; varying float vKind, vHash;\n';
const seasonUniforms = (name) => { const u = SEASON_U[GROUP(name)]; return { sCol: u.col, sAmt: u.amt, sKeep: u.keep, sBloom: u.bloom, sBloomAmt: u.bloomAmt, sVary: u.vary, sTwig: u.twig }; };
export const TIME = { value: 0 }; // 바람 흔들림용 시계 (main 루프에서 올림) // 이름 → { map, nmap, w, h, H }

export function loadImpostors(renderer) {
  const loader = new THREE.TextureLoader(), aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const one = (f, srgb) => new Promise((res) => loader.load('tree/' + f, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.userData.keep = true; res(t); }, undefined, () => res(null)));
  return Promise.all(Object.entries(IMP_META).map(async ([k, m]) => {
    const [map, nmap] = await Promise.all([one(k + '_a.webp', true), one(k + '_n.webp', false)]);
    if (map && nmap) IMP[k] = { map, nmap, ...m };
  }));
}

/** 공통 정점 코드: 판을 카메라 쪽으로 세우고(세로축만 회전) 보이는 방향의 칸을 고름 */
const VERT_HEAD = `uniform float uW, uH, uTime, uWind; varying vec3 vRight; varying vec3 vToCam; varying vec2 vMapUv2; varying float vMix; attribute float aKind; varying float vKind; varying float vHash;\n`;
const VERT_BODY = `
  vec3 ic = instanceMatrix[3].xyz;
  float isx = length(instanceMatrix[0].xyz), isy = length(instanceMatrix[1].xyz);
  vec3 wc = (modelMatrix * vec4(ic, 1.0)).xyz;
  vec3 tc = cameraPosition - wc; tc.y = 0.0; tc = normalize(tc + vec3(1e-4, 0.0, 0.0));
  vec3 rt = vec3(tc.z, 0.0, -tc.x);
  float sway = sin(uTime * 1.3 + ic.x * 0.37 + ic.z * 0.21) * (0.008 + uWind * 0.03) * position.y * position.y * uH * isy; // 바람에 흔들림 (세기는 실제 바람)
  vec3 wp = wc + rt * (position.x * uW * isx + sway) + vec3(0.0, position.y * uH * isy, 0.0);
  vRight = rt; vToCam = tc; vKind = aKind; vHash = fract(sin(dot(ic.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float yaw = -atan(instanceMatrix[0].z, instanceMatrix[0].x);
  float ang = atan(tc.x, tc.z) - yaw;
  float fa = ang / 6.2831853 * ${N}.0; float f0 = floor(fa);
  vMix = fa - f0; /* 이웃한 두 방향 그림을 섞어, 지나가며 보는 각도가 바뀔 때 그림이 툭 바뀌지 않게 (2026-12-02) */
  float fr = mod(f0, ${N}.0), fr2 = mod(f0 + 1.0, ${N}.0);
  float col = mod(fr, ${COLS}.0), row = floor(fr / ${COLS}.0);
  vMapUv = vec2((col + uv.x) / ${COLS}.0, (uv.y + ${ROWS - 1}.0 - row) / ${ROWS}.0);
  float col2 = mod(fr2, ${COLS}.0), row2 = floor(fr2 / ${COLS}.0);
  vMapUv2 = vec2((col2 + uv.x) / ${COLS}.0, (uv.y + ${ROWS - 1}.0 - row2) / ${ROWS}.0);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;`;

/** 멀리 있는 나무는 작은 그림(밉맵)에서 잎이 흐려져 듬성듬성 점이 되므로, 작아진 만큼 잎을 진하게 해 덩어리를 유지 */
const MIXMAP = `#ifdef USE_MAP
  diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, vMapUv2), vMix);
#endif
`;
const COVER = `{ vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  diffuseColor.a = clamp(diffuseColor.a * (1.0 + lod * 0.35), 0.0, 1.0); }
`;
function patchVertex(sh, imp, time) {
  Object.assign(sh.uniforms, { uW: { value: imp.w }, uH: { value: imp.h }, uTime: time, uWind: WIND });
  sh.vertexShader = VERT_HEAD + sh.vertexShader
    .replace('#include <project_vertex>', VERT_BODY)
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(wp, 1.0);');
}

/** 나무 한 종류를 count 그루까지 그리는 묶음. 위치·크기·방향·색은 setMatrixAt/setColorAt 으로. */
export function impostorTrees(name, count, time) {
  const imp = IMP[name];
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); // 나무 종류 (계절마다 다르게 변함)
  const mat = new THREE.MeshStandardMaterial({ map: imp.map, alphaTest: 0.45, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.alphaToCoverage = true; // 화면 계단 줄이기(MSAA)가 켜진 「높음」에서 잎 가장자리가 부드러워짐
  mat.onBeforeCompile = (sh) => {
    patchVertex(sh, imp, time);
    sh.uniforms.tNorm = { value: imp.nmap }; Object.assign(sh.uniforms, seasonUniforms(name));
    sh.fragmentShader = SEASON_HEAD + 'uniform sampler2D tNorm; varying vec3 vRight; varying vec3 vToCam; varying vec2 vMapUv2; varying float vMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', MIXMAP + SEASON_FRAG).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { vec3 nt = mix(texture2D(tNorm, vMapUv).xyz, texture2D(tNorm, vMapUv2).xyz, vMix) * 2.0 - 1.0;
        vec3 nw = normalize(vRight * nt.x + vec3(0.0, 1.0, 0.0) * nt.y + vToCam * nt.z);
        nw = normalize(mix(nw, normalize(vec3(0.0, 0.7, 0.0) + vToCam * 0.7), 0.3)); // 잎 뭉치는 빛이 비쳐 부드럽게 밝아짐
        normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`).replace('#include <alphatest_fragment>', COVER + '#include <alphatest_fragment>');
  };
  mat.customProgramCacheKey = () => 'imp-' + name;
  const depth = new THREE.MeshDepthMaterial({ map: imp.map, alphaTest: 0.45, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => { patchVertex(sh, imp, time); Object.assign(sh.uniforms, seasonUniforms(name)); sh.fragmentShader = SEASON_HEAD + 'varying vec2 vMapUv2; varying float vMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', MIXMAP + SEASON_FRAG).replace('#include <alphatest_fragment>', COVER + '#include <alphatest_fragment>'); };
  depth.customProgramCacheKey = () => 'impd-' + name;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true; mesh.receiveShadow = false; // 판이 자기 그림자를 받으면 얼룩져 보여서 받지 않음
  mesh.frustumCulled = false; // 판은 셰이더에서 세우므로 상자 계산이 맞지 않음
  return mesh;
}
