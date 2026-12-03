  // 입력 중인 값 저장: 이미 저장된 계산 상태(done·계획 조절·개선 방법)는 그대로 두고 입력값만 바꿔요
  // ── 계산 가정: 확인 화면 맨 아래 줄을 누르면 값 하나를 바꾸는 시트 ──
  const nowAge = () => NOW - (S.by.me || NOW - 40);
  const ASM = [
    ['infl', '물가', () => `1년에 ${S.asm.infl}%`, {unit: '%', min: 0, max: 10, chips: [['2%', 2], ['2.5%', 2.5], ['3%', 3]]}],
    ['cash', '현금 이자', () => `1년에 ${S.asm.cash}%`, {unit: '%', min: 0, max: 10, chips: [['1.5%', 1.5], ['2%', 2], ['3%', 3]]}],
    ['plan', '몇 살까지 계획할까요', () => `${S.planAge || 100}세`, {unit: '세', min: () => Math.max(S.ra, nowAge() + 1), max: 100, chips: [['90세', 90], ['95세', 95], ['100세', 100]]}],
    ['savG', '저축이 늘어나는 정도', () => S.asm.savG == null ? '물가만큼' : `1년에 ${S.asm.savG}%`, {unit: '%', min: -10, max: 20, neg: true, chips: [['물가만큼', null], ['−2%', -2], ['0%', 0], ['3%', 3]], hide: () => S.mode === 'direct'}],
    ['houseG', '집값이 오르는 정도', () => S.asm.houseG == null ? '물가만큼' : `1년에 ${S.asm.houseG}%`, {unit: '%', min: -10, max: 20, neg: true, chips: [['물가만큼', null], ['−2%', -2], ['0%', 0], ['3%', 3]]}]];
  const asmGet = k => k === 'plan' ? (S.planAge || 100) : S.asm[k], asmSet = (k, v) => { if (k === 'plan') S.planAge = v; else S.asm[k] = v; };
  function asmHtml(){
    return `<details class="asm"${S._asmOpen ? ' open' : ''}><summary>계산 가정</summary>
      ${ASM.filter(x => !(x[3].hide && x[3].hide())).map(([k, n, v]) => `<button type="button" class="rw" data-asm="${k}"><span>${n}</span><b>${v()}<i>수정</i></b></button>`).join('')}
      <p>세법은 ${Retire.BASE_YEAR}년 기준이에요.</p></details>`;
  }
  function asmBind(){
    const det = ROOT.querySelector('details.asm'); if (det) det.ontoggle = () => { S._asmOpen = det.open; };
    ROOT.querySelectorAll('[data-asm]').forEach(b => b.onclick = () => asmSheet(ASM.find(x => x[0] === b.dataset.asm)));
  }
  function asmSheet([k, name, , o]){
    const lo = typeof o.min === 'function' ? o.min() : o.min, hi = o.max, cur0 = asmGet(k), d = document.createElement('div'); d.className = 'hdim';
    d.innerHTML = `<div class="hsheet" role="dialog" aria-modal="true" aria-labelledby="asmT"><div class="grab"></div>
      <b class="snm" id="asmT">${name}</b>
      <div class="sf"><small>${lo}~${hi}${o.unit === '세' ? '세' : '%'} 사이</small><div class="sfv"><input id="asmV" inputmode="${o.neg ? 'text' : 'decimal'}" value="${cur0 ?? ''}" placeholder="물가만큼" aria-label="${name}"><em>${o.unit}</em></div>
        <div class="schips">${o.chips.map(([t, v]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></div>
      <p class="hint bad" id="asmE" hidden></p>
      <div class="srow"><button type="button" class="sghost" id="asmX">취소</button><button type="button" class="sdone" id="asmOk">저장</button></div></div>`;
    ROOT.appendChild(d);
    const inp = d.querySelector('#asmV'), err = d.querySelector('#asmE'), close = () => { d.remove(); render(); };
    d.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { inp.value = b.dataset.v === 'null' ? '' : b.dataset.v; err.hidden = true; });
    d.onclick = e => { if (e.target === d) close(); };
    d.querySelector('#asmX').onclick = close;
    d.querySelector('#asmOk').onclick = () => {
      const raw = inp.value.trim().replace(/[−–]/g, '-'), v = raw === '' ? null : (o.neg ? (x => isNaN(x) ? null : x)(parseFloat(raw.replace(/[^\d.\-]/g, ''))) : num(raw));
      if (v == null && !(o.chips.some(c => c[1] === null))) { err.hidden = false; err.textContent = '값을 넣어 주세요'; return; }
      if (v != null && (v < lo || v > hi)) { err.hidden = false; err.textContent = `${lo}~${hi}${o.unit} 사이로 넣어 주세요`; return; }
      asmSet(k, v == null ? null : (o.unit === '세' ? Math.round(v) : Math.round(v * 10) / 10)); persist(); close(); };
    setTimeout(() => inp.focus({preventScroll: true}), 60);
  }
  const persist = () => { const d = RTX.load() || {done: false}; d.st = S; RTX.save(d); };
  $('next').onclick = () => {
    if ($('next').disabled) return;
    if (curKey() === 'holdEdit') { S.editAcc = null; render(); ROOT.scrollTo(0, 0); return; }
    if (curKey() === 'newEdit') { S.editNew = null; render(); ROOT.scrollTo(0, 0); return; }
    if (flow()[cur] === 'review') { document.activeElement?.blur?.(); const had = SAVED && SAVED.done, old = RTX.load() || {}, same = JSON.stringify(Object.assign({}, S, {_asmOpen: undefined, ptab: undefined})) === JSON.stringify(Object.assign(JSON.parse(S0), {_asmOpen: undefined, ptab: undefined}));   // 입력 중 자동 저장과 상관없이, 연 때와 비교
      const nd = {done: true, st: S}; if (old.opt) nd.opt = old.opt; if (same && old.plan) nd.plan = old.plan; else if (old.plan) nd.notice = '설정을 바꿔서 계획 조절 값은 새 설정으로 다시 계산했어요';
      RTX.save(nd); done = true; if (had && RTX.stack.length > 1) rtxBack(); else { rtxResultOpen(true); if (!had && RTX.report) rtxReportOpen(); } return; }   // 처음 계산하면 레포트를 먼저 보여 주고, 뒤로 가면 결과 화면
    const t = tabNext(); if (t) { S.ptab = t; render(); ROOT.scrollTo(0, 0); return; }
    go(1); persist();
  };
  $('back').onclick = () => { if (curKey() === 'holdEdit') { S.editAcc = null; render(); return; } if (curKey() === 'newEdit') { S.editNew = null; render(); return; }
    // 확인 화면으로 열었으면(결과 화면의 '설정') ‹는 결과 화면으로
    if (cur === 0 || (flow()[cur] === 'review' && (back2review || startKey === 'review'))) { persist(); rtxBack(); return; } back2review = false; go(-1); };
  // 입력칸 밖을 누르면 자판을 내려요(아래 버튼이 가려지지 않게)
  ROOT.addEventListener('pointerdown', e => { const a = document.activeElement; if (a && a.tagName === 'INPUT' && !e.target.closest('input, label')) a.blur(); });
  // 다시 들어오면: 다 입력했던 사람은 확인 화면부터
  if (jumpTo) cur = Math.max(0, flow().indexOf(jumpTo)); else if (SAVED && SAVED.done) { cur = flow().indexOf('review'); }
  const startKey = flow()[cur];
  render();
  let done = false;
  return () => { if (!done) persist(); };
}); }
