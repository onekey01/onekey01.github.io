// 효과음 (2026-12-07 무무 님: 「빗소리, 바람소리, 자전거 라쳇소리, 타이어 노면에 구르는 소리 등 효과음이 상황에 따른 적절한 강도로」)
// 객관식으로 정함: 비·바람 = 픽사베이 녹음을 이어 틀고 크기만 조절 / 라쳇·타이어 = 앱이 직접 만듦(바퀴 빠르기에 딱 맞춤) / 라쳇은 페달을 멈추고 굴러갈 때만.
// 녹음 원본: PC Documents\mumuride\petsnd (dragon-studio-calming-rain-398651, dragon-studio-rough-winds-by-the-coast-364466 — Pixabay Content License), 앱에는 12초 이음매 없는 토막(snd/rain.ogg, snd/wind.ogg).
// 세기 기준(전부 Claude 가 정함 — 소리를 들어 볼 수 없어 무무 님 확인이 필요):
//   비     : 비가 올 때만. 약한 비 0.22 ~ 센 비 0.6 (날씨의 강수량 0~1)
//   바람   : 「몸이 느끼는 바람」 = 날씨 바람 − 내 속도. 초속 2 m 아래는 안 들리고 16 m 에서 가장 큼(0.55). 빠를수록 조금 높은 소리(재생 0.85~1.25배) → 날씨 바람이 없어도 빨리 달리면 귓가 바람 소리
//   타이어 : 속도에 비례(시속 43 km 에서 가장 큼 0.2), 빠를수록 소리 높이가 올라감(250 → 900 Hz). 비 오는 날은 젖은 길의 「쏴」 소리를 덧붙임
//   라쳇   : 페달이 멈췄고(분당 5회 아래) 초속 1 m 넘게 굴러갈 때. 바퀴 한 바퀴(2.1 m)에 24번 딸깍 → 초속 5 m 면 초당 57번. 크기 0.16
// update(s) 를 매 프레임 부름. s = { on: 달리는 중인가, v: 속도 m/s, cadence: 분당 페달 회전, rain: 0~1(안 오면 0), wind: 몸이 느끼는 바람 m/s, vol: 0~1 }
let ctx = null, master = null, nodes = null, loading = false, clickBuf = null, nextClick = 0, ratchetG = null, thunderBuf = null;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function noiseBuffer(sec) { const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
/* 라쳇 한 번의 딸깍: 4/1000초짜리 잡음을 빠르게 줄여 금속성 「틱」 */
function makeClick() { const n = Math.floor(ctx.sampleRate * 0.004), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.22)); return b; }
async function loadLoop(url) { try { const r = await fetch(url); if (!r.ok) return null; return await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('[sfx]', url, e); return null; } }
function loopNode(buffer, dest) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; g.gain.value = 0; s.connect(g).connect(dest); s.start(); return { s, g }; }

/** 처음 한 번: 화면을 누른 뒤(브라우저가 소리를 허락한 뒤)에 불러야 함 */
export async function sfxStart() {
  if (ctx || loading) { ctx?.resume?.(); return; } loading = true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25; master.connect(lim).connect(ctx.destination); /* 끝에 누르개: 천둥처럼 큰 소리가 겹쳐도 찢어지지 않게 */ const an = ctx.createAnalyser(); an.fftSize = 2048; master.connect(an); const buf = new Float32Array(2048); /* 시험용: 지금 실제로 나가는 소리 크기(최댓값) — window.__sfx.peak() */
    const noise = noiseBuffer(2), tire = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), tg = ctx.createGain(); tire.buffer = noise; tire.loop = true; bp.type = 'bandpass'; bp.frequency.value = 300; bp.Q.value = 0.7; tg.gain.value = 0; tire.connect(bp).connect(tg).connect(master); tire.start();
    const wet = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), wg = ctx.createGain(); wet.buffer = noise; wet.loop = true; hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.5; wg.gain.value = 0; wet.connect(hp).connect(wg).connect(master); wet.start();
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 3600; rf.Q.value = 1.4; ratchetG = ctx.createGain(); ratchetG.gain.value = 0; rf.connect(ratchetG).connect(master); clickBuf = makeClick();
    nodes = { bp, tg, wg, rf, rain: null, wind: null };
    const [rb, wb, tb] = await Promise.all([loadLoop('snd/rain.ogg'), loadLoop('snd/wind.ogg'), loadLoop('snd/thunder.ogg')]); thunderBuf = tb;
    if (rb) nodes.rain = loopNode(rb, master); if (wb) nodes.wind = loopNode(wb, master);
    window.__sfx = { peak() { an.getFloatTimeDomainData(buf); let p = 0; for (const x of buf) p = Math.max(p, Math.abs(x)); return p; }, get state() { return ctx.state; }, get levels() { return { master: +master.gain.value.toFixed(3), rain: +(nodes.rain?.g.gain.value ?? -1).toFixed(3), wind: +(nodes.wind?.g.gain.value ?? -1).toFixed(3), tire: +tg.gain.value.toFixed(3), wet: +wg.gain.value.toFixed(3), ratchet: +ratchetG.gain.value.toFixed(3), clicks: window.__sfxClicks || 0 }; } }; /* 시험용: 소리 크기가 상황대로 움직이는지 숫자로 봄 */
  } catch (e) { console.warn('[sfx]', e); } finally { loading = false; }
}
const to = (param, v, t = 0.25) => param.setTargetAtTime(v, ctx.currentTime, t); /* 크기를 뚝 바꾸지 않고 0.25초쯤에 걸쳐 따라감 */

