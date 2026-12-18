// 편집 화면 · 뒤로 가기 · 월 단위 입력
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* 입력·편집 화면 */
// 입력·편집 화면: 오른쪽에서 밀려 들어오는 전체 화면 (위 '‹ 뒤로', 왼쪽 끝에서 오른쪽으로 밀어도 뒤로)
let edNoClose = false;
let edDirty = null;
// 12/4: 편집 화면 위에 다른 편집 화면을 열면(반복 거래 관리 → 반복 거래 고치기 등) 앞 화면 모습을 쌓아 둬요.
//   왼쪽 끝에서 밀어 뒤로 갈 때 그 모습을 아래에 깔아서, 달력이 잠깐 보였다가 앞 화면으로 돌아오던 문제를 없애요
let edStack = [], edQuiet = false;
const edTitleOf = html => { const m = /<h4[^>]*>([^<]*)/.exec(html); return (m ? m[1] : '').trim(); };   // 저장하지 않은 입력이 있는지 (뒤로 갈 때 '저장하지 않고 나갈까요?')
function openEd(html, opt = {}){
  edNoClose = !!opt.noClose; edDirty = opt.dirty || null;
  const el = $('#ed'), was = el.classList.contains('on'); let back = null;
  if (!was) edStack = [];
  else { const t0 = ($('#edTitle')?.textContent || '').trim(), t1 = edTitleOf(html), top = edStack[edStack.length - 1];
    if (top && top.title === t1){ edStack.pop(); back = top.top; }   // 앞 화면으로 돌아옴 — 12/6 #6: 그때 보던 스크롤 위치로
    else if (t0 !== t1){ const snap = document.createElement('div'); [...el.children].forEach(c => snap.append(c.cloneNode(true))); snap.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
      edStack.push({title: t0, node: snap, tall: el.classList.contains('tall'), top: el.scrollTop}); if (edStack.length > 6) edStack.shift(); } }
  el.className = 'sheet ed page on' + (opt.tall ? ' tall' : '') + (was && !edQuiet ? ' swap' : '') + (was && !edQuiet && edDir === 'back' ? ' back' : ''); edDir = null;
  el.innerHTML = `<div class="phead"><button class="pback" id="edBack"${edNoClose ? ' hidden' : ''}>‹ 뒤로</button><b id="edTitle"></b><span></span></div>` + html;
  const h = el.querySelector('h4'); if (h) $('#edTitle').textContent = (h.childNodes[0]?.textContent || '').trim();
  $('#edBack').onclick = goBack;
  if (!was){ el.scrollTop = 0; hPush(); edLock(true); }
  // 밀려 들어오는 동안 입력칸에 초점을 주면 아이폰이 화면을 엉뚱하게 내려요 → 들어온 뒤, 화면을 움직이지 않고 초점만
  const f = el.querySelector('[autofocus]'); if (f) setTimeout(() => { f.focus({preventScroll: true}); el.scrollTop = 0; }, 340);
  if (back != null) el.scrollTop = back;
  return back;
}
// 12/3 웹 QA: 저장을 빠르게 여러 번 누르면 닫히는 동안 눌린 저장이 또 실행돼 같은 거래가 여러 건 생겼어요 → 닫힌(닫히는) 편집 화면 안의 누르기는 무시
$('#ed').addEventListener('click', e => { if (!$('#ed').classList.contains('on')){ e.stopImmediatePropagation(); e.preventDefault(); } }, true);
// 12/4: 편집 화면이 열린 동안 뒤 화면(문서) 스크롤을 고정해요. 아이폰은 입력칸을 누를 때마다 뒤 문서를 움직여서
//   편집 화면 전체가 위에서 아래로 잠깐 흔들렸어요(자산 잔액 입력 등). 닫으면 원래 스크롤 위치로 돌려놔요
let edLockY = null;
function edLock(on){ const h = document.documentElement;
  if (on && edLockY == null){ edLockY = window.scrollY; h.style.setProperty('--lockY', -edLockY + 'px'); h.classList.add('edlock'); }
  else if (!on && edLockY != null){ const y = edLockY; edLockY = null; h.classList.remove('edlock'); h.style.removeProperty('--lockY'); window.scrollTo(0, y); } }
function closeEd(){
  $('#ed').classList.remove('on', 'swap'); edLock(false); edStack = [];
  // 입력칸에 커서가 있는 채로 닫히면 focusout이 오지 않아 탭 바·+ 버튼이 숨은 채 남았어요 (12/3 QA)
  if ($('#ed').contains(document.activeElement)) document.activeElement.blur();
  document.documentElement.classList.remove('kb');
  if (S.tab === 'settings') syncSheet();
  if (!(S.tab === 'settings' && S.spage && S.spage !== 'main')) hPop();
}
let edDir = null;   // 'back'이면 다음 화면 전환을 뒤로 가는 모양으로
const edNested = () => ($('#edX')?.textContent || '').trim() === '뒤로';   // 편집 화면 안의 하위 화면 (뒤로 가면 상위 편집 화면)
const edBackAction = () => {
  // 입력하다가 뒤로 가면(뒤로 버튼·안드로이드 뒤로·밀어서 뒤로) 버릴지 물어요. 저장 버튼은 이 길을 안 거쳐요
  if (edDirty){ let d = false; try { d = edDirty(); } catch(e){}
    if (d){ ask('', {title: '저장하지 않고 나갈까요?', ok: '나가기'}).then(ok => { if (!ok) return; const f = edDirty; edDirty = null; f.discard?.(); edBackAction(); if ($('#ed').classList.contains('on')) hPush(); }); return; } }
  const x = $('#edX'); if (x){ if (edNested()) edDir = 'back'; x.click(); } else closeEd(); };
