// 구글 계정 연결 · 로그인 · 토큰 · 구글 API 요청(gFetch). 시트 파일은 google-files.js, 동기화는 google-sync.js
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 구글 계정 연결 (drive.file: 사용자가 고르거나 앱이 만든 파일만) ───────── */
// 공개해도 되는 값이에요(클라이언트 ID·브라우저 API 키는 앱에 들어가는 공개 값). 설정 방법: GOOGLE_SETUP.md
const GOOGLE = {
  clientId: '919106003112-de97gm5uit7f9imrgrusrugj6t4g9v0s.apps.googleusercontent.com',        // OAuth 클라이언트 ID (웹 애플리케이션) … .apps.googleusercontent.com
  apiKey:   'AIzaSyA737jtGTgXBmwvRO-DuAgPvxDMVWN3CZQ',        // Picker용 브라우저 API 키 (HTTP 리퍼러 제한)
  appId:    '919106003112',        // Google Cloud 프로젝트 번호 (숫자)
  authServer: 'https://auth.alllever.app',   // 로그인 유지 서버 (server/ 폴더)
  pickerPage: 'https://cham0919.github.io/AllLever-asset/picker.html',   // 앱에서 시트 선택 창을 여는 웹 페이지 (alllever.app에서는 사파리가 구글 쿠키를 막아 실패해서 이 주소 유지)
};
const MIME_SHEET = 'application/vnd.google-apps.spreadsheet';
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const gReady = () => !!(GOOGLE.clientId && GOOGLE.apiKey && GOOGLE.appId);
let gTok = null;   // 접근 토큰은 메모리에만 (약 1시간)
const loadJs = src => new Promise((ok, bad) => {
  if (document.querySelector(`script[src="${src}"]`)) return ok();
  const el = document.createElement('script'); el.src = src; el.async = true; el.onload = ok; el.onerror = () => bad(new Error('구글 스크립트를 불러오지 못했어요')); document.head.append(el);
});
/* ───────── 로그인 세션 값 보관 ─────────
   앱(아이폰·안드로이드): 키체인·키스토어(SecureStore 플러그인). 다른 앱이나 백업으로 꺼낼 수 없어요.
   웹: 이 브라우저의 저장 공간. 플러그인이 없는 예전 앱에서도 웹 방식으로 동작해요. */
