// 무무 라이딩 — 앱 본체
import './fasthypot.js';
import * as THREE from 'three';
import { COURSES, courseStats, drawProfile, withDir, dirLabels, REGIONS, unlockLv } from './courses.js';
import { buildWorld, skyFor, setLowDetail } from './world.js';
import { buildVelodrome, veloLean } from './velodrome.js';
import { buildPlaza } from './plaza.js';
import { bodyOf, kcalRate, xpFromKcal, FIRST_FINISH_XP } from './calorie.js';
import { ITEMS, GEAR, SLOTS, PALETTE, PAINT, GEAR_DEFAULT, randomColor, owns, buy, walletOf, levelOf, setLevelBonus, levelBonusFor, giftOpen, claimGift, PET_LEVEL, PET_KINDS, PET_ALIAS, petBase, petsOwned, itemById, needFor } from './shop.js';
import { makePet } from './pets.js';
import { snapRider, drawCard, photoPose } from './sharecard.js';
import { loadAvatar } from './avatar.js';
import { MODELS, SKINS, HAIRS, EYES, SHIRTS, SHORTS, SHAPES, HAIRSTYLES, EYESHAPES, NOSES, MOUTHS, faceOf, randomClothes, DEFAULT_LOOK } from './looks.js';
import { loadSky } from './sky.js';
import { daylight } from './daylight.js';
import { makePost } from './post.js';
import { loadImpostors, TIME, setSeason, seasonOf } from './impostor.js';
import { loadRocks } from './rocks.js';
import { loadTerrain, SAT_CREDIT } from './terrain.js';
import { sfxStart, sfxUpdate, sfxThunder, sfxBlip } from './sfx.js';
import { makeThunder } from './thunder.js';
addEventListener('pointerdown', () => { sfxStart(); }, { passive: true }); /* 소리는 화면을 한 번 누른 뒤에야 낼 수 있음(브라우저 규칙) */
import { loadHiresIndex, HIRES_CREDIT, liveUrl } from './hires.js';
import { playIntro } from './intro.js';
import { BLDG_CREDIT, loadOsmBuildings } from './bldg.js';
import { makeMinimap } from './minimap.js';
import { stepSpeed, BIKE_PERF } from './physics.js';
import { roadRules, laneSign } from './roads.js';
const minimap = makeMinimap(document.getElementById('mmap'), document.getElementById('cmp'));
import { fetchWeather, classify, windVec, makePrecip, WIND, KIND_KO } from './weather.js';
import { Rider, JERSEYS } from './rider.js';
import { ZONES, zoneOf, zoneBounds, hrBase } from './hrzone.js';
import { CSC, sensorCadence, makeBluetooth, HR, hrLive, BT, btLog } from './sensors.js';
import { loadTextures } from './textures.js';
import { initCloud } from './cloud.js';

/* ---------------- 저장 ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
const DEF = { quality: 'high', weight: 70, ratio: 3.5, test: false, realWeather: true, view: 'chase', testMode: 'steady', jersey: 'orange', bike: 'white', avatar: 'm1', course: 0, courseId: 'coast', tab: '가상', dirs: {} };
const cfg = Object.assign({}, DEF, store.get('bike2.cfg', {}));
/* 2026-12-09 고양이 품종 정리: 코리안 숏헤어로 바뀐 옛 7종 마리는 모습을 아직 안 고른 것으로 보고 한 번 무료로 고르게(무무 님 결정) — 그 전에 골라 둔 모습은 지움 */
if (cfg.petLooks) for (const [id, lk] of Object.entries(cfg.petLooks)) if (PET_ALIAS[String(id).split('#')[0]] && !lk?.k) delete cfg.petLooks[id];
let cloud = null;
const localData = () => ({ prof, cfg, history: store.get('bike2.history', []) });
/* 캐릭터 여러 개(2026-12-08): cfg.chars[i] = { look, nick }, cfg.char = 지금 타는 캐릭터. 나머지 코드는 늘 cfg.look·cfg.nick(지금 캐릭터)을 보므로 저장할 때 그 칸에 되적어 둠 */
const syncChar = () => { if (cfg.chars && cfg.chars[cfg.char | 0]) cfg.chars[cfg.char | 0] = JSON.parse(JSON.stringify({ look: cfg.look || {}, nick: cfg.nick || '' })); };
const saveCfg = () => { syncChar(); store.set('bike2.cfg', cfg); cloud?.push(localData()); };
const prof = Object.assign({ xp: 0, best: {}, done: {} }, store.get('bike2.profile', {}));
/** 레벨 규칙 2로 옮기기(2026-12-21): 예전 규칙으로 오른 레벨을 지키는 보정치를 한 번 정함(합친 경험치가 더 크면 다시 정함) */
function lvMigrate() { let ch = false; if ((prof.lvRule || 0) < 2) { prof.lvBonus = Math.max(prof.lvBonus || 0, levelBonusFor(prof.xp || 0)); prof.lvRule = 2; store.set('bike2.profile', prof); ch = true; } setLevelBonus(prof.lvBonus || 0); return ch; }
lvMigrate();
// 코스 자료가 바뀐 코스는 예전 최고 기록을 비교할 수 없으므로 지움 (길이·높이가 달라짐)
const COURSE_VER = { hangang: 2, /* 2: 자전거길에 맞춘 선·바로잡은 높이(2026-12-27) */ gangneung: 6, /* 6: 해변 쪽 삐침 B·C 폄(2026-12-21) */ /* 5: 서쪽도 자전거길(2026-12-20) */ /* 2: 경포로 왕복 구간을 뺌, 3: 경포대 앞 삼거리 출발, 4: 갈림길 갈고리 없앰(2026-12-14) */ namsan: 3, /* 3: 출발점을 국립극장 삼거리로 옮김(2026-12-02) → 옛 최고 기록과 견줄 수 없음 */ stelvio: 2, cpark: 2, olympic: 2, jeju1: 2, bunwon: 2 }; prof.ver = prof.ver || {};
for (const [id, v] of Object.entries(COURSE_VER)) if ((prof.ver[id] || 1) < v) { delete prof.best[id]; prof.ver[id] = v; }
/* 시험 주행으로 남은 최고 기록·완주 표시 지우기(무무 님 결정 2026-12-05: 「전부 지우기」 — 기록에 시험 표시가 없어 골라낼 수 없음). 한 번만 하고 prof.bestFix 로 표시.
   실제로 완주했던 코스도 「첫 완주 보너스」를 한 번 더 받을 수 있게 됨(무무 님이 아시고 고름). 경험치·주행 기록 목록은 그대로.
   계정 합칠 때: 양쪽 다 지운 상태일 때만 합친 값을 믿고, 아니면 다시 지움(cloud.js) — 다른 기기·클라우드의 옛 표시가 되살아나지 않게 */
function wipeBests() { prof.best = {}; prof.done = {}; prof.bestFix = 1; store.set('bike2.profile', prof); }
if (!prof.bestFix && !window.__recTest) wipeBests();
const saveProf = () => { store.set('bike2.profile', prof); cloud?.push(localData()); };
/* 예전에 쌓인 시험 모드 기록 지우기(무무 님 2026-12-02 「쌓인 시험기록 지워줘」): 기록의 test 표시가 붙은 것만 이 기기와 클라우드에서 지움.
   앱을 켤 때와 클라우드 자료를 합친 뒤에 돌림(다른 기기·클라우드에 남은 것이 되살아나지 않게). 경험치는 건드리지 않음 — 따로 정할 일 */
function purgeTestRides() { const h = store.get('bike2.history', []), bad = h.filter((r) => r.test); if (!bad.length) return 0; store.set('bike2.history', h.filter((r) => !r.test)); for (const r of bad) cloud?.removeRide(r.id); return bad.length; }
purgeTestRides();
/* 시험 모드로 얻은 경험치 빼기(무무 님 2026-12-03 「시험모드는 경험치를 빼는게 맞아」): 시험 기록이 이미 지워진 기기가 있어 「뺄 값」을 알 수 없음
   → 남아 있는 진짜 주행 기록의 경험치를 다시 합산해 그 값으로 맞춤(늘리지는 않음). 한 번만 하고 prof.xpFix 로 표시.
   계정 합칠 때: 양쪽 다 고친 상태면 큰 값, 아니면 합친 기록으로 다시 셈(cloud.js 가 xpFix 를 그렇게 넘김). 산 물건은 그대로 둠(쓸 수 있는 경험치는 0 아래로 안 내려감) */
function recountXp() { const sum = store.get('bike2.history', []).filter((r) => !r.test).reduce((a, r) => a + (Number.isFinite(r.xp) ? r.xp : xpFromKcal(r.kcal || 0)), 0); const was = prof.xp || 0; prof.xp = Math.min(was, Math.round(sum)); prof.xpFix = 1; store.set('bike2.profile', prof); return was - prof.xp; }
/* 시험용 레벨 올리기 (2026-12-05 무무 님: 「테스트를 위해 레벨 3으로 만들어 줘」): 주소 끝에 ?lv3 을 붙여 열면 경험치를 80(레벨 3)까지 채움 — 이미 그 이상이면 그대로.
   되돌리기: ?lv3=off 로 열면 진짜 주행 기록으로 경험치를 다시 셈(계정에 합친 뒤에도 한 번 더 세어 올림). 채운 양은 prof.testXp 에 적어 둠 */
const LV3 = new URLSearchParams(location.search).get('lv3');
if (LV3 === 'off') { window.__xpOff = 1; delete prof.testXp; recountXp(); }
else if (LV3 !== null && (prof.xp || 0) < 80) { prof.testXp = 80 - (prof.xp || 0); prof.xp = 80; prof.xpFix = 1; store.set('bike2.profile', prof); }
/* 시험용 ?lv=N (2026-12-08: 코스가 레벨로 열리게 되어 남산(Lv6) 등을 시험하려면 레벨을 올려야 함 — 무무 님이 고른 「규칙 그대로 + 시험용 주소로 레벨을 올림」). 실제 사이트에 올릴 때 ?lv3 과 함께 뺌. 되돌리기는 ?lv3=off */
{ const N = +new URLSearchParams(location.search).get('lv'); if (N > 1) { let need = 0; for (let L = 1; L < N; L++) need += needFor(L); if ((prof.xp || 0) < need) { prof.testXp = (prof.testXp || 0) + need - (prof.xp || 0); prof.xp = need; prof.xpFix = 1; store.set('bike2.profile', prof); } } }
if (!prof.xpFix && !window.__recTest) recountXp(); /* __recTest: 경험치 규칙을 보는 자동 시험은 기록 없이 경험치만 넣고 시작하므로 건너뜀 */
// 가진 물건(prof.items = { 물건 id: 낸 값 }). 상점이 생기기 전에 예전 레벨 보상으로 이미 풀어 둔 자전거 색은 값 0으로 가진 것으로 둠(한 번만 옮김)
prof.items = prof.items || {};
if (!prof.shopV) { let L = 1, x = prof.xp || 0; while (x >= 100 + 40 * (L - 1)) { x -= 100 + 40 * (L - 1); L++; } // 예전 레벨 기준(100, +40)
  for (const [id, lv] of [['red', 3], ['yellow', 6], ['mint', 8], ['chrome', 10]]) if (L >= lv) prof.items['bike:' + id] = 0; prof.shopV = 1; store.set('bike2.profile', prof); }

const $ = (id) => document.getElementById(id);
function toast(msg, ms = 3000) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------------- 레벨 ---------------- */
// 레벨 계산(levelOf)과 상점 규칙은 shop.js. 예전의 「레벨이 오르면 저지·자전거 색이 자동으로 풀림」은 없앰 → 모두 상점에서 경험치로 삼 (2026-11-28 무무 님 결정)

/* ---------------- 3D ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = !!window.__shaderCheck; /* 켜 두면 셰이더마다 다 만들어질 때까지 멈춰 기다림 */
/* 진단: 그래픽 정보·셰이더 오류·그래픽 연결 끊김을 화면의 빨간 상자로 알림(index.html 의 __report) */
try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); window.__glInfo = (renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1') + ' · ' + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + ' · 최대 텍스처 ' + renderer.capabilities.maxTextureSize + ' · 정밀도 ' + renderer.capabilities.precision; } catch (e) { window.__glInfo = '그래픽 정보 못 읽음'; }
renderer.debug.onShaderError = (gl, program, vs, fs) => { const log = (gl.getProgramInfoLog(program) || '') + ' | ' + (gl.getShaderInfoLog(vs) || '').slice(0, 200) + ' | ' + (gl.getShaderInfoLog(fs) || '').slice(0, 300); window.__report?.('셰이더', log); };
$('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__report?.('그래픽 끊김', '그래픽 연결이 끊겼어요(메모리 부족일 수 있음)'); });
$('gl').addEventListener('webglcontextrestored', () => window.__report?.('그래픽 복구', '그래픽 연결이 돌아왔어요 — 화면이 이상하면 앱을 다시 열어 주세요'));
renderer.localClippingEnabled = true; /* 1인칭에서 목·머리를 잘라 내는 데 씀 (avatar.fpClipUpdate) */
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.82; // AgX: 밝은 하늘·햇빛에서 색이 덜 바래는 톤 매핑
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
/** 그래픽 품질: 높음 = 그림자 + 선명한 화면, 보통 = 그림자 끔 + 화면 해상도 낮춤 (태블릿이 버벅일 때) */
function applyQuality() {
  /* 그래픽 세 단계(무무 님 2026-12-05: 사양 범위를 넓히게 높음·보통·낮음). 저장 값: high · low(=보통, 옛 값 그대로) · min(=낮음)
     높음 = 그림자·화면 효과·선명도 1.5배 / 보통 = 그림자·효과 끔, 선명도 1배 / 낮음 = 보통 + 선명도 0.75배·풀 600·멀리 1.8 km 까지만·나무와 덤불 절반(코스를 불러올 때 적용) */
  const hi = cfg.quality === 'high', mn = cfg.quality === 'min';
  renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio || 1, 1.5) : mn ? 0.75 : 1);
  renderer.shadowMap.enabled = hi;
  camera.far = mn ? 1800 : 5000; camera.updateProjectionMatrix();
  if (scene.fog) { if (scene.fog.userData0 === undefined || scene.fog.userData0.fog !== scene.fog) scene.fog.userData0 = { fog: scene.fog, near: scene.fog.near, far: scene.fog.far }; scene.fog.near = mn ? Math.min(scene.fog.userData0.near, 350) : scene.fog.userData0.near; scene.fog.far = mn ? Math.min(scene.fog.userData0.far, 1700) : scene.fog.userData0.far; } /* 낮음: 잘리는 먼 곳이 안개에 묻히게 */
  if (world?.grass) { world.grass.cap = hi ? 7000 : mn ? 600 : 1800; world.grass.update(rider.root.position, true); }
  if (hi && !post) post = makePost(renderer, scene, camera);
  if (!hi && post) { post.dispose(); post = null; }
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  rider.blob.visible = !hi;
  resize?.();
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
let post = null; // 화면 후처리 (품질 「높음」일 때만)
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post?.setSize(w, h); }
/* 화면 맞춤: 기준 1280×800으로 설계하고, 실제 화면의 빠듯한 쪽에 맞춰 통째로 확대·축소 */
const BASE_W = 1280, BASE_H = 800;
function fitUI() {
  const w = innerWidth, h = innerHeight, s = Math.min(w / BASE_W, h / BASE_H);
  document.querySelectorAll('.fit').forEach((el) => { el.style.width = w / s + 'px'; el.style.height = h / s + 'px'; el.style.transform = `scale(${s})`; });
}
addEventListener('resize', () => { resize(); fitUI(); }); resize(); fitUI();
addEventListener('orientationchange', () => setTimeout(() => { resize(); fitUI(); }, 300));

const rider = new Rider(); scene.add(rider.root);
const plaza = buildPlaza(scene); // 전용 출발 장소 (첫 화면·캐릭터 만들기의 배경). 메뉴에서는 코스 세계를 숨기고 이곳을 보여 줌
// 아바타(VRoid CC0 모델) — 2026-11-28 무무 님이 올리기로 정해 기본으로 켬(DEF.avatar = 'm1'). 캐릭터 만들기 화면(2단계)이 생기면 그 선택을 따름
// 모습은 cfg.look (캐릭터 만들기에서 고름, 없으면 DEFAULT_LOOK). 모델은 한 번 불러오면 담아 두고 다시 씀(성별을 바꿔도 다시 받지 않음)
/* 입은 아이템(2026-12-08 아이템샵): cfg.look.gear = { 칸: value }, cfg.look.colors = { 아이템 id: 색 } — 캐릭터마다. 자전거 소재는 cfg.bike(계정), 그 색은 colors['bike:<소재>'].
   나머지 코드(아바타)는 예전처럼 shirt·shorts·helmet·helmetColor 를 보므로 여기서 아이템으로부터 채워 줌. 반팔 티·반바지의 처음 색 = 예전에 받은 무작위 옷 색 */
const gearOf = (L, over = {}) => { const g = { ...GEAR_DEFAULT, ...(L.helmet === 'road' ? { helmet: 'road' } : {}), ...(L.gear || {}), ...over }; if (!over.shoe && g.shoe === 'sneaker' && !owns(prof?.items, 'shoe:sneaker')) g.shoe = 'gomusin'; return g; }; /* 운동화가 파는 물건이 되어(12-09) 안 산 사람은 고무신 */ /* 전에 자전거 헬멧을 쓰던 사람은 그대로 */
function colorOf(L, id, over = {}) { if (over[id] !== undefined) return over[id]; const g = GEAR.find((x) => x.id === id); if (g?.fixColor !== undefined) return g.fixColor; const c = (L.colors || {})[id]; if (c !== undefined) return c;
  return id === 'top:tee' ? L.shirt : id === 'bottom:shorts' ? L.shorts : id === 'helmet:road' ? L.helmetColor ?? 0xf4f4f4 : g?.defColor ?? 0x8a9099; }
function dressed(L, gOver = {}, cOver = {}) { const g = gearOf(L, gOver); return { ...L, gear: g, shirt: colorOf(L, 'top:' + g.top, cOver), shorts: colorOf(L, 'bottom:' + g.bottom, cOver), helmet: g.helmet, helmetColor: colorOf(L, 'helmet:road', cOver),
  gogglesKind: g.goggle, gogglesColor: colorOf(L, 'goggle:' + g.goggle, cOver), gloveKind: g.glove, gloveColor: colorOf(L, 'glove:' + g.glove, cOver), shoeKind: g.shoe, shoeColor: colorOf(L, 'shoe:' + g.shoe, cOver), topKind: g.top, bottomKind: g.bottom }; }
const avCache = {}, lookOf = () => dressed({ ...DEFAULT_LOOK, ...(cfg.look || {}) });
/** 자전거 성능 한 줄: 대나무 대비 무게·공기 저항·동력 손실 */
const perfText = (v) => { const b = BIKE_PERF.bamboo, q = BIKE_PERF[v]; if (!q) return ''; if (v === 'bamboo') return `무게 ${b.kg} kg (기본)`;
  return `무게 ${q.kg} kg · 공기 저항 −${Math.round((1 - q.cda / b.cda) * 1000) / 10}% · 동력 손실 −${Math.round((q.eff - 1) * 1000) / 10}%`; };
const bikeMat = () => (GEAR.some((g) => g.id === 'bike:' + (shop?.tryBike || cfg.bike)) ? shop?.tryBike || cfg.bike : 'bamboo'); /* 예전 자전거 색 값(white 등)은 대나무로 */
function applyAvatar(look = lookOf()) {
  const id = look.model || cfg.avatar; if (!id) { rider.setAvatar(null); return; }
  const put = (a) => { a.applyLook({ ...look, ...faceOf(look) }); if (rider.avatar !== a) rider.setAvatar(a); rider.setHeight(look.shape?.height ?? 1); rider.updateLegs(); rider.groundFeet(); };
  if (avCache[id]) return put(avCache[id]);
  if (avDraft) toast('캐릭터 불러오는 중…', 2500);
  avLoad(id).then((a) => { if ((avDraft || lookOf()).model === id) put(a); }).catch((e) => console.warn('[avatar]', e?.stack || e));
}
const avLoad = (id) => (avCache['_' + id] ||= loadAvatar(`avatar/${id}.glb`).then((a) => (avCache[id] = a)));
applyAvatar();
rider.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
rider.blob = rider.root.children[rider.root.children.length - 1]; rider.blob.castShadow = false;
let world = null, course = null;
function applyLook() {
  const mat = bikeMat(), id = 'bike:' + mat, j = JERSEYS.find((x) => x.id === cfg.jersey) || JERSEYS[0], b = { id: mat, color: colorOf({ ...DEFAULT_LOOK, ...(cfg.look || {}) }, id, shop?.tryColor || {}), metal: mat === 'ti' || mat === 'steel', matte: mat === 'bamboo' || mat === 'ti', mat }; // 상점에서 입어 보는 중이면 그 소재
  rider.setLook(j, b);
}
/* 날씨: 실제 날씨 연동(기본) 또는 늘 맑음. 가상 코스는 실제 장소가 없어 서울 날씨를 씀 */
let WX = null, wxKind = 'clear', windV = new THREE.Vector2(), precip = null, thunder = null;
async function getWeather(c) {
  if (!cfg.realWeather || c.indoor) return null; // 실내 코스(벨로드롬)는 날씨 없음
  if (window.__wx) return window.__wx; // 시험용: 날씨 흉내
  const [lon, lat] = c.pts ? c.pts[0] : [126.978, 37.5665];
  return fetchWeather(lat, lon);
}
/* 밤낮: 실제 시각(그 코스 위치의 해 높이) 또는 설정에서 고른 것. window.__day 는 시험용 { f, warm } */
let dayGeo = { lat: 37.55, lon: 127 }, dayAt = 0;
/* 자전거 전조등(무무 님 2026-12-02): 어두워지면 켜짐 — 핸들 앞 작은 등 + 앞바닥을 비추는 조명 하나(그림자 없음). 라이더가 바뀌면 다시 붙임 */
let headlamp = null;
function bikeLight(f) {
  const on = 1 - Math.min(1, Math.max(0, (f - 0.15) / 0.4));
  if (!rider?.root) return;
  if (!headlamp || headlamp.parent !== rider.root) {
    headlamp = new THREE.Group(); const spot = new THREE.SpotLight(0xfff4dc, 0, 34, 0.6, 0.8, 1.3); spot.position.set(0, 0, 0); spot.target.position.set(0, -0.93, 6); /* 6 m 앞 바닥(전엔 13 m — 뒤에서 보면 빛이 너무 높이 맺혔음, 무무 님 2026-12-04) */ headlamp.add(spot, spot.target);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4dc, emissiveIntensity: 0 })); headlamp.add(bulb);
    headlamp.position.set(0, 0.93, 0.56); headlamp.userData = { spot, bulb }; rider.root.add(headlamp);
  }
  headlamp.userData.spot.intensity = on * 150; headlamp.userData.bulb.material.emissiveIntensity = on * 6; /* 끌 때도 조명은 남겨 둠(세기 0) — 켜고 끌 때마다 화면 전체를 다시 준비하느라 멈칫하지 않게 */
}
function applyDaylight() { dayAt = performance.now(); if (!world?.setDaylight || course.indoor) { bikeLight(1); return; } const d = window.__day || daylight(cfg.daytime || 'auto', new Date(), dayGeo.lat, dayGeo.lon); world.setDaylight(d); bikeLight(d.f); }
function applyWeather() {
  if (course.indoor) { wxKind = 'clear'; windV = new THREE.Vector2(); WIND.value = 0; if (precip) { scene.remove(precip.obj); precip.dispose(); precip = null; } return; } // 실내: 날씨·바람 끔
  wxKind = classify(WX); windV = cfg.realWeather ? windVec(WX) : new THREE.Vector2(); WIND.value = Math.min(1, windV.length() / 12);
  world.setWeather(wxKind); applyDaylight();
  if (precip) { scene.remove(precip.obj); precip.dispose(); precip = null; }
  if (wxKind === 'rain' || wxKind === 'snow') { precip = makePrecip(wxKind, (WX?.precip || 0.5) / 4); scene.add(precip.obj); }
}
/* 하늘 사진 고르기: 실제 날씨를 쓰는 중이면 날씨 그대로 — 맑음 = 구름 거의 없는 하늘, 구름 조금 = 뭉게구름, 그 밖(흐림·비·눈·안개) = 잿빛 하늘.
   전엔 맑은 날에도 코스 기본 하늘(뭉게구름)을 써서 맑음과 구름 조금이 똑같이 보였음(무무 님 2026-12-04). 날씨를 안 쓰면 코스 기본 하늘 */
