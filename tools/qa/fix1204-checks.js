// 12/4 점검: 홈·목표·설정 첫 화면에서 좌우로 밀면 옆 탭 · 가계부·자산은 밀면 달 이동(그대로) · 설정 안쪽 화면·가장자리에서는 탭 이동 없음
//            반복 거래 기간(○월까지·○회)·매년
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1204-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 800}, hasTouch: true, isMobile: true});
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-04T10:00:00+09:00'));
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const ev = (f, a) => p.evaluate(f, a), cdp = await ctx.newCDPSession(p);
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026); go('home'); render(); });
  await p.waitForTimeout(400);
  const swipe = async (x0, x1, y = 420) => { const T = (type, x) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
    await T('touchStart', x0); for (let i = 1; i <= 8; i++) await T('touchMove', x0 + (x1 - x0) * i / 8); await T('touchEnd'); await p.waitForTimeout(450); };
  const st = () => ev(() => `${S.tab}:${S.tab === 'budget' ? S.month.budget : S.tab === 'asset' ? S.month.asset : S.spage}`);

  // 1) 밀어서 탭 이동
  const o = [];
  await swipe(300, 80); o.push(await st());                                   // 홈 → 가계부
  const m0 = await st(); await swipe(80, 300); o.push(await st());            // 가계부: 이전 달로(탭 그대로)
  await ev(() => go('analysis')); await swipe(80, 300); o.push(await st());   // 목표 → 자산
  await ev(() => go('analysis')); await swipe(300, 80); o.push(await st());   // 목표 → 설정
  await swipe(300, 80); o.push(await st());                                   // 설정(마지막): 그대로
  await ev(() => { sPage('google'); }); await swipe(80, 300); o.push(await st());   // 설정 안쪽: 그대로
  await ev(() => go('home')); await swipe(380, 150); o.push(await st());     // 가장자리에서 시작: 그대로
  await swipe(150, 330); o.push(await st());                                  // 홈에서 오른쪽(첫 탭): 그대로
  const want = ['budget', 'budget', 'asset', 'settings:main', 'settings:main', 'settings:google', 'home:main', 'home:main'];
  const got = o.map((s, i) => i === 1 ? (s.startsWith('budget:') && s !== m0 ? 'budget' : s) : i === 0 ? s.split(':')[0] : i === 2 ? s.split(':')[0] : s);
  if (got.join() !== want.join()) P('밀어서 탭 이동 ' + o.join(' → ') + ' (처음 가계부 ' + m0 + ')'); else OK('홈·목표·설정에서 밀면 옆 탭 · 가계부는 달 이동 그대로 · 설정 안쪽·가장자리·끝 탭은 그대로');


  // 2) 반복 거래 규칙: 11/1에 11월을 보며 추가(날짜 1일) (2026·2027 시트 둘 다 있음)
  await p.clock.setFixedTime(new Date('2026-11-01T09:00:00+09:00'));
  const boot2 = () => ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    for (const m in md.reps || {}) md.reps[m] = [];
    const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027; for (const m in y27.tx || {}) y27.tx[m] = [];
    META = {}; LS.set('ymeta', {}); finishOb(); S.gfiles = []; setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2026); go('budget'); S.month.budget = 11; render(); });
  const addRep = (code, memo, ri) => ev(async ({code, memo, ri}) => { const w = t => new Promise(r => setTimeout(r, t));
    editRep(ri ?? null, true); await w(250);
    if (ri == null){ const a = document.querySelector('#ed #rpAmt'); a.value = '50000'; a.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#ed #rpMemo').value = memo; }
    document.querySelector('#ed #rpRuleB').click(); await w(250);
    const b = [...document.querySelectorAll('[data-r]')].find(x => x.dataset.r === code); if (!b) return 'no-option ' + code; b.click(); await w(250);
    document.querySelector('#ed #edSave').click(); await w(500); return 'ok'; }, {code, memo, ri});
  const where = memo => ev(memo => { const o = {}; for (const y of [2026, 2027]) o[y] = Object.entries(S.years[y].reps || {}).filter(([m, L]) => (L || []).some(r => r.memo === memo)).map(([m]) => +m).sort((a, z) => a - z); return o; }, memo);
  await boot2(); await p.waitForTimeout(300);
  let r = await addRep('u202704', '할부'); let w = await where('할부');
  const rule = await ev(() => { const r = S.years[2026].reps[11].find(x => x.memo === '할부'); return [repRule(2026, r), repRule(2027, r)].map(rrEnc).join(); });
  if (r !== 'ok' || w[2026].join() !== '11,12' || w[2027].join() !== '1,2,3,4' || rule !== 'u202704,u202704') P('반복 기간 ' + JSON.stringify({r, w, rule}));
  else OK('반복 기간(2027년 4월까지): 2026년 11·12월 + 2027년 1~4월만, 규칙은 두 해 시트에 적힘');
  r = await addRep('y11', '보험'); w = await where('보험');
  if (r !== 'ok' || w[2026].join() !== '11' || w[2027].join() !== '11') P('매년 ' + JSON.stringify({r, w})); else OK('매년 11월: 2026년 11월·2027년 11월에만');
  const ri = await ev(() => S.years[2026].reps[11].findIndex(x => x.memo === '보험'));
  r = await addRep('m', '보험', ri); w = await where('보험');
  if (r !== 'ok' || w[2026].join() !== '11,12' || w[2027].length !== 12 || await ev(() => rrEnc(repRule(2026, S.years[2026].reps[11].find(x => x.memo === '보험'))))) P('매년→매달 ' + JSON.stringify({r, w}));
  else OK('매년 → 매달로 고치면 11월부터 매달, 규칙 지워짐');
  const tx26 = await ev(() => (S.years[2026].tx[11] || []).filter(t => t.memo === '할부').length + '/' + (S.years[2027].tx[5] || []).filter(t => t.memo === '할부').length);
  if (tx26 !== '1/0') P('반복 거래 넣기 ' + tx26); else OK('할부 거래: 2026년 11월에 들어가고 2027년 5월에는 안 들어감');
  // 3) 다음 해 시트를 새로 만들 때(nyCarry): 기간은 끝나는 달까지, 매년은 그 달에만, 매달은 열두 달
  const ny = await ev(() => { const y27 = S.years[2027]; for (const m in y27.reps) y27.reps[m] = []; META[2027] = {};
    const A = S.years[2026], add = (m, rr) => { A.reps[m] = [...(A.reps[m] || []), rr]; };
    const mk = memo => ({day: 5, kind: A.budget[12][0].kind, name: A.budget[12][0].name, sub: '', amt: 1000, pay: '', memo});
    const P1 = mk('기간'), Y1 = mk('매년'), M1 = mk('매달'); add(12, P1); add(12, M1); add(3, Y1);
    setRepRule(2026, P1, {t: 'u', y: 2027, m: 2}); setRepRule(2026, Y1, {t: 'y', m: 3});
    S.yAll = S.years; nyCarry(2027);
    const at = memo => Object.entries(S.years[2027].reps).filter(([m, L]) => (L || []).some(r => r.memo === memo)).map(([m]) => +m).join();
    return {p: at('기간'), y: at('매년'), m: at('매달'), rule: rrEnc(repRule(2027, P1)) + '/' + rrEnc(repRule(2027, Y1))}; });
  if (ny.p !== '1,2' || ny.y !== '3' || ny.m !== '1,2,3,4,5,6,7,8,9,10,11,12' || ny.rule !== 'u202702/y03') P('다음 해 시트 만들 때 ' + JSON.stringify(ny));
  else OK('다음 해 시트를 만들 때: 기간 반복은 끝나는 달까지, 매년은 그 달만, 매달은 열두 달 + 규칙도 옮김');
  // 4) 시트 속성 묶기·풀기: 규칙 왕복, 이상한 값은 버림
  const pk = await ev(() => { const M = {hb: [], ha: [], mh: {}, rr: {abcdef: 'u202704', ghijkl: 'y03', zzzzzz: 'x1', bad: 'y03'}}; const U = metaUnpack({...metaPack(M), rr3: 'qqqqqq:y13,rrrrrr:<b>'}); return JSON.stringify(U.rr); });
  if (pk !== JSON.stringify({abcdef: 'u202704', ghijkl: 'y03'})) P('규칙 속성 ' + pk); else OK('반복 규칙 시트 속성: 묶고 풀면 같고, 모양이 틀린 값은 버림');

  // 5) 기기 저장: 새 연도 추가(blankYear)도 규칙대로
  const lc = await ev(async () => { const A = S.years[2026]; delete S.yAll[2027]; scopeRefresh();
    const M = await blankYear(2027), at = memo => Object.entries(M.reps).filter(([m, L]) => L.some(r => r.memo === memo)).map(([m]) => +m).join();
    return {p: at('기간'), y: at('매년'), m: at('매달'), carry: (M.rrCarry || []).filter(([r]) => ['기간', '매년'].includes(r.memo)).length}; });
  if (lc.p !== '1,2' || lc.y !== '3' || lc.m !== '1,2,3,4,5,6,7,8,9,10,11,12' || lc.carry !== 2) P('기기 저장 새 연도 ' + JSON.stringify(lc));
  else OK('기기 저장 새 연도 추가: 기간·매년 규칙대로 들어가고 규칙도 넘어감');

  // 6) 12월 달력 카드: 날짜와 상관없이 어느 해든 12월을 보면 다음 해 만들기 (2026년 12월에 2027년 12월 → 2028년)
  await p.clock.setFixedTime(new Date('2026-12-04T09:00:00+09:00'));
  const cc = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t)); const o = {};
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027;
    setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2027); go('budget'); S.bview = 'cal'; S.month.budget = 12; render();
    o.local = document.querySelector('.nycard')?.innerText.replace(/\s+/g, ' ');
    document.querySelector('.nycard [data-act=nyMake]')?.click(); await w(600); o.made = !!S.years[2028];
    S.month.budget = 11; setYear(2027); go('budget'); S.month.budget = 11; render(); o.nov = !!document.querySelector('.nycard');
    // 구글(내 시트): 카드 조건과 만들 연도 목록
    const src0 = S.meta.source, g0 = S.gfiles; S.meta.source = 'google';
    S.gfiles = [{id: 'A2026aaaaaaaa', year: 2026, mime: MIME_SHEET}, {id: 'A2027aaaaaaaa', year: 2027, mime: MIME_SHEET}];
    o.g = nyCalCard(2027, 12).includes('2028년'); o.g26 = nyCalCard(2026, 12); nyForce = 2028; o.t = nyTargets().join(); nyForce = 0; o.t0 = nyTargets().join();
    S.meta.source = src0; S.gfiles = g0; return o; });
  if (!/2028년 가계부가 없어요/.test(cc.local || '') || !cc.made || cc.nov || !cc.g || cc.g26 || cc.t !== '2028' || cc.t0) P('12월 달력 카드 ' + JSON.stringify(cc));
  else OK('12월 달력 카드: 2026년에 2027년 12월을 보면 2028년 만들기(기기 저장은 바로 추가, 구글은 그 연도만 만들기) · 11월·이미 있는 해는 안 보임');

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  OKS.forEach(m => console.log('✓ ' + m)); PR.forEach(m => console.log('✗ ' + m));
  console.log(PR.length ? `\n${PR.length}개 문제` : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
