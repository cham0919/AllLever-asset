/* ───────── 공통 부품 (12/1 디자인 개편) ─────────
   - 가운데 팝업 입력창(popForm): 새 항목·이름 바꾸기 같은 짧은 입력. 위치는 고정이면 회색 칸, 고를 수 있으면 좌우 선택 버튼
   - 아래에서 올라오는 고르기 창(pickSheet): 항목·결제수단·날짜·빠르게 채우기처럼 목록에서 고를 때
   - 좌우 선택 버튼(segH), 줄 카드 한 줄(frow*) */
const segH = (id, list, on, attr = 'v') => `<div class="eseg" id="${id}">${list.map(([v, l]) => `<button type="button" data-${attr}="${esc(v)}"${String(v) === String(on) ? ' class="on"' : ''}>${esc(l)}</button>`).join('')}</div>`;
const fixBox = t => `<div class="pf-fix">${esc(t)}</div>`;
// 가운데 팝업: body 마크업 + onOk(창 요소) → 값(undefined면 닫지 않음). extra: 아래 회색 글씨 버튼(누르면 'extra' 반환)
function popForm({title, body = '', ok = '확인', cancel = '취소', extra = '', onOpen, onOk}){
  return new Promise(done => {
    const prev = document.activeElement, el = document.createElement('div');
    el.className = 'dlg-bg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="dlg pf">${title ? `<b class="dlg-t">${esc(title)}</b>` : ''}<div class="pf-b">${body}</div>
      <div class="dlg-b"><button type="button" class="dlg-c">${esc(cancel)}</button><button type="button" class="dlg-o">${esc(ok)}</button></div>
      ${extra ? `<button type="button" class="pf-x">${esc(extra)}</button>` : ''}</div>`;
    document.body.append(el);
    const end = v => { el.classList.add('out'); setTimeout(() => el.remove(), 160); document.removeEventListener('keydown', key, true); prev?.focus?.({preventScroll: true}); done(v); };
    const key = e => { if (e.key === 'Escape'){ e.preventDefault(); end(null); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); el.querySelector('.dlg-o').click(); } };
    document.addEventListener('keydown', key, true);
    let busy = false;   // 확인을 빠르게 두 번 누르면 같은 항목이 두 번 만들어지지 않게
    el.querySelector('.dlg-o').onclick = async () => { if (busy || el.classList.contains('out')) return; busy = true; let v; try { v = onOk ? await onOk(el) : true; } finally { busy = false; } if (v !== undefined) end(v); };
    el.querySelector('.dlg-c').onclick = () => end(null);
    const x = el.querySelector('.pf-x'); if (x) x.onclick = () => end('extra');
    el.onclick = e => { if (e.target === el) end(null); };
    el.querySelectorAll('.eseg').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => sg.querySelectorAll('button').forEach(z => z.classList.toggle('on', z === b))));
    onOpen?.(el);
    requestAnimationFrame(() => { el.classList.add('on'); const inp = el.querySelector('input'); if (inp){ inp.focus({preventScroll: true}); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch(e){} } });
  });
}
const segVal = (el, id, attr = 'v') => el.querySelector(`#${id} button.on`)?.dataset[attr] ?? null;
// 분류명 입력 칸 (가운데 팝업 안)
const pfName = (id, v = '', ph = '') => `<input class="pf-in" id="${id}" maxlength="30" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off">`;
const pfLab = t => `<div class="pf-l">${esc(t)}</div>`;
const pfNote = t => `<div class="pf-n">${esc(t)}</div>`;
// 아래에서 올라오는 고르기 창
// 12/4: 삭제 확인 창 공통 — 제목 한 문장 + (있으면) 안내 한 줄, 확인 버튼은 '삭제'
const askDel = (title, body = '') => ask(body, {title, ok: '삭제'});
function pickSheet({title = '', html = '', cls = '', onOpen}){
  const prev = document.activeElement, el = document.createElement('div');
  el.className = 'psh-bg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="psh ${cls}"><div class="psh-g"></div>${title ? `<b class="psh-t">${esc(title)}</b>` : ''}<div class="psh-b">${html}</div></div>`;
  document.body.append(el);
  const P = {el, body: el.querySelector('.psh-b'), closed: false,
    set(h){ P.body.innerHTML = h; },
    close(){ if (P.closed) return; P.closed = true; el.classList.add('out'); setTimeout(() => el.remove(), 200); document.removeEventListener('keydown', key, true); prev?.focus?.({preventScroll: true}); P.onClose?.(); }};
  const key = e => { if (e.key === 'Escape' && !document.querySelector('.dlg-bg')){ e.preventDefault(); P.close(); } };
  document.addEventListener('keydown', key, true);
  el.onclick = e => { if (e.target === el) P.close(); };
  sheetDrag(el.querySelector('.psh'), P);
  onOpen?.(P);
  requestAnimationFrame(() => el.classList.add('on'));
  return P;
}
// 12/4: 아래에서 올라온 창은 아래로 끌어 내리면 닫혀요(손잡이·제목이나, 목록이 맨 위일 때 안쪽 어디서든)
function sheetDrag(sh, P){
  let y0 = null, dy = 0, t0 = 0, live = false;
  const B = sh.querySelector('.psh-b');
  sh.addEventListener('touchstart', e => { if (e.touches.length > 1 || e.target.closest('input,textarea,select')) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); live = false; }, {passive: true});
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0;
    if (!live){ const top = !B || B.scrollTop <= 0 || !B.contains(e.target); if (dy < 6 || !top){ if (Math.abs(dy) > 6) y0 = null; return; } live = true; sh.style.transition = 'none'; }
    sh.style.transform = `translateY(${Math.max(0, dy)}px)`; if (e.cancelable) e.preventDefault(); }, {passive: false});
  const end = () => { if (y0 == null) return; y0 = null; if (!live) return; live = false; sh.style.transition = '';
    if (dy > Math.min(120, sh.offsetHeight * .3) || (dy > 40 && dy / Math.max(1, Date.now() - t0) > .5)){ sh.style.transform = ''; P.close(); } else sh.style.transform = ''; };
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
}
// 줄 카드 한 줄
const frowTap = (id, lab, val, cls = '') => `<button type="button" class="fr tap ${cls}" id="${id}"><span class="fl">${esc(lab)}</span><span class="fv">${val}</span><i class="fc">›</i></button>`;
const frowInfo = (lab, val, cls = '') => `<div class="fr ${cls}"><span class="fl">${esc(lab)}</span><span class="fv">${val}</span></div>`;
const frowAmt = (id, lab, v, ph = '0') => `<label class="fr famt"><span class="fl">${esc(lab)}</span><input id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${esc(v)}"><b>원</b></label>`;
const frowIn = (id, lab, v, ph = '입력', max = 60) => `<label class="fr"><span class="fl">${esc(lab)}</span><input class="fin" id="${id}" maxlength="${max}" placeholder="${esc(ph)}" value="${esc(v)}" autocomplete="off"></label>`;
const KIND_DOT = {'수입': 'var(--income)', '고정비': 'var(--fixed)', '변동비': 'var(--expense)', '저축': 'var(--saving)'};
// 거래 한 줄 (날짜 칸 있는 카드형: 거래 검색·항목 상세)
const txRow2 = (t, y, m, attrs = '') => { const wd = WD[new Date(y, m - 1, t.d).getDay()], inc = t.kind === '수입', sav = t.kind === '저축';
  return `<div class="tr2" ${attrs}><div class="td num"><b>${t.d}</b><small>${wd}</small></div><div class="tn"><b>${esc(t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name))}</b><small>${esc(t.sub || t.name)}${t.pay ? ' · ' + esc(t.pay) : ''}</small></div><b class="ta num${inc ? ' inc' : sav ? ' sav' : ''}">${inc ? '+' : ''}${fmtWon(t.amt)}</b></div>`; };
// 12/1: 글이 있는 입력칸(메모 등, 오른쪽 정렬)을 누르면 커서를 글 끝으로 — 이어 쓰면 앞에 붙던 문제
document.addEventListener('focusin', e => { const t = e.target;
  if (!t?.matches?.('input.fin') || !t.value) return;
  setTimeout(() => { try { if (document.activeElement === t){ const n = t.value.length; t.setSelectionRange(n, n); } } catch(_){} }, 0); });
