// 가계부 › 공통(거래 ID·금액 표시·반복 거래 넣기) · 달력 · 위쪽 보기 전환
// 나머지는 ledger-budget.js · ledger-tx.js · ledger-cats.js · ledger-search.js (index.html 순서대로 읽어요. 같은 전역 범위를 써요)
/* ───────── 달력 가계부 (거래 내역 · 세부분류 · 반복 거래) ─────────
   시트 'N월'의 같은 머리글 행에 [구분·항목·금액·메모·세부분류·월 예산] + [거래 내역: 일·구분·항목·세부분류·금액·결제수단·메모·ID]
   + [반복 거래: 일·구분·항목·세부분류·금액·결제수단·메모]가 나란히 있어요. 항목 금액 = 그 달 거래 합계. */
const TX_COLS = 8, REP_COLS = 7, EXP_KINDS = ['고정비', '변동비'];
const splitSubs = v => str(v).split(/[,，、/]/).map(s => s.trim()).filter(Boolean);
const daysIn = (y, m) => new Date(y, m, 0).getDate();
function dayOf(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 31 ? new Date(Math.round((v - 25569) * 864e5)).getUTCDate() : Math.round(v);
  const mm = /(\d{1,2})\D*$/.exec(String(v).trim()); return mm ? +mm[1] : null;
}
// 시트 배치 찾기: 구분별 표 머리글(h) → 세부분류·월 예산 열, 거래 내역·반복 거래는 각자 머리글 행을 찾아요.
// 옛 양식은 세 표가 한 머리글 행에 나란히, 새 양식은 오른쪽에 반복 거래(위) · 거래 내역(아래)이 세로로 있어요.
function ledgerCols(V, h){
  const r = {sub: -1, bud: -1, tx: -1, txH: -1, rep: -1, repH: -1, repEnd: undefined};
  const H0 = (V[h] || []).map(str);
  H0.forEach((x, j) => { if (j < 8 && x === '세부분류' && r.sub < 0) r.sub = j; if (j < 8 && x === '월 예산') r.bud = j; });
  for (let i = 0; i < V.length && (r.tx < 0 || r.rep < 0); i++){
    const H = (V[i] || []).map(str);
    H.forEach((x, j) => { if (x !== '일' || j < 6 || H[j + 1] !== '구분' || H[j + 2] !== '항목') return;
      if (H[j + 7] === 'ID'){ if (r.tx < 0){ r.tx = j; r.txH = i; } } else if (r.rep < 0){ r.rep = j; r.repH = i; } });
  }
  if (r.tx >= 0 && r.rep === r.tx && r.txH > r.repH) r.repEnd = r.txH - 1;   // 세로 배치: 반복 거래는 거래 내역 제목 행 전까지
  if (r.tx >= 0) for (let i = r.txH + 1; i < V.length; i++) if (str((V[i] || [])[r.tx]).startsWith('▲')){ r.txEnd = i; break; }   // 거래 내역 끝 '▲' 행 (없으면 끝없이)
  return r;
}
const leftW = C => Math.min(Math.max(6, C.sub + 1, C.bud + 1), C.tx);   // 왼쪽 표 너비 (숨긴 세부분류 열 포함, 거래 내역 앞까지)
const txCap = C => C.txEnd == null ? Infinity : C.txEnd - C.txH - 1;   // 거래 내역 칸 수
const repCap = C => C.repEnd == null ? Infinity : C.repEnd - C.repH - 2;   // 반복 거래 칸 수 (거래 내역 위 빈 줄 하나는 남김)
function readTx(V, h, c, m){
  const out = [];
  for (let i = h + 1; i < V.length; i++){ const r = V[i] || [], g = k => r[c + k];
    if (str(g(0)).startsWith('▲')) break;   // 거래 내역 끝 표시 행
    const kind = str(g(1)), name = str(g(2)), amt = toNum(g(4)), id = str(g(7));
    if (!kind && !name && amt == null && !id) continue;
    if (!KINDS.includes(kind) || !name) continue;
    out.push({id: id || `S${m}-${i}`, d: Math.min(Math.max(dayOf(g(0)) || 1, 1), 31), kind, name, sub: str(g(3)), amt: amt ?? 0, pay: str(g(5)), memo: str(g(6)), skip: amt == null, row: i + 1});
  }
  return out;
}
function readReps(V, h, c, end = V.length){
  const out = [];
  for (let i = h + 1; i < Math.min(end, V.length); i++){ const r = V[i] || [], g = k => r[c + k];
    const kind = str(g(1)), name = str(g(2)); if (!KINDS.includes(kind) || !name) continue;
    out.push({day: Math.min(Math.max(dayOf(g(0)) || 1, 1), 31), kind, name, sub: str(g(3)), amt: toNum(g(4)), pay: str(g(5)), memo: str(g(6)), row: i + 1});
  }
  return out;
}
const txRow = t => [t.d, t.kind, t.name, t.sub || '', t.skip ? '' : t.amt, t.pay || '', t.memo || '', t.id];
const repRow = r => [r.day, r.kind, r.name, r.sub || '', r.amt ?? '', r.pay || '', r.memo || ''];
function recalcMonth(Y, m){
  if (!Y?.txMode) return;
  const T = (Y.tx?.[m] || []).filter(t => !t.skip), seen = new Set();
  for (const it of Y.budget[m] || []){
    const k = bKey(it); if (seen.has(k)){ it.amt = 0; it.filled = false; continue; } seen.add(k);
    const L = T.filter(t => t.kind === it.kind && t.name === it.name);
    it.amt = L.reduce((a, t) => a + t.amt, 0); it.filled = L.length > 0;
  }
}
function hash36(s){ let h = 5381; for (const ch of s) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); }
const repId = r => 'R' + hash36([r.kind, pOff(r.name), r.sub || '', r.memo || ''].join('|'));   // 개인 시트 표시는 빼고 (personal.js)
// 구글 시트를 쓰면 ID 끝에 넣은 사람 표시(.xxxxxx)를 붙여요 (공유: share.js). 시트 모양은 그대로예요.
// 화면에는 아직 보여 주지 않아요(11/24 결정): 시트에서 직접 넣은 거래는 표시가 없어 헷갈릴 수 있어서. 기록만 남겨 두고 나중에 켤 수 있게.
const newTxId = () => 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + (S.meta?.source === 'google' && typeof MY_TAG === 'string' && MY_TAG ? '.' + MY_TAG : '');
// 달력 칸: 1만원 아래도 '만'으로 맞춰요(-5,000 → -0.5만). 칸이 좁아서 원 단위 설정과 관계없이 늘 만 단위예요
const calAmt = n => { const a = Math.abs(n); return a >= 1e4 ? shortAmt(a) : (+(a / 1e4).toFixed(a < 1e3 ? 2 : 1)) + '만'; };
const shortAmt = n => { const a = Math.abs(n); return a >= 1e5 ? Math.round(a / 1e4) + '만' : a >= 1e4 ? (+(a / 1e4).toFixed(1)) + '만' : a.toLocaleString('ko-KR'); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const PAY_OPTS = ['신용카드', '체크카드', '현금'];
S.payOff = []; LS.del('payOff');   // 결제수단 끄기 설정은 없앴어요 (예전에 끈 값도 정리)
const groupKey = t => t.sub || t.name;
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b; };

