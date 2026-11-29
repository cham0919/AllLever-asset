// 은퇴 설계 엔진 검산 테스트: node --test tools/retire/
// 기대값은 모두 손으로 계산한 값이다(계산 과정은 각 테스트 주석).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../js/retire.js');

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('1. 종합소득세 세율표: 과세표준 3,000만', () => {
  // 1,400만까지 84만 + 1,600만 × 15% = 324만
  near(E.incomeTax(30000000), 3240000);
});

test('2. 연금소득공제: 1,000만과 한도 900만', () => {
  // 350만 + 350만×40% + 300만×20% = 350 + 140 + 60 = 550만
  near(E.pensionDeduction(10000000), 5500000);
  near(E.pensionDeduction(300000000), 9000000);
});

test('3. 연금계좌 나이별 세율', () => {
  assert.equal(E.pensionAcctRate(69), 0.05);
  assert.equal(E.pensionAcctRate(70), 0.04);
  assert.equal(E.pensionAcctRate(80), 0.03);
});

test('4. 연금계좌 1,500만 이하: 65세 1,200만', () => {
  // 1,200만 × 5% × 1.1 = 66만
  const r = E.privatePensionTax({ inLimit: 12000000, age: 65 });
  near(r.tax, 660000); assert.equal(r.method, '저율');
});

test('5. 연금계좌 1,500만 초과: 78세 2,400만, 다른 소득 없음 → 종합과세가 유리', () => {
  // 분리과세: 2,400만 × 15% × 1.1 = 396만
  // 종합과세: 연금소득공제 490 + 700×20% + 1,000×10% = 730만 → 연금소득금액 1,670만
  //   인적공제 150 + 경로 100 = 250만 → 과표 1,420만 → 84만 + 20만×15% = 87만 − 표준세액공제 7만 = 80만 × 1.1 = 88만
  const r = E.privatePensionTax({ inLimit: 24000000, age: 78 });
  assert.equal(r.method, '종합과세'); near(r.tax, 880000);
});

test('6. 연금계좌 1,500만 초과에 국민연금이 크면 → 16.5% 분리과세가 유리', () => {
  // 국민연금 5,000만만: 공제 900만 → 4,100만 − 150만 = 3,950만 → 84 + 2,550×15% = 466.5 − 7 = 459.5만
  // 합치면 7,400만: 6,500만 − 150만 = 6,350만 → 624 + 1,350×24% = 948 − 7 = 941만
  // 늘어나는 세금 481.5만 × 1.1 = 529.65만 > 분리과세 396만 → 분리과세
  const r = E.privatePensionTax({ inLimit: 24000000, age: 66, publicPension: 50000000 });
  assert.equal(r.method, '분리과세'); near(r.tax, 3960000);
});

test('7. 해외주식 양도세: 이익 1,000만', () => {
  // (1,000만 − 250만) × 20% × 1.1 = 165만
  near(E.foreignStockTax(10000000), 1650000);
  near(E.foreignStockTax(2000000), 0);
});

test('8. 연금계좌 연간 수령 한도', () => {
  // 1억 ÷ (11 − 1) × 1.2 = 1,200만, 11년차부터 한도 없음
  near(E.pensionAnnualLimit(100000000, 1), 12000000);
  assert.equal(E.pensionAnnualLimit(100000000, 11), Infinity);
});

test('9. 건강보험료: 국민연금 1,800만 + 금융소득 500만 + 집 공시 5억', () => {
  // 소득: 1,800만 × 50% ÷ 12 = 75만 × 7.19% = 53,925 (금융소득 1,000만 이하라 미반영)
  // 재산: 5억 × 44% = 2.2억 − 1억 = 1.2억(12,000만) → 20등급 490점 × 211.5 = 103,635
  // 합계 157,560 × (1 + 13.14% 장기요양) = 178,263.38
  const r = E.healthInsurance({ publicPension: 18000000, interest: 5000000, housePrice: 500000000 });
  near(r.monthly, 178263.38, 0.5); assert.equal(r.finCounted, false);
});

test('10. 건강보험료: 금융소득 1,000만 넘으면 전액 반영', () => {
  // (1,800만 × 50% + 1,200만) ÷ 12 = 175만 × 7.19% = 125,825
  const r = E.healthInsurance({ publicPension: 18000000, interest: 12000000 });
  near(r.incomePart, 125825); assert.equal(r.finCounted, true);
});

test('11. 재산세: 1세대 1주택 공시 3억', () => {
  // 과표 3억 × 43% = 1.29억 → 특례세율 3만 + 6,900만 × 0.1% = 99,000
  // 도시지역분 1.29억 × 0.14% = 180,600, 지방교육세 99,000 × 20% = 19,800 → 299,400
  near(E.propertyTax(300000000), 299400);
});

test('12. 종부세: 1세대 1주택 공시 15억, 72세, 12년 보유', () => {
  // 과표 (15억 − 12억) × 60% = 1.8억 × 0.5% = 90만
  // 재산세 공제: 재산세(6.75억 과표) 207만 × (1.8억×45%×0.4% ÷ 207만) = 32.4만 → 57.6만
  // 고령 40% + 장기 40% = 80% 공제 → 11.52만 × 1.2(농특세) = 138,240
  near(E.jongbuTax(1500000000, { age: 72, holdYears: 12 }), 138240);
  near(E.jongbuTax(1100000000, { age: 72 }), 0);
});