export function sfxUpdate(s) {
  if (!ctx || !nodes) return; const on = s.on && s.vol > 0, v = on ? s.v : 0;
  to(master.gain, on ? s.vol : 0, 0.15);
  if (nodes.rain) to(nodes.rain.g.gain, on && s.rain > 0 ? 0.22 + 0.38 * clamp(s.rain, 0, 1) : 0, 0.6);
  if (nodes.wind) { const w = on ? clamp((s.wind - 2) / 14, 0, 1) : 0; to(nodes.wind.g.gain, 0.55 * Math.pow(w, 1.3), 0.5); to(nodes.wind.s.playbackRate, 0.85 + 0.4 * w, 0.5); }
  const k = clamp(v / 12, 0, 1); to(nodes.tg.gain, 0.2 * Math.pow(k, 1.2)); to(nodes.bp.frequency, 250 + 650 * k); to(nodes.wg.gain, s.rain > 0 ? 0.12 * k : 0);
  /* 라쳇: 딸깍을 0.25초 앞까지 미리 줄 세워 둠(프레임이 끊겨도 소리 간격은 고르게) */
  const coast = on && s.cadence < 5 && v > 1; to(ratchetG.gain, coast ? 0.16 : 0, 0.05);
  if (coast) { const gap = 1 / (v / 2.1 * 24), now = ctx.currentTime; if (nextClick < now) nextClick = now;
    while (nextClick < now + 0.25) { const c = ctx.createBufferSource(); c.buffer = clickBuf; c.playbackRate.value = 0.9 + Math.random() * 0.2; c.connect(nodes.rf); c.start(nextClick); nextClick += gap; window.__sfxClicks = (window.__sfxClicks || 0) + 1; } }
}

/** 천둥소리 (thunder.js 가 번개를 칠 때 부름): delay 초 뒤에, gain(0.3~1, 가까울수록 큼) 크기로. 녹음(snd/thunder.ogg — 픽사베이)이 있으면 그것을, 없으면 앱이 만든 우르릉(낮게 거른 잡음이 3초에 걸쳐 스러짐) */
export function sfxThunder(delay, gain) {
  if (!ctx || !master) return; const at = ctx.currentTime + Math.max(0, delay), g = ctx.createGain(); g.connect(master); window.__sfxThunder = (window.__sfxThunder || 0) + 1;
  if (thunderBuf) { const s = ctx.createBufferSource(); s.buffer = thunderBuf; s.playbackRate.value = 0.9 + Math.random() * 0.2; g.gain.value = 1.7 * gain; s.connect(g); s.start(at); return; } /* 1.7배: 처음 0.9배는 빗소리·바람에 묻혀 거의 안 들렸음(2026-12-07 무무 님 「소리도 나지 않아」 — 출력으로 재 보니 먼 천둥이 빗소리의 2배 남짓뿐) */
  const n = ctx.createBufferSource(), lp = ctx.createBiquadFilter(); n.buffer = noiseBuffer(3.2); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, at); lp.frequency.exponentialRampToValueAtTime(90, at + 2.6);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(1.6 * gain, at + 0.04); g.gain.exponentialRampToValueAtTime(0.5 * gain, at + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, at + 3.1); n.connect(lp).connect(g); n.start(at); n.stop(at + 3.2);
}

/** 소리 크기 막대를 움직일 때 들려주는 짧은 「쉭」(0.25초) — 멈춘 동안에도 크기를 가늠할 수 있게 */
export function sfxBlip(vol) {
  if (!ctx) return; const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; n.buffer = noiseBuffer(0.3); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.5 * vol), t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); n.connect(bp).connect(g).connect(ctx.destination); n.start(t); n.stop(t + 0.3);
}
