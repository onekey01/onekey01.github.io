// 실제 유명 코스 정의
// kind: 'outback' = 정상까지 갔다가 같은 길로 내려옴, 'loop' = 순환
// 길 모양·거리·높이는 realpts.js 의 실측 자료(OSRM 경로 + Open-Meteo 고도)에서 가져옴
import { REALDATA } from './realpts.js';
import { LAKES } from './lakes.js';

/** 실측 고도 표(같은 간격)를 0~1 위치로 읽는 함수 */
// 재발 방지(2026-11-26 남산 「오르막·내리막 같은 지점에서 순간 저항」 제보): 50 m 간격 표를 직선으로 이으면
// 50 m마다 경사가 툭툭 바뀌어(예: 11% 구간 안에 짧은 14%) 턱처럼 느껴졌음 → 부드러운 곡선(캣멀-롬)으로 이음
const fromTable = (tab) => (t) => {
  const L = tab.length - 1, f = Math.min(L, Math.max(0, t * L)), i = Math.min(L - 1, Math.floor(f)), u = f - i;
  const p0 = tab[Math.max(0, i - 1)], p1 = tab[i], p2 = tab[i + 1], p3 = tab[Math.min(L, i + 2)];
  return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
};
const R = (id) => ({ pts: REALDATA[id].pts, len: REALDATA[id].len, elev: fromTable(REALDATA[id].elev), ...(REALDATA[id].turns ? { turns: REALDATA[id].turns } : {}) });
/** 코스 앞부분 skip m 를 잘라 냄 (남산: 지도에서 뽑은 선이 주차장 진입로에서 시작해 100 m 뒤 직각으로 꺾였음 — 무무 님 지적 2026-12-02, 결정 「국립극장 삼거리에서 출발」) */
const trimStart = (c, skip) => {
  const m = (a, b) => Math.hypot((b[0] - a[0]) * 88200 * Math.cos(a[1] * Math.PI / 180) / Math.cos(37.5 * Math.PI / 180), (b[1] - a[1]) * 111000);
  let acc = 0; const pts = [];
  for (let i = 0; i < c.pts.length - 1; i++) {
    const d = m(c.pts[i], c.pts[i + 1]);
    if (!pts.length && acc + d >= skip) { const u = (skip - acc) / d; pts.push([c.pts[i][0] + (c.pts[i + 1][0] - c.pts[i][0]) * u, c.pts[i][1] + (c.pts[i + 1][1] - c.pts[i][1]) * u]); }
    if (pts.length) pts.push(c.pts[i + 1]);
    acc += d;
  }
  const len = c.len - skip;
  return { ...c, pts, len, elev: (t) => c.elev((skip + t * len) / c.len) };
};
/** 코스 가운데 한 토막 빼기 (2026-12-14 강릉): a 번 점 다음에 b 번 점을 이음. 고도·길이는 뺀 만큼 당김.
    arc: 이음 자리를 꺾지 않고 휘어 돌게 — 들어오는 방향(a-1→a)·나가는 방향(b→b+1)에 맞춘 3차 곡선 점을 넣음(21:42 무무 님 「자연스럽게 턴」) */
