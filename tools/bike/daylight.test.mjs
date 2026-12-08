// 밤낮 규칙 점검 (2026-12-02 무무 님: 실제 시각 + 설정에서 바꾸기) — node 로 바로 돌림
import { sunElevation, daylight } from '../../bike/src/daylight.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('틀림!', m); } };
const seoul = [37.55, 127];
const at = (iso) => daylight('auto', new Date(iso), ...seoul);
ok(at('2026-12-02T03:00:00Z').f > 0.95, '서울 12월 낮 12시는 낮');           // KST 12:00
ok(at('2026-12-02T13:00:00Z').f < 0.05, '서울 12월 밤 10시는 밤');           // KST 22:00
ok(at('2026-12-02T08:20:00Z').warm > 0.5, '서울 12월 오후 5시 20분쯤은 노을'); // 해 지는 때(17:14쯤)
ok(at('2026-06-21T10:00:00Z').f > 0.9, '서울 6월 저녁 7시는 아직 밝음');       // 여름 해 19:57
ok(Math.abs(sunElevation(new Date('2026-06-21T03:30:00Z'), ...seoul) - 75.9) < 2, '하지 한낮 해 높이 약 76°');
ok(daylight('day', new Date('2026-12-02T13:00:00Z'), ...seoul).f === 1, '「늘 낮」은 밤에도 낮');
ok(daylight('night', new Date('2026-12-02T03:00:00Z'), ...seoul).f === 0, '「밤」은 낮에도 밤');
ok(daylight('auto', new Date('2026-12-02T13:00:00Z'), 45.05, 6.03).f > 0.5, '같은 순간 알프스(프랑스)는 낮 2시');
console.log(bad ? `실패 ${bad}` : '모두 정상'); process.exit(bad ? 1 : 0);
