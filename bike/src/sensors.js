// 블루투스 센서: 속도·케이던스(CSC 0x1816) + 심박(0x180D)
export const CSC = {
  prevWheel: null, prevCrank: null, lastWheelMove: 0, lastCrankMove: 0,
  wheelRpm: 0, crankRpm: 0, hasCrank: false, hasWheel: false, wheelTotal: 0,
};
const smooth = (p, v) => (p > 0 ? p * 0.4 + v * 0.6 : v);

export function parseCsc(dv, now) {
  const flags = dv.getUint8(0); let off = 1; const out = {};
  if (flags & 1) { out.wRevs = dv.getUint32(off, true); out.wTime = dv.getUint16(off + 4, true); off += 6; }
  if (flags & 2) { out.cRevs = dv.getUint16(off, true); out.cTime = dv.getUint16(off + 2, true); }
  if (out.wRevs !== undefined) {
    CSC.hasWheel = true;
    const p = CSC.prevWheel;
    if (p) {
      const dr = (out.wRevs - p.revs + 4294967296) % 4294967296;
      const dt = ((out.wTime - p.time + 65536) % 65536) / 1024;
      if (dr > 0 && dt > 0 && dr < 500) {
        const rpm = (dr / dt) * 60;
        if (rpm < 2000) { CSC.wheelRpm = smooth(CSC.wheelRpm, rpm); CSC.lastWheelMove = now; }
        CSC.wheelTotal += dr;
      }
    }
    CSC.prevWheel = { revs: out.wRevs, time: out.wTime };
  }
  if (out.cRevs !== undefined) {
    CSC.hasCrank = true;
    const p = CSC.prevCrank;
    if (p) {
      const dr = (out.cRevs - p.revs + 65536) % 65536;
      const dt = ((out.cTime - p.time + 65536) % 65536) / 1024;
      if (dr > 0 && dt > 0 && dr < 50) {
        const rpm = (dr / dt) * 60;
        if (rpm < 250) { CSC.crankRpm = smooth(CSC.crankRpm, rpm); CSC.lastCrankMove = now; }
        // 페달 위치 맞추기(2026-12-02): 마지막 한 바퀴가 끝난 실제 시각 = 센서 시계 + (센서 시계와 내 시계의 차이 중 가장 작은 값)
        CSC.sensMs = (CSC.sensMs ?? 0) + dt * 1000; const gap = now - CSC.sensMs;
        CSC.clockGap = CSC.clockGap === undefined ? gap : Math.min(CSC.clockGap + 0.02, gap); // 조금씩 늘려 시계가 어긋나도 따라감
        CSC.crankEvt = { at: CSC.sensMs + CSC.clockGap, n: (CSC.crankEvt?.n || 0) + 1 };
      }
    }
    CSC.prevCrank = { revs: out.cRevs, time: out.cTime };
  }
  return out;
}
export const parseHr = (dv) => ((dv.getUint8(0) & 1) ? dv.getUint16(1, true) : dv.getUint8(1));

/** 지금 페달 회전수: 크랭크 센서 우선, 없으면 플라이휠 ÷ 비율 */
export function sensorCadence(now, ratio) {
  if (CSC.hasCrank) { if (now - CSC.lastCrankMove > 2500) CSC.crankRpm = 0; return CSC.crankRpm; }
  if (CSC.hasWheel) { if (now - CSC.lastWheelMove > 2500) CSC.wheelRpm = 0; return CSC.wheelRpm / (ratio || 1); }
  return 0;
}

export const HR = { value: 0, at: 0 };
export const hrLive = () => HR.value > 0 && performance.now() - HR.at < 5000;

/* ---------------- 블루투스 연결 ----------------
 * 같은 센서를 두 가지 길로 연결한다 (2026-11-29, 센서 도착 전 준비).
 *  - 웹(PC·태블릿 크롬): navigator.bluetooth
 *  - 앱(설치한 무무 라이딩): 앱 껍데기에 든 BluetoothLe 부품 — 앱 화면(WebView)에는 navigator.bluetooth 가 없다
 * 규칙: 연결 길을 늘리거나 고칠 때는 tools/bike/sensors.test.js 의 가짜 센서 시험(웹·앱 둘 다)을 통과시킨다. */