test('13. 국민연금 자동 계산: 평균소득자 40년 = 소득대체율 43%', () => {
  // 1.29 × (A + A) × (1 + 0.05 × 240 ÷ 12) ÷ 12 = 1.29 × 2 × 3,193,511 × 2 ÷ 12 = 1,373,209.7
  const m = E.npsEstimate({ birthYear: 2000, years: 40, monthlyIncome: 3193511, endYear: 2065 });
  near(m, 1373209.7, 0.5);
  // 15년: × (0.5 + 0.05 × 5) = 0.75 → 514,953.6, 2년 당겨 받으면 × 0.88
  near(E.npsEstimate({ birthYear: 2000, years: 15, monthlyIncome: 3193511, endYear: 2040 }), 514953.6, 0.5);
  near(E.npsEstimate({ birthYear: 2000, years: 15, monthlyIncome: 3193511, endYear: 2040, startAge: 63 }), 514953.6 * 0.88, 0.5);
});

test('14. 금융소득 2,000만 초과 종합과세: 이자 3,000만, 다른 소득 없음', () => {
  // 일반: 2,000만×14% + (1,000만 − 150만)×6% = 280 + 51 = 331만
  // 비교: 3,000만 × 14% = 420만 → 큰 쪽 420만 − 7만 = 413만 × 1.1 = 454.3만
  near(E.comprehensiveTax({ interest: 30000000, age: 66 }).total, 4543000);
  // 2,000만 이하: 1,000만 × 14% × 1.1 = 154만
  near(E.comprehensiveTax({ interest: 10000000, age: 66 }).total, 1540000);
});

test('15. 기초연금: 소득·재산 없으면 기준연금액 전액, 금융자산 10억이면 0원', () => {
  near(E.basicPension({ npsMonthly: 0, housePrice: 0, financial: 0 }), 349700);
  // (10억 − 2,000만) × 4% ÷ 12 = 326.7만 > 선정기준액 247만
  near(E.basicPension({ npsMonthly: 0, housePrice: 0, financial: 1e9 }), 0);
});

const tiny = {
  birthYear: 1966, retireAge: 60, planAge: 61, spendMonthly: 1000000, inflation: 0, cashRate: 0,
  accounts: [{ kind: '현금', balance: 30000000, rate: 0 }]
};

test('16. 버티는 나이: 현금 3,000만, 월 100만, 물가·이자 0', () => {
  // 한 해 1,200만 + 건보료 최저 20,160 × 1.1314 × 12 = 273,709 → 1,227만
  // 60, 61세는 다 쓰고 62세에 모자람 → 버티는 나이 61세
  const r = E.simulate(tiny);
  assert.equal(r.lastAge, 61);
  near(r.rows[0].tax.health, 20160 * 1.1314 * 12, 1);
});

test('17. 계획 나이까지 쓸 수 있는 돈: 같은 조건, 61세까지', () => {
  // 2 × (12S + 273,709) ≤ 3,000만 → S ≤ 1,227,190 → 천 원 단위 내림 1,227,000
  assert.equal(E.sustainableMonthly(tiny), 1227000);
});

test('18. 기본 순서: 55세부터 연금계좌를 1,500만(한도) 안에서 먼저, 그다음 현금 → 해외주식', () => {
  const p = {
    birthYear: 1966, retireAge: 60, planAge: 95, spendMonthly: 2000000, inflation: 0, cashRate: 0,
    accounts: [{ kind: '현금', balance: 10000000, rate: 0 }, { kind: '해외주식', balance: 100000000, principal: 50000000, rate: 0 },
      { kind: '연금저축', balance: 50000000, rate: 0 }]
  };
  // 연금 한도 = 5,000만 ÷ 10 × 1.2 = 600만 → 600만 먼저, 현금 1,000만, 나머지 해외주식
  const y = E.simulate(p).rows[0];
  near(y.take.pensionIn, 6000000); near(y.take.cash, 10000000);
  assert.ok(y.take.foreign > 8000000);
  near(y.tax.stock, Math.max(0, y.take.foreign / 2 - 2500000) * 0.22, 1);
  // 옛 순서(연금계좌 맨 마지막)
  const o = E.simulate(p, null, { pensionLast: true }).rows[0];
  near(o.take.cash, 10000000); assert.equal(o.take.pensionIn + o.take.pensionOut, 0); assert.ok(o.take.foreign > 14000000);
});

// ── 2단계: 부부, 국내상장 해외ETF, 개선 방법 ──

test('19. 부부 기초연금: 둘 다 65세 이상, 소득·재산 없음 → 각각 20% 감액', () => {
  // 349,700 × 0.8 = 279,760
  const r = E.basicPensionCouple({ npsMonthly: [0, 0], eligible: [true, true], housePrice: 0, financial: 0 });
  near(r[0], 279760); near(r[1], 279760);
  near(E.basicPensionCouple({ npsMonthly: [0, 0], eligible: [true, false], housePrice: 0, financial: 0 })[0], 349700);
});

test('20. 국내상장 해외ETF: 팔아서 남긴 이익도 배당소득 15.4%', () => {
  // 생활비 1,200만 + 건보료 최저 273,709 + 세금(꺼낸 돈의 절반이 이익 × 15.4%)
  // 꺼낸 돈 D = 12,273,709 + 0.077 D → D = 13,297,626, 세금 = 0.077 D = 1,023,917
  const r = E.simulate({ birthYear: 1966, retireAge: 60, planAge: 61, spendMonthly: 1000000, inflation: 0, cashRate: 0,
    accounts: [{ kind: '국내상장 해외ETF', balance: 100000000, principal: 50000000, rate: 0 }] });
  near(r.rows[0].tax.income, 1023917, 2);
  near(r.rows[0].take.kretf, 13297626, 2);
});

const pair = {
  birthYear: 1966, retireAge: 60, planAge: 61, spendMonthly: 750000, inflation: 0, cashRate: 0,
  accounts: [{ kind: '해외주식', balance: 50000000, principal: 25000000, rate: 0, owner: '나' },
    { kind: '해외주식', balance: 50000000, principal: 25000000, rate: 0, owner: '배우자' }]
};
test('21. 부부는 250만 공제를 사람마다 받는다', () => {
  // 꺼낸 돈 약 927만 → 이익 약 463만. 혼자면 (463 − 250) × 22% > 0, 부부면 한 사람 232만이라 0원
  const single = E.simulate(pair);
  const couple = E.simulate(Object.assign({ spouse: { birthYear: 1966 } }, pair));
  assert.ok(single.rows[0].tax.stock > 400000);
  near(couple.rows[0].tax.stock, 0);
});

