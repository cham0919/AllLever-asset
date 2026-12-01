// 12/1 화면·흐름 고친 것 점검
//  1) 안드로이드 뒤로 버튼(확인 창 → 고르기 창 → 편집 화면 → 다른 탭이면 홈 → 홈은 두 번 눌러 닫기)
//  2) 입력칸을 누르면 탭 바·+ 버튼 숨김
//  4) 입력하다 뒤로 가면 '저장하지 않고 나갈까요?' (거래·자산 잔액), 버리면 자산 입력값도 지움
//  5) 검색 → 거래 고치기 → 뒤로 = 검색 결과 그대로
//  6) 팝업이 화면보다 크면 팝업 안에서 스크롤
//  7) 분류 관리 왼쪽 목록이 화면 아래까지, 고른 항목이 보이게
// 10) + 버튼이 있는 화면은 아래 여백을 더 둬서 마지막 내용이 + 버튼 위로
// 11) 설정 화면을 다시 그려도(동기화) 스크롤 그대로
// 12) 예산 항목 → 거래 목록 → 세부분류 관리 → 뒤로 → 거래 목록 → 뒤로 → 예산 항목
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/flow1201-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 360, height: 740}, serviceWorkers: 'block'}); const p = await ctx.newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 2, 25, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); finishOb(); setYears({[md.year]: md}, {source: 'local'}); setYear(md.year); S.month.budget = 3; S.month.asset = 3; S.bview = 'cal'; go('budget'); });
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const dlgT = () => ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-t')?.textContent || '');
  const edT = () => ev(() => $('#ed').classList.contains('on') ? ($('#edTitle')?.textContent || '?') : '');

  // ── 1) 뒤로 버튼 (앱 플러그인 흉내) ──
  await ev(() => { globalThis.__cb = {}; globalThis.__exit = 0; const fake = {addListener: (n, f) => { __cb[n] = f; return {remove(){}}; }, exitApp: () => { __exit++; }};
    backInit(fake); });
  const back = async () => { await ev(() => __cb.backButton()); await wait(350); };
  await ev(() => editTx(null)); await wait(400); await p.click('#txItemB'); await wait(300);
  await back(); const r1 = await ev(() => ({psh: !!document.querySelector('.psh-bg:not(.out)'), ed: $('#ed').classList.contains('on')}));
  await back(); const r2 = await ev(() => $('#ed').classList.contains('on'));
  await ev(() => go('asset')); await wait(300); await back(); const r3 = await ev(() => S.tab);
  await back(); const r4 = await ev(() => ({toast: $('#toast').textContent, exit: __exit})); await back(); const r5 = await ev(() => __exit);
  if (r1.psh || !r1.ed || r2 || r3 !== 'home' || !/한 번 더/.test(r4.toast) || r4.exit || r5 !== 1) P('뒤로 버튼 ' + JSON.stringify({r1, r2, r3, r4, r5}));
  else OK('뒤로 버튼: 고르기 창 닫기 → 편집 화면 닫기 → 다른 탭이면 홈 → 홈에서 "한 번 더" → 두 번째에 앱 닫기');
  await ev(() => { editTx(null); }); await wait(400); await ev(() => { ask('', {title: '테스트 창'}); }); await wait(200); await back();
  const r6 = await ev(() => ({dlg: !!document.querySelector('.dlg-bg:not(.out)'), ed: $('#ed').classList.contains('on')}));
  if (r6.dlg || !r6.ed) P('뒤로 버튼 확인 창 ' + JSON.stringify(r6)); else OK('뒤로 버튼: 확인 창이 떠 있으면 확인 창만 닫음');
  await ev(() => closeEd()); await wait(300);
  await ev(() => { go('settings'); busy('엑셀 파일을 만드는 중이에요'); }); await wait(200); await back();
  const r7 = await ev(() => ({tab: S.tab, busy: $('#busy').classList.contains('on')})); await ev(() => busy()); await wait(100);
  if (r7.tab !== 'settings' || !r7.busy) P('뒤로 버튼 로딩창 ' + JSON.stringify(r7)); else OK('뒤로 버튼: 로딩창이 떠 있으면 아무것도 안 함');

  // ── 2) 입력칸 누르면 탭 바·+ 버튼 숨김 ──
  await ev(() => { go('settings'); }); await wait(300); await ev(() => { sPage('contact'); ctOpen?.(); }); await wait(300);
  const ta = await ev(() => !!document.querySelector('#sheet .spage.on textarea'));
  await ev(() => document.querySelector('#sheet .spage.on textarea, #sheet .spage.on input:not([type=checkbox])')?.focus()); await wait(150);
  const k1 = await ev(() => ({kb: document.documentElement.classList.contains('kb'), nav: getComputedStyle(document.querySelector('nav.tabs')).display}));
  await ev(() => document.activeElement.blur()); await wait(150);
  const k2 = await ev(() => ({kb: document.documentElement.classList.contains('kb'), nav: getComputedStyle(document.querySelector('nav.tabs')).display}));
  if (!ta || !k1.kb || k1.nav !== 'none' || k2.kb || k2.nav === 'none') P('키보드 탭 바 ' + JSON.stringify({ta, k1, k2})); else OK('문의하기 입력칸을 누르면 탭 바 숨김, 나오면 다시 보임');
  await ev(() => go('budget')); await wait(300);

  // ── 4) 입력하다 뒤로 가면 물어보기 ──
  await ev(() => editTx(null)); await wait(400);
  await ev(() => edBackAction()); await wait(250); const d0 = await dlgT(); const e0 = await edT();
  await ev(() => editTx(null)); await wait(400); await p.fill('#txAmt', '12000');
  await ev(() => edBackAction()); await wait(250); const d1 = await dlgT();
  await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-c').click()); await wait(250); const e1 = await edT();
  await ev(() => edBackAction()); await wait(250); await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-o').click()); await wait(350); const e2 = await edT();
  if (d0 || e0 || !/저장하지 않고 나갈까요/.test(d1) || !e1 || e2) P('거래 저장 안 하고 나가기 ' + JSON.stringify({d0, e0, d1, e1, e2})); else OK(`거래: 그대로 뒤로면 바로 닫힘, 금액 넣고 뒤로면 "${d1}" → 취소하면 그대로, 나가기면 닫힘`);
  await ev(() => editAssetMonth(3)); await wait(400);
  await ev(() => { const i = document.querySelector('#ed .fr[data-k] input'); i.value = '123456789'; i.dispatchEvent(new Event('input', {bubbles: true})); }); await wait(150);
  await ev(() => edBackAction()); await wait(250); const a1 = await dlgT(); await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-o').click()); await wait(350);
  const a2 = await ev(() => ({ed: $('#ed').classList.contains('on'), st: editAssetMonth.state}));
  if (!/저장하지 않고 나갈까요/.test(a1) || a2.ed || a2.st) P('자산 저장 안 하고 나가기 ' + JSON.stringify({a1, a2})); else OK('자산 잔액: 바꾸고 뒤로면 물어보고, 나가면 입력값도 버림(다시 열어도 안 남음)');

  // ── 5) 검색 → 거래 고치기 → 뒤로 ──
  await ev(() => openSearch()); await wait(400); await p.fill('#sq', '장보기'); await wait(400);
  const n5 = await ev(() => document.querySelectorAll('#sres [data-sid]').length);
  await ev(() => document.querySelector('#sres [data-sid]').click()); await wait(400); const t5 = await edT();
  await ev(() => edBackAction()); await wait(400);
  const s5 = await ev(() => ({t: $('#edTitle')?.textContent, q: $('#sq')?.value, n: document.querySelectorAll('#sres [data-sid]').length}));
  if (!n5 || t5 !== '거래 고치기' || s5.t !== '거래 검색' || s5.q !== '장보기' || s5.n !== n5) P('검색 뒤로 ' + JSON.stringify({n5, t5, s5})); else OK(`검색 → 거래 고치기 → 뒤로 = 검색 '장보기' 결과 ${n5}건 그대로`);
  await ev(() => closeEd()); await wait(300);

  // ── 6) 팝업 스크롤 ──
  const d6 = await ev(() => { ask('x', {title: 'y'}); const d = document.querySelector('.dlg-bg:not(.out) .dlg'); const cs = getComputedStyle(d); const r = {oy: cs.overflowY, mh: cs.maxHeight}; document.querySelector('.dlg-bg:not(.out) .dlg-c').click(); return r; });
  if (d6.oy !== 'auto' || d6.mh === 'none') P('팝업 스크롤 ' + JSON.stringify(d6)); else OK('팝업은 화면보다 크면 안에서 스크롤(키보드에 버튼이 가리지 않게)');
  await wait(250);

  // ── 7) 분류 관리 ──
  await ev(() => { catSel = null; openCats(); }); await wait(400);
  const L7 = await ev(() => document.querySelectorAll('#ed .pk2-l [data-ci]').length);
  await ev(() => { const b = [...document.querySelectorAll('#ed .pk2-l [data-ci]')].pop(); b.click(); }); await wait(400);
  const c7 = await ev(() => { const pk = $('#ed .pk2').getBoundingClientRect(), pl = $('#ed .pk2-l'), on = pl.querySelector('.on').getBoundingClientRect(), pr = pl.getBoundingClientRect();
    return {h: Math.round(pk.height), vh: innerHeight, vis: on.top >= pr.top - 1 && on.bottom <= pr.bottom + 1}; });
  if (c7.h < c7.vh - 220 || !c7.vis) P('분류 관리 높이 ' + JSON.stringify({L7, c7})); else OK(`분류 관리 목록 높이 ${c7.h}px(화면 ${c7.vh}px), 맨 아래 항목을 골라도 보임`);
  await ev(() => closeEd()); await wait(300);

  // ── 10) + 버튼 아래 여백 ──
  await ev(() => { S.bview = 'cal'; S.sel = {y: S.year, m: 3, d: 28}; go('budget'); }); await wait(400); await ev(() => window.scrollTo(0, 1e6)); await wait(300);
  const f10 = await ev(() => { const f = document.querySelector('.fab').getBoundingClientRect(), l = document.querySelector('.ltools').getBoundingClientRect(); return {fabTop: Math.round(f.top), last: Math.round(l.bottom)}; });
  if (f10.last > f10.fabTop - 40) P('+ 버튼 여백 ' + JSON.stringify(f10)); else OK(`맨 아래까지 올리면 분류 관리 버튼(아래 ${f10.last}px)이 + 버튼(위 ${f10.fabTop}px)보다 위`);

  // ── 11) 설정 다시 그려도 스크롤 그대로 ──
  await ev(() => go('settings')); await wait(300); await ev(() => window.scrollTo(0, 400)); await wait(100);
  const s11 = await ev(() => { const a = scrollY; render(); return {a, b: scrollY}; });
  if (!s11.a || s11.a !== s11.b) P('설정 스크롤 ' + JSON.stringify(s11)); else OK(`설정을 다시 그려도 스크롤 ${s11.b}px 그대로`);

  // ── 12) 예산 항목 → 거래 목록 → 세부분류 관리 → 뒤로 → 뒤로 ──
  await ev(() => { go('budget'); const i = (S.years[S.year].budget[3] || []).findIndex(x => x.name === '생활비'); openBudItem(3, i); }); await wait(400);
  const t0 = await edT(); await p.click('#biTx'); await wait(400); const t1 = await edT();
  await p.click('#itCat'); await wait(400); const t2 = await edT();
  await ev(() => edBackAction()); await wait(400); const t3 = await edT();
  await ev(() => document.querySelector('#ed [data-tx]').click()); await wait(400); const t4 = await edT();
  await ev(() => edBackAction()); await wait(400); const t5b = await edT();
  await ev(() => edBackAction()); await wait(400); const t6 = await edT();
  if (t2 !== '분류 관리' || t3 !== t1 || t4 !== '거래 고치기' || t5b !== t1 || t6 !== t0) P('예산 항목 흐름 ' + JSON.stringify({t0, t1, t2, t3, t4, t5b, t6}));
  else OK(`뒤로 흐름: ${t0} → ${t1} → 분류 관리 →(뒤로) ${t3} → 거래 고치기 →(뒤로) ${t5b} →(뒤로) ${t6}`);

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