/* 뒤로 가기: 화면을 열 때 브라우저 기록을 하나 쌓아서, 안드로이드 뒤로 버튼·사파리 뒤로 밀기·나중에 앱으로 감쌀 때도 같은 동작을 해요 */
const H = {open: !!(history.state && history.state.alv), skip: false};   // 새로고침 전에 쌓인 기록이 남아 있으면 다음에 여는 화면이 그대로 써요
function hPush(){ if (H.open) return; try { history.pushState({alv: 1}, ''); H.open = true; } catch(e){} }
function hPop(){ if (!H.open) return; H.open = false; H.skip = true; history.back(); }
function backAction(){
  if ($('#ed').classList.contains('on')){ if (edNoClose) return; edBackAction(); if ($('#ed').classList.contains('on')) hPush(); return; }
  if (S.tab === 'settings' && S.spage === 'noticeView') return noticeBack();   // 공지 상세: 목록 또는 원래 화면으로
  if (S.tab === 'settings' && S.spage && S.spage !== 'main'){ syncSheet(); sPage(/^g[A-Z]/.test(S.spage) ? 'goal' : 'main', true); }
}
function goBack(){ if (H.open) history.back(); else backAction(); }
window.addEventListener('popstate', () => { if (H.skip){ H.skip = false; return; } H.open = false; backAction(); });
(() => {   // 화면 왼쪽 끝에서 오른쪽으로 밀면 뒤로 (편집 화면, 설정 상세 화면)
  let x0 = null, y0 = 0, dx = 0, drag = false, tgt = null;
  const target = () => $('#ed').classList.contains('on') ? (edNoClose ? null : $('#ed')) : S.tab === 'settings' && S.spage && S.spage !== 'main' ? $('#sheet .spage.on') : null;
  document.addEventListener('touchstart', e => { x0 = null; if (e.touches.length > 1 || e.touches[0].clientX > 40) return; tgt = target(); if (!tgt) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; drag = false; }, {passive: true});
  let nested = false, under = null;
  // 밀어서 뒤로 갈 곳이 쌓아 둔 앞 편집 화면이면 그 모습을 아래에 깔아요(취소·뒤로가 편집 화면을 닫지 않을 때)
  // 12/6 #20: 설정 상세 → 앞 화면(설정 목록·목표 설정)을 아래에 미리 깔아 두고, 미는 만큼 드러나요(아이폰처럼)
  const spUnder = t => { const k = /^g[A-Z]/.test(S.spage) ? 'goal' : 'main', p = $(`#sheet .spage[data-page="${k}"]`); if (!p) return null;
    const sh = $('#sheet'), r = sh.getBoundingClientRect(), u = document.createElement('div'); u.className = (sh.className || '') + ' sunder'; u.removeAttribute('id');
    const c = p.cloneNode(true); c.classList.add('on'); c.classList.remove('back'); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); u.append(c);
    u.style.cssText = `position:fixed;left:${r.left}px;width:${r.width}px;top:${r.top + scrollY}px;bottom:0;overflow:hidden;z-index:1;pointer-events:none;background:var(--bg)`;
    t.classList.add('sover'); sh.after(u); return u; };
  const underOn = t => { if (t.classList.contains('spage')) return spUnder(t); if (t.id !== 'ed' || !edStack.length) return null; const x = $('#edX'); if (!x || x.onclick === closeEd) return null;
    const top = edStack[edStack.length - 1], u = document.createElement('div'); u.className = 'sheet ed page on edunder' + (top.tall ? ' tall' : '');
    u.append(...[...top.node.children].map(c => c.cloneNode(true))); t.before(u); u.scrollTop = top.top; return u; };
  const underOff = () => { under?.remove(); under = null; $('#sheet .spage.sover')?.classList.remove('sover'); };
  const move = (t, v, anim) => { if (nested){ t.classList.toggle('kanim', !!anim); t.style.setProperty('--kdx', v); } else { t.style.transition = anim ? 'transform .18s ease-out' : 'none'; t.style.transform = `translateX(${v})`; }
    if (under?.classList.contains('sunder')){ const f = v === '100%' ? 1 : Math.min(1, parseFloat(v) / (innerWidth || 390)); under.style.transition = anim ? 'transform .12s ease-out' : 'none';   /* 12/7: 덮던 화면(.18s)보다 먼저 제자리에 — 진짜 화면으로 바뀌는 순간 몇 px 튀지 않게 */ under.style.transform = `translateX(${-25 * (1 - f)}%)`; } };
  const reset = t => { t.classList.remove('kdrag', 'kanim'); t.style.removeProperty('--kdx'); t.style.transition = ''; t.style.transform = ''; };
  // 12/7: 제자리로 돌릴 때 화면의 기본 움직임(transition)이 다시 돌지 않게 — 예전엔 뒤 화면이 한 번 더 미끄러져 들어와 '두 번 슬라이드'처럼 보였어요
  const still = t => { t.classList.remove('kdrag', 'kanim'); t.style.removeProperty('--kdx'); t.style.transition = 'none'; t.style.transform = ''; void t.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => { t.style.transition = ''; })); };
  // 닫히는 쪽: 뒤로(history.back)는 조금 늦게 처리돼요 → 닫힐 때까지 밀려난 자리 그대로 두었다가 원래대로
  const whenClosed = (t, f) => { let n = 0; const w = () => { if (!t.classList.contains('on') || ++n > 40){ still(t); f?.(); } else requestAnimationFrame(w); }; requestAnimationFrame(w); };
  document.addEventListener('touchmove', e => { if (x0 == null) return; dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (!drag){ if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8){ x0 = null; return; } if (dx < 10) return; drag = true;
      under = underOn(tgt); nested = !under && tgt.id === 'ed' && edNested(); if (nested) tgt.classList.add('kdrag'); }
    move(tgt, Math.max(0, dx) + 'px'); if (e.cancelable) e.preventDefault(); }, {passive: false});
  const end = () => { if (x0 == null) return; x0 = null; const t = tgt;
    if (drag && dx > 80){
      // 저장하지 않은 입력이 있으면 밀어서 치우지 않고 제자리에서 바로 물어요(달력이 잠깐 보였다가 돌아오던 문제)
      let dirty = false; if (t.id === 'ed' && !nested && edDirty){ try { dirty = !!edDirty(); } catch(_){} }
      if (dirty){ move(t, '0px', true); setTimeout(() => { reset(t); underOff(); goBack(); }, 180); }
      // 12/7: 진짜 앞 화면이 그려진 뒤(두 프레임) 깔아 둔 사본을 걷어요 — 바로 걷으면 그 사이 한 번 깜빡였어요
      else if (under?.classList.contains('sunder')){ move(t, '100%', true); setTimeout(() => { const u = under; under = null; document.body.classList.add('noanim'); t.style.visibility = 'hidden';
        if (u){ u.style.transition = 'none'; u.style.transform = ''; }   // 깔아 둔 앞 화면은 제자리로(진짜 화면과 같은 자리)
        const fin = () => { u?.remove(); t.classList.remove('sover'); t.style.visibility = ''; const on = $('#sheet .spage.on'); if (on) on.style.animation = 'none'; document.body.classList.remove('noanim'); };
        let n = 0; const wait = () => { if ($('#sheet .spage.on') !== t || ++n > 40) requestAnimationFrame(() => requestAnimationFrame(fin)); else requestAnimationFrame(wait); };   // 뒤로(history.back)는 조금 뒤에 처리돼요 — 앞 화면이 진짜로 켜질 때까지 기다려요
        try { goBack(); } finally { reset(t); requestAnimationFrame(wait); } }, 170); }
      else if (under){ move(t, '100%', true); setTimeout(() => { edQuiet = true; try { edBackAction(); } finally { edQuiet = false; } still(t); underOff(); }, 170); }   // 깔아 둔 앞 화면이 그대로 진짜 화면이 돼요
      else if (nested){ move(t, '40%', true); setTimeout(() => { reset(t); edBackAction(); }, 120); }   // 하위 화면 → 상위 편집 화면 (기록은 그대로)
      else { move(t, '100%', true); setTimeout(() => { goBack(); if (t.id === 'ed') whenClosed(t); else reset(t); }, 170); }
    } else { const u = under; if (u?.classList.contains('sunder')){ move(t, '0px', true); setTimeout(() => { reset(t); underOff(); }, 190); } else { reset(t); if (u){ under = null; setTimeout(() => u.remove(), 190); } } }
    drag = false; };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
})();
function bindWon(inp, onChange){
  inp.addEventListener('input', () => {
    let raw = inp.value; const dg = raw.replace(/\D/g, '');
    if (dg.length > 12 && /^\s*-?[\d,\s]*$/.test(raw)){ raw = (/^\s*-/.test(raw) ? '-' : '') + dg.slice(0, 12); inp.value = fmtWon(+raw); toast('금액은 1조 원보다 작게 넣어 주세요.'); }   // 12자리까지만
    const n = parseWon(raw);
    if (/^[\d,]*$/.test(raw.replace(/\s/g, ''))){ const pos = raw.length - inp.selectionStart; inp.value = fmtWon(n); try { inp.setSelectionRange(inp.value.length - pos, inp.value.length - pos); } catch(e){} }
    onChange && onChange(parseWon(inp.value));
  });
}

