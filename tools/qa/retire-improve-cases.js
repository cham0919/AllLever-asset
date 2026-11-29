// 계획 개선하기 경우 테스트(11/29): 사람 수 × 보유 종목 × 연금계좌·ISA 유무 × 일하는 중/이미 은퇴 × 생활비(넉넉/부족) 조합마다
// 엔진(optimize · improvements2 · divMixAdvice)을 돌려 아래 규칙을 확인한다.
// 실행: node tools/qa/retire-improve-cases.js [--quick]
const E = require('../../js/retire.js');
const Y = E.BASE_YEAR;
const quick = process.argv.includes('--quick');
const fails = [], warns = [];
const fail = (c, m) => fails.push(`[${c}] ${m}`), warn = (c, m) => warns.push(`[${c}] ${m}`);
const fin = v => typeof v === 'number' && Number.isFinite(v);

function mkCase({couple, hold, pen, isa, working, spend}) {
  const stock = hold === 'none' ? [] : [{kind: '해외주식', balance: 3e8, principal: 2e8,
    holdings: hold === 'growth' ? [{w: 100, rate: 0.08, div: 0.006}] : hold === 'div' ? [{w: 100, rate: 0.06, div: 0.035}] : [{w: 60, rate: 0.08, div: 0.006}, {w: 40, rate: 0.06, div: 0.035}]}];
  const accounts = [{kind: '현금', balance: 5e7}, ...stock,
    ...(pen ? [{kind: 'IRP', balance: 8e7, holdings: [{w: 100, rate: 0.07}]}] : []),
    ...(isa ? [{kind: 'ISA', balance: 3e7, holdings: [{w: 100, rate: 0.07}]}] : []),
    {kind: '집', balance: 8e8, publicPrice: 5e8}];
  const p = {birthYear: working ? Y - 45 : Y - 60, retireAge: working ? 55 : 60, planAge: 95, spendMonthly: spend, inflation: 0.02, baseYear: Y,
    annualSaving: working ? 3e7 : 0, salary: working ? 7e7 : 0, nps: {mode: 'direct', monthly: 1.2e6}, accounts};
  if (couple) p.spouse = {birthYear: p.birthYear + 2, salary: working ? 4e7 : 0, nps: {mode: 'direct', monthly: 6e5}};
  return p;
}
const dims = {couple: [false, true], hold: ['none', 'growth', 'div', 'both'], pen: [false, true], isa: [false, true], working: [true, false], spend: [3e6, 9e6]};
let combos = [{}];
for (const [k, vs] of Object.entries(dims)) combos = combos.flatMap(c => vs.map(v => ({...c, [k]: v})));
if (quick) combos = combos.filter((_, i) => i % 4 === 0);

