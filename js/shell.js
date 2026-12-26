// 라우팅 · 테마 · 설정 탭 · 데이터 반영
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 라우팅 ───────── */
const TITLES = {home:'홈', budget:'가계부', asset:'자산', analysis:'목표', settings:'설정'};
const TAB_USE = {budget: 'ledger', asset: 'asset', analysis: 'asset'};
const tabOn = t => !TAB_USE[t] || S.use[TAB_USE[t]];
const isYearView = () => S.tab === 'budget' && effView() === 'rep' && S.rview === 'y';   // 가계부 › 리포트 › 올해 (예전 월별추이)
function render(){
  if (typeof adSoon === 'function') adSoon();   // 12/8 광고 자리 맞추기 (js/ads.js)
  if (typeof tourAuto === 'function') setTimeout(tourAuto, 0);   // 12/15 처음 설정 뒤 앱 둘러보기 한 번 (js/tour.js)
  // '공유 · 개인' 보기는 가계부·자산 탭에서만. 다른 탭(홈·목표·설정)으로 가면 '함께'로 돌아가요 (personal.js)
  if (S.scope !== 'all' && !['budget', 'asset'].includes(S.tab)){ S.scope = 'all'; LS.set('scope', 'all'); scopeRefresh(); }
  ghostClear(); killCharts(); if (typeof widgetPush === 'function') widgetPush();   // 홈 화면 위젯 숫자
  renderHead();
  if (S.tab === 'settings'){ syncSheet(); sPage(S.spage || 'main', false, true); return; }   // 다시 그릴 때(동기화 등)는 스크롤 그대로
  if (!S.model) return emptyMonth(null, '');
  ({home:viewHome, budget:viewBudget, asset:viewAsset, analysis:viewAnalysis})[S.tab]();
  if (S.tab === 'home' && typeof nyCard === 'function'){ const c = nyCard(); if (c) $('#view').insertAdjacentHTML('afterbegin', c); }   // 다음 연도 시트 공유 카드
  fitNums(); if (typeof bindTxRows === 'function') bindTxRows($('#view'));   // 거래 줄 밀어서·꾹 눌러 삭제 (12/4)
  if (!S.ghost){ pageGhostPurge(); pageGhostPrefetch(); }   // 12/6: 다시 그리면 양옆 미리 그린 화면도 새로
}
// 큰 금액 한 줄 맞추기: 폰 글자 크기를 크게 하면 '8,900,000 / 원'처럼 줄이 바뀌거나 지출·저축 숫자가 붙었어요 (12/3 폰 QA)
function fitNums(root){ (root || $('#view')).querySelectorAll('.hnet .big, .hero > .big:not(:has(em,br)), .hl3 b, .agh2 b, .sum3 b').forEach(el => fitLine(el, 11)); }
function renderHead(){
  if (!tabOn(S.tab)) S.tab = 'home';
  document.body.classList.remove('onboarding');
  document.querySelectorAll('nav.tabs button').forEach(b => b.hidden = !tabOn(b.dataset.tab));
  document.body.classList.toggle('tab-settings', S.tab === 'settings');
  $('#title').innerHTML = TITLES[S.tab] + (S.isDemo ? '<span class="demo-badge">예시</span>' : '');
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab===S.tab));
  const key = S.tab==='asset' ? 'asset' : 'budget';
  const step = $('#stepper'); step.style.display = (S.model && ['budget', 'asset'].includes(S.tab)) ? 'flex' : 'none';
  if (S.model){
    const fn = key==='asset' ? aMonth : bMonth;
    const now = new Date();
    if (S.month[key]==null){ const pc = key === 'budget' ? perCur() : {y: now.getFullYear(), m: now.getMonth() + 1};   // 가계부는 한 달 기준(기간)으로 오늘이 들어간 달
      // 12/3 폰 QA: 한 달 기준을 쓰면 오늘이 든 기간이 다음 해 시트일 수 있어요(시작일 2일 → 12/3은 2027년 1월). 가계부 탭만 그 해로 가요(자산 탭은 보던 연도 그대로)
      if (S.tab === 'budget' && pc.y !== S.year && S.year === now.getFullYear() && S.years?.[pc.y]?.txMode && canEdit(pc.y)) ledgerYear(pc.y, pc.m);
      else
      S.month[key] = S.year === now.getFullYear() && canEdit() && (key === 'asset' || S.model.txMode) ? (pc.y === S.year ? pc.m : pc.y > S.year ? 12 : 1) : lastWith(fn); }   // 올해는 이번 달부터
    const trend = isYearView();
    $('#prevM').disabled = !canShift(-1); $('#nextM').disabled = !canShift(1);
    $('#searchBtn').hidden = !(S.tab === 'budget' && Object.values(S.years || {}).some(Y => Y.txMode));   // 거래 검색: 가계부 탭에서만
    const pr = key === 'budget' && !trend && perOn(S.year) ? perRange(S.year, S.month.budget) : null;   // 한 달 기준을 쓰면 기간을 아래에
    $('#ymLabel').innerHTML = (trend ? `${S.year}년` : `${S.year}년 ${S.month[key]}월`) + (pr ? `<small class="ymr">${perText(pr)}</small>` : '');
    $('#prevM').setAttribute('aria-label', trend ? '이전 연도' : '이전 달'); $('#nextM').setAttribute('aria-label', trend ? '다음 연도' : '다음 달');
  }
  updateStatus();
}
function go(tab){ if (!tabOn(tab)) tab = 'home'; if ($('#ed').classList.contains('on')) closeEd(); if (tab !== 'settings'){ S.spage = 'main'; hPop(); } S.tab = tab; LS.set('tab', tab); window.scrollTo(0,0); render(); }
document.querySelectorAll('nav.tabs button').forEach(b => b.onclick = () => { if (b.dataset.tab === 'settings' && S.tab === 'settings'){ syncSheet(); sPage('main', true); return; } go(b.dataset.tab); });
const yearsList = () => Object.keys(S.years || {}).map(Number).sort((a,b) => b-a);
const adjYear = n => { const asc = [...yearsList()].reverse(), i = asc.indexOf(S.year); return asc[i+n] ?? null; };
function defaultYear(){ const ys = yearsList(), cy = new Date().getFullYear(); return ys.includes(cy) ? cy : ys[0]; }
function setYear(y){
  const ys = yearsList();
  if (!ys.length){ S.year = null; S.model = null; return; }
  if (!ys.includes(y)) y = defaultYear();
  if (y !== S.year) S.month = null;   // 연도를 바꾸면 달은 다시 정해요(가계부·자산 같은 달)
  S.year = y; S.model = S.years[y]; LS.set('year', y);
}
// 가계부의 한 달 기준(기간)이 다음 해 시트에 들어갈 때 그 해·달로 (12/4부터 자산 탭도 같은 해·달을 봐요). 기기 저장 연도(LS 'year')는 바꾸지 않아요
function ledgerYear(y, m){
  if (y !== S.year){ if (!S.years?.[y]) return; S.year = y; S.model = S.years[y]; }
  S.month.budget = m;
}
function canShift(n){
  if (isYearView()) return adjYear(n) != null;
  const key = S.tab==='asset'?'asset':'budget', m = S.month[key] + n;
  return (m >= 1 && m <= 12) || adjYear(n) != null;
}
function stepState(n){
  if (isYearView()) return setYear(adjYear(n));
  const key = S.tab==='asset'?'asset':'budget', m = S.month[key] + n;
  if (m < 1 || m > 12){ setYear(adjYear(n)); S.month[key] = m < 1 ? 12 : 1; }   // 연도 넘어가기
  else S.month[key] = m;
}
function shift(n){
  if (!S.model || !canShift(n)) return;
  stepState(n); render();
}
// 월 넘김: 아이폰처럼 옆 달 화면이 미리 붙어 있다가 손가락을 따라 함께 움직여요 (위쪽 탭 버튼은 고정)
// 옆 달 화면(GH)은 #view 바로 앞에 따로 그려 두고, 넘기면 그 화면을 그대로 #view로 옮겨요 → 다시 그리지 않아서 깜빡임이 없어요
const vw = () => document.documentElement.clientWidth;
const RMOT = window.matchMedia('(prefers-reduced-motion: reduce)');
const GH = {el: null, n: 0, st: null};
const dropCharts = keep => { for (let i = charts.length - 1; i >= 0; i--) if (!keep(charts[i])){ charts[i].destroy(); charts.splice(i, 1); } };
function ghostClear(){
  if (!GH.el) return;
  const g = GH.el; dropCharts(c => !g.contains(c.canvas));
  GH.el.remove(); GH.el = null; GH.n = 0;
}
function ghostBuild(n){
  if (GH.el && GH.n === n) return GH.el;
  ghostClear();
  const view = $('#view'), snap = viewSnap();
  const el = document.createElement('main'); el.className = 'vghost'; el.setAttribute('aria-hidden', 'true'); el.inert = true;
  view.before(el);   // 앞에 둬야 같은 id의 차트 캔버스를 이쪽에서 먼저 찾아요
  stepState(n); S.ghost = true; view.id = 'viewCur'; el.id = 'view';
  try { ({budget: viewBudget, asset: viewAsset})[S.tab](); } catch (e){ console.error(e); }
  el.id = ''; view.id = 'view'; S.ghost = false;
  GH.st = {year: S.year, month: {...S.month}};
  viewRestore(snap);
  el.style.top = (view.getBoundingClientRect().top + scrollY) + 'px';
  GH.el = el; GH.n = n;
  return el;
}
function ghostAdopt(){
  const el = GH.el, view = $('#view');
  dropCharts(c => el.contains(c.canvas));
  S.year = GH.st.year; S.model = S.years[S.year]; S.month = GH.st.month; LS.set('year', S.year);
  view.replaceChildren(...el.childNodes); el.remove(); GH.el = null; GH.n = 0;
  renderHead(); fitNums(); if (typeof bindTxRows === 'function') bindTxRows(view);   // 12/6: 달을 넘긴 뒤 거래 줄 밀어서 삭제가 안 되던 것(다른 화면 갔다 오면 되던 것)
  pageGhostPurge(); pageGhostPrefetch();
  if (S.tab === 'budget' && effView() === 'bud') setTimeout(() => budCarry(S.year, S.month.budget), 0);
}
const curEls = () => [...$('#view').children].filter(el => !el.matches('.bseg,.rseg,.scopeseg'));
const tx = (el, x, tr) => { el.style.transition = tr || 'none'; el.style.transform = x ? `translate3d(${x}px,0,0)` : ''; };
let sliding = false;
// 12/4: 넘기는 중 표시(sliding)가 오류로 안 풀리면 그 뒤로 밀기가 전부 막혔어요(쓰다 보면 갑자기 먹통) → 1.5초 뒤엔 무조건 풀어요
const slideOn = () => { sliding = true; clearTimeout(slideOn.t); slideOn.t = setTimeout(() => { sliding = false; }, 1500); };
const slideOff = () => { sliding = false; clearTimeout(slideOn.t); };
function dragTo(n, dx, els){   // n: 넘어갈 방향(1 다음 달, -1 이전 달), dx: 손가락 이동
  if (!canShift(n)){ ghostClear(); els.forEach(e => tx(e, dx * .25)); return; }   // 더 갈 달이 없으면 고무줄처럼
  const g = ghostBuild(n); els.forEach(e => tx(e, dx)); tx(g, n * vw() + dx);
}
function slideTo(n, fromX = 0, els = curEls()){
  if (!S.model || !canShift(n) || sliding) return;
  if (RMOT.matches){ els.forEach(e => tx(e, 0)); return shift(n); }
  slideOn();
  const g = ghostBuild(n), W = vw(), ms = fromX ? 300 : 360, ease = `transform ${ms}ms cubic-bezier(.25,.85,.3,1)`;
  els.forEach(e => tx(e, fromX)); tx(g, n * W + fromX); void g.offsetWidth;
  els.forEach(e => tx(e, -n * W, ease)); tx(g, 0, ease);
  setTimeout(() => { try { ghostAdopt(); } catch (e){ console.error(e); ghostClear(); render(); } finally { [...$('#view').children].forEach(e => tx(e, 0)); slideOff(); } }, ms + 20);
}
function slideBack(els, n){
  slideOn(); const ease = 'transform 280ms cubic-bezier(.25,.85,.3,1)';
  els.forEach(e => tx(e, 0, ease)); if (GH.el) tx(GH.el, n * vw(), ease);
  setTimeout(() => { try { els.forEach(e => tx(e, 0)); ghostClear(); } finally { slideOff(); } }, 300);
}
$('#prevM').onclick = () => slideTo(-1); $('#nextM').onclick = () => slideTo(1);
// 좌우 스와이프로 월 이동 — 12/4: 가계부 달력(달력 칸 위)에서만. 그 밖은 옆 화면으로(아래)
const onCal = el => S.tab === 'budget' && typeof effView === 'function' && effView() === 'cal' && !!el.closest?.('.calcard');
(() => { let els = [];
  const on = () => S.model && S.tab === 'budget' && !$('#ed').classList.contains('on') && !sliding;
  hSwipe(document, {min: 8, ratio: 1,
    start: e => on() && onCal(e.target) && !e.target.closest('canvas,.sheet,select,input,textarea,.swrap,#ed'),
    lock: () => { els = curEls(); },
    move: dx => dragTo(dx < 0 ? 1 : -1, dx, els),
    end: (dx, v) => { const n = dx < 0 ? 1 : -1;
      if (canShift(n) && (Math.abs(dx) > vw() * .3 || (v > .45 && Math.abs(dx) > 30))) slideTo(n, dx, els);
      else slideBack(els, n); }});
})();
// 12/4: 좌우로 밀면 옆 화면으로 — 홈 → 가계부(달력 → 예산 → 레포트) → 자산 → 목표 → 설정. 가계부 달력 칸 위에서는 달 이동(위)
//  - 화면 가장자리(뒤로 가기 밀기 자리), 밀어서 삭제 줄, 가로로 넘기는 칸(차트·칩 줄), 입력칸, 편집 창·은퇴 화면·공지 창이 열려 있을 땐 안 해요. 설정은 첫 화면에서만
const tabOrder = () => [...document.querySelectorAll('nav.tabs button')].filter(b => !b.hidden && b.offsetParent !== null && tabOn(b.dataset.tab)).map(b => b.dataset.tab);
// 12/4: 화면 안에 탭이 있으면 그 탭부터 차례로 — 가계부(달력·예산·레포트), 목표(목표 순자산·은퇴 설계). 마지막 탭에서 다음 메뉴로
const pageList = () => tabOrder().flatMap(t => t === 'budget' && S.model?.txMode ? ['budget:cal', 'budget:bud', 'budget:rep'] : t === 'analysis' ? ['analysis:goal', 'analysis:retire'] : [t]);
const pageNow = () => S.tab === 'budget' && S.model?.txMode ? 'budget:' + effView() : S.tab === 'analysis' ? 'analysis:' + (S.gview === 'retire' ? 'retire' : 'goal') : S.tab;
const tabNext = n => { const L = pageList(), i = L.indexOf(pageNow()); return i < 0 ? null : L[i + n] || null; };
function goPage(p){ const [t, v] = p.split(':'); if (v && t === 'analysis'){ S.gview = v; LS.set('gview', v); } else if (v){ S.bview = v; LS.set('bview', v); } if (S.tab === t){ if (t === 'analysis') window.scrollTo(0, 0); render(); } else go(t); }
const hScroll = el => { for (let e = el; e && e !== document.body; e = e.parentElement){ const o = getComputedStyle(e).overflowX; if ((o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 2) return true; } return false; };
// 12/4: 미는 동안 옆 화면을 미리 그려 손가락을 따라 이어서 보여줘요(달 넘기기와 같은 방식). 놓으면 끝까지 밀리고 그 화면으로 바뀌어요
const PG = {el: null, t: null};
/* 12/6: 화면 레이어 — 옆 화면을 미리 그려 두고(PGC), 밀어서 넘기면 그 화면을 그대로 진짜 화면으로 써요(다시 그리지 않아요).
   예전엔 미리 그린 그림을 보여 준 뒤 넘어가면 진짜 화면을 새로 그려서 0.3초쯤 뒤 화면이 바뀌거나 잠깐 새로고침된 것처럼 보였어요.
   - 미리 그린 화면의 id는 data-pid로 잠깐 바꿔 둬요(진짜 화면과 안 섞이게) → 진짜 화면이 될 때 되돌려요
   - 데이터가 바뀌어 다시 그리면(render) 미리 그린 화면은 버리고, 한가할 때 양옆을 다시 미리 그려요 */
const PGC = new Map();
const parkIds = el => el.querySelectorAll('[id]').forEach(x => { x.dataset.pid = x.id; x.removeAttribute('id'); });
const unparkIds = el => el.querySelectorAll('[data-pid]').forEach(x => { x.id = x.dataset.pid; delete x.dataset.pid; });
function pageGhostHide(g){ if (!g) return; g.classList.add('pghide'); g.classList.remove('pin'); g.style.transition = 'none'; g.style.transform = ''; }
function pageGhostClear(){ if (!PG.el) return; pageGhostHide(PG.el); PG.el = null; PG.t = null; }
function pageGhostPurge(){   // 데이터가 바뀌면 미리 그린 화면을 모두 버려요
  PG.el = null; PG.t = null;
  for (const g of PGC.values()){ g.querySelectorAll('.rtx-inl').forEach(e => { try { e._off?.(); } catch (x) {} }); dropCharts(c => !g.contains(c.canvas)); g.remove(); } PGC.clear();
}
// 12/7: 위 날짜 줄(가계부·자산)은 머리말(sticky) 안에 있어서, 그 줄이 있는 화면↔없는 화면으로 넘어가면 넘어간 뒤 내용이 위아래로 밀렸어요.
//   → 옆 화면 맨 위에 '그 화면의 날짜 줄'(또는 빈 여백)을 같이 그려 두고, 제목 줄 바로 아래부터 머리말 위로 덮으며 들어와요. 진짜 화면이 되는 순간 머리말이 똑같이 바뀌어 움직임 없음
const STEP_INLINE = matchMedia('(orientation:landscape) and (max-height:520px), (min-width:600px) and (min-height:521px)');
function pgLead(){ const st = $('#stepper'), d = document.createElement('div'); d.className = 'pglead';
  if (!STEP_INLINE.matches && st && getComputedStyle(st).display !== 'none'){ const c = st.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); d.append(c); d.classList.add('st'); }
  return d; }
