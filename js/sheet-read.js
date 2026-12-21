// 시트 읽기 — 시트 양식(칸 위치·머리글 이름)을 아는 곳 ①
// 시트(엑셀 파일·Sheets API 값)를 앱 데이터 {year, budget, assets, tx, reps, …}로 바꾸는 일은 이 파일만 해요.
// 시트 양식이 바뀌면 이 파일과 sheet-write.js(쓰기)·sheetup.js(옛 양식 옮기기)만 고치고, 화면·계산 코드는 앱 데이터만 봐요.
//   parseWorkbook(buf) → 연도 데이터 · sheetFmt(설정, 자산관리) → 양식 버전
//   ledgerCols / readTx / readReps / locateBudget / locateAsset / locatePrin → 'N월'·'자산관리' 값에서 줄·칸 위치 찾기
'use strict';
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
  const HR = rows(HOLD_TAB); if (HR){ const H = holdRows(HR.slice(1)); for (const a of assets){ const h = H[a.big + '|' + a.mid + '|' + a.small]; if (h) a.hold = h; } }   // 12/18 보유 종목
  const Y = {year, budget, assets, fmt: sheetFmt(st, A)}, moved = sheetMoved(st); if (moved) Y.movedTo = moved;
  if (sheetPersonal(st)) Y.personal = true;
  if (hc >= 0) Y.homeCol = true;
  if (txMode){ Object.assign(Y, {txMode, tx, reps}); for (let m = 1; m <= 12; m++) recalcMonth(Y, m); }
  return Y;
}

/* ───────── '보유 종목' 탭 (12/18 매일 움직이는 순자산) ─────────
   A 대분류 · B 중분류 · C 항목 · D 종목 코드 · E 이름 · F 수량 · G 현재가 · H 통화 · I 환율 · J 평가액(원) · K 전일 종가
   한 자산 항목(주식계좌1 등)의 줄들 + 예수금 줄(D = '예수금', F = 금액). G~K는 시트의 GOOGLEFINANCE 수식이 계산해요.
   N~Q열(숨김)은 종목 찾기 임시 칸(sheet-write.js holdProbe). 양식 버전과 상관없이 처음 '주식 수'를 쓸 때 만들어요 */
const HOLD_TAB = '보유 종목', HOLD_CASH = '예수금', HOLD_MAN = '직접';   // 직접: 시세 없이 사용자가 금액을 적는 종목(F = 금액, 12/19)
const HOLD_HEAD = ['대분류', '중분류', '항목', '종목 코드', '이름', '수량', '현재가', '통화', '환율', '평가액(원)', '전일 종가'];
// 값 줄들 → {대분류|중분류|항목: {rows: [{code, name, qty, p, cur, fx, prev}], cash}}
function holdRows(V){
  const out = {};
  for (const r of V || []){
    const big = str(r?.[0]), mid = str(r?.[1]), small = str(r?.[2]), code = str(r?.[3]).toUpperCase();
    if (!BIGS.includes(big) || !small || !code) continue;
    const k = big + '|' + (mid || '기타') + '|' + small, H = out[k] = out[k] || {rows: [], cash: null};
    if (code === HOLD_CASH){ H.cash = toNum(r[5]); continue; }
    if (code === HOLD_MAN){ H.rows.push({code, name: str(r[4]), amt: toNum(r[5]) ?? 0}); continue; }
    H.rows.push({code, name: str(r[4]), qty: toNum(r[5]) ?? 0, p: toNum(r[6]), cur: str(r[7]) || null, fx: toNum(r[8]), prev: toNum(r[10]), np: toNum(r[6]) == null});   // np: 시세가 안 옴(12/21)
  }
  return out;
}

/* ───────── 홈 분류 칸 (양식 3) ───────── */
// 양식 3 시트의 '자산관리' D열 '홈 분류' (12/2): 항목마다 적어요. 시트가 기준이고, 앱에서 중분류의 홈 분류를 바꾸면 그 중분류 줄을 모두 고쳐요(sync.js homeA)
const HOME_FROM = {'금융투자': 'invest', '현금': 'cash', '부동산': 'estate', '없음': 'none'};
const HOME_LAB = {invest: '금융투자', cash: '현금', estate: '부동산', none: '없음'};
const homeColOf = hr => (hr || []).findIndex(c => str(c).replace(/\s/g, '') === '홈분류');

