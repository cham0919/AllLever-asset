// 화면: 자산 탭 · 중분류 상세 (views-ledger.js 다음에 읽어요)
/* ───────── 화면: 자산 ───────── */
function viewAsset(){ ACARRY = {y: S.year, m: S.month.asset}; try { return viewAsset1(); } finally { ACARRY = null; } }
function viewAsset1(){
  const m = S.month.asset, A = analysis(m), c = A.c, p = A.p;
  if (!c.has) return emptyMonth(m, '자산');
  const edA = canEdit();
  const list = S.model.assets;
  const ms = Array.from({length:12},(_,i)=>aMonth(i+1));
  // 1월 대비 현재 — 엑셀과 같은 기준: 오늘 날짜의 월, 그 달이 미입력이면 그 이전 마지막 입력월
  const now = new Date(), Y = S.model.year;
  const TM = now.getFullYear() > Y ? 12 : now.getFullYear() < Y ? 0 : now.getMonth() + 1;
  let L = 0; for (let k = TM; k >= 1; k--) if (ms[k-1].has) { L = k; break; }
  const j = ms[0], cur = ms[Math.max(L,1)-1];
  let ytd = null;
  if (j.has && L >= 2){
    ytd = [['총자산 증가율', j.total, cur.total, ''], ['순자산 증가율', j.net, cur.net, '']];
    for (const g of RETURN_GROUPS){
      const its = list.filter(a => inGroup(g, a)); if (!its.length) continue;   // 해당 항목이 없으면 생략
      const sum = x => its.reduce((s, a) => s + x.val(a), 0);
      ytd.push([g.label, sum(j), sum(cur), g.note]);
    }
  }
  // 매달 늘어난 순자산: 저축 + 투자 수익·시세 (원금 방식이면 자산 탭 숫자로, 이전 양식이면 가계부 저축으로 나눠요 · flowOf)
  const grow = ms.map((x, i) => { if (i === 0 && !x.has) return null; const r = analysis(i + 1); return r.prevOk ? {sv: r.saving || 0, ot: r.other} : null; });
  const gl = grow.filter(Boolean), growAvg = gl.length ? gl.reduce((t, g) => t + g.sv + g.ot, 0) / gl.length : 0;

  let html = `${scopeSeg()}${edA ? `<div class="ebtnrow"><button class="btn" data-act="editAsset">✎ ${m}월 말 잔액 입력</button></div>` : ''}
  <section class="card hero"><div class="label">${m}월 말 순자산${c.proj ? ' <em class="ptag">예상</em>' : c.carried ? ` <span class="muted">· ${c.carried.y !== S.year ? c.carried.y + '년 ' : ''}${c.carried.m}월 잔액 그대로</span>` : (n => n ? ` <em class="atag">자동 입력 ${n}개 포함</em>` : '')(aaCount(S.year, m))}</div>
    <div class="big num">${money(c.net)}</div>
    ${A.prevOk ? `<div class="sub">${m === 1 ? '지난달' : (m - 1) + '월'}보다 <span class="num ${dir(A.dNet)}">${signed(A.dNet)}</span></div>` : ''}
    <div class="heq num">총자산 <b>${money(c.total)}</b>${c.debt ? ` − 부채 <b>${money(c.debt)}</b>` : ''}</div>
  </section>
  ${A.prevOk && A.saving != null && A.dNet ? (() => { const parts = A.mode === 'prin' ? [['저축', A.saving, '--saving'], ['투자 수익·시세', A.other, '--accent']] : [['가계부 저축', A.saving, '--saving'], ['그 외 (투자·시세)', A.other, '--accent']], pos = parts.filter(x => x[1] > 0), tp = pos.reduce((t, x) => t + x[1], 0) || 1;
    return `<section class="card"><h3>${m === 1 ? '지난달' : (m - 1) + '월'}보다 ${A.dNet > 0 ? '늘어난' : '줄어든'} ${money(Math.abs(A.dNet))}</h3>
    <div class="flow">${pos.map(x => `<i style="width:${x[1] / tp * 100}%;background:var(${x[2]})"></i>`).join('')}</div>
    <div class="hmix">${parts.map(x => `<div><i class="dot" style="background:var(${x[2]})"></i><span>${x[0]}</span><b class="num ${x[1] < 0 ? 'down' : ''}">${x[1] < 0 ? signed(x[1]) : money(x[1])}</b><em></em></div>`).join('')}</div>
    ${ytd ? `<div class="heq num">1월부터 순자산 <b class="${dir(ytd[1][2] - ytd[1][1])}">${signed(ytd[1][2] - ytd[1][1])}</b>${ytd[1][1] ? ` (${pctPlain(Math.abs(ytd[1][2] - ytd[1][1]) / Math.abs(ytd[1][1]), 1)})` : ''}</div>` : ''}</section>`; })() : ''}
  ${grow.some(g => g) ? `<section class="card"><h3>매달 늘어난 순자산 <small>월평균 ${money(growAvg)}</small></h3><div class="chart"><canvas id="cGrow"></canvas></div></section>` : ''}
  <section class="card alist"><h3>항목별 자산 <small>${A.prevOk?'전월 대비':''}</small></h3>
    ${BIGS.map(big=>{
      const its = list.filter(a=>a.big===big); if (!its.length) return '';
      const tot = big==='유동자산'?c.liquid:big==='비유동자산'?c.fixedA:c.debt;
      // 이번 달·지난달 모두 0원(입력 안 함)인 중분류는 줄을 숨겨요. 대분류 전체가 그렇다면 대분류도 숨겨요
      const mids = midsOf(big).map((md,k)=>[md,k]).filter(([md])=>its.some(a=>a.mid===md&&(c.val(a)||(p.val&&p.val(a)))));
      if (!mids.length) return '';
      return `<div class="agp"><div class="agh2"><span>${big}</span><b class="num">${money(tot)}</b></div>
      ${mids.map(([md,k])=>{
        const sub = its.filter(a=>a.mid===md), st = sub.reduce((s,a)=>s+c.val(a),0), sp = sub.reduce((s,a)=>s+(p.val?p.val(a):0),0);
        return `<button class="amid" data-big="${esc(big)}" data-mid="${esc(md)}"><i class="dot" style="background:${big==='부채'?'var(--expense)':midCol(big,md)}"></i><span class="n">${esc(md)}</span>
          <span class="v num">${money(st)}${A.prevOk&&st!==sp?`<span class="d ${dir(st-sp)}">${signed(st-sp)}</span>`:''}</span><span class="chev">›</span></button>`;
      }).join('')}</div>`;
    }).join('')}
  </section>
  <section class="card"><h3>순자산 · 총자산 · 부채 추이</h3><div class="chart"><canvas id="cNet"></canvas></div></section>
  <section class="card"><h3>자산 구성 변화 <small>중분류</small></h3><div class="chart tall"><canvas id="cMix"></canvas></div></section>
`;
  $('#view').innerHTML = html;
  $('#view').querySelectorAll('.amid[data-mid]').forEach(b => b.onclick = () => openMidDetail(b.dataset.big, b.dataset.mid));   // 중분류를 누르면 상세 화면
  if (gl.length) mk('cGrow', {type:'bar', data:{labels:monthLabels(), datasets:[
      {label: prinMode() ? '저축' : '가계부 저축', data: grow.map(g => g ? g.sv : null), backgroundColor: css('--saving'), maxBarThickness:22, borderRadius:2, stack:'g'},
      {label: prinMode() ? '투자 수익·시세' : '그 외 (투자·시세)', data: grow.map(g => g ? g.ot : null), backgroundColor: css('--accent'), maxBarThickness:22, borderRadius:2, stack:'g'}]},
    options:{interaction:{mode:'index', intersect:false}, plugins:{legend:{position:'bottom', labels:{usePointStyle:true, pointStyle:'circle', boxWidth:7, boxHeight:7, padding:14}}, tooltip:{...baseTip, ...tipWon}}, scales:{x:{...scaleX, stacked:true}, y:scaleWon({stacked:true})}}});

  const leg = {position:'bottom', labels:{usePointStyle:true, pointStyle:'circle', boxWidth:7, boxHeight:7, padding:14}};
  const line = (label, data, color, fill) => ({label, data, borderColor:color, backgroundColor:fill||color, tension:.35, pointRadius:3, pointHoverRadius:5, spanGaps:true, fill:!!fill, borderWidth:2.2,
    segment:{borderDash: s => s.p1DataIndex >= TM ? [5, 4] : undefined}});   // 12/7: 아직 오지 않은 달(예상·미리 입력)은 점선
  const g = (x,k) => x.has ? x[k] : null;
  mk('cNet', {type:'line', data:{labels:monthLabels(), datasets:[
      line('순자산', ms.map(x=>g(x,'net')), css('--accent')),
      line('총자산', ms.map(x=>g(x,'total')), css('--saving')),
      line('부채', ms.map(x=>g(x,'debt')), css('--expense'))]},
    options:{interaction:{mode:'index', intersect:false}, plugins:{legend:leg, tooltip:{...baseTip, ...tipWon}}, scales:{x:scaleX, y:scaleWon()}}});
  const mids = ['유동자산','비유동자산'].flatMap(b=>midsOf(b).map(md=>[b,md]));
  mk('cMix', {type:'bar', data:{labels:monthLabels(), datasets: mids.map(([b,md],k)=>({label:md, backgroundColor:PALETTE[k%PALETTE.length], maxBarThickness:24, borderRadius:2,
      data: ms.map(x=> x.has ? list.filter(a=>a.big===b&&a.mid===md).reduce((s,a)=>s+x.val(a),0) : null)})).filter(d => d.data.some(v => v))},   // 12/1: 값이 한 번도 없는 분류는 막대·범례에서 빼요(색은 그대로)
    options:{interaction:{mode:'index', intersect:false}, plugins:{legend:leg, tooltip:{...baseTip, ...tipWon}}, scales:{x:{...scaleX, stacked:true}, y:scaleWon({stacked:true})}}});
}

