// 확인창(웹·앱 공통)과 아이폰·안드로이드 앱 전용 기능: 앱 잠금, 알림, 진동, 링크·내보내기
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)

/* ───────── 확인창: 브라우저 기본 confirm·prompt 대신 앱 화면 ───────── */
function dialog({msg = '', title = '', ok = '확인', cancel = '취소', danger = false, input = null}){
  return new Promise(done => {
    const prev = document.activeElement, el = document.createElement('div');
    el.className = 'dlg-bg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="dlg">${title ? `<b class="dlg-t">${esc(title)}</b>` : ''}${msg ? `<p class="dlg-m">${String(msg).split('\n').map(l => /^\s*[•·]\s/.test(l) ? `<span class="nbul">${esc(l.replace(/^\s*[•·]\s*/, ''))}</span>` : esc(l) + '<br>').join('').replace(/<br>$/, '')}</p>` : ''}
      ${input ? `<input class="dlg-i" maxlength="${input.max || 30}" inputmode="${input.mode || 'text'}" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value ?? '')}">` : ''}
      <div class="dlg-b">${cancel ? `<button class="dlg-c">${esc(cancel)}</button>` : ''}<button class="dlg-o${danger ? ' danger' : ''}">${esc(ok)}</button></div></div>`;
    document.body.append(el);
    const inp = el.querySelector('.dlg-i');
    const end = v => { el.classList.add('out'); setTimeout(() => el.remove(), 160); document.removeEventListener('keydown', key, true); prev?.focus?.(); done(v); };
    const key = e => { if (e.key === 'Escape'){ e.preventDefault(); end(input ? null : false); } else if (e.key === 'Enter' && (inp || !e.target.closest('.dlg-c'))){ e.preventDefault(); el.querySelector('.dlg-o').click(); } };
    document.addEventListener('keydown', key, true);
    el.querySelector('.dlg-o').onclick = () => end(input ? inp.value : true);
    const c = el.querySelector('.dlg-c'); if (c) c.onclick = () => end(input ? null : false);
    el.onclick = e => { if (e.target === el) end(input ? null : false); };
    requestAnimationFrame(() => { el.classList.add('on'); (inp || el.querySelector('.dlg-o')).focus(); if (inp) inp.select(); });
  });
}
const ask = (msg, opt = {}) => dialog({msg, ...opt});
const askText = (title, opt = {}) => dialog({title, msg: opt.msg || '', ok: opt.ok || '확인', input: {value: opt.value, placeholder: opt.placeholder, mode: opt.mode, max: opt.max}});

/* ───────── 진동 (앱에서만) ───────── */
function haptic(kind = 'light'){
  if (!NATIVE) return;
  const H = nativePlugin('Haptics'); if (!H) return;
  (kind === 'warn' ? H.notification({type: 'WARNING'}) : H.impact({style: kind === 'medium' ? 'MEDIUM' : 'LIGHT'})).catch(() => {});
}

/* ───────── 앱에서 다른 화면을 잠깐 열 때 (로그인 창·공유·파일 고르기·링크) 잠금이 걸리지 않게 ───────── */
let lockHold = 0;
async function holdLock(fn){ lockHold++; try { return await fn(); } finally { setTimeout(() => { lockHold = Math.max(0, lockHold - 1); }, 1500); } }

/* ───────── 링크: 앱에서는 앱 안 브라우저 창으로 ───────── */
const WEB_BASE = 'https://alllever.app/';   // 앱 안의 페이지(개인정보 처리방침 등)는 웹 주소로 열어요
function openExternal(url){
  let u; try { u = new URL(url, location.href); } catch(e){ return; }
  if (u.origin === location.origin) u = new URL(u.pathname.replace(/^\//, '') + u.search + u.hash, WEB_BASE);
  if (!/^https?:$/.test(u.protocol)) return;
  holdLock(() => nativePlugin('Browser').open({url: u.href, presentationStyle: 'popover'})).catch(() => toast('링크를 열지 못했어요'));
}
if (NATIVE) document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return;
  const href = a.getAttribute('href'); if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
  if (a.target === '_blank' || /^https?:/i.test(href)){ e.preventDefault(); openExternal(a.href); }
}, true);

/* ───────── 엑셀 파일 내보내기: 웹은 다운로드, 앱은 공유 창(파일 앱 저장·메시지·메일) ───────── */
const b64Of = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
async function saveFiles(list){   // list: [{name, wb}] (앱에서 만든 엑셀) 또는 [{name, buf}] (받은 파일 그대로)
  if (!NATIVE){
    list.forEach(({name, wb, buf}, i) => setTimeout(() => {
      if (wb) return XLSX.writeFile(wb, name);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type: MIME_XLSX})); a.download = name;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, i * 400));
    return true;
  }
  const FS = nativePlugin('Filesystem'), Share = nativePlugin('Share'), files = [];
  for (const {name, wb, buf} of list){
    const r = await FS.writeFile({path: name, data: wb ? XLSX.write(wb, {type: 'base64', bookType: 'xlsx'}) : b64Of(buf), directory: 'CACHE'});
    files.push(r.uri);
  }
  try { await holdLock(() => Share.share({title: '머니머슬', files})); return true; }
  catch(e){ return false; }   // 공유 창을 닫은 경우
}

/* ───────── 앱 잠금 (Face ID·Touch ID·지문·기기 암호) ───────── */
const lockCfg = () => Object.assign({on: false, delay: 0}, LS.get('lock', {}));
let bgAt = 0, unlocking = false;
const lockName = () => ({faceID: 'Face ID', touchID: 'Touch ID', opticID: 'Optic ID'})[S.bioType] || (window.Capacitor?.getPlatform?.() === 'android' ? '지문·얼굴 인식' : '기기 암호');
function setLocked(on){ document.documentElement.classList.toggle('locked', on); }
async function unlock(){
  if (unlocking) return; unlocking = true;
  try {
    const boot = window.__bootUnlock; window.__bootUnlock = null;   // 시작할 때 이미 띄운 Face ID 결과가 있으면 그걸로
    if (boot){ const r = await boot; if (!r.ok) throw Object.assign(new Error('잠금 해제 실패'), {code: r.code}); }
    else await nativePlugin('Biometric').authenticate({reason: '머니머슬 잠금 해제'});
    setLocked(false);
  } catch(e){
    if (e.code === 'unavailable'){   // 기기 암호를 꺼서 확인할 방법이 없으면 잠금을 풀고 꺼요
      LS.set('lock', {...lockCfg(), on: false}); setPrivacy(false); setLocked(false); toast('기기 암호가 꺼져 있어 앱 잠금을 껐어요');
    }   // 취소·실패: 잠금 화면에 남아요 ("잠금 해제" 버튼으로 다시)
  } finally { unlocking = false; }
}
function setPrivacy(on){ nativePlugin('Biometric')?.setPrivacy({on}).catch(() => {}); }
async function lockToggle(){
  const c = lockCfg();
  if (c.on){ LS.set('lock', {...c, on: false}); setPrivacy(false); haptic(); return syncSheet(); }
  let st = {}; try { st = await nativePlugin('Biometric').check(); } catch(e){}
  if (!st.available) return ask('기기 설정에서 화면 잠금(Face ID·지문·암호)을 먼저 켜 주세요.', {cancel: ''});
  try { await nativePlugin('Biometric').authenticate({reason: '앱 잠금을 켜려면 확인해 주세요'}); }
  catch(e){ return; }
  LS.set('lock', {...c, on: true}); setPrivacy(true); haptic(); syncSheet(); toast('앱 잠금을 켰어요');
}
function lockInit(){
  const App = nativePlugin('App');
  nativePlugin('Biometric').check().then(r => { S.bioType = r.type; syncSheet(); }).catch(() => {});
  setPrivacy(lockCfg().on);
  if (lockCfg().on) unlock(); else setLocked(false);
  $('#lockBtn').onclick = () => unlock();
  App.addListener('pause', () => {   // 다른 앱으로 갔을 때
    if (persistT) persistNow();   // 저장 대기 중인 데이터 파일을 바로 써요
    if (lockHold || !lockCfg().on) return;
    bgAt = Date.now(); if (!lockCfg().delay) setLocked(true);
  });
  App.addListener('resume', () => {   // 돌아왔을 때
    notiSoon();
    if (lockHold || !lockCfg().on || !bgAt) return;
    const away = Date.now() - bgAt; bgAt = 0;
    if (away >= lockCfg().delay * 1000){ setLocked(true); unlock(); } else setLocked(false);
  });
}

/* ───────── 알림 (휴대폰 안에서 예약하는 알림 · 서버 없음) ───────── */
const notiCfg = () => { const c = Object.assign({daily: false, asset: false, time: '21:00'}, LS.get('noti', {})); if (!c.atime) c.atime = c.time; return c; };   // atime: 자산 알림 시간(12/4, 기록 알림과 따로)
const NOTI_IDS = n => n >= 1000 && n < 4000;
/* ───────── 앱 데이터 보관 (앱에서만) ─────────
   앱 화면의 저장 공간(localStorage)은 아이폰 저장 공간이 부족할 때 iOS가 지울 수 있어요.
   그래서 바뀔 때마다 같은 내용을 기기의 앱 전용 폴더(Library) 파일에도 써 두고(아이클라우드 기기 백업에 포함),
   앱을 열었을 때 화면 저장 공간이 비어 있으면 이 파일에서 되살려요. */
const DATA_FILE = 'moneymuscle-data.json';
let persistT = null;
function persistSoon(){ if (!NATIVE) return; clearTimeout(persistT); persistT = setTimeout(persistNow, 800); }
async function persistNow(){
  clearTimeout(persistT); persistT = null;
  if (typeof TOUR !== 'undefined' && TOUR.on){ persistSoon(); return; }   // 12/15: 둘러보기가 끝난 뒤에 백업해요
  const FS = nativePlugin('Filesystem'); if (!FS) return;
  const d = {};
  try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith(LSP)) d[k] = localStorage.getItem(k); } } catch(e){ return; }
  try { await FS.writeFile({path: DATA_FILE, data: JSON.stringify({v: 1, at: Date.now(), d}), directory: 'LIBRARY', encoding: 'utf8'}); }
  catch(e){ console.log('[alv] persist failed: ' + (e?.message || e)); }
}
async function nativeRestore(){   // 되살렸으면 true (화면을 다시 불러야 해요)
  if (!NATIVE) return false;
  try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(LSP)) return false; } catch(e){ return false; }
  const FS = nativePlugin('Filesystem'); if (!FS) return false;
  try {
    const r = await FS.readFile({path: DATA_FILE, directory: 'LIBRARY', encoding: 'utf8'});
    const d = JSON.parse(r.data)?.d || {}, keys = Object.keys(d).filter(k => k.startsWith(LSP));
    keys.forEach(k => localStorage.setItem(k, d[k]));
    return keys.length > 0;
  } catch(e){ return false; }   // 파일이 없으면 (처음 설치) 그대로 시작
}
let notiT = null;
function notiSoon(){ if (!NATIVE) return; clearTimeout(notiT); notiT = setTimeout(() => notiSchedule().catch(() => {}), 1200); }
let notiAsked = false;   // 알림 화면에 들어올 때마다 한 번만 '설정으로 이동' 창
const ymdKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
async function notiSchedule(){
  const LN = nativePlugin('LocalNotifications'); if (!LN) return;
  const c0 = notiCfg(), c = {...c0, daily: c0.daily && S.use.ledger, asset: c0.asset && S.use.asset}, perm = await LN.checkPermissions().catch(() => ({}));
  const pend = await LN.getPending().catch(() => ({notifications: []}));
  const mine = (pend.notifications || []).filter(n => NOTI_IDS(n.id)).map(n => ({id: n.id}));
  if (mine.length) await LN.cancel({notifications: mine}).catch(() => {});
  if (perm.display !== 'granted' || !(c.daily || c.asset)){
    if ((c.daily || c.asset) && S.tab === 'settings' && S.spage === 'noti' && !notiAsked){ notiAsked = true; notiAskSettings(); }
    return; }
  const now = new Date(), list = [], at = (d, h, mi) => { const x = new Date(d); x.setHours(h, mi, 0, 0); return x; };
  if (c.daily){   // 기록 알림: 앞으로 14일, 오늘 이미 입력했으면 오늘은 건너뛰어요
    const [h, mi] = c.time.split(':').map(Number), today = LS.get('lastInput', '') === ymdKey(now);   // 오늘 거래를 입력했으면 오늘 알림은 건너뛰어요
    for (let i = 0; i < 14; i++){ const d = new Date(now); d.setDate(d.getDate() + i); const t = at(d, h, mi);
      if (t <= now || (i === 0 && today)) continue;
      list.push({id: 1000 + i, title: '머니머슬', body: '오늘 쓴 돈을 기록해 볼까요?', schedule: {at: t, allowWhileIdle: true}, isExactNotification: false, extra: {tab: 'budget'}}); }   // 정확한 알람 권한 없이 예약 (권한을 매니페스트에서 뺐어요 — true면 안드로이드 12+에서 설정 화면이 계속 열림)
  }
  if (c.asset) list.push(...notiAssetList(now, c.atime));
  if (list.length) await LN.schedule({notifications: list});
}
// 12/4 자산 업데이트 알림: 앞으로 3번의 달 마지막 날(잔액을 입력했어도 울려요)
function notiAssetList(now, time){
  const [h, mi] = time.split(':').map(Number), out = [];
  for (let i = 0; i < 3; i++){ const last = new Date(now.getFullYear(), now.getMonth() + i + 1, 0), t = new Date(last); t.setHours(h, mi, 0, 0);
    if (t <= now) continue;
    out.push({id: 2000 + i, title: '머니머슬', body: `${last.getMonth() + 1}월 말 자산 잔액을 업데이트해 볼까요?`, schedule: {at: t, allowWhileIdle: true}, isExactNotification: false, extra: {tab: 'asset'}}); }
  return out;
}
// 알림이 꺼져 있으면: 휴대폰 설정 › 머니머슬 › 알림으로 바로 가는 창
async function notiAskSettings(){
  const go = await ask('휴대폰 설정에서 머니머슬 알림을 허용해 주세요.', {title: '알림이 꺼져 있어요', ok: '설정으로 이동', cancel: '닫기'});
  if (go) nativePlugin('AppSettings')?.open({page: 'notifications'}).catch(() => toast('설정 앱에서 머니머슬 › 알림을 켜 주세요'));
}
async function notiToggle(key){
  const c = notiCfg(), LN = nativePlugin('LocalNotifications');
  if (!c[key]){   // 켤 때: 처음이면 알림 허용 질문
    let p = await LN.checkPermissions().catch(() => ({}));
    if (p.display !== 'granted') p = await holdLock(() => LN.requestPermissions()).catch(() => ({}));
    if (p.display !== 'granted') return notiAskSettings();
  }
  c[key] = !c[key]; LS.set('noti', c); haptic(); syncSheet(); notiSoon();
}
async function notiTime(key = 'time'){   // key: 'time' 기록 알림 · 'atime' 자산 알림
  const c = notiCfg(), v = await askText(key === 'atime' ? '자산 업데이트 알림 시간' : '기록 알림 시간', {value: c[key], placeholder: '21:00', msg: '24시간 형식으로 넣어 주세요 (예: 21:00)', mode: 'numeric', max: 5});
  if (v == null) return;
  const m = /^(\d{1,2}):?(\d{2})$/.exec(v.trim()); if (!m || +m[1] > 23 || +m[2] > 59) return toast('시간을 21:00처럼 넣어 주세요');
  c[key] = `${m[1].padStart(2, '0')}:${m[2]}`; LS.set('noti', c); syncSheet(); notiSoon();
}
// 거래를 입력해서 이번 달 지출이 예산의 80%·100%를 넘으면 바로 알려줘요 (알림 대신 화면 안내)
function budgetCross(before, after){
  for (const [k, b] of Object.entries(before)){ const a = after[k]; if (!a || !b.bud) continue;
    const r0 = b.exp / b.bud, r1 = a.exp / a.bud;
    if (r0 < 1 && r1 >= 1){ haptic('warn'); return toast(`${k.split('-')[1]}월 지출이 예산을 넘었어요 (${money(a.exp - a.bud)} 초과)`); }
    if (r0 < .8 && r1 >= .8){ haptic('warn'); return toast(`${k.split('-')[1]}월 예산의 ${Math.floor(r1 * 100)}%를 썼어요`); } }
}
function budgetSnap(ops){
  const out = {};
  for (const o of ops) if (o.t === 'tx' && o.y && o.m){
    // 한 달 기준을 쓰면 거래 날짜가 들어가는 기간으로 봐요 (지운 거래는 날짜를 시트 거래에서 찾아요)
    const d = o.tx?.d || (S.years?.[o.y]?.tx?.[o.m] || []).find(t => t.id === o.tx?.id)?.d || 1, lb = perLabel(D0(o.y, o.m, d)), k = lb.y + '-' + lb.m; if (out[k]) continue;
    if (!S.years?.[lb.y]) continue;
    const L = perItems(lb.y, lb.m).filter(i => EXP_KINDS.includes(i.kind));
    out[k] = {bud: L.reduce((a, i) => a + (i.bud || 0), 0), exp: L.reduce((a, i) => a + perAmt(lb.y, lb.m, i), 0)}; }   // 이 달 쓴 돈(미리 넣어 둔 앞날짜 거래 포함, 앱 예산 화면과 같게)(미리 넣은 반복 거래 제외)
  return out;
}

/* ───────── 설정 화면 (앱 잠금·알림) ───────── */
function syncNativeSheet(){
  if (!NATIVE) return;
  const L = lockCfg(), N = notiCfg();
  $('#svLock').textContent = L.on ? `켜짐 · ${L.delay ? L.delay / 60 + '분 후' : '바로'}` : '꺼짐';
  const U = S.use;
  const on = [U.ledger && N.daily && '기록', U.asset && N.asset && '자산'].filter(Boolean);
  $('#svNoti').textContent = on.length ? on.join('·') : '꺼짐';
  $('#lkName').textContent = `${lockName()}로 잠금`;
  $('#lkOn').setAttribute('aria-checked', L.on); $('#lkDelay').hidden = !L.on;
  $('#lkDelay').querySelectorAll('[data-d]').forEach(b => b.classList.toggle('on', +b.dataset.d === L.delay));
  for (const k of ['daily', 'asset']) $('#nt-' + k).setAttribute('aria-checked', N[k]);
  $('#ntTime').hidden = !(U.ledger && N.daily); $('#ntATime').hidden = !(U.asset && N.asset);   // 켠 알림 바로 아래에 그 알림 시간
  $('#nt-asset').hidden = !U.asset; $('#nt-daily').parentElement.hidden = !U.ledger && !U.asset;
  $('#nt-daily').hidden = !U.ledger;   // 끈 기능의 알림은 숨기고 예약도 안 해요
  const ampm = t => t.replace(/^(\d+):(\d+)$/, (_, h, m) => `${+h < 12 ? '오전' : '오후'} ${(+h % 12) || 12}:${m}`);
  $('#ntTimeV').textContent = ampm(N.time); $('#ntATimeV').textContent = ampm(N.atime);
}
/* ───────── 안드로이드 뒤로 버튼 ─────────
   맨 위에 열린 것부터 닫아요: 확인 창 → 아래에서 올라온 고르기 창 → 은퇴 설계(질문은 이전 질문으로) → 편집 화면 → 설정 하위 화면 → 처음 시작 화면의 이전 단계
   → 다른 탭이면 홈으로 → 홈에서는 한 번 더 누르면 앱을 닫아요. (예전엔 메인 탭에서 아무 반응이 없었어요) */
let backAt = 0;
function backInit(App = nativePlugin('App')){   // App: 점검에서 흉내 낸 플러그인을 넣을 수 있게
  if (!App?.addListener) return;
  const vis = el => el && !el.hidden && el.offsetParent !== null;
  App.addListener('backButton', () => {
    if (document.documentElement.classList.contains('locked')) return App.exitApp?.();
    if (document.documentElement.classList.contains('kb') && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')){ document.activeElement.blur(); return; }   // 12/3 QA: 키보드가 열려 있으면 먼저 키보드만 닫아요
    if ($('#busy')?.classList.contains('on')) return;
    if (typeof TOUR !== 'undefined' && TOUR.on){ tourEnd(); return; }   // 12/15: 앱 둘러보기 중 뒤로 = 그만 보기   // 전체 화면 로딩창(엑셀 내보내기·시트 만들기 등)이 떠 있는 동안은 뒤로 가지 않아요
    const dlg = [...document.querySelectorAll('.dlg-bg:not(.out)')].pop(); if (dlg){ (dlg.querySelector('.dlg-c') || dlg).click(); return; }
    const ps = [...document.querySelectorAll('.psh-bg:not(.out)')].pop(); if (ps){ ps.click(); return; }
    const t = typeof RTX !== 'undefined' ? RTX.stack.at(-1) : null;
    if (t){ const cp = t.el.querySelector('.plan.on #closePlan'), bk = t.el.querySelector('#back');
      if (cp) return cp.click(); if (vis(bk) && t.page === 'setup') return bk.click(); return rtxBack(); }
    if ($('#ed').classList.contains('on')) return edNoClose ? null : goBack();
    if (S.tab === 'settings' && S.spage && S.spage !== 'main') return backAction();
    if (document.body.classList.contains('onboarding')){ const ob = $('#obBack'); if (vis(ob)) return ob.click(); }
    else if (S.tab !== 'home'){ go('home'); return; }
    if (Date.now() - backAt < 2000) return App.exitApp?.();
    backAt = Date.now(); toast('한 번 더 누르면 앱을 닫아요');
  });
}
function nativeInit(){
  if (!NATIVE) return;
  backInit();
  try { console.log('[alv] native plugins: ' + (window.Capacitor.PluginHeaders || []).map(h => h.name).join(',')); } catch(e){}
  document.documentElement.classList.add('native');
  lockInit();
  $('#lkOn').onclick = () => lockToggle();
  $('#lkDelay').querySelectorAll('[data-d]').forEach(b => b.onclick = () => { LS.set('lock', {...lockCfg(), delay: +b.dataset.d}); haptic(); syncSheet(); });
  for (const k of ['daily', 'asset']) $('#nt-' + k).onclick = () => notiToggle(k);
  $('#ntTime').onclick = () => notiTime('time'); $('#ntATime').onclick = () => notiTime('atime');
  $('#btnFile').addEventListener('click', () => holdLock(() => new Promise(ok => {   // 파일 고르는 동안 (고르거나 닫으면 끝)
    const fi = $('#fileInput'); fi.addEventListener('change', ok, {once: true}); fi.addEventListener('cancel', ok, {once: true}); setTimeout(ok, 120000); })), true);
  nativePlugin('LocalNotifications')?.addListener('localNotificationActionPerformed', e => {
    const tab = e?.notification?.extra?.tab; if (tab && S.ob?.step === 'done') go(tab);
  });
  notiSoon();
}

/* ───────── 12/15 스토어 별점 요청 ─────────
   애플·구글 공식 별점 창만 써요(앱이 만든 질문·버튼 없이). 실제로 뜰지는 애플·구글이 정해요(횟수 제한).
   거래를 직접 저장한 직후(commit → reviewSoon), 아래를 모두 만족할 때 한 번:
   - 이 기기에서 처음 쓴 지 14일 이상 · 직접 넣은 거래 30건 이상 · 저장 실패한 입력 없음 · 온라인
   - 마지막으로 띄운 지 120일 이상 · 이 앱 버전에서 아직 안 띄움
   - 예시 데이터·앱 둘러보기·잠금·창이 열려 있을 때는 안 띄워요 */
const RV = {days: 14, tx: 30, gap: 120};
if (NATIVE && !LS.get('rvFirst', 0)) LS.set('rvFirst', Date.now());
const rvTxCount = () => Object.values(S.yAll || {}).reduce((t, Y) => t + Object.values(Y?.tx || {}).reduce((u, L) => u + (L || []).filter(x => !String(x.id).startsWith('R') && !x.skip).length, 0), 0);
function reviewReady(now = Date.now()){
  if (!NATIVE || !S.model || S.isDemo || (typeof TOUR !== 'undefined' && TOUR.on) || !navigator.onLine) return false;
  if (now - (+LS.get('rvFirst', now)) < RV.days * 864e5) return false;
  const last = +LS.get('rvAt', 0); if (last && now - last < RV.gap * 864e5) return false;
  if (LS.get('rvVer', '') === (window.ALV_APP_VERSION || '?')) return false;
  if ((S.queue || []).some(o => o.err)) return false;
  return rvTxCount() >= RV.tx;
}
let rvT = null;
function reviewSoon(){ clearTimeout(rvT); rvT = setTimeout(() => {
  if (!reviewReady()) return;
  if (document.querySelector('#ed.on, .dlg-bg, .psh-bg') || document.documentElement.classList.contains('locked')) return;   // 다음 저장 때 다시
  LS.set('rvAt', Date.now()); LS.set('rvVer', window.ALV_APP_VERSION || '?');
  try { nativePlugin('AppSettings')?.review?.()?.catch?.(() => {}); } catch(e){}
}, 1500); }
// 설정 › 정보 › 앱 평가하기: 스토어 앱의 머니머슬 화면(아이폰은 리뷰 쓰기)으로. 앱에서만 보여요
(() => { const b = document.getElementById('btnRate'); if (!b || !NATIVE) return; b.hidden = false;
  b.onclick = () => { try { const p = nativePlugin('AppSettings')?.store?.(); if (p?.catch) p.catch(() => openExternal(STORE_URL())); else openExternal(STORE_URL()); } catch(e){ openExternal(STORE_URL()); } }; })();
