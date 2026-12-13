// 심박 구간 (2026-12-13 무무 님: 「심박수에 따른 zone 구간을 실시간으로 표시」, 기준은 무무 님이 고른 여유심박(카르보넨) 방식)
// 경계 = 안정시 심박 + 비율 × (최대 심박 − 안정시 심박), 비율 50·60·70·80·90 %. 이름은 삼성 헬스와 같게.
// 최대 심박 = 220 − 나이(태어난 해가 없으면 40세로 봄), 안정시 심박 = 설정 값(없으면 60) — 기본값 40세·60 은 Claude 판단.
export const ZONES = [
  { z: 1, name: '저강도 운동', short: '저강도', color: '#3d9bff' },
  { z: 2, name: '체중 조절 운동', short: '체중 조절', color: '#4cd137' },
  { z: 3, name: '유산소', short: '유산소', color: '#ffd23f' },
  { z: 4, name: '무산소 운동', short: '무산소', color: '#ff8a1f' },
  { z: 5, name: '최대', short: '최대', color: '#ff3b3b' },
];
const P = [0.5, 0.6, 0.7, 0.8, 0.9];

export function hrBase(cfg) {
  const age = cfg.birthYear ? new Date().getFullYear() - cfg.birthYear : 40;
  const max = Math.round(220 - age), rest = Math.round(cfg.hrRest || 60);
  return { max, rest, age, restSet: !!cfg.hrRest, ageSet: !!cfg.birthYear };
}
/** 구간 경계 [Z1 아래, Z2 아래, …, Z5 아래, 최대] (bpm) */
export function zoneBounds(cfg) { const { max, rest } = hrBase(cfg); return [...P.map((p) => Math.round(rest + p * (max - rest))), max]; }
/** 지금 심박의 구간 번호: 0 = Z1 아래(쉬는 중), 1~5 */
export function zoneOf(hr, cfg) { const b = zoneBounds(cfg); let z = 0; for (let i = 0; i < 5; i++) if (hr >= b[i]) z = i + 1; return z; }
