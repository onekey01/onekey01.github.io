// 계절 규칙 점검 (2026-12-02). 날짜 → 계절, 남반구 반대
import { seasonOf, setSeason, SEASON_U, GROUND_U, KIND } from '../../bike/src/impostor.js';
const fail = [], ok = (c, m) => { if (!c) fail.push(m); else console.log('정상', m); };
const d = (m, day = 15) => new Date(2026, m - 1, day);
setSeason('autumn');
const c = SEASON_U.broad.col.value[KIND.maple];
/* 절기 기준(2026-12-05): 봄 춘분 · 여름 입하 · 가을 한로 · 겨울 소설 */
ok(seasonOf(d(3, 19)) === 'winter' && seasonOf(d(3, 22)) === 'spring', '춘분(3/20~21) 지나면 봄');
ok(seasonOf(d(5, 4)) === 'spring' && seasonOf(d(5, 7)) === 'summer', '입하(5/5~6) 지나면 여름');
ok(seasonOf(d(10, 6)) === 'summer' && seasonOf(d(10, 10)) === 'autumn', '한로(10/8~9) 지나면 가을');
ok(seasonOf(d(11, 20)) === 'autumn' && seasonOf(d(11, 24)) === 'winter', '소설(11/22~23) 지나면 겨울');
ok(seasonOf(d(12, 5)) === 'winter' && seasonOf(d(1, 15)) === 'winter' && seasonOf(d(7, 15)) === 'summer' && seasonOf(d(4, 10)) === 'spring', '한겨울·한여름·4월');
ok(seasonOf(d(7, 15), -30) === 'winter' && seasonOf(d(1, 15), -30) === 'summer', '남반구는 반대');
ok(c.x > 1 && c.y < 0.1 && SEASON_U.broad.amt.value[KIND.maple] >= 1.15, '가을 단풍나무는 전부 새빨갛게(덜 물든 나무 없음)');
ok(GROUND_U.amt.value >= 0.75, '가을엔 바닥 항공사진 숲도 단풍색');
setSeason('winter');
ok(SEASON_U.conif.keep.value[0] === 1 && SEASON_U.shrub.keep.value[KIND.forsythia] === 0, '겨울: 소나무는 그대로, 개나리는 잎이 짐 (활엽수는 잎 진 나무 사진판으로 바뀜)');
ok(GROUND_U.snow.value === 0, '겨울 바닥에 눈 얼룩 없음 (2026-12-02 무무 님: 회색 맨바닥으로 보였음 — 눈은 날씨가 눈일 때만)');
ok(setSeason('없는계절') === 'summer', '모르는 계절 이름은 여름으로');
if (fail.length) { console.log('실패', fail.length, fail); process.exit(1); } else console.log('모두 정상');
