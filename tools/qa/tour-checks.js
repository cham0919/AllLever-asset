// 12/15 점검: 앱 둘러보기(js/tour.js) + 예시 데이터 채우기(demoFill)
//   - 둘러보는 동안 예시 데이터를 보여 주되 내 데이터(기기 저장 LS 'years'·은퇴 설계 입력)는 그대로, 끝나면 내 데이터로
//   - 단계마다 밝힐 곳을 찾는지, '사용할 기능'에서 끈 탭은 건너뛰는지, 도중에 앱이 꺼져도 은퇴 설계 입력이 돌아오는지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/tour-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : ''));
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  // 내 데이터(표시 값을 넣은 이 기기 저장) + 내 은퇴 설계 입력
  const Y = await ev(async () => { await xlsxReady(); const y = new Date().getFullYear(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = y;
    md.assets[0].v = [111, null, null, null, null, null, null, null, null, null, null, null]; md.tx = {1: [{id: 'MINE1', d: 3, kind: '변동비', name: '생활비', sub: '', amt: 4321, pay: '', memo: '내 거래', skip: false}]};
    finishOb(); setYears({[y]: md}, {source: 'local'}); setYear(y); LS.set('retire2', {v: 2, mine: 'MARK'}); LS.set('retire', {mine: 'M1'}); return y; });
  await w(400);
  const before = await ev(() => localStorage.getItem(LSP + 'years'));
  chk(await ev(() => !!LS.get('tourAuto', 0) && navigator.webdriver), '처음 설정을 마치면 둘러보기 예약(자동 점검에서는 자동으로 띄우지 않음)');
  await w(600); chk(await ev(() => !TOUR.on && !document.querySelector('#tour')), '자동 점검(webdriver)에서는 자동 시작 안 함');
  // 예시 데이터 채우기
  const df = await ev(async () => { const y = new Date().getFullYear(), m = new Date().getMonth() + 1; const md = demoFill(parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()), y, m);
    return {year: md.year, tx: Array.from({length: 12}, (_, k) => (md.tx[k + 1] || []).length), a: md.assets.filter(a => a.v[0] != null).map(a => a.v.slice(0, m).every(v => v != null) && a.v.slice(m).every(v => v == null)), today: Math.max(0, ...(md.tx[m] || []).map(x => x.d)), d: new Date().getDate(), m}; });
  chk(df.tx.slice(0, df.m).every(n => n > 0) && df.tx.slice(df.m).every(n => n === 0), '예시 데이터: 1월~이번 달까지 매달 거래가 있고, 다음 달부터는 비어요', df.tx);
  chk(df.a.every(Boolean) && df.today <= df.d, '예시 데이터: 자산은 이번 달까지 매달 채우고, 이번 달 거래는 오늘까지', df);
  // 시작
  await ev(() => { go('budget'); }); await w(300);
  await ev(() => tourStart()); await w(1500);
  const s1 = await ev(() => ({on: TOUR.on, pill: document.querySelector('#tour .tr-pill')?.textContent, t: document.querySelector('#tour .tr-bub b')?.textContent, tab: S.tab, mine: (S.yAll[new Date().getFullYear()].tx[1] || []).some(x => x.id === 'MINE1'), status: getComputedStyle(document.querySelector('#status')).visibility, n: TOUR.steps.length, ad: typeof adWant === 'function' ? adWant() : null}));
  chk(s1.on && s1.pill === '예시 화면' && s1.t === '홈' && s1.tab === 'home', "시작: 홈부터, 맨 위 '예시 화면' 표시", s1);
  chk(!s1.mine && s1.status === 'hidden' && s1.ad == null, '둘러보는 동안 화면 뒤는 예시 데이터, 저장 상태 글자·광고 숨김', s1);
  chk(await ev(() => localStorage.getItem(LSP + 'years')) === before, '둘러보기를 시작해도 기기에 저장된 내 데이터는 그대로');
  const rb = await ev(() => ({rt2: LS.get('retire2', null), bak: LS.get('tourBak', null)}));
  chk(rb.bak?.rt?.retire2?.mine === 'MARK' && rb.rt2?.done === true, '은퇴 설계는 예시 결과로 잠깐 바꾸되, 내 입력은 먼저 따로 적어 둠', rb);
  // 둘러보는 동안 저장 시도는 막혀요
  await ev(() => { commit([{t: 'tx', y: new Date().getFullYear(), m: 1, act: 'add', tx: {id: 'TOURX', d: 1, kind: '변동비', name: '생활비', sub: '', amt: 1, pay: '', memo: '', skip: false}}]); saveYears(); applyReps(); assetAuto(); }); await w(300);
  chk(await ev(() => localStorage.getItem(LSP + 'years')) === before && await ev(() => !(S.queue || []).length), '둘러보는 동안 저장·반복 거래·자산 자동 입력이 내 데이터에 쓰지 않음');
  // 단계마다 밝힐 곳
  const seen = [];
  for (let k = 0; k < 20; k++){
    const st = await ev(() => { const h = document.querySelector('#tour .tr-hole'), r = h?.getBoundingClientRect(), s = TOUR.steps[TOUR.i]; return {i: TOUR.i, t: s?.t, tab: S.tab, hole: h && h.style.display !== 'none' && r.width > 10 && r.height > 10, tg: !!tourTarget(s.sel), last: !document.querySelector('#tour .tr-sk'), nx: document.querySelector('#tour .tr-nx')?.textContent}; });
    seen.push(st); if (!st.hole || !st.tg) P(`단계 ${st.i + 1} '${st.t}': 밝힐 곳을 찾지 못함 ` + JSON.stringify(st));
    if (st.last) break;
    await ev(() => document.querySelector('#tour .tr-nx').click()); await w(700);
  }
  chk(seen.map(s => s.t).join(',') === '홈,기록하기,가계부,예산,레포트,자산,목표,은퇴 설계,공유,설정' && seen.every(s => s.hole && s.tg), '10단계 모두 밝힐 곳을 찾아요(홈→기록하기→가계부→예산→레포트→자산→목표→은퇴 설계→공유→설정)', seen.map(s => s.t));
  chk(seen.at(-1).nx === '시작하기' && seen.at(-1).last, "마지막은 '시작하기'(건너뛰기 없음)", seen.at(-1));
  chk(await ev(() => !!document.querySelector('.slist #btnDemo + #btnTour')), "설정 › 정보: '예시 데이터로 보기' 바로 아래 '앱 둘러보기'");
  await ev(() => document.querySelector('#tour .tr-nx').click()); await w(700);
  const end = await ev(() => ({on: TOUR.on, el: !!document.querySelector('#tour'), mine: (S.yAll[new Date().getFullYear()].tx[1] || []).some(x => x.id === 'MINE1'), v0: S.yAll[new Date().getFullYear()].assets[0].v[0], rt2: LS.get('retire2', null), rt: LS.get('retire', null), bak: LS.get('tourBak', null), done: LS.get('tourDone', 0), tab: S.tab, body: document.body.classList.contains('tour')}));
  chk(!end.on && !end.el && !end.body && end.mine && end.v0 === 111, '시작하기: 둘러보기를 닫고 내 데이터로 돌아옴', end);
  chk(end.rt2?.mine === 'MARK' && end.rt?.mine === 'M1' && end.bak == null && end.done === 1, '은퇴 설계 입력도 원래대로, 적어 둔 것은 지움', end);
  chk(end.tab === 'settings' || end.tab === 'home', '끝나면 홈(설정에서 열었으면 설정)으로', end.tab);
  chk(await ev(() => localStorage.getItem(LSP + 'years')) === before, '끝난 뒤에도 기기에 저장된 내 데이터는 그대로');
  // 건너뛰기
  await ev(() => tourStart()); await w(1500); await ev(() => document.querySelector('#tour .tr-nx').click()); await w(700);
  await ev(() => document.querySelector('#tour .tr-sk').click()); await w(600);
  chk(await ev(() => !TOUR.on && !document.querySelector('#tour') && (S.yAll[new Date().getFullYear()].tx[1] || []).some(x => x.id === 'MINE1') && LS.get('retire2', null)?.mine === 'MARK'), '건너뛰기: 바로 내 데이터로');
  // Esc(안드로이드 뒤로와 같은 그만 보기)
  await ev(() => tourStart()); await w(1500); await p.keyboard.press('Escape'); await w(500);
  chk(await ev(() => !TOUR.on && !document.querySelector('#tour')), 'Esc로 그만 보기');
  // 도중에 앱이 꺼졌다 켜짐
  await ev(() => tourStart()); await w(1500);
  await p.reload(); await w(1500);
  const rc = await ev(() => ({on: typeof TOUR !== 'undefined' && TOUR.on, rt2: LS.get('retire2', null), bak: LS.get('tourBak', null), mine: (S.yAll?.[new Date().getFullYear()]?.tx?.[1] || []).some(x => x.id === 'MINE1')}));
  chk(!rc.on && rc.rt2?.mine === 'MARK' && rc.bak == null && rc.mine, '둘러보는 도중 앱이 꺼졌다 켜지면: 내 데이터·은퇴 설계 입력 그대로', rc);
  // '사용할 기능'에서 자산·목표를 끄면 그 단계는 빠져요
  const off = await ev(() => { const u = {...S.use}; S.use.asset = false; const t = tourStepsOn().map(s => s.t); S.use = u; return t; });
  chk(!off.includes('자산') && !off.includes('목표') && !off.includes('은퇴 설계') && off.includes('홈'), "'사용할 기능'에서 끈 탭은 둘러보기에서도 빠짐", off);
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
