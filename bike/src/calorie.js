// 소모 칼로리 계산 (순수 함수 — 화면·전역 상태 없이 시험할 수 있게 분리). 결정 기록: tools/bike/PLAN-profile.md 「칼로리」
// · 심박이 들어오면 Keytel 공식(심박·체중·나이·성별)  · 심박이 없으면 회전수로 추정한 힘(1 kJ ≈ 1 kcal, 사람 몸의 효율 약 24%)  · 어느 쪽이든 기초대사량보다 작지는 않게
// · 신체정보를 비운 사람은 평균값으로 계산하고 「추정」 표시
export const AVG = { weight: 70, height: 170, age: 40 }; // 건너뛴 사람에게 쓰는 평균값 (Claude 판단 — 무무 님이 정한 숫자가 아님)

/** 설정값 → 계산에 쓸 몸 정보. est = 하나라도 평균값을 썼는가 */
export function bodyOf(cfg, year = new Date().getFullYear()) {
  const w = cfg.weightSet ? +cfg.weight : null, h = +cfg.height || null, a = cfg.birthYear ? year - cfg.birthYear : null, sex = cfg.sex === 'm' || cfg.sex === 'f' ? cfg.sex : null;
  return { weight: w || AVG.weight, height: h || AVG.height, age: a && a > 5 && a < 110 ? a : AVG.age, sex, est: !(w && h && a && sex) };
}
/** Keytel(2005) 심박 기반 소모 칼로리, kcal/분. 성별을 모르면 남녀 식의 평균 */
export function keytelPerMin(hr, b) {
  const m = (-55.0969 + 0.6309 * hr + 0.1988 * b.weight + 0.2017 * b.age) / 4.184, f = (-20.4022 + 0.4472 * hr - 0.1263 * b.weight + 0.074 * b.age) / 4.184;
  return b.sex === 'm' ? m : b.sex === 'f' ? f : (m + f) / 2;
}
/** 기초대사량(Mifflin-St Jeor), kcal/분 */
export function bmrPerMin(b) { return (10 * b.weight + 6.25 * b.height - 5 * b.age + (b.sex === 'm' ? 5 : b.sex === 'f' ? -161 : -78)) / 1440; }
/** 지금 순간의 소모 속도. hr = 심박(없으면 null), power = 회전수로 추정한 힘(W) → { perMin: kcal/분, est: 추정인가 } */
export function kcalRate(hr, power, b) {
  const floor = bmrPerMin(b);
  if (hr) return { perMin: Math.max(keytelPerMin(hr, b), floor), est: b.est };
  return { perMin: Math.max((power * 60) / 1000, floor), est: true };
}
/** 경험치 (2026-11-28 무무 님 결정): 10 kcal = 1 경험치 */
export const KCAL_PER_XP = 10, FIRST_FINISH_XP = 30;
export const xpFromKcal = (kcal) => Math.floor(kcal / KCAL_PER_XP);
