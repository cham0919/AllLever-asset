// 공지사항: 오른쪽 위 종 버튼(한 줄 목록) → 글 상세 · 전체 보기(공지 목록) → 글 상세, 설정 › 정보 › 공지사항
// 글은 GitHub 저장소의 'notices' 브랜치 notices.json 한 파일이에요 (앱 화면에서 쓰는 기능 없음, 앱 업데이트 없이 바뀜).
//  - 받는 곳은 이 주소 하나뿐(CSP connect-src에도 이것만 열어요). 개인정보·기록은 보내지 않아요(그냥 파일 받기).
//  - 글은 글자로만 보여줘요(HTML 안 씀). 링크 기능은 없어요.
//  - 12/4 이미지: 'imgs' 칸에 파일 이름만 적어요. 주소는 앱이 이 브랜치의 img/ 폴더로만 만들어요(다른 사이트 이미지·추적 픽셀 막기).
//    파일 이름은 영문 소문자·숫자·-·_ + .png/.jpg/.webp, 글마다 6장까지. 'line'은 본문 몇째 줄 뒤에 넣을지(0 = 맨 위, 없으면 맨 끝).
//    예전 앱은 모르는 칸(imgs)을 버리므로 글자만 그대로 보여요.
//  - 읽은 글 표시는 이 기기에만 저장해요. 글 상세를 열어야 읽음이에요.
// notices.json 모양: {"items":[{"id":"2026-12-01-period","date":"2026-12-01","title":"제목","body":"내용\n줄바꿈","imgs":[{"src":"period-1.png","line":2,"alt":"설명"}]}]}
//  - 12/15 버전별 공개: 'minVer'(이 버전부터 보여요)·'belowVer'(이 버전보다 낮을 때만 — 업데이트 권유 글용)
//      "minVer": "1.0.66"                         → 갤럭시·아이폰 모두 1.0.66부터
//      "minVer": {"android": "1.0.66"}            → 갤럭시 1.0.66부터만, 아이폰은 아직 안 보여요(애플 출시 뒤 "ios"를 더해요)
//      "minVer": {"android": "1.0.66", "ios": "1.0.66"}
//    웹(브라우저)은 늘 최신이라 버전 조건을 보지 않아요. 버전을 모르는 앱은 조건 있는 글을 숨겨요.
//    1.0.66부터 앱은 notices-v2.json(모든 글)을 받아요. 그 전 앱은 이 조건을 모르니 notices.json에는 1.0.65에서 보여도 되는 글만 둬요
//    (tools/notices-split.mjs가 notices-v2.json에서 만들어요). notices-v2.json이 아직 없으면(404) notices.json을 받아요.
const NOTICE_URL = 'https://raw.githubusercontent.com/cham0919/alllever-asset/notices/notices-v2.json';
const NOTICE_URL_OLD = 'https://raw.githubusercontent.com/cham0919/alllever-asset/notices/notices.json';
const NOTICE_IMG = 'https://raw.githubusercontent.com/cham0919/alllever-asset/notices/img/';
const ntImgs = a => (Array.isArray(a) ? a : []).filter(i => typeof i?.src === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}\.(png|jpe?g|webp)$/.test(i.src)).slice(0, 6)
  .map(i => ({src: i.src, line: Number.isInteger(i.line) && i.line >= 0 && i.line <= 300 ? i.line : 999, alt: ntCtl(i.alt).slice(0, 100)}));