// ② 가계부 항목 하나 고치기
function editBudgetItem(m, kind, name, idx){
  const y = S.year; if (!canEdit(y)) return toast(editNote(y));
  if (S.years[y].txMode) return openItemTx(m, (S.years[y].budget[m] || []).indexOf(findBudget(S.years[y], m, kind, name, idx)));
  const it = findBudget(S.years[y], m, kind, name, idx); if (!it) return;
  const prev = bMonth(m - 1).items.filter(i => i.kind === kind && i.name === name)[0];
  const hist = []; for (let k = 1; k <= 6; k++){ const x = bMonth(m - k); if (x.has){ const p = x.items.find(i => i.kind === kind && i.name === name); if (p && p.filled) hist.push(p.amt); } }
  const avg = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : null;
  openEd(`<h4>${esc(name)} <button class="ex" id="edX">취소</button></h4>
    <div class="esub">${y}년 ${m}월 · ${kind}${prev ? ` · 지난달 ${prev.filled ? money(prev.amt) : '입력 안 함'}` : ''}${avg != null ? ` · 최근 평균 ${money(avg)}` : ''}</div>
    <div class="ewon"><input id="edAmt" inputmode="numeric" autocomplete="off" placeholder="금액 (예: 1200000 또는 120만)" value="${it.filled ? fmtWon(it.amt) : ''}" autofocus><span>원</span></div>
    <div class="ehint" id="edHint"></div>
    <div class="echips">${prev && prev.filled ? '<button data-v="prev">지난달과 같게</button>' : ''}<button data-v="1e4">+1만</button><button data-v="1e5">+10만</button><button data-v="1e6">+100만</button><button data-v="clear">지우기</button></div>
    <input id="edMemo" class="ememo" maxlength="80" placeholder="메모 (선택) · 예: 여행, 가전 구입" value="${esc(it.memo)}">
    <button class="btn" id="edSave">저장</button>`);
  const inp = $('#edAmt'), hint = v => $('#edHint').textContent = v == null ? '비워 두면 "입력 안 함"으로 저장돼요' : isNaN(v) ? '숫자만 넣어 주세요 (예: 120만)' : '= ' + money(v);
  bindWon(inp, hint); hint(parseWon(inp.value));
  $('#ed').querySelectorAll('.echips button').forEach(b => b.onclick = () => {
    const cur = parseWon(inp.value) || 0, v = b.dataset.v;
    inp.value = v === 'clear' ? '' : fmtWon(v === 'prev' ? prev.amt : cur + +v); hint(parseWon(inp.value)); inp.focus(); });
  $('#edX').onclick = closeEd;
  $('#edSave').onclick = () => {
    const v = parseWon(inp.value), memo = $('#edMemo').value.trim();
    if (Number.isNaN(v)) return toast('금액은 숫자로 넣어 주세요');
    const base = {t: 'b', y, m, kind, name, idx}, ops = [];
    const oldAmt = it.filled ? it.amt : null;
    if (v !== oldAmt) ops.push({...base, f: 'amt', v, o: oldAmt});
    if (memo !== str(it.memo)) ops.push({...base, f: 'memo', v: memo, o: str(it.memo)});
    closeEd(); commit(ops);
  };
}

