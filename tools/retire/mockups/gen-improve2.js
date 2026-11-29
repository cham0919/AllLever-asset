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

// ═════════ 개선안 ═════════
const CAT = {pages: {}, where: {}};   // 경우 모음: 방법별 상세 보기(처음 나온 예시에서)
function buildNew(P, file, label) {
  const plan = P.planAge || 95, R = Math.max(P.retireAge, P.baseYear - P.birthYear);   // 예시마다(검토 M5)
  const ageN = a => a >= plan ? `${plan}세 이후` : (a + 1) + '세';   // 자산 소진 시점 = 돈이 모자라기 시작하는 나이(lastAge + 1, 검토 M13)
  // 비교는 입력한 종목별 수익률 그대로(11/29 결정). 엔진이 계좌 안 최적 방법을 고를 때만 수익률을 같게 맞춰 비교한다
  const baseOpt = E.optimize(P), U = o => o;
  const b = E.simulate(P, null, baseOpt), bU = E.simulate(P, null, U(baseOpt));
  const mon = true,   // 11/29 결정: 모두 월 생활비 기준(같으면 잔여 자산)
   _short = bU.lastAge < plan, years = plan - R + 1, baseM = E.sustainableMonthly(P, baseOpt), baseMU = E.sustainableMonthly(P, U(baseOpt));
  const eff = o => E.netWealthAt(E.simulate(P, null, U(o)), plan) - E.netWealthAt(bU, plan);   // 계획 나이 잔여 자산 차이
  const pm = v => { const a = Math.abs(v); if (a < 500) return '변화 없음'; return (v < 0 ? '−' : '+') + (a < 1e4 ? Math.round(a / 1e3) + '천원' : won(a)); }, pc = v => Math.round(v * 100) + '%';   // 1만원 미만은 천원 단위(검토 M16)
  const unit = '월 생활비', val = x => x.m;
  // ═══ 방법 목록(11/29): 계획 개선하기에 나올 수 있는 모든 경우를 한곳에 ═══
  //  kind: 'new' 직접 해야 하는 것 · 'auto' 엔진이 결과에 넣는 것(지금 계좌 안) · 'hint' 계산 전 안내(한쪽 종목만 보유)
  //  each: name(이름), why(펼친 칸 첫 줄 [이름표, 지금, 바꾸면]), principle(절세 원리 문단), steps(진행 순서 [언제, 할 일]), caution(유의사항), law(근거)
  const M = {
    giftToSpouse: {kind: 'new', name: '해외주식 배우자 증여',
      why: () => ['비과세 한도', '연 250만원', '부부 500만원'],
      principle: () => ['해외주식 양도차익은 1인당 연 250만원까지 비과세예요. 절반을 배우자에게 증여하면 부부가 각각 공제받아 연 500만원까지 비과세로 매도할 수 있어요.',
        '증여일 평가액이 배우자의 취득가액이 돼서, 증여 전까지 생긴 평가이익에는 양도세가 붙지 않아요.'],
      steps: () => [[`${R - 1}세까지`, '해외주식 절반을 배우자 계좌로 증여(계좌 대체)'], ['증여한 달 말일부터 3개월 안', '홈택스 증여세 신고. 배우자 공제 6억원(10년 합산) 이내면 납부세액 0원, 신고 내역이 배우자 취득가액 증빙이 돼요'],
        ['증여일부터 1년', '증여받은 주식 매도 금지(이월과세)'], ['은퇴 후 매년', '부부 각자 비과세 한도(250만원)만큼 매도 후 재매수']],
      caution: ['배우자 증여재산공제는 10년 합산 6억원이에요. 이전 증여분도 합산해요', '증여 후 1년 안에 팔면 이월과세가 적용돼 증여자의 취득가액으로 양도세를 계산해요(2025년 증여분부터)', '증여한 주식은 배우자 소유 재산이 돼요'],
      law: '상속세 및 증여세법 제53조·제68조, 소득세법 제97조의2'},
    divMix: {kind: 'new', name: '보유 종목 배당 비중 조정', label: ['조정 원리', '조정 효과'],
      why: x => { const i = x.dm.x.findIndex(v => v != null); return ['배당주 비중', pc(x.dm.cur[i]), pc(x.dm.x[i])]; },
      principle: x => { const d = x.dm, i = d.x.findIndex(v => v != null), down = d.x[i] < d.cur[i];
        const hs = P.accounts.filter(q => /주식|ETF/.test(q.kind)).flatMap(q => q.holdings || []), avgR = f => { const g = hs.filter(f), w = g.reduce((t, h) => t + h.w, 0); return w ? g.reduce((t, h) => t + h.w * h.rate, 0) / w : null; };
        const rg = avgR(h => (h.div || 0) < 0.02), rd = avgR(h => (h.div || 0) >= 0.02);
        return ['배당은 받을 때마다 세금(해외 15%, 국내 15.4%)이 붙고, 금융소득이 연 1,000만원을 넘으면 건강보험료에, 2,000만원을 넘으면 종합과세에 반영돼요. 매도는 이익에만 양도세가 붙고, 해외주식은 1인당 연 250만원까지 비과세예요.',
          ...(rg != null && rd != null && Math.abs(rg - rd) >= 0.005 ? [`입력한 수익률이 성장주 ${Math.round(rg * 1000) / 10}%, 배당주 ${Math.round(rd * 1000) / 10}%라서, ${(rg > rd) === down ? '수익률이 높은 쪽 비중이 늘어 잔여 자산도 함께 늘어요.' : '수익률이 낮은 쪽으로 옮기지만 세금이 더 많이 줄어요.'}`] : []),
          down ? '배당주 비중을 줄이고 부족한 생활비를 매도로 마련하면, 해마다 붙던 배당 세금과 건보료가 줄어요.' : '배당주 비중을 늘리면 매도 양도세(22%)보다 낮은 배당 세율로 생활비를 마련할 수 있어요.']; },
      steps: x => { const d = x.dm, i = d.x.findIndex(v => v != null), from = d.cur[i], to = d.x[i], down = to < from;
        const stocks = P.accounts.filter(a => /주식|ETF/.test(a.kind) && (i === 1 ? a.owner === '배우자' : (!a.owner || a.owner === '나'))).reduce((t, a) => t + a.balance, 0);
        return [[`지금부터 ${d.n}년 동안 매년`, `${down ? '배당주를 매도해 성장주로' : '성장주를 매도해 배당주로'} 약 ${won(Math.abs(to - from) * stocks / d.n)}씩 교체. 해외주식은 매도 이익 중 연 250만원까지 비과세, 넘는 이익은 22%`],
          ['저축할 때', `새로 넣는 돈도 배당주 ${pc(to)} 비중으로 매수`], ['은퇴 후', down ? '배당으로 부족한 생활비는 성장주를 매도해 마련' : '배당을 먼저 쓰고 부족한 만큼만 매도']]; },
      extra: x => x.dm.convTax >= 1e4 ? [[`비중 교체 양도세 <small>${P.retireAge <= P.baseYear - P.birthYear ? (x.dm.n > 1 ? `올해부터 ${x.dm.n}년` : '올해') : `은퇴 전 ${x.dm.n}년`}</small>`, x.dm.convTax]] : [],
      caution: ['입력한 종목별 수익률·배당률로 계산했어요. 비중이 0%나 100%로 나오면 세금보다 입력한 수익률 차이가 결과를 크게 좌우한 거예요', '교체할 때 매도 이익에 양도세가 붙어요(해외주식은 1인당 연 250만원 넘는 이익에 22%, 국내상장 해외ETF는 이익 전체에 15.4%)', '실제 배당률·수익률은 달라질 수 있어요'],
      law: '소득세법 제14조(금융소득 종합과세), 제94조·제103조·제104조(해외주식 양도), 국민건강보험법 시행령 제41조'},
    fillPension: {kind: 'new', name: '연금저축·IRP 개설 · 연 900만원 납입', nameAuto: '연금저축·IRP 세액공제 한도 납입',
      why: () => ['세액공제', '0원', '연 119만~149만원'],
      principle: () => ['연금저축·IRP에 넣은 돈은 연 900만원(연금저축은 600만원)까지 13.2%를 세액공제로 돌려받아요. 총급여 5,500만원 이하(사업소득이 있으면 종합소득금액 4,500만원 이하)면 16.5%예요.',
        '계좌 안에서는 배당·매매차익에 세금이 없고, 55세 이후 연금으로 받을 때 연 1,500만원까지 3.3~5.5%만 내요.'],
      steps: x => [...(x.auto ? [] : [['지금', '증권사 앱에서 연금저축계좌 개설(근로·사업소득이 있으면 IRP도)']]), ['매년', '연금저축 600만원 + IRP 300만원까지 납입, 계좌 안에서 ETF 매수'],
        ['연말정산·종합소득세 신고', '세액공제 받기 · 환급금은 다시 투자'], ['55세 이후', '연 1,500만원 이내로 연금 수령']],
      extra: x => { const ref = E.simulate(P, null, x.opt).rows.filter(y => y.phase === 'work').reduce((t, y) => t + (y.refund || 0) / y.infl, 0) - (x.offOpt ? E.simulate(P, null, x.offOpt).rows.filter(y => y.phase === 'work').reduce((t, y) => t + (y.refund || 0) / y.infl, 0) : 0);
        return ref >= 1e4 ? [['은퇴 전 세액공제 환급 <small>합계</small>', -ref]] : []; },
      caution: ['55세 전에 해지하면 세액공제 받은 돈과 수익에 16.5%(기타소득세)를 내요', '세액공제는 근로·사업소득이 있을 때만 받아요', '연금으로 연 1,500만원을 넘게 받으면 16.5% 분리과세나 종합과세 중 고르게 돼요'],
      law: '소득세법 제59조의3(연금계좌 세액공제), 제64조의4·제129조(연금소득 과세)'},
    openIsa: {kind: 'new', name: 'ISA 개설 · 만기 시 연금계좌 이전', nameAuto: 'ISA 연 2,000만원 납입 · 만기 시 연금계좌 이전',
      why: () => ['ISA 안 이익 세율', '15.4%', '0~9.9%'],
      principle: () => ['ISA에서 번 이익은 200만원(서민형 400만원)까지 비과세이고, 넘는 이익도 9.9% 분리과세예요. 일반 계좌는 15.4%예요.', '3년 만기 후 연금계좌로 옮기면 옮긴 돈의 10%(300만원까지)를 더 세액공제 받아요.'],
      steps: x => [...(x.auto ? [] : [['지금', '증권사 앱에서 중개형 ISA 개설']]), ['매년', '연 2,000만원까지 납입, 국내 상장 해외지수 ETF 등 매수'], ['3년마다', '만기 금액을 연금계좌로 이전하고 새 ISA 개설']],
      caution: ['3년 안에 해지하면 비과세 혜택이 사라져요', '해외주식은 직접 담을 수 없어서 국내 상장 해외지수 ETF로 담아요', '최근 3년 안에 금융소득 종합과세 대상이었다면 가입할 수 없어요'],
      law: '조세특례제한법 제91조의18, 소득세법 제59조의3'},
    harvest: {kind: 'auto', name: '해외주식 비과세 한도 매도·재매수',
      why: () => ['비과세 정리 이익', '0원', '1인당 연 250만원'],
      principle: () => ['해외주식 양도차익은 1인당 연 250만원까지 비과세예요. 이 한도는 그해에 쓰지 않으면 사라져요.', '이익이 250만원쯤 되도록 매도하고 바로 다시 사면 취득가액이 올라가서, 나중에 팔 때 낼 양도세가 줄어요.'],
      steps: () => [['매년 연말', '해외주식 이익이 250만원쯤 되도록 매도 후 바로 재매수'], ['은퇴 후', '생활비로 판 이익이 250만원보다 적으면 남은 한도만큼 정리']],
      caution: ['환율과 수수료에 따라 실제 이익이 달라져요', '국내 상장 해외 ETF는 매매차익이 배당소득이라 해당하지 않아요'],
      law: '소득세법 제103조(양도소득 기본공제)'},
    pensionEarly: {kind: 'auto', name: '연금 수령 한도(연 1,500만원)까지 인출',
      why: () => ['연금계좌 인출 세율', '나중에 16.5%', '연 1,500만원까지 3.3~5.5%'],
      principle: () => ['연금저축·IRP는 1인당 연 1,500만원까지 연금으로 받으면 나이에 따라 3.3~5.5%만 내요(70세 미만 5.5%, 80세 미만 4.4%, 80세 이상 3.3%).', '생활비가 부족하지 않아도 매년 이 한도를 채워 꺼내 두면, 나중에 한 해에 많이 꺼내 16.5%나 종합과세를 내는 일을 줄여요. 쓰고 남은 돈은 다시 투자해요.'],
      steps: () => [[`${Math.max(55, R)}세`, '연금 수령 신청, 연 1,500만원으로'], ['매년', '쓰고 남은 돈은 일반 계좌에 다시 투자']],
      caution: ['연 1,500만원은 1인당 한도예요(부부면 각자)', '연금 수령 한도(평가액 ÷ (11 − 연차) × 120%)를 넘으면 연금외수령으로 16.5%를 내요'],
      law: '소득세법 제20조의3·제64조의4, 시행령 제40조의2'},
    pensionLast: {kind: 'auto', name: '연금계좌 마지막 인출',
      why: () => ['연금계좌 인출 순서', '먼저', '마지막'],
      principle: () => ['연금저축·IRP는 계좌 안에서 배당·매매차익에 세금이 없어서, 오래 둘수록 세금 없이 불어나요.', '다른 계좌를 먼저 쓰고 연금계좌를 마지막에 꺼내면 그만큼 오래 불어나요.'],
      steps: () => [['은퇴 후', '현금·일반 계좌를 먼저 쓰고, 연금계좌는 나중에 꺼내기']],
      caution: ['한 해에 연 1,500만원을 넘게 꺼내면 16.5%나 종합과세가 붙어요'],
      law: '소득세법 제20조의3·제64조의4'}
  };
  const HINT = {
    growthOnly: {name: '배당주 일부 편입',
      rows: h => [['지금', [['보유 종목', '성장주 100%'], ['은퇴 후 양도세', `연평균 ${won(h.stockTaxYearly)}`]]],
        ['생활비 일부를 배당으로 받으면', [['배당 연 1,000만원까지', '세율 15~15.4%'], ['건보료 반영', '없음'], ['매도 양도세', '그만큼 감소']]]],
      note: '배당주를 보유 종목에 입력하면 가장 좋은 비중과 효과를 계산해요.',
      principle: () => ['해외주식을 팔면 이익에서 연 250만원을 뺀 나머지에 22%가 붙어요. 배당은 연 2,000만원까지 15%(국내 15.4%) 원천징수로 끝나고, 1,000만원까지는 건강보험료에도 반영되지 않아요.', '생활비 일부를 배당으로 받으면 매도 양도세를 줄일 수 있어요. 다만 배당주의 수익률이 성장주보다 낮으면 효과가 줄어요.'],
      caution: ['종목 추천이 아니에요. 갖고 있지 않은 종목은 계산하지 않아요', '배당이 연 1,000만원을 넘으면 건강보험료에, 2,000만원을 넘으면 종합과세에 반영돼요'],
      law: '소득세법 제14조·제103조·제104조, 국민건강보험법 시행령 제41조'},
    divOnly: {name: '성장주 일부 편입',
      rows: h => [['지금', [['보유 종목', '배당주 100%'], ['은퇴 후 이자·배당', `연평균 ${won(h.finYearly)}`], ...(h.overYears ? [['건보료 반영', `${h.overYears}년 · 연평균 ${won(h.healthYearly)}`]] : [])]],
        ['생활비 일부를 매도로 마련하면', [['매도 이익', '건보료 반영 없음'], ['해외주식 매도 이익', '연 250만원 비과세'], ['배당 건보료·세금', '그만큼 감소']]]],
      note: '성장주를 보유 종목에 입력하면 가장 좋은 비중과 효과를 계산해요.',
      principle: () => ['배당은 받을 때마다 세금이 붙고, 금융소득이 연 1,000만원을 넘으면 전액이 건강보험료에, 2,000만원을 넘으면 종합과세에 반영돼요.', '매도로 생활비를 마련하면 이익에만 양도세가 붙고 건강보험료에는 반영되지 않아요. 해외주식은 1인당 연 250만원까지 비과세예요.'],
      caution: ['종목 추천이 아니에요. 갖고 있지 않은 종목은 계산하지 않아요', '종목을 바꿀 때 판 이익에 세금이 붙을 수 있어요'],
      law: '소득세법 제14조·제103조·제104조, 국민건강보험법 시행령 제41조'}
  };
  // ── 방법 고르기 ──
  const appliedIds = Object.keys(baseOpt).filter(k => baseOpt[k] && M[k]);
  const im2 = E.improvements2(P);
  const cands = im2.list.filter(x => M[x.id]).map(x => ({id: x.id, title: M[x.id].name, opt: x.opt}));
  const dmA = E.divMixAdvice(P, baseOpt);
  if (dmA.best) cands.push({id: 'divMix', title: M.divMix.name, opt: dmA.best.opt, dm: dmA.best});
  const taxOf = o => E.taxAll(E.simulate(P, null, U(o)), plan), tax0 = taxOf(baseOpt);   // 오늘부터 계획 나이까지 세금·건보료 전체(현재 물가)
  const measure = (o, ref) => ({t: taxOf(ref) - taxOf(o), v: E.netWealthAt(E.simulate(P, null, o), plan) - E.netWealthAt(E.simulate(P, null, ref), plan), m: E.sustainableMonthly(P, o) - E.sustainableMonthly(P, ref), r: E.simulate(P, null, o), r0: E.simulate(P, null, ref)});
  const items = cands.map(c => ({...c, ...measure(c.opt, baseOpt)})).filter(x => (x.m > 1000 || (x.m > -1000 && x.v > 1e6)) && x.r.lastAge >= b.lastAge).sort((a, c) => c.m - a.m || c.v - a.v);   // 결과가 좋아지는 것만, 큰 순서
  // 이미 적용된 방법: 그 방법을 뺐을 때와 비교한 효과
  const autos = appliedIds.map(k => { const off = Object.assign({}, baseOpt); delete off[k]; return {id: k, auto: true, title: M[k].nameAuto || M[k].name, opt: baseOpt, offOpt: off, ...measure(baseOpt, off)}; });
  const IA = E.improveAll(P, items.map(x => x.id)), allOpt = IA.opt, all = E.simulate(P, null, allOpt);   // 함께 하면: 좋아질 때만 하나씩 더함
  items.forEach(x => { x.skip = IA.skipped.includes(x.id); });
  const allV = eff(allOpt), allM = E.sustainableMonthly(P, U(allOpt)) - baseMU, allT = tax0 - taxOf(allOpt);
  // ── 상세 보기(모든 방법 같은 구조): 절세 원리 · 절세 효과 · 진행 순서 · 유의사항 ──
  const TNM = {pensionAcct: '연금저축·IRP 세금', income: '종합소득세', foreignDivTax: '해외 배당 세금', stock: '해외주식 양도세', isa: 'ISA 세금', rent: '월세 소득세', social: '4대보험', health: '건강보험료', house: '재산세·종부세'};
  const bandsOf = o => { const r = E.simulate(P, null, U(o)), out = [];
    for (let a = R; a <= plan; a += 5) { const ys = r.rows.filter(x => x.phase === 'retire' && x.age >= a && x.age < Math.min(a + 5, plan + 1)); out.push({a, v: ys.length ? ys.reduce((t, x) => t + x.taxTotal / x.infl, 0) / ys.length : 0}); }
    const by = {}; r.rows.filter(x => x.phase === 'retire' && x.age <= plan).forEach(x => Object.entries(x.tax).forEach(([k, v]) => { if (TNM[k]) by[k] = (by[k] || 0) + v / x.infl; })); return {out, by}; };
  const effCard = x => { const A = bandsOf(x.offOpt || baseOpt), B = bandsOf(x.opt), mx = Math.max(...A.out.map(y => y.v), ...B.out.map(y => y.v), 1);
    const ch = Object.keys(TNM).map(k => [k, (B.by[k] || 0) - (A.by[k] || 0)]).filter(([, d]) => Math.abs(d) >= 1e5).sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])).slice(0, 5).sort((a, c) => a[1] - c[1]);
    const extra = M[x.id].extra ? M[x.id].extra(x) : [];
    const pen = (A.by.pensionAcct || 0) - (B.by.pensionAcct || 0) >= 1e6 && x.id === 'giftToSpouse';
    return `<section class="card mo"><h3>${M[x.id].label ? M[x.id].label[1] : '절세 효과'}</h3><div class="lg"><span><i class="k0"></i>${x.auto ? '이 방법 없이' : '현재'}</span><span><i class="k1"></i>${x.auto ? '지금 결과' : '적용 후'}</span><small>연평균 세금·건보료(은퇴 후)</small></div>
      <div class="bars" role="img" aria-label="5년마다 한 해 세금·건보료 비교">${A.out.map((y, j) => `<div class="bg"><div class="bb"><i class="k0" style="height:${y.v / mx * 100}%"></i><i class="k1" style="height:${B.out[j].v / mx * 100}%"></i></div><small>${y.a}세</small></div>`).join('')}</div>
      ${ch.map(([k, d]) => `<div class="ln2"><span>${TNM[k]}</span><b class="num ${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${won(Math.abs(d))}</b></div>`).join('')}
      ${extra.map(([k, d]) => `<div class="ln2"><span>${k}</span><b class="num ${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${won(Math.abs(d))}</b></div>`).join('')}
      <div class="ln2 tot"><span>오늘~${plan}세 합계</span><b class="num ${x.t >= 0 ? 'good' : 'bad'}">${pm(-x.t)}</b></div>
      ${pen ? '<p>매도 시 양도세가 줄어 주식 매도를 늘리고 연금계좌 인출을 줄여요. 그래서 연금소득세도 함께 줄어요.</p>' : ''}</section>`; };
  const detailPage = (m, x, why) => `<section class="card mo"><h3>${m.label ? m.label[0] : '절세 원리'}</h3>
      ${why ? `<div class="ln2"><span>${why[0]}</span><b class="num">${why[1]} → <em class="good">${why[2]}</em></b></div>` : ''}${m.principle(x).map(t => `<p>${t}</p>`).join('')}</section>
    ${x && x.opt ? effCard(x) : ''}
    ${m.steps ? `<section class="card mo"><h3>진행 순서</h3><ol class="steps">${m.steps(x).map(([w, t]) => `<li><b>${w}</b><span>${t}</span></li>`).join('')}</ol></section>` : ''}
    <section class="card mo"><h3>유의사항</h3><ul class="ck">${m.caution.map(c => `<li>${c}</li>`).join('')}</ul><p class="law">근거: ${m.law}</p></section>`;
  // ── 목록 줄 ──
  const fxRows = x => `<div class="fx"><span>세금·건보료</span><b class="num">${pm(-x.t)}</b></div>${Math.abs(x.v) < 1e4 && x.r.lastAge !== x.r0.lastAge ? `<div class="fx"><span>자산 소진 시점</span><b>${ageN(x.r0.lastAge)} → ${ageN(x.r.lastAge)}</b></div>` : `<div class="fx"><span>${plan}세 잔여 자산 <small>생활비 ${won(P.spendMonthly)} 기준</small></span><b class="num">${pm(x.v)}</b></div>`}`;
  const whyRow = w => w ? `<div class="ln2"><span>${w[0]}</span><b class="num">${w[1]} → <em class="good">${w[2]}</em></b></div>` : '';
  const moreBtn = key => `<button type="button" class="more" data-more="${key}">상세 보기<i aria-hidden="true">›</i></button>`;
  const item = (x, i) => `<div class="it"><button type="button" class="ih" aria-expanded="false" aria-controls="d${i}"><span>${x.title}</span><b class="num">${pm(val(x))}</b><i aria-hidden="true"></i></button>
      <div class="id" id="d${i}" hidden>${whyRow(M[x.id].why(x))}${fxRows(x)}${x.skip ? '<p class="hp">다른 방법과 함께 하면 효과가 줄어 개선 효과 합계에서는 뺐어요.</p>' : ''}${moreBtn(x.id)}</div></div>`;
  const autoItem = (x, i) => `<div class="it"><button type="button" class="ih" aria-expanded="false" aria-controls="a${i}"><span>${x.title}</span><small class="tag">${x.m > 1000 ? '월 ' + pm(x.m) : '적용 중'}</small><i aria-hidden="true"></i></button>
      <div class="id" id="a${i}" hidden>${whyRow(M[x.id].why(x))}${fxRows(x)}${moreBtn('auto_' + x.id)}</div></div>`;
  const hintItem = (h, i) => { const H = HINT[h.kind];
    return `<div class="it hintit"><button type="button" class="ih" aria-expanded="false" aria-controls="h${i}"><span>${H.name}</span><small class="tag">계산 전</small><i aria-hidden="true"></i></button>
      <div class="id" id="h${i}" hidden>${H.rows(h).map(([t, rs]) => `<div class="sub">${t}</div>${rs.map(([k, v]) => `<div class="ln2"><span>${k}</span><b class="num">${v}</b></div>`).join('')}`).join('')}
        <p class="hp">${H.note}</p>${moreBtn('hint_' + h.kind)}</div></div>`; };
  const hintHtml = dmA.hint.map(hintItem).join('');
  CAT.reg = {M, HINT, detailPage};
  const moreHtml = Object.assign({},
    Object.fromEntries(items.map(x => [x.id, {t: x.title, h: detailPage(M[x.id], x, M[x.id].why(x))}])),
    Object.fromEntries(autos.map(x => ['auto_' + x.id, {t: x.title, h: detailPage(M[x.id], x, M[x.id].why(x))}])),
    Object.fromEntries(dmA.hint.map(h => ['hint_' + h.kind, {t: HINT[h.kind].name, h: detailPage(HINT[h.kind], null, null)}])));
  const body = `<div id="main"><section class="card top">
      <div class="ln"><span>개선 효과</span><small>${unit} · 함께 하면</small></div>
      <div class="big num">${pm(mon ? allM : allV)}</div>
      <div class="ln2"><span>세금·건보료 <small>오늘~${plan}세</small></span><b class="num">${pm(-allT)}</b></div><div class="ln2"><span>${mon ? `${plan}세 잔여 자산` : '월 생활비'}</span><b class="num">${pm(mon ? allV : allM)}</b></div><div class="ln2"><span>자산 소진 시점</span><b>${ageN(b.lastAge)}${all.lastAge !== b.lastAge ? ` → ${ageN(all.lastAge)}` : ''}</b></div>
    </section>
    <section class="card list"><h3>개선 방법</h3>${items.length || hintHtml ? items.map(item).join('') + hintHtml : '<p class="none">지금 계획에서 더 좋아지는 방법이 없어요.</p>'}</section>
    ${autos.length ? `<section class="card list done"><h3>결과에 이미 적용된 방법</h3>${autos.map(autoItem).join('')}</section>` : ''}
    <p class="note">개선 효과는 방법을 함께 할 때의 값이라, 겹치는 효과 때문에 방법별 숫자의 합과 달라요. 추정치예요. 세무·투자 상담이 아니에요.</p>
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
  Object.entries(moreHtml).forEach(([k, v]) => { if (!CAT.pages[k]) { CAT.pages[k] = v; CAT.where[k] = label || file; } });
  CAT.css = css;
  fs.writeFileSync(__dirname + '/' + file, page('계획 개선하기', body, css, js));
  console.log(file, 'applied', appliedIds.join(','), '| items', items.map(x => `${x.id} t${Math.round(x.t / 1e4)} v${Math.round(x.v / 1e4)} m${Math.round(x.m / 1e4)}`).join(', '), '| all t', Math.round(allT / 1e4), 'v', Math.round(allV / 1e4), 'm', Math.round(allM / 1e4), 'last', b.lastAge, all.lastAge);
}
const clone = () => JSON.parse(JSON.stringify(P));
const only = d => { const q = clone(); q.accounts.forEach(a => { if (a.holdings && /주식|ETF/.test(a.kind)) a.holdings = [{w: 100, rate: d ? 0.06 : 0.08, div: d ? 0.035 : 0.006}]; }); return q; };
const noAcc = re => { const q = clone(); q.accounts = q.accounts.filter(a => !re.test(a.kind)); return q; };
const single = () => { const q = clone(); delete q.spouse; q.accounts = q.accounts.filter(a => a.owner !== '배우자').map(a => ({...a, owner: undefined, share: undefined})); q.workAfter = []; return q; };
const retired = () => { const q = clone(); q.birthYear = 1966; q.retireAge = 60; q.annualSaving = 0; q.salary = 0; q.debt = 0; q.annualRepay = 0; q.severance = null; if (q.spouse) { q.spouse.birthYear = 1968; q.spouse.bizIncome = 0; } q.workAfter = []; return q; };
const EX = [
  ['retire-improve2.html', '부부 · 성장주+배당주', P],
  ['retire-improve2-growth.html', '성장주만', only(false)],
  ['retire-improve2-div.html', '배당주만', only(true)],
  ['retire-improve2-nopen.html', '연금계좌 없음', noAcc(/IRP|연금/)],
  ['retire-improve2-noacct.html', '연금계좌·ISA 없음', noAcc(/IRP|연금|ISA/)],
  ['retire-improve2-single.html', '혼자', single()],
  ['retire-improve2-retired.html', '이미 은퇴', retired()]];
