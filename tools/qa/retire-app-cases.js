// 은퇴 설계 앱 화면 독립 점검 A: 조건 입력 상태(st) → rtxParams → 엔진 값 변환을 조합으로 넓게 시험해요.
// 기대값은 이 파일에서 따로 계산해요(앱 코드를 그대로 베끼지 않고 규칙 문장으로부터).
// 실행: (서버) cd 저장소 && python3 -m http.server 8811 & → node tools/qa/retire-app-cases.js [--n 3000] [--seed 7]
'use strict';
const { chromium } = require('playwright');
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const N = +arg('--n', 3000), SEED = +arg('--seed', 7), URL = arg('--url', 'http://localhost:8811/index.html');
let rs = SEED; const rnd = () => ((rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = a => a[Math.floor(rnd() * a.length)];
const NOW = new Date().getFullYear();

// ── 차원 ──
const D = {
  couple: [false, true],
  byMe: [1950, 1952, 1953, 1956, 1957, 1960, 1961, 1964, 1965, 1968, 1969, 1975, 1985, 1995, 2000, NOW - 15],
  bySp: [1952, 1953, 1956, 1957, 1960, 1961, 1964, 1965, 1968, 1969, 1980, 1990, 2000],
  ra: [30, 45, 50, 55, 60, 65, 70, 80],
  mode: ['grow', 'direct'],
  inc: ['wage', 'biz', 'both', 'none'],
  sev: ['yes-unk', 'yes-amt', 'yes-amt-y0', 'dc', 'no'],
  nps: ['know', 'auto'],
  npsStart: ['normal', 'early1', 'early3', 'early5', 'late1', 'late3', 'late5'],
  work: ['none', 'me-wage', 'me-biz', 'sp-wage', 'sp-biz', 'both'],
  saving: [0, 1200, 5000],
  invest: ['def', 'all', 'per'],
  saveMode: ['def', 'set'],
  newHold: [false, true],
  house: ['none', 'one-live', 'one-rent', 'multi'],
  region: ['대도시', '중소도시', '농어촌'],
  dependent: ['yes', 'no'],
  asm: ['default', 'custom', 'nulls'],
  planAge: [90, 95, 100],
  app: ['demo', 'noEstate', 'noDebt'],
};
const KINDS = ['현금', '해외주식', '국내주식', '국내상장 해외ETF', 'ISA', '연금저축', 'IRP', '빼기'];
const PENSION = k => ['연금저축', 'IRP'].includes(k), SHELTER = k => ['ISA', '연금저축', 'IRP'].includes(k);
const TAXABLE = k => ['해외주식', '국내주식', '국내상장 해외ETF'].includes(k), BASIS = k => ['해외주식', '국내상장 해외ETF', 'ISA'].includes(k);

function makeCase(c){
  const st = {couple: c.couple, by: {me: c.byMe, sp: c.couple ? c.bySp : null}, ra: c.ra, spend: pick([150, 300, 439, 800]),
    sal: {me: null, sp: null}, biz: {me: null, sp: null}, inc: {me: null, sp: null},
    sev: {me: {m: null, amt: null, yrs: null, unk: true}, sp: {m: null, amt: null, yrs: null, unk: true}},
    nps: c.nps, npsAmt: {me: null, sp: null}, npsY: {me: null, sp: null}, npsStart: {m: c.npsStart.replace(/\d/, ''), y: +(c.npsStart.match(/\d/) || [1])[0]},
    ...(c.couple ? {npsStartSp: (x => ({m: x.replace(/\d/, ''), y: +(x.match(/\d/) || [1])[0]}))(pick(D.npsStart))} : {}),   // 배우자는 따로(1.0.58)
    ptab: 'me', work: c.work !== 'none', wk: {me: {on: null, amt: null, to: 65, kind: '근로'}, sp: {on: null, amt: null, to: 65, kind: '근로'}},
    saving: c.saving, mode: c.mode, acc: [], saveMode: c.saveMode, saveShare: {}, newHold: {}, editNew: null,
    invest: c.invest, hold: [{nm: '', w: 100, r: 6, d: 1.5}], accHold: {}, editAcc: null,
    house: c.house !== 'none', houses: [], region: c.region, dependent: c.dependent, planAge: c.planAge,
    asm: c.asm === 'default' ? {infl: 2, cash: 2, savG: null, houseG: null} : c.asm === 'custom' ? {infl: pick([0, 2.5, 3, 7, 10]), cash: pick([0, 1.5, 3]), savG: pick([-10, 0, 3, 20]), houseG: pick([-10, 0, 3])} : {infl: 2.3, cash: 2, savG: null, houseG: null}};
  const people = c.couple ? ['me', 'sp'] : ['me'];
  for (const w of people) { const k = w === 'me' ? c.incMe : c.incSp; st.inc[w] = k;
    st.sal[w] = k === 'wage' || k === 'both' ? pick([3000, 6000, 12000]) : 0; st.biz[w] = k === 'biz' || k === 'both' ? pick([2000, 5000]) : null;
    const sv = w === 'me' ? c.sevMe : c.sevSp, q = st.sev[w];
    if (st.sal[w] > 0) { q.m = sv.startsWith('yes') ? 'yes' : sv; if (q.m === 'yes') { q.yrs = sv === 'yes-amt-y0' ? 0 : pick([1, 10, 25]); q.unk = sv === 'yes-unk'; if (!q.unk) q.amt = pick([500, 3000, 15000]); } }
    if (c.nps === 'know') st.npsAmt[w] = pick([0, 60, 130, 200]); else st.npsY[w] = pick([0, 9, 10, 20, 40]);
  }
  if (st.work) { const on = {me: /me|both/.test(c.work), sp: c.couple && /sp|both/.test(c.work)};
    if (!c.couple && c.work.startsWith('sp')) on.me = true;
    for (const w of people) { const q = st.wk[w]; q.on = on[w]; if (q.on) { q.amt = pick([50, 200]); q.kind = /biz/.test(c.work) && (c.work !== 'both' || w === 'sp') ? '사업·프리랜서' : '근로'; q.to = pick([70, 75, 100]); } else if (c.couple) q.on = false; }
  }
  // 계좌
  const n = 1 + Math.floor(rnd() * 8);
  for (let i = 0; i < n; i++) {
    const k = i === 0 && rnd() < 0.05 ? null : pick(KINDS), a = {key: 'k' + i, n: '계좌' + i, k, v: c.mode === 'direct' && rnd() < 0.1 ? 0 : pick([0.5, 100, 2500, 30000, 120000])};
    if (a.v === 0.5) a.v = 1;
    if (c.couple) { a.o = k === '현금' ? pick(['나', '배우자', '공동명의', undefined]) : pick(['나', '배우자', undefined]); if (a.o === '공동명의') a.js = pick([0, 30, 50, 100, undefined]); }
    if (PENSION(k)) { a.pu = rnd() < 0.4; if (!a.pu) { if (rnd() < 0.6) { a.sv = Math.floor(a.v * pick([0.2, 0.5])); if (rnd() < 0.5) a.st = pick([0, 100]); else if (rnd() < 0.5) a.sy = pick([5, 20]); } if (rnd() < 0.5) a.nd = Math.floor(a.v * 0.2); } }
    if (BASIS(k)) { a.bu = rnd() < 0.4; if (!a.bu && rnd() < 0.9) a.bs = Math.floor(a.v * pick([0.5, 1, 1.3])); }
    st.acc.push(a);
  }
  const inv = st.acc.filter(a => TAXABLE(a.k) || SHELTER(a.k));
  const lots = sh => { const m = 1 + Math.floor(rnd() * 3), ws = m === 1 ? [100] : m === 2 ? [60, 40] : [50, 30, 20]; return ws.map(w => ({nm: '', w, r: pick([0, 4.5, 7, 9, 12]), d: sh ? 0 : pick([0, 0.5, 3.5, 8])})); };
  if (c.invest === 'all') st.hold = lots(false);
  if (c.invest === 'per') inv.forEach(a => { if (rnd() < 0.85) st.accHold[st.acc.indexOf(a)] = lots(SHELTER(a.k)); });
  if (c.saveMode === 'set') { const rows = [...inv.map(a => st.acc.indexOf(a)), ...(st.acc.some(a => a.k === '현금') ? ['cash'] : [])];
    let left = 100; rows.forEach((r, j) => { const v = j === rows.length - 1 ? left : Math.floor(rnd() * (left + 1)); st.saveShare[r] = v; left -= v; }); }
  if (c.newHold) inv.forEach(a => { if (rnd() < 0.6) st.newHold[st.acc.indexOf(a)] = lots(SHELTER(a.k)); });
  // 집
  const house = use => ({pub: pick([20000, 50000, 120000]), use, rent: use === 'rent' ? pick([0, 100, 250]) : null, dep: use === 'rent' ? pick([0, 5000]) : null, since: pick([null, 1990, 2015, NOW]), reg: rnd() < 0.3,
    ...(c.couple ? {o: pick(['나', '배우자', '공동명의']), js: pick([undefined, 0, 40, 100])} : {}), ...(use === 'rent' && rnd() < 0.5 ? {expU: false, exp: pick([0, 300])} : {})});
  if (c.house === 'one-live') st.houses = [house('live')];
  else if (c.house === 'one-rent') st.houses = [house('rent')];
  else if (c.house === 'multi') st.houses = [house('live'), house('rent'), house('empty'), ...(rnd() < 0.3 ? [{pub: null, use: 'rent', rent: 50}] : [])];
  else st.houses = [{pub: null, use: 'live'}];
  return st;
}
const APP = {demo: null, noEstate: {estate: 0}, noDebt: {debt: 0, repay: 0}};

// ── 기대값(규칙 문장으로 따로 계산) ──
const lawClaim = by => by <= 1952 ? 60 : by <= 1956 ? 61 : by <= 1960 ? 62 : by <= 1964 ? 63 : by <= 1968 ? 64 : 65;   // 국민연금법 부칙(1998) 수급 개시 연령
function expected(st, app){
  const direct = st.mode === 'direct', base = direct ? Math.max(NOW, st.by.me + st.ra) : NOW, nowAge = base - st.by.me;
  // 11/29 규칙: 내가 지금(2026) 이미 받는 나이가 지났으면 일찍·늦게를 묻지 않음(적용 안 함). 사람마다 이미 받는 나이가 지났으면 그 나이 그대로
  // 1.0.58: 사람마다 고른 시기(배우자 npsStartSp, 없으면 나와 같게)
  const offOf = q => q.m === 'early' ? -q.y : q.m === 'late' ? q.y : 0, qOf = w => w === 'sp' ? st.npsStartSp || st.npsStart : st.npsStart;
  const startOf = w => lawClaim(st.by[w]) <= NOW - st.by[w] ? lawClaim(st.by[w]) : lawClaim(st.by[w]) + offOf(qOf(w));
  // 11/29 규칙: '잘 몰라요' 국민연금 소득 = 연봉을 아는 사람(불려서 계산 + 월급·사업 소득 있음)은 max(연봉, 사업)/12, 모르면 입력한 평균 월급, 비우면 A값 3,193,511원
  const working = !direct && st.by.me + st.ra > NOW;   // 이미 은퇴: 지금 소득은 쓰지 않아요
  const npsInc = w => working && (st.sal[w] > 0 || st.biz[w] > 0) ? Math.max(st.sal[w] || 0, st.biz[w] || 0) / 12 * 1e4 : (st.npsInc && st.npsInc[w] > 0 ? st.npsInc[w] * 1e4 : 3193511);
  const retY = st.by.me + st.ra, left = Math.max(0, retY - NOW);
  const person = w => { const o = {};
    if (working) { o.salary = (st.sal[w] || 0) * 1e4; if (st.biz[w] > 0) o.bizIncome = st.biz[w] * 1e4; }
    o.nps = st.nps === 'know' ? {mode: 'direct', monthly: (st.npsAmt[w] || 0) * 1e4, startAge: startOf(w)}
      : {mode: 'auto', years: st.npsY[w] || 0, monthlyIncome: npsInc(w), startAge: startOf(w)};
    const q = st.sev[w];
    if (!direct && st.sal[w] > 0 && q.m === 'yes' && retY > NOW) { const tot = (q.yrs || 0) + left;
      const amt = q.unk || !(q.amt > 0) ? st.sal[w] / 12 * tot : q.yrs > 0 ? q.amt / q.yrs * tot : q.amt; o.severance = {amount: amt * 1e4, years: Math.max(1, Math.round(tot))}; }
    const sy = st.acc.find(a => PENSION(a.k) && !a.pu && a.sy > 0 && (a.o === '배우자') === (w === 'sp')); if (sy) o.severanceYearsInIrp = sy.sy;
    return o; };
  const p = {baseYear: base, birthYear: st.by.me, retireAge: st.ra, planAge: st.planAge || 95, spendMonthly: st.spend * 1e4, inflation: st.asm.infl / 100, returnRate: 0.06, cashRate: st.asm.cash / 100,
    region: st.region, dependent: st.dependent === 'yes', annualSaving: direct || st.ra <= nowAge ? 0 : st.saving * 1e4, debt: direct ? 0 : app.debt, annualRepay: direct ? 0 : app.repay, debtMode: !direct && st.by.me + st.ra <= NOW ? 'yearly' : 'lump', ...person('me')};
  if (st.asm.savG != null && !direct) p.savingGrowth = st.asm.savG / 100;
  if (st.asm.houseG != null) p.houseGrowth = st.asm.houseG / 100;
  if (st.couple) p.spouse = {birthYear: st.by.sp, ...person('sp')};
  const ppl = st.couple ? ['me', 'sp'] : ['me'];
  if (st.work) p.workAfter = ppl.filter(w => st.wk[w].on && st.wk[w].amt > 0).map(w => ({who: w === 'me' ? 0 : 1, monthly: st.wk[w].amt * 1e4, untilAge: st.wk[w].to, kind: st.wk[w].kind === '근로' ? 'wage' : 'business'}));
  const cashA = st.acc.filter(a => a.k === '현금'), cashV = cashA.reduce((t, a) => t + (a.v || 0), 0);
  const defLots = k => PENSION(k) ? [{w: 100, rate: 0.045, div: 0}] : k === 'ISA' ? [{w: 100, rate: 0.06, div: 0}] : [{w: 100, rate: 0.06, div: 0.015}];
  const toLots = (H, k) => H.filter(h => h.w > 0).map(h => ({w: h.w, rate: h.r / 100, div: SHELTER(k) ? 0 : h.d / 100}));
  p.accounts = [];
  st.acc.forEach((a, i) => {
    if (!a.k || a.k === '빼기') return;
    // 현금 줄 몫은 현금 계좌 잔액 비율로, 현금 잔액이 모두 0이면 똑같이(11/29 규칙: 저축이 사라지면 안 됨)
    const share = a.k === '현금' ? (st.saveShare.cash || 0) * (cashV ? (a.v || 0) / cashV : 1 / cashA.length) : st.saveShare[i] || 0;
    if (!(a.v > 0) && !(share > 0 && st.saveMode === 'set')) return;   // 잔액 0이면 저축을 넣는 계좌만
    const o = {kind: a.k, balance: a.v * 1e4, name: a.n};   // name: 레포트 표시용(계산에는 안 씀)
    if (st.couple) { o.owner = a.o || '나'; if (o.owner === '공동명의') o.share = (a.js ?? 50) / 100; }
    if (PENSION(a.k) && !a.pu) { if (a.sv > 0) { o.severance = a.sv * 1e4; if (a.st != null) o.severanceTax = a.st * 1e4; } if (a.nd > 0) o.nonDeductible = a.nd * 1e4; }
    if (BASIS(a.k) && !a.bu && a.bs != null) o.principal = a.bs * 1e4;
    if (TAXABLE(a.k) || SHELTER(a.k)) {
      const H = st.invest === 'all' ? st.hold : st.invest === 'per' ? st.accHold[i] : null;
      if (H && H.length) o.holdings = toLots(H, a.k); else { o.holdings = defLots(a.k); o.assumed = true; }
      if (st.newHold[i] && st.newHold[i].length) o.newHoldings = toLots(st.newHold[i], a.k);
    }
    if (st.saveMode === 'set' && share > 0) o.savingShare = share / 100;
    p.accounts.push(o);
  });
  // 11/29 규칙: pensionRate = 연금저축·IRP 종목 수익률의 잔액 가중 평균 → 없으면 기본값(또는 수익률 미선택)이면 4.5% → 아니면 투자 계좌 전체 가중 평균(없으면 4.5%)
  { const wavg = f => { let v = 0, t = 0; p.accounts.filter(a => f(a.kind) && a.holdings).forEach(a => { const W = a.holdings.reduce((q, h) => q + h.w, 0) || 1; a.holdings.forEach(h => { const x = a.balance * h.w / W; v += x; t += x * h.rate; }); }); return v > 0 ? t / v : null; };
    const pr = wavg(PENSION); p.pensionRate = pr != null ? pr : (st.invest === 'def' || !st.invest) ? 0.045 : (wavg(k => TAXABLE(k) || SHELTER(k)) ?? 0.045); }
  if (st.house) { const pubT = st.houses.reduce((t, h) => t + (h.pub || 0), 0);
    st.houses.filter(h => h.pub > 0).forEach(h => { const o = {kind: '집', balance: app.estate > 0 ? app.estate * h.pub / pubT : h.pub * 1e4, publicPrice: h.pub * 1e4, use: h.use || 'live'};
      if (h.since) o.since = h.since;
      if (st.couple) { o.owner = h.o || '나'; if (o.owner === '공동명의') o.share = (h.js ?? 50) / 100; }
      if (h.use === 'rent') { o.rent = (h.rent || 0) * 1e4; o.deposit = (h.dep || 0) * 1e4; o.registered = !!h.reg; if (h.expU === false && h.exp != null) o.expense = h.exp * 1e4; }
      p.accounts.push(o); }); }
  return p;
}
// 깊은 비교(숫자는 상대 1e-9)
function diff(a, b, path = '', out = []){
  if (typeof a === 'number' && typeof b === 'number') { if (!(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)))) out.push(`${path}: 앱 ${a} / 기대 ${b}`); return out; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], path + '.' + k, out); return out; }
  if (a !== b) out.push(`${path}: 앱 ${JSON.stringify(a)} / 기대 ${JSON.stringify(b)}`);
  return out;
}
// 값 자체 점검: NaN·undefined·음수·범위
function sanity(p, st){
  const bad = [];
  const walk = (v, path) => { if (v === undefined) bad.push(path + ' undefined'); else if (typeof v === 'number') { if (!isFinite(v)) bad.push(path + ' ' + v); else if (v < 0 && !/rate|Growth|share/i.test(path)) bad.push(path + ' 음수 ' + v); }
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path + '.' + k); };
  walk(p, 'p');
  for (const a of p.accounts) { if (a.share != null && !(a.share >= 0 && a.share <= 1)) bad.push('share 범위 ' + a.share);
    for (const h of a.holdings || []) if (!(h.w > 0)) bad.push('holding w ' + h.w);
    if (/ISA|연금|IRP/.test(a.kind) && (a.holdings || []).some(h => h.div)) bad.push('ISA·연금 배당 ' + a.kind); }
  const ss = p.accounts.reduce((t, a) => t + (a.savingShare || 0), 0);
  // 나눌 계좌(투자 계좌·현금)가 하나도 없으면 화면에서 '직접 나누기'를 마칠 수 없어서(합 100% 필요) 이 검사는 나눌 계좌가 있을 때만
  const canSplit = st.acc.some(a => TAXABLE(a.k) || SHELTER(a.k) || a.k === '현금');
  if (st.saveMode === 'set' && p.annualSaving > 0 && canSplit && Math.abs(ss - 1) > 1e-9) bad.push('savingShare 합 ' + ss);
  for (const x of [p, p.spouse].filter(Boolean)) { if (!(x.nps.startAge >= 55 && x.nps.startAge <= 70)) bad.push('startAge ' + x.nps.startAge); if (x.severance && !(x.severance.years >= 1)) bad.push('퇴직 연수 ' + x.severance.years); }
  return bad;
}