const wxSkyName = (c, kind) => (cfg.realWeather === false || !WX ? skyFor(c) : kind === 'clear' ? 'clear' : kind === 'cloudy' ? 'cloudy' : 'overcast');
function wxText() {
  if (course?.indoor) return '🏟️ 실내 · 날씨·바람 없음';
  if (!cfg.realWeather) return '☀️ 맑음 (실제 날씨 꺼짐)';
  if (!WX) return '☀️ 맑음 (날씨를 못 받아옴)';
  const [ic, ko] = KIND_KO[wxKind]; return `${ic} ${ko} ${Math.round(WX.temp)}°C · 바람 ${WX.wind.toFixed(1)} m/s`;
}

/* 코스 불러오기는 한 번에 하나씩(겹치면 앞 세계를 두 번 치우거나 세계가 둘 생김) */
let loadQ = Promise.resolve(), builtMin = false; /* builtMin: 지금 세계가 「낮음」(나무 절반)으로 지어졌는지 */
function loadCourse(i) { const p = loadQ.then(() => loadCourse0(i)); loadQ = p.catch((e) => { window.__report?.('코스 불러오기', (e?.message || e) + '\n' + String(e?.stack || '').split('\n').slice(0, 4).join('\n')); }); return p; }
async function loadCourse0(i) {
  const c0 = COURSES[i]; WX = await getWeather(c0).catch(() => null);
  if (!cfg.dirs) cfg.dirs = {};
  const c = withDir(c0, cfg.dirs[c0.id]), [sky, terr] = c0.indoor ? [null, null] : await Promise.all([loadSky(wxSkyName(c, classify(WX)), renderer), loadTerrain(c.id, cfg.quality === 'high', renderer, !!c.sea || ['coast', 'jeju', 'lake'].includes(c.theme))]);
  if (world) { try { world.dispose(); } catch (e) { window.__report?.('앞 세계 치우기', (e?.message || e) + '\n' + String(e?.stack || '').split('\n').slice(0, 4).join('\n')); try { scene.remove(world.group); } catch { /* 그래도 계속 */ } } } /* 치우다 죽어도 새 세계는 꼭 지음 */
  course = c; cfg.course = i; cfg.courseId = course.id; saveCfg();
  const hires = terr ? await loadHiresIndex(c).catch((e) => { window.__report?.('항공사진 목록', e?.message || e); return null; }) : null; if (hires) hires.size = cfg.quality === 'high' ? 2048 : 1024;
  dayGeo = terr?.box ? { lat: (terr.box.n + terr.box.s) / 2, lon: (terr.box.w + terr.box.e) / 2 } : { lat: 37.55, lon: -new Date().getTimezoneOffset() / 4 }; /* 가상 코스는 이 기기 시간대의 한가운데 경도 */
  setSeason(window.__season || seasonOf(new Date(), terr?.box ? terr.box.n : 37)); // 계절은 실제 날짜(남반구 코스는 반대). window.__season 은 시험용
  const osmB = terr && c.real && c.country === 'KR' ? await loadOsmBuildings(c.id) : null; // 인터넷 없이도 나오는 실제 건물 (앱에 들어 있음)
  /* 세계 짓기가 실패하면 화면이 통째로 비었음(앞 세계는 이미 치운 뒤라 하늘과 자전거만 남음 — S23 Ultra, 2026-12-05). 실패를 알리고, 덜 쓰는 재료로 한 번 더 지음 */
  setLowDetail(cfg.quality === 'min'); builtMin = cfg.quality === 'min';
  const build = (h, o) => (course.indoor ? buildVelodrome(scene, course, renderer) : buildWorld(scene, course, renderer, sky, terr, h, o));
  const fail = (step, e) => window.__report?.('세계 짓기 ' + step, (e?.message || e) + '\n' + String(e?.stack || '').split('\n').slice(0, 5).join('\n'));
  try { world = build(hires, osmB); } catch (e) { fail('1차', e); try { world = build(null, osmB); } catch (e2) { fail('2차(항공사진 없이)', e2); world = build(null, null); } }
  minimap.setCourse(world.path, terr, hires?.live ? liveUrl : null); /* 국내 코스: 미니맵도 브이월드 항공사진 */
  const setCredit = () => { $('credit').textContent = (hires ? HIRES_CREDIT + ' · ' : '') + (world.realB?.state === 'ok' ? BLDG_CREDIT + ' · ' : '') + (terr ? SAT_CREDIT + ' · ' : '') + (c.real ? '도로: © OpenStreetMap 기여자 (ODbL) · ' : '') + (cfg.realWeather && WX ? '날씨: MET Norway (CC BY 4.0)' : ''); }; // 출처 표시 (라이선스 조건)
  $('credit').textContent = '📜 지도 자료 출처 ▸'; $('credit').onclick = () => $('mCredits').classList.add('show'); void setCredit; /* 긴 출처 글은 설정 → 자료 출처 창으로 옮김 */ if (false) setCredit(); if (world.realB) world.realB.onReady = () => {}; // 실제 건물은 늦게 도착하므로 그때 출처를 덧붙임
  applyWeather();
  applyQuality();
}

/* ---------------- 상태 ---------------- */
const P = { pos: new THREE.Vector3(), ahead: new THREE.Vector3(), cam: new THREE.Vector3(), look: new THREE.Vector3() };
let mode = 'menu';
// 메뉴 안의 두 화면 (2026-11-28 무무 님 결정): 'home' = 홈(쉼터 광장, 캐릭터 설정·꾸미기 등이 주인공) / 'course' = 코스 고르기(코스 설명 + 코스 카드, 배경은 고른 코스)
let page = 'home';
function setPage(p) { page = p; document.body.dataset.page = p; menuBoxAt = -1e9; if (mode === 'menu') renderMenu(); }
const ride = {};
function resetRide() {
  Object.assign(ride, { paused: false, d: 0, v: 0, moving: 0, summitDone: 0, climbStart: 0, kj: 0, climb: 0, lastY: null, xp: 0, laps: 0, lapStart: 0, startAt: Date.now(),
    petKm: 0, petTm: 0, petBusy: 0, cadSum: 0, hrSum: 0, hrN: 0, hrMax: 0, zoneT: [0, 0, 0, 0, 0, 0], /* 심박 구간별 달린 초 (0 = Z1 아래) */ spdMax: 0, kcalEst: false, body: bodyOf(cfg), startLevel: levelOf(prof.xp).level, xpShown: 0, test: cfg.test && !window.__recTest }); /* __recTest: 자동 시험(tools/bike)이 경험치·기록 규칙을 볼 때만 켬 */
}
resetRide();
let crankSeen = 0, cadence = 0, power = 0, grade = 0, tPrev = performance.now(), simT = 0;

// 노브(저항 단계)는 없앰 (2026-11-28 무무 님 결정: 「노브 강도 조절은 추상적이어서 빼기로」) → 화면 속 힘은 회전수에만 비례, 속도는 그 힘 + 코스 경사로 정해짐
//  1.8 W/rpm = 예전 가운데 단계(5단계)와 같은 값(Claude 판단). 85 rpm이면 153 W — 평지 약 30 km/h, 10% 오르막 약 7 km/h (체중 70 kg 기준 계산)
/* 칼로리 추정용 힘(심박계 없을 때): 회전수 × 1.2 W — 2026-12-04 무무 님 결정 「보통 강도로 낮추기」(85rpm ≈ 102 W ≈ 시간당 370 kcal). 화면 속 속도를 만드는 힘(W_PER_RPM 1.8)은 그대로 — 달리는 느낌은 바꾸지 않음(Claude 판단) */
const KCAL_W_PER_RPM = 1.2;
const W_PER_RPM = 1.8, powerFrom = (cad) => (cad <= 0 ? 0 : cad * W_PER_RPM);

/* 코너 감속 (2026-12-07 무무 님: 「내리막 코너에서 실제 불가능한 속도… 코너각에 따라서 안전 속도 이하로 자동 감속」. 객관식으로 정함:
   기울기 25°(보통), 비 오는 날 5° 줄임(눈 10°), 미리 부드럽게 — 초당 시속 10 km 씩 줄여 코너 입구에서 안전 속도가 되게).
   안전 속도 = √(중력 × 굽이 반지름 × tan 기울기) — 자전거가 기울어 버틸 수 있는 가장 빠른 속도. 예) 25°: 반지름 15 m 시속 30 km · 25 m 38 · 40 m 49.
   굽이 반지름 = 길 위 앞뒤 8 m 세 점을 지나는 원(높이는 빼고). 2 m 마다 미리 셈(cornerTab). 지금 낼 수 있는 속도 = 앞 120 m 안 모든 자리에서 √(그 자리 안전 속도² + 2 × 감속 × 남은 거리) 의 가장 작은 값.
   페달을 아무리 밟아도 이보다 빠르지는 않음(오르막·평지 굽이는 원래 이보다 느려 영향 없음). 반환점 유턴(turnCap)은 따로 */
const CORNER = { lean: 25, brake: 10 / 3.6, look: 120, step: 2 };
let cornerOf = null, cornerTab = null;
function cornerTable() {
  if (cornerOf === world.path && cornerTab) return cornerTab; cornerOf = world.path; const P = world.path, L = P.length || P.fwd * 2 || 0, n = Math.ceil(L / CORNER.step) + 1, R = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const d = i * CORNER.step; P.at(Math.max(0, d - 8), a); P.at(d, b); P.at(Math.min(L, d + 8), c);
    const ux = b.x - a.x, uz = b.z - a.z, wx = c.x - b.x, wz = c.z - b.z, cr = Math.abs(ux * wz - uz * wx), la = Math.hypot(ux, uz), lb = Math.hypot(wx, wz), lc = Math.hypot(c.x - a.x, c.z - a.z);
    R[i] = cr < 1e-6 || ux * wx + uz * wz <= 0 || Math.abs(d - P.fwd) < 12 ? 1e6 : (la * lb * lc) / (2 * cr); } /* 왕복 코스 반환점(fwd)에서는 길이 제자리로 되돌아와 세 점이 겹침 → 굽이로 보지 않음(반환점 유턴은 turnCap 이 맡음) */
  const S = new Float32Array(n); for (let i = 0; i < n; i++) { let r = 1e6; for (let k = -2; k <= 2; k++) r = Math.min(r, R[Math.min(n - 1, Math.max(0, i + k))]); S[i] = r; } /* ±4 m 안의 가장 좁은 반지름 — 굽이 가운데를 놓치지 않게 */
  return (cornerTab = S);
}
function cornerCap(d) {
  if (!world?.path || course.indoor) return 1e9; const S = cornerTable(), lean = CORNER.lean - (wxKind === 'snow' ? 10 : wxKind === 'rain' ? 5 : 0), tl = Math.tan(lean * Math.PI / 180), n = S.length;
  let cap = 1e9; for (let k = 0; k <= CORNER.look; k += CORNER.step) { const i = Math.round((d + k) / CORNER.step); if (i >= n) break; const vs2 = 9.81 * S[i] * tl; cap = Math.min(cap, Math.sqrt(vs2 + 2 * CORNER.brake * k)); }
  return cap;
}

/** 천둥번개가 칠 때인가: 달리는 중 + 실외 + 실제 날씨 연동 + 날씨 기호에 thunder */
const thunderOn = () => mode === 'ride' && !ride.paused && !course.indoor && cfg.realWeather !== false && /thunder/.test(WX?.symbol || '');
/** 힘(W)과 경사로 가상 속도 계산 */
function physics(dt) {
  // 바람: 달리는 방향 기준 맞바람(+)/뒷바람(-). 지상 10 m 풍속이라 라이더 높이(약 1 m)에선 0.7배
  const P0 = world.path.at(ride.d), P1 = world.path.at(ride.d + 3), hx = P1.x - P0.x, hz = P1.z - P0.z, hl = Math.hypot(hx, hz) || 1;
  ride.head = -(windV.x * hx + windV.y * hz) / hl * 0.7;
  const bp = BIKE_PERF[bikeMat()] || BIKE_PERF.bamboo; /* 자전거 소재 가중치(무게·공기·구동계) — 대나무가 예전 값(9 kg, 0.34)과 같음 */
  ride.v = stepSpeed(ride.v, power * bp.eff, grade, cfg.weight + bp.kg, ride.head, dt, bp.cda);
}

/* 시험 모드: 센서 없이 페달 흉내 */
function testCadence(dt) {
  simT += dt;
  const mode = cfg.testMode === 'climb' ? 'steady' : cfg.testMode; // 'climb'(노브 자동 맞춤)은 노브와 함께 없앰 — 예전 설정이 남아 있으면 「꾸준히」로
  if (mode === 'manual') return Number($('simRange').value);
  if (mode === 'steady') return 85 + Math.sin(simT * 0.7) * 4;
  if (mode === 'interval') return (simT % 60) < 30 ? 100 + Math.sin(simT * 2) * 3 : 65 + Math.sin(simT * 2) * 3;
  return 0;
}

/** 이번 라이딩에서 얻은 경험치 = 칼로리 ÷ 10 + 덤(첫 완주). ride.xp 에는 덤만 들어 있음 */
const rideXp = () => (ride.test ? 0 : xpFromKcal(ride.kj) + ride.xp); /* 시험 모드 주행은 화면에도 경험치 0 */
function step(dt) {
  const now = performance.now();
  if (cfg.test && ride && !window.__recTest) ride.test = true; /* 달리는 중 한 번이라도 시험 모드였으면 그 주행은 시험 주행 — 기록·경험치·최고 기록에 남기지 않음 (2026-12-02 무무 님) */
  cadence = cfg.test ? testCadence(dt) : sensorCadence(now, cfg.ratio);
  power = powerFrom(cadence);
  grade = world.path.grade(ride.d);
  physics(dt);
  // 반환점 유턴(2026-11-26 무무 님 요청): 왕복 코스는 반환점까지 남은 거리에 맞춰 미리 브레이크 → 유턴은 시속 10 km 남짓
  { const cap = turnCap(); if (ride.v > cap) ride.v = Math.max(cap, ride.v - TURN.brake * 2.5 * dt); } // 순환 코스 속 되돌아 나오는 곳(분원리)도 같음
  { const cap = cornerCap(ride.d); if (ride.v > cap) ride.v = Math.max(cap, ride.v - CORNER.brake * 1.5 * dt); ride.cornerCap = cap; } /* 코너 감속 — 아래 cornerCap */
  const dd = ride.v * dt; ride.d += dd;
  const y = world.path.at(ride.d, P.pos).y;
  if (ride.lastY !== null && y > ride.lastY) { ride.climb += y - ride.lastY; }
  ride.lastY = y;
  if (ride.v > 0.3) {
    ride.moving += dt; ride.cadSum += cadence * dt; ride.spdMax = Math.max(ride.spdMax, ride.v);
    { const km = Math.floor(ride.d / 1000), tm = Math.floor(ride.moving / 600), now = performance.now(); // 동물 알림: 1 km 마다, 달린 시간 10분마다. 둘이 겹치면 4초 띄움
      if (now > (ride.petBusy || 0)) { if (km > (ride.petKm || 0)) { ride.petKm = km; ride.petBusy = now + 4000; petAlert(`${km} km!`); } else if (tm > (ride.petTm || 0)) { ride.petTm = tm; ride.petBusy = now + 4000; petAlert(`${tm * 10}분!`); } } }
    if (hrLive()) { ride.hrSum += HR.value * dt; ride.hrN += dt; ride.hrMax = Math.max(ride.hrMax, HR.value); ride.zoneT[zoneOf(HR.value, cfg)] += dt; }
    // 소모 칼로리: 심박이 있으면 심박으로, 없으면 회전수 힘으로 추정 (ride.kj 는 이름만 kJ — 값은 kcal). 추정이 한 번이라도 섞이면 「추정」 표시
    const kr = kcalRate(hrLive() ? HR.value : null, Math.max(0, cadence) * KCAL_W_PER_RPM, ride.body); ride.kj += (kr.perMin * dt) / 60; if (kr.est) ride.kcalEst = true;
  }
  // 왕복 코스: 정상 도착
  const P0 = world.path;
  if (P0.outback) {
    const lapNo = Math.floor(ride.d / P0.length), u = ride.d - lapNo * P0.length;
    if (u >= P0.fwd && ride.summitDone <= lapNo) {
      ride.summitDone = lapNo + 1; const t = ride.moving - ride.climbStart;
      const hill = courseStats(course).climb > 100; let msg = `${hill ? '⛰' : '🏁'} ${course.summit} 도착! ${hill ? '오르막' : '편도'} 기록 ${fmtTime(t)}`; const best = prof.best[course.id];
      if (!ride.test && (!best || t < best)) { prof.best[course.id] = Math.round(t); if (best) msg += ' · 최고 기록 갱신!'; }
      toast(msg + (hill ? ' · 이제 내려가요' : ' · 이제 돌아가요'), 6000); if (!ride.test) saveProf();
    }
  }
  // 한 바퀴 완주
  const lap = Math.floor(ride.d / world.path.length);
  if (lap > ride.laps) {
    ride.laps = lap; const lapTime = ride.moving - ride.lapStart; ride.lapStart = ride.moving;
    ride.climbStart = ride.moving;
    // 경험치는 칼로리로만 쌓임(2026-11-28 무무 님 결정) → 바퀴·정상 도착 보너스는 없앰. 덤은 「그 코스 첫 완주 +30」 하나뿐
    let bonus = 0, msg = P0.outback ? `왕복 ${lap}회 완주! ${fmtTime(lapTime)}` : `${lap}바퀴 완주! 기록 ${fmtTime(lapTime)}`;
    const rk = course.recId || course.id; // 순환 코스는 방향마다 기록 따로
    if (!ride.test && !prof.done[rk]) { bonus += FIRST_FINISH_XP; prof.done[rk] = true; msg += ' · 첫 완주 보너스'; }
    if (!P0.outback && !ride.test) { const best = prof.best[rk]; if (!best || lapTime < best) { prof.best[rk] = Math.round(lapTime); if (best) msg += ' · 최고 기록 갱신!'; } }
    ride.xp += bonus; toast(msg + (bonus ? ` · +${bonus} 경험치` : ''), 5000); if (!ride.test) saveProf();
  }
  // 레벨업 확인
  const before = levelOf(prof.xp + (ride.xpShown || 0)).level;
  ride.xpShown = rideXp();
  const after = levelOf(prof.xp + ride.xpShown).level;
  if (after > before) {
    levelPop(after);
  }
}