const SID_RE = /^[\w-]{40,64}$/;
let sidMem, sidSecure = null;   // sidMem: 앱에서 한 번 읽은 값 (undefined = 아직 안 읽음)
// 플러그인 객체는 async 함수에서 돌려주면 안 돼요 (Capacitor 플러그인은 then이 있는 것처럼 보여서 기다리다 멈춰요). 그래서 쓸 수 있는지만 돌려줘요.
const SS = () => nativePlugin('SecureStore');
async function secureOk(){
  if (!NATIVE) return false;
  if (sidSecure === null){ try { await SS().get({key: 'gsid'}); sidSecure = true; } catch(e){ sidSecure = false; } }   // 구현이 없으면 웹 방식
  return sidSecure;
}
async function sidGet(){
  if (!(await secureOk())) return LS.get('gsid', null);
  if (sidMem !== undefined) return sidMem;
  let v = null;
  try { v = (await SS().get({key: 'gsid'})).value || null; } catch(e){}
  const old = LS.get('gsid', null);   // 예전 버전이 브라우저 저장 공간에 둔 값은 키체인으로 옮기고 지워요
  if (!v && old && SID_RE.test(old)){ try { await SS().set({key: 'gsid', value: old}); v = old; } catch(e){ return old; } }
  if (old) LS.del('gsid');
  return sidMem = v;
}
async function sidSet(v){
  if (await secureOk()){ try { await SS().set({key: 'gsid', value: v}); sidMem = v; LS.del('gsid'); return; } catch(e){} }
  LS.set('gsid', v); sidMem = undefined;
}
async function sidDel(){
  sidMem = undefined; LS.del('gsid');
  if (await secureOk()) try { await SS().remove({key: 'gsid'}); sidMem = null; } catch(e){}
}
// 토큰 받기: 기기에 저장된 세션으로 로그인 유지 서버에서 새 토큰을 조용히 받아요 (다시 로그인할 필요 없음).
// 서버가 하루에 한 번 새 세션 값을 주면 바로 바꿔 저장해요. 옛 값은 곧 쓸 수 없게 돼서, 빼돌린 값이 있어도 오래 못 써요.
// 세션이 없거나 서버가 다시 로그인하라고 하면, 사용자가 누른 동작일 때만 구글 로그인 화면으로 이동해요.
const gServer = () => GOOGLE.authServer.replace(/\/+$/, '');
let tokReq = null;
function serverToken(){   // 동시에 여러 번 불려도 서버 요청은 하나만 (세션 값 교체가 엇갈리지 않게). 웹은 여러 탭 사이에도 한 번에 하나
  if (tokReq) return tokReq;
  const run = async () => {
    if (gTok && Date.now() < gTok.exp - 60e3) return gTok.v;
    const sid = await sidGet(); if (!sid) return null;
    let r;
    try { r = await fetch(gServer() + '/token', {method: 'POST', headers: {Authorization: 'Bearer ' + sid, 'X-Alv-Rotate': '1'}, cache: 'no-store'}); }
    catch(e){ throw new Error('로그인 서버에 연결하지 못했어요'); }
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.access_token){
      if (j.sid && SID_RE.test(j.sid)) await sidSet(j.sid);
      gTok = {v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000};
      if (j.email && j.email !== S.guser){ S.guser = j.email; LS.set('guser', j.email); }
      return gTok.v;
    }
    if (r.status === 401){   // 권한 취소·만료·보안상 로그아웃 → 다시 로그인
      await sidDel();
      if (j.error === 'reused') toast('보안을 위해 구글 로그인이 해제됐어요. 다시 로그인해 주세요');
      return null;
    }
    throw new Error('로그인 서버 응답 오류');
  };
  const locked = !NATIVE && navigator.locks?.request ? () => navigator.locks.request(LSP + 'token', run) : run;
  return tokReq = locked().finally(() => { tokReq = null; });
}
async function gToken(interactive, pending){
  if (gTok && Date.now() < gTok.exp - 60e3) return gTok.v;
  const t = await serverToken(); if (t) return t;
  if (!interactive) return null;
  if (NATIVE){ await nativeLogin(); return gToken(false); }   // 앱: 로그인 창을 띄웠다가 돌아오면 바로 이어서
  gLogin(pending || 'sync');
  return new Promise(() => {});   // 구글 로그인 화면으로 이동 중
}
// 구글 요청 대기 시간 제한(12/2): 응답이 멈추면 저장·동기화가 앱을 끌 때까지 같이 멈췄어요.
// 읽기 30초 · 파일 내려받기 90초 · 쓰기 60초가 지나면 연결 오류(TypeError)로 보고 '저장 대기'에 남겨 다시 시도해요.
const G_TIMEOUT = (url, opt) => /\/export\?|[?&]alt=media/.test(url) ? 90e3 : (opt.method && opt.method !== 'GET') ? 60e3 : 30e3;
// 구글 요청 한도(429)에 걸리면 잠깐 기다렸다 다시 보내요 (2·4·8·16초 + 흔들기, Retry-After가 있으면 그만큼). 429는 처리 안 된 요청이라 다시 보내도 안전해요 (12/3 QA S2-2)
const G_RETRY = [2000, 4000, 8000, 16000];
async function gFetch(url, opt = {}, tok){
  let r;
  for (let k = 0; ; k++){
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), G_TIMEOUT(url, opt));   // 본문 받기까지 포함해요(타이머는 안 지워도 끝난 요청엔 영향 없어요)
    if (opt.signal) opt.signal.addEventListener('abort', () => ac.abort(), {once: true});
    try { r = await fetch(url, {...opt, signal: ac.signal, headers: {...(opt.headers || {}), Authorization: 'Bearer ' + tok}}); }
    catch(e){ clearTimeout(t); if (e?.name === 'AbortError') throw new TypeError('구글 응답이 늦어요'); throw e; }
    if (r.status !== 429 || k >= G_RETRY.length || opt.signal?.aborted) break;
    const ra = +r.headers.get('Retry-After'), wait = ra > 0 ? Math.min(ra * 1000, 30000) : G_RETRY[k] + Math.random() * 1000;
    await new Promise(res => setTimeout(res, wait));
  }
  if (r.status === 401){ gTok = null; throw Object.assign(new Error('구글 로그인이 만료됐어요'), {auth: true}); }
  if (r.status === 404) throw Object.assign(new Error('파일이 삭제됐거나 접근 권한이 없어요'), {gone: true, status: 404});
  if (r.status === 403) throw Object.assign(new Error('이 시트를 고칠 권한이 없어요'), {status: 403});
  if (r.status === 429) throw Object.assign(new Error('구글 요청이 많아 잠시 뒤 다시 저장할게요'), {status: 429, busy: true});
  if (r.status >= 500) throw Object.assign(new Error('구글 서버가 잠시 불안정해요. 잠시 뒤 다시 저장할게요'), {status: r.status, busy: true});
  if (!r.ok){ console.warn('google', r.status, url); throw Object.assign(new Error('구글에서 요청을 처리하지 못했어요'), {status: r.status}); }
  return r;
}
function gLogin(pending){
  // 일회용 확인값: 이 기기에서 시작한 로그인만 돌아올 때 받아들여요 (남이 보낸 로그인 링크로 다른 계정이 심어지는 것 방지)
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
  try { sessionStorage.setItem(LSP + 'pending', pending); localStorage.setItem(LSP + 'nonce', nonce); } catch(e){}
  const back = location.origin + location.pathname;
  location.href = gServer() + '/auth/start?return=' + encodeURIComponent(back) + '&nonce=' + nonce + (S.guser ? '&hint=' + encodeURIComponent(S.guser) : '');
}
/* ───────── 아이폰·안드로이드 앱: 시스템 로그인 창 ─────────
   구글은 앱 내부 화면(WebView)에서의 로그인을 막아요. 그래서 앱에서는
   아이폰: ASWebAuthenticationSession(앱에 넣은 WebAuth 플러그인), 안드로이드: Chrome Custom Tabs(@capacitor/browser)로
   로그인 서버 주소를 열고, com.alllever.asset:// 주소로 돌아오면 그 주소를 받아요. */
