// 매일 움직이는 순자산 (12/18) — 투자 항목을 '주식 수'로 적으면 시세로 평가액을 맞춰요
// 시세는 사용자 시트의 '보유 종목' 탭 GOOGLEFINANCE 수식이 계산하고, 앱은 그 값만 읽어요(sheet-write.js holdRead). 머니머슬 서버는 종목·수량을 몰라요.
//  - 자산 항목 a.hold = {rows: [{code, name, qty, p, cur, fx, prev}], cash}  (시트에서 읽은 값 + 이 기기 시세 기억 HPX)
//  - 잔액: 이번 달(달력 기준) 칸을 시세 평가액으로 맞춰요(holdApplyVal). 달이 지나면 그 달 마지막으로 앱을 연 때 값이 남아요
//  - 앱만 사용하기(이 기기 저장)는 시세를 받을 시트가 없어서 '주식 수'를 쓰지 않아요
'use strict';
let HPX = LS.get('hpx', {}) || {};   // 종목 코드 → {p, cur, prev, name}, 'FX:USD' → {p}
onAccountForget(() => { HPX = {}; });
const hpxSave = () => LS.set('hpx', HPX);
const HOLD_KR = c => /^(KRX|KOSDAQ):/.test(c);
const holdShort = c => String(c).replace(/^(KRX|KOSDAQ):/, '');
function holdClone(h){
  if (!h) return null;
  return {rows: (h.rows || []).map(r => ({code: r.code, name: r.name || '', qty: +r.qty || 0, p: r.p ?? HPX[r.code]?.p ?? null, cur: r.cur || HPX[r.code]?.cur || null, fx: r.fx ?? null, prev: r.prev ?? HPX[r.code]?.prev ?? null})),
    cash: h.cash ?? null};
}
const holdPlain = h => h ? {rows: h.rows.map(r => ({code: r.code, name: r.name || '', qty: +r.qty || 0})), cash: h.cash ?? null} : null;   // 시트에 쓰는 값만
const holdSame = (x, y) => JSON.stringify(holdPlain(x)) === JSON.stringify(holdPlain(y));
// 종목 하나의 평가액(원). 시세를 아직 모르면 null
function holdRowVal(r){
  const p = r.p ?? HPX[r.code]?.p, cur = r.cur || HPX[r.code]?.cur || (HOLD_KR(r.code) ? 'KRW' : '');
  const fx = cur === 'KRW' ? 1 : r.fx ?? HPX['FX:' + cur]?.p;
  return p == null || fx == null || !cur ? null : Math.round((+r.qty || 0) * p * fx);
}
// 항목 합계: {v, miss}. miss = 시세를 모르는 종목 수
function holdVal(h){
  let v = h?.cash || 0, miss = 0;
  for (const r of h?.rows || []){ const x = holdRowVal(r); if (x == null) miss++; else v += x; }
  return {v, miss};
}
// 어제(전일 종가)보다 바뀐 금액 — 환율은 오늘 값으로
function holdDay(h){
  let d = 0;
  for (const r of h?.rows || []){ const p = r.p ?? HPX[r.code]?.p, prev = r.prev ?? HPX[r.code]?.prev, v = holdRowVal(r);
    if (p == null || prev == null || v == null || !p) continue; d += v - v * prev / p; }
  return Math.round(d);
}
// 시트 값 → 기억(HPX)
function holdHarvest(H){
  for (const h of Object.values(H || {})) for (const r of h.rows || []){
    if (r.p != null) HPX[r.code] = {p: r.p, cur: r.cur || HPX[r.code]?.cur || '', prev: r.prev ?? null, name: r.name || HPX[r.code]?.name || ''};
    if (r.cur && r.cur !== 'KRW' && r.fx != null) HPX['FX:' + r.cur] = {p: r.fx}; }
}

/* ───────── 국내 종목 한글 이름 (12/18) ─────────
   GOOGLEFINANCE는 영어 이름만 줘서, 하루 한 번 만든 '코드 → 한글 이름' 파일을 받아 써요(.github/workflows/krx-names.yml).
   출처: 금융위원회, 공공데이터포털(공공누리 제1유형) — 설정 › 정보에 표시. 공개 자료라 계정별 값이 아니에요(LS krn) */
