// 가계부·자산 동작 점검(1.0.60 패치): 고정비 동그라미 '냈어요' 체크, 반복 거래 미리 넣기(고치기·그만하기),
// 예산 '쓴 돈'은 오늘까지 거래만, 자산 요약에서 입력 안 한 중분류 숨기기, 항목별 추이 선택 유지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/ledger-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 844}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('기본 확인 창: ' + d.message()); d.accept(); });
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  await p.goto('http://localhost:8811/index.html'); await wait(900);
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); setYear(2026); });
  await wait(500);
  const now = new Date(), Y = now.getFullYear(), M = now.getMonth() + 1, D = now.getDate();
  if (Y !== 2026 || M === 12) { console.log('이 점검은 2026년 1~11월에 맞춰져 있어요'); }
  // 1) 고정비 동그라미
  const fixed = await ev(({Y, M}) => { const it = S.years[Y].budget[M].find(i => i.kind === '고정비'); commit([{t: 'cat', y: Y, m: M, kind: it.kind, name: it.name, subs: [...(it.subs || [])], bud: 500000}], true); return it.name; }, {Y, M});
  await ev(({M}) => { S.month.budget = M; S.bview = 'bud'; go('budget'); }, {M}); await wait(400);
  const row = () => ev(n => { const r = [...document.querySelectorAll('.bfx')].find(b => b.textContent.includes(n)); return r ? r.classList.contains('paid') : null; }, fixed);
  const tap = () => ev(n => [...document.querySelectorAll('.bfx')].find(b => b.textContent.includes(n)).querySelector('[data-ck]').click(), fixed);
  if (await row() !== false) P('고정비 체크 전 상태'); await tap(); await wait(400);
  if (await row() !== true) P('동그라미를 눌러도 냈어요로 안 바뀜'); else OK('고정비 동그라미 → 냈어요');
  if (await ev(() => !!document.querySelector('#ed.on'))) P('동그라미를 눌렀는데 편집 화면이 열림');
  await tap(); await wait(300); const dlg = await ev(() => document.querySelector('.dlg-bg')?.innerText || ''); if (!/체크할 때 넣은 .+ 거래 \d+건을 삭제할까요/.test(dlg)) P('체크 풀기 확인 창 없음');
  await ev(() => document.querySelector('.dlg-bg .dlg-o')?.click()); await wait(400); if (await row() !== false) P('체크를 풀었는데 그대로'); else OK('체크 풀기(확인 창)');
  // 2) 반복 거래: 이번 달부터 앞으로 미리 넣기, 고치면 앞날짜만 바뀜, 그만하면 앞날짜만 지움
  const reps = () => ev(({Y}) => { const o = []; for (let m = 1; m <= 12; m++) for (const t of S.years[Y].tx[m] || []) if (t.memo === '점검 반복' && !t.skip) o.push(m + '/' + t.d + ':' + t.amt); return o; }, {Y});
  await ev(({M}) => { S.month.budget = M; S.bview = 'cal'; render(); editRep(null, true); }, {M}); await wait(300);
  await p.fill('#rpAmt', '12000'); await ev(({D}) => { document.querySelector('#rpDay').value = String(D); document.querySelector('#rpMemo').value = '점검 반복'; }, {D});
  await ev(() => document.querySelector('#edSave').click()); await wait(500);
  let r = await reps(); if (r.length !== 13 - M) P(`반복 미리 넣기: ${r.join(', ')}`); else OK(`반복 거래 ${M}~12월 미리 넣기 (${r.length}건)`);
  const bs = await ev(({Y, M, D}) => { const t = S.years[Y].tx[M].find(t => t.memo === '점검 반복'); return t && t.d === D; }, {Y, M, D}); if (!bs) P('이번 달 반복 날짜 다름');
  await ev(({M}) => { const i = S.years[S.year].reps[M].findIndex(r => r.memo === '점검 반복'); editRep(i, true); }, {M}); await wait(300);
  await p.fill('#rpAmt', '15000'); await ev(() => document.querySelector('#edSave').click()); await wait(500);
  r = await reps(); if (!r.every(x => x.startsWith(M + '/') ? x.endsWith(':12000') : x.endsWith(':15000'))) P('반복 고치기 반영: ' + r.join(', ')); else OK('반복 고치기: 오늘까지는 그대로, 앞으로는 새 금액');
  await ev(({M}) => { const i = S.years[S.year].reps[M].findIndex(r => r.memo === '점검 반복'); editRep(i, true); }, {M}); await wait(300);
  await ev(() => document.querySelector('#rpDel').click()); await wait(300); await ev(() => document.querySelector('.dlg-bg .dlg-o')?.click()); await wait(500);
  r = await reps(); if (r.length !== 1) P('반복 그만하기: ' + r.join(', ')); else OK('반복 그만하기: 앞날짜 거래만 지움');
  // 3) 예산 쓴 돈: 앞날짜 거래는 빼고
  const sp = await ev(({Y, M}) => { const it = S.years[Y].budget[M].find(i => i.kind === '변동비'); const b0 = budState(Y, M).spent;
    commit([{t: 'tx', y: Y, m: M, act: 'set', tx: {id: 'qaF', d: daysIn(Y, M), kind: it.kind, name: it.name, sub: '', amt: 777000, pay: '', memo: '', skip: false}}], true);
    const b1 = budState(Y, M).spent; commit([{t: 'tx', y: Y, m: M, act: 'del', tx: {id: 'qaF'}}], true); return [b0, b1]; }, {Y, M});
  if (D < 28 && sp[0] !== sp[1]) P('앞날짜 거래가 이번 달 쓴 돈에 들어감 ' + sp); else OK('예산 쓴 돈은 오늘까지 거래만');
  // 4) 자산 요약: 입력 안 한 중분류 숨기기
  const hid = await ev(() => { for (const a of S.years[2026].assets) if (a.mid === '청약') a.v = a.v.map(() => null); S.month.asset = 3; go('asset'); return [...document.querySelectorAll('.alist .amid .n')].map(e => e.textContent); });
  if (hid.includes('청약')) P('입력 안 한 청약이 자산 요약에 보임'); else OK('입력 안 한 중분류 숨김');
  // 5) 중분류 상세: 화면이 다시 그려져도(동기화) 상세 화면 그래프가 남아요 (그림으로 그려서)
  const pk = await ev(async () => { const b = document.querySelector('.amid[data-mid]'); if (!b) return 'no-mid'; b.click(); await new Promise(r => setTimeout(r, 200)); render(); await new Promise(r => setTimeout(r, 200));
    return {open: $('#ed').classList.contains('on'), svg: document.querySelectorAll('#ed svg.svgc').length}; });
  if (typeof pk === 'string' || !pk.open || !pk.svg) P('중분류 상세 ' + JSON.stringify(pk)); else OK(`중분류 상세: 다시 그려져도 그래프 ${pk.svg}개 유지`);
  await ev(() => closeEd());
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
