// 상점 (2026-11-28 무무 님 결정): 칼로리로 번 경험치로 장비를 삼. 사도 레벨은 그대로이고 「쓸 수 있는 경험치」만 줄어듦
//  값: 색(티셔츠·반바지·자전거·헬멧 색) 50, 자전거 헬멧 200.  순수 함수만 둠(시험에서 바로 불러 씀)
//  가진 물건은 prof.items = { 물건 id: 낸 값 } 으로 저장 → 쓴 경험치 = 낸 값의 합 (기기끼리 합칠 때 물건을 합집합으로 합치면 쓴 경험치도 저절로 맞음)
import { SHIRTS, SHORTS } from './looks.js';
export const PRICE = { color: 50, helmet: 200, pet: 300 };
// 애완동물 (2026-11-28 무무 님 결정): 고양이·강아지·토끼·병아리. 레벨 3이 되면 한 마리를 선물로 고르고, 나머지는 300. 함께 다니는 것은 한 번에 한 마리
export const PET_LEVEL = 3, PET_KINDS = [{ id: 'cat', name: '고양이', emoji: '🐱' }, { id: 'dog', name: '강아지', emoji: '🐶' }, { id: 'rabbit', name: '토끼', emoji: '🐰' }, { id: 'chick', name: '병아리', emoji: '🐥' }];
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
  ...PET_KINDS.map((k) => ({ id: 'pet:' + k.id, kind: 'pet', name: k.name, color: 0x2a3340, value: k.id, price: PRICE.pet, emoji: k.emoji, level: PET_LEVEL })),
];
export const itemById = (id) => ITEMS.find((i) => i.id === id);
/** 가졌는가: 값이 0인 것은 누구나 가짐(단, needs 가 있으면 그 물건을 가져야 함), 나머지는 산 것만 */
export function owns(items, id) { const it = itemById(id); if (!it) return false; if (it.needs && !owns(items, it.needs)) return false; return it.price === 0 || (items || {})[id] !== undefined; }
export const spentOf = (items) => Object.values(items || {}).reduce((a, b) => a + (+b || 0), 0);
export const walletOf = (xp, items) => Math.max(0, Math.floor(xp || 0) - spentOf(items));
/** 사기. 되면 { ok: true, items: 새 목록 }, 안 되면 { ok: false, why } — 원래 목록은 건드리지 않음 */
export function buy(xp, items, id) {
  const it = itemById(id); if (!it) return { ok: false, why: '없는 물건이에요' };
  if (owns(items, id)) return { ok: false, why: '이미 가진 물건이에요' };
  if (it.needs && !owns(items, it.needs)) return { ok: false, why: `먼저 「${itemById(it.needs).name}」을 사야 해요` };
  if (it.level && levelOf(xp).level < it.level) return { ok: false, why: `레벨 ${it.level}부터 함께할 수 있어요` };
  const w = walletOf(xp, items); if (w < it.price) return { ok: false, why: `경험치가 ${it.price - w} 모자라요` };
  return { ok: true, items: { ...(items || {}), [id]: it.price } };
}
/** 두 기기의 물건 목록 합치기: 합집합(같은 물건은 한 번만 값을 침) */
export const mergeItems = (a, b) => ({ ...(b || {}), ...(a || {}) });
/** 레벨에 필요한 경험치 (2026-11-28 무무 님 결정): Lv 1→2 에 25, 레벨마다 +30. 레벨은 번 경험치 합계로 정하고 사도 내려가지 않음 */
export const needFor = (L) => 25 + 30 * (L - 1);
export function levelOf(xp) { let L = 1; xp = Math.max(0, xp || 0); while (xp >= needFor(L)) { xp -= needFor(L); L++; } return { level: L, into: xp, need: needFor(L) }; }
/** 레벨 3 선물: 레벨 3 이상이고 아직 안 받았으면 동물 한 마리를 값 없이 받을 수 있음 */
export const giftOpen = (xp, petGift) => levelOf(xp).level >= PET_LEVEL && !petGift;
export function claimGift(xp, items, petGift, id) {
  const it = itemById(id); if (!it || it.kind !== 'pet' || !it.value) return { ok: false, why: '선물로 받을 수 없는 물건이에요' };
  if (!giftOpen(xp, petGift)) return { ok: false, why: petGift ? '선물은 이미 받았어요' : `레벨 ${PET_LEVEL}이 되면 받을 수 있어요` };
  if (owns(items, id)) return { ok: false, why: '이미 함께하는 친구예요' };
  return { ok: true, items: { ...(items || {}), [id]: 0 }, petGift: id };
}
