// 가계부 › 공통(거래 ID·금액 표시·반복 거래 넣기) · 달력 · 위쪽 보기 전환
// 나머지는 ledger-budget.js · ledger-tx.js · ledger-cats.js · ledger-search.js (index.html 순서대로 읽어요. 같은 전역 범위를 써요)
/* ───────── 달력 가계부 (거래 내역 · 세부분류 · 반복 거래) ─────────
   시트 'N월'의 같은 머리글 행에 [구분·항목·금액·메모·세부분류·월 예산] + [거래 내역: 일·구분·항목·세부분류·금액·결제수단·메모·ID]
   + [반복 거래: 일·구분·항목·세부분류·금액·결제수단·메모]가 나란히 있어요. 항목 금액 = 그 달 거래 합계. */
const EXP_KINDS = ['고정비', '변동비'];
const daysIn = (y, m) => new Date(y, m, 0).getDate();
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
const newTxId = () => 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + (S.isGoogle && typeof MY_TAG === 'string' && MY_TAG ? '.' + MY_TAG : '');
// 달력 칸: 1만원 아래도 '만'으로 맞춰요(-5,000 → -0.5만). 칸이 좁아서 원 단위 설정과 관계없이 늘 만 단위예요
const calAmt = n => { const a = Math.abs(n); return a >= 1e4 ? shortAmt(a) : (+(a / 1e4).toFixed(a < 1e3 ? 2 : 1)) + '만'; };
const shortAmt = n => { const a = Math.abs(n); return a >= 1e5 ? Math.round(a / 1e4) + '만' : a >= 1e4 ? (+(a / 1e4).toFixed(1)) + '만' : a.toLocaleString('ko-KR'); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const PAY_OPTS = ['신용카드', '체크카드', '현금'];
S.payOff = []; LS.del('payOff');   // 결제수단 끄기 설정은 없앴어요 (예전에 끈 값도 정리)
const groupKey = t => t.sub || t.name;
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b; };

