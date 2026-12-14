// 상점·레벨 규칙 점검 (2026-11-28). 실행: cd tools/bike && esbuild shop.test.mjs --bundle --platform=node --format=esm --outfile=/tmp/shop.mjs && node /tmp/shop.mjs
import { ITEMS, PRICE, PET_KINDS, owns, buy, walletOf, spentOf, mergeItems, levelOf, needFor, itemById, giftOpen, claimGift, petsOwned, petBase } from '../../bike/src/shop.js';
const fail = [], ok = (c, m) => { if (!c) fail.push(m); else console.log('정상', m); };
ok(PRICE.color === 50 && PRICE.helmet === 200, '값: 색 50, 헬멧 200');
ok(ITEMS.filter((i) => i.kind === 'shirt' || i.kind === 'shorts').every((i) => i.price === 50), '티셔츠·반바지 색은 모두 50');
ok(itemById('helmet:road').price === 200 && itemById('helmet:gourd').price === 0, '자전거 헬멧 200, 박 바가지는 처음부터 가짐');
ok(new Set(ITEMS.map((i) => i.id)).size === ITEMS.length, '물건 id가 겹치지 않음');
ok(owns({}, 'bike:white') && owns({}, 'helmet:gourd') && !owns({}, 'bike:red') && !owns({}, 'helmet:road'), '처음 가진 것: 흰 자전거·박 바가지');
ok(!owns({}, 'hcolor:f4f4f4') && owns({ 'helmet:road': 200 }, 'hcolor:f4f4f4'), '헬멧 흰색은 헬멧을 사야 따라옴');
let r = buy(40, {}, 'bike:red'); ok(!r.ok && /10 모자라/.test(r.why), '경험치가 모자라면 못 삼: ' + r.why);
r = buy(260, {}, 'bike:red'); ok(r.ok && walletOf(260, r.items) === 210, '색을 사면 쓸 수 있는 경험치 260 → 210');
const it2 = buy(260, r.items, 'helmet:road'); ok(it2.ok && walletOf(260, it2.items) === 10 && spentOf(it2.items) === 250, '헬멧까지 사면 10 남음');
ok(!buy(260, it2.items, 'bike:red').ok, '가진 것은 다시 못 삼');
ok(!buy(999, {}, 'hcolor:26282c').ok && buy(999, { 'helmet:road': 200 }, 'hcolor:26282c').ok, '헬멧 색은 헬멧을 먼저 사야 함');
ok(levelOf(260).level === levelOf(260 - 0).level && levelOf(260).level === 4, '사도 레벨은 그대로 (번 경험치 260 = Lv 4)');
ok(needFor(1) === 25 && needFor(2) === 55 && needFor(5) === 145, '레벨에 필요한 경험치: 25, 55, 85, …');
ok(levelOf(24).level === 1 && levelOf(25).level === 2 && levelOf(79).level === 2 && levelOf(80).level === 3, '25에서 Lv 2, 80에서 Lv 3');
const m = mergeItems({ 'bike:red': 50 }, { 'helmet:road': 200, 'bike:red': 50 }); ok(spentOf(m) === 250 && Object.keys(m).length === 2, '기기끼리 합치면 합집합, 같은 물건은 한 번만');
// 애완동물: 네 종류, 300, 레벨 3부터, 레벨 3 선물 한 마리
ok(PET_KINDS.filter((k) => k.type === 'cat').length === 15 && PET_KINDS.filter((k) => k.type === 'dog').length === 7 && ITEMS.filter((i) => i.kind === 'pet' && i.value).every((i) => i.price === 300 && i.thumb), '고양이 15 · 강아지 7, 값 300');
ok(spentOf({ 'pet:rabbit': 300, 'pet:cat-Simple': 300 }) === 300 && walletOf(700, { 'pet:rabbit': 300 }) === 700, '없앤 네모난 동물 값은 저절로 돌아옴');
ok(giftOpen(80, 'pet:chick') && !giftOpen(80, 'pet:cat-Simple'), '없앤 동물을 선물로 받았던 사람은 다시 고름');
ok(!buy(79, {}, 'pet:cat-Simple').ok && /레벨 3/.test(buy(79, {}, 'pet:cat-Simple').why), '레벨 2(경험치 79)에서는 동물을 못 삼: ' + buy(79, {}, 'pet:cat-Simple').why);
ok(!giftOpen(79, null) && giftOpen(80, null) && !giftOpen(500, 'pet:cat-Simple'), '선물은 레벨 3(경험치 80)부터, 한 번만');
const gft = claimGift(80, {}, null, 'pet:dog-Corgi'); ok(gft.ok && gft.items['pet:dog-Corgi'] === 0 && gft.petGift === 'pet:dog-Corgi' && walletOf(80, gft.items) === 80, '선물로 받으면 경험치가 줄지 않음');
ok(!claimGift(80, gft.items, gft.petGift, 'pet:cat-Simple').ok && !claimGift(80, {}, null, 'bike:red').ok && !claimGift(80, {}, null, 'pet:none').ok, '선물은 동물 한 마리만');
ok(!buy(200, gft.items, 'pet:cat-Simple').ok && buy(380, gft.items, 'pet:cat-Simple').ok && walletOf(380, buy(380, gft.items, 'pet:cat-Simple').items) === 80, '두 번째 동물은 300');
ok(owns({}, 'pet:none'), '「혼자 다니기」는 언제나 고를 수 있음');
{ const a = buy(1000, {}, 'pet:cat-Simple'), b = buy(1000, a.items, 'pet:cat-Simple'), c = buy(1000, b.items, 'pet:cat-Simple');
  ok(a.id === 'pet:cat-Simple' && b.ok && b.id === 'pet:cat-Simple#2' && c.id === 'pet:cat-Simple#3' && spentOf(c.items) === 900 && petsOwned(c.items).join() === 'cat-Simple,cat-Simple#2,cat-Simple#3' && itemById('pet:cat-Simple#3').name === '고등어 줄무늬' && petBase('cat-Simple#3') === 'cat-Simple', '같은 품종을 여러 마리 삼: 열쇠 #2·#3, 값은 마리마다 300');
  /* 2026-12-14: 12-09 에 cat-Simple 이 코리안 숏헤어로 바뀌어(없앤 품종 선물은 다시 열림) 이 줄만 실패했음 → 지금 있는 품종으로 */
  const k1 = buy(1000, {}, 'pet:cat-Korean'), g = claimGift(80, k1.items, null, 'pet:cat-Korean'); ok(g.ok && g.petGift === 'pet:cat-Korean#2' && g.items['pet:cat-Korean#2'] === 0 && !giftOpen(80, g.petGift), '이미 가진 품종도 선물로 한 마리 더 받을 수 있음'); }
console.log(fail.length ? '실패\n' + fail.join('\n') : '모두 정상'); process.exit(fail.length ? 1 : 0);
