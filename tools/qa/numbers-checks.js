// 화면 숫자 점검: 앱 화면에 보이는 금액이 엑셀 원본에서 따로 계산한 값과 맞는지 봐요.
//  - 원본: tools/qa/numbers-raw.py가 openpyxl로 읽어요(앱의 엑셀 읽기와 다른 방법)
//  - 기대값: 이 파일이 원본만으로 직접 계산해요(수입·지출·저축·남은 돈, 대분류·중분류·순자산, 저축·투자 수익 나누기, 홈 구성, 예산)
//  - 비교: ① 앱 계산 함수(bMonth·aMonth·flowOf) ② 실제 화면 글자 (홈·자산·가계부 예산·레포트, 데이터가 있는 모든 달)
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/numbers-checks.js   (날짜는 2026-03-28로 고정)
'use strict';
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const RAW = JSON.parse(execFileSync('python3', [path.join(__dirname, 'numbers-raw.py'), 'demo.xlsx', 'demo2025.xlsx'], {cwd: ROOT}).toString());
const R = Object.fromEntries(RAW.map(x => [x.year, x])), TODAY = {y: 2026, m: 3, d: 28};
const PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m);

/* ── 원본만으로 계산 ── */
const KINDS = ['수입', '고정비', '변동비', '저축'];
function ledger(y, m){
  const M = R[y]?.months[m]; if (!M) return null;
  const src = M.tx ?? M.items.map(i => ({kind: i.kind, amt: i.amt || 0}));
  const s = Object.fromEntries(KINDS.map(k => [k, src.filter(t => t.kind === k).reduce((a, t) => a + t.amt, 0)]));
  const r = {income: s['수입'], fixed: s['고정비'], variable: s['변동비'], save: s['저축']};
  r.expense = r.fixed + r.variable; r.left = r.income - r.expense - r.save; r.has = src.some(t => t.amt); return r;
}
const wrap = (m, y) => m < 1 ? [m + 12, y - 1] : [m, y];
const key = a => `${a.big}|${a.mid}|${a.small}`;
function assetsAt(y, m){ [m, y] = wrap(m, y); const L = R[y]?.assets || []; return {y, m, L, has: L.some(a => a.v[m - 1] != null),
  val: a => { const b = L.find(x => key(x) === key(a)); return b?.v[m - 1] ?? 0; }}; }
function assetTotals(y, m){
  const A = assetsAt(y, m); if (!A.has) return null;
  const by = big => A.L.filter(a => a.big === big).reduce((s, a) => s + (a.v[m - 1] ?? 0), 0);
  const liquid = by('유동자산'), fixedA = by('비유동자산'), debt = by('부채');
  const mids = {}; for (const a of A.L) mids[a.big + '|' + a.mid] = (mids[a.big + '|' + a.mid] || 0) + (a.v[m - 1] ?? 0);
  return {liquid, fixedA, debt, total: liquid + fixedA, net: liquid + fixedA - debt, mids};
}
function prinAt(y, a, m){ for (let k = m; k >= 1; k--){ const p = a.p?.[k - 1]; if (p != null) return p; }
  const b = R[y - 1]?.assets.find(x => key(x) === key(a)); if (b?.p) for (let k = 12; k >= 1; k--) if (b.p[k - 1] != null) return b.p[k - 1]; return null; }