function pageGhostMake(p){
  const el = document.createElement('main'); el.className = 'vghost pghost pghide'; el.setAttribute('aria-hidden', 'true'); el.inert = true;
  const [t, v] = p.split(':'), view = $('#view');
  if (t === 'settings'){   // 설정은 첫 화면을 그대로 복사(아이디는 지워서 진짜 화면과 안 섞이게). 바깥 여백은 진짜 설정 화면과 같게(12/6: 작아졌다 커지던 것)
    if (typeof syncSheet === 'function') try { syncSheet(); } catch (e){}   // 12/7: 진짜 설정 화면과 같은 내용으로(예전엔 고치기 전 내용이 복사돼 넘어간 뒤 높이가 바뀌었어요)
    el.classList.add('pgset'); { const d = document.createElement('div'); d.className = 'pglead'; el.append(d); } const c = $('#sheet').cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    c.style.display = 'block'; c.querySelectorAll('.spage').forEach(x => x.classList.toggle('on', x.dataset.page === 'main')); el.append(c); view.after(el);
  } else {
    const snap = viewSnap();
    view.before(el); view.id = 'viewCur'; el.id = 'view'; S.ghost = true;
    try { S.tab = t; if (v && t === 'analysis') S.gview = v; else if (v) S.bview = v; if (S.scope !== 'all' && !['budget', 'asset'].includes(t)) S.scope = 'all';
      renderHead(); const lead = pgLead(); ({home: viewHome, budget: viewBudget, asset: viewAsset, analysis: viewAnalysis})[t]();
      el.prepend(lead);
      if (t === 'home' && typeof nyCard === 'function'){ const c = nyCard(); if (c) el.insertAdjacentHTML('afterbegin', c); }
      fitNums(el); if (typeof bindTxRows === 'function') bindTxRows(el);   // 진짜 화면이 됐을 때 바로 밀어서 삭제가 되게
    } catch (e){ console.error(e); }
    el.id = ''; view.id = 'view'; S.ghost = false;
    parkIds(el);
    view.after(el);   // 진짜 화면 뒤에 둬요(아이디 찾기에 안 걸리게)
    viewRestore(snap);
    renderHead();
  }
  el.dataset.pg = p; PGC.set(p, el); return el;
}
function pageGhostBuild(p, top){
  if (PG.el && PG.t === p) return PG.el;
  pageGhostClear();
  const el = PGC.get(p) || pageGhostMake(p);
  el.style.top = top + 'px'; el.classList.remove('pghide');
  PG.el = el; PG.t = p; return el;
}
// 한가할 때 양옆 화면을 미리 그려 둬요 → 밀기 시작할 때 버벅이지 않게(12/6)
let pgPreT = 0;
function pageGhostPrefetch(){
  clearTimeout(pgPreT); const idle = window.requestIdleCallback || (f => setTimeout(f, 120));
  pgPreT = setTimeout(() => idle(() => { try {
    if (!S.model || $('#ed').classList.contains('on') || (typeof RTX === 'object' && RTX.stack.length) || sliding || S.tab === 'settings' && S.spage !== 'main') return;
    for (const n of [1, -1]){ const t = tabNext(n); if (t && !PGC.has(t)) pageGhostMake(t); }
  } catch (e){ console.warn('prefetch', e); } }, {timeout: 600}), 250);
}
// 밀어서 넘긴 화면을 그대로 진짜 화면으로(다시 그리지 않아요). 설정은 원래 있는 화면이라 go만
function pageAdopt(p, g, top0){
  const [t, v] = p.split(':');
  if (v && t === 'analysis'){ S.gview = v; LS.set('gview', v); } else if (v){ S.bview = v; LS.set('bview', v); }
  // 12/7: 들어온 설정 화면은 움직임 없이 — noanim을 걷는 순간 들어오는 움직임이 시작되던 것을 막아요(화면에 인라인으로 꺼 두고, 다음에 다시 들어올 때 sPage가 풀어요)
  if (t === 'settings' || !g){ if (g){ PGC.delete(p); g.remove(); } window.scrollTo(0, 0); document.body.classList.add('noanim'); try { goPage(p); const sp = $('#sheet .spage.on'); if (sp) sp.style.animation = 'none'; } finally { setTimeout(() => document.body.classList.remove('noanim'), 60); } return; }
  const view = $('#view'), was = S.tab;
  PGC.delete(p); PG.el = null; PG.t = null;
  dropCharts(c => g.contains(c.canvas));   // 옛 화면 차트는 정리, 새 화면 차트는 그대로
  if ($('#ed').classList.contains('on')) closeEd();
  if (t !== 'settings'){ S.spage = 'main'; hPop(); }
  S.tab = t; LS.set('tab', t); if (S.scope !== 'all' && !['budget', 'asset'].includes(t)) S.scope = 'all';
  unparkIds(g); g.style.transition = 'none'; g.style.transform = ''; g.querySelector(':scope > .pglead')?.remove();
  view.querySelectorAll('.rtx-inl').forEach(e => { try { e._off?.(); } catch (x) {} });   // 떠나는 화면의 은퇴 결과가 걸어 둔 키 감지 풀기
  view.replaceChildren(...g.childNodes); g.remove();
  if (was !== t || top0) window.scrollTo(0, 0);
  renderHead(); fitNums(); if (typeof bindTxRows === 'function') bindTxRows(view);
  if (t === 'budget' && effView() === 'bud') setTimeout(() => budCarry(S.year, S.month.budget), 0);
  for (const g2 of PGC.values()){ dropCharts(c => !g2.contains(c.canvas)); g2.remove(); } PGC.clear();   // 양옆이 바뀌었으니 새로
  pageGhostPrefetch();
}
// 12/4: 한 메뉴 안의 탭(가계부 달력·예산·레포트, 목표 순자산·은퇴 설계)끼리는 위쪽 탭 막대는 그대로 두고 아래 화면만 넘어가요.
//   탭 막대의 '선택됨' 표시는 손가락을 따라 옆 탭으로 미끄러져요(segPill). 다른 메뉴로 넘어갈 때는 화면 전체가 넘어가요
const PIN = '.bseg,.scopeseg,.rt-top';
function segPill(V, n, bar0){   // 지금 탭 → 옆 탭(n)으로 움직이는 선택 표시. set(p): 0 = 지금 탭, 1 = 옆 탭. bar0: 막대를 직접 줄 때(편집 화면 안 탭, 12/7)
  const bar = bar0 || V.querySelector('.bseg, .rt-top'), B = bar && [...bar.querySelectorAll('button')], i = B ? B.findIndex(b => b.classList.contains('on')) : -1;
  if (i < 0 || !B[i + n]) return null;
  const R = bar.getBoundingClientRect(), r0 = B[i].getBoundingClientRect(), r1 = B[i + n].getBoundingClientRect();
  const pill = document.createElement('i'); pill.className = 'segpill'; bar.classList.add('segdrag'); bar.append(pill);
  const lab = [B[i], B[i + n]];
  const set = (p, tr) => { pill.style.transition = tr || 'none';
    pill.style.transform = `translate3d(${r0.left - R.left + (r1.left - r0.left) * p}px,0,0)`; pill.style.width = (r0.width + (r1.width - r0.width) * p) + 'px';
    lab[0].classList.toggle('segnear', p < .5); lab[1].classList.toggle('segnear', p >= .5); };
  pill.style.top = (r0.top - R.top) + 'px'; pill.style.height = r0.height + 'px'; set(0);
  return {set, drop(){ pill.remove(); bar.classList.remove('segdrag'); lab.forEach(b => b.classList.remove('segnear')); },
    done(){ lab[0].classList.remove('on'); lab[1].classList.add('on'); }};   // 12/4: 넘어간 순간 탭 표시도 바로 옆 탭으로(다시 그리는 동안 옛 탭이 잠깐 보이던 0.3초 늦음)
}
(() => { let scrollY0 = 0, V = null, G = null, top = 0, onRow = false, rowW = null, E = null, pill = null, inT = '';
  const on = () => S.model && (S.tab !== 'settings' || S.spage === 'main') && !$('#ed').classList.contains('on') && !(typeof RTX === 'object' && RTX.stack.length) && !$('.npop') && !sliding;
  const pane = () => S.tab === 'settings' ? $('#sheet') : $('#view');
  const EASE = 'transform 280ms cubic-bezier(.25,.85,.3,1)';
  const moveAll = (x, tr) => E ? E.forEach(e => tx(e, x, tr)) : tx(V, x, tr);   // 같은 메뉴 안이면 탭 막대 빼고
  const reset = () => { if (E) E.forEach(e => tx(e, 0)); tx(V, 0); pill?.drop(); pill = null; E = null; inT = ''; };
  // 12/7: 위 날짜 줄(가계부·자산에만)도 화면과 함께 — 갈 화면에 없으면 미는 만큼 흐려지고, 손을 떼는 순간 갈 화면 것으로 바꿔요(예전엔 0.3~0.5초 뒤에 바뀌었어요)
  // 12/7: 다른 메뉴로 넘어갈 때 — 옆 화면은 제목 줄 바로 아래(스크롤해 있어도 화면에 보이는 자리)에서, 자기 날짜 줄과 함께 들어와요.
  //   지금 화면의 날짜 줄은 지금 화면과 같이 밀려 나가요. 손을 떼면 제목만 바로 갈 화면 것으로(높이는 그대로)
  const STEP = $('#stepper'), ROW = $('.top-row');
  const crossTop = () => scrollY + (ROW ? ROW.getBoundingClientRect().bottom : 0);
  const headPeek = p => { const t = p.split(':')[0]; if (TITLES[t]) $('#title').innerHTML = TITLES[t] + (S.isDemo ? '<span class="demo-badge">예시</span>' : ''); };
  hSwipe(document, {
    start: (e, X) => { if (!on() || X < 28 || X > vw() - 28 || onCal(e.target) || e.target.closest('select,input,textarea,#ed,.npop,.rtx-inl svg.ch,.rtx-inl .plan') || hScroll(e.target)) return false;   // 차트(canvas) 위에서도 옆 화면으로 (차트는 눌러 보기만 해요)
      rowW = IS_ANDROID ? null : e.target.closest('.swrap'); onRow = !!rowW;   // 12/4: 밀어서 삭제 줄 위에서는 삭제 쪽(왼쪽으로 밀기)만 줄이 쓰고, 오른쪽으로 밀면 이전 화면으로
      V = pane(); G = null; E = null; pill = null; inT = ''; top = V.getBoundingClientRect().top + scrollY; scrollY0 = scrollY; if (STEP) tx(STEP, 0); return true; },   // (옆 화면은 진짜 화면과 같은 자리)
    lock: dx => !(onRow && (dx < 0 || rowW.classList.contains('sw'))),   // 12/4: 예전엔 어딘가 열린 줄이 하나라도 있으면 모든 밀기가 막혀 먹통처럼 보였어요
    move: dx => { if (RMOT.matches) return;
      const n = dx < 0 ? 1 : -1, t = tabNext(n), same = !!t && t.split(':')[0] === S.tab && t.includes(':') && scrollY < 4;   // 12/7: 스크롤해 둔 상태면 탭 막대도 같이 넘기고 새 화면은 맨 위부터(넘어간 뒤 위로 튀지 않게)
      if (inT !== (t || '')){ if (E) E.forEach(e => tx(e, 0)); tx(V, 0); pill?.drop(); pill = null; E = null; inT = t || '';   // 방향이 바뀌면 다시 정해요
        if (same){ E = [...V.children].filter(el => !el.matches(PIN)); pill = segPill(V, n); } }
      if (!t){ if (G){ pageGhostClear(); G = null; } tx(V, dx * .15); return; }   // 갈 화면이 없으면 고무줄처럼 조금만
      const xm = !same && t.split(':')[0] !== S.tab;   // 다른 메뉴
      G = pageGhostBuild(t, same ? top : xm ? crossTop() : scrollY + top); G.classList.toggle('pin', same); G.classList.toggle('cross', xm); G.classList.toggle('flat', !same && !xm); moveAll(dx); tx(G, n * vw() + dx);   // 옆 화면이 손가락을 따라 이어서 들어와요
      if (STEP) tx(STEP, G.classList.contains('cross') ? dx : 0);
      pill?.set(Math.min(1, Math.abs(dx) / vw())); },
    end: (dx, v) => { const n = dx < 0 ? 1 : -1, t = tabNext(n), W = vw();
      if (t && (Math.abs(dx) > W * .25 || (v > .45 && Math.abs(dx) > 40))){
        haptic?.('light');
        if (RMOT.matches || !G){ reset(); pageGhostClear(); return goPage(t); }
        const cross = G.classList.contains('cross');
        slideOn(); moveAll(-n * W, EASE); tx(G, 0, EASE); if (STEP && cross) tx(STEP, -n * W, EASE); pill?.set(1, 'transform 280ms cubic-bezier(.25,.85,.3,1), width 280ms'); try { if (cross) headPeek(t); } catch (e){}
        // 12/7: 옆 화면이 끝까지 와서 멈춘 뒤(transitionend)에 진짜 화면으로 — 바쁜 폰에서 시간만 재면 1px 덜 온 채 바뀌기도 했어요
        const g = G, top0 = !g.classList.contains('pin'); let done = false;
        const t1 = performance.now();
        const fin = () => { if (done) return;
          const x = new DOMMatrix(getComputedStyle(g).transform).m41; if (Math.abs(x) > .5 && performance.now() - t1 < 1500) return requestAnimationFrame(fin);   // 아직 덜 왔으면 다 올 때까지
          done = true; g.removeEventListener('transitionend', onEnd); try { pill?.done(); reset(); if (STEP) tx(STEP, 0); pageAdopt(t, g, top0); } catch (e){ console.error(e); pageGhostPurge(); render(); } finally { pageGhostClear(); slideOff(); } };
        const onEnd = e => { if (e.target === g && e.propertyName === 'transform') fin(); };
        g.addEventListener('transitionend', onEnd); setTimeout(fin, 650);   // 끝 신호가 안 오면(같은 자리였거나 아주 바쁠 때) 0.65초 뒤에   // 12/6: 미리 그린 화면을 그대로 진짜 화면으로(다시 그리지 않아요)   // 다 넘어간 뒤 진짜 화면으로 바꿔요(같은 자리라 티가 안 나요). 오류가 나도 밀기가 막히지 않게
      } else { moveAll(0, EASE); if (G) tx(G, n * W, EASE); pill?.set(0, 'transform 280ms ease, width 280ms'); if (STEP) tx(STEP, 0, EASE); setTimeout(() => { reset(); pageGhostClear(); }, 300); } }});
})();

