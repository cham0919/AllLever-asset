/* ───────── 자산 자동 입력 (12/7) ─────────
   규칙 하나: '자동' 칸은 앱이 늘 "지난달 잔액 + 그 달 이미 지난 연결 반복 거래(부채는 빼서)"로 맞추고, 사람이 입력한 칸은 바꾸지 않아요.
   - 매달 1일(그 뒤 처음 앱을 열 때): 그 달 빈 칸을 지난달 잔액으로 채워요(숨긴 항목·지난달 잔액이 없는 항목은 빼요).
   - 반복 거래 날짜가 지나면: 연결한 자산의 '자동' 칸에 그 금액을 더하거나 빼요.
   - 지난달을 고치면: 이번 달 '자동' 칸도 새 지난달 값을 따라가요. 사람이 입력한 달을 만나면 거기서 멈춰요.
   - 0원·다른 금액을 입력한 칸은 그 달은 '직접'으로 남고, 다음 달은 그 값에서 다시 '자동'이에요(되돌리기 버튼 없음).
   '자동'인지 아는 법:
   - 이 기기가 그 달에 자동으로 쓴 적이 있으면: 이 기기에 적어 둔 값(LS 'aauto')과 같은 칸만 '자동'
   - 다른 기기(공유 상대 등)가 쓴 달이면: 칸 값이 "지난달 값 + 그 달 반복 일부(날짜 순)"와 같으면 '자동'으로 봐요.
     단, 이 기능을 처음 쓴 달(LS 'aautoF')부터만 — 그 전 달은 사람이 같은 금액을 적은 것(집값 그대로 등)이라 '자동'이 아니에요
   아직 오지 않은 달은 시트에 쓰지 않고, 자산 탭에서만 같은 계산으로 '예상' 값을 보여줘요(core.js aMonth). */
const AA_KEY = 'aauto';
const aaRec = () => { const r = LS.get(AA_KEY, {}); return r && typeof r === 'object' ? r : {}; };
const aaT = () => { const n = new Date(); return {y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate(), i: n.getFullYear() * 12 + n.getMonth()}; };
const aaI = (y, m) => y * 12 + m - 1;
const aaYM = i => [Math.floor(i / 12), i % 12 + 1];
const aaK = a => aKey(a);
// Ym(연도별 데이터)에서 (y, m) 달의 a 항목 값 — 다른 해는 대분류|중분류|항목 이름으로 찾아요
function aaVal(Ym, y, m, a, over){
  const Y = Ym?.[y]; if (!Y) return null; const k = aaK(a);
  if (over && over.has(`${y}|${m}|${k}`)) return over.get(`${y}|${m}|${k}`);
  const b = Y.assets.includes(a) ? a : Y.assets.find(x => aaK(x) === k); return b ? b.v[m - 1] ?? null : null;
}
const aaPrev = (Ym, y, m, a, over) => { const [py, pm] = aaYM(aaI(y, m) - 1); return aaVal(Ym, py, pm, a, over); };
// 칸 값이 지난달 값 + 반복 일부(날짜 순)와 같은지
const aaF = () => +LS.get('aautoF', 0) || Infinity;   // 다른 기기가 쓴 값을 '자동'으로 볼 수 있는 첫 달
function aaInfer(v, p, steps){ if (p == null) return false; let s = p; if (v === s) return true; for (const t of steps){ s += t.v; if (v === s) return true; } return false; }
// 화면용: 이 칸이 '자동'인지 (오늘 이후 달은 아니에요)
function aaIsAuto(y, m, a, Ym = S.years){
  const v = a.v[m - 1]; if (v == null || a.hold || S.isDemo || aaI(y, m) > aaT().i) return false;
  const R = aaRec()[`${y}-${m}`]; if (R) return R[aaK(a)] === v;
  return aaI(y, m) >= aaF() && aaInfer(v, aaPrev(Ym, y, m, a), repLinkSteps(y, m, a, Ym));
}
const aaCount = (y, m) => (S.years?.[y]?.assets || []).filter(a => !isHidA(y, a) && aaIsAuto(y, m, a)).length;