const U = (n) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
export const GATT = {
  sensor: { svc: U(0x1816), ch: U(0x2a5b), label: '케이던스 센서', none: '센서 없음', lack: '이 기기는 페달·바퀴 회전 신호를 보내지 않아요' },
  hr: { svc: U(0x180d), ch: U(0x2a37), label: '심박계', none: '심박 없음', lack: '이 기기는 심박 신호를 보내지 않아요' },
  batt: { svc: U(0x180f), ch: U(0x2a19) },
};
/** 점검 화면이 읽는 상태. state: '' 끊김 | 'wait' 연결 중 | 'on' 연결됨 */
const blank = () => ({ state: '', text: '', name: '', id: '', n: 0, at: 0, batt: null, since: 0, drops: 0 });
export const BT = { sensor: blank(), hr: blank(), log: [], way: '' };
export function btLog(text) { BT.log.push([Date.now(), String(text)]); if (BT.log.length > 80) BT.log.shift(); }
export function hexToDv(hex) { const m = String(hex || '').match(/[0-9a-fA-F]{2}/g) || []; return new DataView(Uint8Array.from(m.map((h) => parseInt(h, 16))).buffer); }
function feed(kind, dv) {
  const now = performance.now(), b = BT[kind]; b.n++; b.at = now;
  try { if (kind === 'sensor') parseCsc(dv, now); else { HR.value = parseHr(dv); HR.at = now; } } catch (e) { btLog(kind + ' 신호 해석 실패: ' + e.message); }
}
const CANCEL = Symbol('cancel');

