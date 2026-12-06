// 은퇴 설계: 레포트(11/29 시안). 생성 파일: node tools/retire/app/make-report.js
// 시안 tools/retire/mockups/gen-report.js·client.js를 앱에서 바로 계산하게 옮기고, 예시 부부 기준 문장은 입력에 맞게 바꿨어요.
'use strict';
RTX.report = true;
// 레포트 숫자(시안 data.js의 base()를 앱 계산 결과로): N = rtxPlanNow() 결과 {p, opt, max, r}
function rtxReportData(N){
  const E = Retire, P = N.p, O = N.opt, r = N.r, R = r.atRetire ? r.atRetire.age : P.retireAge;
  const liq = b => b.cash + b.isa + b.foreign + b.domestic + b.kretf + b.pension;
  const grp = (b, d) => [(b.foreign + b.domestic + b.kretf) / d, b.pension / d, (b.isa + b.cash) / d];
  const endDefl = x => x.inflEnd || x.infl * (1 + P.inflation);
  const yearOf = x => { const m = v => v / 12 / x.infl;
    return {a: x.age,
      src: {nps: m(x.publicPension), basic: m(x.basicPension || 0), rent: m(x.rent || 0), work: m(x.work || 0), pen: m(x.take.pensionIn + x.take.pensionOut), div: m(x.dividend), sell: m(x.take.foreign + x.take.kretf + x.take.domestic), cash: m(x.take.cash + x.take.isa + x.interest)},
      tax: Object.fromEntries(['pensionAcct', 'income', 'foreignDivTax', 'stock', 'isa', 'rent', 'social', 'health', 'house'].map(k => [k, m(x.tax[k] || 0)])),
      unpaid: m(x.unpaidTax || 0), short: m(x.short),   // 모자라는 돈: 결과 화면(lastAge)과 같은 기준(빚 갚기 몫 포함)
      debt: m(x.debtRepay || 0),
      net: m(Math.max(0, x.need - x.short - (x.debtRepay || 0))), hs: x.healthStatus}; };
  const rows = r.rows.filter(x => x.phase === 'retire' && x.age <= 100);
  const ys = rows.map(yearOf), sig = y => Object.entries(y.src).filter(([, v]) => v >= 1e4).map(([k]) => k).join(',') + (y.short >= 1e4 ? ',short' : '');
  const st0 = []; ys.forEach((y, i) => { if (!st0.length || sig(y) !== sig(ys[i - 1])) st0.push({a0: y.a, ys: []}); st0.at(-1).ys.push(y); });
  const merged = []; st0.forEach((s, i) => { if (s.ys.length < 2 && st0[i + 1]) { st0[i + 1].a0 = s.a0; st0[i + 1].ys = s.ys.concat(st0[i + 1].ys); } else merged.push(s); });
  const balAt = a => { if (a === R && r.atRetire) return grp(r.atRetire.bal, r.atRetire.infl); const x = rows.find(z => z.age === a - 1); return x ? grp(x.bal, endDefl(x)) : [0, 0, 0]; };
  const st = merged.map(s => { const n = s.ys.length, avg = f => s.ys.reduce((t, y) => t + f(y), 0) / n, a1 = s.ys.at(-1).a;
    return {a0: s.a0, a1, n, src: Object.fromEntries(['nps', 'basic', 'rent', 'work', 'pen', 'div', 'sell', 'cash'].map(k => [k, avg(y => y.src[k])])),
      tax: Object.fromEntries(Object.keys(s.ys[0].tax).map(k => [k, avg(y => y.tax[k])])), hs: s.ys[0].hs, unpaid: avg(y => y.unpaid), debt: avg(y => y.debt || 0), short: avg(y => y.short), net: avg(y => y.net), b0: balAt(s.a0), b1: balAt(a1 + 1)}; });
  const nowAge = P.baseYear - P.birthYear, work = r.rows.filter(x => x.phase === 'work');
  const start = P.accounts.filter(a => a.kind !== '집').reduce((s, a) => s + a.balance, 0), house = P.accounts.filter(a => a.kind === '집').reduce((s, a) => s + a.balance, 0);
  let put = start; const grow = [{age: nowAge, put, bal: start}];
  work.forEach(x => { put += (x.saved + x.refund) / x.infl; grow.push({age: x.age + 1, put, bal: liq(x.bal) / endDefl(x)}); });
  const savedReal = work.reduce((s, y) => s + y.saved / y.infl, 0), refundReal = work.reduce((s, y) => s + y.refund / y.infl, 0);
  const atRow = r.atRetire || {bal: r.rows[0].bal, infl: 1, severance: 0};
  // 은퇴할 때: 모은 돈 + 퇴직금(IRP로) − 한 번에 갚은 빚. 퇴직금을 빼고 계산하면 빚 갚은 몫이 가려져요(1.0.57 점검)
  const atL = liq(atRow.bal) / atRow.infl, preDebt = grow.at(-1).bal, sevReal = (atRow.severance || 0) / atRow.infl, debtPaid = Math.max(0, preDebt + sevReal - atL);
  const row100 = r.rows.find(x => x.age === 100), left100 = row100 ? grp(row100.bal, endDefl(row100)) : [0, 0, 0];
  const rentY = r.rows.find(x => x.phase === 'retire'), workRows = r.rows.filter(x => x.phase === 'retire' && x.work > 0), w0 = (P.workAfter || [])[0];
  const after = [{age: R, g: grp(atRow.bal, atRow.infl)}];
  rows.forEach(x => after.push({age: x.age + 1, g: grp(x.bal, endDefl(x))}));
  const houses = P.accounts.filter(a => a.kind === '집'), d = RTX.load();
  // 모으는 해가 없으면(바로 넣기·이미 은퇴) '은퇴할 때 자산'으로 보여 줘요
  const sevYears = [[P.severance, X0 => ''], [P.spouse && P.spouse.severance, () => '배우자 ']].filter(([v]) => v && v.amount > 0).map(([v, f], i, a) => `${a.length > 1 && !f() ? '나 ' : f()}${v.years}년`).join(', ');
  const extra = {direct: (d && d.st && d.st.mode === 'direct') || !work.length, retired: !(d && d.st && d.st.mode === 'direct') && !work.length, debtNow: P.debtMode === 'yearly' ? P.debt || 0 : 0, repay: P.annualRepay || 0, sevYears, after, accts: P.accounts.filter(a => a.kind !== '집' && a.balance > 0).map(a => ({k: a.kind, n: a.name, v: a.balance, o: a.owner})), couple: !!P.spouse, saveSet: d && d.st && d.st.saveMode === 'set' && d.st.saveShare ? d.st.acc.map((a, i) => ({n: a.n, s: d.st.saveShare[i]})).filter(x => x.s > 0).concat(d.st.saveShare.cash > 0 ? [{n: '현금 통장', s: d.st.saveShare.cash}] : []) : null,
    sev: (atRow.severance || 0) / atRow.infl, sevNominal: P.severance, rentM: rentY ? (rentY.rent || 0) / 12 / rentY.infl : 0, rentTax: rentY ? (rentY.tax.rent || 0) / 12 / rentY.infl : 0,
    works: (P.workAfter || []).map(w => ({who: w.who, m: w.monthly, to: w.untilAge, biz: w.kind === 'business'})), hadDebt: (P.debt || 0) > 0, work: workRows.length ? {m: workRows[0].work / 12 / workRows[0].infl, from: workRows[0].age, to: w0 ? w0.untilAge : workRows.at(-1).age, who: w0 && w0.who === 1 ? '배우자 ' : '', biz: !!(w0 && w0.kind === 'business')} : null,
    houses, health: [...new Set(r.rows.filter(x => x.phase === 'retire').map(x => x.healthStatus))]};
  return {extra, nowAge, R, by: P.birthYear, npsStart: r.params.npsStart || 65, npsNormal: Retire.npsClaimAge(P.birthYear), npsSp: P.spouse && P.spouse.nps ? {age: P.spouse.nps.startAge, by: P.spouse.birthYear, myAge: P.spouse.nps.startAge + P.spouse.birthYear - P.birthYear} : null, npsMe: (P.nps && P.nps.startAge) || r.params.npsStart || 65, planAge: P.planAge, spend: P.spendMonthly, realRet: (1 + N.b.plan.rate / 100) / (1 + P.inflation) - 1, ret: N.b.plan.rate / 100, infl: P.inflation,
    annualSaving: P.annualSaving, start, house, grow, savedReal, refundReal, preDebt, debtPaid, atL, atG: grp(atRow.bal, atRow.infl),
    lastAge: r.lastAge, maxMonthly: N.max, st, left100, stockMix: [], strat: {opt: O},
    accts: [...new Set(P.accounts.filter(a => a.kind !== '집' && a.balance > 0).map(a => a.kind))], div: r.rows.filter(x => x.phase === 'retire').map(x => ({a: x.age, div: x.dividend / x.infl, fin: x.finOver}))};
}