/* ───────── 테마 ───────── */
const mq = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){
  const t = S.theme==='system' ? (mq.matches?'dark':'light') : S.theme;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t==='dark' ? '#0E1013' : '#F1F1EE';
  document.documentElement.style.backgroundColor = t==='dark' ? '#15171B' : '#F9F9F6'; document.documentElement.style.colorScheme = t;
  nativeBars(t);
}
// 앱: 상단 시계·배터리 글자색 + (안드로이드) 바 뒤 바탕을 앱 테마색으로.
// 12/9: 웹뷰가 바 뒤까지 못 그리는 갤럭시에서, 휴대폰은 다크 모드·앱은 라이트면 바 뒤가 검정으로 남아 검은 글자가 안 보였어요
function nativeBars(t){
  if (!NATIVE) return;
  const st = nativePlugin('SystemBars')?.setStyle({style: t==='dark' ? 'DARK' : 'LIGHT'});
  if (window.Capacitor?.getPlatform?.() !== 'android') return st?.catch(() => {});
  const c = t==='dark' ? '#0E1013' : '#F1F1EE';   // --bg(머리·탭 메뉴 바탕과 같은 색)
  Promise.resolve(st).catch(() => {}).then(() => nativePlugin('AppSettings')?.barColor({top: c, bottom: c})).catch(() => {});
}
// 휴대폰 다크 모드를 바꾸면 SystemBars가 바 바탕을 휴대폰 테마색으로 되돌려서, 앱 테마를 고정해 둔 경우에도 다시 맞춰요
mq.addEventListener?.('change', () => { if (S.theme==='system'){ applyTheme(); render(); } else nativeBars(document.documentElement.dataset.theme); });