const APP_SCHEME = 'com.alllever.asset';
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256b64u(text){
  if (!crypto.subtle) throw new Error('이 기기에서는 안전한 로그인을 쓸 수 없어요');
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}
let nativeOpen = null;   // 진행 중인 창 (두 번 열리지 않게)
async function nativeAuthSession(url, host){
  if (nativeOpen) throw new Error('이미 창이 열려 있어요');
  const ios = window.Capacitor.getPlatform() === 'ios';
  nativeOpen = holdLock(async () => {
    if (ios) return (await nativePlugin('WebAuth').start({url, scheme: APP_SCHEME})).url;
    const App = nativePlugin('App'), Browser = nativePlugin('Browser');   // 안드로이드: 앱 주소로 돌아오거나 창을 닫을 때까지 기다려요
    let subs = [];
    try {
      return await new Promise(async (ok, bad) => {
        subs.push(await App.addListener('appUrlOpen', e => { if (String(e.url || '').startsWith(`${APP_SCHEME}://${host}`)) ok(e.url); }));
        subs.push(await Browser.addListener('browserFinished', () => setTimeout(() => bad(Object.assign(new Error('로그인 창을 닫았어요'), {canceled: true})), 800)));
        await Browser.open({url, presentationStyle: 'popover'});
      });
    } finally { subs.forEach(s => s.remove()); Browser.close().catch(() => {}); }
  });
  try { return await nativeOpen; }
  catch(e){ if (e.code === 'canceled' || e.canceled) throw Object.assign(new Error(host === 'auth' ? '로그인 창을 닫았어요' : '시트 선택 창을 닫았어요'), {canceled: true}); throw e; }
  finally { nativeOpen = null; }
}
// 로그인: 앱만 아는 값(verifier)을 만들고 그 해시만 서버에 보내요. 돌아온 일회용 코드는 verifier가 있어야 세션으로 바꿀 수 있어서,
// 다른 앱이 com.alllever.asset:// 주소를 가로채도 쓸 수 없어요 (PKCE).
async function nativeLogin(){
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32))), cc = await sha256b64u(verifier);
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const q = new URLSearchParams({return: `${APP_SCHEME}://auth`, nonce, cc}); if (S.guser) q.set('hint', S.guser);
  const back = await nativeAuthSession(gServer() + '/auth/start?' + q, 'auth');
  const h = new URLSearchParams(String(back).split('#')[1] || '');
  if (h.get('alv_nonce') !== nonce) throw new Error('이 기기에서 시작한 로그인이 아니에요. 다시 시도해 주세요');
  if (h.has('alv_err')){ const e = h.get('alv_err');
    throw new Error(e === 'access_denied' || e === 'denied' ? '구글 권한을 허용하지 않았어요' : e === 'scope' ? '구글 드라이브 권한에 체크해야 시트를 볼 수 있어요' : '구글 로그인을 마치지 못했어요 (' + e + ')'); }
  busy('구글 계정을 연결하는 중이에요');
  try {
  let r, j;
  try { r = await fetch(gServer() + '/auth/exchange', {method: 'POST', headers: {'Content-Type': 'application/json'}, cache: 'no-store', body: JSON.stringify({code: h.get('alv_code'), verifier})}); j = await r.json(); }
  catch(e){ throw new Error('로그인 서버에 연결하지 못했어요'); }
  if (!r.ok || !SID_RE.test(j.sid || '')) throw new Error('구글 로그인을 마치지 못했어요. 다시 시도해 주세요');
  await sidSet(j.sid);
  if (j.email){ S.guser = j.email; LS.set('guser', j.email); }
  } finally { busy(); }
}

