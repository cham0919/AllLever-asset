// 12/18 점검: 매일 움직이는 순자산 (js/holdings.js · sheet-*.js '보유 종목' 탭)
//   잔액 입력: 전월 금액·원금 줄 없음 · 투자 항목은 누르면 아래 창 [금액 | 주식 수] · 종목 추가(코드 → 찾기 → 이름·수량) · 저장 작업
//   시세 받기 → 이번 달 잔액 맞추기 · 홈 '오늘 순자산' · 금액으로 되돌리기 · 앱만 사용하기는 주식 수 없음 · 시트 쓰기(holdWrite) 줄 계산
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/hold-checks.js [--shots]
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html', SHOTS = process.argv.includes('--shots');
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, serviceWorkers: 'block'}); const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-18T15:30:00+09:00'));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.route('**/notices*.json', r => r.abort());
  // 한글 이름 파일(krx-names 브랜치) 가짜: 삼성전자(코스피)·에코프로비엠(코스닥)·KODEX(ETF)
  const KRN = {at: '20261217', src: 'x', n: Object.assign({'005930': ['삼성전자', 'K'], '247540': ['에코프로비엠', 'Q'], '379810': ['KODEX 미국나스닥100', 'E']},
    Object.fromEntries(Array.from({length: 200}, (_, i) => [String(500000 + i), ['종목' + i, 'K']])))};
  let krnHits = 0; await p.route('**/krx-names.json', r => { krnHits++; r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(KRN)}); });
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(600);
  // 구글 시트 연결처럼: 파일 하나 · 토큰·시트 요청은 가짜(시세 값은 12/18 테스트 시트에서 실제로 받은 값)
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    finishOb(); LS.del('tourAuto'); S.gfiles = [{id: 'F1', name: '가계부_2026', year: 2026, kind: 's'}];
    setYears({2026: md}, {source: 'google'}); setYear(2026); if (typeof AD !== 'undefined') AD.closed = true;
    window.__q = []; window.flushQueue = async () => {}; window.gToken = async () => 'T';
    window.__px = {'KRX:005930': {name: 'Samsung Electronics Co Ltd', p: 176300, cur: 'KRW'}, 'QQQ': {name: 'Invesco QQQ Trust, Series 1', p: 667.39, cur: 'USD'}, 'CURRENCY:USDKRW': {name: '', p: 1340.885, cur: ''}};
    window.__probe0 = holdProbe; window.holdProbe = async (id, codes) => { window.__probe = codes; return codes.map(c => window.__px[c] ? {code: c, ...window.__px[c]} : null); };
  });
  await w(300);
  const A = n => ev(n => { const a = S.yAll[2026].assets.find(x => x.small === n); return a && {v: a.v.slice(), hold: a.hold || null, p: a.p ? a.p.slice() : null}; }, n);

  // 1) 잔액 입력 목록
  await ev(() => { go('asset'); editAssetMonth(12, '유동자산'); }); await w(500);
  const L = await ev(() => ({sub: document.querySelectorAll('#ed .fr[data-k] .fsub').length, prin: document.querySelectorAll('#ed .fprin, #ed .fr[data-pk]').length,
    inv: [...document.querySelectorAll('#ed .fr.itap')].map(r => [r.querySelector('.an').textContent.trim(), r.querySelector('input').readOnly]),
    cash: document.querySelector('#ed .fr[data-k]:not(.itap) input')?.readOnly}));
  chk(L.sub === 0, '잔액 입력: 지난달 금액 줄이 없어요', L.sub);
  chk(L.prin === 0, '잔액 입력: 원금 줄이 목록에 없어요(아래 창 안으로)', L.prin);
  chk(L.inv.length >= 2 && L.inv.every(x => x[1]), '투자 항목 금액 칸은 누르는 칸(키보드 안 뜸)', L.inv);
  chk(L.cash === false, '현금 항목은 그대로 칸에서 바로 입력', L.cash);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/h_list.png'});

  // 2) 아래 창: 금액 모드
  const tap = n => ev(n => [...document.querySelectorAll('#ed .fr.itap')].find(r => r.querySelector('.an').textContent.includes(n)).querySelector('input').click(), n);
  await tap('주식계좌1'); await w(400);
  const S1 = await ev(() => ({open: !!document.querySelector('.psh.hsh'), title: document.querySelector('.psh.hsh .psh-t')?.textContent, seg: [...document.querySelectorAll('#hvSeg button')].map(b => [b.textContent, b.classList.contains('on')]),
    amt: !!document.querySelector('#hvAmt'), prin: !!document.querySelector('#hvPrin')}));
  chk(S1.open && S1.title === '주식계좌1', '투자 항목을 누르면 그 항목 아래 창', S1);
  chk(JSON.stringify(S1.seg) === JSON.stringify([['금액', true], ['종목', false]]), '[금액 | 종목], 처음은 금액', S1.seg);
  chk(S1.amt && S1.prin, '금액 모드: 잔액 칸 + 원금 칸', S1);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/h_amt.png'});
  // 금액 모드에서 원금만 바꾸고 확인 → 목록 '바뀜'
  await ev(() => { const i = document.querySelector('#hvPrin'); i.value = '82,000,000'; i.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#hvOk').click(); }); await w(400);
  chk(await ev(() => !document.querySelector('.psh.hsh') && [...document.querySelectorAll('#ed .fr.itap')].find(r => r.textContent.includes('주식계좌1')).classList.contains('edited')), '원금을 바꾸면 목록 줄에 바뀜 표시');

  // 3) 주식 수: 종목 추가(12/18 검색 아래 창 → 수량) · 줄 모양 A안
  await tap('주식계좌1'); await w(400);
  await ev(() => document.querySelector('#hvSeg button[data-v="s"]').click()); await w(300);
  const S2 = await ev(() => ({add: document.querySelector('#hvAdd')?.textContent, rows: document.querySelectorAll('.hsh .hr[data-i]').length, cash: !!document.querySelector('#hvCash'), prin: document.querySelector('#hvPrin')?.value,
    seg: [getComputedStyle(document.querySelector('.hsh .eseg')).backgroundColor, getComputedStyle(document.querySelector('.psh.hsh')).backgroundColor]}));
  chk(S2.add === '+ 종목' && S2.rows === 0 && S2.cash, "주식 수: '+ 종목'·예수금 줄", S2);
  chk(S2.prin === '82,000,000', '주식 수로 바꿔도 원금 칸은 그대로', S2.prin);
  chk(S2.seg[0] !== S2.seg[1], '옵션란 바탕이 창 바탕과 달라요', S2.seg);
  const top = () => document.querySelector('.dlg-bg:last-child');
  const find = async (q) => { await ev(() => document.querySelector('#hvAdd').click()); await w(350); await p.fill('#hsQ', q); await w(250);
    return ev(() => ({open: !!document.querySelector('.psh.hsch'), rows: [...document.querySelectorAll('#hsL .sr')].map(b => [b.querySelector('b').textContent, b.querySelector('small')?.textContent || '', b.querySelector('em')?.textContent || '']), none: document.querySelector('#hsL .sr0')?.textContent || ''})); };
  const qty = async v => { await p.fill('#hcQty', v); await ev(() => document.querySelector('.dlg-bg:last-child .dlg-o').click()); await w(400); };
  const f1 = await find('삼성');
  chk(f1.open && f1.rows[1] && f1.rows[1][0] === '삼성전자' && f1.rows[1][1] === '005930' && f1.rows[1][2] === '코스피', "'+ 종목' → 아래 창에서 이름으로 찾기(이름·코드·시장)", f1);
  chk(await ev(() => document.querySelector('#hsL .sr:not([data-m]) mark')?.textContent) === '삼성', '찾은 글자 표시');
  chk(f1.rows[0][0] === '삼성' && f1.rows[0][2] === '직접 등록' && f1.rows.filter(r => r[2] === '직접 등록').length === 1, "찾은 종목이 있어도 맨 위에 '직접 등록' 한 줄", f1.rows[0]);
  await ev(() => { const f = window.holdProbe; window.__slow = f; window.holdProbe = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return f(...a); }; });
  await ev(() => document.querySelector('#hsL .sr:not([data-m])').click()); await w(200);
  chk(await ev(() => !!document.querySelector('#hcQty')), '국내 목록 종목은 고르자마자 수량 창(찾기는 그동안 뒤에서)');
  await w(1500); await ev(() => { window.holdProbe = window.__slow; });
  chk(JSON.stringify(await ev(() => window.__probe)) === JSON.stringify(['KRX:005930', 'CURRENCY:USDKRW']), '고르면 그 종목만 시트에서 찾고(원달러 함께)', await ev(() => window.__probe));
  const qd = await ev(() => ({t: document.querySelector('.dlg-bg:last-child .dlg-t')?.textContent, name: !!document.querySelector('#hcName'), qty: !!document.querySelector('#hcQty')}));
  chk(qd.t === '삼성전자' && qd.qty && !qd.name, '고른 뒤에는 수량만', qd);
  await qty('10');
  chk(await ev(() => !document.querySelector('.psh.hsch')), '추가하면 찾기 창이 닫혀요');
  // 12/21 코인: 검색 → 수량(개) → 줄(원화) → 지우고 다음 시험으로
  await ev(() => { window.__px['CURRENCY:BTCKRW'] = {name: '', p: 63481797, cur: ''}; });
  const fc = await find('비트');
  chk(fc.rows[0]?.[2] === '직접 등록' && fc.rows[1]?.[0] === '비트코인' && fc.rows[1][1] === 'BTC' && fc.rows[1][2] === '코인', "'비트' → 직접 등록 아래 '비트코인 · BTC · 코인'", fc.rows.slice(0, 3));
  chk((await ev(async () => { const i = document.querySelector('#hsQ'); i.value = 'eth'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 100)); return [...document.querySelectorAll('#hsL .sr[data-c^="CURRENCY:"]')].map(b => b.dataset.c); })).join() === 'CURRENCY:ETHKRW', "영문 약자 'eth'로도 찾아요");
  await ev(() => { const i = document.querySelector('#hsQ'); i.value = '비트'; i.dispatchEvent(new Event('input')); });
  await ev(() => document.querySelector('#hsL .sr[data-c="CURRENCY:BTCKRW"]').click()); await w(300);
  const cq = await ev(() => ({t: document.querySelector('.dlg-bg:last-child .dlg-t')?.textContent, u: document.querySelector('.dlg-bg:last-child .pf-qty span')?.textContent}));
  chk(cq.t === '비트코인' && cq.u === '개', '코인 수량 창: 이름 · 단위 개', cq);
  await qty('0.0523');
  const cr = await ev(() => [...document.querySelectorAll('.hsh .hr[data-i]')].find(x => x.textContent.includes('비트코인'))?.innerText.replace(/\s+/g, ' '));
  chk(/0\.0523개 · 63,481,797원/.test(cr || '') && /3,320,098/.test(cr || ''), '코인 줄: 0.0523개 · 원화 현재가 · 평가액(통화 값이 안 와도 원화로)', cr);
  chk(JSON.stringify(await ev(() => window.__probe)) === JSON.stringify(['CURRENCY:BTCKRW']), '코인은 원달러 없이 그 코인만 찾아요', await ev(() => window.__probe));
  await ev(() => [...document.querySelectorAll('.hsh .hr[data-i]')].find(x => x.textContent.includes('비트코인')).click()); await w(350);
  chk(await ev(() => document.querySelector('.dlg-bg:last-child .pf-qty span')?.textContent) === '개', '코인 줄 고치기도 단위 개');
  await ev(() => document.querySelector('.dlg-bg:last-child .pf-x').click()); await w(350);
  await ev(() => document.querySelector('.dlg-bg:last-child .dlg-o').click()); await w(350);
  chk(await ev(() => ![...document.querySelectorAll('.hsh .hr[data-i]')].some(x => x.textContent.includes('비트코인'))), '코인 줄 삭제');
  const CF = await ev(() => ({f: holdF(5), np: holdRows([['유동자산', '투자', '계좌', 'CURRENCY:ETHKRW', '이더리움', 1.2, '', 'KRW', 1, '', '']]), coin: HOLD_COIN('CURRENCY:DOGEKRW')}));
  chk(/LEFT\(\$D5,9\)="CURRENCY:",RIGHT\(\$D5,3\)/.test(CF.f[1]) && /LEFT\(\$D5,9\)="CURRENCY:",""/.test(CF.f[4]), '시트 수식: 코인은 통화 = 코드 끝 세 글자, 전일 종가 없음', CF.f);
  chk(Object.values(CF.np)[0].rows[0].np === true && CF.coin === null, "시트에서 시세가 안 오면 '시세 없음' 표시 대상 · 후보에 없는 코인(도지)은 코인으로 보지 않음", CF);
  const f2 = await find('qqq');
  chk(f2.rows.length === 2 && f2.rows[0][2] === '직접 등록' && f2.rows[1][0] === 'QQQ', '해외: 맨 위 직접 등록 + 티커 한 줄', f2);
  await w(500);
  chk(await ev(() => document.querySelector('#hsL .sr:not([data-m]) small').textContent) === 'Invesco QQQ Trust, Series 1' && await ev(() => document.querySelector('#hsL .sr:not([data-m]) em').textContent) === '선택', '해외: 입력을 멈추면 바로 찾아 이름을 보여 줘요(누르기 전에)');
  await ev(() => { window.__probeN = 0; const f = window.holdProbe; window.holdProbe = async (...a) => { window.__probeN++; return f(...a); }; });
  await ev(() => document.querySelector('#hsL .sr:not([data-m])').click()); await w(300);
  chk(await ev(() => !!document.querySelector('#hcQty') && window.__probeN === 0), '누르면 바로 수량 창(미리 찾은 결과를 다시 쓰고 또 찾지 않아요)');
  await qty('2.5');
  await ev(() => document.querySelector('#hvCash').click()); await w(300); await p.fill('#hcCash', '320,000'); await ev(() => document.querySelector('.dlg-bg:last-child .dlg-o').click()); await w(400);
  const want = 10 * 176300 + Math.round(2.5 * 667.39 * 1340.885) + 320000;
  const S3 = await ev(() => ({rows: [...document.querySelectorAll('.hsh .hr[data-i]')].map(r => [r.querySelector('.hl b').textContent, r.querySelector('.hl small').textContent, r.querySelector('.hv').textContent]),
    cash: document.querySelector('#hvCash .hv').textContent, tot: document.querySelector('#hvTot').textContent, inputs: document.querySelectorAll('.hsh .hlist input').length}));
  chk(JSON.stringify(S3.rows) === JSON.stringify([['삼성전자', '10주 · 176,300원', '1,763,000원'], ['QQQ', '2.5주 · $667.39', Math.round(2.5 * 667.39 * 1340.885).toLocaleString('ko-KR') + '원']]), '줄(A안): 이름 · 수량·현재가 / 오른쪽 평가액', S3.rows);
  chk(S3.inputs === 0 && S3.cash === '320,000원', '목록에는 입력 칸이 없어요(누르면 고치기) · 예수금', S3);
  chk(S3.tot === want.toLocaleString('ko-KR') + '원', '평가액 합계 = 수량 × 현재가 × 환율 + 예수금', [S3.tot, want]);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/h_stock.png'});
  // 같은 종목 두 번 · 수식 같은 글 · 못 찾는 코드
  await find('005930'); await ev(() => document.querySelector('#hsL .sr:not([data-m])').click()); await w(300);
  chk(await ev(() => !document.querySelector('#hcQty') && !!document.querySelector('.psh.hsch')), '이미 있는 종목은 다시 못 넣어요');
  await ev(() => { window.__probe = null; }); await p.fill('#hsQ', '=IMPORTXML("x")'); await w(250);
  chk(await ev(() => !document.querySelector('#hsL .sr[data-c], #hsL .sr[data-q]') && window.__probe === null), '수식처럼 보이는 글은 찾지도, 시트에 보내지도 않아요');
  await p.fill('#hsQ', 'ZZZZZZ'); await w(250); await ev(() => document.querySelector('#hsL .sr:not([data-m])').click()); await w(500);
  chk(await ev(() => !document.querySelector('#hcQty') && !!document.querySelector('.psh.hsch')), '못 찾은 코드는 수량 창을 띄우지 않아요');
  chk(await ev(() => document.querySelector('#hsL .sr[data-m] b')?.textContent) === 'ZZZZZZ', "못 찾은 코드도 '직접 등록'을 보여 줘요");
  await ev(() => document.querySelector('.psh-bg:last-of-type').click()); await w(350);
  chk(await ev(() => !document.querySelector('.psh.hsch') && !!document.querySelector('.psh.hsh')), '찾기 창만 닫혀요');
  // 12/19 직접 등록: 목록에 없는 이름 → '직접 등록' → 이름·금액
  const fm = await find('비상장주식A');
  chk(await ev(() => document.activeElement?.id) === 'hsQ', '찾기 창이 열리자마자 검색 칸에 초점(키보드가 창과 같이)');
  chk(fm.rows.length === 1 && fm.rows[0][0] === '비상장주식A' && fm.rows[0][2] === '직접 등록', "목록에 없으면 친 이름으로 '직접 등록'", fm);
  await ev(() => document.querySelector('#hsL .sr[data-m]').click()); await w(300);
  const DM = await ev(() => ({t: document.querySelector('.dlg-bg:last-child .dlg-t')?.textContent, name: document.querySelector('#hcName')?.value, amt: !!document.querySelector('#hcAmt'), qty: !!document.querySelector('#hcQty')}));
  chk(DM.t === '직접 등록' && DM.name === '비상장주식A' && DM.amt && !DM.qty, '직접 등록: 이름(친 글자) · 금액', DM);
  await p.fill('#hcAmt', '5,000,000'); await ev(() => document.querySelector('.dlg-bg:last-child .dlg-o').click()); await w(400);
  const MR = await ev(() => { const r = [...document.querySelectorAll('.hsh .hr[data-i]')].find(r => r.textContent.includes('비상장주식A')); return r && [r.querySelector('.hl small').textContent, r.querySelector('.hv').textContent]; });
  chk(MR && MR[0] === '직접 입력' && MR[1] === '5,000,000원', "줄에 '직접 입력' · 적은 금액", MR);
  chk(await ev(() => document.querySelector('#hvTot').textContent) === (want + 5000000).toLocaleString('ko-KR') + '원', '직접 입력 금액도 합계에');
  await ev(() => [...document.querySelectorAll('.hsh .hr[data-i]')].find(r => r.textContent.includes('비상장주식A')).click()); await w(300);
  chk(JSON.stringify(await ev(() => [...document.querySelectorAll('.dlg-bg:last-child input')].map(i => i.id))) === JSON.stringify(['hcName', 'hcAmt']), '직접 입력 줄을 누르면 이름·금액');
  await ev(() => document.querySelector('.dlg-bg:last-child .pf-x').click()); await w(250); await ev(() => document.querySelector('.dlg-bg:last-child .dlg-o').click()); await w(400);
  chk(await ev(() => ![...document.querySelectorAll('.hsh .hr[data-i]')].some(r => r.textContent.includes('비상장주식A'))), '직접 입력 줄 삭제');
  // 줄을 누르면 수량·이름 고치기
  await ev(() => document.querySelector('.hsh .hr[data-i="0"]').click()); await w(300);
  chk(await ev(() => document.querySelector('#hcQty').value) === '10' && await ev(() => document.querySelector('#hcName').value) === '삼성전자', '줄을 누르면 수량·이름이 채워진 창');
  await w(100);
  const PO = await ev(() => { const el = document.querySelector('.dlg-bg:last-child'), ins = [...el.querySelectorAll('input')].map(i => i.id);
    return {ins, low: el.classList.contains('dlg-low'), foc: document.activeElement?.id, dim: getComputedStyle(el).backgroundColor}; });
  chk(JSON.stringify(PO.ins) === JSON.stringify(['hcName', 'hcQty']) && PO.foc === 'hcQty', '이름 → 수량 순서, 초점은 수량 칸', PO);
  chk(PO.low, '수량 창은 아래쪽(키보드 바로 위)에', PO);
  chk(/rgba\(0, 0, 0, 0\)|transparent/.test(PO.dim), '창이 겹쳐도 어둡게 덮는 건 한 겹', PO.dim);
  await p.fill('#hcName', '삼성전자 보통주'); await qty('12');
  chk(await ev(() => document.querySelector('.hsh .hr[data-i="0"] .hl b').textContent) === '삼성전자 보통주', '국내 종목 이름을 고칠 수 있어요');
  const want2 = want + 2 * 176300;
  chk(await ev(() => document.querySelector('#hvTot').textContent) === want2.toLocaleString('ko-KR') + '원', '수량을 고치면 합계가 바뀌어요');
  await ev(() => document.querySelector('.hsh .hr[data-i="1"]').click()); await w(300);
  chk(await ev(() => !document.querySelector('#hcName')), '해외 종목은 수량만(이름 칸 없음)');
  await ev(() => document.querySelector('.dlg-bg:last-child .dlg-c').click()); await w(250);
  // 아이폰: 왼쪽으로 밀어 '삭제' (지우고 다시 넣어 두기)
  const bx = await ev(() => { const r = document.querySelector('.hsh .hr[data-i="1"]').getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; });
  await p.mouse.move(bx.x + bx.w - 30, bx.y + bx.h / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.w - 80, bx.y + bx.h / 2, {steps: 4}); await p.mouse.move(bx.x + bx.w - 130, bx.y + bx.h / 2, {steps: 4}); await p.mouse.up(); await w(350);
  chk(await ev(() => document.querySelector('.hsh .hsw.sw .sdel')?.textContent === '삭제' && !document.querySelector('#hcQty')), "아이폰: 종목 줄을 왼쪽으로 밀면 '삭제'(수정 창은 안 열려요)");
  await ev(() => document.querySelector('.hsh .hsw.sw .sdel').click()); await w(400);
  chk(await ev(() => [...document.querySelectorAll('.hsh .hr[data-i]')].map(r => r.querySelector('.hl b').textContent).join('|')) === '삼성전자 보통주', '삭제를 누르면 그 종목이 빠지고 합계도 다시');
  await find('qqq'); await w(500); await ev(() => document.querySelector('#hsL .sr:not([data-m])').click()); await w(300); await qty('2.5');
  await ev(() => document.querySelector('#hvOk').click()); await w(400);
  const R1 = await ev(() => { const r = [...document.querySelectorAll('#ed .fr.itap')].find(r => r.textContent.includes('주식계좌1')); return {v: r.querySelector('input').value, tag: r.querySelector('.atag')?.textContent, ed: r.classList.contains('edited')}; });
  chk(R1.v === want2.toLocaleString('ko-KR') && R1.tag === '종목' && R1.ed, "확인: 목록에 평가액 + '종목' 표시", R1);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/h_list2.png'});

  chk(krnHits === 1, '한글 이름 파일은 한 번만 받아요', krnHits);
  chk(JSON.stringify(await ev(() => [holdCodes('247540'), holdCodes('123456')])) === JSON.stringify([['KOSDAQ:247540'], ['KRX:123456', 'KOSDAQ:123456']]), '목록의 코스닥은 KOSDAQ:로, 목록에 없으면 둘 다 찾아요');
  chk(await ev(() => [holdName({code: 'KRX:379810', name: 'KODEX US NASDAQ100'}), holdName({code: 'KRX:379810', name: '나스닥 ETF'}), holdName({code: 'QQQ', name: 'Invesco'})].join('|')) === 'KODEX 미국나스닥100|나스닥 ETF|Invesco',
    '시트의 영어 이름은 한글로 보여 주고, 사용자가 정한 이름은 그대로');
  chk(await ev(() => LS.get('krn', null)?.n?.['005930']?.[0]) === '삼성전자', '받은 목록은 기기에 기억(다음엔 바로)');
  chk(JSON.stringify(await ev(() => holdSearch('에코').map(x => x.name).concat(holdSearch('3798').map(x => x.code6)))) === JSON.stringify(['에코프로비엠', '379810']), '이름 일부·코드 앞자리로도 찾아요');
  // 4) 저장 → 작업
  await ev(() => document.querySelector('#edSave').click()); await w(500);
  const Q = await ev(() => S.queue.map(o => ({t: o.t, small: o.small, m: o.m, v: o.v, hold: o.hold})));
  const qh = Q.find(o => o.t === 'hold'), qa = Q.find(o => o.t === 'a' && o.small === '주식계좌1'), qp = Q.find(o => o.t === 'p' && o.small === '주식계좌1');
  chk(qh && JSON.stringify(qh.hold) === JSON.stringify({rows: [{code: 'KRX:005930', name: '삼성전자 보통주', qty: 12}, {code: 'QQQ', name: 'Invesco QQQ Trust, Series 1', qty: 2.5}], cash: 320000}), '저장: 보유 종목 작업(코드·이름·수량·예수금만, 시세 없음)', qh);
  chk(qa && qa.v === want2 && qa.m === 12, '저장: 12월 잔액 = 평가액', qa);
  chk(qp && qp.v === 82000000, '저장: 원금', qp);
  chk(Q.indexOf(qh) < Q.indexOf(qa), '보유 종목 작업이 잔액보다 먼저');
  const a1 = await A('주식계좌1');
  chk(a1.hold && a1.hold.rows.length === 2 && a1.hold.rows[0].p === 176300, '앱 데이터에 보유 종목(시세 기억 포함)', a1.hold);

  // 5) 시세 받기 → 이번 달 잔액 맞추기 · 홈 카드
  await ev(() => { window.holdRead = async () => ({'유동자산|투자|주식계좌1': {rows: [
      {code: 'KRX:005930', name: '삼성전자 보통주', qty: 12, p: 180000, cur: 'KRW', fx: 1, prev: 176300},
      {code: 'QQQ', name: 'Invesco QQQ Trust, Series 1', qty: 2.5, p: 670, cur: 'USD', fx: 1350, prev: 667.39}], cash: 320000}});
    S.queue = []; saveQueue(); });
  await ev(() => holdRefresh(true)); await w(600);
  const want3 = 12 * 180000 + Math.round(2.5 * 670 * 1350) + 320000;
  chk((await A('주식계좌1')).v[11] === want3, '시세를 받으면 이번 달(12월) 잔액을 평가액으로 맞춰요', [(await A('주식계좌1')).v[11], want3]);
  const qa2 = await ev(() => S.queue.find(o => o.t === 'a'));
  chk(qa2 && qa2._hv && qa2.m === 12, '맞춘 값도 시트에 저장(작업에 표시)', qa2);
  chk(await ev(() => (S.yAll[2026].assets.find(a => a.small === '주식계좌1').v[10])) === (await A('주식계좌1')).v[10], '지난달(11월) 잔액은 그대로');
  await ev(() => { S.queue = []; saveQueue(); holdApplyVal(); }); await w(300);
  chk(await ev(() => S.queue.length) === 0, '값이 같으면 다시 저장하지 않아요');
  await ev(() => go('home')); await w(500);
  const Hc = await ev(() => { const c = document.querySelector('#view .hlive'); return c && {lab: c.querySelector('.label').textContent, big: c.querySelector('.big').textContent, sub: c.querySelector('.sub').textContent, first: document.querySelector('#view > section') === c}; });
  const day = Math.round((12 * 180000 - 12 * 180000 * 176300 / 180000) + (Math.round(2.5 * 670 * 1350) - Math.round(2.5 * 670 * 1350) * 667.39 / 670));
  chk(Hc && Hc.lab === '오늘 순자산' && Hc.first, "홈 맨 위 '오늘 순자산' 카드", Hc);
  chk(Hc && Hc.sub.replace(/\s/g, '') === ('어제보다' + await ev(d => signed(d), day)).replace(/\s/g, ''), '어제보다 = 전일 종가 기준 변화', [Hc?.sub, day]);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/h_home.png'});

  // 6) 다른 기기가 금액으로 바꿨으면(시트에 줄 없음) 따라가요 · 저장 안 한 내 입력은 그대로
  await ev(() => { window.holdRead = async () => ({}); }); await ev(() => holdRefresh(true)); await w(300);
  chk(!(await A('주식계좌1')).hold, '시트에 보유 종목이 없어지면 앱도 금액으로');

  // 7) 금액으로 되돌리기 → 보유 종목 지우기 작업
  await ev(() => { S.yAll[2026].assets.find(a => a.small === '주식계좌2').hold = {rows: [{code: 'QQQ', name: 'Q', qty: 1, p: 670, cur: 'USD', fx: 1350}], cash: 0}; S.queue = []; saveQueue(); editAssetMonth(12, '유동자산'); }); await w(400);
  await tap('주식계좌2'); await w(400);
  chk(await ev(() => document.querySelector('#hvSeg button.on')?.dataset.v) === 's', '주식 수 항목은 주식 수 화면으로 열려요');
  await ev(() => document.querySelector('#hvSeg button[data-v="m"]').click()); await w(200);
  chk(await ev(() => document.querySelector('#hvAmt').value) === Math.round(670 * 1350).toLocaleString('ko-KR'), '금액으로 바꾸면 지금 평가액에서 시작');
  await ev(() => document.querySelector('#hvOk').click()); await w(300); await ev(() => document.querySelector('#edSave').click()); await w(400);
  const q7 = await ev(() => S.queue.find(o => o.t === 'hold'));
  chk(q7 && q7.hold === null && q7.small === '주식계좌2', '금액으로 바꾸고 저장하면 보유 종목 지우기 작업', q7);
  chk(!(await A('주식계좌2')).hold, '앱 데이터에서도 빠져요');

  // 8) 앱만 사용하기: 주식 수 없음(아래 창은 금액·원금만)
  await ev(() => { S.meta.source = 'local'; LS.set('meta', S.meta); editAssetMonth.state = null; editAssetMonth(12, '유동자산'); }); await w(300);
  await tap('주식계좌1'); await w(300);
  chk(await ev(() => !document.querySelector('#hvSeg') && !!document.querySelector('#hvAmt')), '앱만 사용하기: [주식 수] 없이 금액·원금만');
  await ev(() => document.querySelector('.psh-bg').click()); await w(250);

  // 9) 시트 쓰기(holdWrite): 다른 항목 줄은 그대로, 바꾼 항목 줄만 · 지우기 · 수식은 칸 참조만
  const W = await ev(async () => {
    let sheet = [['유동자산', '투자', 'A', 'QQQ', 'Q', 1], ['유동자산', '투자', 'A', '예수금', '', 5], ['유동자산', '투자', 'B', 'KRX:005930', '삼성', 3], ['유동자산', '투자', 'B', '예수금', '', 0]];
    const writes = []; window.holdTab = async () => 1; window.readRanges = async () => [sheet.map(r => r.slice())]; window.writeCells = async (id, data, tok, inp) => writes.push({data, inp});
    await holdWrite('F1', [{big: '유동자산', mid: '투자', small: 'A', hold: {rows: [{code: 'SCHD', name: '=1+1', qty: 7}], cash: 9}}], 'T');
    const v1 = writes[0].data[0].values, f1 = writes[1].data[0].values, inp = writes.map(x => x.inp);
    writes.length = 0; sheet = v1.filter(r => r[0]);
    await holdWrite('F1', [{big: '유동자산', mid: '투자', small: 'B', hold: null}], 'T');
    return {v1, f1, inp, v2: writes[0].data[0].values, r2: writes[0].data[0].range};
  });
  chk(JSON.stringify(W.v1.slice(0, 4)) === JSON.stringify([['유동자산', '투자', 'A', 'SCHD', '=1+1', 7], ['유동자산', '투자', 'A', '예수금', '', 9], ['유동자산', '투자', 'B', 'KRX:005930', '삼성', 3], ['유동자산', '투자', 'B', '예수금', '', 0]]), '바꾼 항목 줄만 같은 자리에서 바꾸고 다른 항목 줄은 그대로', W.v1);
  chk(W.inp[0] === 'RAW' && W.inp[1] === 'USER_ENTERED', "값 칸은 RAW(이름 '=1+1'도 글자로), 수식 칸만 수식", W.inp);
  chk(W.f1.every((r, i) => r.every(f => !f || (!/SCHD|삼성|=1\+1/.test(f) && f.includes(`$D${i + 2}`) || /H\d|F\d/.test(f)))), '수식에는 사용자 글이 들어가지 않고 칸 참조만', W.f1[0]);
  chk(JSON.stringify(W.v2) === JSON.stringify([['유동자산', '투자', 'A', 'SCHD', '=1+1', 7], ['유동자산', '투자', 'A', '예수금', '', 9], ['', '', '', '', '', ''], ['', '', '', '', '', '']]) && W.r2.endsWith('A2:F5'), '항목 줄 지우기: 남은 줄을 당기고 아래는 비워요', W.v2);

  // 10) 종목 찾기(holdProbe): 한 번 쓰고 그 응답에서 바로 값 · 계산 중이면 다시 읽기 · 코드 검사 · 지우기는 기다리지 않음
  const PB = await ev(async () => {
    const calls = []; let reads = 0;
    window.holdTab = async () => 1;
    window.gFetch = async (url, opt) => { const body = JSON.parse(opt.body); calls.push(body); return {json: async () => ({responses: [{updatedData: {values: [['Loading...', '', ''], ['-', '-', '-']]}}]})}; };
    window.readRanges = async () => { reads++; return [[['SK Hynix Inc', 1225000, 'KRW'], ['-', '-', '-']]]; };
    let clears = 0; window.writeCells = async () => { clears++; await new Promise(r => setTimeout(r, 300)); };
    const t0 = performance.now(), r = await window.__probe0('F1', ['KRX:000660', 'KOSDAQ:000660'], 'T'), ms = performance.now() - t0;
    let bad = null; try { await window.__probe0('F1', ['QQQ","x'], 'T'); } catch(e){ bad = e.message; }
    return {r, ms, reads, clears, f: calls[0].data[0].values[0][1], opt: [calls[0].valueInputOption, calls[0].includeValuesInResponse], bad};
  });
  chk(PB.r && PB.r[0]?.p === 1225000 && PB.r[0].name === 'SK Hynix Inc' && PB.r[1] === null, '찾기: 코스피에서 찾고 코스닥은 없음', PB.r);
  chk(PB.opt[0] === 'USER_ENTERED' && PB.opt[1] === true && PB.reads === 1, '쓰는 요청 한 번에 값까지 받고, 계산 중일 때만 다시 읽어요', PB);
  chk(PB.ms < 700, '지우기를 기다리지 않아요(결과가 바로)', PB.ms);
  chk(PB.bad === '종목 코드를 확인해 주세요', '따옴표 같은 글자가 든 코드는 수식에 넣지 않아요', PB.bad);
  chk(PB.f === '=IFERROR(GOOGLEFINANCE("KRX:000660"),"-")', '찾기 수식', PB.f);

  // 갤럭시: 꾹 누르면 메뉴(수정·삭제)
  {
    const c2 = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
    const q = await c2.newPage(); await q.route('**/notices*.json', r => r.abort()); await q.route('**/krx-names.json', r => r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(KRN)}));
    await q.goto(URL); await q.waitForTimeout(600); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(600);
    await q.evaluate(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); LS.del('tourAuto'); S.gfiles = [{id: 'F1', name: '가계부_2026', year: 2026, kind: 's'}];
      setYears({2026: md}, {source: 'google'}); setYear(2026); go('asset'); editAssetMonth(12, '유동자산'); HPX['KRX:005930'] = {p: 176300, cur: 'KRW'};
      holdSheet({a: S.years[2026].assets.find(x => x.small === '주식계좌1'), y: 2026, amt: 0, prin: 0, prinOk: true, hold: {rows: [{code: 'KRX:005930', name: '', qty: 3}, {code: 'KRX:379810', name: '', qty: 1}], cash: 0}, onOk: () => {}}); });
    await q.waitForTimeout(500);
    const A1 = await q.evaluate(() => ({and: IS_ANDROID, sdel: document.querySelectorAll('.hsh .hsw .sdel').length}));
    const r0 = await q.evaluate(() => { const r = document.querySelector('.hsh .hr[data-i="0"]').getBoundingClientRect(); return {x: r.x + 60, y: r.y + r.height / 2}; });
    await q.mouse.move(r0.x, r0.y); await q.mouse.down(); await q.waitForTimeout(650); await q.mouse.up(); await q.waitForTimeout(400);
    const menu = await q.evaluate(() => [...document.querySelectorAll('.psh:last-of-type .pli span')].map(e => e.textContent));
    chk(A1.and && A1.sdel === 0 && JSON.stringify(menu) === JSON.stringify(['수정', '삭제']), '갤럭시: 밀기 대신 꾹 누르면 메뉴(수정·삭제)', {A1, menu});
    await q.waitForTimeout(700); await q.evaluate(() => document.querySelector('.psh:last-of-type .pli[data-a=d]').click()); await q.waitForTimeout(400);
    chk(await q.evaluate(() => [...document.querySelectorAll('.hsh .hr[data-i]')].map(r => r.querySelector('.hl b').textContent).join('|')) === 'KODEX 미국나스닥100', '갤럭시: 삭제를 고르면 그 종목이 빠져요');
    await c2.close();
  }

  const MW = await ev(async () => { const writes = []; window.holdTab = async () => 1; window.readRanges = async () => [[]]; window.writeCells = async (id, data) => writes.push(data[0].values);
    await holdWrite('F1', [{big: '유동자산', mid: '투자', small: 'A', hold: {rows: [{code: '직접', name: '비상장', amt: 700}, {code: 'QQQ', name: 'Q', qty: 2}], cash: 1}}], 'T');
    return {v: writes[0].slice(0, 3), f: writes[1][0][0], p: holdRows([['유동자산', '투자', 'A', '직접', '비상장', 700, 1, 'KRW', 1, 700, 1]])['유동자산|투자|A'].rows[0]}; });
  chk(JSON.stringify(MW.v[0]) === JSON.stringify(['유동자산', '투자', 'A', '직접', '비상장', 700]) && /OR\(\$D2="예수금",\$D2="직접"\)/.test(MW.f), "시트: 직접 입력은 D='직접', F=금액, 시세 수식은 1", MW);
  chk(JSON.stringify(MW.p) === JSON.stringify({code: '직접', name: '비상장', amt: 700}), '시트에서 직접 입력 줄 읽기', MW.p);

  chk(!errs.length, '화면 오류 없음', errs);
  await b.close();
  console.log(bad.length ? `\n✗ ${bad.length}개 실패` : '\n모두 통과'); process.exit(bad.length ? 1 : 0);
})();