/* ───────── 'N월' 시트: 가계부 표 · 거래 내역 · 반복 거래 ─────────
   시트 'N월'의 같은 머리글 행에 [구분·항목·금액·메모·세부분류·월 예산] + [거래 내역: 일·구분·항목·세부분류·금액·결제수단·메모·ID]
   + [반복 거래: 일·구분·항목·세부분류·금액·결제수단·메모]가 나란히 있어요. 항목 금액 = 그 달 거래 합계. */
const TX_COLS = 8, REP_COLS = 7;
const splitSubs = v => str(v).split(/[,，、/]/).map(s => s.trim()).filter(Boolean);
function dayOf(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 31 ? new Date(Math.round((v - 25569) * 864e5)).getUTCDate() : Math.round(v);
  const mm = /(\d{1,2})\D*$/.exec(String(v).trim()); return mm ? +mm[1] : null;
}
// 시트 배치 찾기: 구분별 표 머리글(h) → 세부분류·월 예산 열, 거래 내역·반복 거래는 각자 머리글 행을 찾아요.
// 옛 양식은 세 표가 한 머리글 행에 나란히, 새 양식은 오른쪽에 반복 거래(위) · 거래 내역(아래)이 세로로 있어요.
function ledgerCols(V, h){
  const r = {sub: -1, bud: -1, tx: -1, txH: -1, rep: -1, repH: -1, repEnd: undefined};
  const H0 = (V[h] || []).map(str);
  H0.forEach((x, j) => { if (j < 8 && x === '세부분류' && r.sub < 0) r.sub = j; if (j < 8 && x === '월 예산') r.bud = j; });
  for (let i = 0; i < V.length && (r.tx < 0 || r.rep < 0); i++){
    const H = (V[i] || []).map(str);
    H.forEach((x, j) => { if (x !== '일' || j < 6 || H[j + 1] !== '구분' || H[j + 2] !== '항목') return;
      if (H[j + 7] === 'ID'){ if (r.tx < 0){ r.tx = j; r.txH = i; } } else if (r.rep < 0){ r.rep = j; r.repH = i; } });
  }
  if (r.tx >= 0 && r.rep === r.tx && r.txH > r.repH) r.repEnd = r.txH - 1;   // 세로 배치: 반복 거래는 거래 내역 제목 행 전까지
  if (r.tx >= 0) for (let i = r.txH + 1; i < V.length; i++) if (str((V[i] || [])[r.tx]).startsWith('▲')){ r.txEnd = i; break; }   // 거래 내역 끝 '▲' 행 (없으면 끝없이)
  return r;
}
const leftW = C => Math.min(Math.max(6, C.sub + 1, C.bud + 1), C.tx);   // 왼쪽 표 너비 (숨긴 세부분류 열 포함, 거래 내역 앞까지)
const txCap = C => C.txEnd == null ? Infinity : C.txEnd - C.txH - 1;   // 거래 내역 칸 수
const repCap = C => C.repEnd == null ? Infinity : C.repEnd - C.repH - 2;   // 반복 거래 칸 수 (거래 내역 위 빈 줄 하나는 남김)
function readTx(V, h, c, m){
  const out = [];
  for (let i = h + 1; i < V.length; i++){ const r = V[i] || [], g = k => r[c + k];
    if (str(g(0)).startsWith('▲')) break;   // 거래 내역 끝 표시 행
    const kind = str(g(1)), name = str(g(2)), amt = toNum(g(4)), id = str(g(7));
    if (!kind && !name && amt == null && !id) continue;
    if (!KINDS.includes(kind) || !name) continue;
    out.push({id: id || `S${m}-${i}`, d: Math.min(Math.max(dayOf(g(0)) || 1, 1), 31), kind, name, sub: str(g(3)), amt: amt ?? 0, pay: str(g(5)), memo: str(g(6)), skip: amt == null, row: i + 1});
  }
  return out;
}
function readReps(V, h, c, end = V.length){
  const out = [];
  for (let i = h + 1; i < Math.min(end, V.length); i++){ const r = V[i] || [], g = k => r[c + k];
    const kind = str(g(1)), name = str(g(2)); if (!KINDS.includes(kind) || !name) continue;
    out.push({day: Math.min(Math.max(dayOf(g(0)) || 1, 1), 31), kind, name, sub: str(g(3)), amt: toNum(g(4)), pay: str(g(5)), memo: str(g(6)), row: i + 1});
  }
  return out;
}
const txRow = t => [t.d, t.kind, t.name, t.sub || '', t.skip ? '' : t.amt, t.pay || '', t.memo || '', t.id];
const repRow = r => [r.day, r.kind, r.name, r.sub || '', r.amt ?? '', r.pay || '', r.memo || ''];

