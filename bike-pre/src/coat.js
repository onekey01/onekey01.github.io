// 털 무늬 입히기 — 「내 고양이 만들기」의 바탕 (2026-12-05 무무 님: 고양이는 산책이 거의 안 되니 집사가 「내 고양이와 함께 뛴다」는 느낌을 받으려면 무늬까지 커스텀이 필수, 중요한 구매 포인트)
// 모델의 그림(텍스처)에 기대지 않고, 가만히 선 자세의 몸 좌표(뼈로 움직이기 전 위치)로 셰이더가 무늬를 그림 → 어떤 모델에도 입힐 수 있고 달릴 때 무늬가 몸에 붙어 움직임.
// 몸 좌표: l = 꼬리(0)→코(1), h = 발바닥(0)→등·귀(1), s = 왼쪽(-1)~오른쪽(1). applyCoat(재질, 몸 상자, 설정) 으로 털 재질에 입힘.
import * as THREE from 'three';

/** 무늬 종류 */
export const PATTERNS = { solid: 0, tabby: 1, spots: 2, cow: 3, calico: 4, tortie: 5, point: 6 };
export const PATTERN_NAMES = { solid: '민무늬', tabby: '줄무늬', spots: '점박이', cow: '젖소 얼룩', calico: '삼색', tortie: '카오스', point: '포인트' };

const HEAD = /* glsl */`
uniform vec3 cBase, cPat, cPat2, cWhite, cEye, uMin, uSize; uniform int uType, uOrig; varying float vFur; uniform vec4 uWhiteAmt, uReg; uniform float uSeed, uFine, uWhite, uRegT;
varying vec3 vP0; varying vec3 vN0;
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * 0.55 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.7) * 0.15; }
vec3 coatColor(){
  vec3 q = (vP0 - uMin) / uSize; float s = q.x * 2.0 - 1.0, h = q.y, l = q.z; vec3 p = vec3(s * 0.5, h, l * 1.6) * uFine + uSeed;
  vec3 col = cBase; float back = smoothstep(0.3, 0.62, h);
  if (uType == 1) { /* 줄무늬: 몸통은 등에서 옆구리로 내려오는 띠, 다리·꼬리는 고리, 이마는 세로 줄 */
    float body = sin((l * 21.0 + (fbm(p * 3.0) - 0.5) * 2.6 + abs(s) * 1.6) * 3.14159);
    float legs = sin((h * 26.0 + fbm(p * 5.0) * 2.0) * 3.14159);
    float m = mix(smoothstep(0.1, 0.5, legs) * 0.85, smoothstep(0.25, 0.6, body), smoothstep(0.34, 0.5, h));
    m *= mix(0.55, 1.0, back); col = mix(cBase, cPat, m); }
  else if (uType == 2) { float n = fbm(p * 7.5); col = mix(cBase, cPat, smoothstep(0.56, 0.62, n) * mix(0.5, 1.0, back)); }
  /* 등에서 먼 정도 d (2026-12-09 무무 님: 「털 색의 배치는 유전자 특성 상 등에서 시작해서 신체 말단으로 퍼진다」) — 색소 세포가 등줄기에서 배·발·가슴·주둥이·꼬리 끝으로 퍼져 가다
     닿지 못한 곳이 하얗게 남음. 0 = 등줄기, 1 = 배 아래·발끝. 흰 부분은 d 가 큰 곳(말단)부터, 막대를 올릴수록 등 쪽으로 차오름 → 많으면 머리 위·꼬리·등에만 색(반 무늬) */
  float dn = (fbm(p * 3.2 + 40.0) - 0.5) * 0.22;
  float dors = clamp(0.5 * (1.0 - h / 0.66) + 0.3 * (0.5 - 0.5 * vN0.y) + 0.22 * smoothstep(0.9, 1.0, l) * smoothstep(0.78, 0.6, h) + 0.2 * smoothstep(0.62, 0.86, l) * smoothstep(0.42, 0.2, h), 0.0, 1.0) / 0.72 + dn; /* ÷0.72: 실제로 나오는 값(0~0.72)을 0~1 로 펴서 막대 중간이면 다리·배까지 오게(처음엔 45 에서 발끝만 하얬음) */
  dors = mix(dors, -0.15, max(0.95 * smoothstep(0.24, 0.17, l) * step(0.25, h), 0.9 * smoothstep(0.76, 0.82, l) * smoothstep(0.64, 0.74, h))); /* 꼬리 전체·정수리는 등줄기에 이어져 색이 끝까지 남음 — 반 무늬 고양이처럼(2026-12-09 무무 님 「ㅇㅋ」). 처음엔 꼬리 끝만 남았음: 최대(문턱 0)에서도 남도록 음수로 */
  float wt = 1.15 - uWhite * 1.15, W = smoothstep(wt, wt + 0.05, dors);
  if (uType == 3) { float n = fbm(p * 2.3 + 11.0); /* 젖소: 얼룩도 등 쪽에 몰리게 — 등에서 멀수록 흰 바탕이 이김 */ col = mix(cPat, cWhite, max(smoothstep(0.5, 0.53, n + dors * 0.35 - 0.12), W)); }
  else if (uType == 4) { float k = fbm(p * 2.6 + 21.0); col = mix(cWhite, mix(cBase, cPat, smoothstep(0.48, 0.52, k)), 1.0 - W); /* 삼색: 주황·검정은 등 쪽, 흰색은 말단부터 */ }
  else if (uType == 5) { float k = fbm(p * 6.5) * 0.6 + fbm(p * 15.0) * 0.4; col = mix(cPat, cBase, smoothstep(0.44, 0.56, k)); }
  else if (uType == 6) { float e = max(max(smoothstep(0.8, 0.93, l), smoothstep(0.16, 0.04, l)), max(smoothstep(0.3, 0.1, h), smoothstep(0.9, 0.97, h) * step(0.6, l))); col = mix(cBase, cPat, clamp(e + (fbm(p * 4.0) - 0.5) * 0.25, 0.0, 1.0)); }
  /* 부위별 무늬 넣기/빼기 (2026-12-09 무무 님 「부위별 지정」): 얼굴·등·옆구리와 배·다리·꼬리. 뺀 부위는 바닥색(젖소·삼색은 흰색, 그 밖은 바탕색) */
  { float tail = smoothstep(0.19, 0.15, l) * step(0.25, h), face = smoothstep(0.78, 0.82, l) * smoothstep(0.5, 0.54, h) * (1.0 - tail);
    float legs = smoothstep(0.35, 0.31, h) * (1.0 - tail) * (1.0 - face), backw = smoothstep(0.47, 0.51, h) * (1.0 - tail) * (1.0 - face) * (1.0 - legs), side = clamp(1.0 - tail - face - legs - backw, 0.0, 1.0);
    float on = face * uReg.x + backw * uReg.y + side * uReg.z + legs * uReg.w + tail * uRegT;
    vec3 ground = (uType == 3 || uType == 4) ? cWhite : cBase; col = mix(ground, col, clamp(on, 0.0, 1.0)); }
  if (uType != 3 && uType != 4) col = mix(col, cWhite, W); /* 그 밖의 무늬도 흰 부분은 같은 규칙(말단부터) — 예전 양말·가슴·입·배 따로 정하던 것 대신 */
  return col;
}`;