/* ---------------- 카메라 ---------------- */
const LANE_OFFSET = 1.6;
/* 구간별 길 폭(course.widths, 2026-12-21 강릉): 넓은 구간에서는 그만큼 오른쪽 차선으로(반폭 4 m 면 1.6 m) */
const laneAt = (d) => { const b = course.lane ?? LANE_OFFSET, P = world?.path; if (!P?.extra) return b; const F = P.n * P.step; let u = P.outback ? ((d % (2 * F)) + 2 * F) % (2 * F) : ((d % F) + F) % F; const back = P.outback && u > F; if (back) u = 2 * F - u; /* 왕복 코스의 올 때: 거울처럼 되짚은 자리(2026-12-28 — 전엔 엉뚱한 자리 폭을 읽었음) */ const i = Math.max(0, Math.min(P.n, Math.round(u / P.step))), w = b + P.extra[i] * 0.34, B = P.back; if (!B || !B.k[i]) return w; const t = B.k[i] * B.k[i] * (3 - 2 * B.k[i]); return w + ((back ? B.o[i] : 0.2) - w) * t; /* 상·하행이 갈라진 길: 갈 때는 본길 가운데, 올 때는 강 쪽 길 */ }; // 길 가운데에서 오른쪽으로 1.6 m (길 폭 8 m의 오른쪽 차선 가운데쯤)
// 반환점 유턴 모양: 반지름 r(m) 반원을 그리며 돌고, 앞뒤 pre(m) 동안 차선 가장자리 쪽으로 벌렸다가 돌아옴
const TURN = { r: 2.6, pre: 14, vt: 2.8, brake: 1.3 }; TURN.ta = Math.PI * TURN.r / 2;
const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** 되돌아 나오는 지점들(길 위 거리): 왕복 코스는 정상, 순환 코스는 path.turns(분원리처럼 막다른 끝) */
const turnList = () => (world.path.outback ? [world.path.fwd, world.path.length] : world.path.turns || []); // 왕복 코스: 정상 + 내려와서 다시 올라가는 출발점(2026-12-02 무무 님 제보: 두 번째 돌 때 감속·유턴이 없었음)
/** 가장 가까운 되돌아 나오는 지점 T와 거기서 떨어진 거리 u (지나기 전 음수) */
function nearTurn(d) {
  const path = world.path, w = path.wrap(d); let best = null;
  for (const T of turnList()) { let u = w - T; if (path.outback && T === path.length) { if (d < path.length * 0.5) continue; if (u < -path.length / 2) u += path.length; } /* 출발점 유턴: 첫 출발 때는 없음, 출발점을 지난 뒤(w 가 0 근처)는 u 가 양수 */ if (!path.outback) { if (u > path.length / 2) u -= path.length; if (u < -path.length / 2) u += path.length; } if (!best || Math.abs(u) < Math.abs(best.u)) best = { T, u }; }
  return best;
}
/** 앞에 되돌아 나오는 곳이 있으면 미리 줄여야 할 최고 속도 */
function turnCap() { const t = nearTurn(ride.d); if (!t || t.u > TURN.ta) return Infinity; return Math.sqrt(TURN.vt * TURN.vt + 2 * TURN.brake * Math.max(0, -t.u - TURN.ta)); }
/** 반환점 근처면 진행 거리 d의 [T 기준 위치(≤0), 들어오는 방향 기준 옆 거리(오른쪽 +), T] — 아니면 null */
function turnShape(d) {
  const t = nearTurn(d); if (!t) return null;
  const u = t.u, { r, pre, ta } = TURN, o = LANE_OFFSET; if (Math.abs(u) > pre + ta) return null;
  if (u < -ta) { const k = smooth01((u + pre + ta) / pre); return [u + (ta - r) * k, o + (r - o) * k, t.T]; }
  if (u > ta) { const k = smooth01((pre + ta - u) / pre); return [-u + (ta - r) * k, -(o + (r - o) * k), t.T]; }
  const th = ((u + ta) / (2 * ta)) * Math.PI; return [-r + r * Math.sin(th), r * Math.cos(th), t.T];
}
const _ta = new THREE.Vector3(), _tb = new THREE.Vector3();
function turnPoint(d, out) {
  const sh = turnShape(d); if (!sh) return null; const path = world.path, T = sh[2], a = T + sh[0];
  const a0 = Math.min(a, T - 3); path.at(a0, _ta); path.at(a0 + 3, _tb); // 들어오는 방향 기준 옆 방향
  const dx = _tb.x - _ta.x, dz = _tb.z - _ta.z, l = Math.hypot(dx, dz) || 1;
  path.at(Math.min(a, T), out); const lat = sh[1] * laneSign(roadRules(course));
  out.x += (-dz / l) * lat; out.z += (dx / l) * lat; return out;
}
function placeRider() {
  const path = world.path;
  { const p0 = turnPoint(ride.d, new THREE.Vector3()), p1 = p0 && turnPoint(ride.d + 0.4, new THREE.Vector3());
    if (p0 && p1) { // 유턴 중: 실제로 그리는 길을 따라 몸 방향·기울기를 정함
      const dx = p1.x - p0.x, dz = p1.z - p0.z, fl = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz);
      // 도는 쪽으로 몸 기울이기: 우측통행은 왼쪽으로 돎(오른쪽 차선 → 반대편 오른쪽 차선). 앞이 +z일 때 rotation.z 음수 = 왼쪽
      const nt = nearTurn(ride.d), inArc = nt && Math.abs(nt.u) < TURN.ta;
      const lean = inArc ? -Math.atan(Math.max(1.2, ride.v) ** 2 / (9.8 * TURN.r)) * laneSign(roadRules(course)) : 0;
      P.pos.copy(p0); rider.root.position.copy(p0); rider.root.position.y += 0.12;
      rider.root.rotation.set(0, yaw, 0, 'YXZ'); rider.root.rotation.z = THREE.MathUtils.lerp(rider.root.rotation.z || 0, lean * 0.8, 0.35);
      rider.body.rotation.x = -Math.atan2(p1.y - p0.y, fl);
      P.head = new THREE.Vector3(dx / fl, 0, dz / fl); P.inTurn = true;
      return new THREE.Vector3(-dz / fl, 0, dx / fl);
    } }
  P.inTurn = false;
  path.at(ride.d, P.pos); path.at(ride.d + 3, P.ahead);
  const dir = P.ahead.clone().sub(P.pos); const flat = Math.hypot(dir.x, dir.z) || 1;
  // 통행 방향은 나라별 도로 규칙(roads.js). 진행 방향의 오른쪽 = 진행 방향 × 위쪽 = (-dz, 0, dx)
  // ※ 예전엔 이 벡터에 -1.6을 곱해 왼쪽 차선을 달렸음 (2026-11-26 무무 님 지적). 아래 laneCheck 가 매 코스마다 확인
  const side = new THREE.Vector3(-dir.z / flat, 0, dir.x / flat);
  rider.root.position.copy(P.pos).addScaledVector(side, laneAt(ride.d) * laneSign(roadRules(course))); rider.root.position.y += 0.12; // 좌측통행 나라면 왼쪽 차선 (벨로드롬은 lane 0: 경기선 위)
  // 벨로드롬: 코너에서만 안쪽으로 기울임 (inside +1 = 진행 방향 오른쪽이 안쪽, rotation.z 양수 = 오른쪽)
  // ※ 2026-11-27 무무 님 지적: 예전엔 바닥 경사(직선도 약 12°)를 그대로 따라 직선에서도 넘어질 듯 기울었음.
  //   지금은 「얼마나 꺾이는가(곡률)」로 코너 정도(0~1)를 구해 경사에 곱함 → 직선 0°, 코너 = 바닥 경사. tools/bike/velodrome.test.mjs 가 확인
  rider.root.rotation.set(0, Math.atan2(dir.x, dir.z), world.bankAt ? world.inside * veloLean(path, ride.d, world) : 0, 'YXZ');
  if (path.back) { const k = (laneAt(ride.d + 1.5) - laneAt(ride.d - 1.5)) / 3 * laneSign(roadRules(course)); if (Math.abs(k) > 1e-4) rider.root.rotation.y = Math.atan2(dir.x + side.x * flat * k, dir.z + side.z * flat * k); } /* 갈라진 길로 옮겨 갈 때 앞머리가 길 방향을 따름 */
  rider.body.rotation.x = -Math.atan2(dir.y, flat);
  return side;
}
// 1인칭 시선 방향: 몸 앞쪽(+z)을 보도록 뒤로 돌리고 28° 숙임 (손이 아래 수치 칸에 가리지 않게)
const FP_LOOK = new THREE.Quaternion().setFromEuler(new THREE.Euler(-THREE.MathUtils.degToRad(28), Math.PI, 0, 'YXZ'));
const CHASE_H = 2.4, CHASE_BACK = 4.1; /* 뒤 4.1 m: 높이 2.4 m·세로 시야 60°에서 뒷바퀴 바닥이 화면 맨 아래에 닿는 거리(무무 님 2026-12-04 — 전엔 7.5 m 라 너무 멀었음) */ let fpAvg = null; const FP_SHAKE = 0.5; /* 바이커 시선 흔들림 세기: 1 = 몸 그대로, 0 = 흔들림 없음 */
function updateCamera(dt, menu) {
  const fp = !menu && cfg.view === 'fp'; rider.setFP(fp); rider.avatar?.fpClipUpdate(); if (headlamp) headlamp.userData.bulb.visible = !fp && headlamp.userData.spot.intensity > 0; /* 전구 모양: 낮에는 없음, 바이커 시선에서는 밤에도 안 보임(눈앞에 검은 공이 떠 보였음 — 무무 님 2026-12-03). 불빛은 그대로 */
  if (fp) { // 바이커 시선: 헬멧 카메라 위치에서 달리는 쪽을 보고, 고개를 살짝 숙여 손·핸들이 화면 아래에 보이게
    rider.body.updateWorldMatrix(true, false);
    const e = (rider.avatar ? rider.avatar.eye() : rider.eye).clone(); e.y += Math.sin(rider.crank * 2) * 0.006; // 페달 밟을 때 살짝 흔들림
    const q = new THREE.Quaternion(); rider.body.getWorldQuaternion(q);
    /* 흔들림 절반(무무 님 2026-12-04): 몸이 페달질로 좌우·위아래로 흔들리는 것을 카메라가 그대로 따라가던 것을, 자전거 기준 자리에서 느리게 따라가는 평균(0.5초)과 반반 섞음 */
    const rq = new THREE.Quaternion(); rider.root.getWorldQuaternion(rq); const lp = rider.root.worldToLocal(rider.body.localToWorld(e)), lq = rq.clone().invert().multiply(q), k = 1 - Math.exp(-dt / 0.5);
    if (!fpAvg) fpAvg = { p: lp.clone(), q: lq.clone() }; fpAvg.p.lerp(lp, k); fpAvg.q.slerp(lq, k);
    camera.position.copy(rider.root.localToWorld(fpAvg.p.clone().lerp(lp, FP_SHAKE)));
    camera.quaternion.copy(rq).multiply(fpAvg.q.clone().slerp(lq, FP_SHAKE)).multiply(rider.avatar ? rider.avatar.fpLook() : FP_LOOK);
    if (camera.fov !== 105) { camera.fov = 105; camera.updateProjectionMatrix(); } /* 2026-12-01 무무 님 「시야가 너무 낮고 좁아」 — 84→96°, 숙임 34→23°: 앞이 넓게 보이면서 손·핸들은 아래 숫자 칸 위에 남게 */
    P.cam.copy(camera.position); return;
  }
  fpAvg = null;
  if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  const sc = window.__shotCam; // 시험용: 라이더를 정해진 각도에서 가까이 찍기
  if (sc) { if (sc.cr !== null) { rider.crank = sc.cr; rider.updateLegs(); } const a = THREE.MathUtils.degToRad(sc.ang) + rider.root.rotation.y, rp = rider.root.position;
    const at = new THREE.Vector3(...(sc.at || [0, 0.75, 0])).applyAxisAngle(new THREE.Vector3(0, 1, 0), rider.root.rotation.y).add(rp); // at: 자전거 기준 바라볼 점
    camera.position.set(at.x + Math.sin(a) * sc.dist, rp.y + sc.hgt, at.z + Math.cos(a) * sc.dist); camera.lookAt(at); return; }
  setAvatarView(menu ? (avCam ? 'av' : page === 'home' ? 'menu' : 'course') : null);
  if (menu && avCam) { /* 꾸미기 카메라 (2026-12-09 무무 님: 「펫 커스텀 시 화면이 펫으로 줌인되어 자세히 보면서」, 캐릭터도 인벤토리·아이템샵·캐릭터 만들기에서 같은 형태로)
     지금 고르는 것에 따라 다가갈 곳: 전신 / 머리(헬멧·고글·얼굴) / 몸(상의·장갑) / 다리(하의) / 발(신발) / 자전거 / 펫. 자리를 옮길 때는 부드럽게 미끄러져 감. 끌면(avYaw) 그 둘레를 돎 */
    const f = camFocus(), V = THREE.Vector3, rp = rider.avatar ? rider.avatar.box.getWorldPosition(new V()) : rider.root.position.clone();
    const hy = rider.avatar ? rider.avatar.B.J_Bip_C_Head.getWorldPosition(new V()).y - rp.y + 0.07 : 1.55;
    let look, dist, up, a = rider.root.rotation.y + 1.3 + avYaw;
    if (f === 'pet' && pet) { const g = pet.obj.group, h = petH(); look = g.position.clone().add(new V(0, h * 0.55, 0)); dist = Math.max(0.7, h * 2.6); up = h * 0.5; a = g.rotation.y + 0.75 + avYaw; }
    else if (f === 'bike') { look = rider.root.position.clone().add(new V(0, 0.62, 0)); dist = 2.2; up = 0.5; a = rider.root.rotation.y - Math.PI / 2 - 0.3 + avYaw; /* 캐릭터가 선 쪽 반대편에서 — 앞에서 보면 캐릭터가 자전거를 가림 */ }
    else { const T = { full: [0.98, 2.5, 0.32], head: [hy, 0.75, 0.03], torso: [hy - 0.42, 1.05, 0.1], legs: [0.55, 1.15, 0.15], feet: [0.12, 0.9, 0.25] }[f] || [0.98, 2.5, 0.32];
      look = rp.clone().setY(rp.y + T[0]); dist = T[1]; up = T[2]; if (f === 'head') a -= 0.25; }
    const want = new V(look.x + Math.sin(a) * dist, look.y + up, look.z + Math.cos(a) * dist), k = Math.min(1, dt * 4);
    if (!avCamCur) avCamCur = { p: want.clone(), l: look.clone() }; avCamCur.p.lerp(want, k); avCamCur.l.lerp(look, k);
    camera.position.copy(avCamCur.p); camera.lookAt(avCamCur.l);
    return; // 키와 상관없이 고정 — 키 막대를 움직이면 크기 차이가 그대로 보이게 (2026-11-28)
  }
  avCamCur = null; if (world?.startGate) world.startGate.visible = !(menu && page === 'course'); /* 고르기 화면은 출발점을 9 m 로 돌아 기둥이 화면을 가렸음(2026-12-27) */
  if (menu && page === 'course') { // 코스 고르기: 고른 코스의 출발점 둘레를 천천히 돎
    const t = performance.now() / 1000 * 0.15, r = 9;
    P.cam.set(rider.root.position.x + Math.sin(t) * r, rider.root.position.y + 3.2, rider.root.position.z + Math.cos(t) * r);
    camera.position.copy(P.cam); camera.lookAt(rider.root.position.x, rider.root.position.y + 1, rider.root.position.z);
    return;
  }
  if (menu) {
    const t = performance.now() / 1000, a = Math.sin(t * 0.18) * 0.2 - 0.12; // 광장 앞에서 천천히 좌우로 흔들리며 봄
    const r = THREE.MathUtils.clamp(1.75 / (1.155 * 0.86 * menuFree().fh), 3.2, 9); // 거리: 캐릭터(발끝~바가지 꼭대기 약 1.75 m)가 빈자리 높이의 86%를 채우게 (시야 60° → 거리 1 m에 세로 1.155 m가 보임)
    const c = rider.avatar ? rider.avatar.box.getWorldPosition(P.look) : P.look.copy(rider.root.position);
    P.cam.set(c.x + Math.sin(a) * r, c.y + 0.95 + r * 0.125, c.z + Math.cos(a) * r);
    camera.position.copy(P.cam); camera.lookAt(c.x - 0.3, c.y + 0.95, c.z);
    return;
  }
  const rp = rider.root.position;
  if (P.inTurn) { // 유턴 중: 길 기준점이 반환점에서 뒤집히므로 라이더가 향한 쪽 뒤에서 천천히 따라 돎
    /* 시선 단추(toggleView)는 「바로 따라붙어라」는 뜻으로 P.cam 을 (0,0,0) 으로 비움. 유턴 중에는 그 처리가 빠져 있어 카메라가 지도 원점(수백 m 밖, 땅속)에서 2초에 걸쳐 날아왔음
       → 2026-12-07 무무 님 「반환점 돌 때 시선 전환을 하니 하늘과 땅이 뒤집혀 빙빙」(시험에서 699 m 밖에서 올려다보며 날아오는 것을 확인). 비어 있으면 바로 제자리에 놓음 */
    const h = P.head, want = new THREE.Vector3(rp.x - h.x * CHASE_BACK, rp.y + CHASE_H, rp.z - h.z * CHASE_BACK), k = P.cam.lengthSq() === 0 || P.cam.distanceTo(want) > 40 ? 1 : Math.min(1, dt * 2.2);
    P.cam.lerp(want, k); P.look.lerp(new THREE.Vector3(rp.x + h.x * 14, rp.y + 1.2, rp.z + h.z * 14), k);
    camera.position.copy(P.cam); camera.lookAt(P.look); return;
  }
  const back = world.path.at(ride.d - CHASE_BACK), ahead = world.path.at(ride.d + 14);
  const want = back.clone(); want.y += CHASE_H; /* 뒤에서 보기 높이 = 현장 사진 카메라 높이(차 지붕 위 약 2.4 m) — 2026-12-04 무무 님: 현장 사진와 같은 높이여야 실제 보이는 만큼만 보임. 전엔 3.0 m */
  want.x += rp.x - P.pos.x; want.z += rp.z - P.pos.z;
  const k = P.cam.lengthSq() === 0 || P.cam.distanceTo(want) > 40 ? 1 : Math.min(1, dt * 4); // 순간 이동(출발·코스 바꿈)이거나 시선을 막 바꿨으면 바로 따라붙음 — 보는 곳(P.look)도 함께(전에는 낡은 값에서 천천히 돌아왔음)
  P.cam.lerp(want, k);
  P.look.lerp(new THREE.Vector3(ahead.x + rp.x - P.pos.x, ahead.y + 1.2, ahead.z + rp.z - P.pos.z), P.look.lengthSq() === 0 ? 1 : k);
  camera.position.copy(P.cam); camera.lookAt(P.look);
}

/* ---------------- 화면 표시 ---------------- */
const fmtTime = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
let lastHud = 0;
function hud() {
  const now = performance.now(); if (now - lastHud < 180) return; lastHud = now;
  const kmh = ride.v * 3.6;
  const hd = ride.head || 0; $('vWx').textContent = wxText() + (Math.abs(hd) >= 0.5 ? (hd > 0 ? ' 맞바람' : ' 뒷바람') : '');
  $('vTime').textContent = fmtTime(ride.moving);
  $('vSpeed').textContent = kmh.toFixed(1);
  $('vCad').textContent = Math.round(cadence);
  $('vCal').textContent = Math.round(ride.kj); $('vCalU').textContent = ride.kcalEst ? 'kcal (추정)' : 'kcal';
  $('vHr').textContent = hrLive() ? HR.value : '--';
  { /* 심박 구간 (2026-12-13 무무 님): 심박 칸 색 = 지금 구간, 아래 글씨 = 구간 이름. 심박이 없으면 원래대로 */ const z = hrLive() ? zoneOf(HR.value, cfg) : -1, t = $('vHr').parentElement, Z = ZONES[z - 1];
    if (t.dataset.z !== String(z)) { t.dataset.z = z; t.style.boxShadow = Z ? `inset 0 0 0 3px ${Z.color}` : ''; $('vHr').style.color = Z ? Z.color : ''; $('vHrU').textContent = Z ? `Z${Z.z} ${Z.short}` : z === 0 ? 'bpm · 휴식' : 'bpm'; } }
  const g = $('vGrade'); g.textContent = (grade >= 0 ? '+' : '') + grade.toFixed(1) + '%';
  g.className = grade > 4 ? 'hard' : grade > 1.5 ? 'mid' : grade < -1.5 ? 'down' : '';
  const lapD = ride.d % world.path.length;
  $('vDist').textContent = (ride.d / 1000).toFixed(2);
  const Pw = world.path;
  $('vLap').textContent = Pw.outback
    ? (lapD < Pw.fwd ? `오르막 · ${(lapD / 1000).toFixed(1)} / ${(Pw.fwd / 1000).toFixed(1)} km` : `내리막 · 출발점까지 ${((Pw.length - lapD) / 1000).toFixed(1)} km`)
    : `${ride.laps + 1}바퀴째 · ${(lapD / 1000).toFixed(1)} / ${(Pw.length / 1000).toFixed(1)} km`;
  $('vClimb').textContent = Math.round(ride.climb) + ' m';
  drawProfile($('profile'), course, lapD / world.path.length);
  // 레벨 막대
  const lv = levelOf(prof.xp + rideXp());
  $('hLevel').textContent = 'Lv ' + lv.level; $('hXpBar').style.width = (lv.into / lv.need) * 100 + '%';
  $('hXp').textContent = `+${rideXp()} 경험치`;
}

/** 코스 잠금은 여기 한 곳에서만 정함: 잠겼으면 필요한 레벨, 아니면 0. 시험 모드에서는 레벨과 관계없이 모두 열림(2026-12-24 무무 님) — 시험 주행은 기록·경험치가 없어 레벨 규칙은 그대로. __unlockAll: 자동 시험용 */
const underLv = (c) => { const n = unlockLv(c); return levelOf(prof.xp).level < n ? n : 0; };
const PRE_SITE = /\/bike-pre\//.test(location.pathname); /* 시험판에서만 시험 모드로 모든 코스가 열림(2026-12-24 무무 님 「3」 = 시험판에서만). 실제 사이트는 레벨 규칙 그대로 */
const lockOf = (c) => (window.__unlockAll || (cfg.test && PRE_SITE) ? 0 : underLv(c));
/** 시험 모드 덕분에만 열린 코스면 원래 필요한 레벨 */
const testOpen = (c) => (!window.__unlockAll && cfg.test && PRE_SITE ? underLv(c) : 0);
function levelPop(L) {
  $('lvNum').textContent = L;
  const opened = COURSES.filter((c) => unlockLv(c) === L && c.tab !== '해외').map((c) => c.name); /* 이 레벨에 열리는 코스 */
  $('lvUnlock').innerHTML = (opened.length ? `🗺️ 새 코스가 열렸어요: <b>${opened.join(', ')}</b><br>` : '') + (L === PET_LEVEL ? '🎁 <b>상점</b>에서 동물 친구 한 마리를 선물로 받으세요!' : '번 경험치는 <b>상점</b>에서 쓸 수 있어요');
  const el = $('levelUp'); el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 4200);
}

