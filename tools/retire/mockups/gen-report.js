const fs = require('fs');
const {fmt, sh, esc, TERMS, T, CSS} = require('./common.js');
const D = require('./data.js').base();
const IM = require('./data.js').improveMock()[0];
const NAME = {nps: '국민연금', basic: '기초연금', rent: '월세', work: '은퇴 후 번 돈', pen: '연금저축·IRP', stock: '주식', cash: 'ISA·현금'};
const X = D.extra, bas = s => s.src.basic || 0, outM = s => s.src.nps + bas(s) + s.src.rent + s.src.work;   // 자산 밖에서 들어오는 돈(기초연금은 국민연금과 따로)   // 자산 밖에서 들어오는 돈
const GN = ['주식', '연금저축·IRP', 'ISA·현금'], GC = ['var(--c-stock)', 'var(--c-pen)', 'var(--c-cash)'];
const has = (s, k) => s.src[k] >= 1e4;
const stockM = s => s.src.sell + s.src.div;

// 시기 카드 글
function tagOf(s, pv){
  if (!pv) return s.a0 < 65 ? '국민연금 받기 전' : '';
  if (!(s.b0.reduce((a, b) => a + b, 0) >= 1e4)) return '모아 둔 돈 없음';   // 이미 다 쓴 뒤의 시기(이때 '주식 다 팖' 같은 말은 맞지 않아요)
  if (s.short >= 1e4 && !(pv.short >= 1e4)) return '모아 둔 돈 다 씀';
  if (has(s, 'nps') && !has(pv, 'nps')) return '국민연금 시작';
  if (bas(s) >= 1e4 && !(bas(pv) >= 1e4)) return '기초연금 시작';
  if (!has(s, 'work') && has(pv, 'work')) return '배우자 일 끝남';
  if (has(s, 'pen') && !has(pv, 'pen')) return '연금계좌 시작';
  if (!has(s, 'pen') && has(pv, 'pen')) return '연금계좌 다 씀';
  if (!has(s, 'cash') && has(pv, 'cash')) return '현금·ISA 다 씀';
  if (!(stockM(s) >= 1e4) && stockM(pv) >= 1e4) return '주식 다 팖';
  const yl = [0, 1, 2].map(k => { const t = [stockM(s), s.src.pen, s.src.cash][k] * 12; return s.b0[k] > 0 && t > 0 ? s.b0[k] / t : 99; });
  const k = yl.indexOf(Math.min(...yl));
  return yl[k] <= s.n + 1 ? GN[k] + ' 거의 다 씀' : '꺼내는 비중 바뀜';
}
function sayOf(s){
  const parts = [['nps', s.src.nps], ['basic', bas(s)], ['work', s.src.work], ['rent', s.src.rent], ['cash', s.src.cash], ['stock', stockM(s)], ['pen', s.src.pen]].filter(x => x[1] >= 1e4).sort((a, b) => b[1] - a[1]);
  if (!parts.length) return '꺼내 쓸 돈이 없어 생활비를 채우지 못해요.';
  return `한 달 생활비를 ${parts.map(([k, v]) => `${NAME[k]} ${fmt(v)}`).join(', ')}으로 채워요.`;
}
function whyOf(s, pv){
  let w;
  const tag = tagOf(s, pv);
  // 이 시기에 실제로 꺼내는 곳에 맞춰 말해요(현금을 안 쓰는 시기에 '현금부터 써요'라고 하지 않게)
  const rest = has(s, 'cash') ? `거의 불어나지 않는 현금·${T('ISA')}부터 쓰고, 모자라면 주식을 팔아요.` : stockM(s) >= 1e4 ? '모자라는 만큼 주식 배당과 판 돈으로 채워요.' : '';
  if (!pv) w = has(s, 'pen') && s.a0 < 55
    ? `55세 전이지만 다른 돈만으로는 모자라 ${T('IRP', '연금저축·IRP')}도 꺼내요. 55세 전에는 연금으로 받을 수 없어 꺼낸 돈에 16.5%가 붙어요. ${rest ? '나머지는 ' + rest : ''}`.trim()
    : has(s, 'pen')
    ? `${T('IRP', '연금저축·IRP')}는 55세부터 1년에 1,500만원 안에서 꺼내면 세금이 3.3~5.5%로 낮아요. 그래서 처음부터 함께 써요. ${rest ? '나머지는 ' + rest : ''}`.trim()
    : s.a0 < 55 ? `55세 전에는 ${T('IRP', '연금저축·IRP')}를 연금으로 받을 수 없어요. ${rest ? '그래서 ' + rest : ''}`.trim()
    : rest || '꺼내는 곳이 한 곳뿐이에요.';
  if (!pv) { if (has(s, 'work') || has(s, 'rent')) w = `${has(s, 'work') ? `배우자가 일하는 동안 버는 한 달 ${fmt(s.src.work)}과 ` : ''}${has(s, 'rent') ? `세 준 집 월세 ${fmt(s.src.rent)}이 ` : ''}먼저 생활비를 채워요. 모자라는 만큼만 계좌에서 꺼내요. ` + w; }
  else if (tag === '배우자 일 끝남') w = `배우자가 일을 그만둬서 한 달 ${fmt(pv.src.work)}이 빠져요. 그만큼 계좌에서 더 꺼내요. 대신 일하는 동안 내던 소득세와 4대보험이 없어져요.`;
  else if (tag === '모아 둔 돈 없음') w = '모아 둔 돈을 이미 다 써서, 들어오는 돈만으로는 생활비가 모자라요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '기초연금 시작') w = `65세부터 소득과 재산이 기준보다 적으면 기초연금을 받아요. 한 달 약 ${fmt(bas(s))}이에요(추정). 들어오는 만큼 다른 돈을 덜 꺼내요.`;
  else if (tag === '모아 둔 돈 다 씀') w = '꺼내 쓸 돈을 다 써서 생활비가 모자라요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '국민연금 시작') w = `국민연금은 태어난 해에 따라 받는 나이가 정해져 있어요. 1985년생은 65세부터예요. 국민연금이 들어오는 만큼 다른 돈을 덜 꺼내요. 대신 국민연금의 절반이 ${T('건보료')} 계산에 들어가요.`;
  else if (!(s.b0.reduce((a, b) => a + b, 0) >= 1e4)) w = '모아 둔 돈을 다 써서 꺼낼 돈이 없어요. 계획 개선하기에서 이 나이를 늦추는 방법을 볼 수 있어요.';
  else if (tag === '연금계좌 시작' && s.a0 < 55) w = `다른 돈이 모자라 ${T('IRP', '연금저축·IRP')}를 55세 전에 꺼내기 시작해요. 55세 전에는 연금으로 받을 수 없어 꺼낸 돈에 16.5%가 붙어요. 55세부터는 1년에 1,500만원 안에서 3.3~5.5%로 낮아져요.`;
  else if (tag === '연금계좌 시작') w = `55세가 지나 ${T('IRP', '연금저축·IRP')}를 연금으로 꺼내기 시작해요. 1년에 1,500만원 안에서 꺼내면 세금이 3.3~5.5%로 낮아서, 그만큼 다른 계좌에서 덜 꺼내요.`;
  else if (tag === '연금계좌 다 씀') w = '연금저축·IRP를 다 꺼내 썼어요. 남은 다른 돈으로 생활비를 채워요.';
  else if (tag === '현금·ISA 다 씀') w = `현금과 ISA를 다 썼어요. 이제 주식을 팔아 채워요. 주식은 판 돈 전체가 아니라 이익에만 ${T('양도세')}가 붙어요. 오래 갖고 있던 주식일수록 이익이 커서 세금도 늘어요.`;
  else if (tag === '주식 다 팖') w = `주식을 다 팔았어요. 이제 국민연금과 연금저축·IRP로만 지내요. 연금저축·IRP에서 1년에 1,500만원보다 많이 꺼내게 되어, 꺼낸 돈 전체에 세금이 더 붙어요. 연금저축·IRP 세금이 한 달 ${fmt(pv.tax.pensionAcct)}에서 ${fmt(s.tax.pensionAcct)}로 늘어요.`;
  else if (tag.endsWith('거의 다 씀')) {
    const k = GN.indexOf(tag.replace(' 거의 다 씀', ''));
    const up = [['pen', s.src.pen - pv.src.pen], ['stock', stockM(s) - stockM(pv)], ['cash', s.src.cash - pv.src.cash]].sort((a, b) => b[1] - a[1])[0];
    const before = {pen: pv.src.pen, stock: stockM(pv), cash: pv.src.cash}[up[0]], after = {pen: s.src.pen, stock: stockM(s), cash: s.src.cash}[up[0]];
    w = `남은 ${GN[k]}이 ${fmt(s.b0[k])}뿐이라 이 시기에 다 쓰게 돼요. 그만큼 ${NAME[up[0]]}에서 더 꺼내요(한 달 ${fmt(before)} → ${fmt(after)}).`;
  } else {
    // 그 밖: 가장 많이 늘어난 곳을 숫자로 말해요
    const M = x => ({pen: x.src.pen, stock: stockM(x), cash: x.src.cash, nps: x.src.nps, basic: bas(x)}), a0 = M(pv), a1 = M(s);
    const up = Object.keys(a1).map(k => [k, a1[k] - a0[k]]).sort((a, b) => b[1] - a[1])[0];
    w = up && up[1] >= 1e4 ? `${a0[up[0]] < 1e4 ? `이제 ${NAME[up[0]]}에서도 꺼내요(한 달 ${fmt(a1[up[0]])}).` : `${NAME[up[0]]}에서 꺼내는 돈이 늘어요(한 달 ${fmt(a0[up[0]])} → ${fmt(a1[up[0]])}).`} 계좌마다 세금이 적게 붙는 순서로 나눠 꺼내요.` : '꺼내는 곳의 비중이 조금 바뀌어요.';
  }
  if (s.b1[1] > s.b0[1] * 1.03 && s.b0[1] > 0) w += ` 연금저축·IRP는 1년에 1,500만원 한도 안에서만 꺼내서, 꺼내는 돈보다 불어나는 돈이 커 오히려 늘어요.`;
  return w;
}
const ageTxt = s => s.a1 >= 100 ? `${s.a0}세부터` : `${s.a0}~${s.a1}세`;

