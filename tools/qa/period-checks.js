// 한 달 기준(매달 N일 시작) 점검: 기간 계산(휴일·말일·연도 경계), 거래가 기간 하나에만 들어가는지, 달력·예산·홈·레포트·검색 화면, 냈어요 체크
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/period-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 844}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('기본 확인 창: ' + d.message()); d.accept(); });
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), shot = n => process.argv.includes('--shots') && p.screenshot({path: `/tmp/period-${n}.png`});
  await p.goto('http://localhost:8811/index.html'); await wait(900);
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); setYear(2026); });
  await wait(500);
  const fmt = 'const f = d => (d.getMonth()+1) + "/" + d.getDate(), rg = (y, m) => { const R = perRange(y, m); return f(R.s) + "~" + f(R.e); };';
  // 1) 기간 계산
  const calc = await ev(new Function(`${fmt}
    const o = {}; setPeriod({day: 1, hol: false}); o.off = rg(2026, 3);
    setPeriod({day: 25, hol: false}); o.d25 = [rg(2026, 1), rg(2026, 3), rg(2026, 12), rg(2025, 1)];
    const Y5 = S.years[2025], keep = [Y5.txMode, Y5.tx]; Y5.txMode = true; Y5.tx = Y5.tx || {}; setPeriod({day: 25, hol: false});
    o.d25b = [rg(2026, 1), rg(2025, 12), rg(2025, 1)]; Y5.txMode = keep[0]; Y5.tx = keep[1]; setPeriod({day: 25, hol: false});
    setPeriod({day: 25, hol: true}); o.h25 = [rg(2026, 2), rg(2026, 10), rg(2026, 11)];
    setPeriod({day: 0, hol: false}); o.last = [rg(2026, 3), rg(2026, 2)];
    setPeriod({day: 28, hol: false}); o.d28 = rg(2026, 3);
    // 12/4: 이름은 더 많이 든 달 — 2~16일 시작이면 시작한 달, 17일부터는 끝나는 달
    setPeriod({day: 2, hol: false}); o.d2 = [rg(2026, 1), rg(2026, 2), rg(2026, 12)]; o.d2l = ['2026-02-01', '2026-02-02', '2026-12-03', '2026-01-01'].map(s => { const L = perLabel(new Date(s + 'T00:00')); return L.y + '.' + L.m; });
    setPeriod({day: 16, hol: false}); o.d16 = [rg(2026, 3), perStartName()];
    setPeriod({day: 17, hol: false}); o.d17 = [rg(2026, 3), perStartName()];
    o.hol = ['2026-05-01', '2026-06-03', '2026-07-17', '2027-02-09', '2027-12-27', '2028-01-27', '2028-10-05', '2028-04-12', '2026-05-02', '2028-01-29'].map(s => isHoliday(new Date(s + 'T00:00')));
    return o;`));
  const eq = (a, b, m) => JSON.stringify(a) === JSON.stringify(b) ? OK(m) : P(`${m}: ${JSON.stringify(a)} (기대 ${JSON.stringify(b)})`);
  eq(calc.off, '3/1~3/31', '1일 = 달력 달');
  // 예시 2025년은 거래 내역이 없는 옛 양식 → 2026년 1월은 1/1부터, 2025년은 달력 달
  eq(calc.d25, ['1/1~1/24', '2/25~3/24', '11/25~12/31', '1/1~1/31'], '25일: 이름은 끝나는 달 · 내년 파일 없으면 12/31까지 · 작년이 옛 양식이면 1/1부터');
  eq(calc.d25b, ['12/25~1/24', '11/25~12/24', '1/1~1/24'], '25일: 작년 파일 있으면 12/25부터 · 내년 파일 있으면 12/24까지');
  // 2026: 1/25(일)→1/23(금), 9/25(금,추석)·9/24(목,추석)→9/23(수), 10/25(일)→10/23(금)
  eq(calc.h25, ['1/23~2/24', '9/23~10/22', '10/23~11/24'], '휴일이면 직전 평일: 주말·추석 연휴 건너뛰기');
  eq(calc.last, ['2/28~3/30', '1/31~2/27'], '말일 시작');
  eq(calc.d28, '2/28~3/27', '28일 시작');
  eq(calc.d2, ['1/1~2/1', '2/2~3/1', '12/2~12/31'], '2일 시작: 1.2~2.1은 더 많이 든 1월(작년 파일 없으면 1/1부터, 내년 파일 없으면 12/31까지)');
  eq(calc.d2l, ['2026.1', '2026.2', '2026.12', '2026.1'], '2일 시작: 2/1은 1월, 2/2는 2월, 12/3은 12월');
  eq(calc.d16, ['3/16~4/15', true], '16일 시작: 한 해로 보면 시작한 달 쪽이 더 많아 시작한 달 이름');
  eq(calc.d17, ['2/17~3/16', false], '17일 시작: 끝나는 달 쪽이 더 많아 끝나는 달 이름(예전과 같음)');
  eq(calc.hol, [true, true, true, true, true, true, true, true, false, false], '공휴일 표(노동절·지방선거·제헌절·2027 대체공휴일·2028 설·추석 대체·총선)');
  // 2) 거래는 기간 하나에만
  for (const [day, hol] of [[25, true], [0, false], [10, true], [2, false], [16, true]]){
    const part = await ev(({day, hol}) => { setPeriod({day, hol}); const all = new Map(); let n = 0;
      for (const y of [2025, 2026]) for (let m = 1; m <= 12; m++) for (const t of S.years[y].tx?.[m] || []) if (!t.skip){ all.set(y + '-' + m + '-' + t.id, 0); n++; }
      for (const y of [2025, 2026]) for (let m = 1; m <= 12; m++) for (const t of perTx(y, m)){ const k = t._y + '-' + t._m + '-' + t.id; all.set(k, (all.get(k) || 0) + 1); }
      const bad = [...all].filter(([, c]) => c !== 1);
      const sum = [2025, 2026].reduce((a, y) => a + Array.from({length: 12}, (_, i) => pMonth(i + 1, y).expense).reduce((x, v) => x + v, 0), 0);
      const cal = [2025, 2026].reduce((a, y) => a + Array.from({length: 12}, (_, i) => bMonth(i + 1, y).expense).reduce((x, v) => x + v, 0), 0);
      const lab = [...all.keys()].slice(0, 400).every(k => { const [y, m, ...r] = k.split('-'), id = r.join('-'); const t = S.years[+y].tx[+m].find(x => x.id === id); const L = perLabel(new Date(+y, +m - 1, t.d)); return perTx(L.y, L.m).some(x => x.id === t.id && x._m === +m); });
      return {n, bad: bad.length, sum, cal, lab}; }, {day, hol});
    if (part.bad) P(`${day}일: 거래 ${part.bad}건이 기간에 0번 또는 2번 들어감`); else if (part.sum !== part.cal) P(`${day}일: 기간 지출 합 ${part.sum} ≠ 달력 지출 합 ${part.cal}`); else if (!part.lab) P(`${day}일: perLabel이 거래 기간과 다름`); else OK(`${day === 0 ? '말일' : day + '일'}${hol ? '·휴일' : ''}: 거래 ${part.n}건이 기간 하나에만, 2년 지출 합 같음`);
  }
  // 3) 설정 화면과 휠
  await ev(() => { setPeriod({day: 1, hol: false}); S.sel = null; S.month.budget = null; openSheet('main'); }); await wait(300);
  await ev(() => document.querySelector('[data-go="period"]').click()); await wait(300);
  if (!(await ev(() => document.getElementById('pdHol').hidden))) P('1일일 때 휴일 스위치가 보임');
  await ev(() => document.getElementById('pdDay').click()); await wait(400);
  if (!(await ev(() => !!document.querySelector('.wsh-bg .whl-i.on')))) P('휠이 열리지 않음');
  await ev(() => { const W = document.querySelector('.whl'); W.scrollTop = 24 * 44; }); await wait(500); await shot('wheel');
  const picked = await ev(() => document.querySelector('.whl-i.on')?.textContent); if (picked !== '25일') P('휠 스크롤 후 고른 값 ' + picked);
  await ev(() => document.querySelector('.wsh-ok').click()); await wait(400);
  const sv = await ev(() => [document.getElementById('pdDayV').textContent, document.getElementById('pdHol').hidden, document.getElementById('pdNow').textContent, PERIOD.day]);
  if (sv[0] !== '매달 25일' || sv[1] || sv[3] !== 25) P('휠 완료 반영 ' + JSON.stringify(sv)); else OK('설정 › 한 달 기준: 휠로 25일 → ' + sv[2]);
  await ev(() => document.getElementById('pdHol').click()); await wait(200); await shot('set');
  if (!(await ev(() => PERIOD.hol))) P('휴일 스위치'); else OK('휴일이면 직전 평일부터 켜기');
  await ev(() => { document.getElementById('pdDay').click(); }); await wait(400); await ev(() => document.querySelector('.wsh-bg').click()); await wait(300);
  if (await ev(() => PERIOD.day) !== 25) P('휠 바깥을 눌렀는데 값이 바뀜'); else OK('휠 바깥 누르면 그대로');
  // 4) 화면: 오늘이 들어간 기간
  const t = new Date(), T = {y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate()};
  await ev(() => { S.bview = 'cal'; go('budget'); }); await wait(400); await shot('cal');
  const cal = await ev(() => { const c = perCur(), R = perRange(c.y, c.m); return {c, n: R.n, cells: document.querySelectorAll('.cal .d').length, lab: document.getElementById('ymLabel').innerText, txt: perText(R), month: S.month.budget, sel: document.querySelector('.cal .d.sel')?.dataset.day, mk: [...document.querySelectorAll('.cal .cmk')].map(e => e.textContent)}; });
  if (cal.month !== cal.c.m || cal.cells !== cal.n || !cal.lab.includes(cal.txt) || cal.sel !== `${T.y}-${T.m}-${T.d}`) P('달력 ' + JSON.stringify(cal)); else OK(`달력: ${cal.c.m}월 = ${cal.txt} (${cal.n}칸, 오늘 선택, 표시 ${cal.mk.join(',')})`);
  await ev(() => { S.bview = 'bud'; render(); }); await wait(300); await shot('bud');
  const bud = await ev(() => document.querySelector('.bhero .lab')?.textContent || document.querySelector('.bempty')?.textContent); if (!/\(\d+\.\d+~\d+\.\d+\)/.test(bud || '')) P('예산 머리 ' + bud); else OK('예산: ' + bud.trim());
  await ev(() => go('home')); await wait(300); const home = await ev(() => document.querySelector('.hledger .label')?.textContent); if (!/가계부 · \d+\.\d+~/.test(home || '')) P('홈 ' + home); else OK('홈 카드: ' + home);
  await ev(() => { S.bview = 'rep'; S.rview = 'm'; go('budget'); for (let k = 0; k < 11 && !pMonth(S.month.budget).has; k++) S.month.budget--; render(); }); await wait(500); await shot('rep');
  const rep = await ev(() => ({cards: document.querySelectorAll('#view .card').length, cum: !!document.getElementById('cCum')})); if (!rep.cards) P('레포트 비어 있음'); else OK(`레포트(월간): 카드 ${rep.cards}개${rep.cum ? ' · 누적 지출 차트' : ''}`);
  await ev(() => { S.rview = 'y'; render(); }); await wait(400); const tr = await ev(() => document.querySelectorAll('tr.click').length); if (tr !== 12) P('연간 레포트 표'); else OK('레포트(연간): 기간 12개');
  await ev(() => { S.rview = 'm'; S.month.budget = perCur().m; S.sel = null; render(); });
  // 5) 거래 추가: 오늘 → 실제 달에 저장되고 지금 기간에 보임
  await ev(() => { S.bview = 'cal'; render(); editTx(null); }); await wait(300);
  await p.fill('#txAmt', '4321'); await ev(() => document.querySelector('#txMemo').value = '기간점검'); await ev(() => document.querySelector('#edSave').click()); await wait(500);
  const add = await ev(({T}) => { const x = (S.years[T.y].tx[T.m] || []).find(t => t.memo === '기간점검'); const c = perCur(); return {saved: !!x && x.d === T.d, shown: [...document.querySelectorAll('#view .row .n')].some(e => e.textContent.includes('기간점검')), m: S.month.budget, c}; }, {T});
  if (!add.saved || !add.shown || add.m !== add.c.m) P('거래 추가 ' + JSON.stringify(add)); else OK('거래 추가: 실제 날짜 달에 저장, 지금 기간 달력에 보임');
  // 거래 고치기: 기간 안 다른 달 날짜 거래 누르기
  const other = await ev(() => { const c = perCur(), R = perRange(c.y, c.m), x = perTx(c.y, c.m).find(t => t._m !== R.e.getMonth() + 1 || t._y !== R.e.getFullYear()); if (!x) return null; S.sel = {y: x._y, m: x._m, d: x.d}; render(); const el = document.querySelector(`#view [data-tx="${CSS.escape(x.id)}"]`); el?.click(); return {id: x.id, open: document.querySelector('#ed.on h4')?.textContent || '', date: document.getElementById('txDate')?.value, want: `${x._y}-${String(x._m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`}; });
  if (other){ if (!/거래 고치기/.test(other.open) || other.date !== other.want) P('앞달 거래 고치기 ' + JSON.stringify(other)); else OK('기간 안 앞달 날짜 거래 고치기 열림 (' + other.want + ')'); await ev(() => closeEd()); await wait(200); }
  // 6) 냈어요 체크: 기간 뒤쪽 달에 미리 넣은 반복 거래를 오늘로 당기면 원래 달은 건너뜀, 다시 들어가지 않음
  const fx = await ev(async ({T}) => { const c = perCur(), R = perRange(c.y, c.m), em = R.e.getMonth() + 1, ey = R.e.getFullYear();
    if (ey === T.y && em === T.m) return {skip: '오늘이 기간 마지막 달'};
    const it = S.years[c.y].budget[c.m].find(i => i.kind === '고정비'); if (!it) return {skip: '고정비 없음'};
    commit([{t: 'cat', y: c.y, m: c.m, kind: it.kind, name: it.name, subs: [...(it.subs || [])], bud: 333000}], true);
    const before = perTx(c.y, c.m).filter(t => t.kind === it.kind && t.name === it.name);
    for (const t of before) commit([{t: 'tx', y: t._y, m: t._m, act: 'del', tx: {id: t.id}}], true);
    const rep = {day: Math.min(R.e.getDate(), 10), kind: it.kind, name: it.name, sub: '', amt: 333000, pay: '', memo: '점검고정'};
    commit([{t: 'reps', y: ey, m: em, reps: [...(S.years[ey].reps[em] || []), rep]}], true); applyReps();
    S.bview = 'bud'; S.month.budget = c.m; render(); await new Promise(r => setTimeout(r, 200));
    const row = [...document.querySelectorAll('.bfx')].find(b => b.textContent.includes(it.name)); if (!row) return {err: '행 없음'};
    const pre = row.classList.contains('paid'); row.querySelector('[data-ck]').click(); await new Promise(r => setTimeout(r, 300));
    applyReps(); render(); await new Promise(r => setTimeout(r, 200));
    const now = perTx(c.y, c.m).filter(t => t.kind === it.kind && t.name === it.name), orig = (S.years[ey].tx[em] || []).find(t => t.id === repId(rep));
    const row2 = [...document.querySelectorAll('.bfx')].find(b => b.textContent.includes(it.name));
    return {pre, paid: row2?.classList.contains('paid'), live: now.map(t => `${t._m}/${t.d}:${t.amt}`), origSkip: orig?.skip, n: now.length};
  }, {T});
  if (fx.skip) OK('냈어요 체크(앞달 당기기): ' + fx.skip + ' → 건너뜀');
  else if (fx.err || fx.pre || !fx.paid || fx.n !== 1 || !fx.origSkip || fx.live[0] !== `${T.m}/${T.d}:333000`) P('냈어요 체크 ' + JSON.stringify(fx)); else OK('냈어요 체크: 다음 달 반복 거래를 오늘로 당김, 원래 달은 건너뜀(다시 안 들어감)');
  // 7) 검색 묶음 = 기간 이름
  await ev(() => { closeEd(); openSearch(); }); await wait(300); await p.fill('#sq', '기간점검'); await wait(400);
  const sr = await ev(() => document.querySelector('#sres .mhead b')?.textContent); const cm = await ev(() => perCur().m + '월');
  if (!sr || !sr.includes(cm)) P('검색 묶음 ' + sr + ' / ' + cm); else OK('검색: 기간 이름(' + sr + ')으로 묶음');
  await ev(() => closeEd());
  // 8) 1일로 되돌리면 달력 달
  await ev(() => { setPeriod({day: 1, hol: false}); S.month.budget = null; S.sel = null; S.bview = 'cal'; go('budget'); }); await wait(300);
  const back = await ev(() => ({cells: document.querySelectorAll('.cal .d').length, n: daysIn(S.year, S.month.budget), sub: !!document.querySelector('#ymLabel .ymr')}));
  if (back.cells !== back.n || back.sub) P('1일로 되돌리기 ' + JSON.stringify(back)); else OK('1일로 되돌리면 달력 달(기간 표시 없음)');
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
