// 코스 소개 (2026-12-08 무무 님):
//  「코스 선택 시 … 코스 전체를 보여주는 위성사진과 코스의 시작부터 끝까지 도화선이 타들어가는듯 한 모션이미지를 보여주며 아래에 해당 코스의 설명 …
//   도화선이 처음부터 끝까지 타고난 후 자연스럽게 시작위치로 줌인 되며 지금 현재와 같은 라이더 주위를 도는 카메라 앵글이 나오는거야.」
//  추가(12:25): 「처음에 시작점부터 끝점까지 선이 깔린 후 도화선이 타들어가듯 다시 줄어들고 출발위치 도착 시 터지는 모션 없이 줌인」, 설정에서 켜고 끔.
//  정한 것: 고를 때마다 보여 주고 화면을 누르면 건너뜀, 잠긴 코스도 보여 줌.
//  순서: ① 위성사진이 나타남 ② 출발→끝 선이 깔림 ③ 끝에서 출발점 쪽으로 불꽃이 타들어가며 선이 줄어듦 ④ 출발점에서 터지지 않고 그대로 확대되며 사라짐 → 뒤의 3D 회전 시점.
//  위성사진: 국내 실측 코스는 브이월드 항공사진을 그때그때 불러 씀(저장 안 함 — 약관). 못 받거나 가상 코스는 어두운 바탕 + 격자.
const tileX = (lon, z) => ((lon + 180) / 360) * 2 ** z, tileY = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z; };
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

/**
 * @param {object} o
 *  o.root: 덮개 요소(#intro), o.title / o.sub / o.desc: 글, o.lonlat: [[경도, 위도]…] 또는 o.xy: [[x, z]…](m, 가상 코스)
 *  o.tile: (z, x, y) => 주소 (없으면 바탕만), o.ready: 3D 코스가 다 지어지면 풀리는 Promise, o.lock: 잠김 안내 글(없으면 '')
 * @returns {{ stop: () => void, done: Promise }}
 */