// 흐름 그림 데이터(1년 기준)
const F = D.st.map(s => {
  const take = [stockM(s) * 12, s.src.pen * 12, s.src.cash * 12];
  const chg = s.b0.map((b, k) => (s.b1[k] - b) / s.n);
  const grow = chg.map((c, k) => s.b0[k] > 0 ? Math.max(0, c + take[k]) : 0);
  const tax = (Object.values(s.tax).reduce((a, b) => a + b, 0) - s.unpaid) * 12;
  const outName = [['국민연금', s.src.nps], ['기초연금', bas(s)], ['월세', s.src.rent], ['번 돈', s.src.work]].filter(x => x[1] >= 1e4).map(x => x[0]).join('·');
  return {take, grow, chg, b0: s.b0, nps: outM(s) * 12, outName, tax, net: s.net * 12, a0: s.a0, a1: s.a1};
});

// 시기별 자산 현황: 시작과 끝을 같은 눈금의 막대로
const BMAX = Math.max(...D.st.map(s => s.b0.reduce((a, b) => a + b, 0)), ...D.st.map(s => s.b1.reduce((a, b) => a + b, 0)));
const MIX = D.stockMix, STK_C = ['var(--c-stock)', 'color-mix(in srgb, var(--c-stock) 45%, var(--card))'];
const endLbl = s => s.a1 >= 100 ? '100세 끝' : (s.a1 + 1) + '세';
function stackBar(b){
  const tot = b.reduce((x, y) => x + y, 0);
  const seg = [[b[0], GC[0]], [b[1], GC[1]], [b[2], GC[2]]];
  return `<div class="sb"><div class="sbt">${seg.filter(x => x[0] > 0).map(([v, c]) => `<i style="width:${v / BMAX * 100}%;background:${c}"></i>`).join('')}</div><b class="num">${tot > 0 ? sh(tot) : '0'}</b></div>`;
}
function assetBox(s){
  const rows = [0, 1, 2].filter(k => s.b0[k] > 0 || s.b1[k] > 0);
  const rw = (name, c, a, b, sub) => { const d = b - a; return `<div class="ar${sub ? ' sub' : ''}"><span><i class="dot" style="background:${c}"></i>${name}</span><span class="num">${a > 0 ? sh(a) : '0'} → ${b > 0 ? sh(b) : '0'}</span><b class="num ${d < 0 ? 'neg' : 'pos'}">${Math.abs(d) < 1e4 ? '그대로' : (d > 0 ? '+' : '−') + sh(d)}</b></div>`; };
  return `<div class="sbs"><div class="sbr"><span>${s.a0}세</span>${stackBar(s.b0)}</div><div class="sbr"><span>${endLbl(s)}</span>${stackBar(s.b1)}</div></div>
      <div class="lgd2">${[0, 1, 2].filter(k => s.b0[k] > 0 || s.b1[k] > 0).map(k => `<span><i class="dot" style="background:${GC[k]}"></i>${['주식', '연금계좌', 'ISA·현금'][k]}</span>`).join('')}</div>
      <p>${s.n}년 동안 ${fmt(s.b0.reduce((a, b) => a + b, 0))}에서 ${s.b1.reduce((a, b) => a + b, 0) > 0 ? fmt(s.b1.reduce((a, b) => a + b, 0)) : '0원'}이 돼요.</p>`;
}
// 주식 계획: 배당주·성장주 비율, 배당으로 받는 돈과 파는 돈
function stockBox(s){
  return '';
  const div = s.src.div, sell = s.src.sell, tot = div + sell, dp = Math.round(div / tot * 100);
  return `<div class="box">
      <h4>주식에서 꺼내는 계획 <span class="u">한 달</span></h4>
      <div class="mixbar">${MIX.map((m, j) => `<i style="width:${m.share * 100}%;background:${STK_C[j]}"></i>`).join('')}</div>
      <div class="mixl">${MIX.map((m, j) => `<span><i class="dot" style="background:${STK_C[j]}"></i><b>${m.name} ${Math.round(m.share * 100)}%</b><small>${m.ex} · ${T('배당', '배당')} 연 ${(m.y * 100).toFixed(1)}% · ${sh(s.b0[0] * m.share)}</small></span>`).join('')}</div>
      <div class="rw"><span>배당으로 받는 돈</span><b class="num">${fmt(div)}</b></div>
      <div class="rw"><span>주식을 팔아서 쓰는 돈</span><b class="num">${fmt(sell)}</b></div>
      <div class="rw tot"><span>주식에서 한 달</span><b class="num">${fmt(tot)}</b></div>
      <div class="split"><i style="width:${div / tot * 100}%;background:${STK_C[0]}"></i><i style="width:${sell / tot * 100}%;background:${STK_C[1]}"></i></div>
      <p>${sell < 1e4 ? '배당만으로 충분해서 주식을 거의 팔지 않아요.' : `배당이 주식에서 쓰는 돈의 ${dp}%를 채우고, 나머지 ${fmt(sell)}은 주식을 팔아요. 팔 때는 배당주와 성장주를 갖고 있는 비율대로 팔아요.`}${div * 12 > 1e7 ? ` 배당이 1년에 1,000만원을 넘어서 건강보험료가 늘어요.` : ''}</p>
      <button type="button" class="mixgo">배당주 비중 바꿔 보기 ›</button>
    </div>`;
}

