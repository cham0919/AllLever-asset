/* ───────── 앱 둘러보기 (12/15) ─────────
   처음 설정을 마친 뒤 한 번, 또는 설정 › 정보 › '앱 둘러보기'로: 화면을 어둡게 하고 설명할 곳만 밝혀 말풍선으로 한 문장씩 알려 줘요.
   - 둘러보는 동안 화면 뒤는 예시 데이터(올해 이번 달까지 꽉 채운 것, demoFill)로 바꿔요. 내 데이터는 건드리지 않아요:
     · 예시는 메모리에만(S.years 보기 사본). 기기 저장(saveYears)·시트 저장(commit·flushQueue)·불러오기(syncGoogle)·반복 거래 자동 입력(applyReps)·
       자산 자동 입력(assetAuto)·기기 백업 파일(persistNow)·홈 화면 위젯(widgetPush)은 TOUR.on이면 멈춰요(각 함수 첫 줄)
     · 은퇴 설계는 예시 결과를 보여 주려고 입력값(LS retire·retire2·retire.hideDock)을 잠깐 바꾸는데, 원래 값을 LS 'tourBak'에 먼저 적어 두고
       끝나면(또는 도중에 앱이 꺼졌다 켜지면 tourRecover) 그대로 돌려놔요
   - 끝(시작하기·건너뛰기·안드로이드 뒤로): 기기에 저장된 내 데이터(LS 'years')를 다시 읽어 와요 — 둘러보는 동안 저장이 멈춰 있어서 그게 내 데이터 그대로예요
   - '사용할 기능'에서 끈 탭은 건너뛰어요. 둘러보는 동안 광고는 숨겨요(adWant). */