test('22. 배우자 명의로 옮기면 옮길 때 가격이 새 원금 → 양도세가 줄어든다', () => {
  const base = Object.assign({ spouse: { birthYear: 1966 } }, pair, {
    spendMonthly: 2000000,
    accounts: [{ kind: '해외주식', balance: 100000000, principal: 20000000, rate: 0, owner: '나' }] });
  const a = E.simulate(base), b = E.simulate(base, null, { giftToSpouse: true });
  assert.ok(b.rows[0].tax.stock < a.rows[0].tax.stock);
});

test('23. 해마다 이익 250만원만큼 팔고 다시 사기: 원금이 해마다 250만 오른다', () => {
  // 60·61·62세 세 번 → 원금 750만. 62세에 남은 해외주식의 세금:
  //   그냥: (1억 − 250만) × 22% = 2,145만 / 실현: (1억 − 750만 − 250만) × 22% = 1,980만
  const p = { birthYear: 1966, retireAge: 60, planAge: 62, spendMonthly: 0, inflation: 0, cashRate: 0,
    accounts: [{ kind: '해외주식', balance: 100000000, principal: 0, rate: 0 }, { kind: '현금', balance: 10000000, rate: 0 }] };
  const row = r => r.rows.find(x => x.age === 62);
  near(row(E.simulate(p)).residualTax, 21450000, 1);
  near(row(E.simulate(p, null, { harvest: true })).residualTax, 19800000, 1);
});

test('24. 연금 일찍 꺼내기: 쓸 돈이 적어도 1,500만(한도 안)까지 꺼낸다', () => {
  // 한도: 1억 ÷ 10 × 1.2 = 1,200만 → 1,200만 꺼냄, 세금 1,200만 × 5.5% = 66만
  const r = E.simulate({ birthYear: 1966, retireAge: 60, planAge: 61, spendMonthly: 500000, inflation: 0, cashRate: 0,
    accounts: [{ kind: '연금저축', balance: 100000000, rate: 0 }, { kind: '현금', balance: 50000000, rate: 0 }] }, null, { pensionEarly: true });
  near(r.rows[0].take.pensionIn, 12000000);
  near(r.rows[0].tax.pensionAcct, 660000);
});

test('25. 배당 대신 팔아서 쓰기: 배당이 0이 된다', () => {
  const p = { birthYear: 1966, retireAge: 60, planAge: 61, spendMonthly: 1000000, inflation: 0, cashRate: 0,
    accounts: [{ kind: '해외주식', balance: 100000000, dividendYield: 0.04, rate: 0.05 }] };
  const y = E.simulate(p).rows[0];
  near(y.dividend, (100000000 - y.take.foreign) * 0.04);   // 배당은 꺼내고 남은 잔액에서 나온다
});

test('26. 계획 개선하기 목록(improvements2): 혼자면 배우자 방법이 없고, 효과가 있는 것만 큰 순서로', () => {
  const p = { birthYear: 1975, retireAge: 55, planAge: 95, spendMonthly: 3000000, annualSaving: 10000000,
    accounts: [{ kind: '해외주식', balance: 2e8, principal: 1.2e8, dividendYield: 0.006 }, { kind: '연금저축', balance: 2e8 }, { kind: '현금', balance: 2e7 }],
    nps: { mode: 'direct', monthly: 1100000 } };
  // 앱이 쓰는 improvements2: 월 생활비가 늘거나(1,000원 넘게) 같으면서 잔여 자산이 100만원 넘게 느는 것만, 월 생활비 큰 순서
  const im = E.improvements2(p);
  assert.ok(!im.list.some(x => x.id === 'giftToSpouse'));
  for (let i = 1; i < im.list.length; i++) assert.ok(im.list[i - 1].monthlyGain >= im.list[i].monthlyGain);
  assert.ok(im.list.every(x => x.monthlyGain > 1000 || (x.monthlyGain > -1000 && x.saving > 1e6)));
});

test('27. 빚: 해마다 상환액만큼 줄고, 은퇴할 때 남은 빚은 현금으로 갚는다', () => {
  // 지금 58세, 60세 은퇴. 빚 5,000만, 한 해 1,000만 상환 → 58·59세 두 해 → 3,000만 남음 → 현금 1억에서 갚아 7,000만
  const r = E.simulate({ birthYear: 1968, retireAge: 60, planAge: 61, spendMonthly: 0, inflation: 0, cashRate: 0,
    debt: 50000000, annualRepay: 10000000, accounts: [{ kind: '현금', balance: 100000000, rate: 0 }] });
  near(r.atRetire.bal.cash, 70000000); near(r.atRetire.debtLeft, 0);
});

test('28. 연금계좌에 들어간 저축은 세액공제를 돌려받아 다시 넣는다', () => {
  // 연금저축만 있음, 한 해 저축 1,000만 → 공제 한도 900만 × 13.2% = 118.8만. 연봉 5,000만이면 16.5% → 148.5만
  const p = s => ({ birthYear: 1967, retireAge: 60, planAge: 61, spendMonthly: 0, inflation: 0, returnRate: 0, annualSaving: 10000000, salary: s,
    accounts: [{ kind: '연금저축', balance: 10000000, rate: 0 }] });
  // 돌려받은 세금은 연금계좌가 아닌 다른 곳(여기서는 현금)에 다시 넣는다
  const a = E.simulate(p(80000000)).atRetire.bal, b = E.simulate(p(50000000)).atRetire.bal;
  near(a.pension, 20000000); near(a.cash, 1188000); near(b.cash, 1485000);
});