// 내 전략 한눈에: 최적 계산이 고른 방법을 계좌별로 한 번 훑기
function strategyHtml(){
  const O = D.strat.opt, infl = a => Math.pow(1 + D.infl, a - D.nowAge), capReal = a => 15e6 / infl(a);
  const penSt = D.st.find(s => s.src.pen >= 1e4), npsSt = D.st.find(s => s.src.nps >= 1e4);
  const overSt = D.st.find(s => s.src.pen >= 1e4 && s.tax.pensionAcct / s.src.pen > 0.06);
  const cashEnd = D.st.find((s, i) => i > 0 && s.src.cash < 1e4 && D.st[i - 1].src.cash >= 1e4);
  const divMax = D.div.reduce((m, x) => { const n = x.div * infl(x.a); return n > m.n ? {n, a: x.a} : m; }, {n: 0, a: 0});
  const divOver = D.div.filter(x => x.div * infl(x.a) > 1e7);
  const has = k => D.accts.some(a => a.includes(k));
  // ① 언제 무엇을 쓰나: 나이 축 위 줄 그래프
  const A0 = D.R, A1 = 100, pos = a => (a - A0) / (A1 + 1 - A0) * 100;
  const span = f => { const r = []; D.st.forEach(s => { if (f(s) >= 1e4) { const l = r.at(-1); if (l && l[1] === s.a0 - 1) l[1] = s.a1; else r.push([s.a0, s.a1]); } }); return r; };
  const lanes = [['현금·ISA', 'var(--c-cash)', span(s => s.src.cash)], ['해외주식', 'var(--c-stock)', span(s => s.src.div + s.src.sell)], ['연금저축·IRP', 'var(--c-pen)', span(s => s.src.pen)], ['국민연금', 'var(--c-nps)', span(s => s.src.nps)], ['기초연금', 'var(--c-basic)', span(bas)], ['월세', 'var(--c-rent)', span(s => s.src.rent)], ['배우자 일', 'var(--c-work)', span(s => s.src.work)]].filter(l => l[2].length);
  const ticks = [A0, 65, 80, 100].filter((v, i, x) => x.indexOf(v) === i).filter((v, i, x) => i === 0 || pos(v) - pos(x[i - 1]) >= 24);   // 너무 가까운 눈금(55세·62세 등)은 빼서 글자가 붙지 않게
  const lane = ([n, c, rs]) => `<div class="ln"><span>${n}</span><div class="lt">${rs.map(([x, y]) => `<i class="${(pos(y + 1) - pos(x)) * 1.55 < (y >= 100 ? 4 : 7) * 7.5 + 10 ? (pos(y + 1) > 62 ? 'nar l' : 'nar') : ''}" style="left:${pos(x)}%;width:${pos(y + 1) - pos(x)}%;background:${c}"><em>${x}${y >= 100 ? '세~' : '~' + y + '세'}</em></i>`).join('')}${n === '연금저축·IRP' && overSt ? `<b class="over" style="left:${pos(overSt.a0)}%;width:${100 - pos(overSt.a0)}%"></b>` : ''}</div></div>`;
  const when = `<div class="lanes">${lanes.map(lane).join('')}<div class="ln ax"><span></span><div class="lt">${ticks.map(t => `<s style="left:${pos(t)}%">${t}세</s>`).join('')}</div></div></div>
    ${overSt ? `<p class="lnote"><i></i>빗금: 1년 한도 1,500만원을 넘겨 꺼내는 때</p>` : ''}`;
  // ② 계좌별 규칙 카드
  const cards = [];
  if (penSt) cards.push(['var(--c-pen)', T('IRP', '연금저축·IRP'), penSt.a0 < 55 ? `${penSt.a0}세부터 꺼내요(55세 전)` : `${penSt.a0}세부터, 1년에 1,500만원까지`,
    penSt.a0 < 55 ? '55세 전에는 연금으로 받을 수 없어 꺼낸 돈에 16.5%가 붙어요. 55세부터는 1년에 1,500만원 안에서 꺼내면 3.3~5.5%예요.' : '이 안에서 연금으로 꺼내면 세금이 3.3~5.5%예요. 55세 전에 꺼내거나 한도를 넘기면 16.5%까지 올라가요.',
    overSt ? `${overSt.a0}세부터는 다른 돈을 다 써서 한도를 넘겨 꺼내요` : '',
    `1,500만원은 물가가 올라도 그대로예요. 지금 돈으로 치면 ${Math.max(55, penSt.a0)}세에 약 ${fmt(capReal(Math.max(55, penSt.a0)))}, 80세에 약 ${fmt(capReal(80))}이에요.`]);
  if (has('해외주식')) cards.push(['var(--c-stock)', '해외주식', O.harvest ? '해마다 이익 250만원만큼 팔았다가 다시 사기' : '모자라는 만큼 팔기',
    `이익 250만원까지는 ${T('양도세')}가 없어요.${O.harvest ? ' 해마다 세금 없이 이익을 정리해 두면, 나중에 팔 때 세금이 줄어요.' : ' 넘는 이익의 22%를 내요.'}`, '', '']);
  if (has('해외주식')) cards.push(['var(--c-stock)', T('배당', '배당'), divOver.length ? `${divOver[0].a}~${divOver.at(-1).a}세에 1년 1,000만원 넘음` : divMax.n < 1e4 ? '배당이 거의 없음' : '1년에 1,000만원 아래로 받기',
    divOver.length ? `1,000만원을 넘는 해에는 배당 전부가 ${T('건보료')} 계산에 들어가요.` : divMax.n < 1e4 ? `배당이 1년에 1만원도 안 돼서 ${T('건보료')}·세금에 거의 영향이 없어요.` : `가장 많은 해(${divMax.a}세)에도 약 ${fmt(divMax.n)}이라 ${T('건보료')}에 들어가지 않아요.`, '', '']);
  { const cs = span(s => s.src.cash), first = cs[0], ageT = r => r[1] >= 100 ? `${r[0]}세부터` : `${r[0]}~${r[1]}세에`;
    // 현금을 은퇴하자마자 쓰면 '먼저 쓰기', 다른 돈을 먼저 쓰고 나중에 쓰면 그 나이를 그대로 말해요
    if (has('현금')) cards.push(['var(--c-cash)', '현금', !first ? '꺼내 쓰지 않고 두기' : first[0] <= D.R ? `${ageT(first)} 먼저 쓰기` : `${ageT(first)} 쓰기`,
      !first ? '이 계획에서는 다른 돈으로 생활비를 채워서 현금은 그대로 남아요.' : first[0] <= D.R ? '거의 불어나지 않는 돈이라 먼저 써요. 그동안 주식과 연금계좌는 더 불어나요.' : `거의 불어나지 않는 돈이지만, 세금이 적게 붙는 다른 돈을 먼저 쓰고 ${first[0]}세부터 꺼내 써요.`, '', '']); }
  if (npsSt) cards.push(['var(--c-nps)', '국민연금', D.npsSp && D.npsMe ? `나 ${D.npsMe}세, 배우자 ${D.npsSp.age}세부터 받기` : X.retired && npsSt.a0 <= D.nowAge ? '지금 받는 중' : `${npsSt.a0}세부터 받기`, D.npsSp && D.npsMe ? `각자 나이 기준이에요. 배우자가 ${D.npsSp.age}세가 될 때 나는 ${D.npsSp.myAge}세예요. 들어오는 만큼 다른 돈을 덜 꺼내요.` : '들어오는 만큼 다른 돈을 덜 꺼내요.', '', '']);
  { const bs = span(bas); if (bs.length) cards.push(['var(--c-basic)', '기초연금', `${bs[0][0]}세부터 받기(추정)`, `65세부터 소득과 재산이 기준보다 적은 해에 받아요. 국민연금과 따로예요. 재산·소득이 바뀌면 달라져서 추정이에요.`, '', '']); }
  if (!X.direct) cards.push(['var(--c-put)', '은퇴 전', `1년에 ${fmt(D.annualSaving)} 저축`,
    X.saveSet && X.saveSet.length ? `저축은 직접 정한 비율대로 ${X.saveSet.map(x => `${esc(x.n)} ${x.s}%`).join(', ')}로 넣어요.` : `${O.fillPension ? '연금저축·IRP 900만원을 먼저 채우고, ' : ''}${O.openIsa ? 'ISA 2,000만원을 채우고, ' : ''}${O.fillPension || O.openIsa ? '나머지는' : '저축은'} 지금 계좌 비율대로 나눠 넣어요.`, '', D.debtPaid >= 1e4 ? `은퇴할 때 남은 빚 ${fmt(D.debtPaid)}은 모은 돈으로 한 번에 갚아요.` : X.hadDebt ? '빚은 가계부 상환액대로 갚아서 은퇴 전에 끝나요.' : '']);
  if (X.sev > 0 && !X.direct) cards.push(['var(--c-pen)', '퇴직금', `${fmt(X.sev)}을 IRP로 받아 연금으로`, `퇴직금을 한꺼번에 받으면 퇴직소득세를 다 내요. IRP로 옮겨 연금으로 받으면 그 세금의 70%만 내요(11~20년째 60%, 21년째부터 50%).`, '', `${X.sevNominal.years}년 일한 퇴직금 기준이에요.`]);
  if (X.rentM > 0) cards.push(['var(--c-rent)', '세 준 집', `월세 ${fmt(X.rentM)} 받기`, `집이 두 채라 월세에 세금이 붙어요. 1년 월세가 2,000만원 이하라 14%로 따로 내는 것과 다른 소득과 합쳐 내는 것 중 적은 쪽으로 계산했어요. 한 달 약 ${fmt(X.rentTax)}이에요.`, '', '경비를 몰라서 재산세만 경비로 봤어요. 실제 경비를 넣으면 세금이 줄 수 있어요.']);
  if (X.work) cards.push(['var(--c-work)', '배우자 일', `배우자 ${X.work.to - X.work.gap}세까지 한 달 ${fmt(X.work.m)}`, '사업 순수입이라 소득세와 지역 건강보험료가 붙어요. 일하는 동안은 계좌에서 그만큼 덜 꺼내요.', '', '']);
  cards.push(['var(--c-cash)', '집 세금·건강보험료', '해마다 재산세·종부세와 건보료', `집 두 채(사는 집은 부부 공동명의)라 1세대 1주택 공제를 받지 못해요. 재산세·종부세와 집값이 들어가는 ${T('건보료')}를 매년 내요.`, '', '']);
  // 은퇴 전을 맨 앞에, 그다음은 위 '언제 무엇을 꺼내 쓰나요'와 같은 순서
  const ORD = ['은퇴 전', '퇴직금', '배우자 일', '세 준 집', '현금', '해외주식', '배당', '연금저축·IRP', '국민연금', '기초연금', '집 세금'], ordOf = n => ORD.findIndex(k => n.includes(k));
  cards.sort((x, y) => ordOf(x[1]) - ordOf(y[1]));
  const card = ([c, name, rule, why, warn, more]) => `<div class="rc"><div class="rch"><i style="background:${c}"></i><span>${name}</span></div>
      <p class="rule">${rule}</p><p class="rwhy">${why}</p>${warn ? `<p class="warn">${warn}</p>` : ''}${more ? `<p class="more">${more}</p>` : ''}</div>`;
  return `<div class="sec"><h2>내 전략 한눈에</h2></div>
  <section class="card"><h3 class="sth">언제 무엇을 꺼내 쓰나요</h3>${when}</section>
  <section class="card"><h3 class="sth">계좌마다 이렇게 써요</h3><div class="rcs">${cards.map(card).join('')}</div></section>`;
}
const z0 = v => v >= 1e4 ? fmt(v) : '0원';   // 1만원이 안 되는 돈은 0원으로(결과 화면과 같게)
const stageHtml = D.st.map((s, i) => {
  const pv = D.st[i - 1], f = F[i], tag = tagOf(s, pv);
  const G = f.grow.reduce((a, b) => a + b, 0), Tk = f.take.reduce((a, b) => a + b, 0), C = f.chg.reduce((a, b) => a + b, 0);
  const t0 = s.b0.reduce((a, b) => a + b, 0), t1 = s.b1.reduce((a, b) => a + b, 0);
  const grossM = outM(s) + s.src.pen + s.src.div + s.src.sell + s.src.cash, taxM = Object.values(s.tax).reduce((a, b) => a + b, 0) - s.unpaid;
  const srcRows = [['nps', s.src.nps, 'var(--c-nps)'], ['basic', bas(s), 'var(--c-basic)'], ['work', s.src.work, 'var(--c-work)'], ['rent', s.src.rent, 'var(--c-rent)'], ['cash', s.src.cash, 'var(--c-cash)'], ['div', s.src.div, 'var(--c-stock)'], ['sell', s.src.sell, 'var(--c-stock)'], ['pen', s.src.pen, 'var(--c-pen)']].filter(x => x[1] >= 5e3);
  const SN = {nps: '국민연금', basic: '기초연금', work: '은퇴 후 번 돈', rent: '월세', cash: 'ISA·현금', div: '주식 배당', sell: '주식 판 돈', pen: '연금저축·IRP'};
  const TN = {pensionAcct: '연금저축·IRP 세금', income: '국민연금·금융소득 세금', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '일하는 동안 4대보험', health: '건강보험료', house: '집 보유세'};
  const max = Math.max(G, Tk, 1);
  return `
  <section class="card stage" id="s-${s.a0}">
    <div class="st-h"><h3>${ageTxt(s)}</h3>${tag ? `<span class="chip">${esc(tag)}</span>` : ''}</div>
    <p class="say">${sayOf(s)}</p>
    <div class="why"><b>${pv ? '왜 바뀌나요' : '왜 이렇게 쓰나요'}</b><p>${whyOf(s, pv)}</p></div>
    ${t0 < 1e4 ? '' : `<div class="unit"><span>1년 기준</span></div>
    <div class="mk-flow" data-i="${i}"></div>
    <div class="box">
      <h4>1년에 자산은 <span class="u">1년</span></h4>
      <div class="rw"><span>불어나는 돈</span><b class="num">+${fmt(G)}</b></div>
      <div class="rw"><span>꺼내 쓰는 돈</span><b class="num">−${fmt(Tk)}</b></div>
      ${C - (G - Tk) >= 1e4 ? `<div class="rw"><span>쓰고 남아 다시 넣는 돈</span><b class="num">+${fmt(C - (G - Tk))}</b></div>` : ''}
      <div class="rw tot"><span>자산 변화</span><b class="num ${C < 0 ? 'neg' : ''}">${C >= 0 ? '+' : '−'}${fmt(Math.abs(C))}</b></div>
      <p>${C >= 0 && G < Tk ? `꺼내 쓰는 돈이 불어나는 돈보다 많지만, 쓰고 남은 ${f.outName}을 다시 넣어서 자산이 늘어요.` : C >= 0 ? `불어나는 돈 안에서 꺼내 쓰니까 자산이 줄지 않아요.` : G < 1e5 ? `이 시기 돈은 거의 불어나지 않아서 꺼내는 만큼 줄어요.` : `불어나는 돈보다 ${fmt(-C)} 더 꺼내 써서, 그만큼 모아 둔 돈이 줄어요.`}</p>
      ${assetBox(s)}
    </div>`}
    <div class="box">
      <h4>한 달 생활비 <span class="u">한 달</span></h4>
      ${srcRows.map(([k, v, c]) => `<div class="rw"><span><i class="dot" style="background:${k === 'sell' ? 'color-mix(in srgb, var(--c-stock) 45%, var(--card))' : c}"></i>${SN[k]}에서</span><b class="num">${fmt(v)}</b></div>`).join('')}
      <div class="rw tot"><span>꺼내는 돈</span><b class="num">${z0(grossM)}</b></div>
      <div class="rw"><span>세금·${T('건보료')}</span><b class="num neg">${taxM >= 1e4 ? '−' + fmt(taxM) : '0원'}</b></div>
      ${s.debt >= 1e4 ? `<div class="rw"><span>남은 빚 갚기</span><b class="num neg">−${fmt(s.debt)}</b></div>` : ''}
      <div class="net"><span>손에 남는 돈</span><b class="num">${z0(s.net)}</b></div>
      ${s.short >= 1e4 ? `<div class="rw"><span>모자라는 돈</span><b class="num neg">${fmt(s.short)}</b></div>` : ''}
    </div>
    ${stockBox(s)}
  </section>`;
}).join('');

