// 은퇴 설계 새 화면(11/29 시안) 공통: 전체 화면 층, 화면별 CSS, 무거운 계산(Web Worker), 입력값 → 엔진 값.
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
// 입력값은 이 기기에만 저장해요(LS 'retire2'). 시트나 서버로 보내지 않아요.
'use strict';
const RTX = {stack: [], st: null};

/* ───────── 저장 ───────── */
RTX.load = () => { const v = LS.get('retire2', null); return v && v.v === 2 ? v : null; };
RTX.save = d => { LS.set('retire2', Object.assign({v: 2}, d)); RTX.cache.clear(); };

/* ───────── 전체 화면 층 (뒤로 가기·밀어서 뒤로) ───────── */
const RTX_BASE_CSS = `html.rtx-on, html.rtx-on body{overflow:hidden}
.rtx{font-size:16px;line-height:normal;font-weight:400;letter-spacing:normal;text-align:start;white-space:normal;text-transform:none;word-break:keep-all;overflow-wrap:break-word;position:fixed;inset:0;z-index:80;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-top:env(safe-area-inset-top,0px);box-sizing:border-box}
.rtx[hidden]{display:none}
.rtx::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);z-index:20;background:var(--bg)}
.rtx.rtx.rtx[data-p] :focus:not(:focus-visible){outline:none}   /* 손가락으로 누른 뒤 남는 테두리는 숨기고, 키보드로 옮길 때만 보여요 */
.rtx.rtx.rtx[data-p] .bar{top:0}
.rtx.rtx.rtx[data-p="setup"] .top{position:sticky;top:0;z-index:6;background:var(--bg)}   /* 입력 화면 위 줄(뒤로·진행 막대)도 스크롤해도 남게 */   /* 화면 층이 이미 상태바 높이만큼 비워 둬서, 위 막대는 맨 위에 붙여요 */
.rtx.rtx[data-p] .bar .rbk{width:64px;border:0;background:none;padding:0;color:var(--accent);font-size:15px;font-weight:600;text-align:left;cursor:pointer}.rtx.rtx[data-p] .bar .rbk.r{text-align:right}
.rtx.rtx[data-p] .asm button.rw{width:100%;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;padding:0;cursor:pointer;text-align:left}.rtx.rtx[data-p] .asm button.rw b i{font-style:normal;font-size:14px;font-weight:700;color:var(--sub);margin-left:10px}.rtx.rtx[data-p] .asm button.rw:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.rtx.rtx[data-p] .bar .rbk:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}`;
function rtxStyle(p){
  if (!document.getElementById('rtxcss-base')) { const b = document.createElement('style'); b.id = 'rtxcss-base'; b.textContent = RTX_BASE_CSS; document.head.appendChild(b); }
  if (document.getElementById('rtxcss-' + p)) return;
  const s = document.createElement('style'); s.id = 'rtxcss-' + p; s.textContent = RTX_CSS[p] || ''; document.head.appendChild(s);
}
// page: 'setup' | 'result' | 'detail' | 'improve' | 'report'. build(root)가 화면을 그리고 정리 함수를 돌려줄 수 있어요
function rtxOpen(page, build){
  rtxStyle(page);
  const el = document.createElement('div');
  el.className = 'rtx'; el.dataset.p = page; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  document.body.appendChild(el); document.documentElement.classList.add('rtx-on');
  const top = RTX.stack.at(-1); if (top) top.el.hidden = true;
  const item = {page, el, off: null}; RTX.stack.push(item);
  try { history.pushState({rtx: RTX.stack.length}, ''); } catch (e) {}
  item.off = build(el) || null;
  el.scrollTop = 0;
  return el;
}
function rtxPop(){
  const it = RTX.stack.pop(); if (!it) return;
  try { it.off && it.off(); } catch (e) {}
  it.el.remove();
  const top = RTX.stack.at(-1);
  if (top) { top.el.hidden = false; if (top.onShow) top.onShow(); }
  else { document.documentElement.classList.remove('rtx-on'); if (typeof render === 'function') render(); }
}
const rtxBack = () => { if (RTX.stack.length) history.back(); };
// 화면을 바꿔 끼우기(뒤로 가면 그 전 화면으로): 조건 입력을 마치고 결과로 갈 때
function rtxReplace(page, build){ const it = RTX.stack.pop(); if (it) { try { it.off && it.off(); } catch (e) {} it.el.remove(); }
  rtxStyle(page); const el = document.createElement('div'); el.className = 'rtx'; el.dataset.p = page; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  document.body.appendChild(el); document.documentElement.classList.add('rtx-on'); const item = {page, el, off: null}; RTX.stack.push(item); item.off = build(el) || null; el.scrollTop = 0; return el; }