// ③ 이번 달 한꺼번에 입력
function editBudgetMonth(m){
  const y = S.year; if (!canEdit(y)) return toast(editNote(y));
  const items = S.years[y].budget[m] || [], prevB = bMonth(m - 1);
  const prevOf = it => prevB.items.filter(i => i.kind === it.kind && i.name === it.name)[0];
  const val = new Map(items.map(it => [it, it.filled ? it.amt : null]));
  const rowH = (it, k) => { const p = prevOf(it);
    return `<div class="frow" data-k="${k}"><div class="n">${nm(it.name)}${p && p.filled ? `<small>지난달 ${money(p.amt)}</small>` : ''}</div>
      <input inputmode="numeric" autocomplete="off" placeholder="금액 입력" value="${it.filled ? fmtWon(it.amt) : ''}">
      ${p && p.filled ? '<button class="same">같게</button>' : '<span class="same"></span>'}</div>`; };
  openEd(`<h4>${m}월 가계부 입력 <button class="ex" id="edX">닫기</button></h4>
    <div class="esub">${y}년 · 비워 둔 칸은 "입력 안 함"으로 저장돼요</div>
    <div class="echips"><button id="fillFixed">고정비 지난달 값으로 채우기</button><button id="onlyEmpty">빈 칸만 보기</button></div>
    ${KINDS.map(k => { const its = items.filter(i => i.kind === k);
      return `<div class="ecard"><div class="etitle">${k}</div>${its.map(it => rowH(it, items.indexOf(it))).join('') || '<p class="note" style="margin:0">항목이 없어요</p>'}
        <button class="eadd" data-kind="${k}">+ ${k} 항목 추가</button></div>`; }).join('')}
    <div class="ebar"><div class="t" id="fSum"></div><button class="btn" id="edSave">저장</button></div>`, {tall: true});
  const rows = [...$('#ed').querySelectorAll('.frow')];
  const sumUp = () => {
    let changed = 0, inc = 0, exp = 0, sav = 0;
    for (const it of items){ const v = val.get(it); if ((it.filled ? it.amt : null) !== v) changed++; if (v) (it.kind === '수입' ? inc += v : it.kind === '저축' ? sav += v : exp += v); }
    $('#fSum').innerHTML = `${changed}개 항목 변경<b class="num">저축 ${money(sav)} · 남은 돈 ${money(inc - exp - sav)}</b>`;
  };
  rows.forEach(r => {
    const it = items[+r.dataset.k], inp = r.querySelector('input');
    bindWon(inp, v => { val.set(it, Number.isNaN(v) ? null : v); r.classList.toggle('edited', (it.filled ? it.amt : null) !== val.get(it)); sumUp(); });
    const b = r.querySelector('button.same'); if (b) b.onclick = () => { inp.value = fmtWon(prevOf(it).amt); inp.dispatchEvent(new Event('input')); };
  });
  $('#fillFixed').onclick = () => rows.forEach(r => { const it = items[+r.dataset.k], p = prevOf(it);
    if (it.kind === '고정비' && p && p.filled && !r.querySelector('input').value){ r.querySelector('input').value = fmtWon(p.amt); r.querySelector('input').dispatchEvent(new Event('input')); } });
  $('#onlyEmpty').onclick = e => { const on = e.target.classList.toggle('on'); rows.forEach(r => r.hidden = on && !!r.querySelector('input').value); };
  $('#ed').querySelectorAll('.eadd').forEach(b => b.onclick = async () => {
    const n = items.filter(it => (it.filled ? it.amt : null) !== val.get(it)).length;
    if (n && !(await ask('', {title: `입력 중인 ${n}개 값은 저장하지 않고 추가할까요?`, ok: '저장 안 하고 추가'}))) return;
    addBudgetItem(m, b.dataset.kind); });
  $('#edX').onclick = closeEd;
  $('#edSave').onclick = () => {
    if ([...rows].some(r => Number.isNaN(parseWon(r.querySelector('input').value)))) return toast('숫자가 아닌 칸이 있어요');
    const ops = [];
    for (const it of items){ const v = val.get(it), o = it.filled ? it.amt : null;
      if (v !== o) ops.push({t: 'b', y, m, kind: it.kind, name: it.name, idx: occ(items, it, bKey), f: 'amt', v, o}); }
    closeEd(); commit(ops); if (!ops.length) toast('바뀐 값이 없어요');
  };
  sumUp();
}

// 가계부 항목 추가
function addBudgetItem(m, kind, fromCats){
  const y = S.year; if (!canEdit(y)) return toast(editNote(y));
  openEd(`<h4>${kind} 항목 추가 <button class="ex" id="edX">취소</button></h4>
    <div class="esub">${y}년 1~12월 시트의 ${kind} 맨 아래에 추가돼요 · 쓰지 않은 달에는 화면에 보이지 않아요</div>
    <input id="adName" class="ememo" maxlength="30" placeholder="항목 이름 (예: 넷플릭스, 보험료)" autofocus>
    <button class="btn" id="edSave">추가</button>`);
  $('#edX').onclick = fromCats ? openCats : closeEd;
  $('#edSave').onclick = () => {
    const name = $('#adName').value.trim(); if (!name) return toast('항목 이름을 넣어 주세요');
    const name2 = name.replace(/\|/g, ' ');
    if (Object.values(S.years[y].budget || {}).some(L => (L || []).some(i => i.kind === kind && i.name === name2))) return toast('같은 이름의 항목이 이미 있어요');
    const months = Array.from({length: 12}, (_, i) => i + 1);   // 항목은 1~12월 모든 달에 추가 (0원인 달은 화면에서 숨겨요)
    closeEd(); commit([{t: 'addB', y, kind, name: name2, months}]);
    if (fromCats) return openCats(null);
    if (!S.years[y].txMode) setTimeout(() => editBudgetItem(m, kind, name, 0), 50);
  };
}

