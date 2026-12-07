// 은퇴 설계: 결과 화면(11/29 시안 v2). 시안 tools/retire/mockups/client-result2.js를 앱으로 옮김.
// 무거운 계산(엔진이 고른 방법·최대 월 생활비)은 Web Worker(js/retire-worker.js)에서, 미는 동안은 화면에서 빠르게 다시 그려요.
'use strict';
// 결과 화면이 쓰는 계산 바탕: 저장된 조건 + "계획 조절하기"로 바꾼 값 → 엔진 값
function rtxBase(){
  const d = RTX.load(); if (!d || !d.st) return null;
  const BASE = rtxParams(d.st, d.dev || rtxAppData());
  const isStk = a => /주식|ETF/.test(a.kind), isInv = a => isStk(a) || /ISA|IRP|연금/.test(a.kind);
  const lotsOf = a => a.holdings && a.holdings.length ? a.holdings : [{w: 1, rate: a.rate != null ? a.rate : BASE.returnRate, div: 0}];
  const flat = acc => acc.flatMap(a => { const H = lotsOf(a), w = H.reduce((t, h) => t + h.w, 0); return H.map(h => ({v: a.balance * h.w / w, rate: h.rate, div: h.div || 0})); });
  const avgOf = (hs, f) => { const v = hs.reduce((t, h) => t + h.v, 0) || 1; return hs.reduce((t, h) => t + h.v * f(h), 0) / v; };
  const RATE0 = Math.round(avgOf(flat(BASE.accounts.filter(isInv)), h => h.rate) * 1000) / 10;   // 투자 계좌 전체 1년 수익률(%)
  const plan0 = {ra: BASE.retireAge, saving: BASE.annualSaving, spend: BASE.spendMonthly, rate: RATE0};
  const plan = Object.assign({}, plan0, d.plan || {});
  // 수익률: 주식·ISA·연금저축·IRP 모든 투자 계좌를 같은 폭으로(계좌·종목 사이 차이는 그대로)
  const params = c => { const p = JSON.parse(JSON.stringify(BASE)); p.retireAge = c.ra; p.annualSaving = c.saving; p.spendMonthly = c.spend;
    const dr = (c.rate - RATE0) / 100;
    if (dr) p.accounts.filter(isInv).forEach(a => { a.holdings = lotsOf(a).map(h => Object.assign({}, h, {rate: Math.max(0, h.rate + dr)})); });
    return p; };
  return {d, BASE, RATE0, plan0, plan, params, guesses: rtxGuesses(d.st)};
}
// 다른 화면(계산 내역·계획 개선하기·레포트)이 쓰는 "지금 계획"
async function rtxPlanNow(){ const b = rtxBase(); if (!b) return null; const p = b.params(b.plan), h = await rtxCalc('plan', p, b.d.opt || null); return {b, p, opt: h.opt, max: h.max, r: Retire.simulate(p, null, h.opt)}; }

