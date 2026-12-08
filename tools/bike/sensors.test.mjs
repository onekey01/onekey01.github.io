// 센서 신호 해석 점검 (2026-11-29): 케이던스·속도(CSC)·심박 꾸러미를 가짜로 만들어 숫자가 맞게 나오는지 본다
// 사용: NODE_PATH=/home/claude/t/node_modules /home/claude/t/node_modules/.bin/esbuild tools/bike/sensors.test.mjs --bundle --platform=node --format=esm --outfile=/tmp/sensors.mjs && node /tmp/sensors.mjs
import { CSC, parseCsc, parseHr, sensorCadence, hexToDv, GATT } from '../../bike/src/sensors.js';
let bad = 0; const ok = (c, m) => { console.log(c ? '맞음' : '틀림!', m); if (!c) bad++; };
const hex = (bytes) => bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');
const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const crank = (revs, t) => hexToDv(hex([2, ...u16(revs), ...u16(t)]));
const both = (w, wt, c, ct) => hexToDv(hex([3, ...u32(w), ...u16(wt), ...u16(c), ...u16(ct)]));
const reset = () => Object.assign(CSC, { prevWheel: null, prevCrank: null, lastWheelMove: 0, lastCrankMove: 0, wheelRpm: 0, crankRpm: 0, hasCrank: false, hasWheel: false, wheelTotal: 0 });

ok(GATT.sensor.svc === '00001816-0000-1000-8000-00805f9b34fb' && GATT.hr.ch === '00002a37-0000-1000-8000-00805f9b34fb', '표준 번호(케이던스 1816, 심박 측정 2a37)');
ok(hexToDv('02 0a 00 ff 03').byteLength === 5 && hexToDv('020a00ff03').getUint8(3) === 255 && hexToDv('').byteLength === 0, '앱이 주는 16진 글자를 바이트로 바꿈 (띄어쓰기 있든 없든)');

// 페달 90 회/분: 한 바퀴 0.667초 = 683 단위(1/1024초)
reset(); let t = 1000, r = 10, now = 1000;
for (let i = 0; i < 12; i++) { parseCsc(crank(r, t), now); r += 1; t = (t + 683) % 65536; now += 667; }
ok(Math.abs(CSC.crankRpm - 90) < 1 && CSC.hasCrank && !CSC.hasWheel, `페달 신호만 오는 센서: 90 회/분 → ${CSC.crankRpm.toFixed(1)}`);
ok(Math.abs(sensorCadence(now, 3) - 90) < 1, '페달 신호가 있으면 비율과 관계없이 그대로 씀');
ok(sensorCadence(now + 3000, 3) === 0, '2.5초 넘게 신호가 없으면 0 (멈춘 것으로 봄)');

// 시간·회전 수가 한 바퀴 돌아 0으로 돌아가는 경우
reset(); t = 65000; r = 65530; now = 0;
for (let i = 0; i < 14; i++) { parseCsc(crank(r, t), now); r = (r + 1) % 65536; t = (t + 1024) % 65536; now += 1000; }
ok(Math.abs(CSC.crankRpm - 60) < 1, `숫자가 65535 를 넘어 0으로 돌아가도 60 회/분 유지 → ${CSC.crankRpm.toFixed(1)}`);

// 같은 꾸러미가 반복(센서가 멈춤) → 값이 튀지 않음
const before = CSC.crankRpm; parseCsc(crank((r + 65535) % 65536, (t + 65536 - 1024) % 65536), now);
ok(CSC.crankRpm === before, '멈춘 센서가 같은 값을 다시 보내도 회전수가 튀지 않음');

// 바퀴+페달 둘 다 보내는 센서, 플라이휠 축에 단 경우(바퀴만)
reset(); let w = 100, wt = 0; r = 5; t = 0; now = 0;
for (let i = 0; i < 12; i++) { parseCsc(both(w, wt, r, t), now); w += 4; wt = (wt + 1024) % 65536; r += 1; t = (t + 768) % 65536; now += 1000; }
ok(Math.abs(CSC.wheelRpm - 240) < 2 && Math.abs(CSC.crankRpm - 80) < 1 && CSC.wheelTotal === 44, `바퀴 240·페달 80 회/분 → ${CSC.wheelRpm.toFixed(0)}·${CSC.crankRpm.toFixed(0)}, 바퀴 누적 44`);
reset(); w = 0; wt = 0; now = 0;
for (let i = 0; i < 12; i++) { parseCsc(hexToDv(hex([1, ...u32(w), ...u16(wt)])), now); w += 5; wt = (wt + 1024) % 65536; now += 1000; }
ok(!CSC.hasCrank && Math.abs(sensorCadence(now - 1000, 3.75) - 80) < 1, `바퀴 신호만 올 때: 플라이휠 300 ÷ 비율 3.75 = 페달 80 → ${sensorCadence(now - 1000, 3.75).toFixed(1)}`);

// 심박
ok(parseHr(hexToDv('00 48')) === 72 && parseHr(hexToDv('16 5c 20 03')) === 92, '심박 8비트(72)·부가 정보가 붙은 꾸러미(92)');
ok(parseHr(hexToDv('01 2c 01')) === 300, '심박 16비트 형식');
// 페달 위치 맞추기(2026-12-02): 센서는 약 1초마다 「마지막 바퀴가 끝난 센서 시각」을 보냄 → 실제 시각을 30초쯤 지나면 60 ms 안(70 rpm 에서 25° 안)으로 알아내야 함
{
  for (const k of ['prevCrank', 'sensMs', 'clockGap', 'crankEvt']) delete CSC[k];
  const mk = (revs, t) => { const b = new DataView(new ArrayBuffer(5)); b.setUint8(0, 2); b.setUint16(1, revs & 0xffff, true); b.setUint16(3, Math.round(t * 1.024) & 0xffff, true); return b; };
  const base = 5000, per = 857; let worst = 0, seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) { // 70 rpm, 알림은 바퀴가 끝난 뒤 0~900 ms 늦게 옴, 센서 시계는 내 시계와 1234 ms 어긋남
    const ev = base + i * per, arrive = ev + rnd() * 900;
    parseCsc(mk(i, ev - 1234 + 100000), arrive);
    if (i > 30) worst = Math.max(worst, Math.abs(CSC.crankEvt.at - ev));
  }
  ok(worst < 60, '페달이 한 바퀴 끝난 실제 시각을 알아냄 (가장 큰 오차 ' + Math.round(worst) + ' ms)');
}
console.log(bad ? `실패 ${bad}건` : '모두 통과'); process.exit(bad ? 1 : 0);
