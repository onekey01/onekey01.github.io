// 상점 (2026-11-28 무무 님 결정): 칼로리로 번 경험치로 장비를 삼. 사도 레벨은 그대로이고 「쓸 수 있는 경험치」만 줄어듦
//  값: 색(티셔츠·반바지·자전거·헬멧 색) 50, 자전거 헬멧 200.  순수 함수만 둠(시험에서 바로 불러 씀)
//  가진 물건은 prof.items = { 물건 id: 낸 값 } 으로 저장 → 쓴 경험치 = 낸 값의 합 (기기끼리 합칠 때 물건을 합집합으로 합치면 쓴 경험치도 저절로 맞음)
export const PRICE = { pet: 300 };
// 애완동물 (2026-11-28 무무 님 결정): 레벨 3이 되면 한 마리를 선물로 고르고, 나머지는 300. 함께 다니는 것은 한 번에 한 마리
// 2026-12-05 무무 님: 「팻을 여러마리 구매할 수 있어야 하고, 라이딩 시 함께 달릴 팻 한마리를 선택」, 레벨 3 선물은 강아지·고양이 중 선택, 네모난 동물은 없앰. → 품종마다 한 물건(고양이 9 · 강아지 7, 2026-12-09)
// type: cat·dog / pack: 모델 묶음(pets/p/<pack>.bin) / tall: 키(m) / 작은 그림: pets/t/<id>.webp
const CAT = (id, name, pack) => ({ id: 'cat-' + id, name, type: 'cat', pack: 'cat_' + (pack || id), tall: 0.34 }), DOG = (id, name, tall) => ({ id: 'dog-' + id, name, type: 'dog', pack: 'dog_' + id, tall });
/* 2026-12-09 무무 님: 「고양이도 강아지와 같이 품종별로만」 — 고등어 줄무늬·치즈 줄무늬·치즈 흰 양말·턱시도·검은 고양이·회색 흰 양말·갈색 고양이는 무늬·색 고르기가 생겨 필요 없어짐 → 「코리안 숏헤어」(기본 고양이 모델) 하나로.
   이미 데려온 그 7종 마리는 코리안 숏헤어가 됨(무무 님 결정) — 열쇠(pet:cat-Red#2 등)는 그대로 두고 품종만 바꿔 읽음(PET_ALIAS): 기기끼리 합쳐도 옛 열쇠가 다시 생기지 않고 쓴 경험치도 그대로 */
export const PET_ALIAS = { 'cat-Simple': 'cat-Korean', 'cat-Red': 'cat-Korean', 'cat-RedWhite': 'cat-Korean', 'cat-BlackWhite': 'cat-Korean', 'cat-Black': 'cat-Korean', 'cat-White': 'cat-Korean', 'cat-Cream': 'cat-Korean' };
export const PET_LEVEL = 3, PET_KINDS = [
  CAT('Korean', '코리안 숏헤어', 'Simple'), CAT('Abyssian', '아비시니안'),
  CAT('Siamese', '샴'), CAT('Blue', '러시안 블루'), CAT('British', '브리티시 쇼트헤어'), CAT('Maine', '메인쿤'), CAT('Persian', '페르시안'), CAT('Bobtail', '밥테일'), CAT('Sphynx', '스핑크스'),
  DOG('Retriever', '리트리버', 0.6), DOG('Corgi', '코기', 0.31), DOG('Husky', '허스키', 0.62), DOG('Akita', '아키타', 0.62), DOG('JR_Terrier', '잭 러셀 테리어', 0.32), DOG('Shepherd', '셰퍼드', 0.66), DOG('Doberman', '도베르만', 0.7)];
/* 아이템샵 (2026-12-08 무무 님): 「상의, 하의 장갑, 신발, 헬멧, 고글 이렇게 구분 … 순서는 머리 위에서 아래로」, 「아이템의 색상은 랜덤, 단 경험치를 모아 색상 커스텀」,
   자전거는 소재(대나무·철·알루미늄·티타늄·카본) — 기본 대나무(녹색), 소재는 모양만 다름. 색: 살 때 한 번 무작위, 인벤토리에서 색표로 직접 골라 한 번에 50.
   전에 산 색 물건(티셔츠·반바지·자전거·헬멧 색)은 목록에서 빠져 쓴 경험치가 저절로 돌아옴(spentOf 는 없는 물건을 치지 않음). 자전거 헬멧(helmet:road)은 그대로 가짐.
   ▶ 새 아이템은 아래 GEAR 에 한 줄 더하면 됨(무무 님: 「앞으로 하나씩 아이디어 생길때마다 추가」) — 모양(3D)은 avatar.js / rider.js 에서 value 로 그림 */
