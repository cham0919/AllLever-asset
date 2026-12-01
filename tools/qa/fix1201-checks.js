// 12/1 휴대폰 테스트에서 찾은 문제 고친 것 점검
//  1) 예시 데이터 → 내 데이터로: 구글 시트로 돌아가고 은퇴 설계 입력이 예시 보기 전으로 돌아와요 (이 기기 저장·처음 둘러보기도)
//  2) 다음 해 시트가 있을 때 올해 바꾼 항목·세부분류·반복 거래·자산 항목·숨김이 다음 해에도 맞춰져요 (기록 있는 건 안 지워요)
//  4) 예산 편집: 금액을 고치면 고정비·변동비 소계도 바뀌어요
//  5) 그래프 축 숫자가 겹치지 않아요 (15,000 → 1.5만)
//  6) 짧은 토스트는 한 줄로 보여요
//  7) 바뀐 게 없는 새로고침도 '업데이트' 시각을 바꿔요
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1201-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 360, height: 780}, serviceWorkers: 'block'}); const p = await ctx.newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 11, 1, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const okDlg = async () => { await wait(250); await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-o')?.click()); await wait(400); };
  const load = () => ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; return md; });

  // ── 1) 예시 데이터에서 내 구글 시트로 돌아가기 ──
  await ev(async () => {
    await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer());
    finishOb(); globalThis.syncGoogle = async () => {}; globalThis.flushQueue = async () => {}; globalThis.gToken = async () => null;
    S.gfiles = [{id: 'f2026xxxxxxxxx', name: '가계부_2026', year: md.year, mime: MIME_SHEET}];
    setYears({[md.year]: md}, {source: 'google'}); md.__mine = 1;
    LS.set('retire2', {v: 2, done: true, st: {mine: 1}}); LS.set('retire', {mine: 1});
  });
  await ev(() => loadDemo()); await wait(1200);
  const inDemo = await ev(() => ({src: S.meta.source, bak: !!LS.get('demoBak', null)}));
  await ev(() => LS.set('retire2', {v: 2, done: true, st: {demo: 1}}));   // 예시 보면서 은퇴 설계를 새로 계산
  await ev(() => { restartOb(); }); await wait(300);
  const t1 = await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-t')?.textContent || '');
  await okDlg();
  const after1 = await ev(() => ({src: S.meta.source, mine: Object.values(S.years).some(Y => Y.__mine), gfiles: S.gfiles.length, rt: LS.get('retire2', null)?.st, rt1: LS.get('retire', null), bak: LS.get('demoBak', null), ob: S.ob?.step}));
  if (inDemo.src !== 'demo' || !inDemo.bak || !/구글 시트로 돌아갈까요/.test(t1) || after1.src !== 'google' || !after1.mine || !after1.gfiles || !after1.rt?.mine || !after1.rt1?.mine || after1.bak || after1.ob === 'intro')
    P('예시 → 구글 시트 ' + JSON.stringify({inDemo, t1, after1})); else OK(`예시 → '${t1}' → 구글 시트 데이터·연결 그대로, 은퇴 설계 입력도 예시 보기 전으로`);
  // 예시에서 '취소'하면 그대로 예시
  await ev(() => loadDemo()); await wait(1200);
  await ev(() => { restartOb(); }); await wait(300); await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-c')?.click()); await wait(300);
  const cancel = await ev(() => S.meta.source);
  if (cancel !== 'demo') P('취소했는데 예시가 닫힘 ' + cancel); else OK('돌아가기 확인창에서 취소하면 예시 그대로');
  // 예시를 보는 중에 동기화로 구글 데이터가 들어와도 은퇴 설계 입력은 원래대로
  await ev(() => LS.set('retire2', {v: 2, done: true, st: {demo: 2}}));
  await ev(async () => { const Y = JSON.parse(JSON.stringify(S.years)); setYears(Y, {source: 'google'}); });
  const sy = await ev(() => ({rt: LS.get('retire2', null)?.st, bak: LS.get('demoBak', null)}));
  if (!sy.rt?.mine || sy.bak) P('예시 중 동기화 ' + JSON.stringify(sy)); else OK('예시를 보다가 동기화로 내 데이터가 오면 은퇴 설계 입력도 원래대로');
  // 처음 둘러보기(내 데이터 없음)에서 예시 → 처음으로: 예시에서 만든 은퇴 설계는 지워져요
  await ev(() => { localStorage.clear(); S.gfiles = []; S.years = {}; S.meta = {}; });
  await ev(() => loadDemo()); await wait(1200);
  await ev(() => LS.set('retire2', {v: 2, done: true, st: {demo: 3}}));
  await ev(() => { restartOb(); }); await wait(300); const t2 = await ev(() => document.querySelector('.dlg-bg:not(.out) .dlg-t')?.textContent || ''); await okDlg();
  const fresh = await ev(() => ({rt: LS.get('retire2', null), ob: S.ob?.step}));
  if (!/처음 화면으로/.test(t2) || fresh.rt || fresh.ob !== 'intro') P('처음 둘러보기 예시 닫기 ' + JSON.stringify({t2, fresh})); else OK('처음 둘러보기에서 예시 닫기 → 처음 화면, 예시에서 만든 은퇴 설계는 지움');
  // 이 기기 저장에서 예시로 바꿨다가 처음으로: 은퇴 설계 입력은 돌려놓아요
  await ev(async () => { localStorage.clear(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); finishOb(); S.gfiles = []; setYears({[md.year]: md}, {source: 'local'}); LS.set('retire2', {v: 2, done: true, st: {mine: 9}}); });
  await ev(() => loadDemo()); await wait(1200); await ev(() => LS.set('retire2', {v: 2, done: true, st: {demo: 9}}));
  await ev(() => { restartOb(); }); await wait(300); await okDlg();
  const loc = await ev(() => LS.get('retire2', null)?.st);
  if (!loc?.mine) P('이 기기 저장 → 예시 → 처음으로 ' + JSON.stringify(loc)); else OK('이 기기 저장 → 예시 → 처음으로: 은퇴 설계 입력은 예시 보기 전으로');

  // ── 2) 다음 해 시트가 이미 있을 때 따라가기 (이 기기 저장으로) ──
  await ev(async () => {
    localStorage.clear(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    const n = JSON.parse(JSON.stringify(md)); n.year = 2027; n.tx = {}; n.reps = {}; for (let m = 1; m <= 12; m++){ n.tx[m] = []; n.reps[m] = []; (n.budget[m] || []).forEach(i => { i.amt = 0; i.filled = false; }); }
    n.assets.forEach(a => a.v = Array(12).fill(null));
    finishOb(); S.gfiles = []; setYears({2026: md, 2027: n}, {source: 'local'}); setYear(2026); S.month.budget = 12; S.month.asset = 12; go('budget');
  });
  const Y27 = () => S.years[2027];
  // 항목 추가(분류 관리 '+ 항목'과 같은 변경)
  await ev(() => commit([{t: 'addB', y: 2026, kind: '저축', name: 'STOCK', months: [12]}]));
  // 12월 세부분류 추가
  await ev(() => { const it = findBudget(S.years[2026], 12, '변동비', '생활비', 0); commit([{t: 'cat', y: 2026, m: 12, kind: '변동비', name: '생활비', subs: [...(it.subs || []), '넷플'], bud: it.bud ?? null}]); });
  // 반복 거래 추가 (12월 31일)
  const rep = {day: 31, kind: '고정비', name: '통신', sub: '', amt: 17000, pay: '', memo: 'NETFLIX'};
  await ev(rep => commit([{t: 'reps', y: 2026, m: 12, reps: [...(S.years[2026].reps[12] || []), rep]}]), rep);
  await ev(() => applyReps());
  // 자산 항목 추가 · 이름 바꾸기
  await ev(() => commit([{t: 'addA', y: 2026, big: '유동자산', mid: 'GOLD', small: 'GOLD'}]));
  await ev(() => commit([{t: 'renA', y: 2026, big: '유동자산', mid: 'GOLD', small: 'GOLD', idx: 0, to: {mid: 'GOLD', small: '금통장'}}]));
  // 항목 숨기기
  await ev(() => hideB(2026, '저축', 'STOCK', true));
  const m2 = await ev(() => { const Y = S.years[2027];
    return {item: [1, 6, 12].every(m => findBudget(Y, m, '저축', 'STOCK', 0)), sub: [1, 12].every(m => (findBudget(Y, m, '변동비', '생활비', 0)?.subs || []).includes('넷플')),
      rep: [1, 6, 12].every(m => (Y.reps[m] || []).some(r => r.memo === 'NETFLIX' && r.amt === 17000)), tx: (Y.tx[1] || []).some(t => t.memo === 'NETFLIX'),
      asset: !!findAsset(Y, '유동자산', 'GOLD', '금통장') && !findAsset(Y, '유동자산', 'GOLD', 'GOLD'), hid: isHidB(2027, '저축', 'STOCK')}; });
  if (Object.values(m2).some(v => !v)) P('다음 해 따라가기 ' + JSON.stringify(m2)); else OK('올해 바꾼 항목·세부분류·반복 거래(1월 거래까지)·자산 항목 이름·숨김이 다음 해에도');
  // 반복 금액 고치기 → 다음 해 반복·앞날짜 거래도 새 금액
  await ev(() => { const L = S.years[2026].reps[12].map(r => r.memo === 'NETFLIX' ? {...r, amt: 18000} : r); commit([{t: 'reps', y: 2026, m: 12, reps: L}]); applyReps(); });
  const m3 = await ev(() => ({rep: (S.years[2027].reps[3] || []).filter(r => r.memo === 'NETFLIX').map(r => r.amt), tx: (S.years[2027].tx[3] || []).filter(t => t.memo === 'NETFLIX').map(t => t.amt)}));
  if (m3.rep.join() !== '18000' || m3.tx.join() !== '18000') P('반복 금액 고치기 다음 해 ' + JSON.stringify(m3)); else OK('반복 금액을 고치면 다음 해 반복·미리 넣은 거래도 새 금액 (중복 없음)');
  // 반복 그만하기 → 다음 해에서도 빠지고 앞날짜 거래 지움
  await ev(() => { commit([{t: 'reps', y: 2026, m: 12, reps: S.years[2026].reps[12].filter(r => r.memo !== 'NETFLIX')}]); });
  const m4 = await ev(() => ({rep: [1, 12].some(m => (S.years[2027].reps[m] || []).some(r => r.memo === 'NETFLIX')), tx: Object.values(S.years[2027].tx).flat().some(t => t.memo === 'NETFLIX')}));
  if (m4.rep || m4.tx) P('반복 그만하기 다음 해 ' + JSON.stringify(m4)); else OK('반복을 그만하면 다음 해 반복·앞날짜 거래도 빠짐');
  // 이름 바꾸기 · 기록 있는 항목은 다음 해에서 안 지움
  await ev(() => commit([{t: 'renB', y: 2026, kind: '저축', name: 'STOCK', to: '주식', months: [12]}]));
  await ev(() => commit([{t: 'tx', y: 2027, m: 2, act: 'set', tx: {id: 'T1', d: 3, kind: '저축', name: '주식', sub: '', amt: 1000, pay: '', memo: '', skip: false}}]));
  await ev(() => commit([{t: 'delB', y: 2026, kind: '저축', name: '주식', months: [12]}]));
  await ev(() => commit([{t: 'addB', y: 2026, kind: '변동비', name: '임시', months: [12]}])); await ev(() => commit([{t: 'delB', y: 2026, kind: '변동비', name: '임시', months: [12]}]));
  const m5 = await ev(() => ({ren: !!findBudget(S.years[2027], 1, '저축', '주식', 0), old: !!findBudget(S.years[2027], 1, '저축', 'STOCK', 0), keep: !!findBudget(S.years[2027], 2, '저축', '주식', 0), gone: !findBudget(S.years[2027], 1, '변동비', '임시', 0)}));
  if (!m5.ren || m5.old || !m5.keep || !m5.gone) P('이름 바꾸기·지우기 다음 해 ' + JSON.stringify(m5)); else OK('이름 바꾸기는 다음 해도, 지우기는 다음 해에 기록 없을 때만');
  // 다음 해가 없으면 아무것도 안 덧붙여요 + 금액 입력은 안 따라가요
  const n6 = await ev(() => { const before = JSON.stringify(S.years[2027].budget[12]); commit([{t: 'b', y: 2026, m: 12, kind: '변동비', name: '생활비', idx: 0, f: 'memo', v: 'x', o: ''}]); return before === JSON.stringify(S.years[2027].budget[12]); });
  if (!n6) P('메모가 다음 해로 따라감'); else OK('금액·메모 변경은 다음 해로 안 따라감');

  // 1월 '전월 불러오기': 작년 12월에만 있는 자산 항목도 만들고 잔액을 불러와요
  await ev(() => { const Y = S.years[2026]; Y.assets.push({big: '유동자산', mid: '은', small: '은통장', v: [...Array(11).fill(null), 200000]}); S.years[2026].assets.forEach(a => { if (a.v[11] == null) a.v[11] = 0; }); });
  await ev(() => { setYear(2027); S.month.asset = 1; loadPrevAsset(1); }); await wait(500);
  const ja = await ev(() => { const a = findAsset(S.years[2027], '유동자산', '은', '은통장'); return {has: !!a, val: a ? editAssetMonth.state.val.get(a) : null}; });
  if (!ja.has || ja.val !== 200000) P('1월 전월 불러오기 ' + JSON.stringify(ja)); else OK('1월 전월 불러오기: 작년 12월에만 있던 자산 항목도 만들고 잔액 불러옴');
  await ev(() => { closeEd(); setYear(2026); }); await wait(300);

  // ── 6) 예산: 이 달 앞날짜 거래까지 '쓴 돈'에, 고정비 '냈어요'는 오늘까지 낸 것으로 ──
  const b6 = await ev(() => { const Y = S.years[2026];
    commit([{t: 'cat', y: 2026, m: 12, kind: '고정비', name: '통신', subs: findBudget(Y, 12, '고정비', '통신', 0)?.subs || [], bud: 50000},
      {t: 'tx', y: 2026, m: 12, act: 'set', tx: {id: 'F31', d: 31, kind: '고정비', name: '통신', sub: '', amt: 50000, pay: '', memo: '', skip: false}}]);
    const bs = budState(2026, 12), r = bs.rows.find(x => x.it.name === '통신'); return {amt: r?.amt, paid: r?.paidAmt, spent: bs.spent}; });
  if (!(b6.amt >= 50000) || b6.paid !== 0) P('예산 앞날짜 거래 ' + JSON.stringify(b6)); else OK(`예산 쓴 돈에 12/31 거래 포함(${b6.amt}), 고정비 '냈어요'는 아직(오늘까지 ${b6.paid})`);
  // ── 10) 예산 화면 정확한 금액 ──
  await ev(() => { S.bview = 'bud'; go('budget'); render(); }); await wait(300);
  const b10 = await ev(() => document.querySelector('#view .bhero .big')?.textContent || '');
  if (!/\d{1,3}(,\d{3})+원|\d+원/.test(b10) || /만원/.test(b10)) P('예산 정확한 금액 ' + b10); else OK('예산 화면 금액이 원 단위로: ' + b10);
  // ── 3) 목표 계획: 시작 순자산 자동이면 첫 기록 달부터 ──
  const g3 = await ev(() => { const g = {...S.goal, planYear: 2026, planBase: null, planRate: 0.06, planSave: 2.4e7, target: 1e9};
    const a = planCurve(1e6, g), b = planCurve(1e6, g, ymIdx(2026, 11)); return {old: Math.round(a.at(ymIdx(2026, 12))), nw: Math.round(b.at(ymIdx(2026, 12)))}; });
  if (!(g3.nw < 4e6 && g3.old > 2e7)) P('목표 계획 시작 ' + JSON.stringify(g3)); else OK(`목표 계획: 11월 첫 기록이면 12월 계획값 ${g3.nw.toLocaleString()}원 (예전 ${g3.old.toLocaleString()}원)`);

  // ── 4) 예산 편집 소계 ──
  await ev(() => { S.year = 2026; S.month.budget = 12; openBudEdit(); }); await wait(500);
  const g0 = await ev(() => [...document.querySelectorAll('#ed [data-gs]')].map(e => e.dataset.gs + ':' + e.textContent));
  const inp = await ev(() => { const el = [...document.querySelectorAll('#ed .bin')].find(i => { const x = +i.dataset.x; return true; }); return el ? +el.dataset.x : null; });
  await p.fill(`#ed .bin[data-x="${inp}"]`, '777777'); await p.dispatchEvent(`#ed .bin[data-x="${inp}"]`, 'input'); await wait(200);
  const g1 = await ev(() => [...document.querySelectorAll('#ed [data-gs]')].map(e => e.dataset.gs + ':' + e.textContent));
  if (!g0.length || JSON.stringify(g0) === JSON.stringify(g1)) P('예산 소계 ' + JSON.stringify({g0, g1})); else OK(`예산 금액 고치면 소계도 바뀜 ${g0.join(' ')} → ${g1.join(' ')}`);
  await ev(() => closeEd()); await wait(300);

  // ── 5) 축 숫자 ──
  const ax = await ev(() => { const t = a => a.map(v => ({value: v})), f = a => a.map((v, i) => axisWon(v, i, t(a)));
    return [f([0, 5000, 10000, 15000, 20000]), f([100000, 105000, 110000]), f([0, 2500, 5000, 7500, 10000, 12500]), f([0, 5e7, 1e8, 1.5e8])]; });
  if (ax.some(L => new Set(L).size !== L.length) || ax[0][3] !== '1.5만') P('축 숫자 ' + JSON.stringify(ax)); else OK('축 숫자 겹침 없음: ' + ax.map(L => L.join('/')).join(' · '));

  // ── 6) 토스트 한 줄 ──
  const tl = await ev(async () => { toast('같은 이름의 항목이 이미 있어요'); await new Promise(r => setTimeout(r, 400)); const t = $('#toast'), cs = getComputedStyle(t); return {h: t.getBoundingClientRect().height, lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5, w: t.getBoundingClientRect().width}; });
  if (tl.h > tl.lh + 26) P('토스트 두 줄 ' + JSON.stringify(tl)); else OK(`짧은 토스트 한 줄 (폭 ${Math.round(tl.w)}px)`);
  const tl2 = await ev(async () => { toast('아직 시트에 저장하지 못한 기록이 있어요. 저장된 뒤 다시 시도해 주세요'); await new Promise(r => setTimeout(r, 400)); return {w: $('#toast').getBoundingClientRect().width, vw: innerWidth}; });
  if (tl2.w > tl2.vw * 0.9) P('긴 토스트 폭 ' + JSON.stringify(tl2)); else OK('긴 토스트는 화면 88% 안에서 줄바꿈');

  // ── 7) 바뀐 게 없는 새로고침도 '업데이트' 시각을 바꿔요 (12/1 #15) ──
  await p.reload(); await wait(600);   // 앞에서 syncGoogle을 막아 두었으니 새로 열어요
  const up = await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()), y = md.year; finishOb(); setYears({[y]: md}, {source: 'google'});
    S.gfiles = [{id: 'T15', name: '가계부_' + y, year: +y}]; S.meta.source = 'google'; S.meta.syncedAt = Date.now() - 3600e3; LS.set('meta', S.meta);
    const keep = [globalThis.gToken, globalThis.gDownload, globalThis.gWhoAmI]; S.guser = S.guser || 't@example.com';
    globalThis.gToken = async () => 'tok'; globalThis.gWhoAmI = async () => {}; globalThis.gDownload = async () => Object.assign(JSON.parse(JSON.stringify(md)), {__cached: true});
    const before = S.meta.syncedAt; let msg = ''; const t0 = globalThis.toast; globalThis.toast = m => { msg = m; };
    try { await syncGoogle(true); } finally { [globalThis.gToken, globalThis.gDownload, globalThis.gWhoAmI] = keep; globalThis.toast = t0; }
    return {moved: S.meta.syncedAt > before, saved: (LS.get('meta') || {}).syncedAt === S.meta.syncedAt, msg}; });
  if (!up.moved || !up.saved || up.msg !== '최신 데이터예요') P('바뀐 게 없는 새로고침 ' + JSON.stringify(up)); else OK("바뀐 게 없는 새로고침: '업데이트' 시각 갱신 + '최신 데이터예요'");

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