/* ---------------- 메뉴 ---------------- */
function renderMenu() {
  const lv = levelOf(prof.xp);
  $('mLevel').textContent = lv.level; $('mXpBar').style.width = (lv.into / lv.need) * 100 + '%';
  $('mXp').textContent = `${Math.floor(lv.into)} / ${lv.need} 경험치`;
  $('mNext').textContent = `쓸 수 있는 경험치 ${walletOf(prof.xp, prof.items)}` + (giftOpen(prof.xp, prof.petGift) ? ' · 🎁 「펫」에 선물이 있어요' : ''); $('btnPets').classList.toggle('gift', giftOpen(prof.xp, prof.petGift)); // 상점에서 쓰는 몫 (레벨은 번 경험치 합계라 사도 내려가지 않음)
  const tabs = ['가상', ...REGIONS, '해외'].filter((t) => COURSES.some((c) => c.tab === t)); // 코스가 있는 탭만 보임(숨긴 해외·코스 없는 권역은 안 보임)
  if (!tabs.includes(cfg.tab)) cfg.tab = course.tab;
  $('tabs').innerHTML = tabs.map((t) => `<button class="${t === cfg.tab ? 'sel' : ''}" data-tab="${t}">${{ 가상: '🎮 가상 코스', 해외: '🌍 해외', 수도권: '🏙️ 수도권', 강원: '⛰️ 강원', 충청: '🌾 충청', 전라: '🍃 전라', 경상: '🏯 경상', 제주: '🍊 제주' }[t] || t}</button>`).join('');
  const box = $('courses'); box.innerHTML = '';
  COURSES.forEach((c, i) => {
    if (c.tab !== cfg.tab) return;
    const rev = c.kind === 'loop' && (cfg.dirs || {})[c.id] === 'rev', rk = c.id + (rev ? '@rev' : ''), cd = withDir(c, rev ? 'rev' : 'fwd');
    const st = courseStats(cd), best = prof.best[rk];
    const one = c.kind === 'outback' && c.real, dl = c.oneway ? '실내 · 한 방향' : c.kind === 'loop' ? dirLabels(c)[rev ? 1 : 0][0] : '';
    const need = unlockLv(c), lock = lockOf(c), tst = testOpen(c);
    const el = document.createElement('div'); el.className = 'course' + (i === cfg.course ? ' sel' : '') + (lock ? ' locked' : '');
    /* 2026-12-08 무무 님: 「지역명 눌렀을 때 나오는 하단의 정보들은 중복이 되기에 나올 필요가 없고 목록화」 — 고도 그림·설명은 왼쪽 정보창에만, 여기는 한 줄 목록. 12:38 「목록에 편도거리, 화살표 거리 표시하지 마. 왼쪽의 코스 정보에 표기된 사항들이야」 → 이름 + 잠금/기록만 */
    el.innerHTML = `<span class="cname">${c.flag || ''} ${c.name}</span><span class="cbest">${lock ? `🔒 Lv ${need}` : tst ? `🧪 시험 (Lv ${need})` : best ? fmtTime(best) : prof.done[rk] ? '✓ 완주' : '첫 완주 +30'}</span>`;
    el.title = lock ? `레벨 ${need}에 열려요` : tst ? `시험 모드라 열렸어요 (원래는 레벨 ${need})` : best ? (one ? '내 최고 오르막 ' : '내 최고 ') + fmtTime(best) : prof.done[rk] ? '완주함' : '첫 완주 보너스 +30';
    /* 2026-12-08 무무 님: 「순서를 달리기 누른 후 방향을 묻는 창이 나와야 자연스러울 것」 — 고를 때는 마지막에 고른 방향으로 바로 불러옴 */
    el.onclick = () => { if (cfg.course !== i) { el.classList.add('loading'); const pr = new Promise((res) => setTimeout(async () => { try { await loadCourse(i); ride.d = 0; renderMenu(); toast(wxText(), 3000); } finally { res(); } }, 30)); courseIntro(i, pr); } };
    box.appendChild(el);
  });
  $('btnTest').classList.toggle('on', cfg.test);
  { const lock = lockOf(course); $('btnRide').classList.toggle('locked', !!lock); $('rideLock').textContent = lock ? `🔒 레벨 ${lock}에 열려요` : testOpen(course) ? '🧪 시험 주행 — 기록·경험치는 남지 않아요' : ''; } /* 2026-12-08 무무 님: 달리기 단추 아래에 */
  renderCourseInfo();
}
/** 코스 고르기 화면의 왼쪽 설명 창: 지금 고른 코스의 이름·한 줄 소개·고도 그림·수치·방향·날씨·내 기록 (있는 자료만 보여 줌 — 새 소개 글·난이도 등급은 정해진 기준이 없어 넣지 않음) */
function renderCourseInfo() {
  const c = COURSES[cfg.course]; if (!c) return;
  const rev = c.kind === 'loop' && (cfg.dirs || {})[c.id] === 'rev', rk = c.id + (rev ? '@rev' : ''), cd = withDir(c, rev ? 'rev' : 'fwd'), st = courseStats(cd), best = prof.best[rk];
  const one = c.kind === 'outback' && c.real, shape = c.oneway ? '실내 트랙 (한 방향)' : c.kind === 'loop' ? '순환' : one ? '왕복' : '한 바퀴';
  const rows = [['거리', (one ? '편도 ' + (c.len / 1000).toFixed(1) : (c.length / 1000).toFixed(1)) + ' km'], ['오르막', st.climb + ' m'], ['최대 경사', st.maxGrade.toFixed(0) + '%'], ['길 모양', shape]];
  if (c.kind === 'loop' && !c.oneway) rows.push(['도는 방향', dirLabels(c)[rev ? 1 : 0][0]]);
  rows.push(['지도', c.real ? '실제 지도' : '가상 코스']); if (!c.indoor) rows.push(['날씨', wxText()]);
  if (best) rows.push([one ? '내 최고 오르막' : '내 최고 기록', fmtTime(best)]);
  $('ciBody').innerHTML = `<h2>${c.flag || ''} ${c.name}</h2><div class="cs">${c.sub}${c.note ? '<br>' + c.note : ''}</div><canvas width="560" height="168"></canvas>
    <dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="cb">${lockOf(c) ? `🔒 레벨 ${lockOf(c)}에 열려요` : testOpen(c) ? `🧪 시험 모드라 열렸어요 (원래는 레벨 ${testOpen(c)})` : best || prof.done[rk] ? '' : '첫 완주 보너스 +30'}</div>`;
  drawProfile($('ciBody').querySelector('canvas'), cd);
}

/* ---------------- 안드로이드 앱(Capacitor)으로 실행될 때 ---------------- */
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const NP = NATIVE ? window.Capacitor.Plugins : {};
function setupNative() {
  document.body.classList.add('native');
  $('btnFull').style.display = 'none'; // 앱은 늘 전체화면·가로 고정(네이티브 설정)
  // 구글 로그인: 껍데기 2번부터 네이티브 로그인(FirebaseAuthentication). 껍데기 1번은 안내만 (새 버전 받기 창이 따로 뜸)
  if (!NP.FirebaseAuthentication) { $('btnLogin').onclick = () => toast('구글 로그인은 앱 새 버전에서 돼요. 기록은 이 태블릿에 저장돼요', 4500); $('acctTxt').textContent = '앱 새 버전에서 로그인할 수 있어요 — 기록은 이 기기에 저장돼요'; }
  // 뒤로 버튼: 주행 중이면 일시정지, 창이 열려 있으면 닫기, 홈이면 종료 확인
  appUpdate();
  NP.App?.addListener('backButton', () => {
    if (shop) { closeShop(); return; }
    const open = [...document.querySelectorAll('.modal.show')];
    if (open.length) { open.forEach((m) => m.classList.remove('show')); if (mode === 'ride' && open.some((m) => m.id === 'mPause')) pause(false); return; }
    if (mode === 'ride') { pause(true); return; }
    if (page === 'course') { setPage('home'); return; } // 코스 고르기에서 뒤로 = 홈으로
    $('btnExit').click();
  });
}

/** 앱 자동 업데이트 (2026-11-27 무무 님 결정 ①: 화면·코스는 자동, 앱 껍데기만 가끔 설치)
 *  tongdol.kr/bike/app-update.json 의 web 값이 지금과 다르면 바뀐 파일만 받아 바꿈. shell 값이 더 크면 새 APK 설치 안내 */
async function appUpdate() {
  const UP = NP.CapacitorUpdater; if (!UP) return;
  try { await UP.notifyAppReady(); } catch (e) { /* 무시 */ } // 이 호출이 없으면 새 내용이 고장 난 것으로 보고 이전으로 되돌림
  try {
    const remote = await (await fetch('https://tongdol.kr/bike/app-update.json', { cache: 'no-store' })).json();
    const info = await NP.App.getInfo(), shell = +info.build || 1;
    if (remote.shell > shell) { showShellUpdate(remote.apk); return; }
    if (remote.minShell > shell) return;
    const cur = (await UP.current()).bundle;
    const mine = cur && cur.version !== 'builtin' ? cur.version : (await (await fetch('app-update.json', { cache: 'no-store' })).json()).web;
    if (remote.web === mine) return;
    const b = await UP.download({ url: remote.base, version: remote.web, manifest: remote.files });
    if (mode === 'menu') { toast('새 업데이트를 적용해요', 2000); setTimeout(() => UP.set({ id: b.id }), 1500); }
    else { await UP.next({ id: b.id }); toast('업데이트를 받아 두었어요. 다음에 켤 때 바뀌어요', 4000); }
  } catch (e) { /* 인터넷이 없거나 서버 문제면 지금 내용 그대로 씀 */ }
}
function showShellUpdate(url) {
  $('xInfo').innerHTML = '새 버전 앱이 나왔어요.<br><small>설치 파일을 받은 뒤 열어서 「업데이트」를 눌러 주세요. 기록은 그대로 남아요</small>';
  $('xYes').textContent = '새 버전 받기'; $('xYes').style.display = '';
  $('xYes').onclick = () => { window.open(url, '_system'); $('mExit').classList.remove('show'); };
  $('mExit').querySelector('h2').textContent = '앱 업데이트'; $('mExit').classList.add('show');
}

/** 프로그램 종료 (2026-11-26 무무 님 요청). 웹앱은 브라우저가 창 닫기를 막을 수 있음 → 막히면 안내 */
$('btnExit').onclick = () => { $('mExit').querySelector('h2').textContent = '무무 라이딩을 끝낼까요?'; $('xYes').textContent = '끝내기'; $('xYes').onclick = exitApp; $('xInfo').textContent = '기록과 설정은 저장돼 있어요'; $('xYes').style.display = ''; $('mExit').classList.add('show'); };
$('xNo').onclick = () => $('mExit').classList.remove('show');
const exitApp = async () => {
  saveCfg(); saveProf(); await keepAwake(false);
  if (NATIVE && NP.App) { await NP.App.exitApp(); return; } // 앱은 확실히 닫힘
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* 무시 */ }
  window.close();
  setTimeout(() => { // 아직 열려 있으면 브라우저가 막은 것
    $('xYes').style.display = 'none';
    $('xInfo').innerHTML = '브라우저가 창 닫기를 막았어요.<br>태블릿의 <b>홈(◯) 버튼</b>으로 나가 주세요.<br><small>홈 화면에 앱으로 설치해서 쓰면 이 버튼으로 바로 닫혀요</small>';
  }, 500);
};

/** 순환 코스 방향 선택창 */
/* 코스 소개(위성사진·도화선·설명 → 출발점으로 확대) — 2026-12-08 무무 님. 그림은 intro.js. 고를 때마다, 잠긴 코스도, 설정 「코스 소개 보기」로 끔 */
let introRun = null;
function courseIntro(i, loading) {
  if (cfg.intro === false) return;
  const c0 = COURSES[i], c = withDir(c0, (cfg.dirs || {})[c0.id]), lock = lockOf(c0), st = courseStats(c);
  const base = { root: $('intro'), title: `${c0.flag || ''} ${c0.name}`, sub: `${c0.kind === 'outback' && c0.real ? '편도 ' + (c0.len / 1000).toFixed(1) : (c0.length / 1000).toFixed(1)} km · 오르막 ${st.climb} m · 최대 경사 ${st.maxGrade.toFixed(0)}%${c0.kind === 'loop' ? ' · 순환' : c0.kind === 'outback' ? ' · 왕복' : ''}`, desc: c0.desc || c0.sub, lock: lock ? `🔒 레벨 ${lock}에 열려요` : '' };
  introRun?.stop();
  if (c.real && c.pts) { introRun = playIntro({ ...base, lonlat: c.pts, tile: c.country === 'KR' ? liveUrl : null, ready: loading }); return; }
  loading.then(() => { if (cfg.course !== i || mode !== 'menu' || !world?.path) return; const P = world.path, xy = []; for (let j = 0; j <= P.n; j += Math.max(1, Math.floor(P.n / 600))) xy.push([P.x[j], P.z[j]]); introRun = playIntro({ ...base, xy, ready: true }); }); /* 가상 코스: 위성사진이 없어 다 지은 뒤 길 모양으로 */
}
function openDir(c, i, then) { /* 달리기를 누르면 뜸: 방향을 고르면(바뀌었으면 다시 불러온 뒤) 바로 출발 */
  const L = dirLabels(c), cur = (cfg.dirs || {})[c.id] === 'rev' ? 1 : 0;
  $('dTitle').textContent = `🔁 ${c.name} — 어느 방향으로 돌까요?`;
  $('dSub').textContent = `한 바퀴 ${(c.length / 1000).toFixed(1)} km · 출발점은 같아요`;
  ['dFwd', 'dRev'].forEach((id, k) => {
    const b = $(id); b.innerHTML = `${L[k][0]}<small>${L[k][1]}</small>`; b.classList.toggle('sel', cur === k);
    b.onclick = () => {
      $('mDir').classList.remove('show'); const dir = k ? 'rev' : 'fwd';
      if (cfg.course === i && cur === k) { then(); return; }
      cfg.dirs = cfg.dirs || {}; cfg.dirs[c.id] = dir; saveCfg();
      setTimeout(async () => { await loadCourse(i); ride.d = 0; renderMenu(); then(); }, 30);
    };
  });
  $('dCancel').onclick = () => $('mDir').classList.remove('show');
  $('mDir').classList.add('show');
}

/* ---------------- 캐릭터 만들기 (2026-11-28, 결정 사항: tools/bike/PLAN-profile.md) ----------------
   첫 로그인 때 신체정보 다음에 한 번 뜨고, 「꾸미기」에서 다시 열 수 있음. 고르면 바로 캐릭터에 입혀 보여 주고, 저장해야 cfg.look·cfg.nick 에 남음 */
/* 꾸미기 카메라가 다가갈 곳 (updateCamera): 상점·인벤토리는 고른 아이템의 칸, 펫 화면은 펫, 캐릭터 만들기는 얼굴 줄이면 머리 */
let avCamCur = null;
const SLOT_FOCUS = { helmet: 'head', goggle: 'head', top: 'torso', glove: 'torso', bottom: 'legs', shoe: 'feet', bike: 'bike' };
function camFocus() {
  if (shop) { if ((shop.mode === 'pet' || shop.mode === 'petshop') && pet) return 'pet';
    const id = shop.pick?.startsWith('paint:') ? shop.pick.split(':').slice(1, 3).join(':') : shop.pick, g = id && itemById(id); return SLOT_FOCUS[g?.slot] || (shop.zoom ? 'head' : 'full'); }
  return avZoom ? 'head' : 'full'; }
function petH() { return PET_KINDS.find((k) => k.id === petBase(pet.id))?.tall || 0.35; } /* 품종 키(m) — 상자로 재면 이름표·말풍선까지 들어가 커짐 */
let avZ = 0, avYaw = 0, avDraft = null, avZoom = false, avCam = false, avFirst = false, avViewOn = false;
// 첫 화면에서 캐릭터가 설 빈자리 = 위 단추 줄 아래 ~ 코스 탭 위, 왼쪽 메뉴의 오른쪽. 화면 크기마다 다르므로 실제 배치를 읽어 맞춤 (0.4초마다 다시 읽음)
//  ※ 2026-11-28: 처음엔 「오른쪽 10%·위 20%, 거리 6 m」로 고정 → 1280×800에서는 맞았지만 캐릭터가 작았고 다른 화면에서는 어긋날 수 있었음
let menuBox = null, menuBoxAt = -1e9;
function menuFree() { const now = performance.now(); if (menuBox && now - menuBoxAt < 400) return menuBox; menuBoxAt = now;
  const w = innerWidth, h = innerHeight, R = (id) => $(id).getBoundingClientRect(), top = R('brand').bottom;
  const [bot, left] = page === 'home' ? [R('homeBar').top, R('me').right] : [R('tabs').top, R('cinfo').right]; // 홈: 아래 단추 줄 위·프로필 오른쪽 / 코스: 코스 탭 위·설명 창 오른쪽
  const ok = bot - top > h * 0.12 && w - left > w * 0.2; // 배치를 못 읽으면(메뉴가 숨겨진 때 등) 기본값
  menuBox = ok ? { cx: (left + w) / 2, cy: (top + bot) / 2, fh: (bot - top) / h } : { cx: w * 0.6, cy: h * 0.4, fh: 0.5 }; return menuBox; }
function setAvatarView(k) { // 화면 밀기: 'av' = 캐릭터 만들기(오른쪽 창을 피해 왼쪽으로), 'menu' = 홈·'course' = 코스 고르기(빈자리 한가운데로), null = 달리는 중
  const w = innerWidth, h = innerHeight; let ox = 0, oy = 0;
  if (k === 'av') ox = w * 0.17; else if (k === 'menu' || k === 'course') { const f = menuFree(); ox = w / 2 - f.cx; oy = h / 2 - f.cy; }
  const key = k ? `${k},${w},${h},${Math.round(ox)},${Math.round(oy)}` : null; // 화면 크기가 바뀌어도 다시 맞춤
  if (key === avViewOn) return; avViewOn = key;
  if (k) camera.setViewOffset(w, h, ox, oy, w, h); else camera.clearViewOffset();
}
const hex6 = (c) => '#' + c.toString(16).padStart(6, '0');
/** 고르는 줄 목록. pick = ◀ ▶ 로 넘김, color = 색판, slide = 막대. face: 고르면 얼굴을 가까이 보여 줌 */
const AV_ROWS = [
  ['pick', '성별', 'model', MODELS, false], ['slide', '키', 'height'], ['slide', '체격', 'fat'], ['color', '피부', 'skin', SKINS, true],
  ['pick', '헤어', 'hairStyle', HAIRSTYLES, true], ['color', '머리 색', 'hair', HAIRS, true], ['pick', '눈 모양', 'eyeShape', EYESHAPES, true], ['color', '눈 색', 'eye', EYES, true],
  ['pick', '코', 'nose', NOSES, true], ['pick', '입 모양', 'mouth', MOUTHS, true],
]; // 옷 색은 고르지 않음 — 처음 한 번 무작위(randomClothes)
const avCur = (key) => avDraft[key] || { model: 'm1', hairStyle: { m1: 'hair1', f1: 'hair3' }[avDraft.model], eyeShape: 'base', nose: 'base', mouth: 'base' }[key]; // 고른 적 없으면 기본값
function renderAvatarUI() {
  $('avRows').innerHTML = AV_ROWS.map(([type, label, key, list]) => {
    if (type === 'pick') { const i = Math.max(0, list.findIndex((x) => x.id === avCur(key)));
      return `<div class="mrow"><b>${label}</b><div class="pk" data-key="${key}"><button data-d="-1" aria-label="이전">◀</button><span>${list[i].name}<small>${i + 1}/${list.length}</small></span><button data-d="1" aria-label="다음">▶</button></div></div>`; }
    if (type === 'color') return `<div class="mrow"><b>${label}</b><div class="sw" data-key="${key}">${list.map((it) => `<button data-c="${it.c}" title="${it.name}" class="${avDraft[key] === it.c ? 'sel' : ''}" style="background:${hex6(it.c)}"></button>`).join('')}</div></div>`;
    const x = SHAPES.find((q) => q.k === key);
    return `<div class="mrow"><b>${label}</b><div class="sd"><small>${x.left}</small><input type="range" data-s="${key}" min="${x.lo}" max="${x.hi}" step="0.01" value="${avDraft.shape?.[key] ?? 1}"><small>${x.right}</small></div></div>`;
  }).join('');
}
/* 캐릭터는 처음 만든 대로 고정(2026-12-08 무무 님 「케릭터 설정은 최초 구글 로그인 했을 때 기준으로 고정」) — 만들기 창은 ① 첫 로그인(first) ② 새 캐릭터(new, Lv10·Lv20)에만 열림.
   저장 전에 「나중에 바꿀 수 없어요」 확인. 첫 캐릭터는 건너뛸 수 없음(건너뛰면 기본 모습으로 영원히 고정되므로) */
