// 가계부 › 거래 입력·고치기 · 반복 거래 관리 (ledger-budget.js 다음에 읽어요)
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
  // 개인 시트가 있으면 거래마다 공유/개인 쪽이 있어요. 고친 거래의 쪽을 바꾸면 '옮기기'로 저장해요 (personal.js)
  const hasPs = S.isGoogle && !!gfileOf(y, 'p') && S.shareOn, side0 = old ? sideOf(old.name) : S.scope === 'p' ? 'p' : 's';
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
  const snapTx = () => JSON.stringify([st.side, Number.isNaN(st.amt) ? 'nan:' + (st.amtTxt || '') : st.amt ?? null,   // 12/3 QA: 숫자 아닌 글자가 섞이면(NaN) 바뀐 걸로 못 봤어요
    st.kind, st.name, st.sub || '', st.m, st.d, st.pay || '', st.memo || '', !!st.rep]);
  let keepNow = () => {}, init = null;
  const dirtyTx = () => { keepNow(); return init != null && snapTx() !== init; };
  const draw = () => {
    defItem(); if (init == null) init = snapTx();
    const amtV = st.amtTxt ?? (st.amt ? fmtWon(st.amt) : '');
    openEd(`<h4>${old ? '거래 고치기' : '거래 추가'} <button class="ex" id="edX">취소</button></h4><div style="height:6px"></div>
      ${modeSeg('txKind', st.mode)}
      <div class="frm">${frowAmt('txAmt', '금액', amtV)}
        ${sideRow ? `<div class="fr mvrow"><span class="fl">시트</span>${segH('txSide', [['s', '공유'], ['p', '개인']], st.side)}</div>` : ''}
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
    // 시트(공유/개인) 바꾸기: 항목은 그대로 두고 그쪽의 같은 이름 항목으로 (없으면 저장할 때 만들어요). 새 거래는 그쪽 항목에서 골라요
    if ($('#txSide')) $('#txSide').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.side === b.dataset.v) return; st.side = b.dataset.v;
      const its = itemsFor(y, st.m, st.mode, st.side), base = pOff(st.name), hit = its.find(i => pOff(i.name) === base && i.kind === st.kind) || its.find(i => pOff(i.name) === base);
      if (hit){ st.mk = false; st.kind = hit.kind; st.name = hit.name; draw(); }
      else if (old && st.name){ st.mk = true; st.name = pName(base, st.side === 'p'); draw(); }
      else { st.mk = false; st.name = null; st.sub = ''; draw(); openPick(); } });
    if ($('#txPayB')) $('#txPayB').onclick = () => { keep(); payPicker(st.pay, p => { st.pay = p; draw(); }); };
    $('#txDate').onchange = () => { if (!$('#txDate').value){ $('#txDate').value = `${y}-${pad(st.m)}-${pad(st.d)}`; return toast('날짜는 비울 수 없어요'); }   // 12/3 QA: 날짜를 지우면 말없이 이전 날짜로 저장됐어요
      const pm = st.m; keep(); if (st.m !== pm) draw(); else if ($('#txRepNote')) $('#txRepNote').textContent = repSpan(y, st.m, st.d); };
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
    // 공유 ↔ 개인으로 바꿨으면 옮기기: 들어갈 시트에 먼저 쓰고 원래 시트에서 지워요 (personal.js mvPair)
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
    ${KINDS.map(k => { const R = L.filter(r => r.kind === k); return R.length ? `<div class="ecard"><div class="etitle">${k}</div>${R.map(r => `<div class="row tap" data-ri="${L.indexOf(r)}"><div class="n">${esc(r.memo || r.sub || r.name)}<small>${nm(r.name)}${r.sub ? ' › ' + esc(r.sub) : ''} · ${repDayTxt(r.day, repRule(y, r))}${r.pay ? ' · ' + esc(r.pay) : ''}</small></div><div class="a num">${r.amt == null ? '금액 없음' : fmtWon(r.amt)}</div></div>`).join('')}</div>` : ''; }).join('') || ''}
    <button class="btn" id="rpAdd">+ 반복 거래 추가</button>`, {tall: L.length > 4});
  $('#edX').onclick = closeEd; $('#rpAdd').onclick = () => editRep(null);
  $('#ed').querySelectorAll('[data-ri]').forEach(el => el.onclick = () => editRep(+el.dataset.ri));
}
// 반복 날짜: 1~28일 + 말일(31로 저장 · 그 달 마지막 날에 들어가요). 예전에 고른 29·30일은 그대로 써요
// 12/4: 규칙(기간·매년)이 있으면 함께 적어요 — '매년 3월 15일' · '매달 15일 · 2027년 4월까지'
const repDayTxt = (d, R) => { const dd = d >= 31 ? '말일' : `${d}일`;
  return R?.t === 'y' ? `매년 ${R.m}월 ${dd}` : `매달 ${dd}${R?.t === 'u' ? ` · ${R.y}년 ${R.m}월까지` : ''}`; };
