  const moreHtml = Object.assign({},
    Object.fromEntries(items.map(x => [x.id, {t: x.title, h: detailPage(M[x.id], x, M[x.id].why(x))}])),
    Object.fromEntries(autos.map(x => ['auto_' + x.id, {t: x.title, h: detailPage(M[x.id], x, M[x.id].why(x))}])),
    Object.fromEntries(dmA.hint.map(h => ['hint_' + h.kind, {t: HINT[h.kind].name, h: detailPage(HINT[h.kind], null, null)}])));
  const d0 = RTX.load(), applied = !!(d0 && d0.opt);
  ROOT.querySelector('#iBody').innerHTML = `<section class="card top">
      <div class="ln"><span>개선 효과</span><small>${unit} · 함께 하면</small></div>
      <div class="big num"${Math.abs(allM) < 500 ? ' style="color:var(--sub)"' : ''}>${pm(allM)}</div>
      <div class="ln2"><span>세금·건보료 <small>오늘~${plan}세</small></span><b class="num">${pm(-allT)}</b></div><div class="ln2"><span>${plan}세 잔여 자산</span><b class="num">${pm(allV)}</b></div><div class="ln2"><span>자산 소진 시점</span><b>${ageN(b.lastAge)}${!allBad && all.lastAge !== b.lastAge ? ` → ${ageN(all.lastAge)}` : ''}</b></div>
    </section>
    <section class="card list"><h3>개선 방법</h3>${items.length || hintHtml ? items.map(item).join('') + hintHtml : '<p class="none">지금 계획에서 더 좋아지는 방법이 없어요.</p>'}</section>
    ${autos.length ? `<section class="card list done"><h3>결과에 이미 적용된 방법</h3>${autos.map(autoItem).join('')}</section>` : ''}
    <p class="note">개선 효과는 방법을 함께 할 때의 값이라, 겹치는 효과 때문에 방법별 숫자의 합과 달라요. 추정치예요. 세무·투자 상담이 아니에요.</p>
    ${PV ? '<p class="note">테스트 모드: 모든 경우를 예시 숫자로 보여 주는 화면이에요. 숫자는 맞지 않아요.</p>' : items.some(x => !x.skip) && !allBad ? '<button type="button" class="btn" id="iApply">개선 방법 적용하기</button>' : ''}
    ${applied && !PV ? '<button type="button" class="btn" id="iUndo">개선 방법 빼고 계산하기</button>' : ''}`;
  ROOT.querySelectorAll('.ih').forEach(h => h.onclick = () => { const o = h.getAttribute('aria-expanded') === 'true'; h.setAttribute('aria-expanded', !o); ROOT.querySelector('#' + h.getAttribute('aria-controls')).hidden = o; });
  const f = ROOT.querySelector('.ih'); if (f) f.click();
  // 상세 보기: 새 화면으로(뒤로 가면 목록)
  ROOT.querySelectorAll('[data-more]').forEach(bt => bt.onclick = () => { const m = moreHtml[bt.dataset.more]; if (!m) return;
    rtxOpen('improve', el => { el.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="mBack">‹ 뒤로</button><b></b><span></span></div><h2 id="mt"></h2><div id="mb">${m.h}</div></div>`;
      el.querySelector('#mt').textContent = m.t; el.querySelector('#mBack').onclick = rtxBack; }); });
  // 적용하기: 결과 화면이 이 방법들을 넣고 계산해요(빼기도 여기서)
  const ap = ROOT.querySelector('#iApply'), un = ROOT.querySelector('#iUndo');
  if (ap) ap.onclick = () => { const d = RTX.load(); d.opt = allOpt; RTX.save(d); rtxToast(ROOT, '개선 방법을 넣고 다시 계산해요'); setTimeout(rtxBack, 500); };
  if (un) un.onclick = () => { const d = RTX.load(); delete d.opt; RTX.save(d); rtxToast(ROOT, '개선 방법을 빼고 다시 계산해요'); setTimeout(rtxBack, 500); };
}
