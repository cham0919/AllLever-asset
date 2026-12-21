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
// 12/21 코인: 구글 시세 함수의 CURRENCY:○○KRW (원화 값). 12/19 테스트 시트에서 값이 나온 6개만 후보로 둬요(도지코인은 안 나옴).
//  구글 공식 도움말에 코인 지원 문구는 없어서, 값이 안 오면 마지막 값을 회색으로 '시세 없음'과 함께 보여 줘요. 전일 종가가 없어 '어제보다'에서는 빠져요
const HOLD_COINS = [['BTC', '비트코인'], ['ETH', '이더리움'], ['XRP', '리플'], ['SOL', '솔라나'], ['ADA', '에이다'], ['USDT', '테더']];
const HOLD_COIN = c => { const m = /^CURRENCY:([A-Z]{2,6})KRW$/.exec(c || ''); return m ? HOLD_COINS.find(x => x[0] === m[1]) || null : null; };
const holdKrw = c => HOLD_KR(c) || !!HOLD_COIN(c);   // 원화로 값이 나오는 종목
const holdUnit = r => HOLD_COIN(r.code) ? '개' : '주';
const holdShort = c => HOLD_COIN(c) ? HOLD_COIN(c)[0] : String(c).replace(/^(KRX|KOSDAQ):/, '');
function holdClone(h){
  if (!h) return null;
  return {rows: (h.rows || []).map(r => r.code === HOLD_MAN ? {code: r.code, name: r.name || '', amt: +r.amt || 0} : ({code: r.code, name: r.name || '', qty: +r.qty || 0, p: r.p ?? HPX[r.code]?.p ?? null, cur: r.cur || HPX[r.code]?.cur || null, fx: r.fx ?? null, prev: r.prev ?? HPX[r.code]?.prev ?? null, np: !!r.np})),
    cash: h.cash ?? null};
}
const holdPlain = h => h ? {rows: h.rows.map(r => r.code === HOLD_MAN ? {code: r.code, name: r.name || '', amt: +r.amt || 0} : ({code: r.code, name: r.name || '', qty: +r.qty || 0})), cash: h.cash ?? null} : null;   // 시트에 쓰는 값만
const holdSame = (x, y) => JSON.stringify(holdPlain(x)) === JSON.stringify(holdPlain(y));
// 종목 하나의 평가액(원). 시세를 아직 모르면 null
function holdRowVal(r){
  if (r.code === HOLD_MAN) return Math.round(+r.amt || 0);   // 직접 입력 종목: 적은 금액 그대로
  const p = r.p ?? HPX[r.code]?.p, cur = r.cur || HPX[r.code]?.cur || (holdKrw(r.code) ? 'KRW' : '');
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
  for (const r of h?.rows || []){ if (r.code === HOLD_MAN) continue; const p = r.p ?? HPX[r.code]?.p, prev = r.prev ?? HPX[r.code]?.prev, v = holdRowVal(r);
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
const holdLab = r => r.code === HOLD_MAN ? r.name : HOLD_KR(r.code) || HOLD_COIN(r.code) ? holdName(r) : r.code;   // 줄·창 제목에 보이는 이름
const holdName = r => { if (HOLD_COIN(r.code)) return r.name || HOLD_COIN(r.code)[1]; const k = HOLD_KR(r.code) && krnOf(r.code); return k && (!r.name || /^[\x00-\x7F]*$/.test(r.name)) ? k[0] : r.name || holdShort(r.code); };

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

/* ───────── 잔액 입력의 투자 항목 아래 창: [금액 | 종목] (12/21 '주식 수' → '종목') ─────────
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
  // 12/21: 시트에서 시세가 안 왔으면(np) 마지막 값을 회색으로 + '시세 없음'
  const rowH = (r, i) => { const v = holdRowVal(r), np = r.code !== HOLD_MAN && r.np;
    const sub = r.code === HOLD_MAN ? '직접 입력' : `${holdQtyTxt(r.qty)}${holdUnit(r)}${np ? ' · 시세 없음' : holdPxTxt(r) ? ' · ' + holdPxTxt(r) : ''}`;
    return `<div class="swrap hsw">${SDEL}<button type="button" class="fr hr${np ? ' hnp' : ''}" data-i="${i}"><span class="hl"><b>${esc(holdLab(r))}</b><small class="num">${sub}</small></span>
      <span class="hv num">${v == null ? '-' : fmtWon(v) + '<small>원</small>'}</span></button></div>`; };
  const draw = () => {
    const seg = S.isGoogle ? segH('hvSeg', [['m', '금액'], ['s', '종목']], mode) : '';
    const prinH = o.prinOk ? `<div class="frm">${frowAmt('hvPrin', '원금', fmtWon(prin))}</div>` : '';
    const body = mode === 'm'
      ? `<div class="frm">${frowAmt('hvAmt', '잔액', fmtWon(amt))}</div>`
      : `<div class="htot"><span>평가액</span><b class="num" id="hvTot"></b></div><div class="frm hlist"><button type="button" class="fr fadd" id="hvAdd">+ 종목</button>
        ${D.rows.map(rowH).join('')}
        <button type="button" class="fr hr hcash" id="hvCash"><span class="hl"><b>예수금</b></span><span class="hv num">${fmtWon(D.cash || 0)}<small>원</small></span></button></div>`;
    const st0 = P.body.scrollTop;   // 12/19: 다시 그려도 보던 자리 그대로(툭 튀지 않게)
    P.set(`${seg}${body}${prinH}<button type="button" class="btn" id="hvOk">확인</button>`);
    P.body.scrollTop = st0;
    const B = P.body;
    B.querySelectorAll('#hvSeg button').forEach(b => b.onclick = () => { keep(); if (mode === b.dataset.v) return;
      if (mode === 's' && D.rows.length) amt = holdVal(D).v;   // 주식 수 → 금액: 지금 평가액에서 시작
      mode = b.dataset.v; draw(); });
    B.querySelectorAll('input[inputmode="numeric"]').forEach(i => bindWon(i, () => {}));
    if (mode === 's'){
      B.querySelector('#hvAdd').onclick = () => { keep(); holdFind(o, D).then(r => { if (r){ D.rows.push(r); draw(); } }); };
      B.querySelectorAll('.hr[data-i]').forEach(b => { const i = +b.dataset.i, r = D.rows[i], ed = () => { keep(); holdEditRow(D, i).then(ch => { if (ch) draw(); }); };
        b.onclick = ed;
        // 12/18: 아이폰은 왼쪽으로 밀어 '삭제', 갤럭시는 꾹 눌러 메뉴(수정·삭제) — 다른 목록과 같은 방식(rowDel). 확인을 누르기 전까진 저장 안 됨
        rowDel(b.parentElement, {title: holdLab(r), hold: b, onEdit: ed, onDel: () => { keep(); D.rows.splice(i, 1); draw(); }}); });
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
  const p = r.p ?? HPX[r.code]?.p, cur = r.cur || HPX[r.code]?.cur || (holdKrw(r.code) ? 'KRW' : '');
  if (p == null) return '';
  return cur === 'KRW' ? fmtWon(p) + '원' : cur === 'USD' ? '$' + (+p).toLocaleString('en-US', {maximumFractionDigits: 2}) : `${(+p).toLocaleString('en-US', {maximumFractionDigits: 2})} ${cur}`;
}
// 시트에서 종목 하나 찾기: 후보 코드들 → {code, name, p, cur} | null (원달러도 함께 기억)
// 12/18: 빠르게 — 찾기 창을 열 때 토큰·탭을 미리 준비(holdWarm), 원달러는 기억이 없을 때만 함께, 국내 종목은 고르자마자 수량 창을 띄우고 그동안 찾아요
const holdFile = o => gfileOf(o.y, isP(o.a.small) ? 'p' : 's');
function holdWarm(o){
  const f = holdFile(o); if (!f || !canEdit(o.y) || !navigator.onLine) return;
  (async () => { try { const tok = await gToken(false, 'sync'); if (tok) await holdTab(f.id, tok, true); } catch(e){} })();
}
async function holdLookup(o, codes, quiet){
  const say = m => { if (!quiet) toast(m); return null; };
  const {y} = o, f = holdFile(o);
  if (!f || !canEdit(y)) return say(editNote(y));
  if (!navigator.onLine) return say('인터넷에 연결된 뒤 찾을 수 있어요');
  let hit = null;
  try {
    const tok = await gToken(!quiet, 'sync'); if (!tok) return say('로그인이 필요해요');
    const fx = !HPX['FX:USD'] || !holdKrw(codes[0]), Q = fx ? [...codes, 'CURRENCY:USDKRW'] : codes;   // 국내 종목은 원달러 기억이 있으면 빼요
    const R = await holdProbe(f.id, Q, tok);
    if (fx && R?.at(-1)?.p) HPX['FX:USD'] = {p: R.at(-1).p};
    hit = R?.slice(0, codes.length).find(Boolean) || null;
    if (hit && /^[A-Z]{3}$/.test(hit.cur || '') && hit.cur !== 'KRW' && hit.cur !== 'USD' && !HPX['FX:' + hit.cur]){ const R2 = await holdProbe(f.id, ['CURRENCY:' + hit.cur + 'KRW'], tok); if (R2?.[0]?.p) HPX['FX:' + hit.cur] = {p: R2[0].p}; }
  } catch(e){ return say(uerr(e)); }
  if (hit && !hit.cur && HOLD_COIN(hit.code)) hit.cur = 'KRW';   // 코인은 통화 값이 안 나와요(CURRENCY:○○KRW라 원화)
  if (!hit || !hit.cur) return say('종목을 찾지 못했어요');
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
      // 12/19: 목록에 없으면 친 이름 그대로 '직접 등록' (시세 없이 금액을 직접 적어요)
      const manH = `<button type="button" class="fr sr srm" data-m="${esc(q.slice(0, 30))}"><span class="l"><b>${esc(q.slice(0, 30))}</b></span><em>직접 등록</em></button>`;
      // 12/21 코인: 이름·영문 약자로 찾아요(예: 비트, BTC, 이더) — 직접 등록 바로 아래
      const nq = holdNorm(q), coins = HOLD_COINS.filter(([t, n]) => n.includes(nq) || t.startsWith(nq));
      h = coins.map(([t, n]) => `<button type="button" class="fr sr" data-c="CURRENCY:${t}KRW" data-n="${esc(n)}"><span class="l"><b>${mark(n, q)}</b><small class="num">${t}</small></span><em>코인</em></button>`).join('') + h;
      h = manH + h;   // 12/19: 찾은 종목이 있어도 늘 '직접 등록'을 맨 위에(바로 보이게)
      L.innerHTML = h; L.hidden = false;
      L.querySelectorAll('.sr[data-m]').forEach(b => b.onclick = () => addMan(b.dataset.m));
      L.querySelectorAll('.sr[data-c], .sr[data-q]').forEach(b => b.onclick = () => pick(b));
      autoFind(L.querySelector('.sr[data-q]'));
    };
    // 목록에 없는 코드·해외 티커: 입력을 멈추면(0.35초) 바로 찾아 두어요 → 누르면 수량 창
    let auto = null, autoT = null;
    const autoFind = b => { clearTimeout(autoT); if (!b?.dataset.q) return;
      autoT = setTimeout(() => { const q = b.dataset.q, codes = holdCodes(q); if (!codes) return;
        const em = b.querySelector('em'); em.textContent = '찾는 중…';
        const P0 = auto = {q, p: holdLookup(o, codes, true)};
        P0.p.then(hit => { if (auto !== P0 || !b.isConnected) return; P0.hit = hit;
          b.querySelector('small').textContent = hit ? (hit.name || hit.code) : '찾는 종목이 없어요'; em.textContent = hit ? '선택' : '없음'; if (hit) b.dataset.c = hit.code;
          if (!hit && !L.querySelector('.sr[data-m]')){ const q0 = inp.value.trim().slice(0, 30);
            L.insertAdjacentHTML('beforeend', `<button type="button" class="fr sr srm" data-m="${esc(q0)}"><span class="l"><b>${esc(q0)}</b></span><em>직접 등록</em></button>`);
            L.querySelector('.sr[data-m]').onclick = () => addMan(q0); } }); }, 350); };
    const pick = async b => {
      if (b.dataset.busy) return;
      const codes = b.dataset.c ? [b.dataset.c] : holdCodes(b.dataset.q); if (!codes) return;
      if (D.rows.some(r => codes.includes(r.code))) return toast('이미 있는 종목이에요');
      const kr0 = !b.dataset.q && holdKrw(codes[0]), nm0 = b.dataset.n || '', unit = HOLD_COIN(codes[0]) ? '개' : '주';
      // 찾기 시작(국내 목록 종목은 수량 창과 동시에, 입력한 코드는 미리 찾아 둔 것 재사용)
      let lk = b.dataset.q && auto?.q === b.dataset.q ? auto.p : null;
      if (!lk){ if (b.dataset.q){ b.dataset.busy = 1; const em = b.querySelector('em'), em0 = em.textContent; em.textContent = '찾는 중…'; lk = holdLookup(o, codes); const h = await lk; delete b.dataset.busy; em.textContent = h ? '선택' : em0; if (!h) return; }
        else lk = holdLookup(o, codes, true); }
      else { const h = await lk; if (!h) return toast('종목을 찾지 못했어요'); }
      let hit = null;
      const title = kr0 ? nm0 : holdShort(codes[0]);
      const q = await popForm({title, ok: '추가', body: pfLab('수량') + holdQtyIn('', unit), onOpen: holdLow,
        onOk: async el => { const v = holdQty(el.querySelector('#hcQty').value); if (Number.isNaN(v)) return toast('수량을 확인해 주세요');
          const btn = el.querySelector('.dlg-o'); if (!(hit = await lk)){ btn.textContent = '추가'; return toast('종목을 찾지 못했어요'); } return v; }});
      if (q == null || typeof q !== 'number' || !hit) return;
      const kr = holdKrw(hit.code), nm = kr ? (nm0 || krnOf(hit.code)?.[0] || HOLD_COIN(hit.code)?.[1] || hit.name) : '';
      P.onClose = null; P.close(); end({code: hit.code, name: nm || hit.name || '', qty: q, p: hit.p, cur: hit.cur, fx: null, prev: HPX[hit.code]?.prev ?? null});
    };
    // 직접 등록: 이름 · 금액
    const addMan = async nm0 => {
      const v = await popForm({title: '직접 등록', ok: '추가', body: pfLab('이름') + pfName('hcName', nm0, '예: 비상장 주식') + pfLab('금액') + holdAmtIn(''),
        onOpen: el => { holdLow(el); bindWon(el.querySelector('#hcAmt'), () => {}); },
        onOk: el => { const n = String(el.querySelector('#hcName').value || '').trim().slice(0, 30), a = parseWon(el.querySelector('#hcAmt').value);
          if (!n) return toast('이름을 적어 주세요'); if (Number.isNaN(a)) return toast('금액을 확인해 주세요');
          if (D.rows.some(r => r.code === HOLD_MAN && r.name === n)) return toast('이미 있는 이름이에요'); return {n, a: a ?? 0}; }});
      if (!v || typeof v !== 'object') return;
      P.onClose = null; P.close(); end({code: HOLD_MAN, name: v.n, amt: v.a});
    };
    // 12/19: 결과를 눌러도 검색 칸의 키보드가 내려갔다 올라오지 않게(화면이 툭 튀던 것) — 누르는 순간 초점을 옮기지 않아요
    L.addEventListener('pointerdown', e => { if (e.target.closest('.sr')) e.preventDefault(); });
    L.addEventListener('mousedown', e => { if (e.target.closest('.sr')) e.preventDefault(); });
    inp.addEventListener('input', list);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const f = L.querySelector('.sr[data-c], .sr[data-q]'); if (f) pick(f); } });
    krnLoad().then(() => { if (!fin) list(); });
    holdWarm(o);
    inp.focus({preventScroll: true});   // 12/19: 창이 올라오는 것과 키보드가 같이(따로 늦게 올라와 툭 튀던 것)
    list();
  });
}
// 12/19: 수량·금액 창은 키보드 바로 위에(가운데 위쪽에 떠 있던 것) — 아래에서 자연스럽게
const holdLow = el => el.classList.add('dlg-low');
const holdAmtIn = v => `<div class="pf-qty"><input class="pf-in num" id="hcAmt" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(v)}"><span>원</span></div>`;
const holdQtyIn = (v, u = '주') => `<div class="pf-qty"><input class="pf-in num" id="hcQty" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(v)}"><span>${u}</span></div>`;
// 종목 줄을 누르면: 수량(+ 국내는 이름) 고치기 · 삭제
async function holdEditRow(D, i){
  const r = D.rows[i]; if (!r) return false;
  const man = r.code === HOLD_MAN, kr = HOLD_KR(r.code), lab = holdLab(r), named = man || kr;
  // 12/19: 이름 → 수량(금액) 순서. 초점은 자주 고치는 수량(금액) 칸에
  const v = await popForm({title: man ? '직접 입력' : lab, ok: '저장', extra: '삭제',
    body: (named ? pfLab('이름') + pfName('hcName', man ? r.name : holdName(r), '예: 삼성전자') : '') + (man ? pfLab('금액') + holdAmtIn(fmtWon(r.amt)) : pfLab('수량') + holdQtyIn(holdQtyTxt(r.qty), holdUnit(r))),
    onOpen: el => { holdLow(el); const a = el.querySelector('#hcAmt'); if (a) bindWon(a, () => {}); setTimeout(() => { const t = el.querySelector('#hcQty, #hcAmt'); t?.focus({preventScroll: true}); try { t.setSelectionRange(t.value.length, t.value.length); } catch(e){} }, 30); },
    onOk: el => { const n = named ? String(el.querySelector('#hcName').value || '').trim().slice(0, 30) : null;
      if (man){ const a = parseWon(el.querySelector('#hcAmt').value); if (Number.isNaN(a)) return toast('금액을 확인해 주세요'); if (!n) return toast('이름을 적어 주세요'); return {a: a ?? 0, n}; }
      const q = holdQty(el.querySelector('#hcQty').value); if (Number.isNaN(q)) return toast('수량을 확인해 주세요'); return {q, n}; }});
  if (v === 'extra'){ if (await askDel(`${lab}${josa(lab, '을', '를')} 삭제할까요?`)){ D.rows.splice(i, 1); return true; } return false; }
  if (!v || typeof v !== 'object') return false;
  let ch = false;
  if (man){ if (v.a !== r.amt){ r.amt = v.a; ch = true; } if (v.n !== r.name){ r.name = v.n; ch = true; } return ch; }
  if (v.q !== r.qty){ r.qty = v.q; ch = true; }
  if (v.n && v.n !== holdName(r)){ r.name = v.n; ch = true; }
  return ch;
}
async function holdEditCash(D){
  const v = await popForm({title: '예수금', ok: '저장', body: `<div class="pf-qty"><input class="pf-in num" id="hcCash" inputmode="numeric" autocomplete="off" placeholder="0" value="${fmtWon(D.cash)}"><span>원</span></div>`,
    onOpen: el => { holdLow(el); bindWon(el.querySelector('#hcCash'), () => {}); },
    onOk: el => { const c = parseWon(el.querySelector('#hcCash').value); if (Number.isNaN(c)) return toast('숫자를 확인해 주세요'); return {c: c ?? 0}; }});
  if (!v || typeof v !== 'object' || v.c === (D.cash || 0)) return false;
  D.cash = v.c; return true;
}