// 그래프 아래 나이 눈금: 이웃한 눈금끼리 겹치지 않게 gap칸 이상 띄워요(폭이 좁거나 글자를 크게 해도 '65세70세'처럼 붙지 않게)
function axisLabels(ages, want, gap){ let last = -99; return ages.map((g, i) => { if (!want(g, i) || i - last < gap) return ''; last = i; return g + '세'; }); }
// 모으기 그래프(5년마다 눈금, 처음·끝 금액)
const gmax = Math.max(...D.grow.map(g => g.bal));
const growHtml = `<div class="gch"><div class="gtop"><span class="num">${sh(D.grow[0].bal)}</span><span class="num" id="gEnd" data-v="${D.grow.at(-1).bal}" data-v0="${D.grow[0].bal}">${sh(D.grow.at(-1).bal)}</span></div>
  <div class="gbars">${D.grow.map(g => { const put = Math.min(g.put, g.bal); const g0 = D.grow[0]; return `<div title="${g.age}세"><i class="gr" data-h="${(g.bal - put) / gmax * 150}" data-h0="${(g0.bal - Math.min(g0.put, g0.bal)) / gmax * 150}" style="height:${(g.bal - put) / gmax * 150}px"></i><i class="pt" data-h="${put / gmax * 150}" data-h0="${Math.min(g0.put, g0.bal) / gmax * 150}" style="height:${put / gmax * 150}px"></i></div>`; }).join('')}</div>
  <div class="gax">${axisLabels(D.grow.map(g => g.age), (g, i) => i === 0 || g % 5 === 0, 3).map(t => `<span>${t}</span>`).join('')}</div>
  <div class="lgd"><span><i style="background:var(--c-put)"></i>넣은 돈</span><span><i style="background:var(--c-grow)"></i>불어난 몫</span></div></div>`;
