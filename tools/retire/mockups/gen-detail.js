// 계산 내역 시안(11/29): 지금 앱 화면(retire-detail-old.html)과 개선안(retire-detail.html)을 같은 예시로 만든다.
// 숫자는 앱 엔진(js/retire.js)으로 미리 계산해 넣고, 화면에서는 고르기(나이·시기)만 바꾼다.
const fs = require('fs');
const {CSS} = require('./common.js');
const E = require('../../../js/retire.js');
const P = require('./data.js').P();

const o = E.optimize(P), r = E.simulate(P, null, o), p = r.params, R = P.retireAge, ar = r.atRetire;
const won = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4;
  return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? ' ' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
const rows = r.rows.filter(x => x.phase === 'retire' && x.age <= 100);
const mo = x => v => (v || 0) / 12 / x.infl;
const b = ar.bal, f = v => (v || 0) / ar.infl;
const houseNow = f(ar.housePrice);
const liq = f(b.foreign + b.domestic + b.kretf + b.pension + b.isa + b.cash);

// 한 해 → 한 달(현재 물가) 숫자
function month(x){
  const m = mo(x), t = x.tax;
  const inc = {nps: m(x.publicPension), basic: m(x.basicPension), work: m(x.work), rent: m(x.rent), pen: m(x.take.pensionIn + x.take.pensionOut),
    div: m(x.dividend), sell: m(x.take.foreign + x.take.kretf + x.take.domestic), cash: m(x.take.cash + x.take.isa + x.interest)};
  const tax = {pensionAcct: m(t.pensionAcct), income: m(t.income), foreignDivTax: m(t.foreignDivTax), stock: m(t.stock), isa: m(t.isa),
    rent: m(t.rent), social: m(t.social), health: m(t.health), house: m(t.house)};
  const net = m(Math.max(0, x.need - x.short - (x.debtRepay || 0))), debt = m(x.debtRepay), short = m(x.short);
  const inSum = Object.values(inc).reduce((a, b) => a + b, 0), taxSum = Object.values(tax).reduce((a, b) => a + b, 0);
  return {age: x.age, inc, tax, net, debt, short, need: m(x.need), inSum, taxSum, extra: Math.max(0, inSum - taxSum - net - debt),
    pm: x.pensionMethod || '', finOver: !!x.finOver};
}
const M = rows.map(month);

// ── 시기: 생활비가 들어오는 곳이 바뀔 때마다 나눔(결과 화면·레포트와 같은 기준) ──
const sig = y => ['nps', 'work', 'rent', 'pen', 'sell', 'cash'].filter(k => y.inc[k] >= 1e4).join() + (y.short >= 1e4 ? '|short' : '');
let st = []; M.forEach((y, i) => { if (!st.length || sig(y) !== sig(M[i - 1])) st.push({ys: []}); st.at(-1).ys.push(y); });
const merged = []; st.forEach((s, i) => { if (s.ys.length < 2 && st[i + 1]) st[i + 1].ys = s.ys.concat(st[i + 1].ys); else if (s.ys.length < 2 && merged.length) merged.at(-1).ys.push(...s.ys); else merged.push(s); });
const has = (y, k) => y.inc[k] >= 1e4;
function tag(s, prev){
  const y = s.ys[0], q = prev && prev.ys.at(-1);
  if (!q) return y.age < (p.npsStart || 65) ? '국민연금 받기 전' : '은퇴 직후';
  if (y.short >= 1e4 && !(q.short >= 1e4)) return '모아 둔 돈 다 씀';
  if (has(y, 'nps') && !has(q, 'nps')) return '국민연금 시작';
  if (!has(y, 'work') && has(q, 'work')) return '일 그만둠';
  if (has(y, 'sell') && !has(q, 'sell')) return '주식 팔기 시작';
  if (has(y, 'pen') && !has(q, 'pen')) return '연금계좌 시작';
  if (!has(y, 'pen') && has(q, 'pen')) return '연금계좌 다 씀';
  if (!has(y, 'cash') && has(q, 'cash')) return '현금·ISA 다 씀';
  if (!has(y, 'sell') && has(q, 'sell')) return '주식 다 팖';
  return '꺼내는 곳이 바뀜';
}
const avg = (ys, g) => ys.reduce((t, y) => t + g(y), 0) / ys.length;
const pick = (ys, k) => Object.fromEntries(Object.keys(ys[0][k]).map(n => [n, avg(ys, y => y[k][n])]));
const stages = merged.map((s, i) => { const ys = s.ys, mid = ys[Math.floor(ys.length / 2)];
  return {a0: ys[0].age, a1: ys.at(-1).age, tag: tag(s, merged[i - 1]), inc: pick(ys, 'inc'), tax: pick(ys, 'tax'),
    net: avg(ys, y => y.net), debt: avg(ys, y => y.debt), short: avg(ys, y => y.short), need: avg(ys, y => y.need), extra: avg(ys, y => y.extra),
    inSum: avg(ys, y => y.inSum), taxSum: avg(ys, y => y.taxSum), pm: mid.pm, finOver: ys.some(y => y.finOver)}; });

