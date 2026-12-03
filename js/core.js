// 저장소 · 포맷 · 엑셀 파싱 · 계산 · 차트
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
'use strict';
/* ───────── 저장소 ───────── */
// 개인용 앱(asset-app)과 같은 도메인(github.io)에서 열려도 저장소가 섞이지 않게 접두어를 따로 써요
const LSP = 'alv.';
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(LSP+k); return v==null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(LSP+k, JSON.stringify(v)); if (typeof persistSoon === 'function') persistSoon(); return true; }catch(e){ storageFail(k); return false; } },
  del(k){ try{ localStorage.removeItem(LSP+k); if (typeof persistSoon === 'function') persistSoon(); }catch(e){} }
};
// 기기 저장 공간이 꽉 차는 등으로 저장에 실패하면 알려요 (가계부·자산·저장 대기 데이터일 때만, 같은 안내는 10초에 한 번)
let storageWarnAt = 0;
function storageFail(k){
  if (!['years', 'queue', 'meta', 'model'].includes(k) || Date.now() - storageWarnAt < 10000) return;
  storageWarnAt = Date.now();
  setTimeout(() => { try { toast('기기 저장 공간이 부족해 저장하지 못했어요. 설정 › 백업 파일 만들기로 먼저 백업해 주세요'); } catch(e){} }, 0);
}
const S = {
  tab: (t => t === 'trend' ? (LS.set('bview', 'year'), 'budget') : ['home','budget','asset','analysis','settings'].includes(t) ? t : 'home')(LS.get('tab','home')),
  theme: LS.get('theme','system'),
  unit: LS.get('unit','short'),
  use: Object.assign({ledger: true, asset: true}, LS.get('use', {})),   // 사용할 기능: 끈 쪽의 탭·홈 카드·알림을 숨겨요
  gfiles: LS.get('gfiles', []),          // 구글 연결 시트 [{id, name, year, mime}]
  guser: LS.get('guser', null),          // 연결된 구글 계정 이메일 (토큰은 저장하지 않음)
  years: LS.get('years', null),          // 연도 → 데이터
  year: LS.get('year', null),
  model: null,                           // 현재 선택 연도의 데이터
  meta: LS.get('meta', {}),
  month: { budget:null, asset:null },
  assetPick: LS.get('assetPick','__net'),
  goal: Object.assign({target:1e9, planRate:0.06, planSave:2.4e7, planYear:new Date().getFullYear(), planBase:null, divRate:0.04}, LS.get('goal', {})),
  sim: null,   // 시뮬레이터 값 (앱 안에서만, 저장 안 함)
  fireBase: LS.get('fireBase', 'fin'),   // FIRE 배당 원금: fin 금융자산 / net 순자산
};
const $ = s => document.querySelector(s);
// 화면에 보여 줄 오류 문구: 한국어 문구면 그대로, 영어 원문(브라우저·플러그인 오류 등)이면 쉬운 말로 바꾸고 원문은 로그에만 (12/3 QA 보안 3)
const uerr = e => { const m = String(e?.message || ''); if (/[가-힣]/.test(m)) return m; if (m) console.warn('[alv] error', m); return '잠시 뒤 다시 해 주세요'; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ───────── 포맷 ───────── */
const won = n => (n<0?'-':'') + Math.abs(Math.round(n)).toLocaleString('ko-KR') + '원';
function shortWon(n){
  const a = Math.abs(Math.round(n)), s = n<0 ? '-' : '';
  if (a >= 1e8){ let e = Math.floor(a/1e8), m = Math.round((a%1e8)/1e4); if (m>=10000){e++;m=0}
    return s + e.toLocaleString('ko-KR') + '억' + (m ? ' ' + m.toLocaleString('ko-KR') + '만' : '') + '원'; }
  if (a >= 1e5) return s + Math.round(a/1e4).toLocaleString('ko-KR') + '만원';
  if (a >= 1e4) return s + (Math.round(a/1e3)/10) + '만원';   // 10만원 아래는 소수 한 자리(47,000원이 5만원으로 보이지 않게)
  return s + a.toLocaleString('ko-KR') + '원';
}
const money = n => S.unit === 'full' ? won(n) : shortWon(n);
const signed = n => (n>0?'+':'') + money(n);
const pct = (x, d=1) => (x>0?'+':'') + (x*100).toFixed(d) + '%';
const pctPlain = (x, d=1) => (x*100).toFixed(d) + '%';
const dir = n => n>0 ? 'up' : n<0 ? 'down' : 'muted';
// 그래프 축 숫자: 칸 간격에 맞춰 소수 자리를 정해서 이름이 겹치지 않게 해요 (15,000이 '2만'으로, 105,000·110,000이 둘 다 '11만'으로 보이던 문제)
const axisWon = (v, i, ticks) => {
  const a = Math.abs(v), st = ticks && ticks.length > 1 ? Math.abs(ticks[1].value - ticks[0].value) : null;
  const dg = (unit, def) => st == null ? def : st % unit === 0 ? 0 : st % (unit / 10) === 0 ? 1 : 2;
  if (a >= 1e8) return (+(v / 1e8).toFixed(dg(1e8, 2))).toLocaleString('ko-KR') + '억';
  if (a >= 1e4) return (+(v / 1e4).toFixed(dg(1e4, a >= 1e5 ? 0 : 1))).toLocaleString('ko-KR', {maximumFractionDigits: 2}) + '만';
  return Math.round(v).toLocaleString('ko-KR');
};
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
// 아이폰·안드로이드 앱(Capacitor) 안에서 실행 중인지
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// 앱의 네이티브 기능(로그인 창·Face ID·알림 등)을 부르는 창구. vendor/capacitor.js(@capacitor/core)의 registerPlugin을 써요
const nativePlugins = window.__bootPlugins || {};   // js/boot-lock.js가 먼저 만든 것도 같이 써요
const nativePlugin = name => {
  if (!NATIVE) return null;
  const reg = window.capacitorExports?.registerPlugin; if (!reg) return null;
  return nativePlugins[name] || (nativePlugins[name] = window.capacitorExports[name] || reg(name));   // SystemBars 등 core에 이미 있는 건 그대로
};
const DIV_NET = 1 - 0.154;   // 배당소득세 15.4%를 뗀 비율
const PALETTE = ['#4A5FC1','#2A9D74','#F59E0B','#8B5CF6','#F04452','#06B6D4','#EC4899','#84CC16','#F97316','#6366F1','#14B8A6','#A855F7'];

/* ───────── 엑셀 파싱 (값은 앱에서 직접 계산) ───────── */
const KINDS = ['수입','고정비','변동비','저축'], BIGS = ['유동자산','비유동자산','부채'];
// 시트 양식 버전: 이 앱이 고칠 수 있는 양식은 SHEET_FMT까지예요. 더 새 양식이면 읽기만 하고 시트는 고치지 않아요(앱 업데이트 안내).
//  - 새 양식은 '설정' 시트에 '양식 버전' 칸이 있어요. 그 칸을 지웠어도 '자산관리' A열에 '투자 원금' 표가 있으면 새 양식(2)으로 봐요.
//  - 양식 2(1.0.63~): '자산관리' 아래 '투자 원금' 표(위 표의 같은 줄을 수식으로 따라가요). 이 앱은 양식 1 시트를 새 파일(양식 2)로 옮겨요(sheetup.js)
//  - 양식 3(12/2): 2 + 맨 앞 '사용 방법' 시트, '설정'의 '자산 분류' 표 없음, '자산관리' '중분류 합계' 표 없음, '자산관리' D열 '홈 분류'(1월 = E열)·요약 10줄(저축 원금 기준)·원금 표 숨긴 계산 칸(AA~AZ). 양식 1은 새 파일로, 양식 2는 같은 파일에서 3으로 바꿔요(sheetup.js)
const SHEET_FMT = 3;
// 새 양식으로 옮긴 예전 파일: '설정'에 '새 양식 파일' = 새 시트 id를 적어 두면, 다른 기기의 새 앱도 새 파일로 연결을 바꿔요
const FILE_ID_RE = /^[\w-]{20,200}$/;
// 개인 시트: '설정'에 '시트 종류' = '개인' (personal.js)
function sheetPersonal(st){ for (const r of st || []){ const i = (r || []).findIndex(c => str(c).replace(/\s/g, '') === '시트종류'); if (i >= 0 && str(r[i + 1]) === '개인') return true; } return false; }
function sheetMoved(st){
  for (const r of st || []){ const i = (r || []).findIndex(c => str(c).replace(/\s/g, '') === '새양식파일'); if (i >= 0){ const id = str(r[i + 1]); if (FILE_ID_RE.test(id)) return id; } }
  return null;
}
// '투자 원금' 표 읽기: 제목 '투자 원금' 다음 줄 머리글(대분류·…·1월~12월), 그 아래 줄들(▲ 행까지). 대분류·중분류·소분류는 위 표를 따라가는 수식 값
function readPrin(A){
  const t = (A || []).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === '투자원금'); if (t < 0) return null;
  const h = t + 1, col = {}; ((A[h] || [])).forEach((c, i) => { const mm = /^(\d{1,2})월$/.exec(str(c)); if (mm) col[+mm[1]] = i; });
  if (!col[1]) return null;
  const rows = [];
  for (let i = h + 1; i < A.length; i++){ const r = A[i] || [], b = str(r[0]); if (b.startsWith('▲')) break;
    const p = []; for (let m = 1; m <= 12; m++) p.push(col[m] != null ? toNum(r[col[m]]) : null);
    rows.push({big: b, mid: str(r[1]), small: str(r[2]), p}); }
  return rows;
}
// 원금 줄을 자산 항목에 붙여요: 이름(대분류|중분류|소분류)과 같은 이름 안의 순서로 맞춰요. 이름 칸이 비어 있으면(수식 값이 없는 파일) 같은 순서의 줄로 맞춰요
function attachPrin(assets, rows){
  if (!rows) return;
  const named = rows.some(r => r.big), used = new Set(), key = a => a.big + '|' + a.mid + '|' + a.small;
  assets.forEach((a, k) => {
    let r = null;
    if (named){ const n = assets.slice(0, k).filter(x => key(x) === key(a)).length; r = rows.filter(x => key(x) === key(a))[n] || null; }
    else r = rows[k] || null;
    if (r && !used.has(r)){ used.add(r); if (r.p.some(v => v != null)) a.p = r.p.slice(); }
  });
}
const toNum = v => { if (v==null || v==='') return null; if (typeof v === 'number') return isFinite(v) ? v : null;
  const t = String(v).replace(/[,원\s]/g,''); if (t==='' || t==='-') return null; const n = Number(t); return isFinite(n) ? n : null; };
