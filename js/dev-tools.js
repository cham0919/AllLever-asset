/* ───────── 테스트 도구 (설정 › 테스트 도구) ─────────
   혼자서는 만들기 어려운 상황(두 번째 구글 계정·다른 기기·특정 날짜·계정 삭제 등)을 휴대폰에서 바로 보려고 만들었어요.
   - 보이는 곳: 테스트 모드를 켰을 때만(설정 › 버전 7번 누르기, rtx-dev.js). 출시 앱에서는 테스트 모드가 꺼져 있어요.
   - 안전장치('테스트 중'): 상황을 하나라도 열면 그때부터
       · 이 기기 저장(LS)은 메모리에만 써요(진짜 저장값은 그대로)
       · 구글·로그인 서버·다른 사이트로 나가는 요청을 막아요(같은 주소의 파일만 허용)
       · 기기 파일 백업·위젯·알림 예약·로그인 세션 저장을 멈춰요
     앱을 다시 열거나 '테스트 끝내기'를 누르면 원래 데이터 그대로예요.
   - 상황은 진짜 코드(화면 그리기·동기화·저장 흐름)를 그대로 돌리고, 구글에서 받는 값만 가짜로 넣어요. */
const DEV = {sb: false, mem: new Map(), orig: {}, tok: null, dl: null, offset: 0};
const DEV_DEL = Symbol('del');
const DEV_BLOCK = () => Object.assign(new Error('테스트 중이라 구글 연결을 막았어요'), {test: true});
const devOn = () => typeof rtxDevOn === 'function' && rtxDevOn();

function devSandbox(){
  if (DEV.sb) return; DEV.sb = true;
  // 상황마다 같은 출발점에서 시작하도록 지금 상태를 기억해 둬요(devRun이 상황 전에 되돌려요)
  DEV.start = JSON.parse(JSON.stringify({yAll: S.yAll, gfiles: S.gfiles, guser: S.guser, meta: S.meta, queue: S.queue, ob: S.ob, year: S.year, tab: S.tab}));
  // 이 기기 저장 → 메모리 (읽을 때는 메모리 값 먼저, 없으면 진짜 값)
  const get = LS.get, clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
  LS.get = (k, d) => DEV.mem.has(k) ? (DEV.mem.get(k) === DEV_DEL ? d : clone(DEV.mem.get(k))) : get.call(LS, k, d);
  LS.set = (k, v) => { DEV.mem.set(k, clone(v)); return true; };
  LS.del = k => { DEV.mem.set(k, DEV_DEL); };
  // 밖으로 나가는 요청 막기
  const f0 = window.fetch.bind(window);
  window.fetch = (u, o) => { let url; try { url = new URL(typeof u === 'string' ? u : u.url, location.href); } catch(e){ return Promise.reject(DEV_BLOCK()); }
    return url.origin === location.origin ? f0(u, o) : Promise.reject(DEV_BLOCK()); };
  const wrap = (n, fn) => { if (typeof window[n] !== 'function') return; DEV.orig[n] = window[n]; window[n] = fn; };
  wrap('gFetch', async () => { throw DEV_BLOCK(); });
  wrap('serverToken', async () => { throw DEV_BLOCK(); });
  wrap('gToken', async () => { if (DEV.tok) return DEV.tok; throw DEV_BLOCK(); });
  wrap('gDownload', async f => { if (DEV.dl) return DEV.dl(f); throw DEV_BLOCK(); });
  for (const n of ['syncGoogle', 'flushQueue', 'nextYearAuto', 'nyFillAuto', 'sheetUpAuto', 'shareWatch', 'metaFlush', 'metaLoad', 'noticeFetch',
    'persistNow', 'persistSoon', 'sidSet', 'sidDel', 'notiSchedule', 'notiSoon', 'widgetPush']) wrap(n, async () => {});
  wrap('sidGet', async () => null);
  devBanner();
}
function devBanner(){
  if ($('#devBar')) return;
  const st = document.createElement('style'); st.textContent = `#devFrame{position:fixed;inset:0;z-index:199;pointer-events:none;box-shadow:inset 0 0 0 3px #4A5FC1}#devBar{position:fixed;left:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 80px);z-index:200;display:flex;gap:6px;align-items:center;padding:3px 4px 3px 9px;border-radius:99px;background:#1E2027;color:#fff;font-size:11px;font-weight:700;opacity:.92}#devBar button{color:#fff;background:#4A5FC1;border-radius:99px;padding:3px 8px;font-size:11px;font-weight:700}
  .devp .srow small{display:block;margin-top:2px;font-size:12px;font-weight:500;color:var(--sub)}.devp .srow span{text-align:left}`;
  document.head.append(st);
  const b = document.createElement('div'); b.id = 'devBar'; b.innerHTML = `<span id="devBarT">테스트 중</span><button type="button">끝내기</button>`;
  b.querySelector('button').onclick = devEnd; const fr = document.createElement('div'); fr.id = 'devFrame'; document.body.append(fr, b); devBarText();   // 테두리: 지금 테스트 중이라는 걸 화면 어디서나 알 수 있게
}
function devBarText(){ const t = $('#devBarT'); if (t) t.textContent = DEV.offset ? `테스트 중 · ${ymdKey(new Date())}` : '테스트 중'; }
function devEnd(){ location.reload(); }   // 메모리에만 있던 테스트 값은 버려지고 진짜 저장값으로 다시 열려요