const page = (title, body, css, js) => `<title>${title}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${CSS}
.wrap{max-width:440px;margin:0 auto;padding:0 16px 40px}
.bar{position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;height:52px;margin:0 -16px 6px;padding:0 16px;background:var(--bg)}
.bar b{font-size:17px}.bar span{width:52px;color:var(--accent);font-size:15px}
${css}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>
<div class="wrap"><div class="bar"><span>‹ 뒤로</span><b>계산 내역</b><span></span></div>
${body}
</div>
<script>${js}</script>`;

// ═════════ 지금 앱 화면(같은 예시로 재현) ═════════
{
  const ages = [...new Set([R, 60, 65, 70, 80, 90].filter(a => a >= R && a <= 100))].slice(0, 6);
  const sel = ages.find(a => a >= (p.npsStart || 65)) ?? ages[0];
  const line = (n, sub, v, cls = '') => v > 0.5 * 1e4 ? `<div class="li"><span>${n}${sub ? `<small>${sub}</small>` : ''}</span><b class="num ${cls}">${won(v)}</b></div>` : '';
  const view = a => { const y = M.find(z => z.age === a), x = rows.find(z => z.age === a), m = mo(x), t = x.tax;
    const inSum = y.inc.nps + y.inc.basic + y.inc.pen + y.inc.sell + y.inc.div + y.inc.cash;   // 지금 앱은 월세·은퇴 후 번 돈을 합계에 넣지 않음
    return `<section class="card"><h3>들어오는 돈 <small>한 달</small></h3>
      ${line('국민연금', `${p.npsStart}세부터 · 물가만큼 올라요`, y.inc.nps)}${line('기초연금', '추정', y.inc.basic)}
      ${line('연금저축·IRP', x.take.pensionOut > 0 ? '한도를 넘은 돈은 16.5%' : '연금으로 받음', y.inc.pen)}
      ${line('주식·ETF 판 돈', '', y.inc.sell)}${line('배당·이자', '', m(x.dividend + x.interest))}${line('ISA·현금에서', '', m(x.take.isa + x.take.cash))}
      <div class="li sum"><span>합계</span><b class="num">${won(inSum)}</b></div></section>
    <section class="card"><h3>나가는 돈 <small>한 달</small></h3>
      ${line('연금계좌 세금', y.pm.includes('분리과세') ? '1,500만원 넘어 16.5% 분리과세' : y.pm.includes('종합과세') ? '1,500만원 넘어 종합과세가 유리' : '나이에 따라 3.3~5.5%', m(t.pensionAcct))}
      ${line('소득세 (국민연금·금융소득)', '', m(t.income))}${line('해외 배당 세금', '미국에서 15%', m(t.foreignDivTax))}
      ${line('해외주식 양도세', '이익에서 250만원 빼고 22%', m(t.stock))}${line('ISA 세금', '', m(t.isa))}
      ${line('건강보험료', y.finOver ? '금융소득 1,000만원 넘어 소득에 포함 · 장기요양 포함' : '국민연금 절반 + 집 공시가격 · 장기요양 포함', m(t.health))}${line('집 보유세', '재산세·종부세', m(t.house))}
      <div class="li sum"><span>합계</span><b class="num bad">${won(m(t.pensionAcct + t.income + t.foreignDivTax + t.stock + t.isa + t.health + t.house))}</b></div></section>
    <section class="card"><div class="li"><b>생활비로 쓰는 돈</b><b class="num" style="color:var(--accent);font-size:20px">${won(y.net)}</b></div>
      ${y.debt > 1e4 ? `<div class="li"><span>남은 빚 갚기</span><b class="num">${won(y.debt)}</b></div>` : ''}
      ${y.short > 1e4 ? `<div class="li"><span>모자라는 돈</span><b class="num bad">${won(y.short)}</b></div>` : ''}</section>`; };
  const V = Object.fromEntries(ages.map(a => [a, view(a)]));
  const body = `<section class="card"><div class="tl">은퇴할 때 자산 · ${R}세 · 현재 물가 기준</div><div class="tv num">${won(liq + houseNow)}</div>
      ${line('해외주식·국내주식', '', f(b.foreign + b.domestic + b.kretf))}${line('연금저축·IRP', '', f(b.pension))}${line('ISA·현금', '', f(b.isa + b.cash))}
      ${line('집', '꺼내 쓰지 않음', houseNow)}${ar.debtLeft > 0 ? line('남은 빚', '은퇴할 때 갚지 못한 빚', f(ar.debtLeft), 'bad') : ''}</section>
    <div class="sublab">나이별 한 달 · 현재 물가 기준</div>
    <div class="chips" id="ages">${ages.map(a => `<button type="button" data-a="${a}" class="${a === sel ? 'on' : ''}">${a}세</button>`).join('')}</div>
    <div id="v">${V[sel]}</div>
    <section class="card"><h3>계산 가정 <span class="lk">설정</span></h3>
      <div class="li"><span>수익률</span><b>연 ${p.returnRate * 100}%</b></div><div class="li"><span>물가</span><b>연 ${p.inflation * 100}%</b></div>
      <div class="li"><span>세법</span><b>${E.BASE_YEAR}년 기준</b></div><div class="li"><span>계획 나이</span><b>${p.planAge}세</b></div>
      <ul class="sl">${E.ASSUMPTIONS.map(s => `<li>· ${s}</li>`).join('')}</ul></section>
    <p class="note">추정치예요. 세무·투자 상담이 아니에요.</p>`;
  const css = `.card h3{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 6px;font-size:18px}.card h3 small{font-size:14px;font-weight:400;color:var(--sub)}
.li{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:52px;border-top:1px solid var(--line);font-size:16px}.li span small{display:block;font-size:13px;color:var(--sub);margin-top:2px}
.li.sum{border-top:1.5px solid var(--ink);font-weight:800}.bad{color:var(--bad)}
.tl{font-size:14px;color:var(--sub)}.tv{font-size:30px;font-weight:800;color:var(--accent);margin:4px 0 8px}
.sublab{font-size:14px;color:var(--sub);margin:4px 6px 8px}.chips{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px}
.chips button{flex:none;height:38px;padding:0 14px;border:0;border-radius:10px;background:var(--chip);font:inherit;font-size:15px;font-weight:700;color:var(--ink);cursor:pointer}.chips button.on{background:var(--ink);color:var(--card)}
.lk{font-size:15px;color:var(--accent);font-weight:700}.sl{list-style:none;margin:10px 0 0;padding:0;font-size:14px;color:var(--sub);line-height:1.6}.note{font-size:14px;color:var(--sub);margin:0 6px}`;
  const js = `const V=${JSON.stringify(V)};document.querySelectorAll('#ages button').forEach(b=>b.onclick=()=>{document.getElementById('v').innerHTML=V[b.dataset.a];document.querySelectorAll('#ages button').forEach(x=>x.classList.toggle('on',x===b));});`;
  fs.writeFileSync(__dirname + '/retire-detail-old.html', page('계산 내역 (지금)', body, css, js));
}