function flow(y, m, groups){   // 저축 = 현금성 변화 + 원금 변화(금융투자) + 부채 감소, 부동산은 시세(수익)
  const c = assetTotals(y, m), [pm, py] = wrap(m - 1, y), p = assetTotals(py, pm); if (!c || !p) return null;
  const C = assetsAt(y, m), Pv = assetsAt(py, pm); let save = 0;
  R[y].assets.forEach((a, i) => { const dv = C.val(a) - Pv.val(a), g = groups[y][i];
    if (a.big === '부채'){ save -= dv; return; }
    if (g === 'estate') return;
    if (g === 'invest'){ const p1 = prinAt(y, a, m), p0 = py === y ? prinAt(y, a, pm) : prinAt(y, a, 0); if (p1 != null && p0 != null) save += p1 - p0; return; }
    save += dv; });
  return {save, gain: (c.net - p.net) - save, dNet: c.net - p.net};
}
function budget(y, m, day){   // 예산이 있는 지출 항목의 예산 합계와 오늘까지 쓴 돈
  const M = R[y].months[m], its = M.items.filter(i => ['고정비', '변동비'].includes(i.kind) && i.bud > 0);
  const total = its.reduce((s, i) => s + i.bud, 0), spent = (M.tx || []).filter(t => t.d <= day && its.some(i => i.kind === t.kind && i.name === t.name)).reduce((s, t) => s + t.amt, 0);
  return {total, spent, left: total - spent, items: its.map(i => ({name: i.name, bud: i.bud, spent: (M.tx || []).filter(t => t.d <= day && t.kind === i.kind && t.name === i.name).reduce((s, t) => s + t.amt, 0)}))};
}

/* ── 화면 글자 → 숫자 ('5억 7,015만원', '+900만원', '1,400,000원', '2.8만', '▲ 150만원') ── */
function money(s){
  if (s == null) return null; s = String(s).replace(/\s/g, '');
  let sign = 1; if (/^[-−▼]/.test(s)) sign = -1; s = s.replace(/^[+\-−▲▼]/, '');
  const m = s.match(/^(?:([\d,]+)억)?(?:([\d,.]+)만)?([\d,]+)?원?$/); if (!m || !(m[1] || m[2] || m[3])) return null;
  const n = x => x ? Number(x.replace(/,/g, '')) : 0;
  const v = n(m[1]) * 1e8 + n(m[2]) * 1e4 + n(m[3]), prec = m[2] ? (m[2].includes('.') ? 1e3 : 1e4) : m[1] && !m[3] ? 1e8 : 1;
  return {v: sign * v, prec};
}
const near = (txt, want, what) => { const g = money(txt); if (!g){ P(`${what}: 화면 글자를 못 읽었어요 (${txt})`); return false; }
  if (Math.abs(g.v - want) > g.prec){ P(`${what}: 화면 ${txt} ≠ 원본 계산 ${want.toLocaleString('ko-KR')}원`); return false; } return true; };
const pick = (t, re) => (t.match(re) || [])[1];