// 버전 비교: "1.0.66" → [1,0,66]. 모양이 틀리면 null
const ntVer = v => typeof v === 'string' && /^\d{1,4}(\.\d{1,4}){0,3}$/.test(v) ? v.split('.').map(Number) : null;
const ntCmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++){ const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
const ntCond = c => typeof c === 'string' ? (ntVer(c) ? c : null)
  : c && typeof c === 'object' && !Array.isArray(c) ? Object.fromEntries(['android', 'ios'].filter(k => ntVer(c[k])).map(k => [k, c[k]])) : null;
const ntPlat = () => { try { return window.Capacitor?.getPlatform?.() || 'web'; } catch(e){ return 'web'; } };
// 이 기기에서 보여도 되는 글인가 (plat·ver는 점검용으로 바꿔 넣을 수 있어요)
function ntShow(x, plat = ntPlat(), ver = window.ALV_APP_VERSION){
  if (!x.minVer && !x.belowVer) return true;
  if (plat === 'web') return !x.belowVer && !(typeof x.minVer === 'object' && !Object.keys(x.minVer).length);   // 웹은 늘 최신: 업데이트 권유 글·조건을 잘못 적은 글은 숨기고, 새 기능 글은 보여요
  const v = ntVer(ver); if (!v) return false;
  const pick = c => typeof c === 'string' ? c : c?.[plat];
  if (x.minVer){ const m = ntVer(pick(x.minVer)); if (!m || ntCmp(v, m) < 0) return false; }
  if (x.belowVer){ const m = ntVer(pick(x.belowVer)); if (m && ntCmp(v, m) >= 0) return false; }
  return true;
}
const ntVis = () => NT.items.filter(x => ntShow(x));
const NT = {items: LS.get('notices', []) || [], at: LS.get('noticesAt', 0) || 0, busy: false, cur: null, from: null};
const ntCtl = v => String(v || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
/* 12/16: 공지 글 아래 '관련 메뉴로 가기' 버튼 — 글에 "go": "period"처럼 메뉴 이름만 적어요.
   인터넷 주소는 받지 않고, 아래 목록에 정해 둔 앱 안 메뉴만 열어요(목록에 없는 이름은 버려요). 예전 앱은 이 값을 무시해요.
   ok: 지금 그 메뉴를 쓸 수 있을 때만 버튼을 보여요(꺼 둔 탭·읽기 전용 연도 등) */
const ntTx = () => tabOn('budget') && !!S.model?.txMode;
const NT_GO = {
  period:   {t: '한 달 기준 설정으로 가기', run: () => openSheet('period')},
  share:    {t: '공유 설정으로 가기', run: () => openSheet('share')},
  google:   {t: '구글 계정 · 시트 설정으로 가기', run: () => openSheet('google')},
  noti:     {t: '알림 설정으로 가기', run: () => openSheet('noti')},
  lock:     {t: '앱 잠금 설정으로 가기', run: () => openSheet('lock')},
  view:     {t: '테마 · 금액 단위 설정으로 가기', run: () => openSheet('view')},
  use:      {t: '사용할 기능 설정으로 가기', run: () => openSheet('use')},
  calendar: {t: '가계부 달력으로 가기', ok: ntTx, run: () => { S.bview = 'cal'; go('budget'); }},
  budget:   {t: '가계부 예산으로 가기', ok: ntTx, run: () => { S.bview = 'bud'; go('budget'); }},
  report:   {t: '가계부 레포트로 가기', ok: ntTx, run: () => { S.bview = 'rep'; go('budget'); }},
  reps:     {t: '반복 거래로 가기', ok: () => ntTx() && canEdit(), run: () => { S.bview = 'cal'; go('budget'); setTimeout(openReps, 60); }},
  cats:     {t: '분류 관리로 가기', ok: () => ntTx() && canEdit(), run: () => { S.bview = 'cal'; go('budget'); setTimeout(() => openCats(), 60); }},
  asset:    {t: '자산으로 가기', ok: () => tabOn('asset'), run: () => go('asset')},
  goal:     {t: '목표 순자산으로 가기', ok: () => tabOn('analysis'), run: () => { S.gview = 'goal'; LS.set('gview', 'goal'); go('analysis'); }},
  retire:   {t: '은퇴 설계로 가기', ok: () => tabOn('analysis'), run: () => { S.gview = 'retire'; LS.set('gview', 'retire'); go('analysis'); }},
  tour:     {t: '앱 둘러보기 시작하기', ok: () => typeof tourStart === 'function', run: () => tourStart()},
};
const ntGoOk = k => { const g = NT_GO[k]; try { return !!g && (!g.ok || g.ok()); } catch(e){ return false; } };
const ntClean = j => (Array.isArray(j?.items) ? j.items : []).slice(0, 50).map(x => ({
  id: ntCtl(x?.id).slice(0, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(x?.date) ? x.date : '',
  title: ntCtl(x?.title).slice(0, 80), body: ntCtl(x?.body).slice(0, 2000), imgs: ntImgs(x?.imgs),
  ...(x?.minVer != null ? {minVer: ntCond(x.minVer) || {}} : {}), ...(x?.belowVer != null ? {belowVer: ntCond(x.belowVer) || {}} : {}),
  ...(typeof x?.go === 'string' && Object.hasOwn(NT_GO, x.go) ? {go: x.go} : {})})).filter(x => x.id && x.title)
  .sort((a, z) => z.date.localeCompare(a.date));
NT.items = ntClean({items: NT.items});
const ntRead = () => new Set(LS.get('noticeRead', []) || []);
const ntUnread = () => { const r = ntRead(); return ntVis().filter(x => !r.has(x.id)).length; };
// 앱을 업데이트하면(버전·기기가 바뀌면) 30분 기다리지 않고 바로 새로 받아요
const ntWho = () => ntPlat() + '@' + (window.ALV_APP_VERSION || '-');
async function noticeFetch(force){
  if (NT.busy || (!force && Date.now() - NT.at < 30 * 60 * 1000 && LS.get('noticesFor', '') === ntWho())) return;
  NT.busy = true;
  try {
    const get = u => fetch(u, {cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(8000)});
    let r = await get(NOTICE_URL);
    if (r.status === 404) r = await get(NOTICE_URL_OLD);   // 새 파일을 아직 안 올렸을 때
    if (!r.ok) return;
    const txt = await r.text(); if (txt.length > 200000) return;
    NT.items = ntClean(JSON.parse(txt)); NT.at = Date.now();
    // 처음 받을 때: 2주보다 오래된 글은 읽은 것으로 (새로 설치해도 지난 글이 모두 '새 글'로 뜨지 않게)
    if (LS.get('noticeRead', null) == null){ const old = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); LS.set('noticeRead', NT.items.filter(x => x.date && x.date < old).map(x => x.id)); }
    LS.set('notices', NT.items); LS.set('noticesAt', NT.at); LS.set('noticesFor', ntWho());
  } catch(e){} finally { NT.busy = false; noticePaint(); }
}
function noticePaint(){
  const n = ntUnread();
  $('#ntcBtn').classList.toggle('new', n > 0); $('#ntcBtn').setAttribute('aria-label', n ? `공지사항 안 읽은 글 ${n}개` : '공지사항');
  $('#svNotice').textContent = n ? '새 글' : ''; $('#svNotice').classList.toggle('new', n > 0);
  if (S.tab === 'settings' && S.spage === 'notice') noticeList();
  if ($('.npop')) noticePopFill();
}
const ntDate = d => d ? d.replace(/^(\d{4})-0?(\d+)-0?(\d+)$/, '$1. $2. $3.') : '';
const ntFirst = x => x.body.split('\n').map(s => s.replace(/^[•·\-\s]+/, '').trim()).find(Boolean) || '';
const ntRow = (x, r) => `<button class="nrow" data-n="${esc(x.id)}"><div><b>${r.has(x.id) ? '' : '<i aria-label="안 읽음"></i>'}${esc(x.title)}</b><span>${esc(ntFirst(x))}</span><em>${esc(ntDate(x.date))}</em></div></button>`;
// 종: 최근 글 목록(12/4: 10개까지, 넘치면 팝업 안에서 스크롤)
function noticePopFill(){
  const el = $('.npop'), r = ntRead(), its = ntVis();
  el.innerHTML = `<h6>공지사항</h6>${its.slice(0, 10).map(x => ntRow(x, r)).join('') || '<p class="ne">공지사항이 없어요</p>'}${its.length ? '<button class="all">전체 보기</button>' : ''}`;
  el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { noticePopClose(); noticeView(b.dataset.n, false); });
  el.querySelector('.all')?.addEventListener('click', () => { noticePopClose(); noticeAll(); });
}
function noticePopClose(){ $('.npop')?.remove(); $('.ndim')?.remove(); $('#ntcBtn').setAttribute('aria-expanded', 'false'); document.removeEventListener('keydown', ntKey, true); }
const ntKey = e => { if (e.key === 'Escape'){ e.preventDefault(); noticePopClose(); $('#ntcBtn').focus(); } };
function noticePop(){
  if ($('.npop')) return noticePopClose();
  const dim = document.createElement('div'); dim.className = 'ndim'; dim.onclick = noticePopClose;
  const el = document.createElement('div'); el.className = 'npop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '공지사항');
  document.body.append(dim, el); noticePopFill(); $('#ntcBtn').setAttribute('aria-expanded', 'true');
  document.addEventListener('keydown', ntKey, true); el.querySelector('button')?.focus({preventScroll: true});
  noticeFetch(true);
}
// 전체 보기: 공지 목록
function noticeList(){
  const r = ntRead(), its = ntVis();
  $('#ntcList').innerHTML = its.length ? `<div class="nlist">${its.map(x => ntRow(x, r)).join('')}</div>` : '<p class="note" style="text-align:center;margin-top:28px">공지사항이 없어요</p>';
  $('#ntcList').querySelectorAll('[data-n]').forEach(b => b.onclick = () => noticeView(b.dataset.n, true));
}
function noticeAll(){ openSheet('notice'); noticeList(); noticeFetch(true); }
// 글 상세 (fromList: 목록에서 들어옴 → 뒤로 가면 목록, 아니면 원래 보던 화면)
const NT_HEAD = /^\s*(■|\[[^\]\n]{1,20}\])/;   // 소제목 줄: ■로 시작하거나 [ ]로 시작 (예: '■ 새로운 기능', '[안내] 점검')
function noticeView(id, fromList){
  const x = ntVis().find(v => v.id === id); if (!x) return;
  NT.cur = id; NT.from = fromList ? 'list' : {tab: S.tab, spage: S.spage};
  if (fromList){ syncSheet(); sPage('noticeView'); } else openSheet('noticeView');
  $('#ntvBack').textContent = fromList ? '‹ 공지사항' : '‹ 뒤로';
  // 12/3 QA V21: 글머리 줄은 둘째 줄을 들여 써요 · 12/4: 이미지는 정해진 줄 뒤에(문단을 끊고 넣어요)
  // 12/16: '■ 새로운 기능'·'[안내]'처럼 시작하는 줄은 소제목(굵게, 위에 간격). 글 원문은 그대로라 예전 앱에서는 보통 줄로 보여요
  const L = x.body.split('\n'), line = l => NT_HEAD.test(l) ? `<b class="nhd">${esc(l.trim())}</b>` : /^\s*[•·]\s*/.test(l) ? `<span class="nbul">${esc(l.replace(/^\s*[•·]\s*/, ''))}</span>` : esc(l) + '<br>';
  const fig = i => `<figure class="nimg"><img src="${NOTICE_IMG}${i.src}" alt="${esc(i.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></figure>`;
  let html = '', p = [];
  const flush = () => { if (p.length) html += `<p>${p.join('')}</p>`; p = []; };
  const at = n => (x.imgs || []).filter(i => Math.min(i.line, L.length) === n).forEach(i => { flush(); html += fig(i); });
  at(0); L.forEach((l, k) => { p.push(line(l)); at(k + 1); }); flush();
  const gb = x.go && ntGoOk(x.go) ? `<button type="button" class="ntgo" id="ntGo">${esc(NT_GO[x.go].t)}<i>›</i></button>` : '';
  $('#ntvBody').innerHTML = `<div class="d">${esc(ntDate(x.date))}</div><h3>${esc(x.title)}</h3>${html}${gb}`;
  const gbtn = $('#ntGo'); if (gbtn) gbtn.onclick = () => { const g = NT_GO[x.go]; if (!ntGoOk(x.go)) return; NT.from = null; g.run(); };
  $('#ntvBody').querySelectorAll('.nimg img').forEach(im => im.addEventListener('error', () => im.parentElement.remove(), {once: true}));
  LS.set('noticeRead', [...new Set([...ntRead(), id])].slice(-200)); noticePaint();
}
// 상세에서 뒤로 (버튼·밀기·안드로이드 뒤로 모두 여기로)
function noticeBack(){
  if (NT.from === 'list'){ sPage('notice', true); noticeList(); return; }
  const f = NT.from || {tab: 'home'}; NT.from = null;
  if (f.tab === 'settings'){ syncSheet(); sPage(f.spage && f.spage !== 'noticeView' ? f.spage : 'main', true); if (f.spage === 'notice') noticeList(); } else go(f.tab);
}
$('#ntcBtn').onclick = noticePop;
$('#ntvBack').onclick = () => goBack();
document.querySelector('[data-go="notice"]')?.addEventListener('click', () => setTimeout(() => { noticeList(); noticeFetch(true); }, 0));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') noticeFetch(); });
noticePaint(); setTimeout(() => noticeFetch(), 1500);
