// 여는 시간 줄이기(2026-12-27 한강 PC 41초): 브라우저의 Math.hypot 은 넘침까지 살피느라 제곱근 한 번보다 10배쯤 느림. 우리 좌표(수 km)에서는 필요 없어 곧바로 셈하는 것으로 바꿈
const H = Math.hypot;
Math.hypot = function (a, b, c) { const n = arguments.length; return n === 2 ? Math.sqrt(a * a + b * b) : n === 3 ? Math.sqrt(a * a + b * b + c * c) : H.apply(null, arguments); };
