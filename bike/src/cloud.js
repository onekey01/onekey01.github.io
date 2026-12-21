// 구글 로그인 + 기록 함께 쓰기 (Firebase). PC·태블릿에서 같은 계정이면 레벨·보상·기록이 같아짐
// 저장 구조: users/{uid} = 레벨·보상·최고기록·꾸미기,  users/{uid}/rides/{id} = 운동 기록 한 건씩
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential, signOut, onAuthStateChanged, getRedirectResult } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, deleteDoc, collection, getDocs, writeBatch, query, where, serverTimestamp } from 'firebase/firestore';
import { FIREBASE } from './firebaseConfig.js';

let app, auth, db, user = null, pushTimer = null;

/**
 * hooks: getLocal() → { prof, cfg, history }  지금 이 기기의 자료
 *        applyMerged({ prof, cfg, history })     합친 결과를 이 기기에 반영
 *        onStatus(text, state)                    화면 표시
 */
export function initCloud(hooks) {
  try {
    app = initializeApp(FIREBASE);
    auth = getAuth(app);
    db = initializeFirestore(app, { localCache: persistentLocalCache(), ignoreUndefinedProperties: true }); /* 빈 값(undefined)이 섞여도 저장이 통째로 실패하지 않게 (2026-11-28) */ // 인터넷이 끊겨도 저장해 두었다가 다시 연결되면 올림
  } catch (e) { hooks.onStatus('로그인 기능을 불러오지 못했어요', ''); return null; }
  getRedirectResult(auth).catch(() => {});
  onAuthStateChanged(auth, async (u) => {
    user = u;
    if (!u) { hooks.onStatus('로그인하면 PC·태블릿 기록이 합쳐져요', ''); hooks.onUser(null); return; }
    hooks.onUser(u);
    hooks.onStatus('기록 맞추는 중…', 'wait');
    try { await sync(hooks); hooks.onStatus('☁️ 기록이 PC·태블릿과 맞춰졌어요', 'on'); }
    catch (e) { hooks.onStatus('기록 맞추기 실패 — 인터넷을 확인해 주세요', ''); console.warn('[sync]', e); }
  });
  return {
    async login() {
      // 앱(안드로이드): 웹뷰 안에서는 구글이 로그인 창을 막음 → 기기 기본 구글 계정 고르기 창(네이티브)으로 받은 토큰으로 로그인 (2026-11-27)
      if (window.Capacitor?.isNativePlatform?.()) {
        const FA = window.Capacitor.Plugins?.FirebaseAuthentication;
        if (!FA) throw Object.assign(new Error('이 앱 버전은 구글 로그인을 지원하지 않아요. 새 버전을 설치해 주세요'), { code: 'app/old-shell' });
        const r = await FA.signInWithGoogle(); // skipNativeAuth: 토큰만 받고 로그인은 아래 웹 쪽에서
        const idToken = r?.credential?.idToken; if (!idToken) return; // 사용자가 창을 닫음
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken, r.credential.accessToken));
        return;
      }
      const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      try { await signInWithPopup(auth, p); }
      catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, p);
        else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    logout: async () => { try { await window.Capacitor?.Plugins?.FirebaseAuthentication?.signOut(); } catch (e) { /* 앱 아님 */ } await signOut(auth); }, // 앱은 기기 쪽 구글 선택도 풀어야 다음에 계정을 다시 고를 수 있음
    get user() { return user; },
    removeRide(id) { if (user) deleteDoc(doc(db, 'users', user.uid, 'rides', String(id))).catch((e) => console.warn('[del]', e)); },
    /** 기기에서 바뀐 내용을 올림 (잦은 저장을 3초 단위로 묶음) */
    push(local, newRide) {
      if (!user) return;
      if (newRide) setDoc(doc(db, 'users', user.uid, 'rides', String(newRide.id)), clean(newRide)).catch((e) => console.warn('[push ride]', e));
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => setDoc(doc(db, 'users', user.uid), profileDoc(local), { merge: true }).catch((e) => console.warn('[push]', e)), 3000);
    },
  };
}

import { LOOK, clean, lookDoc } from './clouddoc.js';
const profileDoc = (local) => ({ xp: local.prof.xp ?? 0, xpFix: local.prof.xpFix ? 1 : 0, bestFix: local.prof.bestFix ? 1 : 0, best: clean(local.prof.best ?? {}), done: clean(local.prof.done ?? {}), items: clean(local.prof.items ?? {}), shopV: local.prof.shopV ?? 1, petGift: local.prof.petGift ?? null, lvRule: local.prof.lvRule ?? 0, lvBonus: local.prof.lvBonus ?? 0, look: lookDoc(local.cfg), updatedAt: serverTimestamp() });

