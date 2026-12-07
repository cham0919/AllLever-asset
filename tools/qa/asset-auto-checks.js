// 12/7 점검: 자산 자동 입력 (js/asset-auto.js)
//   1일 빈 칸 채우기 · 반복 날짜가 지나면 연결 자산 맞추기 · 직접 입력은 그대로 · 지난달을 고치면 자동 칸이 따라감
//   0원·숨긴 항목 · 아직 오지 않은 달 '예상'(시트에 안 씀) · 미래 달 입력 허용 · '자동 입력 N개 포함' 표시
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/asset-auto-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-03-20T10:00:00+09:00'));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  const at = async (iso) => { await p.clock.setFixedTime(new Date(iso)); await ev(() => assetAuto()); await w(300); };
  const v = (m, n) => ev(([m, n]) => { const a = S.yAll[2026].assets.find(x => x.small === n); return a.v[m - 1]; }, [m, n]);
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  // 예시 데이터(1~3월 잔액) · 4~12월 반복 '주담대 상환' 65만원(25일) → 주택담보대출과 연결
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    for (let m = 1; m <= 12; m++) md.tx[m] = (md.tx[m] || []).filter(t => !/^R/.test(t.id)); for (let m = 1; m <= 12; m++) md.reps[m] = [];
    const it = md.budget[4].find(i => i.kind === '저축');
    for (let m = 4; m <= 12; m++) md.reps[m] = [{day: 25, kind: '저축', name: it.name, sub: '', amt: 650000, pay: '', memo: '주담대 상환'}];
    finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026); });
  await w(300);
  await ev(() => { const r = S.yAll[2026].reps[4][0]; repLinkSet(2026, r, S.yAll[2026].assets.find(a => a.small === '주택담보대출')); applyReps(); });
  await w(900);
  chk(await v(4, '주택담보대출') == null && await v(4, '현금') == null, '3/20: 아직 4월이 아니면 4월 칸은 비워 둬요');

  await at('2026-04-26T10:00:00+09:00');
  const a4 = await ev(() => S.yAll[2026].assets.filter(a => !isHidA(2026, a)).map(a => [a.small, a.v[2], a.v[3]]));
  chk(a4.every(([n, p3, v4]) => n === '주택담보대출' ? v4 === p3 - 650000 : v4 === p3), '4/26: 4월 빈 칸을 3월 잔액으로 채우고, 25일이 지난 주담대는 65만원 줄여요', a4);
  chk(await ev(() => aaCount(2026, 4)) === a4.length, "'자동' 칸 수 = 채운 항목 수", await ev(() => aaCount(2026, 4)));
  chk((await ev(() => { go('asset'); S.month.asset = 4; render(); return document.querySelector('#view .hero .label').textContent; })).includes(`자동 입력 ${a4.length}개 포함`), "자산 탭 순자산 카드에 '자동 입력 N개 포함'");
  await ev(() => assetAuto()); await w(300);
  chk(await v(4, '주택담보대출') === 298700000 - 650000, '다시 돌려도 두 번 빼지 않아요');

  // 직접 입력은 그대로
  await ev(() => commit([{t: 'a', y: 2026, m: 4, big: '유동자산', mid: '투자', small: '주식계좌1', idx: 0, v: 81000000, o: null}], true)); await w(800);
  chk(await v(4, '주식계좌1') === 81000000 && !(await ev(() => aaIsAuto(2026, 4, S.yAll[2026].assets.find(a => a.small === '주식계좌1')))), "직접 입력한 칸은 '직접'으로 남아요");
  // 지난달을 고치면 자동 칸이 따라가요
  await ev(() => commit([{t: 'a', y: 2026, m: 3, big: '유동자산', mid: '저축', small: '비상금', idx: 0, v: 6000000, o: 5000000}], true)); await w(900);
  chk(await v(4, '비상금') === 6000000, '3월 비상금을 고치면 4월 자동 칸도 따라가요', await v(4, '비상금'));
  chk(await v(4, '주식계좌1') === 81000000, '직접 입력한 4월 주식계좌1은 그대로');
  // 0원 입력 → 그 달은 직접, 다음 달은 0에서 자동
  await ev(() => commit([{t: 'a', y: 2026, m: 4, big: '부채', mid: '대출', small: '기타대출', idx: 0, v: 0, o: 19000000}], true)); await w(800);
  chk(await v(4, '기타대출') === 0, '0원으로 입력하면 0원 그대로');

  // 5월: 1일에 채우고, 반복 날짜(25일) 전에는 그대로
  await at('2026-05-10T10:00:00+09:00');
  chk(await v(5, '주택담보대출') === await v(4, '주택담보대출') && await v(5, '기타대출') === 0 && await v(5, '주식계좌1') === 81000000, '5/10: 지난달 값(직접 입력한 값·0원 포함)에서 다시 자동, 25일 전이라 주담대는 그대로');
  await at('2026-05-26T10:00:00+09:00');
  chk(await v(5, '주택담보대출') === await v(4, '주택담보대출') - 650000, '5/26: 25일이 지나면 주담대 자동 칸을 65만원 줄여요');
  // 숨긴 항목은 채우지 않아요
  await ev(() => hideA(2026, S.yAll[2026].assets.find(a => a.small === '포인트'), true));
  await at('2026-06-02T10:00:00+09:00');
  chk(await v(6, '포인트') == null && await v(6, '현금') === await v(5, '현금'), '6/2: 숨긴 항목은 채우지 않아요');
  // 반복 금액을 바꾸면(그 달 거래) 자동 칸도 맞춰요
  await at('2026-06-26T10:00:00+09:00');
  const tid = await ev(() => S.yAll[2026].tx[6].find(t => /^R/.test(t.id)).id);
  await ev(id => { const t = S.yAll[2026].tx[6].find(x => x.id === id); commit([{t: 'tx', y: 2026, m: 6, act: 'set', tx: {...t, amt: 1000000}}], true); }, tid); await w(900);
  chk(await v(6, '주택담보대출') === await v(5, '주택담보대출') - 1000000, '6월 상환 거래를 100만원으로 고치면 자동 칸도 100만원만큼', [await v(5, '주택담보대출'), await v(6, '주택담보대출')]);

  // 아직 오지 않은 달: 시트에 쓰지 않고 '예상'
  chk(await v(7, '주택담보대출') == null, '7월(아직 안 옴)은 시트에 쓰지 않아요');
  const pj = await ev(() => { go('asset'); S.month.asset = 8; render(); ACARRY = {y: 2026, m: 8}; const r = aMonth(8); const a = S.years[2026].assets.find(x => x.small === '주택담보대출'); const o = [r.proj, r.val(a)]; ACARRY = null; return [...o, document.querySelector('#view .hero .label').innerHTML]; });
  chk(pj[0] === true && pj[1] === await v(6, '주택담보대출') - 650000 * 2 && /ptag/.test(pj[2]), "8월 보기: '예상' 표시 + 7·8월 상환액만큼 줄인 값", pj);
  // 미래 달 입력 허용
  await ev(() => { closeEd?.(); editAssetMonth(9); }); await w(600);
  chk(await ev(() => /9월 말 잔액/.test(document.querySelector('#ed h4')?.textContent || '')), '아직 오지 않은 달도 잔액 입력 화면이 열려요');
  await ev(() => closeEd()); await w(400);
  // 미리 입력한 미래 달은 그 달이 와도 그대로
  await ev(() => commit([{t: 'a', y: 2026, m: 8, big: '유동자산', mid: '저축', small: '현금', idx: 0, v: 99990000, o: null}], true)); await w(700);
  await at('2026-08-03T10:00:00+09:00');
  chk(await v(8, '현금') === 99990000 && await v(7, '현금') === await v(6, '현금'), '8월에 미리 입력한 값은 8월이 와도 그대로(빈 7월은 채워요)');
  // 해가 바뀌면: 다음 해 시트가 있을 때만 1월을 채워요(지난해 12월 값에서)
  await at('2027-01-03T10:00:00+09:00');
  chk(await v(12, '현금') === await v(8, '현금'), '12월까지 채운 뒤 2027 시트가 없으면 거기서 멈춰요');
  await ev(() => { const y = JSON.parse(JSON.stringify(S.yAll[2026])); y.year = 2027; y.assets.forEach(a => { a.v = Array(12).fill(null); }); for (let m = 1; m <= 12; m++){ y.tx[m] = []; y.reps[m] = []; } S.yAll[2027] = y; saveYears(); scopeRefresh(); });
  await at('2027-01-03T10:00:00+09:00');
  chk(await ev(() => S.yAll[2027].assets.find(a => a.small === '현금').v[0]) === await v(12, '현금'), '2027 시트가 생기면 1월을 2026년 12월 잔액으로 채워요');
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close();
  console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
