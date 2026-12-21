// 가계부 › 거래 입력·고치기 · 반복 거래 관리 (ledger-budget.js 다음에 읽어요)
/* 거래 입력 / 고치기 */
// 입력 구분(mode): 0 지출(고정비·변동비) · 1 수입 · 2 저축
const kindMode = k => k === '수입' ? 1 : k === '저축' ? 2 : 0;
// 고르기 목록에 보이는 항목 (지운 항목은 숨겨요)
// side: 'p'·'s'면 그쪽 시트 항목만 (보기와 상관없이 S.yAll에서), 없으면 지금 보기의 항목
function itemsFor(y, m, mode, side){ return ((side ? S.yAll : S.years)[y]?.budget?.[m] || []).filter(i => (mode === 1 || mode === true ? i.kind === '수입' : mode === 2 ? i.kind === '저축' : EXP_KINDS.includes(i.kind)) && !isHidB(y, i.kind, i.name) && (!side || sideOf(i.name) === side)); }
const modeSeg = (id, mode) => segH(id, [[0, '지출'], [1, '수입'], [2, '저축']], mode);
// 12/4: 거래 추가·고치기, 반복 거래 화면에서 옆으로 밀면 지출 → 수입 → 저축 (위 선택 버튼을 누른 것과 같아요)
//   아래 줄 카드가 손가락을 조금 따라오고, 충분히 밀면 옆 구분으로. 왼쪽 가장자리는 뒤로 가기, 입력칸 위는 그대로
(() => { let bar = null, L = null, pill = null, pn = 0;
  const segOf = () => $('#ed.on #txKind, #ed.on #rpKind');
  // 12/7 #8: 위 지출·수입·저축 선택 표시도 손가락을 따라 옆 칸으로 움직여요(메뉴 안 탭과 같게)
  const pillFor = n => { if (pill && pn === n) return pill; pill?.drop(); pill = segPill(null, n, bar); pn = n; return pill; };
  const back = () => { if (L){ L.style.transition = 'transform .18s ease'; L.style.transform = ''; } const p = pill; pill = null; if (p){ p.set(0, 'transform .18s ease, width .18s'); setTimeout(() => p.drop(), 190); } };
  hSwipe($('#ed'), {
    start: (e, X) => { bar = segOf(); if (!bar || X < 40 || X > innerWidth - 28 || e.target.closest('input,select,textarea,.psh-bg,.dlg-bg,.swrap')) return false;
      L = $('#ed .frm'); if (L) L.style.transition = ''; return true; },
    move: dx => { const B = [...bar.querySelectorAll('button')], i = B.findIndex(b => b.classList.contains('on')), edge = (dx > 0 && i === 0) || (dx < 0 && i === B.length - 1);
      if (L) L.style.transform = `translateX(${Math.max(-60, Math.min(60, edge ? dx / 6 : dx / 3))}px)`;
      if (edge){ pill?.drop(); pill = null; } else pillFor(dx < 0 ? 1 : -1)?.set(Math.min(1, Math.abs(dx) / (innerWidth * .6))); },
    end: dx => { const B = [...bar.querySelectorAll('button')], i = B.findIndex(b => b.classList.contains('on')), n = i + (dx < 0 ? 1 : -1);
      if (Math.abs(dx) < Math.min(80, innerWidth * .2) || n < 0 || n >= B.length) return back(); haptic?.('light');
      if (pill){ pill.set(1, 'transform .12s ease-out, width .12s'); pill = null; }   // 놓으면 표시는 끝까지(다시 그릴 때 새 막대로 바뀌어요)
      // 12/6 #2: 화면 전체를 다시 그리는 효과(swap) 없이, 아래 카드만 민 방향으로 이어서 넘어가요
      const d = dx < 0 ? 1 : -1; if (L){ L.style.transition = 'transform .12s ease-in, opacity .12s'; L.style.transform = `translateX(${-d * 70}px)`; L.style.opacity = '0'; }
      setTimeout(() => { const sc = $('#ed').scrollTop; edQuiet = true; try { B[n].click(); } finally { edQuiet = false; } $('#ed').scrollTop = sc;
        const N = $('#ed .frm'); if (!N) return; N.style.transition = 'none'; N.style.transform = `translateX(${d * 70}px)`; N.style.opacity = '0';
        requestAnimationFrame(() => requestAnimationFrame(() => { N.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s'; N.style.transform = ''; N.style.opacity = ''; setTimeout(() => { N.style.transition = ''; }, 220); })); }, 120); },
    cancel: back});
})();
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
function itemPicker({y, m, mode, cur, U, onPick, kinds, side, title = '항목', noAdd = false}){   // noAdd: 항목·세부분류를 새로 만들지 않는 곳(설정 › 위젯 버튼)
  let act = {kind: cur.kind, name: cur.name}, picked = false;
  const P = pickSheet({title, cls: 'pk2s'});
  const draw = () => {
    const its = itemsFor(y, m, mode, side).slice().sort((a, z) => (U[z.kind + '|' + z.name] || 0) - (U[a.kind + '|' + a.name] || 0));
    if (!its.some(i => i.kind === act.kind && i.name === act.name)){ const f = its[0]; act = f ? {kind: f.kind, name: f.name} : {kind: null, name: null}; }
    const it = its.find(i => i.kind === act.kind && i.name === act.name);
    const subs = (it?.subs || []).slice().sort((a, z) => (U['s|' + act.name + '|' + z] || 0) - (U['s|' + act.name + '|' + a] || 0));
    if (cur.sub && act.name === cur.name && act.kind === cur.kind && !subs.includes(cur.sub)) subs.unshift(cur.sub);
    const curSub = act.name === cur.name && act.kind === cur.kind ? cur.sub : '';
    P.set(`<div class="pk2"><div class="pk2-l">${noAdd ? '' : '<button type="button" class="add" data-add="1">+ 항목</button>'}${its.map(i => `<button type="button" data-k="${esc(i.kind + '|' + i.name)}"${i === it ? ' class="on"' : ''}>${nm(i.name)}<small>${i.kind}</small></button>`).join('')}</div>
      <div class="pk2-r">${it ? subs.map(s => `<button type="button" data-s="${esc(s)}"${s === curSub ? ' class="on"' : ''}><span>${esc(s)}</span>${s === curSub ? '<i>✓</i>' : ''}</button>`).join('') + (noAdd ? '' : `<button type="button" class="add" data-sadd="1">+ 세부분류</button>`) : '<div class="em">항목이 없어요</div>'}</div></div>`);
    P.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const [k, ...n] = b.dataset.k.split('|'); act = {kind: k, name: n.join('|')};
      const i2 = its.find(i => i.kind === act.kind && i.name === act.name); if (!(i2?.subs || []).length){ pick(act.kind, act.name, ''); return; } draw(); });
    P.body.querySelectorAll('[data-s]').forEach(b => b.onclick = () => pick(act.kind, act.name, b.dataset.s === curSub ? '' : b.dataset.s));
    const ad = P.body.querySelector('[data-add]'); if (ad) ad.onclick = async () => { const r = await newItemPop(y, kinds || (mode === 1 ? ['수입'] : mode === 2 ? ['저축'] : ['고정비', '변동비']), act.kind, side, !!side); if (!r) return; act = {kind: r.kind, name: r.name};
      // 12/7: 새 항목을 추가하면 고르지 않고 이 창으로 돌아와요 — 목록에 새 항목이 보이게(눌러서 고르거나 세부분류를 더할 수 있게)
      draw(); const nb = [...P.body.querySelectorAll('.pk2-l [data-k]')].find(b => b.dataset.k === act.kind + '|' + act.name); nb?.scrollIntoView({block: 'nearest'}); };
    // 12/4: 새 세부분류는 추가하는 즉시 저장해요(그 해 항목이 있는 모든 달). 전에는 거래·반복 거래를 저장할 때 마지막에 고른 것만 저장돼서, 두 개를 추가하면 앞의 것이 사라졌어요
    const sa = P.body.querySelector('[data-sadd]'); if (sa) sa.onclick = async () => { const s = await newSubPop(act.kind, act.name, subs); if (!s) return;
      const YA = S.yAll?.[y] || S.years[y], ops = [];
      for (let mm = 1; mm <= 12; mm++){ const f = findBudget(YA, mm, act.kind, act.name, 0); if (f && !(f.subs || []).includes(s)) ops.push({t: 'cat', y, m: mm, kind: act.kind, name: act.name, subs: [...(f.subs || []), s], bud: f.bud ?? null}); }
      if (ops.length) commit(ops);
      pick(act.kind, act.name, s, true); };
  };
  const pick = (kind, name, sub, isNew) => { picked = true; P.close(); onPick({kind, name, sub, newSub: isNew ? sub : null}); };
  draw();
  return P;
}
// 12/7 #27: 자산 연결 고르기 — 항목 고르기와 같은 두 칸(왼쪽 중분류·작게 대분류, 오른쪽 자산 항목). 맨 위 '연결 안 함'
function assetPicker(y, cur, onPick){
  const list = (S.years[y]?.assets || []).filter(a => !isHidA(y, a)), groups = [];
  for (const b of BIGS) for (const md of [...new Set(list.filter(a => a.big === b).map(a => a.mid))]) groups.push({big: b, mid: md, its: list.filter(a => a.big === b && a.mid === md)});
  let g = Math.max(0, groups.findIndex(x => cur && x.big === cur.big && x.mid === cur.mid));
  const P = pickSheet({title: '자산 연결', cls: 'pk2s'});
  const draw = () => { const G = groups[g];
    P.set(`<div class="pk2"><div class="pk2-l"><button type="button" class="add" data-none="1">연결 안 함</button>${groups.map((x, i) => `<button type="button" data-g="${i}"${i === g ? ' class="on"' : ''}>${esc(x.mid)}<small>${esc(x.big)}</small></button>`).join('')}</div>
      <div class="pk2-r">${G ? G.its.map(a => { const on = cur && aHide(a) === aHide(cur); return `<button type="button" data-a="${list.indexOf(a)}"${on ? ' class="on"' : ''}><span>${nm(a.small)}</span>${on ? '<i>✓</i>' : ''}</button>`; }).join('') : '<div class="em">자산 항목이 없어요</div>'}</div></div>`);
    P.body.querySelector('[data-none]').onclick = () => { P.close(); onPick(null); };
    P.body.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { g = +b.dataset.g; draw(); });
    P.body.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { P.close(); onPick(list[+b.dataset.a]); }); };
  draw(); return P;
}
// 결제수단 고르기
function payPicker(cur, onPick){
  const opts = [...PAY_OPTS, ...(cur && !PAY_OPTS.includes(cur) ? [cur] : [])];
  const P = pickSheet({title: '결제수단', html: opts.map(p => `<button type="button" class="pli${p === cur ? ' on' : ''}" data-p="${esc(p)}"><span>${esc(p)}</span><i>✓</i></button>`).join('')});
  P.body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { P.close(); onPick(b.dataset.p === cur ? '' : b.dataset.p); });
}
// at = 거래가 있는 실제 달 {y, m} (없으면 지금 보는 기간에서 고른 날짜의 달)
function editTx(id, presetDay, at, pre){   // pre: 위젯 버튼으로 연 새 거래 {kind, name, sub, pay, amt} (widget.js)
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
  if (!old && pre){ st.kind = pre.kind; st.name = pre.name; st.sub = pre.sub || ''; st.pay = pre.pay || ''; if (pre.amt > 0) st.amt = pre.amt; }
  const pad = n => String(n).padStart(2, '0');
  const txK0 = () => { const a = repStart(y, st.m, st.d); return ymK(a.y, a.m); };   // 12/4: 반복을 처음 넣을 달
  const defItem = () => { const its = itemsFor(y, st.m, st.mode, st.side).slice().sort((a, z) => (U[z.kind + '|' + z.name] || 0) - (U[a.kind + '|' + a.name] || 0));
    if (st.mk && st.name && sideOf(st.name) === st.side) return;   // 반대쪽에 없어서 저장할 때 만들 항목 (옮기기)
    if (!st.name || !(S.yAll[y].budget[st.m] || []).some(i => i.kind === st.kind && i.name === st.name) || kindMode(st.kind) !== st.mode || (st.side && sideOf(st.name) !== st.side)){ const f = its[0]; st.kind = f?.kind; st.name = f?.name; st.sub = ''; } };
  // 처음 연 때와 달라졌는지 (뒤로 가면 '저장하지 않고 나갈까요?')
  const snapTx = () => JSON.stringify([st.side, Number.isNaN(st.amt) ? 'nan:' + (st.amtTxt || '') : st.amt ?? null,   // 12/3 QA: 숫자 아닌 글자가 섞이면(NaN) 바뀐 걸로 못 봤어요
    st.kind, st.name, st.sub || '', st.m, st.d, st.pay || '', st.memo || '', st.rs?.mode ? st.rs.mode + [...st.rs.sel].sort().join() : '']);
  let keepNow = () => {}, init = null;
  const dirtyTx = () => { keepNow(); return init != null && snapTx() !== init; };
  const draw = () => {
    defItem(); if (init == null) init = snapTx();
    const amtV = st.amtTxt ?? (st.amt ? fmtWon(st.amt) : '');
    openEd(`<h4>${old ? '거래 수정' : '거래 추가'} <button class="ex" id="edX">취소</button></h4><div style="height:6px"></div>
      ${modeSeg('txKind', st.mode)}
      <div class="frm">${frowAmt('txAmt', '금액', amtV)}
        ${sideRow ? `<div class="fr mvrow"><span class="fl">시트</span>${segH('txSide', [['s', '공유'], ['p', '개인']], st.side)}</div>` : ''}
        ${frowTap('txItemB', '항목', itemLabel(st.name, st.sub))}
        ${st.mode ? '' : frowTap('txPayB', '결제수단', st.pay ? esc(st.pay) : '<span class="ph">선택 안 함</span>')}
        <label class="fr"><span class="fl">날짜</span><span class="fdate"><span class="fin" id="txDateV">${y}. ${st.m}. ${st.d}</span><input type="date" id="txDate" min="${y}-01-01" max="${y}-12-31" value="${y}-${pad(st.m)}-${pad(st.d)}" aria-label="날짜"></span></label>
        ${frowIn('txMemo', '메모', st.memo)}
        ${old ? '' : frowTap('txRuleB', '반복', st.rs?.mode ? repSelTxt(st.rs, txK0()) : '<span class="ph">안 함</span>')}</div>
      <div class="fhint" id="txHint"></div>
      <button class="btn" id="edSave">저장</button>${old ? '<button class="btn bdel" id="txDel">삭제</button>' : ''}`, {dirty: dirtyTx});   // 12/4: 자주 지우는 거래는 저장 아래 빨간 버튼(계정 삭제처럼 민감한 건 회색 글자 그대로)
    const inp = $('#txAmt'), hint = v => $('#txHint').textContent = v == null ? '' : isNaN(v) ? '숫자만 넣어 주세요 (예: 1.2만)' : fmtWon(v) === inp.value.replace(/\s/g, '') ? '' : '= ' + fmtWon(v) + '원';
    bindWon(inp, hint); hint(parseWon(inp.value));
    if (!old && !st.drawn) setTimeout(() => inp.focus({preventScroll: true}), 340);
    st.drawn = true;
    const keep = () => { st.amtTxt = inp.value; st.amt = parseWon(inp.value); st.memo = $('#txMemo').value.trim();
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
      const pm = st.m, pd = st.d; keep(); $('#txDateV').textContent = `${y}. ${st.m}. ${st.d}`; if (st.rs?.mode && st.rs.mode !== 'd' && (st.m !== pm || st.d !== pd)){ if (st.rs.mode === 'y') st.rs.ym = st.m; st.rs.sel = repFill(st.rs.sel, st.rs.mode, txK0(), st.rs.ym, st.rs.n); } if (st.m !== pm) draw(); else if (st.rs?.mode) $('#txRuleB .fv').textContent = repSelTxt(st.rs, txK0()); };
    // 12/4: 반복 — 안 함 · 매달 · 매년(이 거래 달) · 기간(○월까지). 반복 거래 화면과 같은 규칙으로 저장해요
    // 12/4: 반복 — 안 함 · 매달 · 매년(이 거래 달) · 횟수 + 들어가는 달(달 표). 반복 거래 화면과 같은 창
    if ($('#txRuleB')) $('#txRuleB').onclick = () => { keep(); repSelPicker(st.rs || {mode: null, sel: new Set(), ym: st.m, n: 12}, txK0(), st.d, v => { st.rs = v.mode ? {...v, ym: v.mode === 'y' ? st.m : v.ym} : null; draw(); }, true); };
    if (at?.onBack){ $('#edX').textContent = '뒤로'; $('#edX').onclick = at.onBack; } else $('#edX').onclick = closeEd;   // 검색·항목 거래 목록에서 열었으면 뒤로 가면 그 화면으로
    $('#edSave').onclick = () => { keep(); saveTx(); };
    if (old) $('#txDel').onclick = async () => { if (!(await askDel('이 거래를 삭제할까요?'))) return; closeEd();
      repMarkDone(y, m0, old.id); delTxUndo([{t: 'tx', y, m: m0, act: 'del', tx: {id: old.id}}], `${txLabel(old)} 거래를 삭제했어요`); };   // 12/4: 반복 거래도 줄을 지워요(넣은 달 표시가 있어서 다시 안 생겨요)
  };
  const saveTx = async () => {
    const YA = S.yAll[y];   // 반복 거래 목록·세부분류는 보기와 상관없이 전체에서 (보기 사본으로 쓰면 다른 쪽 반복 거래가 지워져요)
    if (st.amt == null || Number.isNaN(st.amt) || st.amt <= 0) return toast('금액을 넣어 주세요');
    if (!st.name) return toast('항목을 골라 주세요');
    if (!st.m || !st.d || st.d > daysIn(y, st.m)) return toast('날짜를 확인해 주세요');
    const ops = [], tx = {id: old ? old.id : newTxId(), d: st.d, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : st.pay, memo: st.memo, skip: false};
    if (st.newSub && st.sub === st.newSub) for (let mm = st.m; mm <= 12; mm++){ const it = findBudget(YA, mm, st.kind, st.name, 0);
      if (it && !(it.subs || []).includes(st.sub)) ops.push({t: 'cat', y, m: mm, kind: st.kind, name: st.name, subs: [...(it.subs || []), st.sub], bud: it.bud ?? null}); }
    if (st.rs?.mode){ const rep = {day: st.d, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : st.pay, memo: st.memo};
      if (!st.rs.sel.size) return toast('반복이 들어갈 달을 골라 주세요');
      const rops = repSaveSel(y, null, rep, st.rs.sel, repSelRule(st.rs, txK0()), st.newSub);
      tx.id = repId(rep); if (!tx.memo) tx.memo = '반복'; ops.push(...rops.filter(o => o.t !== 'cat')); }
    // 공유 ↔ 개인으로 바꿨으면 옮기기: 들어갈 시트에 먼저 쓰고 원래 시트에서 지워요 (personal.js mvPair)
    const moved = old && sideOf(old.name) !== sideOf(st.name);
    const to = sideOf(st.name), T = moved ? mvTarget(y, [st.m], st.kind, st.name, to) : null;
    if (moved){
      if (to === 's' && !(await ask('', {title: mvAsk(T, 1), ok: '옮기기'}))) return;
      mvEnsure(y, T);   // 반대쪽에 항목이 없으면 같은 이름으로 만들어요
      ops.length = 0; ops.push(...mvSubOps(y, st.m, st.kind, st.name, [st.sub]), ...mvPair(y, m0, old, st.m, tx));
    } else {
      if (old && st.m !== m0){ repMarkDone(y, m0, old.id); ops.push({t: 'tx', y, m: m0, act: 'del', tx: {id: old.id}}); }   // 반복 거래를 다른 달로 옮기면 원래 달에 다시 안 생기게
      ops.push({t: 'tx', y, m: st.m, act: 'set', tx});
    }
    const lb = perLabel(D0(y, st.m, st.d));   // 저장한 날짜가 들어가는 기간으로 가요
    closeEd(); if (lb.y !== S.year) setYear(lb.y); S.month.budget = lb.m; S.sel = {y, m: st.m, d: st.d};
    if (!st.mode && !moved) S.saveNote = () => budNote(lb.y, lb.m, st.kind, st.name);
    if (moved){ commit(ops, true); toast(mvDone(T, to, 1)); return; }
    commit(ops); if (st.rs?.mode) applyReps();   // 반복: 다음 달부터의 거래도 미리 넣어요
  };
  draw();
}

/* 반복 거래 관리 (12/4: 가계부 아래 '반복 거래' 버튼) — 보고 있는 달만이 아니라 올해 남은 달 전체에서 모아요
   (매년·기간 반복은 그 달에만 있어서, 보고 있는 달 목록만 보면 안 보였어요). 지난달에만 있던(끝난) 반복은 빼요 */
function repsAhead(y){
  const Y = S.years[y], now = new Date(), from = y === now.getFullYear() ? now.getMonth() + 1 : y < now.getFullYear() ? 12 : 1, M = new Map();
  const done = r => { const R = repRule(y, r); return R.t === 'u' && R.y * 12 + R.m <= y * 12 + from; };   // 이번 달로 끝나는(그만둔) 반복은 빼요
  for (let mm = from; mm <= 12; mm++) (Y.reps?.[mm] || []).forEach((r, i) => { const k = repId(r); if (!M.has(k) && !done(r)) M.set(k, {r, m: mm, i}); });
  return [...M.values()];
}
function openReps(){
  const y = S.year, Y = S.years[y]; if (!canEdit(y)) return toast(editNote(y));
  const L = repsAhead(y);
  openEd(`<h4>반복 거래 <button class="ex" id="edX">닫기</button></h4>
    ${KINDS.map(k => { const R = L.filter(x => x.r.kind === k); return R.length ? `<div class="ecard"><div class="etitle">${k}</div>${R.map(({r, m, i}) => `<div class="swrap rpw"><button class="sdel" aria-label="${esc(r.memo || r.name)} 반복 그만하기">삭제</button><div class="row tap" data-rm="${m}" data-ri="${i}"><div class="n">${esc(r.memo || r.sub || r.name)}<small>${nm(r.name)}${r.sub ? ' › ' + esc(r.sub) : ''} · ${repDayTxt(r.day, repRule(y, r).t === 'y' ? repRule(y, r) : null)}${r.pay ? ' · ' + esc(r.pay) : ''}</small></div><div class="a num">${r.amt == null ? '금액 없음' : fmtWon(r.amt)}</div></div></div>`).join('')}</div>` : ''; }).join('') || '<div class="esub">등록된 반복 거래가 없어요.</div>'}
    <button class="btn" id="rpAdd">+ 반복 거래 추가</button>`, {tall: L.length > 4});
  $('#edX').onclick = closeEd; $('#rpAdd').onclick = () => editRep(null);
  // 누르면 고치기 · 삭제는 기기에 맞게: 아이폰(웹)은 왼쪽으로 밀어 '삭제'(끝까지 밀면 바로), 갤럭시는 꾹 누르면 고치기·삭제 메뉴 (12/4)
  const stop = (m, i) => { const r = (S.years[y].reps[m] || [])[i]; if (!r) return openReps(); const ops = repApply(y, m, r, null); if (ops?.length){ commit(ops, true); applyReps(); toast(`${r.memo || r.sub || r.name} 반복을 그만했어요`); } openReps(); };
  $('#ed').querySelectorAll('.rpw').forEach(w => { const el = w.querySelector('[data-ri]'), m = +el.dataset.rm, i = +el.dataset.ri;
    el.onclick = () => editRep(i, false, m);
    if (!IS_ANDROID){ swipeDel(w, () => stop(m, i)); return; }
    w.querySelector('.sdel').remove(); longPress(el, () => { haptic('medium');
      const P = pickSheet({title: el.querySelector('.n').firstChild.textContent, html: `<button type="button" class="pli" data-a="e"><span>수정</span></button><button type="button" class="pli" data-a="d"><span>삭제</span></button>`});
      P.body.querySelector('[data-a=e]').onclick = () => { P.close(); editRep(i, false, m); };
      P.body.querySelector('[data-a=d]').onclick = () => { P.close(); stop(m, i); }; }); });
}
// 갤럭시(안드로이드)인지: 앱이면 Capacitor, 웹이면 브라우저 정보로
const IS_ANDROID = (() => { try { return window.Capacitor?.getPlatform?.() === 'android' || /Android/i.test(navigator.userAgent); } catch(e){ return false; } })();
// 꾹 누르기(0.5초, 손가락이 움직이면 취소). 누른 뒤 손을 떼도 일반 누르기(click)는 막아요
function longPress(el, fn){ let t = null, x0 = 0, y0 = 0, fired = false;
  el.addEventListener('pointerdown', e => { fired = false; x0 = e.clientX; y0 = e.clientY; clearTimeout(t); t = setTimeout(() => { fired = true; fn(); }, 500); });
  el.addEventListener('pointermove', e => { if (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10) clearTimeout(t); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => el.addEventListener(k, () => clearTimeout(t)));
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('click', e => { if (fired){ e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  // 손을 뗄 때 생기는 누르기가 방금 연 메뉴(바깥 누르면 닫힘)에 닿지 않게, 메뉴를 연 직후 0.6초 동안의 누르기 한 번은 버려요
  el.addEventListener('pointerup', () => { if (!fired) return; const eat = e => { e.stopImmediatePropagation(); e.preventDefault(); };
    document.addEventListener('click', eat, {capture: true, once: true}); setTimeout(() => document.removeEventListener('click', eat, true), 600); }); }
// 반복 날짜: 1~28일 + 말일(31로 저장 · 그 달 마지막 날에 들어가요). 예전에 고른 29·30일은 그대로 써요
// 12/4: 규칙(기간·매년)이 있으면 함께 적어요 — '매년 3월 15일' · '매달 15일 · 2027년 4월까지'
// 12/4: 목록은 '매달 N일'·'매년 M월 N일'만(기간·들어가는 달은 눌러서 '반복' 창에서)
const repDayTxt = (d, R) => { const dd = d >= 31 ? '말일' : `${d}일`;
  return R?.t === 'y' ? `매년 ${R.m}월 ${dd}` : `매달 ${dd}${R?.t === 'u' ? ` · ${R.y}년 ${R.m}월까지` : ''}`; };
const repRuleTxt = R => R?.t === 'y' ? `매년 ${R.m}월` : R?.t === 'u' ? `${R.y}년 ${R.m}월까지` : '매달';
// 반복 고르기: 매달 · 매년(이 달) · 끝나는 달(시작 달부터 3년 안, 횟수 함께)
/* 12/4: '반복' 한 줄 = 규칙(매달·매년·횟수) + 들어가는 달을 한 창에서 (반복 거래 화면·거래 추가(+) 화면 같이 써요)
   - 위 좌우 버튼으로 한 번에 채우고(이번 달부터, 지난 달은 그대로), 아래 달 표(한 해씩)에서 칸을 눌러 넣고 빼요(지난 달도)
   - 칸을 바꾸면 '직접 고른 상태'(mode 'd'). 들어가는 달은 시트가 있는 해(고칠 수 있는 거래 기록 시트)만 보여요
   - 저장할 때 각 달 시트의 반복 거래 칸을 그대로 맞추고(repSaveSel), 규칙은 다음 해 시트를 만들 때 쓰려고 적어 둬요 */
const repYears = () => Object.keys(S.years || {}).map(Number).filter(Y => S.years[Y]?.txMode && canEdit(Y)).sort((a, b) => a - b);
const ymK = (y, m) => y * 12 + m - 1, kY = k => Math.floor(k / 12), kM = k => k % 12 + 1, kTxt = k => `${kY(k)}.${kM(k)}`;
const repOnMonths = r => { const s = new Set(); if (!r) return s; const id = repId(r);
  for (const Y of repYears()) for (let m = 1; m <= 12; m++) if ((S.years[Y].reps?.[m] || []).some(x => repId(x) === id)) s.add(ymK(Y, m)); return s; };
// 한 번에 채우기: 이번 달(k0)부터 시트가 있는 해 끝까지 다시 칠해요(그 앞 달은 그대로)
function repFill(sel, mode, k0, ym, n){ const ys = repYears(), out = new Set([...sel].filter(k => k < k0));
  if (!ys.length) return out; const kEnd = ymK(ys[ys.length - 1], 12);
  for (let k = k0; k <= kEnd; k++){ if (!S.years[kY(k)]?.txMode) continue;
    if (mode === 'm' || (mode === 'y' && kM(k) === ym) || (mode === 'n' && k < k0 + n)) out.add(k); }
  return out; }
// 저장할 규칙(다음 해 시트를 만들 때 씀): 직접 고른 달이면 앞으로 남은 달이 시트 끝까지 다 차 있을 때만 '매달', 아니면 마지막 달까지
function repSelRule(st, k0){ if (st.mode === 'm') return {t: 'm'}; if (st.mode === 'y') return {t: 'y', m: st.ym};
  if (st.mode === 'n'){ const e = k0 + st.n - 1; return {t: 'u', y: kY(e), m: kM(e)}; }
  const ys = repYears(), kEnd = ys.length ? ymK(ys[ys.length - 1], 12) : k0, on = [...st.sel].sort((a, b) => a - b);
  let full = on.some(k => k >= k0); for (let k = k0; k <= kEnd && full; k++) if (S.years[kY(k)]?.txMode && !st.sel.has(k)) full = false;
  if (full) return {t: 'm'};
  const last = on[on.length - 1] ?? k0 - 1; return {t: 'u', y: kY(last), m: kM(last)}; }
// '반복' 줄 글자
function repSelTxt(st, k0){ if (!st.mode) return '';
  if (st.mode === 'm') return '매달'; if (st.mode === 'y') return `매년 ${st.ym}월`;
  if (st.mode === 'n'){ const pre = [...st.sel].filter(k => k < k0).sort((a, b) => a - b), tot = pre.length + st.n, f = pre[0] ?? k0;   // 지난 달(이미 들어간 달)까지 합쳐서
    return tot === 1 ? `${kTxt(f)} 한 번` : `${kTxt(f)} ~ ${kTxt(k0 + st.n - 1)} · ${tot}번`; }
  const on = [...st.sel].sort((a, b) => a - b); if (!on.length) return '들어가는 달 없음';
  return on.length === 1 ? `${kTxt(on[0])} 한 번` : `${kTxt(on[0])} ~ ${kTxt(on[on.length - 1])} · ${on.length}번`; }
// 처음 열 때 상태: 규칙과 시트에 실제로 있는 달로
function repSelInit(st, old, y, k0, ym){
  st.ym = ym; st.n = 12;
  if (!old){ st.mode = 'm'; st.sel = repFill(new Set(), 'm', k0, ym, 0); return; }
  st.sel = repOnMonths(old); const R = repRule(y, old);
  if (R.t === 'y'){ st.mode = 'y'; st.ym = R.m; return; }
  const fut = [...st.sel].filter(k => k >= k0).sort((a, b) => a - b), run = fut.every((k, i) => k === k0 + i);
  if (R.t === 'u'){ const e = ymK(R.y, R.m); if (run && e >= k0 && fut.length === Math.min(e, ymK(repYears().slice(-1)[0] || R.y, 12)) - k0 + 1){ st.mode = 'n'; st.n = e - k0 + 1; return; } st.mode = 'd'; return; }
  const ref = repFill(st.sel, 'm', k0, ym, 0); st.mode = ref.size === st.sel.size && [...ref].every(k => st.sel.has(k)) ? 'm' : 'd'; }
// 창: none이면 맨 앞에 '안 함'(거래 추가 화면). onApply(st 복사본)
function repSelPicker(st0, k0, day, onApply, none){
  const st = {mode: st0.mode, sel: new Set(st0.sel || []), ym: st0.ym, n: st0.n || 12}, ys = repYears();
  if (!ys.length) return toast('반복을 넣을 수 있는 시트가 없어요');
  const now = new Date(), kNow = ymK(now.getFullYear(), now.getMonth() + 1);
  const fut = [...st.sel].filter(k => k >= kNow).sort((a, b) => a - b);
  let Y = fut.length ? kY(fut[0]) : ys.includes(kY(k0)) ? kY(k0) : ys.includes(now.getFullYear()) ? now.getFullYear() : ys[0];
  const dd = m => (day >= 31 ? '말일' : Math.min(day, 31) + '일');
  const nextK = () => [...st.sel].sort((a, b) => a - b).find(k => k > kNow || (k === kNow && Math.min(day, daysIn(kY(k), kM(k))) >= now.getDate()));
  const P = pickSheet({title: '반복', html: '<div id="rsBody"></div>'}), B = P.body.querySelector('#rsBody');
  const draw = () => {
    const segs = [...(none ? [['none', '안 함']] : []), ['m', '매달'], ['y', '매년'], ['n', '횟수']], cur = st.mode === 'd' ? '' : (st.mode || 'none');
    const cnt = Array.from({length: 12}, (_, i) => st.sel.has(ymK(Y, i + 1))).filter(Boolean).length, nx = nextK();
    B.innerHTML = `<div class="seg rsel" id="rsSeg">${segs.map(([v, l]) => `<button type="button" data-r="${v}"${v === cur ? ' class="on"' : ''}>${l}</button>`).join('')}</div>
      ${st.mode === 'n' ? `<label class="rcnt"><span>${kY(k0)}년 ${kM(k0)}월부터</span><span><input id="rrN" inputmode="numeric" autocomplete="off" maxlength="3" value="${st.n}"><b>회</b></span></label>` : ''}
      ${st.mode === 'none' || !st.mode ? '' : `<div class="myh"><button type="button" id="rsPrev"${Y <= ys[0] ? ' disabled' : ''} aria-label="이전 해">‹</button><b id="rsY">${Y}년 · ${cnt}번</b><button type="button" id="rsNext"${Y >= ys[ys.length - 1] ? ' disabled' : ''} aria-label="다음 해">›</button></div>
      <div class="mgrid" id="rsGrid">${Array.from({length: 12}, (_, i) => { const k = ymK(Y, i + 1); return `<button type="button" data-k="${k}" class="${st.sel.has(k) ? 'on' : ''}${k < kNow ? ' past' : ''}${k === kNow ? ' now' : ''}">${i + 1}월</button>`; }).join('')}</div>
      <div class="msub"><span>다음</span><b>${nx != null ? `${kY(nx)}년 ${kM(nx)}월 ${dd()}` : '없음'}</b></div>`}
      <button type="button" class="btn mbtn" id="rrApply">완료</button>`;
    B.querySelectorAll('#rsSeg [data-r]').forEach(b => b.onclick = () => { const v = b.dataset.r;
      if (v === 'none'){ st.mode = 'none'; st.sel = new Set(); return draw(); }
      st.mode = v; st.sel = repFill(st.sel, v, k0, st.ym, st.n); draw(); if (v === 'n') setTimeout(() => B.querySelector('#rrN')?.focus({preventScroll: true}), 50); });
    const N = B.querySelector('#rrN'); if (N) N.oninput = () => { N.value = N.value.replace(/\D/g, ''); const n = +N.value; if (n >= 1 && n <= 120){ st.n = n; st.sel = repFill(st.sel, 'n', k0, st.ym, n); const g = B.querySelector('#rsGrid'), c = Array.from({length: 12}, (_, i) => st.sel.has(ymK(Y, i + 1))).filter(Boolean).length;
      g.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', st.sel.has(+x.dataset.k))); B.querySelector('#rsY').textContent = `${Y}년 · ${c}번`; } };
    B.querySelector('#rsPrev')?.addEventListener('click', () => { Y = ys[Math.max(0, ys.indexOf(Y) - 1)]; draw(); });
    B.querySelector('#rsNext')?.addEventListener('click', () => { Y = ys[Math.min(ys.length - 1, ys.indexOf(Y) + 1)]; draw(); });
    B.querySelectorAll('#rsGrid [data-k]').forEach(b => b.onclick = () => { const k = +b.dataset.k; st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); st.mode = 'd'; draw(); });
    B.querySelector('#rrApply').onclick = () => { if (st.mode === 'n' && !(st.n >= 1 && st.n <= 120)) return toast('횟수는 1~120으로 넣어 주세요'); P.close(); };
  };
  // 12/6 #3·#4: 고른 달은 창을 어떻게 닫든(완료·끌어 내리기·바깥 누르기) 그대로 반영해요 — 끌어 내려 닫으면 고른 게 사라져 '저장이 안 된다'로 보였어요
  P.onClose = () => { if (st.mode === 'n' && !(st.n >= 1 && st.n <= 120)) return; if (st.mode && st.mode !== 'none' && !st.sel.size) return toast('들어갈 달이 없어서 반복은 그대로예요');
    onApply({mode: st.mode === 'none' ? null : st.mode, sel: st.sel, ym: st.ym, n: st.n}); };
  draw();
}
// 저장: 시트가 있는 해마다 각 달 반복 거래 칸을 고른 달대로 맞추고, 거래도 맞춰요(12/4)
//   새로 넣은 달 → '넣은 달' 표시를 지워 applyReps가 거래를 넣어요(지난 달도) · 뺀 달 → 그 달의 이 반복 거래를 지워요(지난 달도)
//   그대로인 달인데 내용을 바꿨으면 → 앞날짜 거래만 지우고 다시 넣어요(지난 거래는 그대로)
function repSaveSel(y, old, rep, sel, R, newSub){
  const ops = [], now = new Date(), kNow = ymK(now.getFullYear(), now.getMonth() + 1), oid = old ? repId(old) : null, nid = repId(rep), ids = new Set([oid, nid].filter(Boolean)), same = old && JSON.stringify(old) === JSON.stringify({...old, ...rep});
  const ys = repYears(), ny12 = Array.from({length: 12}, (_, i) => i + 1);
  for (const Yr of ys){ const YY = S.yAll?.[Yr] || S.years[Yr], put = ny12.filter(mm => sel.has(ymK(Yr, mm))); let clr = 0;
    if (put.length && Yr !== y && !ny12.some(mm => findBudget(YY, mm, rep.kind, rep.name, 0))) ops.push({t: 'addB', y: Yr, kind: rep.kind, name: rep.name, months: ny12, ny: 1});
    if (newSub && rep.sub === newSub) for (const mm of put){ const it = findBudget(YY, mm, rep.kind, rep.name, 0);
      if (it && !(it.subs || []).includes(rep.sub)) ops.push({t: 'cat', y: Yr, m: mm, kind: rep.kind, name: rep.name, subs: [...(it.subs || []), rep.sub], bud: it.bud ?? null, ny: 1}); }
    for (let mm = 1; mm <= 12; mm++){ const L0 = YY.reps?.[mm] || [], on = sel.has(ymK(Yr, mm)), was = L0.some(r => ids.has(repId(r)));
      if (old && on && was && ymK(Yr, mm) < kNow) continue;   // 지난 달은 고친 내용(금액 등)을 안 바꿔요 — 이번 달부터(그 달 거래도 그대로)
      const L2 = []; let placed = false; for (const r of L0){ if (ids.has(repId(r))){ if (on && !placed){ L2.push(rep); placed = true; } } else L2.push(r); } if (on && !placed) L2.push(rep);
      if (JSON.stringify(L0) !== JSON.stringify(L2)) ops.push({t: 'reps', y: Yr, m: mm, reps: L2, ny: 1});
      const T = YY.tx?.[mm] || [];
      if (!on && was) for (const t of T) if (ids.has(t.id)) ops.push({t: 'tx', y: Yr, m: mm, act: 'del', tx: {id: t.id}});   // 뺀 달: 거래도 지워요(지난 달도)
      if (on && !was){ for (const t of T) if (ids.has(t.id) && t.skip) ops.push({t: 'tx', y: Yr, m: mm, act: 'del', tx: {id: t.id}}); clr |= 1 << (mm - 1); }   // 새로 넣은 달
      if (on && was && !same){ for (const t of T) if (ids.has(t.id) && !t.skip && new Date(Yr, mm - 1, t.d) > now){ ops.push({t: 'tx', y: Yr, m: mm, act: 'del', tx: {id: t.id}}); clr |= 1 << (mm - 1); } }
    }
    if (clr) raSet(Yr, rep, raGet(Yr, rep) & ~clr);
    if (old && oid !== nid) setRepRule(Yr, old, null);
    setRepRule(Yr, rep, R.t === 'm' ? null : R);
  }
  return ops;
}
// 매달 반복 안내: 다음 해 시트가 있으면 다음 해까지 이어져요
function repSpan(y, m, d){ const next = typeof nyNextOk === 'function' && nyNextOk(y);
  return `매달 ${d}일, ${next ? `${m}월부터 내년까지` : m < 12 ? `${m}~12월` : '올해는 12월만'}`; }
function repDayPicker(cur, onPick){
  const P = pickSheet({title: '반복 날짜', html: `<div class="dgrid num">${Array.from({length: 28}, (_, i) => `<button type="button" data-d="${i + 1}"${i + 1 === cur ? ' class="on"' : ''}>${i + 1}</button>`).join('')}${cur === 29 || cur === 30 ? `<button type="button" data-d="${cur}" class="on">${cur}</button>` : ''}<button type="button" class="last${cur >= 31 ? ' on' : ''}" data-d="31">말일</button></div>`});
  P.body.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { P.close(); onPick(+b.dataset.d); });
}
// 반복 거래를 만들거나 고치거나 그만둘 때 바꿀 내용(ops) — 반복 거래 화면·거래 추가(+) 화면·목록 밀어서 삭제가 같이 써요 (12/4)
//   이번 달부터 바꿔요(12/3: 지난달을 보며 고쳐도 지난달 반복 목록은 그대로). 올해(보고 있는 달 m부터)와 다음 해 시트(있으면 열두 달)를 규칙(매달·기간·매년)대로 맞춰요.
//   이번 달 날짜가 이미 지났으면 다음 달부터(12월이면 내년 1월부터). 매년은 m월(지났으면 내년 그 달)
//   규칙은 시트 파일 속성(구글)·이 기기(기기 저장)에 적어 두었다가 다음 해 시트를 만들 때 써요 (meta.js rr). 넣을 달이 없으면 안내하고 null
function repStart(y, m, day){ const now = new Date(), nY = now.getFullYear(), nM = now.getMonth() + 1, s0 = y === nY ? Math.max(m, nM) : m;
  const past = y === nY && s0 === nM && Math.min(day, daysIn(y, s0)) < now.getDate();
  return !past ? {y, m: s0} : s0 < 12 ? {y, m: s0 + 1} : {y: y + 1, m: 1}; }
function repApply(y, m, old, rep, R, newSub){
  const now = new Date(), nY = now.getFullYear(), nM = now.getMonth() + 1, s0 = y === nY ? Math.max(m, nM) : m;
  const oid = old ? repId(old) : null, ops = [], y1 = y + 1, next = typeof nyNextOk === 'function' && nyNextOk(y);
  // 12/4: 다음 해뿐 아니라 이미 만든 그 뒤 해 시트(2028년…)도 같이 맞춰요 — 반복을 지우면 2027년만 지워지고 2028년엔 남았어요
  const later = next ? laterYears(y) : [];
  R = rep ? (R || {t: 'm'}) : {t: 'm'};
  const a = rep ? repStart(y, m, rep.day) : {y, m: s0};
  // 매년: 그 달이 올해 아직 안 왔으면 올해부터, 지났으면(이번 달인데 날짜가 지난 것 포함) 내년부터
  const firstY = R.t !== 'y' ? a.y : y === nY && (R.m < nM || (R.m === nM && (a.y > y || a.m !== nM))) ? y1 : y;
  // 그만두기(rep 없음)는 이번 달은 그대로 두고 다음 달부터 빼요(이번 달 거래·목록 유지, 12/4). 12월이면 다음 해부터
  // 12/6 #5: 이번 달 날짜가 아직 안 왔으면 이번 달 것도 같이 빼요(안 빼면 지웠는데 이번 달에 그대로 남아 '삭제가 안 된다'로 보였어요). 이미 지난 거래는 그대로
  const curGo = !rep && old && y === nY && s0 === nM && Math.min(old.day, daysIn(y, s0)) > now.getDate();
  // 12/7: 아직 오지 않은 해(내년 시트)의 반복을 그만두면 그 해 1월부터 모두 빼요 — 예전엔 고른 달(예: 11월)을 '이번 달'처럼 남겨서 지워지지 않았어요
  const futY = !rep && old && y > nY;
  const st0 = rep ? [[y, s0], ...later.map(Yr => [Yr, 1])] : [...(futY ? [[y, 1]] : curGo ? [[y, s0]] : s0 < 12 ? [[y, s0 + 1]] : []), ...later.map(Yr => [Yr, 1])];
  const plan = st0.map(([Yr, from]) => ({Yr, from,
    put: !rep ? [] : R.t === 'y' ? (Yr >= firstY ? rrMonths(R, Yr, from) : []) : Yr < a.y ? [] : rrMonths(R, Yr, Yr === a.y ? Math.max(from, a.m) : from)}));
  if (rep && !plan.some(p => p.put.length)){ toast(R.t === 'u' && (R.y < a.y || (R.y === a.y && R.m < a.m)) ? '끝나는 달이 시작 달보다 앞이에요'
    : R.t === 'y' ? `올해 ${R.m}월은 지났어요. 내년 시트가 생기면 내년 ${R.m}월에서 추가해 주세요` : '이번 달 날짜가 지나서 올해는 넣을 달이 없어요'); return null; }
  for (const {Yr, from, put} of plan){ const YY = S.yAll?.[Yr] || S.years[Yr], ny = Yr > y ? {ny: 1} : {};
    if (rep && put.length && Yr > y && !ny12.some(mm => findBudget(YY, mm, rep.kind, rep.name, 0))) ops.push({t: 'addB', y: Yr, kind: rep.kind, name: rep.name, months: ny12, ny: 1});
    if (rep && newSub && rep.sub === newSub) for (const mm of put){ const it = findBudget(YY, mm, rep.kind, rep.name, 0);
      if (it && !(it.subs || []).includes(rep.sub)) ops.push({t: 'cat', y: Yr, m: mm, kind: rep.kind, name: rep.name, subs: [...(it.subs || []), rep.sub], bud: it.bud ?? null, ...ny}); }
    for (let mm = from; mm <= 12; mm++){ const L0 = YY.reps?.[mm] || [], L = L0.filter(r => repId(r) !== oid && (!rep || repId(r) !== repId(rep)));
      const L2 = put.includes(mm) ? [...L, rep] : L;
      if (L2.length !== L0.length || put.includes(mm)) ops.push({t: 'reps', y: Yr, m: mm, reps: L2, ny: 1}); }   // 다음 해도 여기서 직접 맞춰요(12월 기준 따라가기 안 씀)
    // 고치거나 그만두면: 미리 넣어 둔 앞날짜 거래(오늘 이후)는 지우고, 고친 내용으로 다시 넣어요. 지난 거래·건너뛴 달은 그대로
    if (oid) for (let mm = from; mm <= 12; mm++) for (const t of YY.tx?.[mm] || [])
      if (t.id === oid && !t.skip && new Date(Yr, mm - 1, t.d) > now) ops.push({t: 'tx', y: Yr, m: mm, act: 'del', tx: {id: t.id}});
  }
  // 새로 넣을 달은 '넣은 달' 표시를 지워요 → applyReps가 그 달 거래를 (다시) 넣어요 (meta.js ra)
  if (rep) for (const {Yr, put} of plan) if (put.length) raSet(Yr, rep, raGet(Yr, rep) & ~put.reduce((b, mm) => b | (1 << (mm - 1)), 0));
  // 규칙 적어 두기 (이름이 바뀌면 옛 규칙은 지워요)
  for (const Yr of [y, ...later]){ if (old && (!rep || repId(old) !== repId(rep))) setRepRule(Yr, old, null); if (rep) setRepRule(Yr, rep, R.t === 'm' ? null : R); }
  if (!rep && old) setRepRule(y, old, futY ? {t: 'u', y: y - 1, m: 12} : curGo ? (s0 > 1 ? {t: 'u', y, m: s0 - 1} : {t: 'u', y: y - 1, m: 12}) : {t: 'u', y, m: s0});   // 그만두기: '이번 달까지'로 적어 둬요 → 목록에서 빠지고, 다음 해 시트를 만들 때도 안 옮겨요
  const f0 = rep && (plan[0]?.put[0] ? {y, m: plan[0].put[0]} : plan[1]?.put[0] ? {y: plan[1].Yr, m: plan[1].put[0]} : null);
  if (f0 && (f0.y !== y || f0.m !== s0)) toast(f0.y !== y ? `내년 ${f0.m}월부터 넣어요` : R.t === 'y' ? `${f0.m}월에 넣어요` : `이번 달 ${rep.day >= 31 ? '말일' : rep.day + '일'}은 지나서 ${f0.m}월부터 넣어요`);
  return ops;
}
function editRep(ri, direct, atM){   // atM: 반복 거래 목록에서 고를 때 그 반복이 있는 달 (12/4)
  const y = S.year, m = atM || S.month.budget, Y = S.years[y], old = ri != null ? (Y.reps[m] || [])[ri] : null;
  const st = old ? {...old, mode: kindMode(old.kind)} : {mode: 0, day: 1, kind: null, name: null, sub: '', amt: null, pay: '', memo: ''};
  const R0 = old ? repRule(y, old) : {t: 'm'}, k0 = () => { const a = repStart(y, m, st.day); return ymK(a.y, a.m); };
  st.rs = {}; repSelInit(st.rs, old, y, k0(), R0.t === 'y' ? R0.m : m);
  st.link = old ? repLinkAsset(y, old) : null;   // 12/7 #27: 이어 둔 자산 항목   // st.mode는 지출·수입·저축이라 반복 상태는 st.rs에 따로   // 12/4: 반복 = 규칙 + 들어가는 달(달 표)
  const U = usage(y);
  const draw = () => {
    const its = itemsFor(y, m, st.mode);
    if (!(S.years[y].budget[m] || []).some(i => i.kind === st.kind && i.name === st.name) || kindMode(st.kind) !== st.mode){ st.kind = its[0]?.kind; st.name = its[0]?.name; st.sub = ''; }
    const amtV = st.amtTxt ?? (st.amt != null ? fmtWon(st.amt) : '');
    const nRep = repsAhead(y).length;
    openEd(`<h4>${old ? '반복 거래 수정' : '반복 거래 추가'} <button class="ex" id="edX">취소</button></h4>
      ${!old && nRep ? `<button class="elink" id="rpList">등록된 반복 거래 ${nRep}개 보기 ›</button>` : '<div style="height:6px"></div>'}
      ${modeSeg('rpKind', st.mode)}
      <div class="frm">${frowAmt('rpAmt', '금액', amtV)}
        ${frowTap('rpItemB', '항목', itemLabel(st.name, st.sub))}
        ${st.mode ? '' : frowTap('rpPayB', '결제수단', st.pay ? esc(st.pay) : '<span class="ph">선택 안 함</span>')}
        ${frowTap('rpRuleB', '반복', repSelTxt(st.rs, k0()))}
        ${frowTap('rpDayB', '날짜', repDayTxt(st.day, st.rs.mode === 'y' ? {t: 'y', m: st.rs.ym} : null))}
        ${frowIn('rpMemo', '이름', st.memo || '', '예: 넷플릭스, 적금')}
        ${frowTap('rpLinkB', '자산 연결', st.link ? nm(st.link.small) : '<span class="ph">연결 안 함</span>')}<input type="hidden" id="rpDay" value="${st.day}"></div>
      <button class="btn" id="edSave">저장</button>${old ? '<button class="btn bdel" id="rpDel">반복 그만하기</button>' : ''}`);
    bindWon($('#rpAmt'));
    const keep = () => { st.amtTxt = $('#rpAmt').value; st.amt = parseWon($('#rpAmt').value); st.day = Math.min(Math.max(+$('#rpDay').value || 1, 1), 31); st.memo = $('#rpMemo').value.trim(); };
    $('#rpKind').querySelectorAll('button').forEach(b => b.onclick = () => { keep(); if (st.mode === +b.dataset.v) return; st.mode = +b.dataset.v; st.name = null; if (st.mode) st.pay = ''; draw(); });
    $('#rpItemB').onclick = () => { keep(); itemPicker({y, m, mode: st.mode, cur: {kind: st.kind, name: st.name, sub: st.sub}, U, onPick: r => { st.mk = false; st.kind = r.kind; st.name = r.name; st.sub = r.sub; if (r.newSub) st.newSub = r.newSub; if (!r.keep) draw(); else $('#rpItemB .fv').innerHTML = itemLabel(st.name, st.sub); }}); };
    if ($('#rpPayB')) $('#rpPayB').onclick = () => { keep(); payPicker(st.pay, p => { st.pay = p; draw(); }); };
    $('#rpDayB').onclick = () => { keep(); repDayPicker(st.day, d => { st.day = d; $('#rpDay').value = d; $('#rpDayB .fv').textContent = repDayTxt(d, st.rs.mode === 'y' ? {t: 'y', m: st.rs.ym} : null); refill(); $('#rpRuleB .fv').textContent = repSelTxt(st.rs, k0()); }); };
    // 12/16: ⓘ는 줄 버튼 '안'이 아니라 '옆'에 따로 둔 버튼이에요(버튼 안에 버튼을 넣지 않게 · 화면 읽기에서 따로 잡히게).
    //   줄 안에는 모양만(aria-hidden), 진짜 버튼은 줄 바로 뒤에 두고 그 모양 위에 겹쳐요. 줄을 누르면 자산 고르기, ⓘ를 누르면 설명
    $('#rpLinkB .fl').insertAdjacentHTML('beforeend', '<span class="finfo" aria-hidden="true">i</span>');
    $('#rpLinkB').insertAdjacentHTML('afterend', '<button type="button" class="finfo-hit" id="rpLinkI" aria-label="자산 연결 설명"></button>');
    const liPlace = () => { const b = $('#rpLinkI'), ph = $('#rpLinkB .finfo'); if (!b || !ph) return; const par = b.offsetParent || b.parentElement, r = ph.getBoundingClientRect(), pr = par.getBoundingClientRect();
      b.style.left = (r.left - pr.left + r.width / 2 - 22 + par.scrollLeft) + 'px'; b.style.top = (r.top - pr.top + r.height / 2 - 22 + par.scrollTop) + 'px'; };
    $('#rpLinkB').parentElement.classList.add('finfo-wrap'); liPlace(); requestAnimationFrame(liPlace);
    if (window.ResizeObserver){ const ro = new ResizeObserver(() => { if (!$('#rpLinkI')) return ro.disconnect(); liPlace(); }); ro.observe($('#rpLinkB')); }
    $('#rpLinkI').onclick = e => { e.stopPropagation(); linkInfo(); };
    $('#rpLinkB').onclick = () => { keep(); assetPicker(y, st.link, a => { st.link = a; if (a && !st.memo && !isP(a.small)) st.memo = a.small; draw(); }); };   // 이름이 비어 있으면 자산 이름으로(개인 항목 이름은 함께 쓰는 시트에 적히지 않게 빼요)
    $('#rpRuleB').onclick = () => { keep(); repSelPicker(st.rs, k0(), st.day, v => { Object.assign(st.rs, v); if (!st.rs.mode) st.rs.mode = 'm'; draw(); }); };
    $('#edX').onclick = direct ? closeEd : openReps;
    if ($('#rpList')) $('#rpList').onclick = openReps;
    const startAt = day => repStart(y, m, day);
    const refill = () => { if (['m', 'y', 'n'].includes(st.rs.mode)) st.rs.sel = repFill(st.rs.sel, st.rs.mode, k0(), st.rs.ym, st.rs.n); };   // 날짜가 바뀌면 처음 넣을 달도 바뀌어요
    const save = rep => { if (rep) refill(); if (rep && !st.rs.sel.size) return toast('반복이 들어갈 달을 골라 주세요');
      const ops = rep ? repSaveSel(y, old, rep, st.rs.sel, repSelRule(st.rs, k0()), st.newSub) : repApply(y, m, old, null); if (!ops) return;
      if (rep) for (const Yr of [y, ...laterYears(y)]){ if (old && repId(old) !== repId(rep)) repLinkSet(Yr, old, null); repLinkSet(Yr, rep, st.link); }   // 12/7: 자산 연결은 이 해와 다음 해들 모두
      closeEd(); commit(ops); applyReps(); };
    $('#edSave').onclick = () => { keep(); if (st.amt == null || Number.isNaN(st.amt) || st.amt <= 0) return toast('금액을 넣어 주세요'); if (!st.name) return toast('항목을 골라 주세요');
      save({day: st.day, kind: st.kind, name: st.name, sub: st.sub, amt: st.amt, pay: st.mode ? '' : (st.pay || ''), memo: st.memo}); };
    if (old) $('#rpDel').onclick = async () => { if (await ask('', {title: '이 반복 거래를 그만할까요?', ok: '그만하기'})) save(null); };
  };
  draw();
}

// 12/4: 가계부 날짜 아래 거래 줄 — 아이폰(웹)은 왼쪽으로 밀어 '삭제', 갤럭시는 꾹 누르면 고치기·삭제 메뉴. 누르면 고치기(그대로)
//   반복 거래로 들어간 거래도 줄을 지우고 '넣은 달' 표시만 남겨요(다시 안 생겨요, 거래 화면의 '삭제'와 같아요)
// 반복 거래로 들어간 거래를 지우면: 그 달을 '넣은 달'로 표시해 두고 줄을 지워요 → 앱·엑셀 어디서 봐도 지워져 있고 다시 생기지 않아요 (12/4)
function repMarkDone(y, m, id){ if (!String(id).startsWith('R')) return; const r = (S.yAll?.[y]?.reps?.[m] || []).find(x => repId(x) === id); if (r) raSet(y, r, raGet(y, r) | (1 << (m - 1))); }
function txDrop(id, y, m){ const t = (S.years[y]?.tx?.[m] || []).find(x => x.id === id); if (!t) return render();
  repMarkDone(y, m, id); delTxUndo([{t: 'tx', y, m, act: 'del', tx: {id}}], `${txLabel(t)} 거래를 삭제했어요`); }
const txLabel = t => pClean(t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name));
/* 12/15: 거래 삭제 되돌리기 — 지우면 화면에서는 바로 빠지고 아래에 '삭제했어요 · 되돌리기'가 5초 보여요.
   시트에는 그 5초(+조금)가 지난 뒤에 지워요(commit hold → flushQueue가 기다림). 되돌리면 기다리던 삭제를 빼고 원래 자리에 다시 넣어요 → 시트는 건드리지 않아요.
   이미 시트로 보낸 뒤라면(드문 경우) 같은 거래를 다시 넣어요. 반복 거래의 '넣은 달' 표시는 그대로 둬요(거래가 다시 있으니 새로 생기지 않아요) */
const UNDO_MS = 5000;
function delTxUndo(ops, msg){
  const keep = ops.filter(o => o.t === 'tx' && o.act === 'del').map(o => { const L = S.yAll?.[o.y]?.tx?.[o.m] || [], i = L.findIndex(t => t.id === o.tx.id);
    return i >= 0 ? {y: o.y, m: o.m, i, t: {...L[i]}} : null; }).filter(Boolean);
  commit(ops, true, {hold: UNDO_MS + 400});
  if (!keep.length) return;
  toastAct(msg, '되돌리기', () => {
    const ids = new Set(keep.map(k => k.t.id)), was = S.queue.length;
    S.queue = S.queue.filter(q => !(q.t === 'tx' && q.act === 'del' && q.hold && ids.has(q.tx?.id)));
    const gone = S.isLocal ? 0 : keep.length - (was - S.queue.length);   // 이미 시트로 보낸 삭제
    if (gone > 0){ commit(keep.map(k => ({t: 'tx', y: k.y, m: k.m, act: 'set', tx: {...k.t}})), true); }
    else {
      for (const k of [...keep].sort((a, z) => a.i - z.i)){ const Y = S.yAll[k.y]; if (!Y) continue; const L = (Y.tx = Y.tx || {})[k.m] = Y.tx[k.m] || [];
        if (!L.some(t => t.id === k.t.id)) L.splice(Math.min(k.i, L.length), 0, {...k.t}); recalcMonth(Y, k.m); }
      saveQueue(); saveYears(); scopeRefresh(); render(); if (typeof assetAutoSoon === 'function') assetAutoSoon();
    }
    haptic('light');
  }, UNDO_MS);
}
function bindTxRows(root){
  root.querySelectorAll('.txw').forEach(w => { const el = w.querySelector('[data-tx]'); if (!el || w.dataset.b) return; w.dataset.b = 1;
    const a = txAt(el) || {y: S.year, m: S.month.budget};
    txRowDel(w, el, {id: el.dataset.tx, ...a, onEdit: () => editTx(el.dataset.tx, null, a)}); });
}

// 12/4: 줄 지우기 — 아이폰(웹)은 왼쪽으로 밀어 '삭제', 갤럭시는 꾹 누르면 메뉴(고치기·삭제). wrap = .swrap(안에 .sdel + 줄)
//   onEdit가 없으면 갤럭시 메뉴엔 '삭제'만. confirm이 있으면 지우기 전에 확인 창(자산처럼 되돌리기 어려운 것)
const SDEL = '<button type="button" class="sdel" aria-label="삭제">삭제</button>';
// 12/4 리팩토링: 거래 줄 하나 밀어서(갤럭시는 꾹 눌러) 삭제 — 가계부 날짜 아래·항목 거래 목록·이 달 거래 전체·검색 결과가 같이 써요
//   id·y·m: 지울 거래, refresh: 지운 뒤 다시 그릴 화면, onEdit: 고치기(없으면 줄을 누른 것과 같아요)
const txRowTitle = el => el.querySelector('.tn b')?.textContent || el.querySelector('.n')?.firstChild?.textContent || '거래';
const txRowDel = (wrap, el, {id, y, m, refresh, onEdit}) => rowDel(wrap, {title: txRowTitle(el), hold: el, onEdit: onEdit || (() => el.click()), onDel: () => { txDrop(id, y, m); refresh?.(); }});
function rowDel(wrap, {onDel, onEdit, title, confirm, hold}){
  const go = async (o) => { if (confirm && !o?.asked && !(await askDel(confirm))){ wrap.classList.remove('gone'); const r = wrap.querySelector('.sdel')?.nextElementSibling; if (r){ r.style.transform = ''; wrap.classList.remove('sw'); } return; } onDel(o); };
  if (!IS_ANDROID) return swipeDel(wrap, go);
  wrap.querySelector('.sdel')?.remove();
  longPress(hold || wrap.firstElementChild, () => { haptic('medium');
    const P = pickSheet({title: title || '', html: `${onEdit ? '<button type="button" class="pli" data-a="e"><span>수정</span></button>' : ''}<button type="button" class="pli" data-a="d"><span>삭제</span></button>`});
    if (onEdit) P.body.querySelector('[data-a=e]').onclick = () => { P.close(); onEdit(); };
    P.body.querySelector('[data-a=d]').onclick = () => { P.close(); go(); }; });
}

// 12/16: 반복 거래 '자산 연결' 설명 (한 문장 + 예시)
function linkInfo(){
  pickSheet({title: '자산 연결', cls: 'linfo', html: `<p class="li-t">반복 거래 날짜가 지나면, 연결한 자산 잔액에 이 금액이 자동으로 더해지거나 빠져요.</p>
    <div class="li-ex num"><div><span>적금 50만원</span><b>적금 ▲ 50만원</b></div><div><span>대출 상환 100만원</span><b>대출 ▼ 100만원</b></div></div>
    <button class="btn" id="liOk">확인</button>`, onOpen: P => { P.body.querySelector('#liOk').onclick = () => P.close(); }});
}
