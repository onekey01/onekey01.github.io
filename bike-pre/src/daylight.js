// 밤낮 (2026-12-02 무무 님 결정: 「실제 시각 + 설정에서 바꾸기」, 밤은 「길은 잘 보이는 밤」)
// 그 코스 위치의 해 높이를 지금 시각으로 계산해 밝기를 정함. 설정 cfg.daytime: 'auto'(기본) | 'day' | 'dusk' | 'night'
// 돌려주는 것: { f: 0(밤)~1(낮), warm: 0~1(해 뜰·질 무렵 붉은 기), elev: 해 높이(도) }
const rad = Math.PI / 180;
/** 해 높이(도). 균시차는 무시(최대 16분 차이 — 화면 밝기에는 영향 없음) */
export function sunElevation(date, lat, lon) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0), n = (date.getTime() - start) / 864e5;
  const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (n + 10));
  const solar = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600 + lon / 15, H = 15 * (solar - 12);
  return Math.asin(Math.sin(lat * rad) * Math.sin(decl * rad) + Math.cos(lat * rad) * Math.cos(decl * rad) * Math.cos(H * rad)) / rad;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const fromElevation = (elev) => ({ f: sm(-7, 5, elev), warm: Math.max(0, 1 - Math.abs(elev - 1.5) / 9), elev }); // 해가 -7° 아래면 밤, 5° 위면 낮 (그 사이가 박명·노을)
export function daylight(mode, date, lat, lon) {
  if (mode === 'day') return { f: 1, warm: 0, elev: 45 };
  if (mode === 'dusk') return fromElevation(-1.5);
  if (mode === 'night') return { f: 0, warm: 0, elev: -30 };
  return fromElevation(sunElevation(date, lat, lon));
}

/** 밤 정도(0 낮 ~ 1 밤): 건물 창 불빛 셰이더가 함께 봄 — world.setDaylight 가 맞춤 */
export const NIGHT = { value: 0 };