window.addEventListener('popstate', e => {
  const want = (e.state && e.state.rtx) || 0;
  while (RTX.stack.length > want) rtxPop();
});
// 화면 왼쪽 끝에서 오른쪽으로 밀면 뒤로
(() => { let x0 = null, y0 = 0, dx = 0, drag = false, el = null;
  document.addEventListener('touchstart', e => { x0 = null; const t = RTX.stack.at(-1); if (!t || e.touches.length > 1 || e.touches[0].clientX > 32) return;
    if (t.el.querySelector('.hdim, .plan.on')) return; el = t.el; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; drag = false; }, {passive: true});
  document.addEventListener('touchmove', e => { if (x0 == null) return; dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (!drag) { if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) { x0 = null; return; } if (dx < 10) return; drag = true; }
    el.style.transition = 'none'; el.style.transform = `translateX(${Math.max(0, dx)}px)`; if (e.cancelable) e.preventDefault(); }, {passive: false});
  const end = () => { if (x0 == null) return; x0 = null; const t = el;
    if (drag && dx > 80) { t.style.transition = 'transform .17s ease-out'; t.style.transform = 'translateX(100%)'; setTimeout(rtxBack, 170); }
    else { t.style.transition = ''; t.style.transform = ''; } drag = false; };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
})();
// 화면 안 토스트(시안의 .toast)
function rtxToast(root, m){ const t = root.querySelector('.toast'); if (!t) return toast(m); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2200); }

/* ───────── 무거운 계산: Web Worker (안 되면 화면에서 바로) ───────── */
RTX.cache = new Map();
RTX.workers = {}; RTX.seq = 0; RTX.wait = new Map();
// 계산 Worker 2개: 'main'은 결과 화면(조절 막대 등), 'bg'는 계획 개선하기(오래 걸려서 따로 돌려요. 결과 화면을 열 때 미리 계산해 둬요)
const RTX_BG_JOBS = ['improve', 'without'];
function rtxWorker(slot){
  slot = slot || 'main';
  if (RTX.workers[slot] !== undefined) return RTX.workers[slot];
  try {
    const w = new Worker('js/retire-worker.js');
    w.onmessage = e => { const {id, ok, v, e: err} = e.data || {}; const f = RTX.wait.get(id); if (!f) return; RTX.wait.delete(id); ok ? f.res(v) : f.rej(new Error(err)); };
    w.onerror = () => { RTX.workers[slot] = false; for (const [id, f] of RTX.wait) if (f.slot === slot) { RTX.wait.delete(id); f.retry(); } };
    RTX.workers[slot] = w;
  } catch (e) { RTX.workers[slot] = false; }
  return RTX.workers[slot];
}
const RTX_LOCAL = {
  plan: (p, o) => { const opt = o || Retire.optimize(p); return {opt, max: Retire.sustainableMonthly(p, opt)}; },
  improve: (p, base) => { const im = Retire.improvements2(p, base), d = Retire.divMixAdvice(p, base), ids = [...im.list.map(x => x.id), ...(d.best ? ['divMix'] : [])];
    return {im, d, A: ids.length ? Retire.improveAll(p, ids, base) : {opt: base, ids: [], skipped: []}}; },
  without: (p, base) => { const out = {}; for (const k of Object.keys(base || {})) { if (!base[k]) continue; const o = Object.assign({}, base); delete o[k]; out[k] = {opt: o, max: Retire.sustainableMonthly(p, o)}; } return out; },
  monthly: (p, o) => Retire.sustainableMonthly(p, o),
};
// 같은 입력은 다시 계산하지 않아요
// 결과 화면을 열면 계획 개선하기 계산을 미리 시작해 둬요(같은 입력이면 저장된 결과를 바로 써요)
function rtxPrefetchImprove(p, opt){ setTimeout(() => { rtxCalc('improve', p, opt).then(W => rtxCalc('monthly', p, W.A.opt)).catch(() => {}); rtxCalc('without', p, opt).catch(() => {}); }, 800); }
function rtxCalc(job, ...args){
  const key = job + '|' + JSON.stringify(args);
  if (RTX.cache.has(key)) return RTX.cache.get(key);
  if (RTX.cache.size > 80) RTX.cache.clear();
  const local = () => new Promise((res, rej) => setTimeout(() => { try { res(RTX_LOCAL[job](...args)); } catch (e) { rej(e); } }, 0));
  const slot = RTX_BG_JOBS.includes(job) ? 'bg' : 'main', w = rtxWorker(slot);
  const pr = !w ? local() : new Promise((res, rej) => { const id = ++RTX.seq; RTX.wait.set(id, {slot, res, rej, retry: () => local().then(res, rej)}); w.postMessage({id, job, args}); });
  RTX.cache.set(key, pr); pr.catch(() => RTX.cache.delete(key));
  return pr;
}