const t0 = Date.now();
let n = 0, itemsSeen = {}, hintsSeen = {}, appliedSeen = {};
for (const c of combos) {
  const id = Object.entries(c).map(([k, v]) => `${k}=${v}`).join(' ');
  const P = mkCase(c);
  try {
    // 1) 엔진이 고른 방법: 아무것도 안 할 때보다 최대 월 생활비가 줄면 안 됨
    const o = E.optimize(P);
    Object.keys(o).forEach(k => appliedSeen[k] = (appliedSeen[k] || 0) + 1);
    const m0 = E.sustainableMonthly(P, {}), m1 = E.sustainableMonthly(P, o);
    if (!fin(m0) || !fin(m1)) fail(id, '최대 월 생활비가 숫자가 아님');
    if (m1 < m0 - 1000) fail(id, `optimize가 월 생활비를 줄임 ${m0} → ${m1} (${JSON.stringify(o)})`);
    if (o.fillPension && !(c.working)) fail(id, '일하지 않는데 연금계좌 납입 적용');
    if ((o.pensionEarly || o.pensionLast) && !c.pen && !o.fillPension) fail(id, '연금계좌 없는데 연금 인출 방법 적용');
    if (o.harvest && c.hold === 'none') fail(id, '해외주식 없는데 비과세 매도 적용');
    // 2) 최대 월 생활비가 정말 최대인지: 그 금액은 계획 나이까지 버티고, 1만원 더 쓰면 못 버팀
    const r = E.simulate(P, m1, o), r2 = E.simulate(P, m1 + 1e4, o);
    if (r.lastAge < 95) fail(id, `최대 월 생활비 ${m1}로도 ${r.lastAge}세에 바닥`);
    if (r2.lastAge >= 95 && m1 < 4.99e7) warn(id, `1만원 더 써도 버팀(정밀도) ${m1}`);
    // 3) 직접 해야 하는 방법(improvements2): 조건과 효과
    const im = E.improvements2(P);
    for (const x of im.list) {
      itemsSeen[x.id] = (itemsSeen[x.id] || 0) + 1;
      if (x.id === 'giftToSpouse' && (!c.couple || c.hold === 'none')) fail(id, '부부 아님/해외주식 없음인데 증여 제안');
      if (x.id === 'fillPension' && (c.pen || !c.working)) fail(id, '연금계좌 있음/일 안 함인데 연금계좌 개설 제안');
      if (x.id === 'openIsa' && (c.isa || !c.working)) fail(id, 'ISA 있음/일 안 함인데 ISA 개설 제안');
      if (!(x.monthlyGain > 1000 || (x.monthlyGain > -1000 && x.saving > 1e6))) fail(id, `효과 없는 방법이 목록에 ${x.id} m${x.monthlyGain} w${Math.round(x.saving)}`);
      if (x.monthlyGain < -1000) fail(id, `월 생활비가 주는 방법이 목록에 ${x.id}`);
    }
    // 4) 배당 비중 조정
    const d = E.divMixAdvice(P, o);
    (d.hint || []).forEach(h => hintsSeen[h.kind] = (hintsSeen[h.kind] || 0) + 1);
    if (d.best) {
      itemsSeen.divMix = (itemsSeen.divMix || 0) + 1;
      if (c.hold !== 'both') fail(id, '성장주·배당주 둘 다 없는데 비중 조정 제안');
      const b = d.best;
      if (!b.x.every(v => v == null || (v >= 0 && v <= 1))) fail(id, `비중 범위 밖 ${b.x}`);
      if (!(b.n >= 1 && b.n <= 5)) fail(id, `나누는 햇수 범위 밖 ${b.n}`);
      if (!(b.convTax >= 0)) fail(id, `교체 양도세 음수 ${b.convTax}`);
      if (b.monthlyGain < -1000) fail(id, `비중 조정이 월 생활비를 줄임 ${b.monthlyGain}`);
    }
    if (c.hold === 'growth' && !(d.hint || []).some(h => h.kind === 'growthOnly')) fail(id, '성장주만인데 안내 없음');
    if (c.hold === 'div' && !(d.hint || []).some(h => h.kind === 'divOnly')) fail(id, '배당주만인데 안내 없음');
    if ((c.hold === 'none' || c.hold === 'both') && (d.hint || []).length) fail(id, `안내가 나오면 안 됨 ${d.hint.map(h => h.kind)}`);
    // 5) 오늘~계획 나이 세금 합계가 숫자인지
    if (!fin(E.taxAll(E.simulate(P, null, o)))) fail(id, 'taxAll이 숫자가 아님');
    // 6) 함께 적용(improveAll): 개별 최고보다 나쁘면 안 됨, 아무것도 안 할 때보다 나쁘면 안 됨
    const ids = [...im.list.map(x => x.id), ...(d.best ? ['divMix'] : [])];
    if (ids.length) {
      const A = E.improveAll(P, ids), mAll = E.sustainableMonthly(P, A.opt), best1 = Math.max(...im.list.map(x => x.monthlyGain), d.best ? d.best.monthlyGain : 0);
      if (mAll < m1 - 1000) fail(id, `함께 적용이 지금보다 나쁨 ${mAll - m1}`);
      if (mAll - m1 < best1 - 1e4) fail(id, `함께 적용(${mAll - m1})이 개별 최고(${best1})보다 작음 · 넣은 것 ${A.ids}`);
      if (A.skipped.length) warn(id, `함께 하면 효과가 줄어 뺀 방법: ${A.skipped}`);
    }
  } catch (e) { fail(id, '오류: ' + e.message); }
  n++;
  if (n % 16 === 0) process.stderr.write(`  ${n}/${combos.length} (${Math.round((Date.now() - t0) / 1000)}초)\n`);
}
console.log(`방법이 나온 횟수: 직접 ${JSON.stringify(itemsSeen)} · 이미 적용 ${JSON.stringify(appliedSeen)} · 안내 ${JSON.stringify(hintsSeen)}`);
if (warns.length) console.log(`경고 ${warns.length}개\n` + warns.slice(0, 30).join('\n'));
if (fails.length) { console.log(`✗ 실패 ${fails.length}개 / ${n}개\n` + fails.slice(0, 60).join('\n')); process.exit(1); }
console.log(`✓ 경우 ${n}개 모두 통과 · ${Math.round((Date.now() - t0) / 1000)}초`);