export const SLOTS = [['helmet', '⛑️ 헬멧'], ['goggle', '🥽 고글'], ['top', '👕 상의'], ['glove', '🧤 장갑'], ['bottom', '🩳 하의'], ['shoe', '👟 신발'], ['bike', '🚲 자전거']];
export const PAINT = 50; // 색 바꾸기 한 번
export const PALETTE = [{ n: '흰색', c: 0xf4f4f4 }, { n: '검정', c: 0x26282c }, { n: '회색', c: 0x8a9099 }, { n: '빨강', c: 0xd8343a }, { n: '주황', c: 0xf07a2a }, { n: '노랑', c: 0xf2c230 }, { n: '연두', c: 0x8bc34a }, { n: '초록', c: 0x2e9d57 },
  { n: '민트', c: 0x3fd6b5 }, { n: '하늘', c: 0x5ab4f0 }, { n: '파랑', c: 0x2f6fe0 }, { n: '남색', c: 0x26346b }, { n: '보라', c: 0x8a4fd8 }, { n: '분홍', c: 0xf08ab4 }, { n: '갈색', c: 0x8a5a34 }, { n: '베이지', c: 0xd9c39a }];
export const randomColor = () => PALETTE[Math.floor(Math.random() * PALETTE.length)].c;
/** slot: 칸 / value: 입을 때 쓰는 값 / price 0 = 처음부터 가짐 / noColor: 색이 없음 / fixColor: 색을 바꿀 수 없음 / defColor: 처음 색 / emoji: 상점 그림 */
export const GEAR = [
  { id: 'helmet:gourd', slot: 'helmet', name: '박 바가지', value: 'gourd', price: 0, fixColor: 0xc97a31, emoji: '🥣' },
  { id: 'helmet:road', slot: 'helmet', name: '자전거 헬멧', value: 'road', price: 200, emoji: '⛑️' },
  { id: 'goggle:none', slot: 'goggle', name: '쓰지 않음', value: 'none', price: 0, noColor: true, emoji: '🙂' },
  { id: 'goggle:sport', slot: 'goggle', name: '스포츠 고글', value: 'sport', price: 150, emoji: '🥽' },
  { id: 'goggle:sun', slot: 'goggle', name: '선글라스', value: 'sun', price: 150, emoji: '🕶️' },
  { id: 'top:tee', slot: 'top', name: '반팔 티', value: 'tee', price: 0, emoji: '👕' },
  { id: 'top:jersey', slot: 'top', name: '사이클 저지', value: 'jersey', price: 150, emoji: '🎽' },
  { id: 'glove:none', slot: 'glove', name: '끼지 않음', value: 'none', price: 0, noColor: true, emoji: '✋' },
  { id: 'glove:half', slot: 'glove', name: '반장갑', value: 'half', price: 100, emoji: '🧤' },
  { id: 'glove:long', slot: 'glove', name: '긴장갑', value: 'long', price: 120, emoji: '🧤' },
  { id: 'bottom:shorts', slot: 'bottom', name: '반바지', value: 'shorts', price: 0, emoji: '🩳' },
  { id: 'bottom:bib', slot: 'bottom', name: '빕숏', value: 'bib', price: 150, emoji: '🩳' },
  { id: 'shoe:gomusin', slot: 'shoe', name: '검정 고무신', value: 'gomusin', price: 0, fixColor: 0x1a1a1c, emoji: '🥿' }, /* 2026-12-09 무무 님: 기본 신발 */
  { id: 'shoe:sneaker', slot: 'shoe', name: '운동화', value: 'sneaker', price: 80, emoji: '👟' }, /* 2026-12-09 무무 님: 아이템샵에서 판매(값 80 은 Claude 제안) */
  { id: 'shoe:cleat', slot: 'shoe', name: '클릿 슈즈', value: 'cleat', price: 150, emoji: '👞' },
  { id: 'bike:bamboo', slot: 'bike', name: '대나무 자전거', value: 'bamboo', price: 0, defColor: 0x6fae3e, emoji: '🎋' },
  { id: 'bike:steel', slot: 'bike', name: '철 자전거', value: 'steel', price: 300, emoji: '🚲' },
  { id: 'bike:alu', slot: 'bike', name: '알루미늄 자전거', value: 'alu', price: 600, emoji: '🚲' },
  { id: 'bike:ti', slot: 'bike', name: '티타늄 자전거', value: 'ti', price: 1000, emoji: '🚲' },
  { id: 'bike:carbon', slot: 'bike', name: '카본 자전거', value: 'carbon', price: 1500, emoji: '🚲' },
];
export const GEAR_DEFAULT = { helmet: 'gourd', goggle: 'none', top: 'tee', glove: 'none', bottom: 'shorts', shoe: 'gomusin' };
/** 파는 물건 전체. 아이템은 kind = slot. 동물은 kind: 'pet' */
export const ITEMS = [
  ...GEAR.map((g) => ({ ...g, kind: g.slot })),
  { id: 'pet:none', kind: 'pet', name: '혼자 다니기', color: 0x2a3340, value: '', price: 0 },
  ...PET_KINDS.map((k) => ({ id: 'pet:' + k.id, kind: 'pet', name: k.name, color: 0x2a3340, value: k.id, price: PRICE.pet, type: k.type, thumb: `pets/t/${k.id}.webp`, level: PET_LEVEL })),
];
/* 동물은 「한 마리씩」 가짐 (2026-12-07 무무 님: 「같은 품종 여러마리 가질 수도 있어야 해」). 가진 목록(prof.items)의 열쇠가 곧 한 마리:
   그 품종의 첫 마리는 `pet:<품종>`(전과 같음 — 이미 가진 동물은 그대로), 둘째부터는 `pet:<품종>#2`, `#3` … 함께 다니는 동물(cfg.pet)·이름(cfg.petNames)도 `<품종>#2` 처럼 마리 단위.
   두 기기에서 따로 같은 품종 둘째를 사면 합칠 때 한 마리로 겹침(값도 한 번만 침) — 드문 일이라 받아들임 */