/* ───────── 앱 데이터(자산 탭·가계부) ───────── */
// 자산 탭 최근 잔액(만원). 부동산은 집 화면에서 따로 받아서 여기서는 뺀 목록과 합계를 따로 줘요
function rtxAppData(){
  const pts = assetPoints(), cur = pts.at(-1), inp = pts.length > 1 ? analysisInputs(pts) : {save: 0, expense: 0};
  const out = {acc: [], estate: 0, debt: 0, repay: 0, ledger: {spend: Math.round((inp.expense || 0) / 1e4), saving: Math.round((inp.save || 0) * 12 / 1e4)}};
  if (!cur) return out;
  for (const a of S.years[cur.y].assets) {
    if (a.big === '부채') continue;
    const v = cur.val(a); if (!(v > 0)) continue;
    const g = rtGuess(a);
    if (g === '집') { out.estate += v; continue; }
    out.acc.push({key: rtKey(a), n: a.small || a.mid, sub: a.mid, k: g, v: Math.round(v / 1e4)});
  }
  const ci = ymIdx(cur.y, cur.m), old = [...pts].reverse().find(p => ci - ymIdx(p.y, p.m) >= 12) || pts[0], months = ci - ymIdx(old.y, old.m);
  out.debt = cur.debt || 0; out.repay = months > 0 ? Math.max(0, (old.debt - cur.debt) / months * 12) : 0;
  return out;
}

