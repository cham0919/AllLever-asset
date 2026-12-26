/* ───────── 홈 화면 위젯 (아이폰·안드로이드) ─────────
   - 앱이 화면을 그릴 때 홈 '가계부' 카드와 같은 숫자를 글자로 만들어 휴대폰 위젯 저장소에 넘겨요.
     아이폰: 앱 그룹(group.com.alllever.asset) 저장소, 안드로이드: 앱 전용 저장소. 서버로는 보내지 않아요.
   - 넘기는 건 화면에 보일 글자 몇 개뿐이에요(이번 달 이름·기간, 남은 돈, 예산, 오늘 쓴 돈). 거래 내역·시트 정보·계정은 넘기지 않아요.
   - 앱 잠금을 켰으면 금액 없이 '잠금 중'만 넘겨요. 처음 화면으로·계정 삭제로 데이터가 없어지면 위젯도 비워요.
   - 위젯의 + 버튼은 com.alllever.asset://add 로 앱을 열어 거래 입력 창을 띄워요. */
const WG_ADD = 'add';
let wgLast = null, wgTimer = null, wqTried = false;
const wgYmd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function widgetData(){
  if (typeof lockCfg === 'function' && lockCfg().on) return {v: 1, locked: true};
  if (!S.model || !S.use?.ledger || !['google', 'local', 'demo'].includes(S.source)) return {v: 1, empty: true};
  const P = homeLedgerPos(); if (!P || !P.cur) return {v: 1, empty: true};
  const Y = S.years[P.y]; if (!Y) return {v: 1, empty: true};
  const R = perRange(P.y, P.m), b = pMonth(P.m, P.y), now = new Date();
  const today = Y.txMode ? (S.years[now.getFullYear()]?.tx?.[now.getMonth() + 1] || []).filter(t => !t.skip && t.d === now.getDate() && EXP_KINDS.includes(t.kind)).reduce((a, t) => a + t.amt, 0) : null;
  const bs = Y.txMode ? budState(P.y, P.m) : null, w = n => shortWon(Math.abs(Math.round(n || 0)));
  const d = {v: 1, day: wgYmd(now), m: P.m, title: `${P.m}월 예산`, head: `${P.m}월 가계부` + (R.cal ? '' : ` · ${perShort(R)}`),
    today: today == null ? '' : w(today), add: !!(Y.txMode && canEdit(P.y))};
  // 바로 기록 위젯(12/19): 버튼 + 숫자(위젯이 아직 앱에 안 넣은 기록을 더하고 빼서 보여 줘요)
  const cy = now.getFullYear();
  if (S.years[cy]?.txMode && canEdit(cy)){ try { d.q = wqButtons(); } catch(e){ d.q = []; } }
  if (today != null) d.tn = Math.round(today);
  if (bs?.total){ d.rn = Math.round(bs.total - bs.spent); d.bt = Math.round(bs.total); }
  if (bs?.total){
    const rem = bs.total - bs.spent, r = bs.spent / bs.total;
    Object.assign(d, {big: w(rem), word: rem >= 0 ? '남음' : '넘음', over: rem < 0, pct: Math.max(0, Math.min(1, r)),
      sub: `${w(bs.total)} 중 ${Math.round(r * 100)}% 썼어요`, subM: `예산 ${w(bs.total)} 중 ${Math.round(r * 100)}%`});
  } else Object.assign(d, {title: `${P.m}월 가계부`, big: w(b.expense), word: '썼어요', over: false, pct: -1, sub: '예산 없음', subM: '예산 없음'});
  return d;
}
// 화면을 그린 뒤 불러요. 바뀐 게 있을 때만 휴대폰에 넘겨요.
function widgetPush(now){
  if (!NATIVE || (typeof TOUR !== 'undefined' && TOUR.on)) return;   // 12/15: 앱 둘러보기의 예시 숫자를 위젯에 보내지 않아요
  if (!wqTried && S.model && ['google', 'local'].includes(S.source)){ wqTried = true; setTimeout(() => { widgetImport(); if (typeof paImport === 'function') { paPush(); paImport(); } }, 1500); }   // 12/19: 앱을 처음 열 때 위젯에서 누른 기록 가져오기
  clearTimeout(wgTimer);
  const send = () => {
    let d; try { d = widgetData(); } catch(e){ d = {v: 1, empty: true}; }
    const s = JSON.stringify(d); if (s === wgLast) return;
    const W = nativePlugin('Widget'); if (!W?.set) return;
    W.set({data: s}).then(() => { wgLast = s; }).catch(() => {});
  };
  if (now) send(); else wgTimer = setTimeout(send, 400);
}
// 위젯 + 버튼 → 거래 입력
function widgetOpen(u){
  if (!String(u || '').startsWith(`${APP_SCHEME}://${WG_ADD}`)) return;
  const run = () => {
    if (!S.model){ go('home'); return; }
    const P = homeLedgerPos(); if (!P || !S.years[P.y]?.txMode || !canEdit(P.y)){ go('home'); return; }
    setYear(P.y); S.month.budget = P.m; go('home'); editTx(null);
  };
  setTimeout(run, 300);
}
if (NATIVE){
  const App = nativePlugin('App');
  App?.addListener('appUrlOpen', e => widgetOpen(e.url));
  App?.getLaunchUrl?.().then(r => widgetOpen(r?.url)).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden'){ wgLast = null; widgetPush(true); } });   // 앱을 나갈 때 한 번 더 (오늘 날짜·잠금 설정 반영)
}