let aaBusy = false, aaT0 = null;
const assetAutoSoon = () => { clearTimeout(aaT0); aaT0 = setTimeout(assetAuto, 400); };
// 저장할 때: 사람이 입력한 잔액 칸은 '자동' 기록에서 빼고, 거래·잔액이 바뀌었으면 자동 칸을 다시 맞춰요
function aaOnCommit(ops){
  if (!ops.some(o => !o._aa && (o.t === 'a' || o.t === 'tx' || o.t === 'reps' || o.t === 'rep'))) return;
  const R = aaRec(); let ch = false;
  for (const o of ops) if (o.t === 'a' && !o._aa){ const r = R[`${o.y}-${o.m}`], k = o.big + '|' + o.mid + '|' + o.small; if (r && k in r){ delete r[k]; ch = true; } }
  if (ch) LS.set(AA_KEY, R);
  assetAutoSoon();
}
function assetAuto(){
  if (typeof TOUR !== 'undefined' && TOUR.on) return;   // 12/15: 앱 둘러보기 동안은 자산 자동 입력을 하지 않아요
  if (aaBusy || !S.yAll || S.isDemo || !(S.isGoogle || S.isLocal)) return;
  if (S.isGoogle && typeof metaReady !== 'undefined' && !metaReady) return;   // 연결(시트 속성)을 읽은 뒤에
  aaBusy = true;
  try {
    const T = aaT(), Ym = S.yAll, ys = Object.keys(Ym).map(Number).sort((p, q) => p - q), R = aaRec();
    // 오늘까지 잔액이 하나라도 있는 마지막 달
    let L = -1; for (const y of ys) for (let m = 1; m <= 12; m++){ const i = aaI(y, m); if (i <= T.i && i > L && Ym[y].assets.some(a => a.v[m - 1] != null)) L = i; }
    if (L < 0) return;
    if (!+LS.get('aautoF', 0)) LS.set('aautoF', T.i + 1);   // 처음 켜진 달: 그 달까지 이미 있던 값은 사람이 적은 값
    // 지난번에 맞춘 달까지(이 기기): 그 뒤 달은 빈 칸을 채워요. 처음이면 잔액이 있는 마지막 달 다음부터
    // (미리 입력한 미래 달이 오늘이 되어도 그 사이 빈 달을 건너뛰지 않게 — 12/7 점검)
    const lr = +LS.get('aautoL', 0), base = lr > 0 && lr <= T.i ? lr : L;
    for (const k of Object.keys(R)){ const [y, m] = k.split('-').map(Number); if (!(aaI(y, m) <= T.i && aaI(y, m) >= T.i - 24)) delete R[k]; }   // 오래된 기록 정리
    let start = Math.min(base + 1, T.i); for (const k of Object.keys(R)){ const [y, m] = k.split('-').map(Number); start = Math.min(start, aaI(y, m)); }
    start = Math.max(start, T.i - 24);
    const over = new Map(), ops = []; let fill = 0, upd = 0, fillM = null, done = start - 1;
    for (let i = start; i <= T.i; i++){
      const [y, m] = aaYM(i), Y = Ym[y]; if (!Y || !canEdit(y)) break;   // 그 해 시트가 없거나 고칠 수 없으면 거기서 멈춰요
      const lim = i === T.i ? T.d : 99, key = `${y}-${m}`, had = !!R[key], rec = R[key] || {}, canFill = i > base || i === T.i;
      for (const a of Y.assets){
        if (isHidA(y, a) || a.hold) continue;   // 12/18: 주식 수로 적는 항목은 시세로 맞춰요(holdings.js)
        const k = aaK(a), cur = aaVal(Ym, y, m, a, over), p = aaPrev(Ym, y, m, a, over); if (p == null){ delete rec[k]; continue; }
        const steps = repLinkSteps(y, m, a, Ym), exp = p + steps.reduce((t, s) => s.d <= lim ? t + s.v : t, 0);
        const auto = cur == null ? canFill : had ? rec[k] === cur : i >= aaF() && aaInfer(cur, aaPrev(Ym, y, m, a), steps);
        if (!auto){ delete rec[k]; continue; }
        rec[k] = exp;
        if (cur === exp) continue;
        over.set(`${y}|${m}|${k}`, exp);
        ops.push({t: 'a', y, m, big: a.big, mid: a.mid, small: a.small, idx: occ(Y.assets, a, aKey), v: exp, o: cur, _aa: true});
        if (cur == null){ fill++; fillM = m; } else upd++;
      }
      if (Object.keys(rec).length) R[key] = rec; else delete R[key];
      done = i;
    }
    LS.set(AA_KEY, R); if (done > lr) LS.set('aautoL', done);   // 시트가 없어 멈춘 달은 다음에 다시
    if (!ops.length) return;
    commit(ops, true);
    toast(fill ? `${fillM}월 자산 ${fill}개를 지난달 잔액으로 채웠어요` : `자동 입력 ${upd}개를 맞췄어요`);
  } catch(e){ console.warn('assetAuto', e); }
  finally { aaBusy = false; }
}
// 아직 오지 않은 달(자산 탭 '예상'): 이어 보는 값에 그 사이 달들의 연결 반복 금액을 더해요 (시트에는 쓰지 않아요)
function aaProj(a, s, y, m){ let t = 0; for (let i = aaI(s.y, s.m) + 1; i <= aaI(y, m); i++){ const [ky, km] = aaYM(i); t += repLinkDelta(ky, km, a); } return t; }