let avNew = false;
function openAvatar(first) {
  if (!first) return openChars();
  avNew = first === 'new';
  avZoom = false; avYaw = 0; $('avHint').style.display = ''; avFirst = first === true; avDraft = avNew ? { ...DEFAULT_LOOK, ...randomClothes() } : { ...lookOf() }; avDraft.shape = { ...DEFAULT_LOOK.shape, ...(avDraft.shape || {}) }; for (const m of MODELS) avLoad(m.id).catch(() => {}); // 다른 성별 모델도 미리 불러 둠 → 누르면 바로 바뀜 $('avNick').value = cfg.nick || '';
  $('avNick').value = avNew ? '' : cfg.nick || ''; $('avCancel').textContent = '취소'; $('avCancel').style.display = avNew ? '' : 'none'; $('avTitle').textContent = avNew ? `새 캐릭터 만들기 (${(cfg.chars || []).length + 1}번째)` : '내 캐릭터 만들기';
  renderAvatarUI(); avCam = true; $('mAvatar').classList.add('show'); document.body.classList.add('av'); // 메뉴를 숨겨 캐릭터가 가리지 않게 (data-screen 을 바꾸면 달리기 화면이 보임)
}
function closeAvatar(save) {
  if (save && !closeAvatar.ok) { askOk('이대로 만들까요?', '캐릭터 모습과 이름은 나중에 바꿀 수 없어요.', () => { closeAvatar.ok = true; try { closeAvatar(true); } finally { closeAvatar.ok = false; } }); return; }
  const look = save ? JSON.parse(JSON.stringify(avDraft)) : null, nick = $('avNick').value.trim().slice(0, 12); // JSON: 계정 저장소는 빈 값(undefined)을 못 받음
  if (save && avNew) { syncChar(); cfg.chars.push({ look, nick }); cfg.char = cfg.chars.length - 1; cfg.look = look; cfg.nick = nick; }
  else if (save) { cfg.look = look; cfg.nick = nick; cfg.avatarDone = true; cfg.chars = [{ look, nick }]; cfg.char = 0; }
  saveCfg(); avDraft = null; avCam = false; $('mAvatar').classList.remove('show'); document.body.classList.remove('av'); applyAvatar(); applyLook(); showName();
  toast(save ? (avNew ? '새 캐릭터를 만들었어요! 지금 이 캐릭터로 달려요' : '캐릭터를 만들었어요!') : '만들지 않았어요', 3500); avNew = false;
}
/* 확인 창(앱 안 — 브라우저 확인창은 화면을 멈추게 할 수 있음) */
function askOk(title, text, yes) { $('okTitle').textContent = title; $('okText').textContent = text; $('okYes').onclick = () => { $('mOk').classList.remove('show'); yes(); }; $('okNo').onclick = () => $('mOk').classList.remove('show'); $('mOk').classList.add('show'); }
/* 캐릭터 고르기·추가 (2026-12-08 무무 님 「케릭터 추가를 가능하되 레벨 10마다 하나씩 추가 가능」 — 처음 것 + Lv10 + Lv20, 최대 3) */
const CHAR_LV = [1, 10, 20];
function charsInit() { if (!cfg.chars && cfg.avatarDone) { cfg.chars = [JSON.parse(JSON.stringify({ look: lookOf(), nick: cfg.nick || '' }))]; cfg.char = 0; store.set('bike2.cfg', cfg); } } /* 전부터 쓰던 계정: 지금 모습이 첫 캐릭터로 고정 */
function useChar(i) { syncChar(); cfg.char = i; cfg.look = JSON.parse(JSON.stringify(cfg.chars[i].look)); cfg.nick = cfg.chars[i].nick || ''; saveCfg(); applyAvatar(); applyLook(); showName(); }
function openChars() {
  charsInit(); const lv = levelOf(prof.xp).level, ch = cfg.chars || [];
  $('chList').innerHTML = CHAR_LV.map((need, i) => { const c = ch[i];
    if (c) return `<button class="chslot${(cfg.char | 0) === i ? ' cur' : ''}" data-i="${i}"><b>${i + 1}. ${c.nick || '이름 없음'}</b><small>${(cfg.char | 0) === i ? '지금 타는 중' : '누르면 이 캐릭터로 달려요'}</small></button>`;
    if (i === ch.length && lv >= need) return `<button class="chslot add" data-new="1"><b>＋ 새 캐릭터 만들기</b><small>레벨 ${need} 보상</small></button>`;
    return `<div class="chslot lock"><b>🔒 ${i + 1}번째 캐릭터</b><small>레벨 ${need}에 만들 수 있어요</small></div>`; }).join('');
  $('mChars').classList.add('show');
}
$('chList').addEventListener('click', (e) => { const b = e.target.closest('.chslot'); if (!b) return; if (b.dataset.new) { $('mChars').classList.remove('show'); openAvatar('new'); return; } const i = +b.dataset.i; if (isNaN(i)) return; if (i !== (cfg.char | 0)) { useChar(i); toast(`「${cfg.nick || (i + 1) + '번째 캐릭터'}」로 바꿨어요`, 2500); } openChars(); });
$('chClose').onclick = () => $('mChars').classList.remove('show');
$('avRows').addEventListener('click', (e) => {
  const b = e.target.closest('button'), box = b?.parentElement, key = box?.dataset.key; if (!b || !key || !avDraft) return;
  const row = AV_ROWS.find((r) => r[2] === key);
  if (b.dataset.d) { const list = row[3], i = list.findIndex((x) => x.id === avCur(key)); avDraft[key] = list[(i + +b.dataset.d + list.length) % list.length].id; } // ◀ ▶ : 끝에서 처음으로 돌아감
  else if (b.dataset.c) avDraft[key] = +b.dataset.c; else return;
  avZoom = !!row[4]; // 얼굴 쪽을 고르면 얼굴을 가까이, 몸·옷을 고르면 전신
  renderAvatarUI(); applyAvatar(avDraft);
});
$('avRows').addEventListener('input', (e) => { const k = e.target.dataset.s; if (!k || !avDraft) return; avZoom = false; avDraft.shape = { ...avDraft.shape, [k]: +e.target.value }; applyAvatar(avDraft); }); // 막대: 그리기만 다시 함(목록은 그대로)
// 캐릭터 돌려 보기: 창 바깥(캐릭터 쪽)을 끌면 돎
for (const el of [$('mAvatar'), $('mShop')]) { let drag = null; // 상점에서도 같은 방법으로 돌려 봄
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('.sheet')) return; el.__dragged = false; drag = e.clientX; el.setPointerCapture(e.pointerId); $('avHint').style.display = 'none'; });
  el.addEventListener('pointermove', (e) => { if (drag === null) return; if (Math.abs(e.clientX - drag) > 2) el.__dragged = true; avYaw -= (e.clientX - drag) * 0.008; drag = e.clientX; });
  const end = () => { drag = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
$('avSave').onclick = () => closeAvatar(true); $('avCancel').onclick = () => closeAvatar(false);
function showName() { const u = cloud?.user; $('acctName').textContent = u ? (cfg.nick || u.displayName || u.email || '로그인됨') + ' 님' : '로그인 안 됨'; }

/* ---------------- 꾸미기 ---------------- */
/* ---------------- 애완동물 (2026-11-28 무무 님 결정: 한 번에 한 마리가 함께함 — 홈·코스 화면에서는 캐릭터 곁에 앉아 있고, 달릴 때는 뒤에서 보면 라이더 오른쪽 옆·바이커 시선에서는 앞에서 달림) ----------------
   함께하는 동물 = cfg.pet (없으면 ''), 지어 준 이름 = cfg.petNames[종류]. 모양·동작은 pets.js */
let pet = null; // { id, obj }
/* 펫 모습 고르기 (2026-12-08 무무 님): 「삼색 고양이 추가와 함께 팻 컬러 커스텀」 — 무늬(원래 무늬·민무늬·줄무늬·점박이·젖소·삼색·카오스·포인트) + 바탕·무늬·눈 색.
   「데려올 때 한 번, 무료」, 그 뒤로 바꿀 수 없음(염색 불가). 저장 = cfg.petLooks[마리]. 고르기 전(없음)에는 품종 원래 모습. 이 기능 전에 데려온 마리도 아직 안 고른 것으로 보고 한 번 고르게 함(Claude 판단) */
const FUR = [['흰색', 0xf4f1ea], ['크림', 0xeedcb8], ['베이지', 0xd9c09a], ['황토', 0xc9a36a], ['연한 치즈', 0xe8b06a], ['치즈', 0xd9903d], ['진한 치즈', 0xb8652a], ['시나몬', 0xa0603a],
  ['갈색', 0x8a5a33], ['적갈색', 0x7a3b26], ['초콜릿', 0x5a3a26], ['검정', 0x222020], ['진회색', 0x4a4c50], ['회색', 0x7d8590], ['은회색', 0xb5b8bc], ['라일락', 0xa99aa8]];
const SKIN = [['연분홍', 0xeac3b4], ['살구', 0xe3b08f], ['크림', 0xecd8c0], ['베이지', 0xd2b296], ['회분홍', 0xc6a5a1], ['회색', 0x9a8f8d], ['갈색', 0x86675a], ['진회색', 0x5c5452]]; /* 스핑크스 피부색 */
const PET_EYES = [['노랑', 0xe8c23a], ['금색', 0xd9a33a], ['구리', 0xb8652a], ['갈색', 0x6a4022], ['초록', 0x5fa84a], ['연두', 0xa8c84a], ['파랑', 0x4a8ad8], ['하늘', 0x7cc0e8]];
const COATS = [['orig', '원래 무늬'], ['solid', '민무늬'], ['tabby', '줄무늬'], ['spots', '점박이'], ['cow', '젖소 얼룩'], ['calico', '삼색'], ['tortie', '카오스'], ['point', '포인트']];
const COAT_DEF = { orig: [0xd9903d, 0x222020], solid: [0x7d8590, 0x222020], tabby: [0xb8a07a, 0x4a3a2a], spots: [0xc9a36a, 0x3a2a1e], cow: [0xf4f1ea, 0x222020], calico: [0xd9903d, 0x222020], tortie: [0x8a5a33, 0x222020], point: [0xeedcb8, 0x5a3a26] };
/* 펫 목록의 작은 그림 = 고른 모습 그대로 (2026-12-14: 전에는 모습을 골라도 품종 기본 그림 pets/t/<품종>.webp 가 그대로였음).
   고른 모습(cfg.petLooks[마리])이 있는 마리만 그 자리에서 한 장 그려 씀 — 품종 그림과 같은 구도·바탕(156×132, 왼쪽을 보는 3/4 옆모습, 연회색).
   화면 그림판(gl)을 건드리지 않게 작은 그림판을 따로 써서 그리고(12-13 규칙: 화면 그림판에 딴 장면을 그리지 않기), 다 그리면 그림판을 버림. 그리는 동안은 품종 그림 */
const thumbCache = {}, thumbQ = []; let thumbBusy = false;
function petThumb(id) {
  const c = (cfg.petLooks || {})[id]; if (!c) return null; const key = petBase(id) + '|' + JSON.stringify(c);
  if (thumbCache[key]) return thumbCache[key]; if (thumbCache[key] !== false && !thumbQ.some((q) => q.key === key)) { thumbQ.push({ id, c, key }); runThumbs(); } return null;
}
async function runThumbs() {
  if (thumbBusy) return; thumbBusy = true; let r = null;
  try { while (thumbQ.length) { const q = thumbQ[0];
    try { r ||= makeThumbRenderer(); thumbCache[q.key] = await drawPetThumb(r, q.id, q.c); } catch (e) { console.warn('[thumb]', e); thumbCache[q.key] = false; } /* 실패하면 품종 그림을 계속 씀(다시 시도하지 않음) */
    thumbQ.shift(); } }
  finally { if (r) { r.renderer.dispose(); r.renderer.forceContextLoss(); } thumbBusy = false; }
  if (shop) renderShop();
}
function makeThumbRenderer() {
  const cv = document.createElement('canvas'); cv.width = 312; cv.height = 264;
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.0; renderer.setClearColor(0xdfe6e8, 1);
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x9a968c, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-1.2, 2.2, 1.6); sc.add(sun);
  const cam = new THREE.PerspectiveCamera(24, 312 / 264, 0.01, 20); return { renderer, sc, cam, cv };
}
async function drawPetThumb(r, id, coat) {
  const obj = makePet(id, coat), g = obj.group; r.sc.add(g);
  try {
    const has = () => { let m = false; g.traverse((o) => { if (o.isSkinnedMesh || o.isMesh) m ||= !o.isSprite; }); return m; };
    for (let t = 0; !has(); t += 100) { if (t > 20000) throw new Error('모델을 못 불러옴 ' + id); await new Promise((res) => setTimeout(res, 100)); }
    await new Promise((res) => setTimeout(res, 50)); obj.update(0.02, 0); obj.update(0.6, 0); obj.quiet(true); /* 서 있는 동작의 한 장면 */
    g.rotation.y = -Math.PI / 2 + 0.5; g.updateMatrixWorld(true); /* 모델 앞(+z)이 화면 왼쪽을 향하고 살짝 이쪽으로 — 품종 그림 구도 */
    const box = new THREE.Box3(); g.traverse((o) => { if ((o.isSkinnedMesh || o.isMesh) && !o.isSprite) box.expandByObject(o, true); });
    const ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), rad = Math.max(sz.x, sz.z, sz.y * 1.25) * 0.5, d = rad / Math.tan(THREE.MathUtils.degToRad(r.cam.fov / 2));
    r.cam.position.set(ctr.x, ctr.y + d * 0.28, ctr.z + d); r.cam.lookAt(ctr.x, ctr.y - sz.y * 0.04, ctr.z); r.cam.updateProjectionMatrix();
    r.renderer.render(r.sc, r.cam);
    const out = document.createElement('canvas'); out.width = 156; out.height = 132; out.getContext('2d').drawImage(r.cv, 0, 0, 156, 132);
    const url = out.toDataURL('image/webp', 0.9); return url.startsWith('data:image/webp') ? url : out.toDataURL('image/png');
  } finally { r.sc.remove(g); obj.dispose(); }
}
const coatOf = (id) => (shop?.coatTry && shop.coatTry.id === id ? shop.coatTry.look : (cfg.petLooks || {})[id]) || null;
const coatChosen = (id) => !!(cfg.petLooks || {})[id];
function applyPet(id = shop?.pet ?? cfg.pet ?? '') {
  if (id && !PET_KINDS.some((k) => k.id === petBase(id))) id = ''; // 없어진 동물(옛 네모난 것)을 데리고 있던 경우
  if (pet && pet.id !== id) { scene.remove(pet.obj.group); pet.obj.dispose(); pet = null; }
  if (id && !pet) { const obj = makePet(id, coatOf(id)); scene.add(obj.group); pet = { id, obj, coat: JSON.stringify(coatOf(id)) }; }
  else if (pet) { const c = JSON.stringify(coatOf(id)); if (c !== pet.coat) { pet.coat = c; pet.obj.setCoat(coatOf(id)); } }
  pet?.obj.setName((cfg.petNames || {})[id] || '');
}
function placePet(dt) {
  if (!pet) return; pet.obj.setView(Math.tan(camera.fov * Math.PI / 360) / 0.5774); const g = pet.obj.group, riding = mode === 'ride', rp = rider.root.position, yaw = rider.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  g.visible = !(riding && course.indoor); // 실내 트랙(벨로드롬)은 바닥이 기울어 옆에서 뛰면 떠 보여 쉬게 둠 (Claude 판단)
  // 자전거 기준 자리(앞 = +z, 오른쪽 = -x): 서 있을 때는 캐릭터 옆, 달릴 때는 오른쪽 옆에서 살짝 앞서거니 뒤서거니
  // 달릴 때 자리 (2026-11-28 무무 님): 「뒤에서 보기」는 라이더 오른쪽 옆(16:33), 「바이커 시선」은 사람 앞(16:27 — 옆에 있으면 아예 안 보였음)
  const fp = riding && cfg.view === 'fp', sway = Math.sin(performance.now() / 1000 * 0.45);
  const tx = !riding ? 0.78 : fp ? -0.55 : -0.9, tz = !riding ? -0.62 : fp ? 2.6 + sway * 0.3 : 0.3 + sway * 0.22; // 가야 할 자리. 자전거 기준: 앞 = +z, 오른쪽 = -x
  /* 시선을 바꾸면 자리를 뚝 옮기지 않고 달려서 감 (2026-12-07 무무 님: 「띵 하고 위치가 변경되는게 아니라 앞으로 달려 나가서고… 바이커 옆으로 자연스럽게 이동」).
     앞뒤로는 초당 1.8 m, 옆으로는 초당 0.6 m 까지만 — 뒤에서 보기 ↔ 바이커 시선(2.3 m 차이)이 1.3초쯤. 가는 동안은 실제로 움직인 빠르기대로 뛰므로 그만큼 더 빨리(또는 느리게) 뜀. 대기실 ↔ 주행은 그대로 바로 놓음 */
  if (pet.riding !== riding || pet.lz === undefined || !dt) { pet.lx = tx; pet.lz = tz; pet.riding = riding; }
  const step = (cur, to, max) => cur + THREE.MathUtils.clamp((to - cur) * Math.min(1, dt * 4), -max * dt, max * dt);
  pet.lx = step(pet.lx, tx, 0.6); pet.lz = step(pet.lz, tz, 1.8); const lx = pet.lx, lz = pet.lz;
  /* 자리·높이·방향은 「동물 자신이 달리는 길」에서 구함: 자전거가 그리는 길(유턴 중이면 유턴 곡선)을 따라 lz 만큼 앞선 점에서, 그 점의 진행 방향 오른쪽으로 -lx 만큼.
     - 2026-12-07 무무 님 「발바닥과 지면이 맞지 않아 도로 속으로 잠수」: 전에는 자전거 자리의 높이를 그대로 써서 12% 비탈에서 6~38 cm 어긋났고 몸도 수평이었음
     - 2026-12-07 무무 님 「반환점을 돌 때 고양이가 자체적으로 코너를 도는게 아니라 바이커를 기준축으로 돌아서 부자연스러워」: 전에는 자전거에 막대로 묶인 것처럼 자전거 방향을 따라 통째로 돌았음
     몸 방향도 자기 길의 방향(앞뒤 0.35 m 차이)이고, 뛰는 동작의 빠르기는 실제로 움직인 거리 ÷ 시간(유턴 바깥쪽을 돌면 자전거보다 빨리 뜀) */
  if (riding) { const here = trackAt(ride.d + lz, lx, _pa), fore = trackAt(ride.d + lz + 0.35, lx, _pb), back = trackAt(ride.d + lz - 0.35, lx, _pc);
    const dx = fore.x - back.x, dz = fore.z - back.z, fl = Math.hypot(dx, dz) || 1;
    /* 반환점에서는 동물이 찻길 끝을 지나 인도·갈림길 위로 나감 → 발밑의 실제 바닥(인도 윗면 등)을 재서 그 위에 섬.
       (2026-12-07 무무 님: 「인도 턱에서 턱 위를 달리는게 아니라 뚫고 들어가는 문제」 — 높이를 찻길 높이로만 잡았기 때문.) 턱을 오르내릴 때는 뚝 끊기지 않게 0.1초쯤에 걸쳐 올라섬 */
    let py = (fore.y + back.y) / 2 + 0.12; if (turnShape(ride.d + lz)) { const wy = walkY(here.x, here.z, py); pet.up = THREE.MathUtils.lerp(pet.up || 0, wy - py, Math.min(1, dt * 12)); } else pet.up = THREE.MathUtils.lerp(pet.up || 0, 0, Math.min(1, dt * 12));
    g.position.set(here.x, py + (pet.up || 0), here.z); g.rotation.set(-Math.atan2(fore.y - back.y, fl), Math.atan2(dx, dz), 0, 'YXZ');
    const moved = pet.last && dt ? Math.hypot(here.x - pet.last.x, here.z - pet.last.z) / dt : ride.v; (pet.last ||= new THREE.Vector3()).copy(here);
    pet.spd = moved > 30 ? ride.v : THREE.MathUtils.lerp(pet.spd ?? ride.v, Math.min(moved, ride.v * 1.6 + 2), Math.min(1, dt * 8)); /* 자전거보다 1.6배+2 m/s 넘게 빠를 수는 없음(장면이 끊길 때 튀는 값 막음) */ // 순간 이동(코스 바꿈)은 버리고, 프레임 떨림은 고르게
    pet.obj.update(dt, ride.paused ? 0 : pet.spd); return; }
  pet.last = null; pet.spd = undefined;
  g.position.set(rp.x + lx * c + lz * s, rp.y, rp.z - lx * s + lz * c); g.rotation.set(0, yaw + Math.PI / 2 - 0.25, 0, 'YXZ');
  pet.obj.update(dt, 0);
}
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3(), _pd = new THREE.Vector3(), _pe = new THREE.Vector3();
/** (x, z) 자리에서 밟고 설 수 있는 가장 높은 바닥 — 찻길 높이 y 보다 낮으면 y. 인도 윗면(street.js userData.walk)·갈림길 인도/길(sideroads.js)만 봄. 위 1 m 에서 아래로 1.6 m 를 쏘아 맞는 곳 */
const _ray = new THREE.Raycaster(), _ro = new THREE.Vector3(), _dn = new THREE.Vector3(0, -1, 0); let walkOf = null, walkList = [];
function walkY(x, z, y) {
  if (walkOf !== world) { walkOf = world; walkList = []; scene.traverse((o) => { if (o.isMesh && (o.userData.walk || o.name === 'sideWalks' || o.name === 'sideRoads' || o.name === 'sidePaths')) walkList.push(o); }); }
  _ray.set(_ro.set(x, y + 1, z), _dn); _ray.far = 1.6; let best = y; for (const h of _ray.intersectObjects(walkList, false)) if (h.point.y > best) best = h.point.y; return best;
}
/** 자전거가 지나는 길 위의 점(진행 거리 d) — 유턴 중이면 유턴 곡선, 아니면 차선 가운데 */
function riderTrack(d, out) {
  if (turnPoint(d, out)) return out;
  const path = world.path; path.at(d, out); path.at(d + 3, _pe); const dx = _pe.x - out.x, dz = _pe.z - out.z, l = Math.hypot(dx, dz) || 1, lane = laneAt(d) * laneSign(roadRules(course));
  out.x += (-dz / l) * lane; out.z += (dx / l) * lane; return out;
}
/** 그 길에서 옆으로 lx(자전거 기준: 오른쪽이 -x) 비켜난 점 */
function trackAt(d, lx, out) {
  riderTrack(d, out); riderTrack(d + 0.3, _pd); const dx = _pd.x - out.x, dz = _pd.z - out.z, l = Math.hypot(dx, dz) || 1;
  out.x += (-dz / l) * -lx; out.z += (dx / l) * -lx; return out;
}
/* 동물이 울음으로 알림 (2026-12-07 무무 님: 「매 km마다, 운동시간 10분마다 팻이 울음소리를 내며 알림」, 「고양이는 '야옹'하고, 개는 '멍멍'」, 말풍선은 객관식으로 정함, 「뒤를 돌아보는 모션」).
   소리: 픽사베이(무무 님 지정, Pixabay Content License — 무료·상업 이용·출처 표시 의무 없음, 소리 파일만 따로 나눠 주는 것은 금지). 원본은 PC Documents\mumuride\petsnd, 앱에는 다듬은 것(bike/snd).
   고양이 meow·meow2(번갈아), 큰 개 bark, 작은 개(키 0.4 m 아래: 코기·잭 러셀) bark_s. 설정의 켜기/끄기는 없앰 — 늘 켜짐(2026-12-07 무무 님) */