(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  await ctx.addInitScript(() => { const D = Date, fixed = new D(2026, 2, 28, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  await p.goto('http://localhost:8811/index.html'); await wait(900);
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'demo'}); S.unit = 'short'; render(); });
  await wait(400);
  // 홈 분류(금융투자·현금·부동산)는 앱 설정을 따라요. 원본과 같은 줄 순서인지 먼저 확인
  const groups = {}, names = await ev(() => Object.fromEntries(Object.entries(S.yAll).map(([y, Y]) => [y, Y.assets.map(a => ({k: a.big + '|' + a.mid + '|' + a.small, g: homeGroupOf(a) || 'none'}))])));
  for (const y of Object.keys(R)){ const raw = R[y].assets.map(key), app = names[y].map(x => x.k);
    if (raw.join() !== app.join()) P(`${y}년 자산 항목 순서·이름이 원본과 달라요`); groups[y] = names[y].map(x => x.g); }

  /* ① 앱 계산 함수 ↔ 원본 계산 (모든 연도·달) */
  let nCalc = 0;
  for (const y of Object.keys(R).map(Number)) for (let m = 1; m <= 12; m++){
    const L = ledger(y, m), A = assetTotals(y, m), F = flow(y, m, groups);
    const app = await ev(({y, m}) => { const b = bMonth(m, y), a = aMonth(m, y), f = flowOf(m, y); return {b: {income: b.income, fixed: b.fixed, variable: b.variable, expense: b.expense, save: b.save, left: b.left}, a: a.has ? {liquid: a.liquid, fixedA: a.fixedA, debt: a.debt, total: a.total, net: a.net} : null, f: f.ok ? {save: f.save, gain: f.gain, dNet: f.dNet} : null}; }, {y, m});
    if (L) for (const k of Object.keys(app.b)) { nCalc++; if (app.b[k] !== L[k]) P(`${y}년 ${m}월 가계부 ${k}: 앱 ${app.b[k]} ≠ 원본 ${L[k]}`); }
    if (A) for (const k of Object.keys(app.a || {})) { nCalc++; if (app.a[k] !== A[k]) P(`${y}년 ${m}월 자산 ${k}: 앱 ${app.a[k]} ≠ 원본 ${A[k]}`); }
    if (!!A !== !!app.a) P(`${y}년 ${m}월 자산 있음 여부가 달라요`);
    if (F) for (const k of ['save', 'gain', 'dNet']) { nCalc++; if (Math.abs((app.f?.[k] ?? NaN) - F[k]) > 0.5) P(`${y}년 ${m}월 저축/수익 ${k}: 앱 ${app.f?.[k]} ≠ 원본 ${F[k]}`); }
  }
  OK(`앱 계산 함수 ${nCalc}개 값 = 원본 계산`);

  /* ② 화면 글자 ↔ 원본 계산 */
  let nScr = 0; const ck = (txt, want, what) => { nScr++; return near(txt, want, what); };
  const view = async f => { await ev(`(${f})()`); await wait(450); return ev(() => document.querySelector('#view').innerText); };
  // 자산 탭: 데이터가 있는 모든 달
  for (const y of Object.keys(R).map(Number)) for (let m = 1; m <= 12; m++){
    const A = assetTotals(y, m); if (!A) continue;
    const t = await view(`() => { setYear(${y}); S.month.asset = ${m}; go('asset'); }`), w = `${y}년 ${m}월 자산 화면`;
    ck(pick(t, new RegExp(`${m}월 말 순자산\\n([^\\n]+)`)), A.net, w + ' 순자산');
    ck(pick(t, /총자산 ([^−\n]+?) −/) ?? pick(t, /총자산 ([^\n]+)/), A.total, w + ' 총자산');
    if (A.debt) ck(pick(t, /− 부채 ([^\n]+)/), A.debt, w + ' 부채');
    const F = flow(y, m, groups);
    if (F){ ck(pick(t, /\n저축\n([^\n]+)\n투자 수익/), F.save, w + ' 저축'); ck(pick(t, /투자 수익·시세\n([^\n]+)/), F.gain, w + ' 투자 수익·시세'); ck(pick(t, /(?:\d+월|지난달)보다 ([+\-−▲▼][^\n]+)/), F.dNet, w + ' 지난달 대비'); }
    // 항목별 자산: 대분류 합계, 중분류 합계
    const lines = t.slice(t.indexOf('항목별 자산')).split('\n');
    for (const [big, v] of [['유동자산', A.liquid], ['비유동자산', A.fixedA], ['부채', A.debt]]){ const i = lines.indexOf(big); if (i >= 0) ck(lines[i + 1], v, `${w} ${big} 합계`); }
    for (const [bm, v] of Object.entries(A.mids)){ const mid = bm.split('|')[1], i = lines.findIndex((l, k) => l === mid && money(lines[k + 1]));
      if (i >= 0) ck(lines[i + 1], v, `${w} ${mid}`); else if (v) P(`${w}: 중분류 '${mid}'가 안 보여요`); }
  }
  // 가계부 레포트(월간): 데이터가 있는 모든 달
  for (const y of Object.keys(R).map(Number)) for (let m = 1; m <= 12; m++){
    const L = ledger(y, m); if (!L || !L.has) continue;
    const t = '\n' + await view(`() => { setYear(${y}); S.month.budget = ${m}; S.bview = 'rep'; S.rview = 'm'; go('budget'); }`), w = `${y}년 ${m}월 레포트`;
    if (/데이터가 없어요/.test(t)) continue;
    ck(pick(t, /\n수입\n([^\n]+)/), L.income, w + ' 수입'); ck(pick(t, /\n지출\n([^\n]+)/), L.expense, w + ' 지출'); ck(pick(t, /\n저축\n([^\n]+)/), L.save, w + ' 저축');
    ck(pick(t, /\n고정비\n([^\n]+)/), L.fixed, w + ' 고정비'); ck(pick(t, /\n변동비\n([^\n]+)/), L.variable, w + ' 변동비');
    const left = pick(t, /\n남은 돈\n([^\n]+)/); if (left) ck(left, L.left, w + ' 남은 돈');
  }
  // 홈 (이번 달 = 2026년 3월)
  { const t = await view(`() => { setYear(2026); go('home'); }`), L = ledger(2026, 3), A = assetTotals(2026, 3), w = '홈';
    ck(pick(t, /수입\n([^\n]+)\n지출/), L.income, w + ' 수입'); ck(pick(t, /지출\n([^\n]+)\n저축/), L.expense, w + ' 지출'); ck(pick(t, /저축\n([^\n]+)\n\d+월 말 순자산/), L.save, w + ' 저축');
    ck(pick(t, /월 말 순자산\n›\n([^\n]+)/), A.net, w + ' 순자산'); ck(pick(t, /총자산 ([^−\n]+?) −/), A.total, w + ' 총자산'); ck(pick(t, /− 부채 ([^\n]+)/), A.debt, w + ' 부채');
    const C = assetsAt(2026, 3), gs = {부동산: 'estate', 금융투자: 'invest', 현금: 'cash'};
    for (const [n, g] of Object.entries(gs)){ const v = R[2026].assets.reduce((s, a, i) => s + (a.big !== '부채' && groups[2026][i] === g ? C.val(a) : 0), 0);
      const m = t.match(new RegExp(`\\n${n}\\n([^\\n]+)\\n(\\d+)%`)); if (!m){ if (v) P(`홈 구성 '${n}'이 안 보여요`); continue; }
      ck(m[1], v, `홈 구성 ${n}`); nScr++; if (Math.abs(+m[2] - Math.round(v / A.total * 100)) > 1) P(`홈 구성 ${n} 비율: 화면 ${m[2]}% ≠ ${(v / A.total * 100).toFixed(1)}%`); } }
  // 가계부 예산 (2026년 3월, 오늘 28일까지)
  { const t = await view(`() => { setYear(2026); S.month.budget = 3; S.bview = 'bud'; go('budget'); }`), B = budget(2026, 3, TODAY.d), w = '예산';
    ck(pick(t, /이번 달 예산 ([^\n]+) 중/), B.total, w + ' 합계'); ck(pick(t, /\n([^\n]+) 남았어요/), B.left, w + ' 남은 돈'); ck(pick(t, /쓴 돈 ([^\n]+)/), B.spent, w + ' 쓴 돈');
    for (const it of B.items){ const m = t.match(new RegExp(`\\n${it.name}\\n[^\\n]+\\n([^\\n]+) 씀\\n예산 ([^\\n]+)`)); if (!m){ P(`예산 항목 '${it.name}'이 안 보여요`); continue; }
      ck(m[1], it.spent, `예산 ${it.name} 쓴 돈`); ck(m[2], it.bud, `예산 ${it.name} 예산`); } }
  OK(`화면 숫자 ${nScr}개 = 원본 계산 (홈 · 자산 ${Object.values(R).reduce((s, x) => s + [...Array(12)].filter((_, i) => assetTotals(x.year, i + 1)).length, 0)}개월 · 레포트 · 예산)`);
  if (errs.length) P('페이지 오류 ' + [...new Set(errs)].join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.slice(0, 40).map(m => '✗ ' + m).join('\n') + (PR.length > 40 ? `\n… 외 ${PR.length - 40}건` : '') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
