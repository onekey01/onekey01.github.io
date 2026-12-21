// 인증샷 (2026-12-08 무무 님: 「당일 라이딩 마무리 후 SNS에 인증샷을 올릴 수 있도록 인증샷과 함께 라이딩 기록을 정리한 화면을 띄워주고, 다운로드까지」)
// 무무 님이 고른 것: 달리는 내 캐릭터 사진 + 코스 지도와 지나온 선 + 기록 숫자 + 공유 단추.
// 사진: 달리는 동안 일정 시간마다 라이더를 앞 비스듬한 쪽에서 한 장씩 찍어 두고(마지막 것을 씀), 끝에 카드 한 장(1080×1350, 인스타그램 세로 4:5)으로 합침.
// 지도: 위성 사진은 넣지 않음 — VWorld 자료는 저장·배포하지 않기로 한 규칙(Claude 판단: 내려받는 그림에 위성 사진을 넣으면 자료를 퍼뜨리는 셈). 코스 선을 그린 그림 지도로.
import * as THREE from 'three';
import { ZONES } from './hrzone.js';

const W = 1080, H = 1350, PH = 820, PH0 = PH; // 카드 크기, 사진 높이

/** 지금 화면을 사진 각도로 한 번 더 그려 잘라 둠. render = 평소 그리는 함수(후처리 포함), place = 카메라를 사진 자리로 옮기는 함수 */
export function snapRider(renderer, camera, render, place) {
  const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), f0 = camera.fov, a0 = camera.aspect;
  place(camera); camera.updateProjectionMatrix(); render();
  const src = renderer.domElement, sw = src.width, sh = src.height, k = W / PH, cw = Math.min(sw, sh * k), ch = cw / k;
  const c = document.createElement('canvas'); c.width = W; c.height = PH; c.getContext('2d').drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, PH);
  camera.position.copy(p0); camera.quaternion.copy(q0); camera.fov = f0; camera.aspect = a0; camera.updateProjectionMatrix();
  /* 사진을 찍은 그림판은 화면 그 자체라, 원래 장면으로 다시 그려 두지 않으면 사진 장면(옆에서 본 라이더)이 1~2프레임 화면에 번쩍 보였음
     (2026-12-13 무무 님 녹화 「지지직.mp4」: 1분마다 지지직 — 달리는 중 1분마다 찍는 인증샷 때문). 규칙: 화면 그림판에 딴 장면을 그리면 같은 순서 안에서 꼭 원래 장면으로 되그릴 것 — 부르는 쪽(main.js takePhoto)이 시점·펫을 되돌린 뒤에 되그림 */
  return c;
}

/** 카드 그리기. d = { photo(canvas|null), pts:[[x,z]...] 코스 전체, done: 지나온 점 개수(또는 바퀴 수만큼 전체), title, date, rows:[[이름,값]], nick, level, xp } */
export function drawCard(d) {
  const PH = d.zones ? 690 : PH0; /* 심박 구간 막대가 들어가면 사진을 130 px 줄여 자리를 냄(사진은 가운데를 잘라 씀 — 늘이지 않음) */
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#10161f'; x.fillRect(0, 0, W, H);
  if (d.photo) x.drawImage(d.photo, 0, (PH0 - PH) / 2, W, PH, 0, 0, W, PH); else { const g = x.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, '#3b6a8f'); g.addColorStop(1, '#1d3346'); x.fillStyle = g; x.fillRect(0, 0, W, PH); }
  // 사진 위 글씨가 잘 읽히게 위아래 어둡게
  let g = x.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, 'rgba(10,14,20,.72)'); g.addColorStop(1, 'rgba(10,14,20,0)'); x.fillStyle = g; x.fillRect(0, 0, W, 220);
  g = x.createLinearGradient(0, PH - 160, 0, PH); g.addColorStop(0, 'rgba(16,22,31,0)'); g.addColorStop(1, 'rgba(16,22,31,1)'); x.fillStyle = g; x.fillRect(0, PH - 160, W, 160);
  const font = (w, s) => `${w} ${s}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif`;
  x.textBaseline = 'top'; x.fillStyle = '#fff'; x.font = font(800, 64); x.fillText(fit(x, d.title, W - 96), 48, 44);
  x.font = font(600, 34); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(d.date, 48, 124);
  // 아래: 왼쪽 지도, 오른쪽 숫자
  const top = PH + 8, mapS = 420, mx = 48, my = top;
  roundRect(x, mx, my, mapS, mapS, 28); x.fillStyle = '#1b2532'; x.fill();
  drawRoute(x, d.pts, d.done, mx + 34, my + 34, mapS - 68);
  const gx = mx + mapS + 40, gw = W - gx - 48, rows = d.rows.slice(0, 6), rh = mapS / 3;
  rows.forEach(([k, v], i) => { const cx = gx + (i % 2) * (gw / 2), cy = my + Math.floor(i / 2) * rh;
    x.fillStyle = 'rgba(255,255,255,.6)'; x.font = font(600, 28); x.fillText(k, cx, cy + 18);
    x.fillStyle = '#fff'; let fs = 50; do { x.font = font(800, fs); } while (x.measureText(v).width > gw / 2 - 12 && (fs -= 2) > 30); x.fillText(fit(x, v, gw / 2 - 12), cx, cy + 56 + (50 - fs) / 2); }); /* 긴 값(34.6 km/h)은 글씨를 줄여 다 보이게 — 처음엔 「…」로 잘렸음 */
  if (d.zones) drawZones(x, d.zones, 48, my + mapS + 28, W - 96, font); /* 심박 구간 (2026-12-13 무무 님: 삼성 헬스 「심박수 구간」처럼) */
  // 맨 아래 줄: 캐릭터 · 앱 이름
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = font(700, 30); x.fillText(fit(x, `🚴 ${d.nick || '라이더'} · Lv ${d.level}${d.xp ? `  +${d.xp} XP` : ''}`, W - 420), 48, H - 66);
  x.textAlign = 'right'; x.fillStyle = '#ffb02e'; x.font = font(800, 34); x.fillText('MUMU RIDE', W - 48, H - 70); x.textAlign = 'left';
  return c;
}

