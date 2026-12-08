// 칼로리·경험치 계산 점검 (2026-11-28). 실행: node tools/bike/calorie.test.mjs
import { bodyOf, keytelPerMin, bmrPerMin, kcalRate, xpFromKcal, FIRST_FINISH_XP } from '../../bike/src/calorie.js';
const fail = [], near = (a, b, tol, name) => { if (Math.abs(a - b) > tol) fail.push(`${name}: ${a.toFixed(3)} (기대 ${b})`); else console.log('정상', name, a.toFixed(2)); };
const man = bodyOf({ weight: 75, weightSet: true, height: 175, birthYear: 1988, sex: 'm' }, 2026), woman = bodyOf({ weight: 58, weightSet: true, height: 162, birthYear: 1990, sex: 'f' }, 2026), none = bodyOf({ weight: 70 }, 2026);
if (man.est || woman.est || !none.est) fail.push('추정 표시: 다 적은 사람은 추정 아님, 비운 사람은 추정이어야 함');
if (man.age !== 38) fail.push('나이 계산');
// 손으로 계산한 값: 남 75kg 38세 심박 140 → (-55.0969 + 88.326 + 14.91 + 7.6646)/4.184 = 13.34 kcal/분
near(keytelPerMin(140, man), 13.34, 0.02, 'Keytel 남 140bpm kcal/분');
// 여 58kg 36세 심박 140 → (-20.4022 + 62.608 - 7.3254 + 2.664)/4.184 = 8.97
near(keytelPerMin(140, woman), 8.97, 0.02, 'Keytel 여 140bpm kcal/분');
// 기초대사량 남: (750 + 1093.75 - 190 + 5)/1440 = 1.152
near(bmrPerMin(man), 1.152, 0.005, '기초대사량 남 kcal/분');
near(kcalRate(null, 153, man).perMin, 9.18, 0.01, '심박 없음 153 W kcal/분'); // 153 W × 60 / 1000
if (!kcalRate(null, 153, man).est) fail.push('심박이 없으면 추정 표시');
if (kcalRate(140, 0, man).est) fail.push('심박 + 신체정보 다 있으면 추정 아님');
if (kcalRate(60, 0, man).perMin < bmrPerMin(man) - 1e-9 || kcalRate(null, 0, none).perMin < bmrPerMin(none) - 1e-9) fail.push('기초대사량보다 작아짐');
if (xpFromKcal(9.9) !== 0 || xpFromKcal(10) !== 1 || xpFromKcal(254) !== 25) fail.push('10 kcal = 1 경험치');
if (FIRST_FINISH_XP !== 30) fail.push('첫 완주 보너스는 30');
console.log(fail.length ? '실패\n' + fail.join('\n') : '모두 정상'); process.exit(fail.length ? 1 : 0);