/* ───────── 조건 입력 → 엔진 값 ───────── */
const RTX_TAXABLE = k => ['해외주식', '국내주식', '국내상장 해외ETF'].includes(k);
const RTX_SHELTER = k => ['ISA', '연금저축', 'IRP'].includes(k);
const RTX_PENSION = k => ['연금저축', 'IRP'].includes(k);
const RTX_BASIS = k => ['해외주식', '국내상장 해외ETF', 'ISA'].includes(k);
// 기본값(잘 모르겠어요): 일반 증권 계좌 수익률 6%·배당 1.5%, ISA 6%, 연금저축·IRP 4.5%
const rtxDefHold = k => RTX_PENSION(k) ? [{w: 100, r: 4.5, d: 0}] : k === 'ISA' ? [{w: 100, r: 6, d: 0}] : [{w: 100, r: 6, d: 1.5}];
const rtxLots = (H, k) => (H || []).filter(h => h.w > 0).map(h => ({w: h.w, rate: (h.r || 0) / 100, div: RTX_SHELTER(k) ? 0 : (h.d || 0) / 100}));
function rtxParams(S, app){
  const NOW = rtNowYear(), people = S.couple ? ['me', 'sp'] : ['me'], D = S.mode === 'direct';
  const base = D ? Math.max(NOW, S.by.me + S.ra) : NOW;   // 바로 넣기: 은퇴하는 해를 '지금'으로 보고, 넣은 금액(지금 돈 가치)으로 계산
  const nowAge = base - S.by.me;
  // 일찍·늦게 받기: 내가 이미 받는 나이가 지났으면 묻지 않아서(조건 입력에서 건너뜀) 적용하지 않아요
  // 사람마다 고른 시기(배우자는 npsStartSp, 예전 저장값은 나와 같게). 이미 받는 나이가 지났으면 적용하지 않아요
  const offOf = q => q.m === 'early' ? -q.y : q.m === 'late' ? q.y : 0, claimOffW = w => offOf(w === 'sp' ? S.npsStartSp || S.npsStart : S.npsStart);
  const sevAt = w => { const q = S.sev[w], left = Math.max(0, S.by.me + S.ra - NOW), tot = (q.yrs || 0) + left;
    return {tot, amt: q.unk || !(q.amt > 0) ? (S.sal[w] || 0) / 12 * tot : q.yrs > 0 ? q.amt / q.yrs * tot : q.amt}; };
  const working = () => !D && S.by.me + S.ra > NOW;   // 부부는 같은 해에 은퇴
  const person = w => {
    const o = {};
    if (working()) { o.salary = (S.sal[w] || 0) * 1e4; if (S.biz[w] > 0) o.bizIncome = S.biz[w] * 1e4; }   // 이미 은퇴했으면 지금 소득은 묻지 않고 쓰지 않아요(은퇴 후 일로 넣어요)
    // 받는 나이: 출생연도별 나이 ± 일찍·늦게(이미 받는 나이가 지났으면 그대로)
    const ca0 = Retire.npsClaimAge(S.by[w]), ca = ca0 > NOW - S.by[w] ? ca0 + claimOffW(w) : ca0;
    // '잘 몰라요': 연봉으로 추정. 연봉을 모르면(바로 넣기·지금 소득 없음) 입력한 낸 동안 평균 월급, 비우면 전체 가입자 평균(A값)
    const known = working() && (S.sal[w] > 0 || S.biz[w] > 0);
    const inc = known ? Math.max(S.sal[w] || 0, S.biz[w] || 0) / 12 * 1e4 : (S.npsInc && S.npsInc[w] > 0 ? S.npsInc[w] * 1e4 : RULES['국민연금.A값']['2026']);
    o.nps = S.nps === 'know' ? {mode: 'direct', monthly: (S.npsAmt[w] || 0) * 1e4, startAge: ca}
      : {mode: 'auto', years: S.npsY[w] ?? Math.max(10, Math.min(40, (S.by.me + S.ra) - S.by[w] - 27)), monthlyIncome: inc, startAge: ca};   // 낸 기간을 아직 안 물었으면(나중에 배우자 추가) 입력 화면과 같은 기본값
    if (!D && S.sal[w] > 0 && S.sev[w].m === 'yes' && working()) { const x = sevAt(w); o.severance = {amount: x.amt * 1e4, years: Math.max(1, Math.round(x.tot))}; }
    const sy = S.acc.find(a => RTX_PENSION(a.k) && !a.pu && a.sy > 0 && (a.o === '배우자') === (w === 'sp'));
    if (sy) o.severanceYearsInIrp = sy.sy;
    return o;
  };
  const me = person('me');
  const p = Object.assign({baseYear: base, birthYear: S.by.me, retireAge: S.ra, planAge: S.planAge || 95, spendMonthly: (S.spend || 0) * 1e4,
    inflation: (S.asm && S.asm.infl != null ? S.asm.infl : 2) / 100, returnRate: 0.06, cashRate: (S.asm && S.asm.cash != null ? S.asm.cash : 2) / 100, region: S.region || '대도시', dependent: S.dependent === 'yes',
    annualSaving: D || S.ra <= nowAge ? 0 : Math.max(0, S.saving || 0) * 1e4, debt: D ? 0 : app.debt || 0, annualRepay: D ? 0 : app.repay || 0, debtMode: !D && S.by.me + S.ra <= NOW ? 'yearly' : 'lump'}, me);   // 이미 은퇴: 빚은 해마다 나눠 갚기
  if (S.asm && S.asm.savG != null && !D) p.savingGrowth = S.asm.savG / 100;
  if (S.asm && S.asm.houseG != null) p.houseGrowth = S.asm.houseG / 100;
  if (S.couple && S.by.sp) p.spouse = Object.assign({birthYear: S.by.sp}, person('sp'));
  if (S.work) p.workAfter = people.filter(w => S.wk[w].on && S.wk[w].amt > 0).map(w => ({who: w === 'me' ? 0 : 1, monthly: S.wk[w].amt * 1e4, untilAge: S.wk[w].to, kind: S.wk[w].kind === '근로' ? 'wage' : 'business'}));
  // 계좌
  const inv = S.acc.filter(a => RTX_TAXABLE(a.k) || RTX_SHELTER(a.k)), cash = S.acc.filter(a => a.k === '현금'), cashTot = cash.reduce((t, a) => t + (a.v || 0), 0);
  const holdOf = i => S.invest === 'all' ? S.hold : S.invest === 'per' ? S.accHold[i] : null;
  p.accounts = S.acc.map((a, i) => {
    const cashSave = S.saveMode === 'set' && a.k === '현금' && S.saveShare.cash > 0 && !(cashTot > 0);   // 현금 잔액이 모두 0원일 때만 0원 계좌에 저축을 넣어요
    if (!a.k || a.k === '빼기' || !(a.v > 0) && !(S.saveShare[i] > 0) && !cashSave) return null;
    const o = {kind: a.k, balance: (a.v || 0) * 1e4, name: a.n};   // name은 레포트에 계좌 이름을 보여 주는 데만 써요
    if (S.couple) { o.owner = a.o || '나'; if (o.owner === '공동명의') o.share = (a.js ?? 50) / 100; }
    if (RTX_PENSION(a.k) && !a.pu) { if (a.sv > 0) { o.severance = a.sv * 1e4; if (a.st != null) o.severanceTax = a.st * 1e4; } if (a.nd > 0) o.nonDeductible = a.nd * 1e4; }
    if (RTX_BASIS(a.k) && !a.bu && a.bs != null) o.principal = a.bs * 1e4;
    if (inv.includes(a)) {
      const H = holdOf(i);
      if (H && H.length) o.holdings = rtxLots(H, a.k); else { o.holdings = rtxLots(rtxDefHold(a.k), a.k); o.assumed = true; }
      if (S.newHold[i] && S.newHold[i].length) o.newHoldings = rtxLots(S.newHold[i], a.k);
    }
    // 저축 나누기: 현금 줄은 현금 계좌 잔액 비율로(모두 0원이면 똑같이)
    if (S.saveMode === 'set') { const sh = a.k === '현금' ? (S.saveShare.cash || 0) * (cashTot > 0 ? (a.v || 0) / cashTot : 1 / cash.length) : S.saveShare[i] || 0; if (sh > 0) o.savingShare = sh / 100; }
    return o;
  }).filter(Boolean);
  // 퇴직금을 받을 연금 계좌가 아직 없으면 그 돈의 수익률: 연금 계좌 평균 → 기본값이면 4.5% → 투자 계좌 평균
  { const lots = k => p.accounts.filter(a => k(a.kind) && a.holdings).flatMap(a => { const w = a.holdings.reduce((t, h) => t + h.w, 0) || 1; return a.holdings.map(h => ({v: a.balance * h.w / w, r: h.rate})); });
    const avg = L => { const v = L.reduce((t, x) => t + x.v, 0); return v > 0 ? L.reduce((t, x) => t + x.v * x.r, 0) / v : null; };
    const pr = avg(lots(RTX_PENSION)); p.pensionRate = pr != null ? pr : S.invest === 'def' || !S.invest ? 0.045 : (avg(lots(k => RTX_TAXABLE(k) || RTX_SHELTER(k))) ?? 0.045); }
  // 집: 공시가격은 입력, 시세는 자산 탭 부동산 합계를 공시가격 비율로 나눔(없으면 공시가격)
  if (S.house) { const pubT = S.houses.reduce((t, h) => t + (h.pub || 0), 0) || 1;
    S.houses.filter(h => h.pub > 0).forEach(h => {
      const o = {kind: '집', balance: app.estate > 0 ? app.estate * h.pub / pubT : h.pub * 1e4, publicPrice: h.pub * 1e4, use: h.use || 'live'};
      if (h.since) o.since = h.since;
      if (S.couple) { o.owner = h.o || '나'; if (o.owner === '공동명의') o.share = (h.js ?? 50) / 100; }
      if (h.use === 'rent') { o.rent = (h.rent || 0) * 1e4; o.deposit = (h.dep || 0) * 1e4; o.registered = !!h.reg; if (h.expU === false && h.exp != null) o.expense = h.exp * 1e4; }
      p.accounts.push(o); });
  }
  return p;
}
// 입력에 "모르겠어요(추정)"가 들어간 곳: 결과에 "추정" 표시
function rtxGuesses(S){
  const g = [];
  if (S.invest === 'def') g.push('수익률·배당률 기본값');
  if (S.acc.some(a => RTX_PENSION(a.k) && a.pu)) g.push('연금 계좌 돈 나누기');
  if (S.acc.some(a => RTX_BASIS(a.k) && a.bu)) g.push('넣은 원금');
  if (S.nps === 'auto') g.push('국민연금 예상액');
  if (S.houses.some(h => h.use === 'rent' && h.expU !== false)) g.push('월세 경비');
  return g;
}

