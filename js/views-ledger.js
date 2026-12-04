// 화면: 가계부 요약 · 월별 추이 (views-analysis.js 다음에 읽어요)
/* ───────── 화면: 가계부 ───────── */
function viewBudget(){
  const TX = S.model.txMode, v = effView();
  if (v === 'cal') return viewCal();
  if (v === 'bud') return viewBud();
  if (S.rview === 'y') return viewTrend();
  // 리포트 › 이번 달: 저축·수입 배분(요약) + 어디에 썼나·누적·달라진 점·큰 지출(통계)
  const m = S.month.budget, b = pMonth(m), pb = pMonth(m-1);   // 한 달 기준(기간)으로 모아요
  if (!b.has){ emptyMonth(m, '가계부'); $('#view').innerHTML = bsegHtml() + rsegHtml() + (TX ? `<div class="empty"><b>${m}월 거래가 없어요</b></div>` : $('#view').innerHTML); return; }
  const ed = canEdit();
  const dExp = pb.has ? b.expense - pb.expense : null;
  const dSav = pb.has ? b.saving - pb.saving : null;
  const exItems = b.items.filter(i=>EXP_KINDS.includes(i.kind) && i.amt>0).sort((x,y)=>y.amt-x.amt);
  const flowTot = Math.max(b.income, b.expense + b.save, 1);
  let html = `${bsegHtml()}${rsegHtml()}${!TX && ed ? `<div class="ebtnrow"><button class="btn" data-act="editBudget">✎ ${m}월 한꺼번에 입력</button></div>` : ''}
  <section class="card rsum"><h3>${m}월${pb.has ? ` <small>${m === 1 ? '지난달' : (m - 1) + '월'} 대비</small>` : ''}</h3>
    <div class="t3 num">${[['수입', b.income, pb.income], ['지출', b.expense, pb.expense], ['저축', b.save, pb.save]].map(([n, v, p]) => { const d = pb.has ? v - p : null;
      return `<div><span>${n}</span><b>${money(v)}</b>${d == null ? '' : `<em class="${dir(d)}">${d ? `${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))}` : '변동 없음'}</em>`}</div>`; }).join('')}</div>
    <div class="flow">${[[b.fixed, '--fixed'], [b.variable, '--expense'], [b.save, '--saving'], [Math.max(b.left, 0), '--faint']].map(([a, c]) => `<i style="width:${a / flowTot * 100}%;background:var(${c})"></i>`).join('')}</div>
    <div class="hmix">${[['고정비', b.fixed, '--fixed'], ['변동비', b.variable, '--expense'], ['저축', b.save, '--saving'], ['남은 돈', b.left, '--faint']].map(([n, a, c]) => `<div><i class="dot" style="background:var(${c})"></i><span>${n}</span><b class="num${a < 0 ? ' up' : ''}">${money(a)}</b><em class="num">${b.income && Math.abs(a / b.income) < 10 ? pctPlain(a / b.income, 0) : ''}</em></div>`).join('')}</div>
  </section>${TX ? '<div id="rpStat"></div>' : ''}`;
  if (exItems.length && !TX) html += `
  <section class="card">
    <h3>지출 구성 <small>${exItems.length}개 항목</small></h3>
    <div class="donut"><canvas id="cExp"></canvas><div class="center"><div><b class="num" style="font-size:18px">${money(b.expense)}</b><span>총 지출</span></div></div></div>
    <div class="legend">${exItems.map((i,k)=>`
      <div class="lg"><i class="dot" style="background:${PALETTE[k%PALETTE.length]}"></i><span class="n">${nm(i.name)} <span class="muted" style="font-size:12px">${i.kind}</span></span><span class="p num">${pctPlain(i.amt/b.expense,0)}</span><span class="a num">${money(i.amt)}</span></div>`).join('')}</div>
  </section>`;
  // 그 달에 0원인 항목(금액·거래 없음)은 숨겨요. 저장 대기 중인 항목과 '0원 항목 보기'를 켰을 때는 보여요
  const pendOf = i => S.queue.some(o => o.t === 'b' && o.y === S.year && o.m === m && o.kind === i.kind && o.name === i.name);
  const zero = i => !i.amt && !pendOf(i), nZero = b.items.filter(zero).length;
  // 구분마다 합계(+ 수입 대비 비중), 항목은 큰 금액부터 한 줄. 지난달보다 바뀐 항목에만 ▲▼
  const KC = {'수입': '--income', '고정비': '--fixed', '변동비': '--expense', '저축': '--saving'};
  let anyD = false;
  const groups = KINDS.map(k=>{
    const all = b.items.filter(i=>i.kind===k), its = (S.showZero ? all : all.filter(i => !zero(i))).slice().sort((a,z)=>z.amt-a.amt); if (!all.length || (!its.length && !ed)) return '';
    const tot = its.reduce((a,i)=>a+i.amt,0);
    const prevMap = {}; pb.items.filter(i=>i.kind===k).forEach(i=>prevMap[i.name]=(prevMap[i.name]||0)+i.amt);
    return `<div class="dk${its.length || (ed && !TX) ? '' : ' dk0'}"><div class="dkh"><span><i class="dot" style="background:var(${KC[k]})"></i>${k}${k !== '수입' && b.income > 0 ? `<small>수입의 ${pctPlain(tot / b.income, 0)}</small>` : ''}</span><b class="num">${money(tot)}</b></div>
      ${its.map(i=>{ const d = pb.has && prevMap[i.name]!=null ? i.amt - prevMap[i.name] : null, pend = pendOf(i);
        if (d && i.filled) anyD = true;
        return `<div class="row dit${(ed || TX) && !i._x ? ' tap' : ''}${i.filled ? '' : ' unfilled'}"${(ed || TX) && !i._x ? ` data-act="eb" data-k="${m}|${b.items.indexOf(i)}" role="button" tabindex="0"` : ''}><div class="n">${nm(i.name)}${pend ? '<span class="memo pend">저장 대기</span>' : i.memo?`<span class="memo">${esc(i.memo)}</span>`:''}</div>
          ${d && i.filled ? `<span class="dch ${dir(d)} num">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))}</span>` : ''}<div class="a num">${i.filled ? money(i.amt) : TX ? '-' : '입력 안 함'}</div>${i._x ? '' : ed && !TX ? '<span class="pen" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></span>' : TX ? '<span class="go" aria-hidden="true">›</span>' : ''}</div>`;}).join('')}
      ${ed && !TX ? `<button class="eadd" data-act="addB" data-kind="${k}">+ ${k} 항목 추가</button>` : ''}</div>`;
  }).join('');
  html += `<section class="card dlist"><h3>상세 내역${anyD ? ' <small>▲▼ 지난달 대비</small>' : ''}</h3>${groups}${nZero ? `<button class="zt" data-act="zeroItems">${S.showZero ? '0원 항목 숨기기' : `0원 항목 ${nZero}개 보기`}</button>` : ''}</section>`;
  $('#view').innerHTML = html;
  if (TX) statInto($('#rpStat'));
  if (exItems.length && !TX) donut('cExp', exItems.map(i=>i.name), exItems.map(i=>i.amt), exItems.map((_,k)=>PALETTE[k%PALETTE.length]));
}

