// 가계부·자산·홈·설정 기능 점검(1.0.57 실기기 점검 뒤 추가). 예시 엑셀을 '앱만 사용하기'(이 기기 저장)로 불러와서
// 실제 버튼을 눌러 입력·수정·삭제해 보고, 화면마다 오류·가로 넘침·글자 겹침을 본다. 구글 시트·로그인은 다루지 않는다.
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/app-features.js [--w 360]
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const W = +(process.argv.includes('--w') ? process.argv[process.argv.indexOf('--w') + 1] : 390);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: W, height: 844}, deviceScaleFactor: 1, hasTouch: true});
  const p = await ctx.newPage(); const errs = [], problems = [], ok = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errs.push('console ' + m.text().slice(0, 200)); });
  p.on('dialog', d => { problems.push('기본 확인 창(영어 버튼)이 떴어요: ' + d.message()); d.accept(); });
  const P = m => problems.push(m), OK = m => ok.push(m), wait = ms => p.waitForTimeout(ms);
  const ev = (f, a) => p.evaluate(f, a);
  // 화면 점검: 가로 넘침·글자가 칸 밖으로
  const scan = async name => { const r = await ev(W => { const vw = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > vw + 1) out.push('페이지 가로 스크롤 ' + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll('body *')) { const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || el.closest('[hidden]')) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; if (el.closest('canvas,svg')) continue; { const sh = el.closest('.sheet'); if (sh && sh.getBoundingClientRect().left >= vw - 1) continue; }   // 닫혀서 화면 밖에 있는 창
        let sc = el.parentElement, clip = false; while (sc && sc !== document.body) { const s = getComputedStyle(sc); if (/(auto|scroll|hidden)/.test(s.overflowX)) { clip = true; break; } sc = sc.parentElement; }
        if (!clip && (r.right > vw + 1 || r.left < -1)) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} «${(el.textContent || '').trim().slice(0, 20)}» ${Math.round(r.left)}~${Math.round(r.right)}`); }
      return out.slice(0, 5); }, W); r.forEach(x => P(`[${name}] ${x}`)); };
  await p.goto(URL); await wait(1000);
  // 1) 예시 엑셀을 이 기기 저장(local)으로 불러오기 → 입력할 수 있는 상태
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; }
    finishOb && finishOb(); setYears(ys, {source: 'local'}); setYear(new Date().getFullYear()); render(); }); await wait(800);
  const Y = new Date().getFullYear(), M = new Date().getMonth() + 1, D = new Date().getDate();
  if (!(await ev(() => canEdit()))) { P('예시 데이터를 앱 저장으로 불러왔는데 입력할 수 없음'); }
  // 금액 표시 규칙(10만원 아래 소수 한 자리)
  const fm = await ev(() => [shortWon(47000), shortWon(50000), shortWon(150000), shortWon(5000), shortWon(123456789)]);
  if (fm.join('|') !== '4.7만원|5만원|15만원|5,000원|1억 2,346만원') P('금액 표시: ' + fm.join(', ')); else OK('금액 표시 규칙');
  // 2) 홈
  await ev(() => go('home')); await wait(500); await scan('홈');
  // 3) 가계부: 지출 추가(실제 버튼)
  await ev(() => { go('budget'); S.bview = 'cal'; render(); }); await wait(400); await scan('가계부 달력');
  const before = await ev(({Y, M}) => (S.years[Y].tx[M] || []).length, {Y, M});
  await ev(() => editTx(null)); await wait(300);
  const focused1 = await ev(() => document.activeElement && document.activeElement.id);
  await p.fill('#txAmt', '42000'); await wait(100);
  // 생활비 → 세부분류 누르기: 금액 칸에 다시 포커스가 가지 않아야 해요(키보드가 다시 올라오는 문제)
  // 항목 줄 → 아래 고르기 창(두 칸) → 생활비 → 세부분류
  await ev(() => document.querySelector('#txItemB').click()); await wait(350);
  const item = await ev(() => { const b = [...document.querySelectorAll('.psh .pk2-l [data-k]')].find(x => /생활비/.test(x.textContent)) || document.querySelector('.psh .pk2-l [data-k]'); b.click(); return b.textContent.replace(/(고정비|변동비)$/, ''); }); await wait(250);
  await ev(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const sub = await ev(() => { const b = document.querySelector('.psh .pk2-r [data-s]'); if (b) b.click(); return b ? b.textContent : null; }); await wait(300);
  const focused2 = await ev(() => document.activeElement && document.activeElement.id);
  if (sub && focused2 === 'txAmt') P('세부분류를 누르면 금액 칸에 다시 포커스(키보드가 올라와요)');
  await scan('거래 추가');
  await p.click('#edSave'); await wait(500);
  const tx = await ev(({Y, M, D}) => (S.years[Y].tx[M] || []).find(t => t.amt === 42000 && t.d === D), {Y, M, D});
  if (!tx) P('지출 42,000원을 넣었는데 이번 달 거래에 없음'); else OK(`지출 추가(${item}${sub ? ' › ' + sub : ''}, 첫 포커스 ${focused1})`);
  const sumTxt = await ev(() => (document.querySelector('.hl3 .e, .sum3 .e, .mtot .e') || {}).textContent || '');
  // 4) 수정: 42,000 → 47,000
  if (tx) { await ev(id => editTx(id), tx.id); await wait(300); await p.fill('#txAmt', '47000'); await p.click('#edSave'); await wait(400);
    const t2 = await ev(({Y, M, id}) => (S.years[Y].tx[M] || []).find(t => t.id === id), {Y, M, id: tx.id}); if (!t2 || t2.amt !== 47000) P('거래 수정이 저장되지 않음'); else OK('거래 수정');
    // 5) 삭제: 앱 확인 창 → 지우기 (12/4: 거래 줄의 밀어서 삭제 버튼('삭제')과 헷갈리지 않게 확인 창 안에서만 찾아요)
    await ev(id => editTx(id), tx.id); await wait(300); await p.click('#txDel'); await wait(300);
    const dlg = await ev(() => { const d = document.querySelector('.dlg, .dialog, [role="dialog"]'); return d ? d.innerText.slice(0, 40) : null; });
    if (!dlg) P('삭제 확인 창이 안 보임'); else { await ev(() => { const bt = [...document.querySelectorAll('.dlg-bg button, .dlg button')].find(x => x.textContent.trim() === '삭제' && x.offsetParent); bt && bt.click(); }); await wait(400); }
    const gone = await ev(({Y, M, id}) => !(S.years[Y].tx[M] || []).some(t => t.id === id), {Y, M, id: tx.id}); if (!gone) P('거래 삭제가 안 됨'); else OK('거래 삭제(확인 창)'); }
  // 6) 반복 거래 추가: 지난 날짜면 다음 달부터
  if (M < 12 && D > 1) {
    const ok6 = await ev(async ({M, D}) => { S.month.budget = M; const btn = document.querySelector('[data-act="reps"]'); if (btn) btn.click(); else return 'no-btn'; await new Promise(r => setTimeout(r, 300)); document.querySelector('#rpAdd')?.click(); await new Promise(r => setTimeout(r, 300));   // 12/4: 가계부 아래 '반복 거래' → 목록 → 추가
      const amt = document.querySelector('#rpAmt'); if (!amt) return 'no-form'; amt.value = '500000'; amt.dispatchEvent(new Event('input', {bubbles: true}));
      const day = document.querySelector('#rpDay'); day.value = String(D - 1); day.dispatchEvent(new Event('input', {bubbles: true}));
      const memo = document.querySelector('#rpMemo'); memo.value = '점검용 반복'; document.querySelector('#edSave').click(); await new Promise(r => setTimeout(r, 400));
      const Y0 = S.years[S.year], has = m => (Y0.reps[m] || []).some(r => r.memo === '점검용 반복');
      return {thisM: has(M), nextM: has(M + 1)}; }, {M, D});
    if (typeof ok6 === 'string') P('반복 거래 추가 화면: ' + ok6); else if (ok6.thisM || !ok6.nextM) P(`지난 날짜 반복이 이번 달부터 들어감(이번 달 ${ok6.thisM}, 다음 달 ${ok6.nextM})`); else OK('지난 날짜 반복 거래는 다음 달부터');
    await ev(() => closeEd && closeEd()); await wait(200);
  }
  // 7) 예산·레포트(월간·연간)·검색·분류 화면
  for (const [name, f] of [['예산', () => { S.bview = 'bud'; render(); }], ['레포트 월간', () => { S.bview = 'rep'; S.rview = 'm'; render(); }], ['레포트 연간', () => { S.bview = 'rep'; S.rview = 'y'; render(); }]]) { await ev(f); await wait(700); await scan('가계부 ' + name); }
  // 연간 저축 그래프: 축이 0부터
  const rateAx = await ev(() => { const c = Chart.getChart && Chart.getChart('cRate'); return c ? {min: c.scales.y1.min, ymin: c.scales.y.min} : null; });
  if (rateAx && (rateAx.min < 0 || rateAx.ymin < 0)) P(`연간 저축률 축이 0 아래부터: ${JSON.stringify(rateAx)}`); else if (rateAx) OK('연간 저축 그래프 축 0부터');
  await ev(() => { S.bview = 'cal'; render(); openSearch(); }); await wait(300); await scan('검색');
  const sr = await ev(async () => { const i = document.querySelector('.ed input, #sq, input[type="search"]'); if (!i) return -1; i.value = '식비'; i.dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 400)); return document.querySelectorAll('.ed .row').length; });
  if (sr < 0) P('검색 입력칸을 못 찾음'); else OK(`검색(결과 줄 ${sr})`);
  await ev(() => closeEd()); await ev(() => openCats()); await wait(300); await scan('분류 관리'); await ev(() => closeEd());
  // 8) 자산: 잔액 입력 → 부채 탭으로 바꿔도 탭 위치가 그대로 → 저장
  await ev(() => go('asset')); await wait(500); await scan('자산');
  const opened = await ev(async () => { const b = document.querySelector('[data-act="editAsset"]'); if (!b) return false; b.click(); await new Promise(r => setTimeout(r, 400)); return !!document.querySelector('.eseg'); });
  if (!opened) P('자산 잔액 입력 화면이 안 열림');
  else { const y0 = await ev(() => document.querySelector('.eseg').getBoundingClientRect().top);
    await ev(() => [...document.querySelectorAll('.eseg button')].find(x => x.dataset.b === '부채').click()); await wait(300);
    const y1 = await ev(() => document.querySelector('.eseg').getBoundingClientRect().top); if (Math.abs(y1 - y0) > 2) P(`부채 탭으로 바꾸면 탭 막대가 ${Math.round(y1 - y0)}px 움직임`); else OK('자산 탭 막대 위치 고정');
    await scan('자산 입력(부채)');
    const saved = await ev(async () => { const i = document.querySelector('.fr[data-k] input'); if (!i) return 'no-input'; i.value = '12,345,000'; i.dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 100)); document.querySelector('#edSave').click(); await new Promise(r => setTimeout(r, 500)); return 'ok'; });
    if (saved !== 'ok') P('자산 저장: ' + saved); else OK('자산 잔액 저장'); }
  // 9) 홈 '오늘 ›' → 오늘 날짜로
  await ev(() => { S.sel = {y: new Date().getFullYear(), m: new Date().getMonth() + 1, d: 3}; go('home'); }); await wait(400);
  const hl = await ev(() => { const c = document.querySelector('[data-act="homeLedger"]'); if (!c) return null; c.click(); return S.sel; });
  if (!hl) P('홈 가계부 카드 없음'); else if (hl.d !== D) P(`홈 '오늘 ›'을 눌렀는데 ${hl.d}일이 선택됨`); else OK("홈 '오늘 ›' → 오늘");
  // 10) 설정: 테마·금액 단위·사용할 기능·목표
  for (const [k, v] of [['theme', 'light'], ['theme', 'dark']]) { await ev(({k, v}) => { const b = document.querySelector(`[data-${k}="${v}"]`); if (b) b.click(); else if (typeof setTheme === 'function') setTheme(v); }, {k, v}); }
  await ev(() => { S.unit = 'full'; LS.set('unit', 'full'); go('analysis'); }); await wait(500);
  const gtop = await ev(() => (document.querySelector('.gtop span.num') || {}).textContent || ''); if (/\/ ?\d+억\s*$/.test(gtop)) P('원 단위인데 목표가 억으로: ' + gtop); else OK('목표 원 단위: ' + gtop.trim());
  await scan('목표(원 단위)'); await ev(() => { S.unit = 'short'; LS.set('unit', 'short'); });
  await ev(() => go('settings')); await wait(400); await scan('설정');
  // 설정 하위 화면들
  for (const pg of ['view', 'use', 'lock', 'noti', 'goal', 'gTarget', 'gRate', 'gSave', 'gDiv']) {
    await ev(pg => { if (typeof sPage === 'function') sPage(pg); }, pg); await wait(350); await scan('설정 › ' + pg); }
  await ev(() => sPage('main')); await wait(200);
  // 분류 관리: 세부분류 추가 → 지우기(앱 입력 창)
  await ev(() => { go('budget'); S.bview = 'cal'; render(); }); await wait(300);
  const catOk = await ev(async () => { const Y0 = S.years[S.year], m = S.month.budget, items = Y0.budget[m] || [], it = items.find(i => i.kind === '변동비'); if (!it) return 'no-item';
    const before = (it.subs || []).length; openCats('변동비'); await new Promise(r => setTimeout(r, 300));
    const row = document.querySelector(`#ed [data-ci="${it.kind + '|' + it.name}"]`); if (!row) return 'no-row'; row.click(); await new Promise(r => setTimeout(r, 300));
    const add = document.querySelector('#csAdd'); if (!add) return 'no-add'; add.click(); await new Promise(r => setTimeout(r, 300));
    const i = document.querySelector('.dlg-bg #nsName'); if (!i) return 'no-dialog'; i.value = '점검'; document.querySelector('.dlg-bg .dlg-o').click(); await new Promise(r => setTimeout(r, 400));
    const mid = (findBudget(Y0, m, it.kind, it.name, 0).subs || []).length; return {before, mid}; });
  if (typeof catOk === 'string') P('분류 관리 세부분류 추가: ' + catOk); else if (catOk.mid !== catOk.before + 1) P(`세부분류 추가가 안 됨 ${JSON.stringify(catOk)}`); else OK('세부분류 추가');
  await ev(() => { try { closeEd(); } catch (e) {} }); await wait(200);
  const qn = await ev(() => (S.queue || []).length); if (qn) P(`앱 저장(이 기기)인데 저장 대기 ${qn}건`); else OK('저장 대기 없음');
  // 알림창 글자 줄바꿈: 낱말 안에서 끊기지 않게
  const tw = await ev(() => { const t = document.querySelector('.toast'); return t ? getComputedStyle(t).wordBreak : null; }); if (tw && tw !== 'keep-all') P('알림창 word-break: ' + tw); else OK('알림창 줄바꿈 keep-all');
  console.log(JSON.stringify({width: W, ok, problems, errors: errs}, null, 1));
  await b.close(); process.exit(problems.length || errs.length ? 1 : 0);
})();