/* ───────── 들어가는 곳: 목표 탭 › 은퇴 설계 ───────── */
function rtxStart(){
  const d = RTX.load();
  if (d && d.done && d.st) return rtxResultOpen();
  rtxSetupOpen();
}
// 목표 탭 위 "은퇴 설계": 처음이면 시작하기, 입력을 마쳤으면 요약 한 장 + 결과 보기
// 이미 은퇴한 나이인지(모으기 계산인데 지금 나이가 은퇴 나이 이상)
function rtxRetiredNow(d){ return !!(d && d.st && d.st.mode !== 'direct' && rtNowYear() - d.st.by.me >= ((d.plan && d.plan.ra) ?? d.st.ra)); }
function viewRetire(){
  const pts = assetPoints(), d = RTX.load(), done = d && d.done && d.st;
  const head = goalSegHtml() + `<section class="card hero rtx-entry"><div class="label">은퇴 설계${d && d.dev ? ' <span class="rt-beta">예시</span>' : ''}</div>`;
  const tail = rtxDevHtml(!!done);
  if (!pts.length && !(d && d.dev)) { $('#view').innerHTML = head + `<p class="rt-p">자산 탭에 잔액을 먼저 입력하면, 지금 자산으로 은퇴 후 매달 얼마를 쓸 수 있는지 계산해 드려요.</p>
    <button class="btn" data-act="homeAsset">잔액 입력하기</button></section>` + tail; goalSegBind(); rtxDevBind(); return; }
  if (!done) { $('#view').innerHTML = head + `<div class="big2" style="margin:6px 0 4px">은퇴 후 매달 얼마를 쓸 수 있을까요</div>
    <p class="rt-p">자산 탭 잔액과 가계부 지출로 은퇴 후 쓸 수 있는 돈, 세금·건강보험료까지 계산해요.</p>
    <button class="btn" id="rtxGo">시작하기</button></section>
    <p class="note" style="margin:2px 6px 0">입력한 값은 이 기기에만 저장돼요.</p>` + tail;
    goalSegBind(); rtxDevBind(); $('#rtxGo').onclick = () => rtxSetupOpen(); return; }
  const P = d.plan || {}, ra = P.ra ?? d.st.ra, spend = P.spend != null ? P.spend : d.st.spend * 1e4;
  $('#view').innerHTML = head + `<div class="big2" id="rtxLine" style="margin:6px 0 4px">계산 중…</div>
    <p class="rt-p num">${rtxRetiredNow(d) ? `지금 ${rtNowYear() - d.st.by.me}세` : `${ra}세 은퇴`} · 매달 ${money(spend)}</p>
    <div class="kv rtx-max2"><span id="rtxMaxL">\u00a0</span><b class="num" id="rtxMax"></b></div>
    <button class="btn" id="rtxGo">결과 보기</button><button class="dtxt" id="rtxEdit">처음 설정 다시 보기</button></section>
    <p class="note" style="margin:2px 6px 0">${Retire.BASE_YEAR}년 세법 기준 추정이에요. 세무·투자 상담이 아니에요.</p>` + tail;
  goalSegBind(); rtxDevBind();
  $('#rtxGo').onclick = () => rtxResultOpen(); $('#rtxEdit').onclick = () => rtxSetupOpen('review');
  rtxPlanNow().then(N => { const el = $('#rtxLine'); if (!el || !N) return; const a = N.r.lastAge;
    const plan = N.p.planAge || 95;
    el.textContent = a > 100 ? '100세 넘어서까지 쓸 수 있어요' : a >= plan ? `${a}세까지 쓸 수 있어요` : `${a + 1}세에 생활비가 모자라요`;
    $('#rtxMaxL').textContent = `${N.p.planAge || 95}세까지 최대 한 달`; $('#rtxMax').textContent = N.max >= 4.99e7 ? '5,000만원 이상' : S.unit === 'full' ? money(N.max) : money(Math.round(N.max / 1e4) * 1e4);   /* 결과 화면과 같게 만원 단위로 */ })
    .catch(() => { const el = $('#rtxLine'); if (el) el.textContent = '계산하지 못했어요. 설정을 확인해 주세요'; });
}

