// 달력 가계부 · 예산 · 통계 · 거래·반복·분류 입력
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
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
const txOf = (m, y = S.year) => { [m, y] = wrapYM(m, y); return S.years?.[y]?.txMode ? (S.years[y].tx?.[m] || []).filter(t => !t.skip) : null; };
// 달력 칸: 1만원 아래도 '만'으로 맞춰요(-5,000 → -0.5만). 칸이 좁아서 원 단위 설정과 관계없이 늘 만 단위예요
const calAmt = n => { const a = Math.abs(n); return a >= 1e4 ? shortAmt(a) : (+(a / 1e4).toFixed(a < 1e3 ? 2 : 1)) + '만'; };
const shortAmt = n => { const a = Math.abs(n); return a >= 1e5 ? Math.round(a / 1e4) + '만' : a >= 1e4 ? (+(a / 1e4).toFixed(1)) + '만' : a.toLocaleString('ko-KR'); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const PAY_OPTS = ['신용카드', '체크카드', '현금'];
S.payOff = []; LS.del('payOff');   // 결제수단 끄기 설정은 없앴어요 (예전에 끈 값도 정리)
const payChips = (id, cur) => `<div class="tline"></div><div class="trow mid"><div class="tlbl">결제수단</div><div class="tchips" id="${id}">${[...PAY_OPTS.filter(p => !S.payOff.includes(p) || p === cur), ...(cur && !PAY_OPTS.includes(cur) ? [cur] : [])].map(p => `<button data-p="${esc(p)}"${p === cur ? ' class="on"' : ''}>${esc(p)}</button>`).join('')}</div></div>`;
const bindPay = (id, st) => document.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { st.pay = st.pay === b.dataset.p ? '' : b.dataset.p;
  document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x.dataset.p === st.pay)); });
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
        const id = repId(r); if ((Y.tx?.[m] || []).some(t => t.id === id)) continue;
        if (!(Y.budget[m] || []).some(i => i.kind === r.kind && i.name === r.name)) continue;
        ops.push({t: 'tx', y, m, act: 'set', tx: {id, d: Math.min(r.day, daysIn(y, m)), kind: r.kind, name: r.name, sub: r.sub, amt: r.amt, pay: r.pay, memo: r.memo || '반복', skip: false}});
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
    <div class="n">${esc(t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name))}${t.id.startsWith('R') ? '<span class="rep">반복</span>' : ''}<small>${nm(t.name)}${t.sub ? ' › ' + esc(t.sub) : ''}${t.pay ? ' · ' + esc(t.pay) : ''}</small></div>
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
  const dSum = dayT.reduce((a, t) => a + (t.kind === '수입' ? t.amt : t.kind === '저축' ? 0 : -t.amt), 0);
  $('#view').innerHTML = bsegHtml() + (typeof nyCalCard === 'function' ? nyCalCard(y, m) : '') + `
  <section class="card"><div class="sum3 num"><div>수입<b class="inc">${money(b.income)}</b></div><div>지출<b class="exp">${money(b.expense)}</b></div><div>저축<b class="sav">${money(b.save)}</b></div></div>${bs.total ? budStrip(bs) : ''}</section>
  <section class="card calcard"><div class="cal num">${cells}</div></section>
  <section class="card">
    <div class="dayhead dh2"><b>${sel.getMonth() + 1}월 ${sel.getDate()}일 ${WD[sel.getDay()]}요일</b><span class="num">${dayT.length ? (dSum > 0 ? '+' : '') + fmtWon(dSum) + '원' : ''}</span></div>
    ${dayT.map(t => txRowHtml(t, canEdit(t._y))).join('') || '<p class="note" style="margin:6px 0">거래 없음</p>'}
  </section>
  ${ed ? `<div class="ltools"><button data-act="addRep">+ 반복 거래 추가</button><button data-act="cats">분류 관리</button></div>
  <button class="fab" data-act="addTx" aria-label="거래 추가">+</button><div style="height:64px"></div>` : `<p class="note" style="text-align:center">${esc(editNote(y))}</p>`}`;
  $('#view').querySelectorAll('[data-day]').forEach(el => el.onclick = () => { const [sy, sm, sd] = el.dataset.day.split('-').map(Number); S.sel = {y: sy, m: sm, d: sd}; render(); });
}

/* ───────── 예산 ─────────
   예산 = 그 달 지출 항목(고정비·변동비)의 '월 예산' 합계. 오늘까지 적정선: 변동비는 날짜 비율, 고정비는 이미 낸 만큼. */