const KRN_URL = 'https://raw.githubusercontent.com/cham0919/alllever-asset/krx-names/krx-names.json';
let KRN = null, krnP = null;
function krnOk(j){ return j && typeof j.n === 'object' && !Array.isArray(j.n) && Object.keys(j.n).length > 100; }
function krnLoad(){
  if (!KRN){ const c = LS.get('krn', null); if (krnOk(c)) KRN = c; }
  if (KRN && Date.now() - (KRN.t || 0) < 2 * 86400e3) return Promise.resolve(KRN);
  if (krnP) return krnP;
  krnP = (async () => { try {
    const r = await fetch(KRN_URL, {cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined}); if (!r.ok) return KRN;
    const j = await r.json(); if (!krnOk(j)) return KRN;
    const n = {}; for (const [c, v] of Object.entries(j.n)) if (/^[0-9][0-9A-Z]{5}$/.test(c) && Array.isArray(v) && typeof v[0] === 'string' && 'KQE'.includes(v[1])) n[c] = [v[0].slice(0, 40), v[1]];
    KRN = {at: String(j.at || ''), t: Date.now(), n}; try { LS.set('krn', KRN); } catch(e){}
  } catch(e){ console.warn('krx names', e?.message); } finally { krnP = null; } return KRN; })();
  return krnP;
}
const krnOf = c => KRN?.n?.[holdShort(c)] || null;
// 보이는 이름: 사용자가 정한 이름이 있으면 그것, 시트가 준 영어 이름 그대로면 한글 이름으로
const holdName = r => { const k = HOLD_KR(r.code) && krnOf(r.code); return k && (!r.name || /^[\x00-\x7F]*$/.test(r.name)) ? k[0] : r.name || holdShort(r.code); };

/* ───────── 시세 받기 · 잔액 맞추기 ───────── */
const HOLD_GAP = 3 * 60e3;
let holdBusy = false;
const holdToday = () => { const n = new Date(); return {y: n.getFullYear(), m: n.getMonth() + 1}; };
const holdAny = y => (S.yAll?.[y]?.assets || []).some(a => a.hold);
async function holdRefresh(force){
  if (!S.isGoogle || !S.yAll || holdBusy || (typeof TOUR !== 'undefined' && TOUR.on)) return;
  const {y} = holdToday(); if (!holdAny(y)) return;
  if (!force && Date.now() - (+LS.get('hpxAt', 0) || 0) < HOLD_GAP) return holdApplyVal();
  if (!navigator.onLine) return holdApplyVal();
  holdBusy = true;
  try {
    const tok = await gToken(false, 'sync'); if (!tok) return;
    const Y = S.yAll[y], wait = new Set(S.queue.filter(o => o.t === 'hold' && o.y === y).map(o => (o.src === 'p' ? 'p' : 's') + '|' + o.big + '|' + o.mid + '|' + o.small));
    for (const f of S.gfiles.filter(g => g.year === y && !g.gone)){
      let H; try { H = await holdRead(f.id, tok); } catch(e){ console.warn('hold read', e?.message); continue; }
      const src = f.kind === 'p' ? 'p' : 's'; if (H) holdHarvest(H);
      for (const a of Y.assets){ if ((isP(a.small) ? 'p' : 's') !== src) continue;
        const k = a.big + '|' + a.mid + '|' + pOff(a.small); if (wait.has(src + '|' + k)) continue;   // 아직 저장 안 한 내 입력이 있으면 그대로
        if (H?.[k]) a.hold = holdClone(H[k]); else if (a.hold) delete a.hold; }   // 시트가 기준(다른 기기·공유 상대가 바꾼 것도 따라가요)
    }
    hpxSave(); LS.set('hpxAt', Date.now()); saveYears(); scopeRefresh();
    holdApplyVal(); render();
  } catch(e){ console.warn('holdRefresh', e?.message); }
  finally { holdBusy = false; }
}
// 이번 달 잔액 칸을 시세 평가액으로 (시세를 모르는 종목이 있으면 그 항목은 두어요)
function holdApplyVal(){
  const {y, m} = holdToday(), Y = S.yAll?.[y]; if (!Y || !canEdit(y)) return;
  const ops = [];
  for (const a of Y.assets){ if (!a.hold || (typeof isHidA === 'function' && isHidA(y, a))) continue;
    const {v, miss} = holdVal(a.hold); if (miss || !a.hold.rows.length) continue;
    if (v !== a.v[m - 1]) ops.push({t: 'a', y, m, big: a.big, mid: a.mid, small: a.small, idx: occ(Y.assets, a, aKey), v, o: a.v[m - 1], _hv: true, force: true}); }   // force: 공유 상대 기기가 조금 다른 시세로 먼저 썼어도 묻지 않고 지금 평가액으로
  if (ops.length) commit(ops, true, {silent: true});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => holdRefresh(false), 1500); });