/* ───────── 테스트 모드(설정 › 버전 7번 누르기) ─────────
   화면 확인용이에요. 이 기기의 은퇴 계산 저장값(retire2)만 바꾸고, 가계부·자산 탭·구글 시트·서버는 건드리지 않아요.
   스토어 출시 버전에서는 꺼져 있어요(앱스토어 가이드라인 2.5.19: 숨긴 기능 금지).
   켜지는 곳: 테스트 빌드(App build 워크플로의 디버그 APK·시뮬레이터, window.ALV_DEV) · 이 컴퓨터에서 연 웹(localhost) */
const RTX_DEV_ENABLED = !!window.ALV_DEV || (!NATIVE && ['localhost', '127.0.0.1'].includes(location.hostname));
const rtxDevOn = () => RTX_DEV_ENABLED && !!LS.get('rtxDev', false);
{ let n = 0, t = 0;
  document.addEventListener('click', e => { if (!RTX_DEV_ENABLED || !e.target.closest || !e.target.closest('#sVerRow')) return;
    const now = Date.now(); n = now - t < 1500 ? n + 1 : 1; t = now;
    if (n < 7) return; n = 0;
    const on = !rtxDevOn(); if (on) LS.set('rtxDev', true); else LS.del('rtxDev');
    toast(on ? '테스트 모드를 켰어요. 목표 › 은퇴 설계에 테스트 버튼이 보여요' : '테스트 모드를 껐어요'); }); }