// ④ 자산 월말 잔액 입력
// 자산 첫 화면 '전월 불러오기': 이번 달 빈 칸을 전월 값으로 채운 입력 화면을 열어요 (저장 전 확인·수정). 숨긴 항목은 건너뛰어요
function loadPrevAsset(m){
  const y = S.year; if (!canEdit(y)) return toast(editNote(y));
  ACARRY = {y: S.year, m}; const pv = aMonth(m - 1); ACARRY = null; if (!pv.has) return toast(`${pv.m}월 자산 데이터가 없어요`);
  // 1월: 작년 12월에 잔액이 있는데 올해 시트에 없는 항목(다음 해 시트가 생긴 뒤 만든 항목)은 먼저 올해에도 만들어요
  if (m === 1 && S.years[y - 1]){ const add = S.years[y - 1].assets.filter(a => (a.v[11] || 0) && !isHidA(y - 1, a) && !findAsset(S.years[y], a.big, a.mid, a.small));
    if (add.length) commit(add.map(a => ({t: 'addA', y, big: a.big, mid: a.mid, small: a.small, ny: 1})), true); }
  const list = S.years[y].assets;
  editAssetMonth.state = {y, m, val: new Map()};
  let n = 0; for (const a of list){ const p = pv.val(a); if (a.v[m - 1] == null && p != null && !isHidA(y, a)){ editAssetMonth.state.val.set(a, p + repLinkDelta(y, m, a)); n++; } }   // 12/7: 반복 거래와 이은 자산은 그 달 금액만큼 더해서
  editAssetMonth(m);
  toast(n ? `${pv.m}월 잔액 ${n}개를 불러왔어요. 확인하고 저장해 주세요` : '빈 칸이 없어서 불러올 값이 없어요');
}
const homeTag = (big, mid) => big === '부채' ? '' : (g => g ? HOME_KEYS[g] : '홈 분류 없음')(homeGroupOf({big, mid}));
function editAssetMonth(m, bigSel){
  const y = S.year; if (!canEdit(y)) return toast(editNote(y));
  // 12/7: 아직 오지 않은 달도 미리 입력할 수 있어요(직접 입력 → 그 달이 와도 자동으로 바꾸지 않아요). 가계부 예산은 그대로 막아요
  ACARRY = {y, m}; const big = bigSel || '유동자산', list = S.years[y].assets, pv = aMonth(m - 1); ACARRY = null;   // 12/4: 지난달이 비어 있으면 그 앞 마지막 입력 값으로 비교·채우기
  let auto = 0; const st = editAssetMonth.state && editAssetMonth.state.m === m && editAssetMonth.state.y === y ? editAssetMonth.state : (editAssetMonth.state = {y, m, val: new Map()});
  // 12/6 #25: 이 달이 통째로 비어 있으면 열 때 지난 잔액을 바로 채워 둬요(저장해야 시트에 들어가요). 일부만 입력된 달은 '○월 잔액으로 채우기' 버튼으로
  // 12/7 #27: 반복 거래와 이은 자산은 '지난 잔액 + 그 달 반복 금액'(부채는 빼서)으로 — 빈 칸일 때만 미리 채우고 '자동' 표시
  const dl = new Map(); for (const a of list){ const d = repLinkDelta(y, m, a); if (d) dl.set(a, d); }
  const pvOf = a => pv.has ? pv.val(a) : null;
  if (!st.auto0 && pv.has && !list.some(a => a.v[m - 1] != null)){ st.auto0 = true; for (const a of list){ const p = pv.val(a); if (p != null && !isHidA(y, a) && !st.val.has(a)){ st.val.set(a, p + (dl.get(a) || 0)); auto++; } } }
  if (!st.auto1){ for (const [a, d] of dl){ const p = pvOf(a); if (p != null && a.v[m - 1] == null && !st.val.has(a) && !isHidA(y, a)) st.val.set(a, p + d); } }
  st.auto0 = st.auto1 = true;
  const V = {get: a => st.val.has(a) ? st.val.get(a) : a.v[m - 1], set: (a, v) => st.val.set(a, v)};   // 탭을 바꿔도 입력값 유지
  // 투자 원금(양식 2): 홈 분류 '금융투자' 항목만. 빈 달은 지난달 원금을 써요(prinAt)
  st.pval = st.pval || new Map();
  const P = {get: a => st.pval.has(a) ? st.pval.get(a) : (a.p?.[m - 1] ?? null), set: (a, v) => st.pval.set(a, v), o: a => a.p?.[m - 1] ?? null};
  const prinOk = assetPrinOk(y), isInv = a => a.big !== '부채' && homeGroupOf(a) === 'invest';
  // 12/18: 투자 항목은 금액 칸을 누르면 아래 창(금액 | 주식 수, 원금)으로 — 목록에는 이름·잔액만 (holdings.js holdSheet)
  st.hold = st.hold || new Map();
  const H = {get: a => st.hold.has(a) ? st.hold.get(a) : (a.hold || null), ch: a => st.hold.has(a) && !holdSame(st.hold.get(a), a.hold)};
  const its = list.filter(a => a.big === big && (!isHidA(y, a) || V.get(a))), mids = [...new Set(its.map(a => a.mid))];
  // 12/18: 지난달 금액 줄은 빼요(번잡) · 원금은 투자 항목 아래 창 안으로
  const rowH = a => { const v = V.get(a), k = list.indexOf(a), d = dl.get(a), inv = isInv(a), h = H.get(a);
    const tag = h ? '<em class="atag">주식 수</em>' : (d && a.v[m - 1] == null) || aaIsAuto(y, m, a) ? '<em class="atag">자동</em>' : '';
    return `<div class="swrap asw">${SDEL}<label class="fr famt bre${v !== a.v[m - 1] || H.ch(a) || (inv && P.get(a) !== P.o(a)) ? ' edited' : ''}${inv ? ' itap' : ''}" data-k="${k}"><span class="fl"><button type="button" class="an" aria-label="${esc(a.small)} 항목 수정">${nm(a.small)} <i>›</i>${tag}</button></span>
      <input inputmode="numeric" autocomplete="off" placeholder="잔액" value="${v != null ? fmtWon(v) : ''}"${inv ? ' readonly' : ''}></label></div>`; };
  const net = () => { let t = 0; for (const a of list){ const v = V.get(a) ?? 0; t += a.big === '부채' ? -v : v; } return t; };
  const changed = () => list.filter(a => V.get(a) !== a.v[m - 1]).length + list.filter(a => P.get(a) !== P.o(a)).length + list.filter(a => H.ch(a)).length;
  const canFill = pv.has && list.some(a => !isHidA(y, a) && V.get(a) == null && pv.val(a) != null);
  openEd(`<h4>${m}월 말 잔액 <button class="ex" id="edX">닫기</button></h4>
    ${segH('aBig', BIGS.map(b => [b, b]), big, 'b')}
    <section class="card btop2"><div class="r"><div><div class="lab">순자산</div><div class="v num" id="aNet"></div></div>${pv.has ? `<div class="p"><span>${pv.m}월보다</span><b class="num" id="aDiff"></b></div>` : ''}</div>
      ${canFill ? `<button type="button" class="qf" id="aFill">${pv.m}월 잔액으로 채우기</button>` : ''}
      ${!prinOk && its.some(isInv) ? `<p class="pnote">이 시트는 이전 양식이라 원금을 입력할 수 없어요.</p>` : ''}</section>
    ${mids.map(md => `<button type="button" class="fgrp mtag" data-mid="${esc(md)}"><span>${esc(md)}${big !== '부채' ? ` <small>· ${esc(homeTag(big, md))}</small>` : ''} <i>›</i></span><em class="num" data-sum="${esc(md)}"></em></button>
      <div class="frm">${its.filter(a => a.mid === md).map(rowH).join('')}<button type="button" class="fr fadd" data-mid="${esc(md)}">+ ${esc(md)} 항목 추가</button></div>`).join('') || '<div class="frm"><div class="fr"><span class="fl">항목이 없어요</span></div></div>'}
    <div class="adds">${mids.length ? '' : '<button type="button" id="adA">+ 항목</button>'}<button type="button" id="adM">+ 중분류</button></div>
    <div class="ebar"><div class="t" id="fSum"></div><button class="btn" id="edSave">저장</button></div>`, {tall: true, dirty: Object.assign(() => changed() > 0, {discard: () => { editAssetMonth.state = null; }})});
  const upd = () => { const n = net(), d = pv.has ? n - pv.net : null;
    $('#ed').querySelectorAll('[data-sum]').forEach(e => { const s = its.filter(a => a.mid === e.dataset.sum).reduce((t, a) => t + (V.get(a) || 0), 0); e.textContent = s ? money(s) : ''; });
    $('#aNet').textContent = money(n); fitLine($('#aNet')); if ($('#aDiff')) $('#aDiff').innerHTML = d == null ? '-' : `<span class="${dir(d)}">${signed(d)}</span>`;
    const c = changed(), left = list.filter(a => !isHidA(y, a) && V.get(a) == null && (pv.has ? pv.val(a) : 0)).length;
    $('#fSum').innerHTML = c || left ? `${left ? `${left}개 비어 있음` : ''}<b>${c ? `${c}개 바뀜` : ''}</b>` : ''; };
  $('#ed').querySelectorAll('.fr[data-k]').forEach(r => {
    const a = list[+r.dataset.k], inp = r.querySelector('input');
    if (isInv(a)) r.addEventListener('click', e => { if (e.target.closest('.an')) return; e.preventDefault();
      holdSheet({a, y, amt: V.get(a), prin: P.get(a), prinOk, hold: H.get(a), onOk: ({amt, prin, hold}) => {
        V.set(a, amt ?? null); if (prinOk) P.set(a, prin ?? null); if (hold !== undefined) st.hold.set(a, hold); aRedraw(m, big); }}); });
    else bindWon(inp, v => { V.set(a, Number.isNaN(v) ? null : v); r.classList.toggle('edited', V.get(a) !== a.v[m - 1]); upd(); });
    r.querySelector('.an').onclick = e => { e.preventDefault(); assetItemMenu(m, big, a); };
    // 12/4: 밀어서(갤럭시는 이름을 꾹 눌러) 삭제 — 항목 메뉴의 '항목 삭제'와 같아요(잔액이 남아 있으면 안내, 지우기 전에 확인 창)
    rowDel(r.parentElement, {title: pOff(a.small), hold: r.querySelector('.an'), onEdit: () => assetItemMenu(m, big, a), onDel: async (o) => {
      if (!assetEmpty(a, m)){ toast('잔액을 0원으로 바꾼 뒤 삭제해 주세요.'); return editAssetMonth(m, big); }
      if (!o?.asked && !(await askDel(`${a.small}${josa(a.small, '을', '를')} 삭제할까요?`, assetNone(a) ? '' : '지난달 잔액은 그대로 남아요.'))) return editAssetMonth(m, big);
      assetDrop(y, m, [a]); render(); editAssetMonth(m, big); }});
  });
  $('#ed').querySelectorAll('.fr[data-pk]').forEach(r => {
    const a = list[+r.dataset.pk], inp = r.querySelector('input');
    bindWon(inp, v => { P.set(a, Number.isNaN(v) ? null : v); r.classList.toggle('edited', P.get(a) !== P.o(a)); upd(); });
  });
  $('#aBig').querySelectorAll('button').forEach(b => b.onclick = () => editAssetMonth(m, b.dataset.b));
  if (auto) toast(`${pv.m}월 잔액 ${auto}개를 불러왔어요. 확인하고 저장해 주세요`);
  if ($('#aFill')) $('#aFill').onclick = () => { let n = 0; for (const a of list) if (!isHidA(y, a) && V.get(a) == null && pv.val(a) != null){ V.set(a, pv.val(a) + (dl.get(a) || 0)); n++; } editAssetMonth(m, big); toast(n ? `${pv.m}월 잔액 ${n}개를 채웠어요` : '채울 빈 칸이 없어요'); };
  if ($('#adA')) $('#adA').onclick = () => addAssetItem(m, big);
  $('#ed').querySelectorAll('.fadd').forEach(b => b.onclick = () => addAssetItem(m, big, b.dataset.mid));   // 12/14: 중분류마다 그 자리에서 추가
  $('#adM').onclick = () => addAssetMid(m, big);
  $('#ed').querySelectorAll('.mtag').forEach(b => b.onclick = () => midMenu(m, big, b.dataset.mid));
  $('#edX').onclick = () => { editAssetMonth.state = null; closeEd(); };
  $('#edSave').onclick = () => {
    if ([...$('#ed').querySelectorAll('.fr[data-k] input, .fr[data-pk] input')].some(i => Number.isNaN(parseWon(i.value)))) return toast('숫자가 아닌 칸이 있어요');
    const ops = [...list.filter(a => H.ch(a)).map(a => ({t: 'hold', y, big: a.big, mid: a.mid, small: a.small, idx: occ(list, a, aKey), hold: holdPlain(st.hold.get(a))})),
      ...list.filter(a => V.get(a) !== a.v[m - 1]).map(a => ({t: 'a', y, m, big: a.big, mid: a.mid, small: a.small, idx: occ(list, a, aKey), v: V.get(a), o: a.v[m - 1]})),
      ...(prinOk ? list.filter(a => P.get(a) !== P.o(a)).map(a => ({t: 'p', y, m, big: a.big, mid: a.mid, small: a.small, idx: occ(list, a, aKey), v: P.get(a), o: P.o(a)})) : [])];
    editAssetMonth.state = null; closeEd(); commit(ops); if (!ops.length) toast('바뀐 값이 없어요');
  };
  upd();
  // 12/14: 항목을 추가한 뒤 새 항목 잔액 칸으로 (화면이 맨 위로 돌아가거나 새 화면처럼 넘어가지 않게)
  const fc = st.focus; st.focus = null;
  if (fc){ const a = findAsset(S.years[y], fc.big, fc.mid, fc.small), r = a && $('#ed').querySelector(`.fr[data-k="${list.indexOf(a)}"]`);
    if (r){ r.scrollIntoView({block: 'center'}); r.querySelector('input')?.focus({preventScroll: true}); } }
}
// 12/14: 같은 잔액 입력 화면을 다시 그릴 때(항목·중분류 추가·고치기) — 새 화면처럼 밀려 들어오지 않고, 보던 스크롤 위치 그대로
function aRedraw(m, big, focus){
  const el = $('#ed'), top = el.scrollTop;
  if (focus && editAssetMonth.state) editAssetMonth.state.focus = focus;
  edQuiet = true; try { editAssetMonth(m, big); } finally { edQuiet = false; }
  if (!focus) el.scrollTop = top;
}
const assetMids = (y, big) => [...new Set([...(big === '부채' ? ['대출'] : big === '유동자산' ? ['저축', '투자', '코인'] : ['부동산', '퇴직금', '청약']),
  ...S.years[y].assets.filter(a => a.big === big).map(a => a.mid)])];