// 반복 거래: 등록된 달이면 앞으로 올 날짜까지 미리 거래 내역에 넣어요 (같은 반복은 ID로 한 번만, 지운 달은 건너뜀 표시로 다시 안 넣음)
// 미리 넣은 앞날짜 거래는 예산의 '쓴 돈'·고정비 '냈어요'에는 그날이 되어야 들어가요(budState의 toDate)
function applyReps(){
  const ops = [];
  for (const y of yearsList()){
    const Y = S.yAll[y]; if (!Y?.txMode || !canEdit(y)) continue;   // 개인 시트 반복 거래도 (보기와 관계없이)
    for (let m = 1; m <= 12; m++){
      for (const r of Y.reps?.[m] || []){
        if (r.amt == null) continue;
        const id = repId(r), d = Math.min(r.day, daysIn(y, m)); if ((Y.tx?.[m] || []).some(t => t.id === id)) continue;
        // 같은 반복이 다른 ID(예전 이름 기준)로 이미 들어가 있으면 다시 넣지 않아요 (그날·구분·항목·금액이 같고 ID가 R로 시작)
        if ((Y.tx?.[m] || []).some(t => /^R/.test(t.id) && t.d === d && t.kind === r.kind && t.name === r.name && (t.sub || '') === (r.sub || '') && t.amt === r.amt)) continue;
        if (!(Y.budget[m] || []).some(i => i.kind === r.kind && i.name === r.name)) continue;
        ops.push({t: 'tx', y, m, act: 'set', tx: {id, d, kind: r.kind, name: r.name, sub: r.sub, amt: r.amt, pay: r.pay, memo: r.memo || '반복', skip: false}});
      }
    }
  }
  if (ops.length){ commit(ops, true); toast(`반복 거래 ${ops.length}건을 넣었어요`); }
}