test('29. ISA 먼저 채우고 3년마다 연금계좌로: 옮긴 돈 10%(300만 한도)만큼 추가 공제', () => {
  // 현금만, 수익률 0, 한 해 저축 2,500만, 3년 일함 → ISA 해마다 2,000만, 현금 500만
  // 3년째 ISA 6,000만(이익 0) → 연금계좌로. 추가 공제 min(600만, 300만) × 13.2% = 39.6만(현금으로)
  const r = E.simulate({ birthYear: 1969, retireAge: 60, planAge: 61, spendMonthly: 0, inflation: 0, cashRate: 0, returnRate: 0, annualSaving: 25000000, salary: 80000000,
    accounts: [{ kind: '현금', balance: 10000000, rate: 0 }] }, null, { openIsa: true });
  near(r.atRetire.bal.pension, 60000000);
  near(r.atRetire.bal.isa, 0);
  near(r.atRetire.bal.cash, 10000000 + 15000000 + 396000);
});

test('30. ISA 다음 연금계좌: 저축 2,500만 → ISA 2,000만, 연금 500만(공제 66만)', () => {
  const r = E.simulate({ birthYear: 1965, retireAge: 62, planAge: 63, spendMonthly: 0, inflation: 0, cashRate: 0, returnRate: 0, annualSaving: 25000000, salary: 80000000,
    accounts: [{ kind: '현금', balance: 10000000, rate: 0 }] }, null, { openIsa: true, fillPension: true });
  near(r.atRetire.bal.isa, 20000000); near(r.atRetire.bal.pension, 5000000); near(r.atRetire.bal.cash, 10000000 + 660000);
});

// ── 경우별 점검에서 찾아 고친 규칙들 ──
const z = o => Object.assign({ birthYear: 1966, retireAge: 60, planAge: 61, inflation: 0, cashRate: 0, returnRate: 0 }, o);
const HI_MIN = 20160 * 1.1314 * 12;   // 건보료 최저 273,709

test('31. 55세 전에는 연금계좌를 해지해서만 꺼내고 16.5%를 낸다', () => {
  // 50세, 연금저축 1억뿐, 생활비 월 100만 → D = (1,200만 + 273,709) ÷ (1 − 16.5%) = 14,698,753
  const r = E.simulate(z({ birthYear: 1976, retireAge: 50, spendMonthly: 1000000, accounts: [{ kind: '연금저축', balance: 1e8, rate: 0 }] }));
  const y = r.rows[0], D = (12e6 + HI_MIN) / 0.835;
  near(y.take.pensionIn, 0); near(y.take.pensionOut, D, 2); near(y.tax.pensionAcct, D * 0.165, 2);
});

test('32. 연금 수령 한도를 넘는 돈은 연금외수령 16.5%', () => {
  // 60세 1년차 한도 1,200만(5.5% = 66만). 생활비 2,000만 → D(1 − 0.165) = 2,000만 + 273,709 + 66만 − 1,200만 × 0.165
  const r = E.simulate(z({ spendMonthly: 20e6 / 12, accounts: [{ kind: '연금저축', balance: 1e8, rate: 0 }] }));
  const y = r.rows[0], D = (20e6 + HI_MIN + 660000 - 12e6 * 0.165) / 0.835;
  near(y.take.pensionIn, 12e6); near(y.take.pensionOut, D - 12e6, 2); near(y.tax.pensionAcct, 660000 + (D - 12e6) * 0.165, 2);
});

test('33. ISA: 이익 200만원 넘는 부분만 9.9%', () => {
  // 원금 절반 → 이익 = D/2. D = 12,273,709 + 0.099 × (D/2 − 200만) → D = 12,075,709 ÷ 0.9505
  const r = E.simulate(z({ spendMonthly: 1e6, accounts: [{ kind: 'ISA', balance: 1e8, principal: 5e7, rate: 0 }] }));
  const D = (12e6 + HI_MIN - 198000) / 0.9505;
  near(r.rows[0].take.isa, D, 2); near(r.rows[0].tax.isa, 0.0495 * D - 198000, 2);
});

test('34. 국민연금 받는 나이: 출생 연도별', () => {
  assert.equal(E.npsClaimAge(1960), 62); assert.equal(E.npsClaimAge(1965), 64); assert.equal(E.npsClaimAge(1970), 65);
});

test('35. 기초연금 소득역전 방지 감액(혼자): 선정기준액을 넘는 만큼만 깎음', () => {
  // 금융자산 7.1억 → (7.1억 − 2,000만) × 4% ÷ 12 = 230만 = 소득인정액. 230만 + 34.97만 > 247만 → 247만 − 230만 = 17만
  near(E.basicPension({ npsMonthly: 0, housePrice: 0, financial: 710000000 }), 170000);
  // 차이가 기준연금액의 10%(34,970)보다 작으면 10% 지급: 소득인정액 246만
  near(E.basicPension({ npsMonthly: 0, housePrice: 0, financial: 20000000 + 2460000 * 12 / 0.04 }), 34970);
});

test('36. 기초연금 소득역전 방지 감액(부부): 합계를 깎고 비율대로 나눔', () => {
  // 소득인정액 380만, 둘 다 279,760 → 합 559,520. 395.2만 − 380만 = 15.2만 → 7.6만씩
  const r = E.basicPensionCouple({ npsMonthly: [0, 0], eligible: [true, true], housePrice: 0, financial: 1160000000 });
  near(r[0], 76000); near(r[1], 76000);
});