/* ───────── Sheets API 값에서 줄 위치 찾기 (쓰기 전에) ───────── */
// 가계부 'N월' 시트에서 행 위치 찾기 → {rows: [{row, kind, name, amt, memo}], marker}
function locateBudget(V){
  const h = V.findIndex(r => str(r[0]).startsWith('구분')); if (h < 0) return null;
  const rows = []; let marker = null;
  for (let i = h + 1; i < V.length; i++){ const r = V[i] || [], k = str(r[0]);
    if (k.startsWith('▲')){ marker = i + 1; break; }
    if (KINDS.includes(k)) rows.push({row: i + 1, kind: k, name: str(r[1]) || '(이름 없음)', amt: r[2], memo: r[3]}); }
  // 새 항목을 넣을 줄(ins): '▲' 줄, 그 글자를 지웠으면 마지막 항목 줄 바로 아래 (12/2 · 자산 표와 같은 방식)
  const ins = marker || (rows.length ? rows[rows.length - 1].row + 1 : h + 2);
  return {rows, marker, ins};
}
function locateAsset(V){
  const h = V.findIndex(r => str((r || [])[0]) === '대분류'); if (h < 0) return null;
  const col = {}; (V[h] || []).forEach((c, i) => { const mm = /^(\d{1,2})월$/.exec(str(c)); if (mm) col[+mm[1]] = i; });
  const rows = []; let marker = null;
  for (let i = h + 1; i < V.length; i++){ const r = V[i] || [], b = str(r[0]);
    if (b.startsWith('▲') || b === '요약'){ marker = b.startsWith('▲') ? i + 1 : null; break; }
    if (BIGS.includes(b)) rows.push({row: i + 1, big: b, mid: str(r[1]) || '기타', small: str(r[2]) || str(r[1]) || '항목', r}); }
  // 새 항목을 넣을 줄(ins): '▲' 줄. 시트에서 그 줄 글자를 지웠으면 마지막 자산 줄 바로 아래 (12/2 · 예전에는 저장이 계속 멈췄어요)
  const ins = marker || (rows.length ? rows[rows.length - 1].row + 1 : h + 2);
  return {rows, col, marker, ins, home: homeColOf(V[h])};   // home: '홈 분류' 칸(양식 3 · 없으면 -1)
}
// '투자 원금' 표(양식 2) 찾기: 줄마다 대분류·중분류·소분류(위 표를 따라가는 수식 값)와 행 번호, 끝(▲) 행 번호
function locatePrin(V){
  const t = (V || []).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === '투자원금'); if (t < 0) return null;
  const h = t + 1, col = {}; (V[h] || []).forEach((c, i) => { const mm = /^(\d{1,2})월$/.exec(str(c)); if (mm) col[+mm[1]] = i; });
  const rows = []; let end = null;
  for (let i = h + 1; i < V.length; i++){ const r = V[i] || [], b = str(r[0]); if (b.startsWith('▲')){ end = i + 1; break; }
    rows.push({row: i + 1, big: b, mid: str(r[1]), small: str(r[2]), r}); }
  return end && col[1] != null ? {rows, col, end, home: homeColOf(V[h]), help: str((V[h] || [])[PRIN_HELP]) !== ''} : null;
}