/* ───────── 설정 시트 ───────── */
function seg(id, val, cb){ const el = $(id); el.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v===val); b.onclick = () => cb(b.dataset.v); }); }
function goalFields(){   // 설정 › 목표: 목록 → 항목별 화면 (바꾸면 바로 저장)
  const g = S.goal, pts = S.model ? assetPoints() : [], first = pts[0], cur = pts.at(-1);
  const f = (v, d = 2) => +(+v).toFixed(d), setv = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
  const div = g.divRate ?? 0.04;
  $('#svGoal').textContent = `${f(g.target / 1e8)}억 · 연 ${f(g.planRate * 100)}%`;
  if ($('#svShare') && !$('#svShare').textContent && S.isGoogle) $('#svShare').textContent = LS.get('svShareTxt', '') || '';
  $('#gvTarget').textContent = `${f(g.target / 1e8)}억`; $('#gvRate').textContent = `${f(g.planRate * 100)}%`;
  $('#gvSave').textContent = money(g.planSave); $('#gvYear').textContent = `${g.planYear}년`;
  $('#gvBase').textContent = g.planBase == null ? '자동' : money(g.planBase); $('#gvDiv').textContent = `${f(div * 100)}%`;
  setv('#gTarget', f(g.target / 1e8)); setv('#gRate', f(g.planRate * 100)); setv('#gSave', f(g.planSave / 1e4, 0)); setv('#gDiv', f(div * 100));
  setv('#gBase', g.planBase == null ? (first ? Math.round(first.net / 1e4) : '') : f(g.planBase / 1e4, 0));
  const inp = pts.length >= 2 ? analysisInputs(pts) : null;
  // 목표 값 아래 '참고' 줄 카드
  const refRows = L => L.length ? `<div class="fgrp" style="margin:18px 4px 6px"><span>참고</span></div><div class="slist pl">${L.map(([k, v]) => `<div class="srow srow-info"><span>${k}</span><em style="color:var(--ink);font-weight:650">${v}</em></div>`).join('')}</div>` : '';
  $('#gnTarget').innerHTML = cur ? refRows([['지금 순자산', esc(money(cur.net))], ['진행', pctPlain(Math.min(1, Math.max(0, cur.net / g.target)), 0)]]) : '';
  $('#gnRate').innerHTML = inp?.rateMonths ? refRows([[`내 실제 수익률 <small>${inp.prin ? '저축 제외' : '가계부 저축 제외'} · ${inp.rateMonths}개월</small>`, pct(inp.rate, 1).replace('+', '')]]) : '';
  $('#gnSave').innerHTML = '';
  $('#gnDiv').innerHTML = '';
  const ys = [...new Set([...yearsList(), new Date().getFullYear(), g.planYear])].sort((a, b) => a - b);
  $('#gYearList').innerHTML = ys.map(y => `<button class="srow${y === g.planYear ? ' on' : ''}" data-y="${y}"><span>${y}년</span><b class="chk">✓</b></button>`).join('');
  $('#gYearList').querySelectorAll('[data-y]').forEach(b => b.onclick = () => goalSet('planYear', +b.dataset.y));
  $('#gbAutoV').textContent = first ? `첫 기록 ${first.y}년 ${first.m}월 · ${money(first.net)}` : '첫 기록';
  $('#gbAuto').classList.toggle('on', g.planBase == null); $('#gbDirect').classList.toggle('on', g.planBase != null); $('#gbWrap').hidden = g.planBase == null;
}
function goalSet(k, v){ S.goal = {...S.goal, [k]: v}; LS.set('goal', S.goal); S.sim = null; goalFields(); }
(() => {
  const num = el => { const v = el.value.trim(); return v === '' || !isFinite(+v) ? null : +v; };
  const bind = (id, k, conv, ok = v => v != null, bad = '') => { $(id).oninput = e => { const v = num(e.target); if (ok(v)) goalSet(k, conv(v)); };
    $(id).onblur = e => { if (bad && e.target.value.trim() !== '' && !ok(num(e.target))) toast(bad); goalFields(); }; };   // 12/3 QA: 0을 넣으면 말없이 되돌아갔어요
  bind('#gTarget', 'target', v => v * 1e8, v => v > 0, '목표 금액을 넣어 주세요');
  // 12/3 웹 QA: 수익률 999% 같은 값도 그대로 받아 계획이 비현실적으로 나왔어요 → 범위를 넘으면 안내하고 이전 값 유지
  bind('#gRate', 'planRate', v => v / 100, v => v != null && v >= -50 && v <= 100, '수익률은 -50%부터 100% 사이로 넣어 주세요');
  bind('#gSave', 'planSave', v => v * 1e4, v => v != null && v >= 0 && v < 1e8, '매년 저축은 0원 이상으로 넣어 주세요');
  bind('#gDiv', 'divRate', v => v / 100, v => v != null && v >= 0 && v <= 30, '배당률은 0%부터 30% 사이로 넣어 주세요');
  bind('#gBase', 'planBase', v => v * 1e4);
  $('#gbAuto').onclick = () => goalSet('planBase', null);
  $('#gbDirect').onclick = () => { if (S.goal.planBase != null) return; const p = S.model ? assetPoints()[0] : null; goalSet('planBase', p ? Math.round(p.net / 1e4) * 1e4 : 0); };
})();
function syncSheet(){
  goalFields();
  seg('#segTheme', S.theme, v => { S.theme=v; LS.set('theme',v); applyTheme(); syncSheet(); render(); });
  seg('#segUnit', S.unit, v => { S.unit=v; LS.set('unit',v); syncSheet(); render(); });
  for (const k of ['ledger', 'asset']) $('#use-' + k).setAttribute('aria-checked', S.use[k]);
  $('#sGoalSec').hidden = !S.use.asset;
  $('#svUse').textContent = [S.use.ledger && '가계부', S.use.asset && '자산·목표'].filter(Boolean).join(' · ');   // '자산'을 켜면 목표 탭도 같이 보여요
  const ys = yearsList().slice().reverse().join(', '), src = S.source, g = S.goal;
  $('#svData').textContent = !S.model ? '없음' : src === 'google' ? `구글 시트 · ${ys}년` : src === 'local' ? `이 기기에 저장 · ${ys}년` : src === 'file' ? `기기 파일 · ${ys}년` : `예시 데이터 · ${ys}년`;
  $('#btnAddYear').hidden = src !== 'local'; $('#btnExport').hidden = !S.model || src === 'demo';
  $('#btnExport').querySelector('span').textContent = src === 'google' && S.gfiles.length ? '엑셀로 내보내기' : '백업 파일 만들기'; $('#btnSync').hidden = src !== 'google';
  $('#svSync').textContent = S.meta.syncedAt ? fmtTime(S.meta.syncedAt) : '';
  renderG();
  $('#svGoogle').textContent = S.guser || (S.gfiles.length ? '로그인 필요' : '연결 안 됨');
  $('#svView').textContent = `${{system: '시스템', light: '라이트', dark: '다크'}[S.theme] || '시스템'} · ${S.unit === 'full' ? '원 단위' : '억·만원'}`;
  appVersion().then(v => { $('#sVer').textContent = v + (window.ALV_DEV ? ' · 테스트 빌드' : ''); $('#sVerRow').hidden = !v || v === '-'; });
  syncNativeSheet(); syncPeriod(); if (typeof wqSync === 'function') wqSync(); if (typeof paSync === 'function') paSync();
}
// 앱 버전 = sw.js의 SHELL 이름 끝 (예: alv-shell-v40 → v40). 버전은 sw.js 한 곳에서만 올려요
const appVersion = () => window.ALV_APP_VERSION ? Promise.resolve(window.ALV_APP_VERSION) : (window.caches ? caches.keys() : Promise.resolve([])).then(ks => (ks.find(k => /^alv-shell-v\d+$/.test(k)) || '').replace('alv-shell-', '') || '-').catch(() => '-');
let sPageShown = null;
function sPage(key, back, redraw){   // 설정 두 단계: main(목록) ↔ 상세. redraw: 같은 화면을 다시 그릴 때는 스크롤을 맨 위로 올리지 않아요
  if (typeof adSoon === 'function') adSoon();   // 12/8 설정 첫 화면에서만 위 광고
  const same = redraw && sPageShown === key && S.tab === 'settings'; S.spage = key; if (key === 'noti' && NATIVE){ notiAsked = false; notiSoon(); } if (key !== 'main') hPush(); else if (!$('#ed').classList.contains('on')) hPop();
  $('#sheet').querySelectorAll('.spage').forEach(p => { const on = p.dataset.page === key; if (on && !p.classList.contains('on')) p.style.animation = ''; p.classList.toggle('on', on); p.classList.toggle('back', on && !!back); });
  if (!same) window.scrollTo(0, 0);
  if (key === 'google' && sPageShown !== 'google' && typeof gChooserClose === 'function') gChooserClose();   // 12/4: 들어올 때마다 '연결할 시트 고르기'는 닫힌 채로(전에 연 상태가 남지 않게)
  sPageShown = key;
}
function openSheet(page = 'main'){ S.spage = page; go('settings'); }
$('#sheet').addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g){ if (g.classList.contains('sback')) return goBack(); syncSheet(); sPage(g.dataset.go); if (g.dataset.go === 'contact') ctOpen(); if (g.dataset.go === 'share') shareOpen(); return; }
});
for (const k of ['ledger', 'asset']) $('#use-' + k).onclick = () => {
  const other = k === 'ledger' ? 'asset' : 'ledger';
  if (S.use[k] && !S.use[other]) return toast('하나는 켜 두어야 해요');
  S.use[k] = !S.use[k]; LS.set('use', S.use); haptic('light');
  syncSheet(); renderHead(); notiSoon();
};
/* ───────── 설정 › 문의하기 ─────────
   내용은 로그인 서버(/contact)를 거쳐 개발자 메일로만 가요. 서버에 저장하지 않아요. 시트 내용·금액은 보내지 않아요. */