const SND = {};
function petAlert(text) {
  if (!pet || !pet.obj.group.visible) return; pet.obj.say(text); pet.obj.lookBack();
  const K = PET_KINDS.find((k) => k.id === petBase(pet.id)), f = K.type === 'cat' ? ((petAlert.n = (petAlert.n || 0) + 1) % 2 ? 'meow' : 'meow2') : K.tall < 0.4 ? 'bark_s' : 'bark';
  try { const a = (SND[f] ||= new Audio(`snd/${f}.mp3`)); a.currentTime = 0; a.volume = Math.min(1, (cfg.vol ?? 0.8) * 1.12); a.play()?.catch(() => {}); (window.__petSnd ||= []).push(f); } catch (e) { /* 소리가 안 나도 달리기는 계속 */ }
}
/* ---------------- 상점·인벤토리·펫 (2026-12-08 무무 님: 「인벤토리, 상점, 펫관리는 분리」, 「상점을 팻샵과 아이템샵으로 분리」) ----------------
   한 창(mShop)을 네 가지로 씀: item(아이템샵 — 파는 아이템만, 사면 색이 무작위로 정해지고 바로 입음) · petshop(펫샵 — 동물 데려오기) · inv(인벤토리 — 가진 아이템을 칸마다 입고, 입은 것의 색을 색표에서 골라 50 에 바꿈) · pet(내 동물·이름·Lv3 선물)
   값·가진 것은 shop.js(GEAR). 입은 것은 cfg.look.gear / colors(캐릭터마다), 자전거 소재는 cfg.bike */
let shop = null; // 열려 있는 동안: { mode, tryGear: 입어 보는 칸 값, tryBike, tryColor: { id: 색 }, pet, pick: 고른 것(아이템 id · 동물 key · 'paint:<id>:<색>') }
const SHOP_TITLE = { item: '🧢 아이템샵', petshop: '🐈 펫샵', inv: '🎒 인벤토리', pet: '🐾 펫' };
const hexc = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
function petList() { /* 동물: 「내 동물」(가진 마리)과 품종 칸(사는 곳 — key 가 buy:<품종>) */
  const mine = petsOwned(prof.items).map((v) => { const it = itemById('pet:' + v); return { ...it, id: 'pet:' + v, value: v, mine: true, own: true, breed: it.name, name: (cfg.petNames || {})[v] || it.name }; });
  return [ITEMS.find((i) => i.id === 'pet:none'), ...mine, ...ITEMS.filter((i) => i.kind === 'pet' && i.value).map((it) => ({ ...it, key: 'buy:' + it.value, shopBuy: true }))];
}
const curLook = () => ({ ...DEFAULT_LOOK, ...(cfg.look || {}) });
function preview() { const L = curLook(), g = { ...(shop?.tryGear || {}) }; applyAvatar(dressed(L, g, shop?.tryColor || {})); applyLook(); avZoom = !!(shop?.zoom); }
function wearGear(slot, value) { const L = curLook(); if (slot === 'bike') cfg.bike = value; else L.gear = { ...gearOf(L), [slot]: value };
  const id = slot + ':' + value, g = GEAR.find((x) => x.id === id); if (g && !g.noColor && g.fixColor === undefined && (L.colors || {})[id] === undefined && !['top:tee', 'bottom:shorts', 'helmet:road'].includes(id) && g.defColor === undefined) L.colors = { ...(L.colors || {}), [id]: randomColor() }; /* 처음 입는 아이템의 색은 무작위 */
  cfg.look = JSON.parse(JSON.stringify(L)); saveCfg(); }
const worn = (g) => (g.slot === 'bike' ? bikeMat() === g.value && !shop?.tryBike : gearOf(curLook())[g.slot] === g.value);
function renderShop() {
  const w = walletOf(prof.xp, prof.items), lv = levelOf(prof.xp).level, gift = giftOpen(prof.xp, prof.petGift), M = shop.mode, L = curLook();
  $('shWallet').textContent = `쓸 수 있는 경험치 ${w}`;
  const btn = (key, icon, bg, name, tag, cls = '') => `<button class="sitem${cls}${shop.pick === key ? ' try' : ''}" data-id="${key}">${/^(pets\/|data:)/.test(icon) ? `<i class="th" style="background-image:url(${icon})"></i>` : `<i style="background:${bg}">${icon}</i>`}<span>${name}</span><small>${tag}</small></button>`;
  const petSec = (title, note, filter) => `<h3>${title}${note ? `<small>${note}</small>` : ''}</h3><div class="sgrid pets">` + petList().filter(filter).map((it) => { const own = !it.shopBuy, w2 = own && (cfg.pet || '') === it.value, have = it.shopBuy ? petsOwned(prof.items).filter((v) => petBase(v) === it.value).length : 0, petLock = it.shopBuy && it.level && lv < it.level;
    const tag = w2 ? (it.value ? '함께하는 중' : '지금') : own ? (it.mine ? it.breed : '') : petLock ? `🔒 Lv ${it.level}` : M === 'pet' && gift ? '🎁 선물' : `<b class="pr">${it.price}</b>${have ? ` · ${have}마리` : ''}`;
    return btn(it.key || it.id, (own && it.value && petThumb(it.value)) || it.thumb || '🐾', '#2a3340', it.name, tag, w2 ? ' worn' : ''); }).join('') + '</div>';
  let html = '';
  if (M === 'item' || M === 'inv') for (const [slot, title] of SLOTS) {
    const list = GEAR.filter((g) => g.slot === slot && (M === 'inv' ? owns(prof.items, g.id) : g.price > 0)); if (!list.length) continue;
    html += `<h3>${title}${M === 'item' ? '<small> 색은 사면 무작위로 정해져요</small>' : ''}</h3><div class="sgrid">` + list.map((g) => { const own = owns(prof.items, g.id), on = M === 'inv' && worn(g);
      const bg = g.noColor ? '#2a3340' : M === 'item' && !own ? '#3a4250' : hexc(colorOf(L, g.id)), tag = M === 'inv' ? (on ? '입는 중' : '') : own ? '가짐' : `<b class="pr">${g.price}</b>`;
      return btn(g.id, g.emoji, bg, g.name, tag, on ? ' worn' : ''); }).join('') + '</div>';
    if (M === 'inv') { const g = list.find(worn); if (g && !g.noColor && g.fixColor === undefined) { const cur = colorOf(L, g.id); /* 입은 것의 색 바꾸기: 색표에서 골라 50 */
      html += `<div class="pal" data-gid="${g.id}">🎨 <b>${g.name}</b> 색 바꾸기 <small>(한 번에 ${PAINT})</small><div>` + PALETTE.map((p) => `<button class="sw${p.c === cur ? ' cur' : ''}${shop.pick === `paint:${g.id}:${p.c}` ? ' try' : ''}" data-paint="${p.c}" title="${p.n}" style="background:${hexc(p.c)}"></button>`).join('') + '</div></div>'; } }
  }
  else if (M === 'petshop') html = petSec('🐱 고양이 데려오기', gift ? ' 🎁 레벨 3 선물은 「펫」에서 받아요' : ' 같은 품종도 여러 마리 데려올 수 있어요', (i) => i.shopBuy && i.type === 'cat') + petSec('🐶 강아지 데려오기', '', (i) => i.shopBuy && i.type === 'dog');
  else html = petSec('🐾 내 동물', ' 누르면 그 친구가 함께 달려요. 한 번에 한 마리', (i) => !i.shopBuy) + (gift ? petSec('🎁 첫 친구 — 고양이', ' 레벨 3 선물: 고양이나 강아지 한 마리를 골라 받으세요', (i) => i.shopBuy && i.type === 'cat') + petSec('🎁 첫 친구 — 강아지', '', (i) => i.shopBuy && i.type === 'dog') : `<p class="lead" style="font-size:13px">${lv < PET_LEVEL ? `레벨 ${PET_LEVEL}이 되면 여기서 고양이나 강아지 한 마리를 선물로 받아요.` : '새 친구는 「펫샵」에서 데려올 수 있어요.'}</p>`);
  { const pid = cfg.pet || ''; if (M === 'pet' && pid && !coatChosen(pid) && !shop.pick) { /* 모습 고르기 칸 — 「내 동물」 바로 아래(선물 목록보다 위)에 넣음 */
    const t = shop.coatTry?.id === pid ? shop.coatTry.look : null, cur = t || { type: 'orig', base: COAT_DEF.orig[0], pat: COAT_DEF.orig[1], eye: null }, two = !['orig', 'solid'].includes(cur.type);
    const row = (lab, attr, list, val) => `<div class="crow"><b>${lab}</b><div>` + list.map(([n, c]) => `<button class="cs${val === c ? ' cur' : ''}" data-${attr}="${c}" title="${n}" style="background:${hexc(c)}"></button>`).join('') + '</div></div>';
    let box = `<div class="cbox"><h3>🎨 「${(cfg.petNames || {})[pid] || itemById('pet:' + pid)?.name || ''}」 모습 고르기<small> 데려올 때 한 번만 · 무료 · 정하면 바꿀 수 없어요</small></h3>`
      + `<div class="crow"><b>무늬</b><div>` + COATS.map(([k, n]) => `<button class="ct${cur.type === k ? ' cur' : ''}" data-ct="${k}">${n}</button>`).join('') + '</div></div>'
      + (cur.type === 'orig' ? '' : row(cur.type === 'calico' ? '바탕(주황 칸)' : '바탕 색', 'cb', FUR, cur.base)) + (two ? row(cur.type === 'calico' ? '얼룩(검은 칸)' : '무늬 색', 'cp', FUR, cur.pat) : '')
      + `<div class="crow"><b>눈 색</b><div><button class="ct${cur.eye == null ? ' cur' : ''}" data-ce="-1">원래 눈</button>` + PET_EYES.map(([n, c]) => `<button class="cs${cur.eye === c ? ' cur' : ''}" data-ce="${c}" title="${n}" style="background:${hexc(c)}"></button>`).join('') + '</div></div>'
      + (cur.type === 'orig' ? '' : (two ? `<div class="crow"><b>배치</b><div><button class="ct" data-cseed="1">🔀 다른 배치</button></div></div>`
        + `<div class="crow"><b>무늬 크기</b><div class="crng"><span>작게</span><input type="range" min="0" max="100" value="${cur.size ?? 50}" data-csize="1"><span>크게</span></div></div>` : '')
        + `<div class="crow"><b>흰 부분</b><div class="crng"><span>없음</span><input type="range" min="0" max="100" value="${cur.white ?? (['cow', 'calico'].includes(cur.type) ? 50 : 0)}" data-cwhite="1"><span>많이</span></div></div>`
        + (two ? `<div class="crow"><b>무늬 넣을 곳</b><div>` + [['face', '얼굴'], ['back', '등'], ['side', '옆구리·배'], ['legs', '다리'], ['tail', '꼬리']].map(([k, n]) => `<button class="ct${(cur.regions || {})[k] === false ? '' : ' cur'}" data-creg="${k}">${n}</button>`).join('') + '</div></div>' : ''))
      + `<button class="primary cok" data-cok="1">이 모습으로 정하기</button></div>`;
    if (petBase(pid) === 'cat-Sphynx') /* 스핑크스(2026-12-09 무무 님): 털이 없어 피부색 하나 + 눈 색만 — 무늬·흰 부분·배치는 없음 */
      box = `<div class="cbox"><h3>🎨 「${(cfg.petNames || {})[pid] || itemById('pet:' + pid)?.name || ''}」 모습 고르기<small> 데려올 때 한 번만 · 무료 · 정하면 바꿀 수 없어요</small></h3>`
        + `<div class="crow"><b>피부색</b><div><button class="ct${cur.type === 'orig' ? ' cur' : ''}" data-cskin="-1">원래 피부</button>` + SKIN.map(([n, c]) => `<button class="cs${cur.type !== 'orig' && cur.base === c ? ' cur' : ''}" data-cskin="${c}" title="${n}" style="background:${hexc(c)}"></button>`).join('') + '</div></div>'
        + `<div class="crow"><b>눈 색</b><div><button class="ct${cur.eye == null ? ' cur' : ''}" data-ce="-1">원래 눈</button>` + PET_EYES.map(([n, c]) => `<button class="cs${cur.eye === c ? ' cur' : ''}" data-ce="${c}" title="${n}" style="background:${hexc(c)}"></button>`).join('') + '</div></div>'
        + `<button class="primary cok" data-cok="1">이 모습으로 정하기</button></div>`;
    const cut = html.indexOf('<h3>🎁 첫 친구'); html = cut > 0 ? html.slice(0, cut) + box + html.slice(cut) : html + box; } }
  $('shBody').innerHTML = html;
  /* 아래 안내·단추 */
  let info = { item: '눌러서 입어 본 뒤 살 수 있어요. 산 것은 바로 입고, 색은 무작위로 정해져요. 「인벤토리」에서 색을 바꿀 수 있어요.', petshop: '눌러서 만나 본 뒤 데려올 수 있어요.', inv: '누르면 바로 갈아입어요. 입은 아이템은 아래 색표에서 색을 바꿀 수 있어요.', pet: '누르면 그 친구가 함께 달려요.' }[M], label = '', ok = false;
  const p = shop.pick;
  if (p && p.startsWith('paint:')) { const [, gid, c] = p.match(/^paint:(.+):(\d+)$/), g = GEAR.find((x) => x.id === gid), nm = PALETTE.find((x) => x.c === +c)?.n; ok = w >= PAINT; info = `「${g.name}」을 「${nm}」으로 바꿔 보는 중 — ` + (ok ? `<b>${PAINT} 경험치</b>로 바꿀 수 있어요` : `경험치가 ${PAINT - w} 모자라요`); label = `${PAINT} 경험치로 색 바꾸기`; }
  else if (p && GEAR.some((g) => g.id === p)) { const g = GEAR.find((x) => x.id === p), r = buy(prof.xp, prof.items, p); ok = r.ok; info = `「${g.name}」을 입어 보는 중 — ` + (g.slot === 'bike' ? perfText(g.value) + ' · ' : '') + (r.ok ? `<b>${g.price} 경험치</b>로 살 수 있어요 (사고 나면 ${w - g.price} 남음, 색은 무작위)` : r.why); label = `${g.price} 경험치로 사기`; }
  else if (p) { const it = petList().find((i) => (i.key || i.id) === p), asGift = M === 'pet' && gift, r = asGift ? claimGift(prof.xp, prof.items, prof.petGift, it.id) : buy(prof.xp, prof.items, it.id); ok = r.ok;
    info = asGift ? `「${it.name}」을 만나 보는 중 — <b>레벨 3 선물</b>로 받을 수 있어요 (선물은 한 마리만)` : r.ok ? `「${it.name}」을 만나 보는 중 — <b>${it.price} 경험치</b>로 데려올 수 있어요 (그러면 ${w - it.price} 남음)` : `「${it.name}」을 만나 보는 중 — ${r.why}`; label = asGift ? '🎁 선물로 받기' : `${it.price} 경험치로 데려오기`; }
  $('shInfo').innerHTML = info; $('shBuy').style.display = p ? '' : 'none'; $('shBuy').disabled = !ok; $('shBuy').textContent = label || '사기';
  const pid = cfg.pet || ''; $('shNameRow').style.display = pid && !p && M === 'pet' ? '' : 'none';
  if (pid && $('shPetName').dataset.pet !== pid) { $('shPetName').dataset.pet = pid; $('shPetName').value = (cfg.petNames || {})[pid] || ''; }
}
function openShop(mode = 'item') {
  if (typeof mode !== 'string' || mode === 'shop') mode = 'item';
  shop = { mode, tryGear: {}, tryColor: {}, tryBike: null, pet: cfg.pet || '', pick: null }; $('shTitle').textContent = SHOP_TITLE[mode]; $('mShop').dataset.mode = mode; $('shPetName').dataset.pet = '';
  avZoom = false; avYaw = 0; avCam = true; document.body.classList.add('av'); $('mShop').classList.add('show'); renderShop();
}
function closeShop() { shop = null; avCam = false; avZoom = false; document.body.classList.remove('av'); $('mShop').classList.remove('show'); applyAvatar(); applyLook(); applyPet(); renderMenu(); }
const resetTry = () => { shop.tryGear = {}; shop.tryColor = {}; shop.tryBike = null; shop.pet = cfg.pet || ''; };
$('shBody').addEventListener('input', (e) => { /* 펫 무늬 크기·흰 부분 막대: 끄는 동안 칸을 다시 그리지 않고(막대가 끊김) 펫에만 바로 입힘 */
  const t = e.target, pid = cfg.pet || ''; if (!shop || !pid || !(t.dataset.csize || t.dataset.cwhite)) return;
  const cur = shop.coatTry?.id === pid ? { ...shop.coatTry.look } : { type: 'orig', base: COAT_DEF.orig[0], pat: COAT_DEF.orig[1], eye: null };
  if (t.dataset.csize) cur.size = +t.value; else cur.white = +t.value; shop.coatTry = { id: pid, look: cur }; applyPet(); });
$('shBody').addEventListener('click', (e) => {
  if (!shop) return;
  { const pid = cfg.pet || '', t = e.target.closest('[data-ct],[data-cb],[data-cp],[data-ce],[data-cok],[data-cseed],[data-creg],[data-cskin]'); if (t && pid) {
    const cur = shop.coatTry?.id === pid ? { ...shop.coatTry.look } : { type: 'orig', base: COAT_DEF.orig[0], pat: COAT_DEF.orig[1], eye: null };
    if (t.dataset.ct) { cur.type = t.dataset.ct; [cur.base, cur.pat] = COAT_DEF[cur.type]; delete cur.white; }
    if (t.dataset.cskin) { if (+t.dataset.cskin < 0) cur.type = 'orig'; else { cur.type = 'solid'; cur.base = +t.dataset.cskin; cur.white = 0; } }
    if (t.dataset.cseed) cur.seed = Math.round(Math.random() * 9000) / 100 + 1; /* 다른 배치: 같은 무늬를 새로 섞음 */
    if (t.dataset.creg) cur.regions = { ...(cur.regions || {}), [t.dataset.creg]: (cur.regions || {})[t.dataset.creg] === false };
    if (t.dataset.cb) cur.base = +t.dataset.cb; if (t.dataset.cp) cur.pat = +t.dataset.cp; if (t.dataset.ce) cur.eye = +t.dataset.ce < 0 ? null : +t.dataset.ce;
    if (t.dataset.cok) { const nm = (cfg.petNames || {})[pid] || itemById('pet:' + pid)?.name; askOk('이 모습으로 정할까요?', `「${nm}」의 무늬와 색은 한 번 정하면 다시 바꿀 수 없어요.`, () => { cfg.petLooks = { ...(cfg.petLooks || {}), [pid]: { ...cur, k: 1 } }; /* k: 품종 정리(12-09) 뒤에 고른 모습 표시 */ saveCfg(); shop.coatTry = null; applyPet(); renderShop(); toast('모습을 정했어요 🐾', 2000); }); return; }
    shop.coatTry = { id: pid, look: cur }; applyPet(); renderShop(); return; } }
  const sw = e.target.closest('.sw'); if (sw) { const gid = sw.closest('.pal').dataset.gid, c = +sw.dataset.paint; resetTry(); if (c === colorOf(curLook(), gid)) shop.pick = null; else { shop.pick = `paint:${gid}:${c}`; shop.tryColor = { [gid]: c }; } preview(); renderShop(); return; }
  const b = e.target.closest('.sitem'); if (!b) return; const key = b.dataset.id; resetTry();
  const g = GEAR.find((x) => x.id === key);
  if (g) { shop.zoom = g.slot === 'helmet' || g.slot === 'goggle';
    if (shop.mode === 'inv') { shop.pick = null; wearGear(g.slot, g.value); }
    else if (owns(prof.items, g.id)) { shop.pick = null; toast('이미 가진 거예요. 「인벤토리」에서 입을 수 있어요', 2500); }
    else { shop.pick = key; if (g.slot === 'bike') shop.tryBike = g.value; else shop.tryGear = { [g.slot]: g.value }; shop.tryColor = { [g.id]: 0x9aa3ad }; } /* 입어 보기: 아직 색이 없으니 회색으로 */
    preview(); applyPet(); renderShop(); return; }
  const it = petList().find((i) => (i.key || i.id) === key); if (!it) return;
  if (!it.shopBuy) { shop.pick = null; cfg.pet = it.value; shop.pet = it.value; saveCfg(); } else { shop.pick = key; shop.pet = it.value + '#new'; } /* 사려고 만나 보는 동물은 아직 이름이 없는 새 마리 */
  applyPet(); preview(); renderShop();
});
$('shBuy').onclick = () => { if (!shop || !shop.pick) return; const p = shop.pick, w = walletOf(prof.xp, prof.items);
  if (p.startsWith('paint:')) { if (w < PAINT) { toast(`경험치가 ${PAINT - w} 모자라요`, 3000); return; } const [, gid, c] = p.match(/^paint:(.+):(\d+)$/), L = curLook();
    prof.items = { ...prof.items, ['paint:' + Date.now()]: PAINT }; saveProf(); L.colors = { ...(L.colors || {}), [gid]: +c }; cfg.look = JSON.parse(JSON.stringify(L)); saveCfg(); resetTry(); shop.pick = null; preview(); renderShop(); toast('색을 바꿨어요!', 2500); return; }
  const g = GEAR.find((x) => x.id === p);
  if (g) { const r = buy(prof.xp, prof.items, p); if (!r.ok) { toast(r.why, 3000); return; } prof.items = r.items; saveProf();
    const L = curLook(); L.colors = { ...(L.colors || {}), [g.id]: randomColor() }; cfg.look = JSON.parse(JSON.stringify(L)); wearGear(g.slot, g.value); resetTry(); shop.pick = null; preview(); renderShop();
    toast(`「${g.name}」을 샀어요! 색은 「${PALETTE.find((x) => x.c === curLook().colors[g.id])?.n}」 — 바로 입었어요`, 3500); return; }
  const it = petList().find((i) => (i.key || i.id) === p); if (!it) return;
  const asGift = shop.mode === 'pet' && giftOpen(prof.xp, prof.petGift), r = asGift ? claimGift(prof.xp, prof.items, prof.petGift, it.id) : buy(prof.xp, prof.items, it.id); if (!r.ok) { toast(r.why, 3000); return; }
  prof.items = r.items; if (asGift) prof.petGift = r.petGift; saveProf(); cfg.pet = r.id.slice(4); shop.pet = cfg.pet; saveCfg(); applyPet(); shop.pick = null;
  if (shop.mode === 'petshop') { openShop('pet'); toast('새 친구가 왔어요! 아래에서 모습을 골라 주세요 🎨', 3500); return; } renderShop();
  toast(`「${it.name}」와 함께하게 됐어요! 「펫」에서 이름을 지어 주세요`, 3500); };