// ═════════ 개선안 ═════════
// 디자인 원칙(볼트) + frontend-design: 안내 문장 없이 줄·선·굵기로 관계를 보이고, 색은 그래프·핵심 숫자에만.
// 한 시기 = 장부 한 장: 들어오는 돈(점선으로 묶음) → 실선 → 세금·건보료 → 두 줄 선 → 손에 남는 돈.
{
  const SRC = [['nps', '국민연금', 'var(--c-nps)', () => `${p.npsStart}세부터`], ['basic', '기초연금', 'var(--c-nps)', () => '추정'],
    ['work', '은퇴 후 번 돈', 'var(--c-work)', () => ''], ['rent', '월세', 'var(--c-rent)', () => ''],
    ['pen', '연금저축·IRP', 'var(--c-pen)', s => s.pm.includes('분리과세') || s.pm.includes('종합과세') ? '한 해 1,500만원 넘음' : '한 해 1,500만원 안'],
    ['div', '주식 배당', 'var(--c-stock)', () => ''], ['sell', '주식 판 돈', 'color-mix(in srgb, var(--c-stock) 45%, var(--card))', () => ''],
    ['cash', 'ISA·현금', 'var(--c-cash)', () => '']];
  const TAX = [['pensionAcct', '연금저축·IRP 세금', s => s.pm.includes('분리과세') ? '16.5% 분리과세' : s.pm.includes('종합과세') ? '종합과세' : '3.3~5.5%'],
    ['income', '종합소득세', () => '6.6~49.5%'], ['rent', '월세 소득세', () => '15.4% 분리과세'],
    ['foreignDivTax', '해외 배당 세금', () => '미국 15%'], ['stock', '해외주식 양도세', () => '250만원 넘는 이익 22%'], ['isa', 'ISA 세금', () => '9.9%'],
    ['social', '4대보험', () => '은퇴 후 일할 때'],
    ['health', '건강보험료', () => '장기요양 포함'], ['house', '재산세·종부세', () => '']];
  const line = (n, sub, v, opt = {}) => `<div class="ln${opt.cls ? ' ' + opt.cls : ''}"><span class="nm">${opt.dot ? `<i class="dot" style="background:${opt.dot}"></i>` : ''}${n}${sub ? `<small>${sub}</small>` : ''}</span><b class="num">${opt.minus ? '−' : ''}${won(v)}</b></div>`;
  const view = s => {
    const ins = SRC.filter(([k]) => s.inc[k] >= 1e4), txs = TAX.filter(([k]) => s.tax[k] >= 5e3);
    const tot = s.inSum || 1, gap = Math.max(0, s.need - s.net - s.debt);
    // 들어오는 돈이 어디로 가나: 손에 남는 돈 · 세금 · 빚 · 다시 투자
    const go = [[s.net, 'var(--accent)'], [s.taxSum, 'var(--bad)'], [s.debt, 'var(--faint)'], [s.extra, 'var(--c-pen)']].filter(([v]) => v >= 1e4);
    return `<div class="ldg">
      <div class="where" role="img" aria-label="들어오는 돈 ${won(s.inSum)} 중 손에 남는 돈 ${won(s.net)}, 세금·건보료 ${won(s.taxSum)}">${go.map(([v, c]) => `<i style="flex:${v / tot};background:${c}"></i>`).join('')}</div>
      <div class="blk">${line('들어오는 돈', '', s.inSum, {cls: 'hd'})}${ins.map(([k, n, c, sub]) => line(n, sub(s), s.inc[k], {dot: c})).join('')}</div>
      <div class="blk">${line('세금·건보료', '', s.taxSum, {cls: 'hd tx', minus: true})}${txs.map(([k, n, sub]) => line(n, sub(s), s.tax[k])).join('')}</div>
      ${s.debt >= 1e4 ? `<div class="blk">${line('남은 빚 갚기', '', s.debt, {cls: 'hd', minus: true})}</div>` : ''}
      ${s.extra >= 1e4 ? `<div class="blk">${line('다시 투자', '쓰고 남은 돈', s.extra, {cls: 'hd', minus: true})}</div>` : ''}
      <div class="total"><span>손에 남는 돈<small>생활비 ${won(s.need)}</small></span><b class="num">${won(s.net)}</b></div>
      ${gap >= 1e4 ? line('모자라는 돈', '', gap, {cls: 'gap'}) : ''}
    </div>`; };
  const V = stages.map(view);
  const atRows = [['주식', f(b.foreign + b.domestic + b.kretf), 'var(--c-stock)'], ['연금저축·IRP', f(b.pension), 'var(--c-pen)'], ['ISA·현금', f(b.isa + b.cash), 'var(--c-cash)']];
  const G = [
    ['기본', ['2026년 세법 기준. 금액 기준은 앞으로도 그대로', '국민연금·기초연금·생활비는 물가만큼 오름', `계획 나이 ${p.planAge}세. 부부는 같은 해에 은퇴하고 생활비를 함께 씀`]],
    ['모으고 불리기', ['해마다 연초에 꺼내 쓰고, 남은 돈은 한 해 동안 불어남', '은퇴 전 저축은 처음 설정에서 정한 계좌 비율대로(정하지 않으면 현금을 뺀 투자 계좌에 잔액 비율대로)', '은퇴 후 쓰고 남는 돈은 해외주식에 다시 넣음(없으면 현금)', '빚은 가계부 상환액만큼 해마다 줄고, 은퇴할 때 남은 빚은 모아 둔 돈으로 갚음. 그래도 남으면 은퇴 후에도 해마다 갚음']],
    ['세금', ['해외주식은 미국 주식으로 보고 배당에서 미국 세금 15%를 뗌', '국민연금은 받는 금액 전체를 과세(2002년 전 납부분 비과세 미반영)', '연금저축·IRP 납입금은 모두 세액공제를 받은 것으로 봄. 일하는 동안 부부 각자 소득에 따라 13.2% 또는 16.5% 환급(한 사람 한 해 900만원까지), 환급액은 다시 넣음', '55세 전에는 다른 돈을 다 쓴 뒤에만 연금계좌를 해지하고 16.5%를 냄', '월세는 한 해 2,000만원 이하면 분리과세(필요경비 50%, 등록 임대 60%), 넘으면 종합과세', '세금 합계에는 계획 나이에 남은 돈을 한꺼번에 찾을 때의 세금도 포함']],
    ['건강보험료·은퇴 후 일', ['건강보험료는 그해 소득으로 계산(실제로는 1~2년 늦게 반영)', '건강보험료 재산은 집 공시가격만(전월세·대출 공제 미반영)', '소득·재산 기준을 맞추면 직장 다니는 가족의 피부양자로 봄', '60~64세에 버는 돈이 많으면 국민연금이 깎임', '은퇴 후 직장에 다니면 4대보험을 냄(65세 넘어 새로 들어가면 고용보험 제외)']]];
  const body = `<section class="card at">
      <div class="ln hd"><span class="nm">은퇴할 때 자산<small>${R}세 · 현재 물가</small></span><b class="num big">${won(liq)}</b></div>
      <div class="where" aria-hidden="true">${atRows.map(([, v, c]) => `<i style="flex:${v / liq};background:${c}"></i>`).join('')}</div>
      ${atRows.map(([n, v, c]) => line(n, '', v, {dot: c})).join('')}
      <div class="sep"></div>
      ${line('집', '꺼내 쓰지 않음', houseNow, {cls: 'mute'})}${ar.debtLeft > 0 ? line('남은 빚', '', f(ar.debtLeft), {cls: 'mute', minus: true}) : ''}</section>
    <section class="card per">
      <div class="tabs" id="stg" role="tablist" aria-label="시기">${stages.map((s, i) => `<button type="button" role="tab" data-i="${i}" aria-selected="${i === 0}"><b class="num">${s.a0}~${s.a1}세</b><small>${s.tag}</small></button>`).join('')}</div>
      <div class="per-h"><span>한 달 평균</span><span>현재 물가</span></div>
      <div id="v" role="tabpanel">${V[0]}</div>
    </section>
    <section class="card list">
      <details><summary><span>계산 가정</span><small>수익률 ${Math.round(p.returnRate * 1000) / 10}% · 물가 ${p.inflation * 100}% · ${E.BASE_YEAR}년 세법</small></summary>
        ${G.map(([h, ls]) => `<div class="ag"><h4>${h}</h4><ul>${ls.map(s => `<li>${s}</li>`).join('')}</ul></div>`).join('')}</details>
      <button type="button" class="row" data-toast="엑셀을 내려받았어요"><span>엑셀로 받기</span><small>나이별 숫자</small></button>
    </section>
    <p class="note">추정치예요. 세무·투자 상담이 아니에요.</p>
    <div class="toast" id="toast" role="status"></div>`;
  const css = `.num{font-variant-numeric:tabular-nums}
.card{padding:6px 18px 10px}
.ln{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:52px;font-size:16px;border-top:1px dashed var(--line)}
.ln .nm{display:flex;align-items:center;flex-wrap:wrap;min-width:0}.ln .nm small{flex-basis:100%;font-size:13px;color:var(--sub);margin-top:1px}.ln .dot+*{}
.ln b{font-weight:600;white-space:nowrap}
.dot{flex:none;width:9px;height:9px;border-radius:2px;margin-right:9px}.ln:has(.dot) .nm small{padding-left:18px}
.ln.hd{border-top:0;font-weight:800;min-height:56px}.ln.hd b{font-weight:800;font-size:18px}.ln.hd.tx b{color:var(--bad)}
.ln.hd .nm small{font-weight:400}
.big{font-size:24px!important;letter-spacing:-.02em;color:var(--accent)}
.where{display:flex;gap:2px;height:10px;border-radius:3px;overflow:hidden;margin:2px 0 8px}.where i{display:block;height:100%;min-width:3px}
.sep{border-top:1px solid var(--line);margin-top:0}.at .sep+.ln{border-top:0}
.ln.mute,.ln.mute b{color:var(--sub)}
.tabs{display:flex;gap:6px;overflow-x:auto;margin:10px -18px 0;padding:0 18px 2px;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}
.tabs button{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:52px;padding:8px 14px;border:0;border-radius:12px;background:var(--chip);font:inherit;color:var(--ink);cursor:pointer;text-align:left}
.tabs button b{font-size:15px}.tabs button small{font-size:12px;color:var(--sub)}
.tabs button[aria-selected="true"]{background:var(--ink);color:var(--card)}.tabs button[aria-selected="true"] small{color:inherit;opacity:.7}
.per-h{display:flex;justify-content:space-between;font-size:13px;color:var(--sub);margin:14px 0 6px}
.blk{border-top:1px solid var(--line)}.blk .ln.hd+.ln{border-top:0}
.ldg .where{margin-bottom:4px}
.total span small{display:block;font-size:13px;font-weight:400;color:var(--sub);margin-top:2px}.total{display:flex;padding:8px 0;justify-content:space-between;align-items:center;min-height:60px;border-top:3px double var(--ink);font-weight:800;font-size:17px}.total b{font-size:26px;color:var(--accent);letter-spacing:-.02em}
.ln.gap{border-top:0;margin-top:-6px}.ln.gap,.ln.gap b{color:var(--bad)}.ln.gap b{font-weight:800}
.list{padding:0 18px}
.list summary{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:56px;cursor:pointer;list-style:none;font-size:16px;font-weight:700}.list summary::-webkit-details-marker{display:none}
.list summary small{margin-left:auto;font-size:13px;font-weight:400;color:var(--sub)}.list summary::after{content:"";width:8px;height:8px;border:solid var(--sub);border-width:0 2px 2px 0;transform:rotate(45deg) translateY(-2px);transition:transform .2s}.list details[open] summary::after{transform:translateY(2px) rotate(225deg)}
.ag{border-top:1px dashed var(--line);padding:10px 0 6px}.ag h4{margin:0 0 4px;font-size:14px}.ag ul{margin:0;padding-left:16px;font-size:14px;color:var(--sub);line-height:1.6}
.row{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:56px;padding:0;border:0;border-top:1px solid var(--line);background:none;font:inherit;font-size:16px;font-weight:700;color:var(--ink);cursor:pointer;text-align:left}.row small{font-size:13px;font-weight:400;color:var(--sub)}
.note{font-size:13px;color:var(--sub);margin:4px 6px 0;background:none;padding:0}
.toast{position:fixed;left:50%;bottom:calc(30px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:40;padding:12px 18px;border-radius:12px;background:var(--ink);color:var(--card);font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none}.toast.on{opacity:1}
@media (prefers-reduced-motion: reduce){.list summary::after,.toast{transition:none}}`;
  const js = `const V=${JSON.stringify(V)};const bs=[...document.querySelectorAll('#stg button')];const pick=b=>{document.getElementById('v').innerHTML=V[b.dataset.i];bs.forEach(x=>{x.setAttribute('aria-selected',x===b);x.tabIndex=x===b?0:-1;});};
bs.forEach((b,i)=>{b.tabIndex=i?-1:0;b.onclick=()=>pick(b);b.onkeydown=e=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(d){const n=bs[(i+d+bs.length)%bs.length];n.focus();pick(n);}};});
let tt=0;document.querySelectorAll('[data-toast]').forEach(b=>b.onclick=()=>{const t=document.getElementById('toast');t.textContent=b.dataset.toast;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2000);});`;
  fs.writeFileSync(__dirname + '/retire-detail.html', page('계산 내역', body, css, js));
  // 흐름 맞는지 확인: 들어오는 돈 − 세금 − 빚 − 다시 투자 = 손에 남는 돈
  stages.forEach(s => { const d = s.inSum - s.taxSum - s.debt - s.extra - s.net; if (Math.abs(d) > 1e4 && s.short < 1e4) console.log('흐름 차이', s.a0, Math.round(d)); });
  console.log('stages', stages.map(s => `${s.a0}-${s.a1} ${s.tag} in ${Math.round(s.inSum / 1e4)} tax ${Math.round(s.taxSum / 1e4)} net ${Math.round(s.net / 1e4)} extra ${Math.round(s.extra / 1e4)} short ${Math.round(s.short / 1e4)}`).join('\n'));
}