const homeSeg = (big, mid) => segH('hmSeg', [['invest', '금융투자'], ['cash', '현금'], ['estate', '부동산'], ['none', '없음']], homeGroupOf({big, mid}) || 'none', 'g');
// 홈 분류 바꾸기: 앱 표시(MID_HOME·시트 속성) + 양식 3 시트의 '홈 분류' 칸(그 중분류 줄 모두 · 공유/개인 시트 각각)
function setHome(big, mid, g){
  g = g || 'none'; setMidHome(big, mid, g); if (typeof metaMidHome === 'function') metaMidHome(big, mid, g);
  const ops = [];   // 항목마다 홈 분류가 적힌 해(양식 3 시트·그 시트를 가져온 이 기기 저장)만
  for (const y of yearsList()){ const Y = S.yAll?.[y]; if (!Y || !canEdit(y)) continue;
    const its = (Y.assets || []).filter(a => a.big === big && a.mid === mid && a.home !== undefined && a.home !== g); if (!its.length) continue;
    if (!S.isGoogle){ ops.push({t: 'homeA', y, big, mid, g}); continue; }
    for (const src of ['s', 'p']) if (its.some(a => (isP(a.small) ? 'p' : 's') === src) && gfileOf(y, src)) ops.push({t: 'homeA', y, big, mid, g, src}); }
  if (ops.length) commit(ops, true);
}
const aClean = s => pClean(String(s || '')).trim().replace(/\|/g, ' ').slice(0, 30);
// 아직 저장 안 한 잔액이 0원(또는 빈칸)인지: 이번 달과 그 뒤 달 모두
// 12/1: 어느 달에도 잔액이 없는 항목(잘못 만든 항목 등)은 실제로 지우고, 지난 잔액이 있으면 이번 달부터 목록에서만 빼요.
// 사용자에게는 둘 다 '삭제'로 보여요. 지난 잔액을 지우면 지난달 순자산·그래프가 바뀌어서 그렇게 해요
const assetNone = a => { const st = editAssetMonth.state; return a.v.every((x, i) => !(st && st.val.has(a) && i === st.m - 1 ? st.val.get(a) : x)) && !(a.p || []).some(Boolean); };
// 원금을 적을 수 있는 시트: 이 기기 저장·예시는 늘, 구글 시트는 새 양식(2)일 때만
const assetPrinOk = y => !S.isGoogle || (S.years[y]?.fmt || 1) >= 2;
function assetDrop(y, m, list){
  const Y = S.years[y], gone = list.filter(assetNone), keep = list.filter(a => !gone.includes(a));
  keep.forEach(a => hideA(y, a, true));
  if (gone.length){
    const ops = gone.map(a => ({a, idx: occ(Y.assets, a, aKey)})).reverse().map(({a, idx}) => ({t: 'delA', y, big: a.big, mid: a.mid, small: a.small, idx}));
    gone.forEach(a => { if (isHidA(y, a)) hideA(y, a, false); editAssetMonth.state?.val.delete(a); });
    commit(ops);
  }
  return keep.length;
}
const assetEmpty = (a, m) => { const st = editAssetMonth.state, v = st && st.val.has(a) ? st.val.get(a) : a.v[m - 1]; return !v && a.v.slice(m).every(x => !x); };
// 새 항목 (가운데 팝업): 위치 = 그 대분류의 중분류
async function addAssetItem(m, big, mid0){
  const y = S.year, mids = [...new Set(S.years[y].assets.filter(a => a.big === big).map(a => a.mid))];
  if (!mids.length) return addAssetMid(m, big);
  const fix = mid0 && mids.includes(mid0) ? mid0 : mids.length === 1 ? mids[0] : null;   // 12/14: 중분류 아래 '+ 항목 추가'로 열면 그 중분류로 정해져요
  const r = await popForm({title: '새 항목', ok: '추가', body: pfLab('위치') + (fix ? fixBox(fix) : segH('niMid', mids.map(x => [x, x]), mids[0])) + pSegH(y) + pfLab('항목명') + pfName('niName', '', '예: 토스증권, ISA'),
    onOk: el => { const small = pName(aClean(el.querySelector('#niName').value), pSide(el, y)), mid = fix || segVal(el, 'niMid'); if (!pOff(small)) return toast('항목명을 넣어 주세요');
      const ex = findAsset(S.years[y], big, mid, small); if (ex && !isHidA(y, ex)) return toast('같은 항목이 이미 있어요'); return {mid, small, ex}; }});
  if (!r) return;
  if (r.ex){ hideA(y, r.ex, false); return aRedraw(m, big, {big, mid: r.mid, small: r.small}); }   // 숨겼던 항목이면 다시 보여요
  commit([{t: 'addA', y, big, mid: r.mid, small: r.small}]);
  aRedraw(m, big, {big, mid: r.mid, small: r.small});   // 입력 중이던 잔액은 그대로 두고 새 항목 칸으로
}
// 새 중분류: 분류명 + 홈 분류 + 첫 항목 이름(비우면 분류명과 같게)
async function addAssetMid(m, big){
  const y = S.year;
  const r = await popForm({title: '새 중분류', ok: '추가', body: pfLab('위치') + fixBox(big) + pSegH(y) + pfLab('분류명') + pfName('nmName', '', '예: 연금, 금') + pfLab('첫 항목명') + `<input class="pf-in" id="nmItem" maxlength="30" placeholder="비우면 분류명과 같게" autocomplete="off" style="box-shadow:inset 0 0 0 1.5px var(--line)">` + (big !== '부채' ? pfLab('홈 분류') + homeSeg(big, '') : ''),
    onOk: el => { const mid = aClean(el.querySelector('#nmName').value), small = pName(aClean(el.querySelector('#nmItem').value) || mid, pSide(el, y)); if (!mid) return toast('분류명을 넣어 주세요');
      if (S.years[y].assets.some(a => a.big === big && a.mid === mid && !isHidA(y, a))) return toast('같은 중분류가 이미 있어요');
      return {mid, small, g: big !== '부채' ? segVal(el, 'hmSeg', 'g') : null}; }});
  if (!r) return;
  if (big !== '부채') setHome(big, r.mid, r.g);
  const ex = findAsset(S.years[y], big, r.mid, r.small);
  if (ex) hideA(y, ex, false); else commit([{t: 'addA', y, big, mid: r.mid, small: r.small}]);
  aRedraw(m, big, {big, mid: r.mid, small: r.small});
}
// 중분류: 이름 바꾸기(속한 항목 모두), 홈 분류, 삭제(잔액이 0원일 때만 · 목록에서 숨기고 지난 잔액은 그대로)
async function midMenu(m, big, mid){
  const y = S.year, Y = S.years[y], its = Y.assets.filter(a => a.big === big && a.mid === mid);
  const clash = to => its.some(a => findAsset(Y, big, to, a.small));
  const r = await popForm({title: '중분류', ok: '저장', extra: '중분류 삭제', body: pfLab('위치') + fixBox(big) + pfLab('분류명') + pfName('mmName', mid) + (big !== '부채' ? pfLab('홈 분류') + homeSeg(big, mid) : ''),
    onOk: el => { const to = aClean(el.querySelector('#mmName').value); if (!to) return toast('분류명을 넣어 주세요'); if (to !== mid && clash(to)) return toast(`'${to}'에 같은 이름의 항목이 있어요`);
      return {to, g: big !== '부채' ? segVal(el, 'hmSeg', 'g') : null}; }});
  if (!r) return;
  if (r === 'extra'){
    if (!its.every(a => assetEmpty(a, m))) return toast('잔액을 0원으로 바꾼 뒤 삭제해 주세요.');
    if (!(await askDel(`${mid}${josa(mid, '을', '를')} 삭제할까요?`, its.every(assetNone) ? '' : '지난달 잔액은 그대로 남아요.'))) return;
    assetDrop(y, m, its); render(); return editAssetMonth(m, big);
  }
  if (big !== '부채' && r.g !== (homeGroupOf({big, mid}) || 'none')){ setHome(big, r.to, r.g); haptic(); }
  if (r.to !== mid){
    if (big !== '부채') setHome(big, r.to, r.g);   // 이름을 바꿔도 홈 분류는 그대로
    const hid = its.filter(a => isHidA(y, a)); hid.forEach(a => hideA(y, a, false));
    const ops = its.map(a => ({a, idx: occ(Y.assets, a, aKey)})).reverse().map(({a, idx}) => ({t: 'renA', y, big, mid, small: a.small, idx, to: {mid: r.to, small: a.small}}));
    commit(ops); hid.forEach(a => hideA(y, {big, mid: r.to, small: a.small}, true));
  }
  render(); editAssetMonth(m, big);
}
// 자산 항목 고치기: 이름(항목명)·중분류 바꾸기, 삭제(잔액이 0원일 때만 숨기기). 시트의 '자산관리' 줄을 그대로 고쳐요 (월별 잔액은 유지)
async function assetItemMenu(m, big, a){
  const y = S.year, Y = S.years[y], idx = occ(Y.assets, a, aKey), mids = assetMids(y, big).filter(x => Y.assets.some(b => b.big === big && b.mid === x));
  const canMv = mvOk(y);   // 개인 시트가 있으면 '시트: 공유 / 개인'으로 옮길 수 있어요 (personal.js assetMoveOps)
  const r = await popForm({title: '항목', ok: '저장', extra: '항목 삭제', body: pfLab('위치') + (mids.length > 1 ? segH('aiMid', mids.map(x => [x, x]), a.mid) : fixBox(a.mid)) + pfLab('항목명') + pfName('aiName', pOff(a.small))
      + (canMv ? pfLab('시트') + segH('aiSide', [['s', '공유'], ['p', '개인']], sideOf(a.small)) : ''),
    onOk: el => { const side = canMv ? segVal(el, 'aiSide') : sideOf(a.small), mv = side !== sideOf(a.small);
      const small = pName(aClean(el.querySelector('#aiName').value), isP(a.small)), mid = mids.length > 1 ? segVal(el, 'aiMid') : a.mid; if (!pOff(small)) return toast('항목명을 넣어 주세요');
      if (!mv && (small !== a.small || mid !== a.mid) && findAsset(Y, big, mid, small)) return toast('같은 항목이 이미 있어요'); return {small, mid, mv, side}; }});
  if (!r) return;
  if (r !== 'extra' && r.mv) return assetMove(m, big, a, r.side, {mid: r.mid, small: pOff(r.small)});
  if (r === 'extra'){
    if (!assetEmpty(a, m)) return toast('잔액을 0원으로 바꾼 뒤 삭제해 주세요.');
    if (!(await askDel(`${a.small}${josa(a.small, '을', '를')} 삭제할까요?`, assetNone(a) ? '' : '지난달 잔액은 그대로 남아요.'))) return;
    assetDrop(y, m, [a]); render(); return editAssetMonth(m, big);
  }
  if (r.small === a.small && r.mid === a.mid) return;
  const hid = isHidA(y, a); if (hid) hideA(y, a, false);
  commit([{t: 'renA', y, big, mid: a.mid, small: a.small, idx, to: {mid: r.mid, small: r.small}}]);
  if (hid) hideA(y, {big, mid: r.mid, small: r.small}, true);
  editAssetMonth(m, big);
}

