// 계정(Firestore)에 올릴 문서 만들기 — firebase를 불러오지 않는 순수 함수만 둠 (시험에서 바로 불러 쓰려고 cloud.js에서 분리, 2026-11-28)
export const LOOK = ['jersey', 'bike', 'weight', 'ratio', 'height', 'birthYear', 'sex', 'bodyAsked', 'weightSet', 'look', 'nick', 'avatarDone', 'pet', 'petNames', 'petLooks', 'chars', 'char']; // 신체정보(2026-11-27)도 계정에 저장해 기기끼리 같게
// 2026-12-21 무무 님 「그래픽 품질은 기기마다 따로」: quality 를 뺌 — 느린 기기에서 자동으로 낮춘 값이 다른 기기까지 낮추던 문제
// 재발 방지(2026-12-21): 펫 무늬·색(petLooks)과 캐릭터 여러 개(chars·char)가 빠져 있어 새 주소(mumuride.com)에서 펫 색이 품종 기본색으로 보였음.
// cfg에 「계정마다 달라야 하는」 새 칸을 만들면 반드시 여기에 더할 것 — tools/bike/cloud.test.mjs가 지킴
// 재발 방지(2026-11-28): 아직 정하지 않은 항목(키·출생연도 등)은 undefined인데, Firestore는 undefined가 하나라도 있으면 저장 전체를 거부함
// → 「기록 맞추기 실패」가 떴음. 올리기 전에 빈 값을 걸러 냄(안쪽 묶음까지). tools/bike/cloud.test.mjs가 지킴
export const clean = (o) => JSON.parse(JSON.stringify(o));
export const lookDoc = (cfg) => clean(Object.fromEntries(LOOK.map((k) => [k, cfg[k]])));