const str = v => v==null ? '' : String(v).trim();
function sheetFmt(st, A){   // st: '설정' 행들, A: '자산관리' 행들 (값 배열)
  let v = 1; const lab = c => str(c).replace(/\s/g, '');
  for (const r of st || []){ const i = (r || []).findIndex(c => lab(c) === '양식버전'); if (i >= 0){ const n = toNum(r[i + 1]); if (n > v) v = n; } }
  if ((A || []).some(r => lab((r || [])[0]) === '투자원금')) v = Math.max(v, 2);
  return v;
}

// 엑셀 라이브러리(약 950KB)는 앱을 켤 때 말고, 엑셀을 읽거나 만들 때 한 번만 불러와요
let xlsxP = null;
const xlsxReady = () => window.XLSX ? Promise.resolve() : (xlsxP = xlsxP || new Promise((ok, bad) => {
  const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.async = true;
  s.onload = () => ok(); s.onerror = () => { xlsxP = null; s.remove(); bad(new Error('엑셀 기능을 불러오지 못했어요')); };
  document.head.appendChild(s); }));
function parseWorkbook(buf){
  const wb = XLSX.read(buf, {type:'array'});
  const rows = name => wb.Sheets[name] ? XLSX.utils.sheet_to_json(wb.Sheets[name], {header:1, raw:true, defval:null}) : null;
  let year = null;
  const st = rows('설정');
  if (st) for (const r of st){
    const lab = c => str(c).replace(/\s/g,'');
    const i = r.findIndex(c => lab(c) === '기준연도'); if (i >= 0 && year == null) year = toNum(r[i+1]);
  }
  if (!year) year = new Date().getFullYear();

  const budget = {}, tx = {}, reps = {}; let txMode = false;
  for (let m=1; m<=12; m++){
    const R = rows(m+'월'); const items = [];
    tx[m] = []; reps[m] = [];
    if (R){
      const h = R.findIndex(r => str(r[0]).startsWith('구분'));
      const C = h >= 0 ? ledgerCols(R, h) : null;
      if (h >= 0) for (let i=h+1; i<R.length; i++){
        const r = R[i], k = str(r[0]);
        if (k.startsWith('▲')) break;
        if (!KINDS.includes(k)) continue;
        const name = str(r[1]), amt = toNum(r[2]);
        if (!name && amt==null) continue;
        items.push({kind:k, name: name || '(이름 없음)', amt: amt ?? 0, memo: str(r[3]), filled: amt!=null,
          subs: C.sub >= 0 ? splitSubs(r[C.sub]) : [], bud: C.bud >= 0 ? toNum(r[C.bud]) : null});
      }
      if (C && C.tx >= 0){ txMode = true; tx[m] = readTx(R, C.txH, C.tx, m).map(({row, ...t}) => t); }
      if (C && C.rep >= 0) reps[m] = readReps(R, C.repH, C.rep, C.repEnd).map(({row, ...r}) => r);
    }
    budget[m] = items;
  }

  const A = rows('자산관리'); const assets = [];
  if (!A) throw new Error("'자산관리' 시트를 찾지 못했어요");
  let h = A.findIndex(r => str(r[0]) === '대분류');
  if (h < 0) throw new Error("'자산관리' 시트에서 '대분류' 머리글을 찾지 못했어요");
  const monthCol = {};
  A[h].forEach((c,i) => { const mm = /^(\d{1,2})월$/.exec(str(c)); if (mm) monthCol[+mm[1]] = i; });
  const hc = homeColOf(A[h]);   // 양식 3: '홈 분류' 칸(있으면 항목마다 home: 'invest'·'cash'·'estate'·'none', 빈 칸은 '')
  for (let i=h+1; i<A.length; i++){
    const r = A[i], b = str(r[0]);
    if (b.startsWith('▲') || b === '요약') break;
    if (!BIGS.includes(b)) continue;
    const v = []; for (let m=1; m<=12; m++) v.push(monthCol[m]!=null ? toNum(r[monthCol[m]]) : null);
    const a = {big:b, mid: str(r[1]) || '기타', small: str(r[2]) || str(r[1]) || '항목', v};
    if (hc >= 0) a.home = b === '부채' ? '' : (HOME_FROM[str(r[hc]).replace(/\s/g, '')] || '');
    assets.push(a);
  }
  attachPrin(assets, readPrin(A));
  const Y = {year, budget, assets, fmt: sheetFmt(st, A)}, moved = sheetMoved(st); if (moved) Y.movedTo = moved;
  if (sheetPersonal(st)) Y.personal = true;
  if (hc >= 0) Y.homeCol = true;
  if (txMode){ Object.assign(Y, {txMode, tx, reps}); for (let m = 1; m <= 12; m++) recalcMonth(Y, m); }
  return Y;
}

