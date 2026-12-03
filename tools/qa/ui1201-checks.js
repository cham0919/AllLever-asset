// 12/1 화면 정리 점검
//  8) 시트 고르기: 이미 연결된 해·같은 해 두 번째·지난 해 시트는 체크를 빼 두고, 바꿀 때 확인 창에 시트 이름
//  9) 12월 달력 위 '다음 해 가계부가 없어요' 카드
//  문구) 항목명·세부분류명, 삭제로 통일, 한 문장 확인 창, 리포트 '입력한 집'
//  디자인) 은퇴 설계 '빼기'·시트 '해제' 회색
//  표기) 은퇴 설계 진행 숫자 없음·막대 줄지 않음, 2×2 고른 칸 파랑, 달력은 늘 만 단위
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/ui1201-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 360, height: 780}, serviceWorkers: 'block', colorScheme: 'dark'}); const p = await ctx.newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 11, 1, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const dlgText = () => ev(() => { const d = document.querySelector('.dlg-bg:not(.out) .dlg'); return d ? {t: d.querySelector('.dlg-t')?.textContent || '', m: d.querySelector('.dlg-m')?.textContent || '', ok: d.querySelector('.dlg-o')?.textContent || ''} : null; });
  const closeDlg = () => ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-c')?.click());
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); globalThis.syncGoogle = async () => {}; globalThis.__flush = flushQueue; globalThis.flushQueue = async () => {};
    S.gfiles = [{id: 'f2026xxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; setYears({2026: md}, {source: 'google'}); setYear(2026); });

  // ── 8) 시트 고르기 기본 체크 ──
  const ch = await ev(() => { go('settings'); sPage('google'); gChooser([{id: 'a1aaaaaaaaaa', name: '가계부_2027', modifiedTime: '2026-12-01'}, {id: 'b1bbbbbbbbbb', name: '가계부_2025', modifiedTime: '2026-11-24'},
      {id: 'c1cccccccccc', name: '가계부_2026 (2)', modifiedTime: '2026-11-24'}, {id: 'd1dddddddddd', name: '내 가계부', modifiedTime: '2026-11-08'}, {id: 'e1eeeeeeeeee', name: '가계부_2027 복사본', modifiedTime: '2026-11-01'}]);
    return [...document.querySelectorAll('#gChooser label')].map(l => [l.querySelector('span').firstChild.textContent, l.querySelector('input').checked, l.querySelector('.gcHas')?.textContent || '']); });
  const want = {'가계부_2027': true, '가계부_2025': false, '가계부_2026 (2)': false, '내 가계부': true, '가계부_2027 복사본': false};
  if (ch.some(([n, c]) => want[n] !== c) || !ch.find(x => x[0] === '가계부_2026 (2)')[2].includes('이미 연결됨')) P('시트 기본 체크 ' + JSON.stringify(ch));
  else OK('시트 고르기: 2027·연도 없는 시트만 체크, 2026(2)는 "이미 연결됨", 2025·2027 복사본은 체크 빼 둠');
  const xss = await ev(() => { gChooser([{id: 'x1xxxxxxxxxx', name: '<img src=x onerror=alert(1)>_2026', modifiedTime: '2026-12-01'}]); return !!document.querySelector('#gChooser img'); });
  if (xss) P('시트 이름이 HTML로 들어감'); else OK('시트 이름은 글자로만 보여요');
  await ev(() => { $('#gChooser').hidden = true; });

  // ── 9) 12월 달력 위 카드 ──
  const c9 = await ev(() => { S.bview = 'cal'; go('budget'); S.month.budget = 12; render(); const c = document.querySelector('#view .nycard'), first = document.querySelector('#view > section');
    const r12 = {card: !!c, text: c?.innerText.replace(/\s+/g, ' ') || '', top: c === first, h: c?.getBoundingClientRect().height || 0};
    S.month.budget = 11; render(); const r11 = !!document.querySelector('#view .nycard');
    S.gfiles.push({id: 'f2027xxxxxxxxx', name: '가계부_2027', year: 2027, mime: MIME_SHEET}); S.month.budget = 12; render(); const has = !!document.querySelector('#view .nycard'); S.gfiles.pop(); render();
    return {...r12, r11, has}; });
  if (!c9.card || !c9.top || !/2027년 가계부가 없어요/.test(c9.text) || c9.r11 || c9.has || c9.h > 70) P('다음 해 카드 ' + JSON.stringify(c9));
  else OK(`12월 달력 맨 위 카드 "${c9.text}" (높이 ${Math.round(c9.h)}px) · 11월·2027 연결 뒤엔 없음`);

  // ── 표기: 달력 금액 ──
  const ca = await ev(() => [calAmt(5000), calAmt(3600), calAmt(300), calAmt(24000), calAmt(1310000)]);
  if (ca.join() !== '0.5만,0.4만,0.03만,2.4만,131만') P('달력 금액 ' + ca.join()); else OK('달력 금액 만 단위: ' + ca.join(' · '));
  const cw = await ev(() => { S.unit = 'full'; S.month.budget = 3; render(); const t = [...document.querySelectorAll('.cal small')].map(x => x.textContent); S.unit = 'short'; render(); return t; });
  if (cw.some(t => !/만$/.test(t))) P('원 단위 설정 달력 ' + cw.filter(t => !/만$/.test(t)).slice(0, 5)); else OK(`원 단위 설정에서도 달력 칸은 만 단위 (${cw.length}칸)`);

  // ── 문구 ──
  await ev(() => { const t = S.years[2026].tx[3].find(x => !x.id.startsWith('R')); editTx(t.id, null, {y: 2026, m: 3}); }); await wait(400);
  await p.click('#txDel'); await wait(250); const d1 = await dlgText(); await closeDlg(); await wait(250); await ev(() => closeEd()); await wait(300);
  if (!d1 || d1.t !== '이 거래를 삭제할까요?' || d1.ok !== '삭제') P('거래 삭제 창 ' + JSON.stringify(d1)); else OK('거래: 이 거래를 삭제할까요? / 삭제');
  await ev(() => { catSel = {kind: '변동비', name: '생활비'}; openCats(); }); await wait(400);
  await p.click('#ciRen'); await wait(250); const lab = await ev(() => [...document.querySelectorAll('.dlg .pf-l, .dlg label, .dlg .lab')].map(x => x.textContent.trim()).join('|') || document.querySelector('.dlg').innerText);
  await closeDlg(); await wait(250);
  if (!/항목명/.test(lab) || /(^|\|)분류명/.test(lab)) P('이름 바꾸기 라벨 ' + lab); else OK('항목 이름 바꾸기: 항목명');
  await ev(() => document.querySelector('#ed [data-sj]').click()); await wait(300);
  const subPop = await ev(() => document.querySelector('.dlg')?.innerText || ''); await ev(() => document.querySelector('.dlg-bg .pf-x')?.click()); await wait(300);
  const d2 = await dlgText(); await closeDlg(); await wait(250);
  if (!/세부분류명/.test(subPop)) P('세부분류 라벨 ' + subPop.slice(0, 80)); else OK('세부분류: 세부분류명');
  if (!d2 || d2.t !== '식비를 삭제할까요?' || !/^기존 거래 \d+건은 그대로 남아요\.$/.test(d2.m) || d2.ok !== '삭제') P('세부분류 삭제 창 ' + JSON.stringify(d2)); else OK(`세부분류 삭제: "${d2.t}" + "${d2.m}"`);
  await ev(() => closeEd()); await wait(300);
  const src = await ev(async () => { const g = async f => (await fetch(f, {cache: 'no-store'})).text(); return {rep: await g('js/rtx-report.js'), ed: await g('js/editor.js'), lg: (await Promise.all(['js/ledger.js', 'js/ledger-budget.js', 'js/ledger-tx.js', 'js/ledger-cats.js', 'js/ledger-search.js'].map(g))).join('\n')}; });
  // 12/3 QA: '입력한 집'이라 했지만 값은 자산 탭 시세라 입력한 공시가격과 달랐어요 → '집(시세 …)'
  if (/자산 탭의 집|입력한 집/.test(src.rep) || !/집\(시세 /.test(src.rep)) P('리포트 집 문구'); else OK("리포트: '집(시세 …)은 꺼내 쓰지 않아요'");
  if (/지울까요|'지우기'/.test(src.lg) || /체크를 풀까요/.test(src.lg)) P('두 문장 창·지우기 남음'); else OK('자산·고정비·분류 삭제 창 한 문장, 지우기 없음');

  // ── 디자인: 해제 회색 ──
  const un = await ev(() => { go('settings'); sPage('google'); renderG(); const bt = document.querySelector('#gList .src button'), cs = getComputedStyle(bt);
    const tmp = document.createElement('span'); tmp.style.color = 'var(--sub)'; document.body.append(tmp); const sub = getComputedStyle(tmp).color; tmp.remove(); return {c: cs.color, sub, t: bt.textContent}; });
  if (un.c !== un.sub) P('해제 색 ' + JSON.stringify(un)); else OK(`'${un.t}' 회색`);

  // ── 은퇴 설계: 빼기 회색 · 2×2 파랑 · 진행 숫자 없음 · 막대 줄지 않음 ──
  await ev(() => go('home')); await wait(800);   // 앞에서 닫은 편집 화면의 뒤로 가기(popstate)가 끝난 뒤에 열어요
  await ev(() => { const x = rtxDevSample('couple'); RTX.save({done: false, st: x.st, dev: x.app}); rtxSetupOpen('houseDetail'); }); await wait(600);
  const hd = await ev(() => { const T = '.rtx:not([hidden])', bt = [...document.querySelectorAll(T + ' .hdel')].find(x => x.offsetParent); if (!bt) return {q: document.querySelector(T + ' .q')?.textContent, n: document.querySelectorAll('.rtx').length, h: document.querySelectorAll(T + ' .hdel').length}; const c = getComputedStyle(bt).color, bad = getComputedStyle(document.querySelector(T)).getPropertyValue('--bad'); return {c, bad: bad.trim()}; });
  if (!hd || /229, 72, 77|255, 107, 111|e5484d|ff6b6f/i.test(hd.c)) P('빼기 색 ' + JSON.stringify(hd)); else if (!hd.c) P('빼기 못 찾음 ' + JSON.stringify(hd)); else OK('은퇴 설계 집 빼기 회색 ' + hd.c);
  await ev(() => rtxPop()); await wait(300);
  await ev(() => rtxSetupOpen('salary')); await wait(600);
  const sg = await ev(() => { const T = '.rtx:not([hidden])', b = document.querySelector(T + ' [data-sg="ik"][data-v="wage"]'); b.click(); const on = document.querySelector(T + ' [data-sg="ik"][data-v="wage"]'), off = document.querySelector(T + ' [data-sg="ik"][data-v="biz"]');
    return {on: getComputedStyle(on).backgroundColor, off: getComputedStyle(off).backgroundColor, fg: getComputedStyle(on).color, cls: on.className}; });
  const rgb = s => (s.match(/\d+/g) || []).map(Number), lum = a => a.slice(0, 3).reduce((x, y) => x + y, 0);
  if (!/\bon\b/.test(sg.cls) || sg.fg !== 'rgb(255, 255, 255)' || Math.abs(lum(rgb(sg.on)) - lum(rgb(sg.off))) < 150) P('2×2 고른 칸 ' + JSON.stringify(sg)); else OK(`2×2 고른 칸: ${sg.on} 바탕 + 흰 글씨`);
  await ev(() => rtxPop()); await wait(300);
  await ev(() => { rtClearAll(); rtxSetupOpen(); }); await wait(600);
  const T = '.rtx:not([hidden])', bars = [], cnts = [];
  for (let k = 0; k < 7; k++) {
    const r = await ev(T => ({w: parseFloat(document.querySelector(T + ' #bar').style.width) || 0, c: document.querySelector(T + ' #cnt').textContent, q: (document.querySelector(T + ' .q')?.textContent || '').replace(/\s/g, '')}), T);
    bars.push(Math.round(r.w * 10) / 10); cnts.push(r.c);
    if (/누구와/.test(r.q)) await ev(T => document.querySelector(T + ' #c0').click(), T);
    if (/태어났/.test(r.q)) await p.fill(T + ' #by_me', '1980');
    if (/얼마를쓰고/.test(r.q)) await p.fill(T + ' #spend', '300');
    if (/어떻게계산할까요/.test(r.q)) await ev(T => document.querySelector(T + ' #md0').click(), T);
    if (/돈을버나요/.test(r.q)) { await ev(T => document.querySelector(T + ' [data-sg="ik"][data-v="wage"]').click(), T); await p.fill(T + ' #sal_me', '5000'); }
    await ev(T => document.querySelector(T + ' #next').click(), T); await wait(350);
  }
  if (cnts.some(Boolean) || bars.some((w, i) => i && w < bars[i - 1])) P('진행 표시 ' + JSON.stringify({bars, cnts})); else OK('진행 표시: 숫자 없음, 막대 ' + bars.join(' → '));
  await ev(() => { for (let i = 0; i < 6 && RTX.stack.length; i++) rtxPop(); });

  // ── 자산 삭제: 어느 달에도 잔액이 없으면 실제 삭제, 지난 잔액이 있으면 이번 달부터 목록에서만 빼요(둘 다 '삭제') ──
  await ev(() => go('home')); await wait(500);
  const pickItem = async (name) => { await ev(n => [...document.querySelectorAll('#ed .fr[data-k] .an')].find(b => b.textContent.includes(n)).click(), name); await wait(300); await ev(() => document.querySelector('.dlg-bg .pf-x').click()); await wait(300); };
  await ev(() => { S.meta.source = 'local'; commit([{t: 'addA', y: 2026, big: '유동자산', mid: '저축', small: '새적금'}]); editAssetMonth(3, '유동자산'); }); await wait(400);
  await pickItem('새적금'); const da = await dlgText(); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(400);
  const ga = await ev(() => ({gone: !S.years[2026].assets.some(a => a.small === '새적금'), row: [...document.querySelectorAll('#ed .fr[data-k] .an')].some(b => b.textContent.includes('새적금'))}));
  if (!da || da.t !== '새적금을 삭제할까요?' || da.m || da.ok !== '삭제' || !ga.gone || ga.row) P('빈 항목 삭제 ' + JSON.stringify({da, ga})); else OK('잔액이 한 번도 없는 항목: "새적금을 삭제할까요?" → 시트 줄까지 실제 삭제');
  await pickItem('포인트'); const tp = await ev(() => document.querySelector('.toast')?.textContent || ''); await wait(300);
  if (tp !== '잔액을 0원으로 바꾼 뒤 삭제해 주세요.') P('잔액 있는 항목 토스트 ' + tp); else OK('이번 달 잔액이 있으면 "잔액을 0원으로 바꾼 뒤 삭제해 주세요."');
  await ev(() => { const a = S.years[2026].assets.find(a => a.small === '포인트'); commit([{t: 'a', y: 2026, m: 3, big: a.big, mid: a.mid, small: a.small, idx: 0, v: 0, o: a.v[2]}]); editAssetMonth.state = null; editAssetMonth(3, '유동자산'); }); await wait(400);
  await pickItem('포인트'); const dp = await dlgText(); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(400);
  const gp = await ev(() => { const a = S.years[2026].assets.find(a => a.small === '포인트'); return {kept: !!a, hid: a && isHidA(2026, a), feb: a?.v[1]}; });
  if (!dp || dp.t !== '포인트를 삭제할까요?' || dp.m !== '지난달 잔액은 그대로 남아요.' || !gp.kept || !gp.hid || !gp.feb) P('지난 잔액 있는 항목 삭제 ' + JSON.stringify({dp, gp})); else OK(`지난 잔액 있는 항목: "${dp.t}" + "${dp.m}" → 이번 달부터 목록에서만 빠지고 2월 ${gp.feb.toLocaleString()}원은 그대로`);
  // 같은 이름으로 다시 만들면: 지난 잔액이 있는 그 줄이 다시 보여요(새 줄을 만들지 않아요)
  await ev(() => { S.month.asset = 4; addAssetItem(4, '유동자산'); }); await wait(300);
  await ev(() => { const el = document.querySelector('.dlg-bg'); const seg = el.querySelector('[data-v="저축"]'); seg && seg.click(); el.querySelector('#niName').value = '포인트'; el.querySelector('.dlg-o').click(); }); await wait(400);
  const ra = await ev(() => { const L = S.years[2026].assets.filter(a => a.small === '포인트'); return {n: L.length, hid: isHidA(2026, L[0]), feb: L[0].v[1]}; });
  if (ra.n !== 1 || ra.hid || !ra.feb) P('같은 이름 다시 만들기 ' + JSON.stringify(ra)); else OK('같은 이름으로 다시 만들면 예전 줄이 다시 보이고 지난 잔액도 이어져요');
  await ev(() => closeEd()); await wait(400);

  // ── 시트 저장: 지울 줄에 다른 기기가 넣은 잔액이 있으면 줄을 지우지 않고 목록에서만 빼요 ──
  const del2 = await ev(async () => {
    const run = async (cell) => {
      const keep = {gToken, readRanges, gFetch, sheetIdOf}; const calls = [];
      S.meta.source = 'google'; S.gfiles = [{id: 'f2026xxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}];
      const a0 = {big: '유동자산', mid: '저축', small: '시험' + cell}; S.years[2026].assets.push({...a0, v: Array(12).fill(null)});
      globalThis.gToken = async () => 'tok'; globalThis.sheetIdOf = async () => 7;
      globalThis.readRanges = async (id, R) => R.map(r => /자산관리'!A1:Z/.test(r) ? [['대분류', '중분류', '항목', '1월', '2월', '3월'], ['유동자산', '저축', a0.small, cell, '', ''], ['▲']] : []);
      globalThis.gFetch = async (u, o) => { calls.push(String(o?.body || u)); return {ok: true, json: async () => ({}), text: async () => ''}; };
      try { commit([{t: 'delA', y: 2026, big: a0.big, mid: a0.mid, small: a0.small, idx: 0}]); await __flush(false); await new Promise(r => setTimeout(r, 300)); }
      finally { Object.assign(globalThis, keep); }
      return {del: calls.some(c => c.includes('deleteDimension')), hid: isHidA(2026, a0)};
    };
    return {blank: await run(''), filled: await run('1,000,000')};
  });
  if (!del2.blank.del || del2.blank.hid || del2.filled.del || !del2.filled.hid) P('시트 줄 삭제 보호 ' + JSON.stringify(del2)); else OK('시트: 빈 줄은 삭제, 다른 기기가 잔액을 넣은 줄은 지우지 않고 목록에서만 빼요');

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