const repRuleTxt = R => R?.t === 'y' ? `매년 ${R.m}월` : R?.t === 'u' ? `${R.y}년 ${R.m}월까지` : '매달';
// 반복 고르기: 매달 · 매년(이 달) · 끝나는 달(시작 달부터 3년 안, 횟수 함께)
function repRulePicker(cur, start, mYear, onPick){
  const L = Array.from({length: 36}, (_, i) => { const t = start.y * 12 + start.m - 1 + i; return {y: Math.floor(t / 12), m: t % 12 + 1, n: i + 1}; });
  const it = (r, R, t, em = '') => `<button type="button" class="pli${rrEnc(R) === rrEnc(cur) ? ' on' : ''}" data-r="${r}"><span>${t}${em ? `<em>${em}</em>` : ''}</span><i>✓</i></button>`;
  const P = pickSheet({title: '반복', html: `<div class="rrpick">${it('m', {t: 'm'}, '매달')}${it('y' + String(mYear).padStart(2, '0'), {t: 'y', m: mYear}, `매년 ${mYear}월`)}
    <h6>기간 정하기</h6>${L.map(o => it(`u${o.y}${String(o.m).padStart(2, '0')}`, {t: 'u', y: o.y, m: o.m}, `${o.y}년 ${o.m}월까지`, `${o.n}회`)).join('')}</div>`});
  P.body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { P.close(); onPick(rrDec(b.dataset.r === 'm' ? null : b.dataset.r)); });
}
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
  st.rule = old ? repRule(y, old) : {t: 'm'};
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
        ${frowTap('rpRuleB', '반복', repRuleTxt(st.rule))}
        ${frowTap('rpDayB', '날짜', repDayTxt(st.day, st.rule.t === 'y' ? st.rule : null))}<input type="hidden" id="rpDay" value="${st.day}">
        ${frowIn('rpMemo', '이름', st.memo || '', '예: 넷플릭스, 적금')}</div>
      ${old ? '<button class="dtxt" id="rpDel">반복 그만하기</button>' : ''}<button class="btn" id="edSave">저장</button>`);
    bindWon($('#rpAmt'));
    const keep = () => { st.amtTxt = $('#rpAmt').value; st.amt = parseWon($('#rpAmt').value); st.day = Math.min(Math.max(+$('#rpDay').value || 1, 1), 31); st.memo = $('#rpMemo').value.trim(); };
    $('#rpKind').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.mode === +b.dataset.v) return; st.mode = +b.dataset.v; st.name = null; if (st.mode) st.pay = ''; draw(); });
    $('#rpItemB').onclick = () => { keep(); itemPicker({y, m, mode: st.mode, cur: {kind: st.kind, name: st.name, sub: st.sub}, U, onPick: r => { st.mk = false; st.kind = r.kind; st.name = r.name; st.sub = r.sub; if (r.newSub) st.newSub = r.newSub; if (!r.keep) draw(); else $('#rpItemB .fv').innerHTML = itemLabel(st.name, st.sub); }}); };
    if ($('#rpPayB')) $('#rpPayB').onclick = () => { keep(); payPicker(st.pay, p => { st.pay = p; draw(); }); };
    $('#rpDayB').onclick = () => { keep(); repDayPicker(st.day, d => { st.day = d; $('#rpDay').value = d; $('#rpDayB .fv').textContent = repDayTxt(d, st.rule.t === 'y' ? st.rule : null); }); };
    $('#rpRuleB').onclick = () => { keep(); repRulePicker(st.rule, startAt(st.day), st.rule.t === 'y' ? st.rule.m : m, R => { st.rule = R; draw(); }); };
    $('#edX').onclick = direct ? closeEd : openReps;
    if ($('#rpList')) $('#rpList').onclick = openReps;
    // 반복 거래를 만들거나 고치면 이번 달부터 바꿔요(12/3: 지난달을 보며 고쳐도 지난달 반복 목록은 그대로). 다음 해 시트는 보고 있는 달부터
    // 12/4: 반복 규칙(매달·기간·매년). 올해(보고 있는 달부터)와 다음 해 시트(있으면 열두 달)의 반복 목록을 규칙대로 맞춰요.
    //   이번 달 날짜가 이미 지났으면 다음 달부터(12월이면 내년 1월부터). 매년은 보고 있는 달(지났으면 내년 그 달)
    //   규칙은 시트 파일 속성(구글)·이 기기(기기 저장)에 적어 두었다가 다음 해 시트를 만들 때 써요 (meta.js rr)
    const now = new Date(), nY = now.getFullYear(), nM = now.getMonth() + 1, s0 = y === nY ? Math.max(m, nM) : m;
    const startAt = day => { const past = y === nY && s0 === nM && Math.min(day, daysIn(y, s0)) < now.getDate();
      return !past ? {y, m: s0} : s0 < 12 ? {y, m: s0 + 1} : {y: y + 1, m: 1}; };
    const save = rep => { const oid = old ? repId(old) : null, ops = [], R = rep ? st.rule : {t: 'm'}, y1 = y + 1, next = typeof nyNextOk === 'function' && nyNextOk(y);
      const a = rep ? startAt(rep.day) : {y, m: s0};
      // 매년: 그 달이 올해 아직 안 왔으면 올해부터, 지났으면(이번 달인데 날짜가 지난 것 포함) 내년부터
      const firstY = R.t !== 'y' ? a.y : y === nY && (R.m < nM || (R.m === nM && (a.y > y || a.m !== nM))) ? y1 : y;
      const plan = [[y, s0], ...(next ? [[y1, 1]] : [])].map(([Yr, from]) => ({Yr, from,
        put: !rep ? [] : R.t === 'y' ? (Yr >= firstY ? rrMonths(R, Yr, from) : []) : Yr < a.y ? [] : rrMonths(R, Yr, Yr === a.y ? Math.max(from, a.m) : from)}));
      if (rep && !plan.some(p => p.put.length)) return toast(R.t === 'u' && (R.y < a.y || (R.y === a.y && R.m < a.m)) ? '끝나는 달이 시작 달보다 앞이에요'
        : R.t === 'y' ? `올해 ${R.m}월은 지났어요. 내년 시트가 생기면 내년 ${R.m}월에서 추가해 주세요` : '이번 달 날짜가 지나서 올해는 넣을 달이 없어요');
      for (const {Yr, from, put} of plan){ const YY = S.years[Yr], ny = Yr === y1 ? {ny: 1} : {};
        if (rep && put.length && Yr === y1 && !ny12.some(mm => findBudget(YY, mm, rep.kind, rep.name, 0))) ops.push({t: 'addB', y: Yr, kind: rep.kind, name: rep.name, months: ny12, ny: 1});
        if (rep && st.newSub && rep.sub === st.newSub) for (const mm of put){ const it = findBudget(YY, mm, rep.kind, rep.name, 0);
          if (it && !(it.subs || []).includes(rep.sub)) ops.push({t: 'cat', y: Yr, m: mm, kind: rep.kind, name: rep.name, subs: [...(it.subs || []), rep.sub], bud: it.bud ?? null, ...ny}); }
        for (let mm = from; mm <= 12; mm++){ const L0 = YY.reps?.[mm] || [], L = L0.filter(r => repId(r) !== oid && (!rep || repId(r) !== repId(rep)));
          const L2 = put.includes(mm) ? [...L, rep] : L;
          if (L2.length !== L0.length || put.includes(mm)) ops.push({t: 'reps', y: Yr, m: mm, reps: L2, ny: 1}); }   // 다음 해도 여기서 직접 맞춰요(12월 기준 따라가기 안 씀)
        // 고치거나 그만두면: 미리 넣어 둔 앞날짜 거래(오늘 이후)는 지우고, 고친 내용으로 다시 넣어요. 지난 거래·건너뛴 달은 그대로
        if (oid) for (let mm = from; mm <= 12; mm++) for (const t of YY.tx?.[mm] || [])
          if (t.id === oid && !t.skip && new Date(Yr, mm - 1, t.d) > now) ops.push({t: 'tx', y: Yr, m: mm, act: 'del', tx: {id: t.id}});
      }
      // 규칙 적어 두기 (이름이 바뀌면 옛 규칙은 지워요)
      for (const Yr of [y, ...(next ? [y1] : [])]){ if (old && (!rep || repId(old) !== repId(rep))) setRepRule(Yr, old, null); if (rep) setRepRule(Yr, rep, R.t === 'm' ? null : R); }
      const f0 = rep && (plan[0].put[0] ? {y, m: plan[0].put[0]} : plan[1]?.put[0] ? {y: y1, m: plan[1].put[0]} : null);
      if (f0 && (f0.y !== y || f0.m !== s0)) toast(f0.y !== y ? `내년 ${f0.m}월부터 넣어요` : R.t === 'y' ? `${f0.m}월에 넣어요` : `이번 달 ${rep.day >= 31 ? '말일' : rep.day + '일'}은 지나서 ${f0.m}월부터 넣어요`);
      closeEd(); commit(ops); applyReps(); };
    $('#edSave').onclick = () => { keep(); if (st.amt == null || Number.isNaN(st.amt) || st.amt <= 0) return toast('금액을 넣어 주세요'); if (!st.name) return toast('항목을 골라 주세요');
      save({day: st.day, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : (st.pay || ''), memo: st.memo}); };
    if (old) $('#rpDel').onclick = async () => { if (await ask('', {title: '이 반복 거래를 그만할까요?', ok: '그만하기'})) save(null); };
  };
  draw();
}