export const petBase = (v) => { const b = String(v || '').split('#')[0], pre = b.startsWith('pet:') ? 'pet:' : '', k = b.slice(pre.length); return pre + (PET_ALIAS[k] || k); };
export const itemById = (id) => ITEMS.find((i) => i.id === id) || (String(id).startsWith('paint:') ? { id, kind: 'paint', price: PAINT } : undefined) || /* paint:<시각> = 색 바꾸기에 낸 값(기기끼리 합쳐도 겹치지 않게 열쇠마다 하나) */ (String(id).startsWith('pet:') ? ITEMS.find((i) => i.id === petBase(id)) : undefined);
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
/* 레벨 규칙 2 (2026-12-21 무무 님 「초반은 빠르게, 뒤로 갈수록 느리게」 — 3→4레벨이 남산 업힐 1시간에 올라 너무 빠름):
   다음 레벨까지 25 + 30k + 5k² (k = 지금 레벨 − 1). 한 시간 600 kcal(경험치 60) 어림으로 Lv4 약 3시간, Lv10 약 39시간, Lv20 약 270시간.
   예전 규칙(25 + 30k)으로 이미 오른 레벨은 지켜 줌(무무 님 「지금 레벨은 지켜 주기」): 바꿀 때 한 번 레벨 보정치(lvBonus)를 정해 레벨 계산에만 더함 — 지갑(경험치)은 그대로 */
export const needFor = (L) => { const k = L - 1; return 25 + 30 * k + 5 * k * k; };
const needForOld = (L) => 25 + 30 * (L - 1);
let LV_BONUS = 0;
export const setLevelBonus = (b) => { LV_BONUS = Math.max(0, b || 0); };
/** 예전 규칙의 레벨을 새 규칙에서도 지키려면 더해야 할 경험치 (0 이면 그대로도 같거나 높음) */
export function levelBonusFor(xp) { let L = 1, x = Math.max(0, xp || 0); while (x >= needForOld(L)) { x -= needForOld(L); L++; } let cum = 0; for (let i = 1; i < L; i++) cum += needFor(i); return Math.max(0, cum - Math.max(0, xp || 0)); }
export function levelOf(xp) { let L = 1; xp = Math.max(0, xp || 0) + LV_BONUS; while (xp >= needFor(L)) { xp -= needFor(L); L++; } return { level: L, into: xp, need: needFor(L) }; }
/** 레벨 3 선물: 레벨 3 이상이고 아직 안 받았으면 동물 한 마리를 값 없이 받을 수 있음 */
export const giftOpen = (xp, petGift) => levelOf(xp).level >= PET_LEVEL && !(petGift && itemById(petGift)); // 없어진 동물을 선물로 받았던 사람은 다시 고름
export function claimGift(xp, items, petGift, id) {
  const it = itemById(id); if (!it || it.kind !== 'pet' || !it.value) return { ok: false, why: '선물로 받을 수 없는 물건이에요' };
  if (!giftOpen(xp, petGift)) return { ok: false, why: petGift ? '선물은 이미 받았어요' : `레벨 ${PET_LEVEL}이 되면 받을 수 있어요` };
  id = nextPet(items, id); return { ok: true, items: { ...(items || {}), [id]: 0 }, petGift: id, id };
}