EX.forEach(([f, l, q]) => buildNew(q, f, l));
// 경우 모음: 계획 개선하기에 나올 수 있는 모든 방법과 상세 보기(예시에 안 나온 방법은 효과 없이 원리·순서·유의사항만)
{
  const {M, HINT, detailPage} = CAT.reg;
  const KIND = {new: '직접 해야 하는 것', auto: '결과에 이미 적용', hint: '계산 전 안내'};
  const rows = [...Object.entries(M).flatMap(([k, m]) => [...(m.kind === 'new' ? [[k, m.name, 'new', m]] : []), ...(m.kind === 'auto' || m.nameAuto ? [['auto_' + k, m.nameAuto || m.name, 'auto', m]] : [])]),
    ...Object.entries(HINT).map(([k, h]) => ['hint_' + k, h.name, 'hint', h])];
  const body = `<p class="cat-h">계획 개선하기에 나올 수 있는 모든 경우예요. 줄을 누르면 상세 보기가 열려요.</p>
    ${['new', 'auto', 'hint'].map(kd => `<section class="card list"><h3>${KIND[kd]}</h3>${rows.filter(r => r[2] === kd).map(([key, name]) => `<button type="button" class="more" data-cat="${key}"><span>${name}<small>${CAT.where[key] ? '예시: ' + CAT.where[key] : '예시에 안 나옴 · 원리만'}</small></span><i aria-hidden="true">›</i></button>`).join('')}</section>`).join('')}
    <div id="more" hidden><div id="mb"></div></div>`;
  const pages = Object.fromEntries(rows.map(([key, name, kd, m]) => [key, {t: name, h: CAT.pages[key] ? CAT.pages[key].h : (() => { try { return detailPage(m, {auto: kd === 'auto', dm: {x: [0], cur: [0], n: 1}}, null); } catch (e) { return '<p>준비 중</p>'; } })()}]));
  const js = `const M=${JSON.stringify(pages)},bar=document.querySelector('.bar'),list=[...document.querySelectorAll('.list,.cat-h')],mo=document.getElementById('more');
document.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{const m=M[b.dataset.cat];document.getElementById('mb').innerHTML=m.h;list.forEach(e=>e.hidden=true);mo.hidden=false;bar.children[0].innerHTML='<button type="button" id="mback">‹ 뒤로</button>';bar.children[1].textContent=m.t;scrollTo(0,0);document.getElementById('mback').onclick=()=>{mo.hidden=true;list.forEach(e=>e.hidden=false);bar.children[0].textContent='‹ 뒤로';bar.children[1].textContent='계획 개선하기';};});`;
  fs.writeFileSync(__dirname + '/retire-improve2-all.html', page('계획 개선하기 경우 모음', body, CAT.css + '.cat-h{font-size:14px;color:var(--sub);margin:4px 6px 12px}.more{text-align:left}.more span{display:block;flex:1}.more span small{display:block;font-size:12px;font-weight:400;color:var(--sub);margin-top:2px}', js));
}