const ct = {kind: '오류', info: null, busy: false};
async function ctDeviceInfo(){
  const ua = navigator.userAgent, plat = NATIVE ? window.Capacitor.getPlatform() : 'web';
  let app = '';
  try { const i = await nativePlugin('App')?.getInfo(); if (i?.version) app = i.version; } catch(e){}
  if (!app){ const v = await appVersion(); app = v && v !== '-' ? v : '웹'; }
  const ios = ua.match(/(?:iPhone|CPU) OS (\d+(?:_\d+)*)/), and = ua.match(/Android (\d+(?:\.\d+)*)(?:;\s*([^;)]+))?/);
  const device = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : and ? (and[2] && !/^wv$|Build/.test(and[2]) ? and[2].trim() : 'Android') : plat === 'web' ? '브라우저' : plat;
  const os = ios ? 'iOS ' + ios[1].replace(/_/g, '.') : and ? 'Android ' + and[1] : '';
  return {app, device, os};
}
function ctKindPaint(){ $('#ctKind').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === ct.kind)); }
async function ctOpen(){
  $('#ctForm').hidden = false; $('#ctDone').hidden = true;
  if (!$('#ctReply').value && S.guser) $('#ctReply').value = S.guser;
  ctKindPaint();
  ct.info = ct.info || await ctDeviceInfo();
  $('#ctInfo').textContent = [ct.info.app && (ct.info.app === '웹' ? '웹' : '앱 ' + ct.info.app), ct.info.device, ct.info.os].filter(Boolean).join(' · ');
}
$('#ctKind').onclick = e => { const b = e.target.closest('button'); if (!b) return; ct.kind = b.dataset.v; haptic('light'); ctKindPaint(); };
$('#ctSend').onclick = async () => {
  if (ct.busy) return;
  const text = $('#ctText').value.trim(), reply = $('#ctReply').value.trim();
  if (!text) { $('#ctText').focus(); return toast('내용을 적어 주세요'); }
  if (reply && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply)) { $('#ctReply').focus(); return toast('답장 메일 주소를 확인해 주세요'); }
  if (!navigator.onLine) return toast('인터넷에 연결된 뒤 다시 보내 주세요');
  ct.busy = true; const btn = $('#ctSend'); btn.disabled = true; btn.textContent = '보내는 중…';
  try {
    const r = await fetch(GOOGLE.authServer + '/contact', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({kind: ct.kind, text, reply, info: ct.info || await ctDeviceInfo()})});
    if (!r.ok){ const j = await r.json().catch(() => ({}));
      throw new Error(j.error === 'rate_limited' ? '잠시 후 다시 보내 주세요' : j.error === 'too_long' ? '내용이 너무 길어요 (2,000자까지)' : j.error === 'bad_email' ? '답장 메일 주소를 확인해 주세요' : '보내지 못했어요. 잠시 후 다시 시도해 주세요'); }
    haptic('success');
    $('#ctText').value = '';
    $('#ctDoneMsg').textContent = reply ? `답장은 ${reply}으로 드려요.` : '';
    $('#ctForm').hidden = true; $('#ctDone').hidden = false; window.scrollTo(0, 0);
  } catch(err){ toast(err.message === 'Failed to fetch' || err.name === 'TypeError' ? '보내지 못했어요. 인터넷 연결을 확인해 주세요' : err.message); }
  finally { ct.busy = false; btn.disabled = false; btn.textContent = '보내기'; }
};