// 가짜 구글 연결: 지금 있는 연도마다 공유 시트(+ 원하면 개인 시트) 하나씩 (메모리에만)
function devGoogle({personal = false, joined = false} = {}){
  devSandbox();
  const ys = Object.keys(S.yAll || {}).map(Number).filter(Boolean).sort();
  if (!ys.length){ toast('먼저 설정 › 예시 데이터로 보기를 열어 주세요'); return null; }
  const id = (k, y) => `TEST${k}${y}xxxxxxxxxxxxxxxxxxxx`;
  S.guser = 'me.test@example.com'; S.meta.source = 'google'; S.meta.syncedAt = Date.now();
  S.gfiles = ys.map(y => ({id: id('S', y), name: `가계부_${y}`, year: y, mime: MIME_SHEET}));
  if (personal) S.gfiles.push(...ys.map(y => ({id: id('P', y), name: `가계부_${y}_개인`, year: y, mime: MIME_SHEET, kind: 'p'})));
  if (joined) Share.setJoined(S.gfiles.filter(f => f.kind !== 'p').map(f => f.id));
  gSave(); return S.gfiles;
}
// 가짜 구글 시트 받기: 지금 화면 데이터를 시트에서 받은 것처럼 돌려줘요. over(f) → 값이 있으면 그걸로(에러는 throw)
function devDownloads(over){
  DEV.tok = 'test-token';
  DEV.dl = async f => { const o = over?.(f); if (o) return o;
    const Y = S.yAll[f.year]; if (!Y) throw Object.assign(new Error('시트를 찾을 수 없어요'), {gone: true, status: 404});
    return JSON.parse(JSON.stringify(f.kind === 'p' ? unmarkModel(partModel(Y, true)) : partModel(Y, false))); };
}
const devSync = async () => { try { await DEV.orig.syncGoogle(true); } finally { DEV.tok = null; DEV.dl = null; } };
const devQueueOp = f => { const Y = S.yAll[f.year], it = (Y?.budget?.[3] || []).find(i => !isP(i.name)) || {kind: '변동비', name: '생활비'};
  return {t: 'b', y: f.year, m: 3, kind: it.kind, name: it.name, idx: 0, f: 'amt', v: 12345, o: it.amt ?? null, id: 'devq' + Date.now(), fileId: f.id}; };

// 가상 오늘: Date를 바꿔 끼워요(시간은 계속 흘러요). 테스트 중일 때만, 앱을 다시 열면 실제 날짜
function devSetToday(ymd){
  devSandbox();
  if (!DEV.orig.Date) DEV.orig.Date = Date;
  const D = DEV.orig.Date;
  DEV.offset = ymd ? new D(ymd + 'T12:00:00').getTime() - D.now() : 0;
  if (!DEV.offset){ window.Date = D; }
  else window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [D.now() + DEV.offset])); } static now(){ return D.now() + DEV.offset; } };
  S.month = {budget: null, asset: null}; S.sel = null; devBarText(); render();
  toast(ymd ? `오늘을 ${ymd}로 바꿨어요` : '실제 날짜로 돌아왔어요');
}