test('37-1. 이미 은퇴한 사람(debtMode yearly)은 빚을 한 번에 갚지 않고 상환액대로 해마다 갚는다', () => {
  // 빚 3억, 한 해 상환 3,000만 → 은퇴할 때 현금 1억은 그대로, 첫해 3,000만 갚음
  const r = E.simulate(z({ spendMonthly: 0, debt: 3e8, annualRepay: 3e7, debtMode: 'yearly', accounts: [{ kind: '현금', balance: 1e8, rate: 0 }] }));
  near(r.atRetire.bal.cash, 1e8); near(r.atRetire.debtLeft, 3e8); near(r.rows[0].debtRepay, 3e7);
});

test('37-2. 이미 은퇴 + 상환액 없음: 10년에 나눠 갚는다', () => {
  const r = E.simulate(z({ spendMonthly: 0, debt: 1e8, debtMode: 'yearly', accounts: [{ kind: '현금', balance: 2e8, rate: 0 }] }));
  near(r.atRetire.debtLeft, 1e8); near(r.rows[0].debtRepay, 1e7);
});

test('37. 은퇴 때 다 못 갚은 빚은 은퇴 후 해마다 갚는다(상환액 없으면 10년)', () => {
  // 현금 1억으로 3억 중 1억 갚음 → 2억 남음 → 해마다 2,000만
  const r = E.simulate(z({ spendMonthly: 0, debt: 3e8, accounts: [{ kind: '현금', balance: 1e8, rate: 0 }] }));
  near(r.atRetire.debtLeft, 2e8); near(r.rows[0].debtRepay, 2e7); near(r.rows[0].living, 0);
});

// ── 11/26 보강: 퇴직금·연금 계좌 돈 나누기·국민연금 시기·근로·월세·집 여러 채·피부양자·줄별 수익률 ──
test('38. 퇴직소득세: 퇴직금 1억, 근속 20년', () => {
  // 근속연수공제 1,500만 + (20−10)×250만 = 4,000만 → (1억 − 4,000만) × 12 ÷ 20 = 환산급여 3,600만
  // 환산급여공제 800만 + (3,600만 − 800만) × 60% = 2,480만 → 과표 1,120만 × 6% = 67.2만 → ÷ 12 × 20 = 112만
  near(E.retireIncomeTax(100000000, 20), 1120000);
});
test('39. 연금 계좌 돈 나누기 순서: 세액공제 안 받은 돈 → 퇴직금 → 나머지', () => {
  const sp = E.pensionSplit({ nd: 100, ret: 200 }, 250, 100);
  assert.deepEqual(sp, { in: { nd: 100, ret: 150, rest: 0 }, out: { nd: 0, ret: 50, rest: 50 } });
});
test('40. 퇴직금을 연금으로 받을 때 세금: 10년차까지 70%, 11년차부터 60%, 연금 밖은 100%', () => {
  // 이연퇴직소득 1억·세금 500만 중 1,000만을 꺼냄 → 50만 × 70% × 1.1 = 38.5만
  const pb = { ret: 1e8, retTax: 5e6 };
  near(E.retireDrawTax(pb, { in: { ret: 1e7 }, out: { ret: 0 } }, 5), 385000);
  near(E.retireDrawTax(pb, { in: { ret: 1e7 }, out: { ret: 0 } }, 12), 330000);
  near(E.retireDrawTax(pb, { in: { ret: 0 }, out: { ret: 1e7 } }, 5), 550000);
});
test('41. 국민연금 직접 입력 금액도 2년 일찍 받으면 12% 줄어든다', () => {
  // 1985년생 정해진 나이 65세 → 63세: × 0.88
  const r = E.simulate({ birthYear: 1985, retireAge: 55, spendMonthly: 0, nps: { mode: 'direct', monthly: 1000000, startAge: 63 }, accounts: [] });
  near(r.params.npsMonthly, 880000);
});
test('42. 집이 두 채면 재산세 과표 비율 60%, 1주택 특례세율 없음', () => {
  near(E.housePropertyBase(5e8, false), 3e8);
  near(E.housePropertyBase(5e8, true), 5e8 * 0.44);
  assert.ok(E.propertyTax(5e8, false) > E.propertyTax(5e8, true));
});
test('43. 월세 1,200만(집 두 채, 다른 소득 없음, 1년 경비 600만): 분리과세 61.6만보다 종합과세 22만이 적다', () => {
  // 분리: (1,200만 × 50% − 200만) × 14% × 1.1 = 61.6만
  // 종합: 소득금액 600만 − 기본공제 150만 = 450만 × 6% = 27만 − 표준세액공제 7만 = 20만 × 1.1 = 22만
  // personTax는 내부 함수라 집 두 채 시뮬레이션의 첫해로 확인
  const res = E.simulate({ birthYear: 1960, retireAge: 66, spendMonthly: 0, planAge: 70, endAge: 66, baseYear: 2026, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '집', balance: 5e8, publicPrice: 3e8, use: 'live' }, { kind: '집', balance: 3e8, publicPrice: 2e8, use: 'rent', rent: 1e6, expense: 6e6 }] });
  near(res.rows[0].tax.rent, 220000, 2);
  near(res.rows[0].rent, 12e6);
});
test('44. 근로소득세: 총급여 3,000만(62세, 다른 소득 없음)', () => {
  // 근로소득공제 750만 + 1,500만 × 15% = 975만 → 근로소득금액 2,025만 − 150만 = 1,875만
  // 산출 84만 + 475만 × 15% = 155.25만, 근로세액공제 71.5만 + 25.25만 × 30% = 79.075만 → 한도 74만
  // 155.25 − 13(표준) − 74 = 68.25만 × 1.1 = 75.075만
  near(E.wageIncomeAmount(3e7), 20250000);
  near(E.comprehensiveTax({ wage: 3e7, other: E.wageIncomeAmount(3e7), age: 62 }).total, 750750);
});
test('45. 피부양자: 국민연금 1,800만·재산 기준 안 → 건보료 0, 2,100만이면 지역가입자', () => {
  const base = { ppl: [{}], work: [{ wage: 0, biz: 0 }], H: { propBase: [3e8], rent: [null] }, ages: [66], year: 2040, infl: 1, p: { dependent: true } };
  assert.equal(E.healthYear(Object.assign({}, base, { inc: [{ publicPension: 18e6 }], per: [{ fin: 0, rentAmt: 0 }] })).health, 0);
  assert.ok(E.healthYear(Object.assign({}, base, { inc: [{ publicPension: 21e6 }], per: [{ fin: 0, rentAmt: 0 }] })).health > 0);
});
test('46. 부부가 자녀의 피부양자가 되려면 둘 다 소득 요건: 배우자가 2,500만이면 둘 다 지역가입자', () => {
  const r = E.healthYear({ ppl: [{}, {}], work: [{ wage: 0, biz: 0 }, { wage: 0, biz: 0 }], H: { propBase: [1e8, 1e8], rent: [null, null] }, ages: [66, 64], year: 2040, infl: 1, p: { dependent: true },
    inc: [{ publicPension: 15e6 }, { publicPension: 25e6 }], per: [{ fin: 0 }, { fin: 0 }] });
  assert.deepEqual(r.status, ['지역', '지역']);
  assert.ok(r.health > 0);
});
test('47. 한 계좌 안 줄별 수익률: QLD 반(10%) + 커버드콜 반(6%, 배당 12%) → 1년 뒤 비중이 바뀐다', () => {
  // 은퇴 후(배당은 꺼냄): 1.10과 0.94 → 합 1.02. QLD 비중 0.55 ÷ 1.02 = 0.5392
  const x = { bal: 100, rate: 0, div: 0, lots: [{ r: 0.10, d: 0, s: 0.5 }, { r: 0.06, d: 0.12, s: 0.5 }] };
  E.growLots(x, l => 1 + l.r - l.d);
  near(x.bal, 102, 1e-9);
  near(x.lots[0].s, 0.55 / 1.02, 1e-9);
  near(x.div, 0.47 / 1.02 * 0.12, 1e-9);
});
test('48. 은퇴할 때 퇴직금 → IRP(이연퇴직소득)로 들어가고, 연봉이 0이면 연금계좌 세액공제가 없다', () => {
  const p = { birthYear: 1971, retireAge: 60, spendMonthly: 0, baseYear: 2026, salary: 0, annualSaving: 1e7, inflation: 0, returnRate: 0, cashRate: 0,
    severance: { amount: 1e8, years: 20 }, nps: { mode: 'direct', monthly: 0 }, accounts: [{ kind: 'IRP', balance: 1e7 }] };
  const r = E.simulate(p);
  assert.equal(r.refunds, 0);
  // 수익률 0: IRP 1,000만 + 5년 저축 5,000만(계좌가 IRP뿐이라 모두 IRP로) + 퇴직금 1억 = 1억 6,000만
  near(r.atRetire.bal.pension, 1.6e8);
  assert.ok(r.notes.some(n => n.includes('퇴직금')));
});