/* ───────── 홈 '오늘 순자산' 카드 ───────── */
function homeLive(){
  const {y, m} = holdToday(), Y = S.years?.[y]; if (!Y) return '';
  const hs = Y.assets.filter(a => a.hold && !(typeof isHidA === 'function' && isHidA(y, a)));
  if (!hs.length || hs.every(a => holdVal(a.hold).miss === a.hold.rows.length && a.hold.rows.length)) return '';
  ACARRY = {y, m}; const r = aMonth(m, y); ACARRY = null; if (!r.has) return '';
  const day = hs.reduce((t, a) => t + holdDay(a.hold), 0), at = +LS.get('hpxAt', 0);
  const t = at ? new Date(at) : null, tl = t ? `${t.getMonth() + 1 === m && t.getDate() === new Date().getDate() ? '' : `${t.getMonth() + 1}/${t.getDate()} `}${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : '';
  return `<section class="card hero hlive" data-act="homeAsset" role="button" tabindex="0">
    <div class="hl-top"><span class="label">오늘 순자산</span>${tl ? `<span class="num hlt">${tl}</span>` : '<span class="go">›</span>'}</div>
    <div class="big num">${money(r.net)}</div>
    <div class="sub">어제보다 <span class="num ${dir(day)}">${signed(day)}</span></div></section>`;
}

/* ───────── 잔액 입력의 투자 항목 아래 창: [금액 | 주식 수] ─────────
   o = {a, y, amt, prin, prinOk, hold(지금 값), onOk({amt, prin, hold})}  hold: undefined = 그대로, null = 금액으로 바꿈 */
const holdQty = s => { s = String(s ?? '').replace(/[,\s주]/g, ''); if (!s) return 0; return /^\d{1,9}(\.\d{1,6})?$/.test(s) ? +s : NaN; };
const holdQtyTxt = q => q == null ? '' : (+q).toLocaleString('ko-KR', {maximumFractionDigits: 6});
// 사용자가 적은 코드 → 시트에서 찾아볼 후보 (국내 6자리는 코스피·코스닥 둘 다)
function holdCodes(s){
  s = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^(KRX|KOSDAQ):[0-9][0-9A-Z]{5}$/.test(s)) return [s];
  if (/^[0-9][0-9A-Z]{5}$/.test(s)){ const k = KRN?.n?.[s]; return k ? [(k[1] === 'Q' ? 'KOSDAQ:' : 'KRX:') + s] : ['KRX:' + s, 'KOSDAQ:' + s]; }   // 한글 이름 목록에 있으면 시장을 알아요
  if (/^([A-Z]{2,10}:)?[A-Z][A-Z0-9.\-]{0,9}$/.test(s)) return [s];
  return null;
}
function holdSheet(o){
  const {a} = o, had = !!o.hold;
  let mode = had ? 's' : 'm', amt = o.amt, prin = o.prin, D = holdClone(o.hold) || {rows: [], cash: null};
  const P = pickSheet({title: pOff(a.small), cls: 'hsh', html: ''});
  if (S.isGoogle) krnLoad().then(k => { if (k && !P.closed && mode === 's' && D.rows.some(r => HOLD_KR(r.code))) draw(); });   // 한글 이름 파일(처음이면 받는 동안 영어로)
  const keep = () => {   // 화면 입력 → 상태 (금액 모드 잔액·원금)
    const B = P.body, v = parseWon(B.querySelector('#hvAmt')?.value), pr = B.querySelector('#hvPrin');
    if (mode === 'm' && !Number.isNaN(v) && B.querySelector('#hvAmt')) amt = v;
    if (pr){ const x = parseWon(pr.value); if (!Number.isNaN(x)) prin = x; }
  };
  // 12/18 종목 줄(A안): 왼쪽 이름 + 수량·현재가, 오른쪽 평가액 — 누르면 수량·이름 고치기
  const rowH = (r, i) => { const v = holdRowVal(r);
    return `<button type="button" class="fr hr" data-i="${i}"><span class="hl"><b>${esc(HOLD_KR(r.code) ? holdName(r) : r.code)}</b><small class="num">${holdQtyTxt(r.qty)}주${holdPxTxt(r) ? ' · ' + holdPxTxt(r) : ''}</small></span>
      <span class="hv num">${v == null ? '-' : fmtWon(v) + '<small>원</small>'}</span></button>`; };
  const draw = () => {
    const seg = S.isGoogle ? segH('hvSeg', [['m', '금액'], ['s', '주식 수']], mode) : '';
    const prinH = o.prinOk ? `<div class="frm">${frowAmt('hvPrin', '원금', fmtWon(prin))}</div>` : '';
    const body = mode === 'm'
      ? `<div class="frm">${frowAmt('hvAmt', '잔액', fmtWon(amt))}</div>`
      : `<div class="htot"><span>평가액</span><b class="num" id="hvTot"></b></div><div class="frm hlist"><button type="button" class="fr fadd" id="hvAdd">+ 종목</button>
        ${D.rows.map(rowH).join('')}
        <button type="button" class="fr hr hcash" id="hvCash"><span class="hl"><b>예수금</b></span><span class="hv num">${fmtWon(D.cash || 0)}<small>원</small></span></button></div>`;
    P.set(`${seg}${body}${prinH}<button type="button" class="btn" id="hvOk">확인</button>`);
    const B = P.body;
    B.querySelectorAll('#hvSeg button').forEach(b => b.onclick = () => { keep(); if (mode === b.dataset.v) return;
      if (mode === 's' && D.rows.length) amt = holdVal(D).v;   // 주식 수 → 금액: 지금 평가액에서 시작
      mode = b.dataset.v; draw(); });
    B.querySelectorAll('input[inputmode="numeric"]').forEach(i => bindWon(i, () => {}));
    if (mode === 's'){
      B.querySelector('#hvAdd').onclick = () => { keep(); holdFind(o, D).then(r => { if (r){ D.rows.push(r); draw(); } }); };
      B.querySelectorAll('.hr[data-i]').forEach(b => b.onclick = () => { keep(); holdEditRow(D, +b.dataset.i).then(ch => { if (ch) draw(); }); });
      B.querySelector('#hvCash').onclick = () => { keep(); holdEditCash(D).then(ch => { if (ch) draw(); }); };
      B.querySelector('#hvTot').innerHTML = `${fmtWon(holdVal(D).v)}<small>원</small>`;
    }
    B.querySelector('#hvOk').onclick = () => {
      if ([...B.querySelectorAll('input[inputmode="numeric"]')].some(i => Number.isNaN(parseWon(i.value)))) return toast('숫자가 아닌 칸이 있어요');
      keep();
      if (mode === 'm'){ P.close(); return o.onOk({amt, prin, hold: had ? null : undefined}); }
      if (!D.rows.length) return toast('종목을 추가해 주세요');
      P.close(); o.onOk({amt: holdVal(D).v, prin, hold: holdClone(D)});
    };
  };
  draw();
}
// 현재가 글: 원화는 '176,300원', 달러는 '$667.39', 그 밖은 '12.3 HKD'
function holdPxTxt(r){
  const p = r.p ?? HPX[r.code]?.p, cur = r.cur || HPX[r.code]?.cur || (HOLD_KR(r.code) ? 'KRW' : '');
  if (p == null) return '';
  return cur === 'KRW' ? fmtWon(p) + '원' : cur === 'USD' ? '$' + (+p).toLocaleString('en-US', {maximumFractionDigits: 2}) : `${(+p).toLocaleString('en-US', {maximumFractionDigits: 2})} ${cur}`;
}
// 시트에서 종목 하나 찾기: 후보 코드들 → {code, name, p, cur} | null (원달러도 함께 기억)
async function holdLookup(o, codes){
  const {a, y} = o, f = gfileOf(y, isP(a.small) ? 'p' : 's');
  if (!f || !canEdit(y)){ toast(editNote(y)); return null; }
  if (!navigator.onLine){ toast('인터넷에 연결된 뒤 찾을 수 있어요'); return null; }
  let hit = null;
  try {
    const tok = await gToken(true, 'sync'); if (!tok){ toast('로그인이 필요해요'); return null; }
    const R = await holdProbe(f.id, [...codes, 'CURRENCY:USDKRW'], tok);
    if (R?.at(-1)?.p) HPX['FX:USD'] = {p: R.at(-1).p};
    hit = R?.slice(0, codes.length).find(Boolean) || null;
    if (hit && /^[A-Z]{3}$/.test(hit.cur || '') && hit.cur !== 'KRW' && hit.cur !== 'USD' && !HPX['FX:' + hit.cur]){ const R2 = await holdProbe(f.id, ['CURRENCY:' + hit.cur + 'KRW'], tok); if (R2?.[0]?.p) HPX['FX:' + hit.cur] = {p: R2[0].p}; }
  } catch(e){ toast(uerr(e)); return null; }
  if (!hit || !hit.cur){ toast('종목을 찾지 못했어요'); return null; }
  HPX[hit.code] = {p: hit.p, cur: hit.cur, prev: HPX[hit.code]?.prev ?? null, name: hit.name}; hpxSave();
  return hit;
}
// 국내 이름·코드 검색 (한글 이름 목록) — 검색어로 시작하는 이름 → 주식 먼저 → 짧은 이름
const holdNorm = s => String(s || '').toUpperCase().replace(/\s+/g, '');
function holdSearch(q){
  const n = holdNorm(q); if (!n || !KRN?.n) return [];
  const out = [];
  for (const [c, v] of Object.entries(KRN.n)){ const nm = holdNorm(v[0]), i = nm.indexOf(n);
    if (i < 0 && !c.startsWith(n)) continue;
    out.push({code6: c, name: v[0], mk: v[1], s: (c === n || nm === n ? 0 : i === 0 || c.startsWith(n) ? 1 : 2) * 10 + (v[1] === 'E' ? 1 : 0)}); }
  return out.sort((x, z) => x.s - z.s || x.name.length - z.name.length || x.name.localeCompare(z.name, 'ko')).slice(0, 30);
}
const HOLD_MK = {K: '코스피', Q: '코스닥', E: 'ETF'};
// '+ 종목' (12/18): 아래 창에서 이름·코드로 찾고 → 고르면 수량만
function holdFind(o, D){
  return new Promise(done => {
    let fin = false; const end = v => { if (fin) return; fin = true; done(v); };
    const P = pickSheet({title: '종목 추가', cls: 'hsch', html: `<label class="schb"><input id="hsQ" autocomplete="off" autocapitalize="characters" enterkeyhint="search" placeholder="종목명 또는 코드" aria-label="종목명 또는 코드"></label><div class="frm" id="hsL"></div>`});
    P.onClose = () => end(null);
    const inp = P.body.querySelector('#hsQ'), L = P.body.querySelector('#hsL');
    const mark = (nm, q) => { const i = holdNorm(nm).indexOf(holdNorm(q)); if (i < 0 || nm.replace(/\s/g, '').length !== nm.length) return esc(nm); return esc(nm.slice(0, i)) + '<mark>' + esc(nm.slice(i, i + holdNorm(q).length)) + '</mark>' + esc(nm.slice(i + holdNorm(q).length)); };
    const list = () => {
      const q = inp.value.trim(); if (!q){ L.innerHTML = ''; L.hidden = true; return; }
      const hits = holdSearch(q), codes = holdCodes(q), kr = /[가-힣]/.test(q);
      let h = hits.map(x => `<button type="button" class="fr sr" data-c="${esc((x.mk === 'Q' ? 'KOSDAQ:' : 'KRX:') + x.code6)}" data-n="${esc(x.name)}"><span class="l"><b>${mark(x.name, q)}</b><small class="num">${esc(x.code6)}</small></span><em>${HOLD_MK[x.mk]}</em></button>`).join('');
      if (!hits.length && codes && !kr) h = `<button type="button" class="fr sr" data-q="${esc(q.toUpperCase())}"><span class="l"><b>${esc(holdShort(codes[0]))}</b><small>${/^[0-9]/.test(holdShort(codes[0])) ? '국내 코드' : '해외 티커'}</small></span><em>찾기</em></button>`;
      L.innerHTML = h || '<div class="fr sr0"><span class="l"><small>찾는 종목이 없어요</small></span></div>'; L.hidden = false;
      L.querySelectorAll('.sr[data-c], .sr[data-q]').forEach(b => b.onclick = () => pick(b));
    };
    const pick = async b => {
      if (b.dataset.busy) return;
      const codes = b.dataset.c ? [b.dataset.c] : holdCodes(b.dataset.q); if (!codes) return;
      if (D.rows.some(r => codes.includes(r.code))) return toast('이미 있는 종목이에요');
      b.dataset.busy = 1; const em = b.querySelector('em'), em0 = em.textContent; em.textContent = '찾는 중…';
      const hit = await holdLookup(o, codes); delete b.dataset.busy; em.textContent = em0;
      if (!hit) return;
      if (b.dataset.q){   // 해외 티커: 시트가 준 이름을 보여 주고 한 번 더 눌러 고르기
        if (!b.dataset.ok){ b.dataset.ok = 1; b.dataset.c = hit.code; b.querySelector('small').textContent = hit.name || hit.code; em.textContent = '선택'; return; } }
      const kr = HOLD_KR(hit.code), nm = kr ? (b.dataset.n || krnOf(hit.code)?.[0] || hit.name) : '';
      const q = await popForm({title: kr ? nm : hit.code, ok: '추가', body: pfLab('수량') + holdQtyIn(''),
        onOk: el => { const v = holdQty(el.querySelector('#hcQty').value); if (Number.isNaN(v)) return toast('수량을 확인해 주세요'); return v; }});
      if (q == null || typeof q !== 'number') return;
      P.onClose = null; P.close(); end({code: hit.code, name: nm || hit.name || '', qty: q, p: hit.p, cur: hit.cur, fx: null, prev: HPX[hit.code]?.prev ?? null});
    };
    inp.addEventListener('input', list);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const f = L.querySelector('.sr[data-c], .sr[data-q]'); if (f) pick(f); } });
    krnLoad().then(() => { if (!fin) list(); });
    setTimeout(() => inp.focus({preventScroll: true}), 250);
    list();
  });
}
const holdQtyIn = v => `<div class="pf-qty"><input class="pf-in num" id="hcQty" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(v)}"><span>주</span></div>`;
// 종목 줄을 누르면: 수량(+ 국내는 이름) 고치기 · 삭제
async function holdEditRow(D, i){
  const r = D.rows[i]; if (!r) return false;
  const kr = HOLD_KR(r.code), lab = kr ? holdName(r) : r.code;
  const v = await popForm({title: lab, ok: '저장', extra: '삭제', body: pfLab('수량') + holdQtyIn(holdQtyTxt(r.qty)) + (kr ? pfLab('이름') + pfName('hcName', holdName(r), '예: 삼성전자') : ''),
    onOk: el => { const q = holdQty(el.querySelector('#hcQty').value); if (Number.isNaN(q)) return toast('수량을 확인해 주세요');
      return {q, n: kr ? String(el.querySelector('#hcName').value || '').trim().slice(0, 30) : null}; }});
  if (v === 'extra'){ if (await askDel(`${lab}${josa(lab, '을', '를')} 삭제할까요?`)){ D.rows.splice(i, 1); return true; } return false; }
  if (!v || typeof v !== 'object') return false;
  let ch = false; if (v.q !== r.qty){ r.qty = v.q; ch = true; }
  if (v.n && v.n !== holdName(r)){ r.name = v.n; ch = true; }
  return ch;
}
async function holdEditCash(D){
  const v = await popForm({title: '예수금', ok: '저장', body: `<div class="pf-qty"><input class="pf-in num" id="hcCash" inputmode="numeric" autocomplete="off" placeholder="0" value="${fmtWon(D.cash)}"><span>원</span></div>`,
    onOpen: el => bindWon(el.querySelector('#hcCash'), () => {}),
    onOk: el => { const c = parseWon(el.querySelector('#hcCash').value); if (Number.isNaN(c)) return toast('숫자를 확인해 주세요'); return {c: c ?? 0}; }});
  if (!v || typeof v !== 'object' || v.c === (D.cash || 0)) return false;
  D.cash = v.c; return true;
}
