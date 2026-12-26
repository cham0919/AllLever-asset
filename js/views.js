// 화면: 홈. 목표(분석)는 views-analysis.js, 가계부 요약·월별 추이는 views-ledger.js, 자산은 views-asset.js
// (index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 화면: 홈 ───────── */
// '현재' = 오늘 날짜 이전에서 자산이 입력된 가장 최근 (연도, 월). 모든 연도 파일을 통틀어 찾는다.
function assetPoints(){
  const now = new Date(), cy = now.getFullYear(), cm = now.getMonth() + 1, pts = [];
  for (const y of [...yearsList()].reverse()){
    const lim = y < cy ? 12 : y === cy ? cm : 0;
    for (let m = 1; m <= lim; m++){ const x = aMonth(m, y); if (x.has) pts.push(x); }
  }
  return pts;   // 시간순
}
const grpSum = (g, x) => S.years[x.y].assets.filter(g.match).reduce((s, a) => s + x.val(a), 0);
const monthsBetween = (a, b) => (b.y * 12 + b.m) - (a.y * 12 + a.m);
// 월평균 증가율: 값이 처음 0보다 컸던 달 → 현재, 입력한 기간(n개월) 동안 한 달에 평균 몇 % 늘었는지 (복리 평균).
// 12/1: 1년으로 바꾸면(연평균) 기록이 1~2달일 때 +700%처럼 튀어서 한 달 기준으로만 보여줘요. 저축·추가 납입이 포함된 잔액 기준이라 '수익률'이 아님
function cagr(pts, fn){
  const cur = pts.at(-1), v1 = fn(cur), st = pts.find(x => fn(x) > 0);
  if (!st || st === cur || v1 <= 0) return null;
  const n = monthsBetween(st, cur), v0 = fn(st);
  return {rate: Math.pow(v1 / v0, 1 / n) - 1, n, from: st, total: v1 / v0 - 1};
}
// 홈 위쪽: 이번 달 가계부 (매일 보는 것) — 올해 파일이 있으면 이번 달, 없으면 보고 있는 해의 마지막 기록 달
function homeLedgerPos(){
  const now = new Date(), cy = now.getFullYear();
  if (S.isDemo){ const ys = yearsList().filter(y => S.years[y]); for (const y of ys.sort((a, b) => b - a)){ let m = 12; while (m > 1 && !pMonth(m, y).has) m--; if (pMonth(m, y).has) return {y, m, cur: false}; } }   // 12/3 QA: 예시는 기록이 있는 마지막 달(다른 탭과 같게)
  if (S.years?.[cy]){ const c = perCur(); return S.years[c.y] ? {y: c.y, m: c.m, cur: true} : {y: cy, m: now.getMonth() + 1, cur: true}; }   // 한 달 기준을 쓰면 오늘이 들어간 기간
  const y = S.year; if (!y) return null; let m = 12; while (m > 1 && !pMonth(m, y).has) m--; return {y, m, cur: false};
}
function homeLedger(){
  const P = homeLedgerPos(); if (!P) return '';
  const Y = S.years[P.y], b = pMonth(P.m, P.y), TX = Y?.txMode, ed = canEdit(P.y) && TX, R = perRange(P.y, P.m);
  const now = new Date(), today = P.cur ? (S.years[now.getFullYear()]?.tx?.[now.getMonth() + 1] || []).filter(t => !t.skip && t.d === now.getDate() && EXP_KINDS.includes(t.kind)).reduce((a, t) => a + t.amt, 0) : 0;
  const bs = TX ? budState(P.y, P.m) : null, rem = bs ? bs.total - bs.spent : 0, r = bs?.total ? bs.spent / bs.total : 0;
  if (TX && bs && !bs.total) setTimeout(() => budCarry(P.y, P.m), 0);
  const three = `<div class="hl3 num"><div><span>수입</span><b class="i">${nwrap((b.income ? '+' : '') + money(b.income))}</b></div><div><span>지출</span><b class="e">${nwrap(money(b.expense))}</b></div><div><span>저축</span><b class="s">${nwrap(money(b.save))}</b></div></div>`;
  // 12/16: 카드 전체를 덮는 투명 버튼(.cst) + 안쪽 버튼(예산 정하기)은 그 위에 — 버튼 안에 버튼을 넣지 않아요. 화면·누르는 곳은 예전과 같아요
  return `<section class="card hledger cstw"><button type="button" class="cst" data-act="homeLedger" aria-label="${P.m}월 가계부 보기"></button>
    <div class="hl-top"><span class="label">${P.cur ? '' : `${P.y}년 `}${P.m}월 가계부${R.cal ? '' : ` · ${perShort(R)}`}</span>${P.cur && TX ? `<span class="hl-tday num">오늘 ${money(today)} ›</span>` : '<span class="go">›</span>'}</div>
    ${bs?.total ? `<div class="big num">${rem >= 0 ? `${won(rem)} <em>남았어요</em>` : `${won(-rem)} <em class="up">넘었어요</em>`}</div>
      <div class="btrack sm"><i class="${bClass(r)}" style="width:${Math.min(r, 1) * 100}%"></i>${bs.cur ? `<b class="bpace" style="left:${Math.min(bs.okLine / bs.total, 1) * 100}%"></b>` : ''}</div>
      <div class="hl-row"><span>예산 ${won(bs.total)} 중 ${Math.round(r * 100)}%</span><span>${bs.cur ? `오늘까지 적정 <b>${won(bs.okLine)}</b>` : ''}</span></div>`
    : `<div class="big num">${money(b.expense)} <em>썼어요</em></div>${ed ? '<div class="hl-row"><span></span><button class="hl-link" data-act="homeBud">예산 정하기 ›</button></div>' : ''}`}
    ${three}
  </section>`;
}
/* 12/15: 지난달 돌아보기 — 이번 달(한 달 기준을 쓰면 이번 기간) 처음 7일 동안 홈 맨 위에 지난달 요약.
   × 를 누르면 그달은 다시 안 보여요(LS 'lookHide'). 지난달 거래가 5건 안 되거나 기록이 없으면 안 보여요. 누르면 그달 레포트로 */