/** 심박 구간: 위에 구간별 시간 비율을 이은 막대 한 줄, 아래에 Z1~Z5 이름·분·심박 범위. Z1 아래(쉬는 중)는 막대에 넣지 않음 */
function drawZones(x, z, ox, oy, w, font) {
  const t = z.t.slice(1), sum = t.reduce((a, b) => a + b, 0) || 1; let cx = ox;
  roundRect(x, ox, oy, w, 22, 11); x.save(); x.clip(); x.fillStyle = '#1b2532'; x.fillRect(ox, oy, w, 22);
  t.forEach((v, i) => { const ww = (w * v) / sum; x.fillStyle = ZONES[i].color; x.fillRect(cx, oy, ww + 0.5, 22); cx += ww; }); x.restore();
  const cw = w / 5; ZONES.forEach((Z, i) => { const lx = ox + i * cw, m = Math.round(t[i] / 60), pc = Math.round((t[i] / sum) * 100);
    x.fillStyle = Z.color; x.beginPath(); x.arc(lx + 9, oy + 50, 8, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = font(800, 26); x.fillText(fit(x, `Z${Z.z} ${Z.short}`, cw - 30), lx + 24, oy + 36);
    x.fillStyle = 'rgba(255,255,255,.62)'; x.font = font(600, 22); x.fillText(fit(x, `${m}분 · ${pc}%`, cw - 8), lx, oy + 68); x.fillStyle = 'rgba(255,255,255,.42)'; x.fillText(fit(x, `${z.bounds[i]}~${z.bounds[i + 1] - (i < 4 ? 1 : 0)} bpm`, cw - 8), lx, oy + 94); }); /* 범위를 한 줄에 같이 쓰니 「121~1…」로 잘렸음 → 아랫줄로 */
}

function fit(x, s, w) { s = String(s); if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

/** 코스 선: 전체는 옅게, 지나온 길은 주황으로, 출발점 흰 동그라미·지금(끝) 점 주황 동그라미. 위 = 북쪽(지도 좌표 -z) */
function drawRoute(x, pts, done, ox, oy, S) {
  if (!pts || pts.length < 2) return;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [a, b] of pts) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
  const sc = S / Math.max(x1 - x0, z1 - z0, 1), cx = ox + (S - (x1 - x0) * sc) / 2, cy = oy + (S - (z1 - z0) * sc) / 2, P = ([a, b]) => [cx + (a - x0) * sc, cy + (b - z0) * sc];
  const line = (n0, n1, col, wd) => { x.beginPath(); for (let i = n0; i <= n1; i++) { const [a, b] = P(pts[i]); i === n0 ? x.moveTo(a, b) : x.lineTo(a, b); } x.strokeStyle = col; x.lineWidth = wd; x.lineCap = x.lineJoin = 'round'; x.stroke(); };
  line(0, pts.length - 1, 'rgba(255,255,255,.22)', 10);
  const n = Math.max(1, Math.min(pts.length - 1, done)); line(0, n, '#ff9a1f', 12);
  const dot = (p, r, f, s) => { const [a, b] = P(p); x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fillStyle = f; x.fill(); x.lineWidth = 5; x.strokeStyle = s; x.stroke(); };
  dot(pts[0], 13, '#fff', '#1b2532'); dot(pts[n], 15, '#ff9a1f', '#fff');
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '700 24px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText('N ↑', ox + S + 20, oy - 20); x.textAlign = 'left';
}

/** 사진 자리: 라이더 앞 비스듬한 쪽(오른쪽·왼쪽 번갈아), 조금 위에서 */
/* pet: 펫이 라이더 오른쪽(-x)에서 뛰면 사진기도 늘 오른쪽 앞에서 찍고 화면 가운데를 펫 쪽으로 조금 옮김
   (2026-12-13 무무 님 「팻도 보이지 않아」 — 번갈아 왼쪽에서 찍을 때 자전거·다리에 가려 사라졌음) */
export function photoPose(rider, k, pet) {
  const r = rider.root, yaw = r.rotation.y, side = pet ? -1 : k % 2 ? -1 : 1, ang = yaw + side * 0.75, at = new THREE.Vector3(pet ? -0.3 : 0, pet ? 0.8 : 0.95, 0.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(r.position);
  return (cam) => { cam.fov = 42; cam.position.set(at.x + Math.sin(ang) * 3.4, r.position.y + 1.55, at.z + Math.cos(ang) * 3.4); cam.lookAt(at); };
}