/* 상황 목록 [묶음, [키, 이름, 설명]] — 이름은 화면에 그대로 보여요 */
const DEV_CASES = [
  ['공유', [
    ['shareList', '함께 쓰는 사람이 있는 공유 화면', '상대 1명 · 개인 시트 줄까지'],
    ['shareInvite', '초대 보내기 확인 화면', '보내기를 눌러도 실제로는 안 보내요'],
    ['shareJoin', '초대 링크를 연 사람 화면', '연결하기를 눌러도 구글로 안 나가요'],
    ['shareCut', '상대가 공유를 끊었을 때', '공유받은 시트가 막힌 상태로 새로고침'],
    ['pShared', '개인 시트가 다른 사람과 공유됐을 때', '저장 멈춤 안내 · 저장 대기 표시'],
    ['pOwnerAlone', '공유 없이 개인 시트까지 연결돼 있을 때', '주인: 공유 시트만 남고 개인 연결 해제'],
    ['pJoinEnd', '초대받은 쪽에서 공유가 끝났을 때', '개인 시트만 남아 보통 시트로'],
  ]],
  ['계정', [
    ['accountDel', '계정 삭제', '확인창 → 진행 → 완료 알림 (실제로 안 지워요)'],
    ['loginExpired', '구글 로그인이 만료됐을 때', '새로고침했을 때 나오는 안내'],
    ['offline', '인터넷이 끊겼을 때 저장', '오프라인 안내 · 대기 표시'],
  ]],
  ['시트 상태', [
    ['sheetNewer', '앱보다 새 양식 시트', '업데이트 안내 · 읽기만'],
    ['sheetRo', '보기 전용 시트에 저장', '저장 안 됨 안내'],
    ['sheetGone', '휴지통에 들어간 시트', '새로고침 · 연결 목록 표시'],
    ['conflict', '다른 곳에서 같은 칸을 고쳤을 때', '내 값 / 시트 값 고르기 창'],
    ['saveFail', '저장 실패가 남아 있을 때', '위쪽 빨간 대기 표시 · 목록'],
  ]],
  ['날짜 (가상 오늘)', [
    ['dDec', '12월 15일', '다음 해 가계부 카드'],
    ['dEnd', '12월 31일', '한 해 마지막 날'],
    ['dNew', '내년 1월 1일', '연도 넘김'],
    ['dFirst', '이번 달 1일', '월초 화면'],
    ['dPick', '날짜 직접 고르기', ''],
    ['dReal', '실제 날짜로', ''],
  ]],
  ['알림 · 공지', [
    ['notiNow', '5초 뒤 기록 알림 보내기', '앱 알림 권한이 있어야 해요'],
    ['budgetOver', '예산 넘김 알림', '이번 달 첫 지출 항목 기준'],
    ['noticeNew', '공지를 안 읽은 상태로', '종 버튼 빨간 점'],
  ]],
  ['처음 시작', [
    ['onboard', '처음 시작 화면 다시 보기', '지금 데이터는 그대로예요'],
  ]],
];

