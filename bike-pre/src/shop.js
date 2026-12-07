// 상점 (2026-11-28 무무 님 결정): 칼로리로 번 경험치로 장비를 삼. 사도 레벨은 그대로이고 「쓸 수 있는 경험치」만 줄어듦
//  값: 색(티셔츠·반바지·자전거·헬멧 색) 50, 자전거 헬멧 200.  순수 함수만 둠(시험에서 바로 불러 씀)
//  가진 물건은 prof.items = { 물건 id: 낸 값 } 으로 저장 → 쓴 경험치 = 낸 값의 합 (기기끼리 합칠 때 물건을 합집합으로 합치면 쓴 경험치도 저절로 맞음)
import { SHIRTS, SHORTS } from './looks.js';
export const PRICE = { color: 50, helmet: 200, pet: 300 };
// 애완동물 (2026-11-28 무무 님 결정): 레벨 3이 되면 한 마리를 선물로 고르고, 나머지는 300. 함께 다니는 것은 한 번에 한 마리
// 2026-12-05 무무 님: 「팻을 여러마리 구매할 수 있어야 하고, 라이딩 시 함께 달릴 팻 한마리를 선택」, 레벨 3 선물은 강아지·고양이 중 선택, 네모난 동물은 없앰. → 품종마다 한 물건(고양이 15 · 강아지 7)
// type: cat·dog / pack: 모델 묶음(pets/p/<pack>.bin) / tall: 키(m) / 작은 그림: pets/t/<id>.webp
const CAT = (id, name, pack) => ({ id: 'cat-' + id, name, type: 'cat', pack: 'cat_' + (pack || id), tall: 0.34 }), DOG = (id, name, tall) => ({ id: 'dog-' + id, name, type: 'dog', pack: 'dog_' + id, tall });
export const PET_LEVEL = 3, PET_KINDS = [
  CAT('Simple', '고등어 줄무늬'), CAT('Red', '치즈 줄무늬'), CAT('RedWhite', '치즈 흰 양말'), CAT('BlackWhite', '턱시도'), CAT('Black', '검은 고양이'), CAT('White', '회색 흰 양말'), CAT('Cream', '갈색 고양이'), CAT('Abyssian', '아비시니안'),
  CAT('Siamese', '샴'), CAT('Blue', '러시안 블루'), CAT('British', '브리티시 쇼트헤어'), CAT('Maine', '메인쿤'), CAT('Persian', '페르시안'), CAT('Bobtail', '밥테일'), CAT('Sphynx', '스핑크스'),
  DOG('Retriever', '리트리버', 0.6), DOG('Corgi', '코기', 0.31), DOG('Husky', '허스키', 0.62), DOG('Akita', '아키타', 0.62), DOG('JR_Terrier', '잭 러셀 테리어', 0.32), DOG('Shepherd', '셰퍼드', 0.66), DOG('Doberman', '도베르만', 0.7)];
const hex = (c) => c.toString(16).padStart(6, '0');
export const BIKE_COLORS = [ // 자전거 색 (예전 레벨 보상 → 상점으로 옮김). free: 처음부터 가진 것
  { id: 'white', name: '흰색', color: 0xf2f2f2, free: true }, { id: 'black', name: '무광 검정', color: 0x2a2a2a, matte: true, free: true }, { id: 'red', name: '레이싱 빨강', color: 0xd8262b },
  { id: 'yellow', name: '노랑', color: 0xf5c518 }, { id: 'mint', name: '민트', color: 0x3fd6b5 }, { id: 'chrome', name: '크롬 은색', color: 0xc8ced6, metal: true },
];
export const HELMET_COLORS = [{ name: '흰색', c: 0xf4f4f4, free: true }, { name: '검정', c: 0x26282c }, { name: '빨강', c: 0xd8343a }, { name: '파랑', c: 0x2f7fe0 }, { name: '노랑', c: 0xf2c230 }, { name: '분홍', c: 0xf08ab4 }];
/** 파는 물건 전체. kind: shirt·shorts·bike·helmet·hcolor / value: 입을 때 쓰는 값(색 숫자나 id) / needs: 먼저 가져야 하는 물건 */
export const ITEMS = [
  ...SHIRTS.map((s) => ({ id: 'shirt:' + hex(s.c), kind: 'shirt', name: s.name, color: s.c, value: s.c, price: PRICE.color })),
  ...SHORTS.map((s) => ({ id: 'shorts:' + hex(s.c), kind: 'shorts', name: s.name, color: s.c, value: s.c, price: PRICE.color })),
  ...BIKE_COLORS.map((b) => ({ id: 'bike:' + b.id, kind: 'bike', name: b.name, color: b.color, value: b.id, price: b.free ? 0 : PRICE.color })),
  { id: 'helmet:gourd', kind: 'helmet', name: '박 바가지', color: 0xc97a31, value: 'gourd', price: 0 },
  { id: 'helmet:road', kind: 'helmet', name: '자전거 헬멧', color: 0xf4f4f4, value: 'road', price: PRICE.helmet },
  ...HELMET_COLORS.map((h) => ({ id: 'hcolor:' + hex(h.c), kind: 'hcolor', name: h.name, color: h.c, value: h.c, price: h.free ? 0 : PRICE.color, needs: 'helmet:road' })),  { id: 'pet:none', kind: 'pet', name: '혼자 다니기', color: 0x2a3340, value: '', price: 0, emoji: '🚲' },
  ...PET_KINDS.map((k) => ({ id: 'pet:' + k.id, kind: 'pet', name: k.name, color: 0x2a3340, value: k.id, price: PRICE.pet, type: k.type, thumb: `pets/t/${k.id}.webp`, level: PET_LEVEL })),
];
/* 동물은 「한 마리씩」 가짐 (2026-12-07 무무 님: 「같은 품종 여러마리 가질 수도 있어야 해」). 가진 목록(prof.items)의 열쇠가 곧 한 마리:
   그 품종의 첫 마리는 `pet:<품종>`(전과 같음 — 이미 가진 동물은 그대로), 둘째부터는 `pet:<품종>#2`, `#3` … 함께 다니는 동물(cfg.pet)·이름(cfg.petNames)도 `<품종>#2` 처럼 마리 단위.
   두 기기에서 따로 같은 품종 둘째를 사면 합칠 때 한 마리로 겹침(값도 한 번만 침) — 드문 일이라 받아들임 */