// ── 11/26 오후: 원문 대조 보정·새 돈 비중 ──
test('49. 국민연금 소득활동 감액은 출생연도별 수급 개시 연령부터 5년(제63조의2)', () => {
  const Y = new Date().getFullYear();
  const q = by => E.simulate({ birthYear: by, retireAge: Y - by + 1, planAge: 85, monthlyNeed: 2e6, inflation: 0, nps: { mode: 'direct', monthly: 1.5e6 }, workAfter: [{ who: 0, monthly: 9e6, untilAge: 75, kind: 'wage' }], accounts: [{ kind: '현금', balance: 5e8 }] });
  // 1967년생: 64세부터 받음 → 64~68세 깎임, 69세부터 안 깎임
  let r = q(1967), at = a => r.rows.find(x => x.age === a);
  assert.equal(E.npsClaimAge(1967), 64);
  assert.equal(E.npsClaimAge(1952), 60, '1952년생 이전은 60세'); assert.equal(E.npsClaimAge(1953), 61);
  assert.ok(at(65).publicPension < at(70).publicPension - 1, '65세는 깎이고 70세는 안 깎여야 함');
  assert.ok(at(68).publicPension < at(70).publicPension - 1, '68세까지 깎임');
  assert.ok(at(64).publicPension >= at(70).publicPension / 2 - 1, '감액은 연금의 절반까지');
  assert.ok(at(63).publicPension === 0, '64세 전에는 안 받음');
  assert.ok(Math.abs(at(69).publicPension - at(70).publicPension) < 1, '69세는 5년이 지나 안 깎임');
  // 1970년생: 65세부터 → 65~69세 깎임(옛 60~64세 기준이면 하나도 안 깎였을 것)
  r = q(1970); at = a => r.rows.find(x => x.age === a);
  assert.ok(at(69).publicPension < at(70).publicPension - 1, '69세는 깎이고 70세는 안 깎여야 함');
});
test('50. 65세 넘어 새로 고용되면 고용보험 없음', () => {
  const Y = new Date().getFullYear();
  const s = ra => E.simulate({ birthYear: Y - ra, retireAge: ra, planAge: 80, monthlyNeed: 2e6, inflation: 0, nps: { mode: 'direct', monthly: 0 }, workAfter: [{ who: 0, monthly: 2e6, untilAge: 79, kind: 'wage' }], accounts: [{ kind: '현금', balance: 5e8 }] }).rows.find(x => x.age === ra + 1).tax.social;
  assert.ok(s(66) < s(63) , `66세 시작 ${s(66)} < 63세 시작 ${s(63)}`);
});
test('51. 새로 넣는 돈 비중(newHoldings) — 없으면 지금 비중 그대로', () => {
  const Y = new Date().getFullYear();
  const base = { birthYear: Y - 40, retireAge: 50, planAge: 60, monthlyNeed: 1e6, inflation: 0, annualSaving: 1e8, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '해외주식', balance: 1e8, principal: 1e8, holdings: [{ w: 1, rate: 0.03, div: 0 }] }] };
  const a = E.simulate(base), q = JSON.parse(JSON.stringify(base)); q.accounts[0].newHoldings = [{ w: 1, rate: 0.12, div: 0 }];
  const b = E.simulate(q);
  const fa = a.atRetire.bal.foreign, fb = b.atRetire.bal.foreign;
  assert.ok(fb > fa * 1.2, `새 돈을 12%로 사면 은퇴 때 더 커야 함 ${fa} → ${fb}`);
  const q2 = JSON.parse(JSON.stringify(base)); q2.accounts[0].newHoldings = [{ w: 1, rate: 0.03, div: 0 }];
  assert.ok(Math.abs(E.simulate(q2).atRetire.bal.foreign - fa) < 1, '지금과 같은 비중이면 결과도 같아야 함');
});
test('52. 매년 저축을 어디에 넣나(savingShare) — 모르면 현금 빼고 투자 계좌 비율대로', () => {
  const Y = new Date().getFullYear();
  const base = { birthYear: Y - 40, retireAge: 45, planAge: 60, monthlyNeed: 1e6, inflation: 0, annualSaving: 1e8, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '해외주식', balance: 1e8, principal: 1e8, rate: 0 }, { kind: '현금', balance: 9e8, rate: 0 }] };
  const a = E.simulate(base).atRetire.bal;
  assert.ok(Math.abs(a.cash - 9e8) < 1 && Math.abs(a.foreign - 6e8) < 1, `모르면 현금에 안 넣음 ${a.cash} ${a.foreign}`);
  const q = JSON.parse(JSON.stringify(base)); q.accounts[0].savingShare = 0.25; q.accounts[1].savingShare = 0.75;
  const b = E.simulate(q).atRetire.bal;
  assert.ok(Math.abs(b.cash - (9e8 + 3.75e8)) < 1 && Math.abs(b.foreign - (1e8 + 1.25e8)) < 1, `몫대로 ${b.cash} ${b.foreign}`);
});
test('53. 월세 2,000만 초과 종합과세: 경비를 모르면 재산세만 경비(세금 더 많음), 넣으면 그만큼 줄어듦', () => {
  const Y = new Date().getFullYear();
  const mk = exp => E.simulate({ birthYear: Y - 65, retireAge: 65, planAge: 80, monthlyNeed: 2e6, inflation: 0, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '현금', balance: 5e8 }, { kind: '집', balance: 8e8, publicPrice: 5e8 }, { kind: '집', balance: 8e8, publicPrice: 5e8, use: 'rent', rent: 3e6, deposit: 1e8, ...(exp != null ? { expense: exp } : {}) }] })
    .rows.find(x => x.age === 66).tax.rent;
  const unk = mk(null), big = mk(1.5e7), small = mk(3e6);
  assert.ok(unk > small && small > big && big > 0, `모름 ${unk} > 경비 300만 ${small} > 경비 1,500만 ${big}`);
});
test('54. 연금 계좌 안 퇴직금 세금 모름: 근속 = 퇴직금 ÷ (연봉 ÷ 12)', () => {
  const Y = new Date().getFullYear();
  const mk = (sal, yrs) => E.simulate({ birthYear: Y - 55, retireAge: 56, planAge: 80, monthlyNeed: 2e6, inflation: 0, salary: sal, ...(yrs ? { severanceYearsInIrp: yrs } : {}), nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: 'IRP', balance: 2e8, severance: 1e8 }, { kind: '현금', balance: 1e8 }] });
  const tax = r => r.rows.filter(x => x.phase === 'retire').reduce((s, x) => s + x.taxTotal, 0);
  // 연봉 6,000만 → 월 500만 → 1억 ÷ 500만 = 20년, 직접 20년 넣은 것과 같아야 함
  assert.ok(Math.abs(tax(mk(6e7)) - tax(mk(0, 20))) < 1, '연봉으로 추정 = 20년');
  assert.ok(Math.abs(tax(mk(0)) - tax(mk(0, 10))) < 1, '연봉 없으면 10년');
});
test('55. 사업자: 세액공제율은 종합소득금액 4,500만, 서민형 ISA는 3,800만 기준', () => {
  const Y = new Date().getFullYear();
  const run = (o) => E.simulate(Object.assign({ birthYear: Y - 40, retireAge: 42, planAge: 60, monthlyNeed: 1e6, inflation: 0, annualSaving: 9e6, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '연금저축', balance: 1e7, savingShare: 1 }] }, o));
  const ref = r => r.rows.filter(x => x.phase === 'work').reduce((s, x) => s + (x.refund || 0), 0);
  const lo = ref(run({ bizIncome: 4e7 })), hi = ref(run({ bizIncome: 5e7 })), sal = ref(run({ salary: 5e7 })), none = ref(run({}));
  assert.ok(Math.abs(lo / 2 - 9e6 * 0.165) < 2, `순수입 4,000만 → 16.5% ${lo}`);
  assert.ok(Math.abs(hi / 2 - 9e6 * 0.132) < 2, `순수입 5,000만 → 13.2% ${hi}`);
  assert.ok(Math.abs(sal / 2 - 9e6 * 0.165) < 2, `연봉 5,000만 → 16.5% ${sal}`);
  assert.equal(none, 0, '소득 없으면 0');
});
test('56. 배당 비중 조정: 한 묶음 안 비중 옮기기와 그 세금', () => {
  // 해외주식 1억(원금 6,000만): 성장 7,000만(배당 0.6%) + 배당 3,000만(배당 3.5%). 배당 쪽 목표 0, 한 번에(frac 1)
  // 옮기는 돈 3,000만, 이익 = 3,000만 × (1 − 0.6) = 1,200만 → 세금 = (1,200만 − 250만) × 22% = 209만
  const x = { bal: 1e8, basis: 6e7, div: 0, rate: 0, lots: [{ r: 0.07, d: 0.006, s: 0.7 }, { r: 0.07, d: 0.035, s: 0.3 }] };
  const r = E.mixStep(x, 0, 1, g => E.foreignStockTax(g));
  near(r.gain, 1.2e7); near(r.tax, 2090000);
  near(x.bal, 1e8 - 2090000);
  assert.ok(x.lots.every(l => l.d < 0.02), '배당 쪽이 모두 성장 쪽으로');
  // 원금: 6,000만 × 0.7 + (3,000만 − 209만) = 7,091만
  near(x.basis, 6e7 * 0.7 + 3e7 - 2090000);
  // 한쪽만 있으면 아무것도 안 함
  const y = { bal: 1e8, basis: 5e7, lots: [{ r: 0.07, d: 0.006, s: 1 }] };
  assert.deepEqual(E.mixStep(y, 0.5, 1, () => 0), { gain: 0, tax: 0 });
});
test('57. 배당 비중 조정: 지금 비중 그대로면 결과가 같다', () => {
  const Y = new Date().getFullYear();
  const p = { birthYear: Y - 45, retireAge: 55, planAge: 90, spendMonthly: 3e6, inflation: 0.02, annualSaving: 1e7, salary: 5e7, nps: { mode: 'direct', monthly: 1e6 },
    accounts: [{ kind: '해외주식', balance: 2e8, principal: 1.5e8, holdings: [{ w: 60, rate: 0.07, div: 0.006 }, { w: 40, rate: 0.07, div: 0.035 }] }] };
  const a = E.simulate(p), b = E.simulate(p, null, { divMix: { x: [0.4], n: 3 } });
  near(E.netWealthAt(a, 90), E.netWealthAt(b, 90), 1e4);
  assert.equal(b.convTax, 0);
  // 배당 쪽을 모두 성장 쪽으로: 옮기는 세금이 생긴다
  const c = E.simulate(p, null, { divMix: { x: [0], n: 1 } });
  assert.ok(c.convTax > 0, '옮기는 세금');
});
test('58. 세액공제 환급은 그해 근로소득 결정세액까지(검토 H2)', () => {
  // 연봉 2,000만: 근로소득금액 = 2,000만 − (750만 + 500만×15%) = 1,175만, 과세표준 1,175만 − 150만 = 1,025만
  // 산출세액 1,025만 × 6% = 61.5만, 근로세액공제 61.5만 × 55% = 33.8만, 표준세액공제 13만 → 결정세액 14.7만, 지방세 포함 16.2만
  const run = s => E.simulate({ birthYear: 1980, retireAge: 60, planAge: 95, spendMonthly: 3e6, inflation: 0, annualSaving: 9e6, salary: s, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '연금저축', balance: 1e7, savingShare: 1 }] }).rows[0].refund;
  near(run(2e7), 161700, 2000);
  near(run(5e7), 9e6 * 0.165, 2);   // 결정세액이 충분하면 공제율대로
});
test('59. 납입 한도: 연금계좌 1인 연 1,800만, 넘는 돈은 현금(검토 M1)', () => {
  const r = E.simulate({ birthYear: 1980, retireAge: 60, planAge: 95, spendMonthly: 3e6, inflation: 0, cashRate: 0, returnRate: 0, annualSaving: 3e7, salary: 8e7, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '연금저축', balance: 0, savingShare: 1 }, { kind: '현금', balance: 0 }] });
  const w = r.rows[0];
  near(w.bal.pension, 1.8e7, 1);
  assert.ok(w.bal.cash >= 1.2e7 - 1, '넘는 1,200만은 현금(+환급)');
});
test('60. 세액공제 안 받은 납입금은 꺼낼 때 비과세 몫(nd)으로(검토 M2)', () => {
  // 소득이 없으면 공제가 없으니 넣은 900만 전부 nd → 55세 이후 꺼낼 때 그 몫엔 세금이 없어 연금계좌 세금이 작아야 함
  const p = s => ({ birthYear: 1970, retireAge: 57, planAge: 70, spendMonthly: 2e6, inflation: 0, cashRate: 0, returnRate: 0, annualSaving: 9e6, salary: s, nps: { mode: 'direct', monthly: 0 },
    accounts: [{ kind: '연금저축', balance: 0, savingShare: 1 }] });
  const tax = r => r.rows.filter(x => x.phase === 'retire').reduce((t, x) => t + x.tax.pensionAcct, 0);
  assert.ok(tax(E.simulate(p(0))) < 1, `소득 없으면 연금계좌 세금 0: ${tax(E.simulate(p(0)))}`);
  assert.ok(tax(E.simulate(p(8e7))) > 1e5, '공제받았으면 세금 있음');
});
test('61. 계획 나이·은퇴 나이 바로잡기, 은퇴 1년 안 증여 제안 안 함(검토 M4·M9)', () => {
  const Y = E.BASE_YEAR;
  const r = E.simulate({ birthYear: Y - 55, retireAge: 60, planAge: 50, spendMonthly: 1e6, nps: { mode: 'direct', monthly: 0 }, accounts: [{ kind: '현금', balance: 1e8 }] });
  assert.ok(r.params.planAge > 55 && r.params.retireAge <= r.params.planAge);
  const im = E.improvements2({ birthYear: Y - 60, retireAge: 60, planAge: 95, spendMonthly: 3e6, nps: { mode: 'direct', monthly: 1e6 }, spouse: { birthYear: Y - 58 },
    accounts: [{ kind: '해외주식', balance: 5e8, principal: 2e8, holdings: [{ w: 100, rate: 0.07, div: 0.006 }] }] });
  assert.ok(!im.list.some(x => x.id === 'giftToSpouse'), '이미 은퇴: 증여 제안 없음');
});
