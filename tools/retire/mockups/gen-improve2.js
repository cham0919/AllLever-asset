// 계획 개선하기 시안(11/29): 지금 앱 화면(retire-improve-old.html)과 개선안(retire-improve2.html)을 같은 예시로 만든다.
// 개선안 기준: 결과 화면은 이미 "지금 계좌로 할 수 있는 가장 좋은 방법"(optimize)으로 계산된다.
//   → 계획 개선하기는 사용자가 직접 해야 하는 것(계좌 만들기·배우자 명의·배당 줄이기)만 보여 준다.
const fs = require('fs');
const {CSS} = require('./common.js');
const E = require('../../../js/retire.js');
const P = require('./data.js').P();
const R = P.retireAge, plan = P.planAge || 95;
const won = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4;
  return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? ' ' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
const ageT = a => a > plan ? `${plan}세 넘어서` : a + '세';
const page = (title, body, css, js) => `<title>${title}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${CSS}
.wrap{max-width:440px;margin:0 auto;padding:0 16px 40px}
.bar{position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;height:52px;margin:0 -16px 6px;padding:0 16px;background:var(--bg)}
.bar b{font-size:17px}.bar span{width:52px;color:var(--accent);font-size:15px}
.num{font-variant-numeric:tabular-nums}
${css}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>
<div class="wrap"><div class="bar"><span>‹ 뒤로</span><b>계획 개선하기</b><span></span></div>
${body}
</div>
<script>${js}</script>`;

// ═════════ 지금 앱 화면(같은 예시로 재현) ═════════
{
  const im = E.improvements(P), base = E.simulate(P), better = E.simulate(P, null, im.combined.opt);
  const s = im.combined.saving, has = im.list.length > 0 && s > 0, mon = im.measure === 'monthly';
  const lanes = r => { const rows = r.rows.filter(x => x.phase === 'retire' && x.age <= plan);
    const span = f => { const on = rows.filter(f); return on.length ? [on[0].age, on.at(-1).age] : null; };
    const maxPen = Math.max(0, ...rows.map(x => (x.take.pensionIn + x.take.pensionOut) / x.infl));
    const L = [['모아 둔 돈', span(x => x.take.foreign + x.take.kretf + x.take.domestic + x.take.isa + x.take.cash > 0), 'var(--c-stock)', ''],
      ['연금저축·IRP', span(x => x.take.pensionIn + x.take.pensionOut > 0), 'var(--c-pen)', maxPen > 0 ? `한 해 최대 ${won(maxPen)}` : ''],
      ['국민연금', span(x => x.publicPension > 0), 'var(--accent)', '']];
    const X = a => (a - R) / (plan + 1 - R) * 100;
    return L.map(([n, sp, c, note]) => `<div class="lane"><div class="lh"><b>${n}</b><span>${sp ? `${sp[0]}~${sp[1]}세` : '쓰지 않음'}${note ? ' · ' + note : ''}</span></div>
      <div class="lt">${sp ? `<i style="left:${X(sp[0])}%;width:${X(sp[1] + 1) - X(sp[0])}%;background:${c}"></i>` : ''}</div></div>`).join('')
      + `<div class="ax"><span>${R}세</span><span>${Math.round((R + plan) / 2)}</span><span>${plan}세</span></div>`; };
  const taxTypes = r => { const rows = r.rows.filter(x => x.phase === 'retire' && x.age <= plan), sum = k => rows.reduce((t, x) => t + x.tax[k] / x.infl, 0);
    return [['연금저축·IRP 세금', sum('pensionAcct')], ['해외주식 양도세', sum('stock')], ['건강보험료', sum('health')], ['소득세·배당 세금', sum('income') + sum('foreignDivTax')], ['집 보유세', sum('house')], ['ISA 세금', sum('isa')]]
      .filter(x => x[1] > 1e4).sort((a, b) => b[1] - a[1]); };
  const nw = r => E.netWealthAt(r, plan), row3 = (n, a, b) => `<div class="cmp"><span>${n}</span><span class="num">${a}</span><b class="num">${b}</b></div>`;
  const now = `<section class="card"><h3>지금은 이렇게 꺼내요</h3>${lanes(base)}</section>
    <section class="card"><h3>세금이 많이 나오는 곳 <small>${plan}세까지</small></h3>${taxTypes(base).slice(0, 4).map(x => `<div class="li"><span>${x[0]}</span><b class="num">${won(x[1])}</b></div>`).join('')}</section>`;
  const bet = `<section class="card"><h3>개선하면 이렇게 꺼내요</h3>${lanes(better)}</section>
    <section class="card"><h3>바꾸는 것 <small>${mon ? '더 쓸 수 있는 돈' : '더 남는 돈'}</small></h3>${im.list.map(x => `<div class="li ${x.inCombined === false ? 'off' : ''}"><span>${x.title}${x.notes.length ? `<small>${x.notes.join(' · ')}</small>` : ''}</span><b class="num good">+${won(x.saving)}</b></div>`).join('')}
      <div class="li sum"><span>함께 바꾸면</span><b class="num good">+${won(s)}</b></div></section>`;
  const body = `<section class="card"><div class="tl">${mon ? `바꾸면 더 쓸 수 있는 돈 (${plan}세까지)` : `바꾸면 더 남는 돈 (${plan}세, 세금 낸 뒤)`}</div>
      <div class="tv num">${has ? won(s) : '0원'}</div>
      ${has ? `<div class="cmp head"><span></span><span>현재</span><b>개선</b></div>
        ${base.lastAge >= plan && better.lastAge >= plan ? row3(`${plan}세에 남는 돈`, won(nw(base)), won(nw(better))) : ''}
        ${row3('세금·건보료', won(im.base.tax), won(im.combined.tax))}${row3('은퇴 후 매달', won(im.base.monthly), won(im.combined.monthly))}
        ${row3('돈이 버티는 나이', ageT(im.base.lastAge), ageT(im.combined.lastAge))}` : ''}</section>
    <div class="seg2" id="tab"><button type="button" data-v="now" aria-pressed="true">현재</button><button type="button" data-v="bet" aria-pressed="false">개선</button></div>
    <div id="v">${now}</div>
    <button type="button" class="rep"><span><b>개선 레포트 보기</b><small>무엇을, 언제, 어떻게 바꾸는지 차근차근 설명해요</small></span><i>›</i></button>
    <p class="note">${E.BASE_YEAR}년 세법 기준 · 계산 결과일 뿐 추천이 아니에요. 효과는 계좌 수익률을 같게 맞추고 세금 차이만 비교했어요.</p>
    <button type="button" class="btn">개선 방법으로 계산하기</button>`;
  const css = `.card h3{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 10px;font-size:18px}.card h3 small{font-size:14px;font-weight:400;color:var(--sub)}
.tl{font-size:14px;color:var(--sub)}.tv{font-size:32px;font-weight:800;color:var(--c-pen);margin:4px 0 12px}
.cmp{display:grid;grid-template-columns:1fr auto auto;gap:14px;align-items:center;min-height:44px;border-top:1px solid var(--line);font-size:15px}.cmp span:first-child{color:var(--sub)}.cmp b{color:var(--c-pen)}.cmp.head{border:0;min-height:28px;font-size:13px;color:var(--sub)}
.seg2{display:flex;gap:4px;padding:4px;border-radius:12px;background:var(--chip);margin-bottom:14px}.seg2 button{flex:1;height:40px;border:0;border-radius:9px;background:none;font:inherit;font-size:15px;font-weight:700;color:var(--sub);cursor:pointer}.seg2 button[aria-pressed="true"]{background:var(--card);color:var(--ink)}
.lane{margin-bottom:12px}.lh{display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px}.lh span{color:var(--sub)}.lt{position:relative;height:14px;border-radius:7px;background:var(--chip)}.lt i{position:absolute;top:0;bottom:0;border-radius:7px}
.ax{display:flex;justify-content:space-between;font-size:12px;color:var(--sub)}
.li{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:52px;border-top:1px solid var(--line);font-size:16px}.li span small{display:block;font-size:13px;color:var(--sub)}.li.sum{border-top:1.5px solid var(--ink);font-weight:800}.li.off{opacity:.5}.good{color:var(--c-pen)}
.rep{display:flex;align-items:center;width:100%;gap:10px;padding:18px;border:0;border-radius:20px;background:var(--accent);color:#fff;text-align:left;margin-bottom:12px;font:inherit;cursor:pointer}.rep span{flex:1}.rep b{display:block;font-size:17px}.rep small{display:block;font-size:14px;opacity:.85;margin-top:3px}.rep i{font-style:normal;font-size:20px}
.note{font-size:14px;color:var(--sub);margin:0 6px 12px;line-height:1.6}
.btn{width:100%;height:54px;border:0;border-radius:16px;background:var(--accent);color:#fff;font:inherit;font-size:17px;font-weight:700;cursor:pointer}`;
  const js = `const V={now:${JSON.stringify(now)},bet:${JSON.stringify(bet)}};document.querySelectorAll('#tab button').forEach(b=>b.onclick=()=>{document.getElementById('v').innerHTML=V[b.dataset.v];document.querySelectorAll('#tab button').forEach(x=>x.setAttribute('aria-pressed',x===b));});`;
  fs.writeFileSync(__dirname + '/retire-improve-old.html', page('계획 개선하기 (지금)', body, css, js));
  console.log('old', im.list.map(x => x.id + ' ' + Math.round(x.saving / 1e4)).join(', '), '합', Math.round(s / 1e4));
}