/* 가계부 탭 위쪽: 달력 / 통계 / 요약 */
S.bview = LS.get('bview', 'cal'); S.rview = LS.get('rview', 'm');
if (['stat', 'sum', 'year'].includes(S.bview)){ S.rview = S.bview === 'year' ? 'y' : 'm'; S.bview = 'rep'; LS.set('bview', 'rep'); LS.set('rview', S.rview); }   // 예전 보기 이름 정리
const effView = () => S.model?.txMode && ['cal', 'bud', 'rep'].includes(S.bview) ? S.bview : 'rep';
const rsegHtml = () => `<div class="rseg"><button data-rv="m"${S.rview !== 'y' ? ' class="on"' : ''}>월간</button><button data-rv="y"${S.rview === 'y' ? ' class="on"' : ''}>연간</button></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-rv]'); if (!b) return; S.rview = b.dataset.rv; LS.set('rview', S.rview); render(); });
const bsegHtml = () => scopeSeg() + (S.model?.txMode ? `<div class="bseg">${[['cal', '달력'], ['bud', '예산'], ['rep', '레포트']].map(([v, l]) => `<button data-bv="${v}"${effView() === v ? ' class="on"' : ''}>${l}</button>`).join('')}</div>` : '');
document.addEventListener('click', e => { const b = e.target.closest('[data-bv]'); if (!b) return; S.bview = b.dataset.bv; LS.set('bview', S.bview); render(); });

// 이름이 y년 m월인 기간(한 달 기준)에서 고른 날짜: 고른 날 → 오늘 → 마지막 거래 날 → 첫날 (실제 날짜)
function selDate(y, m){
  const R = perRange(y, m), s = S.sel;
  if (s){ const dt = D0(s.y, s.m, s.d); if (inRange(R, dt)) return dt; }
  const t0 = today0(); if (inRange(R, t0)) return t0;
  const T = perTx(y, m); return T.length ? new Date(Math.max(...T.map(t => +t._dt))) : R.s;
}
// 거래 줄의 실제 달 (data-ty·data-tm)
const txAt = el => el?.dataset?.ty ? {y: +el.dataset.ty, m: +el.dataset.tm} : null;
const txAttr = t => t._y ? ` data-ty="${t._y}" data-tm="${t._m}"` : '';
function txRowHtml(t, ed){
  const inc = t.kind === '수입', sav = t.kind === '저축';
  return `<div class="row${ed ? ' tap' : ''}" ${ed ? `data-tx="${esc(t.id)}"${txAttr(t)} role="button" tabindex="0"` : ''}><i class="kdot" style="background:${KIND_DOT[t.kind] || 'var(--faint)'}"></i>
    <div class="n">${esc(t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name))}${t.id.startsWith('R') ? '<span class="rep">반복</span>' : ''}<small>${!(t.memo && t.memo !== '반복') && !t.sub ? esc(t.pay || t.kind) : `${nm(t.name)}${t.sub ? ' › ' + esc(t.sub) : ''}${t.pay ? ' · ' + esc(t.pay) : ''}`}</small></div>
    <div class="a num${inc ? ' inc' : sav ? ' sav' : ''}">${inc ? '+' : ''}${fmtWon(t.amt)}</div></div>`;
}
function viewCal(){
  const y = S.year, m = S.month.budget, Y = S.model, R = perRange(y, m), T = perTx(y, m), b = pMonth(m), ed = canEdit();
  const sel = selDate(y, m), t0 = today0(), key = dt => `${dt.getFullYear()}-${dt.getMonth() + 1}-${dt.getDate()}`;
  const per = {}; for (const t of T){ const p = per[key(t._dt)] = per[key(t._dt)] || {i: 0, e: 0, v: 0}; if (t.kind === '수입') p.i += t.amt; else if (t.kind === '저축') p.s = (p.s || 0) + t.amt; else { p.e += t.amt; if (t.kind === '변동비') p.v += t.amt; } }
  const bs = budState(y, m);
  let cells = WD.map((w, i) => `<div class="w${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('') + '<div></div>'.repeat(R.s.getDay());
  for (let dt = R.s; dt <= R.e; dt = addD(dt, 1)){ const d = dt.getDate(), k = key(dt), p = per[k];
    cells += `<button class="d${+dt === +sel ? ' sel' : ''}${+dt === +t0 ? ' today' : ''}${dt > t0 ? ' fut' : ''}" data-day="${k}"><span>${!R.cal && d === 1 ? `<em class="cmk">${dt.getMonth() + 1}월</em>` : ''}${d}</span>${p && p.i ? `<small class="inc">+${calAmt(p.i)}</small>` : ''}${p && p.e ? `<small class="exp">-${calAmt(p.e)}</small>` : ''}${p && p.s ? `<small class="sav">${calAmt(p.s)}</small>` : ''}</button>`; }
  const dayT = T.filter(t => +t._dt === +sel).sort((a, z) => (a.kind === '수입') - (z.kind === '수입') || z.amt - a.amt);
  const dSum = dayT.reduce((a, t) => a + (t.kind === '수입' ? t.amt : -t.amt), 0);   // 12/1: 저축도 넣어요(시트 달력처럼 수입 +, 지출·저축 −). 저축만 있는 날이 0원으로 보이지 않게
  $('#view').innerHTML = bsegHtml() + (typeof nyCalCard === 'function' ? nyCalCard(y, m) : '') + `
  <section class="card"><div class="sum3 num"><div>수입<b class="inc">${money(b.income)}</b></div><div>지출<b class="exp">${money(b.expense)}</b></div><div>저축<b class="sav">${money(b.save)}</b></div></div>${bs.total ? budStrip(bs) : ''}</section>
  <section class="card calcard"><div class="cal num">${cells}</div></section>
  <section class="card">
    <div class="dayhead dh2"><b>${sel.getMonth() + 1}월 ${sel.getDate()}일 ${WD[sel.getDay()]}요일</b><span class="num">${dayT.length ? (dSum > 0 ? '+' : '') + fmtWon(dSum) + '원' : ''}</span></div>
    ${dayT.map(t => txRowHtml(t, canEdit(t._y))).join('') || '<p class="note" style="margin:6px 0">거래 없음</p>'}
  </section>
  ${ed ? `<div class="ltools"><button data-act="addRep">+ 반복 거래 추가</button><button data-act="cats">분류 관리</button></div>
  <button class="fab" data-act="addTx" aria-label="거래 추가">+</button><div style="height:96px"></div>` : `<p class="note" style="text-align:center">${esc(editNote(y))}</p>`}`;
  $('#view').querySelectorAll('[data-day]').forEach(el => el.onclick = () => { const [sy, sm, sd] = el.dataset.day.split('-').map(Number); S.sel = {y: sy, m: sm, d: sd}; render(); });
  calFit();
}
// 12/2: 달력 금액은 10.5px — 칸보다 길면(예: -1,234만) 그 금액만 글씨를 줄여 칸 안에 맞춰요(최소 8px)
function calFit(){ for (const el of document.querySelectorAll('.cal .d small')){ el.style.fontSize = ''; const w = el.parentElement.clientWidth - 2, s = el.scrollWidth;
  if (w > 0 && s > w) el.style.fontSize = Math.max(8, parseFloat(getComputedStyle(el).fontSize) * w / s).toFixed(1) + 'px'; } }

