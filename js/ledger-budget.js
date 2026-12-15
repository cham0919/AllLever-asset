// 가계부 › 예산 · 통계 (ledger.js 다음에 읽어요. 같은 전역 범위를 써요)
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
// 고정비 줄 아래 글자(12/1): 아직 안 낸 고정비라도 미리 넣어 둔 앞날짜 거래가 있으면 '12월 31일 18,000원 예정',
// 시트에서 이번 기간을 건너뛴 반복 거래만 있으면 '이번 달 건너뜀' (y, m = 기간 이름)
function fixState(y, m, i){
  if (!S.years[y]?.txMode) return {};
  const R = perRange(y, m), t0 = today0(), mine = t => t.kind === i.kind && t.name === i.name, all = [];
  for (let c = D0(R.s.getFullYear(), R.s.getMonth() + 1, 1); c <= R.e; c = D0(c.getFullYear(), c.getMonth() + 2, 1)){
    const cy = c.getFullYear(), cm = c.getMonth() + 1;
    for (const t of S.years?.[cy]?.tx?.[cm] || []){ const dt = D0(cy, cm, t.d); if (mine(t) && inRange(R, dt)) all.push({...t, _m: cm, _dt: dt}); }
  }
  const fut = all.filter(t => !t.skip && t._dt > t0).sort((a, z) => a._dt - z._dt);
  if (fut.length) return {plan: {m: fut[0]._m, d: fut[0].d, amt: fut.reduce((s, t) => s + t.amt, 0)}};
  return {skip: all.length > 0 && all.every(t => t.skip)};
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
  // 월말에 넘을 것 같을 때만 경고
  const alert = '';   // 12/4: '이 속도면 월말에 … 초과해요' 경고는 빼요(사용자 요청)
  html += `<section class="card bhero"><div class="lab">${bs.cur ? '이번 달' : `${m}월`}${bs.R.cal ? '' : `(${perShort(bs.R)})`} 예산 ${won(bs.total)} 중</div>
    <div class="big num">${rem >= 0 ? `${won(rem)} 남았어요` : `<span class="up">${won(-rem)} 넘었어요</span>`}</div>
    <div class="btrack"><i class="${bClass(r)}" style="width:${Math.min(r, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${Math.min(bs.okLine / bs.total, 1) * 100}%" data-l="적정선"></b>` : ''}</div>
    ${bs.cur ? `<div class="bmeta2"><span>오늘까지 적정 <b>${won(bs.okLine)}</b> · 쓴 돈 <b class="${bs.spent > bs.okLine + 1e4 ? 'up' : ''}">${won(bs.spent)}</b>${bs.rows.some(r => r.amt > r.paidAmt) ? ' <span style="white-space:nowrap">(예정 포함)</span>' : ''}</span><span style="white-space:nowrap">${bs.left}일 남음</span></div>` : ''}${alert}</section>`;
  // 변동비: 오른쪽에 남은 돈(넘으면 빨간 '넘음'), 넘은 항목부터. 고정비: 냈는지만 체크 목록으로
  const L = S.model.budget[m] || [], ORD = {over: 0, warn: 1, fit: 2, ok: 3};
  const left = (i, a) => a > i.bud ? `<span class="up">${won(a - i.bud)} 넘음</span>` : `${won(i.bud - a)} 남음`;
  const varRow = x => { const i = x.it, a = x.amt, rr = a / i.bud;
    return `<div class="swrap"><button class="sdel" aria-label="${esc(i.name)} 예산 빼기">삭제</button><button class="bit" data-bi="${L.indexOf(srcOf(i))}">
      <div class="r1"><span class="nm">${nm(i.name)}</span><span class="lf num">${left(i, a)}</span></div>
      <div class="btrack sm"><i class="${bClass(rr)}" style="width:${Math.min(rr, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${bs.frac * 100}%"></b>` : ''}</div>
      <div class="bsub num"><span>${won(a)} 씀</span><span>예산 ${won(i.bud)}</span></div></button></div>`; };
  const fixRow = x => { const i = x.it, a = x.paidAmt, paid = a >= i.bud, fs = paid ? null : fixState(y, m, i);
    return `<div class="swrap"><button class="sdel" aria-label="${esc(i.name)} 예산 빼기">삭제</button><button class="bit bfx${paid ? ' paid' : ''}" data-bi="${L.indexOf(srcOf(i))}">
      <span class="ck" data-ck="1" role="checkbox" aria-checked="${paid}" aria-label="${esc(i.name)} ${paid ? '냈어요' : '아직 안 냈어요'}">${paid ? '✓' : ''}</span><span class="nm">${esc(i.name)}${paid ? '' : `<small>${fs.plan ? `${fs.plan.m}월 ${fs.plan.d}일 ${won(fs.plan.amt)} 예정` : fs.skip ? '이번 달 건너뜀' : a ? `${won(a)} 냈어요` : '아직 안 냈어요'}</small>`}</span>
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
    if (ed) rowDel(w, {onDel: () => budDrop(y, m, it), onEdit: () => openBudItem(m, +el.dataset.bi), title: pOff(it.name), hold: el}); else w.querySelector('.sdel').remove(); });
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
    if (!(await askDel(`체크할 때 넣은 ${it.name} 거래 ${chk.length}건을 삭제할까요?`))) return;
    haptic('light'); return delTxUndo(chk.map(t => ({t: 'tx', y: t._y, m: t._m, act: 'del', tx: {id: t.id}})), `${pClean(it.name)} 거래 ${chk.length}건을 삭제했어요`);
  }
  const later = mine.filter(t => t._dt > at).sort((a, z) => a._dt - z._dt);
  haptic('success');
  if (later.length){ const t = later[0]; S.sel = {y: ay, m: am, d: day};
    // 같은 달이면 날짜만 바꾸고, 다른 달(기간이 두 달에 걸칠 때)이면 원래 달에서 지우고 오늘 달에 새로 넣어요(반복 거래는 '넣은 달' 표시로 원래 달에 다시 안 들어가요, 12/4)
    if (!(t._y === ay && t._m === am)) repMarkDone(t._y, t._m, t.id);
    commit(t._y === ay && t._m === am ? [{t: 'tx', y: ay, m: am, act: 'set', tx: {...txBare(t), d: day}}]
      : [{t: 'tx', y: t._y, m: t._m, act: 'del', tx: {id: t.id}},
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
const budAddable = (y, m) => (S.years[y]?.budget?.[m] || []).filter(i => EXP_KINDS.includes(i.kind) && !(i.bud > 0));
function budOps(y, m, i, v){   // 이번 달~12월에 같은 예산
  const ops = [];
  for (let mm = m; mm <= 12; mm++){ const f = findBudget(S.years[y], mm, i.kind, i.name, 0); if (f && (f.bud ?? null) !== v) ops.push({t: 'cat', y, m: mm, kind: i.kind, name: i.name, subs: [...(f.subs || [])], bud: v}); }
  return ops;
}
// 예산이 하나도 없는 달(이번 달부터)은 지난달 예산을 그대로 이어받아요. 달마다 한 번만, 사용자가 직접 비운 달은 다시 채우지 않아요.
function budCarry(y, m){
  const Y = S.years?.[y], now = new Date(); if (!Y?.txMode || !canEdit(y) || S.isDemo) return;
  if (y * 12 + m < now.getFullYear() * 12 + now.getMonth() + 1) return;
  const L = Y.budget?.[m] || []; if (L.some(i => EXP_KINDS.includes(i.kind) && i.bud > 0)) return;
  const done = LS.get('budCarry', []); if (done.includes(`${y}-${m}`)) return;
  const [pm, py] = wrapYM(m - 1, y), src = (S.years?.[py]?.budget?.[pm] || []).filter(i => EXP_KINDS.includes(i.kind) && i.bud > 0); if (!src.length) return;
  const ops = src.flatMap(i => { const t = L.find(x => x.kind === i.kind && x.name === i.name); return t ? budOps(y, m, t, i.bud) : []; });
  LS.set('budCarry', [...done, `${y}-${m}`].slice(-48));
  if (ops.length){ commit(ops, true); toast(`${pm}월 예산을 ${m}월에도 적용했어요`); }
}
const budCleared = (y, m) => { const done = LS.get('budCarry', []); LS.set('budCarry', [...new Set([...done, ...Array.from({length: 13 - m}, (_, k) => `${y}-${m + k}`)])].slice(-48)); };
// 12/4: 보고 있는 달부터 12월까지 + 이미 만든 다음 해 시트들의 같은 항목 예산도 모두 지워요(요청)
// 12/4: 사용자가 정하거나 지운 예산은 이미 만든 다음 해 시트들에도 같이 (그 해 1~12월). 예산 이어받기(budCarry)는 그 해만
function budOpsAll(y, m, i, v){ const ops = budOps(y, m, i, v); for (const y2 of laterYears(y)) ops.push(...budOps(y2, 1, {kind: i.kind, name: i.name}, v)); return ops; }
function budDrop(y, m, i){
  const ops = budOpsAll(y, m, i, null);
  if (!ops.length) return render();
  budCleared(y, m); for (const y2 of laterYears(y)) budCleared(y2, 1);
  commit(ops, true); toast(`${i.name} 예산을 지웠어요 · '+ 예산 항목 추가'로 다시 넣을 수 있어요`); }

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
      // 12/4: 끝까지 밀어 지울 땐 한 번 묻고 지워요(실수로 쭉 밀었을 때). '삭제' 버튼을 눌러 지울 땐 그대로
      if (dx < -W * 0.5){ set(-W, true); wrap.classList.add('gone'); haptic('medium');
        setTimeout(async () => { if (await askDel('정말 삭제할까요?')) onDel({asked: true}); else { wrap.classList.remove('gone'); close(); } }, 200); }
      else if (dx < -40){ open = true; set(-BTN, true); } else close(); }
    mode = null; };
  row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
  row.addEventListener('click', e => { if (moved || open){ e.stopImmediatePropagation(); e.preventDefault(); if (!moved) close(); moved = false; } }, true);
  wrap._close = close;   // 12/4: 다른 곳을 건드리면 열린 줄을 닫아요(아래 touchstart)
  wrap.querySelector('.sdel').onclick = () => { haptic('medium'); wrap.classList.add('gone'); set(-wrap.clientWidth, true); setTimeout(onDel, 200); };
}

// 12/4: 열린 삭제 줄은 다른 곳을 누르거나 밀면 닫혀요(열린 채 남아 있으면 헷갈리고, 예전엔 밀기도 막혔어요)
document.addEventListener('touchstart', e => { const w = e.target.closest?.('.swrap');
  document.querySelectorAll('.swrap.sw:not(.gone)').forEach(x => { if (x !== w) x._close?.(); }); }, {passive: true, capture: true});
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
function budItemPicker(y, m, cur, onPick, list){   // list: 고를 수 있는 항목(예산 편집 화면은 아직 안 켠 항목)
  let k = cur?.kind || '변동비';
  const P = pickSheet({title: '항목'});
  const draw = () => {
    const L = (list ? list() : budAddable(y, m)).filter(i => !isHidB(y, i.kind, i.name)), n = kk => L.filter(i => i.kind === kk).length;
    P.set(`<div class="pk2"><div class="pk2-l">${['고정비', '변동비'].map(kk => `<button type="button" data-k="${kk}"${kk === k ? ' class="on"' : ''}>${kk}<small>${n(kk)}개</small></button>`).join('')}</div>
      <div class="pk2-r"><button type="button" class="add" data-add="1">+ 항목</button>${L.filter(i => i.kind === k).map(i => `<button type="button" data-n="${esc(i.name)}"${cur && cur.kind === i.kind && cur.name === i.name ? ' class="on"' : ''}><span>${nm(i.name)}</span>${cur && cur.kind === i.kind && cur.name === i.name ? '<i>✓</i>' : ''}</button>`).join('')}</div></div>`);
    P.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; draw(); });
    P.body.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { P.close(); onPick(L.find(i => i.kind === k && i.name === b.dataset.n)); });
    P.body.querySelector('[data-add]').onclick = async () => { const r = await newItemPop(y, [k], k); if (!r) return; const it = (S.years[y].budget[m] || []).find(i => i.kind === r.kind && i.name === r.name); P.close(); if (it) onPick(it); };
  };
  draw();
}
// 예산 항목 하나 추가 (예산 탭 '+ 예산 항목 추가')
// 12/4: 예산 편집 화면의 '+ 예산 추가'도 같은 화면 — opt.list(고를 항목)·opt.onDone(항목, 금액)·opt.onBack(취소)이면 바로 저장하지 않고 편집 화면에 넣어요
function openBudAdd(opt = {}){
  const y = S.year, m = S.month.budget; if (!canEdit(y)) return toast(editNote(y));
  if (!(opt.list ? opt.list() : budAddable(y, m)).filter(i => !isHidB(y, i.kind, i.name)).length) return toast('모든 지출 항목에 예산이 있어요');
  let sel = null, amtTxt = null;
  const draw = () => {
    const R = sel ? budRef(y, m, sel) : null, sug = sel ? budSuggest(sel, R) : null;
    openEd(`<h4>예산 추가 <button class="ex" id="edX">취소</button></h4><div style="height:6px"></div>
      <div class="frm">${frowAmt('baAmt', '한 달 예산', amtTxt ?? (sug ? fmtWon(sug) : ''))}${frowTap('baItem', '항목', sel ? `${sel.kind} <em>· ${esc(sel.name)}</em>` : '<span class="ph">고르기</span>')}</div>
      ${sel ? budRefRows(y, m, sel, R) : ''}<button class="btn" id="edSave">추가</button>`);
    bindWon($('#baAmt'), () => { amtTxt = $('#baAmt').value; });
    $('#edX').onclick = opt.onBack || closeEd;
    $('#baItem').onclick = () => budItemPicker(y, m, sel, it => { sel = it; amtTxt = null; draw(); }, opt.list);
    $('#edSave').onclick = () => { if (!sel) return toast('항목을 골라 주세요'); const v = parseWon($('#baAmt').value); if (!(v > 0)) return toast('금액을 넣어 주세요');
      if (opt.onDone) return opt.onDone(sel, v);
      closeEd(); commit(budOpsAll(y, m, sel, v), true); toast(`${sel.name} 예산 ${money(v)}을 추가했어요`); };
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
    <button class="btn" id="edSave">저장</button><button class="btn bdel" id="biDrop">삭제</button>`);   // 12/4: 거래 삭제처럼 저장 아래 빨간 버튼
  bindWon($('#biAmt'));
  $('#edX').onclick = closeEd;
  $('#edSave').onclick = () => { const v = parseWon($('#biAmt').value); if (!(v > 0)) return toast('금액을 넣어 주세요');
    if (v === it.bud) return closeEd();
    closeEd(); commit(budOpsAll(y, m, it, v), true); toast(`${it.name} 예산을 ${money(v)}으로 바꿨어요`); };
  $('#biDrop').onclick = async () => { if (!(await askDel(`${m}월부터 ${it.name} 예산을 모두 삭제할까요?`))) return; closeEd(); budDrop(y, m, it); };
  $('#biTx').onclick = () => openItemTx(m, idx, () => openBudItem(m, idx));   // 거래 목록에서 뒤로 가면 이 화면으로
}
// 예산 편집: 위 카드(합계 · 지난달 실제 지출 · 빠르게 채우기), 고정비·변동비 줄(이름 + 작은 지난달·평균, 오른쪽 금액), 밀어서 빼기, '+ 예산 추가'
function openBudEdit(){
  const y = S.year, m = S.month.budget, Y = S.years[y]; if (!canEdit(y)) return toast(editNote(y));
  const items = (Y.budget[m] || []).filter(i => EXP_KINDS.includes(i.kind) && (i.bud > 0 || !isHidB(y, i.kind, i.name)));
  const ref = items.map(i => budRef(y, m, i));
  // 12/4: 처음엔 실제로 정해 둔 예산만 보여요. 예전엔 예산 없는 고정비를 반복 거래 금액으로 미리 켜 둬서
  //   예산 화면은 '예산 없음'인데 예산 정하기에는 반려동물 같은 항목이 있는 것처럼 보였어요 → 반복 금액은 '빠르게 채우기'·'+ 예산 추가'로
  const ed = items.map(i => i.bud > 0 ? {v: i.bud, rep: false, on: true} : {v: null, rep: false, on: false});
  const prevSpent = (() => { const [pm, py] = wrapYM(m - 1, y); return S.years[py]?.txMode && pMonth(pm, py).has ? pMonth(pm, py).expense : null; })();
  // 이름대로 채워요: '지난달 지출로'는 지난달 쓴 돈, '3개월 평균으로'는 평균. 그 기록이 없는 고정비만 반복 거래 금액으로 (12/3 QA: 합계가 '지난달 실제 지출'과 달랐어요)
  const fromRep = (how, i, R) => how !== 'pbud' && i.kind === '고정비' && R.repAmt && !((how === 'last' ? R.last : R.avg) > 0);
  const fillV = (how, i, R) => fromRep(how, i, R) ? R.repAmt : how === 'last' ? (R.last > 0 ? R.last : null) : how === 'avg' ? budUp(R.avg) : R.pbud;
  const fill = how => { items.forEach((i, x) => { const R = ref[x], v = fillV(how, i, R);
      if (v > 0) ed[x] = {v, rep: fromRep(how, i, R), on: true}; else if (how === 'pbud') ed[x] = {v: null, rep: false, on: false}; }); draw(); };
  const snap = JSON.stringify(ed.map(e => [e.on, e.v])), snap0 = ed.map(e => JSON.stringify([e.on, e.v]));
  const nChg = () => ed.reduce((a, e, x) => a + (JSON.stringify([e.on, e.v]) !== snap0[x] ? 1 : 0), 0);   // 처음 값 (뒤로 갈 때 바뀐 게 있으면 물어봐요)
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
          return `<div class="swrap ber-w fwrap"><button class="sdel" aria-label="${esc(i.name)} 빼기">삭제</button><label class="fr famt bre"><span class="fl"><b>${nm(i.name)}</b>${h ? `<span class="fsub">${esc(h)}</span>` : ''}</span><input class="bin${e.rep ? ' rep' : ''}" data-x="${x}" inputmode="numeric" placeholder="금액" value="${e.v ? fmtWon(e.v) : ''}"></label></div>`; }).join('') + '</div>'; }).join('')}
      ${off.length ? '<button type="button" class="addrow2" id="bdAdd">+ 예산 추가</button>' : ''}
      <div class="ebar"><div class="t" id="bdSum"></div><button class="btn" id="edSave">저장</button></div>`, {tall: true, dirty: () => JSON.stringify(ed.map(e => [e.on, e.v])) !== snap});
    $('#ed').scrollTop = sc;
    const sumT = () => { const c = nChg(); $('#bdSum').innerHTML = c ? `<b>${c}개 바뀜</b>` : '바뀐 항목 없음'; };
    const upd = () => { const t = total(); $('#bdTot').textContent = t ? won(t) : '0원'; fitLine($('#bdTot')); sumT();
      // 고정비·변동비 소계도 함께 바꿔요
      $('#ed').querySelectorAll('[data-gs]').forEach(el => { const k = el.dataset.gs; el.textContent = won(items.reduce((a, i, x) => a + (i.kind === k && ed[x].on && ed[x].v > 0 ? ed[x].v : 0), 0)); }); };
    sumT(); fitLine($('#bdTot'));
    $('#ed').querySelectorAll('.bin').forEach(inp => bindWon(inp, v => { const x = +inp.dataset.x; ed[x] = {v: Number.isNaN(v) ? NaN : v, rep: false, on: true}; inp.classList.remove('rep'); upd(); }));
    $('#ed').querySelectorAll('.ber-w').forEach(w => { const x = +w.querySelector('.bin').dataset.x; swipeDel(w, () => { ed[x] = {v: null, rep: false, on: false}; draw(); }); });
    // 12/4: 예산 탭 '+ 예산 항목 추가'와 같은 화면(금액 · 항목 · 참고 기록)으로 — 추가하면 이 편집 화면에 넣고 돌아와요(저장은 여기서)
    if ($('#bdAdd')) $('#bdAdd').onclick = () => openBudAdd({
      list: () => items.filter((_, x) => !ed[x].on),
      onBack: () => draw(),
      onDone: (it, v) => { let x = items.findIndex(i => i.kind === it.kind && i.name === it.name);
        if (x < 0){ items.push(it); ref.push(budRef(y, m, it)); ed.push({v: null, rep: false, on: false}); snap0.push(JSON.stringify([false, null])); x = items.length - 1; }   // '+ 항목'으로 새로 만든 항목
        ed[x] = {v, rep: false, on: true}; focusX = null; draw(); } });
    if (focusX != null){ const f = $('#ed').querySelector(`.bin[data-x="${focusX}"]`); focusX = null; if (f){ f.scrollIntoView({block: 'center'}); f.focus(); } }
    $('#bdQuick').onclick = quick;
    // 12/4: 예전엔 edBackAction을 불렀는데, edBackAction이 다시 이 '닫기'를 눌러 끝없이 돌며 뒤로·밀어서 뒤로가 멈췄어요
    //   → 직접 누른 닫기만 바뀐 게 있으면 물어보고, 뒤로 가기(edBackAction이 누른 것)는 이미 물어봤으니 바로 닫아요
    $('#edX').onclick = e => { if (e.isTrusted && nChg()) return ask('', {title: '저장하지 않고 나갈까요?', ok: '나가기'}).then(ok => { if (ok) closeEd(); }); closeEd(); };
    $('#edSave').onclick = () => {
      if (ed.some(e => e.on && Number.isNaN(e.v))) return toast('예산은 숫자로 넣어 주세요');
      const ops = items.flatMap((i, x) => (JSON.stringify([ed[x].on, ed[x].v]) !== snap0[x] ? budOpsAll : budOps)(y, m, i, ed[x].on && ed[x].v > 0 ? ed[x].v : null));   // 바꾼 항목만 다음 해에도
      closeEd(); if (!ops.length) return toast('바뀐 내용이 없어요');
      if (ops.some(o => o.bud == null)){ budCleared(y, m); for (const y2 of laterYears(y)) if (ops.some(o => o.y === y2 && o.bud == null)) budCleared(y2, 1); }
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
