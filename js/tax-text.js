// 화면 문구에 넣는 세법 숫자 (js/rules.js 다음에 읽어요 · node에서도 require 가능)
// 은퇴 설계 화면·레포트 문구에 세법 숫자('900만원', '16.5%' …)를 직접 쓰지 말고 TX.이름을 쓰세요.
// 세법이 바뀌면 tools/rules/세법수치대장.json만 고치면(→ gen.py) 계산과 문구가 같이 바뀌어요.
// 이름 규칙: 금액은 '…만원'·'…억원', 비율은 지방소득세를 더한 실제 내는 세율('15.4%'). 숫자로 쓸 값은 TXN.
'use strict';
const TXN = (() => {
  const R = (typeof RULES !== 'undefined') ? RULES : require('./rules.js').RULES;
  const L = 1 + R['지방소득세.비율'], pc = R['연금계좌.세율'], cr = R['연금계좌.세액공제'], isa = R['ISA'], rt = R['연금계좌.세율'].이연퇴직소득_연금수령_비율;
  const brackets = R['소득세.세율표'].구간;
  return Object.freeze({
    LOCAL: L,
    stockBase: R['주식.기본공제'], stockRate: R['주식.해외세율'].일반 * L,
    usDiv: R['해외배당.조세조약세율'].미국, divDom: R['금융소득.원천징수'] * L,
    finHealth: R['건보.지역.소득평가'].금융소득_미반영_이하, finComp: R['금융소득.종합과세기준'],
    gift: R['증여세.배우자공제'].한도, giftYears: R['증여세.배우자공제'].합산기간_년,
    penLimit: cr.한도_합산, penSaveLimit: cr.한도_연금저축, penCredit: cr.공제율 * L, penCreditLow: cr.공제율_저소득 * L,
    penLowWage: cr.저소득_총급여_이하_근로만, penLowInc: cr.저소득_종합소득금액_이하, penPay: R['연금계좌.납입한도'],
    penSep: R['연금계좌.분리과세기준'].기준, penSepRate: R['연금계좌.분리과세기준'].초과시_분리과세율 * L, penOut: pc.연금외수령 * L,
    penRate70: pc['70세미만'] * L, penRate80: pc['70~79세'] * L, penRate80up: pc['80세이상'] * L,
    penAge: R['연금계좌.수령요건'].최소나이, penLimitMul: R['연금계좌.수령요건'].한도_배율, penNoLimitYear: R['연금계좌.수령요건'].한도없음_연차,
    retireRatio10: rt['10년차이하'], retireRatio20: rt['11~20년차'], retireRatio21: rt['21년차이상'],
    isaYear: isa.연납입한도, isaFree: isa.비과세_일반, isaFreeLow: isa.비과세_서민형, isaOver: isa.초과분_세율 * L, isaYears: isa.의무기간_년,
    isaConv: cr.ISA전환_추가비율, isaConvMax: cr.ISA전환_추가한도,
    incomeLow: brackets[0][2] * L, incomeHigh: brackets[brackets.length - 1][2] * L,
    rentSepBase: R['주택임대.과세'].분리과세_수입_이하, rentSepRate: R['주택임대.과세'].분리과세_세율, rentSepRateL: R['주택임대.과세'].분리과세_세율 * L,
    rentExp: R['주택임대.과세'].필요경비율, rentExpReg: R['주택임대.과세'].필요경비율_등록, rentHouseFree: R['주택임대.과세']['1주택_비과세_기준시가_이하'],
    depIncome: R['건보.피부양자'].소득_한도,
    npsLow: R['국민연금.기준소득월액'].하한, npsHigh: R['국민연금.기준소득월액'].상한,
    npsEarly: R['국민연금.조기수령']['1개월당_가산'] * 12, npsLate: R['국민연금.연기수령']['1개월당_가산'] * 12,
    bizWithhold: 0.03 * L,   // 사업소득 원천징수 3%(소득세법 제129조) — 프리랜서 안내 문구
  });
})();
const TX = (() => {
  const N = TXN;
  const man = v => v >= 1e8 && v % 1e8 === 0 ? (v / 1e8).toLocaleString('ko-KR') + '억원' : (v / 1e4).toLocaleString('ko-KR') + '만원';
  const pct = r => String(+(r * 100).toFixed(1)) + '%';
  const num = r => String(+(r * 100).toFixed(1));   // 범위의 앞쪽('3.3~5.5%'의 3.3)
  const manN = v => (v / 1e4).toLocaleString('ko-KR') + '만';
  return Object.freeze({
    stockBase: man(N.stockBase), stockBase2: man(N.stockBase * 2), stockRate: pct(N.stockRate),
    usDiv: pct(N.usDiv), divDom: pct(N.divDom), divRange: num(N.usDiv) + '~' + pct(N.divDom),
    finHealth: man(N.finHealth), finComp: man(N.finComp),
    gift: man(N.gift), giftYears: N.giftYears + '년',
    penLimit: man(N.penLimit), penSaveLimit: man(N.penSaveLimit), penIrpRest: man(N.penLimit - N.penSaveLimit),
    penCredit: pct(N.penCredit), penCreditLow: pct(N.penCreditLow), penLowWage: man(N.penLowWage), penLowInc: man(N.penLowInc), penPay: man(N.penPay),
    penRefund: manN(Math.round(N.penLimit * N.penCredit / 1e4) * 1e4) + '~' + man(Math.round(N.penLimit * N.penCreditLow / 1e4) * 1e4),
    penSep: man(N.penSep), penSepRate: pct(N.penSepRate), penOut: pct(N.penOut),
    penRate70: pct(N.penRate70), penRate80: pct(N.penRate80), penRate80up: pct(N.penRate80up), penRateRange: num(N.penRate80up) + '~' + pct(N.penRate70),
    penAge: N.penAge + '세', penLimitMul: pct(N.penLimitMul), penNoLimitYear: String(N.penNoLimitYear),
    retireRatio10: pct(N.retireRatio10), retireRatio20: pct(N.retireRatio20), retireRatio21: pct(N.retireRatio21),
    retireCut10: pct(1 - N.retireRatio10), retireCut21: pct(1 - N.retireRatio21),
    isaYear: man(N.isaYear), isaFree: man(N.isaFree), isaFreeLow: man(N.isaFreeLow), isaOver: pct(N.isaOver), isaOverRange: '0~' + pct(N.isaOver), isaYears: N.isaYears + '년',
    isaConv: pct(N.isaConv), isaConvMax: man(N.isaConvMax),
    incomeRange: num(N.incomeLow) + '~' + pct(N.incomeHigh),
    rentSepBase: man(N.rentSepBase), rentSepRate: pct(N.rentSepRate), rentSepRateL: pct(N.rentSepRateL), rentExp: pct(N.rentExp), rentExpReg: pct(N.rentExpReg), rentHouseFree: man(N.rentHouseFree),
    depIncome: man(N.depIncome),
    npsRange: manN(N.npsLow) + '~' + man(N.npsHigh), npsEarly: pct(N.npsEarly), npsLate: pct(N.npsLate),
    bizWithhold: pct(N.bizWithhold),
  });
})();
if (typeof module !== 'undefined') module.exports = {TX, TXN};