const ageN = a => a > plan ? `${plan}세 이후` : a + '세';
// ═════════ 개선안 ═════════
function buildNew(P, file) {
  // 비교는 입력한 종목별 수익률 그대로(11/29 결정). 엔진이 계좌 안 최적 방법을 고를 때만 수익률을 같게 맞춰 비교한다
  const baseOpt = E.optimize(P), U = o => o;
  const b = E.simulate(P, null, baseOpt), bU = E.simulate(P, null, U(baseOpt));
  const mon = true,   // 11/29 결정: 모두 월 생활비 기준(같으면 잔여 자산)
   _short = bU.lastAge < plan, years = plan - R + 1, baseM = E.sustainableMonthly(P, baseOpt), baseMU = E.sustainableMonthly(P, U(baseOpt));
  const eff = o => E.netWealthAt(E.simulate(P, null, U(o)), plan) - E.netWealthAt(bU, plan);   // 계획 나이 잔여 자산 차이
  // 이미 결과에 들어 있는 것(지금 가진 계좌 안에서 엔진이 고른 방법)
  const APPLIED = {pensionEarly: '연금 수령 한도(연 1,500만원)까지 인출', pensionLast: '연금계좌 마지막 인출',
    harvest: '해외주식 비과세 한도 매도·재매수', fillPension: '연금저축·IRP 세액공제 한도 납입', openIsa: 'ISA 연 2,000만원 납입'};
  const applied = Object.keys(baseOpt).filter(k => baseOpt[k] && APPLIED[k]);
  // 직접 해야 하는 것: 엔진 improvements2(계좌 만들기·배우자 명의) + 배당 줄이기(금융소득 1,000만원 넘는 해가 있을 때)
  const im2 = E.improvements2(P);
  const NAME = {giftToSpouse: '해외주식 배우자 증여', divMix: '보유 종목 배당 비중 조정', openIsa: 'ISA 개설 · 만기 시 연금계좌 이전', fillPension: '연금저축·IRP 개설 · 연 900만원 납입'};
  const cands = im2.list.map(x => ({id: x.id, title: NAME[x.id] || x.title, opt: x.opt}));
  const dmA = E.divMixAdvice(P, baseOpt);
  if (dmA.best) { const o = dmA.best.opt; cands.push({id: 'divMix', title: NAME.divMix, opt: o, dm: dmA.best}); }
  const taxOf = o => E.taxAll(E.simulate(P, null, U(o)), plan), tax0 = taxOf(baseOpt);   // 오늘부터 계획 나이까지 세금·건보료 전체(현재 물가)   // 대표 숫자: 은퇴 후 계획 나이까지 해마다 내는 세금·건보료 합(오늘 돈 가치, 마지막에 한꺼번에 찾는 세금은 뺌)
  const items = cands.map(c => ({...c, t: tax0 - taxOf(c.opt), v: eff(c.opt), m: E.sustainableMonthly(P, U(c.opt)) - baseMU, r: E.simulate(P, null, c.opt)})).filter(x => (x.m > 1000 || (x.m > -1000 && x.v > 1e6)) && x.r.lastAge >= b.lastAge).sort((a, c) => c.m - a.m || c.v - a.v);   // 결과가 좋아지는 것만, 큰 순서
  const allOpt = Object.assign(E.optimize(P, Object.fromEntries(items.filter(x => x.id !== 'divMix').map(x => [x.id, true]))), items.some(x => x.id === 'divMix') ? {divMix: (d => ({n: d.n, x: d.x.map(v => v != null ? v : d.x.find(w => w != null))}))(items.find(x => x.id === 'divMix').opt.divMix)} : {}), all = E.simulate(P, null, allOpt);
  const allV = eff(allOpt), allM = E.sustainableMonthly(P, U(allOpt)) - baseMU, allT = tax0 - taxOf(allOpt);
  const pm = v => (v < 0 ? '−' : '+') + won(Math.abs(v));
  const gift = b.params.persons.length === 2;
  // 펼치면 보이는 것: 두 숫자 비교 · 할 일 · 확인할 것 (짧게, 명사형)
  const pc = v => Math.round(v * 100) + '%';
  const DETAIL = {
    divMix: () => ({why: ['배당주 비중', pc(dmA.best.cur.find(v => v != null)), pc(dmA.best.x.find(v => v != null))], todo: [], check: []}),
    giftToSpouse: () => ({why: ['비과세 한도', '연 250만원', '부부 500만원'], pair: [['비과세 이익 · 지금', '한 해 250만원'], ['부부 각자', '한 해 500만원']],
      todo: [[`${R - 1}세까지`, '해외주식 절반 배우자 증여'], ['은퇴 후 매년', '부부 각자 비과세 한도만큼 매도 후 재매수']],
      check: ['배우자 증여공제 10년 6억원까지', '받은 뒤 1년 안에 팔면 처음 산 가격으로 세금 계산']}),
    noDividend: () => ({why: ['건보료 반영 소득', '배당 전액', '매도차익 0원'], pair: [['배당', '건보료·종합과세에 포함'], ['판 이익', '건보료에 안 들어감']],
      todo: [[`${R}세 전에`, '배당이 많은 종목을 배당이 적은 종목으로 나눠서 교체'], ['은퇴 후', '필요한 만큼 팔아서 쓰기']],
      check: ['이자·배당 한 해 1,000만원 넘으면 건보료 소득에 전부 포함', '바꿀 때 판 이익에 양도세 22%(한 해 250만원 공제)']}),
    openIsa: () => ({why: ['ISA 안 이익 세율', '15.4%', '0~9.9%'], pair: [['일반 계좌 이익', '15.4%'], ['ISA 이익', '0~9.9%']], todo: [['지금', '증권사 앱에서 ISA(중개형) 만들기'], ['3년마다', '만기 때 연금계좌로 옮기기']],
      check: ['해외주식은 국내 상장 해외지수 ETF로', '최근 3년 금융소득 종합과세 대상이면 가입 불가']}),
    fillPension: () => ({why: ['세액공제', '0원', '연 119만~149만원'], pair: [['한 해 900만원 넣으면', '돌려받는 세금'], ['13.2~16.5%', won(9e6 * 0.132) + '~']], todo: [['지금', '연금저축·IRP 만들기'], ['해마다', '900만원까지 넣기']],
      check: ['55세 전에 꺼내면 돌려받은 세금을 16.5%로 다시 냄']})};
  const unit = mon ? '월 생활비' : `${plan}세 잔여 자산`;
  const val = x => mon ? x.m : x.v;
  // ── 자세히 보기: 방법 하나를 왜·얼마나·어떻게로 (개선 레포트를 방법마다 나눔) ──
  const TNM = {pensionAcct: '연금저축·IRP 세금', income: '종합소득세', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '4대보험', health: '건강보험료', house: '재산세·종부세'};
  const bandsOf = o => { const r = E.simulate(P, null, U(o)), out = [];
    for (let a = R; a <= plan; a += 5) { const ys = r.rows.filter(x => x.phase === 'retire' && x.age >= a && x.age < Math.min(a + 5, plan + 1)); out.push({a, v: ys.reduce((t, x) => t + x.taxTotal / x.infl, 0) / ys.length}); }
    const by = {}; r.rows.filter(x => x.phase === 'retire' && x.age <= plan).forEach(x => Object.entries(x.tax).forEach(([k, v]) => { if (TNM[k]) by[k] = (by[k] || 0) + v / x.infl; })); return {out, by}; };
  // 절세 효과 카드(공통): 5년마다 세금 막대 · 바뀌는 세금 종류 · 합계
  const effCard = (x, extra) => { const A = bandsOf(baseOpt), B = bandsOf(x.opt), mx = Math.max(...A.out.map(y => y.v), ...B.out.map(y => y.v), 1);
    const ch = Object.keys(TNM).map(k => [k, (B.by[k] || 0) - (A.by[k] || 0)]).filter(([, d]) => Math.abs(d) >= 1e5).sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])).slice(0, 5).sort((a, c) => a[1] - c[1]);
    return `<section class="card mo"><h3>절세 효과</h3><div class="lg"><span><i class="k0"></i>현재</span><span><i class="k1"></i>적용 후</span><small>연평균 세금·건보료(은퇴 후)</small></div>
      <div class="bars" role="img" aria-label="5년마다 한 해 세금·건보료 비교">${A.out.map((y, j) => `<div class="bg"><div class="bb"><i class="k0" style="height:${y.v / mx * 100}%"></i><i class="k1" style="height:${B.out[j].v / mx * 100}%"></i></div><small>${y.a}세</small></div>`).join('')}</div>
      ${ch.map(([k, d]) => `<div class="ln2"><span>${TNM[k]}</span><b class="num ${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${won(Math.abs(d))}</b></div>`).join('')}${extra || ''}
      <div class="ln2 tot"><span>오늘~${plan}세 합계</span><b class="num ${x.t >= 0 ? 'good' : 'bad'}">${pm(-x.t)}</b></div></section>`; };
  const MORE = {
    fillPension: x => { const ref = E.simulate(P, null, x.opt).rows.filter(y => y.phase === 'work').reduce((t, y) => t + (y.refund || 0) / y.infl, 0);
      return `<section class="card mo"><h3>절세 원리</h3>
        <div class="ln2"><span>세액공제</span><b class="num">0원 → <em class="good">연 119만~149만원</em></b></div>
        <p>연금저축·IRP에 넣은 돈은 연 900만원(연금저축은 600만원)까지 13.2%를 세액공제로 돌려받아요. 총급여 5,500만원 이하(사업소득이 있으면 종합소득금액 4,500만원 이하)면 16.5%예요.</p>
        <p>계좌 안에서는 배당·매매차익에 세금이 없고, 55세 이후 연금으로 받을 때 연 1,500만원까지 3.3~5.5%만 내요.</p></section>
      ${effCard(x, ref >= 1e4 ? `<div class="ln2"><span>은퇴 전 세액공제 환급<small>합계</small></span><b class="num good">−${won(ref)}</b></div>` : '')}
      <section class="card mo"><h3>진행 순서</h3><ol class="steps">
        <li><b>지금</b><span>증권사 앱에서 연금저축계좌 개설(근로·사업소득이 있으면 IRP도)</span></li>
        <li><b>매년</b><span>연금저축 600만원 + IRP 300만원까지 납입, 계좌 안에서 ETF 매수</span></li>
        <li><b>연말정산·종합소득세 신고</b><span>세액공제 받기 · 환급금은 다시 투자</span></li>
        <li><b>55세 이후</b><span>연 1,500만원 이내로 연금 수령</span></li></ol></section>
      <section class="card mo"><h3>유의사항</h3><ul class="ck">
        <li>55세 전에 해지하면 세액공제 받은 돈과 수익에 16.5%(기타소득세)를 내요</li>
        <li>세액공제는 근로·사업소득이 있을 때만 받아요</li>
        <li>연금으로 연 1,500만원을 넘게 받으면 16.5% 분리과세나 종합과세 중 고르게 돼요</li></ul>
        <p class="law">근거: 소득세법 제59조의3(연금계좌 세액공제), 제64조의4·제129조(연금소득 과세)</p></section>`; },
    openIsa: x => `<section class="card mo"><h3>절세 원리</h3>
        <div class="ln2"><span>ISA 안 이익 세율</span><b class="num">15.4% → <em class="good">0~9.9%</em></b></div>
        <p>ISA에서 번 이익은 200만원(서민형 400만원)까지 비과세이고, 넘는 이익도 9.9% 분리과세예요. 일반 계좌는 15.4%예요.</p>
        <p>3년 만기 후 연금계좌로 옮기면 옮긴 돈의 10%(300만원까지)를 더 세액공제 받아요.</p></section>
      ${effCard(x)}
      <section class="card mo"><h3>진행 순서</h3><ol class="steps">
        <li><b>지금</b><span>증권사 앱에서 중개형 ISA 개설</span></li>
        <li><b>매년</b><span>연 2,000만원까지 납입, 국내 상장 해외지수 ETF 등 매수</span></li>
        <li><b>3년마다</b><span>만기 금액을 연금계좌로 이전하고 새 ISA 개설</span></li></ol></section>
      <section class="card mo"><h3>유의사항</h3><ul class="ck">
        <li>3년 안에 해지하면 비과세 혜택이 사라져요</li>
        <li>해외주식은 직접 담을 수 없어서 국내 상장 해외지수 ETF로 담아요</li>
        <li>최근 3년 안에 금융소득 종합과세 대상이었다면 가입할 수 없어요</li></ul>
        <p class="law">근거: 조세특례제한법 제91조의18, 소득세법 제59조의3</p></section>`,
    divMix: x => {
      const d = x.dm, i = d.x.findIndex(v => v != null), from = d.cur[i], to = d.x[i], down = to < from;
      const A = bandsOf(baseOpt), B = bandsOf(x.opt), mx = Math.max(...A.out.map(y => y.v), ...B.out.map(y => y.v), 1);
      const ch = Object.keys(TNM).map(k => [k, (B.by[k] || 0) - (A.by[k] || 0)]).filter(([, dd]) => Math.abs(dd) >= 1e5).sort((a, c) => a[1] - c[1]).slice(0, 4);
      const stocks = P.accounts.filter(a => /주식|ETF/.test(a.kind) && (!a.owner || a.owner === '나' || i === 1)).reduce((t, a) => t + a.balance, 0);
      const perYear = Math.abs(to - from) * stocks / d.n;
      return `<section class="card mo"><h3>절세 원리</h3>
        <div class="ln2"><span>배당주 비중</span><b class="num">${pc(from)} → <em class="good">${pc(to)}</em></b></div>
        <p>배당은 받을 때마다 세금(해외 15%, 국내 15.4%)이 붙고, 금융소득이 연 1,000만원을 넘으면 건강보험료에, 2,000만원을 넘으면 종합과세에 반영돼요. 매도는 이익에만 양도세가 붙고, 해외주식은 1인당 연 250만원까지 비과세예요.</p>
        ${(() => { const hs = P.accounts.flatMap(q => q.holdings || []), avgR = f => { const g = hs.filter(f), w = g.reduce((t, h) => t + h.w, 0); return w ? g.reduce((t, h) => t + h.w * h.rate, 0) / w : null; };
          const rg = avgR(h => h.div < 0.02), rd = avgR(h => h.div >= 0.02);
          return rg != null && rd != null && Math.abs(rg - rd) >= 0.005 ? `<p>입력한 수익률이 성장주 ${Math.round(rg * 1000) / 10}%, 배당주 ${Math.round(rd * 1000) / 10}%라서, ${(rg > rd) === down ? '수익률이 높은 쪽 비중이 늘어 잔여 자산도 함께 늘어요.' : '수익률이 낮은 쪽으로 옮기지만 세금이 더 많이 줄어요.'}</p>` : ''; })()}
        <p>${down ? '배당주 비중을 줄이고 부족한 생활비를 매도로 마련하면, 해마다 붙던 배당 세금과 건보료가 줄어요.' : '배당주 비중을 늘리면 매도 양도세(22%)보다 낮은 배당 세율로 생활비를 마련할 수 있어요.'}</p></section>
      <section class="card mo"><h3>절세 효과</h3><div class="lg"><span><i class="k0"></i>현재</span><span><i class="k1"></i>적용 후</span><small>연평균 세금·건보료</small></div>
        <div class="bars" role="img" aria-label="5년마다 한 해 세금·건보료 비교">${A.out.map((y, j) => `<div class="bg"><div class="bb"><i class="k0" style="height:${y.v / mx * 100}%"></i><i class="k1" style="height:${B.out[j].v / mx * 100}%"></i></div><small>${y.a}세</small></div>`).join('')}</div>
        ${ch.map(([k, dd]) => `<div class="ln2"><span>${TNM[k]}</span><b class="num ${dd < 0 ? 'good' : 'bad'}">${dd < 0 ? '−' : '+'}${won(Math.abs(dd))}</b></div>`).join('')}
        ${d.convTax >= 1e4 ? `<div class="ln2"><span>비중 교체 양도세<small>은퇴 전 ${d.n}년</small></span><b class="num bad">+${won(d.convTax)}</b></div>` : ''}
        <div class="ln2 tot"><span>오늘~${plan}세 합계</span><b class="num ${x.t >= 0 ? 'good' : 'bad'}">${pm(-x.t)}</b></div></section>
      <section class="card mo"><h3>진행 순서</h3><ol class="steps">
        <li><b>지금부터 ${d.n}년 동안 매년</b><span>${down ? '배당주를 매도해 성장주로' : '성장주를 매도해 배당주로'} 약 ${won(perYear)}씩 교체(해외주식은 연 250만원 비과세 한도 안에서)</span></li>
        <li><b>저축할 때</b><span>새로 넣는 돈도 배당주 ${pc(to)} 비중으로 매수</span></li>
        <li><b>은퇴 후</b><span>${down ? '배당으로 부족한 생활비는 성장주를 매도해 마련' : '배당을 먼저 쓰고 부족한 만큼만 매도'}</span></li></ol></section>
      <section class="card mo"><h3>유의사항</h3><ul class="ck">
        <li>입력한 종목별 수익률·배당률로 계산했어요</li>
        <li>교체할 때 매도 이익에 양도세가 붙어요(해외주식 22%, 국내상장 해외ETF 15.4%)</li>
        <li>실제 배당률·수익률은 달라질 수 있어요</li></ul>
        <p class="law">근거: 소득세법 제14조(금융소득 종합과세), 제94조·제103조·제104조(해외주식 양도), 국민건강보험법 시행령 제41조</p></section>`; },
    giftToSpouse: x => {
      const A = bandsOf(baseOpt), B = bandsOf(x.opt), mx = Math.max(...A.out.map(y => y.v), ...B.out.map(y => y.v), 1);
      const ch = Object.keys(TNM).map(k => [k, (B.by[k] || 0) - (A.by[k] || 0)]).filter(([, d]) => Math.abs(d) >= 1e5).sort((a, b) => a[1] - b[1]).slice(0, 4);
      return `<section class="card mo"><h3>절세 원리</h3>
        <div class="ln2"><span>비과세 한도</span><b class="num">연 250만원 → <em class="good">부부 500만원</em></b></div>
        <p>해외주식 양도차익은 1인당 연 250만원까지 비과세예요. 절반을 배우자에게 증여하면 부부가 각각 공제받아 연 500만원까지 비과세로 매도할 수 있어요.</p>
        <p>증여일 평가액이 배우자의 취득가액이 돼서, 증여 전까지 생긴 평가이익에는 양도세가 붙지 않아요.</p></section>
      <section class="card mo"><h3>절세 효과</h3><div class="lg"><span><i class="k0"></i>현재</span><span><i class="k1"></i>적용 후</span><small>연평균 세금·건보료</small></div>
        <div class="bars" role="img" aria-label="5년마다 한 해 세금·건보료 비교">${A.out.map((y, j) => `<div class="bg"><div class="bb"><i class="k0" style="height:${y.v / mx * 100}%"></i><i class="k1" style="height:${B.out[j].v / mx * 100}%"></i></div><small>${y.a}세</small></div>`).join('')}</div>
        ${ch.map(([k, d]) => `<div class="ln2"><span>${TNM[k]}</span><b class="num ${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${won(Math.abs(d))}</b></div>`).join('')}
        <div class="ln2 tot"><span>${plan}세까지 합계</span><b class="num good">−${won(x.t)}</b></div>${(A.by.pensionAcct || 0) - (B.by.pensionAcct || 0) >= 1e6 ? '<p>매도 시 양도세가 줄어 주식 매도를 늘리고 연금계좌 인출을 줄여요. 그래서 연금소득세도 함께 줄어요.</p>' : ''}</section>
      <section class="card mo"><h3>진행 순서</h3><ol class="steps">
        <li><b>${R - 1}세까지</b><span>해외주식 절반을 배우자 계좌로 증여(계좌 대체)</span></li>
        <li><b>증여한 달 말일부터 3개월 안</b><span>홈택스 증여세 신고. 배우자 공제 6억원(10년 합산) 이내면 납부세액 0원, 신고 내역이 배우자 취득가액 증빙이 돼요</span></li>
        <li><b>증여일부터 1년</b><span>증여받은 주식 매도 금지(이월과세)</span></li>
        <li><b>은퇴 후 매년</b><span>부부 각자 비과세 한도(250만원)만큼 매도 후 재매수</span></li></ol></section>
      <section class="card mo"><h3>유의사항</h3><ul class="ck">
        <li>배우자 증여재산공제는 10년 합산 6억원이에요. 이전 증여분도 합산해요</li>
        <li>증여 후 1년 안에 팔면 이월과세가 적용돼 증여자의 취득가액으로 양도세를 계산해요(2025년 증여분부터)</li>
        <li>증여한 주식은 배우자 소유 재산이 돼요</li></ul>
        <p class="law">근거: 상속세 및 증여세법 제53조·제68조, 소득세법 제97조의2</p></section>`; }
  };
  const item = (x, i) => { const d = DETAIL[x.id](); return `<div class="it">
      <button type="button" class="ih" aria-expanded="false" aria-controls="d${i}"><span>${x.title}</span><b class="num">${pm(val(x))}</b><i aria-hidden="true"></i></button>
      <div class="id" id="d${i}" hidden>
        ${d.why ? `<div class="ln2"><span>${d.why[0]}</span><b class="num">${d.why[1]} → <em class="good">${d.why[2]}</em></b></div>` : ''}
        ${MORE[x.id] ? '' : `<div class="sub">할 일</div>${d.todo.map(([w, t]) => `<div class="td"><span class="num">${w}</span><span>${t}</span></div>`).join('')}<div class="sub">확인할 것</div><ul>${d.check.map(c => `<li>${c}</li>`).join('')}</ul>`}
        <div class="fx"><span>세금·건보료</span><b class="num">${pm(-x.t)}</b></div>${Math.abs(x.v) < 1e4 && x.r.lastAge !== b.lastAge ? `<div class="fx"><span>자산 소진 시점</span><b>${ageN(b.lastAge)} → ${ageN(x.r.lastAge)}</b></div>` : `<div class="fx"><span>${plan}세 잔여 자산</span><b class="num">${pm(x.v)}</b></div>`}${MORE[x.id] ? `<button type="button" class="more" data-more="${x.id}">상세 보기<i aria-hidden="true">›</i></button>` : ''}
      </div></div>`; };
  // 한쪽만 가진 사람: 안내만(상품을 고르지 않음)
  // 한쪽만 가진 사람: 방법과 같은 줄 모양, 오른쪽에 "참고"(효과 숫자 없음 · 상품을 고르지 않음)
  const hintItem = (h, i) => { const g = h.kind === 'growthOnly';
    const now = g ? [['보유 종목', '성장주 100%'], ['은퇴 후 양도세', `연평균 ${won(h.stockTaxYearly)}`]]
      : [['보유 종목', '배당주 100%'], ['은퇴 후 이자·배당', `연평균 ${won(h.finYearly)}`], ...(h.overYears ? [['건보료 반영', `${h.overYears}년 · 연평균 ${won(h.healthYearly)}`]] : [])];
    const after = g ? [['배당 연 1,000만원까지', '세율 15~15.4%'], ['건보료 반영', '없음'], ['매도 양도세', '그만큼 감소']]
      : [['매도 이익', '건보료 반영 없음'], ['해외주식 매도 이익', '연 250만원 비과세'], ['배당 건보료·세금', '그만큼 감소']];
    return `<div class="it hintit"><button type="button" class="ih" aria-expanded="false" aria-controls="h${i}"><span>${g ? '배당주 일부 편입' : '성장주 일부 편입'}</span><small class="tag">계산 전</small><i aria-hidden="true"></i></button>
      <div class="id" id="h${i}" hidden>
        <div class="sub">지금</div>${now.map(([k, v]) => `<div class="ln2"><span>${k}</span><b class="num">${v}</b></div>`).join('')}
        <div class="sub">${g ? '생활비 일부를 배당으로 받으면' : '생활비 일부를 매도로 마련하면'}</div>${after.map(([k, v]) => `<div class="ln2"><span>${k}</span><b class="num">${v}</b></div>`).join('')}
        <p class="hp">${g ? '배당주' : '성장주'}를 보유 종목에 입력하면 가장 좋은 비중과 효과를 계산해요.</p></div></div>`; };
  const hintHtml = dmA.hint.map(hintItem).join('');
  const moreHtml = Object.fromEntries(items.filter(x => MORE[x.id]).map(x => [x.id, {t: x.title, h: MORE[x.id](x)}]));
  const body = `<div id="main"><section class="card top">
      <div class="ln"><span>개선 효과</span><small>${unit}</small></div>
      <div class="big num">${pm(mon ? allM : allV)}</div>
      <div class="ln2"><span>세금·건보료 <small>오늘~${plan}세</small></span><b class="num">${pm(-allT)}</b></div><div class="ln2"><span>${mon ? `${plan}세 잔여 자산` : '월 생활비'}</span><b class="num">${pm(mon ? allV : allM)}</b></div><div class="ln2"><span>자산 소진 시점</span><b>${ageN(b.lastAge)}${all.lastAge !== b.lastAge ? ` → ${ageN(all.lastAge)}` : ''}</b></div>
    </section>
    <section class="card list"><h3>개선 방법</h3>${items.length || hintHtml ? items.map(item).join('') + hintHtml : '<p class="none">지금 계획에서 더 좋아지는 방법이 없어요.</p>'}</section>
    <section class="card list done"><h3>결과에 이미 적용된 방법</h3>${applied.map(k => `<div class="ap"><span>${APPLIED[k]}</span></div>`).join('')}</section>
    <p class="note">추정치예요. 세무·투자 상담이 아니에요.</p>
    <button type="button" class="btn" data-toast="개선 방법을 적용해 다시 계산했어요">개선 방법 적용하기</button>
    </div><div id="more" hidden><div id="mb"></div></div>
    <div class="toast" id="toast" role="status"></div>`;
  const css = `.card{padding:18px}.card h3{margin:0 0 4px;font-size:17px}