function homeLook(P){
  if (!P?.cur || S.isDemo) return '';
  const R = perRange(P.y, P.m), day = Math.round((today0() - R.s) / 864e5); if (day < 0 || day >= 7) return '';
  const [m, y] = wrapYM(P.m - 1, P.y), Y = S.years?.[y]; if (!Y) return '';
  const k = `${y}-${m}`; if (LS.get('lookHide', '') === k) return '';
  const b = pMonth(m, y); if (!b.has) return '';
  if (Y.txMode && perTx(y, m).length < 5) return '';
  const ex = new Map(); for (const i of b.items || []) if (EXP_KINDS.includes(i.kind) && i.amt > 0){ const n = pClean(i.name); ex.set(n, (ex.get(n) || 0) + i.amt); }
  const top = [...ex].sort((a, z) => z[1] - a[1]).slice(0, 3), mx = top[0]?.[1] || 1;
  let dn = null; if (S.use.asset){ const a1 = aMonth(m, y), [pm, py] = wrapYM(m - 1, y), a0 = S.years?.[py] ? aMonth(pm, py) : null; if (a1.has && !a1.proj && a0?.has) dn = a1.net - a0.net; }
  const line = [b.income ? `저축률 <b class="num">${Math.round(b.save / b.income * 100)}%</b>` : '', dn != null ? `순자산 <b class="num">${signed(dn)}</b>` : ''].filter(Boolean).join(' · ');
  return `<section class="card hlook cstw"><button type="button" class="cst" data-act="homeLook" data-k="${k}" aria-label="${m}월 레포트 보기"></button>
    <div class="hl-top"><span class="label">${y !== P.y ? y + '년 ' : ''}${m}월 돌아보기</span><button type="button" class="lkx" data-act="lookX" data-k="${k}" aria-label="닫기">×</button></div>
    <div class="big num">${b.save > 0 ? `${money(b.save)} <em>모았어요</em>` : `${money(b.expense)} <em>썼어요</em>`}</div>
    ${line ? `<div class="lk-sub">${line}</div>` : ''}
    <div class="hl3 num"><div><span>수입</span><b class="i">${nwrap((b.income ? '+' : '') + money(b.income))}</b></div><div><span>지출</span><b class="e">${nwrap(money(b.expense))}</b></div><div><span>저축</span><b class="s">${nwrap(money(b.save))}</b></div></div>
    ${top.length ? `<div class="lk-top"><div class="lk-h">가장 많이 쓴 곳</div>${top.map(([n, v]) => `<div class="lk-r"><span>${esc(n)}</span><i><b style="width:${Math.max(4, Math.round(v / mx * 100))}%"></b></i><em class="num">${money(v)}</em></div>`).join('')}</div>` : ''}
    <div class="lk-go"><span>${m}월 레포트 보기</span><span>›</span></div>
  </section>`;
}
// 홈: 목표 진척 한 줄
function homeGoal(pts){
  if (pts.length < 2) return '';
  const g = S.goal, cur = pts.at(-1), T = g.target, done = Math.min(1, Math.max(0, cur.net / T));
  const inp = analysisInputs(pts), proj = project(cur.net, inp.rate, inp.save, T), hit = proj.months != null ? ymIdx(cur.y, cur.m) + proj.months : null;
  const gotT = pts.find(x => x.net >= T);   // 이미 목표를 넘은 달이 있으면 '달성 예상' 대신 그 달을 보여 줘요 (목표 탭 중간 목표 목록과 같은 기준)
  return `<section class="card hgoal" data-act="homeGoal" role="button" tabindex="0"><div class="hl-top"><span class="label">목표 ${T / 1e8}억까지</span><span class="go">›</span></div>
    <div class="hg-row"><b class="num">${pctPlain(done, 0)}</b><span>${gotT ? `${gotT.y}년 ${gotT.m}월 달성` : hit != null ? `지금 속도면 ${ymText(hit)} 달성` : '지금 속도로는 60년 이상'}</span></div>
    <div class="prog"><i style="width:${done * 100}%"></i></div></section>`;
}
function viewHome(){
  const pts = assetPoints(), P = homeLedgerPos(), led = S.use.ledger ? homeLook(P) + homeLedger() : '';   // 12/15: 맨 위 지난달 돌아보기(처음 7일)
  const fab = S.use.ledger && P && S.years[P.y]?.txMode && P.cur && canEdit(P.y) ? '<button class="fab" data-act="homeAddTx" aria-label="거래 추가">+</button>' : '';
  if (!S.use.asset){ $('#view').innerHTML = led + fab + (fab ? '<div style="height:64px"></div>' : ''); return; }
  if (!pts.length){ $('#view').innerHTML = led + `<section class="card hero"><div class="label">순자산</div><button class="btn" data-act="homeAsset" style="margin-top:12px">${new Date().getMonth() + 1}월 말 잔액 입력하기</button></section>` + fab; return; }
  const cur = pts.at(-1), G = HOME_GROUPS;
  const inv = grpSum(G.invest, cur), est = grpSum(G.estate, cur), cash = grpSum(G.cash, cur);
  const list = S.years[cur.y].assets;
  const loose = list.filter(a => a.big !== '부채' && !Object.values(G).some(g => g.match(a)));
  const looseSum = loose.reduce((s, a) => s + cur.val(a), 0);
  const rTotal = cagr(pts, x => x.total), rNet = cagr(pts, x => x.net), rInv = cagr(pts, x => grpSum(G.invest, x));
  const span = rNet || rTotal, tot = Math.max(cur.total, 1);
  const prevX = pts.length > 1 ? pts.at(-2) : null;
  // 총자산 구성: 큰 금액부터, 0원은 빼요
  const mix = [['부동산', est, 'var(--fixed)'], ['금융투자', inv, 'var(--accent)'], ['현금', cash, 'var(--saving)'], ['기타', looseSum, 'var(--faint)']]
    .filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const rate = (n, r) => `<div><span>${n}</span><b class="num ${r ? dir(r.rate) : ''}">${r ? pctD(r.rate, 1) : '-'}</b></div>`;
  $('#view').innerHTML = (typeof payHome === 'function' ? payHome() : '') + (typeof homeLive === 'function' ? homeLive() : '') + led + `
  <section class="card hero hnet" data-act="homeAsset" role="button" tabindex="0">
    <div class="hl-top"><span class="label">${cur.m}월 말 순자산</span><span class="go">›</span></div>
    <div class="big num">${money(cur.net)}</div>
    <div class="sub">${prevX ? `${prevX.y !== cur.y ? prevX.y + '년 ' : ''}${prevX.m}월보다 <span class="num ${dir(cur.net - prevX.net)}">${signed(cur.net - prevX.net)}</span>` : '첫 기록이에요'}</div>
    <div class="heq num">총자산 <b>${money(cur.total)}</b>${cur.debt ? ` − 부채 <b>${money(cur.debt)}</b>` : ''}</div>
    <div class="flow">${mix.map(x => `<i style="width:${x[1] / tot * 100}%;background:${x[2]}"></i>`).join('')}</div>
    <div class="hmix">${mix.map(x => `<div><i class="dot" style="background:${x[2]}"></i><span>${x[0]}</span><b class="num">${money(x[1])}</b><em class="num">${pctPlain(x[1] / tot, 0)}</em></div>`).join('')}</div>
  </section>${homeGoal(pts)}
  ${span ? `<section class="card hrate"><div class="hl-top"><span class="label">월평균 증가</span><span class="num">${span.n}개월 기준</span></div>
    <div class="hr3">${rate('순자산', rNet)}${rate('총자산', rTotal)}${rate('금융투자', rInv)}</div>
    </section>` : ''}
  ${fab}${fab ? '<div style="height:64px"></div>' : ''}`;
}