/** 2026-12-08 펫 모습 고르기: 모델은 색판(텍스처 한 장에 색 칸) 방식이라 눈·코·입·발바닥까지 한 재질 → 꼭짓점마다 aFur(0 = 원래 색 그대로, 1 = 털, 2 = 눈동자)를 붙여 털만 무늬로, 눈동자는 고른 색으로.
 *  type 'orig' = 품종 원래 무늬 그대로(눈 색만 바꿈). cfg.eye = 눈 색 */
/** 털 재질에 무늬 입히기. box = 가만히 선 자세의 몸 상자(Box3, 모델 좌표), cfg = { type, base, pat, pat2, white:[양말,가슴,입,배], seed, fine } */
export function applyCoat(material, box, cfg) {
  const U = material.userData.coat || (material.userData.coat = {
    cBase: { value: new THREE.Color() }, cPat: { value: new THREE.Color() }, cPat2: { value: new THREE.Color() }, cWhite: { value: new THREE.Color(0xf4f1ea) }, cEye: { value: new THREE.Color() }, uOrig: { value: 0 },
    uMin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) }, uType: { value: 0 }, uWhiteAmt: { value: new THREE.Vector4() }, uSeed: { value: 0 }, uFine: { value: 1 }, uWhite: { value: 0.5 }, uReg: { value: new THREE.Vector4(1, 1, 1, 1) }, uRegT: { value: 1 } });
  U.cBase.value.set(cfg.base ?? 0xd9903d); U.cPat.value.set(cfg.pat ?? 0x8a4a14); U.cPat2.value.set(cfg.pat2 ?? 0x222222);
  U.uMin.value.copy(box.min); U.uSize.value.copy(box.max).sub(box.min); U.uType.value = PATTERNS[cfg.type] ?? 0;
  U.uWhiteAmt.value.set(...(cfg.white || [0, 0, 0, 0])); U.uOrig.value = cfg.type === 'orig' ? 1 : 0; U.cEye.value.set(cfg.eye ?? 0x5fa84a); U.uSeed.value = cfg.seed ?? 0; U.uFine.value = cfg.fine ?? 1; U.uWhite.value = cfg.whiteK ?? 0.5; { const R = cfg.regions || {}, b = (k) => (R[k] === false ? 0 : 1); U.uReg.value.set(b('face'), b('back'), b('side'), b('legs')); U.uRegT.value = b('tail'); }
  if (!material.userData.coatOn) { material.userData.coatOn = true; material.color.set(0xffffff);
    material.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute float aFur; varying vec3 vP0; varying vec3 vN0; varying float vFur;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP0 = position; vN0 = normal; vFur = aFur;');
      sh.fragmentShader = HEAD + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (vFur > 1.5) diffuseColor.rgb = cEye; else if (vFur > 0.5 && uOrig == 0) diffuseColor.rgb = coatColor();'); };
    material.customProgramCacheKey = () => 'coat4'; material.needsUpdate = true; }
  return material;
}