.top .ln{display:flex;justify-content:space-between;align-items:baseline;font-size:16px;font-weight:700}.top .ln small{font-size:13px;font-weight:400;color:var(--sub)}
.big{font-size:34px;font-weight:800;letter-spacing:-.02em;color:var(--c-pen);margin:2px 0 12px}
.two{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--line)}.two div{padding:12px 0 2px}.two div+div{padding-left:14px;border-left:1px dashed var(--line)}
.two small{display:block;font-size:13px;color:var(--sub)}.two b{display:block;font-size:17px;margin-top:4px}
.it{border-top:1px solid var(--line)}.list h3+.it{border-top:0}
.ih{display:flex;align-items:center;gap:10px;width:100%;min-height:60px;padding:8px 0;border:0;background:none;font:inherit;font-size:16px;font-weight:600;color:var(--ink);text-align:left;cursor:pointer}
.ih span{flex:1}.ih b{color:var(--c-pen);font-weight:800;white-space:nowrap}
.ih i{flex:none;width:8px;height:8px;border:solid var(--sub);border-width:0 2px 2px 0;transform:rotate(45deg);margin:0 2px 4px 2px;transition:transform .2s}.ih[aria-expanded="true"] i{transform:rotate(225deg);margin:4px 2px 0}
.id{padding:0 0 14px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px}.pair div{padding:10px 12px;border-radius:12px;background:var(--bg)}.pair small{display:block;font-size:12px;color:var(--sub)}.pair b{display:block;font-size:15px;margin-top:3px}.pair .to b{color:var(--c-pen)}
.sub{font-size:13px;font-weight:700;color:var(--sub);margin:12px 0 2px}
.td{display:grid;grid-template-columns:76px 1fr;gap:8px;min-height:36px;align-items:center;font-size:15px;border-top:1px dashed var(--line)}.td span:first-child{color:var(--sub);font-size:14px}
.id ul{margin:2px 0 0;padding-left:18px;font-size:14px;color:var(--sub);line-height:1.6}
.fx{display:flex;justify-content:space-between;align-items:center;min-height:44px;border-top:1px dashed var(--line);font-size:14px;color:var(--sub)}.fx b{color:var(--ink)}
.done .ap{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:52px;border-top:1px dashed var(--line);font-size:15px}.done h3+.ap{border-top:0}.ap small{flex:none;font-size:13px;color:var(--sub)}
.note{font-size:13px;color:var(--sub);margin:0 6px 12px;padding:0;background:none}.none{margin:8px 0 4px;font-size:15px;color:var(--sub)}.bar b{max-width:calc(100% - 120px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hp{margin:10px 0 0;font-size:14px;color:var(--sub);line-height:1.55}.hintit .sub{margin-top:12px}.ih .tag{flex:none;font-size:13px;font-weight:600;color:var(--sub)}.hint p{margin:6px 0 2px;font-size:15px;line-height:1.65}.ln2 span small{font-size:12px;color:var(--sub);margin-left:4px}
.ln2 em{font-style:normal;font-weight:800}.ln2 b{white-space:nowrap}.ln2{gap:10px}.top .ln2:first-of-type{border-top:1px solid var(--line)}.top .big{margin-bottom:8px}.id .ln2:first-child{border-top:1px dashed var(--line)}.fx{font-size:15px!important}
.btn{width:100%;height:54px;border:0;border-radius:16px;background:var(--accent);color:#fff;font:inherit;font-size:17px;font-weight:700;cursor:pointer}
.toast{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:40;padding:12px 18px;border-radius:12px;background:var(--ink);color:var(--card);font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none}.toast.on{opacity:1}
.more{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:52px;margin-top:6px;padding:0;border:0;border-top:1px solid var(--line);background:none;font:inherit;font-size:15px;font-weight:700;color:var(--ink);cursor:pointer}.more i{font-style:normal;color:var(--sub);font-size:18px}
#mback{border:0;background:none;font:inherit;font-size:15px;color:var(--accent);cursor:pointer;padding:6px 0;width:auto;white-space:nowrap}
#mt{margin:10px 4px 14px;font-size:22px;line-height:1.35;letter-spacing:-.01em}
.mo h3{margin:0 0 6px;font-size:16px}.mo:first-child{margin-top:4px}.mo p{margin:10px 0 0;font-size:15px;line-height:1.65;color:var(--ink)}
.lg{display:flex;gap:12px;align-items:center;font-size:13px;color:var(--sub);margin-bottom:8px}.lg small{margin-left:auto}.lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.k0{background:var(--faint)}.k1{background:var(--c-pen)}
.bars{display:flex;gap:6px;align-items:flex-end;height:130px;margin-bottom:8px}.bg{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%}.bb{flex:1;width:100%;display:flex;gap:2px;align-items:flex-end}.bb i{flex:1;border-radius:3px 3px 0 0;min-height:2px}.bg small{font-size:11px;color:var(--sub)}
.ln2{display:flex;justify-content:space-between;align-items:center;min-height:44px;border-top:1px dashed var(--line);font-size:15px}.ln2.tot{border-top:1px solid var(--ink);font-weight:800;font-size:16px}.good{color:var(--c-pen)}.bad{color:var(--bad)}
.steps{margin:0;padding:0;list-style:none;counter-reset:s}.steps li{position:relative;padding:10px 0 10px 34px;border-top:1px dashed var(--line);counter-increment:s}.steps li:first-child{border-top:0}
.steps li::before{content:counter(s);position:absolute;left:0;top:11px;width:22px;height:22px;border-radius:50%;background:var(--ink);color:var(--card);font-size:13px;font-weight:800;display:grid;place-items:center}
.steps b{display:block;font-size:14px;color:var(--sub);font-weight:700}.steps span{display:block;font-size:15px;line-height:1.55;margin-top:2px}
.ck{margin:0;padding-left:18px;font-size:15px;line-height:1.65}.law{font-size:13px!important;color:var(--sub)!important}
@media (prefers-reduced-motion: reduce){.ih i,.toast{transition:none}}`;
  const js = `document.querySelectorAll('.ih').forEach(h=>h.onclick=()=>{const o=h.getAttribute('aria-expanded')==='true';h.setAttribute('aria-expanded',!o);document.getElementById(h.getAttribute('aria-controls')).hidden=o;});
let tt=0;document.querySelectorAll('[data-toast]').forEach(b=>b.onclick=()=>{const t=document.getElementById('toast');t.textContent=b.dataset.toast;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2000);});
const f=document.querySelector('.ih');if(f)f.click();
const M=${JSON.stringify(moreHtml)},main=document.getElementById('main'),mo=document.getElementById('more');let back=0;
document.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>{const m=M[b.dataset.more];document.getElementById('mb').innerHTML=m.h;back=scrollY;main.hidden=true;mo.hidden=false;bar.children[0].innerHTML='<button type="button" id="mback">‹ 뒤로</button>';bar.children[1].textContent=m.t;scrollTo(0,0);const k=document.getElementById('mback');k.onclick=close;k.focus();});
const bar=document.querySelector('.bar'),close=()=>{mo.hidden=true;main.hidden=false;bar.children[0].textContent='‹ 뒤로';bar.children[1].textContent='계획 개선하기';scrollTo(0,back);};`;
  fs.writeFileSync(__dirname + '/' + file, page('계획 개선하기', body, css, js));
  console.log('new mon', mon, 'applied', applied.join(','), '| items', items.map(x => `${x.id} t${Math.round(x.t / 1e4)} v${Math.round(x.v / 1e4)} m${Math.round(x.m / 1e4)}`).join(', '), '| all t', Math.round(allT / 1e4), 'v', Math.round(allV / 1e4), 'm', Math.round(allM / 1e4), 'last', b.lastAge, all.lastAge);
}
buildNew(P, 'retire-improve2.html');
const only = d => { const q = JSON.parse(JSON.stringify(P)); q.accounts.forEach(a => { if (a.holdings) a.holdings = [{w: 100, rate: d ? 0.06 : 0.08, div: d ? 0.035 : 0.006}]; }); return q; };
buildNew(only(false), 'retire-improve2-growth.html');
buildNew(only(true), 'retire-improve2-div.html');
const noPen = () => { const q = JSON.parse(JSON.stringify(P)); q.accounts = q.accounts.filter(a => !/IRP|연금/.test(a.kind)); return q; };
buildNew(noPen(), 'retire-improve2-nopen.html');
