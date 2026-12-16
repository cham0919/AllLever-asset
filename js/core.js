// 저장소 · 포맷 · 계산 · 차트 (시트 양식은 sheet-read.js)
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
  assetPick: LS.get('assetPick','__net'),
  goal: Object.assign({target:1e9, planRate:0.06, planSave:2.4e7, planYear:new Date().getFullYear(), planBase:null, divRate:0.04}, LS.get('goal', {})),
  sim: null,   // 시뮬레이터 값 (앱 안에서만, 저장 안 함)
  fireBase: LS.get('fireBase', 'fin'),   // FIRE 배당 원금: fin 금융자산 / net 순자산
};
// 12/4: 보고 있는 달은 한 곳(VIEW_M)에서만 관리해요 — 가계부·자산 탭이 같은 달을 봐요.
//   S.month.budget·S.month.asset은 같은 값을 가리키는 이름일 뿐이라(읽고 쓰는 코드는 그대로) 한쪽을 바꾸면 다른 쪽도 바뀌어요.
//   S.month = {...}로 통째로 넣어도 budget(없으면 asset) 값 하나로 맞춰요. 연도는 원래부터 S.year 하나
const VIEW_M = {v: null};
const MONTH_REF = Object.freeze(Object.create(null, Object.fromEntries(['budget', 'asset'].map(k => [k, {enumerable: true, get: () => VIEW_M.v, set: x => { VIEW_M.v = x ?? null; }}]))));
Object.defineProperty(S, 'month', {enumerable: true, get: () => MONTH_REF, set: o => { VIEW_M.v = o == null ? null : (o.budget ?? o.asset ?? null); }});
const $ = s => document.querySelector(s);
/* ───────── 공통 도우미 (12/4 리팩토링: 여러 화면이 같이 쓰는 것은 여기 한 곳) ───────── */
// 지금 연도 뒤에 이미 만든(고칠 수 있는) 거래 기록 시트들 — 예산·반복 거래를 다음 해들까지 같이 바꿀 때
const laterYears = y => Object.keys(S.years || {}).map(Number).filter(y2 => y2 > y && S.years[y2]?.txMode && canEdit(y2)).sort((a, b) => a - b);
// 화면 상태 잠깐 바꿔 그리기(옆 화면·옆 달 미리 그리기)용: 지금 보는 탭·달·연도 등을 담아 두었다 되돌려요
const viewSnap = () => ({tab: S.tab, bview: S.bview, gview: S.gview, year: S.year, model: S.model, month: {...S.month}, sel: S.sel, scope: S.scope});
const viewRestore = v => { Object.assign(S, v); LS.set('year', v.year); };
// 가로 밀기 공통: 손가락이 가로로 움직인 게 확실해지면(lock) move, 놓으면 end(밀린 거리, 빠르기). 세로면 아무것도 안 해요
//   o.start(e, X): 이 터치를 받을지 · o.lock(dx): 가로로 정해진 순간 계속할지(false면 그만) · o.min/o.ratio: 가로·세로 판단 기준
function hSwipe(target, o){
  let x0 = null, y0 = 0, t0 = 0, dx = 0, lock = '';
  const min = o.min ?? 10, ratio = o.ratio ?? 1.2;
  target.addEventListener('touchstart', e => { x0 = null; if (e.touches.length > 1) return;
    const X = e.touches[0]?.clientX ?? 0; if (!o.start(e, X)) return;
    x0 = X; y0 = e.touches[0].clientY; t0 = Date.now(); dx = 0; lock = ''; }, {passive: true});
  target.addEventListener('touchmove', e => { if (x0 == null) return;
    dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (!lock){ if (Math.abs(dx) < min && Math.abs(dy) < min) return; lock = Math.abs(dx) > Math.abs(dy) * ratio ? 'x' : 'y'; if (lock === 'x' && o.lock?.(dx) === false){ x0 = null; return; } }
    if (lock !== 'x') return;
    if (e.cancelable) e.preventDefault();
    o.move(dx, e); }, {passive: false});
  const end = () => { if (x0 == null) return; x0 = null; if (lock !== 'x') return; o.end(dx, Math.abs(dx) / Math.max(1, Date.now() - t0)); };
  target.addEventListener('touchend', end);
  target.addEventListener('touchcancel', o.cancel ? () => { const was = x0 != null && lock === 'x'; x0 = null; if (was) o.cancel(); } : end);
}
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
// 12/15: 늘고 줄음은 색 대신 ▲▼로(디자인 규칙: 빨간색으로 강조하지 않아요). 색은 검정 굵게(.dchg)
const signed = n => n>0 ? '▲ ' + money(n) : n<0 ? '▼ ' + money(-n) : money(0);
const pct = (x, d=1) => (x>0?'+':'') + (x*100).toFixed(d) + '%';
const pctPlain = (x, d=1) => (x*100).toFixed(d) + '%';
const pctD = (x, d=1) => (x>0?'▲ ':x<0?'▼ ':'') + (Math.abs(x)*100).toFixed(d) + '%';   // 12/15: 늘고 줄음 %
const dir = n => n ? 'dchg' : 'muted';   // 12/15: 늘고 줄음 글자(예전 up 빨강·down 파랑 → 검정 굵게 + ▲▼)
// 그래프 축 숫자: 칸 간격에 맞춰 소수 자리를 정해서 이름이 겹치지 않게 해요 (15,000이 '2만'으로, 105,000·110,000이 둘 다 '11만'으로 보이던 문제)
const axisWon = (v, i, ticks) => {
  const a = Math.abs(v), st = ticks && ticks.length > 1 ? Math.abs(ticks[1].value - ticks[0].value) : null;
  const dg = (unit, def) => st == null ? def : st % unit === 0 ? 0 : st % (unit / 10) === 0 ? 1 : 2;
  if (a >= 1e8) return (+(v / 1e8).toFixed(dg(1e8, 2))).toLocaleString('ko-KR') + '억';
  if (a >= 1e4) return (+(v / 1e4).toFixed(dg(1e4, a >= 1e5 ? 0 : 1))).toLocaleString('ko-KR', {maximumFractionDigits: 2}) + '만';
  return Math.round(v).toLocaleString('ko-KR');
};
// 12/7: 화면 색(CSS 변수)은 한 번 읽으면 기억해요 — 그래프마다 매번 읽느라 화면 전체 스타일을 다시 계산해서 느린 폰에서 0.1초쯤 멈췄어요.
//   테마(data-theme·class·style)나 기기 다크 모드가 바뀌면 비워요
const CSSV = new Map();
const css = v => { let x = CSSV.get(v); if (x === undefined){ x = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); CSSV.set(v, x); } return x; };
new MutationObserver(() => CSSV.clear()).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme', 'class', 'style']});
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => CSSV.clear()); } catch (e) {}
// 아이폰·안드로이드 앱(Capacitor) 안에서 실행 중인지
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// 앱의 네이티브 기능(로그인 창·Face ID·알림 등)을 부르는 창구. vendor/capacitor.js(@capacitor/core)의 registerPlugin을 써요
const nativePlugins = window.__bootPlugins || {};   // js/boot-lock.js가 먼저 만든 것도 같이 써요
const nativePlugin = name => {
  if (!NATIVE) return null;
  const reg = window.capacitorExports?.registerPlugin; if (!reg) return null;
  return nativePlugins[name] || (nativePlugins[name] = window.capacitorExports[name] || reg(name));   // SystemBars 등 core에 이미 있는 건 그대로
};
const DIV_NET = 1 - TXN.divDom;   // 배당소득세(15.4%)를 뗀 비율 (js/tax-text.js · 세법 대장)
const PALETTE = ['#4A5FC1','#2A9D74','#F59E0B','#8B5CF6','#F04452','#06B6D4','#EC4899','#84CC16','#F97316','#6366F1','#14B8A6','#A855F7'];