/** 웹 블루투스 */
function webWay() {
  const B = navigator.bluetooth;
  return {
    name: '웹 블루투스',
    async pick(kind, wide) {
      const g = GATT[kind];
      try {
        const dev = await B.requestDevice(wide ? { acceptAllDevices: true, optionalServices: [g.svc, GATT.batt.svc] } : { filters: [{ services: [g.svc] }], optionalServices: [GATT.batt.svc] });
        return { id: dev.id, name: dev.name || '', raw: dev };
      } catch (e) { if (e.name === 'NotFoundError') throw CANCEL; throw e; }
    },
    async recall(saved) { if (!B.getDevices) return null; const dev = (await B.getDevices()).find((d) => d.id === saved.id); return dev ? { id: dev.id, name: dev.name || saved.name, raw: dev } : null; },
    async open(h, kind, onData, onDrop) {
      const g = GATT[kind];
      h.onDrop = onDrop; if (!h.hooked) { h.hooked = true; h.raw.addEventListener('gattserverdisconnected', () => h.onDrop && h.onDrop()); }
      const srv = await h.raw.gatt.connect(); h.srv = srv;
      let ch; try { ch = await (await srv.getPrimaryService(g.svc)).getCharacteristic(g.ch); } catch (e) { throw new Error(g.lack); }
      if (h.onVal) h.ch?.removeEventListener('characteristicvaluechanged', h.onVal);
      h.onVal = (e) => onData(e.target.value); h.ch = ch; ch.addEventListener('characteristicvaluechanged', h.onVal);
      await ch.startNotifications();
    },
    async battery(h) { const v = await (await (await h.srv.getPrimaryService(GATT.batt.svc)).getCharacteristic(GATT.batt.ch)).readValue(); return v.getUint8(0); },
    async close(h) { h.onDrop = null; try { h.raw.gatt.disconnect(); } catch (e) { /* 이미 끊김 */ } },
  };
}
/** 앱 껍데기의 BluetoothLe 부품 (@capacitor-community/bluetooth-le 6.x 의 원래 호출 형식: 값은 16진 글자) */
function appWay(P) {
  let ready = null;
  const init = () => (ready ||= (async () => {
    await P.initialize({ androidNeverForLocation: true });
    const en = await P.isEnabled();
    if (!en.value) { try { await P.requestEnable(); } catch (e) { ready = null; throw new Error('태블릿의 블루투스가 꺼져 있어요. 켠 뒤 다시 눌러 주세요'); } }
  })().catch((e) => { ready = null; throw e; }));
  return {
    name: '앱 블루투스',
    async pick(kind, wide) {
      await init(); const g = GATT[kind];
      try { const d = await P.requestDevice(wide ? { optionalServices: [g.svc, GATT.batt.svc] } : { services: [g.svc], optionalServices: [GATT.batt.svc] }); return { id: d.deviceId, name: d.name || '' }; }
      catch (e) { if (/cancel/i.test(e?.message || '')) throw CANCEL; throw e; }
    },
    async recall(saved) { await init(); return { id: saved.id, name: saved.name || '' }; }, /* 안드로이드는 기기 주소만 알면 고르는 창 없이 바로 연결 */
    async open(h, kind, onData, onDrop) {
      await init(); const g = GATT[kind];
      for (const l of h.ls || []) { try { await l.remove(); } catch (e) { /* 무시 */ } } h.ls = [];
      h.ls.push(await P.addListener('disconnected|' + h.id, () => onDrop()));
      await P.connect({ deviceId: h.id, timeout: 12000 });
      h.ls.push(await P.addListener(`notification|${h.id}|${g.svc}|${g.ch}`, (ev) => onData(hexToDv(ev?.value))));
      try { await P.startNotifications({ deviceId: h.id, service: g.svc, characteristic: g.ch }); }
      catch (e) { try { await P.disconnect({ deviceId: h.id }); } catch (e2) { /* 무시 */ } throw new Error(/not found|no such|서비스/i.test(e?.message || '') ? g.lack : (e?.message || '신호 받기 실패')); }
    },
    async battery(h) { const r = await P.read({ deviceId: h.id, service: GATT.batt.svc, characteristic: GATT.batt.ch }); return hexToDv(r.value).getUint8(0); },
    async close(h) { for (const l of h.ls || []) { try { await l.remove(); } catch (e) { /* 무시 */ } } h.ls = []; try { await P.disconnect({ deviceId: h.id }); } catch (e) { /* 이미 끊김 */ } },
  };
}
export function pickWay() {
  const C = window.Capacitor;
  if (C?.isNativePlatform?.() && C.Plugins?.BluetoothLe) return appWay(C.Plugins.BluetoothLe);
  if (navigator.bluetooth) return webWay();
  return null;
}

const KEY = 'bike2.bt'; /* 이 기기에서 마지막으로 연결한 센서 (계정으로 옮기지 않음 — 기기마다 다름) */
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 저장 못 해도 연결은 됨 */ } };

