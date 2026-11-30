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
