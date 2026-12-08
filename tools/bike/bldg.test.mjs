// 실제 건물(브이월드·OSM) 규칙 점검 (2026-12-01). all_tests.sh 가 *.test.mjs 로 돌림
import { parseFeatures, osmFeatures, buildBuildings, footprintGrid, KR_FAKE, BLDG } from '../../bike/src/bldg.js';
const fail = [], ok = (c, m) => { if (!c) fail.push(m); else console.log('정상', m); };
const sq = (lo, la, s = 0.0002) => [[lo, la], [lo + s, la], [lo + s, la + s], [lo, la + s], [lo, la]];
const resp = (props) => ({ response: { status: 'OK', page: { total: '1' }, result: { featureCollection: { features: props.map((p, i) => ({ id: 'b' + i, properties: p, geometry: { type: 'MultiPolygon', coordinates: [[sq(127 + i * 0.001, 37.5)]] } })) } } } });
const pf = parseFeatures(resp([{ height: '31.5', grnd_flr: '9' }, { height: '0', grnd_flr: '5' }, { height: '0', grnd_flr: '0' }]));
ok(pf.list[0].h === 31.5, '높이 값이 있으면 그대로 (31.5 m)');
ok(Math.abs(pf.list[1].h - 5 * BLDG.storey) < 1e-9, '높이 0 이면 층수 × 3.2 m');
ok(Math.abs(pf.list[2].h - 2 * BLDG.storey) < 1e-9, '층수도 0 이면 2층');
ok(parseFeatures({ response: { status: 'NOT_FOUND' } }).list.length === 0, '자료 없음 응답은 빈 목록');
// OSM 작은 파일 풀기: 시작점 + 차이값
const of = osmFeatures({ b: [[3, 0, 127000000, 37500000, 200, 0, 0, 200, -200, 0]] });
ok(of.length === 1 && of[0].rings[0].length === 4 && of[0].rings[0][2][0] === 127.0002 && of[0].rings[0][2][1] === 37.5002, 'OSM 파일의 좌표 차이값을 제대로 풂');
ok(of[0].h === 3 * BLDG.storey && osmFeatures({ b: [[0, 0, 1, 1, 1, 0, 0, 1]] })[0].h === null, 'OSM 층수 → 높이, 모르면 null(넓이로 짐작)');
// 길 가까이(8 m 안)에 걸친 건물은 세우지 않음
const path = { scale: 1, ll: (lo, la) => [(lo - 127) * 88000, -(la - 37.5) * 110540], nearest: (x, z) => ({ dist: Math.abs(z), i: 0 }) };
const ground = () => ({ y: 0 });
const near = buildBuildings([{ h: 10, fl: 3, rings: [sq(127, 37.5)] }], path, ground);
const far = buildBuildings([{ h: 10, fl: 3, rings: [sq(127, 37.5003)] }], path, ground);
ok(near === null, '길 중심에서 8 m 안에 걸친 건물은 뺌 (인도·도로 자리)');
ok(far && far.userData.count === 1, '길에서 떨어진 건물은 세움');
const taken = footprintGrid([{ rings: [sq(127, 37.5003)] }], path, 6);
const [cx, cz] = path.ll(127.0001, 37.5004);
ok(taken(cx, cz, 2) && !taken(cx + 300, cz, 2), '실제 건물 자리에는 가짜 상자를 두지 않음');
ok(KR_FAKE.pick(0.95, 50) === KR_FAKE.mid && KR_FAKE.pick(0.95, 200) === KR_FAKE.apt, '가짜 아파트는 길에서 120 m 밖에만');
if (fail.length) { console.log('실패', fail.length, fail); process.exit(1); } else console.log('모두 정상');