function closeSheet(){ if (S.tab === 'settings') go('home'); }
$('#setBtn').onclick = () => openSheet();
$('#btnSync').onclick = () => syncNow(true);
$('#btnTour').onclick = () => tourStart();   // 12/15 앱 둘러보기 (tour.js)
$('#btnDemo').onclick = async () => { if (S.isLocal && !(await ask('이 기기에만 저장된 가계부·자산 데이터가 지워지고 예시 데이터로 바뀌어요.\n먼저 백업 파일 만들기를 권해요.', {title: '예시 데이터로 바꿀까요?', ok: '지우고 바꾸기', danger: true}))) return; closeSheet(); loadDemo(); };
$('#btnExport').onclick = () => exportAll();
$('#btnAddYear').onclick = () => addLocalYear();
$('#btnRestart').onclick = () => restartOb();   // 확인 창은 restartOb가 띄워요(지워지는 것에 맞춰)
$('#btnFile').onclick = () => $('#fileInput').click();
$('#fileInput').onchange = async e => { const f = e.target.files[0]; if (!f) return; closeSheet();
  try { const buf = await f.arrayBuffer(), mg = new Uint8Array(buf.slice(0, 2));
    if (mg[0] !== 0x50 || mg[1] !== 0x4B) throw new Error('xlsx');   // 12/3 웹 QA: .csv·사진·이름만 .xlsx인 파일도 "'자산관리' 시트를 찾지 못했어요"로 나와 헷갈렸어요 → 엑셀(.xlsx)이 아니면 그렇게 알려요
    await xlsxReady(); const md = parseWorkbook(buf);
    if (S.isGoogle && !(await ask('구글 시트 연결은 유지돼요.', {title: '이 파일을 이 기기에 저장해서 쓸까요?', ok: '이 파일 쓰기'}))) { e.target.value=''; return; }
    if (S.isLocal && S.years[md.year] && !(await ask('', {title: `이 기기의 ${md.year}년 데이터를 이 파일 내용으로 바꿀까요?`, ok: '바꾸기', danger: true}))) { e.target.value=''; return; }
    const ys = S.isLocal ? {...S.years} : {}; ys[md.year] = md;   // 이 기기 저장 데이터에 연도별로 합침
    finishOb(); setYears(ys, {source:'local', name:f.name}); setYear(md.year); render(); toast(`${md.year}년 파일을 불러왔어요. 이제 앱에서 입력할 수 있어요`); }
  catch(err){ toast(/시트(를|에서)/.test(err.message) ? '머니머슬 양식 엑셀이 아니라서 읽지 못했어요' : /[가-힣]/.test(err.message) ? '파일을 읽지 못했어요: ' + err.message : '엑셀 파일(.xlsx)이 아니라서 읽지 못했어요'); } e.target.value=''; };   // 라이브러리 오류(영어)는 쉬운 말로 · 12/3 폰 QA: '자산관리 시트를 찾지 못했어요'는 알기 어려워 '양식이 아니에요'로