/* ───────── 가계부·자산 기본 분류 (시트 읽기·쓰기는 sheet-read.js · sheet-write.js) ───────── */
const KINDS = ['수입','고정비','변동비','저축'], BIGS = ['유동자산','비유동자산','부채'];
const toNum = v => { if (v==null || v==='') return null; if (typeof v === 'number') return isFinite(v) ? v : null;
  const t = String(v).replace(/[,원\s]/g,''); if (t==='' || t==='-') return null; const n = Number(t); return isFinite(n) ? n : null; };
const str = v => v==null ? '' : String(v).trim();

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
/* 12/4 자산 이어 보기: 잔액을 입력하지 않은 달은 그 앞에서 마지막으로 입력한 달 값을 그대로 보여줘요(작년 포함, 화면에만 · 시트엔 안 써요).
   자산 탭에서 보고 있는 달까지만 이어요(ACARRY) — 11월을 보면 12월은 비어 있고, 12월로 가면 11월 값이 이어져 보여요.
   그 뒤 달에 실제로 입력한 값은 지금처럼 보여요. 홈·목표의 '현재'·증가율 계산은 실제 입력한 달만 써요(ACARRY 없음) */
let ACARRY = null;   // {y, m}: 이 달까지(포함) 이어 보기
const aReal = (y, m) => !!S.years?.[y]?.assets?.some(a => a.v[m - 1] != null);
function aSrc(y, m){   // (y, m) 앞에서 마지막으로 입력한 달
  for (let k = m - 1; k >= 1; k--) if (aReal(y, k)) return {y, m: k};
  for (const py of yearsList().filter(v => v < y).sort((a, z) => z - a)) for (let k = 12; k >= 1; k--) if (aReal(py, k)) return {y: py, m: k};
  return null;
}
function aMonth(m, y = S.year){
  [m, y] = wrapYM(m, y);
  const M = S.years?.[y];
  if (!M) return {has:false, m, y};
  const idx = m-1, list = M.assets;
  const has = list.some(a => a.v[idx] != null);
  if (!has && ACARRY && y * 12 + m <= ACARRY.y * 12 + ACARRY.m){ const s = aSrc(y, m);
    if (s){ const r = aMonth(s.m, s.y); if (r.has){
      // 12/7: 아직 오지 않은 달은 연결한 반복 거래만큼 더하거나 빼서 '예상'으로 보여줘요 (asset-auto.js, 시트에는 쓰지 않아요)
      const now = new Date(); if (typeof aaProj === 'function' && y * 12 + m > now.getFullYear() * 12 + now.getMonth() + 1){
        const pv = new Map(), val = a => { if (!pv.has(a)) pv.set(a, r.val(a) + aaProj(a, s, y, m)); return pv.get(a); };
        const by = b => list.filter(a => a.big === b).reduce((t, a) => t + val(a), 0), liquid = by('유동자산'), fixedA = by('비유동자산'), debt = by('부채');
        return {m, y, has: true, liquid, fixedA, debt, total: liquid + fixedA, net: liquid + fixedA - debt, val, carried: s, proj: true}; }
      return {...r, m, y, carried: s}; } } }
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
const prinMode = (y = S.year) => !S.isGoogle || (S.years?.[y]?.fmt || 1) >= 2;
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
// 12/7: 그래프는 화면이 먼저 뜬 다음 프레임에 그려요(탭이 뜨는 순간 멈추지 않게). 만든 그래프가 필요하면 onMade로 받아요
function mk(id, cfg, onMade){
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  cfg.options = Object.assign({responsive:true, maintainAspectRatio:false, animation:{duration:350}}, cfg.options||{});
  requestAnimationFrame(() => { if (!el.isConnected || Chart.getChart?.(el)) return;   // 그 사이 화면이 바뀌었으면 그리지 않아요
    if (!CSSV.has('@font')) CSSV.set('@font', getComputedStyle(document.body).fontFamily);
    Chart.defaults.font.family = CSSV.get('@font'); Chart.defaults.font.size = 11;
    Chart.defaults.color = css('--sub'); Chart.defaults.borderColor = css('--line');
    const c = new Chart(el, cfg); charts.push(c); onMade?.(c); });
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
  el.style.fontSize = ''; let f = parseFloat(getComputedStyle(el).fontSize) || 0; const lo = min / fzZoom();   // 12/16: 최소 크기는 '눈에 보이는 크기' 기준
  while (f > lo && el.scrollWidth > el.clientWidth + 1){ f = Math.max(lo, f - 1); el.style.fontSize = f + 'px'; } }
/* 12/16: 폰 글자 크기 설정(안드로이드 WebView textZoom 등)은 CSS 글자 크기를 통째로 키워요(인라인으로 정한 크기도).
   그래서 '최소 11px'로 줄여도 실제로는 16px처럼 커져 칸을 넘었어요(달력 금액·홈 수입 칸).
   → 100px로 정한 글자의 실제 폭을 캔버스(글자 크기 설정의 영향을 받지 않음)로 잰 폭과 비교해 배율을 구하고, 최소 크기를 그만큼 나눠요 */
let fzZ = null;
function fzZoom(){
  if (fzZ) return fzZ;
  try {
    const s = document.createElement('span'); s.className = 'fzprobe'; s.textContent = '가0만원'; document.body.append(s);
    const cs = getComputedStyle(s), c = document.createElement('canvas').getContext('2d'); c.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
    const z = s.getBoundingClientRect().width / (c.measureText(s.textContent).width || 1); s.remove();
    fzZ = z > 0.5 && z < 4 ? Math.max(1, z) : 1;
  } catch(e){ fzZ = 1; }
  return fzZ;
}
addEventListener('resize', () => { fzZ = null; });
const nwrap = s => String(s).split(' ').map(t => `<span class="nw">${t}</span>`).join(' ');   // 12/16: 금액 한 덩어리('+900만원') 안에서는 줄을 바꾸지 않게 (띄어쓰기에서만)
