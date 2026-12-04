// 한 달 기준: 가계부의 한 달을 '매달 N일 ~ 다음 달 N−1일'로 볼 수 있어요 (설정 › 화면 › 한 달 기준, 이 기기에 저장)
// - 이름은 더 많이 들어 있는 달(12/4): 시작일 25일이면 11.25 ~ 12.24 = 12월, 2일이면 1.2 ~ 2.1 = 1월 (perStartName)
// - 가계부(달력·예산·레포트·홈 가계부 카드·검색·예산 알림)만 바뀌어요. 시트·엑셀 파일, 자산, 목표, 은퇴 설계는 그대로 달력 달
// - 거래는 그대로 달력 달 시트에 저장되고, 화면에서만 기간으로 모아요
// - 1월: 작년 파일이 없으면 1월 1일부터 · 12월: 내년 파일이 없으면 12월 31일까지
/* 공휴일: 「관공서의 공휴일에 관한 규정」 + 우주항공청(한국천문연구원) 월력요항. 대체공휴일 포함.
   2026년: 월력요항 + 2026.4.30 개정(제헌절) · 노동절(5.1) · 6.3 지방선거
   2027년: 2026.6.29 발표 월력요항 · 2028년: 계산값(아래)
   해마다 6월에 다음 해 월력요항이 나오면 그해를 더해 주세요. 표에 없는 해는 날짜가 정해진 공휴일만 봐요(음력 공휴일·대체공휴일 빠짐). */
const HOLI = {
  2026: '0101 0216 0217 0218 0301 0302 0501 0505 0524 0525 0603 0606 0717 0815 0817 0924 0925 0926 1003 1005 1009 1225',
  2027: '0101 0206 0207 0208 0209 0301 0501 0503 0505 0513 0606 0717 0719 0815 0816 0914 0915 0916 1003 1004 1009 1011 1225 1227',
  // 2028년: 월력요항 발표(2027년 6월) 전 계산값 — 설(1.26~28, 설날 1.27)·부처님오신날(5.2)·추석(10.2~4, 개천절과 겹쳐 10.5 대체)·4.12 국회의원선거. 발표되면 대조해 주세요
  2028: '0101 0126 0127 0128 0301 0412 0501 0502 0505 0606 0717 0815 1002 1003 1004 1005 1009 1225',
};
const HOLI_FIXED = '0101 0301 0501 0505 0606 0717 0815 1003 1009 1225';
const holiSet = {};
const p2 = n => String(n).padStart(2, '0');
function isHoliday(dt){
  const y = dt.getFullYear(); holiSet[y] = holiSet[y] || new Set((HOLI[y] || HOLI_FIXED).split(' '));
  return holiSet[y].has(p2(dt.getMonth() + 1) + p2(dt.getDate()));
}
const isOffDay = dt => dt.getDay() === 0 || dt.getDay() === 6 || isHoliday(dt);

// 설정: day = 1~28, 0 = 말일 · hol = 휴일이면 직전 평일부터
let PERIOD = (() => { const v = LS.get('period', null); const d = v && (v.day === 0 || (v.day >= 1 && v.day <= 28)) ? v.day : 1; return {day: d, hol: !!(v && v.hol)}; })();
let perVer = 0; const perMemo = new Map();
function setPeriod(p){ PERIOD = {day: p.day, hol: !!p.hol}; LS.set('period', PERIOD); perVer++; perMemo.clear(); }
const perActive = () => PERIOD.day !== 1;
const perOn = y => perActive() && !!S.years?.[y]?.txMode;
const dayLabel = d => d === 0 ? '말일' : d + '일';

