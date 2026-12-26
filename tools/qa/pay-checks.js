// 12/26 점검: 결제 알림 자동 기록 (js/payauto.js, 안드로이드)
//   대기열 → 아는 가게는 거래로 · 처음 보는 가게는 '확인할 결제' · 항목 고르면 가게 기억 · 승인취소·[빼기]는 거래 지움
//   [나눠 냄] → 내 몫만 · 이상한 기록 버림 · 같은 결제 두 번 안 넣음 · 설정에 넘기는 값(잠금·가게 이름만)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/pay-checks.js [--shots]
'use strict';
const { chromium } = require('playwright');
const SHOTS = process.argv.includes('--shots');
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block'})).newPage();
  await p.clock.setFixedTime(new Date('2026-12-26T13:00:00+09:00'));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.route('**/notices*.json', r => r.abort()); await p.route('**/krx-names.json', r => r.abort());
  await p.goto('http://localhost:8811/index.html'); await w(600); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    finishOb(); LS.del('tourAuto'); setYears({2026: md}, {source: 'local'}); setYear(2026); if (typeof AD !== 'undefined') AD.closed = true;
    S.yAll[2026].tx[12] = S.yAll[2026].tx[12] || [];
    const it = S.yAll[2026].budget[12].find(i => EXP_KINDS.includes(i.kind)); window.__k = [it.kind, it.name, '', ''].join('|');
    // 가짜 네이티브 저장소
    window.__Q = []; window.__D = []; window.__conf = null; window.__acks = [];
    window.__P = {take: async () => ({data: JSON.stringify(__Q), del: JSON.stringify(__D)}),
      ack: async ({ids, dels}) => { const a = JSON.parse(ids), d = JSON.parse(dels); __acks.push(...a); __Q = __Q.filter(e => !a.includes(e.id)); __D = __D.filter(x => !d.includes(x)); },
      setConf: async ({data}) => { __conf = JSON.parse(data); }};
    go('home'); });
  await w(400);
  const T = (s, h) => new Date(`2026-12-${s}T${h}:00+09:00`).getTime();

  // 1) 처음 보는 가게 → 확인할 결제, 이상한 기록은 버림
  const R1 = await ev(async ([t1, t2]) => {
    __Q = [{id: 'aaaaaaaaaaaa', t: t1, a: 48000, m: '을지로골뱅이', c: '신한카드', x: 0}, {id: 'bbbbbbbbbbbb', t: t2, a: 4500, m: '스타벅스', c: 'KB국민카드', x: 0},
      {id: 'BAD!', t: t1, a: 100, m: 'x', c: '', x: 0}, {id: 'cccccccccccc', t: t1, a: -3, m: 'x', c: '', x: 0}];
    const n0 = S.yAll[2026].tx[12].length, r = await paImport(__P);
    return {r, add: S.yAll[2026].tx[12].length - n0, chk: paChk().map(e => e.id), left: __Q.length, acks: __acks.slice()};
  }, [T('25', '19:30'), T('26', '08:10')]);
  chk(R1.r === 0 && R1.add === 0, '처음 보는 가게는 시트에 바로 넣지 않음', R1);
  chk(R1.chk.length === 2 && R1.left === 0, '확인할 결제 2건으로 모이고 대기열은 비움', R1);
  chk(R1.acks.includes('BAD!') && R1.acks.includes('cccccccccccc'), '모양이 이상한 기록은 버림', R1.acks);
  await ev(() => go('home')); await w(300);
  const H = await ev(() => document.querySelector('.hpay')?.textContent.replace(/\s+/g, ' ').trim());
  // payHome은 네이티브(안드로이드)에서만 보여요 → 브라우저에선 빈 값이 맞아요
  chk(!H, '브라우저(네이티브 아님)에선 홈 카드 없음', H);

  // 2) 항목 고르기 → 거래 + 가게 기억 → 다음부터 바로
  const R2 = await ev(async ([t3]) => {
    PA_FAKE = __P;   // 안드로이드처럼
    const M = paMem(); M.cards['신한카드'] = PAY_OPTS[0]; LS.set('pam', M);
    const e = paChk().find(x => x.id === 'aaaaaaaaaaaa'), k = __k;
    LS.set('pac', paChk().filter(x => x.id !== e.id)); commit([paTxOp(e, k)]);
    const M2 = paMem(); M2.map[e.m] = k; LS.set('pam', M2);
    __Q = [{id: 'dddddddddddd', t: t3, a: 52000, m: '을지로골뱅이', c: '신한카드', x: 0}];
    const r = await paImport(__P);
    const txs = S.yAll[2026].tx[12].filter(t => /^P/.test(t.id));
    await paPush(__P);
    return {r, txs: txs.map(t => [t.id, t.d, t.amt, t.name, t.pay, t.memo]), conf: __conf, pay0: PAY_OPTS[0]};
  }, [T('26', '12:05')]);
  chk(R2.r === 1 && R2.txs.length === 2, '기억한 가게는 다음 결제부터 바로 거래로', R2.txs);
  chk(R2.txs.some(x => x[0] === 'Pdddddddddddd' && x[1] === 26 && x[2] === 52000 && x[4] === R2.pay0 && x[5] === '을지로골뱅이'), '날짜·금액·카드별 결제수단·가게(메모) 그대로', R2.txs);
  chk(R2.conf && R2.conf.map['을지로골뱅이'] && !JSON.stringify(R2.conf).includes('|'), '네이티브엔 가게 → 항목 이름만 넘김', R2.conf);
  await ev(() => go('home')); await w(300);
  const H2 = await ev(() => document.querySelector('.hpay')?.textContent.replace(/\s+/g, ' ').trim());
  chk(/확인할 결제 1건/.test(H2 || '') && /스타벅스/.test(H2), '홈 카드: 확인할 결제 1건', H2);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/pay_home.png'});

  // 3) 같은 결제가 또 와도 한 번만, 승인취소는 지움, [빼기]도 지움
  const R3 = await ev(async ([t3]) => {
    __Q = [{id: 'dddddddddddd', t: t3, a: 52000, m: '을지로골뱅이', c: '신한카드', x: 0}];
    const r1 = await paImport(__P);
    __Q = [{id: 'eeeeeeeeeeee', t: t3 + 60e3, a: 52000, m: '을지로골뱅이', c: '신한카드', x: 1}];
    await paImport(__P);
    const afterCancel = S.yAll[2026].tx[12].filter(t => /^P/.test(t.id)).map(t => t.id);
    __D = ['aaaaaaaaaaaa', 'bbbbbbbbbbbb'];
    await paImport(__P);
    return {r1, afterCancel, after: S.yAll[2026].tx[12].filter(t => /^P/.test(t.id)).map(t => t.id), chk: paChk().length, D: __D.length};
  }, [T('26', '12:05')]);
  chk(R3.r1 === 0, '같은 결제는 두 번 넣지 않음', R3);
  chk(R3.afterCancel.length === 1 && R3.afterCancel[0] === 'Paaaaaaaaaaaa', '승인취소 → 그 결제 거래만 지움', R3.afterCancel);
  chk(R3.after.length === 0 && R3.chk === 0 && R3.D === 0, '[빼기] → 넣은 거래·확인할 결제 모두 지우고 목록 비움', R3);

  // 4) [나눠 냄] → 내 몫만
  await ev(async ([t4]) => { __Q = [{id: 'ffffffffffff', t: t4, a: 90000, m: '을지로골뱅이', c: '신한카드', x: 0}]; await paImport(__P); paSplitOpen(APP_SCHEME + '://pay?split=ffffffffffff'); }, [T('26', '12:40')]);
  await w(900);
  const pop = await ev(() => !!document.querySelector('#paN'));
  chk(pop, '나눠 냄 창이 열림');
  if (SHOTS) await p.screenshot({path: '/tmp/nf/pay_split.png'});
  await p.click('#paN button[data-v="3"]'); await w(100);
  await p.click('.dlg.pf .dlg-o');
  await w(400);
  const R4 = await ev(() => { const t = S.yAll[2026].tx[12].find(x => x.id.startsWith('Pffffffffffff')); return t && [t.amt, t.memo]; });
  chk(R4 && R4[0] === 30000 && /3명 나눔/.test(R4[1]), '3명 → 내 몫 30,000원만 남고 메모에 표시', R4);
  const R5 = await ev(() => { const r = paSplitOpen('com.evil://pay?split=ffffffffffff'); const r2 = paSplitOpen(APP_SCHEME + '://pay?split=../x'); return [r, r2]; });
  await w(600);
  chk(!(await ev(() => !!document.querySelector('#paN'))), '다른 주소·이상한 id로는 창이 안 열림');

  // 5) 아이폰: take()로 넘겨받은 [나눠 냄] · 설정 화면(단축어 순서·받은 결제) · iOS 26 이하는 숨김
  const R6 = await ev(async ([t5]) => {
    let sp = 'gggggggggggg';
    __Q = [{id: 'gggggggggggg', t: t5, a: 20000, m: '을지로골뱅이', c: '신한카드', x: 0}];
    PA_FAKE = {...__P, take: async () => { const r = {data: JSON.stringify(__Q), del: '[]', split: sp}; sp = ''; return r; },
      status: async () => ({ios: true, ok: true, granted: true, last: Date.now() - 5 * 60000, apps: '[]'})};
    await paImport();
    return true;
  }, [T('26', '13:00')]);
  await w(900);
  chk(await ev(() => !!document.querySelector('#paN')), '아이폰: 앱을 열 때 넘겨받은 [나눠 냄]으로 창이 열림');
  await ev(() => document.querySelector('.dlg.pf .dlg-c')?.click()); await w(300);
  // 아이폰 설정 화면은 PA_IOS가 참일 때만 그려요 → 시험에선 값을 바꿔 그려 봐요
  const R7 = await ev(async () => {
    const src = paSync.toString().replace(/PA_IOS/g, 'true');
    const f = new Function('return (' + src + ')')();
    document.querySelectorAll('#sPaSec').forEach(e => e.classList.remove('native-only'));
    LS.set('pa', {on: true, apps: []}); await f();
    const t = document.querySelector('#paList')?.textContent.replace(/\s+/g, ' ');
    PA_FAKE = {...PA_FAKE, status: async () => ({ios: true, ok: false, granted: true, last: 0, apps: '[]'})}; await paSync();
    return {t, hid: document.querySelector('#sPaSec').hidden};
  });
  chk(/단축어 자동화/.test(R7.t) && /결제 알림 기록/.test(R7.t) && /5분 전/.test(R7.t) && !/안 읽기|읽기<\/em>/.test(R7.t) && !/SOL페이/.test(R7.t), '아이폰 설정: 단축어 순서·받은 결제, 카드사 앱 목록 없음', R7.t);
  chk(R7.hid, 'iOS 26 이하(알림 받기 자동화 없음)면 결제 알림 설정을 숨김', R7);

  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close();
  console.log(bad.length ? `\n✗ ${bad.length}개 실패` : '\n결제 알림 점검 통과');
  process.exit(bad.length ? 1 : 0);
})();