/* ───────── 계산 ───────── */
// 자산 묶음은 모두 중분류 이름으로 정한다. 소분류(항목) 이름은 자유롭게 바꾸거나 추가해도 된다.
// 대분류(유동자산·비유동자산·부채)와 아래 중분류 이름은 시트와 같아야 한다.
const MIDS = {
  invest: ['투자', '퇴직금', '코인'],   // 홈 '금융투자'
  cash:   ['저축', '청약'],             // 홈 '현금'
  estate: ['부동산'],                   // 홈 '부동산'
  stock:  ['투자', '퇴직금'],           // 자산 탭 '주식 계좌 증가율' (중분류 '코인'은 제외)
};
// 직접 만든 중분류(또는 이름을 바꾼 중분류)가 홈의 어느 묶음에 들어갈지: 사용자가 정한 값 → 기본 중분류 이름 순서로 정해요
const HOME_KEYS = {invest: '금융투자', cash: '현금', estate: '부동산'};
let MID_HOME = LS.get('midHome', {});   // {'유동자산|주식': 'invest', …} (이 기기에 저장)
function setMidHome(big, mid, g){ if (g) MID_HOME[big + '|' + mid] = g; else delete MID_HOME[big + '|' + mid]; LS.set('midHome', MID_HOME); }
// 양식 3 시트의 '자산관리' D열 '홈 분류' (12/2): 항목마다 적어요. 시트가 기준이고, 앱에서 중분류의 홈 분류를 바꾸면 그 중분류 줄을 모두 고쳐요(sync.js homeA)
const HOME_FROM = {'금융투자': 'invest', '현금': 'cash', '부동산': 'estate', '없음': 'none'};
const HOME_LAB = {invest: '금융투자', cash: '현금', estate: '부동산', none: '없음'};
const homeColOf = hr => (hr || []).findIndex(c => str(c).replace(/\s/g, '') === '홈분류');
// 홈 분류: 시트 칸(a.home)이 있으면 그 값 → 빈 칸이면 중분류 이름(시트 요약 수식과 같게) → 칸이 없는 시트·이 기기 저장은 사용자가 정한 값(MID_HOME) → 중분류 이름
function homeGroupOf(a){
  if (a.big === '부채') return null;
  if (a.home === undefined && !a.v){   // 화면에서 중분류만 넘긴 경우: 올해 그 중분류 항목의 시트 칸을 따라요
    const t = (S.years?.[S.year]?.assets || []).find(x => x.big === a.big && x.mid === a.mid && x.home !== undefined); if (t) return homeGroupOf(t); }
  const g = a.home !== undefined ? a.home : MID_HOME[a.big + '|' + a.mid]; if (g === 'none') return null; if (g && HOME_KEYS[g]) return g;   // 'none' = 묶음 선택 안 함
  for (const k of Object.keys(HOME_KEYS)) if (MIDS[k].includes(a.mid)) return k;
  return null;
}
// 새 항목·옮긴 항목의 홈 분류(시트 칸 값): 같은 중분류의 다른 항목 → 앱에서 정한 값 → 빈 칸
function midHomeOf(Y, big, mid, skip){
  if (big === '부채') return '';
  const t = (Y?.assets || []).find(x => x !== skip && x.big === big && x.mid === mid && x.home);
  return t ? t.home : (MID_HOME[big + '|' + mid] || '');
}
const HOME_GROUPS = {
  invest: {label:'금융투자', note:'중분류 ' + MIDS.invest.join(' · '), match: a => homeGroupOf(a) === 'invest'},
  estate: {label:'부동산',   note:'중분류 ' + MIDS.estate.join(' · '), match: a => homeGroupOf(a) === 'estate'},
  cash:   {label:'현금',     note:'중분류 ' + MIDS.cash.join(' · '),   match: a => homeGroupOf(a) === 'cash'},
};
const RETURN_GROUPS = [
  {name:'주식',   label:'주식 계좌 증가율', note:'중분류 ' + MIDS.stock.join(' + ') + ' · 추가 납입 포함',  match: a => homeGroupOf(a) === 'invest' && a.mid !== '코인'},
  {name:'부동산', label:'부동산 평가액 변화', note:'중분류 ' + MIDS.estate.join(' + '), match: a => homeGroupOf(a) === 'estate'},
];
const inGroup = (g, a) => g.match(a);