const grew = D.preDebt - D.start - D.savedReal - D.refundReal;
// 은퇴 후 자산 흐름(해마다, 주식·연금계좌·ISA·현금 쌓기) — 왼쪽부터 한 해씩 채워지는 애니메이션
const AF = X.after.filter(a => a.age === D.R || a.age % 5 === 0 || a.age === X.after.at(-1).age).filter((a, i, x) => x.findIndex(y => y.age === a.age) === i);
const amax = Math.max(...AF.map(a => a.g.reduce((x, y) => x + y, 0))), atot = a => a.g.reduce((x, y) => x + y, 0);
// 막대는 바닥에서부터 한 해씩 올라와요(예전처럼 모두 은퇴할 때 모습으로 서 있다가 줄어들면, 일찍 바닥나는 계획에서 잠깐 꽉 찬 막대가 보여 헷갈렸어요)
const afterHtml = `<div class="ach"><div class="gtop"><span class="num">${D.R}세 ${sh(atot(AF[0]))}</span><span class="num" id="aEnd" data-v="${atot(AF.at(-1))}" data-v0="${atot(AF[0])}">100세 끝 ${sh(atot(AF.at(-1)))}</span></div>
  <div class="abars" id="abars">${AF.map(a => `<div title="${a.age}세">${[2, 1, 0].map(k => `<i data-h="${a.g[k] / amax * 150}" data-h0="0" style="height:${a.g[k] / amax * 150}px;background:${GC[k]}"></i>`).join('')}</div>`).join('')}</div>
  <div class="gax">${axisLabels(AF.map(a => a.age), (g, i) => i === 0 || (g % 10 === 0 && g <= 100), 2).map(t => `<span>${t}</span>`).join('')}</div>
  <div class="lgd">${[0, 1, 2].map(k => `<span><i style="background:${GC[k]}"></i>${GN[k]}</span>`).join('')}</div></div>`;
const afterSay = (() => { const a = atot(AF[0]), b = atot(AF.at(-1)); const peak = AF.reduce((m, x) => atot(x) > atot(m) ? x : m, AF[0]);
  if (D.lastAge <= 100) return `매달 ${fmt(D.spend)}씩 쓰면 ${D.lastAge + 1}세에 자산이 바닥나요`;
  return b >= a ? `매달 ${fmt(D.spend)}씩 쓰는데도 자산이 ${peak.age === AF.at(-1).age ? '계속' : `${peak.age}세까지`} 늘어나요` : `매달 ${fmt(D.spend)}씩 쓰면서 자산이 조금씩 줄어요`; })();

// 한눈에 보기
const tl = [...(X.direct ? [] : [[D.nowAge, '지금', `${fmt(D.start)}으로 시작해요.`, null]]), [D.R, '은퇴', `${!X.direct && D.debtPaid >= 1e4 ? '빚을 갚고 ' : ''}${fmt(D.atL)}으로 매달 ${fmt(D.spend)}씩 쓰기 시작해요.`, 's-' + D.R]];
// 돈이 바닥난 뒤의 계좌 이야기('주식 다 팖' 등)는 빼고, 바닥나는 나이는 따로 한 줄로. 나이순으로 정렬해요
const DRY = D.lastAge <= 100 ? D.lastAge + 1 : 999, KEEP = ['국민연금 시작', '기초연금 시작'];
D.st.slice(1).forEach((s, i) => { const tg = tagOf(s, D.st[i]);
  if (tg === '모아 둔 돈 다 씀' || tg === '모아 둔 돈 없음' || (s.a0 >= DRY && !KEEP.includes(tg) && !/일 (그만둠|끝남)$/.test(tg))) return;
  tl.push([s.a0, tg, sayOf(s), 's-' + s.a0]); });
if (D.lastAge > 100) tl.push([100, '100세', `${fmt(D.left100.reduce((a, b) => a + b, 0))}이 남아요.`, 's-left']);
else tl.push([DRY, '생활비가 모자라요', '모아 둔 돈을 다 써서 생활비가 모자라기 시작해요.', 's-left']);
tl.sort((a, b) => a[0] - b[0]);
const left = D.left100.reduce((a, b) => a + b, 0);