$('shPetName').addEventListener('input', (e) => { const id = cfg.pet; if (!id) return; cfg.petNames = { ...(cfg.petNames || {}), [id]: e.target.value.trim().slice(0, 8) }; saveCfg(); applyPet(); renderShop(); });
$('shClose').onclick = closeShop;

/* ---------------- 시작·끝 ---------------- */
async function goLandscape() {
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* 지원 안 함 */ }
  try { await screen_orientation_lock(); } catch (e) { /* 지원 안 함 */ }
}
const screen_orientation_lock = () => (screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape') : Promise.resolve());

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* 무시 */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode === 'ride') keepAwake(true); });

function startRide() {
  introRun?.stop();
  { const need = lockOf(course); if (need) { toast(`🔒 「${course.name}」은(는) 레벨 ${need}에 열려요${PRE_SITE ? ' · 시험 모드에서는 바로 달릴 수 있어요' : ''}`, 3200); return; } } /* 잠긴 코스는 출발 못 함(시험 모드는 예외) */
  { const base = COURSES[cfg.course]; if (base.kind === 'loop' && !base.oneway && !startRide.dirOk) { openDir(base, cfg.course, () => { startRide.dirOk = true; try { startRide(); } finally { startRide.dirOk = false; } }); return; } } /* 순환 코스: 달리기를 누른 뒤 방향을 물음 */
  goLandscape();
  resetRide(); if (cfg.test && !window.__recTest) ride.test = true; /* 출발 직후 시험 모드를 꺼도 시험 주행으로 남게 */ simT = 0; P.cam.set(0, 0, 0); P.look.set(0, 0, 0);
  mode = 'ride'; document.body.dataset.screen = 'ride';
  keepAwake(true);
  if (!cfg.test && BT.sensor.state !== 'on') bt.resume(); /* 지난번 센서가 꺼져 있다가 켜졌을 수 있음 */
  toast(cfg.test ? '시험 모드로 출발! (센서 없이 흉내 내는 중)' : BT.sensor.state === 'on' ? '페달을 밟으면 출발해요' : '센서가 연결되지 않았어요. 왼쪽 위 「센서」 표시를 확인해 주세요', cfg.test || BT.sensor.state === 'on' ? 3500 : 6000);
}
/* 인증샷 (2026-12-13 무무 님: 「바이커 시선으로 종료했을 때 완료 인증 이미지가 몸통이 날아간 모습으로 나오고, 팻도 보이지 않아」):
   바이커 시선에서는 몸·머리를 숨기고(팔만 그림) 펫은 2.6 m 앞에서 뛰어, 옆에서 찍는 인증샷에 그대로 찍혔음 → 찍는 동안만 「뒤에서 보기」 상태(몸 전부 + 펫은 라이더 옆)로 바꿨다가 되돌림.
   규칙: 시점마다 숨기거나 옮기는 것이 생기면 인증샷에서도 두 시점 모두 찍어 볼 것(sharecard.test.js 가 두 시점을 다 찍음) */
function takePhoto() { pet?.obj.quiet?.(true); const fp = cfg.view === 'fp', keep = pet && { lx: pet.lx, lz: pet.lz, last: pet.last?.clone(), spd: pet.spd, up: pet.up };
  try { if (fp) { cfg.view = 'chase'; rider.setFP(false); rider.avatar?.fpClipUpdate(); if (pet) placePet(0); }
    ride.photo = snapRider(renderer, camera, () => (post ? post.render() : renderer.render(scene, camera)), photoPose(rider, ride.shotN || 0, !!(pet && pet.obj.group.visible))); } catch (e) { console.warn('[photo]', e); }
  finally { if (fp) { cfg.view = 'fp'; rider.setFP(true); rider.avatar?.fpClipUpdate(); if (pet && keep) { Object.assign(pet, keep); pet.riding = true; } }
    try { if (pet) placePet(1e-6); (post ? post.render() : renderer.render(scene, camera)); } catch (e) { console.warn('[photo redraw]', e); } /* 사진 장면이 화면에 번쩍 보이지 않게 원래 장면으로 되그림 (지지직.mp4) */ } }