/* ───────── 화면: 월별추이 ───────── */
function viewTrend(){
  const ms = Array.from({length:12},(_,i)=>pMonth(i+1)), on = ms.filter(x=>x.has);   // 한 달 기준(기간) 12개
  if (!on.length){ emptyMonth(null, '가계부'); $('#view').innerHTML = bsegHtml() + rsegHtml() + $('#view').innerHTML; return; }
  const tot = k => on.reduce((a,x)=>a+x[k],0);
  const inc = tot('income'), exp = tot('expense'), sav = tot('save'), left = tot('left');
  const nul = (x,k) => x.has ? x[k] : null;
  const cum = k => { let c = 0; return ms.map(x => { if (!x.has) return null; c += x[k]; return c; }); };
  $('#view').innerHTML = bsegHtml() + rsegHtml() + `
  <section class="card hero">
    <div class="label">${S.model.year}년 누적 저축 <span class="muted">· ${on.length}개월</span></div>
    <div class="big num">${money(sav)}</div>
    <div class="sub">평균 저축률 <b style="color:var(--saving)">${inc > 0 ? pctPlain(sav / inc) : '-'}</b> · 월평균 ${money(sav/on.length)}</div>
    <div class="split" style="margin-top:8px">
      <div class="s"><div class="t"><i class="dot" style="background:var(--saving)"></i>저축</div><div class="v num">${money(sav)}</div><div class="d muted">월 ${money(sav/on.length)}</div></div>
      <div class="s"><div class="t"><i class="dot" style="background:var(--faint)"></i>남은 돈</div><div class="v num ${left<0?'up':''}">${money(left)}</div><div class="d muted">월 ${money(left/on.length)}</div></div>
    </div>
  </section>
  <div class="tiles ytiles">
    <div class="tile"><div class="t"><i class="dot" style="background:var(--income)"></i>총 수입</div><div class="v num">${money(inc)}</div><div class="d muted">월 ${money(inc/on.length)}</div></div>
    <div class="tile"><div class="t"><i class="dot" style="background:var(--expense)"></i>총 지출</div><div class="v num">${money(exp)}</div><div class="d muted">월 ${money(exp/on.length)}</div></div>
    <div class="tile"><div class="t"><i class="dot" style="background:var(--saving)"></i>저축</div><div class="v num">${money(sav)}</div><div class="d muted">월 ${money(sav/on.length)}</div></div>
  </div>
  <section class="card"><h3>월별 수입 · 지출 · 저축</h3><div class="chart tall"><canvas id="cTrend"></canvas></div></section>
  <section class="card"><h3>월별 저축 · 남은 돈</h3><div class="chart"><canvas id="cSav"></canvas></div></section>
  <section class="card"><h3>누적 저축 · 저축률</h3><div class="chart"><canvas id="cRate"></canvas></div></section>
  <section class="card"><h3>지출 구성 추이 <small>고정비 · 변동비</small></h3><div class="chart"><canvas id="cExpT"></canvas></div></section>
  <section class="card"><h3>월별 요약 <small>탭하면 해당 월로 이동</small></h3>
    <div class="tscroll"><table class="num" style="font-size:12.5px"><thead><tr><th>월</th><th>수입</th><th>지출</th><th>저축</th><th>남은 돈</th></tr></thead>
    <tbody>${ms.map(x=>`<tr class="click ${x.has?'':'off'}" data-m="${x.m}"><td>${x.m}월</td><td>${x.has?money(x.income):'-'}</td><td>${x.has?money(x.expense):'-'}</td>
      <td><b>${x.has?money(x.save):'-'}</b></td><td class="${x.has&&x.left<0?'up':''}">${x.has?money(x.left):'-'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>합계</td><td>${money(inc)}</td><td>${money(exp)}</td><td>${money(sav)}</td><td>${money(left)}</td></tr></tfoot></table></div>
  </section>`;
  const leg = {position:'bottom', labels:{usePointStyle:true, pointStyle:'circle', boxWidth:7, boxHeight:7, padding:14}};
  const tipIdx = {...baseTip, ...tipWon, mode:'index', intersect:false};
  mk('cTrend', {type:'bar', data:{labels:monthLabels(), datasets:[
      {label:'수입', data:ms.map(x=>nul(x,'income')), backgroundColor:css('--income'), borderRadius:4, maxBarThickness:14},
      {label:'지출', data:ms.map(x=>nul(x,'expense')), backgroundColor:css('--expense'), borderRadius:4, maxBarThickness:14},
      {label:'저축', data:ms.map(x=>nul(x,'save')), backgroundColor:css('--saving'), borderRadius:4, maxBarThickness:14}]},
    options:{plugins:{legend:leg, tooltip:tipIdx}, scales:{x:scaleX, y:scaleWon()}}});
  mk('cSav', {type:'bar', data:{labels:monthLabels(), datasets:[
      {label:'저축', data:ms.map(x=>nul(x,'save')), backgroundColor:css('--saving'), borderRadius:3, maxBarThickness:22},
      // 남은 돈이 적자인 달은 0 아래로 빨간 막대 (예전엔 0으로 그려서 적자 달이 안 보였어요)
      {label:'남은 돈', data:ms.map(x=>x.has ? x.left : null), backgroundColor:ms.map(x=>x.has && x.left < 0 ? css('--expense') : css('--faint')), borderRadius:3, maxBarThickness:22}]},
    options:{plugins:{legend:leg, tooltip:{...tipIdx, callbacks:{...tipWon.callbacks, footer:it=>{ const t=it.reduce((a,c)=>a+(c.raw||0),0); return '합계 '+money(t); }}}},
      scales:{x:{...scaleX, stacked:true}, y:scaleWon({stacked:true})}}});
  mk('cRate', {data:{labels:monthLabels(), datasets:[
      {type:'line', label:'저축률', data:ms.map(x=>x.has && x.income > 0 ? +(x.rate*100).toFixed(1) : null), borderColor:css('--ink'), backgroundColor:css('--ink'), tension:.35, pointRadius:3, spanGaps:true, yAxisID:'y1', borderWidth:1.8},
      {type:'bar', label:'누적 저축', data:cum('save'), backgroundColor:css('--saving'), borderRadius:3, maxBarThickness:22, yAxisID:'y', stack:'c'}]},
    options:{plugins:{legend:leg, tooltip:{...baseTip, mode:'index', intersect:false, callbacks:{label:c=> c.raw==null?'':` ${c.dataset.label}: ${c.dataset.yAxisID==='y1'? c.raw+'%' : money(c.raw)}`}}},
      scales:{x:{...scaleX, stacked:true}, y:scaleWon({position:'left', stacked:true, beginAtZero:true, ...(cum('save').every(v => !v) ? {suggestedMax:1e6} : {})}), y1:{position:'right', beginAtZero:true, suggestedMax:10, grid:{display:false}, border:{display:false}, ticks:{callback:v=>v+'%', maxTicksLimit:5}}}}});   // 저축이 모두 0이어도 축이 0부터(1.0.57 점검)
  mk('cExpT', {type:'bar', data:{labels:monthLabels(), datasets:[
      {label:'고정비', data:ms.map(x=>nul(x,'fixed')), backgroundColor:css('--fixed'), borderRadius:3, maxBarThickness:22},
      {label:'변동비', data:ms.map(x=>nul(x,'variable')), backgroundColor:css('--expense'), borderRadius:3, maxBarThickness:22}]},
    options:{plugins:{legend:leg, tooltip:tipIdx}, scales:{x:{...scaleX, stacked:true}, y:scaleWon({stacked:true})}}});
  document.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => { const m=+tr.dataset.m; if (!pMonth(m).has) return; S.month.budget = m; S.bview = 'rep'; S.rview = 'm'; LS.set('bview', 'rep'); LS.set('rview', 'm'); go('budget'); });
}