function emptyMonth(m, what){
  if (!S.model && !S.gfiles.length) return viewOnboard();
  $('#view').innerHTML = !S.model ? `
    <div class="empty"><b>시트를 불러오지 못했어요</b>새로고침 버튼을 누르거나 설정에서 연결을 확인해 주세요.
      <div style="margin-top:20px;max-width:320px;margin-inline:auto"><button class="btn" data-act="sync">다시 불러오기</button><button class="btn ghost" data-act="openSheet">설정 열기</button></div></div>`
    : `<div class="empty"><b>${m?m+'월 ':''}${what} 데이터가 없어요</b>${m && canEdit() ? '' : '시트의 ' + (what==='자산'?"'자산관리' 시트 "+(m||'')+"월 열":(m||'')+"월 시트") + '에 입력하면 여기에 표시돼요.'}
      ${m && canEdit() ? (what === '자산' ? `<div style="margin-top:20px">${assetBtns(m)}</div>` : `<div style="margin-top:20px;max-width:320px;margin-inline:auto"><button class="btn" data-act="editBudget">${m}월 가계부 입력하기</button></div>`) : ''}</div>`;
}
// 자산: 이번 달 데이터가 없을 때만 — 전월 불러오기 · 신규 입력하기
const assetBtns = m => `<div class="ebtnrow abtns"><button class="btn ghost" data-act="prevAsset">전월 불러오기</button><button class="btn" data-act="editAsset">신규 입력하기</button></div>`;