const RTX_DEV_SAMPLES = [
  ['couple', '부부 · 모으기 · 집 두 채'], ['low', '혼자 · 바로 넣기 · 자산 모자람'],
  ['retired', '이미 은퇴 · 빚 있음'], ['work', '부부 · 사업소득 · 은퇴 후 일']];
function rtxDevHtml(done){
  if (!rtxDevOn()) return '';
  return `<section class="card rtx-dev"><div class="label">테스트 모드</div>
    <div class="rtx-dev-b">${done ? '<button class="btn ghost" id="rtxDevImp">계획 개선하기 모든 경우 보기</button>' : ''}
    ${RTX_DEV_SAMPLES.map(([k, n]) => `<button class="btn ghost" data-dev-sample="${k}">예시: ${n}</button>`).join('')}
    <button class="btn ghost" id="rtxDevReset">은퇴 계산 초기화</button></div></section>`;
}
function rtxDevBind(){
  if (!rtxDevOn()) return;
  const r = $('#rtxDevReset'); if (r) r.onclick = async () => { if (!(await ask('', {title: '이 기기에 저장된 은퇴 계산을 모두 지울까요?', ok: '지우기', danger: true}))) return; rtClearAll(); toast('은퇴 계산을 지웠어요'); render(); };
  const im = $('#rtxDevImp'); if (im) im.onclick = () => { RTX.preview = 'improve'; rtxImproveOpen(); };
  document.querySelectorAll('[data-dev-sample]').forEach(b => b.onclick = async () => {
    const cur = RTX.load(); if (cur && cur.st && !(await ask('지금 값은 지워져요.', {title: '저장된 은퇴 계산을 예시로 바꿀까요?', ok: '바꾸기'}))) return;
    const x = rtxDevSample(b.dataset.devSample); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app});
    render(); rtxResultOpen(); if (RTX.report) rtxReportOpen(); });
}
// 예시 상황: 조건 입력 값(st) + 자산 탭 대신 쓸 값(app, 단위 원·만원은 rtxAppData와 같아요)
function rtxDevSample(k){
  const NOW = rtNowYear();
  const st = {couple: false, by: {me: NOW - 45, sp: null}, ra: 60, spend: 300, sal: {me: 6000, sp: null},
    sev: {me: {m: 'no', amt: null, yrs: null, unk: true}, sp: {m: 'no', amt: null, yrs: null, unk: true}},
    nps: 'auto', npsAmt: {me: null, sp: null}, npsY: {me: 20, sp: null}, npsInc: {me: null, sp: null}, npsStart: {m: 'normal', y: 1}, npsStartSp: {m: 'normal', y: 1},
    inc: {me: 'wage', sp: null}, biz: {me: null, sp: null}, ptab: 'me',
    work: false, wk: {me: {on: null, amt: null, to: 65, kind: '근로'}, sp: {on: null, amt: null, to: 65, kind: '근로'}},
    saving: 2400, mode: 'grow', acc: [], saveMode: 'def', saveShare: {}, newHold: {}, editNew: null,
    invest: 'def', hold: [{nm: '', w: 100, r: 6, d: 1.5}], accHold: {}, editAcc: null,
    house: false, houses: [], region: '대도시', dependent: 'no', planAge: 95,
    asm: {infl: 2, cash: 2, savG: null, houseG: null}};
  const app = {acc: [], estate: 0, debt: 0, repay: 0, ledger: {spend: 300, saving: 2400}};
  let seq = 0; const A = (n, kind, v, o) => Object.assign({key: 'dev' + seq++, n, k: kind, v}, o || {});   // 계좌마다 다른 key(같으면 설정 화면에서 계좌가 서로 덮여요)
  const couple = (bySp, salSp) => { st.couple = true; st.by.sp = bySp; st.sal.sp = salSp; st.inc.sp = salSp ? 'wage' : 'none'; st.npsY.sp = 15; };
  if (k === 'couple') { couple(NOW - 43, 4500); st.spend = 450; st.saving = 3600; st.sev.me = {m: 'yes', amt: null, yrs: 10, unk: true};
    st.acc = [A('생활비 통장', '현금', 3000, {o: '공동명의', js: 50}), A('해외주식 계좌', '해외주식', 12000, {o: '나', bs: 9000}), A('국내주식', '국내주식', 4000, {o: '배우자'}),
      A('ISA', 'ISA', 2500, {o: '나', bs: 2000}), A('연금저축', '연금저축', 6000, {o: '나', sv: 3000}), A('IRP', 'IRP', 3000, {o: '배우자', pu: true})];
    st.house = true; st.houses = [{pub: 60000, use: 'live', rent: null, dep: null, since: 2015, reg: false, o: '공동명의', js: 50},
      {pub: 30000, use: 'rent', rent: 120, dep: 5000, since: 2020, reg: false, o: '나'}];
    Object.assign(app, {estate: 12e8, debt: 2e8, repay: 2.4e7}); }
  else if (k === 'low') { st.by.me = NOW - 62; st.ra = 63; st.mode = 'direct'; st.spend = 400; st.saving = 0; st.sal.me = 3000; st.npsY.me = 10;
    st.acc = [A('예금', '현금', 3000), A('국내주식', '국내주식', 2000), A('연금저축', '연금저축', 1500, {pu: true})]; }
  else if (k === 'retired') { st.by.me = NOW - 66; st.ra = 60; st.spend = 250; st.saving = 0; st.sal.me = 0; st.inc.me = 'none'; st.npsY.me = 25;
    st.acc = [A('예금', '현금', 15000), A('해외주식', '해외주식', 20000, {bu: true}), A('IRP', 'IRP', 8000, {pu: true})];
    st.house = true; st.houses = [{pub: 45000, use: 'live', rent: null, dep: null, since: 2005, reg: false}];
    Object.assign(app, {estate: 7e8, debt: 1.5e8, repay: 1.8e7}); }
  else if (k === 'work') { couple(NOW - 48, 0); st.by.me = NOW - 50; st.ra = 58; st.spend = 380; st.inc.me = 'both'; st.sal.me = 4000; st.biz.me = 3000;
    st.work = true; st.wk.me = {on: true, amt: 200, to: 70, kind: '사업·프리랜서'}; st.wk.sp = {on: true, amt: 100, to: 65, kind: '근로'};
    st.acc = [A('현금', '현금', 5000, {o: '나'}), A('해외ETF', '국내상장 해외ETF', 8000, {o: '나', bs: 6000}), A('ISA', 'ISA', 3000, {o: '배우자', bu: true}), A('연금저축', '연금저축', 4000, {o: '배우자', pu: true})];
    Object.assign(app, {debt: 5e7, repay: 1.2e7}); }
  app.acc = st.acc.map(a => ({key: a.key, n: a.n, sub: a.n, k: a.k, v: a.v}));
  app.ledger = {spend: st.spend, saving: st.saving};
  return {st, app};
}

