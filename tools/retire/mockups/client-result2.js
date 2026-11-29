// 결과 화면 v2 시안: 앱 엔진(Retire)을 화면 안에서 직접 돌려, 은퇴 나이·은퇴 전/후 운용을 바꾸면 바로 다시 계산한다.
// 바꿔 보는 동안은 "지금 계획"과 비교만 하고, "이대로 바꾸기"를 눌러야 저장(→ 레포트도 다시 계산)된다.
(function(){
  const E = window.Retire, $ = id => document.getElementById(id);
  const fmt = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4; return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? ' ' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
  const sh = v => { const n = v < 0; v = Math.abs(v) / 1e4; return (n ? '−' : '') + (v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'); };
  const sgn = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v)).replace('−', '');
  const GC = ['var(--c-stock)', 'var(--c-pen)', 'var(--c-cash)'], GN = ['주식', '연금계좌', 'ISA·현금'];
  const STK2 = 'color-mix(in srgb, var(--c-stock) 45%, var(--card))';
  const SRC = [['nps', '국민연금', 'var(--c-nps)'], ['work', '은퇴 후 번 돈', 'var(--c-work)'], ['rent', '월세', 'var(--c-rent)'], ['cash', 'ISA·현금', 'var(--c-cash)'], ['div', '주식 배당', 'var(--c-stock)'], ['sell', '주식 판 돈', STK2], ['pen', '연금저축·IRP', 'var(--c-pen)']];
  const TN = {pensionAcct: '연금저축·IRP 세금', income: '종합소득세', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '일하는 동안 4대보험', health: '건강보험료', house: '재산세·종부세'};
  const NOW = BASE.baseYear - BASE.birthYear;

  // ── 조절할 수 있는 것(처음 값 = 저장된 계획) ──
  const SAVED = {ra: BASE.retireAge, saving: BASE.annualSaving, where: 'auto', buy: 'same', spend: BASE.spendMonthly, mix: 'now', nps: 'normal', pen: 'auto'};
  let C = Object.assign({}, SAVED);
  const npsNormal = 65;
  function params(c){
    const p = JSON.parse(JSON.stringify(BASE));
    p.retireAge = c.ra; p.annualSaving = c.saving; p.spendMonthly = c.spend;
    const stk = p.accounts.filter(a => /주식|ETF/.test(a.kind));
    if (c.buy !== 'same') stk.forEach(a => a.newHoldings = [c.buy === 'growth' ? {w: 1, rate: 0.08, div: 0.006} : {w: 1, rate: 0.06, div: 0.035}]);
    if (c.mix !== 'now') { const x = {none: 0, half: 0.5, all: 1}[c.mix]; stk.forEach(a => a.holdings = [{w: 1 - x, rate: 0.08, div: 0.006}, {w: x, rate: 0.06, div: 0.035}].filter(h => h.w > 0)); }
    p.nps = Object.assign({}, p.nps, {startAge: {early: npsNormal - 3, normal: npsNormal, late: npsNormal + 3}[c.nps]});
    return p;
  }
  const fixedOpt = c => Object.assign({}, c.where === 'ratio' ? {fillPension: false, openIsa: false} : {}, c.pen === 'early' ? {pensionEarly: true} : c.pen === 'last' ? {pensionLast: true} : {});
  // 지금 계좌 안 가장 좋은 방법(엔진 optimize) — 사용자가 고른 것은 고정
  function optOf(p, c){
    const f = fixedOpt(c), o = E.optimize(p, Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
    if (c.where === 'ratio') { delete o.fillPension; delete o.openIsa; }
    return o;
  }

  // ── 계산 결과를 화면·엑셀용으로 ──
  const liq = b => b.cash + b.isa + b.foreign + b.domestic + b.kretf + b.pension;
  const grp = (b, d) => [(b.foreign + b.domestic + b.kretf) / d, b.pension / d, (b.isa + b.cash) / d];
  function model(c){
    const p = params(c), o = optOf(p, c), r = E.simulate(p, null, o), R = c.ra;
    const endDefl = x => x.inflEnd || x.infl * (1 + p.inflation);
    const years = r.rows.filter(x => x.age <= 100).map(x => {
      const mo = v => v / 12 / x.infl;
      return {age: x.age, year: x.year, phase: x.phase, g: grp(x.bal, endDefl(x)),
        src: x.phase === 'retire' ? {nps: mo(x.publicPension + x.basicPension), rent: mo(x.rent || 0), work: mo(x.work || 0), pen: mo(x.take.pensionIn + x.take.pensionOut), div: mo(x.dividend), sell: mo(x.take.foreign + x.take.kretf + x.take.domestic), cash: mo(x.take.cash + x.take.isa + x.interest)} : null,
        tax: x.phase === 'retire' ? Object.fromEntries(Object.keys(TN).map(k => [k, mo(x.tax[k] || 0)])) : null,
        net: mo(Math.max(0, x.need - x.short - (x.debtRepay || 0)))};
    });
    // 시기: 생활비가 들어오는 곳이 바뀔 때마다 나눔
    const rt = years.filter(y => y.phase === 'retire'), sig = y => Object.entries(y.src).filter(([, v]) => v >= 1e4).map(([k]) => k).join();
    const st = []; rt.forEach((y, i) => { if (!st.length || sig(y) !== sig(rt[i - 1])) st.push({a0: y.age, ys: []}); st.at(-1).ys.push(y); });
    const merged = []; st.forEach((s, i) => { if (s.ys.length < 2 && st[i + 1]) { st[i + 1].a0 = s.a0; st[i + 1].ys = s.ys.concat(st[i + 1].ys); } else merged.push(s); });
    const stages = merged.map(s => { const n = s.ys.length, avg = f => s.ys.reduce((t, y) => t + f(y), 0) / n;
      return {a0: s.a0, a1: s.ys.at(-1).age, n, src: Object.fromEntries(Object.keys(s.ys[0].src).map(k => [k, avg(y => y.src[k])])), tax: Object.fromEntries(Object.keys(TN).map(k => [k, avg(y => y.tax[k])])), net: avg(y => y.net)}; });
    const atL = liq(r.atRetire.bal) / r.atRetire.infl, row100 = r.rows.find(x => x.age === 100);
    const left100 = row100 ? liq(row100.bal) / endDefl(row100) : 0;
    return {c, p, opt: o, years, stages, sum: {lastAge: r.lastAge, atL, left100, maxMonthly: E.sustainableMonthly(p, o), retireAge: R},
      cond: condOf(c, p)};
  }
  function condOf(c, p){
    return [['은퇴 나이', c.ra + '세'], ['한 달 생활비(현재 물가)', Math.round(c.spend / 1e4)], ['은퇴 전 1년 저축', Math.round(c.saving / 1e4)],
      ['저축 넣는 곳', c.where === 'auto' ? '세금 혜택 큰 계좌부터' : '지금 계좌 비율대로'], ['새로 넣는 돈으로 사는 것', {same: '지금 비중대로', growth: '성장주(QQQ 같은)', div: '배당주(SCHD 같은)'}[c.buy]],
      ['갖고 있는 주식 배당주 비중', {now: '지금 그대로', none: '0%', half: '50%', all: '100%'}[c.mix]], ['국민연금 받기 시작', {early: npsNormal - 3, normal: npsNormal, late: npsNormal + 3}[c.nps] + '세'],
      ['연금저축·IRP 꺼내는 방식', {auto: '가장 유리하게(자동)', early: '1년 1,500만원까지 미리', last: '다른 돈을 다 쓴 뒤'}[c.pen]], ['물가 / 수익률', `${p.inflation * 100}% / 계좌별 입력값`]];
  }

  // ── 화면 ──
  let saved = null, cur = null, age = SAVED.ra, si = 0, busy = 0;
  function recompute(){
    $('calc').classList.add('on');
    clearTimeout(busy);
    busy = setTimeout(() => { cur = model(C); $('calc').classList.remove('on'); renderAll(); }, 30);
  }
  // 조절 카드
  function steppers(){
    $('cRa').textContent = C.ra + '세'; $('cSpend').textContent = fmt(C.spend); $('cSave').textContent = fmt(C.saving);
    document.querySelectorAll('[data-c]').forEach(b => { const on = C[b.dataset.c] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    const changed = Object.keys(C).filter(k => C[k] !== SAVED[k]);
    $('apply').hidden = !changed.length;
    $('chgN').textContent = changed.length ? `${changed.length}개 바꿔 보는 중` : '지금 계획';
    $('preSec').hidden = C.ra <= NOW;
  }
  const step = (k, d, lo, hi) => () => { C[k] = Math.max(lo, Math.min(hi, C[k] + d)); steppers(); recompute(); };
  $('raDn').onclick = step('ra', -1, NOW, 70); $('raUp').onclick = step('ra', 1, NOW, 70);
  $('spDn').onclick = step('spend', -500000, 1e6, 2e7); $('spUp').onclick = step('spend', 500000, 1e6, 2e7);
  $('svDn').onclick = step('saving', -5e6, 0, 1e8); $('svUp').onclick = step('saving', 5e6, 0, 1e8);
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { C[b.dataset.c] = b.dataset.v; steppers(); recompute(); });
  $('reset').onclick = () => { C = Object.assign({}, SAVED); steppers(); recompute(); };
  $('apply').onclick = () => toast('이 계획으로 저장돼요. 레포트도 다시 계산돼요');

  function hero(){
    const s = cur.sum, b = saved.sum, diff = cur !== saved && Object.keys(C).some(k => C[k] !== SAVED[k]);
    $('hK').textContent = `${C.ra}세 은퇴 · 매달 ${fmt(C.spend)} 쓰기`;
    $('hBig').innerHTML = s.lastAge > 100 ? '<em>100세 넘어서</em>까지<br>쓸 수 있어요' : `<em class="bad">${s.lastAge}세</em>에<br>생활비가 모자라요`;
    const tile = (id, v, v0, f) => { $(id).textContent = f(v); const d = $(id + 'd'); d.textContent = diff && Math.abs(v - v0) >= 1e4 ? (v >= v0 ? '+' : '−') + sh(Math.abs(v - v0)) : ''; d.className = 'dl ' + (v < v0 ? 'neg' : 'pos'); };
    tile('hAt', s.atL, b.atL, sh); tile('hLeft', s.left100, b.left100, sh); tile('hMax', s.maxMonthly, b.maxMonthly, fmt);
  }
  // 나이별 자산(쌓은 면) — 저장된 계획은 점선으로 겹쳐 비교
  const W = 320, H = 190, L = 32, R = 8, Tp = 8, Bt = 22;
  function chart(){
    const Y = cur.years, S0 = saved.years, tot = y => y.g[0] + y.g[1] + y.g[2];
    const YMAX = Math.max(...Y.map(tot), ...S0.map(tot)), STEP = YMAX > 1.6e9 ? 5e8 : YMAX > 8e8 ? 2e8 : 1e8, TOP = Math.ceil(YMAX / STEP) * STEP;
    const x = a => L + (a - NOW) / (100 - NOW) * (W - L - R), y = v => Tp + (1 - v / TOP) * (H - Tp - Bt);
    let g = '';
    for (let v = 0; v <= TOP + 1; v += STEP) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v ? v / 1e8 + '억' : '0'}</text>`;
    const acc = Y.map(() => 0);
    [0, 1, 2].forEach(k => { const lo = acc.slice(); Y.forEach((p, i) => acc[i] += p.g[k]);
      g += `<path d="${Y.map((p, i) => (i ? 'L' : 'M') + x(p.age).toFixed(1) + ' ' + y(acc[i]).toFixed(1)).join(' ')} ${Y.map((p, i) => 'L' + x(Y[Y.length - 1 - i].age).toFixed(1) + ' ' + y(lo[Y.length - 1 - i]).toFixed(1)).join(' ')}Z" fill="${GC[k]}" opacity=".9"/>`; });
    if (Object.keys(C).some(k => C[k] !== SAVED[k])) g += `<path d="${S0.map((p, i) => (i ? 'L' : 'M') + x(p.age).toFixed(1) + ' ' + y(tot(p)).toFixed(1)).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    [NOW, C.ra, 80, 100].filter((v, i, a) => a.indexOf(v) === i).forEach(a => g += `<text x="${x(a)}" y="${H - 6}" text-anchor="${a === 100 ? 'end' : a === NOW ? 'start' : 'middle'}">${a}세</text>`);
    g += `<line x1="${x(C.ra)}" x2="${x(C.ra)}" y1="${Tp}" y2="${H - Bt}" stroke="var(--ink)" stroke-dasharray="3 3" opacity=".5"/><text x="${x(C.ra) + 4}" y="${Tp + 10}">은퇴</text>`;
    const p = Y.find(q => q.age === age) || Y.at(-1);
    g += `<line x1="${x(age)}" x2="${x(age)}" y1="${Tp}" y2="${H - Bt}" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${x(age)}" cy="${y(tot(p))}" r="5" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/>`;
    $('ach').innerHTML = g;
    $('lgdSaved').hidden = !Object.keys(C).some(k => C[k] !== SAVED[k]);
    const prev = Y.find(q => q.age === age - 1);
    $('sAge').textContent = age + '세'; $('sTot').textContent = fmt(tot(p));
    $('sPhase').textContent = age < C.ra ? '은퇴 전 · 모으는 시기' : '은퇴 후';
    $('sRows').innerHTML = [0, 1, 2].filter(k => p.g[k] > 5e3).map(k => `<div class="rw"><span><i class="dot" style="background:${GC[k]}"></i>${GN[k]}</span><b class="num">${fmt(p.g[k])}</b></div>`).join('') +
      (prev ? `<div class="rw" style="border-top:1px solid var(--line);margin-top:4px"><span>1년 전보다</span><b class="num ${tot(p) < tot(prev) ? 'neg' : ''}">${sgn(tot(p) - tot(prev))}</b></div>` : '');
    $('age').min = NOW; $('age').value = age;
  }
  const ach = $('ach');
  const ageAt = e => { const r = ach.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; return Math.max(NOW, Math.min(100, Math.round(NOW + (px - L) / (W - L - R) * (100 - NOW)))); };
  let drag = false;
  ach.addEventListener('pointerdown', e => { drag = true; age = ageAt(e); chart(); });
  addEventListener('pointermove', e => { if (drag) { age = ageAt(e); chart(); } });
  addEventListener('pointerup', () => drag = false);
  $('age').addEventListener('input', e => { age = +e.target.value; chart(); });

  // 매달 꺼내 쓰는 곳
  function monthly(){
    const S = cur.stages; si = Math.min(si, S.length - 1);
    $('chips').innerHTML = S.map((s, i) => `<button type="button" data-i="${i}" aria-pressed="${i === si}" class="${i === si ? 'on' : ''}">${s.a1 >= 100 ? s.a0 + '세~' : s.a0 + '~' + s.a1 + '세'}</button>`).join('');
    $('chips').querySelectorAll('button').forEach(b => b.onclick = () => { si = +b.dataset.i; monthly(); });
    const s = S[si], rows = SRC.filter(([k]) => s.src[k] >= 5e3), gross = rows.reduce((t, [k]) => t + s.src[k], 0), tax = Object.values(s.tax).reduce((a, b) => a + b, 0);
    $('mStack').innerHTML = rows.map(([k, , c]) => `<i style="width:${s.src[k] / gross * 100}%;background:${c}"></i>`).join('');
    $('mRows').innerHTML = rows.map(([k, n, c]) => `<div class="rw"><span><i class="dot" style="background:${c}"></i>${n}</span><b class="num">${fmt(s.src[k])}</b></div>`).join('') + `<div class="rw" style="border-top:1px solid var(--line);margin-top:4px;font-weight:800"><span>꺼내는 돈</span><b class="num">${fmt(gross)}</b></div>`;
    $('mTaxT').textContent = '−' + fmt(tax);
    $('mTaxRows').innerHTML = Object.entries(s.tax).filter(([, v]) => v >= 5e3).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="rw sub"><span>${TN[k]}</span><b class="num neg">−${fmt(v)}</b></div>`).join('');
    $('mNet').textContent = fmt(s.net);
  }
  function taxes(){
    const sum = {}; cur.stages.forEach(x => Object.entries(x.tax).forEach(([k, v]) => sum[k] = (sum[k] || 0) + v * 12 * x.n));
    const rows = Object.entries(sum).filter(([, v]) => v >= 1e5).sort((a, b) => b[1] - a[1]), tot = rows.reduce((t, r) => t + r[1], 0), mx = rows[0] ? rows[0][1] : 1;
    $('txTot').textContent = fmt(tot);
    $('txRows').innerHTML = rows.map(([k, v]) => `<div><span>${TN[k]}</span><b class="num">${fmt(v)}</b><i style="width:${v / mx * 100}%"></i></div>`).join('');
  }
  function renderAll(){ hero(); chart(); monthly(); taxes(); }

  // 엑셀
  $('xlsx').onclick = async () => {
    const b = $('xlsx'); b.disabled = true; b.querySelector('b').textContent = '엑셀 만드는 중…';
    try {
      const wb = await RetireXlsx.build(ExcelJS, cur), buf = await wb.xlsx.writeBuffer();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      a.download = `은퇴설계_${C.ra}세은퇴.xlsx`; document.body.appendChild(a); a.click(); a.remove();
      toast('엑셀 파일을 내려받았어요');
    } catch (e) { toast('엑셀을 만들지 못했어요'); }
    b.disabled = false; b.querySelector('b').textContent = '엑셀로 받기';
  };

  let tt = 0; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); };
  document.querySelectorAll('[data-toast]').forEach(b => b.onclick = () => toast(b.dataset.toast + ' (시안)'));

  saved = cur = model(SAVED); steppers(); renderAll();
  window.__model = model; window.__saved = () => saved;
})();
