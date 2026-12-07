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

  // 1) 밀어서 옆 화면: 홈 → 가계부(달력 → 예산 → 레포트) → 자산 → 목표 → 설정 · 가계부 달력 칸 위에서는 달 이동
  const pg = () => ev(() => `${S.tab === 'budget' ? 'budget:' + effView() : S.tab === 'analysis' ? 'analysis:' + S.gview : S.tab}${S.tab === 'budget' ? '@' + S.month.budget : S.tab === 'settings' ? ':' + S.spage : ''}`);
  const calY = () => ev(() => { const c = document.querySelector('.calcard'); if (!c) return null; const r = c.getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
  const outY = () => ev(() => { const c = document.querySelector('.bseg'); const r = c.getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
  const o = [];
  await ev(() => { S.bview = 'cal'; go('home'); }); await p.waitForTimeout(200);
  await swipe(300, 80); o.push(await pg());                                            // 홈 → 가계부 달력
  const cy = await calY(); await swipe(80, 300, cy); o.push(await pg());                // 달력 칸 위: 이전 달(화면 그대로)
  const by = await outY(); await swipe(300, 80, by); o.push(await pg());                // 달력 밖: → 예산
  await swipe(300, 80, by); o.push(await pg());                                         // 예산 → 레포트
  await swipe(300, 80, by); o.push(await pg());                                         // 레포트 → 자산
  await swipe(300, 80); o.push(await pg());                                             // 자산 → 목표(달 이동 아님)
  await ev(() => { S.gview = 'goal'; render(); });
  await swipe(300, 80); o.push(await pg());                                             // 목표 순자산 → 은퇴 설계(목표 안쪽 탭 먼저)
  await swipe(80, 300); o.push(await pg());                                             // 은퇴 설계 → 목표 순자산(뒤로)
  await swipe(300, 80); await swipe(300, 80); o.push(await pg());                       // → 은퇴 설계 → 설정
  await swipe(300, 80); o.push(await pg());                                             // 설정(마지막): 그대로
  await ev(() => { sPage('google'); }); await swipe(80, 300); o.push(await pg());       // 설정 안쪽: 그대로
  await ev(() => go('home')); await swipe(380, 150); o.push(await pg());               // 가장자리에서 시작: 그대로
  await swipe(150, 330); o.push(await pg());                                            // 홈에서 오른쪽(처음): 그대로
  const want = ['budget:cal@12', 'budget:cal@11', 'budget:bud@11', 'budget:rep@11', 'asset', 'analysis:goal', 'analysis:retire', 'analysis:goal', 'settings:main', 'settings:main', 'settings:google', 'home', 'home'];
  if (o.join() !== want.join()) P('밀어서 옆 화면 ' + o.join(' → ')); else OK('밀어서 옆 화면: 홈→가계부 달력→예산→레포트→자산→목표 순자산→은퇴 설계→설정(뒤로도) · 달력 칸 위는 달 이동 · 설정 안쪽·가장자리·끝은 그대로');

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
    // 12/4: '반복' 창 = 위 버튼(매달·매년·횟수) + 달 표 → '적용'
    const seg = v => document.querySelector(`#rsSeg [data-r="${v}"]`);
    if (code[0] === 'u'){ const Y = +code.slice(1, 5), M = +code.slice(5); if (!seg('n')) return 'no-count'; seg('n').click(); await w(150);
      const a = repStart(S.year, S.month.budget, ri == null ? 1 : (S.years[S.year].reps[S.month.budget] || [])[ri]?.day || 1), n = (Y * 12 + M) - (a.y * 12 + a.m) + 1;
      const N = document.querySelector('#rrN'); N.value = String(n); N.dispatchEvent(new Event('input')); }
    else { const b = seg(code === 'm' ? 'm' : code[0] === 'y' ? 'y' : code); if (!b) return 'no-option ' + code; b.click(); await w(150); }
    document.querySelector('#rrApply').click(); await w(250);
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

  // 7) 반복 거래 › 항목 › '+ 세부분류'를 두 번: 두 개 다 바로 저장돼요(저장 안 누르고 닫아도)
  const sb = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t));
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026); go('budget'); S.month.budget = 12; render();
    editRep(null, true); await w(250); let it0;
    for (const nm of ['테스트가', '테스트나']){
      document.querySelector('#ed #rpItemB').click(); await w(300);
      const k = document.querySelector('.pk2-l .on')?.dataset.k; it0 = k; document.querySelector('[data-sadd]').click(); await w(300);
      const inp = document.querySelector('#nsName'); inp.value = nm; inp.dispatchEvent(new Event('input', {bubbles: true}));
      [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '추가').pop().click(); await w(400); }
    closeEd(); await w(200);
    const [kind, ...n] = it0.split('|'), name = n.join('|');
    return [1, 6, 12].map(m => (findBudget(S.years[2026], m, kind, name, 0)?.subs || []).filter(x => x.startsWith('테스트')).join('+')).join(','); });
  if (sb !== '테스트가+테스트나,테스트가+테스트나,테스트가+테스트나') P('세부분류 두 개 추가 ' + sb); else OK('반복 거래에서 세부분류를 두 번 추가해도 둘 다 저장(1·6·12월 모두, 저장 버튼 안 눌러도)');

  // 8) 저장 묶음: 반복 거래처럼 여러 달을 바꿔도 시트 읽기 1번·쓰기 1번, 저장 대기는 '1건' (구글 요청은 가짜로)
  const bt = await ev(async () => {
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const {wb} = sheetToXlsx(md, 2026);
    const V = {}; for (const n of wb.SheetNames) V[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: ''});
    const calls = [], g0 = window.gFetch, t0 = window.gToken, q0 = S.queue, f0 = S.gfiles, s0 = window.toast, src0 = S.meta.source;
    window.toast = () => {}; window.gToken = async () => 'tok';
    window.gFetch = async (url, opt = {}) => { calls.push({url, body: opt.body ? JSON.parse(opt.body) : null});
      if (url.includes('values:batchGet')){ const rs = new URL(url).searchParams.getAll('ranges'); return {json: async () => ({valueRanges: rs.map(r => ({values: V[r.split('!')[0].replace(/'/g, '')] || []}))})}; }
      if (url.includes('fields=sheets.properties')) return {json: async () => ({sheets: wb.SheetNames.map((t, i) => ({properties: {title: t, sheetId: i + 1}}))})};
      return {json: async () => ({})}; };
    const out = {};
    try {
      sheetIds = {}; S.meta.source = 'google'; setYears({2026: md}, {source: 'google'}); S.meta.source = 'google'; S.gfiles = [{id: 'BATCHxxxxxxxxxxxxxxxx', year: 2026, mime: MIME_SHEET}]; S.queue = []; setYear(2026);
      const it = md.budget[12][0], rep = {day: 3, kind: it.kind, name: it.name, sub: '', amt: 7000, pay: '', memo: '묶음'};
      flushing = true; commit(Array.from({length: 12}, (_, i) => ({t: 'reps', y: 2026, m: i + 1, reps: [...(md.reps[i + 1] || []), rep]})), true);
      out.n = S.queue.length; flushing = false; navigator.__on = true; const on0 = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine'); Object.defineProperty(navigator, 'onLine', {get: () => false, configurable: true}); updateStatus(); out.status = document.getElementById('status').innerText.trim(); delete navigator.onLine;
      await flushQueue(true);
      out.get = calls.filter(c => c.url.includes('values:batchGet') && /%EC%9B%94|월/.test(c.url)).length; out.put = calls.filter(c => c.url.includes('values:batchUpdate')).length;
      out.months = new Set(calls.filter(c => c.url.includes('values:batchUpdate')).flatMap(c => c.body.data.map(d => d.range.split('!')[0]))).size; out.left = S.queue.length;
    } finally { flushing = false; window.gFetch = g0; window.gToken = t0; window.toast = s0; S.queue = q0; S.gfiles = f0; S.meta.source = src0; }
    return out; });
  if (bt.n !== 12 || !/대기 1건/.test(bt.status) || bt.get !== 1 || bt.put !== 1 || bt.months !== 12 || bt.left) P('저장 묶음 ' + JSON.stringify(bt));
  else OK('반복 거래 12달 변경: 저장 대기 1건으로 표시 · 시트 읽기 1번·쓰기 1번(12달 한꺼번에)');

  // 9) 반복 거래 관리: 가계부 아래 '반복 거래' → 올해 남은 달 전체 목록(매년 3월 반복도 12월에 보여요) → 누르면 그 반복 고치기
  const mg = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t));
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2027; for (const m in md.reps) md.reps[m] = [];
    const it = md.budget[3][0], y3 = {day: 9, kind: it.kind, name: it.name, sub: '', amt: 33000, pay: '', memo: '연회비'};
    md.reps[3] = [y3]; setYears({2027: md}, {source: 'local'}); setYear(2027); setRepRule(2027, y3, {t: 'y', m: 3}); go('budget'); S.bview = 'cal'; S.month.budget = 12; render(); await w(200);
    document.querySelector('[data-act="reps"]').click(); await w(300);
    const row = [...document.querySelectorAll('#ed [data-ri]')].find(e => e.innerText.includes('연회비')), txt = row?.innerText.replace(/\s+/g, ' ');
    row?.click(); await w(300); const t2 = document.querySelector('#ed h4')?.innerText, amt = document.querySelector('#ed #rpAmt')?.value, rule = document.querySelector('#ed #rpRuleB .fv')?.innerText;
    closeEd(); return {txt, t2, amt, rule}; });
  if (!/매년 3월 9일/.test(mg.txt || '') || !/수정/.test(mg.t2 || '') || mg.amt !== '33,000' || mg.rule !== '매년 3월') P('반복 거래 관리 ' + JSON.stringify(mg));
  else OK("반복 거래 관리: 12월에서도 '매년 3월' 반복이 목록에 보이고, 누르면 그 반복을 고쳐요");

  // 10) 거래 줄·반복 거래 목록 지우기 제스처: 아이폰(웹)은 왼쪽으로 끝까지 밀기, 갤럭시는 꾹 누르기 → 삭제
  const gest = async (android) => {
    const c2 = await b.newContext({viewport: {width: 390, height: 800}, hasTouch: true, isMobile: true, userAgent: android ? 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' : 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
    const q = await c2.newPage(); await q.clock.setFixedTime(new Date('2026-12-04T09:00:00+09:00')); const cd = await c2.newCDPSession(q), e2 = [];
    q.on('pageerror', e => e2.push(e.message)); q.on('dialog', d => d.accept());
    await q.goto('http://localhost:8811/index.html'); await q.waitForTimeout(600); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(600);
    await q.evaluate(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026);
      const it = md.budget[12].find(i => i.kind === '변동비'); md.tx[12] = [...(md.tx[12] || []), {id: 'Tgest', d: 2, kind: it.kind, name: it.name, sub: '', amt: 4321, pay: '', memo: '지울거래'}];
      go('budget'); S.bview = 'cal'; S.month.budget = 12; S.sel = {y: 2026, m: 12, d: 2}; render(); });
    await q.waitForTimeout(400);
    const box = async sel => q.evaluate(sel => { const e = document.querySelector(sel); e?.scrollIntoView({block: 'center'}); const r = e?.getBoundingClientRect(); return r ? {x: r.x, y: r.y + r.height / 2, w: r.width} : null; }, sel);
    const T = (type, x, y) => cd.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
    const o = {}; const act = async sel => { const r = await box(sel); if (!r) return 'no-row';
      if (!android){ await T('touchStart', r.x + r.w - 20, r.y); for (let i = 1; i <= 10; i++) await T('touchMove', r.x + r.w - 20 - (r.w - 10) * i / 10, r.y); await T('touchEnd'); await q.waitForTimeout(600); o.asked = (o.asked || 0) + (await q.$('.dlg-bg .dlg-o') ? 1 : 0); await q.click('.dlg-bg .dlg-o').catch(() => {}); await q.waitForTimeout(500); }   // 끝까지 밀면 '정말 삭제할까요?'
      else { await T('touchStart', r.x + 60, r.y); await q.waitForTimeout(700); await T('touchEnd'); await q.waitForTimeout(400);
        const d = await q.$('.psh [data-a=d], [data-a=d]'); if (!d) return 'no-menu'; await d.click(); await q.waitForTimeout(500); }
      return 'ok'; };
    o.asked = 0;
    o.tx = await act('.txw [data-tx="Tgest"]'); o.txLeft = await q.evaluate(() => (S.years[2026].tx[12] || []).some(t => t.id === 'Tgest'));
    await q.evaluate(() => { document.querySelector('[data-act="reps"]').click(); }); await q.waitForTimeout(400);
    const n0 = await q.evaluate(() => repsAhead(2026).length), nm = await q.evaluate(() => document.querySelector('.rpw .n')?.firstChild?.textContent);
    o.rep = await act('.rpw [data-ri]'); o.repN = [n0, await q.evaluate(() => repsAhead(2026).length)];
    o.errs = e2; await c2.close(); return o; };
  for (const android of [false, true]){ const g = await gest(android), who = android ? '갤럭시(꾹 누르기)' : '아이폰(왼쪽으로 밀기)';
    if (g.tx !== 'ok' || g.txLeft || g.rep !== 'ok' || g.repN[1] !== g.repN[0] - 1 || g.errs.length || (!android && g.asked !== 2)) P(who + ' 삭제 ' + JSON.stringify(g)); else OK(`${who}: 가계부 거래 줄·반복 거래 목록에서 삭제${android ? '' : '(끝까지 밀면 확인 창)'}`); }
  // 11) 거래 추가(+) 화면의 '반복': 매년 고르면 반복 거래로 저장 + 규칙
  const tr = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t));
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; for (const m in md.reps) md.reps[m] = []; setYears({2026: md}, {source: 'local'}); setYear(2026); go('budget'); S.month.budget = 12; render();
    editTx(null, 20); await w(400); const a = document.querySelector('#txAmt'); a.value = '12000'; a.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#txMemo').value = '매년테스트';
    document.querySelector('#txRuleB').click(); await w(300); const opts = [...document.querySelectorAll('#rsSeg [data-r]')].map(x => x.dataset.r);
    document.querySelector('#rsSeg [data-r="y"]').click(); await w(200); document.querySelector('#rrApply').click(); await w(300); const lab = document.querySelector('#txRuleB .fv')?.innerText;
    document.querySelector('#edSave').click(); await w(500);
    const r = (S.years[2026].reps[12] || []).find(x => x.memo === '매년테스트');
    return {opts: opts.slice(0, 3).join(), lab, has: !!r, rule: r ? rrEnc(repRule(2026, r)) : null, tx: (S.years[2026].tx[12] || []).filter(t => t.memo === '매년테스트').length}; });
  if (tr.opts !== 'none,m,y' || tr.lab !== '매년 12월' || !tr.has || tr.rule !== 'y12' || tr.tx !== 1) P('거래 추가 반복 ' + JSON.stringify(tr)); else OK("거래 추가(+) 화면 '반복': 안 함·매달·매년·기간 중 매년 → 반복 거래·규칙 저장, 거래는 1건");

  // 12) 반복 그만두기: 이번 달(12월)은 목록·거래 그대로, 다음 해부터 빠지고 목록에서는 사라져요
  const sp = await ev(async () => { const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027;
    const it = md.budget[12][0], r = {day: 2, kind: it.kind, name: it.name, sub: '', amt: 9000, pay: '', memo: '구독'};
    for (const Y of [md, y27]) for (let m = 1; m <= 12; m++){ Y.reps[m] = [r]; Y.tx[m] = (Y.tx[m] || []).filter(t => t.id !== repId(r)); }
    setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2026); applyReps();
    const ops = repApply(2026, 12, r, null); commit(ops, true); applyReps();
    const has = (y, m) => (S.years[y].reps[m] || []).some(x => x.memo === '구독'), tx = (y, m) => (S.years[y].tx[m] || []).some(t => t.id === repId(r) && !t.skip);
    const r2 = {...r, day: 20, memo: '구독2'}; for (const Y of [md, y27]) for (let m = 1; m <= 12; m++) Y.reps[m] = [...Y.reps[m], r2]; applyReps(); const pre = tx2 => (S.years[2026].tx[12] || []).some(t => t.id === repId(r2) && !t.skip);
    const b0 = pre(); commit(repApply(2026, 12, r2, null), true); applyReps();
    const d20 = {before: b0, dec: (S.years[2026].reps[12] || []).some(x => x.memo === '구독2'), decTx: pre(), rule: rrEnc(repRule(2026, r2))};
    return {dec: has(2026, 12), decTx: tx(2026, 12), jan: has(2027, 1), janTx: tx(2027, 1), rule: rrEnc(repRule(2026, r)), list: repsAhead(2026).some(x => x.r.memo === '구독'), d20}; });
  if (!sp.dec || !sp.decTx || sp.jan || sp.janTx || sp.rule !== 'u202612' || sp.list || !sp.d20.before || sp.d20.dec || sp.d20.decTx || sp.d20.rule !== 'u202611') P('반복 그만두기 ' + JSON.stringify(sp)); else OK('반복 그만두기: 이미 지난 이번 달(12/2) 거래는 그대로, 다음 달부터 빠짐 · 아직 안 온 이번 달(12/20) 것은 같이 지움 · 목록에서는 사라짐');

  // 13) 자산 이어 보기: 11월까지 입력, 12월·다음 해는 비어 있음, 2027년 3월만 다르게 입력
  const ac = await ev(async () => { const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027;
    for (const a of md.assets) a.v = a.v.map((v, i) => i <= 10 ? (i + 1) * 1000 : null); for (const a of y27.assets) a.v = Array(12).fill(null); y27.assets[0].v[2] = 999999;
    for (const a of y27.assets.slice(1)) a.v[2] = 11000;
    setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2026); const o = {}, net = () => Chart.getChart(document.getElementById('cNet'))?.data.datasets[1].data;
    const fr = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // 12/7: 차트는 다음 프레임에 그려요
    S.month.asset = 11; go('asset'); render(); await fr(); o.nov = net()?.slice(9).map(v => v == null ? '-' : v > 0 ? '+' : 0).join('');
    S.month.asset = 12; render(); await fr(); o.dec = net()?.slice(9).map(v => v == null ? '-' : '+').join(''); o.lab = document.querySelector('.hero .label')?.innerText;
    o.same = net()?.[11] === net()?.[10];
    setYear(2027); S.month.asset = 2; go('asset'); render(); await fr(); const d27 = net(); o.feb = d27.slice(0, 3).map(v => v == null ? '-' : '+').join(''); o.febSame = d27[0] === d27[1];
    S.month.asset = 3; render(); await fr(); const d3 = net(); o.mar = d3[2] !== d3[1];
    o.home = assetPoints().filter(x => x.y === 2026 && x.m === 12).length;   // 홈 '현재'는 실제 입력만
    return o; });
  if (ac.nov !== '++-' || ac.dec !== '+++' || !/11월 잔액 그대로/.test(ac.lab || '') || !ac.same || ac.feb !== '+++' || !ac.febSame || !ac.mar || ac.home)
    P('자산 이어 보기 ' + JSON.stringify(ac)); else OK('자산 이어 보기: 11월을 보면 12월 비어 있음 · 12월로 가면 11월 값 그대로(표시) · 2027년 1~2월도 이어지고 3월 입력값에서 바뀜 · 홈 현재는 실제 입력만');

  // 14) 편집 화면이 열린 동안 뒤 문서 고정(아이폰 흔들림) · 닫으면 스크롤 위치 그대로 · 예산 초과 경고 없음
  const lk = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t)); go('budget'); S.bview = 'cal'; render(); await w(200); window.scrollTo(0, 300); await w(100); const y0 = window.scrollY;
    editTx(null); await w(400); const on = document.documentElement.classList.contains('edlock'), top = getComputedStyle(document.body).top, fixed = getComputedStyle(document.body).position;
    closeEd(); await w(300); const back = window.scrollY; S.bview = 'bud'; render(); await w(100);
    return {y0, on, top, fixed, back, off: !document.documentElement.classList.contains('edlock'), warn: /이 속도면/.test(document.body.innerText)}; });
  if (!lk.on || lk.fixed !== 'fixed' || lk.top !== -lk.y0 + 'px' || lk.back !== lk.y0 || !lk.off || lk.warn) P('편집 화면 뒤 고정 ' + JSON.stringify(lk)); else OK(`편집 화면이 열린 동안 뒤 문서 고정(스크롤 ${lk.y0} → 닫으면 그대로) · 예산 '이 속도면' 경고 없음`);

  // 15) 반복 거래 지우기: 앱에서 지우면 줄이 없어지고, 엑셀에서 줄을 지워도 다시 안 생겨요(넣은 달 표시) · 반복을 고치면 앞으로 달은 다시 들어가요
  const rd = await ev(async () => { const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; for (const m in md.reps) md.reps[m] = []; for (const m in md.tx) md.tx[m] = (md.tx[m] || []).filter(t => !/^R/.test(t.id));
    META = {}; LS.set('ymeta', {}); setYears({2026: md}, {source: 'local'}); setYear(2026); go('budget'); S.month.budget = 12; render();
    const it = md.budget[12].find(i => i.kind === '변동비'), r = {day: 20, kind: it.kind, name: it.name, sub: '', amt: 5000, pay: '', memo: '구독료'};
    commit(repApply(2026, 12, null, r, {t: 'm'}), true); applyReps();
    const n = () => (S.yAll[2026].tx[12] || []).filter(t => t.id === repId(r)).length, o = {add: n(), bit: raGet(2026, r).toString(16)};
    txDrop(repId(r), 2026, 12); o.del = n(); o.skipRow = (S.yAll[2026].tx[12] || []).some(t => t.memo === '건너뜀'); applyReps(); o.again = n();
    // 엑셀에서 줄을 지운 것처럼: 표시를 지우고 다시 넣은 뒤, 시트에서 줄만 사라짐
    raSet(2026, r, 0); applyReps(); o.re = n(); S.yAll[2026].tx[12] = S.yAll[2026].tx[12].filter(t => t.id !== repId(r)); saveYears(); scopeRefresh(); applyReps(); o.excel = n();
    // 반복 금액을 고치면 12월 거래가 다시 들어가요
    const r2 = {...r, amt: 7000}; commit(repApply(2026, 12, r, r2, {t: 'm'}), true); applyReps(); o.edit = (S.yAll[2026].tx[12] || []).filter(t => t.id === repId(r2)).map(t => t.amt).join();
    o.pack = JSON.stringify(metaUnpack(metaPack(META[2026])).ra) === JSON.stringify(Object.fromEntries(Object.entries(META[2026].ra).filter(([, c]) => c !== '000')));
    return o; });
  if (rd.add !== 1 || rd.bit !== '800' || rd.del !== 0 || rd.skipRow || rd.again !== 0 || rd.re !== 1 || rd.excel !== 0 || rd.edit !== '7000' || !rd.pack) P('반복 거래 지우기 ' + JSON.stringify(rd));
  else OK('반복 거래 지우기: 앱에서 지우면 줄 삭제(건너뜀 줄 없음)·다시 안 생김 · 엑셀에서 줄을 지워도 안 생김 · 반복을 고치면 다시 들어감 · 시트 속성 묶기/풀기 같음');

  // 16) 자산 업데이트 알림: 매달 마지막 날(앞으로 3번), 잔액을 입력해도 울려요
  const nt = await ev(async () => { const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; for (const a of md.assets) a.v = a.v.map((v, i) => i < 11 ? v : null);
    setYears({2026: md}, {source: 'local'}); setYear(2026); const now = new Date(2026, 11, 4, 9, 0);
    const L1 = notiAssetList(now, '21:00'), a = L1.map(n => `${n.id}:${n.schedule.at.getMonth() + 1}/${n.schedule.at.getDate()} ${n.schedule.at.getHours()}`).join();
    md.assets[0].v[11] = 1000; const L2 = notiAssetList(now, '21:00');
    return {a, b: L2.map(n => n.id).join(), body: L2[0]?.body, tab: L2[0]?.extra.tab}; });
  if (nt.a !== '2000:12/31 21,2001:1/31 21,2002:2/28 21' || nt.b !== '2000,2001,2002' || !/12월 말 자산 잔액/.test(nt.body || '') || nt.tab !== 'asset') P('자산 알림 ' + JSON.stringify(nt)); else OK('자산 업데이트 알림: 12/31·1/31·2/28 21:00(누르면 자산 탭) · 잔액을 넣어도 그대로 울림');
  // 17) 예산 편집: 뒤로 버튼·닫기가 멈추지 않음(전엔 닫기↔뒤로가 서로 불러 끝없이 돌았어요) · 예산 항목 삭제는 저장 아래 빨간 버튼 + 확인 · 다크 빨강 완화
  { await ev(() => { closeEd(); go('budget'); S.bview = 'bud'; render(); }); await p.waitForTimeout(300);
    const r = {};
    await ev(() => openBudEdit()); await p.waitForTimeout(300);
    await p.click('#edBack').catch(e => r.e1 = e.message); await p.waitForTimeout(500); r.back = await ev(() => $('#ed').classList.contains('on'));
    await ev(() => openBudEdit()); await p.waitForTimeout(300);
    await ev(() => $('#edX').click()); await p.waitForTimeout(500); r.x = await ev(() => $('#ed').classList.contains('on'));
    await ev(() => openBudEdit()); await p.waitForTimeout(300);
    await ev(() => { const i = $('#ed .bin'); i.value = '12,345'; i.dispatchEvent(new Event('input')); });
    await p.click('#edBack'); await p.waitForTimeout(500); r.ask = await ev(() => document.querySelector('.dlg-bg .dlg-t, .dlg-bg')?.textContent || '');
    await p.click('.dlg-bg .dlg-o').catch(() => {}); await p.waitForTimeout(500); r.after = await ev(() => $('#ed').classList.contains('on'));
    const bi = await ev(() => { const m = S.month.budget, L = S.years[S.year].budget[m] || []; const i = L.findIndex(x => x.bud > 0); openBudItem(m, i); const b = $('#biDrop'), s = $('#edSave');
      return {i, cls: b?.className, txt: b?.textContent, after: !!(s && b && (s.compareDocumentPosition(b) & 4)), name: L[i]?.name, m}; });
    await p.click('#biDrop'); await p.waitForTimeout(400); r.ask2 = await ev(() => document.querySelector('.dlg-bg')?.textContent || '');
    await p.click('.dlg-bg .dlg-c, .dlg-bg button:not(.dlg-o)').catch(() => {}); await p.waitForTimeout(400);
    const still = await ev(([m, i]) => (S.years[S.year].budget[m] || [])[i]?.bud > 0, [bi.m, bi.i]);
    await ev(() => closeEd());
    const dk = await ev(() => { const h = document.documentElement, o = h.dataset.theme; h.dataset.theme = 'dark'; const v = getComputedStyle(h).getPropertyValue('--danger').trim(), bg = getComputedStyle(h).getPropertyValue('--danger-bg').trim(); h.dataset.theme = o || ''; if (!o) delete h.dataset.theme; return {v, bg}; });
    if (r.back || r.x || r.e1 || r.e2 || !/저장하지 않고/.test(r.ask) || r.after) P('예산 편집 뒤로 ' + JSON.stringify(r));
    else OK('예산 편집: 뒤로 버튼·닫기로 바로 닫힘, 바꾼 게 있으면 "저장하지 않고 나갈까요?" 뒤 닫힘');
    if (!/bdel/.test(bi.cls || '') || bi.txt !== '삭제' || !bi.after || !/월부터 .+ 예산을 모두 삭제할까요/.test(r.ask2) || !still) P('예산 항목 삭제 버튼 ' + JSON.stringify({bi, ask2: r.ask2, still}));
    else OK(`예산 항목(${bi.name}): 저장 아래 빨간 '삭제' 버튼 → "${r.ask2.replace(/취소|삭제$/g, '').trim()}" 확인 후 삭제(취소하면 그대로)`);
    if (dk.v.toUpperCase() !== '#F09A72' || dk.bg.toUpperCase() !== '#B44A4A') P('다크 빨강 ' + JSON.stringify(dk)); else OK('다크 모드: 삭제 글자·예산 초과는 산호 주황(' + dk.v + '), 삭제 버튼은 벽돌 빨강(' + dk.bg + ')');
  }
  // 18) 밀어서 삭제 줄 위에서 오른쪽으로 밀면 이전 화면으로(왼쪽으로 밀면 삭제 그대로)
  { await ev(() => { closeEd(); S.bview = 'bud'; go('budget'); render(); }); await p.waitForTimeout(300);
    const ry = await ev(() => { const w = document.querySelector('#view .swrap'); if (!w) return null; const r = w.getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
    if (ry == null) P('예산 줄 없음'); else { await swipe(80, 300, ry); const a = await pg(); if (a !== 'budget:cal@' + (await ev(() => S.month.budget))) P('줄 위 오른쪽 밀기 ' + a); else OK('밀어서 삭제 줄 위에서도 오른쪽으로 밀면 이전 화면(예산 → 달력)'); }
  }
  // 17-2) 예산 삭제 범위: 보고 있는 달~12월 + 이미 만든 다음 해 시트 전부 · 레포트 상세 내역에 항목 추가·연필 없음(분류 관리에서) · 예산 항목 추가는 회색 한 줄
  { const r = await ev(async () => { closeEd(); await xlsxReady(); const buf = await (await fetch('demo.xlsx')).arrayBuffer(); const a = parseWorkbook(buf), b = parseWorkbook(buf); a.year = 2026; b.year = 2027;
      setYears({2026: a, 2027: b}, {source: 'local'}); setYear(2026);
      const name = (S.years[2026].budget[3] || []).find(i => i.bud > 0 && i.kind === '변동비')?.name, k = '변동비';
      for (const y of [2026, 2027]) for (let m = 1; m <= 12; m++){ const f = findBudget(S.years[y], m, k, name, 0); if (f) f.bud = 300000; }
      budDrop(2026, 3, {kind: k, name}); await new Promise(r => setTimeout(r, 300));
      const B = (y, m) => findBudget(S.years[y], m, k, name, 0)?.bud ?? null;
      S.month.budget = 3; S.bview = 'rep'; S.rview = 'm'; go('budget'); render(); await new Promise(r => setTimeout(r, 200));
      const rep = {eadd: document.querySelectorAll('#view .eadd').length, pen: document.querySelectorAll('#view .dlist .pen').length};
      S.bview = 'bud'; render(); if (!document.querySelector('.badd')){ (S.years[2026].budget[3] || []).filter(i => i.kind === '변동비' && i.name !== name).forEach(i => i.bud = null); const z = (S.years[2026].budget[3] || []).find(i => i.kind === '변동비' && i.name !== name); if (z) z.bud = 50000; render(); } const bd = document.querySelector('.badd'), cs = bd && getComputedStyle(bd);
      return {name, feb: B(2026, 2), mar: B(2026, 3), dec: B(2026, 12), n1: B(2027, 1), n12: B(2027, 12), rep, badd: cs ? [cs.borderTopStyle, cs.borderLeftStyle, cs.textAlign] : null}; });
    if (r.feb !== 300000 || r.mar != null || r.dec != null || r.n1 != null || r.n12 != null) P('예산 삭제 범위 ' + JSON.stringify(r)); else OK(`예산 삭제(${r.name}, 3월): 2월은 그대로 · 2026년 3~12월 + 2027년 1~12월 모두 삭제`);
    if (r.rep.eadd || r.rep.pen) P('레포트 항목 관리 ' + JSON.stringify(r.rep)); else OK("레포트 상세 내역: '+ 항목 추가'·연필 없음(항목 관리는 분류 관리에서)");
    if (!r.badd || r.badd.join() !== 'solid,none,left') P('예산 항목 추가 모양 ' + JSON.stringify(r.badd)); else OK("'+ 예산 항목 추가': 목록 끝 회색 한 줄(시안 A)");
  }
  // 19) 이 달 거래 전체 보기: 날짜 카드 끝 줄 → 목록(날짜별·최근부터) · 수입만 고르기 · 줄 눌러 고치고 뒤로 오면 목록 · 밀어서 삭제 뒤에도 목록
  { await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026); S.month.budget = 3; S.sel = {y: 2026, m: 3, d: 25}; S.bview = 'cal'; go('budget'); render(); });
    await p.waitForTimeout(400);
    const o = {go: await ev(() => document.querySelector('.mtxgo')?.textContent || '')};
    await ev(() => document.querySelector('.mtxgo').click()); await p.waitForTimeout(500);
    Object.assign(o, await ev(() => { const ds = [...$('#ed').querySelectorAll('.mtxd b')].map(b => parseInt(b.textContent)); return {title: $('#edTitle').textContent, rows: $('#ed').querySelectorAll('[data-tx]').length, n: perTx(2026, 3).length, desc: ds.every((d, i) => !i || d < ds[i - 1])}; }));
    await ev(() => $('#segMtx [data-v="수입"]').click()); await p.waitForTimeout(300);
    o.inc = await ev(() => [...$('#ed').querySelectorAll('[data-tx]')].length === perTx(2026, 3).filter(t => t.kind === '수입').length);
    await ev(() => $('#segMtx [data-v="all"]').click()); await p.waitForTimeout(300);
    await ev(() => $('#ed').querySelector('[data-tx]').click()); await p.waitForTimeout(500); o.edit = await ev(() => $('#edTitle').textContent);
    await ev(() => edBackAction()); await p.waitForTimeout(500); o.back = await ev(() => $('#edTitle').textContent);
    // 밀어서 탭 이동: 요약 카드 위 왼쪽으로 → 수입 → 지출, 줄 위 오른쪽으로 → 수입, 끝(저축)에서 왼쪽으로는 그대로
    const sy = await ev(() => { const r = $('#ed .sum3').getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
    const ry = async () => ev(() => { const w = $('#ed .mtxl .swrap'); const r = w.getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
    const K = () => ev(() => mtxKind);
    o.sw = [];
    await swipe(300, 80, sy); o.sw.push(await K()); await swipe(300, 80, sy); o.sw.push(await K());
    await swipe(80, 300, await ry()); o.sw.push(await K());
    await swipe(300, 80, sy); await swipe(300, 80, sy); await swipe(300, 80, sy); o.sw.push(await K());
    o.open = await ev(() => $('#ed').classList.contains('on') && !!$('#segMtx'));
    o.on = await ev(() => $('#segMtx .on')?.dataset.v);
    await ev(() => closeEd());
    if (o.sw.join() !== '수입,지출,수입,저축' || !o.open || o.on !== '저축') P('전체 거래 밀어서 탭 ' + JSON.stringify(o.sw) + o.open + o.on);
    else OK('이 달 거래 전체: 옆으로 밀면 전체 → 수입 → 지출(줄 위 오른쪽 밀기는 이전 탭, 저축에서 더 밀면 그대로)');
    if (!/3월 거래 전체 보기/.test(o.go) || o.title !== '3월 거래' || o.rows !== o.n || !o.desc || !o.inc || o.edit !== '거래 수정' || o.back !== '3월 거래') P('이 달 거래 전체 ' + JSON.stringify(o));
    else OK(`이 달 거래 전체 보기: 날짜 카드 끝 줄 → ${o.n}건 날짜별(최근부터) · 수입만 고르기 · 고치고 뒤로 오면 목록`);
  }
  // 20) 반복 거래 그만두기·고치기: 이미 만든 다음 해뿐 아니라 그 뒤 해(2028년)까지 (12/4: 2028년엔 남아 있었어요)
  { const r = await ev(async () => { closeEd(); await xlsxReady(); const buf = await (await fetch('demo.xlsx')).arrayBuffer(); const Ys = {};
      for (const y of [2026, 2027, 2028]){ const md = parseWorkbook(buf); md.year = y; Ys[y] = md; }
      setYears(Ys, {source: 'local'}); setYear(2026);
      const r0 = (S.years[2026].reps[12] || []).find(r => r.amt != null), id = repId(r0), has = (y, m) => (S.years[y].reps?.[m] || []).some(r => repId(r) === id);
      const before = [has(2027, 6), has(2028, 6)];
      const amt2 = r0.amt + 1000, ops1 = repApply(2026, 12, r0, {...r0, amt: amt2}, {t: 'm'}); commit(ops1, true); await new Promise(r => setTimeout(r, 200));
      const amtOf = (y, m) => (S.years[y].reps?.[m] || []).find(r => repId(r) === id)?.amt;
      const changed = [amtOf(2027, 6), amtOf(2028, 6)];
      const cur = (S.years[2026].reps[12] || []).find(r => repId(r) === id);
      commit(repApply(2026, 12, cur, null), true); await new Promise(r => setTimeout(r, 200));
      return {name: r0.name, before, amt2, changed, decExp: cur.day <= new Date().getDate(), after: [has(2026, 12), has(2027, 1), has(2027, 6), has(2028, 1), has(2028, 12)]}; });
    // 12/6: 이번 달 날짜가 아직 안 왔으면 이번 달 것도 같이 빠져요
    if (r.before.join() !== 'true,true' || r.changed.join() !== [r.amt2, r.amt2].join() || r.after.join() !== r.decExp + ',false,false,false,false') P('반복 거래 뒤 해 ' + JSON.stringify(r));
    else OK(`반복 거래(${r.name}) 고치기·그만두기: 2027년과 2028년 시트에도 같이 적용(그만두면 2026년 12월만 남음)`);
  }
  // 21) 예산 정하기: 이미 만든 다음 해 시트들에도 같은 예산(예산 편집은 바꾼 항목만)
  { const r = await ev(async () => { closeEd(); await xlsxReady(); const buf = await (await fetch('demo.xlsx')).arrayBuffer(); const Ys = {};
      for (const y of [2026, 2027, 2028]){ const md = parseWorkbook(buf); md.year = y; Ys[y] = md; }
      setYears(Ys, {source: 'local'}); setYear(2026); S.month.budget = 12; S.bview = 'bud'; go('budget'); render();
      const L = S.years[2026].budget[12] || [], it = L.find(i => i.kind === '변동비'), idx = L.indexOf(it), B = (y, m) => findBudget(S.years[y], m, it.kind, it.name, 0)?.bud ?? null;
      openBudItem(12, idx); const inp = $('#biAmt'); inp.value = '777,000'; inp.dispatchEvent(new Event('input')); $('#edSave').click(); await new Promise(r => setTimeout(r, 200));
      const one = [B(2026, 11) === 777000, B(2026, 12), B(2027, 1), B(2027, 12), B(2028, 6)];
      const other = L.find(i => i.kind === '변동비' && i !== it); const O = (y, m) => findBudget(S.years[y], m, other.kind, other.name, 0)?.bud ?? null;
      for (let m = 1; m <= 12; m++){ const f = findBudget(S.years[2028], m, other.kind, other.name, 0); if (f) f.bud = 123000; }
      openBudEdit(); await new Promise(r => setTimeout(r, 200)); const x = [...$('#ed').querySelectorAll('.bin')].find(b => b.closest('.fr').textContent.includes(it.name));
      x.value = '888,000'; x.dispatchEvent(new Event('input')); $('#edSave').click(); await new Promise(r => setTimeout(r, 200));
      return {name: it.name, one, two: [B(2027, 3), B(2028, 3)], keep: O(2028, 3)}; });
    if (r.one.join() !== 'false,777000,777000,777000,777000' || r.two.join() !== '888000,888000' || r.keep !== 123000) P('예산 다음 해 ' + JSON.stringify(r));
    else OK(`예산 정하기(${r.name}, 12월): 2027·2028년 시트에도 같은 예산(11월은 그대로) · 예산 편집은 바꾼 항목만 다음 해에(안 바꾼 항목의 2028년 예산 그대로)`);
  }
  // 22) 예산 정하기 첫 화면 = 실제 예산 (예산 없는 달에 반복 거래 고정비가 미리 켜져 있어 '예산 없음'과 어긋났어요)
  { const r = await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026);
      const L = S.years[2026].budget[1] || []; L.forEach(i => i.bud = null);
      const rp = (S.years[2026].reps[1] || []).find(x => x.kind === '고정비'); S.month.budget = 1; S.bview = 'bud'; go('budget'); render();
      openBudEdit(); await new Promise(r => setTimeout(r, 200));
      const rows = $('#ed').querySelectorAll('.bin').length, tot = $('#bdTot').textContent;
      let sug = null; const w = ms => new Promise(r => setTimeout(r, ms)); if (rp && $('#bdAdd')){ $('#bdAdd').click(); await w(500); [...document.querySelectorAll('.pk2-l [data-k]')].find(x => x.dataset.k === '고정비')?.click(); await w(100); [...document.querySelectorAll('.pk2-r [data-n]')].find(x => x.dataset.n === rp.name)?.click(); await w(300); sug = $('#baAmt')?.value; }
      closeEd(); return {rows, tot, rep: rp?.name, amt: rp?.amt, sug}; });
    if (r.rows || r.tot !== '0원' || (r.rep && r.sug !== Number(r.amt).toLocaleString('ko-KR'))) P('예산 정하기 첫 화면 ' + JSON.stringify(r));
    else OK(`예산 없는 달: 예산 정하기도 빈 화면(0원)으로 시작 · '+ 예산 추가'로 ${r.rep || '고정비'}를 고르면 반복 금액 ${r.sug || ''}을 제안`);
  }
  // 23) '반복' 창(12/4 합침): 위 버튼 매달·매년·횟수 + 한 해씩 넘기는 달 표 · 횟수 → 이번 달부터 칠함 · 칸을 누르면 직접 고른 상태 · 아래로 끌어 내리면 닫힘
  { await ev(() => { closeEd(); setYear(2026); S.month.budget = new Date().getMonth() + 1; S.bview = 'cal'; go('budget'); render(); editRep(null, true); }); await p.waitForTimeout(300);
    await ev(() => { $('#rpDay').value = 28; document.querySelector('#ed #rpRuleB').click(); }); await p.waitForTimeout(300);
    const o = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t)), segs = [...document.querySelectorAll('#rsSeg [data-r]')].map(b => b.dataset.r).join(), cells = document.querySelectorAll('#rsGrid [data-k]').length, on0 = document.querySelector('#rsSeg .on')?.dataset.r;
      document.querySelector('#rsSeg [data-r="n"]').click(); await w(100); const N = $('#rrN'); N.value = '3'; N.dispatchEvent(new Event('input'));
      const nOn = [...document.querySelectorAll('#rsGrid .on')].length + 0, yTxt = $('#rsY').textContent;
      document.querySelector('#rsGrid [data-k]:not(.on)').click(); await w(100); const afterTap = document.querySelector('#rsSeg .on')?.dataset.r || 'none';
      return {segs, cells, on0, nOn, yTxt, afterTap}; });
    const g = await ev(() => { const r = $('.psh-g').getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + 3}; });
    const T = (type, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x: g.x, y}]});
    await T('touchStart', g.y); for (let i = 1; i <= 8; i++) await T('touchMove', g.y + 30 * i); await T('touchEnd'); await p.waitForTimeout(450);
    o.closed = await ev(() => !document.querySelector('.psh-bg'));
    await ev(() => closeEd());
    if (o.segs !== 'm,y,n' || o.cells !== 12 || o.on0 !== 'm' || !(o.nOn >= 1 && o.nOn <= 3) || !/번$/.test(o.yTxt) || o.afterTap !== 'none' || !o.closed) P('반복 창 ' + JSON.stringify(o));
    else OK(`'반복' 창: 매달·매년·횟수 + 달 표 12칸 · 횟수 3 → 이번 달부터 칠함("${o.yTxt}") · 칸을 누르면 직접 고른 상태 · 끌어 내리면 닫힘`);
  }
  // 24) 예산 편집의 '+ 예산 추가' = 예산 탭 '+ 예산 항목 추가'와 같은 화면 → 추가하면 편집 화면으로 돌아와 그 줄이 켜짐(저장 전엔 시트 그대로) · 취소하면 편집 화면
  { const r = await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026);
      const w = ms => new Promise(r => setTimeout(r, ms)); S.month.budget = 3; S.bview = 'bud'; go('budget'); render();
      const L = S.years[2026].budget[3]; const off = L.find(i => i.kind === '변동비' && i.bud > 0); off.bud = null; render();
      openBudEdit(); await w(200); if (!$('#bdAdd')) return {no: 1};
      $('#bdAdd').click(); await w(500); const title1 = $('#edTitle').textContent, same = !!$('#baAmt') && !!$('#baItem');
      document.querySelector('.psh-bg')?.click(); await w(300);
      $('#edX').click(); await w(300); const back = $('#edTitle').textContent;
      $('#bdAdd').click(); await w(500); document.querySelector('.psh-bg')?.click(); await w(300);
      $('#baItem').click(); await w(300); const b = [...document.querySelectorAll('.pk2-l [data-k]')].find(x => x.dataset.k === '변동비'); b?.click(); await w(100);
      [...document.querySelectorAll('.pk2-r [data-n]')].find(x => x.dataset.n === off.name)?.click(); await w(300);
      const a = $('#baAmt'); a.value = '45,000'; a.dispatchEvent(new Event('input')); $('#edSave').click(); await w(300);
      const t2 = $('#edTitle').textContent, row = [...$('#ed').querySelectorAll('.bin')].find(i => i.closest('.fr').textContent.includes(off.name))?.value, saved = findBudget(S.years[2026], 3, off.kind, off.name, 0)?.bud ?? null;
      $('#edSave').click(); await w(300); const saved2 = findBudget(S.years[2026], 3, off.kind, off.name, 0)?.bud;
      return {title1, same, back, t2, row, saved, saved2, name: off.name}; });
    if (r.no || r.title1 !== '예산 추가' || !r.same || r.back !== '3월 예산' || r.t2 !== '3월 예산' || r.row !== '45,000' || r.saved != null || r.saved2 !== 45000) P('예산 편집 추가 화면 ' + JSON.stringify(r));
    else OK(`예산 편집 '+ 예산 추가' = 예산 탭과 같은 '예산 추가' 화면 → ${r.name} 45,000원이 편집 화면에 들어가고, 저장할 때 시트에 반영 · 취소하면 편집 화면`);
  }
  // 25) 가계부·자산 같은 달 · 밀어서 자산으로 가도 차트가 그려짐(미리 그린 화면의 id 때문에 빈칸이던 문제) · 밀기가 막히지 않음
  { await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026);
      S.month = null; go('budget'); S.month.budget = 10; S.bview = 'rep'; render(); }); await p.waitForTimeout(300);
    const o = {};
    await ev(() => go('asset')); await p.waitForTimeout(300); o.a = await ev(() => S.month.asset);
    await ev(() => { S.month.asset = 6; render(); go('budget'); }); await p.waitForTimeout(300); o.b = await ev(() => S.month.budget);
    await ev(() => { S.bview = 'rep'; render(); }); await p.waitForTimeout(300);
    await swipe(300, 80); await p.waitForTimeout(400);   // 레포트 → 자산
    o.tab = await ev(() => S.tab + ':' + S.month.asset);
    o.chart = await ev(() => { const c = document.querySelector('#view canvas'); return c ? charts.some(x => x.canvas === c) : 'no-canvas'; });
    o.ghostIds = await ev(() => document.querySelectorAll('.pghost [id]').length);
    await swipe(80, 300); await p.waitForTimeout(400); o.back = await ev(() => S.tab + ':' + effView() + ':' + S.month.budget);
    await swipe(300, 80); await p.waitForTimeout(400); o.again = await ev(() => S.tab);
    if (o.a !== 10 || o.b !== 6 || o.tab !== 'asset:6' || o.chart !== true || o.ghostIds || o.back !== 'budget:rep:6' || o.again !== 'asset') P('가계부·자산 달 ' + JSON.stringify(o));
    else OK('가계부 10월 → 자산도 10월, 자산 6월 → 가계부도 6월 · 레포트에서 밀어 자산으로 가도 차트가 그려지고, 앞뒤로 계속 밀림');
  }
  // 26) 같은 메뉴 안 탭끼리 밀기: 탭 막대는 그대로, 선택 표시가 손가락을 따라 · 목표 순자산 ↔ 은퇴 설계 오가도 순자산 차트가 그려짐
  { await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026); S.bview = 'cal'; go('budget'); });
    await p.waitForTimeout(400);
    const y = await ev(() => { const c = document.querySelector('#view .card:not(.calcard)'); const r = (c || $('#view')).getBoundingClientRect(); return Math.round(Math.min(r.bottom - 10, r.top + 40)); });
    const T = (type, x) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
    await T('touchStart', 340); for (let i = 1; i <= 10; i++){ await T('touchMove', 340 - 14 * i); await p.waitForTimeout(16); }
    const mid = await ev(() => { const bar = $('#view .bseg'); return {barT: bar.style.transform || '', pill: !!bar.querySelector('.segpill'), px: bar.querySelector('.segpill')?.style.transform || '', ghostBar: getComputedStyle(document.querySelector('.pghost .bseg')).visibility}; });
    await T('touchEnd'); await p.waitForTimeout(600);
    const after = await ev(() => effView() + ':' + document.querySelectorAll('.segpill').length);
    await ev(() => { S.gview = 'goal'; go('analysis'); }); await p.waitForTimeout(400);
    await swipe(300, 80); await p.waitForTimeout(300); await swipe(80, 300); await p.waitForTimeout(300);
    await swipe(300, 80); await p.waitForTimeout(300); await swipe(80, 300); await p.waitForTimeout(300);
    const g = await ev(() => ({gv: S.gview, ch: [...$('#view').querySelectorAll('canvas')].map(c => charts.some(x => x.canvas === c)).join()}));
    if (mid.barT || !mid.pill || !/translate3d\((?!0px)/.test(mid.px) || mid.ghostBar !== 'hidden' || after !== 'bud:0' || g.gv !== 'goal' || !g.ch || /false/.test(g.ch)) P('안쪽 탭 밀기 ' + JSON.stringify({mid, after, g}));
    else OK('같은 메뉴 안 탭 밀기: 탭 막대는 그대로, 선택 표시가 손가락 따라 움직임 → 달력→예산 · 목표 순자산↔은퇴 설계 두 번 오가도 차트가 그려짐');
  }
  // 27) 반복 거래 고치기에서 왼쪽 끝 밀어 뒤로: 아래에 '반복 거래' 목록이 깔려 보이고(달력 아님) 그대로 목록으로
  { await ev(async () => { closeEd(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; setYears({2026: md}, {source: 'local'}); setYear(2026); S.bview = 'cal'; go('budget'); openReps(); });
    await p.waitForTimeout(400); await ev(() => document.querySelector('#ed [data-ri]').click()); await p.waitForTimeout(400);
    const t1 = await ev(() => $('#edTitle').textContent);
    const T = (type, x) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y: 400}]});
    await T('touchStart', 10); for (let i = 1; i <= 8; i++) await T('touchMove', 10 + 30 * i);
    const mid = await ev(() => { const u = document.querySelector('.edunder'); return {u: !!u, ut: u?.querySelector('h4')?.textContent.trim().slice(0, 5), edx: $('#ed').style.transform}; });
    await T('touchEnd'); await p.waitForTimeout(500);
    const after = await ev(() => ({t: $('#edTitle').textContent, on: $('#ed').classList.contains('on'), u: document.querySelectorAll('.edunder').length, swap: $('#ed').classList.contains('swap')}));
    await ev(() => closeEd());
    if (!/반복 거래 (수정|추가)/.test(t1) || !mid.u || mid.ut !== '반복 거래' || !/translateX\(2/.test(mid.edx) || after.t !== '반복 거래' || !after.on || after.u || after.swap) P('반복 고치기 밀어서 뒤로 ' + JSON.stringify({t1, mid, after}));
    else OK('반복 거래 고치기에서 밀어 뒤로: 아래에 반복 거래 목록이 깔려 보이고(달력 안 보임) 그대로 목록 화면');
  }
  // 28) '반복' 하나로: 달 표에서 지난 달을 빼면 그 달 거래도 지워지고, 넣으면 거래가 생겨요 · 시트 여러 해 · 목록은 짧게
  { await p.clock.setFixedTime(new Date('2026-12-04T10:00:00+09:00'));
    const r = await ev(async () => { const w = t => new Promise(r => setTimeout(r, t)); closeEd(); await xlsxReady(); const buf = await (await fetch('demo.xlsx')).arrayBuffer(); const Ys = {};
      for (const y of [2026, 2027]){ const md = parseWorkbook(buf); md.year = y; for (let m = 1; m <= 12; m++){ md.reps[m] = []; md.tx[m] = (md.tx[m] || []).filter(t => !/^R/.test(t.id)); } Ys[y] = md; }
      META = {}; LS.set('ymeta', {}); setYears(Ys, {source: 'local'}); setYear(2026); S.month.budget = 12; S.bview = 'cal'; go('budget'); render();
      const it = Ys[2026].budget[12].find(i => i.kind === '고정비'), rep = {day: 3, kind: it.kind, name: it.name, sub: '', amt: 7000, pay: '', memo: '하나로'};
      for (const m of [9, 10, 11, 12]) Ys[2026].reps[m].push({...rep}); for (const m of [1, 2, 3]) Ys[2027].reps[m].push({...rep}); setRepRule(2026, rep, {t: 'u', y: 2027, m: 3}); setRepRule(2027, rep, {t: 'u', y: 2027, m: 3});
      applyReps(); await w(200);
      const txOf = (y, m) => (S.years[y].tx[m] || []).filter(t => t.id === repId(rep) && !t.skip).length;
      const before = [txOf(2026, 9), txOf(2026, 8)];
      openReps(); await w(300); const listTxt = [...$('#ed').querySelectorAll('.rpw small')].map(x => x.textContent).join('|');
      const row = [...$('#ed').querySelectorAll('[data-ri]')].find(e => e.textContent.includes('하나로')); row.click(); await w(400);
      const label0 = $('#rpRuleB .fv').textContent;
      $('#rpRuleB').click(); await w(300);
      const cell = k => document.querySelector(`#rsGrid [data-k="${k}"]`);
      cell(2026 * 12 + 8).click(); await w(50); cell(2026 * 12 + 7).click(); await w(50);   // 9월 빼고 8월 넣기 (지난 달)
      const mode = document.querySelector('#rsSeg .on')?.dataset.r || 'd';
      document.querySelector('#rsNext').click(); await w(50); const y2 = $('#rsY').textContent;
      document.querySelector('#rrApply').click(); await w(200); const label1 = $('#rpRuleB .fv').textContent;
      $('#edSave').click(); await w(400); applyReps(); await w(200);
      const has = (y, m) => (S.years[y].reps[m] || []).some(x => x.memo === '하나로');
      return {before, listTxt, label0, mode, y2, label1, reps: [has(2026, 8), has(2026, 9), has(2026, 12), has(2027, 3)], tx: [txOf(2026, 8), txOf(2026, 9)], rule: rrEnc(repRule(2026, (S.years[2026].reps[12] || []).find(x => x.memo === '하나로')))}; });
    if (r.before.join() !== '1,0' || /까지/.test(r.listTxt) || r.label0 !== '2026.9 ~ 2027.3 · 7번' || r.mode !== 'd' || !/^2027년/.test(r.y2) || r.label1 !== '2026.8 ~ 2027.3 · 7번' || r.reps.join() !== 'true,false,true,true' || r.tx.join() !== '1,0' || r.rule !== 'u202703') P('반복 하나로 ' + JSON.stringify(r));
    else OK(`'반복' 하나로: 목록은 '매달 N일'만 · 줄 값 "${r.label0}" → 지난 달 9월 빼고 8월 넣기 → "${r.label1}" · 8월 거래 생김, 9월 거래 지워짐 · 2027년 표로 넘김`);
  }
  // 29) 거래 추가 화면 옆으로 밀면 지출 → 수입 → 저축 · 밀기 먹통 방지(넘기는 중 표시 1.5초 뒤 풀림, 열린 삭제 줄이 있어도 다른 곳은 밀림) · 다크에서 밀어서 나오는 '삭제'는 빨강
  { await ev(() => { closeEd(); S.bview = 'cal'; go('budget'); render(); editTx(null, 3); }); await p.waitForTimeout(450);
    const yy = await ev(() => { const r = $('#ed .frm .fr:nth-child(2)').getBoundingClientRect(); return Math.round(r.y + r.height / 2); });
    const k0 = await ev(() => $('#txKind .on')?.textContent);
    await swipe(330, 120, yy); const k1 = await ev(() => $('#txKind .on')?.textContent); await swipe(330, 120, yy); const k2 = await ev(() => $('#txKind .on')?.textContent);
    await swipe(120, 330, yy); const k3 = await ev(() => $('#txKind .on')?.textContent);
    await ev(() => closeEd()); await p.waitForTimeout(300);
    await ev(() => { S.bview = 'bud'; render(); slideOn(); }); await p.waitForTimeout(1700);
    await swipe(80, 300, 600); const unstuck = await ev(() => effView());
    await ev(() => { S.bview = 'bud'; render(); const w = document.querySelector('#view .swrap'); w._close && (w.classList.add('sw'), w.querySelector('.sdel').nextElementSibling.style.transform = 'translateX(-84px)'); });
    await p.waitForTimeout(200); await swipe(300, 80, 200); const afterOpen = await ev(() => effView() + ':' + document.querySelectorAll('#view .swrap.sw').length);
    const red = await ev(() => { const h = document.documentElement, o = h.dataset.theme; h.dataset.theme = 'dark'; const v = getComputedStyle(h).getPropertyValue('--sdel').trim(); if (o) h.dataset.theme = o; else delete h.dataset.theme; return v; });
    if (k0 !== '지출' || k1 !== '수입' || k2 !== '저축' || k3 !== '수입' || unstuck !== 'cal' || !/^rep:0$/.test(afterOpen) || red.toUpperCase() !== '#E5605F') P('밀기 ' + JSON.stringify({k0, k1, k2, k3, unstuck, afterOpen, red}));
    else OK("거래 추가 화면 옆으로 밀면 지출→수입→저축(되돌리기도) · 넘기는 중 표시가 안 풀려도 1.5초 뒤 다시 밀림 · 열린 삭제 줄이 있어도 다른 곳은 밀리고 그 줄은 닫힘 · 다크 '삭제' 빨강");
  }
  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  OKS.forEach(m => console.log('✓ ' + m)); PR.forEach(m => console.log('✗ ' + m));
  console.log(PR.length ? `\n${PR.length}개 문제` : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
