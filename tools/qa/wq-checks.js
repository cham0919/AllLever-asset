// 12/19 점검: 위젯에서 바로 기록 (js/widget.js)
//   자주 쓴 지출 4개 버튼 · 바로 기록/금액 더하기 판단 · 위젯 대기열 → 거래(중복 없음, 넣은 것만 지움, 이상한 기록 버림) · 잠금이면 버튼 없음
//   설정 › 위젯 버튼(자동/직접 고르기·순서·빼기) · 아이폰 15·16 버튼 주소 → 채워진 거래 추가 창
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/wq-checks.js [--shots]
'use strict';
const { chromium } = require('playwright');
const SHOTS = process.argv.includes('--shots');
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block'})).newPage();
  await p.clock.setFixedTime(new Date('2026-12-19T13:00:00+09:00'));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.route('**/notices*.json', r => r.abort()); await p.route('**/krx-names.json', r => r.abort());
  await p.goto('http://localhost:8811/index.html'); await w(600); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    finishOb(); LS.del('tourAuto'); setYears({2026: md}, {source: 'local'}); setYear(2026); if (typeof AD !== 'undefined') AD.closed = true;
    // 최근 거래: 커피(늘 4,500원 · 5번) · 점심(금액 제각각 · 6번) · 택시(3번) · 편의점(2번) · 영화(1번)
    const it = S.yAll[2026].budget[12].filter(i => EXP_KINDS.includes(i.kind));
    window.__it = it.slice(0, 5).map(i => ({kind: i.kind, name: i.name}));
    const add = (n, d, amt, sub, pay) => { const i = window.__it[n]; S.yAll[2026].tx[12].push({id: 'Q' + Math.random().toString(36).slice(2, 8), d, kind: i.kind, name: i.name, sub, amt, pay, memo: '', skip: false}); };
    S.yAll[2026].tx[12] = S.yAll[2026].tx[12] || [];
    for (const d of [1, 3, 5, 8, 10]) add(0, d, 4500, '커피', '신한카드');
    [9000, 12000, 8500, 11000, 9500, 13000].forEach((a, j) => add(1, j + 2, a, '점심', '신한카드'));
    for (const d of [4, 6, 9]) add(2, d, 15000 + d * 100, '택시', '');
    for (const d of [7, 11]) add(3, d, 3000, '편의점', '현금');
    add(4, 12, 15000, '영화', '');
    setYears(S.yAll, {source: 'local'}); setYear(2026); go('home'); });
  await w(500);

  // 1) 버튼
  const B = await ev(() => wqButtons());
  chk(B.length === 4, '버튼 4개', B);
  chk(B[0]?.l === '점심' && B[0].f === 0, '가장 많이 쓴 점심(금액 제각각) → 금액 더하기', B[0]);
  chk(B[1]?.l === '커피' && B[1].f === 1 && B[1].a === 4500, '커피(늘 4,500원) → 바로 기록 4,500원', B[1]);
  chk(!B.some(x => x.l === '영화'), '한 번 쓴 거래는 4개 안에 못 들어옴', B.map(x => x.l));
  const D = await ev(() => widgetData());
  chk(Array.isArray(D.q) && D.q.length === 4 && typeof D.tn === 'number', '위젯 데이터에 버튼·오늘 쓴 돈 숫자', Object.keys(D));
  chk(JSON.stringify(D).length < 1500, '위젯 데이터 크기(안드로이드 4,000자 한도 안)', JSON.stringify(D).length);
  chk(!/"id"|mail|sheet|"tx"/i.test(JSON.stringify(D)), '거래 id·메일·시트 정보는 넘기지 않음');
  const L = await ev(() => { LS.set('lock', {on: true}); const r = widgetData(); LS.set('lock', {on: false}); return r; });
  chk(L.locked && !L.q, '앱 잠금이면 버튼 없이 잠금 중만', L);

  // 2) 위젯 대기열 → 거래
  const R = await ev(async () => {
    const now = Date.now(), k0 = wqButtons()[1].k, k1 = wqButtons()[0].k;
    let Q = [{id: 'a1b2c3d4', t: now - 3600e3, k: k0, a: 4500}, {id: 'e5f6g7h8', t: now - 1800e3, k: k1, a: 12300},
      {id: 'bad!', t: now, k: k0, a: 100}, {id: 'zzzz1111', t: now, k: '수입|월급||', a: 100}, {id: 'yyyy2222', t: now, k: k0, a: -5}];
    const acks = [], W = {take: async () => ({data: JSON.stringify(Q)}), ack: async ({ids}) => { acks.push(...JSON.parse(ids)); Q = Q.filter(e => !JSON.parse(ids).includes(e.id)); }};
    const n0 = S.yAll[2026].tx[12].length, r1 = await widgetImport(W);
    Q.push({id: 'a1b2c3d4', t: now - 3600e3, k: k0, a: 4500});   // ack가 안 됐던 것처럼 같은 기록이 또 와도
    const r2 = await widgetImport(W);
    const ws = S.yAll[2026].tx[12].filter(t => String(t.id).startsWith('W'));
    return {r1, r2, add: S.yAll[2026].tx[12].length - n0, ws: ws.map(t => [t.id, t.d, t.amt, t.sub, t.pay]), acks, left: Q.length, toast: document.querySelector('#toast')?.textContent};
  });
  chk(R.r1 === 2 && R.add === 2, '대기열 2건이 거래로 들어감', R);
  chk(R.ws.some(x => x[0] === 'Wa1b2c3d4' && x[1] === 19 && x[2] === 4500 && x[3] === '커피' && x[4] === '신한카드'), '항목·세부분류·결제수단·날짜(누른 날) 그대로', R.ws);
  chk(R.r2 === 0 && R.left === 0, '같은 기록이 다시 와도 두 번 넣지 않고 지움', R);
  chk(['bad!', 'zzzz1111', 'yyyy2222'].every(x => R.acks.includes(x)), '모양이 이상한 기록(id·수입·음수 금액)은 넣지 않고 버림', R.acks);
  chk(/2건/.test(R.toast || ''), '넣은 건수 알림', R.toast);
  const RO = await ev(async () => { let Q = [{id: 'cccc3333', t: new Date(2025, 11, 28).getTime(), k: wqButtons()[1].k, a: 4500}], acks = [];
    const r = await widgetImport({take: async () => ({data: JSON.stringify(Q)}), ack: async ({ids}) => acks.push(...JSON.parse(ids))}); return {r, acks}; });
  chk(RO.r === 0 && !RO.acks.length, '그해 시트가 없는 기록은 대기열에 남겨 둠', RO);

  // 3) 설정 › 위젯 버튼
  await ev(() => { document.documentElement.classList.add('native'); openSheet('wq'); }); await w(500);
  const S1 = await ev(() => ({seg: [...document.querySelectorAll('#segWq button')].map(x => [x.textContent, x.classList.contains('on')]), rows: [...document.querySelectorAll('#wqList [data-wi]')].map(r => r.innerText.replace(/\s+/g, ' ')), sv: document.querySelector('#svWq')?.textContent}));
  chk(S1.seg[0][1] && S1.rows.length === 4 && /4,500원 바로 기록/.test(S1.rows[1]) && /금액 더하기/.test(S1.rows[0]), '설정: 자동 버튼 4개와 동작', S1);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_set.png'});
  // 자동에서 점심을 바로 기록 9,000원으로
  await ev(() => document.querySelector('#wqList [data-wi="0"]').click()); await w(400);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_pop.png'});
  await ev(() => { document.querySelector('#wqF button[data-v="1"]').click(); const i = document.querySelector('#wqA'); i.value = '9,000'; i.dispatchEvent(new Event('input', {bubbles: true})); }); await w(100);
  await ev(() => document.querySelector('.dlg-o').click()); await w(400);
  chk(await ev(() => { const b = wqButtons()[0]; return b.f === 1 && b.a === 9000; }), '자동 버튼도 바로 기록·금액을 바꿀 수 있음');
  // 직접 고르기: 지금 버튼에서 시작 → 빼기 → '+ 버튼'으로 영화 추가 → 순서 1번으로
  await ev(() => document.querySelector('#segWq button[data-v="pick"]').click()); await w(300);
  const S2 = await ev(() => ({c: wqCfg(), add: !!document.querySelector('#wqAdd')}));
  chk(S2.c.pick && S2.c.list.length === 4 && !S2.add, '직접 고르기로 바꾸면 지금 버튼 4개에서 시작(꽉 차면 + 버튼 없음)', S2);
  await ev(() => document.querySelector('#wqList [data-wi="3"]').click()); await w(400);
  await ev(() => document.querySelector('.pf-x').click()); await w(400);
  chk(await ev(() => wqCfg().list.length === 3 && !!document.querySelector('#wqAdd') && document.querySelector('#wqList .srow').id === 'wqAdd'), "버튼 빼기 → 3개, '+ 버튼'은 목록 맨 위");
  await ev(() => document.querySelector('#wqAdd').click()); await w(400);
  const PK = await ev(() => ({two: !!document.querySelector('.psh.pk2s .pk2'), add: !!document.querySelector('.psh [data-add],.psh [data-sadd]'), t: document.querySelector('.psh')?.innerText.split('\n')[0]}));
  chk(PK.two && !PK.add && /버튼 추가/.test(PK.t), "'+ 버튼' → 거래 추가와 같은 두 칸 항목 고르기(새 항목·세부분류 만들기 없음)", PK);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_pick.png'});
  // 영화 거래가 있던 항목·세부분류를 고르면 → 팝업(결제수단 기본값 = 그 분류에서 많이 쓴 것)
  await ev(() => { const it = window.__it[4]; [...document.querySelectorAll('.psh .pk2-l [data-k]')].find(b => b.dataset.k === it.kind + '|' + it.name).click(); }); await w(300);
  await ev(() => { const b = document.querySelector('.psh .pk2-r [data-s]'); if (b){ const s = b.dataset.s; b.click(); return s; } return ''; }); await w(500);
  const PF = await ev(() => ({t: document.querySelector('.dlg h3, .dlg b')?.textContent, pay: document.querySelector('#wqP span')?.textContent, amtHidden: document.querySelector('#wqAW')?.hidden, ok: document.querySelector('.dlg-o')?.textContent}));
  chk(PF.ok === '추가' && PF.amtHidden === true, '고르면 버튼 팝업(한 번 쓴 거래는 금액 더하기로 시작, 금액 칸 숨김)', PF);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_new_add.png'});
  // 바로 기록으로 바꾸면 금액 칸이 보임 → 결제수단 바꾸기(팝업 위 아래 창)
  await ev(() => document.querySelector('#wqF button[data-v="1"]').click()); await w(200);
  chk(await ev(() => document.querySelector('#wqAW').hidden === false), '바로 기록이면 금액 칸이 보임');
  await ev(() => { const i = document.querySelector('#wqA'); i.value = '15,000'; i.dispatchEvent(new Event('input', {bubbles: true})); });
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_new_fix.png'});
  await ev(() => document.querySelector('#wqP').click()); await w(400);
  const ZP = await ev(() => { const s = [...document.querySelectorAll('.psh-bg')].at(-1), d = document.querySelector('.dlg-bg'); return {z: +getComputedStyle(s).zIndex, dz: +getComputedStyle(d).zIndex, bg: getComputedStyle(s).backgroundColor}; });
  chk(ZP.z > ZP.dz && /0\)$|transparent/.test(ZP.bg), '결제수단 창은 팝업 위에, 덮개는 한 겹만', ZP);
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_new_pay.png'});
  await ev(() => [...document.querySelectorAll('.psh [data-p]')].find(x => x.dataset.p === '현금').click()); await w(300);
  chk(await ev(() => document.querySelector('#wqP span').textContent === '현금'), '고른 결제수단이 팝업에 반영');
  await ev(() => document.querySelector('.dlg-o').click()); await w(400);
  const NB = await ev(() => { const b = wqButtons().at(-1); return {b, it: wqParse(b.k), want: window.__it[4]}; });
  chk(NB.it.name === NB.want.name && NB.b.f === 1 && NB.b.a === 15000 && NB.it.pay === '현금', '추가한 버튼: 고른 항목 · 바로 기록 15,000원 · 현금', NB);
  await ev(() => document.querySelector('#wqList [data-wi="3"]').click()); await w(400);
  await ev(() => { document.querySelector('#wqO button[data-v="0"]').click(); document.querySelector('.dlg-o').click(); }); await w(400);
  chk(await ev(() => wqParse(wqButtons()[0].k).pay === '현금'), '순서를 1로 바꾸면 맨 앞으로');
  if (SHOTS) await p.screenshot({path: '/tmp/nf/wq_set2.png'});

  // 4) 아이폰 15·16 버튼 주소 → 채워진 거래 추가 창
  await ev(() => { go('home'); widgetQuickOpen('com.alllever.asset://quick?s=2'); }); await w(900);
  const E = await ev(() => ({on: document.getElementById('ed').classList.contains('on'), amt: document.querySelector('#txAmt')?.value, item: document.querySelector('#txItemB')?.innerText.replace(/\s+/g, ' '), pay: document.querySelector('#txPayB')?.innerText.replace(/\s+/g, ' ')}));
  chk(E.on && /커피/.test(E.item) && /신한카드/.test(E.pay) && E.amt === '4,500', '버튼 주소 → 항목·결제수단·금액이 채워진 거래 추가 창', E);
  const E2 = await ev(() => { closeEd(); widgetQuickOpen('com.alllever.asset://quick?s=9'); widgetQuickOpen('https://evil.example/quick?s=1'); widgetQuickOpen('com.alllever.asset://quick?s=1&a=999'); return 1; });
  await w(800); chk(!(await ev(() => document.getElementById('ed').classList.contains('on'))), '다른 주소·없는 버튼·금액 붙은 주소는 무시');

  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}개 문제` : '\n모두 통과'); process.exit(bad.length ? 1 : 0);
})();