function wrapYM(m, y){ if (m < 1) return [m + 12, y - 1]; if (m > 12) return [m - 12, y + 1]; return [m, y]; }
// 거래는 있는데 그 달 항목 목록에 없는 이름(시트에서 직접 적은 항목 등)도 합계에 넣어요: 읽기 전용 항목(_x)으로 붙여요
function txExtras(L, T){
  const extra = {};
  for (const t of T){ if (t.skip || L.some(i => i.kind === t.kind && i.name === t.name)) continue; const k = t.kind + '|' + t.name;
    (extra[k] = extra[k] || {kind: t.kind, name: t.name, amt: 0, bud: null, subs: [], memo: '', filled: true, _x: true}).amt += t.amt; }
  return Object.values(extra);
}
function bMonth(m, y = S.year){
  [m, y] = wrapYM(m, y);
  const Y = S.years?.[y], base = Y?.budget?.[m] || [], X = Y?.txMode ? txExtras(base, Y.tx?.[m] || []) : [];
  const items = X.length ? base.concat(X) : base;
  const sum = k => items.filter(i=>i.kind===k).reduce((a,i)=>a+i.amt,0);
  const income = sum('수입'), fixed = sum('고정비'), variable = sum('변동비'), expense = fixed + variable;
  const has = items.some(i => i.filled && i.amt !== 0);
  const save = sum('저축'), left = income - expense - save;   // 저축 = 가계부에 '저축'으로 입력한 금액, 남은 돈 = 수입 − 지출 − 저축
  return {m, y, items, has, income, fixed, variable, expense, save, left, saving: save, rate: income ? save/income : 0};
}
function aMonth(m, y = S.year){
  [m, y] = wrapYM(m, y);
  const M = S.years?.[y];
  if (!M) return {has:false, m, y};
  const idx = m-1, list = M.assets;
  const has = list.some(a => a.v[idx] != null);
  // 다른 연도 파일의 같은 항목은 대분류|중분류|소분류 이름으로 맞춰 찾고,
  // 이름이 바뀌어 못 찾으면 같은 대분류·중분류 안에서 같은 순서의 항목으로 맞춘다.
  const key = a => a.big + '|' + a.mid + '|' + a.small, byKey = new Map();
  list.forEach(a => byKey.set(key(a), (byKey.get(key(a)) || 0) + (a.v[idx] ?? 0)));
  const val = a => {
    if (list.includes(a)) return a.v[idx] ?? 0;
    if (byKey.has(key(a))) return byKey.get(key(a));
    const own = Object.values(S.years).find(Y => Y.assets.includes(a));
    if (!own) return 0;
    const same = x => x.big === a.big && x.mid === a.mid;
    const pos = own.assets.filter(same).indexOf(a), here = list.filter(same);
    const cand = here[pos];
    return cand && !own.assets.some(o => key(o) === key(cand)) ? (cand.v[idx] ?? 0) : 0;
  };
  const by = b => list.filter(a=>a.big===b).reduce((s,a)=>s+val(a),0);
  const liquid = by('유동자산'), fixedA = by('비유동자산'), debt = by('부채');
  const total = liquid + fixedA;
  return {m, y, has, liquid, fixedA, debt, total, net: total-debt, val};
}
/* ───────── 저축 / 투자 수익·시세 나누기 ─────────
   원금 방식(새 양식 시트·이 기기 저장·예시): 자산 탭 숫자만 써요(가계부와 따로)
     - 현금·홈 분류 없음 항목: 늘어난 만큼 저축
     - 금융투자 항목: 원금을 적었으면 원금이 늘어난 만큼 저축, 나머지(평가액 변화 − 원금 변화)는 투자 수익
                      원금을 아직 안 적었으면 늘어난 만큼 투자 수익·시세
     - 부동산: 시세(투자 수익·시세)
     - 부채: 늘어난 만큼 저축에서 빼요(갚으면 저축)
     저축 + 투자 수익·시세 = 순자산 변화
   가계부 방식(이전 양식 시트): 그 달 가계부 '저축' = 저축, 나머지 = 투자·시세 */
