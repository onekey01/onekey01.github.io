// 자전거 소재 가중치 시험 (2026-12-09 무무 님: 카본과 대나무의 속도 차이 최대 4%) — 체중·파워·경사 여러 경우에서 끝 속도를 재 비교
import('../../bike/src/physics.js').then(({ stepSpeed, BIKE_PERF }) => {
  let bad = 0; const cases = []; for (const w of [45, 60, 75, 95]) for (const P of [80, 150, 250]) for (const g of [-3, 0, 3, 8, 12]) cases.push([w, P, g]);
  const vend = (m, w, P, g) => { const b = BIKE_PERF[m]; let v = 3; for (let i = 0; i < 6000; i++) v = stepSpeed(v, P * b.eff, g, w + b.kg, 0, 0.05, b.cda); return v; };
  let worst = 0, at = null, order = true;
  for (const [w, P, g] of cases) { const s = ['bamboo', 'steel', 'alu', 'ti', 'carbon'].map((m) => vend(m, w, P, g)); const d = s[4] / s[0] - 1; if (d > worst) { worst = d; at = [w, P, g]; }
    for (let i = 1; i < 5; i++) if (s[i] < s[i - 1] - 1e-9 && g > -3) order = false; }
  const ok = (c, m) => { console.log(c ? '맞음' : '틀림', m); if (!c) bad++; };
  ok(worst <= 0.04, `카본−대나무 속도 차이 최대 ${(worst * 100).toFixed(2)}% (체중 ${at[0]} kg, ${at[1]} W, 경사 ${at[2]}%) ≤ 4%`);
  ok(worst >= 0.025, '차이가 느껴질 만큼은 있음(2.5% 이상)');
  ok(order, '대나무 → 철 → 알루미늄 → 티타늄 → 카본 순서로 빨라짐');
  console.log(bad ? '틀린 것 있음' : '모두 맞음'); process.exit(bad ? 1 : 0);
});