// 중분류 색: '항목별 자산' 점과 '자산 구성 변화' 막대가 같은 색이 되게 유동·비유동을 이어서 번호를 매겨요 (V13)
function midCol(big, md){ const i = ['유동자산','비유동자산'].flatMap(b=>midsOf(b).map(m=>b+'\u0001'+m)).indexOf(big+'\u0001'+md); return PALETTE[Math.max(0,i)%PALETTE.length]; }

/* ───────── 자산: 중분류 상세 (항목별 자산에서 중분류를 누르면) ─────────
   그래프는 화면이 다시 그려져도(동기화) 사라지지 않게 그림(SVG)으로 그려요. */
const svgW = 318;
function svgFrame(min, max, h, n = 12){
  if (min === max){ max = max + 1; min = min - 1; }
  const step = (r => { const p = Math.pow(10, Math.floor(Math.log10(r))); for (const k of [1, 2, 2.5, 5, 10]) if (r / (k * p) <= 4) return k * p; return 10 * p; })(max - min);
  min = Math.floor(min / step) * step; max = Math.ceil(max / step) * step;
  const LX = 44, X = i => LX + 8 + i * (svgW - LX - 16) / (n - 1), Y = v => 8 + (h - 30) * (1 - (v - min) / (max - min));
  let g = ''; for (let v = min; v <= max + step / 2; v += step) g += `<line x1="${LX}" x2="${svgW}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${LX - 4}" y="${Y(v) + 4}" text-anchor="end" font-size="10.5" fill="var(--faint)">${axisWon(v)}</text>`;
  g += Array.from({length: n}, (_, i) => `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" font-size="11" fill="var(--faint)">${i + 1}</text>`).join('');
  return {X, Y, g, min, max};
}
function svgLine(d, color, h = 160){
  const pts = d.map((v, i) => v == null ? null : [i, v]).filter(Boolean); if (!pts.length) return '';
  const vs = pts.map(p => p[1]), f = svgFrame(Math.min(0, ...vs), Math.max(...vs), h), P = pts.map(([i, v]) => [f.X(i), f.Y(v)]);
  return `<svg class="svgc" viewBox="0 0 ${svgW} ${h}" role="img">${f.g}<path d="M${P[0][0]},${f.Y(f.min)} L${P.map(p => p.join(',')).join(' L')} L${P.at(-1)[0]},${f.Y(f.min)} Z" fill="${color}" opacity=".12"/><polyline points="${P.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>${P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${color}"/>`).join('')}</svg>`;
}
function svgBars(d, h = 140){
  const vs = d.filter(v => v != null); if (!vs.length) return '';
  const f = svgFrame(Math.min(0, ...vs), Math.max(0, ...vs), h), bw = 14;
  return `<svg class="svgc" viewBox="0 0 ${svgW} ${h}" role="img">${f.g}<line x1="44" x2="${svgW}" y1="${f.Y(0)}" y2="${f.Y(0)}" stroke="var(--sub)"/>${d.map((v, i) => v ? `<rect x="${f.X(i) - bw / 2}" y="${f.Y(Math.max(0, v))}" width="${bw}" height="${Math.max(1, Math.abs(f.Y(v) - f.Y(0)))}" rx="2" fill="${v > 0 ? 'var(--up)' : 'var(--down)'}"/>` : '').join('')}</svg>`;
}
function svgStack(layers, h = 170){
  const n = 12, has = i => layers.some(l => l.d[i] != null), idx = Array.from({length: n}, (_, i) => i).filter(has); if (!idx.length) return '';
  const tops = idx.map(i => layers.reduce((t, l) => t + (l.d[i] || 0), 0)), f = svgFrame(0, Math.max(...tops), h);
  let base = idx.map(() => 0), out = '';
  for (const l of layers){ const up = idx.map((i, k) => base[k] + (l.d[i] || 0));
    out += idx.length > 1 ? `<path d="M${idx.map((i, k) => f.X(i) + ',' + f.Y(up[k])).join(' L')} L${[...idx].reverse().map((i, k) => f.X(i) + ',' + f.Y(base[idx.length - 1 - k])).join(' L')} Z" fill="${l.c}" opacity=".85"/>`
      : `<rect x="${f.X(idx[0]) - 7}" y="${f.Y(up[0])}" width="14" height="${f.Y(base[0]) - f.Y(up[0])}" fill="${l.c}"/>`;
    base = up; }
  return `<svg class="svgc" viewBox="0 0 ${svgW} ${h}" role="img">${f.g}${out}</svg>`;
}
const lgd2 = L => `<div class="lgd2">${L.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;
function openMidDetail(big, mid){
  const m = S.month.asset, Y = S.model, its = Y.assets.filter(a => a.big === big && a.mid === mid);
  ACARRY = {y: S.year, m}; const ms = Array.from({length: 12}, (_, i) => aMonth(i + 1)); ACARRY = null;   // 12/4: 보고 있는 달까지 이어 보기
  const d = ms.map(x => x.has ? its.reduce((t, a) => t + x.val(a), 0) : null);
  // 비교는 데이터가 있는 달끼리만: 빈 달을 0원으로 보면 '11월 0원 · +500만원'처럼 보여요 (12/3 폰 QA)
  const cur = d[m - 1] ?? 0, pv = m > 1 ? d[m - 2] : null, fi = d.findIndex(v => v != null), first = fi >= 0 && fi < m - 1 ? d[fi] : null;
  const ch = d.map((v, i) => i && v != null && d[i - 1] != null ? v - d[i - 1] : null);
  const shown = its.filter(a => (ms[m - 1].has ? ms[m - 1].val(a) : 0) || !isHidA(S.year, a)), IC = PALETTE;
  const sg = v => `<b class="num ${dir(v)}">${signed(v)}</b>`;
  openEd(`<h4>${esc(mid)} <button class="ex" id="edX">닫기</button></h4>
    <section class="card"><div class="lab">${m}월 말 · ${big}${ms[m - 1].proj ? ' <em class="ptag">예상</em>' : ''}</div><div class="big2 num" style="margin-top:2px">${money(cur)}</div>
      <div class="msub">${pv != null ? `${m - 1}월보다 ${sg(cur - pv)}` : ''}${first != null && (pv == null || fi < m - 2) ? `${pv != null ? ' · ' : ''}${fi + 1}월부터 ${sg(cur - first)}` : ''}</div>
      ${svgLine(d, big === '부채' ? 'var(--expense)' : 'var(--accent)')}</section>
    ${ch.some(v => v) ? `<section class="card"><h3>매달 바뀐 금액</h3>${svgBars(ch)}</section>` : ''}
    ${shown.length > 1 ? `<section class="card"><h3>항목별 흐름</h3>${svgStack(shown.map((a, k) => ({c: IC[k % IC.length], d: ms.map(x => x.has ? x.val(a) : null)})))}${lgd2(shown.map((a, k) => [a.small, IC[k % IC.length]]))}</section>` : ''}
    <section class="card"><div class="mhead"><b>항목</b><span class="num">${shown.length}개</span></div>
      ${shown.map(a => { const v = ms[m - 1].has ? ms[m - 1].val(a) : 0, p = m > 1 && ms[m - 2].has ? ms[m - 2].val(a) : null;
        const au = !ms[m - 1].proj && aaIsAuto(S.year, m, a), dl = au || ms[m - 1].proj ? repLinkDelta(S.year, m, a) : 0;   // 12/7: 자동 입력 칸 · 연결한 반복 금액
        return `<div class="arow2"><span class="n">${nm(a.small)}${au ? '<em class="atag">자동</em>' : ''}${p != null ? `<small class="num">${m - 1}월 ${money(p)}${dl ? ` ${dl > 0 ? '+' : '−'} 반복 ${money(Math.abs(dl))}` : ''}</small>` : ''}</span><span class="v num"><b>${money(v)}</b>${p != null && v !== p ? `<small class="${dir(v - p)}">${signed(v - p)}</small>` : ''}</span></div>`; }).join('')}</section>`, {tall: true});
  $('#edX').onclick = closeEd;
}