// 자산 항목을 공유 ↔ 개인 시트로 옮겨요. 지난달까지 잔액이 있으면 어느 달부터 옮길지 물어요 (기본: 이번 달부터)
async function assetMove(m, big, a, to, dest){
  const y = S.year, st = editAssetMonth.state, jo = josa(dest.small, '을', '를');
  if (st && ((st.val.has(a) && st.val.get(a) !== a.v[m - 1]) || (st.pval?.has(a) && st.pval.get(a) !== (a.p?.[m - 1] ?? null)))) return toast('입력한 잔액을 먼저 저장해 주세요');
  const past = m > 1 && [...a.v.slice(0, m - 1), ...(a.p || []).slice(0, m - 1)].some(v => v != null);
  let from = 1;
  if (past){
    const r = await popForm({title: to === 's' ? `${dest.small}${jo} 공유 시트로 옮길까요?` : `${dest.small}${jo} 어느 달부터 옮길까요?`, ok: '옮기기',
      body: segH('mvFrom', [[String(m), `${m}월부터`], ['1', '1월부터']], String(m)), onOk: el => +segVal(el, 'mvFrom')});
    if (!r) return; from = r;
  } else if (to === 's' && !(await ask('', {title: `${dest.small}${jo} 공유 시트로 옮길까요?`, ok: '옮기기'}))) return;
  const R = assetMoveOps(y, a, to, from, dest);
  if (R.clash) return toast(`${sideName(to)}의 '${R.name}'에 ${R.clash[0]}월 잔액이 있어서 옮기지 않았어요`);
  const wasHid = isHidA(y, a);
  if (isHidA(y, R.T.target)) hideA(y, R.T.target, false);
  commit(R.ops, true);
  if (!R.all) hideA(y, a, true);   // 지난 잔액은 원래 시트에 남기고 목록에서만 빼요 (항목 삭제와 같은 방식)
  else if (wasHid) hideA(y, a, false);
  const fm = from > 1 ? `${from}월부터 ` : '';
  toast(R.T.fresh ? `${sideName(to)}에 '${dest.small}' 항목을 추가하고 ${fm}옮겼어요` : `${fm}${sideName(to)}로 옮겼어요`);
  render(); editAssetMonth(m, big);
}

/* 글자 입력칸을 누르면(키보드가 올라오면) 아래 탭 바와 + 버튼을 숨겨요
   안드로이드는 화면이 키보드 위로 줄어들어서 탭 바가 키보드 바로 위에 떠 입력칸·보내기 버튼을 가렸어요 (설정 › 문의하기 등) */
(() => {
  const typing = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color|date)$/i.test(el.type)) || el.isContentEditable);
  const set = () => document.documentElement.classList.toggle('kb', typing(document.activeElement));
  document.addEventListener('focusin', set); document.addEventListener('focusout', () => setTimeout(set, 60));
})();
// 팝업 입력칸을 누르면 키보드가 올라온 뒤 아래 버튼(취소·저장)까지 보이게 스크롤
document.addEventListener('focusin', e => {
  const d = e.target.closest?.('.dlg'); if (!d || !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  setTimeout(() => { const b = d.querySelector('.dlg-b'); if (b) b.scrollIntoView({block: 'nearest'}); }, 320);
});
