// 은퇴 설계: 계산 내역(11/29 시안). 한 시기 = 장부 한 장: 들어오는 돈 → 세금·건보료 → 손에 남는 돈.
// 시안 tools/retire/mockups/gen-detail.js(개선안)를 앱에서 바로 계산하게 옮김.
'use strict';
function rtxDetailOpen(atAge){
  return rtxOpen('detail', ROOT => {
    ROOT.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="dBack">‹ 뒤로</button><b>계산 내역</b><span></span></div><div id="dBody"><section class="card"><p class="fine">계산 중…</p></section></div></div>`;
    ROOT.querySelector('#dBack').onclick = rtxBack;
    rtxPlanNow().then(N => { if (!N || !ROOT.isConnected) return; ROOT.querySelector('#dBody').innerHTML = rtxDetailBody(N, atAge); rtxDetailBind(ROOT); })
      .catch(() => { ROOT.querySelector('#dBody').innerHTML = '<section class="card"><p class="fine">계산하지 못했어요</p></section>'; });
  });
}
function rtxDetailModel(N){
  const r = N.r, p = r.params;
  const won = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4;
    return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
  const rows = r.rows.filter(x => x.phase === 'retire' && x.age <= 100);
  const mo = x => v => (v || 0) / 12 / x.infl;
  const month = x => { const m = mo(x), t = x.tax;
    const inc = {nps: m(x.publicPension), basic: m(x.basicPension), work: m(x.work), rent: m(x.rent), pen: m(x.take.pensionIn + x.take.pensionOut),
      div: m(x.dividend), sell: m(x.take.foreign + x.take.kretf + x.take.domestic), cash: m(x.take.cash + x.take.isa + x.interest)};
    const tax = {pensionAcct: m(t.pensionAcct), income: m(t.income), foreignDivTax: m(t.foreignDivTax), stock: m(t.stock), isa: m(t.isa),
      rent: m(t.rent), social: m(t.social), health: m(t.health), house: m(t.house)};
    const net = m(Math.max(0, x.need - x.short - (x.debtRepay || 0))), debt = m(x.debtRepay), short = m(x.short);
    const inSum = Object.values(inc).reduce((a, b) => a + b, 0), taxSum = Object.values(tax).reduce((a, b) => a + b, 0);
    return {age: x.age, inc, tax, net, debt, short, need: m(x.need), inSum, taxSum, extra: Math.max(0, inSum - taxSum - net - debt), pm: x.pensionMethod || '', finOver: !!x.finOver}; };
  const M = rows.map(month);
  // 시기: 생활비가 들어오는 곳이 바뀔 때마다 나눔
  const sig = y => ['nps', 'work', 'rent', 'pen', 'sell', 'cash'].filter(k => y.inc[k] >= 1e4).join() + (y.short >= 1e4 ? '|short' : '');
  const st = []; M.forEach((y, i) => { if (!st.length || sig(y) !== sig(M[i - 1])) st.push({ys: []}); st.at(-1).ys.push(y); });
  const merged = []; st.forEach((s, i) => { if (s.ys.length < 2 && st[i + 1]) st[i + 1].ys = s.ys.concat(st[i + 1].ys); else if (s.ys.length < 2 && merged.length) merged.at(-1).ys.push(...s.ys); else merged.push(s); });
  const has = (y, k) => y.inc[k] >= 1e4;
  const tag = (s, prev) => { const y = s.ys[0], q = prev && prev.ys.at(-1);
    if (!q) return y.age < (p.npsStart || 65) ? '국민연금 받기 전' : '은퇴 직후';
    if (y.short >= 1e4 && !(q.short >= 1e4)) return '모아 둔 돈 다 씀';
    if (has(y, 'nps') && !has(q, 'nps')) return '국민연금 시작';
    if (!has(y, 'work') && has(q, 'work')) return '일 그만둠';
    if (has(y, 'sell') && !has(q, 'sell')) return '주식 팔기 시작';
    if (has(y, 'pen') && !has(q, 'pen')) return '연금계좌 시작';
    if (!has(y, 'pen') && has(q, 'pen')) return '연금계좌 다 씀';
    if (!has(y, 'cash') && has(q, 'cash')) return '현금·ISA 다 씀';
    if (!has(y, 'sell') && has(q, 'sell')) return '주식 다 팖';
    return '꺼내는 곳이 바뀜'; };
  const avg = (ys, g) => ys.reduce((t, y) => t + g(y), 0) / ys.length;
  const pick = (ys, k) => Object.fromEntries(Object.keys(ys[0][k]).map(n => [n, avg(ys, y => y[k][n])]));
  const stages = merged.map((s, i) => { const ys = s.ys, mid = ys[Math.floor(ys.length / 2)];
    return {a0: ys[0].age, a1: ys.at(-1).age, tag: tag(s, merged[i - 1]), inc: pick(ys, 'inc'), tax: pick(ys, 'tax'),
      net: avg(ys, y => y.net), debt: avg(ys, y => y.debt), short: avg(ys, y => y.short), need: avg(ys, y => y.need), extra: avg(ys, y => y.extra),
      inSum: avg(ys, y => y.inSum), taxSum: avg(ys, y => y.taxSum), pm: mid.pm, finOver: ys.some(y => y.finOver)}; });
  return {p, won, stages};
}
function rtxDetailBody(N, atAge){
  const {p, won, stages} = rtxDetailModel(N);
  if (!stages.length) return '<section class="card"><p class="fine">은퇴 후 계산할 해가 없어요. 은퇴 나이와 계획 나이를 확인해 주세요.</p></section>';
  const SRC = [['nps', '국민연금', 'var(--c-nps)', () => `${p.npsStart}세부터`], ['basic', '기초연금', 'var(--c-nps)', () => '추정'],
    ['work', '은퇴 후 번 돈', 'var(--c-work)', () => ''], ['rent', '월세', 'var(--c-rent)', () => ''],
    ['pen', '연금저축·IRP', 'var(--c-pen)', s => s.pm.includes('분리과세') || s.pm.includes('종합과세') ? `한 해 ${TX.penSep} 넘음` : `한 해 ${TX.penSep} 안`],
    ['div', '주식 배당', 'var(--c-stock)', () => ''], ['sell', '주식 판 돈', 'color-mix(in srgb, var(--c-stock) 45%, var(--card))', () => ''],
    ['cash', 'ISA·현금', 'var(--c-cash)', () => '']];
  const TAX = [['pensionAcct', '연금저축·IRP 세금', s => s.pm.includes('분리과세') ? `${TX.penSepRate} 분리과세` : s.pm.includes('종합과세') ? '종합과세' : `${TX.penRateRange}`],
    ['income', '종합소득세', () => `${TX.incomeRange}`], ['rent', '월세 소득세', () => `${TX.rentSepRateL} 분리과세`],
    ['foreignDivTax', '해외 배당 세금', () => `미국 ${TX.usDiv}`], ['stock', '해외주식 양도세', () => `${TX.stockBase} 넘는 이익 ${TX.stockRate}`], ['isa', 'ISA 세금', () => `${TX.isaOver}`],
    ['social', '4대보험', () => '은퇴 후 일할 때'], ['health', '건강보험료', () => '장기요양 포함'], ['house', '재산세·종부세', () => '']];
  const line = (n, sub, v, opt = {}) => `<div class="ln${opt.cls ? ' ' + opt.cls : ''}"><span class="nm">${opt.dot ? `<i class="dot" style="background:${opt.dot}"></i>` : ''}${n}${sub ? `<small>${sub}</small>` : ''}</span><b class="num">${opt.minus ? '−' : ''}${won(v)}</b></div>`;
  const view = s => {
    const ins = SRC.filter(([k]) => s.inc[k] >= 1e4), txs = TAX.filter(([k]) => s.tax[k] >= 5e3);
    const tot = s.inSum || 1, gap = Math.max(0, s.need - s.net - s.debt);
    // 막대: 아래 목록과 같은 색으로 들어오는 곳별, 세금·건보료는 회색 (12/1)
    const go = [...ins.map(([k, , c]) => [s.inc[k], c]), [s.taxSum, 'var(--faint)']].filter(([v]) => v >= 1e4);
    return `<div class="ldg">
      <div class="where" role="img" aria-label="들어오는 돈 ${won(s.inSum)}, 세금·건보료 ${won(s.taxSum)}, 손에 남는 돈 ${won(s.net)}">${go.map(([v, c]) => `<i style="flex:${v / tot};background:${c}"></i>`).join('')}</div>
      <div class="blk">${line('들어오는 돈', '', s.inSum, {cls: 'hd'})}${ins.map(([k, n, c, sub]) => line(n, sub(s), s.inc[k], {dot: c})).join('')}</div>
      <div class="blk">${line('세금·건보료', '', s.taxSum, {cls: 'hd tx', minus: true, dot: 'var(--faint)'})}${txs.map(([k, n, sub]) => line(n, sub(s), s.tax[k])).join('')}</div>
      ${s.debt >= 1e4 ? `<div class="blk">${line('남은 빚 갚기', '', s.debt, {cls: 'hd', minus: true})}</div>` : ''}
      ${s.extra >= 1e4 ? `<div class="blk">${line('다시 투자', '쓰고 남은 돈', s.extra, {cls: 'hd', minus: true})}</div>` : ''}
      <div class="total"><span>손에 남는 돈<small>생활비 ${won(Math.max(0, s.need - s.debt))}</small></span><b class="num">${won(s.net)}</b></div>
      ${gap >= 1e4 ? line('모자라는 돈', '', gap, {cls: 'gap'}) : ''}
    </div>`; };
  const G = [
    ['기본', [`${Retire.BASE_YEAR}년 세법 기준. 금액 기준은 앞으로도 그대로`, '국민연금·기초연금·생활비는 물가만큼 오름', `계획 나이 ${p.planAge}세(본인 기준)${p.spouse ? '. 부부는 같은 해에 은퇴하고 생활비를 함께 씀' : ''}`]],
    ['모으고 불리기', ['해마다 연초에 꺼내 쓰고, 남은 돈은 한 해 동안 불어남', p.annualSaving > 0 && `은퇴 전 저축은 처음 설정에서 정한 계좌 비율대로(정하지 않으면 현금을 뺀 투자 계좌에 잔액 비율대로). ISA 한 해 ${TX.isaYear}, 연금계좌 ${TX.penPay}을 넘는 돈은 현금으로`, '은퇴 후 쓰고 남는 돈은 해외주식에 다시 넣음(없으면 현금)', p.debtMode === 'yearly' ? '이미 은퇴한 나이라 빚은 한 번에 갚지 않고 가계부 상환액대로 해마다 갚음(상환액이 없으면 10년)' : '빚은 가계부 상환액만큼 해마다 줄고, 은퇴할 때 남은 빚은 모아 둔 돈으로 갚음. 그래도 남으면 은퇴 후에도 해마다 갚음']],
    ['세금', [`해외주식은 미국 주식으로 보고 배당에서 미국 세금 ${TX.usDiv}를 뗌`, '국민연금은 받는 금액 전체를 과세(2002년 전 납부분 비과세 미반영)', `연금저축·IRP 납입금은 일하는 동안 ${p.spouse ? '부부 각자 ' : ''}소득에 따라 ${TX.penCredit} 또는 ${TX.penCreditLow} 세액공제(한 사람 한 해 ${TX.penLimit}, 그해 결정세액까지). 공제 못 받은 돈은 꺼낼 때 세금 없음. 환급액은 다시 넣음`, `${TX.penAge} 전에는 다른 돈을 다 쓴 뒤에만 연금계좌를 해지하고 ${TX.penOut}를 냄`, `월세는 한 해 ${TX.rentSepBase} 이하면 분리과세(필요경비 ${TX.rentExp}, 등록 임대 ${TX.rentExpReg}), 넘으면 종합과세`, '세금 합계에는 계획 나이에 남은 돈을 한꺼번에 찾을 때의 세금도 포함']],
    ['건강보험료·은퇴 후 일', ['건강보험료는 그해 소득으로 계산(실제로는 1~2년 늦게 반영)', '건강보험료 재산은 집 공시가격만(전월세·대출 공제 미반영)', '소득·재산 기준을 맞추면 직장 다니는 가족의 피부양자로 봄', '국민연금을 받기 시작한 뒤 5년 동안 버는 돈이 많으면 국민연금이 깎임', '은퇴 후 직장에 다니면 4대보험을 냄(65세 넘어 새로 들어가면 고용보험 제외)']]];
  rtxDetailBody.views = stages.map(view);
  const i0 = Math.max(0, atAge != null ? stages.findIndex(s => atAge >= s.a0 && atAge <= s.a1) : 0);
  return `<section class="card per">
      <div class="tabs" id="stg" role="tablist" aria-label="시기">${stages.map((s, i) => `<button type="button" role="tab" data-i="${i}" aria-selected="${i === i0}"><b class="num">${s.a1 >= 100 ? s.a0 + '세~' : s.a0 + '~' + s.a1 + '세'}</b><small>${s.tag}</small></button>`).join('')}</div>
      <div id="v" role="tabpanel">${view(stages[i0])}</div>
    </section>
    <section class="card list">
      <details><summary><span>계산 가정</span><small>물가 ${Math.round(p.inflation * 1000) / 10}% · ${Retire.BASE_YEAR}년 세법</small></summary>
        ${G.map(([h, ls]) => `<div class="ag"><h4>${h}</h4><ul>${ls.filter(Boolean).map(s => `<li>${s}</li>`).join('')}</ul></div>`).join('')}</details>
    </section>
    <p class="note">추정치예요. 세무·투자 상담이 아니에요.</p>`;
}
function rtxDetailBind(ROOT){
  const V = rtxDetailBody.views || [], bs = [...ROOT.querySelectorAll('#stg button')];
  const pick = b => { ROOT.querySelector('#v').innerHTML = V[+b.dataset.i] || '';
    bs.forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; }); };
  bs.forEach((b, i) => { b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1; b.onclick = () => pick(b);
    b.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = bs[(i + d + bs.length) % bs.length]; n.focus(); pick(n); } }; });
}
