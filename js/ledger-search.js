// 가계부 › 거래 검색 (ledger-cats.js 다음에 읽어요)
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
        ${g.L.map(x => (canEdit(x.y) ? `<div class="swrap txw2">${SDEL}` : '<div>') + txRow2(x.t, x.y, x.m, `data-sy="${x.y}" data-sm="${x.m}" data-sid="${esc(x.t.id)}" data-sd="${x.t.d}"`) + '</div>').join('')}</section>`).join('')}`;
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; draw(); });
    // 12/4: 검색 결과 거래도 밀어서(갤럭시는 꾹 눌러) 삭제
    el.querySelectorAll('.txw2').forEach(w => { const r = w.querySelector('[data-sid]');
      rowDel(w, {title: r.querySelector('.tn b')?.textContent || '거래', hold: r, onEdit: () => r.click(), onDel: () => { txDrop(r.dataset.sid, +r.dataset.sy, +r.dataset.sm); draw(); }}); });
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