const page = `<title>은퇴 계산 레포트</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${CSS}
.mode{display:flex;gap:2px;margin-top:10px;padding:3px;border-radius:10px;background:var(--line)}
.mode button{flex:1;height:36px;border:0;border-radius:8px;background:transparent;color:var(--sub);font-size:14px;font-weight:700}
.mode button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.tl{display:flex;flex-direction:column}
.jump{position:relative;display:grid;grid-template-columns:16px minmax(50px,auto) 1fr 16px;gap:10px;align-items:start;width:100%;padding:14px 0;border:0;border-top:1px solid var(--line);background:none;text-align:left;cursor:pointer}
.jump:first-child{border-top:0}.jump > b{font-size:17px;color:var(--accent);white-space:nowrap}.jump strong{display:block;font-size:16px}.jump small{display:block;font-size:14px;line-height:1.55;color:var(--sub);margin-top:3px}.jump i{font-style:normal;color:var(--faint);font-size:20px;align-self:center}
.jump::before{content:"";position:absolute;left:7px;top:0;bottom:0;width:2px;background:var(--accent-soft)}.jump:first-child::before{top:25px}.jump:last-child::before{bottom:calc(100% - 25px)}
.dt{position:relative;z-index:1;width:16px;height:16px;margin-top:4px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px var(--card)}.jump:first-child .dt,.jump:last-child .dt{background:var(--card);border:3px solid var(--accent);box-sizing:border-box}
.jump{border-top:0}.jump.nolink{cursor:default}.jump.nolink i{visibility:hidden}
.gch,.ach{margin:4px 0 6px}.abars{display:flex;align-items:flex-end;gap:6px;height:154px;margin-top:4px;border-bottom:1px solid var(--line)}.abars > div{flex:1 1 0;min-width:0;display:flex;flex-direction:column;justify-content:flex-end}.abars i{display:block}.abars > div i:first-child{border-radius:4px 4px 0 0}.gtop{display:flex;justify-content:space-between;font-size:14px;font-weight:800;color:var(--sub)}
.gbars{display:flex;align-items:flex-end;gap:3px;height:154px;margin-top:4px;border-bottom:1px solid var(--line)}
.gbars > div{flex:1 1 0;min-width:0;display:flex;flex-direction:column;justify-content:flex-end}.gbars i{display:block}.gbars .gr{background:var(--c-grow);border-radius:3px 3px 0 0}.gbars .pt{background:var(--c-put)}
.gax{display:flex;gap:3px;margin-top:6px}.gax span{flex:1 1 0;min-width:0;font-size:13px;color:var(--sub);white-space:nowrap;overflow:visible;text-align:center}
.lgd{display:flex;gap:16px;font-size:14px;margin-top:10px}.lgd i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.kv.minus b{color:var(--bad)}
.chg{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 6px 12px;font-size:16px;font-weight:800}.chg span{font-size:14px;font-weight:700;padding:3px 10px;border-radius:20px;background:rgba(255,255,255,.18)}
.stage{scroll-margin-top:64px}
.st-h{display:flex;align-items:center;justify-content:space-between;gap:10px}.st-h h3{margin:0;font-size:24px;letter-spacing:-.02em}
.chip{font-size:14px;font-weight:700;padding:5px 10px;border-radius:20px;background:var(--accent-soft);color:var(--accent);white-space:nowrap}
.say{font-size:17px;font-weight:700;line-height:1.6;margin:10px 0 12px}
.why{background:var(--bg);border-radius:14px;padding:14px 16px;margin-bottom:16px}.why b{font-size:15px;color:var(--accent)}.why p{margin:4px 0 0;font-size:16px;line-height:1.7}
.unit{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:var(--sub);padding-top:14px;border-top:1px solid var(--line)}.unit span,.u{font-size:13px;font-weight:800;padding:2px 8px;border-radius:6px;background:var(--ink);color:var(--card)}
.box{margin-top:12px;padding:16px;border-radius:16px;background:var(--bg)}
.box h4{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:17px}
.rw{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:38px;font-size:16px}.rw b{white-space:nowrap}.rw .neg,.neg{color:var(--bad)}
.rw.tot{border-top:1px solid var(--line);margin-top:4px;padding-top:6px;font-weight:800;font-size:17px}
.rw.ext{font-size:14px;color:var(--sub);min-height:30px}.rw.ext span{min-width:0}.rw.ext b{font-weight:700}
.box p{margin:8px 0 0;font-size:15px;line-height:1.65;color:var(--sub)}
.cmp{display:flex;flex-direction:column;gap:7px;margin:8px 0 8px}.cmp div{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--sub)}.cmp span{width:76px;flex:none;white-space:nowrap}.cmp i{display:block;height:12px;border-radius:3px;max-width:calc(100% - 84px)}
.sbs{display:flex;flex-direction:column;gap:8px;margin:8px 0 10px}.sbr{display:grid;grid-template-columns:minmax(64px,auto) 1fr;white-space:nowrap;align-items:center;gap:8px;font-size:14px;color:var(--sub)}
.sb{display:flex;align-items:center;gap:8px;min-width:0}.sb b{font-size:14px;color:var(--ink);white-space:nowrap}.sbt{flex:1;display:flex;height:22px;border-radius:5px;overflow:hidden;background:var(--line);min-width:0}.sbt i{display:block;height:100%}
.ars{border-top:1px solid var(--line);padding-top:4px}.ar{display:grid;grid-template-columns:minmax(0,1fr) auto 70px;gap:8px;align-items:center;min-height:38px;font-size:15px}.ar > span{white-space:nowrap}.ar > span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis}.ar b{text-align:right;font-size:15px}.ar .pos{color:var(--ink)}
.ar.sub{min-height:30px;font-size:14px;color:var(--sub);padding-left:18px}.ar.sub b{font-size:14px;font-weight:600}
.mixbar,.split{display:flex;height:16px;border-radius:5px;overflow:hidden;margin:10px 0 8px}.mixbar i,.split i{display:block;height:100%}.split{height:10px;margin:4px 0 0}
.mixl{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}.mixl span{font-size:15px}.mixl small{display:block;font-size:13px;color:var(--sub);margin-left:18px}
.lgd2{display:flex;gap:14px;font-size:14px;color:var(--sub);margin-bottom:4px}.strat{display:flex;flex-direction:column;gap:0}.sg{display:grid;grid-template-columns:6px 1fr;gap:14px;padding:16px 0;border-top:1px solid var(--line)}.sg:first-child{border-top:0;padding-top:2px}
.sg > i{display:block;border-radius:3px}.sgh{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}.sgh b{font-size:17px}.sgh span{font-size:15px;font-weight:700;color:var(--accent)}
.sg p{margin:6px 0 0;font-size:16px;line-height:1.7}.sg .eff{display:inline-block;margin-top:8px;padding:4px 10px;border-radius:8px;background:var(--accent-soft);color:var(--accent);font-size:14px;font-weight:700}
.sgnext{margin-top:6px;padding:14px 16px;border-radius:14px;background:var(--bg);font-size:15px;line-height:1.65}.sgnext b{color:var(--accent)}
.sth{margin:0 0 14px;font-size:18px}
.lanes{display:flex;flex-direction:column;gap:10px}.ln{display:grid;grid-template-columns:84px 1fr;align-items:center;gap:8px}.ln > span{font-size:14px;font-weight:700}
.lt{position:relative;height:30px;border-radius:8px;background:var(--bg)}.lt i{position:absolute;top:0;bottom:0;border-radius:8px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.lt i.nar{overflow:visible;justify-content:flex-start}.lt i.nar em{position:absolute;left:calc(100% + 4px);color:var(--ink)}.lt i.nar.l em{left:auto;right:calc(100% + 4px)}.lt i em{position:relative;z-index:1;font-style:normal;font-size:12px;font-weight:800;color:var(--lt-ink);white-space:nowrap;padding:0 4px}.lt i[style*="c-basic"] em{color:#3D2E8C}
.lt .over{position:absolute;top:0;bottom:0;border-radius:0 8px 8px 0;background:repeating-linear-gradient(135deg,var(--hatch) 0 4px,transparent 4px 8px);pointer-events:none}
.ln.ax .lt{height:18px;background:none}.ln.ax s{position:absolute;top:0;transform:translateX(-50%);text-decoration:none;font-size:12px;color:var(--sub);white-space:nowrap}.ln.ax s:first-child{transform:none}.ln.ax s:last-child{transform:translateX(-100%)}
.lnote{display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:13px;color:var(--sub)}.lnote i{width:22px;height:12px;border-radius:3px;background:var(--c-pen) repeating-linear-gradient(135deg,var(--hatch) 0 4px,transparent 4px 8px)}
.rcs{display:grid;grid-template-columns:1fr;gap:10px}
.rc{padding:16px;border-radius:16px;background:var(--bg)}.rch{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:var(--sub)}.rch i{width:12px;height:12px;border-radius:4px}
.rule{margin:6px 0 0;font-size:19px;font-weight:800;line-height:1.4;letter-spacing:-.01em;text-wrap:balance}
.rwhy{margin:6px 0 0;font-size:15px;line-height:1.6;color:var(--sub)}
.warn{margin:10px 0 0;padding:8px 12px;border-radius:10px;background:var(--bad-soft);color:var(--bad);font-size:14px;font-weight:700;line-height:1.5}
.more{margin:14px 0 0;font-size:14px;line-height:1.6;color:var(--sub);padding-top:12px;border-top:1px dashed var(--line)}
.mixgo{margin-top:10px;border:0;background:none;padding:6px 0;color:var(--accent);font-size:15px;font-weight:700;cursor:pointer}
.move{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:16px}.move span{color:var(--sub);margin-right:2px}.move i{font-style:normal;color:var(--faint)}.move small{font-size:14px;color:var(--sub)}
.net{display:flex;justify-content:space-between;align-items:center;min-height:54px;margin-top:6px;padding:0 14px;border-radius:12px;background:var(--accent-soft);font-size:17px;font-weight:800}.net b{font-size:22px;color:var(--accent)}
details{margin-top:10px;border-top:1px solid var(--line)}summary{min-height:46px;display:flex;align-items:center;justify-content:space-between;font-size:15px;font-weight:700;color:var(--accent);cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary::after{content:"⌄";font-size:18px;transition:transform .2s}details[open] summary::after{transform:rotate(180deg)}
.dl{padding:6px 0;border-top:1px dashed var(--line)}.dl .rw{font-size:15px;min-height:34px}.dlh{font-size:14px;color:var(--sub);margin:4px 0}
.dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
.left{display:flex;flex-direction:column;gap:2px}
.go{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;cursor:pointer}.go span{flex:1}.go b{font-size:18px}.go small{display:block;font-size:15px;color:var(--sub);margin-top:4px}.go i{font-style:normal;font-size:22px;color:var(--faint)}
.rnote{padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.12);font-size:15px;line-height:1.7}.rnote b{font-size:16px}.rnote ul{margin:6px 0 0;padding:0 0 0 18px}.rnote li + li{margin-top:4px}
/* 흐름 그림 */
.mk-flow{margin-top:8px}.mk-track{position:relative}.mk-pin{padding:8px 0 4px;background:var(--card)}.mk-flow.scroll .mk-pin{position:sticky}
.mk-dots{display:flex;gap:6px;margin:2px 0 8px}.mk-dots i{width:22px;height:4px;border-radius:2px;background:var(--line)}.mk-dots i.on{background:var(--accent)}
.mk-cap{position:relative;height:56px;font-size:16px;line-height:1.55}.mk-cap > span{position:absolute;inset:0;opacity:0;transition:opacity .25s}.mk-cap > span.on{opacity:1}.mk-cap b{font-weight:800}.mk-cap small{font-size:14px;color:var(--sub)}
.mk-stage{position:relative;width:300px;max-width:100%;height:276px;margin:0 auto}
.mk-col,.mk-chunk,.mk-lv,.mk-tax{position:absolute;display:block}
.mk-col{border-radius:6px 6px 0 0}.mk-col .gl{position:absolute;left:0;right:0;border-top:2px dashed rgba(255,255,255,.8)}
.mk-col em{position:absolute;left:0;right:0;bottom:8px;text-align:center;color:rgba(0,0,0,.6);font-style:normal;font-size:13px;letter-spacing:2px}
.mk-col.none{background:var(--chip)!important}.mk-col.none em{display:none}
.mk-chunk{opacity:0;will-change:transform}.mk-lv{background:var(--c-live);border-radius:6px 6px 0 0}.mk-tax{background:var(--bad);border-radius:6px 6px 0 0;opacity:0}
.mk-slot{position:absolute;border:2px dashed var(--line);border-bottom:0;border-radius:8px 8px 0 0}
.mk-up{position:absolute;text-align:center;font-size:13px;font-weight:800;opacity:0;white-space:nowrap;color:var(--ink)}
.mk-taxl{position:absolute;right:0;text-align:right;font-size:13px;font-weight:800;color:var(--bad);opacity:0;white-space:nowrap}
.mk-base{position:absolute;height:0;border-top:2px dashed var(--ink);opacity:0;z-index:2}
.mk-gap{position:absolute;border:2px dashed;border-bottom:0;border-top:0;background:repeating-linear-gradient(135deg,transparent 0 5px,var(--line) 5px 7px);opacity:0}
.mk-net{position:absolute;text-align:center;font-size:13px;font-weight:800;white-space:nowrap;opacity:0}.mk-net.dn{color:var(--bad)}.mk-net.upn{color:var(--ink)}
.mk-cl{position:absolute;text-align:center;font-size:12px;font-weight:800;white-space:nowrap;opacity:0;pointer-events:none}.mk-npsl{position:absolute;text-align:center;font-size:13px;font-weight:800;color:var(--c-nps);opacity:0;white-space:nowrap}
.mk-lab{position:absolute;top:214px;text-align:center;line-height:1.35}.mk-lab b{display:block;font-size:13px}.mk-lab span{display:block;font-size:13px;color:var(--sub)}
.mk-arrow{position:absolute;top:110px;left:190px;font-size:22px;color:var(--faint)}.mk-floor{position:absolute;left:0;right:0;top:210px;border-top:1px solid var(--line)}
.again{display:block;margin:2px auto 0;height:40px;padding:0 18px;border:0;border-radius:20px;background:var(--bg);color:var(--accent);font-size:15px;font-weight:700;visibility:hidden;cursor:pointer}.again.show{visibility:visible}
</style>
<div class="wrap">
<div class="bar"><span>‹ 뒤로</span><b>은퇴 계산 레포트</b><span></span></div>
<div class="note">시안이에요. 새 입력 화면 기준 예시(${X.direct ? '은퇴할 때 자산을 바로 넣은 1971년생 부부, 지금 55세 은퇴' : '1985년생 부부, 55세 은퇴'}, 생활비 450만원, 집 두 채 중 한 채 월세, 배우자는 사업소득)를 앱과 같은 계산 엔진으로 계산했어요. 지금 가진 계좌 안에서 가장 좋은 방법으로 계산했어요. 밑줄 친 말을 누르면 뜻이 나와요.
<div class="mode" role="group" aria-label="그림이 움직이는 방식"><button type="button" data-m="play">도착하면 재생</button><button type="button" data-m="scroll">스크롤로 움직이기</button></div></div>
<div class="rep">
  <div class="rhead"><small>부부 · 지금 ${D.nowAge}세 · ${D.R}세 은퇴 · 2026년 세법 기준</small><h1>내 은퇴 계획</h1></div>
  <section class="card">
    <p class="lead">${D.lastAge < D.R ? `${X.retired ? '지금' : D.R + '세에 은퇴하면'} 매달 <em>${fmt(D.spend)}</em>씩<br>쓰기에는 <em class="bad">자산이 모자라요</em>` : `${X.retired ? '지금부터' : D.R + '세에 은퇴하면'}<br>매달 <em>${fmt(D.spend)}</em>씩<br>${D.lastAge > 100 ? '<em>100세 넘어서</em>까지 쓸 수 있어요' : D.lastAge >= D.planAge ? `<em>${D.lastAge}세</em>까지 쓸 수 있어요` : `<em class="bad">${D.lastAge + 1}세</em>에 자산이 바닥나요`}`}</p>
    <div class="kv"><span>${X.retired ? '지금 자산' : X.direct ? '은퇴할 때 자산' : '은퇴할 때 모이는 돈'}${X.retired ? `<small>${D.debtPaid >= 1e4 ? `남은 빚 ${fmt(D.debtPaid)}을 갚은 뒤` : '자산 탭 잔액'}</small>` : X.direct ? '<small>직접 넣은 금액</small>' : D.debtPaid >= 1e4 ? `<small>남은 빚 ${fmt(D.debtPaid)}을 갚은 뒤</small>` : (X.hadDebt ? '<small>빚은 은퇴 전에 다 갚아요</small>' : '')}</span><b class="num">${fmt(D.atL)}</b></div>
    <div class="kv"><span>매달 쓰는 돈<small>세금·건보료를 내고 손에 남는 돈</small></span><b class="num">${fmt(D.spend)}</b></div>
    <div class="kv"><span>100세에 남는 돈<small>연금저축·IRP에 남아요 · 세금 내기 전</small></span><b class="num">${D.lastAge > 100 ? fmt(left) : '0원'}</b></div>
    <div class="kv hl"><span>최대로 쓰면<small>${D.planAge}세까지 바닥나지 않는 가장 큰 금액</small></span><b class="num">한 달 ${fmt(D.maxMonthly)}</b></div>
    <p class="fine">모든 금액은 ${T('물가', '현재 물가 기준')}이에요. 집 두 채 ${fmt(D.house)}은 꺼내 쓰지 않아요. 월세와 집 세금·건보료만 계산에 넣었어요.</p>
  </section>
${strategyHtml()}
  <div class="sec"><h2>한눈에 보기</h2></div>
  <section class="card tl">${tl.map(t => t[3] ? `<button type="button" class="jump" data-to="${t[3]}"><em class="dt"></em><b>${t[0]}세</b><span><strong>${esc(t[1])}</strong><small>${t[2]}</small></span><i>›</i></button>` : `<div class="jump nolink"><em class="dt"></em><b>${t[0]}세</b><span><strong>${esc(t[1])}</strong><small>${t[2]}</small></span><i></i></div>`).join('')}</section>
  ${X.direct ? `<div class="sec"><h2><span class="sno">1</span>${X.retired ? '지금 자산' : '은퇴할 때 자산'}</h2></div>
  <section class="card"><p class="lead">${X.retired ? `지금 자산 ${fmt(D.atL)}으로 시작해요` : `직접 넣은 ${fmt(D.atL)}으로 시작해요`}</p>
    ${X.accts.map(a => { const sub = [a.n ? a.k : '', a.o === '배우자' ? '배우자 이름' : ''].filter(Boolean).join(' · '); return `<div class="kv"><span>${a.n ? esc(a.n) : a.k}${sub ? `<small>${sub}</small>` : ''}</span><b class="num">${fmt(a.v)}</b></div>`; }).join('')}
    ${D.debtPaid >= 1e4 ? `<div class="kv minus"><span>− 남은 빚 갚기<small>모아 둔 돈으로 한 번에</small></span><b class="num">−${fmt(D.debtPaid)}</b></div>` : ''}
    <div class="kv hl"><span><b style="color:inherit">= ${X.retired ? '지금부터 쓰는 돈' : '은퇴할 때'}</b></span><b class="num">${fmt(D.atL)}</b></div>
    <p class="fine">${X.retired ? `이미 은퇴한 나이라 지금 자산에서 바로 꺼내 쓴다고 계산했어요.${X.debtNow >= 1e4 ? ` 남은 빚 ${fmt(X.debtNow)}은 한 번에 갚지 않고 ${X.repay > 0 ? `가계부 상환액(1년 ${fmt(X.repay)})대로` : '10년에 나눠'} 해마다 갚아요.` : ''}` : '은퇴할 때 자산을 바로 넣어서, 모으는 동안은 계산하지 않았어요.'}</p></section>` : `
  <div class="sec"><h2><span class="sno">1</span>은퇴할 때까지 모으기</h2></div>
  <section class="card">
    <p class="lead">해마다 ${fmt(D.annualSaving)}씩 모으고, 물가를 빼고 1년에 약 ${(Math.round(D.realRet * 1000) / 10)}%씩 불어나요</p>
    ${growHtml}
    <div class="kv"><span>지금 자산</span><b class="num">${fmt(D.start)}</b></div>
    <div class="kv"><span>+ ${D.R - D.nowAge}년 동안 저축</span><b class="num">${fmt(D.savedReal)}</b></div>
    <div class="kv"><span>+ 돌려받은 세금<small>연금저축·IRP에 넣어 돌려받은 돈</small></span><b class="num">${fmt(D.refundReal)}</b></div>
    <div class="kv"><span>+ 불어난 몫</span><b class="num">${fmt(grew)}</b></div>
    ${X.sev >= 1e4 ? `<div class="kv"><span>+ 퇴직금<small>은퇴할 때 IRP로 받아요</small></span><b class="num">${fmt(X.sev)}</b></div>` : ''}
    ${D.debtPaid >= 1e4 ? `<div class="kv minus"><span>− 남은 빚 갚기<small>은퇴할 때 모은 돈으로 한 번에</small></span><b class="num">−${fmt(D.debtPaid)}</b></div>` : ''}
    <div class="kv hl"><span><b style="color:inherit">= 은퇴할 때</b></span><b class="num">${fmt(D.atL)}</b></div>
    <p class="fine">수익률 ${D.ret * 100}%에서 물가 ${D.infl * 100}%를 빼고 계산했어요. ${X.hadDebt ? '빚은 가계부 상환액만큼 해마다 갚다가 은퇴할 때 남은 만큼 한 번에 갚는다고 봤어요.' : ''}</p>
  </section>`}
  <div class="sec"><h2><span class="sno">2</span>은퇴 후 자산은 이렇게 바뀌어요</h2></div>
  <section class="card">
    <p class="lead">${afterSay}</p>
    ${afterHtml}
    <p class="fine">국민연금·월세가 들어오고 생활비·세금을 쓴 뒤 해마다 남는 자산이에요. 아래에서 시기마다 자세히 볼 수 있어요.</p>
  </section>
  <div class="sec"><h2><span class="sno">3</span>은퇴 후, 시기마다 꺼내 쓰는 돈</h2></div>
  ${stageHtml}
  <div class="sec" id="s-left"><h2><span class="sno">4</span>100세에 남는 돈</h2></div>
  <section class="card">
    <p class="lead">${D.lastAge > 100 ? `100세가 되어도<br><em>${fmt(left)}</em>이 남아요` : D.lastAge >= D.planAge ? `계획한 ${D.planAge}세까지 쓸 수 있어요` : `${D.lastAge + 1}세에 바닥나요`}</p>
    ${D.lastAge > 100 ? `<div class="left">${[0, 1, 2].filter(k => D.left100[k] >= 1e4).map(k => `<div class="rw"><span><i class="dot" style="background:${GC[k]}"></i>${GN[k]}</span><b class="num">${fmt(D.left100[k])}</b></div>`).join('')}</div>
    <p class="fine">연금저축·IRP는 1년에 1,500만원 한도 안에서 천천히 꺼내서 마지막까지 남아요. 세금을 내기 전 금액이라, 한꺼번에 찾으면 세금이 붙어요.<br>이 돈을 살면서 더 쓰고 싶다면 매달 최대 ${fmt(D.maxMonthly)}까지 쓸 수 있어요.</p>` : D.lastAge >= D.planAge ? `<p class="fine">${D.lastAge + 1}세부터는 모자라요. 더 오래 대비하려면 계획 개선하기에서 방법을 볼 수 있어요.</p>` : `<p class="fine">${D.planAge}세까지 쓰려면 한 달 생활비를 ${fmt(D.maxMonthly)} 안으로 줄여야 해요. 계획 개선하기에서 바닥나는 나이를 늦추는 방법을 볼 수 있어요.</p>`}
  </section>
  <button type="button" class="card go"><span><b>결과 화면에서 자세히 보기</b><small>나이별 자산, 주식 전략, 세금을 보고 바꿀 수 있어요</small></span><i>›</i></button>
  <div class="rnote"><b>알아 두세요</b><ul><li>수익률 ${D.ret * 100}%, 물가 ${D.infl * 100}%로 계산했어요. 실제 수익률은 해마다 달라요.</li><li>2026년 세법으로 계산했어요. 세법이 바뀌면 금액도 달라져요.</li><li>계산 결과일 뿐 투자 추천이 아니에요.</li></ul></div>
</div>
</div>
<div class="dim" id="dim"></div>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><h3 id="shT"></h3><p id="shP"></p><button type="button" id="shX">닫기</button></div>
<script>
const TERMS = ${JSON.stringify(TERMS)};
const FLOWS = ${JSON.stringify(F)};
${fs.readFileSync(__dirname + '/client.js', 'utf8')}

// 은퇴 후 자산 흐름: 모든 막대가 은퇴할 때 높이로 서 있다가, 각 나이의 크기·비율로 바뀌어요(모으기 그래프와 같은 움직임)
(function(){
  const box = document.getElementById('abars'); if (!box) return;
  const segs = [...box.querySelectorAll('i')], end = document.getElementById('aEnd');
  const still3 = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const shv = v => { v = v / 1e4; return v >= 1e4 ? (Math.round(v / 1e3) / 10) + '억' : Math.round(v).toLocaleString('ko-KR') + '만'; };
  const ez = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const set = t => { const e = ez(t); segs.forEach(b => b.style.height = (+b.dataset.h0 + (+b.dataset.h - +b.dataset.h0) * e) + 'px');
    end.textContent = '100세 끝 ' + shv(+end.dataset.v); };   // 끝 금액은 그림이 움직이기 전부터 최종 값으로(움직이는 중간 값이 결과로 오해되지 않게)
  if (still3) { set(1); return; }
  let played = false, raf = 0; set(0);
  const play = () => { played = true; const t0 = performance.now(), D = 2600;
    const step = now => { const t = Math.min(1, (now - t0) / D); set(t); if (t < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  const check = () => { const r = box.getBoundingClientRect(), vh = innerHeight; if (!played && r.top < vh * .75 && r.bottom > 0) play(); if (played && r.top > vh) { cancelAnimationFrame(raf); played = false; set(0); } };
  addEventListener('scroll', check, {passive: true}); check();
})();
</script>`;
fs.writeFileSync(__dirname + (process.env.DIRECT ? '/retire-report-direct.html' : '/retire-report.html'), page);
console.log('ok', page.length);
