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
export const KIND = { oak: 0, ginkgo: 1, cherry: 2, maple: 3, forsythia: 0, azalea: 1, evergreen: 2, brush: 3 }; /* brush = 숲 아래 잎 지는 잡목 덤불(꽃 없음, 겨울엔 빽빽한 갈색 잔가지 — 현장 사진 남산 비탈) */
const GROUP = (name) => (name.startsWith('broad') ? 'broad' : name.startsWith('shrub') || name.startsWith('bush') ? 'shrub' : 'conif');
const V = (a) => new THREE.Vector3(...a), G = [0.2, 0.4, 0.12];
const U = () => ({ col: { value: [0, 1, 2, 3].map(() => V(G)) }, amt: { value: [0, 0, 0, 0] }, keep: { value: [1, 1, 1, 1] }, bloom: { value: [0, 1, 2, 3].map(() => V([1, 1, 1])) }, bloomAmt: { value: [0, 0, 0, 0] }, vary: { value: 0 }, twig: { value: 0 }, bark: { value: 1 }, cover: { value: 0.35 } });
export const SEASON_U = { broad: U(), conif: U(), shrub: U() };
const k4 = (v) => (Array.isArray(v) && !Array.isArray(v[0]) && v.length !== 4 ? [v, v, v, v] : v); // 색 하나만 쓰면 네 종류 모두
export const SEASONS = {
  summer: { // 짙은 녹음: 모든 잎을 짙은 녹색 쪽으로
    broad: { col: [[0.16, 0.4, 0.1], [0.24, 0.5, 0.12], [0.17, 0.41, 0.12], [0.19, 0.43, 0.11]], amt: [0.6, 0.6, 0.6, 0.6] },
    shrub: { col: [[0.16, 0.4, 0.1], [0.14, 0.34, 0.12], [0.12, 0.3, 0.1], [0.15, 0.36, 0.11]], amt: [0.4, 0.4, 0.3, 0.4] } },
  spring: { // 벚꽃·개나리·진달래, 나머지는 연두 새잎(아직 덜 찬 잎)
    broad: { col: [[0.5, 0.66, 0.22], [0.55, 0.7, 0.25], [0.6, 0.62, 0.35], [0.62, 0.5, 0.25]], amt: [0.75, 0.75, 0.6, 0.7], keep: [0.8, 0.75, 0.95, 0.8], bloom: [[1, 1, 1], [1, 1, 1], [1.0, 0.79, 0.87], [1, 1, 1]], bloomAmt: [0, 0, 0.88, 0], vary: 0.2 },
    shrub: { col: [[0.5, 0.62, 0.2], [0.4, 0.55, 0.22], [0.14, 0.34, 0.12], [0.42, 0.56, 0.2]], amt: [0.6, 0.6, 0.3, 0.6], keep: [1, 1, 1, 0.75], bloom: [[1.0, 0.85, 0.1], [0.93, 0.38, 0.62], [1, 1, 1]], bloomAmt: [0.85, 0.7, 0, 0] } },
  autumn: { // 은행 노랑·단풍 빨강·벚나무 주황·참나무 갈색, 나무마다 물든 정도가 다름
    broad: { col: [[0.66, 0.34, 0.08], [1.1, 0.85, 0.05], [1.05, 0.33, 0.04], [1.25, 0.05, 0.03]], amt: [0.9, 1.15, 1.0, 1.2], keep: [0.9, 0.92, 0.85, 0.96], vary: 0.3 /* 단풍 빨강을 강하게(무무 님 2026-12-02): 단풍나무는 덜 물든 나무 없이 전부 새빨갛게 */ },
    shrub: { col: [[0.7, 0.55, 0.15], [0.7, 0.2, 0.1], [0.14, 0.32, 0.12], [0.6, 0.42, 0.14]], amt: [0.8, 0.8, 0.3, 0.85], keep: [0.8, 0.8, 1, 0.8], vary: 0.4 } },
  winter: { // 활엽수는 잔가지만(참나무는 마른 잎 조금), 소나무는 푸름
    broad: { col: [[0.3, 0.2, 0.09], [0.3, 0.22, 0.1], [0.3, 0.22, 0.1], [0.32, 0.14, 0.07]], amt: [1, 1, 1, 1], keep: [1, 1, 1, 1], bark: 0.82, cover: 1.1 }, /* 겨울 활엽수는 잎 진 나무 사진판으로 바뀌므로 지울 잎이 없음. bark: 줄기·가지를 어둡게(현장 사진는 검은 갈색, 우리는 밝은 회색이라 하늘에 묻혔음), cover: 멀리서 가는 가지가 사라지지 않게 */
    shrub: { col: [[0.4, 0.3, 0.15], [0.4, 0.3, 0.15], [0.12, 0.19, 0.08], [0.25, 0.2, 0.15]], amt: [1, 1, 0.9, 1], keep: [0, 0.03, 1, 0.6], twig: 1 }, /* 잡목(3): 잎 자리의 60 % 를 갈색 잔가지 얼룩으로 남겨 빽빽한 겨울 덤불처럼 */
    conif: { col: [[0.1, 0.24, 0.12]], amt: [0.35, 0.35, 0.35, 0.35] } },
};
export let SEASON = 'summer';
/** 날짜로 계절 정하기 — **절기 기준**(무무 님 결정 2026-12-05: 「계절이 바뀌는 기준은 절기」, 고른 것 = 풍경에 맞는 절기).
 *  봄 = 춘분(3/20쯤, 태양 황경 0°) · 여름 = 입하(5/5쯤, 45°) · 가을 = 한로(10/8쯤, 195°) · 겨울 = 소설(11/22쯤, 240°). 남반구는 반대(황경 +180°).
 *  날짜가 해마다 하루쯤 달라지므로 달력 날짜가 아니라 그날의 태양 황경으로 셈. (전 기준: 3~5 봄 · 6~8 여름 · 9~11 가을 · 12~2 겨울) */