/** 이 기기 자료와 계정 자료를 합침: 경험치는 큰 쪽, 최고 기록은 빠른 쪽, 완주 표시·산 물건은 둘 다, 운동 기록은 합집합 */
async function sync(hooks) {
  const local = hooks.getLocal();
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  const remote = snap.exists() ? snap.data() : null;
  const prof = { ...local.prof };
  const cfg = { ...local.cfg };
  if (remote) {
    prof.xp = Math.max(local.prof.xp || 0, remote.xp || 0);
    prof.bestFix = local.prof.bestFix && remote.bestFix ? 1 : 0; /* 최고 기록·완주 표시 정리(2026-12-05): 양쪽 다 지운 뒤의 값일 때만 믿음 */
    prof.xpFix = local.prof.xpFix && remote.xpFix ? 1 : 0; // 시험 경험치 정리: 양쪽 다 정리된 값일 때만 그대로 믿음 — 아니면 앱이 합친 기록으로 다시 셈
    prof.best = { ...(remote.best || {}) };
    for (const [k, v] of Object.entries(local.prof.best || {})) if (!prof.best[k] || v < prof.best[k]) prof.best[k] = v;
    prof.done = { ...(remote.done || {}), ...(local.prof.done || {}) };
    prof.petGift = local.prof.petGift || remote.petGift || null; // 레벨 3 선물은 한 번만
    prof.lvRule = Math.min(local.prof.lvRule || 0, remote.lvRule || 0); // 레벨 규칙 2(2026-12-21): 양쪽 다 옮겼을 때만 끝난 것으로 — 아니면 앱이 합친 경험치로 다시 보정치를 셈
    prof.lvBonus = Math.max(local.prof.lvBonus || 0, remote.lvBonus || 0);
    prof.items = { ...(remote.items || {}), ...(local.prof.items || {}) }; // 산 물건은 합집합 → 쓴 경험치(낸 값의 합)도 저절로 맞음
    if (remote.look) for (const k of LOOK) if (remote.look[k] !== undefined) cfg[k] = remote.look[k]; // 꾸미기·몸무게는 계정 쪽을 따름
    if (remote.look?.petLooks || local.cfg.petLooks) cfg.petLooks = { ...(local.cfg.petLooks || {}), ...(remote.look?.petLooks || {}) }; // 펫 모습은 한 번 정하면 못 바꿈 → 마리마다 합침(계정 쪽 우선)
  }
  // 운동 기록 합치기
  /* 2026-12-20: 열 때마다 기록 전부를 읽던 것을 「지난번 맞춘 뒤 새로 생긴 기록만」 읽게 바꿈(무료 요금제 하루 읽기 5만 건 아끼기).
     처음 맞추는 기기·계정은 전부 읽음. sinceKey 는 계정마다 따로. */
  const sinceKey = 'bike2.cloudSince.' + user.uid;
  let since = 0; try { since = +localStorage.getItem(sinceKey) || 0; } catch (e) { /* 저장소 막힘 */ }
  if (since && !local.history.some((r) => r.start === since)) since = 0; // 이 기기 기록에 지난번 맞춘 마지막 기록이 없으면(지움·다른 계정 등) 전부 다시 읽음
  const col = collection(db, 'users', user.uid, 'rides');
  const rs = await getDocs(since ? query(col, where('start', '>', since)) : col);
  const byId = new Map();
  rs.forEach((d) => byId.set(String(d.id), d.data()));
  const toUpload = local.history.filter((r) => !byId.has(String(r.id)) && (!since || (r.start || 0) > since));
  for (const r of local.history) byId.set(String(r.id), r);
  const history = [...byId.values()].sort((a, b) => b.start - a.start);
  if (toUpload.length) {
    for (let i = 0; i < toUpload.length; i += 400) {
      const b = writeBatch(db);
      toUpload.slice(i, i + 400).forEach((r) => b.set(doc(db, 'users', user.uid, 'rides', String(r.id)), r));
      await b.commit();
    }
  }
  await setDoc(ref, profileDoc({ prof, cfg }), { merge: true });
  const newest = history.reduce((m, r) => Math.max(m, r.start || 0), since);
  try { localStorage.setItem(sinceKey, String(newest)); } catch (e) { /* 저장소 막힘 */ }
  hooks.applyMerged({ prof, cfg, history });
}
