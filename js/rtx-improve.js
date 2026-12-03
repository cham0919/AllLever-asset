// 은퇴 설계: 계획 개선하기(11/29 시안). 직접 해야 하는 것 · 결과에 이미 적용된 방법 · 계산 전 안내, 방법마다 상세 보기.
// 원본 파일(12/3부터 직접 고쳐요). 처음엔 시안 tools/retire/mockups에서 옮겼지만 앱에서 고친 내용이 많아 생성기는 쓰지 않아요.
// 세법 숫자는 문구에 직접 쓰지 말고 TX.이름(js/tax-text.js), 계산에는 TXN.이름을 써요.
// 무거운 계산(방법 찾기·최대 월 생활비)은 Web Worker에서 해요.
'use strict';
function rtxImproveOpen(){
  return rtxOpen('improve', ROOT => {
    ROOT.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="iBack">‹ 뒤로</button><b>계획 개선하기</b><span></span></div><div id="iBody"><section class="card"><p class="fine">방법을 찾는 중…</p></section></div></div><div class="toast" id="toast" role="status"></div>`;
    ROOT.querySelector('#iBack').onclick = rtxBack;
    rtxImproveBuild(ROOT).catch(() => { const b = ROOT.querySelector('#iBody'); if (b) b.innerHTML = '<section class="card"><p class="fine">계산하지 못했어요</p></section>'; });
  });
}
async function rtxImproveBuild(ROOT){
  const N = await rtxPlanNow(); if (!N || !ROOT.isConnected) return;
  const P = N.p, baseOpt = N.opt, baseMax = N.max;
  // 같은 방법 조합으로 여러 번 계산하지 않게 결과를 기억해요(휴대폰에서 이 화면이 느렸던 원인)
  const SIM = new Map(), E = Object.assign({}, Retire, {simulate: (p, a, o) => { if (p !== P || a) return Retire.simulate(p, a, o);
    const k = JSON.stringify(o || null); if (!SIM.has(k)) SIM.set(k, Retire.simulate(p, a, o)); return SIM.get(k); }});
  const [W, WO] = await Promise.all([rtxCalc('improve', P, baseOpt), rtxCalc('without', P, baseOpt)]);
  const allMax = await rtxCalc('monthly', P, W.A.opt);
  if (!ROOT.isConnected) return;
  const plan = P.planAge || 100, R = Math.max(P.retireAge, P.baseYear - P.birthYear);
  const won = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4;
    return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
  const ageN = a => a >= plan ? `${plan}세 이후` : (a + 1) + '세';   // 자산 소진 시점 = 돈이 모자라기 시작하는 나이(lastAge + 1, 검토 M13)
  const U = o => o, b = E.simulate(P, null, baseOpt), bU = b;
  const pm = v => { const a = Math.abs(v); if (a < 500) return '변화 없음'; return (v < 0 ? '−' : '+') + (a < 1e4 ? Math.round(a / 1e3) + '천원' : won(a)); }, pc = v => Math.round(v * 100) + '%';
  const unit = '월 생활비', val = x => x.m;
  // 연금저축·IRP: 실제로 넣을 수 있는 돈(매년 모으는 돈까지, 한 사람 900만원)과 그때 받는 세액공제로 보여요
  // (예전엔 '연 900만원 납입 · 연 119만~149만원'이 고정 문구라 매년 180만원 모으는 사람에게도 그렇게 보였어요)
  const penN = [P, P.spouse].filter(q => q && (q.salary > 0 || q.biz > 0)).length || 1, penPut = Math.min(P.annualSaving || 0, TXN.penLimit * penN), penFull = penPut >= TXN.penLimit * penN;
  const penName = () => penFull || !penPut ? `연금저축·IRP 개설 · 연 ${TX.penLimit} 납입` : `매년 모으는 ${won(penPut)}을 연금저축·IRP로`;
  const penRef = x => { try { const w = o => E.simulate(P, null, o).rows.filter(y => y.phase === 'work'), on = w(x.opt), off = x.offOpt ? w(x.offOpt) : [];
    const sum = L => L.reduce((t, y) => t + (y.refund || 0) / y.infl, 0); return on.length ? (sum(on) - sum(off)) / on.length : 0; } catch (e) { return 0; } };
  const M = {
    giftToSpouse: {kind: 'new', name: '해외주식 배우자 증여',
      why: () => ['비과세 한도', `연 ${TX.stockBase}`, `부부 ${TX.stockBase2}`],
      principle: () => [`해외주식 양도차익은 1인당 연 ${TX.stockBase}까지 비과세예요. 절반을 배우자에게 증여하면 부부가 각각 공제받아 연 ${TX.stockBase2}까지 비과세로 매도할 수 있어요.`,
        '증여일 평가액이 배우자의 취득가액이 돼서, 증여 전까지 생긴 평가이익에는 양도세가 붙지 않아요.'],
      steps: () => [[`${R - 1}세까지`, '해외주식 절반을 배우자 계좌로 증여(계좌 대체)'], ['증여한 달 말일부터 3개월 안', `홈택스 증여세 신고. 배우자 공제 ${TX.gift}(${TX.giftYears} 합산) 이내면 납부세액 0원, 신고 내역이 배우자 취득가액 증빙이 돼요`],
        ['증여일부터 1년', '증여받은 주식 매도 금지(이월과세)'], ['은퇴 후 매년', `부부 각자 비과세 한도(${TX.stockBase})만큼 매도 후 재매수`]],
      caution: [`배우자 증여재산공제는 ${TX.giftYears} 합산 ${TX.gift}이에요. 이전 증여분도 합산해요`, '증여 후 1년 안에 팔면 이월과세가 적용돼 증여자의 취득가액으로 양도세를 계산해요(2025년 증여분부터)', '증여한 주식은 배우자 소유 재산이 돼요'],
      law: '상속세 및 증여세법 제53조·제68조, 소득세법 제97조의2'},
    divMix: {kind: 'new', name: '보유 종목 배당 비중 조정', label: ['조정 원리', '조정 효과'],
      why: x => { const i = x.dm.x.findIndex(v => v != null); return ['배당주 비중', pc(x.dm.cur[i]), pc(x.dm.x[i])]; },
      principle: x => { const d = x.dm, i = d.x.findIndex(v => v != null), down = d.x[i] < d.cur[i];
        const hs = P.accounts.filter(q => /주식|ETF/.test(q.kind)).flatMap(q => q.holdings || []), avgR = f => { const g = hs.filter(f), w = g.reduce((t, h) => t + h.w, 0); return w ? g.reduce((t, h) => t + h.w * h.rate, 0) / w : null; };
        const rg = avgR(h => (h.div || 0) < 0.02), rd = avgR(h => (h.div || 0) >= 0.02);
        return [`배당은 받을 때마다 세금(해외 ${TX.usDiv}, 국내 ${TX.divDom})이 붙고, 금융소득이 연 ${TX.finHealth}을 넘으면 건강보험료에, ${TX.finComp}을 넘으면 종합과세에 반영돼요. 매도는 이익에만 양도세가 붙고, 해외주식은 1인당 연 ${TX.stockBase}까지 비과세예요.`,
          ...(rg != null && rd != null && Math.abs(rg - rd) >= 0.005 ? [`입력한 수익률이 성장주 ${Math.round(rg * 1000) / 10}%, 배당주 ${Math.round(rd * 1000) / 10}%라서, ${(rg > rd) === down ? '수익률이 높은 쪽 비중이 늘어 잔여 자산도 함께 늘어요.' : '수익률이 낮은 쪽으로 옮기지만 세금이 더 많이 줄어요.'}`] : []),
          down ? '배당주 비중을 줄이고 부족한 생활비를 매도로 마련하면, 해마다 붙던 배당 세금과 건보료가 줄어요.' : `배당주 비중을 늘리면 매도 양도세(${TX.stockRate})보다 낮은 배당 세율로 생활비를 마련할 수 있어요.`]; },
      steps: x => { const d = x.dm, i = d.x.findIndex(v => v != null), from = d.cur[i], to = d.x[i], down = to < from;
        const stocks = P.accounts.filter(a => /주식|ETF/.test(a.kind) && (i === 1 ? a.owner === '배우자' : (!a.owner || a.owner === '나'))).reduce((t, a) => t + a.balance, 0);
        return [[`지금부터 ${d.n}년 동안 매년`, `${down ? '배당주를 매도해 성장주로' : '성장주를 매도해 배당주로'} 약 ${won(Math.abs(to - from) * stocks / d.n)}씩 교체. 해외주식은 매도 이익 중 연 ${TX.stockBase}까지 비과세, 넘는 이익은 ${TX.stockRate}`],
          ['저축할 때', `새로 넣는 돈도 배당주 ${pc(to)} 비중으로 매수`], ['은퇴 후', down ? '배당으로 부족한 생활비는 성장주를 매도해 마련' : '배당을 먼저 쓰고 부족한 만큼만 매도']]; },
      extra: x => x.dm.convTax >= 1e4 ? [[`비중 교체 양도세 <small>${P.retireAge <= P.baseYear - P.birthYear ? (x.dm.n > 1 ? `올해부터 ${x.dm.n}년` : '올해') : `은퇴 전 ${x.dm.n}년`}</small>`, x.dm.convTax]] : [],
      caution: ['입력한 종목별 수익률·배당률로 계산했어요. 비중이 0%나 100%로 나오면 세금보다 입력한 수익률 차이가 결과를 크게 좌우한 거예요', `교체할 때 매도 이익에 양도세가 붙어요(해외주식은 1인당 연 ${TX.stockBase} 넘는 이익에 ${TX.stockRate}, 국내상장 해외ETF는 이익 전체에 ${TX.divDom})`, '실제 배당률·수익률은 달라질 수 있어요'],
      law: '소득세법 제14조(금융소득 종합과세), 제94조·제103조·제104조(해외주식 양도), 국민건강보험법 시행령 제41조'},
    fillPension: {kind: 'new', get name(){ return penName(); }, nameAuto: '연금저축·IRP 세액공제 한도 납입',
      why: x => { const r = x ? penRef(x) : 0; return ['세액공제 <small>은퇴 전 평균</small>', '0원', r >= 1e4 ? `연 ${won(r)}` : penFull ? `연 ${TX.penRefund}` : '연 1만원 미만']; },
      principle: () => [`연금저축·IRP에 넣은 돈은 연 ${TX.penLimit}(연금저축은 ${TX.penSaveLimit})까지 ${TX.penCredit}를 세액공제로 돌려받아요. 총급여 ${TX.penLowWage} 이하(사업소득이 있으면 종합소득금액 ${TX.penLowInc} 이하)면 ${TX.penCreditLow}예요.`,
        `계좌 안에서는 배당·매매차익에 세금이 없고, ${TX.penAge} 이후 연금으로 받을 때 연 ${TX.penSep}까지 ${TX.penRateRange}만 내요.`],
      steps: x => [...(x.auto ? [] : [['지금', '증권사 앱에서 연금저축계좌 개설(근로·사업소득이 있으면 IRP도)']]), ['매년', penFull || !penPut ? `연금저축 ${TX.penSaveLimit} + IRP ${TX.penIrpRest}까지 납입, 계좌 안에서 ETF 매수` : `모으는 ${won(penPut)}을 연금저축에 먼저 납입(한도 연 ${TX.penLimit}), 계좌 안에서 ETF 매수`],
        ['연말정산·종합소득세 신고', '세액공제 받기 · 환급금은 다시 투자'], [`${TX.penAge} 이후`, `연 ${TX.penSep} 이내로 연금 수령`]],
      extra: x => { const ref = E.simulate(P, null, x.opt).rows.filter(y => y.phase === 'work').reduce((t, y) => t + (y.refund || 0) / y.infl, 0) - (x.offOpt ? E.simulate(P, null, x.offOpt).rows.filter(y => y.phase === 'work').reduce((t, y) => t + (y.refund || 0) / y.infl, 0) : 0);
        return ref >= 1e4 ? [['은퇴 전 세액공제 환급 <small>합계</small>', -ref]] : []; },
      caution: [`${TX.penAge} 전에 해지하면 세액공제 받은 돈과 수익에 ${TX.penOut}(기타소득세)를 내요`, '세액공제는 근로·사업소득이 있을 때만 받아요', `연금으로 연 ${TX.penSep}을 넘게 받으면 ${TX.penSepRate} 분리과세나 종합과세 중 고르게 돼요`],
      law: '소득세법 제59조의3(연금계좌 세액공제), 제64조의4·제129조(연금소득 과세)'},
    openIsa: {kind: 'new', name: 'ISA 개설 · 만기 시 연금계좌 이전', nameAuto: `ISA 연 ${TX.isaYear} 납입 · 만기 시 연금계좌 이전`,
      why: () => ['ISA 안 이익 세율', `${TX.divDom}`, `${TX.isaOverRange}`],
      principle: () => [`ISA에서 번 이익은 ${TX.isaFree}(서민형 ${TX.isaFreeLow})까지 비과세이고, 넘는 이익도 ${TX.isaOver} 분리과세예요. 일반 계좌는 ${TX.divDom}예요.`, `3년 만기 후 연금계좌로 옮기면 옮긴 돈의 ${TX.isaConv}(${TX.isaConvMax}까지)를 더 세액공제 받아요.`],
      steps: x => [...(x.auto ? [] : [['지금', '증권사 앱에서 중개형 ISA 개설']]), ['매년', `연 ${TX.isaYear}까지 납입, 국내 상장 해외지수 ETF 등 매수`], ['3년마다', '만기 금액을 연금계좌로 이전하고 새 ISA 개설']],
      caution: ['3년 안에 해지하면 비과세 혜택이 사라져요', '해외주식은 직접 담을 수 없어서 국내 상장 해외지수 ETF로 담아요', '최근 3년 안에 금융소득 종합과세 대상이었다면 가입할 수 없어요'],
      law: '조세특례제한법 제91조의18, 소득세법 제59조의3'},
    harvest: {kind: 'auto', name: '해외주식 비과세 한도 매도·재매수',
      why: () => ['비과세 정리 이익', '0원', `1인당 연 ${TX.stockBase}`],
      principle: () => [`해외주식 양도차익은 1인당 연 ${TX.stockBase}까지 비과세예요. 이 한도는 그해에 쓰지 않으면 사라져요.`, `이익이 ${TX.stockBase}쯤 되도록 매도하고 바로 다시 사면 취득가액이 올라가서, 나중에 팔 때 낼 양도세가 줄어요.`],
      steps: () => [['매년 연말', `해외주식 이익이 ${TX.stockBase}쯤 되도록 매도 후 바로 재매수`], ['은퇴 후', `생활비로 판 이익이 ${TX.stockBase}보다 적으면 남은 한도만큼 정리`]],
      caution: ['환율과 수수료에 따라 실제 이익이 달라져요', '국내 상장 해외 ETF는 매매차익이 배당소득이라 해당하지 않아요'],
      law: '소득세법 제103조(양도소득 기본공제)'},
    pensionEarly: {kind: 'auto', name: `연금 수령 한도(연 ${TX.penSep})까지 인출`,
      why: () => ['연금계좌 인출 세율', `나중에 ${TX.penSepRate}`, `연 ${TX.penSep}까지 ${TX.penRateRange}`],
      principle: () => [`연금저축·IRP는 1인당 연 ${TX.penSep}까지 연금으로 받으면 나이에 따라 ${TX.penRateRange}만 내요(70세 미만 ${TX.penRate70}, 80세 미만 ${TX.penRate80}, 80세 이상 ${TX.penRate80up}).`, `생활비가 부족하지 않아도 매년 이 한도를 채워 꺼내 두면, 나중에 한 해에 많이 꺼내 ${TX.penSepRate}나 종합과세를 내는 일을 줄여요. 쓰고 남은 돈은 다시 투자해요.`],
      steps: () => [[`${Math.max(TXN.penAge, R)}세`, `연금 수령 신청, 연 ${TX.penSep}으로`], ['매년', '쓰고 남은 돈은 일반 계좌에 다시 투자']],
      caution: [`연 ${TX.penSep}은 1인당 한도예요(부부면 각자)`, `연금 수령 한도(평가액 ÷ (${TX.penNoLimitYear} − 연차) × ${TX.penLimitMul})를 넘으면 연금외수령으로 ${TX.penOut}를 내요`],
      law: '소득세법 제20조의3·제64조의4, 시행령 제40조의2'},
    pensionLast: {kind: 'auto', name: '연금계좌 마지막 인출',
      why: () => ['연금계좌 인출 순서', '먼저', '마지막'],
      principle: () => ['연금저축·IRP는 계좌 안에서 배당·매매차익에 세금이 없어서, 오래 둘수록 세금 없이 불어나요.', '다른 계좌를 먼저 쓰고 연금계좌를 마지막에 꺼내면 그만큼 오래 불어나요.'],
      steps: () => [['은퇴 후', '현금·일반 계좌를 먼저 쓰고, 연금계좌는 나중에 꺼내기']],
      caution: [`한 해에 연 ${TX.penSep}을 넘게 꺼내면 ${TX.penSepRate}나 종합과세가 붙어요`],
      law: '소득세법 제20조의3·제64조의4'}
  };
  const HINT = {
    growthOnly: {name: '배당주 일부 편입',
      rows: h => [['지금', [['보유 종목', '성장주 100%'], ['은퇴 후 양도세', `연평균 ${won(h.stockTaxYearly)}`]]],
        ['생활비 일부를 배당으로 받으면', [[`배당 연 ${TX.finHealth}까지`, `세율 ${TX.divRange}`], ['건보료 반영', '없음'], ['매도 양도세', '그만큼 감소']]]],
      note: '배당주를 보유 종목에 입력하면 가장 좋은 비중과 효과를 계산해요.',
      principle: () => [`해외주식을 팔면 이익에서 연 ${TX.stockBase}을 뺀 나머지에 ${TX.stockRate}가 붙어요. 배당은 연 ${TX.finComp}까지 ${TX.usDiv}(국내 ${TX.divDom}) 원천징수로 끝나고, ${TX.finHealth}까지는 건강보험료에도 반영되지 않아요.`, '생활비 일부를 배당으로 받으면 매도 양도세를 줄일 수 있어요. 다만 배당주의 수익률이 성장주보다 낮으면 효과가 줄어요.'],
      caution: ['종목 추천이 아니에요. 갖고 있지 않은 종목은 계산하지 않아요', `배당이 연 ${TX.finHealth}을 넘으면 건강보험료에, ${TX.finComp}을 넘으면 종합과세에 반영돼요`],
      law: '소득세법 제14조·제103조·제104조, 국민건강보험법 시행령 제41조'},
    divOnly: {name: '성장주 일부 편입',
      rows: h => [['지금', [['보유 종목', '배당주 100%'], ['은퇴 후 이자·배당', `연평균 ${won(h.finYearly)}`], ...(h.overYears ? [['건보료 반영', `${h.overYears}년 · 연평균 ${won(h.healthYearly)}`]] : [])]],
        ['생활비 일부를 매도로 마련하면', [['매도 이익', '건보료 반영 없음'], ['해외주식 매도 이익', `연 ${TX.stockBase} 비과세`], ['배당 건보료·세금', '그만큼 감소']]]],
      note: '성장주를 보유 종목에 입력하면 가장 좋은 비중과 효과를 계산해요.',
      principle: () => [`배당은 받을 때마다 세금이 붙고, 금융소득이 연 ${TX.finHealth}을 넘으면 전액이 건강보험료에, ${TX.finComp}을 넘으면 종합과세에 반영돼요.`, `매도로 생활비를 마련하면 이익에만 양도세가 붙고 건강보험료에는 반영되지 않아요. 해외주식은 1인당 연 ${TX.stockBase}까지 비과세예요.`],
      caution: ['종목 추천이 아니에요. 갖고 있지 않은 종목은 계산하지 않아요', '종목을 바꿀 때 판 이익에 세금이 붙을 수 있어요'],
      law: '소득세법 제14조·제103조·제104조, 국민건강보험법 시행령 제41조'}
  };
  // ── 방법 고르기(무거운 계산은 Web Worker 결과) ──
  const appliedIds = Object.keys(baseOpt).filter(k => baseOpt[k] && M[k]);
  const im2 = W.im, dmA = W.d, IA = W.A;
  const cands = im2.list.filter(x => M[x.id]).map(x => ({id: x.id, title: M[x.id].name, opt: x.opt, m: x.monthlyGain}));
  if (dmA.best && !baseOpt.divMix) cands.push({id: 'divMix', title: M.divMix.name, opt: dmA.best.opt, dm: dmA.best, m: dmA.best.monthlyGain});
  const taxOf = o => E.taxAll(E.simulate(P, null, U(o)), plan), tax0 = taxOf(baseOpt);   // 오늘부터 계획 나이까지 세금·건보료 전체(현재 물가)
  const measure = (o, ref, m) => ({t: taxOf(ref) - taxOf(o), v: E.netWealthAt(E.simulate(P, null, o), plan) - E.netWealthAt(E.simulate(P, null, ref), plan), m, r: E.simulate(P, null, o), r0: E.simulate(P, null, ref)});
  const items = cands.map(c => ({...c, ...measure(c.opt, baseOpt, c.m)})).filter(x => (x.m > 1000 || (x.m > -1000 && x.v > 1e6)) && x.r.lastAge >= b.lastAge).sort((a, c) => c.m - a.m || c.v - a.v);
  // 이미 적용된 방법: 그 방법을 뺐을 때와 비교한 효과
  const autos = appliedIds.filter(k => WO[k]).map(k => { const off = WO[k].opt;
    // 배당 비중 조정을 이미 적용했으면 상세 화면에 쓸 비중(지금 → 적용한 값)을 같이 넘겨요
    const dm = k === 'divMix' ? {x: baseOpt.divMix.x, n: baseOpt.divMix.n, cur: dmA.cur || baseOpt.divMix.x, convTax: b.convTax || 0, opt: baseOpt} : undefined;
    return {id: k, auto: true, title: M[k].nameAuto || M[k].name, opt: baseOpt, offOpt: off, dm, ...measure(baseOpt, off, baseMax - WO[k].max)}; });
  const allOpt = IA.opt, all = E.simulate(P, null, allOpt);   // 함께 하면: 좋아질 때만 하나씩 더함
  items.forEach(x => { x.skip = IA.skipped.includes(x.id); });
  // 함께 하면이 지금보다 나쁘면(이미 다 적용한 경우 등) 변화 없음으로 보여요
  const allBad = allMax < baseMax - 500;
  const allV = allBad ? 0 : E.netWealthAt(E.simulate(P, null, allOpt), plan) - E.netWealthAt(bU, plan), allM = allBad ? 0 : allMax - baseMax, allT = allBad ? 0 : tax0 - taxOf(allOpt);
  // ── 테스트 모드: '계획 개선하기 모든 경우 보기' ── 모든 방법·이미 적용된 방법·계산 전 안내를 예시 숫자로 한 화면에(숫자와 흐름은 맞지 않아요. 화면 깨짐 확인용)
  const PV = RTX.preview === 'improve'; RTX.preview = null;   // 한 번만(다음에 열면 실제 화면)
  if (PV) {
    // 켜 본 값으로 엔진이 돌지 않는 방법(값이 객체인 방법 등)은 바뀌지 않은 값으로 그려요
    const fakeOpt = id => { const o = Object.assign({}, baseOpt, {[id]: id === 'divMix' ? {x: [0.3, 0.3], n: 3} : true}); try { E.simulate(P, null, U(o)); return o; } catch (e) { return baseOpt; } };
    const fake = (id, i, auto) => ({id, auto, title: auto ? (M[id].nameAuto || M[id].name) : M[id].name, opt: fakeOpt(id), offOpt: baseOpt,
      m: 12000 * (i + 1), t: 1.5e6 * (i + 1), v: 4e6 * (i + 1), r: b, r0: b, skip: i === 1,
      dm: {x: [0.3, null], cur: [0.6, null], n: 3, convTax: 2.4e6, opt: baseOpt, monthlyGain: 12000}});
    const safe = (id, i, auto) => { const x = fake(id, i, auto); try { M[id].why(x); M[id].principle(x); M[id].steps(x); if (M[id].extra) M[id].extra(x); return x; } catch (e) { return Object.assign(x, {title: `${x.title} (화면 오류: ${e.message})`, bad: true}); } };
    items.length = 0; autos.length = 0;
    Object.keys(M).forEach((id, i) => { items.push(safe(id, i, false)); autos.push(safe(id, i, true)); });
    for (let i = items.length - 1; i >= 0; i--) if (items[i].bad) { const x = items.splice(i, 1)[0]; rtxToast(ROOT, x.title); }
    for (let i = autos.length - 1; i >= 0; i--) if (autos[i].bad) autos.splice(i, 1);
    dmA.hint = Object.keys(HINT).map(kind => ({kind, stockTaxYearly: 3.2e6, finYearly: 1.4e7, overYears: 12, healthYearly: 1.1e6}));
  }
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
      ${why ? `<div class="ln2 why"><span>${why[0]}</span><b class="num">${why[1]} → <em class="good">${why[2]}</em></b></div>` : ''}${m.principle(x).map(t => `<p>${t}</p>`).join('')}</section>
    ${x && x.opt ? effCard(x) : ''}
    ${m.steps ? `<section class="card mo"><h3>진행 순서</h3><ol class="steps">${m.steps(x).map(([w, t]) => `<li><b>${w}</b><span>${t}</span></li>`).join('')}</ol></section>` : ''}
    <section class="card mo"><h3>유의사항</h3><ul class="ck">${m.caution.map(c => `<li>${c}</li>`).join('')}</ul><p class="law">근거: ${m.law}</p></section>`;
  // ── 목록 줄 ──
  const fxRows = x => `<div class="fx"><span>세금·건보료</span><b class="num">${pm(-x.t)}</b></div>${Math.abs(x.v) < 1e4 && x.r.lastAge !== x.r0.lastAge ? `<div class="fx"><span>자산 소진 시점</span><b>${ageN(x.r0.lastAge)} → ${ageN(x.r.lastAge)}</b></div>` : `<div class="fx"><span>${plan}세 잔여 자산 <small>생활비 ${won(P.spendMonthly)} 기준</small></span><b class="num">${pm(x.v)}</b></div>`}`;
  const whyRow = w => w ? `<div class="ln2 why"><span>${w[0]}</span><b class="num">${w[1]} → <em class="good">${w[2]}</em></b></div>` : '';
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