const prinMode = (y = S.year) => S.meta.source !== 'google' || (S.years?.[y]?.fmt || 1) >= 2;
// 그 달의 원금: 그 달에 적은 값, 없으면 그해 앞 달 중 마지막으로 적은 값, 그것도 없으면 작년 같은 항목의 마지막 값
function prinAt(a, m, y){
  for (let k = m; k >= 1; k--) if (a.p && a.p[k - 1] != null) return a.p[k - 1];
  const P = S.years?.[y - 1]; if (!P) return null;
  const key = x => x.big + '|' + x.mid + '|' + x.small, b = P.assets.find(x => key(x) === key(a));
  if (b && b.p) for (let k = 12; k >= 1; k--) if (b.p[k - 1] != null) return b.p[k - 1];
  return null;
}
function flowOf(m, y = S.year){
  [m, y] = wrapYM(m, y);
  const c = aMonth(m, y), p = aMonth(m - 1, y); if (!(c.has && p.has)) return {ok: false};
  const dNet = c.net - p.net;
  if (!prinMode(y)){ const b = bMonth(m, y); const save = b.has ? b.save : null; return {ok: true, mode: 'ledger', save, gain: dNet - (save || 0), dNet}; }
  const [pm, py] = wrapYM(m - 1, y); let save = 0;
  for (const a of S.years[y].assets){
    const dv = c.val(a) - p.val(a); if (!dv && a.big !== '부채' && homeGroupOf(a) !== 'invest') continue;
    if (a.big === '부채'){ save -= dv; continue; }
    const g = homeGroupOf(a);
    if (g === 'estate') continue;                                   // 시세
    if (g === 'invest'){ const p1 = prinAt(a, m, y), p0 = py === y ? prinAt(a, pm, y) : prinAt(a, 0, y);
      if (p1 != null && p0 != null) save += p1 - p0;                 // 원금이 늘어난 만큼 저축
      continue; }
    save += dv;                                                     // 현금·홈 분류 없음
  }
  return {ok: true, mode: 'prin', save, gain: dNet - save, dNet};
}
function analysis(m){
  const c = aMonth(m), p = aMonth(m-1);
  const r = {c, p, prevOk: c.has && p.has};
  if (r.prevOk){
    r.dTotal = c.total - p.total; r.dNet = c.net - p.net;
    r.rTotal = p.total ? r.dTotal/p.total : null; r.rNet = p.net ? r.dNet/p.net : null;
    const fl = flowOf(m); r.mode = fl.mode;
    r.saving = fl.save;
    r.other = r.dNet - (r.saving || 0);   // 저축 외 자산 변동 (투자손익 · 시세 등)
    r.rOther = (r.other!=null && p.net) ? r.other/p.net : null;
  }
  r.debtRatio = c.total ? c.debt/c.total : 0;
  return r;
}
const lastWith = fn => { for (let m=12; m>=1; m--) if (fn(m).has) return m; return 1; };
const midsOf = big => [...new Set(S.model.assets.filter(a=>a.big===big).map(a=>a.mid))];