export function playIntro(o) {
  const root = o.root, cv = root.querySelector('canvas'), g = cv.getContext('2d');
  root.querySelector('.it').textContent = o.title; root.querySelector('.is').textContent = o.sub || '';
  root.querySelector('.id').textContent = o.desc || ''; root.querySelector('.il').textContent = o.lock || '';
  root.classList.remove('out'); root.classList.add('show'); root.style.opacity = 1;
  const dpr = Math.min(2, devicePixelRatio || 1); let W = 0, H = 0;
  const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; };
  size();
  /* 투영: 위경도는 지도 타일 좌표(웹 메르카토르), 가상 코스는 m 를 그대로 — 화면의 [위 72 px ~ 아래 설명칸 위] 사이에 코스가 꽉 차게 */
  const geo = !!o.lonlat, P0 = geo ? o.lonlat.map(([lo, la]) => [tileX(lo, 0) * 256, tileY(la, 0) * 256]) : o.xy.map(([x, z]) => [x, z]);
  let mx = Infinity, Mx = -Infinity, my = Infinity, My = -Infinity; for (const [x, y] of P0) { mx = Math.min(mx, x); Mx = Math.max(Mx, x); my = Math.min(my, y); My = Math.max(My, y); }
  const view = () => { const top = 76, bot = (root.querySelector('.ib').offsetHeight || 200) + 40, /* 아래 설명 칸 실제 높이만큼 비움 */ w = W * 0.86, h = H - top - bot - 20, s = Math.min(w / Math.max(1e-9, Mx - mx), h / Math.max(1e-9, My - my)); return { s, cx: W / 2, cy: top + 10 + h / 2 }; };
  let V = view(); const z = geo ? Math.max(1, Math.min(18, Math.floor(Math.log2(V.s)))) : 0, k = geo ? V.s / 2 ** z : 1; /* 타일 z 단계 + 늘림 배율 k(1~2) */
  const ox = (mx + Mx) / 2, oy = (my + My) / 2, scr = ([x, y]) => [V.cx + (x - ox) * V.s, V.cy + (y - oy) * V.s];
  const tiles = new Map(); let failed = 0;
  if (geo && o.tile) { const t0x = Math.floor(((ox - (W / 2 + 64) / V.s) / 256) * 2 ** z), t1x = Math.floor(((ox + (W / 2 + 64) / V.s) / 256) * 2 ** z), t0y = Math.floor(((oy - (H / 2 + 64) / V.s) / 256) * 2 ** z), t1y = Math.floor(((oy + (H / 2 + 64) / V.s) / 256) * 2 ** z);
    for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) { const im = new Image(); im.onload = () => { im.at = performance.now(); }; im.onerror = () => { failed++; }; im.src = o.tile(z, tx, ty); tiles.set(tx + ',' + ty, { im, tx, ty }); } }
  /* 선 길이(화면 px 이 아닌 원래 좌표로 재서 비율만 씀) */
  const cum = [0]; for (let i = 1; i < P0.length; i++) cum.push(cum[i - 1] + Math.hypot(P0[i][0] - P0[i - 1][0], P0[i][1] - P0[i - 1][1]));
  const L = cum[cum.length - 1] || 1;
  const at = (f) => { const d = f * L; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return [P0[i - 1][0] + (P0[i][0] - P0[i - 1][0]) * u, P0[i - 1][1] + (P0[i][1] - P0[i - 1][1]) * u, i]; };
  const strokeTo = (f, col, w) => { g.beginPath(); const [sx, sy] = scr(P0[0]); g.moveTo(sx, sy); const [ex, ey, ie] = at(f); for (let i = 1; i < ie; i++) { const [x, y] = scr(P0[i]); g.lineTo(x, y); } const [qx, qy] = scr([ex, ey]); g.lineTo(qx, qy); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); return [qx, qy]; };
  /* 시간표(초): 바탕 0~0.5, 선 깔기 0.35~3.15, 멈춤 ~3.45, 타들어감 ~6.85, 확대 ~7.85
     (12:43 무무 님 「도화선 깔리고 타들어가는 모션 속도를 절반으로」 — 깔기 1.4→2.8초, 타들어감 1.7→3.4초. 확대는 그대로 1초) */
  const T = { draw0: 0.35, draw1: 3.15, burn0: 3.45, burn1: 6.85, zoom1: 7.85 };
  let t0 = performance.now(), stopped = false, ready = false, skip = false, endAt = 0, resolve; const done = new Promise((r) => (resolve = r));
  /* 코스를 짓는 동안은 화면 그리기가 멈춰(한 덩어리 계산) 움직임이 뚝뚝 끊김 → 짓는 동안은 바탕 사진과 「불러오는 중」만, 다 지은 뒤에 선 깔기부터 시작 (2026-12-08 시험에서 확인) */
  const hint = root.querySelector('.ih'); hint.textContent = '코스를 불러오는 중…';
  Promise.resolve(o.ready).then(() => { ready = true; }, () => { ready = true; }).then(() => { t0 = performance.now(); hint.textContent = '화면을 누르면 건너뛰어요'; });
  const onTap = () => { skip = true; }; root.addEventListener('pointerdown', onTap);
  const finish = () => { if (stopped) return; stopped = true; root.removeEventListener('pointerdown', onTap); root.classList.remove('show'); root.style.opacity = ''; resolve(); };
  const frame = (now) => {
    if (stopped) return;
    if (W !== innerWidth || H !== innerHeight) { size(); V = view(); }
    let t = ready ? (now - t0) / 1000 : 0;
    if (window.__introT != null) t = window.__introT; /* 시험용: 정해진 시각의 모습 */
    if (skip && !endAt && ready) endAt = now; /* 누르면: 다 지어진 뒤 바로 사라짐 */
    if (skip && ready) t = Math.max(t, T.burn1);
    const zu = endAt ? Math.min(1, (now - endAt) / 450) : ease((t - T.burn1) / (T.zoom1 - T.burn1));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = geo ? '#0d1410' : '#13261c'; g.fillRect(0, 0, W, H);
    const [sx, sy] = scr(P0[0]), zs = 1 + zu * zu * 7; /* 확대: 출발점을 가운데로 끌어오며 8배까지 */
    g.save(); g.translate(sx + (W / 2 - sx) * zu, sy + (H / 2 - sy) * zu); g.scale(zs, zs); g.translate(-sx, -sy);
    if (geo) { const ta = ease(t / 0.5); for (const { im, tx, ty } of tiles.values()) { if (!im.complete || !im.naturalWidth) continue; const fa = Math.min(1, (now - (im.at || 0)) / 300) * ta;
        g.globalAlpha = fa; const [x0, y0] = scr([(tx / 2 ** z) * 256, (ty / 2 ** z) * 256]), sz = (256 / 2 ** z) * V.s; g.drawImage(im, x0, y0, sz + 0.6, sz + 0.6); } g.globalAlpha = 1;
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-W, -H, W * 3, H * 3); }
    else { g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; for (let x = (W % 60) / 2; x < W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
    const lw = 5 / Math.sqrt(zs);
    if (t > T.draw0) { const f = t < T.draw1 ? ease((t - T.draw0) / (T.draw1 - T.draw0)) : t < T.burn0 ? 1 : 1 - ease((t - T.burn0) / (T.burn1 - T.burn0)); /* 깔린 길이 → 타들어가며 줄어듦 */
      const burning = t >= T.burn0 && t < T.burn1;
      g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; strokeTo(Math.max(f, 1e-4), '#ffb020', lw + 2); g.shadowBlur = 0; const [qx, qy] = strokeTo(Math.max(f, 1e-4), '#fff3c4', lw * 0.45);
      if (burning) { /* 도화선 불꽃: 타는 끝에서 깜빡이는 작은 불꽃과 튀는 불티(터지는 연출은 없음) */
        const fl = 0.75 + 0.25 * Math.sin(now / 37) * Math.sin(now / 23);
        const gr = g.createRadialGradient(qx, qy, 0, qx, qy, 18 * fl); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.35, 'rgba(255,170,40,.9)'); gr.addColorStop(1, 'rgba(255,90,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(qx, qy, 18 * fl, 0, 7); g.fill();
        for (let s = 0; s < 6; s++) { const a = (now / 90 + s * 1.7) % 1, ang = s * 2.4 + now / 300; g.fillStyle = `rgba(255,${180 + s * 10},80,${1 - a})`; g.beginPath(); g.arc(qx + Math.cos(ang) * a * 22, qy + Math.sin(ang) * a * 22 - a * 8, 1.8, 0, 7); g.fill(); } } }
    /* 출발점 표시: 선이 다 줄어들 때까지 늘 보임 */
    g.fillStyle = '#fff'; g.strokeStyle = '#1b1300'; g.lineWidth = 3 / zs; g.beginPath(); g.arc(sx, sy, 7 / Math.sqrt(zs), 0, 7); g.fill(); g.stroke();
    g.restore();
    if (t > T.draw0 && t < T.burn0 + 0.2 && zu === 0) { g.font = '700 15px system-ui'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 4; g.strokeText('출발', sx + 12, sy - 10); g.fillText('출발', sx + 12, sy - 10); }
    root.querySelector('.ib').style.opacity = 1 - zu; /* 글 칸은 확대와 함께 사라짐 */
    root.style.opacity = zu > 0.55 ? 1 - (zu - 0.55) / 0.45 : 1; /* 뒤의 3D 회전 시점으로 자연스럽게 넘어감 */
    if (zu >= 1) { finish(); return; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return { stop: finish, done, get failedTiles() { return failed; } };
}
