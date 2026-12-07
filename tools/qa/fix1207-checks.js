// 12/7 점검: #27 반복 거래 ↔ 자산 연결(잔액 입력 자동 채우기) · #17 은퇴 설계 탭 안 결과(맨 위 조건 줄)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1207-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-07T09:00:00+09:00'));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026); go('budget'); S.month.budget = 12; });
  await w(400);
  // #27 자산 연결
  await ev(() => editRep(null, true, 12)); await w(400); await ev(() => document.querySelector('#rpKind [data-v="2"]').click()); await w(400);
  await ev(() => { const a = document.querySelector('#rpAmt'); a.value = '500,000'; a.dispatchEvent(new Event('input')); document.querySelector('#rpDay').value = 25; });
  await ev(() => document.querySelector('#rpLinkB').click()); await w(400);
  const pk = await ev(() => ({groups: [...document.querySelectorAll('.psh .pk2-l [data-g]')].map(x => x.firstChild.textContent), none: !!document.querySelector('.psh [data-none]')}));
  if (pk.groups.length < 5 || !pk.groups.includes('투자') || !pk.groups.includes('대출') || !pk.none) P('자산 연결 창 분류 ' + JSON.stringify(pk)); else OK('자산 연결 창: 항목 고르기와 같은 두 칸, 전체 분류(' + pk.groups.join('·') + ') + 연결 안 함');
  await ev(() => [...document.querySelectorAll('.psh .pk2-r [data-a]')].find(x => x.textContent.includes('비상금')).click()); await w(400);
  const row = await ev(() => [document.querySelector('#rpLinkB .fv').textContent, document.querySelector('#rpMemo').value]);
  if (row.join() !== '비상금,비상금') P('연결 줄·이름 ' + row); else OK('고르면 자산 연결 줄에 보이고, 비어 있던 이름도 자산 이름으로');
  await ev(() => document.querySelector('#edSave').click()); await w(800);
  const lk = await ev(() => { const r = S.years[2026].reps[12].find(x => x.memo === '비상금'); return r ? [repLinkAsset(2026, r)?.small, repLinkDelta(2026, 12, repLinkAsset(2026, r)), metaPack(metaOf(2026)).rl0 || ''] : null; });
  if (!lk || lk[0] !== '비상금' || lk[1] !== 500000 || /비상금/.test(lk[2]) || !lk[2]) P('연결 저장 ' + JSON.stringify(lk)); else OK('저장: 연결은 해시로만(시트 속성에 이름 없음), 12월 반복 금액 50만원');
  await ev(() => { const a = S.years[2026].assets.find(x => x.small === '비상금'); a.v[11] = null; go('asset'); editAssetMonth(12); }); await w(600);
  const as = await ev(() => { const r = [...document.querySelectorAll('#ed .fr[data-k]')].find(x => x.textContent.includes('비상금')); return [r.querySelector('input').value, r.querySelector('.fsub').textContent, !!r.querySelector('.atag')]; });
  if (as[0] !== '5,500,000' || !/\+ 반복 50만원/.test(as[1]) || !as[2]) P('잔액 자동 ' + JSON.stringify(as)); else OK('잔액 입력: 빈 칸이면 지난 잔액 + 반복 금액(5,500,000), "자동" 표시와 계산 근거');
  const dd = await ev(() => { const r = S.years[2026].reps[12].find(x => x.memo === '비상금'), a0 = repLinkAsset(2026, r), L = S.years[2026].assets.find(x => x.big === '부채');
    repLinkSet(2026, r, L); const d = repLinkDelta(2026, 12, L); repLinkSet(2026, r, a0); return d; });
  if (dd !== -500000) P('부채는 빼기 ' + dd); else OK('부채와 이으면 갚은 만큼 빼요');
  await ev(() => { editAssetMonth.state = null; closeEd(); }); await w(400);
  // #17 탭 안 결과
  await ev(() => { const x = rtxDevSample('couple'); RTX.save({done: true, st: x.st, dev: x.app}); go('analysis'); S.gview = 'retire'; render(); }); await w(3000);
  const r17 = await ev(() => { const v = document.querySelector('#view'), i = v.querySelector('.rtx-inl'); return {inl: !!i, bar: !!i?.querySelector('.bar'), cond: i?.firstElementChild?.firstElementChild?.id || i?.querySelector('.cset')?.id, first: i?.querySelector('.wrap')?.firstElementChild?.className, big: i?.querySelector('#hBig')?.textContent, layers: RTX.stack.length, seg: !!v.querySelector('.bseg,.scopeseg')}; });
  if (!r17.inl || r17.bar || r17.first !== 'cset' || !/쓸 수|모자라/.test(r17.big || '') || r17.layers) P('탭 안 결과 ' + JSON.stringify(r17)); else OK('은퇴 설계 탭: 결과를 탭 안에 바로(‹ 뒤로 줄 없음), 맨 위 "조건 수정" 줄');
  await ev(() => document.querySelector('#view .cset').click()); await w(700);
  const s1 = await ev(() => RTX.stack.map(x => x.page).join());
  await ev(() => RTX.stack.at(-1).el.querySelector('#next').click()); await w(300); const ld = await ev(() => !!document.querySelector('.rtx-load')); if (ld) P('조건을 안 바꿨는데 계산 화면이 떠요'); else OK('조건을 그대로 두고 닫으면 계산 화면 없이 바로'); await w(2000);
  const s2 = await ev(() => [RTX.stack.length, S.tab, S.gview, !!document.querySelector('#view .rtx-inl')]);
  if (s1 !== 'setup' || s2.join() !== '0,analysis,retire,true') P('조건 수정 흐름 ' + s1 + ' ' + s2); else OK('조건 수정 → 확인 화면 → 완료하면 다시 탭 안 결과로');
  await ev(() => { document.querySelector('#view #openPlan2').click(); }); await w(400);
  const pl = await ev(() => { const s = document.querySelector('#view .plan'); return [s.classList.contains('on'), +getComputedStyle(s).zIndex]; });
  if (!pl[0] || pl[1] < 90) P('계획 조절 창 ' + pl); else OK('탭 안에서도 계획 조절하기 창이 아래 메뉴 위로 열려요');
  // 12/7 실제 시트: 2027년 11월에만 있는 반복(용돈)을 1월 화면의 반복 목록에서 그만둬도 남아 있었어요
  const fy = await ev(async () => { const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027;
    for (const m in y27.tx || {}) y27.tx[m] = []; for (let m = 1; m <= 12; m++) y27.reps[m] = [];
    const it = y27.budget[11].find(i => i.kind === '고정비'), r = {day: 5, kind: it.kind, name: it.name, sub: '', amt: 5000, pay: '현금', memo: ''}; y27.reps[11] = [r];
    META = {}; setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2027); go('budget'); S.month.budget = 1; render(); applyReps();
    const before = repsAhead(2027).some(x => x.r.amt === 5000);
    commit(repApply(2027, 11, r, null), true); applyReps();
    const left = Object.values(S.years[2027].reps).flat().filter(x => x.amt === 5000).length, tx = Object.values(S.years[2027].tx).flat().filter(t => t.id === repId(r) && !t.skip).length;
    return {before, left, tx, list: repsAhead(2027).some(x => x.r.amt === 5000)}; });
  if (!fy.before || fy.left || fy.tx || fy.list) P('내년 시트 반복 그만두기 ' + JSON.stringify(fy)); else OK('내년 시트(2027년 11월에만 있는 반복)를 그만두면 목록·거래에서 모두 빠져요');
  // 12/7: 메뉴 사이를 밀어 넘길 때 — 넘어간 뒤 화면이 위아래로 밀리지 않아요(날짜 줄 있는 화면↔없는 화면), 미는 동안 화면 폭·아래 메뉴가 흔들리지 않아요
  const cd = await ctx.newCDPSession(p), T = (type, x, y) => cd.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
  for (const [tab, dir, yy, prep] of [['home', -1, 600, ''], ['budget', 1, 280, 'cal'], ['asset', -1, 600, ''], ['analysis', 1, 600, 'goal']]){
    await ev(([tab, prep]) => { if (prep === 'cal') S.bview = 'cal'; if (prep === 'goal') S.gview = 'goal'; go(tab); }, [tab, prep]); await w(1800);
    await ev(() => { window.__mx = 0; window.__L = []; const t0 = performance.now(); const L = () => { const g = document.querySelector('main.pghost:not(.pghide)');
      if (g && !g.dataset.tk){ g.dataset.tk = 1; [...g.querySelectorAll(':scope > :not(.pglead)')].slice(0, 2).forEach((e, i) => e.dataset.trk = i); }
      __mx = Math.max(__mx, innerHeight - 844, document.documentElement.scrollWidth - 390);
      __L.push([S.tab, [...document.querySelectorAll('[data-trk]')].map(e => Math.round(e.getBoundingClientRect().left) + ',' + Math.round(e.getBoundingClientRect().top)).join(' ')]); if (performance.now() - t0 < 2500) requestAnimationFrame(L); }; L(); });
    await T('touchStart', 195, yy); for (let i = 1; i <= 8; i++) await T('touchMove', 195 + dir * i * 22, yy); await T('touchEnd'); await w(2000);
    const r = await ev(t0 => { const i = __L.findIndex(x => x[0] !== t0); document.querySelectorAll('[data-trk]').forEach(e => delete e.dataset.trk); return {i, pre: __L[i - 1], post: __L[i], mx: __mx}; }, tab);
    const px = v => (v || '').split(' ').map(q => q.split(',').map(Number)), same = (a, b) => { const A = px(a), B = px(b); return A.length === B.length && A.every((q, k) => Math.abs(q[0] - B[k][0]) <= 1 && Math.abs(q[1] - B[k][1]) <= 1); };   // 1px 반올림 차이는 같다고 봐요
    if (r.i < 1 || !r.pre[1] || !same(r.pre[1], r.post[1]) || r.mx > 0) P(`밀어 넘기기 ${tab}→ 위치 ` + JSON.stringify(r)); else OK(`${tab} → ${r.post[0]}: 넘어가는 순간 화면 위치 그대로(${r.post[1]}), 미는 동안 화면 폭 그대로`); }
  // 12/7: 여러 겹 화면에서 밀어 뒤로(반복 거래 목록 › 반복 거래 수정) — 앞 화면이 한 번 더 미끄러져 들어오지 않아요
  await ev(() => { setYear(2026); go('budget'); openReps(); }); await w(600); await ev(() => document.querySelector('#ed .rpw [data-ri]').click()); await w(700);
  await ev(() => { window.__E = []; const t0 = performance.now(); const L = () => { const e = document.querySelector('#ed'); __E.push([document.querySelector('#edTitle')?.textContent, new DOMMatrix(getComputedStyle(e).transform).m41]); if (performance.now() - t0 < 1800) requestAnimationFrame(L); }; L(); });
  await T('touchStart', 10, 400); for (let i = 1; i <= 12; i++) await T('touchMove', 10 + i * 22, 400); await T('touchEnd'); await w(1600);
  const eb = await ev(() => { const i = __E.findIndex(x => x[0] === '반복 거래'); return {i, moved: i < 0 ? null : __E.slice(i).filter(x => Math.abs(x[1]) > 1).length}; });
  if (eb.i < 0 || eb.moved) P('밀어 뒤로 두 번 미끄러짐 ' + JSON.stringify(eb)); else OK('반복 거래 수정 → 밀어 뒤로: 목록이 나온 뒤 다시 미끄러지지 않아요');
  await ev(() => closeEd()); await w(400);
  if (errs.length) P('오류 ' + errs.slice(0, 3)); 
  console.log(bad.length ? `문제 ${bad.length}건` : '문제 없음'); await b.close(); process.exit(bad.length ? 1 : 0); })();