const D0 = (y, m, d) => new Date(y, m - 1, d);
const addD = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
const today0 = () => { const n = new Date(); return D0(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
// 그 달(달력 달 y, m)의 시작 날짜: N일(말일이면 그달 마지막 날, 짧은 달은 마지막 날까지만), 휴일이면 직전 평일
function startIn(y, m){
  const n = daysIn(y, m); let dt = D0(y, m, PERIOD.day === 0 ? n : Math.min(PERIOD.day, n));
  if (PERIOD.hol) for (let k = 0; k < 10 && isOffDay(dt); k++) dt = addD(dt, -1);
  return dt;
}
// 12/4: 기간 이름은 그 기간에 더 많이 들어 있는 달로 — 시작일 2~16일이면 시작한 달(1.2~2.1 = 1월), 17일 이후·말일이면 끝나는 달(지금처럼)
//   달마다 따로 고르면 이름이 겹치거나 빠지는 달이 생겨서(16일 시작: 2.16~3.15와 3.16~4.15가 둘 다 3월) 한 해 전체로 셈해요:
//   시작일 N일이면 기간마다 시작한 달에 (그 달 일수 − N + 1)일, 끝나는 달에 (N − 1)일 → 한 해 합계 365 − 12(N − 1) 대 12(N − 1). 같으면 지금처럼 끝나는 달
const perStartName = () => PERIOD.day >= 2 && 365 - 12 * (PERIOD.day - 1) > 12 * (PERIOD.day - 1);
// 이름이 y년 m월인 기간: {s, e, n(일수)} — 기간을 쓰지 않으면 달력 달
function perRange(y, m){
  [m, y] = wrapYM(m, y);
  if (!perOn(y)) return {y, m, s: D0(y, m, 1), e: D0(y, m, daysIn(y, m)), n: daysIn(y, m), cal: true};
  const k = `${perVer}|${y}|${m}|${!!S.years?.[y - 1]?.txMode}|${!!S.years?.[y + 1]?.txMode}`;
  if (perMemo.has(k)) return perMemo.get(k);
  const sn = perStartName(), [pm, py] = wrapYM(m - 1, y), [nm, ny] = wrapYM(m + 1, y);
  let s = sn ? startIn(y, m) : startIn(py, pm), e = addD(sn ? startIn(ny, nm) : startIn(y, m), -1);
  if (m === 1 && !S.years?.[y - 1]?.txMode) s = D0(y, 1, 1);
  if (m === 12 && !S.years?.[y + 1]?.txMode) e = D0(y, 12, 31);
  const r = {y, m, s, e, n: Math.round((e - s) / 864e5) + 1};
  if (perMemo.size > 400) perMemo.clear();
  perMemo.set(k, r); return r;
}
const inRange = (R, dt) => dt >= R.s && dt <= R.e;
// 날짜가 들어가는 기간의 이름 {y, m}
function perLabel(dt){
  const y = dt.getFullYear(), m = dt.getMonth() + 1;
  for (const k of [0, 1, -1, 2]){ const [lm, ly] = wrapYM(m + k, y); if (inRange(perRange(ly, lm), dt)) return {y: ly, m: lm}; }
  return {y, m};
}
const perCur = () => perLabel(today0());
// 기간 안의 거래 (각 거래에 실제 날짜 _y·_m·_dt를 붙인 복사본, 건너뛴 거래 제외)
function perTx(y, m){
  const R = perRange(y, m), out = [];
  for (let c = D0(R.s.getFullYear(), R.s.getMonth() + 1, 1); c <= R.e; c = D0(c.getFullYear(), c.getMonth() + 2, 1)){
    const cy = c.getFullYear(), cm = c.getMonth() + 1, Y = S.years?.[cy]; if (!Y?.txMode) continue;
    for (const t of Y.tx?.[cm] || []){ if (t.skip) continue; const dt = D0(cy, cm, t.d); if (inRange(R, dt)) out.push({...t, _y: cy, _m: cm, _dt: dt}); }
  }
  return out;
}
// 기간 항목: 그 달(이름 달) 분류에 기간 거래 합계를 넣은 복사본(_src = 원래 항목) + 그 달 분류에 없는 항목의 거래(_x)
function perItems(y, m){
  [m, y] = wrapYM(m, y);
  const L = S.years?.[y]?.budget?.[m] || [];
  if (!perOn(y)){ const Y = S.years?.[y], X = Y?.txMode ? txExtras(L, Y.tx?.[m] || []) : []; return X.length ? L.concat(X) : L; }
  const T = perTx(y, m), seen = new Set(), out = [];
  for (const i of L){ const k = bKey(i);
    if (seen.has(k)){ out.push({...i, amt: 0, filled: false, _src: i}); continue; } seen.add(k);
    const M = T.filter(t => t.kind === i.kind && t.name === i.name); out.push({...i, amt: M.reduce((a, t) => a + t.amt, 0), filled: M.length > 0, _src: i}); }
  return out.concat(txExtras(L, T));
}
// bMonth와 같은 모양, 가계부 화면용 (기간을 쓰지 않으면 bMonth 그대로)
function pMonth(m, y = S.year){
  [m, y] = wrapYM(m, y);
  if (!perOn(y)) return bMonth(m, y);
  const items = perItems(y, m), sum = k => items.filter(i => i.kind === k).reduce((a, i) => a + i.amt, 0);
  const income = sum('수입'), fixed = sum('고정비'), variable = sum('변동비'), expense = fixed + variable, save = sum('저축'), left = income - expense - save;
  return {m, y, items, has: items.some(i => i.filled && i.amt !== 0), income, fixed, variable, expense, save, left, saving: save, rate: income ? save / income : 0};
}
const srcOf = i => i?._src || i;
const mdW = dt => `${dt.getMonth() + 1}.${dt.getDate()}(${WD_[dt.getDay()]})`;
const WD_ = ['일', '월', '화', '수', '목', '금', '토'];
const perText = R => `${mdW(R.s)} ~ ${mdW(R.e)}`;
const perShort = R => `${R.s.getMonth() + 1}.${R.s.getDate()}~${R.e.getMonth() + 1}.${R.e.getDate()}`;

/* ───────── 설정 › 한 달 기준 ───────── */
// 시작일 고르기: 아래에서 올라오는 휠 (1~28일 + 말일)
const WHEEL_V = [...Array.from({length: 28}, (_, i) => i + 1), 0], WH = 44;
function wheelPick(title, cur){
  return new Promise(done => {
    const prev = document.activeElement, el = document.createElement('div');
    el.className = 'wsh-bg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="wsh"><div class="wsh-h"><b>${esc(title)}</b><button class="wsh-ok">완료</button></div>
      <div class="whl-w"><div class="whl" tabindex="0" role="listbox" aria-label="${esc(title)}"><div class="whl-pad"></div>${WHEEL_V.map(v => `<div class="whl-i" role="option" data-v="${v}">${dayLabel(v)}</div>`).join('')}<div class="whl-pad"></div></div></div></div>`;
    document.body.append(el);
    const W = el.querySelector('.whl'), I = [...W.querySelectorAll('.whl-i')];
    let idx = Math.max(0, WHEEL_V.indexOf(cur));
    const mark = () => I.forEach((x, k) => { x.classList.toggle('on', k === idx); x.setAttribute('aria-selected', k === idx); });
    const goTo = (k, smooth) => { idx = Math.min(Math.max(k, 0), I.length - 1); W.scrollTo({top: idx * WH, behavior: smooth ? 'smooth' : 'auto'}); mark(); };
    let t; W.addEventListener('scroll', () => { const k = Math.round(W.scrollTop / WH); if (k !== idx && k >= 0 && k < I.length){ idx = k; mark(); haptic('light'); } clearTimeout(t); t = setTimeout(() => goTo(idx, true), 120); }, {passive: true});
    I.forEach((x, k) => x.onclick = () => goTo(k, true));
    W.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); goTo(idx + (e.key === 'ArrowDown' ? 1 : -1), true); } else if (e.key === 'Enter') el.querySelector('.wsh-ok').click(); };
    const key = e => { if (e.key === 'Escape'){ e.preventDefault(); end(null); } };
    const end = v => { el.classList.add('out'); setTimeout(() => el.remove(), 200); document.removeEventListener('keydown', key, true); prev?.focus?.(); done(v); };
    document.addEventListener('keydown', key, true);
    el.querySelector('.wsh-ok').onclick = () => end(WHEEL_V[idx]);
    el.onclick = e => { if (e.target === el) end(null); };
    requestAnimationFrame(() => { el.classList.add('on'); goTo(idx); W.focus({preventScroll: true}); });
  });
}
function syncPeriod(){
  const P = PERIOD; $('#svPeriod').textContent = `매달 ${dayLabel(P.day)}`; $('#pdDayV').textContent = `매달 ${dayLabel(P.day)}`;
  $('#pdHol').hidden = !perActive(); $('#pdHol').setAttribute('aria-checked', P.hol);
  const c = perActive() ? perCur() : null, R = c && perOn(c.y) ? perRange(c.y, c.m) : null;
  $('#pdNowW').hidden = !R; if (R){ $('#pdNowL').textContent = `${c.m}월`; $('#pdNow').textContent = perText(R); }
}
function periodChanged(){ S.sel = null; S.month.budget = null; syncPeriod(); }
$('#pdDay').onclick = async () => { const v = await wheelPick('한 달 시작일', PERIOD.day); if (v == null || v === PERIOD.day) return; setPeriod({...PERIOD, day: v}); haptic('light'); periodChanged(); };
$('#pdHol').onclick = () => { setPeriod({...PERIOD, hol: !PERIOD.hol}); haptic('light'); periodChanged(); };
