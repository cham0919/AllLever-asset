// 화면: 목표 탭 분석(저축·투자 수익 나누기, 그래프) (views.js 다음에 읽어요)
/* ───────── 화면: 분석 ───────── */
const ymIdx = (y, m) => y * 12 + (m - 1);
const idxYM = i => [Math.floor(i / 12), (i % 12) + 1];
const ymText = i => { const [y, m] = idxYM(i); return `${y}년 ${m}월`; };
const durText = n => n == null ? '-' : (n >= 12 ? `${Math.floor(n / 12)}년` : '') + (n % 12 ? ` ${n % 12}개월` : (n < 12 ? '0개월' : ''));
// 그 달 저축 (가계부에 '저축'으로 입력한 금액, 가계부가 없는 달은 0)
const savingOf = (m, y) => { const b = bMonth(m, y); return b.has ? b.save : 0; };
// 실제 기록에서 '저축 제외 수익률'의 연환산 값과 최근 12개월 평균 월 저축
function analysisInputs(pts){
  let g = 1, n = 0;
  for (let i = 1; i < pts.length; i++){
    const a = pts[i-1], b = pts[i];
    if (ymIdx(b.y, b.m) - ymIdx(a.y, a.m) !== 1 || a.net <= 0) continue;
    const fl = flowOf(b.m, b.y);   // 원금 방식이면 자산 탭의 저축, 이전 양식이면 가계부 저축
    g *= 1 + (b.net - a.net - (fl.ok ? fl.save || 0 : savingOf(b.m, b.y))) / a.net; n++;
  }
  const rate = n ? Math.pow(g, 12 / n) - 1 : 0;
  const cur = pts.at(-1), sv = [], pm = prinMode(cur.y);
  for (let k = 0; k < 24 && sv.length < 12; k++){
    const [y, m] = idxYM(ymIdx(cur.y, cur.m) - k);
    if (pm){ const fl = flowOf(m, y); if (fl.ok) sv.push(fl.save); continue; }
    const b = bMonth(m, y); if (b.has) sv.push(b.saving);
  }
  const ex = [], now = new Date(), nowI = ymIdx(now.getFullYear(), now.getMonth() + 1);   // 12/3 QA: 아직 끝나지 않은 이번 달은 평균에서 빼요(평균을 낮춰요)
  for (let k = 0; k < 24 && ex.length < 12; k++){ const i = ymIdx(cur.y, cur.m) - k; if (i >= nowI) continue; const [y, m] = idxYM(i); const b = bMonth(m, y); if (b.has) ex.push(b.expense); }
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  return {rate, rateMonths: n, save: avg(sv), saveMonths: sv.length, expense: avg(ex), expenseMonths: ex.length, prin: pm};
}
// 예측: 다음 달 순자산 = 이번 달 × (1 + 월 수익률) + 월 저축
function project(start, rate, save, target, max = 720){
  const rm = Math.pow(1 + rate, 1/12) - 1, vals = [start]; let v = start;
  while (v < target && vals.length <= max){ v = v * (1 + rm) + save; vals.push(v); }
  return {vals, months: v >= target ? vals.length - 1 : null};
}
// 계획: 매년 말 = 전년도 말 × (1 + r) + 연 저축. 월 값은 연말 사이를 직선으로 잇는다.
// s0: 계획을 시작하는 달(기본 = 시작 연도 전해 12월). 시작 순자산이 '자동'이면 첫 기록 달부터 시작해요
//     (11월에 처음 기록했는데 1월부터 매달 저축한 것으로 계산해 '계획보다 부족'이 크게 나오던 문제)
function planCurve(base, g, s0){
  const y0 = g.planYear - 1, st = s0 ?? ymIdx(y0, 12), ends = [base]; let v = base;
  while (v < g.target && ends.length < 80){ v = v * (1 + g.planRate) + g.planSave; ends.push(v); }
  const at = i => { const k = i - st; if (k < 0) return null; const q = Math.floor(k / 12), r = k % 12;
    if (q >= ends.length - 1) return q === ends.length - 1 && r === 0 ? ends.at(-1) : null;
    return ends[q] + (ends[q+1] - ends[q]) * r / 12; };
  let hit = null; for (let i = st; i <= st + 12 * (ends.length - 1); i++){ const v2 = at(i); if (v2 != null && v2 >= g.target){ hit = i; break; } }
  return {at, ends, start: st, hitIdx: hit, hitYear: ends.length > 1 && ends.at(-1) >= g.target && hit != null ? idxYM(hit)[0] : null};
}
let anaChart = null;
function viewAnalysis(){
  if (S.gview === 'retire') return viewRetire();   // 목표 탭 위 전환: 은퇴 설계 (js/retireui.js)
  const pts = assetPoints();
  if (pts.length < 2){   // 기록이 한 달 이하: 진행률만 (예상 시점은 두 달부터)
    const T0 = S.goal.target, c0 = pts.at(-1), d0 = c0 ? Math.min(1, Math.max(0, c0.net / T0)) : 0;
    $('#view').innerHTML = goalSegHtml() + `<section class="card hero"><div class="label">목표 ${T0 / 1e8}억까지</div>
      ${c0 ? `<div class="gtop"><b class="num">${pctPlain(d0, 0)}</b><span class="num"><b>${money(c0.net)}</b> / ${S.unit === 'full' ? money(T0) : T0 / 1e8 + '억'}</span></div>` : '<div class="big num" style="color:var(--faint)">—</div>'}<div class="prog"><i style="width:${d0 * 100}%"></i></div>
      ${c0 ? '' : '<button class="btn" data-act="homeAsset">잔액 입력하기</button>'}</section>`; goalSegBind(); return; }
  const g = S.goal, cur = pts.at(-1), curI = ymIdx(cur.y, cur.m), T = g.target;
  const inp = analysisInputs(pts);
  const base = g.planBase ?? pts[0].net;
  const plan = planCurve(base, g, g.planBase == null ? Math.max(ymIdx(g.planYear - 1, 12), ymIdx(pts[0].y, pts[0].m)) : undefined);
  const proj = project(cur.net, inp.rate, inp.save, T);
  const projHit = proj.months != null ? curI + proj.months : null;
  const planNow = plan.at(curI), gap = planNow != null ? cur.net - planNow : null;   // 계획상 지금 순자산과 차이
  const pctDone = Math.min(1, Math.max(0, cur.net / T));
  const gotT = pts.find(x => x.net >= T);   // 이미 달성한 목표: 달성한 달을 보여 줘요

  // 마일스톤
  const nice = v => { const u = v >= 1e9 ? 1e8 : v >= 1e8 ? 5e7 : 1e7; return Math.max(u, Math.round(v / u) * u); };
  const MS = [...new Set([0.25, 0.5, 0.75].map(f => nice(T * f)))].filter(v => v < T).concat([T]);
  const msRow = v => {
    const got = pts.find(x => x.net >= v);
    const pk = got ? null : proj.vals.findIndex(x => x >= v);
    let pi = null; for (let i = plan.start; i < plan.start + 12 * plan.ends.length; i++){ const pv = plan.at(i); if (pv != null && pv >= v){ pi = i; break; } }
    const right = got ? `<b>${got.y}년 ${got.m}월 달성</b>`
      : pk >= 0 ? `<b>예상 ${ymText(curI + pk)}</b><small>${durText(pk)} 후${pi != null ? ` · 계획 ${ymText(pi)}` : ''}</small>`
      : '<b>-</b>';
    return `<div class="ms ${got ? 'done' : ''}"><div class="ck">${got ? '✓' : ''}</div><div class="n">${money(v)}</div><div class="r">${right}</div></div>`;
  };

  // FIRE: 금융자산(홈의 금융투자 + 현금) 전부 배당 → 배당소득세 15.4% 뗀 금액 (배당률은 설정에서)
  const G = HOME_GROUPS, inv = grpSum(G.invest, cur), cash = grpSum(G.cash, cur), fin = inv + cash;
  // 원금 선택: 금융자산(부동산 제외) 또는 순자산 전체(부동산 매각·부채 상환 후 남는 돈)
  const useNet = S.fireBase === 'net', principal = useNet ? Math.max(cur.net, 0) : fin;
  const DR = g.divRate ?? 0.04, DN = DIV_NET;
  const divYear = principal * DR * DN, divMonth = divYear / 12, goalMonth = T * DR * DN / 12;
  const cover = inp.expense ? divMonth / inp.expense : null;

  $('#view').innerHTML = goalSegHtml() + `
  <section class="card hero"><div class="label">목표 ${T / 1e8}억까지</div>
    <div class="gtop"><b class="num">${pctPlain(pctDone, 0)}</b><span class="num"><b>${money(cur.net)}</b> / ${S.unit === 'full' ? money(T) : T / 1e8 + '억'}</span></div>
    <div class="prog"><i style="width:${pctDone * 100}%"></i></div>
    <div class="gwhen"><b>${gotT ? `${gotT.y}년 ${gotT.m}월 달성` : projHit != null ? `${ymText(projHit)} 달성 예상` : '60년 안에 달성하기 어려워요'}</b></div>
    <div class="kv grate"><span>연평균 수익률 <small>${inp.prin ? '저축 제외' : '가계부 저축 제외'} · ${inp.rateMonths}개월</small></span><b class="num ${dir(inp.rate)}">${pctD(inp.rate, 1)}</b></div>
  </section>

  ${gap != null ? `<section class="card gplan"><h3>계획 대비 <small>연 ${+(g.planRate * 100).toFixed(2)}% · 매년 ${money(g.planSave)}</small></h3>
    <div class="gbig num ${gap >= 0 ? 'down' : 'up'}">${money(Math.abs(gap))} ${gap >= 0 ? '앞서요' : '부족해요'}</div>
    <div class="kv"><span>계획상 지금</span><b class="num">${money(planNow)}</b></div>
    ${plan.hitYear ? `<div class="kv"><span>${T / 1e8}억 달성</span><b class="num">계획 ${plan.hitYear}년 → ${gotT ? `${gotT.y}년 달성` : `예상 ${projHit != null ? idxYM(projHit)[0] + '년' : '-'}`}</b></div>` : ''}
  </section>` : ''}

  <section class="card"><h3>순자산 경로</h3>
    <div class="chart tall"><canvas id="cPath"></canvas></div>
    <div class="lgd"><span><i style="border-color:var(--accent)"></i>실제</span><span id="lgFut"><i style="border-color:var(--accent);border-top-style:dashed"></i>예상</span>
      <span id="lgPlan"><i style="border-color:#A0A7B1"></i>계획</span><span id="lgSim" style="display:none"><i style="border-color:var(--repay);border-top-style:dashed"></i>시뮬레이션</span>
      <span><i style="border-color:var(--expense);border-top-style:dotted"></i>목표 ${T / 1e8}억</span></div>
    <div class="msin">${MS.map(msRow).join('')}</div>
  </section>

  <section class="card"><h3>목표 시뮬레이터 <button id="simReset" style="font-size:13px;color:var(--accent);font-weight:600">초기화</button></h3>
    <div class="rng"><div class="lab"><span>월 저축액 <small>${inp.prin ? '최근 12개월 평균' : '가계부 저축 평균'}</small></span><b class="num" id="simSaveV"></b></div><input type="range" id="simSave" min="0" max="20000000" step="100000"></div>
    <div class="rng"><div class="lab"><span>연 수익률 <small>${inp.prin ? '저축 제외' : '가계부 저축 제외'}</small></span><b class="num" id="simRateV"></b></div><input type="range" id="simRate" min="-5" max="30" step="0.5"></div>
    <div class="res" id="simRes"></div>
  </section>

  <section class="card"><h3>FIRE · 배당으로 바꾸면 <small>연 ${+(DR * 100).toFixed(2)}% · 배당소득세 ${TX.divDom}만 반영</small></h3>
    <div class="seg" id="segFire" style="margin-bottom:14px"><button data-v="fin">금융자산</button><button data-v="net">순자산 전체</button></div>
    <div class="label">${useNet ? '순자산' : '금융자산'} ${money(principal)} 기준 매달</div>
    <div class="big2 num" style="color:var(--saving);margin-top:4px">${money(divMonth)}</div>
    ${cover != null ? `<div class="heq num" style="border:0;padding:0;margin-top:4px">한 달 지출의 <b>${pctPlain(cover, 0)}</b> · ${T / 1e8}억 달성 시 매달 <b>${money(goalMonth)}</b></div>` : ''}
  </section>
  <p class="note" style="margin:2px 6px 0">목표 달성 예상과 배당 계산은 입력한 기록으로 한 단순 계산이에요. 실제 결과를 보장하지 않고, 투자 권유가 아니에요.</p>`;
  goalSegBind();
  seg('#segFire', S.fireBase, v => { S.fireBase = v; LS.set('fireBase', v); const y = window.scrollY; render(); window.scrollTo(0, y); });

  // ── 그래프
  const endI = Math.max(projHit ?? curI + 120, plan.hitIdx ?? 0, curI + 12) + 6;
  const startI = Math.min(ymIdx(pts[0].y, pts[0].m), plan.start);
  const N = endI - startI + 1, lab = Array.from({length:N}, (_, k) => startI + k);
  const actual = lab.map(i => { const p = pts.find(x => ymIdx(x.y, x.m) === i); return p ? p.net : null; });
  const fut = lab.map(i => i >= curI && i - curI < proj.vals.length ? proj.vals[i - curI] : null);
  const pl = lab.map(i => plan.at(i));
  const span = N / 12, step = span > 24 ? 5 : span > 10 ? 2 : 1;
  const line = (label, data, color, extra = {}) => ({label, data, borderColor: color, backgroundColor: color, pointRadius: 0, borderWidth: 2.2, tension: .25, spanGaps: true, ...extra});
  const ds = [
    line('실제', actual, css('--accent'), {borderWidth: 3.2, pointHoverRadius: 4}),
    line('예상', fut, css('--accent'), {borderDash: [6, 5]}),
    line('계획', pl, '#A0A7B1', {borderWidth: 2}),
    line('시뮬레이션', lab.map(() => null), css('--repay'), {borderDash: [4, 4], hidden: true}),
    line(`목표 ${T / 1e8}억`, lab.map(() => T), css('--expense'), {borderDash: [2, 4], borderWidth: 1.4}),
  ];
  // 12/3 QA: 그려지지 않는 선은 범례에서도 빼요(목표를 이미 달성하면 예상선이 없어요)
  if (!fut.some(v => v != null) && $('#lgFut')) $('#lgFut').style.display = 'none';
  if (!pl.some(v => v != null) && $('#lgPlan')) $('#lgPlan').style.display = 'none';
  // 아직 닿지 않은 중간 목표: 예상선 위에 점 (흰 원 + 파란 테두리)
  const msPts = lab.map(() => null);
  for (const v of MS){ if (pts.some(x => x.net >= v)) continue; const k = proj.vals.findIndex(x => x >= v); if (k >= 0 && curI + k - startI < N) msPts[curI + k - startI] = v; }
  ds.push(line('중간 목표', msPts, css('--accent'), {showLine: false, pointRadius: 5, pointHoverRadius: 6, pointBackgroundColor: css('--card'), pointBorderColor: css('--accent'), pointBorderWidth: 2.2}));
  mk('cPath', {type: 'line', data: {labels: lab.map(i => ymText(i)), datasets: ds},
    options: {interaction: {mode: 'index', intersect: false},
      plugins: {legend: {display: false}, tooltip: {...baseTip, filter: c => c.raw != null && c.datasetIndex !== 4 && c.datasetIndex !== 5, callbacks: {label: c => ` ${c.dataset.label}: ${money(c.raw)}`}}},
      scales: {x: {grid: {display: false}, border: {display: false}, ticks: {autoSkip: false, maxRotation: 0, callback: (v, k) => { const [y, m] = idxYM(lab[k]); return m === 1 && y % step === 0 ? `'${String(y).slice(2)}` : ''; }}},
               y: scaleWon()}}}, c => { anaChart = c; });
  anaChart = null;

  // ── 시뮬레이터
  const sim = S.sim || {save: Math.round(inp.save / 1e5) * 1e5, rate: Math.round(inp.rate * 200) / 2};
  const sv = $('#simSave'), rt = $('#simRate');
  // 12/3 QA: 실제 수익률이 30%를 넘으면 막대 끝(30%)으로 잘려 처음부터 '지연'으로 보였어요 → 막대 범위를 실제 값까지 늘려요
  rt.max = Math.max(30, Math.ceil(inp.rate * 100 / 5) * 5, Math.ceil(sim.rate / 5) * 5); rt.min = Math.min(-5, Math.floor(inp.rate * 100 / 5) * 5);
  sv.value = sim.save; rt.value = sim.rate;
  const upd = () => {
    let s2 = +sv.value, r2 = +rt.value / 100; S.sim = {save: s2, rate: +rt.value};
    const changed = Math.abs(s2 - inp.save) > 5e4 || Math.abs(r2 - inp.rate) > 0.0026;
    if (!changed){ s2 = inp.save; r2 = inp.rate; }   // 12/3 웹 QA: 처음 값은 막대 눈금(0.5%·10만원)으로 반올림돼 위 카드와 달성 달이 한 달 달랐어요 → 손대기 전엔 실제 추세 그대로
    $('#simSaveV').textContent = money(s2); $('#simRateV').textContent = (r2 * 100).toFixed(1) + '%';
    const p2 = project(cur.net, r2, s2, T), hit2 = p2.months != null ? curI + p2.months : null;
    let diff = '';
    if (hit2 != null && projHit != null){ const d = changed ? projHit - hit2 : 0; diff = d > 0 ? `현재 추세보다 <b class="down">${durText(d)} 단축</b>` : d < 0 ? `현재 추세보다 <b class="up">${durText(-d)} 지연</b>` : '현재 추세와 같아요'; }
    $('#simRes').innerHTML = `<div style="font-size:13px;color:var(--sub)">${T / 1e8}억 달성</div>
      <div class="big2 num" style="margin:2px 0">${hit2 != null ? ymText(hit2) : '60년 내 달성 어려워요'}</div>
      <div style="font-size:13px;color:var(--sub)">${hit2 != null ? durText(p2.months) + ' 후' : ''}${diff ? ' · ' + diff : ''}</div>`;
    if (anaChart){
      const d3 = anaChart.data.datasets[3];
      d3.data = lab.map(i => i >= curI && i - curI < p2.vals.length ? p2.vals[i - curI] : null);
      d3.hidden = !changed; $('#lgSim').style.display = changed ? '' : 'none';
      anaChart.update('none');
    }
  };
  sv.oninput = upd; rt.oninput = upd; upd();
  $('#simReset').onclick = () => { S.sim = null; sv.value = Math.round(inp.save / 1e5) * 1e5; rt.value = Math.round(inp.rate * 200) / 2; upd(); };
}