$('#syncBtn').onclick = () => S.gfiles.length ? syncNow(true) : openSheet('google');

/* ───────── 같은 앱을 브라우저 탭 두 개로 열었을 때 ─────────
   12/3 웹 QA: 탭마다 메모리에 든 데이터로 통째로 저장해서, 다른 탭에서 넣은 거래가 덮어써져 사라졌어요.
   다른 탭이 저장하면(storage 이벤트) 그 데이터·저장 대기열을 바로 받아 와서 다음 저장이 그 위에 쌓이게 해요. */
window.addEventListener('storage', e => {
  if (e.storageArea !== localStorage || !e.key || !e.key.startsWith(LSP)) return;
  const k = e.key.slice(LSP.length);
  try {
    if (k === 'years' && e.newValue){ const y = S.year, mo = {...S.month}; S.years = JSON.parse(e.newValue); if (S.years?.[y]) { S.model = S.years[y]; S.month = mo; } perMemo?.clear?.(); render(); }
    else if (k === 'queue') S.queue = LS.get('queue', []);
    else if (k === 'meta' && e.newValue) S.meta = JSON.parse(e.newValue);
  } catch(err){ console.warn('[alv] storage sync', err); }
});

/* ───────── 데이터 반영 ───────── */
function setYears(years, meta, keepView){
  const y = S.year, keep = {...S.month};
  if (S.isDemo && meta.source !== 'demo') demoRestoreRt();   // 예시를 보다가 내 데이터로 바뀌면 은퇴 설계 입력도 원래대로
  if (meta.source === 'google' && S.queue?.length) reapplyQueue(years);   // 아직 시트에 못 쓴 입력은 유지
  S.years = years; S.meta = {...meta, syncedAt: Date.now()};   // S.years = 합친 데이터(S.yAll)로 들어가고 보기 사본을 다시 만들어요 (personal.js)
  saveYears(); LS.set('meta', S.meta);
  S.year = null; setYear(keepView && years[y] ? y : defaultYear());
  if (keepView && S.year === y) S.month = keep;
  render();
}
// 예시 데이터를 보기 전 상태: 구글 시트로 쓰던 데이터·은퇴 설계 입력을 보관해 두고, 예시를 닫을 때 그대로 돌려놔요
const demoRtKeys = [['retire', 'retire'], ['retire2', 'retire2'], ['dock', 'retire.hideDock']];
function demoBackup(){
  if (S.isDemo) return;   // 예시를 보는 중에 다시 불러오면 처음 보관한 것을 그대로 둬요
  const g = S.isGoogle && S.gfiles.length && S.years && Object.keys(S.years).length;
  LS.set('demoBak', {src: S.source, years: g ? S.years : null, meta: g ? S.meta : null, rt: Object.fromEntries(demoRtKeys.map(([k, l]) => [k, LS.get(l, null)]))});
}
function demoRestoreRt(){   // 예시에서 만든 은퇴 설계 입력은 지우고, 예시를 보기 전 입력을 돌려놔요
  const bak = LS.get('demoBak', null); if (!bak) return false;
  rtClearAll(); for (const [k, l] of demoRtKeys) if (bak.rt?.[k] != null) LS.set(l, bak.rt[k]);
  LS.del('demoBak'); return true;
}
// 12/15: 예시 데이터를 올해 이번 달까지 꽉 채워요(예시 파일은 1~3월만 있어서 4월부터 비어 보였어요).
//   빈 달은 1~3월 거래를 돌려 쓰고(날짜는 그 달 길이·오늘까지), 자산은 1~3월 흐름대로 이어 가요. 화면에만 쓰는 예시라 시트로 가지 않아요
function demoFill(md, y, upto){
  md.year = y;
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;   // 늘 같은 예시가 나오게(고정 씨앗)
  const now = new Date(), dim = m => new Date(y, m, 0).getDate();
  for (let m = 1; m <= 12; m++){
    const t = ((m - 1) % 3) + 1, last = m === upto && y === now.getFullYear() ? now.getDate() : dim(m);
    if (m > upto){ if (md.tx) md.tx[m] = []; (md.budget?.[m] || []).forEach(i => { i.filled = false; }); continue; }
    if (md.tx && !md.tx[m]?.length && m > 3) md.tx[m] = md.tx[t].filter(x => x.d <= last).map(x => ({...x, id: x.id + '-' + m, amt: x.id.startsWith('R') ? x.amt : Math.round(x.amt * (0.8 + rnd() * 0.4) / 100) * 100}));
    const tb = md.budget?.[t] || [];
    if (m > 3) (md.budget?.[m] || []).forEach(i => { const s = tb.find(z => z.kind === i.kind && z.name === i.name); if (s && !i.filled){ i.filled = s.filled; i.amt = s.amt; } });
  }
  for (const a of md.assets || []){
    const v = a.v; if (v[0] == null || v[2] == null) continue;
    const step = (v[2] - v[0]) / 2;
    for (let k = 3; k < upto; k++) if (v[k] == null) v[k] = Math.max(0, Math.round((v[k - 1] + step * (0.6 + rnd() * 0.8)) / 10000) * 10000);
    for (let k = upto; k < 12; k++) v[k] = null;
    if (a.p){ const ps = a.p[2] != null && a.p[0] != null ? (a.p[2] - a.p[0]) / 2 : 0; for (let k = 3; k < upto; k++) if (a.p[k] == null && a.p[k - 1] != null) a.p[k] = Math.round((a.p[k - 1] + ps) / 10000) * 10000; }
  }
  return md;
}
async function loadDemo(){
  try {
    const ys = {};
    await xlsxReady();
    const y = new Date().getFullYear(), m = new Date().getMonth() + 1;
    for (const [f, yy, upto] of [['demo2025.xlsx', y - 1, 12], ['demo.xlsx', y, m]]){ const r = await fetch(f); if (!r.ok) throw new Error(r.status); const md = demoFill(parseWorkbook(await r.arrayBuffer()), yy, upto); ys[yy] = md; }   // 12/15: 지난해·올해로 맞추고 이번 달까지 채워요
    demoBackup();
    setYears(ys, {source:'demo'}); toast(`예시 데이터를 불러왔어요 (${y - 1} · ${y}년)`);
  } catch(e){ toast('예시 파일을 불러오지 못했어요'); }
}
const fmtTime = t => { const d = new Date(t); return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };
function updateStatus(){
  const q = S.queue?.length ? qBatches().length : 0;   // 12/4: 한 번 저장한 묶음 단위로 세요(반복 거래 하나 = 1건)
  if (q && S.model){ const bad = S.queue.some(o => o.err);
    $('#status').innerHTML = `<button class="pend${bad ? ' bad' : ''}" data-act="pending">${flushing ? '저장 중…' : !navigator.onLine ? '오프라인 · 대기 ' + q + '건' : bad ? '저장 안 됨 ' + q + '건' : '저장 대기 ' + q + '건'}</button>`; return; }
  if (S.model && S.isDemo){ const back = LS.get('demoBak', null)?.src === 'google' && S.gfiles.length; $('#status').innerHTML = `<button class="slink" data-act="obRestart">${back ? '내 시트로 돌아가기' : '내 데이터로 시작'}</button>`; return; }   // 버튼 이름 = 확인 창 질문 (12/3 QA)
  $('#status').textContent = !S.model ? '' : S.isGoogle ? `업데이트 ${fmtTime(S.meta.syncedAt)}` : S.isLocal ? '이 기기에 저장' : `기기 파일 · ${fmtTime(S.meta.syncedAt)}`;
}
/* 알림 띠 (화면 아래 한 줄)
   12/16: 알림이 연달아 오면(예: 다음 연도 시트를 만든 직후 자산 자동 입력) 뒤 알림이 앞 알림을 0.5초 만에 덮어 읽을 수 없었어요
   → 앞 알림이 최소 TOAST_MIN 동안 보인 뒤에 다음 알림을 차례로 보여요. 같은 글은 한 번만, 기다리는 알림은 3개까지(넘으면 오래된 것부터 버림)
   · 버튼이 있는 알림(toastAct, 예: '되돌리기')은 기다리지 않고 바로 보여요. 그 알림이 떠 있는 동안 온 보통 알림은 그 뒤에 보여요(버튼이 중간에 사라지지 않게) */