const cutMid = (c, a, b, arc = false) => {
  const m = (p, q) => Math.hypot((q[0] - p[0]) * 88200 * Math.cos(p[1] * Math.PI / 180) / Math.cos(37.5 * Math.PI / 180), (q[1] - p[1]) * 111000);
  let Da = 0, Db = 0; for (let i = 0; i < b; i++) { const d = m(c.pts[i], c.pts[i + 1]); if (i < a) Da += d; Db += d; }
  let mid = [];
  if (arc) { /* 3차 곡선: 들어오던 방향으로 조금 나간 점, 나갈 방향 뒤쪽 점을 조절점으로 — 두 직선이 앞에서 만나지 않아도 됨 */
    const P0 = c.pts[a], P3 = c.pts[b], L = m(P0, P3) * 0.4, dir = (p, q) => { const d = m(p, q) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; }, u = dir(c.pts[a - 1], P0), v = dir(P3, c.pts[b + 1]);
    const C1 = [P0[0] + u[0] * L, P0[1] + u[1] * L], C2 = [P3[0] - v[0] * L, P3[1] - v[1] * L];
    for (let k = 1; k < 12; k++) { const w = k / 12, z = 1 - w; mid.push([0, 1].map((q) => z * z * z * P0[q] + 3 * z * z * w * C1[q] + 3 * z * w * w * C2[q] + w * w * w * P3[q])); } }
  const seq = [c.pts[a], ...mid, c.pts[b]]; let hop = 0; for (let i = 0; i + 1 < seq.length; i++) hop += m(seq[i], seq[i + 1]);
  const removed = Db - Da - hop, len = c.len - removed;
  return { ...c, pts: [...c.pts.slice(0, a + 1), ...mid, ...c.pts.slice(b)], len, elev: (t) => { const dn = t * len; return c.elev((dn <= Da ? dn : dn <= Da + hop ? Da + (dn - Da) / hop * (Db - Da) : dn + removed) / c.len); } };
};
/** 순환 코스 출발점 옮기기 (2026-12-14 강릉): 앞 skip m 를 자르고, 끝도 새 출발점에 가장 가까운 점에서 끊어 고리가 새 출발점에서 닫히게 */
const loopStartAt = (c, skip) => {
  const t = trimStart(c, skip), S = t.pts[0], m = (p, q) => Math.hypot((q[0] - p[0]) * 88200 * Math.cos(p[1] * Math.PI / 180) / Math.cos(37.5 * Math.PI / 180), (q[1] - p[1]) * 111000);
  let bi = t.pts.length - 1, bd = Infinity; for (let i = Math.floor(t.pts.length * 0.8); i < t.pts.length; i++) { const d = m(t.pts[i], S); if (d < bd) { bd = d; bi = i; } }
  let tail = 0; for (let i = bi; i < t.pts.length - 1; i++) tail += m(t.pts[i], t.pts[i + 1]);
  const len = t.len - tail + bd; return { ...t, pts: t.pts.slice(0, bi + 1), len, elev: (u) => t.elev(Math.min(1, u * len / t.len)) };
};
export const REAL = [
  // ---------- 해외 ----------
  { ...R('alpe'), id: 'alpe', country: 'FR', name: '알프 뒤에즈', region: '해외', flag: '🇫🇷', sub: '투르 드 프랑스의 21개 헤어핀', kind: 'outback', theme: 'alps', summit: '알프 뒤에즈 정상', note: '실측 지도·고도' },
  { ...R('ventoux'), id: 'ventoux', country: 'FR', name: '몽 방투 (베두앵)', region: '해외', flag: '🇫🇷', sub: '프로방스의 거인, 하얀 돌산 정상', kind: 'outback', theme: 'ventoux', summit: '몽 방투 정상', note: '실측 지도·고도',
    landmark: { ll: [5.27927, 44.173724], type: 'antenna' } },
  { ...R('stelvio'), id: 'stelvio', country: 'IT', name: '스텔비오 고개 (프라토)', region: '해외', flag: '🇮🇹', sub: '해발 2,757m, 48개의 헤어핀', kind: 'outback', theme: 'stelvio', summit: '스텔비오 고개 2757m', note: '실측 지도·고도' },
  { ...R('champs'), id: 'champs', country: 'FR', name: '파리 샹젤리제', region: '해외', flag: '🇫🇷', sub: '투르 드 프랑스 마지막 날 도심 순환', kind: 'loop', theme: 'paris', note: '실측 지도·고도', landmark: { ll: [2.29504, 48.87378], type: 'arc' } },
  { ...R('cpark'), id: 'cpark', country: 'US', name: '뉴욕 센트럴파크 루프', region: '해외', flag: '🇺🇸', sub: '도심 속 공원 한 바퀴, 할렘 힐', kind: 'loop', theme: 'nyc', parkInside: true, note: '실측 지도·고도' },
  // ---------- 국내 오르막 ----------
  { ...R('bukak'), id: 'bukak', country: 'KR', name: '북악스카이웨이', region: '국내', flag: '🇰🇷', sub: '부암동 → 팔각정, 서울 대표 업힐', kind: 'outback', theme: 'seoulHill', summit: '북악 팔각정', note: '실측 지도·고도' },
  { ...trimStart(R('namsan'), 358), id: 'namsan', country: 'KR', street: { L: [[200, 0], [1750, 3, 1], [2090, 0], [1e9, 2, 1]], R: [[90, 1], [235, 2, 1], [1850, 0], [1955, 4, 1], [2090, 0], [1e9, 0, 1]], forest: [[0, 1e9]] }, /* 쪽마다: [끝 m, 모양(0 없음·1 회색 보도·2 벽돌·3 적갈색 보행로·4 나무 데크), 울타리] — 카카오 로드뷰를 100 m 마다 보고 적음(조사표: tools/bike/roadview-namsan.md) */ bank: true, bankOff: [[1850, 2261]], /* 정상부는 버스 주차장·데크·광장이라 길 옆이 평평함(로드뷰) */ bldgClear: [[2040, 2261, 14]], bldgFix: [[127.000985, 37.550665, 27, 0x8d9093, 'fins'], [126.996638, 37.544238, 0], [126.998806, 37.54955, 0]], /* 뒤 둘(1030 m·360 m 왼쪽 길가): 로드뷰 양방향 어디에도 안 보이는 건물 → 뺌(높이 0). 전엔 4층 상자로 솟아 보였음 */ /* 출발 삼거리 건너편 호텔: 로드뷰(2026-07, 출발점에서 139°·185°)에서 나무 위로 약 8층, 세로 골이 진 회색 콘크리트 */ /* 14 m: 길에 바짝 붙은 상자만 뺌. 로드뷰 2100 m 에는 오른쪽 조금 떨어진 곳에 실제 건물이 보여 40 m → 14 m 로 줄임(2026-12-03) */ /* 정상부 길가: 로드뷰에는 울타리·나무뿐인데 상자 건물이 길에 붙어 서서 뺌(2026-12-02) */ landmarks: [{ at: [126.999904, 37.552469], kind: 'colonnade', h: 20 }], /* 국립극장 해오름극장(기둥이 둘러선 건물) — 어느 OSM 건물이 해오름극장인지는 출발점 정면 방향으로 Claude 가 고름(판단) */ roadHalf: 3.2, lane: 1.5, road: { dash: 16, double: true, pedLane: [[200, 1750, 'L']] }, streetExtras: { rwall: [[480, 640, 'R', 0.4], [760, 860, 'R', 1.0], [860, 950, 'R', 0.6], [950, 1160, 'R', 1.1], [1160, 1260, 'R', 0.9], [1360, 1460, 'R', 0.8], [1460, 1560, 'R', 0.5], [1560, 1660, 'R', 2.0]] /* 1200·1500 은 내려가는 방향 로드뷰에서 확인해 더함 */, wall: [[1650, 1760, 11, 'R', 2.5], [1765, 1860, 4.4, 'L'], [1860, 2090, 15, 'L', 1], [2090, 2245, 8, 'L', 1.2]], lot: [[1965, 2090, 'R', 13, 3]], clear: [[1050, 1160, 'L'], [1330, 1560, 'L'], [1750, 2261, 'L'], [1850, 2095, 'R']], signs: [[270, 'R', 'N서울타워 ↑ {left}', 'green', '남산공원길'], [1200, 'R', 'N서울타워 ↑ {left}', 'green', '남산공원길'], [-28, 'R', '남산 업힐 코스 안내', 'map']], /* 우리 라이딩 코스 안내(남은 거리·안내도)는 실제에 없어도 유지 — 무무 님 2026-12-02. 실제 표지를 흉내 낸 갈색 「남산공원」「국립극장」은 로드뷰에 없어 뺌(Claude 판단) */ roadSigns: [[400, 'R', 20, 1]], /* 400 m 산 쪽: 주의 세모 + 제한속도 20 (카카오 2015-04) */ bumps: [1400], flushWalk: true }, /* 로드뷰: 정상 앞 성곽. 표지: 이름·위치는 사실 정보, 판은 우리가 그림(로고·문양은 쓰지 않음) — 무무 님 2026-12-02 */ /* 길가 구간: 국립극장 앞 벽돌 광장 → 남산공원길(골짜기 쪽 적갈색 보행로·나무 울타리, 산 쪽 옹벽·숲) — 2026-12-02 카카오 로드뷰로 살펴 정함 */ name: '남산 업힐', region: '국내', flag: '🇰🇷', sub: '국립극장 삼거리 → 남산타워, 짧고 굵게', kind: 'outback', theme: 'seoulHill', summit: '남산 정상', note: '실측 지도·고도', landmark: { ll: [126.9882, 37.5512], type: 'tower' } },
  { ...R('hangye'), id: 'hangye', country: 'KR', name: '한계령 (오색)', region: '국내', flag: '🇰🇷', sub: '오색 → 한계령 정상, 설악산 암봉 사이 고갯길', kind: 'outback', theme: 'seorak', summit: '한계령', note: '실측 지도·고도(SRTM 30 m)' },
  { ...R('jeju1'), id: 'jeju1', country: 'KR', name: '제주 애월~협재 해안도로', region: '국내', flag: '🇰🇷', sub: '에메랄드 바다를 따라 달리는 해안길', kind: 'outback', theme: 'jeju', sea: { dir: [-0.7, -0.7], level: 0 }, summit: '협재 해변', note: '실측 지도·고도' },
  // ---------- 순환 ----------
  { ...R('bunwon'), id: 'bunwon', country: 'KR', name: '분원리 순환', region: '국내', flag: '🇰🇷', sub: '하남 → 분원리 → 팔당호 강변, 수도권 라이더의 성지', kind: 'loop', theme: 'lake', sea: { dir: [0.2, -1], level: 25 }, turnName: '분원리 반환점', note: '퇴촌~분원리는 같은 길 왕복 · 실측 지도·고도',
    dirs: [['내륙 → 분원리 → 강변', '43번 하남대로로 가서 45번 태허정로 팔당호 강변으로 돌아와요'], ['강변 → 분원리 → 내륙', '45번 태허정로 팔당호 강변으로 가서 43번 하남대로로 돌아와요']] },
  { ...R('olympic'), id: 'olympic', country: 'KR', name: '올림픽공원 순환', region: '국내', flag: '🇰🇷', sub: '공원 둘레를 도는 평지 순환', kind: 'loop', theme: 'seoulFlat', parkInside: true, note: '실측 지도·고도' },
  // ---------- 관광지 (2026-11-27 무무 님 요청: 경주·춘천·강릉·한강) ----------
  { ...R('gyeongju'), id: 'gyeongju', country: 'KR', area: '경상', name: '경주 보문호·불국사', region: '국내', flag: '🇰🇷', sub: '보문호 한 바퀴 뒤 보불로 따라 불국사까지', kind: 'loop', theme: 'lake', lakes: LAKES.gyeongju, turnName: '불국사 반환점', note: '보문관광단지~불국사는 같은 길 왕복 · 실측 지도·고도',
    dirs: [['보문호 한 바퀴 → 불국사', '보문호를 먼저 돌고 불국사에 다녀와요'], ['불국사 → 보문호 한 바퀴', '불국사에 먼저 다녀온 뒤 보문호를 반대로 돌아요']] },
  { ...R('chuncheon'), id: 'chuncheon', country: 'KR', area: '강원', name: '춘천 의암호 순환', region: '국내', flag: '🇰🇷', sub: '공지천·의암댐·신매대교, 호반 도시 한 바퀴', kind: 'loop', theme: 'lake', lakes: LAKES.chuncheon, note: '실측 지도·고도' },
  { ...loopStartAt(cutMid(R('gangneung'), 36, 123, true), 100), id: 'gangneung', /* 21:42 무무 님 「조그마한 삐침 자리는 꺾지 말고 직진으로 통과」: 갈림길 갈고리(남쪽으로 더 갔다 132° 되돌아 꺾음)를 없애려고 21:42 「아래 큰 삐침도 자연스럽게 턴」: 큰길 36번 점에서 호숫길 123번 점(호숫길이 남동쪽으로 접어든 뒤)으로 곡선으로 이음 — 한 번에 약 57°를 휘어 돎(48·112 → 36·123) */ /* 2026-12-14 무무 님 「경포대 앞 삼거리」: 경포대 아래 농로 100 m 를 빼고 삼거리에서 출발·도착 */ /* 2026-12-14 무무 님 「빼고 바로 잇기」: 574~1,338 m 의 경포로 큰 찻길 왕복(남쪽으로 갔다가 180° 되돌아옴 — 지도에서 길을 이을 때 생긴 군더더기, Claude 판단)을 빼고 그 갈림길에서 바로 호숫길로 */ country: 'KR', area: '강원', name: '강릉 경포호·해변', region: '국내', flag: '🇰🇷', sub: '경포대에서 호수를 돌고 경포해변 바닷길로', kind: 'loop', theme: 'lake', sea: { dir: [1, 0.3], level: 0 }, lakes: LAKES.gangneung, shore: 8, shoreBy: [[2350, 8], [2500, 2]], /* shoreBy: [[끝 m, 물가 거리 m]] 그 밖은 shore — 2026-12-14 무무 님 「제안대로」(로드뷰: 경포로 구간은 갈대밭 10~30 m 뒤에 물 → 8 m, 호수 동남쪽 석축 길 2,350~2,500 m 는 물에 바로 붙음 → 2 m, 로드뷰 없는 남쪽 둘레길은 확인 전 8 m) */ note: '실측 지도·고도' }, /* shore: 물가에서 나무를 비우는 거리(m) — 2026-12-14 무무 님: 로드뷰 보고 구간마다 정함, 조사 전 임시 2 */
  { ...R('hangang'), id: 'hangang', country: 'KR', area: '수도권', name: '한강 여의도~반포', region: '국내', flag: '🇰🇷', sub: '한강 남쪽 자전거길, 여의도에서 세빛섬까지', kind: 'outback', theme: 'seoulFlat', summit: '반포 세빛섬', note: '실측 지도·고도' },
  { ...R('jeju2'), id: 'jeju2', country: 'KR', name: '제주 동쪽 해안 순환', region: '국내', flag: '🇰🇷', sub: '함덕·김녕·월정리·세화 바다와 중산간', kind: 'loop', theme: 'jeju', sea: { dir: [0, -1], level: 0 }, note: '실측 지도·고도' },
];