function endRide() {
  if (!ride.photo && ride.moving >= 3) { ride.shotN = 1; takePhoto(); } /* 짧게 달려 아직 사진이 없으면 지금 한 장 */
  const gained = ride.test ? 0 : rideXp(); /* 시험 모드 주행은 경험치 없음 */
  const lvBefore = ride.startLevel;
  if (!ride.test) { prof.xp += gained; saveProf(); }
  const lvAfter = levelOf(prof.xp).level;
  let saved = false;
  if (ride.moving >= 10 && !ride.test) {
    const h = store.get('bike2.history', []);
    h.unshift({ id: Date.now(), start: ride.startAt, course: course.name, sec: Math.round(ride.moving), km: +(ride.d / 1000).toFixed(2),
      climb: Math.round(ride.climb), avgKmh: +((ride.d / 1000) / (ride.moving / 3600)).toFixed(1), maxKmh: +(ride.spdMax * 3.6).toFixed(1),
      avgRpm: Math.round(ride.cadSum / ride.moving), kcal: Math.round(ride.kj), avgHr: ride.hrN ? Math.round(ride.hrSum / ride.hrN) : null,
      maxHr: ride.hrMax || null, xp: gained, kcalEst: ride.kcalEst, test: ride.test });
    saved = store.set('bike2.history', h); cloud?.push(localData(), h[0]);
  }
  const rows = [
    ['코스', course.name], ['운동 시간', fmtTime(ride.moving)], ['거리', (ride.d / 1000).toFixed(2) + ' km'], ['오른 높이', Math.round(ride.climb) + ' m'],
    ['평균 속도', ride.moving ? ((ride.d / 1000) / (ride.moving / 3600)).toFixed(1) + ' km/h' : '-'], [ride.kcalEst ? '칼로리 (추정)' : '칼로리', Math.round(ride.kj) + ' kcal'],
    ['평균 · 최대 심박', ride.hrN ? `${Math.round(ride.hrSum / ride.hrN)} · ${Math.round(ride.hrMax)} bpm` : '-'], ['얻은 경험치', '+' + gained + (lvAfter > lvBefore ? `  (Lv ${lvBefore} → ${lvAfter})` : '')],
  ];
  $('sumRows').innerHTML = rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('sumNote').textContent = ride.test ? '시험 모드로 달려서 기록·경험치는 남기지 않았어요.' : ride.moving < 10 ? '10초 미만이라 기록은 저장하지 않았어요.' : saved ? (ride.test ? '기록에 저장했어요 (시험 모드 표시).' : '기록에 저장했어요.') : '기록 저장에 실패했어요 (저장 공간 문제).';
  { /* 인증샷 카드 */ const P = world.path, n = P.x.length, step = Math.max(1, Math.floor(n / 600)), pts = []; for (let i = 0; i < n; i += step) pts.push([P.x[i], P.z[i]]);
    const L = P.len || (n - 1) * P.step, laps = ride.d >= L ? 1 : 0, done = laps ? pts.length - 1 : Math.round((ride.d / L) * (pts.length - 1)), dt = new Date();
    const card = drawCard({ photo: ride.photo, pts, done, title: course.name, date: `${dt.getFullYear()}. ${dt.getMonth() + 1}. ${dt.getDate()}  ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
      rows: [['거리', (ride.d / 1000).toFixed(2) + ' km'], ['운동 시간', fmtTime(ride.moving)], ['평균 속도', ride.moving ? ((ride.d / 1000) / (ride.moving / 3600)).toFixed(1) + ' km/h' : '-'], ['오른 높이', Math.round(ride.climb) + ' m'], [ride.kcalEst ? '칼로리(추정)' : '칼로리', Math.round(ride.kj) + ' kcal'], ['평균 · 최대 심박', ride.hrN ? `${Math.round(ride.hrSum / ride.hrN)} · ${Math.round(ride.hrMax)}` : '-']],
      zones: ride.hrN >= 30 ? { t: ride.zoneT.slice(), bounds: zoneBounds(cfg) } : null, /* 심박이 30초 넘게 들어왔을 때만 구간 막대 */
      nick: cfg.nick, level: lvAfter, xp: gained });
    const fn = `무무라이딩_${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}_${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}.png`;
    $('sumCard').src = card.toDataURL('image/png'); $('sumCard').dataset.fn = fn; ride.card = card;
    $('sumShare').style.display = navigator.canShare ? '' : 'none'; }
  $('mSummary').classList.add('show');
  mode = 'menu'; document.body.dataset.screen = 'menu'; page = 'home'; document.body.dataset.page = 'home'; menuBoxAt = -1e9; keepAwake(false);
  ride.d = 0; ride.v = 0; cadence = 0; ride.photo = null; ride.shotAt = null; ride.shotN = 0; renderMenu();
}

$('sumSave').onclick = () => { const a = document.createElement('a'); a.href = $('sumCard').src; a.download = $('sumCard').dataset.fn || '무무라이딩.png'; a.click(); toast('사진을 내려받았어요', 2000); };
$('sumShare').onclick = () => { const c = ride.card; if (!c) return; c.toBlob(async (b) => { const f = new File([b], $('sumCard').dataset.fn || '무무라이딩.png', { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: '무무 라이딩', text: '오늘의 라이딩 🚴' }); else toast('이 기기에서는 바로 공유가 안 돼요. 「사진 내려받기」로 저장해 올려 주세요', 3500); } catch (e) { if (e.name !== 'AbortError') toast('공유하지 못했어요', 2500); } }, 'image/png'); };
/* ---------------- 기록 ---------------- */
function showHistory() {
  const h = store.get('bike2.history', []), now = new Date();
  const wk = new Date(now); wk.setHours(0, 0, 0, 0); wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7));
  const mo = new Date(now.getFullYear(), now.getMonth(), 1);
  const agg = (from) => h.filter((r) => r.start >= from && !r.test).reduce((a, r) => (a.n++, (a.km += r.km), (a.sec += r.sec), (a.climb += r.climb), a), { n: 0, km: 0, sec: 0, climb: 0 });
  const box = (t, a) => `<div><span>${t}</span><b>${a.km.toFixed(1)} km</b><span>${a.n}회 · ${fmtTime(a.sec)} · 오르막 ${a.climb} m</span></div>`;
  $('sumBox').innerHTML = box('이번 주', agg(+wk)) + box('이번 달', agg(+mo)) + box('전체', agg(0));
  const d2 = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  $('histBody').innerHTML = h.length ? h.map((r) => `<tr><td>${d2(r.start)}${r.test ? ' <em>시험</em>' : ''}</td><td>${r.course}</td><td>${fmtTime(r.sec)}</td><td>${r.km} km</td><td>${r.climb} m</td><td>${r.avgKmh}</td><td>${r.kcal}</td><td>${r.avgHr ?? '-'}</td><td><button data-del="${r.id}">삭제</button></td></tr>`).join('')
    : '<tr><td colspan="9" style="text-align:center;color:var(--sub)">아직 기록이 없어요</td></tr>';
  $('mHistory').classList.add('show');
}
$('histBody').addEventListener('click', (e) => {
  const id = e.target.dataset.del; if (!id || !confirm('이 기록을 지울까요?')) return;
  store.set('bike2.history', store.get('bike2.history', []).filter((r) => String(r.id) !== id)); cloud?.removeRide(id); showHistory();
});
$('btnCsv').onclick = () => {
  const h = store.get('bike2.history', []);
  const rows = [['날짜', '코스', '운동시간(초)', '거리(km)', '오른높이(m)', '평균속도(km/h)', '최고속도(km/h)', '평균회전수(rpm)', '칼로리(kcal)', '평균심박', '최고심박', '경험치', '시험모드']]
    .concat(h.map((r) => [new Date(r.start).toLocaleString('ko-KR'), r.course, r.sec, r.km, r.climb, r.avgKmh, r.maxKmh, r.avgRpm, r.kcal, r.avgHr ?? '', r.maxHr ?? '', r.xp, r.test ? '예' : '']));
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = '무무라이딩_기록.csv'; a.click();
};

/* ---------------- 신체정보 (2026-11-27 무무 님 결정: tools/bike/PLAN-profile.md) ----------------
   첫 구글 로그인 직후, 캐릭터 만들기보다 먼저 한 번 물음. 건너뛸 수 있고 설정에서 언제든 고침. 아바타와는 관계없음.
   값: cfg.weight(kg) · cfg.height(cm) · cfg.birthYear · cfg.sex('m'|'f') — 비우면 null. 물어봤는지는 cfg.bodyAsked (계정에 저장 → 다른 기기에서 다시 묻지 않음) */
const setSeg = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
document.querySelectorAll('.seg').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setSeg(g.id, b.dataset.v); }));
/** 입력 칸 읽기 (p = 'b' 신체정보 창 / 's' 설정). 범위를 벗어나거나 비우면 null (체중은 비우면 그대로 둠) */
function readBody(p) {
  const n = (id, lo, hi) => { const v = parseFloat($(id).value); return isFinite(v) && v >= lo && v <= hi ? v : null; };
  const w = n(p + 'Weight', 30, 200), out = { height: n(p + 'Height', 100, 230), birthYear: n(p + 'Birth', 1920, new Date().getFullYear() - 5), hrRest: n(p + 'Rest', 35, 110) };
  if (w !== null) { out.weight = w; out.weightSet = true; }
  const sx = $(p + 'Sex').querySelector('.sel')?.dataset.v; out.sex = sx || null;
  return out;
}
function openBody() { $('bWeight').value = cfg.weightSet ? cfg.weight : ''; // 직접 넣은 적 없으면 비움 — 앱 기본값 70 이 실제 체중처럼 저장되지 않게 (2026-11-28)
   $('bHeight').value = cfg.height ?? ''; $('bBirth').value = cfg.birthYear ?? ''; $('bRest').value = cfg.hrRest ?? ''; setSeg('bSex', cfg.sex ?? ''); $('mBody').classList.add('show'); }
function closeBody(save) {
  if (save) Object.assign(cfg, readBody('b'));
  cfg.bodyAsked = true; saveCfg(); $('mBody').classList.remove('show');
  toast(save ? '저장했어요. 설정에서 언제든 고칠 수 있어요' : '건너뛰었어요. 설정에서 언제든 넣을 수 있어요', 3500);
  maybeOnboard();
}
$('bSave').onclick = () => closeBody(true); $('bSkip').onclick = () => closeBody(false);
/** 처음 로그인했을 때 차례대로: 신체정보 → (2단계) 캐릭터 만들기. 달리는 중에는 끝난 뒤로 미룸 */
function maybeOnboard() {
  if (!cloud?.user || mode === 'ride' || document.querySelector('.modal.show')) return;
  if (!cfg.bodyAsked) return openBody();
  if (!cfg.look?.rolled) { cfg.look = { ...(cfg.look || {}), ...randomClothes() }; saveCfg(); applyAvatar(); } // 옷 색: 계정마다 처음 한 번만 무작위로 정함
  if (!cfg.avatarDone) return openAvatar(true);
  charsInit();
}

/* ---------------- 설정 ---------------- */
/* 라이딩 중에도 설정을 엶 (2026-12-07 무무 님: 「"■그만하기" 버튼의 크기를 절반으로 줄인 후 "설정"버튼을 넣자」).
   설정을 열어도 주행은 멈추지 않고 이어짐 (2026-12-07 무무 님 22:09: 「라이딩 중 설정창을 띄워도 일시정지 되지 않도록, 라이딩은 계속 이어지도록」 — 처음엔 Claude 판단으로 멈추게 했었음).
   달리는 중에는 「실제 날씨 연동」을 못 바꾸게 잠금 — 바꾸면 코스를 통째로 다시 짓기 때문(대기실에서 바꿈) */
const settingsClosed = () => {};
/** 설정 안정시 심박 칸 아래: 지금 값으로 나눈 구간을 보여 줌 (입력을 바꾸면 바로 다시 계산) */
function showZones() { const c = { birthYear: parseFloat($('sBirth').value) || cfg.birthYear, hrRest: parseFloat($('sRest').value) || null }, b = zoneBounds(c), h = hrBase(c);
  $('sZones').textContent = `최대 ${h.max}${h.ageSet ? '' : '(나이 없음 → 40세)'} · 안정시 ${h.rest} → ` + ZONES.map((Z, i) => `Z${Z.z} ${b[i]}~${b[i + 1] - (i < 4 ? 1 : 0)}`).join(' · '); }
$('sRest').oninput = showZones; $('sBirth').addEventListener('input', showZones);
function openSettings() { $('sWeather').disabled = mode === 'ride'; volWas = cfg.vol ?? 0.8; $('sVol').value = Math.round(volWas * 100); $('sWeather').checked = cfg.realWeather !== false; $('sIntro').checked = cfg.intro !== false; $('sDay').value = cfg.daytime || 'auto'; $('sQuality').value = cfg.quality; $('sWeight').value = cfg.weightSet ? cfg.weight : ''; $('sWeight').placeholder = '비어 있음 (계산은 ' + cfg.weight + ')';
  $('sHeight').value = cfg.height ?? ''; $('sBirth').value = cfg.birthYear ?? ''; $('sRest').value = cfg.hrRest ?? ''; showZones(); setSeg('sSex', cfg.sex ?? ''); $('mSettings').classList.add('show'); }
$('btnSaveSettings').onclick = () => {
  const num = (id, d, lo, hi) => { const v = parseFloat($(id).value); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  if ($('sDay').value !== (cfg.daytime || 'auto')) { cfg.daytime = $('sDay').value; saveCfg(); applyDaylight(); }
  if ($('sQuality').value !== cfg.quality) { cfg.quality = $('sQuality').value; autoDone = 2; applyQuality(); if ((cfg.quality === 'min') !== builtMin && mode === 'menu') loadCourse(cfg.course).then(() => { if (mode === 'menu') renderMenu(); }); /* 나무 수가 달라지는 단계로 넘나들면 세계를 다시 지음 */ }
  /* 플라이휠 ÷ 페달 회전 비율 칸은 없앰 (2026-12-07 무무 님: 「3.5를 기본값으로 하고 항목을 지워줘」) — cfg.ratio 는 기본 3.5(DEF.ratio), 「비율 맞추기」로 잰 값이 있으면 그 값. 몸무게는 아래 readBody 가 읽음 (비우면 그대로) */
  Object.assign(cfg, readBody('s'));
  /* 효과음·동물 울음소리 선택은 없앰(2026-12-07 무무 님: 「기본값이 적용이어야 맞아」) — 늘 켜짐. 전에 꺼 둔 값이 남아 있어도 켬 */
  delete cfg.petSound; delete cfg.sfx;
  cfg.vol = (+$('sVol').value || 0) / 100; volWas = cfg.vol;
  cfg.intro = $('sIntro').checked; /* 코스 소개 보기 (2026-12-08 무무 님 「이 모션을 끄고 켤 수 있도록 설정에서」) */
  const rw = $('sWeather').checked; if (rw !== cfg.realWeather && mode !== 'ride') { cfg.realWeather = rw; saveCfg(); loadCourse(cfg.course).then(() => { if (mode === 'menu') renderMenu(); toast(wxText(), 4000); }); }
  saveCfg();
  $('mSettings').classList.remove('show'); settingsClosed(); toast('설정을 저장했어요');
};
/* 설정의 「레벨·보상 처음으로」는 없앰 (2026-12-07 무무 님: 「레벨 보상 처음으로 항목도 지워줘」) */
/* 「비율 맞추기」(플라이휠 20바퀴로 비율 재기)는 없앰 (2026-12-07 무무 님: 「설정의 비율 맞추기 지워」) — cfg.ratio 는 기본 3.5 */

/* ---------------- 시험 모드 ---------------- */
function applyTest() {
  document.body.classList.toggle('testing', cfg.test);
  $('btnTest').classList.toggle('on', cfg.test); $('btnTest2').classList.toggle('on', cfg.test);
  document.querySelectorAll('#testModes button').forEach((b) => b.classList.toggle('sel', b.dataset.m === cfg.testMode));
  $('simWrap').style.display = cfg.testMode === 'manual' ? 'flex' : 'none';
}
const toggleTest = () => { cfg.test = !cfg.test; saveCfg(); applyTest(); if (mode === 'menu') renderMenu(); toast(cfg.test ? '시험 모드 켜짐 — 센서 없이 페달을 흉내 내요' + (PRE_SITE ? '. 모든 코스가 열려요' : '') : '시험 모드 꺼짐 — 센서 값을 써요'); };
$('btnTest').onclick = toggleTest; $('btnTest2').onclick = toggleTest;
document.querySelectorAll('#testModes button').forEach((b) => (b.onclick = () => { cfg.testMode = b.dataset.m; simT = 0; saveCfg(); applyTest(); }));
/* 「⚡ 번개」 시험 단추는 없앰 (2026-12-07 무무 님: 「번개버튼이 왜 있는지 모르겠어」) — 천둥번개는 실제 날씨가 뇌우일 때만 저절로 */
$('simRange').oninput = (e) => ($('simVal').textContent = e.target.value);

/* ---------------- 버튼 ---------------- */
const bt = makeBluetooth((kind, st, text) => { $(kind === 'sensor' ? 'dotSensor' : 'dotHr').className = 'dot ' + st; $(kind === 'sensor' ? 'txtSensor' : 'txtHr').textContent = text; }, toast);
$('btnSensor').onclick = () => bt.connectSensor();
$('btnHr').onclick = () => bt.connectHr();
/* ---------------- 센서 점검 화면 (2026-11-29: 센서가 오는 날 바로 연결·확인할 수 있게) ----------------
 * 여는 곳: 왼쪽 아래 「센서」「심박」 표시를 누름 (주행 중에는 열지 않음). 숫자는 0.4초마다 새로 고침 */
let diagTimer = null;
function diagText() {
  const t = (ms) => new Date(ms).toTimeString().slice(0, 8);
  return [`무무 라이딩 센서 기록 · ${new Date().toLocaleString('ko-KR')}`, `연결 방식: ${BT.way} · 앱: ${NATIVE ? '예' : '아니오'} · ${navigator.userAgent}`,
    ...['sensor', 'hr'].map((k) => `${k === 'sensor' ? '케이던스' : '심박'}: 상태=${BT[k].state || '끊김'} 기기=${BT[k].name || '-'} 신호=${BT[k].n} 배터리=${BT[k].batt ?? '-'} 끊김=${BT[k].drops}`),
    `회전: 페달신호=${CSC.hasCrank} 바퀴신호=${CSC.hasWheel} 페달=${CSC.crankRpm.toFixed(1)} 바퀴=${CSC.wheelRpm.toFixed(1)} 심박=${HR.value}`, '--- 기록 ---', ...BT.log.map(([at, x]) => `${t(at)} ${x}`)].join('\n');
}
function renderDiag() {
  const now = performance.now();
  const fill = (card, k) => {
    const b = BT[k], el = $(card), f = (n) => el.querySelector(`[data-f="${n}"]`);
    el.querySelector('.dot').className = 'dot ' + b.state;
    f('state').textContent = b.state === 'on' ? '연결됨' : b.state === 'wait' ? (b.text || '연결 중…') : (b.text || '연결 안 됨');
    f('name').textContent = b.name || (bt.remembered()[k]?.name ? bt.remembered()[k].name + ' (지난번)' : '-');
    f('age').textContent = b.n ? (now - b.at < 1500 ? '방금' : Math.round((now - b.at) / 1000) + '초 전') : '-';
    f('n').textContent = b.n ? b.n + '개' : '-';
    f('batt').textContent = b.batt == null ? '-' : b.batt + '%';
    el.querySelector('[data-act="connect"]').textContent = b.state === 'on' ? '다른 기기로' : '연결';
    el.querySelector('[data-act="forget"]').style.display = b.id || bt.remembered()[k] ? '' : 'none';
    return f;
  };
  const fs = fill('dgSensor', 'sensor'); fill('dgHrCard', 'hr')('drops').textContent = BT.hr.drops + '번';
  const cad = BT.sensor.state === 'on' ? sensorCadence(now, cfg.ratio) : 0;
  $('dgCad').textContent = BT.sensor.state === 'on' ? Math.round(cad) : '--';
  $('dgHr').textContent = hrLive() ? HR.value : '--';
  fs('mode').textContent = CSC.hasCrank ? '페달 회전' : CSC.hasWheel ? '바퀴 회전만' : '-';
  $('dgTip').textContent = !bt.way ? '이 브라우저는 블루투스를 지원하지 않아요. 무무 라이딩 앱이나 안드로이드 크롬으로 열어 주세요.'
    : BT.sensor.state === 'on' && !CSC.hasCrank && CSC.hasWheel ? '센서가 「속도(바퀴)」 방식으로 신호를 보내고 있어요. 센서를 「케이던스」 방식으로 바꾸거나(건전지를 뺐다 끼우면 바뀌는 제품이 많아요), 플라이휠 축에 달았다면 설정의 「비율 맞추기」를 해 주세요.'
    : BT.sensor.state === 'on' && !BT.sensor.n ? '연결은 됐어요. 페달을 몇 바퀴 돌리면 숫자가 나와요.'
    : BT.sensor.state !== 'on' && BT.hr.state !== 'on' ? '센서를 깨운 뒤(페달을 돌리거나 심박계를 착용) 「연결」을 누르세요. 목록에 안 보이면 「목록에 없어요」를 누르면 주변 기기가 모두 나와요.' : '';
  const lg = $('dgLog'); if (lg.closest('details').open) lg.textContent = diagText();
}
function openDiag() { if (mode === 'ride') return; $('mSensor').classList.add('show'); renderDiag(); clearInterval(diagTimer); diagTimer = setInterval(() => { if (!$('mSensor').classList.contains('show')) { clearInterval(diagTimer); return; } renderDiag(); }, 400); }
[['dgSensor', 'sensor'], ['dgHrCard', 'hr']].forEach(([card, k]) => {
  const el = $(card);
  el.querySelector('[data-act="connect"]').onclick = () => bt.connect(k);
  el.querySelector('[data-act="wide"]').onclick = () => bt.connect(k, true);
  el.querySelector('[data-act="forget"]').onclick = () => bt.forget(k);
});
document.querySelectorAll('#status .chip').forEach((c) => (c.onclick = openDiag));
$('dgFlip').onclick = () => { cfg.crankOffset = ((cfg.crankOffset || 0) + Math.PI) % (Math.PI * 2); saveCfg(); toast('페달 좌우를 바꿨어요. 달리면서 화면 발과 실제 발이 같은지 봐 주세요'); }; // 센서마다 신호 보내는 각도가 달라 한 번 맞춤
$('dgCopy').onclick = async () => {
  const text = diagText(); $('dgLog').closest('details').open = true; $('dgLog').textContent = text;
  try { await navigator.clipboard.writeText(text); toast('기록을 복사했어요. 대화창에 붙여 넣어 주세요'); }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('dgLog')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('복사가 막혀 있어요. 선택된 글을 길게 눌러 복사해 주세요', 5000); }
};
$('btnRide').onclick = startRide;
$('btnGo').onclick = () => setPage('course'); $('btnHome').onclick = () => setPage('home'); $('btnAvatarHome').onclick = () => openAvatar(false);
/* 코스 목록: 마우스로 끌어 위아래로 넘기기 (2026-12-08 한 줄 목록으로 바뀌어 세로로) */
(() => {
  const box = $('courses'); let down = false, moved = false, x0 = 0, s0 = 0, vx = 0, lastX = 0, lastT = 0;
  box.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; down = true; moved = false; x0 = lastX = e.clientY; s0 = box.scrollTop; vx = 0; lastT = performance.now(); box.style.scrollSnapType = 'none'; });
  addEventListener('pointermove', (e) => {
    if (!down) return; const dx = e.clientY - x0;
    if (Math.abs(dx) > 6) moved = true;
    if (moved) { box.scrollTop = s0 - dx; const t = performance.now(); vx = (e.clientY - lastX) / Math.max(1, t - lastT); lastX = e.clientY; lastT = t; box.classList.add('dragging'); }
  });
  addEventListener('pointerup', () => {
    if (!down) return; down = false; box.classList.remove('dragging');
    let v = vx * 16; const glide = () => { if (Math.abs(v) < 0.5) { box.style.scrollSnapType = ''; return; } box.scrollTop -= v; v *= 0.92; requestAnimationFrame(glide); }; glide(); // 손을 놓으면 미끄러지듯 멈춤
  });
  box.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true); // 끌기 끝에 카드가 눌리지 않게
})();
$('tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; cfg.tab = t.dataset.tab; saveCfg(); renderMenu(); });
/* 일시정지·그만하기 (브라우저 확인창 대신 앱 안의 창을 씀 — 확인창은 화면을 멈추게 할 수 있음) */
function pause(on) {
  if (mode !== 'ride') return;
  ride.paused = on; $('mPause').classList.toggle('show', on); $('pQuitYes').style.display = 'none'; $('pQuit').style.display = 'block';
  if (on) { $('pauseInfo').textContent = `${course.name} · ${fmtTime(ride.moving)} · ${(ride.d / 1000).toFixed(2)} km · 경험치 +${rideXp()}`; ride.v = 0; }
}
$('btnCredits').onclick = () => $('mCredits').classList.add('show'); /* 일시정지 단추는 없앰(무무 님 2026-12-04: 그만하기와 같은 창이 떠서 필요 없음). 출처는 설정 → 「자료 출처 보기」 창에서 크게 */
/* 시점: 지금 시점(뒤에서 따라감) ↔ 바이커 시선(1인칭). 버튼 또는 V 키 */
const viewLabel = () => { $('btnView').textContent = cfg.view === 'fp' ? '🎥 뒤에서 보기' : '🚴 바이커 시선'; };
function toggleView() { cfg.view = cfg.view === 'fp' ? 'chase' : 'fp'; saveCfg(); viewLabel(); P.cam.set(0, 0, 0); toast(cfg.view === 'fp' ? '바이커 시선으로 바꿨어요' : '뒤에서 따라가는 시점으로 바꿨어요', 1500); }
$('btnView').onclick = toggleView; viewLabel();
$('btnEnd').onclick = () => pause(true);
$('pResume').onclick = () => pause(false);
$('pSave').onclick = () => { $('mPause').classList.remove('show'); ride.paused = false; endRide(); };
$('pQuit').onclick = () => { $('pQuitYes').style.display = 'block'; $('pQuit').style.display = 'none'; }; // 실수로 지우지 않게 한 단계 더 확인
$('pQuitYes').onclick = () => {
  $('mPause').classList.remove('show'); keepAwake(false); ride.paused = false;
  mode = 'menu'; document.body.dataset.screen = 'menu'; page = 'home'; document.body.dataset.page = 'home'; menuBoxAt = -1e9; resetRide(); renderMenu(); toast('기록 없이 메뉴로 나왔어요');
};
addEventListener('keydown', (e) => { // PC 키보드: Esc·스페이스 = 일시정지/이어 타기, V = 시선 바꾸기
  if (mode !== 'ride') return;
  if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); pause(!ride.paused); }
  if ((e.key === 'v' || e.key === 'V') && mode === 'ride') toggleView();
});
$('btnItemShop').onclick = () => openShop('item'); $('btnPetShop').onclick = () => openShop('petshop'); $('btnInv').onclick = () => openShop('inv'); $('btnPets').onclick = () => openShop('pet');
$('btnHistory').onclick = showHistory;
$('btnSettings').onclick = openSettings;
$('btnSet2').onclick = openSettings;
/* 소리 크기 막대: 움직이는 동안 바로 들리게 하고, 저장하지 않고 닫으면 원래 값으로 */
let volWas = null; $('sVol').oninput = () => { cfg.vol = (+$('sVol').value || 0) / 100; }; $('sVol').onchange = () => sfxBlip(cfg.vol);
$('btnFull').onclick = goLandscape;
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { b.closest('.modal').classList.remove('show'); if (b.closest('#mSettings')) { cfg.vol = volWas ?? cfg.vol; settingsClosed(); } maybeOnboard(); })); // 달린 뒤 결과 창을 닫으면 미뤄 둔 첫 로그인 질문을 이어서
document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target !== m) return;
  /* 상점·캐릭터 창: 바깥을 끌면 캐릭터를 돌림 — 끌기 끝의 「클릭」으로 창이 닫히면서 캐릭터 시점(body.av)이 남아 화면이 멈춘 듯 보였음
     (2026-12-08 무무 님 「상점 이용 중 케릭터를 돌려보면 그대로 멈춰서 조작이 되지 않는 문제」). 끌었으면 무시, 그냥 누르면 상점은 제대로 닫기, 캐릭터 만들기는 단추로만 */
  if (m.id === 'mShop' || m.id === 'mAvatar') { const dragged = m.__dragged; m.__dragged = false; if (dragged || m.id === 'mAvatar') return; closeShop(); return; }
  if (m.id === 'mPause') pause(false); else { m.classList.remove('show'); if (m.id === 'mSettings') { cfg.vol = volWas ?? cfg.vol; settingsClosed(); } } })); /* 설정 창 바깥을 눌러 닫으면 「닫기」와 같음(저장 안 한 소리 크기는 원래대로) — 2026-12-07 무무 님: 「저장을 누르지 않고 바깥화면을 눌러 나가면 멈추는 증상」(그때 판은 설정을 열면 주행을 멈추고 저장·닫기에서만 다시 움직였음) */ // 일시정지 창 바깥을 누르면 이어 타기
addEventListener('beforeunload', (e) => { if (mode === 'ride' && ride.moving > 10) { e.preventDefault(); e.returnValue = ''; } });
// 처음 화면을 누르면 가로·전체화면 시도 (안드로이드 크롬)
document.addEventListener('pointerdown', function first() { goLandscape(); document.removeEventListener('pointerdown', first); }, { once: true });

/* 버벅임 감지: 주행 중 5초 평균이 초당 24장 아래면 품질을 「보통」으로 낮춤 (한 번만) */
let fpsT = 0, fpsN = 0, autoDone = 0; /* 자동으로 낮춘 횟수(설정에서 직접 고르면 2 = 더는 안 건드림) */
function autoQuality(dt) {
  if (mode !== 'ride' || autoDone >= 2 || cfg.quality === 'min') return;
  fpsT += dt; fpsN++;
  if (fpsT >= 5) { const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    if (fps < 24) { autoDone++; const to = cfg.quality === 'high' ? 'low' : 'min'; cfg.quality = to; saveCfg(); applyQuality(); toast(`화면이 버벅여서 그래픽을 「${to === 'low' ? '보통' : '낮음'}」으로 낮췄어요 (설정에서 바꿀 수 있어요)`, 5000); } } /* 높음 → 보통 → 낮음, 한 단계씩. 낮음의 「나무 절반」은 다음에 코스를 열 때부터 */
}

/* ---------------- 반복 ---------------- */
function loop() {
  const now = performance.now(), dt = Math.min((now - tPrev) / 1000, 0.1); tPrev = now;
  if (mode === 'ride' && !ride.paused) step(dt);
  else { cadence = 0; grade = world.path.grade(ride.d); }
  placeRider();
  { const inMenu = mode === 'menu' && page === 'home'; // 홈: 자전거 쉼터 광장에 서 있음 (2026-11-28 무무 님 결정). 코스 고르기·달리기에서는 고른 코스가 보임
    if (plaza.on !== inMenu) plaza.show(inMenu); if (world.group.visible === inMenu) world.group.visible = !inMenu; // 코스를 새로 불러와도 매번 맞춤
    // 광장은 제 조명만으로 밝기를 맞춰 둠 → 코스 하늘의 환경광(고화질에서만 켜짐)이 더해지면 전체가 뿌옇게 뜸(2026-11-28 확인). 메뉴에서는 환경광을 낮추고(0.35 — 0이면 바퀴 테 같은 쇠붙이가 까맣게 죽음), 달릴 때 되돌림
    if (inMenu) { if (scene.environmentIntensity !== 0.35) { plaza.envKeep = scene.environmentIntensity; scene.environmentIntensity = 0.35; } }
    else if (plaza.envKeep != null) { scene.environmentIntensity = plaza.envKeep; plaza.envKeep = null; }
    if (inMenu) { rider.root.position.copy(plaza.spot); rider.root.rotation.set(0, -Math.PI / 2, 0); rider.body.rotation.x = 0; } } // 자전거는 옆모습(앞이 왼쪽), 캐릭터는 그 앞에서 화면 쪽을 봄
  if (mode === 'ride' && CSC.hasCrank && CSC.crankEvt && CSC.crankEvt.n !== crankSeen) { crankSeen = CSC.crankEvt.n; rider.syncCrank(CSC.crankEvt.at, performance.now(), cadence, cfg.crankOffset || 0); } // 화면 페달을 실제 페달 위치에 맞춤
  rider.animate(dt, mode === 'ride' ? cadence : 0, mode === 'ride' ? ride.v : 0);
  placePet(dt);
  if (rider.avatar && rider.standing !== (mode !== 'ride')) rider.setStand(mode !== 'ride'); // 메뉴에서는 자전거 옆에 서 있고, 달릴 때만 탐
  updateCamera(dt, mode === 'menu');
  world.followSun(rider.root.position);
  autoQuality(dt);
  if (mode === 'ride') { hud(); const a = world.path.at(ride.d), b = world.path.at(ride.d + 4); minimap.draw(rider.root.position, { x: b.x - a.x, z: b.z - a.z }, ride.d, windV, cfg.realWeather !== false); }
  TIME.value = now / 1000; if (now - dayAt > 30000) applyDaylight(); /* 30초마다 해 높이를 다시 봄 */
  if (precip) precip.update(camera.position, dt, windV, mode === 'ride' && !ride.paused ? ride.v : 0);
  /* 천둥번개(thunder.js): 실제 날씨가 뇌우(날씨 기호에 thunder — 예: rainandthunder, heavyrainshowersandthunder_day)이고 달리는 중일 때만 저절로 */
  thunder ||= makeThunder(scene, renderer, sfxThunder); thunder.update(dt, camera, thunderOn());
  { const ry = rider.root.rotation.y; /* 효과음(sfx.js): 비 = 날씨 강수량, 바람 = 날씨 바람 − 내 속도(몸이 느끼는 바람), 타이어·라쳇 = 속도·페달 */
    sfxUpdate({ on: mode === 'ride' && !ride.paused, v: ride.v, cadence, rain: wxKind === 'rain' ? Math.min(1, (WX?.precip || 0.5) / 4) + 0.01 : 0, wind: Math.hypot(windV.x - Math.sin(ry) * ride.v, windV.y - Math.cos(ry) * ride.v), vol: cfg.vol ?? 0.8 }); /* 소리 크기: 설정의 막대(0~1, 기본 0.8) */ }
  if (post) post.render(); else renderer.render(scene, camera);
  /* 인증샷 사진(sharecard.js): 달리는 중 처음 15초 뒤, 그다음 60초마다 한 장 — 마지막 것을 씀. 화면에는 안 보이게 그린 즉시 원래 카메라로 되돌림 */
  if (mode === 'ride' && !ride.paused && ride.v > 1.5 && ride.moving > 15 && ride.moving - (ride.shotAt ?? -1e9) > 60) { ride.shotAt = ride.moving; ride.shotN = (ride.shotN || 0) + 1; takePhoto(); }
  requestAnimationFrame(loop);
}

/* ---------------- 시작 ---------------- */
Promise.all([loadTextures(renderer), loadImpostors(renderer), loadRocks(renderer)]).then(async () => { const ci = COURSES.findIndex((c) => c.id === cfg.courseId); await loadCourse(ci >= 0 ? ci : 0); boot(); });
function boot() {
  cloud = initCloud({
    getLocal: localData,
    applyMerged(m) {
      Object.assign(prof, m.prof); store.set('bike2.profile', prof);
      const q = cfg.quality; Object.assign(cfg, m.cfg); store.set('bike2.cfg', cfg);
      store.set('bike2.history', m.history);
      purgeTestRides(); if (LV3 !== null && LV3 !== 'off' && (prof.xp || 0) < 80) { prof.xp = 80; store.set('bike2.profile', prof); cloud?.push(localData()); } // ?lv3: 계정 값이 덮어써도 다시 채움
      if (!prof.xpFix || window.__xpOff) { window.__xpOff = 0; recountXp(); cloud?.push(localData()); }
      if (lvMigrate()) cloud?.push(localData());
      if (!prof.bestFix) { wipeBests(); cloud?.push(localData()); if (mode === 'menu') renderMenu(); }
      applyLook(); if (q !== cfg.quality) applyQuality(); if (mode === 'menu') renderMenu();
      applyAvatar(); applyPet(); showName();
      maybeOnboard(); // 계정 자료를 맞춘 뒤에 물음 (다른 기기에서 이미 답했으면 묻지 않음)
    },
    onStatus(text, st) { if (NATIVE && !NP.FirebaseAuthentication) return; $('acctTxt').textContent = text; $('acctDot').className = 'dot ' + st; }, // 옛 껍데기(1번)는 새 버전 안내 유지
    onUser(u) {
      $('btnLogin').textContent = u ? '로그아웃' : '구글로 로그인';
      showName();
    },
  });
  if (!NATIVE || NP.FirebaseAuthentication) $('btnLogin').onclick = async () => { // 옛 껍데기는 setupNative 의 안내를 그대로 둠
    if (!cloud) return toast('로그인 기능을 불러오지 못했어요');
    try { if (cloud.user) { await cloud.logout(); toast('로그아웃했어요. 이 기기 기록은 그대로 남아요'); } else await cloud.login(); }
    catch (e) { toast('로그인 실패: ' + (e.code || e.message), 5000); }
  };
  applyLook(); applyPet(); applyTest(); renderMenu();
document.body.dataset.screen = 'menu';
if (!bt.way) $('txtSensor').textContent = '블루투스 미지원 브라우저'; else bt.resume(); /* 지난번 센서가 있으면 고르는 창 없이 다시 연결 */
if ('serviceWorker' in navigator && !NATIVE) navigator.serviceWorker.register('sw.js').catch(() => {}); // 앱은 파일이 앱 안에 있어 필요 없음
if (NATIVE) setupNative();
$('loading').remove();
requestAnimationFrame(loop);
}
window.__bike = { THREE, endRide, takePhoto, get renderer() { return renderer; }, get scene() { return scene; }, levelPop, openChars, courseIntro, get introRun() { return introRun; }, setSeason, applyDaylight, bt, BT, CSC, HR, openDiag, ride, cfg, COURSES, roadRules, openBody, openSettings, openAvatar, avCache, get course() { return course; }, get rider() { return rider; }, get camera() { return camera; }, prof, openShop, closeShop, applyPet, petThumb, thumbCache, petAlert, cornerCap, thunderOn, __step: (dt) => step(dt), get thunder() { return thunder; }, get pet() { return pet; }, setPage, get page() { return page; }, get post() { return post; }, get world() { return world; } }; // 시험용