export const petBase = (v) => String(v || '').split('#')[0];
export const itemById = (id) => ITEMS.find((i) => i.id === id) || (String(id).startsWith('pet:') ? ITEMS.find((i) => i.id === petBase(id)) : undefined);
/** 가진 동물(마리) 목록 — 산 순서대로. 값은 cfg.pet 에 넣는 꼴(`cat-Simple`, `cat-Simple#2`) */
export const petsOwned = (items) => Object.keys(items || {}).filter((k) => k.startsWith('pet:') && k !== 'pet:none' && itemById(k)).map((k) => k.slice(4));
const nextPet = (items, id) => { const b = petBase(id); if ((items || {})[b] === undefined) return b; let n = 2; while ((items || {})[`${b}#${n}`] !== undefined) n++; return `${b}#${n}`; };
/** 가졌는가: 값이 0인 것은 누구나 가짐(단, needs 가 있으면 그 물건을 가져야 함), 나머지는 산 것만 */
export function owns(items, id) { const it = itemById(id); if (!it) return false; if (it.needs && !owns(items, it.needs)) return false; return it.price === 0 || (items || {})[id] !== undefined; }
/** 쓴 경험치. 지금은 없는 물건(2026-12-05 없앤 네모난 동물 등)은 치지 않음 → 그 값은 저절로 돌아옴 */
export const spentOf = (items) => Object.entries(items || {}).reduce((a, [id, v]) => a + (itemById(id) ? +v || 0 : 0), 0);
export const walletOf = (xp, items) => Math.max(0, Math.floor(xp || 0) - spentOf(items));
/** 사기. 되면 { ok: true, items: 새 목록 }, 안 되면 { ok: false, why } — 원래 목록은 건드리지 않음 */
export function buy(xp, items, id) {
  const it = itemById(id); if (!it) return { ok: false, why: '없는 물건이에요' };
  const pet = it.kind === 'pet' && it.value; if (pet) id = nextPet(items, id); /* 동물은 같은 품종을 또 살 수 있음 — 새 마리의 열쇠로 */
  if (!pet && owns(items, id)) return { ok: false, why: '이미 가진 물건이에요' };
  if (it.needs && !owns(items, it.needs)) return { ok: false, why: `먼저 「${itemById(it.needs).name}」을 사야 해요` };
  if (it.level && levelOf(xp).level < it.level) return { ok: false, why: `레벨 ${it.level}부터 함께할 수 있어요` };
  const w = walletOf(xp, items); if (w < it.price) return { ok: false, why: `경험치가 ${it.price - w} 모자라요` };
  return { ok: true, items: { ...(items || {}), [id]: it.price }, id };
}
/** 두 기기의 물건 목록 합치기: 합집합(같은 물건은 한 번만 값을 침) */
export const mergeItems = (a, b) => ({ ...(b || {}), ...(a || {}) });
/** 레벨에 필요한 경험치 (2026-11-28 무무 님 결정): Lv 1→2 에 25, 레벨마다 +30. 레벨은 번 경험치 합계로 정하고 사도 내려가지 않음 */
export const needFor = (L) => 25 + 30 * (L - 1);
export function levelOf(xp) { let L = 1; xp = Math.max(0, xp || 0); while (xp >= needFor(L)) { xp -= needFor(L); L++; } return { level: L, into: xp, need: needFor(L) }; }
/** 레벨 3 선물: 레벨 3 이상이고 아직 안 받았으면 동물 한 마리를 값 없이 받을 수 있음 */
export const giftOpen = (xp, petGift) => levelOf(xp).level >= PET_LEVEL && !(petGift && itemById(petGift)); // 없어진 동물을 선물로 받았던 사람은 다시 고름
export function claimGift(xp, items, petGift, id) {
  const it = itemById(id); if (!it || it.kind !== 'pet' || !it.value) return { ok: false, why: '선물로 받을 수 없는 물건이에요' };
  if (!giftOpen(xp, petGift)) return { ok: false, why: petGift ? '선물은 이미 받았어요' : `레벨 ${PET_LEVEL}이 되면 받을 수 있어요` };
  id = nextPet(items, id); return { ok: true, items: { ...(items || {}), [id]: 0 }, petGift: id, id };
}
