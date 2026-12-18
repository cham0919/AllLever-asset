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
  const {a, y} = o, had = !!o.hold;
  let mode = had ? 's' : 'm', amt = o.amt, prin = o.prin, D = holdClone(o.hold) || {rows: [], cash: null};
  const P = pickSheet({title: pOff(a.small), cls: 'hsh', html: ''});
  if (S.isGoogle) krnLoad().then(k => { if (k && !P.closed && mode === 's' && D.rows.some(r => HOLD_KR(r.code))){ keep(); draw(); } });   // 한글 이름 파일(처음이면 받는 동안 영어로)
  const nameH = r => HOLD_KR(r.code) ? `<b>${esc(holdName(r))}</b><small class="num">${esc(holdShort(r.code))}</small>` : `<b>${esc(r.code)}</b>`;
  const keep = () => {   // 화면 입력 → 상태
    const B = P.body;
    if (mode === 'm'){ const v = parseWon(B.querySelector('#hvAmt')?.value); if (!Number.isNaN(v)) amt = v; }
    else { B.querySelectorAll('.hr[data-i]').forEach(e => { const q = holdQty(e.querySelector('input').value); if (!Number.isNaN(q)) D.rows[+e.dataset.i].qty = q; });
      const c = parseWon(B.querySelector('#hvCash')?.value); if (!Number.isNaN(c)) D.cash = c; }
    const p = B.querySelector('#hvPrin'); if (p){ const v = parseWon(p.value); if (!Number.isNaN(v)) prin = v; }
  };
  const tot = () => { const {v, miss} = holdVal(D); return {v, miss}; };
  const draw = () => {
    const seg = S.isGoogle ? segH('hvSeg', [['m', '금액'], ['s', '주식 수']], mode) : '';
    const prinH = o.prinOk ? `<div class="frm">${frowAmt('hvPrin', '원금', fmtWon(prin))}</div>` : '';
    const body = mode === 'm'
      ? `<div class="frm">${frowAmt('hvAmt', '잔액', fmtWon(amt))}</div>`
      : `<div class="htot num" id="hvTot"></div><div class="frm hlist"><button type="button" class="fr fadd" id="hvAdd">+ 종목</button>
        ${D.rows.map((r, i) => { const v = holdRowVal(r); return `<div class="fr hr" data-i="${i}"><button type="button" class="hn">${nameH(r)}</button><span class="hv num">${v == null ? '-' : money(v)}</span>
          <label class="hq"><input inputmode="decimal" autocomplete="off" placeholder="0" value="${holdQtyTxt(r.qty)}" aria-label="${esc(r.name || r.code)} 수량"><small>주</small></label></div>`; }).join('')}
        <label class="fr famt"><span class="fl">예수금</span><input id="hvCash" inputmode="numeric" autocomplete="off" placeholder="0" value="${fmtWon(D.cash)}"><b>원</b></label></div>`;
    P.set(`${seg}${body}${prinH}<button type="button" class="btn" id="hvOk">확인</button>`);
    const B = P.body;
    B.querySelectorAll('#hvSeg button').forEach(b => b.onclick = () => { keep(); if (mode === b.dataset.v) return;
      if (mode === 's' && D.rows.length) amt = holdVal(D).v;   // 주식 수 → 금액: 지금 평가액에서 시작
      mode = b.dataset.v; draw(); });
    B.querySelectorAll('input[inputmode="numeric"]').forEach(i => bindWon(i, () => upd()));
    B.querySelectorAll('.hr input').forEach(i => i.oninput = () => upd());
    if (mode === 's'){
      B.querySelector('#hvAdd').onclick = () => { keep(); holdAdd(o, D).then(r => { if (r){ D.rows.push(r); draw(); } }); };
      B.querySelectorAll('.hr .hn').forEach(b => b.onclick = () => { keep(); holdEditRow(D, +b.closest('.hr').dataset.i).then(ch => { if (ch) draw(); }); });
    }
    B.querySelector('#hvOk').onclick = () => {
      if ([...B.querySelectorAll('input[inputmode="numeric"]')].some(i => Number.isNaN(parseWon(i.value)))) return toast('숫자가 아닌 칸이 있어요');
      if ([...B.querySelectorAll('.hr input')].some(i => Number.isNaN(holdQty(i.value)))) return toast('수량을 확인해 주세요');
      keep();
      if (mode === 'm'){ P.close(); return o.onOk({amt, prin, hold: had ? null : undefined}); }
      if (!D.rows.length) return toast('종목을 추가해 주세요');
      const {v} = tot(); P.close(); o.onOk({amt: v, prin, hold: holdClone(D)});
    };
    upd();
  };
  const upd = () => { if (mode !== 's') return; const B = P.body, t0 = {rows: D.rows.map((r, i) => { const e = B.querySelector(`.hr[data-i="${i}"] input`), q = e ? holdQty(e.value) : r.qty; return {...r, qty: Number.isNaN(q) ? 0 : q}; }),
      cash: (() => { const c = parseWon(B.querySelector('#hvCash')?.value); return Number.isNaN(c) ? 0 : c; })()};
    t0.rows.forEach((r, i) => { const e = B.querySelector(`.hr[data-i="${i}"] .hv`), v = holdRowVal(r); if (e) e.textContent = v == null ? '-' : money(v); });
    const el = B.querySelector('#hvTot'); if (el) el.textContent = fmtWon(holdVal(t0).v); };
  draw();
}
// '+ 종목': 코드 → 시트에서 찾기 → 이름·수량
async function holdAdd(o, D){
  const {a, y} = o, f = gfileOf(y, isP(a.small) ? 'p' : 's');
  if (!f || !canEdit(y)) return toast(editNote(y)), null;
  let hit = null;
  const ok = await popForm({title: '종목 추가', ok: '찾기', body: pfLab('종목 코드') + pfName('hcCode', '', '예: 005930, QQQ'), onOk: async el => {
    await Promise.race([krnLoad(), new Promise(r => setTimeout(r, 1500))]);   // 한글 이름·시장(최대 1.5초만 기다려요)
    const codes = holdCodes(el.querySelector('#hcCode').value); if (!codes) return toast('종목 코드를 확인해 주세요');
    if (D.rows.some(r => codes.includes(r.code))) return toast('이미 있는 종목이에요');
    if (!navigator.onLine) return toast('인터넷에 연결된 뒤 찾을 수 있어요');
    const btn = el.querySelector('.dlg-o'); btn.textContent = '찾는 중…';
    try {
      const tok = await gToken(true, 'sync'); if (!tok) return toast('로그인이 필요해요');
      const R = await holdProbe(f.id, [...codes, 'CURRENCY:USDKRW'], tok);
      if (R?.at(-1)?.p) HPX['FX:USD'] = {p: R.at(-1).p};
      hit = R?.slice(0, codes.length).find(Boolean) || null;
      if (hit && /^[A-Z]{3}$/.test(hit.cur || '') && hit.cur !== 'KRW' && hit.cur !== 'USD' && !HPX['FX:' + hit.cur]){ const R2 = await holdProbe(f.id, ['CURRENCY:' + hit.cur + 'KRW'], tok); if (R2?.[0]?.p) HPX['FX:' + hit.cur] = {p: R2[0].p}; }
    } catch(e){ return toast(uerr(e)); } finally { btn.textContent = '찾기'; }
    if (!hit || !hit.cur) return toast('종목을 찾지 못했어요');
    HPX[hit.code] = {p: hit.p, cur: hit.cur, prev: HPX[hit.code]?.prev ?? null, name: hit.name}; hpxSave();
    return true; }});
  if (!ok || !hit) return null;
  const kr = HOLD_KR(hit.code);
  const r = await popForm({title: kr ? holdShort(hit.code) : hit.code, ok: '추가',
    body: (kr ? pfLab('이름') + pfName('hcName', krnOf(hit.code)?.[0] || hit.name, '예: 삼성전자') : `<div class="pf-fix">${esc(hit.name || hit.code)}</div>`) + pfLab('수량') + `<input class="pf-in num" id="hcQty" inputmode="decimal" autocomplete="off" placeholder="0">`,
    onOk: el => { const q = holdQty(el.querySelector('#hcQty').value); if (Number.isNaN(q)) return toast('수량을 확인해 주세요');
      const nm0 = kr ? String(el.querySelector('#hcName').value || '').trim().slice(0, 30) : ''; return {code: hit.code, name: nm0 || hit.name || '', qty: q}; }});
  return r && typeof r === 'object' ? {...r, p: hit.p, cur: hit.cur, fx: null, prev: HPX[hit.code]?.prev ?? null} : null;
}
// 종목 이름 고치기 · 삭제 (국내는 이름을 고칠 수 있어요 — 시트가 영어 이름만 줘요)
async function holdEditRow(D, i){
  const r = D.rows[i]; if (!r) return false;
  const lab = HOLD_KR(r.code) ? holdName(r) : r.code;
  if (!HOLD_KR(r.code)){ if (await askDel(`${lab}${josa(lab, '을', '를')} 삭제할까요?`)){ D.rows.splice(i, 1); return true; } return false; }
  const v = await popForm({title: holdShort(r.code), ok: '저장', extra: '삭제', body: pfLab('이름') + pfName('hcName', holdName(r), '예: 삼성전자'),
    onOk: el => String(el.querySelector('#hcName').value || '').trim().slice(0, 30) || r.name});
  if (v === 'extra'){ if (await askDel(`${lab}${josa(lab, '을', '를')} 삭제할까요?`)){ D.rows.splice(i, 1); return true; } return false; }
  if (typeof v === 'string' && v !== r.name){ r.name = v; return true; }
  return false;
}