/* ───────── 차트 ───────── */
const charts = [];
function killCharts(){ while (charts.length) charts.pop().destroy(); }
function mk(id, cfg){
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 11;
  Chart.defaults.color = css('--sub');
  Chart.defaults.borderColor = css('--line');
  cfg.options = Object.assign({responsive:true, maintainAspectRatio:false, animation:{duration:350}}, cfg.options||{});
  charts.push(new Chart(el, cfg));
}
const tipWon = {callbacks:{label: c => ` ${c.dataset.label ? c.dataset.label+': ' : (c.label? c.label+': ' : '')}${c.raw==null?'-':money(c.raw)}`}};
const baseTip = {backgroundColor:'#191F28', padding:10, cornerRadius:10, titleFont:{weight:'700'}, boxPadding:4};
function donut(id, labels, data, colors){
  mk(id, {type:'doughnut', data:{labels, datasets:[{data, backgroundColor:colors, borderWidth:0, hoverOffset:4}]},
    options:{cutout:'72%', plugins:{legend:{display:false}, tooltip:{...baseTip, ...tipWon,
      callbacks:{label: c => { const t = c.dataset.data.reduce((a,b)=>a+b,0); return ` ${c.label}: ${money(c.raw)} (${t?pctPlain(c.raw/t):'-'})`; }}}}}});
}
const monthLabels = () => Array.from({length:12}, (_,i)=>(i+1)+'월');
const scaleWon = (extra={}) => ({grid:{color:css('--line')}, border:{display:false}, ticks:{callback:axisWon, maxTicksLimit:6}, ...extra});
const scaleX = {grid:{display:false}, border:{display:false}, ticks:{maxRotation:0, autoSkip:false, callback:(v,i)=>i+1}};

// 한 줄 고정 숫자가 칸보다 길면 글자 크기를 줄여 끝까지 보이게 해요(최소 15px, 그래도 길면 말줄임) (12/3 QA V14)
function fitLine(el, min = 15, again = true){ if (!el) return; if (again) requestAnimationFrame(() => fitLine(el, min, false));   // 화면에 붙은 뒤 한 번 더 재요
  el.style.fontSize = ''; let f = parseFloat(getComputedStyle(el).fontSize) || 0;
  while (f > min && el.scrollWidth > el.clientWidth + 1){ f -= 1; el.style.fontSize = f + 'px'; } }
