// 12/3 저녁 갤럭시 폰 링크 전체 테스트에서 고친 것 점검
//   · 자산 상세: 빈 달을 0원으로 비교하지 않음 · 개인 시트가 비어 있어도 공유/개인 보기 나눔 · 같은 연도에 못 읽는 시트가 있어도 읽을 수 있는 시트로 입력
//   · 한 달 기준이 다음 해 시트로 넘어가면 가계부만 그 해로(자산 탭은 그대로) · 반복 거래는 이번 달부터 바꿈
//   · 엑셀 가져오기 '양식이 아니에요' 문구 · 공유 화면 시트 이름은 이름 단위로 줄바꿈 · 큰 글씨에서 금액 한 줄
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1203c-checks.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 360, height: 740}});
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-03T21:00:00+09:00'));
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  const boot = () => ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    const y27 = JSON.parse(JSON.stringify(md)); y27.year = 2027; for (const m in y27.tx || {}) y27.tx[m] = []; for (const m in y27.reps || {}) y27.reps[m] = [];
    finishOb(); S.gfiles = []; setPeriod({day: 1, hol: false}); setYears({2026: md, 2027: y27}, {source: 'local'}); setYear(2026); go('home'); render(); });
  await boot(); await p.waitForTimeout(300);

  // 1) 자산 상세: 12월에 처음 넣은 값은 '11월 0원'·'1월부터 0원'으로 비교하지 않아요
  const ad = await ev(() => { const A = S.years[2026].assets; for (const a of A) a.v = a.v.map((v, i) => i === 11 ? v : null);
    S.month.asset = 12; go('asset'); const big = A.find(a => a.v[11])?.big, mid = A.find(a => a.v[11])?.mid; openMidDetail(big, mid);
    const t = document.querySelector('#ed').innerText; closeEd(); return t; });
  if (/1월부터|11월 0원/.test(ad)) P('자산 상세 빈 달 비교 ' + ad.slice(0, 120)); else OK("자산 상세: 첫 기록 달에 '1월부터 0원'·'11월 0원' 없음");
  await boot();

  // 2) 개인 시트가 연결돼 있고 비어 있어도 '개인' 보기에는 공유 거래가 안 보여요
  const sc = await ev(() => { const g0 = S.gfiles, src0 = S.meta.source; S.meta.source = 'google';   // 구글 + 개인 시트 연결 → shareOn
    S.gfiles = [{id: 'P2026', name: '가계부_2026_개인', year: 2026, kind: 'p', mime: MIME_SHEET}];
    const mm = [1,2,3,4,5,6,7,8,9,10,11,12].find(m => (S.yAll[2026].tx[m] || []).length) || 1;
    S.scope = 'p'; scopeRefresh(); const n = (S.years[2026].tx[mm] || []).length, all = (S.yAll[2026].tx[mm] || []).length;
    const on = S.shareOn; S.scope = 'all'; S.meta.source = src0; S.gfiles = g0; scopeRefresh(); return {n, all, on}; });
  if (!sc.on || sc.n !== 0 || !sc.all) P('빈 개인 시트 보기 ' + JSON.stringify(sc)); else OK(`빈 개인 시트: '개인' 보기 거래 0건(함께 보기 ${sc.all}건)`);

  // 3) 같은 연도에 휴지통 시트(gone)와 공유받은 시트가 같이 있으면 읽을 수 있는 시트로 판단해요
  const gf = await ev(() => { const g0 = S.gfiles; S.gfiles = [{id: 'OLD', year: 2026, gone: true, mime: MIME_SHEET}, {id: 'JOIN', year: 2026, mime: MIME_SHEET}];
    const r = gfileOf(2026)?.id; S.gfiles = g0; return r; });
  if (gf !== 'JOIN') P('같은 연도 시트 고르기 ' + gf); else OK('같은 연도에 휴지통 시트가 있어도 읽을 수 있는 시트를 골라요');

  // 4) 한 달 기준 2일(12/3 → 2027년 1월): 가계부 2027년 1월, 자산 탭도 같은 달(12/4: 가계부·자산 같은 달)
  const pd = await ev(() => { const s = () => `${S.tab}:${S.year}:${S.tab === 'asset' ? S.month.asset : S.month.budget}`, o = [];
    go('asset'); o.push(s()); setPeriod({day: 2, hol: false}); periodChanged(); go('budget'); o.push(s()); go('asset'); o.push(s()); go('budget'); o.push(s());
    go('home'); document.querySelector('[data-act=homeLedger]')?.click(); o.push(s()); go('budget'); shift(-1); o.push(s()); go('asset'); o.push(s());
    setPeriod({day: 1, hol: false}); periodChanged(); go('budget'); o.push(s()); return o; });
  // 12/4: 기간 이름이 더 많이 든 달로 바뀌어 시작일 2일이면 12.2~1.1 = 12월 → 12/3은 2026년 12월(다음 해로 안 넘어가요)
  const want = ['asset:2026:12', 'budget:2026:12', 'asset:2026:12', 'budget:2026:12', 'budget:2026:12', 'budget:2026:11', 'asset:2026:11', 'budget:2026:12'];
  if (pd.join() !== want.join()) P('한 달 기준 연도 ' + pd.join(' → ')); else OK('한 달 기준 2일: 12/3은 2026년 12월(더 많이 든 달) · 가계부·자산 같은 달 · 달을 되돌리면 둘 다 11월');
  await boot();

  // 5) 반복 거래: 9월을 보며 고쳐도 지난달(9·10월)은 그대로, 이번 달(12월)부터
  await p.clock.setFixedTime(new Date('2026-11-10T12:00:00+09:00'));
  const rp = await ev(async () => { go('budget'); S.month.budget = 9; render(); const r0 = (S.years[2026].reps[9] || [])[0]; if (!r0) return null; const id0 = repId(r0);
    editRep(0, true); await new Promise(r => setTimeout(r, 300)); const a = document.querySelector('#ed #rpAmt'); a.value = '77777'; a.dispatchEvent(new Event('input', {bubbles: true}));
    document.querySelector('#ed #edSave').click(); await new Promise(r => setTimeout(r, 400));
    return [9, 10, 11, 12].map(m => ((S.years[2026].reps[m] || []).find(x => repId(x) === id0) || {}).amt); });
  if (!rp || rp[0] === 77777 || rp[1] === 77777 || rp[2] !== 77777 || rp[3] !== 77777) P('반복 거래 이번 달부터 ' + JSON.stringify(rp)); else OK('반복 거래를 지난달(9월)에서 고쳐도 9·10월은 그대로, 11·12월부터 바뀜');
  await p.clock.setFixedTime(new Date('2026-12-03T21:00:00+09:00'));

  // 6) 엑셀 가져오기: 머니머슬 양식이 아니면 시트 이름 대신 쉬운 말
  const sh = fs.readFileSync('js/shell.js', 'utf8');
  if (!/머니머슬 양식 엑셀이 아니라서 읽지 못했어요/.test(sh)) P('가져오기 문구'); else OK("엑셀 가져오기: '머니머슬 양식 엑셀이 아니라서 읽지 못했어요'");

  // 7) 공유 화면 시트 이름: 이름 가운데서 줄이 바뀌지 않게, 이름은 화면용으로 이스케이프
  const nb = await ev(() => nbName('가계부_2026_<b>개인'));
  if (!/white-space:nowrap/.test(nb) || /<b>/.test(nb)) P('시트 이름 줄바꿈 ' + nb); else OK('공유 화면 시트 이름: 이름 단위로만 줄바꿈 · 이름은 이스케이프');

  // 8) 큰 글씨(1.6배): 홈 순자산·지출/저축 금액이 두 줄로 나뉘거나 겹치지 않아요
  await boot(); await p.setViewportSize({width: 360, height: 780});
  const bf = await ev(async () => { S.unit = 'full'; document.querySelectorAll('#view *').forEach(() => {}); go('home'); render();
    document.documentElement.style.setProperty('zoom', '1'); const big = document.querySelector('.hnet .big'); if (!big) return 'no-hnet';
    big.style.fontSize = (parseFloat(getComputedStyle(big).fontSize) * 1.6) + 'px'; fitNums(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const lh = big.getBoundingClientRect().height, fs = parseFloat(big.style.fontSize || getComputedStyle(big).fontSize);
    return {one: lh < fs * 1.6 + 4, over: big.scrollWidth > big.clientWidth + 1}; });
  if (bf === 'no-hnet' || !bf.one || bf.over) P('큰 글씨 순자산 ' + JSON.stringify(bf)); else OK('큰 글씨: 홈 순자산이 한 줄에 들어가요(넘치면 글자를 줄임)');

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  OKS.forEach(m => console.log('✓ ' + m)); PR.forEach(m => console.log('✗ ' + m));
  console.log(PR.length ? `\n${PR.length}개 문제` : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
