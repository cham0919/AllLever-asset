// 은퇴 설계 앱 화면 내용 검사(1.0.57 실기기 점검 뒤 추가). 화면이 깨지는지가 아니라 "말과 숫자가 맞는지"를 본다.
//  1) 레포트 '한눈에 보기'가 나이순이고, 돈이 바닥난 뒤의 계좌 이야기가 없는지
//  2) 레포트 '은퇴할 때까지 모으기' 표의 줄을 더하면 '= 은퇴할 때'가 되는지
//  3) 55세 전에 연금저축·IRP를 꺼내면 3.3~5.5%라고 하지 않는지(연금으로 받는 건 55세부터)
//  4) 기초연금을 받는 시기에는 '기초연금'이라고 따로 나오는지(국민연금에 합치지 않기)
//  5) 계획 나이까지 버티면 경고(빨간 글자·'줄여야 해요')가 없는지
//  6) 계획 개선하기: 적용한 뒤 다시 열면 적용한 방법이 '개선 방법'에 또 나오지 않고, 개선 효과가 마이너스가 아닌지
//  7) 이미 은퇴한 경우 '지금 N세'·'지금 자산'으로 나오는지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/retire-app-content.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html', NOW = new Date().getFullYear();
// 예시 상황(테스트 모드 rtxDevSample) + 그 위에 바꾼 경우들
const SC = [
  {name: '부부·모으기·집 두 채', base: 'couple'},
  {name: '혼자·바로 넣기·바닥', base: 'low'},
  {name: '이미 은퇴·빚', base: 'retired'},
  {name: '부부·사업소득·은퇴 후 일(계획 나이까지 버팀)', base: 'work'},
  {name: '혼자·45세 조기 은퇴·ISA', base: 'low', mod: st => { Object.assign(st, {by: {me: NOW - 36, sp: null}, ra: 45, mode: 'grow', saving: 3000, spend: 300}); st.sal.me = 5000; st.inc.me = 'wage'; st.npsStart = {m: 'early', y: 5};
    st.acc = [{key: 'e0', n: '통장', k: '현금', v: 3000}, {key: 'e1', n: '주식', k: 'ISA', v: 5000}, {key: 'e2', n: '퇴직연금', k: 'IRP', v: 2000}]; }, app: {debt: 1e8}},
  {name: '부부·늦게 받기·기초연금', base: 'couple', mod: st => { st.by = {me: NOW - 54, sp: NOW - 51}; st.npsStart = {m: 'late', y: 5}; st.npsStartSp = {m: 'normal', y: 1}; st.spend = 350; st.region = '중소도시';
    st.acc = [{key: 'f0', n: '통장', k: '현금', v: 3000}, {key: 'f1', n: '주식', k: '해외주식', v: 5000, bs: 6000}, {key: 'f2', n: '퇴직연금', k: 'IRP', v: 2000}]; st.houses = [st.houses[0]]; }, app: {debt: 1e8, repay: 0, estate: 5e8}},
];
const money = t => { t = String(t).replace(/[\s ]/g, ''); const neg = /^[−-]/.test(t); const e = +(t.match(/([\d,]+)억/) || [0, 0])[1].toString().replace(/,/g, ''), m = +(t.match(/([\d,]+)만/) || [0, 0])[1].toString().replace(/,/g, '');
  return (neg ? -1 : 1) * (e * 1e4 + m); };   // 만원
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL); await p.waitForTimeout(800); await p.evaluate(() => loadDemo()); await p.waitForTimeout(1200);
  const problems = [], P = (sc, m) => problems.push(`${sc}: ${m}`);
  const closeAll = async () => { for (let i = 0; i < 8 && await p.evaluate(() => RTX.stack.length); i++) { await p.evaluate(() => rtxPop()); await p.waitForTimeout(80); } };
  for (const sc of SC) {
    await closeAll();
    await p.evaluate(({base, mod, app}) => { const x = rtxDevSample(base); if (mod) (new Function('st', 'NOW', `(${mod})(st)`))(x.st, rtNowYear());
      if (mod) x.app.acc = x.st.acc.map(a => ({key: a.key, n: a.n, sub: a.n, k: a.k, v: a.v})); Object.assign(x.app, app || {});
      rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); }, {base: sc.base, mod: sc.mod ? sc.mod.toString() : null, app: sc.app});
    // 엔진 값
    const N = await p.evaluate(async () => { const N = await rtxPlanNow(); const r = N.r;
      return {lastAge: r.lastAge, plan: N.p.planAge || 95, R: N.r.atRetire ? N.r.atRetire.age : N.p.retireAge, nowAge: N.p.baseYear - N.p.birthYear, retired: RTX.load().st.mode !== 'direct' && N.p.baseYear - N.p.birthYear >= RTX.load().st.ra,
        basicAges: r.rows.filter(x => x.phase === 'retire' && x.basicPension > 1e4 * 12 && x.age <= r.lastAge).map(x => x.age),
        penEarly: r.rows.filter(x => x.phase === 'retire' && x.age < 55 && (x.take.pensionIn + x.take.pensionOut) > 1e4 * 12).map(x => x.age)}; });
    // ── 레포트 ──
    await p.evaluate(() => rtxReportOpen()); await p.waitForTimeout(2500);
    const R = await p.evaluate(() => { const el = RTX.stack.at(-1).el;
      const tl = [...el.querySelectorAll('.tl .jump')].map(j => ({age: parseInt(j.querySelector('b').textContent), t: j.querySelector('strong').textContent, s: j.querySelector('small').textContent}));
      const sec = [...el.querySelectorAll('.sec')].find(s => /은퇴할 때까지 모으기|은퇴할 때 자산|지금 자산/.test(s.textContent)), card = sec && sec.nextElementSibling;
      const kv = card ? [...card.querySelectorAll('.kv')].map(k => [k.querySelector('span').childNodes[0].textContent.trim(), k.querySelector('b.num').textContent]) : [];
      const lead = el.querySelector('.card .lead'); const stages = [...el.querySelectorAll('.stage')].map(s => ({h: s.querySelector('h3').textContent, txt: s.innerText}));
      const rcs = [...el.querySelectorAll('.rc')].map(c => c.innerText);
      return {tl, kv, lead: lead.innerHTML, leadBad: !!lead.querySelector('.bad'), left: (el.querySelector('#s-left') ? el.querySelector('#s-left').nextElementSibling.innerText : ''), stages, rcs, head: el.querySelector('.rhead small').textContent}; });
    // 1) 한눈에 보기
    for (let i = 1; i < R.tl.length; i++) if (R.tl[i].age < R.tl[i - 1].age) P(sc.name, `한눈에 보기 나이 순서: ${R.tl.map(t => t.age).join('→')}`);
    if (N.lastAge <= 100) { const dry = N.lastAge + 1; R.tl.filter(t => t.age > dry && /다 씀|다 팖|거의|비중/.test(t.t)).forEach(t => P(sc.name, `바닥난 뒤(${dry}세 이후) 계좌 이야기: ${t.age}세 ${t.t}`)); }
    // 2) 모으기 표 합계
    if (R.kv.length >= 3) { const tot = R.kv.find(k => /^=/.test(k[0])); const parts = R.kv.filter(k => !/^=/.test(k[0]));
      if (tot) { const sum = parts.reduce((s, [l, v]) => s + (/^[−-]/.test(l) ? -Math.abs(money(v)) : money(v)), 0), want = money(tot[1]);
        if (Math.abs(sum - want) > 2 + parts.length) P(sc.name, `표 합계가 안 맞음: ${parts.map(k => k.join(' ')).join(' / ')} = ${tot[1]} (더하면 ${sum}만)`); } }
    // 3) 55세 전 연금 인출
    for (const c of R.rcs) { const m = c.match(/(\d+)세부터, 1년에 1,500만원까지/); if (m && +m[1] < 55) P(sc.name, `55세 전(${m[1]}세) 연금 인출을 3.3~5.5%라고 안내`); }
    if (N.penEarly.length && !R.rcs.some(c => /55세 전/.test(c))) P(sc.name, `55세 전 연금 인출(${N.penEarly[0]}세~)이 있는데 16.5% 안내가 없음`);
    // 4) 기초연금 이름
    if (N.basicAges.length) { const a = N.basicAges[0]; const st = R.stages.find(s => { const m = s.h.match(/(\d+)(?:~(\d+))?세/); return m && +m[1] <= a && a <= (m[2] ? +m[2] : 999); });
      if (st && !/기초연금/.test(st.txt)) P(sc.name, `${a}세 기초연금이 시기 카드(${st.h})에 따로 안 나옴`); }
    // 5) 계획 나이까지 버티면 경고 없음
    if (N.lastAge >= N.plan) { if (R.leadBad) P(sc.name, `계획 나이(${N.plan})까지 버티는데 첫 문장이 빨간 경고`); if (/줄여야/.test(R.left)) P(sc.name, `계획 나이까지 버티는데 '줄여야 해요'`); }
    else if (!R.leadBad) P(sc.name, `계획 나이 전에 바닥나는데(${N.lastAge + 1}세) 첫 문장에 경고가 없음`);
    // 7) 이미 은퇴
    if (N.retired && !/지금 \d+세/.test(R.head)) P(sc.name, `이미 은퇴인데 레포트 머리글이 '${R.head}'`);
    await closeAll();
    // ── 결과 화면 ──
    await p.evaluate(() => rtxResultOpen()); await p.waitForTimeout(2500);
    const Rs = await p.evaluate(() => { const el = RTX.stack.at(-1).el; return {hK: el.querySelector('#hK').textContent, tile: el.querySelector('.tiles small').textContent, big: el.querySelector('#hBig').innerHTML, planSum: (el.querySelector('#planSum') || {}).textContent || '', raHidden: el.querySelector('#g_ra') ? el.querySelector('#g_ra').hidden : null}; });
    if (N.retired) { if (!/지금 \d+세/.test(Rs.hK)) P(sc.name, `결과 머리글 '${Rs.hK}'`); if (Rs.tile !== '지금 자산') P(sc.name, `결과 칸 이름 '${Rs.tile}'`); if (!/지금/.test(Rs.planSum)) P(sc.name, `계획 조절 띠 '${Rs.planSum}'`); if (!Rs.raHidden) P(sc.name, '이미 은퇴인데 은퇴 나이 막대가 보임'); }
    if (N.lastAge >= N.plan && /class="bad"/.test(Rs.big)) P(sc.name, '결과 화면: 계획 나이까지 버티는데 빨간 경고');
    await closeAll();
    // ── 계획 개선하기: 적용 → 다시 열기 ──
    await p.evaluate(() => rtxImproveOpen()); await p.waitForTimeout(6000);
    const I1 = await p.evaluate(() => { const el = RTX.stack.at(-1).el; return {apply: !!el.querySelector('#iApply')}; });
    if (I1.apply) {
      await p.evaluate(() => RTX.stack.at(-1).el.querySelector('#iApply').click()); await p.waitForTimeout(1500); await closeAll();
      await p.evaluate(() => rtxImproveOpen()); await p.waitForTimeout(6000);
      const I2 = await p.evaluate(() => { const el = RTX.stack.at(-1).el, lists = [...el.querySelectorAll('.card.list')];
        const names = l => l ? [...l.querySelectorAll('.it:not(.hintit) .ih span')].map(s => s.textContent) : [];
        return {cand: names(lists.find(l => !l.classList.contains('done'))), auto: names(lists.find(l => l.classList.contains('done'))), big: el.querySelector('.card.top .big').textContent}; });
      const norm = t => t.replace(/·.*$|\s/g, '').slice(0, 6);
      I2.cand.filter(c => I2.auto.some(a => norm(a) === norm(c))).forEach(c => P(sc.name, `적용한 방법이 개선 방법에 또 나옴: ${c}`));
      if (/^−/.test(I2.big.trim())) P(sc.name, `적용 뒤 개선 효과가 마이너스: ${I2.big}`);
      await closeAll(); await p.evaluate(() => { const d = RTX.load(); delete d.opt; RTX.save(d); });
    }
    console.error('  ', sc.name, '끝');
  }
  console.log(JSON.stringify({scenarios: SC.length, problems, errors: errs}, null, 1));
  await b.close(); process.exit(problems.length || errs.length ? 1 : 0);
})();