// 12/7 #17: 결과 화면 그리기를 따로 — 위에 뜨는 화면(rtxResultOpen)과 은퇴 설계 탭 안(inl: 탭 안에 바로, ‹ 뒤로 줄 없음)이 같이 써요
function rtxResultOpen(replace){
  const make = ROOT => rtxResultMake(ROOT, false);
  return replace && RTX.stack.length ? rtxReplace('result', make) : rtxOpen('result', make);
}
function rtxResultMake(ROOT, inl){
  {
    const B = rtxBase(); if (!B) { ROOT.innerHTML = ''; if (!inl) setTimeout(rtxBack, 0); return; }
    // 탭 안 화면은 옆 화면 미리 그리기(shell.js) 때 id가 잠깐 data-pid로 바뀌어 있어도 찾게
    const E = Retire, BASE = B.BASE, $ = id => ROOT.querySelector('#' + id) || ROOT.querySelector(`[data-pid="${id}"]`);
    const fmt = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4; return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
    const sh = v => { if (Math.abs(v) < 1e4) return '0원'; const n = v < 0; v = Math.abs(v) / 1e4; return (n ? '−' : '') + (v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'); };
    const sgn = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v)).replace('−', '');
    const GC = ['var(--c-stock)', 'var(--c-pen)', 'var(--c-cash)'], GN = ['주식', '연금계좌', 'ISA·현금'];
    const STK2 = 'color-mix(in srgb, var(--c-stock) 45%, var(--card))';
    const SRC = [['nps', '국민연금', 'var(--c-nps)'], ['basic', '기초연금', 'var(--c-basic)'], ['work', '은퇴 후 번 돈', 'var(--c-work)'], ['rent', '월세', 'var(--c-rent)'], ['cash', 'ISA·현금', 'var(--c-cash)'], ['div', '주식 배당', 'var(--c-stock)'], ['sell', '주식 판 돈', STK2], ['pen', '연금저축·IRP', 'var(--c-pen)']];
    const TN = {pensionAcct: '연금저축·IRP 세금', income: '종합소득세', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '일하는 동안 4대보험', health: '건강보험료', house: '재산세·종부세'};
    const NOW = BASE.baseYear - BASE.birthYear;
    const DIRECT = B.d.st.mode === 'direct';
    const SAVED = Object.assign({}, B.plan);
    const RETIRED = !DIRECT && NOW >= SAVED.ra;   // 이미 은퇴한 나이: 은퇴 나이 막대를 숨기고 '지금 N세'로 보여요
    let C = Object.assign({}, SAVED);
    const spMax = Math.max(1.5e7, Math.ceil(SAVED.spend * 2 / 1e5) * 1e5);
    ROOT.innerHTML = `<div class="wrap">
${inl ? `<button type="button" class="cset" id="rCond"><span>은퇴 나이·생활비 등 조건</span><b>수정 ›</b></button>` : `<div class="bar"><button type="button" class="rbk" id="rBack" aria-label="뒤로">‹ 뒤로</button><b>은퇴 설계</b><button type="button" class="rbk r" id="rSet">설정</button></div>`}
<section class="card hero">
  <small class="k" id="hK"></small>
  <p class="big" id="hBig">계산 중…</p>
  <div class="tiles"><div><small>${RETIRED ? '지금 자산' : '은퇴할 때'}</small><b class="num" id="hAt">–</b><span class="dl" id="hAtd"></span></div><div><small>100세에 남는 돈</small><b class="num" id="hLeft">–</b><span class="dl" id="hLeftd"></span></div><div class="hl"><small>${BASE.planAge || 100}세까지 최대 한 달</small><b class="num" id="hMax">–</b><span class="dl" id="hMaxd"></span></div></div>
  <details class="basis"><summary><span>계산 기준</span><em>현재 물가 · 집 제외</em><i aria-hidden="true">›</i></summary>
  <button type="button" class="aply" id="aply" hidden><span id="aplyT"></span><i aria-hidden="true">›</i></button>
  <p class="fine">현재 물가 기준 · 집 제외${B.guesses.length ? ` · 추정 포함(${B.guesses.join(', ')})` : ''}</p></details>
</section>
<section class="card">
  <div class="h2"><h2>나이별 자산</h2><small>집 제외 · 그해 말 기준</small></div>
  <svg class="ch" id="ach" viewBox="0 0 320 190" role="img" aria-label="나이별 자산 그래프"></svg>
  <div class="lgd"><span><i style="background:var(--c-stock)"></i>주식</span><span><i style="background:var(--c-pen)"></i>연금계좌</span><span><i style="background:var(--c-cash)"></i>ISA·현금</span><span id="lgdSaved" hidden><i class="ln"></i>지금 계획</span></div>
  <input class="rng" id="age" type="range" max="100" step="1" aria-label="나이 고르기">
  <div class="sel" aria-live="polite"><div class="t"><b id="sAge"></b><span id="sPhase"></span></div><div class="tot num" id="sTot"></div><div id="sRows"></div></div>
</section>
<section class="card">
  <div class="h2"><h2>매달 꺼내 쓰는 곳</h2><small>한 달 평균</small></div>
  <div class="chips" id="chips" role="group" aria-label="시기 고르기"></div>
  <div class="stack" id="mStack"></div>
  <div id="mRows"></div>
  <button type="button" class="taxln" id="mTax"><span>세금·건보료</span><b class="num neg" id="mTaxT"></b><i aria-hidden="true">›</i></button>
  <div id="mMore"></div>
  <div class="net"><span>손에 남는 돈</span><b class="num" id="mNet"></b></div>
  <div id="mGap"></div>
</section>
<section class="card links">
  ${RTX.report ? '<button type="button" id="rRep"><span>은퇴 계산 레포트</span><i>›</i></button>' : ''}
  <button type="button" id="openPlan2" aria-controls="plan"><span>계획 조절하기</span><i>›</i></button>
  <button type="button" id="rImp"><span>계획 개선하기</span><i>›</i></button>
  <button type="button" id="xlsx"><span>엑셀 다운로드</span><i aria-hidden="true">›</i></button>
</section>
<p class="fine" style="margin:4px 6px 0">${E.BASE_YEAR}년 세법 기준 추정이에요. 세무·투자 상담이 아니에요.</p>
<button type="button" class="rclr" id="rClr">계산 결과 초기화</button>
</div>
<div class="plan" id="plan" role="region" aria-labelledby="planT" aria-hidden="true">
  <div class="ph"><h2 id="planT">계획 조절하기</h2><span class="calc" id="calc" hidden></span><button type="button" id="closePlan">닫기</button></div>
  <div class="pbody">
  <div class="sl" id="g_ra"${RETIRED ? ' hidden' : ''}><div class="slh"><span>은퇴 나이</span><b id="v_ra" class="num"></b></div><div class="slw"><input type="range" id="s_ra" min="${Math.min(NOW, SAVED.ra)}" max="${Math.max(70, SAVED.ra)}" step="1" aria-label="은퇴 나이"${DIRECT ? ' disabled' : ''}><i class="mk" id="m_ra" title="지금 계획" hidden></i></div></div>
  <div class="sl" id="g_spend"><div class="slh"><span>은퇴 후 한 달 생활비</span><b id="v_spend" class="num"></b></div><div class="slw"><input type="range" id="s_spend" min="1000000" max="${spMax}" step="100000" aria-label="은퇴 후 한 달 생활비"><i class="mk" id="m_spend" title="지금 계획" hidden></i></div></div>
  <div class="sl" id="g_rate"><div class="slh"><span>투자 1년 수익률</span><b id="v_rate" class="num"></b></div><div class="slw"><input type="range" id="s_rate" min="${Math.min(3, Math.floor(SAVED.rate))}" max="${Math.max(12, Math.ceil(SAVED.rate))}" step="0.5" aria-label="투자 1년 수익률"><i class="mk" id="m_rate" title="지금 계획" hidden></i></div></div>
  </div>
  <div class="pfoot"><button type="button" id="reset2" disabled>되돌리기</button><button type="button" id="apply2" disabled>이대로 바꾸기</button></div>
</div>
<div class="dock" id="dock"><div class="dockin"><button type="button" class="planbtn" id="openPlan" aria-expanded="false" aria-controls="plan"><span><b>계획 조절하기</b><small id="planSum"></small></span><em id="chgN"></em><i aria-hidden="true">›</i></button><button type="button" class="dockx" id="hideDock" aria-label="계획 조절하기 버튼 숨기기"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div></div>
<div class="toast" id="toast" role="status"></div>`;

    // ── 계산 결과를 화면·엑셀용으로 (h: {opt, max} = Web Worker 결과) ──
    const liq = b => b.cash + b.isa + b.foreign + b.domestic + b.kretf + b.pension;
    const grp = (b, d) => [(b.foreign + b.domestic + b.kretf) / d, b.pension / d, (b.isa + b.cash) / d];
    function model(c, h, stale){
      const p = B.params(c), o = h.opt, r = E.simulate(p, null, o), R = c.ra;
      const endDefl = x => x.inflEnd || x.infl * (1 + p.inflation);
      const years = r.rows.filter(x => x.age <= 100).map(x => {
        const mo = v => v / 12 / x.infl;
        return {age: x.age, year: x.year, phase: x.phase, g: grp(x.bal, endDefl(x)),
          src: x.phase === 'retire' ? {nps: mo(x.publicPension), basic: mo(x.basicPension || 0), rent: mo(x.rent || 0), work: mo(x.work || 0), pen: mo(x.take.pensionIn + x.take.pensionOut), div: mo(x.dividend), sell: mo(x.take.foreign + x.take.kretf + x.take.domestic), cash: mo(x.take.cash + x.take.isa + x.interest)} : null,
          tax: x.phase === 'retire' ? Object.fromEntries(Object.keys(TN).map(k => [k, mo(x.tax[k] || 0)])) : null,
          net: mo(Math.max(0, x.need - x.short - (x.debtRepay || 0))), debt: mo(x.debtRepay || 0), short: mo(x.short || 0)};
      });
      const rt = years.filter(y => y.phase === 'retire'), sig = y => Object.entries(y.src).filter(([, v]) => v >= 1e4).map(([k]) => k).join();
      const st = []; rt.forEach((y, i) => { if (!st.length || sig(y) !== sig(rt[i - 1])) st.push({a0: y.age, ys: []}); st.at(-1).ys.push(y); });
      const merged = []; st.forEach((s, i) => { if (s.ys.length < 2 && st[i + 1]) { st[i + 1].a0 = s.a0; st[i + 1].ys = s.ys.concat(st[i + 1].ys); } else merged.push(s); });
      const stages = merged.map(s => { const n = s.ys.length, avg = f => s.ys.reduce((t, y) => t + f(y), 0) / n;
        return {a0: s.a0, a1: s.ys.at(-1).age, n, src: Object.fromEntries(Object.keys(s.ys[0].src).map(k => [k, avg(y => y.src[k])])), tax: Object.fromEntries(Object.keys(TN).map(k => [k, avg(y => y.tax[k])])), net: avg(y => y.net), debt: avg(y => y.debt)}; });
      const atRow = r.atRetire || {bal: r.rows[0] ? r.rows[0].bal : {cash: 0, isa: 0, foreign: 0, domestic: 0, kretf: 0, pension: 0}, infl: 1};
      const atL = liq(atRow.bal) / atRow.infl, row100 = r.rows.find(x => x.age === 100);
      const left100 = row100 ? liq(row100.bal) / endDefl(row100) : 0;
      return {c, p, opt: o, years, stages, sum: {lastAge: r.lastAge, atL, left100, maxMonthly: h.max, stale: !!stale, retireAge: R, retired: RETIRED},
        cond: [RETIRED ? ['지금 나이', NOW + '세(이미 은퇴)'] : ['은퇴 나이', c.ra + '세'], ['한 달 생활비(현재 물가)', Math.round(c.spend / 1e4)], ...(DIRECT || RETIRED ? [] : [['은퇴 전 1년 저축', Math.round(c.saving / 1e4)]]),
          ['투자 계좌 1년 수익률(배당 포함, 평균)', c.rate + '%'], ['물가', Math.round(p.inflation * 1000) / 10 + '%']]};
    }
    const full = c => rtxCalc('plan', B.params(c), B.d.opt || null).then(h => model(c, h));   // 개선 방법을 적용했으면 그 방법으로

    // ── 화면 ──
    let saved = null, cur = null, age = RETIRED ? NOW : SAVED.ra, si = 0, ticket = 0;
    function recompute(){
      $('calc').hidden = false; $('calc').classList.add('on');
      const my = ++ticket; if (raf) { cancelAnimationFrame(raf); raf = 0; }
      full(C).then(m => { if (my !== ticket) return; if (raf) { cancelAnimationFrame(raf); raf = 0; } cur = m; if (!Object.keys(C).some(k => C[k] !== SAVED[k])) rtxPrefetchImprove(m.p, m.opt); $('calc').classList.remove('on'); $('calc').hidden = true; renderAll(); steppers(); })
        .catch(() => { $('calc').classList.remove('on'); rtxToast(ROOT, '계산하지 못했어요. 값을 바꿔 다시 해 주세요'); });
    }
    let raf = 0;
    function live(){ if (raf || !cur) return; const my = ticket; raf = requestAnimationFrame(() => { raf = 0; if (my !== ticket) return; cur = model(C, {opt: cur.opt, max: cur.sum.maxMonthly}, true); hero(); chart(); steppers(); $('calc').hidden = false; $('calc').classList.add('on'); }); }
    const SL = [['ra', v => v + '세'], ['spend', v => fmt(v)], ['rate', v => v + '%']];
    function steppers(){
      SL.forEach(([k, f]) => { const el = $('s_' + k); if (!el) return; el.value = C[k]; $('v_' + k).textContent = f(C[k]);
        const pct = (C[k] - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', pct + '%');
        const m = $('m_' + k); if (m) { m.style.left = `calc(12px + (100% - 24px) * ${(SAVED[k] - el.min) / (el.max - el.min)})`; m.hidden = C[k] === SAVED[k]; } });
      const changed = Object.keys(C).filter(k => C[k] !== SAVED[k]);
      $('reset2').disabled = !changed.length; $('apply2').disabled = !changed.length || !cur || cur.sum.stale;
      $('chgN').textContent = changed.length ? `${changed.length}개 바꿈` : '';
    }
    SL.forEach(([k]) => { const el = $('s_' + k); if (!el) return; el.oninput = () => { C[k] = +el.value; steppers(); live(); }; el.onchange = () => { C[k] = +el.value; steppers(); recompute(); }; });
    const sheet = $('plan'); let lastFocus = null;
    const openPlan = () => { lastFocus = document.activeElement; sheet.classList.add('on'); ROOT.classList.add('planning'); ROOT.style.setProperty('--ph', sheet.offsetHeight + 'px'); sheet.setAttribute('aria-hidden', 'false'); $('openPlan').setAttribute('aria-expanded', 'true');
      { const sm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', hy = ROOT.querySelector('.hero').getBoundingClientRect().top;
        if (inl) scrollTo({top: hy + scrollY - 70, behavior: sm}); else ROOT.scrollTo({top: hy + ROOT.scrollTop - ROOT.querySelector('.bar').offsetHeight - 8, behavior: sm}); } $('s_spend').focus({preventScroll: true}); };
    const closePlan = () => { sheet.classList.remove('on'); ROOT.classList.remove('planning'); sheet.setAttribute('aria-hidden', 'true'); $('openPlan').setAttribute('aria-expanded', 'false'); if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    $('openPlan').onclick = openPlan; $('openPlan2').onclick = openPlan;
    // 아래 떠 있는 버튼은 숨길 수 있어요(이 기기에만 기억). 숨겨도 아래 목록의 '계획 조절하기'로 열어요
    if (LS.get('retire.hideDock', false)) ROOT.classList.add('nodock');
    $('hideDock').onclick = () => { ROOT.classList.add('nodock'); LS.set('retire.hideDock', true); rtxToast(ROOT, "아래 목록의 '계획 조절하기'에서 열 수 있어요"); };
    $('closePlan').onclick = closePlan;
    // 12/6 #13: 위쪽(제목 줄·손잡이)을 아래로 끌어 내리면 닫혀요. 막대(슬라이더) 위에서는 끌지 않아요
    { let y0 = null, dy = 0, live = false; const ph = sheet.querySelector('.ph'), pb = sheet.querySelector('.pbody');
      sheet.addEventListener('touchstart', e => { y0 = null; if (e.touches.length > 1 || e.target.closest('input,button:not(.ph *)') || (!ph.contains(e.target) && pb.scrollTop > 0)) return; y0 = e.touches[0].clientY; dy = 0; live = false; }, {passive: true});
      sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (!live){ if (dy < 8){ if (dy < -8) y0 = null; return; } live = true; sheet.style.transition = 'none'; }
        sheet.style.transform = `translateY(${Math.max(0, dy)}px)`; if (e.cancelable) e.preventDefault(); }, {passive: false});
      const end = () => { if (y0 == null) return; y0 = null; if (!live) return; live = false; sheet.style.transition = 'transform .22s ease-out';
        if (dy > 80){ sheet.style.transform = 'translateY(105%)'; setTimeout(() => { sheet.style.transition = ''; sheet.style.transform = ''; closePlan(); }, 210); } else { sheet.style.transform = ''; setTimeout(() => { sheet.style.transition = ''; }, 230); } };
      sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end); }
    const onKey = e => { if (!ROOT.isConnected) { document.removeEventListener('keydown', onKey); return; } if (e.key === 'Escape' && sheet.classList.contains('on')) closePlan(); };   // 12/7: 화면이 없어졌으면 스스로 빠져요
    document.addEventListener('keydown', onKey);
    $('reset2').onclick = () => { C = Object.assign({}, SAVED); steppers(); recompute(); };
    $('apply2').onclick = () => { if (!cur || cur.sum.stale) return; Object.assign(SAVED, C); saved = cur;
      const d = RTX.load(); d.plan = Object.assign({}, SAVED);
      // 오른쪽 위 '설정'(확인 화면)에도 같은 값이 보이게 처음 설정의 생활비·매년 모으는 돈도 맞춰요
      // (은퇴 나이는 퇴직금·국민연금 계산까지 바뀌어서 처음 설정은 그대로 두고, 확인 화면에서 계획 값을 보여 줘요. 수익률은 계좌마다 달라 계획 값으로만)
      if (d.st){ d.st.spend = Math.round(SAVED.spend / 1e4); if (SAVED.saving !== B.plan0.saving) d.st.saving = Math.round(SAVED.saving / 1e4); }
      RTX.save(d); steppers(); renderAll(); closePlan(); rtxToast(ROOT, '이 계획으로 저장했어요'); };

    function hero(){
      const s = cur.sum, b = saved.sum, diff = cur !== saved && Object.keys(C).some(k => C[k] !== SAVED[k]);
      const ageNow = rtNowYear() - BASE.birthYear, retired = !DIRECT && ageNow >= C.ra;   // 이미 은퇴한 나이면 '55세 은퇴' 대신 지금 나이로
      $('hK').textContent = `${retired ? `지금 ${ageNow}세` : `${C.ra}세 은퇴`} · 매달 ${fmt(C.spend)} 쓰기`;
      $('hBig').innerHTML = s.lastAge > 100 ? '<em>100세 넘어서</em>까지 <br>쓸 수 있어요' : s.lastAge >= (BASE.planAge || 100) ? `<em>${s.lastAge}세</em>까지 <br>쓸 수 있어요` : `<em class="bad">${s.lastAge + 1}세</em>에 <br>생활비가 모자라요`;
      const tile = (id, v, v0, f) => { $(id).textContent = f(v); const dl = $(id + 'd'); dl.textContent = diff && Math.abs(v - v0) >= 1e4 ? (v >= v0 ? '+' : '−') + sh(Math.abs(v - v0)) : ''; dl.className = 'dl ' + (v < v0 ? 'neg' : 'pos'); };
      tile('hAt', s.atL, b.atL, sh); tile('hLeft', s.left100, b.left100, sh); tile('hMax', s.maxMonthly, b.maxMonthly, v => v >= 4.99e7 ? '5,000만원 이상' : fmt(v));
      // 결과에 이미 넣은 행동(엔진이 고른 방법)을 첫 화면에 알림
      const AP = {fillPension: `연금저축·IRP 납입(연 ${TX.penLimit} 한도)`, harvest: '해외주식 비과세 한도 매도·재매수', openIsa: `ISA 연 ${TX.isaYear} 납입`, pensionEarly: `연금 연 ${TX.penSep}까지 인출`, pensionLast: '연금계좌 마지막 인출', giftToSpouse: '해외주식 배우자 증여', divMix: '보유 종목 배당 비중 조정'};
      const ap = Object.keys(cur.opt || {}).filter(k => cur.opt[k] && AP[k]);
      $('aply').hidden = !ap.length;
      $('aplyT').innerHTML = ap.length ? `<b>${AP[ap[0]]}</b>${ap.length > 1 ? ` 외 ${ap.length - 1}가지` : ''}를 한다고 보고 계산했어요` : '';
      $('hMax').classList.toggle('stale', !!s.stale); if (s.stale) { $('hMaxd').textContent = '손 떼면 계산'; $('hMaxd').className = 'dl wait'; }
      $('planSum').textContent = `${RETIRED ? `지금 ${NOW}세` : `${C.ra}세 은퇴`} · 매달 ${fmt(C.spend)} · 수익률 ${C.rate}%`;
    }
    // 나이별 자산(쌓은 면) — 저장된 계획은 점선으로 겹쳐 비교
    const W = 320, H = 190, L = 32, R = 8, Tp = 8, Bt = 22, PX = 10;   // PX: 세로축 숫자와 첫 점(동그라미·은퇴 선)이 겹치지 않게 띄우는 간격
    function chart(){
      const Y = cur.years, S0 = saved.years, tot = y => y.g[0] + y.g[1] + y.g[2];
      if (!Y.length) return;
      const YMAX = Math.max(1, ...Y.map(tot), ...S0.map(tot)), STEP = (() => { const raw = Math.max(1e7, YMAX / 6), p = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 5, 10].map(k => k * p).find(v => v >= raw); })(), TOP = Math.ceil(YMAX / STEP) * STEP;   // 눈금은 7개 안팎(80억이어도 촘촘하지 않게)
      const x = a => L + PX + (a - NOW) / Math.max(1, 100 - NOW) * (W - L - R - PX), y = v => Tp + (1 - v / TOP) * (H - Tp - Bt);
      let g = '';
      for (let v = 0; v <= TOP + 1; v += STEP) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v ? (v >= 1e8 ? v / 1e8 + '억' : v / 1e4 / 1e3 + '천만') : '0'}</text>`;
      const acc = Y.map(() => 0);
      [0, 1, 2].forEach(k => { const lo = acc.slice(); Y.forEach((p, i) => acc[i] += p.g[k]);
        g += `<path d="${Y.map((p, i) => (i ? 'L' : 'M') + x(p.age).toFixed(1) + ' ' + y(acc[i]).toFixed(1)).join(' ')} ${Y.map((p, i) => 'L' + x(Y[Y.length - 1 - i].age).toFixed(1) + ' ' + y(lo[Y.length - 1 - i]).toFixed(1)).join(' ')}Z" fill="${GC[k]}" opacity=".9"/>`; });
      if (Object.keys(C).some(k => C[k] !== SAVED[k])) g += `<path d="${S0.map((p, i) => (i ? 'L' : 'M') + x(p.age).toFixed(1) + ' ' + y(tot(p)).toFixed(1)).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
      [NOW, C.ra, 80, 100].filter((v, i, a) => a.indexOf(v) === i && v >= NOW).filter((v, i, a) => i === 0 || x(v) - x(a[i - 1]) >= 34).forEach(a => g += `<text x="${x(a)}" y="${H - 6}" text-anchor="${a === 100 ? 'end' : a === NOW ? 'start' : 'middle'}">${a}세</text>`);
      g += `<line x1="${x(C.ra)}" x2="${x(C.ra)}" y1="${Tp}" y2="${H - Bt}" stroke="var(--ink)" stroke-dasharray="3 3" opacity=".5"/>${C.ra > NOW ? `<text x="${x(C.ra) + 4}" y="${Tp + (x(C.ra) - L < 40 ? 24 : 10)}">은퇴</text>` : ''}`;   // 그래프가 은퇴 나이부터 시작하면 글자는 빼요(첫 점과 겹침). 왼쪽 가까이면 맨 위 눈금 숫자와 겹치지 않게 한 줄 내려요
      const p = Y.find(q => q.age === age) || Y.at(-1);
      g += `<line x1="${x(p.age)}" x2="${x(p.age)}" y1="${Tp}" y2="${H - Bt}" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${x(p.age)}" cy="${y(tot(p))}" r="5" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/>`;
      $('ach').innerHTML = g;
      $('lgdSaved').hidden = !Object.keys(C).some(k => C[k] !== SAVED[k]);
      const prev = Y.find(q => q.age === p.age - 1);
      $('sAge').textContent = p.age + '세'; $('sTot').textContent = fmt(tot(p));
      $('sPhase').textContent = p.age < C.ra ? '은퇴 전 · 모으는 시기' : '은퇴 후 (연말 기준)';   // 그해가 끝났을 때 자산(위 '은퇴할 때'는 은퇴하는 순간)
      $('sRows').innerHTML = [0, 1, 2].filter(k => p.g[k] > 5e3).map(k => `<div class="rw"><span><i class="dot" style="background:${GC[k]}"></i>${GN[k]}</span><b class="num">${fmt(p.g[k])}</b></div>`).join('') +
        (prev ? `<div class="rw" style="border-top:1px solid var(--line);margin-top:4px"><span>1년 전보다</span><b class="num ${tot(p) < tot(prev) ? 'neg' : ''}">${sgn(tot(p) - tot(prev))}</b></div>` : '');
      $('age').min = NOW; $('age').value = p.age;
    }
    const ach = $('ach');
    const ageAt = e => { const r = ach.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; return Math.max(NOW, Math.min(100, Math.round(NOW + (px - L - PX) / (W - L - R - PX) * (100 - NOW)))); };
    let drag = false;
    ach.addEventListener('pointerdown', e => { if (!cur) return; drag = true; age = ageAt(e); chart(); });
    const pm = e => { if (drag && cur) { age = ageAt(e); chart(); } }, pu = () => drag = false;
    ROOT.addEventListener('pointermove', pm); ROOT.addEventListener('pointerup', pu);
    $('age').addEventListener('input', e => { age = +e.target.value; if (cur) chart(); });

    // 매달 꺼내 쓰는 곳
    function monthly(){
      const S = cur.stages; if (!S.length) { $('chips').innerHTML = ''; $('mRows').innerHTML = ''; return; }
      si = Math.min(si, S.length - 1);
      $('chips').innerHTML = S.map((s, i) => `<button type="button" data-i="${i}" aria-pressed="${i === si}" class="${i === si ? 'on' : ''}">${s.a1 >= 100 ? s.a0 + '세~' : s.a0 + '~' + s.a1 + '세'}</button>`).join('');
      $('chips').querySelectorAll('button').forEach(b => b.onclick = () => { si = +b.dataset.i; monthly(); });
      const s = S[si], tax = Object.values(s.tax).reduce((a, b) => a + b, 0), all = SRC.reduce((t, [k]) => t + (s.src[k] || 0), 0);
      // 쓰고 남아 다시 투자하는 시기: ISA·현금에서 꺼냈다가 그대로 다시 넣는 몫은 서로 지워서 보여요
      // (버는 돈만으로 생활비가 되는데 'ISA·현금 17만원 꺼내고 179만원 다시 투자'처럼 보이던 문제)
      const paid0 = Math.min(s.debt, Math.max(0, all - tax)), extra0 = Math.max(0, all - tax - paid0 - s.net), cut = Math.min(extra0, s.src.cash || 0);
      const src = {...s.src, cash: (s.src.cash || 0) - cut};
      const rows = SRC.filter(([k]) => src[k] >= 5e3), gross = rows.reduce((t, [k]) => t + src[k], 0) || 1, onlyIn = rows.every(([k]) => ['nps', 'basic', 'work', 'rent'].includes(k));
      $('mStack').innerHTML = rows.map(([k, , c]) => `<i style="width:${src[k] / gross * 100}%;background:${c}"></i>`).join('');
      $('mRows').innerHTML = rows.map(([k, n, c]) => `<div class="rw"><span><i class="dot" style="background:${c}"></i>${n}</span><b class="num">${fmt(src[k])}</b></div>`).join('') + `<div class="rw" style="border-top:1px solid var(--line);margin-top:4px;font-weight:800"><span>${onlyIn ? '들어오는 돈' : '꺼내는 돈'}</span><b class="num">${fmt(gross)}</b></div>`;
      $('mTaxT').textContent = '−' + fmt(tax);
      // 꺼내는 돈 − 세금·건보료 − 남은 빚 − 다시 투자 = 손에 남는 돈(계산 내역 장부와 같은 등식)
      // 돈이 모자란 시기에는 낼 수 있는 만큼만 빚을 갚고, 생활비에서 모자라는 돈은 따로 보여 줘요(빼지 않음)
      const paid = Math.min(s.debt, Math.max(0, gross - tax)), extra = Math.max(0, gross - tax - paid - s.net);
      $('mMore').innerHTML = (paid >= 1e4 ? `<div class="rw"><span>남은 빚 갚기</span><b class="num neg">−${fmt(paid)}</b></div>` : '') + (extra >= 1e4 ? `<div class="rw"><span>다시 투자 <small>쓰고 남아 투자 계좌에 넣는 돈</small></span><b class="num">−${fmt(extra)}</b></div>` : '');
      $('mNet').textContent = fmt(Math.min(s.net, Math.max(0, gross - tax - paid)));
      const gap = Math.max(0, C.spend - Math.min(s.net, Math.max(0, gross - tax - paid)));
      $('mGap').innerHTML = gap >= 1e4 ? `<div class="rw"><span>모자라는 돈 <small>생활비 ${fmt(C.spend)} 중</small></span><b class="num neg">${fmt(gap)}</b></div>` : '';
    }
    function renderAll(){ hero(); chart(); monthly(); }

    // 엑셀: 누를 때만 라이브러리를 불러와요(앱에 들어 있는 사본, 외부 CDN 안 씀)
    const loadExcel = () => window.ExcelJS ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    $('xlsx').onclick = async () => {
      if (!saved) return;
      const b = $('xlsx'); b.disabled = true; b.querySelector('span').textContent = '엑셀 만드는 중…';
      try { await loadExcel(); const wb = await RetireXlsx.build(window.ExcelJS, saved), buf = await wb.xlsx.writeBuffer();
        await saveFiles([{name: RETIRED ? `은퇴설계_지금${NOW}세.xlsx` : `은퇴설계_${SAVED.ra}세은퇴.xlsx`, buf}]); }
      catch (e) { rtxToast(ROOT, '엑셀을 만들지 못했어요'); }
      b.disabled = false; b.querySelector('span').textContent = '엑셀 다운로드';
    };
    // 다른 화면으로
    if (inl) $('rCond').onclick = () => rtxSetupOpen('review');
    else { $('rBack').onclick = rtxBack; $('rSet').onclick = () => rtxSetupOpen('review'); }
    // 12/6 #16: 계산 결과 초기화 — 이 기기에 저장된 은퇴 계산(입력값·결과)을 지우고 은퇴 설계 첫 화면으로
    $('rClr').onclick = async () => { if (!(await ask('결과가 삭제됩니다. 입력한 조건도 함께 지워져요.', {title: '계산 결과를 초기화할까요?', ok: '초기화', danger: true}))) return;
      rtClearAll(); const n = RTX.stack.length; while (RTX.stack.length) rtxPop(); if (n) { try { history.go(-n); } catch (e) {} } else render(); toast('은퇴 계산 결과를 지웠어요'); };
    if ($('rRep')) $('rRep').onclick = () => rtxReportOpen();
    $('rImp').onclick = $('aply').onclick = () => rtxImproveOpen();
    $('mTax').onclick = () => rtxDetailOpen(cur && cur.stages[si] ? cur.stages[si].a0 : null);

    $('hK').textContent = `${RETIRED ? `지금 ${NOW}세` : `${SAVED.ra}세 은퇴`} · 매달 ${fmt(SAVED.spend)} 쓰기`;
    steppers();
    if (B.d.notice) { const d = RTX.load(); delete d.notice; LS.set('retire2', d); setTimeout(() => rtxToast(ROOT, B.d.notice), 300); }
    full(SAVED).then(m => { saved = cur = m; renderAll(); steppers(); }).catch(() => { $('hBig').textContent = '계산하지 못했어요. 설정을 확인해 주세요'; });
    // 설정을 바꾸고 돌아오면 다시 계산(그대로면 그대로 둬요)
    if (!inl) { const me = RTX.stack.at(-1), sig = JSON.stringify(RTX.load());
      me.onShow = () => { if (JSON.stringify(RTX.load()) === sig) return; try { me.off && me.off(); } catch (e) {} me.off = rtxResultMake(me.el, false) || null; }; }
    return () => { document.removeEventListener('keydown', onKey); };
  }
}
// 결과로 가기: 탭 안 결과가 있으면 위에 뜬 화면을 모두 닫고 목표 › 은퇴 설계 탭으로, 아니면 위에 띄워요
function rtxResultGo(){
  const n = RTX.stack.length; while (RTX.stack.length) rtxPop(); if (n) { try { history.go(-n); } catch (e) {} }
  if (typeof go === 'function'){ S.gview = 'retire'; LS.set('gview', 'retire'); if (S.tab !== 'analysis') go('analysis'); else render(); scrollTo(0, 0); }
}