const TOAST_MIN = 2000, TQ = {q: [], at: 0, act: false, nt: 0};
let toastT;
// 자동 점검(브라우저 자동화, navigator.webdriver)에서는 예전처럼 바로 바꿔요 — 점검들이 동작 직후의 알림 글을 바로 읽어요. 차례 보여 주기는 fix1216 점검이 __toastQueue로 켜서 따로 봐요
const toastQueueOn = () => !navigator.webdriver || window.__toastQueue === true;
function toastShow(msg){ const t = $('#toast'); t.textContent = msg; t.classList.remove('act'); t.classList.add('on'); TQ.at = Date.now(); TQ.act = false;
  clearTimeout(toastT); toastT = setTimeout(toastEnd, 2600); if (TQ.q.length){ clearTimeout(TQ.nt); TQ.nt = setTimeout(toastNext, TOAST_MIN); } }
function toastEnd(){ $('#toast').classList.remove('on', 'act'); TQ.act = false; TQ.at = 0; toastNext(); }
function toastNext(){ clearTimeout(TQ.nt); if (TQ.act && $('#toast').classList.contains('on')) return; const m = TQ.q.shift(); if (m != null) toastShow(m); }
function toast(msg){
  msg = String(msg ?? ''); const t = $('#toast'), on = t.classList.contains('on');
  if (on && !TQ.act && t.textContent === msg) return toastShow(msg);   // 같은 글이 이미 떠 있으면 다시 띄워 시간만 늘려요
  if (TQ.q.includes(msg)) return;
  const age = Date.now() - TQ.at;
  if (!on || (!TQ.act && age >= TOAST_MIN) || !toastQueueOn()) return toastShow(msg);
  TQ.q.push(msg); if (TQ.q.length > 3) TQ.q.shift();
  if (!TQ.act){ clearTimeout(TQ.nt); TQ.nt = setTimeout(toastNext, TOAST_MIN - age); }
}
// 12/15: 버튼이 있는 알림 띠 (예: '거래를 삭제했어요 · 되돌리기'). ms 동안만 보여요
function toastAct(msg, label, fn, ms = 5000){
  const t = $('#toast'); t.textContent = ''; const s = document.createElement('span'); s.textContent = msg;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tact'; b.textContent = label;
  b.onclick = e => { e.stopPropagation(); clearTimeout(toastT); t.classList.remove('on', 'act'); TQ.act = false; TQ.at = 0; fn(); if (!t.classList.contains('on')) toastNext(); };
  t.append(s, b); t.classList.add('on', 'act'); TQ.act = true; TQ.at = Date.now(); clearTimeout(TQ.nt); clearTimeout(toastT); toastT = setTimeout(toastEnd, ms);
}

// 12/1: 화면을 내렸을 때만 위 머리 아래 사라지는 띠를 보여요 (css 8-parts .top::after)
window.addEventListener('scroll', () => document.documentElement.classList.toggle('scrolled', window.scrollY > 4), {passive: true});
