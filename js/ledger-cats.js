// 가계부 › 분류 관리 · 항목 하나의 거래 목록(거래 옮기기 포함) (ledger-tx.js 다음에 읽어요)
/* 분류 관리: 거래 입력의 항목 고르기와 같은 두 칸 모양
   왼쪽: 맨 위 '+ 항목', 항목(수입→고정비→변동비→저축 순서, 아래 작은 구분 글씨) · 오른쪽: 고른 항목의 세부분류와 이번 달 금액
   세부분류·이름은 그해 모든 달 시트에 같이 적용돼요. 이름을 바꾸면 지난 거래·반복 거래의 이름도 같이 바꿔요.
   항목·세부분류를 지우면 지난 거래는 그대로 두고 목록에서만 숨겨요. */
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
          ${subs.map((s, j) => { const a = amtOf(it, s); return `<div class="swrap subw">${SDEL}<button type="button" data-sj="${j}"><span>${esc(s)}</span><span class="num">${a ? shortWon(a) : '-'}</span></button></div>`; }).join('')}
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
        if (!(await askDel(`${s}${josa(s, '을', '를')} 삭제할까요?`, n ? `기존 거래 ${n}건은 그대로 남아요.` : ''))) return;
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
    // 12/4: 세부분류 줄 밀어서(갤럭시는 꾹 눌러) 삭제 — 목록에서만 빼요, 지난 거래는 그대로
    $('#ed').querySelectorAll('.subw').forEach(w => { const b = w.querySelector('[data-sj]'), s = subs[+b.dataset.sj];
      rowDel(w, {onDel: () => { saveSubs(subs.filter(x => x !== s)); toast(`${s} 세부분류를 뺐어요`); }, onEdit: () => b.click(), title: s, hold: b}); });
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
      if (!(await askDel(`${it.name}${josa(it.name, '을', '를')} 삭제할까요?`, n ? `기존 거래 ${n}건은 그대로 남아요.` : ''))) return;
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
      ${T.map(t => (ed && canEdit(t._y) ? `<div class="swrap txw2">${SDEL}` : '<div>') + txRow2(t, t._y, t._m, `data-tx="${esc(t.id)}"${txAttr(t)}`) + '</div>').join('') || '<p class="note" style="margin:0">이 달 거래가 없어요</p>'}</section>
    ${ed ? `<div class="frm">${frowIn('itMemo', '이 달 메모', it.memo || '', '입력', 80)}</div>` : ''}`, {tall: T.length > 6});
  if (onBack){ $('#edX').textContent = '뒤로'; $('#edX').onclick = onBack; } else $('#edX').onclick = closeEd;
  $('#ed').querySelectorAll('[data-tx]').forEach(el => el.onclick = () => { const a = txAt(el); if (canEdit(a.y)) editTx(el.dataset.tx, null, {...a, onBack: () => openItemTx(m, idx, onBack)}); });   // 닫지 않고 바로 바꿔요 (닫은 뒤 열면 뒤로 가기 기록이 꼬여요)
  // 12/4: 거래 줄 밀어서(갤럭시는 꾹 눌러) 삭제 — 가계부 날짜 아래 거래 줄과 같아요(반복 거래도 다시 안 생겨요)
  $('#ed').querySelectorAll('.txw2').forEach(w => { const el = w.querySelector('[data-tx]'), a = txAt(el);
    txRowDel(w, el, {id: el.dataset.tx, ...a, refresh: () => openItemTx(m, idx, onBack)}); });
  if ($('#mvOn')) $('#mvOn').onclick = () => openItemTx(m, idx, onBack, new Set());
  if (ed){   // 12/4: '세부분류 관리' 줄은 뺐어요(요청) — 세부분류는 분류 관리 화면에서
    $('#itMemo').onchange = () => { const v = $('#itMemo').value.trim(); if (v !== str(it.memo)){ commit([{t: 'b', y, m, kind: it.kind, name: it.name, idx: occ(Y.budget[m], it, bKey), f: 'memo', v, o: str(it.memo)}]); toast('메모를 저장했어요'); } }; }
}
/* 12/4: 이 달 거래 전체 화면도 옆으로 밀면 전체 → 수입 → 지출 → 저축 (가계부 화면 밀기와 같은 규칙)
   - 목록이 손가락을 따라 움직이고, 충분히 밀면 다음/이전 탭. 끝 탭에서는 제자리로
   - 밀어서 삭제 줄 위에서는 삭제 쪽(왼쪽으로 밀기)은 줄이 쓰고, 오른쪽으로 밀면 이전 탭 (갤럭시는 꾹 눌러 삭제라 양쪽 다 탭 이동)
   - 왼쪽 가장자리는 뒤로 가기 밀기에 양보 */
const MTX_TABS = ['all', '수입', '지출', '저축'];
let mtxSW = null;
function mtxSwipe(y, m){
  mtxSW = {y, m};
  const ed = $('#ed'); if (ed.__mtx) return; ed.__mtx = 1;
  // 12/7: 옆 탭 목록(G)을 미리 그려 손가락을 따라 함께 들어오게 — 놓으면 끝까지 밀린 그 목록이 그대로 진짜 목록이 돼요(다시 미끄러지지 않아요)
  let onRow = false, rowW = null, L = null, G = null, gk = null, pill = null, pn = 0;
  const pillFor = n => { if (pill && pn === n) return pill; pill?.drop(); pill = segPill(null, n, $('#segMtx')); pn = n; return pill; };   // 12/7 #8: 탭 표시도 손가락을 따라
  const gap = () => (L ? L.offsetWidth : innerWidth) + 16;
  const dropG = () => { G?.remove(); G = null; gk = null; };
  const reset = () => { const p = pill; pill = null; if (p){ p.set(0, 'transform .18s ease, width .18s'); setTimeout(() => p.drop(), 190); } if (L){ L.style.transition = 'transform .18s ease'; L.style.transform = ''; } if (G){ const g = G, d = +g.dataset.d; g.style.transition = 'transform .18s ease'; g.style.transform = `translateX(${d * gap()}px)`; setTimeout(() => { if (G === g) dropG(); else g.remove(); }, 190); } };
  const ghost = n => { const k = MTX_TABS[n]; if (G && gk === k) return G; dropG(); if (!L || !k) return null;
    const g = document.createElement('section'); g.className = 'card mtxl mtxg'; g.setAttribute('aria-hidden', 'true'); g.inert = true; g.innerHTML = mtxRows(mtxSW.y, mtxSW.m, k);
    g.style.cssText = `position:absolute;top:${L.offsetTop}px;left:${L.offsetLeft}px;width:${L.offsetWidth}px;margin:0;pointer-events:none`;
    L.after(g); G = g; gk = k; return g; };   // (#ed가 기준 상자라 위치는 L과 같은 자리)
  hSwipe(ed, {
    start: (e, X) => { if (!$('#segMtx') || X < 28 || X > innerWidth - 28 || e.target.closest('input,select,textarea,.dlg-bg')) return false;
      rowW = IS_ANDROID ? null : e.target.closest('.swrap'); onRow = !!rowW; L = $('#ed .mtxl:not(.mtxg)'); dropG(); if (L) L.style.transition = ''; return true; },
    lock: dx => !(onRow && (dx < 0 || rowW.classList.contains('sw'))),
    move: dx => { const i = MTX_TABS.indexOf(mtxKind), d = dx < 0 ? 1 : -1, n = i + d, edge = n < 0 || n >= MTX_TABS.length;
      if (L) L.style.transform = `translateX(${edge ? dx / 4 : dx}px)`;   // 끝 탭이면 살짝만(더 갈 데 없음)
      if (edge){ dropG(); pill?.drop(); pill = null; return; } pillFor(d)?.set(Math.min(1, Math.abs(dx) / gap())); const g = ghost(n); if (g){ g.dataset.d = d; g.style.transition = 'none'; g.style.transform = `translateX(${d * gap() + dx}px)`; } },
    end: dx => { const i = MTX_TABS.indexOf(mtxKind), d = dx < 0 ? 1 : -1, n = i + d;
      if (Math.abs(dx) < Math.min(90, innerWidth * .22) || n < 0 || n >= MTX_TABS.length || !mtxSW || !G) return reset();
      const ez = 'transform .2s cubic-bezier(.25,.85,.3,1)', B = [...$('#segMtx').querySelectorAll('button')];
      L.style.transition = ez; L.style.transform = `translateX(${-d * gap()}px)`; G.style.transition = ez; G.style.transform = 'translateX(0)';
      if (pill){ pill.set(1, 'transform .2s cubic-bezier(.25,.85,.3,1), width .2s'); pill = null; } else B.forEach((b, k) => b.classList.toggle('on', k === n));   // 탭 표시는 목록과 함께 끝까지
      haptic?.('light');
      setTimeout(() => { const sc = $('#ed').scrollTop; mtxKind = MTX_TABS[n]; edQuiet = true; try { openMonthTx(mtxSW.y, mtxSW.m, true); } finally { edQuiet = false; }
        const E = $('#ed'); E.scrollTop = Math.min(sc, E.scrollHeight - E.clientHeight); G = null; gk = null; }, 210); },
    cancel: reset});
}

/* 12/4: 이 달 거래 전체 (가계부 달력 날짜 카드 끝 '○월 거래 전체 보기') — 합계 · 전체/수입/지출/저축 · 날짜별 묶음(최근 날짜부터)
   줄을 누르면 고치고(뒤로 오면 이 화면), 밀면(갤럭시는 꾹 눌러) 삭제 */
let mtxKind = 'all';
// 12/7: 이 달 거래 목록 안쪽(전체·수입·지출·저축) — 밀 때 옆 탭 목록을 미리 그려 손가락을 따라 들어오게 같이 써요
function mtxRows(y, m, kind){
  const T = perTx(y, m), EXPK = EXP_KINDS, pick = t => kind === 'all' || (kind === '지출' ? EXPK.includes(t.kind) : t.kind === kind);
  const L = T.filter(pick).sort((a, z) => z._dt - a._dt || (a.kind === '수입') - (z.kind === '수입') || z.amt - a.amt);
  const g = new Map(); for (const t of L){ const k = +t._dt; if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  return [...g].map(([k, D]) => { const d = new Date(k), sum = D.reduce((a, t) => a + (t.kind === '수입' ? t.amt : -t.amt), 0);
      return `<div class="dayhead mtxd"><b>${d.getMonth() + 1 !== m ? `${d.getMonth() + 1}월 ` : ''}${d.getDate()}일 ${WD[d.getDay()]}요일</b><span class="num">${sum > 0 ? '+' : ''}${fmtWon(sum)}원</span></div>` + D.map(t => txRowHtml(t, canEdit(t._y))).join(''); }).join('') || `<p class="note" style="margin:6px 0">${kind === 'all' ? '이 달 거래가 없어요' : `이 달 ${kind} 거래가 없어요`}</p>`;
}
function openMonthTx(y, m, keep){
  if (!keep) mtxKind = 'all';
  const T = perTx(y, m), R = perRange(y, m), b = pMonth(m, y), EXPK = EXP_KINDS;
  const cnt = k => T.filter(t => k === 'all' || (k === '지출' ? EXPK.includes(t.kind) : t.kind === k)).length;
  const sc = $('#ed').classList.contains('on') ? $('#ed').scrollTop : 0;
  const bk = openEd(`<h4>${m}월 거래${R.cal ? '' : ` <small>(${perShort(R)})</small>`} <button class="ex" id="edX">닫기</button></h4>
    <section class="card"><div class="sum3 num"><div>수입<b class="inc">${money(b.income)}</b></div><div>지출<b class="exp">${money(b.expense)}</b></div><div>저축<b class="sav">${money(b.save)}</b></div></div></section>
    <div class="seg mtxseg" id="segMtx">${[['all', '전체'], ['수입', '수입'], ['지출', '지출'], ['저축', '저축']].map(([v, l]) => `<button type="button" data-v="${v}">${l}${v === 'all' ? ` ${cnt('all')}` : ''}</button>`).join('')}</div>
    <section class="card mtxl">${mtxRows(y, m, mtxKind)}</section>`, {tall: true});
  $('#ed').scrollTop = bk != null ? bk : keep ? sc : 0;   // 12/6 #6: 거래 화면에서 돌아오면 목록을 보던 자리 그대로(예전엔 거래 화면의 스크롤 값을 써서 목록이 두 번 그려진 것처럼 튀었어요)
  $('#edX').onclick = closeEd;
  seg('#segMtx', mtxKind, v => { mtxKind = v; openMonthTx(y, m, true); $('#ed').scrollTop = 0; });
  mtxSwipe(y, m);
  $('#ed').querySelectorAll('.txw').forEach(w => { const el = w.querySelector('[data-tx]'), a = txAt(el) || {y, m};
    el.onclick = () => editTx(el.dataset.tx, null, {...a, onBack: () => openMonthTx(y, m, true)});   // 닫지 않고 바로 (뒤로 오면 이 목록)
    txRowDel(w, el, {id: el.dataset.tx, ...a, refresh: () => openMonthTx(y, m, true)}); });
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