function withNote(base){ const f = S.saveNote; S.saveNote = null; const n = f ? f() : ''; return n ? `${base} · ${n}` : base; }
function budNote(y, m, kind, name){   // y, m = 기간 이름
  const it = perItems(y, m).find(i => i.kind === kind && i.name === name); if (!it || !(it.bud > 0)) return '';
  const r = it.amt / it.bud;
  return r > 1 ? `${it.name} 예산을 ${money(it.amt - it.bud)} 넘었어요` : `${it.name} 예산 ${Math.round(r * 100)}% 썼어요 (남은 ${money(it.bud - it.amt)})`;
}
// 오늘까지 쓴 돈: 이번 기간·앞으로 올 기간은 오늘 날짜까지의 거래만 (미리 넣은 반복 거래가 '쓴 돈'에 먼저 잡히지 않게)
function toDate(y, m, i){
  const R = perRange(y, m), t0 = today0();
  if (!S.years[y]?.txMode || R.e < t0) return i.amt;
  return perTx(y, m).filter(t => t.kind === i.kind && t.name === i.name && t._dt <= t0).reduce((a, t) => a + t.amt, 0);
}
// 예산에 쓰는 금액: 이 기간 전체(미리 넣어 둔 앞날짜 반복 거래 포함). 고정비 '냈어요'는 오늘까지 낸 것(toDate)으로 봐요
function perAmt(y, m, i){
  if (!S.years[y]?.txMode) return i.amt;
  return perTx(y, m).filter(t => t.kind === i.kind && t.name === i.name).reduce((a, t) => a + t.amt, 0);
}
function budState(y, m){
  const R = perRange(y, m), items = perItems(y, m).filter(i => EXP_KINDS.includes(i.kind));
  const nd = R.n, t0 = today0(), cur = inRange(R, t0), ended = R.e < t0;
  const day = cur ? Math.round((t0 - R.s) / 864e5) + 1 : ended ? nd : 0, frac = day / nd, canProj = cur && day >= 3;
  const rows = items.filter(i => i.bud > 0).map(i => {
    const a = perAmt(y, m, i), paidAmt = toDate(y, m, i), fixed = i.kind === '고정비', exp = fixed ? Math.min(a, i.bud) : i.bud * frac;   // 고정비는 미리 넣어 둔 것까지 '쓴 돈'에 들어가니 적정선도 같이
    const proj = fixed ? Math.max(a, i.bud) : canProj ? a / frac : ended ? a : Math.max(a, i.bud);
    const st = a > i.bud ? 'over' : fixed ? (paidAmt >= i.bud ? 'done' : 'plan') : (cur && a > exp * 1.1 && a - exp >= 1e4) || a / i.bud >= .85 ? 'warn' : cur && a > exp ? 'fit' : 'ok';
    return {it: i, amt: a, paidAmt, fixed, exp, proj, st};
  });
  const unb = items.filter(i => !(i.bud > 0) && perAmt(y, m, i) > 0), unbAmt = unb.reduce((a, i) => a + perAmt(y, m, i), 0);
  const total = rows.reduce((a, r) => a + r.it.bud, 0), spent = rows.reduce((a, r) => a + r.amt, 0);   // 예산을 정한 항목만 비교
  const okLine = rows.reduce((a, r) => a + r.exp, 0);
  const proj = rows.reduce((a, r) => a + r.proj, 0);
  const fixedLeft = rows.filter(r => r.fixed).reduce((a, r) => a + Math.max(0, r.it.bud - r.amt), 0);
  const left = cur ? nd - day + 1 : 0, daily = left ? Math.max(0, total - spent - fixedLeft) / left : 0;
  const varBud = rows.filter(r => !r.fixed).reduce((a, r) => a + r.it.bud, 0);
  return {y, m, R, nd, day, frac, cur, ended, canProj, rows, unb, unbAmt, total, spent, okLine, proj, left, daily, dayBase: varBud / nd};
}
const bClass = r => r > 1 ? 'bf-over' : r >= .85 ? 'bf-warn' : '';   // 막대 색 (전역 .warn 과 겹치지 않게 bf- 접두어)
function budStrip(bs){
  const rem = bs.total - bs.spent, r = bs.spent / bs.total;
  return `<button class="bstrip" data-act="goBud"><div class="l"><span>${rem >= 0 ? `예산 <b>${won(rem)}</b> 남음` : `예산 <b class="up">${won(-rem)}</b> 넘음`}</span><span class="num">${Math.round(r * 100)}% ›</span></div>
    <div class="btrack sm"><i class="${bClass(r)}" style="width:${Math.min(r, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${Math.min(bs.okLine / bs.total, 1) * 100}%"></b>` : ''}</div></button>`;
}
function viewBud(){
  const y = S.year, m = S.month.budget, bs = budState(y, m), ed = canEdit();
  if (!bs.total && !S.ghost) setTimeout(() => budCarry(y, m), 0);
  let html = bsegHtml();
  if (!bs.total){
    $('#view').innerHTML = html + `<section class="card bempty"><b>${m}월 예산</b>
      ${ed ? `<button class="btn" data-act="budEdit">예산 정하기</button>` : `<p class="note">${esc(editNote(y))}</p>`}</section>`; return; }
  const rem = bs.total - bs.spent, r = bs.spent / bs.total;
  const tops = bs.rows.filter(x => !x.fixed && x.amt > x.exp).sort((a, z) => (z.amt - z.exp) - (a.amt - a.exp)).slice(0, 2).map(x => x.it.name);
  // 월말에 넘을 것 같을 때만 경고
  const alert = bs.canProj && bs.proj > bs.total ? `<div class="balert bad">이 속도면 월말에 <b>${won(bs.proj - bs.total)} 초과</b>해요.${tops.length ? ` ${tops.map(esc).join('·')}${josa(tops.at(-1), '을', '를')} 줄이면 맞출 수 있어요.` : ''}</div>` : '';
  html += `<section class="card bhero"><div class="lab">${bs.cur ? '이번 달' : `${m}월`}${bs.R.cal ? '' : `(${perShort(bs.R)})`} 예산 ${won(bs.total)} 중</div>
    <div class="big num">${rem >= 0 ? `${won(rem)} 남았어요` : `<span class="up">${won(-rem)} 넘었어요</span>`}</div>
    <div class="btrack"><i class="${bClass(r)}" style="width:${Math.min(r, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${Math.min(bs.okLine / bs.total, 1) * 100}%" data-l="적정선"></b>` : ''}</div>
    ${bs.cur ? `<div class="bmeta2"><span>오늘까지 적정 <b>${won(bs.okLine)}</b> · 쓴 돈 <b class="${bs.spent > bs.okLine + 1e4 ? 'up' : ''}">${won(bs.spent)}</b></span><span>${bs.left}일 남음</span></div>` : ''}${alert}</section>`;
  // 변동비: 오른쪽에 남은 돈(넘으면 빨간 '넘음'), 넘은 항목부터. 고정비: 냈는지만 체크 목록으로
  const L = S.model.budget[m] || [], ORD = {over: 0, warn: 1, fit: 2, ok: 3};
  const left = (i, a) => a > i.bud ? `<span class="up">${won(a - i.bud)} 넘음</span>` : `${won(i.bud - a)} 남음`;
  const varRow = x => { const i = x.it, a = x.amt, rr = a / i.bud;
    return `<div class="swrap"><button class="sdel" aria-label="${esc(i.name)} 예산 빼기"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg></button><button class="bit" data-bi="${L.indexOf(srcOf(i))}">
      <div class="r1"><span class="nm">${nm(i.name)}</span><span class="lf num">${left(i, a)}</span></div>
      <div class="btrack sm"><i class="${bClass(rr)}" style="width:${Math.min(rr, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${bs.frac * 100}%"></b>` : ''}</div>
      <div class="bsub num"><span>${won(a)} 씀</span><span>예산 ${won(i.bud)}</span></div></button></div>`; };
  const fixRow = x => { const i = x.it, a = x.paidAmt, paid = a >= i.bud;
    return `<div class="swrap"><button class="sdel" aria-label="${esc(i.name)} 예산 빼기"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg></button><button class="bit bfx${paid ? ' paid' : ''}" data-bi="${L.indexOf(srcOf(i))}">
      <span class="ck" data-ck="1" role="checkbox" aria-checked="${paid}" aria-label="${esc(i.name)} ${paid ? '냈어요' : '아직 안 냈어요'}">${paid ? '✓' : ''}</span><span class="nm">${esc(i.name)}${paid ? '' : `<small>${a ? `${won(a)} 냈어요` : '아직 안 냈어요'}</small>`}</span>
      <span class="am num">${a > i.bud ? `<span class="up">${won(a - i.bud)} 넘음</span>` : won(i.bud)}</span></button></div>`; };
  const V = bs.rows.filter(x => x.it.kind === '변동비').sort((a, z) => ORD[a.st] - ORD[z.st] || z.amt / z.it.bud - a.amt / a.it.bud);
  const F = bs.rows.filter(x => x.it.kind === '고정비').sort((a, z) => (a.paidAmt >= a.it.bud) - (z.paidAmt >= z.it.bud) || z.it.bud - a.it.bud);
  const nAdd = budAddable(y, m).length, nPaid = F.filter(x => x.paidAmt >= x.it.bud).length;
  html += `<section class="card"><h3>항목별 예산 ${ed ? '<button class="bedit" data-act="budEdit">편집 ›</button>' : ''}</h3>${V.map(varRow).join('')}
    ${ed && nAdd ? '<button class="badd" data-act="budAdd">+ 예산 항목 추가</button>' : ''}</section>
  ${F.length ? `<section class="card"><h3>고정비 <small>${F.length}개 중 ${nPaid}개 냈어요</small></h3>${F.map(fixRow).join('')}</section>` : ''}`;
  $('#view').innerHTML = html;
  $('#view').querySelectorAll('.swrap').forEach(w => { const el = w.querySelector('[data-bi]'), it = (S.model.budget[m] || [])[+el.dataset.bi];
    el.onclick = e => { if (e.target.closest('[data-ck]')) return fixCheck(y, m, it, bs.rows.find(x => srcOf(x.it) === it));   // 고정비 동그라미: 냈어요 체크
      ed ? openBudItem(m, +el.dataset.bi) : openItemTx(m, +el.dataset.bi); };
    if (ed) swipeDel(w, () => budDrop(y, m, it)); else w.querySelector('.sdel').remove(); });
}
// 고정비 '냈어요' 체크: 동그라미를 누르면 (y, m = 기간 이름)
//  - 안 냈을 때: 이 기간에 미리 넣어 둔 앞날짜 거래(반복)가 있으면 오늘 날짜로 당기고, 없으면 남은 금액을 오늘(지난 기간은 마지막 날) 거래로 넣어요
//  - 냈을 때: 체크로 넣은 거래가 있으면 지울지 묻고, 아니면 그 항목의 거래 목록을 열어요
const txBare = t => { const {_y, _m, _dt, row, ...r} = t; return r; };
async function fixCheck(y, m, it, row){
  if (!canEdit(y)) return toast(editNote(y));
  const R = perRange(y, m), t0 = today0();
  if (R.s > t0) return toast('아직 오지 않은 달이에요');
  const at = R.e < t0 ? R.e : t0, ay = at.getFullYear(), am = at.getMonth() + 1, day = at.getDate();
  if (!canEdit(ay)) return toast(editNote(ay));
  const paid = row ? row.paidAmt >= it.bud : it.amt >= it.bud;
  const mine = perTx(y, m).filter(t => t.kind === it.kind && t.name === it.name);
  if (paid){
    const chk = mine.filter(t => t.memo === CHECK_MEMO);
    if (!chk.length) return openItemTx(m, (S.years[y].budget[m] || []).indexOf(it));
    if (!(await ask('', {title: `체크할 때 넣은 ${it.name} 거래 ${chk.length}건을 삭제할까요?`, ok: '삭제'}))) return;
    haptic('light'); return commit(chk.map(t => ({t: 'tx', y: t._y, m: t._m, act: 'del', tx: {id: t.id}})));
  }
  const later = mine.filter(t => t._dt > at).sort((a, z) => a._dt - z._dt);
  haptic('success');
  if (later.length){ const t = later[0]; S.sel = {y: ay, m: am, d: day};
    // 같은 달이면 날짜만 바꾸고, 다른 달(기간이 두 달에 걸칠 때)이면 원래 달은 건너뜀으로 두고 오늘 달에 새로 넣어요(반복 거래가 원래 달에 다시 들어가지 않게)
    commit(t._y === ay && t._m === am ? [{t: 'tx', y: ay, m: am, act: 'set', tx: {...txBare(t), d: day}}]
      : [t.id.startsWith('R') ? {t: 'tx', y: t._y, m: t._m, act: 'set', tx: {...txBare(t), amt: 0, skip: true, memo: '건너뜀'}} : {t: 'tx', y: t._y, m: t._m, act: 'del', tx: {id: t.id}},
         {t: 'tx', y: ay, m: am, act: 'set', tx: {...txBare(t), id: newTxId(), d: day, memo: t.memo === '반복' ? '' : t.memo}}]);
    return toast(`${it.name} ${R.cal ? '' : t._m + '월 '}${t.d}일 거래를 오늘로 당겼어요`); }
  const need = Math.max(0, it.bud - (row ? row.paidAmt : it.amt)); if (!need) return;
  commit([{t: 'tx', y: ay, m: am, act: 'set', tx: {id: newTxId(), d: day, kind: it.kind, name: it.name, sub: '', amt: need, pay: '', memo: CHECK_MEMO, skip: false}}]);
  toast(`${it.name} ${money(need)} 냈어요`);
}
const CHECK_MEMO = '냈어요 체크';
// 예산 참고값: 지난달 지출 · 최근 3개월 평균 · 지난달 예산 · 반복 거래
function budRef(y, m, i){
  const prevIt = k => { const [pm, py] = wrapYM(m - k, y), P = S.years[py]; if (!P?.txMode) return null; const f = perItems(py, pm).find(x => x.kind === i.kind && x.name === i.name); return f && pMonth(pm, py).has ? f : null; };   // 한 달 기준(기간)으로
  const lm = prevIt(1), av = [1, 2, 3].map(prevIt).filter(Boolean);
  const reps = (S.years[y]?.reps?.[m] || []).filter(r => r.kind === i.kind && r.name === i.name && r.amt > 0), repAmt = reps.reduce((a, r) => a + r.amt, 0);
  return {last: lm ? lm.amt : null, avg: av.length ? av.reduce((a, f) => a + f.amt, 0) / av.length : null, avgN: av.length, pbud: lm?.bud ?? null, repAmt, repDays: reps.map(r => r.day)};
}
const budUp = v => v > 0 ? Math.ceil(v / 1e4) * 1e4 : null;
const budSuggest = (i, R) => i.kind === '고정비' && R.repAmt ? R.repAmt : budUp(R.avgN >= 2 ? R.avg : R.last) || R.pbud || null;
const budHint = (i, R) => [R.repAmt && i.kind === '고정비' ? `반복 · 매달 ${R.repDays.join('·')}일 ${shortAmt(R.repAmt)}` : '', R.last != null ? `지난달 ${shortAmt(R.last)}` : '', R.avgN >= 2 ? `${R.avgN}개월 평균 ${shortAmt(R.avg)}` : ''].filter(Boolean).join(' · ');
const budAddable = (y, m) => (S.years[y]?.budget?.[m] || []).filter(i => EXP_KINDS.includes(i.kind) && !(i.bud > 0));
function budOps(y, m, i, v){   // 이번 달~12월에 같은 예산
  const ops = [];
  for (let mm = m; mm <= 12; mm++){ const f = findBudget(S.years[y], mm, i.kind, i.name, 0); if (f && (f.bud ?? null) !== v) ops.push({t: 'cat', y, m: mm, kind: i.kind, name: i.name, subs: [...(f.subs || [])], bud: v}); }
  return ops;
}
// 예산이 하나도 없는 달(이번 달부터)은 지난달 예산을 그대로 이어받아요. 달마다 한 번만, 사용자가 직접 비운 달은 다시 채우지 않아요.
function budCarry(y, m){
  const Y = S.years?.[y], now = new Date(); if (!Y?.txMode || !canEdit(y) || S.meta.source === 'demo') return;
  if (y * 12 + m < now.getFullYear() * 12 + now.getMonth() + 1) return;
  const L = Y.budget?.[m] || []; if (L.some(i => EXP_KINDS.includes(i.kind) && i.bud > 0)) return;
  const done = LS.get('budCarry', []); if (done.includes(`${y}-${m}`)) return;
  const [pm, py] = wrapYM(m - 1, y), src = (S.years?.[py]?.budget?.[pm] || []).filter(i => EXP_KINDS.includes(i.kind) && i.bud > 0); if (!src.length) return;
  const ops = src.flatMap(i => { const t = L.find(x => x.kind === i.kind && x.name === i.name); return t ? budOps(y, m, t, i.bud) : []; });
  LS.set('budCarry', [...done, `${y}-${m}`].slice(-48));
  if (ops.length){ commit(ops, true); toast(`${pm}월 예산을 ${m}월에도 적용했어요`); }
}
const budCleared = (y, m) => { const done = LS.get('budCarry', []); LS.set('budCarry', [...new Set([...done, ...Array.from({length: 13 - m}, (_, k) => `${y}-${m + k}`)])].slice(-48)); };
function budDrop(y, m, i){ const ops = budOps(y, m, i, null); if (!ops.length) return render(); budCleared(y, m); commit(ops, true); toast(`${i.name} 예산을 지웠어요 · '+ 예산 항목 추가'로 다시 넣을 수 있어요`); }

// 손가락으로 왼쪽으로 밀면 삭제: 조금 밀면 '삭제' 버튼, 절반 넘게 밀면 바로 삭제
function swipeDel(wrap, onDel){
  const row = wrap.querySelector('.sdel').nextElementSibling, BTN = 84;
  let x0 = null, y0 = 0, dx = 0, mode = null, open = false, moved = false;
  const set = (x, anim) => { row.style.transition = anim ? '' : 'none'; row.style.transform = x ? `translateX(${x}px)` : ''; if (x) wrap.classList.add('sw'); else if (anim) setTimeout(() => { if (!open && x0 == null) wrap.classList.remove('sw'); }, 220); else wrap.classList.remove('sw'); };
  const close = () => { open = false; set(0, true); };
  row.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; x0 = e.clientX; y0 = e.clientY; dx = open ? -BTN : 0; mode = null; moved = false; });
  row.addEventListener('pointermove', e => { if (x0 == null) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!mode){ if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; mode = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'; if (mode === 'h'){ moved = true; try { row.setPointerCapture(e.pointerId); } catch(_){} } }
    if (mode !== 'h') return;
    dx = Math.min(0, (open ? -BTN : 0) + mx); set(dx); });
  const end = () => { if (x0 == null) return; x0 = null;
    if (mode === 'h'){ const W = wrap.clientWidth;
      if (dx < -W * 0.5){ set(-W, true); wrap.classList.add('gone'); setTimeout(onDel, 200); }
      else if (dx < -40){ open = true; set(-BTN, true); } else close(); }
    mode = null; };
  row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
  row.addEventListener('click', e => { if (moved || open){ e.stopImmediatePropagation(); e.preventDefault(); if (!moved) close(); moved = false; } }, true);
  wrap.querySelector('.sdel').onclick = () => { haptic('medium'); wrap.classList.add('gone'); set(-wrap.clientWidth, true); setTimeout(onDel, 200); };
}

// 예산 참고 줄: 'OO 쓴 돈' (지난달 · 최근 N개월 평균 · 이번 달 지금까지)
function budRefRows(y, m, it, R, link){
  const now = perAmt(y, m, it);   // 예산과 같게 이 달 전체(앞날짜 거래 포함)
  return `<div class="fgrp"><span>${nm(it.name)} 쓴 돈</span></div><div class="frm">
    ${link ? `<button type="button" class="fr tap" id="biTx"><span class="fl">${m}월</span><span class="fv num">${money(now)}</span><i class="fc">›</i></button>` : frowInfo(`${m}월`, `<span class="num">${money(now)}</span>`)}
    ${frowInfo('지난달', R.last != null ? `<span class="num">${money(R.last)}</span>` : '<span class="ph">없음</span>')}
    ${R.avgN >= 2 ? frowInfo(`최근 ${R.avgN}개월 평균`, `<span class="num">${money(R.avg)}</span>`) : ''}
    ${R.repAmt && it.kind === '고정비' ? frowInfo('반복 거래', `<span class="num">매달 ${R.repDays.map(d => d >= 31 ? '말일' : d + '일').join('·')} ${money(R.repAmt)}</span>`) : ''}</div>`;
}
// 예산 항목 고르기 (두 칸): 왼쪽 고정비·변동비, 오른쪽 예산이 없는 항목 · 오른쪽 맨 위 '+ 항목'(위치는 왼쪽에서 고른 구분)
function budItemPicker(y, m, cur, onPick){
  let k = cur?.kind || '변동비';
  const P = pickSheet({title: '항목'});
  const draw = () => {
    const L = budAddable(y, m).filter(i => !isHidB(y, i.kind, i.name)), n = kk => L.filter(i => i.kind === kk).length;
    P.set(`<div class="pk2"><div class="pk2-l">${['고정비', '변동비'].map(kk => `<button type="button" data-k="${kk}"${kk === k ? ' class="on"' : ''}>${kk}<small>${n(kk)}개</small></button>`).join('')}</div>
      <div class="pk2-r"><button type="button" class="add" data-add="1">+ 항목</button>${L.filter(i => i.kind === k).map(i => `<button type="button" data-n="${esc(i.name)}"${cur && cur.kind === i.kind && cur.name === i.name ? ' class="on"' : ''}><span>${nm(i.name)}</span>${cur && cur.kind === i.kind && cur.name === i.name ? '<i>✓</i>' : ''}</button>`).join('')}</div></div>`);
    P.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; draw(); });
    P.body.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { P.close(); onPick(L.find(i => i.kind === k && i.name === b.dataset.n)); });
    P.body.querySelector('[data-add]').onclick = async () => { const r = await newItemPop(y, [k], k); if (!r) return; const it = (S.years[y].budget[m] || []).find(i => i.kind === r.kind && i.name === r.name); P.close(); if (it) onPick(it); };
  };
  draw();
}
// 예산 항목 하나 추가 (예산 탭 '+ 예산 항목 추가')
function openBudAdd(){
  const y = S.year, m = S.month.budget; if (!canEdit(y)) return toast(editNote(y));
  if (!budAddable(y, m).filter(i => !isHidB(y, i.kind, i.name)).length) return toast('모든 지출 항목에 예산이 있어요');
  let sel = null, amtTxt = null;
  const draw = () => {
    const R = sel ? budRef(y, m, sel) : null, sug = sel ? budSuggest(sel, R) : null;
    openEd(`<h4>예산 추가 <button class="ex" id="edX">취소</button></h4><div style="height:6px"></div>
      <div class="frm">${frowAmt('baAmt', '한 달 예산', amtTxt ?? (sug ? fmtWon(sug) : ''))}${frowTap('baItem', '항목', sel ? `${sel.kind} <em>· ${esc(sel.name)}</em>` : '<span class="ph">고르기</span>')}</div>
      ${sel ? budRefRows(y, m, sel, R) : ''}<button class="btn" id="edSave">추가</button>`);
    bindWon($('#baAmt'), () => { amtTxt = $('#baAmt').value; });
    $('#edX').onclick = closeEd;
    $('#baItem').onclick = () => budItemPicker(y, m, sel, it => { sel = it; amtTxt = null; draw(); });
    $('#edSave').onclick = () => { if (!sel) return toast('항목을 골라 주세요'); const v = parseWon($('#baAmt').value); if (!(v > 0)) return toast('금액을 넣어 주세요');
      closeEd(); commit(budOps(y, m, sel, v), true); toast(`${sel.name} 예산 ${money(v)}을 추가했어요`); };
  };
  draw();
  if (!sel) setTimeout(() => $('#baItem')?.click(), 360);
}
// 예산 항목 하나 고치기: 금액 바꾸기(이번 달~12월), 예산 빼기. 이번 달 거래는 참고 줄에서
function openBudItem(m, idx){
  const y = S.year, it = (S.years[y].budget[m] || [])[idx]; if (!it) return;
  const R = budRef(y, m, it);
  openEd(`<h4>${nm(it.name)} 예산 <button class="ex" id="edX">닫기</button></h4><div style="height:6px"></div>
    <div class="frm">${frowAmt('biAmt', '한 달 예산', it.bud ? fmtWon(it.bud) : '')}${frowInfo('항목', `${it.kind} <em>· ${esc(it.name)}</em>`)}</div>
    ${budRefRows(y, m, it, R, true)}
    <button class="dtxt" id="biDrop">예산 빼기</button><button class="btn" id="edSave">저장</button>`);
  bindWon($('#biAmt'));
  $('#edX').onclick = closeEd;
  $('#edSave').onclick = () => { const v = parseWon($('#biAmt').value); if (!(v > 0)) return toast('금액을 넣어 주세요');
    if (v === it.bud) return closeEd();
    closeEd(); commit(budOps(y, m, it, v), true); toast(`${it.name} 예산을 ${money(v)}으로 바꿨어요`); };
  $('#biDrop').onclick = () => { closeEd(); budDrop(y, m, it); };
  $('#biTx').onclick = () => openItemTx(m, idx, () => openBudItem(m, idx));   // 거래 목록에서 뒤로 가면 이 화면으로
}
// 예산 편집: 위 카드(합계 · 지난달 실제 지출 · 빠르게 채우기), 고정비·변동비 줄(이름 + 작은 지난달·평균, 오른쪽 금액), 밀어서 빼기, '+ 예산 추가'
function openBudEdit(){
  const y = S.year, m = S.month.budget, Y = S.years[y]; if (!canEdit(y)) return toast(editNote(y));
  const items = (Y.budget[m] || []).filter(i => EXP_KINDS.includes(i.kind) && (i.bud > 0 || !isHidB(y, i.kind, i.name)));
  const ref = items.map(i => budRef(y, m, i));
  const ed = items.map((i, x) => { const rep = !(i.bud > 0) && i.kind === '고정비' && !!ref[x].repAmt, v = i.bud > 0 ? i.bud : rep ? ref[x].repAmt : null; return {v, rep, on: v > 0}; });
  const prevSpent = (() => { const [pm, py] = wrapYM(m - 1, y); return S.years[py]?.txMode && pMonth(pm, py).has ? pMonth(pm, py).expense : null; })();
  const fillV = (how, i, R) => i.kind === '고정비' && R.repAmt && how !== 'pbud' ? R.repAmt : how === 'last' ? budUp(R.last) : how === 'avg' ? budUp(R.avg) : R.pbud;
  const fill = how => { items.forEach((i, x) => { const R = ref[x], v = fillV(how, i, R);
      if (v > 0) ed[x] = {v, rep: i.kind === '고정비' && R.repAmt && how !== 'pbud', on: true}; else if (how === 'pbud') ed[x] = {v: null, rep: false, on: false}; }); draw(); };
  const fillSum = how => items.reduce((a, i, x) => a + (fillV(how, i, ref[x]) || 0), 0);
  const total = () => ed.reduce((a, e) => a + (e.on && e.v > 0 ? e.v : 0), 0);
  let focusX = null;
  const quick = () => {
    const O = [['last', '지난달 지출로', ref.some(R => R.last != null)], ['avg', '3개월 평균으로', ref.some(R => R.avgN >= 2)], ['pbud', '지난달 예산대로', ref.some(R => R.pbud != null)]].filter(o => o[2]);
    if (!O.length) return toast('지난 기록이 없어 채울 값이 없어요');
    let pick = O[0][0];
    const P = pickSheet({title: '빠르게 채우기'});
    const d2 = () => { P.set(O.map(([k, l]) => `<button type="button" class="pli${k === pick ? ' on' : ''}" data-f="${k}"><span>${l}<small class="num">합계 ${won(fillSum(k))}</small></span><i>✓</i></button>`).join('') + '<button type="button" class="btn" id="qfGo">채우기</button>');
      P.body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { pick = b.dataset.f; d2(); });
      P.body.querySelector('#qfGo').onclick = () => { P.close(); fill(pick); }; };
    d2();
  };
  const draw = () => {
    const sc = $('#ed').scrollTop, tot = total(), off = items.filter((_, x) => !ed[x].on);
    openEd(`<h4>${m}월 예산 <button class="ex" id="edX">닫기</button></h4>
      <section class="card btop2"><div class="r"><div><div class="lab">지출 예산 합계</div><div class="v num" id="bdTot">${tot ? won(tot) : '0원'}</div></div>${prevSpent != null ? `<div class="p"><span>지난달 실제 지출</span><b class="num">${won(prevSpent)}</b></div>` : ''}</div>
        <button type="button" class="qf" id="bdQuick">빠르게 채우기</button></section>
      ${['고정비', '변동비'].map(k => { const L = items.filter(i => i.kind === k && ed[items.indexOf(i)].on); if (!L.length) return '';
        const sum = L.reduce((a, i) => { const e = ed[items.indexOf(i)]; return a + (e.v > 0 ? e.v : 0); }, 0);
        return `<div class="fgrp"><span>${k}</span><span class="num" data-gs="${k}">${won(sum)}</span></div><div class="frm">` + L.map(i => { const x = items.indexOf(i), e = ed[x], R = ref[x], h = [R.last != null ? `지난달 ${shortAmt(R.last)}` : '', R.avgN >= 2 ? `평균 ${shortAmt(R.avg)}` : ''].filter(Boolean).join(' · ');
          return `<div class="swrap ber-w fwrap"><button class="sdel" aria-label="${esc(i.name)} 빼기"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg></button><label class="fr famt bre"><span class="fl"><b>${nm(i.name)}</b>${h ? `<span class="fsub">${esc(h)}</span>` : ''}</span><input class="bin${e.rep ? ' rep' : ''}" data-x="${x}" inputmode="numeric" placeholder="금액" value="${e.v ? fmtWon(e.v) : ''}"></label></div>`; }).join('') + '</div>'; }).join('')}
      ${off.length ? '<button type="button" class="addrow2" id="bdAdd">+ 예산 추가</button>' : ''}
      <div class="ebar"><div class="t"></div><button class="btn" id="edSave">저장</button></div>`, {tall: true});
    $('#ed').scrollTop = sc;
    const upd = () => { const t = total(); $('#bdTot').textContent = t ? won(t) : '0원';
      // 고정비·변동비 소계도 함께 바꿔요
      $('#ed').querySelectorAll('[data-gs]').forEach(el => { const k = el.dataset.gs; el.textContent = won(items.reduce((a, i, x) => a + (i.kind === k && ed[x].on && ed[x].v > 0 ? ed[x].v : 0), 0)); }); };
    $('#ed').querySelectorAll('.bin').forEach(inp => bindWon(inp, v => { const x = +inp.dataset.x; ed[x] = {v: Number.isNaN(v) ? NaN : v, rep: false, on: true}; inp.classList.remove('rep'); upd(); }));
    $('#ed').querySelectorAll('.ber-w').forEach(w => { const x = +w.querySelector('.bin').dataset.x; swipeDel(w, () => { ed[x] = {v: null, rep: false, on: false}; draw(); }); });
    if ($('#bdAdd')) $('#bdAdd').onclick = () => {
      const P = pickSheet({title: '예산 추가', html: ['고정비', '변동비'].map(k => { const L = off.filter(i => i.kind === k); return L.length ? `<div class="fgrp" style="margin:12px 20px 4px">${k}</div>` + L.map(i => `<button type="button" class="pli" data-x="${items.indexOf(i)}"><span>${nm(i.name)}</span><i>+</i></button>`).join('') : ''; }).join('')});
      P.body.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const x = +b.dataset.x; P.close(); ed[x] = {v: budSuggest(items[x], ref[x]), rep: false, on: true}; focusX = x; draw(); }); };
    if (focusX != null){ const f = $('#ed').querySelector(`.bin[data-x="${focusX}"]`); focusX = null; if (f){ f.scrollIntoView({block: 'center'}); f.focus(); } }
    $('#bdQuick').onclick = quick;
    $('#edX').onclick = closeEd;
    $('#edSave').onclick = () => {
      if (ed.some(e => e.on && Number.isNaN(e.v))) return toast('예산은 숫자로 넣어 주세요');
      const ops = items.flatMap((i, x) => budOps(y, m, i, ed[x].on && ed[x].v > 0 ? ed[x].v : null));
      closeEd(); if (!ops.length) return toast('바뀐 내용이 없어요');
      if (ops.some(o => o.bud == null)) budCleared(y, m);
      S.bview = 'bud'; LS.set('bview', 'bud'); commit(ops);
    };
  };
  draw();
}

/* 통계 */
function statInto(host){
  // 기간(한 달 기준)의 몇 번째 날인지로 비교해요: 달력 달이면 날짜와 같아요
  const y = S.year, m = S.month.budget, R = perRange(y, m), T = perTx(y, m), t0 = today0();
  const [pm, py] = wrapYM(m - 1, y), PR = perRange(py, pm), ix = (Q, t) => Math.round((t._dt - Q.s) / 864e5) + 1;
  const cur = inRange(R, t0), cutDay = cur ? ix(R, {_dt: t0}) : 99;
  const E = T.filter(t => EXP_KINDS.includes(t.kind)), PT = S.years[py]?.txMode ? perTx(py, pm) : null, PE = PT && PT.some(t => EXP_KINDS.includes(t.kind)) ? PT.filter(t => EXP_KINDS.includes(t.kind)) : null;
  let html = '';
  if (!E.length || !host) return;
  const tot = E.reduce((a, t) => a + t.amt, 0), by = {};
  for (const t of E){ const k = groupKey(t); (by[k] = by[k] || {n: k, item: t.name, a: 0, c: 0}).a += t.amt; by[k].c++; }
  const G = Object.values(by).sort((a, z) => z.a - a.a), top = G.slice(0, 7), rest = G.slice(7).reduce((a, g) => a + g.a, 0);
  if (rest) top.push({n: '그 외', a: rest});
  // 지난달 같은 날까지와 비교
  const pIn = PE ? PE.filter(t => ix(PR, t) <= cutDay) : null, pTot = pIn ? pIn.reduce((a, t) => a + t.amt, 0) : null;
  const diff = pTot != null ? tot - pTot : null;
  html += `<section class="card"><h3>어디에 썼나 <small>지출 ${money(tot)} · ${E.length}건</small></h3>
    <div class="donut"><canvas id="cSub"></canvas><div class="center"><div><b class="num" style="font-size:18px">${money(tot)}</b><span>${m}월 지출</span></div></div></div>
    <div class="legend">${top.map((g, k) => `<div class="lg"><i class="dot" style="background:${PALETTE[k % PALETTE.length]}"></i><span class="n">${esc(g.n)}${g.item && g.item !== g.n ? ` <span class="muted" style="font-size:12px">${esc(g.item)}</span>` : ''}</span><span class="p num">${pctPlain(g.a / tot, 0)}</span><span class="a num">${money(g.a)}</span></div>`).join('')}</div></section>`;
  html += `<section class="card"><h3>누적 지출 ${diff != null ? `<small>지난달 ${cur ? '같은 날보다' : '보다'} <b class="${dir(diff)}">${signed(diff)}</b></small>` : ''}</h3><div class="chart" style="height:180px"><canvas id="cCum"></canvas></div></section>`;
  // 달라진 점
  const ins = [];
  if (diff != null && pTot > 0) ins.push(`${cur ? `오늘(${t0.getDate()}일)까지` : '이번 달'} 지출이 지난달${cur ? ' 같은 날' : ''}보다 <b>${money(Math.abs(diff))} ${diff > 0 ? '많아요' : '적어요'}</b> (${pct(diff / pTot, 0)}).`);
  if (pIn && pIn.length){ const pb = {}; for (const t of pIn) pb[groupKey(t)] = (pb[groupKey(t)] || 0) + t.amt;
    const ch = [...new Set([...Object.keys(by), ...Object.keys(pb)])].map(k => ({k, d: (by[k]?.a || 0) - (pb[k] || 0), p: pb[k] || 0})).sort((a, z) => z.d - a.d);
    const up = ch[0], dn = ch.at(-1);
    if (up && up.d > 0) ins.push(`<b>${esc(up.k)}</b> 지출이 ${money(up.d)} 늘었어요${up.p ? ` (${pct(up.d / up.p, 0)})` : ' (지난달엔 없었어요)'}.`);
    if (dn && dn.d < 0) ins.push(`<b>${esc(dn.k)}</b>${josa(dn.k, '은', '는')} ${money(-dn.d)} 줄었어요.`); }
  const wd = Array(7).fill(0); for (const t of E) wd[t._dt.getDay()] += t.amt;
  const wmax = wd.indexOf(Math.max(...wd)); ins.push(`가장 많이 쓴 요일은 <b>${WD[wmax]}요일</b>이에요 (${money(wd[wmax])}).`);
  const big = [...E].sort((a, z) => z.amt - a.amt)[0]; ins.push(`가장 큰 지출은 ${R.cal ? '' : big._m + '월 '}${big.d}일 <b>${esc(big.memo && big.memo !== '반복' ? big.memo : groupKey(big))}</b> ${money(big.amt)}이에요.`);
  html += `<section class="card"><h3>달라진 점</h3><ul class="ins">${ins.map(s => `<li>${s}</li>`).join('')}</ul></section>`;
  host.innerHTML = html;
  donut('cSub', top.map(g => g.n), top.map(g => g.a), top.map((_, k) => PALETTE[k % PALETTE.length]));
  const n = R.n, cum = (arr, Q) => { const o = Array(40).fill(0); for (const t of arr){ const k = ix(Q, t); if (k >= 1 && k < 40) o[k] += t.amt; } let s = 0; return Array.from({length: Math.min(Q.n, 39)}, (_, i) => (s += o[i + 1])); };
  const a = cum(E, R).map((v, i) => i + 1 <= cutDay ? v : null), ds = [{label: `${m}월`, data: a, borderColor: css('--up'), backgroundColor: css('--up'), borderWidth: 2.5, pointRadius: 0, tension: .25, spanGaps: false}];
  if (PE) ds.push({label: `${wrapYM(m - 1, y)[0]}월`, data: cum(PE, PR), borderColor: css('--faint'), borderDash: [4, 3], borderWidth: 2, pointRadius: 0, tension: .25});
  mk('cCum', {type: 'line', data: {labels: Array.from({length: n}, (_, i) => addD(R.s, i).getDate()), datasets: ds},
    options: {interaction: {mode: 'index', intersect: false}, plugins: {legend: {display: !!PE, position: 'bottom', labels: {boxWidth: 12, boxHeight: 2}}, tooltip: {...baseTip, ...tipWon, callbacks: {title: c => c[0].label + '일', label: tipWon.callbacks.label}}},
      scales: {x: {grid: {display: false}, border: {display: false}, ticks: {maxTicksLimit: 7, maxRotation: 0}}, y: scaleWon()}}});
}

/* 거래 입력 / 고치기 */
// 입력 구분(mode): 0 지출(고정비·변동비) · 1 수입 · 2 저축
const kindMode = k => k === '수입' ? 1 : k === '저축' ? 2 : 0;
// 고르기 목록에 보이는 항목 (지운 항목은 숨겨요)
// side: 'p'·'s'면 그쪽 시트 항목만 (보기와 상관없이 S.yAll에서), 없으면 지금 보기의 항목
function itemsFor(y, m, mode, side){ return ((side ? S.yAll : S.years)[y]?.budget?.[m] || []).filter(i => (mode === 1 || mode === true ? i.kind === '수입' : mode === 2 ? i.kind === '저축' : EXP_KINDS.includes(i.kind)) && !isHidB(y, i.kind, i.name) && (!side || sideOf(i.name) === side)); }
const modeSeg = (id, mode) => segH(id, [[0, '지출'], [1, '수입'], [2, '저축']], mode);
function usage(y){ const c = {}; for (const L of Object.values(S.years[y]?.tx || {})) for (const t of L) if (!t.skip){ c[t.kind + '|' + t.name] = (c[t.kind + '|' + t.name] || 0) + 1; c['s|' + t.name + '|' + t.sub] = (c['s|' + t.name + '|' + t.sub] || 0) + 1; c['p|' + t.pay] = (c['p|' + t.pay] || 0) + 1; } return c; }
const itemLabel = (name, sub) => name ? `${nm(name)}${sub ? ` <em>· ${esc(sub)}</em>` : ''}` : '<span class="ph">고르기</span>';
const subClean = s => pClean(String(s || '')).trim().replace(/[,|]/g, ' ').slice(0, 30);
const nameClean = s => pClean(String(s || '')).trim().replace(/\|/g, ' ').slice(0, 30);
// 새 항목 (가운데 팝업): kinds = 고를 수 있는 위치(하나면 고정). → {kind, name} 또는 null
async function newItemPop(y, kinds, kind0, side0, lockSide){
  const fixed = kinds.length === 1;
  const r = await popForm({title: '새 항목', ok: '추가',
    body: (kinds.length && !(fixed && ['수입', '저축'].includes(kinds[0])) ? pfLab('위치') + (fixed ? fixBox(kinds[0]) : segH('niKind', kinds.map(k => [k, k]), kind0 || kinds[0])) : '') + (lockSide ? '' : pSegH(y, side0)) + pfLab('항목명') + pfName('niName', '', '예: 반려동물'),
    onOk: el => { const name = pName(nameClean(el.querySelector('#niName').value), lockSide ? side0 === 'p' : pSide(el, y)), kind = fixed ? kinds[0] : segVal(el, 'niKind');
      if (!name) return toast('항목명을 넣어 주세요');
      const ex = Object.values(S.yAll[y].budget || {}).some(L => (L || []).some(i => i.kind === kind && i.name === name));
      if (ex && !isHidB(y, kind, name)) return toast('같은 이름의 항목이 이미 있어요');
      return {kind, name, ex}; }});
  if (!r) return null;
  hideB(y, r.kind, r.name, false);   // 지웠던 항목이면 다시 보여요
  // 없는 달에 줄을 넣어요 (지웠던 항목은 거래가 없던 달에서 빠져 있어요). 이미 있는 달은 그대로
  const miss = Array.from({length: 12}, (_, i) => i + 1).filter(mm => !(S.yAll[y].budget[mm] || []).some(i => i.kind === r.kind && i.name === r.name));
  if (miss.length) commit([{t: 'addB', y, kind: r.kind, name: r.name, months: miss}]);
  return r;
}
// 새 세부분류 (가운데 팝업) → 이름 또는 null
async function newSubPop(kind, name, subs){
  return popForm({title: '새 세부분류', ok: '추가', body: pfLab('위치') + fixBox(`${kind} › ${name}`) + pfLab('세부분류명') + pfName('nsName', '', '예: 점심'),
    onOk: el => { const s = subClean(el.querySelector('#nsName').value); if (!s) return toast('세부분류명을 넣어 주세요'); if ((subs || []).includes(s)) return toast('이미 있는 세부분류예요'); return s; }});
}
// 항목 고르기 (두 칸): 왼쪽 항목(자주 쓴 순서 · 작은 구분), 오른쪽 세부분류. onPick({kind, name, sub, newSub})
function itemPicker({y, m, mode, cur, U, onPick, kinds, side}){
  let act = {kind: cur.kind, name: cur.name}, picked = false;
  const P = pickSheet({title: '항목', cls: 'pk2s'});
  const draw = () => {
    const its = itemsFor(y, m, mode, side).slice().sort((a, z) => (U[z.kind + '|' + z.name] || 0) - (U[a.kind + '|' + a.name] || 0));
    if (!its.some(i => i.kind === act.kind && i.name === act.name)){ const f = its[0]; act = f ? {kind: f.kind, name: f.name} : {kind: null, name: null}; }
    const it = its.find(i => i.kind === act.kind && i.name === act.name);
    const subs = (it?.subs || []).slice().sort((a, z) => (U['s|' + act.name + '|' + z] || 0) - (U['s|' + act.name + '|' + a] || 0));
    if (cur.sub && act.name === cur.name && act.kind === cur.kind && !subs.includes(cur.sub)) subs.unshift(cur.sub);
    const curSub = act.name === cur.name && act.kind === cur.kind ? cur.sub : '';
    P.set(`<div class="pk2"><div class="pk2-l"><button type="button" class="add" data-add="1">+ 항목</button>${its.map(i => `<button type="button" data-k="${esc(i.kind + '|' + i.name)}"${i === it ? ' class="on"' : ''}>${nm(i.name)}<small>${i.kind}</small></button>`).join('')}</div>
      <div class="pk2-r">${it ? subs.map(s => `<button type="button" data-s="${esc(s)}"${s === curSub ? ' class="on"' : ''}><span>${esc(s)}</span>${s === curSub ? '<i>✓</i>' : ''}</button>`).join('') + `<button type="button" class="add" data-sadd="1">+ 세부분류</button>` : '<div class="em">항목이 없어요</div>'}</div></div>`);
    P.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const [k, ...n] = b.dataset.k.split('|'); act = {kind: k, name: n.join('|')};
      const i2 = its.find(i => i.kind === act.kind && i.name === act.name); if (!(i2?.subs || []).length){ pick(act.kind, act.name, ''); return; } draw(); });
    P.body.querySelectorAll('[data-s]').forEach(b => b.onclick = () => pick(act.kind, act.name, b.dataset.s === curSub ? '' : b.dataset.s));
    P.body.querySelector('[data-add]').onclick = async () => { const r = await newItemPop(y, kinds || (mode === 1 ? ['수입'] : mode === 2 ? ['저축'] : ['고정비', '변동비']), act.kind, side, !!side); if (!r) return; act = {kind: r.kind, name: r.name}; cur = {...cur, ...act, sub: ''};
      // 세부분류가 없는 새 항목은 바로 고르고 창을 닫아요 (다시 살린 항목처럼 세부분류가 있으면 열어 둬서 고를 수 있게)
      const i3 = itemsFor(y, m, mode, side).find(i => i.kind === act.kind && i.name === act.name); if (!(i3?.subs || []).length) return pick(act.kind, act.name, '');
      onPick({...act, sub: '', keep: true}); draw(); };
    const sa = P.body.querySelector('[data-sadd]'); if (sa) sa.onclick = async () => { const s = await newSubPop(act.kind, act.name, subs); if (s) pick(act.kind, act.name, s, true); };
  };
  const pick = (kind, name, sub, isNew) => { picked = true; P.close(); onPick({kind, name, sub, newSub: isNew ? sub : null}); };
  draw();
  return P;
}
// 결제수단 고르기
function payPicker(cur, onPick){
  const opts = [...PAY_OPTS, ...(cur && !PAY_OPTS.includes(cur) ? [cur] : [])];
  const P = pickSheet({title: '결제수단', html: opts.map(p => `<button type="button" class="pli${p === cur ? ' on' : ''}" data-p="${esc(p)}"><span>${esc(p)}</span><i>✓</i></button>`).join('')});
  P.body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { P.close(); onPick(b.dataset.p === cur ? '' : b.dataset.p); });
}
// at = 거래가 있는 실제 달 {y, m} (없으면 지금 보는 기간에서 고른 날짜의 달)
function editTx(id, presetDay, at){
  const sd = at ? null : selDate(S.year, S.month.budget);
  const y = at ? at.y : sd.getFullYear(); if (!canEdit(y)) return toast(editNote(y));
  const m0 = at ? at.m : sd.getMonth() + 1, Y = S.years[y], old = id ? (Y.tx[m0] || []).find(t => t.id === id) : null;
  if (id && !old) return;
  const U = usage(y);
  // 개인 시트가 있으면 거래마다 공유/나만 쪽이 있어요. 고친 거래의 쪽을 바꾸면 '옮기기'로 저장해요 (personal.js)
  const hasPs = S.meta.source === 'google' && !!gfileOf(y, 'p'), side0 = old ? sideOf(old.name) : S.scope === 'p' ? 'p' : 's';
  const sideRow = hasPs && (!old || mvOk(y));
  const st = old ? {mode: kindMode(old.kind), amt: old.amt, kind: old.kind, name: old.name, sub: old.sub, m: m0, d: old.d, pay: old.pay, memo: old.memo === '반복' ? '' : old.memo}
    : {mode: 0, amt: null, kind: null, name: null, sub: '', m: m0, d: presetDay || (sd ? sd.getDate() : 1), pay: '', memo: '', rep: false};
  st.side = hasPs ? side0 : null;
  const favPay = PAY_OPTS.filter(p => !S.payOff.includes(p)).sort((a, z) => (U['p|' + z] || 0) - (U['p|' + a] || 0)).find(p => U['p|' + p]) || '';
  if (!old) st.pay = favPay;
  const pad = n => String(n).padStart(2, '0');
  const defItem = () => { const its = itemsFor(y, st.m, st.mode, st.side).slice().sort((a, z) => (U[z.kind + '|' + z.name] || 0) - (U[a.kind + '|' + a.name] || 0));
    if (st.mk && st.name && sideOf(st.name) === st.side) return;   // 반대쪽에 없어서 저장할 때 만들 항목 (옮기기)
    if (!st.name || !(S.yAll[y].budget[st.m] || []).some(i => i.kind === st.kind && i.name === st.name) || kindMode(st.kind) !== st.mode || (st.side && sideOf(st.name) !== st.side)){ const f = its[0]; st.kind = f?.kind; st.name = f?.name; st.sub = ''; } };
  // 처음 연 때와 달라졌는지 (뒤로 가면 '저장하지 않고 나갈까요?')
  const snapTx = () => JSON.stringify([st.side, st.amt ?? null, st.kind, st.name, st.sub || '', st.m, st.d, st.pay || '', st.memo || '', !!st.rep]);
  let keepNow = () => {}, init = null;
  const dirtyTx = () => { keepNow(); return init != null && snapTx() !== init; };
  const draw = () => {
    defItem(); if (init == null) init = snapTx();
    const amtV = st.amtTxt ?? (st.amt ? fmtWon(st.amt) : '');
    openEd(`<h4>${old ? '거래 고치기' : '거래 추가'} <button class="ex" id="edX">취소</button></h4><div style="height:6px"></div>
      ${modeSeg('txKind', st.mode)}
      <div class="frm">${frowAmt('txAmt', '금액', amtV)}
        ${sideRow ? `<div class="fr mvrow"><span class="fl">시트</span>${segH('txSide', [['s', '공유'], ['p', '나만']], st.side)}</div>` : ''}
        ${frowTap('txItemB', '항목', itemLabel(st.name, st.sub))}
        ${st.mode ? '' : frowTap('txPayB', '결제수단', st.pay ? esc(st.pay) : '<span class="ph">선택 안 함</span>')}
        <label class="fr"><span class="fl">날짜</span><input type="date" id="txDate" class="fin" min="${y}-01-01" max="${y}-12-31" value="${y}-${pad(st.m)}-${pad(st.d)}"></label>
        ${frowIn('txMemo', '메모', st.memo)}
        ${old ? '' : `<label class="fr"><span class="fl">매달 반복<span class="fsub" id="txRepNote">${repSpan(y, st.m, st.d)}</span></span><input type="checkbox" class="tgl" id="txRep"${st.rep ? ' checked' : ''}></label>`}</div>
      <div class="fhint" id="txHint"></div>
      ${old ? '<button class="dtxt" id="txDel">거래 삭제</button>' : ''}<button class="btn" id="edSave">저장</button>`, {dirty: dirtyTx});
    const inp = $('#txAmt'), hint = v => $('#txHint').textContent = v == null ? '' : isNaN(v) ? '숫자만 넣어 주세요 (예: 1.2만)' : fmtWon(v) === inp.value.replace(/\s/g, '') ? '' : '= ' + fmtWon(v) + '원';
    bindWon(inp, hint); hint(parseWon(inp.value));
    if (!old && !st.drawn) setTimeout(() => inp.focus({preventScroll: true}), 340);
    st.drawn = true;
    const keep = () => { st.amtTxt = inp.value; st.amt = parseWon(inp.value); st.memo = $('#txMemo').value.trim(); if ($('#txRep')) st.rep = $('#txRep').checked;
      const dv = $('#txDate').value.split('-'); if (dv.length === 3 && +dv[0] === y){ st.m = +dv[1]; st.d = +dv[2]; } };
    keepNow = () => { if ($('#txAmt') === inp) keep(); };
    $('#txKind').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.mode === +b.dataset.v) return; st.mode = +b.dataset.v; st.name = null; st.mk = false; st.pay = st.mode ? '' : (st.pay || favPay); draw(); });
    const openPick = () => itemPicker({y, m: st.m, mode: st.mode, side: st.side, cur: {kind: st.kind, name: st.name, sub: st.sub}, U, onPick: r => { st.mk = false; st.kind = r.kind; st.name = r.name; st.sub = r.sub; if (r.newSub) st.newSub = r.newSub; if (!r.keep) draw(); else $('#txItemB .fv').innerHTML = itemLabel(st.name, st.sub); }});
    $('#txItemB').onclick = () => { keep(); openPick(); };
    // 시트(공유/나만) 바꾸기: 항목은 그대로 두고 그쪽의 같은 이름 항목으로 (없으면 저장할 때 만들어요). 새 거래는 그쪽 항목에서 골라요
    if ($('#txSide')) $('#txSide').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.side === b.dataset.v) return; st.side = b.dataset.v;
      const its = itemsFor(y, st.m, st.mode, st.side), base = pOff(st.name), hit = its.find(i => pOff(i.name) === base && i.kind === st.kind) || its.find(i => pOff(i.name) === base);
      if (hit){ st.mk = false; st.kind = hit.kind; st.name = hit.name; draw(); }
      else if (old && st.name){ st.mk = true; st.name = pName(base, st.side === 'p'); draw(); }
      else { st.mk = false; st.name = null; st.sub = ''; draw(); openPick(); } });
    if ($('#txPayB')) $('#txPayB').onclick = () => { keep(); payPicker(st.pay, p => { st.pay = p; draw(); }); };
    $('#txDate').onchange = () => { const pm = st.m; keep(); if (st.m !== pm) draw(); else if ($('#txRepNote')) $('#txRepNote').textContent = repSpan(y, st.m, st.d); };
    if (at?.onBack){ $('#edX').textContent = '뒤로'; $('#edX').onclick = at.onBack; } else $('#edX').onclick = closeEd;   // 검색·항목 거래 목록에서 열었으면 뒤로 가면 그 화면으로
    $('#edSave').onclick = () => { keep(); saveTx(); };
    if (old) $('#txDel').onclick = async () => { if (!(await ask('', {title: '이 거래를 삭제할까요?', ok: '삭제'}))) return; closeEd();
      commit([old.id.startsWith('R') ? {t: 'tx', y, m: m0, act: 'set', tx: {...old, amt: 0, skip: true, memo: '건너뜀'}} : {t: 'tx', y, m: m0, act: 'del', tx: {id: old.id}}]); };
  };
  const saveTx = async () => {
    const YA = S.yAll[y];   // 반복 거래 목록·세부분류는 보기와 상관없이 전체에서 (보기 사본으로 쓰면 다른 쪽 반복 거래가 지워져요)
    if (st.amt == null || Number.isNaN(st.amt) || st.amt <= 0) return toast('금액을 넣어 주세요');
    if (!st.name) return toast('항목을 골라 주세요');
    if (!st.m || !st.d || st.d > daysIn(y, st.m)) return toast('날짜를 확인해 주세요');
    const ops = [], tx = {id: old ? old.id : newTxId(), d: st.d, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : st.pay, memo: st.memo, skip: false};
    if (st.newSub && st.sub === st.newSub) for (let mm = st.m; mm <= 12; mm++){ const it = findBudget(YA, mm, st.kind, st.name, 0);
      if (it && !(it.subs || []).includes(st.sub)) ops.push({t: 'cat', y, m: mm, kind: st.kind, name: st.name, subs: [...(it.subs || []), st.sub], bud: it.bud ?? null}); }
    if (st.rep){ const rep = {day: st.d, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : st.pay, memo: st.memo};
      tx.id = repId(rep); if (!tx.memo) tx.memo = '반복';
      for (let mm = st.m; mm <= 12; mm++){ const L = (YA.reps[mm] || []).filter(r => repId(r) !== tx.id); ops.push({t: 'reps', y, m: mm, reps: [...L, rep]}); } }
    // 공유 ↔ 나만으로 바꿨으면 옮기기: 들어갈 시트에 먼저 쓰고 원래 시트에서 지워요 (personal.js mvPair)
    const moved = old && sideOf(old.name) !== sideOf(st.name);
    const to = sideOf(st.name), T = moved ? mvTarget(y, [st.m], st.kind, st.name, to) : null;
    if (moved){
      if (to === 's' && !(await ask('', {title: mvAsk(T, 1), ok: '옮기기'}))) return;
      mvEnsure(y, T);   // 반대쪽에 항목이 없으면 같은 이름으로 만들어요
      ops.length = 0; ops.push(...mvSubOps(y, st.m, st.kind, st.name, [st.sub]), ...mvPair(y, m0, old, st.m, tx));
    } else {
      if (old && st.m !== m0) ops.push({t: 'tx', y, m: m0, act: 'del', tx: {id: old.id}});
      ops.push({t: 'tx', y, m: st.m, act: 'set', tx});
    }
    const lb = perLabel(D0(y, st.m, st.d));   // 저장한 날짜가 들어가는 기간으로 가요
    closeEd(); if (lb.y !== S.year) setYear(lb.y); S.month.budget = lb.m; S.sel = {y, m: st.m, d: st.d};
    if (!st.mode && !moved) S.saveNote = () => budNote(lb.y, lb.m, st.kind, st.name);
    if (moved){ commit(ops, true); toast(mvDone(T, to, 1)); return; }
    commit(ops); if (st.rep) applyReps();   // 매달 반복: 다음 달부터의 거래도 미리 넣어요
  };
  draw();
}

/* 반복 거래 관리 */
function openReps(){
  const y = S.year, m = S.month.budget, Y = S.years[y]; if (!canEdit(y)) return toast(editNote(y));
  const L = Y.reps[m] || [];
  openEd(`<h4>반복 거래 <button class="ex" id="edX">닫기</button></h4>
    ${KINDS.map(k => { const R = L.filter(r => r.kind === k); return R.length ? `<div class="ecard"><div class="etitle">${k}</div>${R.map(r => `<div class="row tap" data-ri="${L.indexOf(r)}"><div class="n">${esc(r.memo || r.sub || r.name)}<small>${nm(r.name)}${r.sub ? ' › ' + esc(r.sub) : ''} · ${repDayTxt(r.day)}${r.pay ? ' · ' + esc(r.pay) : ''}</small></div><div class="a num">${r.amt == null ? '금액 없음' : fmtWon(r.amt)}</div></div>`).join('')}</div>` : ''; }).join('') || ''}
    <button class="btn" id="rpAdd">+ 반복 거래 추가</button>`, {tall: L.length > 4});
  $('#edX').onclick = closeEd; $('#rpAdd').onclick = () => editRep(null);
  $('#ed').querySelectorAll('[data-ri]').forEach(el => el.onclick = () => editRep(+el.dataset.ri));
}
// 반복 날짜: 1~28일 + 말일(31로 저장 · 그 달 마지막 날에 들어가요). 예전에 고른 29·30일은 그대로 써요
const repDayTxt = d => d >= 31 ? '매달 말일' : `매달 ${d}일`;
// 매달 반복 안내: 다음 해 시트가 있으면 다음 해까지 이어져요
function repSpan(y, m, d){ const next = typeof nyNextOk === 'function' && nyNextOk(y);
  return `매달 ${d}일, ${next ? `${m}월부터 내년까지` : m < 12 ? `${m}~12월` : '올해는 12월만'}`; }
function repDayPicker(cur, onPick){
  const P = pickSheet({title: '반복 날짜', html: `<div class="dgrid num">${Array.from({length: 28}, (_, i) => `<button type="button" data-d="${i + 1}"${i + 1 === cur ? ' class="on"' : ''}>${i + 1}</button>`).join('')}${cur === 29 || cur === 30 ? `<button type="button" data-d="${cur}" class="on">${cur}</button>` : ''}<button type="button" class="last${cur >= 31 ? ' on' : ''}" data-d="31">말일</button></div>`});
  P.body.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { P.close(); onPick(+b.dataset.d); });
}
function editRep(ri, direct){
  const y = S.year, m = S.month.budget, Y = S.years[y], old = ri != null ? (Y.reps[m] || [])[ri] : null;
  const st = old ? {...old, mode: kindMode(old.kind)} : {mode: 0, day: 1, kind: null, name: null, sub: '', amt: null, pay: '', memo: ''};
  const U = usage(y);
  const draw = () => {
    const its = itemsFor(y, m, st.mode);
    if (!(S.years[y].budget[m] || []).some(i => i.kind === st.kind && i.name === st.name) || kindMode(st.kind) !== st.mode){ st.kind = its[0]?.kind; st.name = its[0]?.name; st.sub = ''; }
    const amtV = st.amtTxt ?? (st.amt != null ? fmtWon(st.amt) : '');
    const nRep = (Y.reps[m] || []).length;
    openEd(`<h4>${old ? '반복 거래 고치기' : '반복 거래 추가'} <button class="ex" id="edX">취소</button></h4>
      ${!old && nRep ? `<button class="elink" id="rpList">등록된 반복 거래 ${nRep}개 보기 ›</button>` : '<div style="height:6px"></div>'}
      ${modeSeg('rpKind', st.mode)}
      <div class="frm">${frowAmt('rpAmt', '금액', amtV)}
        ${frowTap('rpItemB', '항목', itemLabel(st.name, st.sub))}
        ${st.mode ? '' : frowTap('rpPayB', '결제수단', st.pay ? esc(st.pay) : '<span class="ph">선택 안 함</span>')}
        ${frowTap('rpDayB', '날짜', repDayTxt(st.day))}<input type="hidden" id="rpDay" value="${st.day}">
        ${frowIn('rpMemo', '이름', st.memo || '', '예: 넷플릭스, 적금')}</div>
      ${old ? '<button class="dtxt" id="rpDel">반복 그만하기</button>' : ''}<button class="btn" id="edSave">저장</button>`);
    bindWon($('#rpAmt'));
    const keep = () => { st.amtTxt = $('#rpAmt').value; st.amt = parseWon($('#rpAmt').value); st.day = Math.min(Math.max(+$('#rpDay').value || 1, 1), 31); st.memo = $('#rpMemo').value.trim(); };
    $('#rpKind').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.mode === +b.dataset.v) return; st.mode = +b.dataset.v; st.name = null; if (st.mode) st.pay = ''; draw(); });
    $('#rpItemB').onclick = () => { keep(); itemPicker({y, m, mode: st.mode, cur: {kind: st.kind, name: st.name, sub: st.sub}, U, onPick: r => { st.mk = false; st.kind = r.kind; st.name = r.name; st.sub = r.sub; if (r.newSub) st.newSub = r.newSub; if (!r.keep) draw(); else $('#rpItemB .fv').innerHTML = itemLabel(st.name, st.sub); }}); };
    if ($('#rpPayB')) $('#rpPayB').onclick = () => { keep(); payPicker(st.pay, p => { st.pay = p; draw(); }); };
    $('#rpDayB').onclick = () => { keep(); repDayPicker(st.day, d => { st.day = d; $('#rpDay').value = d; $('#rpDayB .fv').textContent = repDayTxt(d); }); };
    $('#edX').onclick = direct ? closeEd : openReps;
    if ($('#rpList')) $('#rpList').onclick = openReps;
    const months = () => Array.from({length: 13 - m}, (_, i) => m + i);
    const save = rep => { const oid = old ? repId(old) : null, ops = [];
      // 새로 만든 반복이 이번 달에 이미 지난 날이면 다음 달부터 넣어요(지난 날짜에 거래가 바로 생기지 않게)
      const now = new Date(), past = !old && rep && y === now.getFullYear() && m === now.getMonth() + 1 && Math.min(rep.day, daysIn(y, m)) < now.getDate();
      if (past && m === 12){
        // 다음 해 시트가 있으면 내년 1월부터 넣어요 (12월 날짜는 이미 지났어요)
        if (typeof nyNextOk === 'function' && nyNextOk(y)){ const y1 = y + 1, Y1 = S.years[y1], ops1 = [];
          if (!ny12.some(mm => findBudget(Y1, mm, rep.kind, rep.name, 0))) ops1.push({t: 'addB', y: y1, kind: rep.kind, name: rep.name, months: ny12, ny: 1});
          if (rep.sub && st.newSub === rep.sub) for (const mm of ny12){ const it = findBudget(Y1, mm, rep.kind, rep.name, 0); if (it && !(it.subs || []).includes(rep.sub)) ops1.push({t: 'cat', y: y1, m: mm, kind: rep.kind, name: rep.name, subs: [...(it.subs || []), rep.sub], bud: it.bud ?? null, ny: 1}); }
          for (const mm of ny12) ops1.push({t: 'reps', y: y1, m: mm, ny: 1, reps: [...(Y1.reps?.[mm] || []).filter(r => repId(r) !== repId(rep)), rep]});
          toast('이번 달 날짜가 지나서 내년 1월부터 넣어요'); closeEd(); commit(ops1); applyReps(); return; }
        toast('이번 달 날짜가 지나서 올해는 넣을 달이 없어요'); closeEd(); return; }
      if (past) toast(`이번 달 ${rep.day >= 31 ? '말일' : rep.day + '일'}은 지나서 다음 달부터 넣어요`);
      if (rep && st.newSub && rep.sub === st.newSub) for (const mm of months()){ const it = findBudget(Y, mm, rep.kind, rep.name, 0);
        if (it && !(it.subs || []).includes(rep.sub)) ops.push({t: 'cat', y, m: mm, kind: rep.kind, name: rep.name, subs: [...(it.subs || []), rep.sub], bud: it.bud ?? null}); }
      for (const mm of months().filter(mm => !past || mm > m)){ const L = (Y.reps[mm] || []).filter(r => repId(r) !== oid && (!rep || repId(r) !== repId(rep)));
        ops.push({t: 'reps', y, m: mm, reps: rep ? [...L, rep] : L}); }
      // 고치거나 그만두면: 미리 넣어 둔 앞날짜 거래(오늘 이후)는 지우고, 고친 내용으로 다시 넣어요. 지난 거래·건너뛴 달은 그대로
      if (oid) for (const mm of months()) for (const t of Y.tx?.[mm] || [])
        if (t.id === oid && !t.skip && new Date(y, mm - 1, t.d) > now) ops.push({t: 'tx', y, m: mm, act: 'del', tx: {id: t.id}});
      closeEd(); commit(ops); applyReps(); };
    $('#edSave').onclick = () => { keep(); if (st.amt == null || Number.isNaN(st.amt) || st.amt <= 0) return toast('금액을 넣어 주세요'); if (!st.name) return toast('항목을 골라 주세요');
      save({day: st.day, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : (st.pay || ''), memo: st.memo}); };
    if (old) $('#rpDel').onclick = async () => { if (await ask('지난 거래는 그대로 있고, 앞으로 들어갈 거래는 지워져요.', {title: '이 반복 거래를 그만할까요?', ok: '그만하기'})) save(null); };
  };
  draw();
}

/* 분류 관리: 거래 입력의 항목 고르기와 같은 두 칸 모양
   왼쪽: 맨 위 '+ 항목', 항목(수입→고정비→변동비→저축 순서, 아래 작은 구분 글씨) · 오른쪽: 고른 항목의 세부분류와 이번 달 금액
   세부분류·이름은 그해 모든 달 시트에 같이 적용돼요. 이름을 바꾸면 지난 거래·반복 거래의 이름도 같이 바꿔요.
   항목·세부분류를 지우면 지난 거래는 그대로 두고 목록에서만 숨겨요. */
const KIND_COL = {'수입': 'var(--income)', '고정비': 'var(--fixed)', '변동비': 'var(--expense)', '저축': 'var(--saving)'};
let catSel = null;   // 분류 관리에서 고른 항목 {kind, name}
const catMonths = () => Array.from({length: 12}, (_, i) => i + 1);
const catTxCount = (Y, it, sub) => Object.values(Y.tx || {}).reduce((n, L) => n + (L || []).filter(t => !t.skip && t.kind === it.kind && t.name === it.name && (sub == null || t.sub === sub)).length, 0);
function openCats(kind, onBack){
  const y = S.year, m = S.month.budget, Y = S.years[y]; if (!canEdit(y)) return toast(editNote(y));
  const items = () => KINDS.flatMap(k => (Y.budget[m] || []).filter(i => i.kind === k && !isHidB(y, i.kind, i.name)));
  if (KINDS.includes(kind)){ const f = items().find(i => i.kind === kind); if (f) catSel = {kind: f.kind, name: f.name}; }
  const amtOf = (it, s) => perTx(y, m).filter(t => t.kind === it.kind && t.name === it.name && t.sub === s).reduce((a, t) => a + t.amt, 0);
  const draw = () => {
    const lsc = $('#ed .pk2-l')?.scrollTop || 0;   // 다시 그려도 왼쪽 목록 스크롤 유지
    const L = items(); let it = L.find(i => catSel && i.kind === catSel.kind && i.name === catSel.name) || L[0]; catSel = it ? {kind: it.kind, name: it.name} : null;
    const subs = it ? [...(findBudget(Y, m, it.kind, it.name, 0)?.subs || it.subs || [])] : [];
    openEd(`<h4>분류 관리 <button class="ex" id="edX">닫기</button></h4>
      <div class="frm cat2"><div class="pk2"><div class="pk2-l"><button type="button" class="add" id="ciAdd">+ 항목</button>${L.map(i => `<button type="button" data-ci="${esc(i.kind + '|' + i.name)}"${i === it ? ' class="on"' : ''}>${nm(i.name)}<small>${i.kind}</small></button>`).join('')}</div>
        <div class="pk2-r">${it ? `<div class="pr-h"><b>${nm(it.name)}</b><button type="button" id="ciRen">이름 바꾸기</button></div>
          ${subs.map((s, j) => { const a = amtOf(it, s); return `<button type="button" data-sj="${j}"><span>${esc(s)}</span><span class="num">${a ? shortWon(a) : '-'}</span></button>`; }).join('')}
          <button type="button" class="add" id="csAdd">+ 세부분류</button><button type="button" class="dl" id="ciDel">항목 삭제</button>` : '<div class="em">항목이 없어요</div>'}</div></div></div>`, {tall: true});
    { const pl = $('#ed .pk2-l'); if (pl){ pl.scrollTop = lsc; pl.querySelector('.on')?.scrollIntoView({block: 'nearest'}); } }   // 고른 항목(새로 만든 항목 포함)이 보이게
    if (onBack){ $('#edX').textContent = '뒤로'; $('#edX').onclick = onBack; } else $('#edX').onclick = closeEd;
    $('#ed').querySelectorAll('[data-ci]').forEach(b => b.onclick = () => { const [k, ...n] = b.dataset.ci.split('|'); catSel = {kind: k, name: n.join('|')}; haptic(); draw(); });
    $('#ciAdd').onclick = async () => { const r = await newItemPop(y, KINDS, it?.kind || '변동비'); if (r){ catSel = {kind: r.kind, name: r.name}; draw(); } };
    if (!it) return;
    const months = catMonths();
    const saveSubs = (subs2, extra = []) => { const ops = [];
      for (const mm of months){ const f = findBudget(Y, mm, it.kind, it.name, 0); if (f) ops.push({t: 'cat', y, m: mm, kind: it.kind, name: it.name, subs: [...subs2], bud: f.bud ?? null}); }
      ops.push(...extra); if (ops.length) commit(ops); draw(); };
    $('#csAdd').onclick = async () => { const s = await newSubPop(it.kind, it.name, subs); if (s) saveSubs([...subs, s]); };
    // 세부분류 누르기: 이름 바꾸기(지난 거래도 함께) · 삭제(목록에서만 빼요, 지난 거래는 그대로)
    $('#ed').querySelectorAll('[data-sj]').forEach(b => b.onclick = async () => {
      const s = subs[+b.dataset.sj], n = catTxCount(Y, it, s);
      const r = await popForm({title: '세부분류', ok: '저장', extra: '세부분류 삭제',
        body: pfLab('위치') + fixBox(`${it.kind} › ${it.name}`) + pfLab('세부분류명') + pfName('sbName', s) + (n ? pfNote(`기존 거래 ${n}건도 함께 바뀌어요.`) : ''),
        onOk: el => { const to = subClean(el.querySelector('#sbName').value); if (!to) return toast('세부분류명을 넣어 주세요'); if (to !== s && subs.includes(to)) return toast('이미 있는 세부분류예요'); return to; }});
      if (r === 'extra'){
        if (!(await ask(n ? `기존 거래 ${n}건은 그대로 남아요.` : '', {title: `${s}${josa(s, '을', '를')} 삭제할까요?`, ok: '삭제'}))) return;
        return saveSubs(subs.filter(x => x !== s));
      }
      if (!r || r === s) return;
      // 지난 거래·반복 거래의 세부분류 이름도 바꿔요 (그해 모든 달)
      const extra = [];
      for (const mm of months){
        for (const t of Y.tx?.[mm] || []) if (t.kind === it.kind && t.name === it.name && t.sub === s) extra.push({t: 'tx', y, m: mm, act: 'set', tx: {...txBare(t), sub: r}});
        const R = Y.reps?.[mm] || []; if (R.some(p => p.kind === it.kind && p.name === it.name && p.sub === s)) extra.push({t: 'reps', y, m: mm, reps: R.map(p => p.kind === it.kind && p.name === it.name && p.sub === s ? {...p, sub: r} : {...p})});
      }
      saveSubs(subs.map(x => x === s ? r : x), extra);
      toast(n ? `세부분류 이름과 거래 ${n}건을 바꿨어요` : '세부분류 이름을 바꿨어요');
    });
    $('#ciRen').onclick = async () => {
      const n = catTxCount(Y, it);
      const to = await popForm({title: '이름 바꾸기', ok: '저장', body: pfLab('위치') + fixBox(it.kind) + pfLab('항목명') + pfName('irName', it.name) + (n ? pfNote(`기존 거래 ${n}건도 함께 바뀌어요.`) : ''),
        onOk: el => { const v = pName(nameClean(el.querySelector('#irName').value), isP(it.name)); if (!pOff(v)) return toast('항목명을 넣어 주세요');   // 개인 항목은 개인 쪽 이름 그대로
          if (v !== it.name && Object.values(Y.budget).some(L2 => L2.some(i => i.kind === it.kind && i.name === v))) return toast(`'${v}' 항목이 이미 있어요`); return v; }});
      if (!to || to === it.name) return;
      const ms = months.filter(mm => findBudget(Y, mm, it.kind, it.name, 0));
      const hid = isHidB(y, it.kind, it.name); if (hid){ hideB(y, it.kind, it.name, false); hideB(y, it.kind, to, true); }
      commit([{t: 'renB', y, kind: it.kind, name: it.name, to, months: ms}]); catSel = {kind: it.kind, name: to}; draw();
    };
    $('#ciDel').onclick = async () => {
      const n = catTxCount(Y, it);
      if (!(await ask(n ? `기존 거래 ${n}건은 그대로 남아요.` : '', {title: `${it.name}${josa(it.name, '을', '를')} 삭제할까요?`, ok: '삭제'}))) return;
      const hasTx = mm => (Y.tx?.[mm] || []).some(t => !t.skip && t.kind === it.kind && t.name === it.name);
      const ops = [], del = months.filter(mm => findBudget(Y, mm, it.kind, it.name, 0) && !hasTx(mm));
      if (del.length) ops.push({t: 'delB', y, kind: it.kind, name: it.name, months: del});
      // 거래가 있는 달은 줄을 남기고(지난 거래 합계), 예산·반복 거래만 빼요
      for (const mm of months.filter(mm => !del.includes(mm))){ const f = findBudget(Y, mm, it.kind, it.name, 0); if (!f) continue;
        if (f.bud > 0) ops.push({t: 'cat', y, m: mm, kind: it.kind, name: it.name, subs: [...(f.subs || [])], bud: null});
        const R = Y.reps?.[mm] || []; if (R.some(p => p.kind === it.kind && p.name === it.name)) ops.push({t: 'reps', y, m: mm, reps: R.filter(p => !(p.kind === it.kind && p.name === it.name))}); }
      if (months.some(mm => !del.includes(mm) && findBudget(Y, mm, it.kind, it.name, 0))) hideB(y, it.kind, it.name, true);
      catSel = null; commit(ops); draw();
    };
  };
  draw();
}
// 예전 화면에서 부르던 이름 (항목 하나 고치기) → 분류 관리에서 그 항목을 골라 열어요
function itemMenu(it){ catSel = {kind: it.kind, name: it.name}; openCats(); }

/* 항목 하나: 이 달 거래 목록 (요약 카드 + 날짜 칸 있는 거래 카드) */
function openItemTx(m, idx, onBack, sel){
  const y = S.year, Y = S.years[y], it = (Y.budget[m] || [])[idx]; if (!it) return closeEd();
  const R = perRange(y, m), T = perTx(y, m).filter(t => t.kind === it.kind && t.name === it.name).sort((a, z) => z._dt - a._dt), ed = canEdit(y), tot = T.reduce((a, t) => a + t.amt, 0);
  const to = sideOf(it.name) === 'p' ? 's' : 'p', canMv = ed && T.length && T.every(t => mvOk(t._y));
  if (sel) return itemTxPick(m, idx, onBack, sel, it, T, to);
  const by = {}; for (const t of T) by[t.sub || '(세부분류 없음)'] = (by[t.sub || '(세부분류 없음)'] || 0) + t.amt;
  const so = Object.entries(by).sort((a, z) => z[1] - a[1]), mx = so.length ? so[0][1] : 1;
  const r = it.bud ? tot / it.bud : 0;
  openEd(`<h4>${nm(it.name)} <button class="ex" id="edX">닫기</button></h4>
    <section class="card"><div class="lab">${m}월${R.cal ? '' : `(${perShort(R)})`} · ${it.kind} · ${T.length}건</div>
      <div class="big2 num" style="margin-top:2px">${money(tot)}${it.bud ? `<small style="font-size:15px;color:var(--sub);font-weight:600"> / 예산 ${money(it.bud)}</small>` : ''}</div>
      ${it.bud ? `<div class="btrack" style="margin:10px 0 4px"><i class="${bClass(r)}" style="width:${Math.min(r, 1) * 100}%"></i></div>` : ''}
      ${so.length > 1 ? `<div class="sbar2 num">${so.map(([k, v], i) => `<div><span>${esc(k)}</span><i style="width:${v / mx * 100}%${i ? ';opacity:.45' : ''}"></i><b>${money(v)}</b></div>`).join('')}</div>` : ''}</section>
    <section class="card" style="padding-top:12px"><div class="mhead"><b>${m}월 거래</b><span class="num">${T.length}건 · ${money(tot)}${canMv ? '<button type="button" class="mvon" id="mvOn">옮기기</button>' : ''}</span></div>
      ${T.map(t => txRow2(t, t._y, t._m, `data-tx="${esc(t.id)}"${txAttr(t)}`)).join('') || '<p class="note" style="margin:0">이 달 거래가 없어요</p>'}</section>
    ${ed ? `<div class="frm">${frowIn('itMemo', '이 달 메모', it.memo || '', '입력', 80)}${frowTap('itCat', '세부분류 관리', '')}</div>` : ''}`, {tall: T.length > 6});
  if (onBack){ $('#edX').textContent = '뒤로'; $('#edX').onclick = onBack; } else $('#edX').onclick = closeEd;
  $('#ed').querySelectorAll('[data-tx]').forEach(el => el.onclick = () => { const a = txAt(el); if (canEdit(a.y)) editTx(el.dataset.tx, null, {...a, onBack: () => openItemTx(m, idx, onBack)}); });   // 닫지 않고 바로 바꿔요 (닫은 뒤 열면 뒤로 가기 기록이 꼬여요)
  if ($('#mvOn')) $('#mvOn').onclick = () => openItemTx(m, idx, onBack, new Set());
  if (ed){ $('#itCat').onclick = () => { catSel = {kind: it.kind, name: it.name}; openCats(null, () => openItemTx(m, idx, onBack)); };
    $('#itMemo').onchange = () => { const v = $('#itMemo').value.trim(); if (v !== str(it.memo)){ commit([{t: 'b', y, m, kind: it.kind, name: it.name, idx: occ(Y.budget[m], it, bKey), f: 'memo', v, o: str(it.memo)}]); toast('메모를 저장했어요'); } }; }
}
// 항목별 거래 목록에서 고른 거래만 반대쪽 시트로 옮겨요 (personal.js mvPair: 들어갈 시트에 먼저 쓰고 원래 시트에서 지워요)
function itemTxPick(m, idx, onBack, sel, it, T, to){
  const btnTxt = () => sel.size ? `${sel.size}건 ${sideName(to)}로 옮기기` : '옮길 거래를 골라 주세요';
  openEd(`<h4>${nm(it.name)} <button class="ex" id="edX">취소</button></h4>
    <section class="card" style="padding-top:12px"><div class="mhead"><b>옮길 거래 고르기</b><span class="num" id="mvCnt">${T.length}건</span></div>
      ${T.map(t => `<div class="mvline${sel.has(t.id) ? ' on' : ''}" data-mv="${esc(t.id)}" role="checkbox" aria-checked="${sel.has(t.id)}" tabindex="0"><span class="mvck" aria-hidden="true"></span>${txRow2(t, t._y, t._m, '')}</div>`).join('')}</section>
    <div class="mvbar"><button class="btn" id="mvGo"${sel.size ? '' : ' disabled'}>${btnTxt()}</button></div>`, {tall: true});
  $('#edX').onclick = () => openItemTx(m, idx, onBack);
  const upd = () => { const b = $('#mvGo'); b.disabled = !sel.size; b.textContent = btnTxt(); };
  $('#ed').querySelectorAll('[data-mv]').forEach(el => el.onclick = () => { const id = el.dataset.mv; sel.has(id) ? sel.delete(id) : sel.add(id);
    el.classList.toggle('on', sel.has(id)); el.setAttribute('aria-checked', sel.has(id)); upd(); });
  $('#ed').querySelectorAll('[data-mv]').forEach(el => el.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); el.click(); } });
  $('#mvGo').onclick = async () => {
    const pick = T.filter(t => sel.has(t.id)); if (!pick.length) return;
    // 항목은 그대로, 시트만 바꿔요: 반대쪽의 같은 이름 항목으로 (없으면 만들고 알려요)
    const y = pick[0]._y, dest = mvTarget(y, pick.map(t => t._m), it.kind, it.name, to);
    if (to === 's' && !(await ask('', {title: mvAsk(dest, pick.length), ok: '옮기기'}))) return;
    mvEnsure(y, dest);
    const ops = [], firstM = Math.min(...pick.map(t => t._m));
    ops.push(...mvSubOps(y, firstM, dest.kind, dest.name, pick.map(t => t.sub)));
    for (const t of pick){ const old = (S.yAll[t._y]?.tx?.[t._m] || []).find(x => x.id === t.id); if (!old) continue;
      ops.push(...mvPair(t._y, t._m, old, t._m, {d: t.d, kind: dest.kind, name: dest.name, sub: t.sub, amt: t.amt, pay: kindMode(dest.kind) ? '' : t.pay, memo: t.memo === '반복' ? '' : t.memo})); }
    commit(ops, true); toast(mvDone(dest, to, pick.length));
    openItemTx(m, idx, onBack);
  };
}

/* ───────── 거래 검색 (가계부 탭 · 월 이동 줄 오른쪽 돋보기) ─────────
   모든 연도의 거래에서 메모·항목·세부분류·결제수단(숫자면 금액)으로 찾아요. 누르면 그 날짜로 가서 거래를 고쳐요. */
const SICO = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
function openSearch(init){   // init: 거래를 고치고 뒤로 왔을 때 검색어·구분·스크롤 그대로
  const st = {q: init?.q || '', kind: init?.kind || ''};
  const all = []; for (const y of yearsList()){ const Y = S.years[y]; if (!Y.txMode) continue;
    for (let m = 1; m <= 12; m++) for (const t of Y.tx?.[m] || []) if (!t.skip){ const lb = perActive() ? perLabel(D0(y, m, t.d)) : {y, m}; all.push({t, y, m, ly: lb.y, lm: lb.m}); } }
  const label = t => t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name);
  const sign = t => t.kind === '수입' ? t.amt : -t.amt;
  const isKind = (t, k) => !k || (k === '지출' ? EXP_KINDS.includes(t.kind) : t.kind === k);
  const multiYear = new Set(all.map(x => x.y)).size > 1;
  openEd(`<h4>거래 검색</h4><div class="sfield card">${SICO}<input id="sq" type="search" enterkeyhint="search" placeholder="메모, 항목, 세부분류" autocomplete="off"${init ? '' : ' autofocus'}><button id="sx" aria-label="지우기" hidden>✕</button></div><div id="sres" class="sres"></div>`);
  const draw = () => {
    const q = st.q.trim().toLowerCase(), el = $('#sres'); $('#sx').hidden = !q;
    if (!q){   // 검색어 전: 자주 쓴 기록
      const cnt = {}; all.forEach(({t}) => { const k = label(t); if (k) cnt[k] = (cnt[k] || 0) + 1; });
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
      el.innerHTML = top.length ? `<section class="card"><div class="lab" style="margin-bottom:10px">자주 쓴 기록</div><div class="srec">${top.map(x => `<button data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div></section>` : '';
      el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { st.q = b.dataset.q; $('#sq').value = st.q; draw(); });
      return;
    }
    const num = /^\d[\d,]*$/.test(q) ? q.replace(/,/g, '') : null;
    const hit = all.filter(({t}) => isKind(t, st.kind) && ([t.memo, t.name, t.sub, t.pay].some(v => String(v || '').toLowerCase().includes(q)) || (num && String(t.amt).includes(num))))
      .sort((a, b) => b.y - a.y || b.m - a.m || b.t.d - a.t.d);   // 묶음은 기간(한 달 기준) 이름으로
    const sum = hit.reduce((a, x) => a + sign(x.t), 0), groups = [];
    for (const x of hit.slice(0, 300)){ const g = groups.at(-1); if (g && g.y === x.ly && g.m === x.lm) g.L.push(x); else groups.push({y: x.ly, m: x.lm, L: [x]}); }
    el.innerHTML = segH('sfil', [['', '전체'], ['지출', '지출'], ['수입', '수입'], ['저축', '저축']], st.kind, 'k')
      + `<div class="ssum"><span>${hit.length ? `${hit.length}건` : '찾은 거래가 없어요'}</span>${hit.length ? `<b class="num">${sum > 0 ? '+' : ''}${fmtWon(sum)}원</b>` : ''}</div>
      ${groups.map(g => `<section class="card" style="padding-top:12px"><div class="mhead"><b>${multiYear ? g.y + '년 ' : ''}${g.m}월</b><span class="num">${g.L.length}건 · ${fmtWon(g.L.reduce((a, x) => a + sign(x.t), 0))}원</span></div>
        ${g.L.map(x => txRow2(x.t, x.y, x.m, `data-sy="${x.y}" data-sm="${x.m}" data-sid="${esc(x.t.id)}" data-sd="${x.t.d}"`)).join('')}</section>`).join('')}`;
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; draw(); });
    el.querySelectorAll('[data-sid]').forEach(r => r.onclick = () => {   // 그 날짜의 달력으로 가서, 고칠 수 있으면 거래 수정 화면
      const y = +r.dataset.sy, m = +r.dataset.sm, d = +r.dataset.sd, lb = perLabel(D0(y, m, d));
      setYear(lb.y); S.month.budget = lb.m; S.sel = {y, m, d}; S.bview = 'cal'; LS.set('bview', 'cal'); render();
      const back = {q: st.q, kind: st.kind, sc: $('#ed').scrollTop};
      if (canEdit(y)) editTx(r.dataset.sid, null, {y, m, onBack: () => openSearch(back)}); else closeEd();   // 검색 화면에서 바로 수정 화면으로 (뒤로 가기 기록이 꼬이지 않게 닫지 않고 바꿔요)
    });
  };
  let t0; $('#sq').oninput = e => { clearTimeout(t0); t0 = setTimeout(() => { st.q = e.target.value; draw(); }, 120); };
  $('#sx').onclick = () => { st.q = ''; $('#sq').value = ''; $('#sq').focus(); draw(); };
  if (init) $('#sq').value = st.q;
  draw(); if (init?.sc) $('#ed').scrollTop = init.sc;
}
$('#searchBtn').onclick = () => openSearch();
