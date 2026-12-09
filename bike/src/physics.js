// 가상 속도 계산 (순수 함수: 화면·전역 상태 없이 시험할 수 있게 분리)
// 미는 힘 = 파워 ÷ 속도. 속도가 0에 가까우면 힘이 무한대가 되므로 0.15 m/s 아래는 0.15로 보고, 최대 1,200 N으로 제한.
// ※ 0.6으로 두었을 때도 저항 1~3단계(70~110 W)로 15%를 오르면 버틸 속도가 0.6 아래라 0.0으로 멈췄음 (2026-11-26 남산 3.97 km 제보)
// ※ 예전엔 2 m/s 아래를 2로 봐서, 가파른 오르막(9~10% 이상)에서 힘이 모자라 속도가 0까지 떨어져 멈췄음 (2026-11-26 무무 님 제보)
export const V_MIN_DRIVE = 0.15, F_MAX = 1200;
export function driveForce(power, v) { return power <= 0 ? 0 : Math.min(F_MAX, power / Math.max(v, V_MIN_DRIVE)); }

/** v(m/s), power(W), grade(%), mass(kg, 사람+자전거), head(맞바람 m/s, 뒷바람은 음수), dt(초) → 새 속도 */
export function stepSpeed(v, power, grade, mass, head, dt, cda = 0.34) {
  const g = 9.81, th = Math.atan(grade / 100), va = v + head;
  const fGrav = mass * g * Math.sin(th), fRoll = mass * g * 0.0045 * Math.cos(th), fAir = 0.5 * 1.2 * cda * va * Math.abs(va);
  let nv = Math.max(0, v + ((driveForce(power, v) - fGrav - fRoll * Math.sign(v || 1) - fAir) / (mass + 2)) * dt);
  if (nv < 0.05 && power === 0 && grade >= 0) nv = 0;
  return Math.min(nv, 25);
}

/** 자전거 소재별 성능 (2026-12-09 무무 님: 단계별로 값이 오르니 가중치 — 무게(경사·구름)·공기 저항·구동계 저항 셋 다, 가장 좋은 카본과 기본 대나무의 속도 차이 최대 4%)
 *  kg = 자전거 무게(사람 무게에 더함 → 오르막·구름 저항), cda = 공기 저항 면적(m²), eff = 구동계로 바퀴에 전해지는 몫(대나무 기준 1).
 *  앱 안의 속도에만 영향 — 실제 기구의 부하는 그대로. 체중 50 kg·8% 오르막에서도 카본이 4% 를 넘지 않게 맞춤(tools/bike/bikeperf.test.js) */
export const BIKE_PERF = {
  bamboo: { kg: 9.0, cda: 0.340, eff: 1.000 },
  steel: { kg: 8.6, cda: 0.338, eff: 1.002 },
  alu: { kg: 8.2, cda: 0.336, eff: 1.004 },
  ti: { kg: 7.9, cda: 0.334, eff: 1.006 },
  carbon: { kg: 7.6, cda: 0.331, eff: 1.008 },
};