export function sunLongitude(date = new Date()) {
  const n = date.getTime() / 86400000 - 10957.5, r = Math.PI / 180, g = (357.528 + 0.9856003 * n) * r; /* 2000-01-01 12:00(UT)부터 센 날 수 */
  return (((280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) % 360) + 360) % 360;
}
export function seasonOf(date = new Date(), lat = 37) {
  const L = (sunLongitude(date) + (lat < 0 ? 180 : 0)) % 360;
  return L < 45 ? 'spring' : L < 195 ? 'summer' : L < 240 ? 'autumn' : 'winter';
}
/** 계절이 바뀔 때 부를 것들 (낙엽 띠 등) */
export const SEASON_HOOKS = new Set();
/** 바닥 항공사진 계절 칠(world.js satMaterial 이 씀): 사진에서 초록인 곳(숲·풀밭)만, 덩어리마다 수종을 달리해 칠함. 소나무 덩어리는 녹색 유지 */
export const GROUND_U = { a: { value: V(G) }, b: { value: V(G) }, c: { value: V(G) }, amt: { value: 0 }, pine: { value: V([0.1, 0.22, 0.1]) }, pineAmt: { value: 0 }, snow: { value: 0 }, bare: { value: 0 }, test: { value: 0 }, floor: { value: V([0.4, 0.28, 0.14]) } };
/* 숲 바닥 색(잎 진 계절에 찍힌 항공사진의 회갈색 바닥에 입힘): 여름 짙은 풀색 · 봄 연두 · 가을 주황 낙엽 · 겨울 갈색 낙엽 — 회색으로 보이지 않게 채도를 높게 잡음(Claude 판단) */
const FLOOR_BY = { summer: [0.17, 0.3, 0.1], spring: [0.36, 0.42, 0.17], autumn: [0.58, 0.31, 0.09], winter: [0.105, 0.064, 0.034] }; /* 겨울 숲 바닥: 현장 사진(이른 봄, 잎 없는 숲)는 어두운 갈색 낙엽 — 전 값(0.4,0.25,0.115)은 밝은 모래색이라 사막처럼 보였음(같은 자리 비교 2026-12-04) */
const GROUND_BY = { // a·b·c = 활엽수 덩어리 세 가지 색 (참나무·은행/벚·단풍)
  summer: { a: [0.14, 0.34, 0.09], b: [0.17, 0.38, 0.1], c: [0.15, 0.36, 0.1], amt: 0.35 },
  spring: { a: [0.42, 0.58, 0.2], b: [0.95, 0.78, 0.84], c: [0.5, 0.62, 0.22], amt: 0.7 },
  autumn: { a: [0.6, 0.33, 0.08], b: [0.9, 0.66, 0.08], c: [0.72, 0.13, 0.05], amt: 0.8 },
  winter: { a: [0.42, 0.29, 0.16], b: [0.46, 0.31, 0.17], c: [0.38, 0.26, 0.14], /* 낙엽 갈색 — 전엔 회색에 가까워 흐린 날 「회색 맨바닥」으로 보였음(무무 님 2026-12-02) */ amt: 0.92, pineAmt: 0.8, pine: [0.3, 0.3, 0.15], snow: 0 } /* 겨울 소나무 얼룩은 솔잎 깔린 누런 풀색 — 전엔 사진의 선명한 초록이 그대로 남아 겨울 비탈에 초록 얼룩이 졌음 */ /* 눈 얼룩 0: 띄엄띄엄 깔린 눈이 달릴 때 「회색 맨바닥」으로 보였음(무무 님 2026-12-02). 눈은 날씨가 눈일 때만 쓰도록 남겨 둠 */,
};
/** 길가 풀잎 색 곱하기 (grass.js 가 씀): 가을 누런 기, 겨울 마른 풀 */
export const GRASS_TINT = { value: new THREE.Vector3(1, 1, 1) };
export const GRASS_DRY = { value: 0 }; /* 마른 풀 정도(0 푸름 ~ 1 짚색): 겨울에도 항공사진이 푸르면 풀포기가 새파랗게 나왔음 */
const DRY_BY = { summer: 0, spring: 0.25, autumn: 0.5, winter: 0.9 };
const GRASS_BY = { summer: [1, 1, 1], spring: [1.05, 1.12, 0.8], autumn: [1.3, 0.98, 0.55], winter: [1.25, 0.98, 0.62] };
export function setSeason(name) {
  const S = SEASONS[name] || SEASONS.summer; SEASON = SEASONS[name] ? name : 'summer';
  for (const g in SEASON_U) { const v = S[g] || {}, u = SEASON_U[g];
    for (let k = 0; k < 4; k++) {
      u.col.value[k].set(...((v.col && (v.col[k] || v.col[0])) || G)); u.amt.value[k] = v.amt?.[k] ?? 0; u.keep.value[k] = v.keep?.[k] ?? 1;
      u.bloom.value[k].set(...((v.bloom && v.bloom[k]) || [1, 1, 1])); u.bloomAmt.value[k] = v.bloomAmt?.[k] ?? 0; }
    u.vary.value = v.vary ?? 0; u.twig.value = v.twig ?? 0; u.bark.value = v.bark ?? 1; u.cover.value = v.cover ?? 0.35; }
  GRASS_TINT.value.set(...GRASS_BY[SEASON]); GRASS_DRY.value = DRY_BY[SEASON];
  const gb = GROUND_BY[SEASON]; GROUND_U.a.value.set(...gb.a); GROUND_U.b.value.set(...gb.b); GROUND_U.c.value.set(...gb.c); GROUND_U.amt.value = gb.amt; GROUND_U.pineAmt.value = gb.pineAmt || 0; GROUND_U.pine.value.set(...(gb.pine || [0.1, 0.22, 0.1])); GROUND_U.snow.value = gb.snow || 0; GROUND_U.floor.value.set(...FLOOR_BY[SEASON]);
  for (const f of SEASON_HOOKS) f(SEASON);
  return SEASON;
}
setSeason('summer');
/** 잎(초록 기운이 있는 곳)에만 계절을 입힘. 줄기·굵은 가지는 그대로. 잎이 진 자리에는 겨울에 잔가지 무늬를 남김 */
const SEASON_FRAG = `{ float leaf = smoothstep(0.0, 0.05, diffuseColor.g - diffuseColor.b) * smoothstep(-0.02, 0.04, diffuseColor.g - diffuseColor.r * 0.85);
  leaf = max(leaf, smoothstep(0.4, 0.48, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * step(diffuseColor.r, diffuseColor.g * 1.25)); /* 햇빛 받아 허옇게 뜬 잎도 잎 (줄기는 어둡고, 소나무 붉은 줄기는 빨강이 셈) */
  if (leaf > 0.5) {
    int kd = int(vKind + 0.5);
    vec2 px = floor(vMapUv * vec2(textureSize(map, 0)) / 3.0);
    float hs = fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453);
    float hc = fract(sin(dot(floor(px / 3.0), vec2(39.346, 11.135))) * 43758.5453); /* 꽃송이·잎 뭉치 크기 */
    if (hs > sKeep[kd]) {
      vec2 cu = fract(vMapUv * vec2(${COLS}.0, ${ROWS}.0)) - vec2(0.5, 0.34);
      float a = atan(cu.y, cu.x) / 6.2831853, r = max(length(cu), 0.02), wob = sin(r * 23.0 + vHash * 20.0) * 0.012 + sin(r * 61.0 + vHash * 7.0) * 0.005;
      /* 굵은 가지 7 → 잔가지 19 → 실가지 47: 바깥으로 갈수록 가늘고 많아짐, 굵기는 화면 칸 기준으로 일정 */
      float tw = step(fract((a + wob) * 7.0 + vHash), min(0.5, 7.0 * 0.0075 / (6.2832 * r)))
        + step(0.11, r) * step(fract((a + wob * 1.7) * 19.0 + vHash * 3.0), min(0.5, 19.0 * 0.005 / (6.2832 * r)))
        + step(0.2, r) * step(fract((a - wob * 2.3) * 47.0 + vHash * 5.0), min(0.5, 47.0 * 0.0042 / (6.2832 * r)));
      if (sTwig < 0.5 || tw < 0.5) discard;
      diffuseColor.rgb = vec3(0.15, 0.125, 0.105) * (0.75 + 0.5 * hs);
    } else {
      float prog = clamp(sAmt[kd] + (vHash - 0.5) * sVary, 0.0, 1.0);
      float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, sCol[kd] * clamp(0.45 + lum * 1.1, 0.62, 1.0) /* 너무 밝으면 바래고, 너무 어두우면 단풍이 갈색으로 죽음 */, prog);
      diffuseColor.rgb = mix(diffuseColor.rgb, sBloom[kd] * (0.72 + 0.4 * hs), step(1.0 - sBloomAmt[kd], hc));
    }
  } else diffuseColor.rgb *= sBark; }
`;
const SEASON_HEAD = 'uniform vec3 sCol[4]; uniform float sAmt[4]; uniform float sKeep[4]; uniform vec3 sBloom[4]; uniform float sBloomAmt[4]; uniform float sVary, sTwig, sBark, sCover; varying float vKind, vHash;\n';
const seasonUniforms = (name) => { const u = SEASON_U[GROUP(name)]; return { sCol: u.col, sAmt: u.amt, sKeep: u.keep, sBloom: u.bloom, sBloomAmt: u.bloomAmt, sVary: u.vary, sTwig: u.twig, sBark: u.bark, sCover: u.cover }; };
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
const VERT_HEAD = `uniform float uW, uH, uTime, uWind; varying vec3 vRight; varying vec3 vToCam; varying vec2 vMapUv2; varying float vMix; varying vec3 vSw; attribute float aKind; varying float vKind; varying float vHash;\n`;
const VERT_BODY = `
  vec3 ic = instanceMatrix[3].xyz;
  float isx = length(instanceMatrix[0].xyz), isy = length(instanceMatrix[1].xyz);
  vec3 wc = (modelMatrix * vec4(ic, 1.0)).xyz;
  vec3 tc = cameraPosition - wc; tc.y = 0.0; tc = normalize(tc + vec3(1e-4, 0.0, 0.0));
  vec3 rt = vec3(tc.z, 0.0, -tc.x);
  /* 바람(2026-12-25 무무 님 「나무가지가 아니라 기둥째로 일렁이고 있어」): 전에는 판의 위쪽 두 꼭짓점을 옆으로 밀어, 판이 한 장이라 밑동부터 기둥째 기울었음.
     이제 판은 꼼짝 않고, 그림을 읽는 자리만 가지 끝에서 살짝 옮긴다(SWAY). 기둥(가운데·아래쪽)은 0 */
  vSw = vec3(uv, ic.x * 0.37 + ic.z * 0.21);
  vec3 wp = wc + rt * (position.x * uW * isx) + vec3(0.0, position.y * uH * isy, 0.0);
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
/** 가지 끝만 흔들림: 위로 갈수록·기둥에서 멀수록 크게, 가지마다 엇갈려서. 크기는 m(잔잔할 때 끝에서 약 2 cm, 센 바람 약 12 cm) */
const SWAY = `vec2 swUv; { float hy = smoothstep(0.4, 1.0, vSw.y), hx = smoothstep(0.05, 0.42, abs(vSw.x - 0.5)), a = hy * hx * (0.02 + uWind * 0.1);
  float ph = vSw.z + vSw.y * 5.0 + (vSw.x - 0.5) * 7.0, g = 0.6 + 0.4 * sin(uTime * 0.5 + vSw.z);
  vec2 o = vec2(sin(uTime * 1.7 + ph) * 0.7 + sin(uTime * 3.3 + ph * 1.9) * 0.3, (sin(uTime * 2.1 + ph * 1.3)) * 0.45) * a * g;
  vec2 c = clamp(vSw.xy + o / vec2(uW, uH), 0.002, 0.998); swUv = (c - vSw.xy) / vec2(${COLS}.0, ${ROWS}.0); }