const DEV_RUN = {
  async shareList(){ const fs = devGoogle({personal: true}); if (!fs) return;
    LS.set('mytag', {e: S.guser, t: 'Me12Ab'}); MY_TAG = 'Me12Ab'; LS.set('snames', {Me12Ab: '나', Pt34Cd: '파트너'}); LS.set('sjoined', {Pt34Cd: Date.now()});
    openSheet('share'); await new Promise(r => setTimeout(r, 300));
    sh.mates = [{email: 'partner.test@example.com', tag: 'Pt34Cd', own: fs.filter(f => f.kind !== 'p').map(f => f.id), joined: []}]; sh.step = 'list'; shPaint(); },
  async shareInvite(){ const fs = devGoogle(); if (!fs) return;
    openSheet('share'); await new Promise(r => setTimeout(r, 300)); sh.mates = []; sh.email = 'partner.test@example.com'; sh.pick = {}; sh.step = 'confirm'; shPaint(); },
  async shareJoin(){ devSandbox(); go('home'); await new Promise(r => setTimeout(r, 350));   // 설정을 닫는 뒤로 가기가 새 화면을 닫지 않게 조금 기다려요
    jn.ids = ['TESTJOINaxxxxxxxxxxxxxxxxxxxx', 'TESTJOINbxxxxxxxxxxxxxxxxxxxx']; jn.from = '파트너'; jn.code = 'testcode'; joinLayer(); },
  async shareCut(){ const fs = devGoogle({joined: true}); if (!fs) return;
    devDownloads(f => { throw Object.assign(new Error('권한이 없어요'), {status: 403}); }); await devSync(); },
  async pShared(){ const fs = devGoogle({personal: true}); if (!fs) return;
    const pf = fs.find(f => f.kind === 'p'); DEV.tok = 'test-token';
    const g0 = window.gFetch; window.gFetch = async () => ({json: async () => ({permissions: [{role: 'owner'}, {role: 'reader'}]})});
    try { await pShareCheck(pf, 'test-token'); } finally { window.gFetch = g0; DEV.tok = null; }
    S.queue.push({...devQueueOp(pf), err: '개인 시트가 다른 사람과 공유돼 있어 저장하지 않았어요', src: 'p'}); gSave(); updateStatus(); },
  async pOwnerAlone(){ const fs = devGoogle({personal: true}); if (!fs) return; S.queue = []; Share.setMates([]); Share.forgetChecked();
    const g0 = window.gFetch; window.gFetch = async () => new Response(JSON.stringify({permissions: [{type: 'user', emailAddress: S.guser}]}));
    try { await pShareVerify('test-token'); } finally { window.gFetch = g0; } go('budget'); },
  async pJoinEnd(){ const fs = devGoogle({personal: true, joined: true}); if (!fs) return; S.queue = []; Share.setMates([]);
    shareDrop(fs.filter(f => f.kind !== 'p')); go('budget'); },
  async accountDel(){ devGoogle(); openSheet('google'); await new Promise(r => setTimeout(r, 300)); await gSignOut(true); },
  async loginExpired(){ const fs = devGoogle(); if (!fs) return;
    devDownloads(() => { throw Object.assign(new Error('구글 로그인이 만료됐어요'), {auth: true}); }); await devSync(); },
  async offline(){ const fs = devGoogle(); if (!fs) return;
    Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => false});
    S.queue.push(devQueueOp(fs[0])); updateStatus(); await DEV.orig.flushQueue(true); },
  async sheetNewer(){ const fs = devGoogle(); if (!fs) return; fs[0].newer = true; fs[0].ro = true; gSave(); LS.del('newerSeen');
    openSheet('google'); await new Promise(r => setTimeout(r, 300)); renderG(); await newerNotice(); },
  async sheetRo(){ const fs = devGoogle(); if (!fs) return; fs[0].ro = true; S.queue.push(devQueueOp(fs[0])); DEV.tok = 'test-token';
    try { await DEV.orig.flushQueue(true); } finally { DEV.tok = null; } updateStatus(); },
  async sheetGone(){ const fs = devGoogle(); if (!fs) return;
    devDownloads(f => f === fs[0] ? (() => { throw Object.assign(new Error('시트가 휴지통에 있어요'), {gone: true, trashed: true, status: 404}); })() : null); await devSync();
    openSheet('google'); await new Promise(r => setTimeout(r, 300)); renderG(); },
  async conflict(){ const fs = devGoogle(); if (!fs) return; const op = devQueueOp(fs[0]); S.queue.push(op);
    await resolveConflicts([{op, cur: (op.o || 0) + 50000}]); updateStatus(); },
  saveFail(){ const fs = devGoogle(); if (!fs) return; S.queue.push({...devQueueOp(fs[0]), err: '시트에서 항목을 찾지 못했어요'}); go('home'); updateStatus(); openPending(); },
  dDec(){ devSetToday(`${new Date().getFullYear()}-12-15`); go('budget'); },
  dEnd(){ devSetToday(`${new Date().getFullYear()}-12-31`); go('budget'); },
  dNew(){ devSetToday(`${new Date().getFullYear() + 1}-01-01`); go('home'); },
  dFirst(){ const d = new Date(); devSetToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`); go('budget'); },
  async dPick(){ const v = await popForm({title: '오늘을 언제로 할까요?', ok: '바꾸기', body: `<input class="pf-in" id="devDay" type="date" value="${ymdKey(new Date())}" style="box-shadow:inset 0 0 0 1.5px var(--line)">`,
      onOk: el => el.querySelector('#devDay').value || toast('날짜를 골라 주세요') }); if (v) { devSetToday(v); go('home'); } },
  dReal(){ devSetToday(null); },
  async notiNow(){ devSandbox(); const LN = nativePlugin('LocalNotifications'); if (!LN) return toast('앱에서만 돼요');
    const p = await LN.checkPermissions().catch(() => ({})); if (p.display !== 'granted') return toast('휴대폰 설정에서 머니머슬 알림을 켜 주세요');
    await LN.schedule({notifications: [{id: 1999, title: '머니머슬', body: '오늘 쓴 돈을 기록해 볼까요?', schedule: {at: new Date(DEV.orig.Date ? DEV.orig.Date.now() + 5000 : Date.now() + 5000), allowWhileIdle: true}, isExactNotification: false, extra: {tab: 'budget'}}]});
    toast('5초 뒤에 알림이 와요. 앱을 닫거나 홈 화면으로 가 보세요'); },
  budgetOver(){ devSandbox(); const y = S.year, m = new Date().getMonth() + 1; if (!S.years?.[y]) return toast('먼저 예시 데이터로 보기를 열어 주세요');
    budgetCross({[`${y}-${m}`]: {exp: 79, bud: 100}}, {[`${y}-${m}`]: {exp: 105000, bud: 100000}}); },
  noticeNew(){ devSandbox(); if (!NT.items.length) NT.items = [{id: 'devn1', date: ymdKey(new Date()), title: '테스트 공지', body: '테스트 공지 내용이에요.'}];
    LS.set('noticeRead', []); noticePaint(); go('home'); },
  onboard(){ devSandbox(); S.gfiles = []; S.yAll = {}; scopeRefresh(); setYear(null); S.ob = {step: 'intro', path: null}; if (typeof closeSheet === 'function') closeSheet(); go('home'); },   // 처음 화면은 데이터가 없을 때만 나와서 메모리에서만 비워요
};
function devRestore(){   // 테스트 중 앞 상황이 바꾼 것(데이터·연결·대기열·처음 화면)을 처음 상태로
  if (!DEV.sb || !DEV.start) return;
  const st = JSON.parse(JSON.stringify(DEV.start)); DEV.mem.clear();
  S.gfiles = st.gfiles; S.guser = st.guser; S.meta = st.meta; S.queue = st.queue; S.ob = st.ob; S.yAll = st.yAll; scopeRefresh(); setYear(st.year);
  delete navigator.onLine; DEV.tok = null; DEV.dl = null; sh.mates = []; sh.step = 'list'; jn.ids = [];
  document.body.classList.toggle('onboarding', S.ob.step !== 'done');
  if ($('#ed').classList.contains('on')) closeEd();
}
async function devRun(k){ try { if (!/^d(Dec|End|New|First|Pick|Real)$/.test(k)) devRestore(); await DEV_RUN[k]?.(); } catch(e){ if (!e?.test) toast('테스트 상황을 열지 못했어요: ' + (e?.message || e)); } }

// 설정 화면: '정보' 묶음에 '테스트 도구' 줄, 테스트 도구 화면
function devSettings(){
  const on = devOn(), row = $('#devRow');
  if (!on){ if (row) row.hidden = true; return; }
  if (!row){ const r = document.createElement('button'); r.className = 'srow'; r.id = 'devRow'; r.dataset.go = 'dev'; r.innerHTML = '<span>테스트 도구</span><i>›</i>';
    $('#sVerRow')?.before(r); }
  else row.hidden = false;
  if (!document.querySelector('.spage[data-page="dev"]')){
    const pg = document.createElement('div'); pg.className = 'spage devp'; pg.dataset.page = 'dev';
    pg.innerHTML = `<div class="shead"><button class="sback" data-go="main" aria-label="설정으로">‹ 설정</button><b>테스트 도구</b><span></span></div>
      <p class="note" style="margin:4px 4px 12px">상황을 열면 '테스트 중'이 돼요. 구글·서버로는 아무것도 보내지 않고, 앱을 다시 열면 원래대로예요.</p>
      ${DEV_CASES.map(([g, L]) => `<h5 class="shd">${esc(g)}</h5><div class="slist">${L.map(([k, n, d]) => `<button class="srow" data-dev="${k}"><span>${esc(n)}${d ? `<small>${esc(d)}</small>` : ''}</span><i>›</i></button>`).join('')}</div>`).join('')}
      <button class="srestart" id="devEnd">테스트 끝내기 (원래 데이터로)</button>`;
    $('#sheet').append(pg);
    pg.addEventListener('click', e => { const b = e.target.closest('[data-dev]'); if (b) devRun(b.dataset.dev); });
    pg.querySelector('#devEnd').onclick = devEnd;
  }
}
devSettings();
document.addEventListener('click', e => { if (e.target.closest?.('#sVerRow')) setTimeout(devSettings, 0); });   // 버전 7번 누르기로 켜고 끈 뒤