const TOUR = {on: false, i: 0, steps: [], bak: null, el: null, busy: false};
const TOUR_STEPS = [
  {tab: 'home', sel: 'nav.tabs [data-tab="home"]', t: '홈', d: '이번 달 남은 돈과 순자산, 목표까지 한눈에 봐요.'},
  {tab: 'home', sel: '.fab', t: '기록하기', d: '돈을 쓰거나 받으면 여기를 눌러 적어요.', round: true},
  {tab: 'budget', bv: 'cal', sel: 'nav.tabs [data-tab="budget"]', t: '가계부', d: '날짜별로 적은 기록을 달력에서 모아 봐요.'},
  {tab: 'budget', bv: 'bud', sel: '.bseg [data-bv="bud"]', t: '예산', d: '항목별 예산을 정하고 지금까지 쓴 돈과 비교해요.'},
  {tab: 'budget', bv: 'rep', sel: '.bseg [data-bv="rep"]', t: '레포트', d: '한 달·한 해 돈의 흐름을 항목별로 정리해 보여 줘요.'},
  {tab: 'asset', sel: 'nav.tabs [data-tab="asset"]', t: '자산', d: '매달 말 잔액을 적으면 순자산 흐름을 보여 줘요.'},
  {tab: 'analysis', gv: 'goal', sel: 'nav.tabs [data-tab="analysis"]', t: '목표', d: '목표 순자산까지 남은 기간을 계산해요.'},
  {tab: 'analysis', gv: 'retire', sel: '#segGview [data-v="retire"]', t: '은퇴 설계', d: '언제 은퇴할 수 있고 매달 얼마를 쓸 수 있는지 계산해요.'},
  {tab: 'settings', sel: '.srow[data-go="share"]', t: '공유', d: '배우자·가족을 초대하면 같은 가계부를 각자 휴대폰에서 함께 적고 봐요.'},
  {tab: 'settings', sel: 'nav.tabs [data-tab="settings"]', t: '설정', d: "한 달 기준과 테마를 바꾸고, '앱 둘러보기'로 이 안내를 다시 볼 수 있어요."},
];
const TOUR_RT = ['retire', 'retire2', 'retire.hideDock'];
// 도중에 앱이 꺼졌다 켜졌으면: 은퇴 설계 입력을 둘러보기 전 값으로
function tourRecover(){
  const b = LS.get('tourBak', null); if (!b) return;
  for (const k of TOUR_RT){ if (b.rt?.[k] == null) LS.del(k); else LS.set(k, b.rt[k]); }
  LS.del('tourBak');
}
tourRecover();
const tourStepsOn = () => TOUR_STEPS.filter(s => tabOn(s.tab));
async function tourStart(){
  if (TOUR.on || TOUR.busy) return;
  TOUR.busy = true;
  try {
    if ($('#ed').classList.contains('on')) closeEd();
    document.querySelectorAll('.dlg-bg, .psh-bg').forEach(e => e.remove());
    // 예시 데이터: 지난해(12달)·올해(이번 달까지)
    await xlsxReady();
    const y = new Date().getFullYear(), m = new Date().getMonth() + 1, ys = {};
    for (const [f, yy, upto] of [['demo2025.xlsx', y - 1, 12], ['demo.xlsx', y, m]]){ const r = await fetch(f); if (!r.ok) throw new Error(r.status); ys[yy] = demoFill(parseWorkbook(await r.arrayBuffer()), yy, upto); }
    const rt = Object.fromEntries(TOUR_RT.map(k => [k, LS.get(k, null)]));
    LS.set('tourBak', {rt});   // 은퇴 설계 입력부터 적어 둬요(도중에 꺼져도 돌려놓게)
    TOUR.bak = {tab: S.tab, bview: S.bview, gview: S.gview, scope: S.scope, spage: S.spage, rt};
    TOUR.on = true; document.body.classList.add('tour');
    S.scope = 'all'; S.years = ys;   // 보기 데이터만 예시로(저장은 멈춘 상태)
    try { const x = rtxDevSample('couple'); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); } catch(e){ console.warn('[alv] tour retire', e); }
    S.year = null; setYear(y);
    TOUR.steps = tourStepsOn(); TOUR.i = 0;
    if (typeof adSoon === 'function') adSoon();
    tourShow(0);
  } catch(e){ console.warn('[alv] tour', e); if (TOUR.on) tourEnd(); else toast('둘러보기를 열지 못했어요'); }
  finally { TOUR.busy = false; }
}
function tourShow(i){
  const s = TOUR.steps[i]; if (!s) return tourEnd();
  TOUR.i = i; TOUR.el?.remove(); TOUR.el = null;
  if (s.bv){ S.bview = s.bv; LS.set('bview', s.bv); }
  if (s.gv){ S.gview = s.gv; LS.set('gview', s.gv); }
  if (S.tab !== s.tab || s.bv || s.gv) go(s.tab); else render();
  if (s.tab === 'settings' && S.spage !== 'main' && typeof sPage === 'function') sPage('main');
  window.scrollTo(0, 0);
  setTimeout(() => { if (TOUR.on && TOUR.i === i) tourDraw(); }, 380);   // 넘어오는 움직임이 끝난 뒤 자리를 재요
}
// 눈에 보이는 진짜 대상(밀어 넘기기용으로 미리 그려 둔 사본은 빼요)
function tourTarget(sel){
  const c = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && !e.closest('#tour'));
  return c.find(e => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (h === e || e.contains(h)); }) || c[c.length - 1] || null;
}
function tourDraw(){
  const s = TOUR.steps[TOUR.i], n = TOUR.steps.length, last = TOUR.i === n - 1;
  TOUR.el?.remove();
  const tg = tourTarget(s.sel);
  const box = document.createElement('div'); box.id = 'tour'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '앱 둘러보기');
  box.innerHTML = `<div class="tr-pill">예시 화면</div><button type="button" class="tr-hole" aria-label="${esc(s.t)} — 다음"></button>
    <div class="tr-bub"><b>${esc(s.t)}</b><p>${esc(s.d)}</p><div class="tr-ft"><span class="tr-n">${TOUR.i + 1}/${n}</span>${last ? '' : '<button type="button" class="tr-sk">건너뛰기</button>'}<button type="button" class="tr-nx">${last ? '시작하기' : '다음'}</button></div></div>`;
  document.body.append(box); TOUR.el = box;
  const hole = box.querySelector('.tr-hole'), bub = box.querySelector('.tr-bub');
  if (tg){
    const r = tg.getBoundingClientRect(), pad = tg.classList.contains('srow') ? 0 : 6;
    Object.assign(hole.style, {left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px', borderRadius: s.round ? '50%' : '14px'});
    const bw = Math.min(320, innerWidth - 32), bl = Math.min(Math.max(16, r.left + r.width / 2 - bw / 2), innerWidth - bw - 16), below = r.top < innerHeight * 0.5;
    Object.assign(bub.style, {left: bl + 'px', width: bw + 'px'});
    if (below) bub.style.top = r.bottom + pad + 14 + 'px'; else bub.style.bottom = innerHeight - (r.top - pad) + 14 + 'px';
    bub.classList.add(below ? 'up' : 'down'); bub.style.setProperty('--ax', Math.min(Math.max(20, r.left + r.width / 2 - bl - 7), bw - 34) + 'px');
  } else { hole.style.display = 'none'; bub.classList.add('mid'); }   // 대상을 못 찾으면 가운데 말풍선만
  const next = () => tourShow(TOUR.i + 1);
  hole.onclick = next; box.querySelector('.tr-nx').onclick = next;
  box.querySelector('.tr-sk')?.addEventListener('click', tourEnd);
  box.querySelector('.tr-nx').focus({preventScroll: true});
}
function tourEnd(){
  if (!TOUR.on) return;
  TOUR.el?.remove(); TOUR.el = null;
  const b = TOUR.bak || {};
  TOUR.on = false; document.body.classList.remove('tour');
  for (const k of TOUR_RT){ if (b.rt?.[k] == null) LS.del(k); else LS.set(k, b.rt[k]); }
  RT = null; if (typeof RTX !== 'undefined') RTX.cache.clear();
  LS.del('tourBak'); LS.set('tourDone', 1);
  S.scope = b.scope || 'all';
  S.years = LS.get('years', null);   // 기기에 저장된 내 데이터 그대로(둘러보는 동안 저장이 멈춰 있었어요)
  if (b.bview){ S.bview = b.bview; LS.set('bview', b.bview); }
  if (b.gview){ S.gview = b.gview; LS.set('gview', b.gview); }
  S.year = null; setYear(defaultYear());
  go(b.tab === 'settings' ? 'settings' : 'home');
  if (typeof adSoon === 'function') adSoon();
  if (S.queue?.length && typeof flushQueue === 'function') flushQueue();
}
window.addEventListener('resize', () => { if (TOUR.on && TOUR.el) tourDraw(); });
document.addEventListener('keydown', e => { if (TOUR.on && e.key === 'Escape'){ e.preventDefault(); tourEnd(); } }, true);
// 처음 설정을 마치면 한 번: 데이터가 보이고, 다른 창(초대 화면 등)이 없을 때 시작해요. 자동 점검(webdriver)에서는 띄우지 않아요
function tourAuto(){
  if (!LS.get('tourAuto', 0) || TOUR.on || TOUR.busy || navigator.webdriver) return;
  if (!S.model || document.body.classList.contains('onboarding') || $('#ed').classList.contains('on') || document.querySelector('.dlg-bg, .psh-bg') || document.documentElement.classList.contains('rtx-on') || document.documentElement.classList.contains('locked')) return;
  LS.del('tourAuto'); setTimeout(tourStart, 500);
}