`;
const SWAY_HEAD = 'uniform float uTime, uWind, uW, uH; varying vec3 vSw;\n';
const MIXMAP = SWAY + `#ifdef USE_MAP
  diffuseColor *= mix(texture2D(map, vMapUv + swUv), texture2D(map, vMapUv2 + swUv), vMix);
#endif
`;
const COVER = `{ vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  diffuseColor.a = clamp(diffuseColor.a * (1.0 + lod * sCover), 0.0, 1.0); }
`;
function patchVertex(sh, imp, time, dims) {
  Object.assign(sh.uniforms, { uW: dims?.w || { value: imp.w }, uH: dims?.h || { value: imp.h }, uTime: time, uWind: WIND });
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
  // 겨울 활엽수: 잎을 지우는 대신 「잎 진 나무」 사진판(bare_a·b, 진짜 가지 구조)으로 통째 바꿈 — 잎 자리에 가지 무늬를 그리던 방식은 지저분했음(무무 님 2026-12-02)
  const bare = name === 'broad_c' ? IMP.bare_a : name === 'broad_d' ? IMP.bare_b : null; // broad_c·d(한국 산길 활엽수)와 같은 뼈대의 잎 진 나무
  const dims = { w: { value: imp.w }, h: { value: imp.h } }, normU = { value: imp.nmap };
  mat.onBeforeCompile = (sh) => {
    patchVertex(sh, imp, time, dims);
    sh.uniforms.tNorm = normU; Object.assign(sh.uniforms, seasonUniforms(name));
    sh.fragmentShader = SEASON_HEAD + SWAY_HEAD + 'uniform sampler2D tNorm; varying vec3 vRight; varying vec3 vToCam; varying vec2 vMapUv2; varying float vMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', MIXMAP + SEASON_FRAG).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { vec3 nt = mix(texture2D(tNorm, vMapUv + swUv).xyz, texture2D(tNorm, vMapUv2 + swUv).xyz, vMix) * 2.0 - 1.0;
        vec3 nw = normalize(vRight * nt.x + vec3(0.0, 1.0, 0.0) * nt.y + vToCam * nt.z);
        nw = normalize(mix(nw, normalize(vec3(0.0, 0.7, 0.0) + vToCam * 0.7), 0.3)); // 잎 뭉치는 빛이 비쳐 부드럽게 밝아짐
        normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`).replace('#include <alphatest_fragment>', COVER + '#include <alphatest_fragment>');
  };
  mat.customProgramCacheKey = () => 'imp3-' + name;
  const depth = new THREE.MeshDepthMaterial({ map: imp.map, alphaTest: 0.45, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => { patchVertex(sh, imp, time, dims); Object.assign(sh.uniforms, seasonUniforms(name)); sh.fragmentShader = SEASON_HEAD + SWAY_HEAD + 'varying vec2 vMapUv2; varying float vMix;\n' + sh.fragmentShader.replace('#include <map_fragment>', MIXMAP + SEASON_FRAG).replace('#include <alphatest_fragment>', COVER + '#include <alphatest_fragment>'); };
  depth.customProgramCacheKey = () => 'impd3-' + name;
  if (bare) {
    const k = imp.H / bare.H; // 키를 잎 달린 나무와 맞춤
    const swap = (se) => { const B = se === 'winter' ? bare : imp, f = B === bare ? k : 1; mat.map = depth.map = B.map; normU.value = B.nmap; dims.w.value = B.w * f; dims.h.value = B.h * f; };
    swap(SEASON); SEASON_HOOKS.add(swap); geo.addEventListener('dispose', () => SEASON_HOOKS.delete(swap));
  }
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true; mesh.receiveShadow = false; // 판이 자기 그림자를 받으면 얼룩져 보여서 받지 않음
  mesh.frustumCulled = false; // 판은 셰이더에서 세우므로 상자 계산이 맞지 않음
  return mesh;
}