/* 은퇴 설계 처음 설정 화면 정리 (12/1 디자인 개편)
   - 질문 제목은 한 줄로, 긴 세금 설명은 '자세히 보기 ›'로 접어요(누르면 펼쳐요). 숫자·계좌가 들어간 안내는 그대로 보여요.
   - 고르는 칩(받아요·안 받아요, 나·배우자·공동명의 등)은 좌우 선택 버튼 모양으로. 금액 빠른 칩(숫자 값)은 그대로 */
const RTX_SHORT = {'이미 퇴직연금에 쌓여요': '퇴직연금'};
function rtxTidy(m){
  m.querySelectorAll('.q').forEach(q => { q.innerHTML = q.innerHTML.replace(/<br\s*\/?>/g, ' '); });
  const fold = el => { const b = document.createElement('button'); b.type = 'button'; b.className = 'whyb'; b.innerHTML = '<span>자세히 보기</span><i aria-hidden="true">›</i>';
    el.hidden = true; el.before(b); b.onclick = () => { el.hidden = !el.hidden; b.classList.toggle('on', !el.hidden); }; };
  m.querySelectorAll('p.qs').forEach(p => { if (!p.id && !p.querySelector('b,[id]') && p.textContent.trim().length > 45) fold(p); });
  m.querySelectorAll('p.hint').forEach(p => { if (!p.id && !p.classList.contains('bad') && !p.querySelector('b,[id]') && p.textContent.trim().length > 70) fold(p); });
  m.querySelectorAll('.chips').forEach(c => { const B = [...c.querySelectorAll('button')];
    if (B.length >= 2 && B.length <= 4 && B.every(b => b.dataset.v == null || isNaN(+b.dataset.v))) { c.classList.add('sg'); B.forEach(b => { const t = b.textContent.trim(); if (RTX_SHORT[t]) b.textContent = RTX_SHORT[t]; }); } });
}