/* ───────── 위젯에서 바로 기록 (12/19) ─────────
   '바로 기록' 위젯(중간·큰)에 자주 쓰는 거래 버튼 4개를 넘겨요.
   - 버튼 = {k: '구분|항목|세부분류|결제수단', l: 보일 이름, a: 금액, f: 1이면 누르면 바로 기록 / 0이면 금액 더하기([+1만][+5천][+1천][+100])}
   - 위젯에서 누른 기록은 휴대폰 위젯 저장소의 대기열에만 쌓여요(위젯은 구글 로그인·시트에 접속하지 않아요).
     앱을 열면 대기열을 가져와 거래로 넣고(widgetImport), 넣은 것만 대기열에서 지워요(ack). 같은 기록이 두 번 들어가지 않게 거래 id를 'W' + 기록 id로 써요.
   - 아이폰 15·16(버튼을 못 쓰는 위젯)은 버튼을 누르면 앱이 열리고, 그 버튼 항목·금액이 채워진 거래 추가 창이 떠요(com.alllever.asset://quick?s=0~3).
   - 앱 잠금 중이면 버튼을 넘기지 않아요(widgetData가 'locked'만 넘김). */
const WQ_MAX = 4, WQ_DAYS = 92;
const wqCfg = () => { const c = LS.get('wq', null) || {}; return {pick: !!c.pick, list: Array.isArray(c.list) ? c.list.slice(0, WQ_MAX) : [], ov: c.ov && typeof c.ov === 'object' ? c.ov : {}}; };
const wqKey = t => [t.kind, t.name, t.sub || '', t.pay || ''].join('|');
const wqParse = k => { const p = String(k || '').split('|'); return p.length === 4 && EXP_KINDS.includes(p[0]) && p[1] ? {kind: p[0], name: p[1], sub: p[2], pay: p[3]} : null; };
const wqLabel = it => String(pClean(it.sub || it.name) || '').slice(0, 8);
// 최근 거래에서 자주 쓴 지출 조합(항목·세부분류·결제수단) — 많이 쓴 순서, 같으면 최근 순서
function wqStats(days = WQ_DAYS){
  const now = new Date(), from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days), M = new Map();
  for (const [ys, Y] of Object.entries(S.yAll || {})){ const y = +ys; if (y < from.getFullYear() || y > now.getFullYear()) continue;
    for (const [ms, L] of Object.entries(Y.tx || {})) for (const t of L || []){
      if (t.skip || !EXP_KINDS.includes(t.kind) || !t.name || !(t.amt > 0) || t.memo === '반복' || t.memo === CHECK_MEMO) continue;
      const dt = new Date(y, +ms - 1, t.d); if (dt < from || dt > now) continue;
      const k = wqKey(t), o = M.get(k) || {k, kind: t.kind, name: t.name, sub: t.sub || '', pay: t.pay || '', n: 0, last: 0, amts: new Map()};
      o.n++; o.last = Math.max(o.last, +dt); o.amts.set(t.amt, (o.amts.get(t.amt) || 0) + 1); M.set(k, o); } }
  return [...M.values()].map(o => { const [ta, tn] = [...o.amts].sort((a, z) => z[1] - a[1] || z[0] - a[0])[0];
    return {...o, top: ta, fixOk: o.n >= 3 && tn / o.n >= 0.6}; }).sort((a, z) => z.n - a.n || z.last - a.last);
}
// 위젯에 넘길 버튼 4개
function wqButtons(){
  const c = wqCfg(), st = wqStats(), by = new Map(st.map(o => [o.k, o]));
  const mk = (k, f, a) => { const it = wqParse(k); if (!it) return null; const fx = f && a > 0 ? 1 : 0; return {k, l: wqLabel(it), a: fx ? Math.round(a) : 0, f: fx}; };
  if (c.pick) return c.list.map(x => mk(x.k, x.f, x.a)).filter(Boolean);
  return st.slice(0, WQ_MAX).map(o => { const v = c.ov[o.k]; return v ? mk(o.k, v.f, v.a ?? o.top) : mk(o.k, o.fixOk, o.top); }).filter(Boolean);
}
// 위젯 대기열 → 거래. 넣은 기록 id만 지워요(그 사이 위젯에서 새로 누른 기록은 남아요)
let wqBusy = false;
async function widgetImport(W = NATIVE ? nativePlugin('Widget') : null){   // W: 시험할 때 가짜 저장소를 넘겨요
  if (!W?.take || wqBusy || !S.model || (typeof TOUR !== 'undefined' && TOUR.on)) return 0;
  if (!['google', 'local'].includes(S.source)) return 0;
  wqBusy = true;
  try {
    let L; try { L = JSON.parse((await W.take())?.data || '[]'); } catch(e){ return 0; }
    if (!Array.isArray(L) || !L.length) return 0;
    const now = Date.now(), ops = [], done = [], drop = [];
    for (const e of L.slice(0, 200)){
      const id = String(e?.id || ''), it = wqParse(e?.k), a = Math.round(+e?.a), t = +e?.t;
      if (!/^[A-Za-z0-9]{4,24}$/.test(id) || !it || !(a > 0 && a <= 1e10) || !(t > now - 400 * 864e5 && t < now + 864e5)){ drop.push(id); continue; }   // 모양이 이상한 기록은 버려요
      const dt = new Date(t), y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate();
      if (!S.yAll?.[y] || !canEdit(y)) continue;   // 그해 시트가 아직 없거나 고칠 수 없으면 대기열에 남겨 둬요
      const tid = 'W' + id + (S.isGoogle && typeof MY_TAG === 'string' && MY_TAG ? '.' + MY_TAG : '');
      if (!(S.yAll[y].tx?.[m] || []).some(x => String(x.id).split('.')[0] === 'W' + id) && !ops.some(o => o.tx.id === tid))
        ops.push({t: 'tx', y, m, act: 'set', tx: {id: tid, d, kind: it.kind, name: it.name, sub: it.sub, amt: a, pay: it.pay, memo: '', skip: false}});
      done.push(id);
    }
    if (ops.length) commit(ops, true);
    const ack = [...done, ...drop].filter(Boolean);
    if (ack.length) await W.ack({ids: JSON.stringify(ack)}).catch(() => {});
    if (ops.length) toast(`위젯에서 기록한 거래 ${ops.length}건을 넣었어요`);
    return ops.length;
  } finally { wqBusy = false; }
}
// 아이폰 15·16 위젯 버튼 → 그 버튼으로 채운 거래 추가 창
function widgetQuickOpen(u){
  const q = String(u || '').match(new RegExp(`^${APP_SCHEME}://quick\\?s=([0-3])$`)); if (!q) return;
  setTimeout(() => {
    if (!S.model) return go('home');
    const b = wqButtons()[+q[1]], it = b && wqParse(b.k), y = new Date().getFullYear();
    if (!it || !S.years[y]?.txMode || !canEdit(y)) return go('home');
    setYear(y); S.month.budget = perLabel(new Date()).m; go('home'); editTx(null, null, null, {...it, amt: b.f ? b.a : null});
  }, 300);
}
if (NATIVE){
  const App = nativePlugin('App');
  App?.addListener('appUrlOpen', e => widgetQuickOpen(e.url));
  App?.getLaunchUrl?.().then(r => widgetQuickOpen(r?.url)).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => widgetImport(), 1200); });
  onAccountForget?.(() => { nativePlugin('Widget')?.clear?.().catch(() => {}); });   // 계정을 바꾸면 위젯에 남은 기록이 다른 계정 시트에 들어가지 않게 비워요
}