/** onStatus(kind, state, text): state = '' | 'wait' | 'on' */
export function makeBluetooth(onStatus, toast) {
  const way = pickWay(); BT.way = way ? way.name : '없음';
  const hs = { sensor: null, hr: null }, gen = { sensor: 0, hr: 0 };
  const set = (kind, state, text) => { const b = BT[kind]; b.state = state; b.text = text; onStatus(kind, state, text); };
  const none = () => { toast(window.Capacitor?.isNativePlatform?.() ? '이 앱 버전에는 블루투스 부품이 없어요. 앱을 새로 설치해 주세요.' : '이 브라우저는 블루투스를 지원하지 않아요. 안드로이드 태블릿의 「크롬」이나 무무 라이딩 앱으로 열어 주세요.', 5000); };

  async function attach(kind, h, my) {
    const g = GATT[kind], b = BT[kind];
    set(kind, 'wait', '연결 중…');
    await way.open(h, kind, (dv) => { if (gen[kind] === my) feed(kind, dv); }, () => { if (gen[kind] === my) drop(kind); });
    if (gen[kind] !== my) return;
    if (kind === 'sensor') { CSC.prevWheel = CSC.prevCrank = null; }
    b.name = h.name || g.label; b.id = h.id; b.since = Date.now(); b.batt = null;
    set(kind, 'on', b.name + ' 연결됨'); btLog(`${g.label} 연결됨: ${b.name}`);
    way.battery(h).then((v) => { if (gen[kind] === my) { b.batt = v; btLog(`${g.label} 배터리 ${v}%`); } }).catch(() => { /* 배터리 값을 안 주는 센서도 많음 */ });
  }
  async function drop(kind) {
    const h = hs[kind], my = gen[kind], g = GATT[kind]; if (!h) return;
    BT[kind].drops++; btLog(`${g.label} 끊김 — 다시 연결 시도`);
    set(kind, 'wait', '끊김 — 다시 연결 중…');
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      if (gen[kind] !== my) return;
      try { await attach(kind, h, my); return; } catch (e) { btLog(`${g.label} 다시 연결 실패 ${i + 1}/5: ${e?.message || e}`); }
    }
    if (gen[kind] === my) set(kind, '', kind === 'sensor' ? '센서 끊김 — 다시 연결해 주세요' : '심박 끊김 — 다시 연결해 주세요');
  }
  /** wide = true: 신호 종류로 거르지 않고 주변의 모든 블루투스 기기를 보여 줌 (목록에 안 나오는 센서용) */
  async function connect(kind, wide = false) {
    if (!way) { none(); return false; }
    const g = GATT[kind]; let h;
    try { h = await way.pick(kind, wide); } catch (e) { if (e === CANCEL) return false; btLog(`${g.label} 고르기 실패: ${e?.message || e}`); toast(`${g.label} 찾기 실패: ` + (e?.message || e), 5000); return false; }
    const my = ++gen[kind]; if (hs[kind] && hs[kind].id !== h.id) way.close(hs[kind]);
    hs[kind] = h;
    try {
      await attach(kind, h, my);
      const o = saved(); o[kind] = { id: h.id, name: h.name }; save(o);
      if (kind === 'sensor') toast('센서가 연결됐어요. 페달을 밟아 보세요.');
      return true;
    } catch (e) { btLog(`${g.label} 연결 실패: ${e?.message || e}`); if (gen[kind] === my) { Object.assign(BT[kind], blank()); if (kind === 'hr') HR.value = 0; set(kind, '', g.none); hs[kind] = null; } /* 실패하면 앞 기기의 이름·신호 수가 화면에 남지 않게 비움 */ toast(`${g.label} 연결 실패: ` + (e?.message || e), 5000); return false; }
  }
  /** 지난번에 쓴 센서를 고르는 창 없이 다시 연결 (앱 시작·주행 시작 때). 조용히 실패함 */
  async function resume() {
    if (!way) return;
    const o = saved();
    await Promise.all(['sensor', 'hr'].map(async (kind) => {
      if (!o[kind] || BT[kind].state) return;
      const my = ++gen[kind];
      try { const h = await way.recall(o[kind]); if (!h || gen[kind] !== my) return; hs[kind] = h; await attach(kind, h, my); }
      catch (e) { btLog(`${GATT[kind].label} 자동 연결 실패: ${e?.message || e}`); if (gen[kind] === my) { set(kind, '', (o[kind].name || GATT[kind].label) + ' 꺼져 있음'); hs[kind] = null; } }
    }));
  }
  function forget(kind) { gen[kind]++; if (hs[kind]) way?.close(hs[kind]); hs[kind] = null; const o = saved(); delete o[kind]; save(o); Object.assign(BT[kind], blank()); if (kind === 'hr') HR.value = 0; set(kind, '', GATT[kind].none); btLog(`${GATT[kind].label} 잊음`); }
  return { connect, resume, forget, connectSensor: () => connect('sensor'), connectHr: () => connect('hr'), remembered: saved, way: way ? way.name : '' };
}