// 구글 로그인에서 돌아왔을 때: 주소의 #alv_sid=… 를 저장하고 주소창에서 지운 뒤, 하려던 동작을 이어서 해요.
function gReturn(){
  const h = new URLSearchParams(location.hash.slice(1));
  if (LS.get('pnonce', null) && (h.has('alv_picked') || h.has('alv_err'))) return shareReturn(h);
  if (!h.has('alv_sid') && !h.has('alv_err')) return null;
  history.replaceState(null, '', location.pathname + location.search);
  let pending = null, nonce = null;
  try { pending = sessionStorage.getItem(LSP + 'pending'); sessionStorage.removeItem(LSP + 'pending'); nonce = localStorage.getItem(LSP + 'nonce'); localStorage.removeItem(LSP + 'nonce'); } catch(e){}
  if (!nonce || h.get('alv_nonce') !== nonce){ if (h.has('alv_sid')) toast('이 기기에서 시작한 로그인이 아니라서 무시했어요. 다시 로그인해 주세요'); return null; }
  if (h.has('alv_err')){
    const e = h.get('alv_err');
    toast(e === 'access_denied' || e === 'denied' ? '구글 권한을 허용하지 않았어요' : e === 'scope' ? "구글 드라이브 권한에 체크해야 시트를 볼 수 있어요" : '구글 로그인을 마치지 못했어요 (' + e + ')');
    return null;
  }
  const sid = h.get('alv_sid');
  if (!SID_RE.test(sid)){ toast('로그인 정보가 올바르지 않아요. 다시 시도해 주세요'); return null; }
  LS.set('gsid', sid);   // 웹에서만 오는 경로예요 (앱은 nativeLogin)
  if (h.get('alv_email')){ S.guser = h.get('alv_email'); LS.set('guser', S.guser); }
  return pending || 'sync';
}
async function gWhoAmI(tok){
  try { const j = await (await gFetch('https://www.googleapis.com/oauth2/v3/userinfo', {}, tok)).json();
    if (j.email){ S.guser = j.email; LS.set('guser', j.email); } } catch(e){}
}