/* ───────── 설정 › 위젯 버튼 (12/19) ─────────
   자동: 최근 3개월 가장 자주 쓴 지출 4개(버튼마다 '바로 기록 / 금액 더하기'와 금액은 바꿀 수 있어요 → ov)
   직접 고르기: 최근 1년 거래 조합에서 4개까지 골라요(순서·빼기) → list */
const wqSave = c => { LS.set('wq', c); wgLast = null; widgetPush(true); wqSync(); };
const wqAmtTxt = b => b.f ? `${fmtWon(b.a)}원 바로 기록` : '금액 더하기';
const wqSubTxt = it => [it.kind, it.sub ? pClean(it.name) : '', it.pay].filter(Boolean).join(' · ');   // 이름 줄이 세부분류면 항목을, 항목이면 구분·결제수단만
function wqSync(){
  const sec = $('#sWqSec'); if (!sec) return;
  sec.hidden = !S.use?.ledger;
  const c = wqCfg(), B = S.model ? wqButtons() : [];
  $('#svWq').textContent = c.pick ? '직접 고르기' : '자동';
  seg('#segWq', c.pick ? 'pick' : 'auto', v => { const n = wqCfg(); if ((v === 'pick') === n.pick) return;
    if (v === 'pick' && !n.list.length) n.list = wqButtons().map(b => ({k: b.k, f: b.f, a: b.a}));   // 처음 직접 고르기로 바꾸면 지금 자동 버튼에서 시작해요
    n.pick = v === 'pick'; wqSave(n); });
  const L = $('#wqList');
  const rows = B.map((b, i) => { const it = wqParse(b.k);
    return `<button class="srow" data-wi="${i}"><span>${esc(b.l)}<small>${esc(wqSubTxt(it))}</small></span><em>${esc(wqAmtTxt(b))}</em><i>›</i></button>`; });
  if (c.pick && B.length < WQ_MAX) rows.unshift('<button class="srow" id="wqAdd"><span>+ 버튼</span><i>›</i></button>');
  if (!rows.length) rows.push('<div class="srow srow-info"><span>버튼으로 쓸 지출 기록이 아직 없어요</span></div>');
  L.innerHTML = rows.join('');
  L.querySelectorAll('[data-wi]').forEach(r => r.onclick = () => wqEdit(+r.dataset.wi));
  const add = $('#wqAdd'); if (add) add.onclick = wqPick;
}
// 버튼 팝업(추가·고치기 공통): 누르면 [바로 기록 / 금액 더하기] · 금액(바로 기록일 때만) · 결제수단 › · (직접 고르기에서 고칠 때) 순서
// 12/21 사용자: 결제수단도 팝업에서 바꿀 수 있게. 처음에는 그 분류에서 가장 많이 쓴 결제수단
function wqForm({it, f, a, title, ok = '저장', extra = '', order}){
  let pay = it.pay || '';
  const payTxt = () => esc(pay || '없음');
  return popForm({title, ok, extra,
    body: pfLab('누르면') + segH('wqF', [['1', '바로 기록'], ['0', '금액 더하기']], f ? '1' : '0')
      + `<div id="wqAW">${pfLab('금액')}<input class="pf-in" id="wqA" inputmode="numeric" autocomplete="off" value="${a > 0 ? fmtWon(a) : ''}"></div>`
      + pfLab('결제수단') + `<button type="button" class="pf-in pf-tap" id="wqP"><span>${payTxt()}</span><i>›</i></button>`
      + (order ? pfLab('순서') + segH('wqO', order.list.map((_, j) => [String(j), String(j + 1)]), String(order.i)) : ''),
    onOpen: el => { const W = el.querySelector('#wqAW'), sync = () => { W.hidden = segVal(el, 'wqF') !== '1'; };
      el.querySelectorAll('#wqF button').forEach(x => x.addEventListener('click', () => setTimeout(sync))); sync(); bindWon(el.querySelector('#wqA'), () => {});
      el.querySelector('#wqP').onclick = () => payPicker(pay, p => { pay = p; el.querySelector('#wqP span').innerHTML = payTxt(); }); },
    onOk: el => { const f2 = segVal(el, 'wqF') === '1' ? 1 : 0, a2 = parseWon(el.querySelector('#wqA').value);
      if (f2 && !(a2 > 0 && a2 <= 1e10)) return toast('금액을 넣어 주세요');
      return {f: f2, a: f2 ? Math.round(a2) : 0, pay, o: el.querySelector('#wqO') ? +segVal(el, 'wqO') : order?.i ?? 0}; }});
}
const wqFavPay = y => { const U = usage(y); return PAY_OPTS.filter(p => !S.payOff.includes(p)).sort((a, z) => (U['p|' + z] || 0) - (U['p|' + a] || 0)).find(p => U['p|' + p]) || ''; };   // 거래 추가와 같은 기본 결제수단
const wqKeyOf = (it, pay) => [it.kind, it.name, it.sub || '', pay || ''].join('|');
async function wqEdit(i){
  const c = wqCfg(), B = wqButtons(), b = B[i]; if (!b) return;
  const it = wqParse(b.k), top = wqStats().find(o => o.k === b.k)?.top || 0;
  const r = await wqForm({it, f: b.f, a: b.f ? b.a : top, title: b.l, extra: c.pick ? '버튼 빼기' : '', order: c.pick && B.length > 1 ? {list: B, i} : null});
  if (!r) return;
  const n = wqCfg();
  if (r === 'extra'){ n.list = n.list.filter(x => x.k !== b.k); return wqSave(n); }
  const k2 = wqKeyOf(it, r.pay);
  if (n.pick){ n.list = n.list.filter(x => x.k !== b.k && x.k !== k2); n.list.splice(Math.max(0, Math.min(r.o, n.list.length)), 0, {k: k2, f: r.f, a: r.a}); }
  else if (k2 === b.k) n.ov[b.k] = {f: r.f, a: r.a};
  else {   // 자동에서 결제수단을 바꾸면 그 버튼만 바꾼 채로 직접 고르기로 넘어가요(자동은 결제수단까지 거래 기록으로 정해서)
    n.list = B.map(x => ({k: x.k, f: x.f, a: x.a})); n.list[i] = {k: k2, f: r.f, a: r.a}; n.list = n.list.filter((x, j) => j === i || x.k !== k2); n.pick = true; }
  wqSave(n);
}
// '+ 버튼' → 거래 추가와 같은 항목 고르기 창(지출 항목, 새 항목·세부분류 만들기 없음) → 버튼 팝업
function wqPick(){
  const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
  if (!S.years[y]) return toast('올해 가계부가 없어요');
  itemPicker({y, m, mode: 0, cur: {kind: null, name: null, sub: ''}, U: usage(y), title: '버튼 추가', noAdd: true, onPick: async r => {
    const st = wqStats(366).filter(o => o.kind === r.kind && o.name === r.name && o.sub === (r.sub || ''));   // 많이 쓴 결제수단·금액
    const o = st[0], it = {kind: r.kind, name: r.name, sub: r.sub || '', pay: o ? o.pay : wqFavPay(y)};
    const res = await wqForm({it, f: o?.fixOk ? 1 : 0, a: o?.top || 0, title: wqLabel(it), ok: '추가'});
    if (!res || res === 'extra') return;
    const n = wqCfg(), k = wqKeyOf(it, res.pay); if (n.list.length >= WQ_MAX) return;
    n.list = n.list.filter(x => x.k !== k); n.list.push({k, f: res.f, a: res.a}); wqSave(n); }});
}