// 반복 거래: 등록된 달이면 앞으로 올 날짜까지 미리 거래 내역에 넣어요 (같은 반복은 ID로 한 번만, 넣은 달은 시트 속성에 표시해서 지운 달엔 다시 안 넣음)
// 미리 넣은 앞날짜 거래는 예산의 '쓴 돈'·고정비 '냈어요'에는 그날이 되어야 들어가요(budState의 toDate)
// 반복 거래 자동 입력. 12/4: 넣은 달을 시트 속성에 적어 둬요(meta.js ra) — 넣은 뒤 그 달 거래를 지우면(앱이든 엑셀이든) 다시 넣지 않아요.
//   예전에 넣은 거래(표시 전)는 지금 시트에 있으면 '넣은 달'로 표시만 해요. 반복을 새로 만들거나 고치면 그 달들 표시를 지워 다시 넣어요(ledger-tx.js repApply)
function applyReps(){
  if (typeof TOUR !== 'undefined' && TOUR.on) return;   // 12/15: 앱 둘러보기 동안은 반복 거래를 넣지 않아요
  if (S.isGoogle && !metaReady && navigator.onLine) return;   // 시트 속성(넣은 달)을 읽은 뒤에 (meta.js metaLoad가 끝나면 다시 불러요)
  const ops = [], touched = new Set();
  for (const y of yearsList()){
    const Y = S.yAll[y]; if (!Y?.txMode || !canEdit(y)) continue;   // 개인 시트 반복 거래도 (보기와 관계없이)
    for (let m = 1; m <= 12; m++){
      for (const r of Y.reps?.[m] || []){
        if (r.amt == null) continue;
        const id = repId(r), d = Math.min(r.day, daysIn(y, m)), bit = 1 << (m - 1), done = raGet(y, r) & bit;
        // 같은 반복이 이미 있으면(ID가 같거나, 예전 이름 기준 ID로 그날·구분·항목·금액이 같으면) 넣은 달로 표시만
        const has = (Y.tx?.[m] || []).some(t => t.id === id) || (Y.tx?.[m] || []).some(t => /^R/.test(t.id) && t.d === d && t.kind === r.kind && t.name === r.name && (t.sub || '') === (r.sub || '') && t.amt === r.amt);
        if (has){ if (!done){ raSet(y, r, raGet(y, r) | bit, false); touched.add(y); } continue; }
        if (done) continue;   // 넣었다가 지운 달
        if (!(Y.budget[m] || []).some(i => i.kind === r.kind && i.name === r.name)) continue;
        ops.push({t: 'tx', y, m, act: 'set', tx: {id, d, kind: r.kind, name: r.name, sub: r.sub, amt: r.amt, pay: r.pay, memo: r.memo || '반복', skip: false}});
        raSet(y, r, raGet(y, r) | bit, false); touched.add(y);
      }
    }
  }
  touched.forEach(y => metaSave(y));
  if (ops.length){ commit(ops, true); toast(`반복 거래 ${ops.length}건을 넣었어요`); }
  if (typeof assetAutoSoon === 'function') assetAutoSoon();   // 12/7: 1일 자산 채우기·반복 날짜 지난 자산 맞추기 (asset-auto.js)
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
  return `${ed ? `<div class="swrap txw"><button class="sdel" aria-label="거래 삭제">삭제</button>` : ''}<div class="row${ed ? ' tap' : ''}" ${ed ? `data-tx="${esc(t.id)}"${txAttr(t)} role="button" tabindex="0"` : ''}><i class="kdot" style="background:${KIND_DOT[t.kind] || 'var(--faint)'}"></i>
    <div class="n">${esc(t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name))}${t.id.startsWith('R') ? '<span class="rep">반복</span>' : ''}<small>${!(t.memo && t.memo !== '반복') && !t.sub ? esc(t.pay || t.kind) : `${nm(t.name)}${t.sub ? ' › ' + esc(t.sub) : ''}${t.pay ? ' · ' + esc(t.pay) : ''}`}</small></div>
    <div class="a num${inc ? ' inc' : sav ? ' sav' : ''}">${inc ? '+' : ''}${fmtWon(t.amt)}</div></div>${ed ? '</div>' : ''}`;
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
    ${T.length ? `<button type="button" class="badd mtxgo" data-act="monthTx">${m}월 거래 전체 보기<span class="num">${T.length}건 ›</span></button>` : ''}
  </section>
  ${ed ? `<div class="ltools"><button data-act="reps">반복 거래</button><button data-act="cats">분류 관리</button></div>
  <button class="fab" data-act="addTx" aria-label="거래 추가">+</button><div style="height:96px"></div>` : `<p class="note" style="text-align:center">${esc(editNote(y))}</p>`}`;
  $('#view').querySelectorAll('[data-day]').forEach(el => el.onclick = () => { const [sy, sm, sd] = el.dataset.day.split('-').map(Number); S.sel = {y: sy, m: sm, d: sd}; render(); });
  calFit();
}
// 12/2: 달력 금액은 10.5px — 칸보다 길면(예: -1,234만) 그 금액만 글씨를 줄여 칸 안에 맞춰요(최소 8px)
// 12/16: 폰 글자 크기를 키우면 줄인 크기도 같이 커져서 '-4.'처럼 잘렸어요 → 줄인 뒤 다시 재서 맞을 때까지(최소는 눈에 보이는 8px · fzZoom)
function calFit(){ const lo = 8 / fzZoom();
  for (const el of document.querySelectorAll('.cal .d small')){ el.style.fontSize = ''; const w = el.parentElement.clientWidth - 2;
    let f = parseFloat(getComputedStyle(el).fontSize) || 10.5;
    for (let i = 0; i < 6 && w > 0 && el.scrollWidth > w && f > lo; i++){ f = Math.max(lo, f * w / el.scrollWidth * 0.98); el.style.fontSize = f.toFixed(2) + 'px'; } } }