(async () => {
  const t0 = Date.now();
  const b = await chromium.launch(); const page = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL); await page.waitForTimeout(1200); await page.evaluate(() => loadDemo()); await page.waitForTimeout(2000);
  const demo = await page.evaluate(() => { const a = rtxAppData(); return {estate: a.estate, debt: a.debt, repay: a.repay}; });
  // 조합 만들기(무작위 + 짝 덮기 측정)
  const keys = Object.keys(D), cases = [];
  const pairs = new Set(), allPairs = new Set();
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) for (const x of D[keys[i]]) for (const y of D[keys[j]]) allPairs.add(`${keys[i]}=${x}|${keys[j]}=${y}`);
  const ext = {incMe: D.inc, incSp: D.inc, sevMe: D.sev, sevSp: D.sev};
  for (let n = 0; n < N; n++) {
    const c = {}; for (const k of keys) c[k] = pick(D[k]); for (const [k, v] of Object.entries(ext)) c[k] = pick(v);
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) pairs.add(`${keys[i]}=${c[keys[i]]}|${keys[j]}=${c[keys[j]]}`);
    cases.push(c);
  }
  // 국민연금 나이 경계 전수: 출생연도 × 받는 시기 × 앎/모름 × 혼자/부부
  for (const by of [1950, 1952, 1953, 1956, 1957, 1960, 1961, 1964, 1965, 1968, 1969, 2000]) for (const ns of D.npsStart) for (const nps of D.nps) for (const couple of [false, true])
    cases.push({...cases[0], byMe: by, bySp: by, npsStart: ns, nps, couple, mode: 'grow', ra: 60, _boundary: true});
  const problems = new Map(), add = (kind, msg, c) => { const k = kind + ' | ' + msg.replace(/[\d.]+/g, '#'); if (!problems.has(k)) problems.set(k, {kind, msg, n: 0, ex: c}); problems.get(k).n++; };
  let simOk = 0, optOk = 0, BATCH = 40;
  for (let s = 0; s < cases.length; s += BATCH) {
    const chunk = cases.slice(s, s + BATCH).map((c, j) => { const st = makeCase(c); const app = c.app === 'demo' ? demo : {...demo, ...APP[c.app]}; return {c, st, app, opt: (s + j) % 25 === 0}; });
    const res = await page.evaluate(list => list.map(({st, app, opt}) => {
      try { const p = rtxParams(JSON.parse(JSON.stringify(st)), app); const r = Retire.simulate(p, null, {}); const m = Retire.sustainableMonthly(p, {});
        const badF = []; r.rows.forEach(x => { const walk = (v, path) => { if (typeof v === 'number') { if (!isFinite(v)) badF.push(x.age + path); } else if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) walk(y, path + '.' + k); }; walk(x, ''); if (x.phase === 'retire') ['need', 'publicPension', 'taxTotal', 'short'].forEach(k => { if (!isFinite(x[k])) badF.push(x.age + '.' + k + '=' + x[k]); }); });
        const fin = !badF.length;
        let o = null, mo = null; if (opt) { o = Retire.optimize(p); mo = Retire.sustainableMonthly(p, o); }
        return {p, last: r.lastAge, m, fin, badF: badF.slice(0, 3), rows: r.rows.length, mo, o};
      } catch (e) { return {err: String(e && e.stack || e)}; } }), chunk.map(({st, app, opt}) => ({st, app, opt})));
    res.forEach((r, j) => { const {c, st, app} = chunk[j];
      if (r.err) return add('실행 오류', r.err.split('\n')[0], {c, st});
      const e = expected(st, app);
      diff(r.p, e).forEach(m => add('값 불일치', m, {c, st}));
      sanity(r.p, st).forEach(m => add('값 이상', m, {c, st}));
      if (!(isFinite(r.last) && r.fin && r.rows > 0)) add('시뮬레이션', `lastAge ${r.last} rows ${r.rows} 유한 아님 ${r.badF.join(',')}`, {c, st}); else simOk++;
      if (!(isFinite(r.m) && r.m >= 0)) add('최대 월 생활비', 'sustainableMonthly ' + r.m, {c, st});
      if (r.mo != null) { if (isFinite(r.mo) && r.mo >= 0) optOk++; else add('optimize', 'max ' + r.mo, {c, st}); }
    });
  }
  const out = {cases: cases.length, simOk, optChecked: optOk, pairCover: `${pairs.size}/${allPairs.size}`, sec: Math.round((Date.now() - t0) / 1000), pageErrors: errs,
    problems: [...problems.values()].sort((a, b) => b.n - a.n).map(p => ({kind: p.kind, n: p.n, msg: p.msg, example: {dims: p.ex.c, st: {by: p.ex.st.by, ra: p.ex.st.ra, mode: p.ex.st.mode, npsStart: p.ex.st.npsStart, nps: p.ex.st.nps, couple: p.ex.st.couple}}}))};
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