function rtxReportOpen(){
  return rtxOpen('report', ROOT => {
    const $id = id => ROOT.querySelector('#' + id);
    ROOT.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="rpBack">‹ 뒤로</button><b>은퇴 계산 레포트</b><span></span></div><section class="card"><p class="fine">계산 중…</p></section></div>`;
    $id('rpBack').onclick = rtxBack;
    rtxPlanNow().then(N => { if (!N || !ROOT.isConnected) return; rtxReportFill(ROOT, $id, N); })
      .catch(() => { const c = ROOT.querySelector('.card .fine'); if (c) c.textContent = '계산하지 못했어요'; });
  });
}
function rtxReportFill(ROOT, $id, N){
const MAN = 1e4;
const fmt = v => { const neg = v < 0; v = Math.round(Math.abs(v) / MAN); if (v === 0) return '1만원 미만'; const e = Math.floor(v / 1e4), m = v % 1e4; return (neg ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
const sh = v => { v = Math.abs(v) / MAN; return v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

const TERMS = {
  'ISA': ['ISA(개인종합자산관리계좌)', `예금·주식·펀드를 한 계좌에 담는 절세 계좌예요. 3년 이상 두면 이익 ${TX.isaFree}(서민형 ${TX.isaFreeLow})까지 세금이 없고, 넘는 부분은 ${TX.isaOver}만 내요.`],
  'IRP': ['연금저축·IRP', `노후 연금을 모으는 계좌예요. 넣을 때 세금을 돌려받고, ${TX.penAge}부터 1년에 ${TX.penSep} 안에서 연금으로 꺼내면 세금이 ${TX.penRateRange}로 낮아요. 그 전에 깨면 ${TX.penOut}를 내요.`],
  '양도세': ['양도세(해외주식)', `해외주식을 팔아 남긴 이익에 붙는 세금이에요. 판 돈 전체가 아니라 이익에만 붙고, 1년 이익 ${TX.stockBase}까지는 없어요. 넘는 부분의 ${TX.stockRate}를 내요.`],
  '건보료': ['건강보험료', `은퇴하면 직장 대신 지역가입자로 내요. 집(재산)과 국민연금의 절반, 1년에 ${TX.finHealth}을 넘는 이자·배당이 계산에 들어가요.`],
  '물가': ['현재 물가 기준', '미래 금액을 지금 돈의 가치로 바꿔서 보여 줘요. 예를 들어 30년 뒤 300만원은 지금 돈으로 약 165만원이에요. 그래서 이 레포트의 300만원은 "지금 300만원으로 사는 만큼"이라는 뜻이에요.'],
  '배당': ['배당', '갖고 있는 주식의 회사가 이익을 나눠 주는 돈이에요. 주식을 팔지 않아도 들어와요.'],
  '순서': ['순서 위험', '같은 평균 수익률이라도, 돈을 꺼내 쓰기 시작할 때 주가가 떨어지면 싸게 팔아야 해서 돈이 훨씬 빨리 줄어드는 위험이에요.'],
};
const T = (key, label) => `<button type="button" class="term" data-t="${key}">${esc(label || key)}</button>`;


const D = rtxReportData(N);
const NAME = {nps: '국민연금', basic: '기초연금', rent: '월세', work: '은퇴 후 번 돈', pen: '연금저축·IRP', stock: '주식', cash: 'ISA·현금'};
const X = D.extra, bas = s => s.src.basic || 0, outM = s => s.src.nps + bas(s) + s.src.rent + s.src.work;   // 자산 밖에서 들어오는 돈(기초연금은 국민연금과 따로)   // 자산 밖에서 들어오는 돈
const GN = ['주식', '연금저축·IRP', 'ISA·현금'], GC = ['var(--c-stock)', 'var(--c-pen)', 'var(--c-cash)'];
const has = (s, k) => s.src[k] >= 1e4;
const stockM = s => s.src.sell + s.src.div;

// 시기 카드 글
function tagOf(s, pv){
  if (!pv) return s.a0 < D.npsStart ? '국민연금 받기 전' : '';
  if (!(s.b0.reduce((a, b) => a + b, 0) >= 1e4)) return '모아 둔 돈 없음';   // 이미 다 쓴 뒤의 시기(이때 '주식 다 팖' 같은 말은 맞지 않아요)
  if (s.short >= 1e4 && !(pv.short >= 1e4)) return '모아 둔 돈 다 씀';
  if (has(s, 'nps') && !has(pv, 'nps')) return '국민연금 시작';
  if (bas(s) >= 1e4 && !(bas(pv) >= 1e4)) return '기초연금 시작';
  if (!has(s, 'work') && has(pv, 'work')) return '일 그만둠';
  if (has(s, 'pen') && !has(pv, 'pen')) return '연금계좌 시작';
  if (!has(s, 'pen') && has(pv, 'pen')) return '연금계좌 다 씀';
  if (!has(s, 'cash') && has(pv, 'cash')) return '현금·ISA 다 씀';
  if (!(stockM(s) >= 1e4) && stockM(pv) >= 1e4) return '주식 다 팖';
  const yl = [0, 1, 2].map(k => { const t = [stockM(s), s.src.pen, s.src.cash][k] * 12; return s.b0[k] > 0 && t > 0 ? s.b0[k] / t : 99; });
  const k = yl.indexOf(Math.min(...yl));
  return yl[k] <= s.n + 1 ? GN[k] + ' 거의 다 씀' : '꺼내는 비중 바뀜';
}
function sayOf(s){
  const parts = [['nps', s.src.nps], ['basic', bas(s)], ['work', s.src.work], ['rent', s.src.rent], ['cash', s.src.cash], ['stock', stockM(s)], ['pen', s.src.pen]].filter(x => x[1] >= 1e4).sort((a, b) => b[1] - a[1]);
  if (!parts.length) return '꺼내 쓸 돈이 없어 생활비를 채우지 못해요.';
  return `한 달 생활비를 ${parts.map(([k, v]) => `${NAME[k]} ${fmt(v)}`).join(', ')}으로 채워요.`;
}
function whyOf(s, pv){
  let w;
  const tag = tagOf(s, pv);
  // 이 시기에 실제로 꺼내는 곳에 맞춰 말해요(현금을 안 쓰는 시기에 '현금부터 써요'라고 하지 않게)
  const rest = has(s, 'cash') ? `거의 불어나지 않는 현금·${T('ISA')}부터 쓰고, 모자라면 주식을 팔아요.` : stockM(s) >= 1e4 ? '모자라는 만큼 주식 배당과 판 돈으로 채워요.' : '';
  if (!pv) w = has(s, 'pen') && s.a0 < 55
    ? `${TX.penAge} 전이지만 다른 돈만으로는 모자라 ${T('IRP', '연금저축·IRP')}도 꺼내요. ${TX.penAge} 전에는 연금으로 받을 수 없어 꺼낸 돈에 ${TX.penOut}가 붙어요. ${rest ? '나머지는 ' + rest : ''}`.trim()
    : has(s, 'pen')
    ? `${T('IRP', '연금저축·IRP')}는 ${TX.penAge}부터 1년에 ${TX.penSep} 안에서 꺼내면 세금이 ${TX.penRateRange}로 낮아요. 그래서 처음부터 함께 써요. ${rest ? '나머지는 ' + rest : ''}`.trim()
    : s.a0 < 55 ? `${TX.penAge} 전에는 ${T('IRP', '연금저축·IRP')}를 연금으로 받을 수 없어요. ${rest ? '그래서 ' + rest : ''}`.trim()
    : rest || '꺼내는 곳이 한 곳뿐이에요.';
  if (!pv) { if (has(s, 'work') || has(s, 'rent')) w = `${has(s, 'work') ? `일하는 동안 버는 한 달 ${fmt(s.src.work)}과 ` : ''}${has(s, 'rent') ? `세 준 집 월세 ${fmt(s.src.rent)}이 ` : ''}먼저 생활비를 채워요. 모자라는 만큼만 계좌에서 꺼내요. ` + w; }
  else if (tag === '일 그만둠') w = `${X.work ? X.work.who : ''}은퇴 후 하던 일을 그만둬서 한 달 ${fmt(pv.src.work)}이 빠져요. 그만큼 계좌에서 더 꺼내요. 대신 일하는 동안 내던 소득세와 4대보험이 없어져요.`;
  else if (tag === '모아 둔 돈 없음') w = '모아 둔 돈을 이미 다 써서, 들어오는 돈만으로는 생활비가 모자라요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '기초연금 시작') w = `65세부터 소득과 재산이 기준보다 적으면 기초연금을 받아요. 한 달 약 ${fmt(bas(s))}이에요(추정). 들어오는 만큼 다른 돈을 덜 꺼내요.`;
  else if (tag === '모아 둔 돈 다 씀') w = '꺼내 쓸 돈을 다 써서 생활비가 모자라요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '국민연금 시작') w = `국민연금은 태어난 해에 따라 받는 나이가 정해져 있어요. ${D.by}년생은 ${D.npsNormal}세부터 받아요.${D.npsMe !== D.npsNormal ? ` ${Math.abs(D.npsMe - D.npsNormal)}년 ${D.npsMe < D.npsNormal ? '앞당겨' : '미뤄'} ${D.npsMe}세부터 받는 것으로 계산했어요.` : ''}${D.npsSp ? ` 배우자(${D.npsSp.by}년생)는 ${D.npsSp.age}세부터 받아요. 그때 내 나이는 ${D.npsSp.myAge}세예요.` : ''} 국민연금이 들어오는 만큼 다른 돈을 덜 꺼내요. 대신 국민연금의 절반이 ${T('건보료')} 계산에 들어가요.`;
  else if (!(s.b0.reduce((a, b) => a + b, 0) >= 1e4)) w = '모아 둔 돈을 다 써서 꺼낼 돈이 없어요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '연금계좌 시작' && s.a0 < 55) w = `다른 돈이 모자라 ${T('IRP', '연금저축·IRP')}를 ${TX.penAge} 전에 꺼내기 시작해요. ${TX.penAge} 전에는 연금으로 받을 수 없어 꺼낸 돈에 ${TX.penOut}가 붙어요. ${TX.penAge}부터는 1년에 ${TX.penSep} 안에서 ${TX.penRateRange}로 낮아져요.`;
  else if (tag === '연금계좌 시작') w = `55세가 지나 ${T('IRP', '연금저축·IRP')}를 연금으로 꺼내기 시작해요. 1년에 ${TX.penSep} 안에서 꺼내면 세금이 ${TX.penRateRange}로 낮아서, 그만큼 다른 계좌에서 덜 꺼내요.`;
  else if (tag === '연금계좌 다 씀') w = '연금저축·IRP를 다 꺼내 썼어요. 남은 다른 돈으로 생활비를 채워요.';
  else if (tag === '현금·ISA 다 씀') w = `현금과 ISA를 다 썼어요. 이제 주식을 팔아 채워요. 주식은 판 돈 전체가 아니라 이익에만 ${T('양도세')}가 붙어요. 오래 갖고 있던 주식일수록 이익이 커서 세금도 늘어요.`;
  else if (tag === '주식 다 팖') w = `주식을 다 팔았어요. 이제 국민연금과 연금저축·IRP로만 지내요. 연금저축·IRP에서 1년에 ${TX.penSep}보다 많이 꺼내게 되어, 꺼낸 돈 전체에 세금이 더 붙어요. 연금저축·IRP 세금이 한 달 ${fmt(pv.tax.pensionAcct)}에서 ${fmt(s.tax.pensionAcct)}로 늘어요.`;
  else if (tag.endsWith('거의 다 씀')) {
    const k = GN.indexOf(tag.replace(' 거의 다 씀', ''));
    const up = [['pen', s.src.pen - pv.src.pen], ['stock', stockM(s) - stockM(pv)], ['cash', s.src.cash - pv.src.cash]].sort((a, b) => b[1] - a[1])[0];
    const before = {pen: pv.src.pen, stock: stockM(pv), cash: pv.src.cash}[up[0]], after = {pen: s.src.pen, stock: stockM(s), cash: s.src.cash}[up[0]];
    w = `남은 ${GN[k]}이 ${fmt(s.b0[k])}뿐이라 이 시기에 다 쓰게 돼요. 그만큼 ${NAME[up[0]]}에서 더 꺼내요(한 달 ${fmt(before)} → ${fmt(after)}).`;
  } else {
    // 그 밖: 가장 많이 늘어난 곳을 숫자로 말해요
    const M = x => ({pen: x.src.pen, stock: stockM(x), cash: x.src.cash, nps: x.src.nps, basic: bas(x)}), a0 = M(pv), a1 = M(s);
    const up = Object.keys(a1).map(k => [k, a1[k] - a0[k]]).sort((a, b) => b[1] - a[1])[0];
    w = up && up[1] >= 1e4 ? `${a0[up[0]] < 1e4 ? `이제 ${NAME[up[0]]}에서도 꺼내요(한 달 ${fmt(a1[up[0]])}).` : `${NAME[up[0]]}에서 꺼내는 돈이 늘어요(한 달 ${fmt(a0[up[0]])} → ${fmt(a1[up[0]])}).`} 계좌마다 세금이 적게 붙는 순서로 나눠 꺼내요.` : '꺼내는 곳의 비중이 조금 바뀌어요.';
  }
  if (s.b1[1] > s.b0[1] * 1.03 && s.b0[1] > 0) w += ` 연금저축·IRP는 1년에 ${TX.penSep} 한도 안에서만 꺼내서, 꺼내는 돈보다 불어나는 돈이 커 오히려 늘어요.`;
  return w;
}
const ageTxt = s => s.a1 >= 100 ? `${s.a0}세부터` : `${s.a0}~${s.a1}세`;

// 흐름 그림 데이터(1년 기준)
const F = D.st.map(s => {
  const take = [stockM(s) * 12, s.src.pen * 12, s.src.cash * 12];
  const chg = s.b0.map((b, k) => (s.b1[k] - b) / s.n);
  const grow = chg.map((c, k) => s.b0[k] > 0 ? Math.max(0, c + take[k]) : 0);
  const tax = (Object.values(s.tax).reduce((a, b) => a + b, 0) - s.unpaid) * 12;
  const outName = [['국민연금', s.src.nps], ['기초연금', bas(s)], ['월세', s.src.rent], ['번 돈', s.src.work]].filter(x => x[1] >= 1e4).map(x => x[0]).join('·');
  return {take, grow, chg, b0: s.b0, nps: outM(s) * 12, outName, tax, net: s.net * 12, a0: s.a0, a1: s.a1};
});

// 시기별 자산 현황: 시작과 끝을 같은 눈금의 막대로
const BMAX = Math.max(...D.st.map(s => s.b0.reduce((a, b) => a + b, 0)), ...D.st.map(s => s.b1.reduce((a, b) => a + b, 0)));
const MIX = D.stockMix, STK_C = ['var(--c-stock)', 'color-mix(in srgb, var(--c-stock) 45%, var(--card))'];
const endLbl = s => s.a1 >= 100 ? '100세 끝' : (s.a1 + 1) + '세';
function stackBar(b){
  const tot = b.reduce((x, y) => x + y, 0);
  const seg = [[b[0], GC[0]], [b[1], GC[1]], [b[2], GC[2]]];
  return `<div class="sb"><div class="sbt">${seg.filter(x => x[0] > 0).map(([v, c]) => `<i style="width:${v / BMAX * 100}%;background:${c}"></i>`).join('')}</div><b class="num">${tot > 0 ? sh(tot) : '0'}</b></div>`;
}
function assetBox(s){
  const rows = [0, 1, 2].filter(k => s.b0[k] > 0 || s.b1[k] > 0);
  const rw = (name, c, a, b, sub) => { const d = b - a; return `<div class="ar${sub ? ' sub' : ''}"><span><i class="dot" style="background:${c}"></i>${name}</span><span class="num">${a > 0 ? sh(a) : '0'} → ${b > 0 ? sh(b) : '0'}</span><b class="num ${d < 0 ? 'neg' : 'pos'}">${Math.abs(d) < 1e4 ? '그대로' : (d > 0 ? '+' : '−') + sh(d)}</b></div>`; };
  return `<div class="sbs"><div class="sbr"><span>${s.a0}세</span>${stackBar(s.b0)}</div><div class="sbr"><span>${endLbl(s)}</span>${stackBar(s.b1)}</div></div>
      <div class="lgd2">${[0, 1, 2].filter(k => s.b0[k] > 0 || s.b1[k] > 0).map(k => `<span><i class="dot" style="background:${GC[k]}"></i>${['주식', '연금계좌', 'ISA·현금'][k]}</span>`).join('')}</div>
      <p>${s.n}년 동안 ${fmt(s.b0.reduce((a, b) => a + b, 0))}에서 ${s.b1.reduce((a, b) => a + b, 0) > 0 ? fmt(s.b1.reduce((a, b) => a + b, 0)) : '0원'}이 돼요.</p>`;
}
// 주식 계획: 배당주·성장주 비율, 배당으로 받는 돈과 파는 돈
function stockBox(s){
  return '';
  const div = s.src.div, sell = s.src.sell, tot = div + sell, dp = Math.round(div / tot * 100);
  return `<div class="box">
      <h4>주식에서 꺼내는 계획 <span class="u">한 달</span></h4>
      <div class="mixbar">${MIX.map((m, j) => `<i style="width:${m.share * 100}%;background:${STK_C[j]}"></i>`).join('')}</div>
      <div class="mixl">${MIX.map((m, j) => `<span><i class="dot" style="background:${STK_C[j]}"></i><b>${m.name} ${Math.round(m.share * 100)}%</b><small>${m.ex} · ${T('배당', '배당')} 연 ${(m.y * 100).toFixed(1)}% · ${sh(s.b0[0] * m.share)}</small></span>`).join('')}</div>
      <div class="rw"><span>배당으로 받는 돈</span><b class="num">${fmt(div)}</b></div>
      <div class="rw"><span>주식을 팔아서 쓰는 돈</span><b class="num">${fmt(sell)}</b></div>
      <div class="rw tot"><span>주식에서 한 달</span><b class="num">${fmt(tot)}</b></div>
      <div class="split"><i style="width:${div / tot * 100}%;background:${STK_C[0]}"></i><i style="width:${sell / tot * 100}%;background:${STK_C[1]}"></i></div>
      <p>${sell < 1e4 ? '배당만으로 충분해서 주식을 거의 팔지 않아요.' : `배당이 주식에서 쓰는 돈의 ${dp}%를 채우고, 나머지 ${fmt(sell)}은 주식을 팔아요. 팔 때는 배당주와 성장주를 갖고 있는 비율대로 팔아요.`}${div * 12 > 1e7 ? ` 배당이 1년에 ${TX.finHealth}을 넘어서 건강보험료가 늘어요.` : ''}</p>
      <button type="button" class="mixgo">배당주 비중 바꿔 보기 ›</button>
    </div>`;
}

// 내 전략 한눈에: 최적 계산이 고른 방법을 계좌별로 한 번 훑기
function strategyHtml(){
  const O = D.strat.opt, infl = a => Math.pow(1 + D.infl, a - D.nowAge), capReal = a => TXN.penSep / infl(a);
  const penSt = D.st.find(s => s.src.pen >= 1e4), npsSt = D.st.find(s => s.src.nps >= 1e4);
  const overSt = D.st.find(s => s.src.pen >= 1e4 && s.tax.pensionAcct / s.src.pen > 0.06);
  const cashEnd = D.st.find((s, i) => i > 0 && s.src.cash < 1e4 && D.st[i - 1].src.cash >= 1e4);
  const divMax = D.div.reduce((m, x) => { const n = x.div * infl(x.a); return n > m.n ? {n, a: x.a} : m; }, {n: 0, a: 0});
  const divOver = D.div.filter(x => x.div * infl(x.a) > 1e7);
  const has = k => D.accts.some(a => a.includes(k));
  // ① 언제 무엇을 쓰나: 나이 축 위 줄 그래프
  const A0 = D.R, A1 = 100, pos = a => (a - A0) / (A1 + 1 - A0) * 100;
  const span = f => { const r = []; D.st.forEach(s => { if (f(s) >= 1e4) { const l = r.at(-1); if (l && l[1] === s.a0 - 1) l[1] = s.a1; else r.push([s.a0, s.a1]); } }); return r; };
  const lanes = [['현금·ISA', 'var(--c-cash)', span(s => s.src.cash)], [has('국내') ? '주식' : '해외주식', 'var(--c-stock)', span(s => s.src.div + s.src.sell)], ['연금저축·IRP', 'var(--c-pen)', span(s => s.src.pen)], ['국민연금', 'var(--c-nps)', span(s => s.src.nps)], ['기초연금', 'var(--c-basic)', span(bas)], ['월세', 'var(--c-rent)', span(s => s.src.rent)], ['은퇴 후 일', 'var(--c-work)', span(s => s.src.work)]].filter(l => l[2].length);
  const ticks = [A0, D.npsStart, 80, 100].filter((v, i, x) => x.indexOf(v) === i).filter((v, i, x) => i === 0 || pos(v) - pos(x[i - 1]) >= 24);   // 너무 가까운 눈금(55세·62세 등)은 빼서 글자가 붙지 않게
  const lane = ([n, c, rs]) => `<div class="ln"><span>${n}</span><div class="lt">${rs.map(([x, y]) => `<i class="${(pos(y + 1) - pos(x)) * 1.55 < (y >= 100 ? 4 : 7) * 7.5 + 10 ? (pos(y + 1) > 62 ? 'nar l' : 'nar') : ''}" style="left:${pos(x)}%;width:${pos(y + 1) - pos(x)}%;background:${c}"><em>${x}${y >= 100 ? '세~' : '~' + y + '세'}</em></i>`).join('')}${n === '연금저축·IRP' && overSt ? `<b class="over" style="left:${pos(overSt.a0)}%;width:${100 - pos(overSt.a0)}%"></b>` : ''}</div></div>`;
  const when = `<div class="lanes">${lanes.map(lane).join('')}<div class="ln ax"><span></span><div class="lt">${ticks.map(t => `<s style="left:${pos(t)}%">${t}세</s>`).join('')}</div></div></div>
    ${overSt ? `<p class="lnote"><i></i>빗금: 1년 한도 ${TX.penSep}을 넘겨 꺼내는 때</p>` : ''}`;
  // ② 계좌별 규칙 카드
  const cards = [];
  if (penSt) cards.push(['var(--c-pen)', T('IRP', '연금저축·IRP'), penSt.a0 < 55 ? `${penSt.a0}세부터 꺼내요(${TX.penAge} 전)` : `${penSt.a0}세부터, 1년에 ${TX.penSep}까지`,
    penSt.a0 < 55 ? `${TX.penAge} 전에는 연금으로 받을 수 없어 꺼낸 돈에 ${TX.penOut}가 붙어요. ${TX.penAge}부터는 1년에 ${TX.penSep} 안에서 꺼내면 ${TX.penRateRange}예요.` : `이 안에서 연금으로 꺼내면 세금이 ${TX.penRateRange}예요. ${TX.penAge} 전에 꺼내거나 한도를 넘기면 ${TX.penOut}까지 올라가요.`,
    overSt ? `${overSt.a0}세부터는 다른 돈을 다 써서 한도를 넘겨 꺼내요` : '',
    `${TX.penSep}은 물가가 올라도 그대로예요. 지금 돈으로 치면 ${Math.max(55, penSt.a0)}세에 약 ${fmt(capReal(Math.max(55, penSt.a0)))}, 80세에 약 ${fmt(capReal(80))}이에요.`]);
  if (has('해외주식')) cards.push(['var(--c-stock)', '해외주식', O.harvest ? `해마다 이익 ${TX.stockBase}만큼 팔았다가 다시 사기` : '모자라는 만큼 팔기',
    `이익 ${TX.stockBase}까지는 ${T('양도세')}가 없어요.${O.harvest ? ' 해마다 세금 없이 이익을 정리해 두면, 나중에 팔 때 세금이 줄어요.' : ` 넘는 이익의 ${TX.stockRate}를 내요.`}`, '', '']);
  if (has('국내')) cards.push(['var(--c-stock)', has('국내주식') ? '국내주식' : '국내상장 해외ETF', '모자라는 만큼 팔기', `${has('국내주식') ? '국내 상장 주식은 대주주가 아니면 팔아도 양도세가 없어요. ' : ''}${has('국내상장') ? `국내상장 해외ETF는 판 이익에 ${TX.divDom}가 붙어요. ` : ''}해외주식을 먼저 쓰고 그다음에 꺼내요.`, '', '']);
  if (has('해외주식')) cards.push(['var(--c-stock)', T('배당', '배당'), divOver.length ? `${divOver[0].a}~${divOver.at(-1).a}세에 1년 ${TX.finHealth} 넘음` : divMax.n < 1e4 ? '배당이 거의 없음' : `1년에 ${TX.finHealth} 아래로 받기`,
    divOver.length ? `${TX.finHealth}을 넘는 해에는 배당 전부가 ${T('건보료')} 계산에 들어가요.` : divMax.n < 1e4 ? `배당이 1년에 1만원도 안 돼서 ${T('건보료')}·세금에 거의 영향이 없어요.` : `가장 많은 해(${divMax.a}세)에도 약 ${fmt(divMax.n)}이라 ${T('건보료')}에 들어가지 않아요.`, '', '']);
  { const cs = span(s => s.src.cash), first = cs[0], ageT = r => r[1] >= 100 ? `${r[0]}세부터` : `${r[0]}~${r[1]}세에`;
    // 현금을 은퇴하자마자 쓰면 '먼저 쓰기', 다른 돈을 먼저 쓰고 나중에 쓰면 그 나이를 그대로 말해요
    if (has('현금')) cards.push(['var(--c-cash)', '현금', !first ? '꺼내 쓰지 않고 두기' : first[0] <= D.R ? `${ageT(first)} 먼저 쓰기` : `${ageT(first)} 쓰기`,
      !first ? '이 계획에서는 다른 돈으로 생활비를 채워서 현금은 그대로 남아요.' : first[0] <= D.R ? '거의 불어나지 않는 돈이라 먼저 써요. 그동안 주식과 연금계좌는 더 불어나요.' : `거의 불어나지 않는 돈이지만, 세금이 적게 붙는 다른 돈을 먼저 쓰고 ${first[0]}세부터 꺼내 써요.`, '', '']); }
  if (npsSt) cards.push(['var(--c-nps)', '국민연금', D.npsSp && D.npsMe ? `나 ${D.npsMe}세, 배우자 ${D.npsSp.age}세부터 받기` : X.retired && npsSt.a0 <= D.nowAge ? '지금 받는 중' : `${npsSt.a0}세부터 받기`, D.npsSp && D.npsMe ? `각자 나이 기준이에요. 배우자가 ${D.npsSp.age}세가 될 때 나는 ${D.npsSp.myAge}세예요. 들어오는 만큼 다른 돈을 덜 꺼내요.` : '들어오는 만큼 다른 돈을 덜 꺼내요.', '', '']);
  { const bs = span(bas); if (bs.length) cards.push(['var(--c-basic)', '기초연금', `${bs[0][0]}세부터 받기(추정)`, `65세부터 소득과 재산이 기준보다 적은 해에 받아요. 국민연금과 따로예요. 재산·소득이 바뀌면 달라져서 추정이에요.`, '', '']); }
  if (!X.direct) cards.push(['var(--c-put)', '은퇴 전', `1년에 ${fmt(D.annualSaving)} 저축`,
    X.saveSet && X.saveSet.length ? `저축은 직접 정한 비율대로 ${X.saveSet.map(x => `${esc(x.n)} ${x.s}%`).join(', ')}로 넣어요.` : `${O.fillPension ? `연금저축·IRP에 먼저(한 해 ${TX.penLimit} 한도) 넣고, ` : ''}${O.openIsa ? `ISA ${TX.isaYear}을 채우고, ` : ''}${O.fillPension || O.openIsa ? '나머지는' : '저축은'} 지금 계좌 비율대로 나눠 넣어요.`, '', D.debtPaid >= 1e4 ? `은퇴할 때 남은 빚 ${fmt(D.debtPaid)}은 모은 돈으로 한 번에 갚아요.` : X.hadDebt ? '빚은 가계부 상환액대로 갚아서 은퇴 전에 끝나요.' : '']);
  if (X.sev > 0 && !X.direct) cards.push(['var(--c-pen)', '퇴직금', `${fmt(X.sev)}을 IRP로 받아 연금으로`, `퇴직금을 한꺼번에 받으면 퇴직소득세를 다 내요. IRP로 옮겨 연금으로 받으면 그 세금의 ${TX.retireRatio10}만 내요(11~20년째 ${TX.retireRatio20}, 21년째부터 ${TX.retireRatio21}).`, '', `${X.sevYears} 일한 퇴직금 기준이에요.`]);
  if (X.rentM > 0) cards.push(['var(--c-rent)', '세 준 집', `월세 ${fmt(X.rentM)} 받기`, X.rentTax >= 1e4 ? `월세에 세금이 붙어요. 1년 월세가 ${TX.rentSepBase} 이하면 ${TX.rentSepRate}로 따로 내는 것과 다른 소득과 합쳐 내는 것 중 적은 쪽으로 계산했어요. 한 달 약 ${fmt(X.rentTax)}이에요.` : `집이 한 채이고 공시가격 ${TX.rentHouseFree} 이하라 월세에 세금이 없어요.`, '', X.houses.some(h => h.use === 'rent' && h.expense == null) && X.rentTax >= 1e4 ? '경비를 몰라서 재산세만 경비로 봤어요. 실제 경비를 넣으면 세금이 줄 수 있어요.' : '']);
  if (X.work) { const W = X.works.length ? X.works : [{who: X.work.who ? 1 : 0, m: X.work.m, to: X.work.to, biz: X.work.biz}], two = W.length > 1, nm = w => w.who ? '배우자' : '나';
    const rule = W.map(w => `${two || w.who ? nm(w) + ' ' : ''}${w.to}세까지 한 달 ${fmt(w.m)}`).join(', ');
    const kinds = [...new Set(W.map(w => w.biz))], why = kinds.length > 1 ? W.map(w => `${nm(w)}는 ${w.biz ? '사업 순수입이라 소득세와 지역 건강보험료' : '월급이라 소득세와 4대보험'}`).join(', ') + '가 붙어요.' : kinds[0] ? '사업 순수입이라 소득세와 지역 건강보험료가 붙어요.' : '월급이라 소득세와 4대보험이 붙어요.';
    cards.push(['var(--c-work)', '은퇴 후 일', rule, why + (two ? ' 나이는 각자 나이예요.' : '') + ' 일하는 동안은 계좌에서 그만큼 덜 꺼내요.', '', '']); }
  if (X.houses.length) cards.push(['var(--c-cash)', '집 세금·건강보험료', '해마다 재산세·종부세와 건보료', `${X.houses.length > 1 ? `집이 ${X.houses.length}채라 1세대 1주택 공제를 받지 못해요. ` : '집 한 채는 1세대 1주택으로 계산했어요. '}재산세·종부세와 집값(공시가격)이 들어가는 ${T('건보료')}를 매년 내요.`, '', '']);
  // 은퇴 전을 맨 앞에, 그다음은 위 '언제 무엇을 꺼내 쓰나요'와 같은 순서
  const ORD = ['은퇴 전', '퇴직금', '은퇴 후 일', '세 준 집', '현금', '해외주식', '국내', '배당', '연금저축·IRP', '국민연금', '기초연금', '집 세금'], ordOf = n => ORD.findIndex(k => n.includes(k));
  cards.sort((x, y) => ordOf(x[1]) - ordOf(y[1]));
  const card = ([c, name, rule, why, warn, more]) => `<div class="rc"><div class="rch"><i style="background:${c}"></i><span>${name}</span></div>
      <p class="rule">${rule}</p><p class="rwhy">${why}</p>${warn ? `<p class="warn">${warn}</p>` : ''}${more ? `<p class="more">${more}</p>` : ''}</div>`;
  return `<div class="sec"><h2>내 전략 한눈에</h2></div>
  <section class="card"><h3 class="sth">언제 무엇을 꺼내 쓰나요</h3>${when}</section>
  <section class="card"><h3 class="sth">계좌마다 이렇게 써요</h3><div class="rcs">${cards.map(card).join('')}</div></section>`;
}
const z0 = v => v >= 1e4 ? fmt(v) : '0원';   // 1만원이 안 되는 돈은 0원으로(결과 화면과 같게)
const stageHtml = D.st.map((s, i) => {
  const pv = D.st[i - 1], f = F[i], tag = tagOf(s, pv);
  const G = f.grow.reduce((a, b) => a + b, 0), Tk = f.take.reduce((a, b) => a + b, 0), C = f.chg.reduce((a, b) => a + b, 0);
  const t0 = s.b0.reduce((a, b) => a + b, 0), t1 = s.b1.reduce((a, b) => a + b, 0);
  const grossM = outM(s) + s.src.pen + s.src.div + s.src.sell + s.src.cash, taxM = Object.values(s.tax).reduce((a, b) => a + b, 0) - s.unpaid;
  const srcRows = [['nps', s.src.nps, 'var(--c-nps)'], ['basic', bas(s), 'var(--c-basic)'], ['work', s.src.work, 'var(--c-work)'], ['rent', s.src.rent, 'var(--c-rent)'], ['cash', s.src.cash, 'var(--c-cash)'], ['div', s.src.div, 'var(--c-stock)'], ['sell', s.src.sell, 'var(--c-stock)'], ['pen', s.src.pen, 'var(--c-pen)']].filter(x => x[1] >= 5e3);
  const SN = {nps: '국민연금', basic: '기초연금', work: '은퇴 후 번 돈', rent: '월세', cash: 'ISA·현금', div: '주식 배당', sell: '주식 판 돈', pen: '연금저축·IRP'};
  const TN = {pensionAcct: '연금저축·IRP 세금', income: '국민연금·금융소득 세금', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '일하는 동안 4대보험', health: '건강보험료', house: '집 보유세'};
  const max = Math.max(G, Tk, 1);
  return `
  <section class="card stage" id="s-${s.a0}">
    <div class="st-h"><h3>${ageTxt(s)}</h3>${tag ? `<span class="chip">${esc(tag)}</span>` : ''}</div>
    <p class="say">${sayOf(s)}</p>
    <div class="why"><b>${pv ? '왜 바뀌나요' : '왜 이렇게 쓰나요'}</b><p>${whyOf(s, pv)}</p></div>
    ${t0 < 1e4 ? '' : `<div class="unit"><span>1년 기준</span></div>
    <div class="mk-flow" data-i="${i}"></div>
    <div class="box">
      <h4>1년에 자산은 <span class="u">1년</span></h4>
      <div class="rw"><span>불어나는 돈</span><b class="num">+${fmt(G)}</b></div>
      <div class="rw"><span>꺼내 쓰는 돈</span><b class="num">−${fmt(Tk)}</b></div>
      ${C - (G - Tk) >= 1e4 ? `<div class="rw"><span>쓰고 남아 다시 넣는 돈</span><b class="num">+${fmt(C - (G - Tk))}</b></div>` : ''}
      <div class="rw tot"><span>자산 변화</span><b class="num ${C < 0 ? 'neg' : ''}">${C >= 0 ? '+' : '−'}${fmt(Math.abs(C))}</b></div>
      <p>${C >= 0 && G < Tk ? `꺼내 쓰는 돈이 불어나는 돈보다 많지만, 쓰고 남은 ${f.outName}을 다시 넣어서 자산이 늘어요.` : C >= 0 ? `불어나는 돈 안에서 꺼내 쓰니까 자산이 줄지 않아요.` : G < 1e5 ? `이 시기 돈은 거의 불어나지 않아서 꺼내는 만큼 줄어요.` : `불어나는 돈보다 ${fmt(-C)} 더 꺼내 써서, 그만큼 모아 둔 돈이 줄어요.`}</p>
      ${assetBox(s)}
    </div>`}
    <div class="box">
      <h4>한 달 생활비 <span class="u">한 달</span></h4>
      ${srcRows.map(([k, v, c]) => `<div class="rw"><span><i class="dot" style="background:${k === 'sell' ? 'color-mix(in srgb, var(--c-stock) 45%, var(--card))' : c}"></i>${SN[k]}에서</span><b class="num">${fmt(v)}</b></div>`).join('')}
      <div class="rw tot"><span>꺼내는 돈</span><b class="num">${z0(grossM)}</b></div>
      <div class="rw"><span>세금·${T('건보료')}</span><b class="num neg">${taxM >= 1e4 ? '−' + fmt(taxM) : '0원'}</b></div>
      ${s.debt >= 1e4 ? `<div class="rw"><span>남은 빚 갚기</span><b class="num neg">−${fmt(s.debt)}</b></div>` : ''}
      <div class="net"><span>손에 남는 돈</span><b class="num">${z0(s.net)}</b></div>
      ${s.short >= 1e4 ? `<div class="rw"><span>모자라는 돈</span><b class="num neg">${fmt(s.short)}</b></div>` : ''}
    </div>
    ${stockBox(s)}
  </section>`;
}).join('');

// 그래프 아래 나이 눈금: 이웃한 눈금끼리 겹치지 않게 gap칸 이상 띄워요(폭이 좁거나 글자를 크게 해도 '65세70세'처럼 붙지 않게)
function axisLabels(ages, want, gap){ let last = -99; return ages.map((g, i) => { if (!want(g, i) || i - last < gap) return ''; last = i; return g + '세'; }); }
// 모으기 그래프(5년마다 눈금, 처음·끝 금액)
const gmax = Math.max(...D.grow.map(g => g.bal));
const growHtml = `<div class="gch"><div class="gtop"><span class="num">${sh(D.grow[0].bal)}</span><span class="num" id="gEnd" data-v="${D.grow.at(-1).bal}" data-v0="${D.grow[0].bal}">${sh(D.grow.at(-1).bal)}</span></div>
  <div class="gbars">${D.grow.map(g => { const put = Math.min(g.put, g.bal); const g0 = D.grow[0]; return `<div title="${g.age}세"><i class="gr" data-h="${(g.bal - put) / gmax * 150}" data-h0="${(g0.bal - Math.min(g0.put, g0.bal)) / gmax * 150}" style="height:${(g.bal - put) / gmax * 150}px"></i><i class="pt" data-h="${put / gmax * 150}" data-h0="${Math.min(g0.put, g0.bal) / gmax * 150}" style="height:${put / gmax * 150}px"></i></div>`; }).join('')}</div>
  <div class="gax">${axisLabels(D.grow.map(g => g.age), (g, i) => i === 0 || g % 5 === 0, 3).map(t => `<span>${t}</span>`).join('')}</div>
  <div class="lgd"><span><i style="background:var(--c-put)"></i>넣은 돈</span><span><i style="background:var(--c-grow)"></i>불어난 몫</span></div></div>`;
const grew = D.preDebt - D.start - D.savedReal - D.refundReal;
// 은퇴 후 자산 흐름(해마다, 주식·연금계좌·ISA·현금 쌓기) — 왼쪽부터 한 해씩 채워지는 애니메이션
const AF = X.after.filter(a => a.age === D.R || a.age % 5 === 0 || a.age === X.after.at(-1).age).filter((a, i, x) => x.findIndex(y => y.age === a.age) === i);
const amax = Math.max(...AF.map(a => a.g.reduce((x, y) => x + y, 0))), atot = a => a.g.reduce((x, y) => x + y, 0);
// 막대는 바닥에서부터 한 해씩 올라와요(예전처럼 모두 은퇴할 때 모습으로 서 있다가 줄어들면, 일찍 바닥나는 계획에서 잠깐 꽉 찬 막대가 보여 헷갈렸어요)
const afterHtml = `<div class="ach"><div class="gtop"><span class="num">${D.R}세 ${sh(atot(AF[0]))}</span><span class="num" id="aEnd" data-v="${atot(AF.at(-1))}" data-v0="${atot(AF[0])}">100세 끝 ${sh(atot(AF.at(-1)))}</span></div>
  <div class="abars" id="abars">${AF.map(a => `<div title="${a.age}세">${[2, 1, 0].map(k => `<i data-h="${a.g[k] / amax * 150}" data-h0="0" style="height:${a.g[k] / amax * 150}px;background:${GC[k]}"></i>`).join('')}</div>`).join('')}</div>
  <div class="gax">${axisLabels(AF.map(a => a.age), (g, i) => i === 0 || (g % 10 === 0 && g <= 100), 2).map(t => `<span>${t}</span>`).join('')}</div>
  <div class="lgd">${[0, 1, 2].map(k => `<span><i style="background:${GC[k]}"></i>${GN[k]}</span>`).join('')}</div></div>`;
const afterSay = (() => { const a = atot(AF[0]), b = atot(AF.at(-1)); const peak = AF.reduce((m, x) => atot(x) > atot(m) ? x : m, AF[0]);
  if (D.lastAge <= 100) return `매달 ${fmt(D.spend)}씩 쓰면 ${D.lastAge + 1}세에 자산이 바닥나요`;
  return b >= a ? `매달 ${fmt(D.spend)}씩 쓰는데도 자산이 ${peak.age === AF.at(-1).age ? '계속' : `${peak.age}세까지`} 늘어나요` : `매달 ${fmt(D.spend)}씩 쓰면서 자산이 조금씩 줄어요`; })();

// 한눈에 보기
const tl = [...(X.direct ? [] : [[D.nowAge, '지금', `${fmt(D.start)}으로 시작해요.`, null]]), [D.R, '은퇴', `${!X.direct && D.debtPaid >= 1e4 ? '빚을 갚고 ' : ''}${fmt(D.atL)}으로 매달 ${fmt(D.spend)}씩 쓰기 시작해요.`, 's-' + D.R]];
// 돈이 바닥난 뒤의 계좌 이야기('주식 다 팖' 등)는 빼고, 바닥나는 나이는 따로 한 줄로. 나이순으로 정렬해요
const DRY = D.lastAge <= 100 ? D.lastAge + 1 : 999, KEEP = ['국민연금 시작', '기초연금 시작'];
D.st.slice(1).forEach((s, i) => { const tg = tagOf(s, D.st[i]);
  if (tg === '모아 둔 돈 다 씀' || tg === '모아 둔 돈 없음' || (s.a0 >= DRY && !KEEP.includes(tg) && !/일 (그만둠|끝남)$/.test(tg))) return;
  tl.push([s.a0, tg, sayOf(s), 's-' + s.a0]); });
if (D.lastAge > 100) tl.push([100, '100세', `${fmt(D.left100.reduce((a, b) => a + b, 0))}이 남아요.`, 's-left']);
else tl.push([DRY, '생활비가 모자라요', '모아 둔 돈을 다 써서 생활비가 모자라기 시작해요.', 's-left']);
tl.sort((a, b) => a[0] - b[0]);
const left = D.left100.reduce((a, b) => a + b, 0);


ROOT.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="rpBack">‹ 뒤로</button><b>은퇴 계산 레포트</b><span></span></div>
<div class="rep">
  <div class="rhead"><small>${X.couple ? '부부' : '혼자'} · ${X.retired ? `지금 ${D.nowAge}세` : `${X.direct ? '' : `지금 ${D.nowAge}세 · `}${D.R}세 은퇴`} · ${Retire.BASE_YEAR}년 세법 기준</small><h1>내 은퇴 계획</h1></div>
  <section class="card">
    <p class="lead">${D.lastAge < D.R ? `${X.retired ? '지금' : D.R + '세에 은퇴하면'} 매달 <em>${fmt(D.spend)}</em>씩<br>쓰기에는 <em class="bad">자산이 모자라요</em>` : `${X.retired ? '지금부터' : D.R + '세에 은퇴하면'}<br>매달 <em>${fmt(D.spend)}</em>씩<br>${D.lastAge > 100 ? '<em>100세 넘어서</em>까지 쓸 수 있어요' : D.lastAge >= D.planAge ? `<em>${D.lastAge}세</em>까지 쓸 수 있어요` : `<em class="bad">${D.lastAge + 1}세</em>에 자산이 바닥나요`}`}</p>
    <div class="kv"><span>${X.retired ? '지금 자산' : X.direct ? '은퇴할 때 자산' : '은퇴할 때 모이는 돈'}${X.retired ? `<small>${D.debtPaid >= 1e4 ? `남은 빚 ${fmt(D.debtPaid)}을 갚은 뒤` : '자산 탭 잔액'}</small>` : X.direct ? '<small>직접 넣은 금액</small>' : D.debtPaid >= 1e4 ? `<small>남은 빚 ${fmt(D.debtPaid)}을 갚은 뒤</small>` : (X.hadDebt ? '<small>빚은 은퇴 전에 다 갚아요</small>' : '')}</span><b class="num">${fmt(D.atL)}</b></div>
    <div class="kv"><span>매달 쓰는 돈<small>세금·건보료를 내고 손에 남는 돈</small></span><b class="num">${fmt(D.spend)}</b></div>
    <div class="kv"><span>100세에 남는 돈<small>세금 내기 전</small></span><b class="num">${D.lastAge > 100 ? fmt(left) : '0원'}</b></div>
    <div class="kv hl"><span>최대로 쓰면<small>${D.planAge}세까지 바닥나지 않는 가장 큰 금액</small></span><b class="num">한 달 ${fmt(D.maxMonthly)}</b></div>
    <p class="fine">모든 금액은 ${T('물가', '현재 물가 기준')}이에요. ${D.house > 0 ? `집(시세 ${fmt(D.house)})은 꺼내 쓰지 않아요. ${X.rentM > 0 ? '월세와 ' : ''}집 세금·건보료만 계산에 넣었어요.` : ''}</p>
  </section>
${strategyHtml()}
  <div class="sec"><h2>한눈에 보기</h2></div>
  <section class="card tl">${tl.map(t => t[3] ? `<button type="button" class="jump" data-to="${t[3]}"><em class="dt"></em><b>${t[0]}세</b><span><strong>${esc(t[1])}</strong><small>${t[2]}</small></span><i>›</i></button>` : `<div class="jump nolink"><em class="dt"></em><b>${t[0]}세</b><span><strong>${esc(t[1])}</strong><small>${t[2]}</small></span><i></i></div>`).join('')}</section>
  ${X.direct ? `<div class="sec"><h2><span class="sno">1</span>${X.retired ? '지금 자산' : '은퇴할 때 자산'}</h2></div>
  <section class="card"><p class="lead">${X.retired ? `지금 자산 ${fmt(D.atL)}으로 시작해요` : `직접 넣은 ${fmt(D.atL)}으로 시작해요`}</p>
    ${X.accts.map(a => { const sub = [a.n ? a.k : '', a.o === '배우자' ? '배우자 이름' : ''].filter(Boolean).join(' · '); return `<div class="kv"><span>${a.n ? esc(a.n) : a.k}${sub ? `<small>${sub}</small>` : ''}</span><b class="num">${fmt(a.v)}</b></div>`; }).join('')}
    ${D.debtPaid >= 1e4 ? `<div class="kv minus"><span>− 남은 빚 갚기<small>모아 둔 돈으로 한 번에</small></span><b class="num">−${fmt(D.debtPaid)}</b></div>` : ''}
    <div class="kv hl"><span><b style="color:inherit">= ${X.retired ? '지금부터 쓰는 돈' : '은퇴할 때'}</b></span><b class="num">${fmt(D.atL)}</b></div>
    <p class="fine">${X.retired ? `이미 은퇴한 나이라 지금 자산에서 바로 꺼내 쓴다고 계산했어요.${X.debtNow >= 1e4 ? ` 남은 빚 ${fmt(X.debtNow)}은 한 번에 갚지 않고 ${X.repay > 0 ? `가계부 상환액(1년 ${fmt(X.repay)})대로` : '10년에 나눠'} 해마다 갚아요.` : ''}` : '은퇴할 때 자산을 바로 넣어서, 모으는 동안은 계산하지 않았어요.'}</p></section>` : `
  <div class="sec"><h2><span class="sno">1</span>은퇴할 때까지 모으기</h2></div>
  <section class="card">
    <p class="lead">해마다 ${fmt(D.annualSaving)}씩 모으고, 물가를 빼고 1년에 약 ${(Math.round(D.realRet * 1000) / 10)}%씩 불어나요</p>
    ${growHtml}
    <div class="kv"><span>지금 자산</span><b class="num">${fmt(D.start)}</b></div>
    <div class="kv"><span>+ ${D.R - D.nowAge}년 동안 저축</span><b class="num">${fmt(D.savedReal)}</b></div>
    <div class="kv"><span>+ 돌려받은 세금<small>연금저축·IRP에 넣어 돌려받은&nbsp;돈</small></span><b class="num">${fmt(D.refundReal)}</b></div>
    <div class="kv"><span>+ 불어난 몫</span><b class="num">${fmt(grew)}</b></div>
    ${X.sev >= 1e4 ? `<div class="kv"><span>+ 퇴직금<small>은퇴할 때 IRP로 받아요</small></span><b class="num">${fmt(X.sev)}</b></div>` : ''}
    ${D.debtPaid >= 1e4 ? `<div class="kv minus"><span>− 남은 빚 갚기<small>은퇴할 때 모은 돈으로 한 번에</small></span><b class="num">−${fmt(D.debtPaid)}</b></div>` : ''}
    <div class="kv hl"><span><b style="color:inherit">= 은퇴할 때</b></span><b class="num">${fmt(D.atL)}</b></div>
    <p class="fine">투자 계좌 평균 수익률 ${Math.round(D.ret * 1000) / 10}%에서 물가 ${Math.round(D.infl * 1000) / 10}%를 빼고 계산했어요. ${X.hadDebt ? '빚은 가계부 상환액만큼 해마다 갚다가 은퇴할 때 남은 만큼 한 번에 갚는다고 봤어요.' : ''}</p>
  </section>`}
  <div class="sec"><h2><span class="sno">2</span>은퇴 후 자산은 이렇게 바뀌어요</h2></div>
  <section class="card">
    <p class="lead">${afterSay}</p>
    ${afterHtml}
    <p class="fine">국민연금·월세가 들어오고 생활비·세금을 쓴 뒤 해마다 남는 자산이에요. 아래에서 시기마다 자세히 볼 수 있어요.</p>
  </section>
  <div class="sec"><h2><span class="sno">3</span>은퇴 후, 시기마다 꺼내 쓰는 돈</h2></div>
  ${stageHtml}
  <div class="sec" id="s-left"><h2><span class="sno">4</span>100세에 남는 돈</h2></div>
  <section class="card">
    <p class="lead">${D.lastAge > 100 ? `100세가 되어도<br><em>${fmt(left)}</em>이 남아요` : D.lastAge >= D.planAge ? `계획한 ${D.planAge}세까지 쓸 수 있어요` : `${D.lastAge + 1}세에 바닥나요`}</p>
    ${D.lastAge > 100 ? `<div class="left">${[0, 1, 2].filter(k => D.left100[k] >= 1e4).map(k => `<div class="rw"><span><i class="dot" style="background:${GC[k]}"></i>${GN[k]}</span><b class="num">${fmt(D.left100[k])}</b></div>`).join('')}</div>
    <p class="fine">${D.left100[1] >= 1e4 ? `연금저축·IRP는 1년에 ${TX.penSep} 한도 안에서 천천히 꺼내서 마지막까지 남아요. ` : ''}세금을 내기 전 금액이라, 한꺼번에 찾으면 세금이 붙어요.<br>이 돈을 살면서 더 쓰고 싶다면 매달 최대 ${fmt(D.maxMonthly)}까지 쓸 수 있어요.</p>` : D.lastAge >= D.planAge ? `<p class="fine">${D.lastAge + 1}세부터는 모자라요. 더 오래 대비하려면 계획 개선하기에서 방법을 볼 수 있어요.</p>` : `<p class="fine">${D.planAge}세까지 쓰려면 한 달 생활비를 ${fmt(D.maxMonthly)} 안으로 줄여야 해요. 계획 개선하기에서 바닥나는 나이를 늦추는 방법을 볼 수 있어요.</p>`}
  </section>
  <button type="button" class="card go" id="rpGo"><span><b>결과 화면에서 자세히 보기</b><small>나이별 자산, 주식 전략, 세금을 보고 바꿀 수 있어요</small></span><i>›</i></button>
  <div class="rnote"><b>알아 두세요</b><ul><li>투자 계좌 수익률 평균 ${Math.round(D.ret * 1000) / 10}%, 물가 ${Math.round(D.infl * 1000) / 10}%로 계산했어요. 실제 수익률은 해마다 달라요.</li><li>${Retire.BASE_YEAR}년 세법으로 계산했어요. 세법이 바뀌면 금액도 달라져요.</li><li>계산 결과일 뿐 투자 추천이 아니에요.</li></ul></div>
</div>
</div>
<div class="dim" id="dim"></div>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><h3 id="shT"></h3><p id="shP"></p><button type="button" id="shX">닫기</button></div>`;
$id('rpBack').onclick = rtxBack;
$id('rpGo').onclick = () => { if (RTX.stack.length > 1 && RTX.stack.at(-2).page === 'result') rtxBack(); else { rtxBack(); setTimeout(() => rtxResultOpen(), 50); } };
const FLOWS = F;
(function(){
  // 용어 풀이
  const sheet = $id('sheet'), dim = $id('dim');
  let lastBtn = null;
  const closeSheet = () => { sheet.classList.remove('on'); dim.classList.remove('on'); if (lastBtn) lastBtn.focus(); };
  ROOT.addEventListener('click', e => {
    const b = e.target.closest('.term'); if (!b) return;
    const t = TERMS[b.dataset.t]; if (!t) return;
    lastBtn = b; $id('shT').textContent = t[0]; $id('shP').textContent = t[1];
    sheet.classList.add('on'); dim.classList.add('on'); $id('shX').focus();
  });
  $id('shX').onclick = closeSheet; dim.onclick = closeSheet;
  ROOT.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('on')) closeSheet(); });
  // 한눈에 보기 → 시기로 이동
  ROOT.querySelectorAll('.jump[data-to]').forEach(b => b.onclick = () => { const el = $id(b.dataset.to); if (el) el.scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'}); });

  // 돈의 흐름 그림(1년 기준)
  const MAN = 1e4, cl = t => Math.max(0, Math.min(1, t)), ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, lerp = (a, b, t) => a + (b - a) * t;
  const fmt = v => { v = Math.round(Math.abs(v) / MAN); if (!v) return '1만원 미만'; const e = Math.floor(v / 1e4), m = v % 1e4; return (e ? e + '억' : '') + (m ? (e ? ' ' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
  const sh = v => { v = Math.abs(v) / MAN; return v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'; };
  const COL = ['var(--c-stock)', 'var(--c-pen)', 'var(--c-cash)'], NAME = ['주식', '연금계좌', 'ISA·현금'];
  const X = [0, 62, 124], CW = 52, LX = 226, LW = 64, FLOOR = 210, BASE = 60, MINLEFT = 22;
  const maxGross = Math.max(...FLOWS.map(f => f.take.reduce((a, b) => a + b, 0) + f.nps), 1), K = 140 / maxGross;
  const still = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  function build(el, f){
    const g = f.grow.map(v => Math.min(70, v * K)), h = f.take.map(v => v * K), has = f.b0.map(b => b > 0);
    // 꺼낸 뒤에도 원금이 남아 보이게: 막대는 늘 ${MINLEFT}px 이상 남겨요
    const base = h.map((x, k) => Math.min(150, Math.max(BASE, x - g[k] + MINLEFT)));
    const items = []; let stack = 0;
    if (f.nps * K >= 1) { items.push({k: 'nps', h: f.nps * K, y1: FLOOR - f.nps * K, amt: f.nps}); stack += f.nps * K; }
    [0, 1, 2].forEach(k => { if (has[k] && h[k] >= 1) { items.push({k, h: h[k], y1: FLOOR - stack - h[k], amt: f.take[k]}); stack += h[k]; } });
    const gross = stack, taxH = Math.min(gross, f.tax * K);
    const G = f.grow.reduce((a, b) => a + b, 0), T = f.take.reduce((a, b) => a + b, 0);
    el.innerHTML = `<div class="mk-track"><div class="mk-pin">
      <div class="mk-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="mk-cap" aria-live="polite">
        <span data-ph="0">1년 동안 자산이 불어나요<br><b>모두 +${fmt(G)}</b></span>
        <span data-ph="1">생활비로 쓸 만큼 꺼내요<br><b>자산에서 ${fmt(T)}</b>${f.nps >= MAN ? ` <small>+ ${f.outName} ${sh(f.nps)}</small>` : ''}</span>
        <span data-ph="2">꺼낸 돈에서<br><b style="color:var(--bad)">세금·건보료 ${fmt(f.tax)}이 빠져요</b></span>
        <span data-ph="3">손에 남는 생활비<br><b style="color:var(--accent)">1년 ${fmt(f.net)} (매달 ${fmt(f.net / 12)})</b></span>
      </div>
      <div class="mk-stage" role="img" aria-label="1년에 자산이 ${fmt(G)} 불어나고, ${fmt(T)}을 꺼내 세금 ${fmt(f.tax)}을 내고 ${fmt(f.net)}이 생활비로 남아요">
        <div class="mk-floor"></div>
        <i class="mk-slot" style="left:${LX - 2}px;width:${LW + 4}px;top:${FLOOR - gross - 2}px;height:${gross + 2}px"></i>
        ${[0, 1, 2].map(k => `<i class="mk-col ${has[k] ? '' : 'none'}" data-k="${k}" style="left:${X[k]}px;width:${CW}px;background:${COL[k]}"><em>≈</em></i>
          <i class="mk-gap" data-k="${k}" style="left:${X[k]}px;width:${CW}px;border-color:${COL[k]}"></i>
          <i class="mk-base" data-k="${k}" style="left:${X[k] - 4}px;width:${CW + 8}px;top:${FLOOR - base[k] - 1}px"></i>
          <span class="mk-net" data-k="${k}" style="left:${X[k] - 14}px;width:${CW + 28}px"></span>
          <span class="mk-up" data-k="${k}" style="left:${X[k] - 12}px;width:${CW + 24}px">${has[k] && f.grow[k] >= MAN * 10 ? '+' + sh(f.grow[k]) : ''}</span>
          <div class="mk-lab" style="left:${X[k] - 9}px;width:${CW + 18}px"><b>${NAME[k]}</b><span class="av" data-k="${k}">${has[k] ? sh(f.b0[k]) : '없음'}</span></div>`).join('')}
        <i class="mk-lv" style="left:${LX}px;width:${LW}px;top:${FLOOR}px;height:0"></i>
        ${items.map((it, i) => `<i class="mk-chunk" data-i="${i}"></i><span class="mk-cl" data-i="${i}">${sh(it.amt)}</span>`).join('')}
        ${f.nps >= MAN ? `<span class="mk-npsl" style="left:${LX - 20}px;width:${LW + 40}px;top:${FLOOR - f.nps * K - 64}px">${f.outName}</span>` : ''}
        <i class="mk-tax" style="left:${LX}px;width:${LW}px;top:${FLOOR - gross}px;height:${taxH}px"></i>
        <span class="mk-taxl" style="top:${Math.max(0, FLOOR - gross - 30)}px">−${sh(f.tax)} 세금·건보료</span>
        <span class="mk-arrow" aria-hidden="true">→</span>
        <div class="mk-lab" style="left:${LX - 10}px;width:${LW + 20}px"><b>생활비</b><span class="lvs">1년</span></div>
      </div>
      <button type="button" class="again">다시 보기</button>
    </div></div>`;
    { const st = el.querySelector('.mk-stage'), w = el.clientWidth; if (w && w < 300) st.style.zoom = (w / 300).toFixed(3); }   // 좁은 화면(폭 320 등)에서는 그림 전체를 줄여 좌우로 넘치지 않게
    el._g = {f, g, h, has, base, items, gross, taxH};
  }
  function draw(el, p){
    const {g, h, has, base, items, gross, taxH, f} = el._g;
    const t1 = ease(cl(p / .3)), t2 = cl((p - .3) / .35), t3 = ease(cl((p - .65) / .2));
    const ph = p < .3 ? 0 : p < .65 ? 1 : p < .88 ? 2 : 3;
    el.querySelectorAll('.mk-cap > span').forEach(c => c.classList.toggle('on', +c.dataset.ph === ph));
    el.querySelectorAll('.mk-dots i').forEach((d, i) => d.classList.toggle('on', i <= ph));
    const N = items.length, st = N > 1 ? Math.min(.22, .6 / (N - 1)) : 0;
    const prog = items.map((it, i) => ease(cl((t2 - i * st) / (1 - (N - 1) * st))));
    [0, 1, 2].forEach(k => {
      const bar = el.querySelector(`.mk-col[data-k="${k}"]`), ii = items.findIndex(it => it.k === k), off = ii >= 0 && prog[ii] > 0;
      const ht = has[k] ? base[k] + g[k] * t1 - (off ? h[k] : 0) : 4;
      bar.style.top = (FLOOR - ht) + 'px'; bar.style.height = ht + 'px';
      el.querySelector(`.mk-base[data-k="${k}"]`).style.opacity = has[k] && t1 > 0 ? 1 : 0;
      // 꺼낸 뒤: 원금보다 줄면 줄어든 만큼 빈 자리, 늘면 점선 위로 늘어난 만큼
      const pq = ii >= 0 ? prog[ii] : 0, net = f.grow[k] - f.take[k], gap = el.querySelector(`.mk-gap[data-k="${k}"]`), nl = el.querySelector(`.mk-net[data-k="${k}"]`);
      const after = base[k] + g[k] - (ii >= 0 ? h[k] : 0);
      if (has[k] && off && after < base[k] - .5) { gap.style.top = (FLOOR - base[k]) + 'px'; gap.style.height = (base[k] - after) + 'px'; gap.style.opacity = pq; }
      else gap.style.opacity = 0;
      if (has[k] && (off || (ii < 0 && t2 > 0)) && Math.abs(net) >= MAN) {
        nl.textContent = (net < 0 ? '−' : '+') + sh(net); nl.className = 'mk-net ' + (net < 0 ? 'dn' : 'upn');
        nl.style.top = (FLOOR - Math.max(base[k], ht) - 20) + 'px'; nl.style.opacity = ii < 0 ? cl(t2 * 3) : pq;
      } else nl.style.opacity = 0;
      const pk = ii >= 0 ? prog[ii] : 0, av = el.querySelector(`.av[data-k="${k}"]`);
      if (has[k]) av.textContent = sh(f.b0[k] + f.grow[k] * t1 - f.take[k] * pk);
      const up = el.querySelector(`.mk-up[data-k="${k}"]`); up.style.top = (FLOOR - base[k] - g[k] * t1 - 20) + 'px'; up.style.opacity = off ? 0 : t1;
    });
    let landed = 0;
    items.forEach((it, i) => {
      const c = el.querySelector(`.mk-chunk[data-i="${i}"]`), q = prog[i], lb = el.querySelector(`.mk-cl[data-i="${i}"]`);
      if (q >= 1) { landed += it.h; c.style.opacity = 0; lb.style.opacity = 0; return; }
      const isN = it.k === 'nps';
      const x0 = isN ? LX : X[it.k], w0 = isN ? LW : CW, y0 = isN ? it.y1 - 44 : FLOOR - base[it.k] - g[it.k];
      const x = lerp(x0, LX, q), y = lerp(y0, it.y1, q) - (isN ? 0 : 34 * Math.sin(Math.PI * q)), w = lerp(w0, LW, q);
      const m = cl((q - .5) / .45) * 100, from = isN ? 'var(--c-nps)' : COL[it.k];
      c.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${it.h}px;opacity:${q > 0 ? (isN ? cl(q * 3) : 1) : 0};border-radius:${(1 - q) * 4}px;background:color-mix(in srgb, var(--c-live) ${m}%, ${from})`;
      const inside = it.h >= 18;
      lb.style.cssText = `left:${x - 10}px;width:${w + 20}px;top:${inside ? y + it.h / 2 - 9 : y - 19}px;color:${inside ? '#fff' : 'var(--ink)'};opacity:${q > 0 ? 1 - cl((q - .8) * 5) : 0}`;
    });
    const n = el.querySelector('.mk-npsl'); if (n) n.style.opacity = items[0] && items[0].k === 'nps' ? cl(prog[0] * 4) * (1 - cl((prog[0] - .75) * 4)) : 0;
    const lvH = Math.max(0, landed - (t3 > 0 ? taxH : 0)), lv = el.querySelector('.mk-lv');
    lv.style.top = (FLOOR - lvH) + 'px'; lv.style.height = lvH + 'px';
    const tx = el.querySelector('.mk-tax'), a = cl(t3 / .35), b = cl((t3 - .35) / .65);
    tx.style.opacity = t3 > 0 ? 1 - b : 0; tx.style.background = `color-mix(in srgb, var(--bad) ${a * 100}%, var(--c-live))`; tx.style.transform = `translate(${b * 14}px,${-b * 26}px)`;
    el.querySelector('.mk-taxl').style.opacity = cl((t3 - .3) / .3);
    const lvAmt = items.reduce((t, it, i) => t + it.amt * prog[i], 0) - f.tax * t3;
    el.querySelector('.lvs').textContent = lvAmt >= MAN ? '1년 ' + sh(lvAmt) : '1년';
  }

  let mode = 'play'; try { mode = 'play'; } catch (e) {}
  const flows = [...ROOT.querySelectorAll('.mk-flow')];
  flows.forEach(el => { build(el, FLOWS[+el.dataset.i]); draw(el, still ? 1 : 0); el.querySelector('.again').onclick = () => play(el); });
  const TL = [[0, .3, 1500], [.3, .3, 900], [.3, .65, 2600], [.65, .65, 800], [.65, .88, 1400], [.88, .88, 400], [.88, 1, 500]];
  const TOTAL = TL.reduce((s, x) => s + x[2], 0);
  function play(el){
    if (still) return;
    cancelAnimationFrame(el._raf); el._played = true; el.querySelector('.again').classList.remove('show');
    const t0 = performance.now();
    const step = now => { let t = now - t0, p = 1; for (const [a, b, d] of TL) { if (t < d) { p = a + (b - a) * (t / d); break; } t -= d; }
      draw(el, p); if (now - t0 < TOTAL) el._raf = requestAnimationFrame(step); else { draw(el, 1); if (mode === 'play') el.querySelector('.again').classList.add('show'); } };
    el._raf = requestAnimationFrame(step);
  }
  function layout(){
    const vh = innerHeight;
    flows.forEach(el => { const tr = el.querySelector('.mk-track'), pin = el.querySelector('.mk-pin');
      el.classList.toggle('scroll', mode === 'scroll' && !still);
      if (mode === 'scroll' && !still) { const ph = pin.offsetHeight; pin.style.top = Math.max(60, (vh - ph) / 2) + 'px'; tr.style.height = (ph + vh * 1.1) + 'px'; }
      else { pin.style.top = ''; tr.style.height = ''; } });
  }
  function onScroll(){
    if (still) return;
    const vh = innerHeight;
    flows.forEach(el => {
      const tr = el.querySelector('.mk-track'), pin = el.querySelector('.mk-pin'), r = tr.getBoundingClientRect();
      if (mode === 'scroll') draw(el, cl(((parseFloat(pin.style.top) || 0) - r.top) / (r.height - pin.offsetHeight)));
      else { const pr = pin.getBoundingClientRect();
        if (pr.top > vh) { if (el._played) { cancelAnimationFrame(el._raf); el._played = false; el.querySelector('.again').classList.remove('show'); draw(el, 0); } }
        else if (!el._played && pr.top + pr.height / 2 < vh * .62 && pr.bottom > 0) play(el); }
    });
  }
  function setMode(m){
    mode = m; try { void 0; } catch (e) {}
    ROOT.querySelectorAll('.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    flows.forEach(el => { cancelAnimationFrame(el._raf); el._played = false; el.querySelector('.again').classList.remove('show'); draw(el, still ? 1 : 0); });
    layout(); onScroll();
  }
  ROOT.querySelectorAll('.mode button').forEach(b => b.onclick = () => setMode(b.dataset.m));
  let raf = 0;
  ROOT.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, {passive: true});
  addEventListener('resize', () => { layout(); onScroll(); });
  setMode(mode === 'scroll' ? 'scroll' : 'play');
})();

// 은퇴할 때까지 모으기: 처음엔 모든 막대가 첫 막대 높이 → 왼쪽부터 하나씩 자라요
(function(){
  const box = ROOT.querySelector('.gbars'); if (!box) return;
  const bars = [...box.children], end = $id('gEnd');
  const still2 = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const shv = v => { v = Math.abs(v) / 1e4; return v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'; };
  let raf = 0, played = false;
  const set = t => {   // t: 0~1, 막대 i는 차례대로 자람
    const n = bars.length, per = 1 / n;
    let shown = +end.dataset.v0;
    bars.forEach((b, i) => { const q = Math.max(0, Math.min(1, (t - i * per * .8) / (per * 2.2))), e = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
      b.querySelectorAll('i').forEach(x => x.style.height = (+x.dataset.h0 + (+x.dataset.h - +x.dataset.h0) * e) + 'px');
      if (q > 0) shown = +end.dataset.v0 + (+end.dataset.v - +end.dataset.v0) * (i / (n - 1)) * 1; });
    end.textContent = shv(+end.dataset.v);   // 끝 금액은 처음부터 최종 값
  };
  const play = () => { played = true; const t0 = performance.now(), D = 2600;
    const step = now => { const t = Math.min(1, (now - t0) / D); set(t); if (t < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  if (still2) { set(1); return; }
  set(0);
  const check = () => { const r = box.getBoundingClientRect(), vh = innerHeight;
    if (!played && r.top < vh * .75 && r.bottom > 0) play();
    else if (played && r.top > vh) { cancelAnimationFrame(raf); played = false; set(0); } };
  ROOT.addEventListener('scroll', check, {passive: true}); check();
})();

// 은퇴 후 자산 흐름: 모든 막대가 은퇴할 때 높이로 서 있다가, 각 나이의 크기·비율로 바뀌어요(모으기 그래프와 같은 움직임)
(function(){
  const box = $id('abars'); if (!box) return;
  const segs = [...box.querySelectorAll('i')], end = $id('aEnd');
  const still3 = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const shv = v => { v = v / 1e4; return v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'; };
  const ez = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const set = t => { const e = ez(t); segs.forEach(b => b.style.height = (+b.dataset.h0 + (+b.dataset.h - +b.dataset.h0) * e) + 'px');
    end.textContent = '100세 끝 ' + shv(+end.dataset.v); };   // 끝 금액은 그림이 움직이기 전부터 최종 값으로(움직이는 중간 값이 결과로 오해되지 않게)
  if (still3) { set(1); return; }
  let played = false, raf = 0; set(0);
  const play = () => { played = true; const t0 = performance.now(), D = 2600;
    const step = now => { const t = Math.min(1, (now - t0) / D); set(t); if (t < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  const check = () => { const r = box.getBoundingClientRect(), vh = innerHeight; if (!played && r.top < vh * .75 && r.bottom > 0) play(); if (played && r.top > vh) { cancelAnimationFrame(raf); played = false; set(0); } };
  ROOT.addEventListener('scroll', check, {passive: true}); check();
})();

}
