// 입력 값을 구글 시트에 저장 (대기열 · 충돌 처리)
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 입력: 앱에서 고친 값을 구글 시트에 저장 ─────────
   - 고친 값은 먼저 화면(기기 데이터)에 반영하고 저장 대기열(queue)에 넣은 뒤 시트에 써요.
   - 시트에 쓰기 직전, 해당 시트를 다시 읽어 행 위치를 이름으로 찾고(구분+항목 / 대분류+중분류+소분류),
     그 칸의 현재 값이 앱이 알던 값과 다르면 덮어쓰기 전에 물어봐요.
   - 인터넷이 끊기면 대기열에 남겨 두고, 연결되면 다시 저장해요.
   - 합계·저축·그래프 수식은 건드리지 않아요. 금액·메모·잔액 칸과 새 항목 행만 써요. */
S.queue = LS.get('queue', []);
const saveQueue = () => LS.set('queue', S.queue);
const NEWER_ERR = '새 양식 시트라 앱을 업데이트해야 저장할 수 있어요';
const gfileOf = (y, k) => S.gfiles.find(f => f.year === y && (f.kind === 'p') === (k === 'p'));   // k 'p' = 개인 시트 (personal.js)
const canEdit = (y = S.year) => S.meta.source === 'local' ? !!S.years?.[y]
  : S.meta.source === 'google' && !!gfileOf(y) && (gfileOf(y).mime || MIME_SHEET) === MIME_SHEET && !gfileOf(y).ro && !gfileOf(y).gone && !gfileOf(y).newer;
const editNote = y => S.meta.source === 'demo' ? '예시 데이터는 고칠 수 없어요' : S.meta.source !== 'google' ? '구글 시트를 연결하거나 "앱만 사용하기"로 시작하면 입력할 수 있어요'
  : !gfileOf(y) ? `${y}년 시트가 연결돼 있지 않아요` : gfileOf(y).gone ? `${y}년 시트를 찾을 수 없어요. 설정 › 구글 계정 · 시트에서 연결을 확인해 주세요`
  : gfileOf(y).newer ? `${y}년 시트는 새 양식이라 앱을 업데이트해야 입력할 수 있어요`
  : gfileOf(y).ro ? `${y}년 시트는 보기 전용이에요. 시트 주인에게 편집 권한을 받아야 입력할 수 있어요` : '엑셀(.xlsx) 파일은 구글 시트로 변환해야 앱에서 입력할 수 있어요';
const colL = i => { let s = ''; i++; while (i){ const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const qs = s => `'${String(s).replace(/'/g, "''")}'`;   // 시트 이름 따옴표
const parseWon = s => { s = String(s ?? '').replace(/[,\s원]/g, ''); if (!s) return null;
  const m = /^(-?\d+(?:\.\d+)?)(억|만)?$/.exec(s); let v;
  if (m) v = Math.round(+m[1] * (m[2] === '억' ? 1e8 : m[2] === '만' ? 1e4 : 1));
  else v = wonUnits(s);   // 12/3 QA: '1억2천만', '1억 2000만', '3천만', '5천'처럼 단위를 섞어 써도 읽어요
  return Number.isNaN(v) || Math.abs(v) >= MAX_WON ? NaN : v; };
// 억 → 천만 → 백만 → 만 → 천 → 원 순서로만(큰 단위부터 한 번씩). 순서가 틀리거나 다른 글자가 있으면 NaN
function wonUnits(s){
  const neg = s[0] === '-'; if (neg) s = s.slice(1);
  const U = [['억', 1e8], ['천만', 1e7], ['백만', 1e6], ['만', 1e4], ['천', 1e3]];
  let v = 0, k = 0, any = false;
  while (s){
    const m = /^(\d+(?:\.\d+)?)(억|천만|백만|만|천)?/.exec(s); if (!m || !m[0]) return NaN;
    if (!m[2]){ if (m[0] !== s) return NaN; v += +m[1] * (k === 1 && +m[1] < 1e4 ? 1e4 : 1); any = true; break; }   // 끝의 단위 없는 숫자 = 원. 단 '1억5000'처럼 억 바로 뒤 네 자리 이하는 만원
    const i = U.findIndex(u => u[0] === m[2]); if (i < k) return NaN; k = i + 1;
    v += +m[1] * U[i][1]; any = true; s = s.slice(m[0].length);
  }
  return any ? Math.round(neg ? -v : v) : NaN;
}   // 1조 원 이상은 받지 않아요 (그보다 크면 자릿수가 틀어져 시트와 앱 값이 달라져요)
const MAX_WON = 1e12;
const fmtWon = n => n == null || isNaN(n) ? '' : Math.round(n).toLocaleString('ko-KR');
const sameVal = (a, b, memo) => memo ? str(a) === str(b) : (toNum(a) ?? null) === (toNum(b) ?? null);

// 시트 '홈 분류' 칸에 쓸 글: 화면 데이터의 그 항목(applyOp에서 정한 값)
function homeLabOf(op, mid, small){ const o = markOp({...op, small}), a = findAsset(S.yAll?.[op.y], op.big, mid, o.small); return a && a.home ? HOME_LAB[a.home] || '' : ''; }
// 화면 데이터에서 항목 찾기 (같은 이름이 여러 번이면 순서로 구분)
function findBudget(Y, m, kind, name, idx){ return (Y?.budget?.[m] || []).filter(i => i.kind === kind && i.name === name)[idx || 0]; }
function findAsset(Y, big, mid, small, idx){ return (Y?.assets || []).filter(a => a.big === big && a.mid === mid && a.small === small)[idx || 0]; }
function occ(list, it, keyFn){ const k = keyFn(it); return list.filter(x => keyFn(x) === k).indexOf(it); }
const bKey = i => i.kind + '|' + i.name, aKey = a => a.big + '|' + a.mid + '|' + a.small;

// 대기열 작업을 화면 데이터에 반영
function applyOp(years, op){
  const Y = years?.[op.y]; if (!Y) return;
  if (op.t === 'b'){ const it = findBudget(Y, op.m, op.kind, op.name, op.idx); if (!it) return;
    if (op.f === 'memo') it.memo = op.v || ''; else { it.amt = op.v ?? 0; it.filled = op.v != null; } }
  else if (op.t === 'a'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a) a.v[op.m - 1] = op.v; }
  else if (op.t === 'p'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a){ a.p = a.p || Array(12).fill(null); a.p[op.m - 1] = op.v; if (a.p.every(v => v == null)) delete a.p; } }
  else if (op.t === 'addB'){ for (const m of op.months){ const L = Y.budget[m] = Y.budget[m] || [];
      if (!L.some(i => i.kind === op.kind && i.name === op.name)) L.push({kind: op.kind, name: op.name, amt: 0, memo: '', filled: false, subs: [], bud: null}); } }
  else if (op.t === 'addA'){ if (!findAsset(Y, op.big, op.mid, op.small)){ const a = {big: op.big, mid: op.mid, small: op.small, v: Array(12).fill(null)};
      if (Y.homeCol || Y.assets.some(x => x.home !== undefined)) a.home = midHomeOf(Y, op.big, op.mid);   // 홈 분류 칸이 있는 시트: 같은 중분류를 따라요
      Y.assets.push(a); } }
  else if (op.t === 'renA'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a){ if (a.home !== undefined && op.to.mid !== a.mid) a.home = midHomeOf(Y, op.big, op.to.mid, a); a.mid = op.to.mid; a.small = op.to.small; } }
  else if (op.t === 'homeA'){ for (const a of Y.assets) if (a.big === op.big && a.mid === op.mid && a.home !== undefined) a.home = op.g; }
  else if (op.t === 'delA'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a) Y.assets.splice(Y.assets.indexOf(a), 1); }
  else if (op.t === 'tx'){ const L = (Y.tx = Y.tx || {})[op.m] = Y.tx[op.m] || [], i = L.findIndex(t => t.id === op.tx.id);
    if (op.act === 'del'){ if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = {...op.tx}; else L.push({...op.tx}); }
  else if (op.t === 'cat'){ const it = findBudget(Y, op.m, op.kind, op.name, 0); if (it){ it.subs = [...op.subs]; it.bud = op.bud ?? null; } }
  else if (op.t === 'reps'){ const R = Y.reps = Y.reps || {};   // src가 있으면 그쪽(공유/개인) 반복 거래만 바꿔요
    R[op.m] = op.src ? [...(R[op.m] || []).filter(r => (isP(r.name) ? 'p' : 's') !== op.src), ...op.reps.map(r => ({...r}))] : op.reps.map(r => ({...r})); }
  else if (op.t === 'renB') for (const m of op.months){ const it = findBudget(Y, m, op.kind, op.name, 0); if (it) it.name = op.to;
    // 반복 거래 ID는 이름으로 만들어서, 이름을 바꾸면 이미 넣은 반복 거래 ID도 새 이름 기준으로 바꿔요 (안 바꾸면 applyReps가 한 번 더 넣음)
    const ren = new Map(); for (const r of Y.reps?.[m] || []) if (r.kind === op.kind && r.name === op.name) ren.set(repId(r), repId({...r, name: op.to}));
    for (const t of Y.tx?.[m] || []) if (t.kind === op.kind && t.name === op.name){ t.name = op.to; if (ren.has(t.id)) t.id = ren.get(t.id); }
    for (const r of Y.reps?.[m] || []) if (r.kind === op.kind && r.name === op.name) r.name = op.to; }
  else if (op.t === 'delB') for (const m of op.months){ const L = Y.budget[m] || [], i = L.findIndex(x => x.kind === op.kind && x.name === op.name); if (i >= 0) L.splice(i, 1);
    if (Y.reps?.[m]) Y.reps[m] = Y.reps[m].filter(r => !(r.kind === op.kind && r.name === op.name)); }
  if (op.m) recalcMonth(Y, op.m); else if (op.months) op.months.forEach(m => recalcMonth(Y, m));
}
function reapplyQueue(years){ for (const op of S.queue) applyOp(years, markOp(op)); }   // 개인 시트 작업은 표시를 다시 붙여 반영

// 화면에 바로 반영하고 대기열에 넣은 뒤 저장 시도
function commit(ops, quiet){
  if (!ops.length) return;
  if (typeof nyMirrorOps === 'function') ops = nyMirrorOps(ops);   // 다음 해 시트가 이미 있으면 바꾼 구성을 다음 해에도 맞춰요
  const snap = budgetSnap(ops);
  // 기록 알림은 '그날 돈 쓴 기록을 남겼는지'만 봐요: 거래 입력(반복 거래 자동 입력·삭제 제외)이나 월 합계 금액 입력일 때만
  const recorded = ops.some(o => (o.t === 'tx' && o.act !== 'del' && !String(o.tx?.id || '').startsWith('R')) || (o.t === 'b' && o.f !== 'memo' && o.v != null));
  setTimeout(() => { budgetCross(snap, budgetSnap(ops)); haptic(); if (recorded){ LS.set('lastInput', ymdKey(new Date())); notiSoon(); } }, 0);
  if (S.meta.source === 'local'){   // 이 기기에만 저장
    for (const op of ops) applyOp(S.yAll, op);
    saveYears(); scopeRefresh(); S.meta.savedAt = Date.now(); LS.set('meta', S.meta); render(); if (!quiet) toast(withNote('저장했어요')); return;
  }
  ops = splitRepsOps(ops);   // 반복 거래 목록은 공유·개인 시트로 나눠요
  for (const op of ops){
    // 개인 시트 쪽 작업은 표시를 뗀 값으로 대기열에 넣고 개인 시트로만 보내요 (personal.js)
    const src = opSrc(op), q = src === 'p' ? {...stripOp(op), src: 'p'} : op;
    q.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); q.fileId = gfileOf(op.y, src)?.id;
    if (q.t === 'renA' || q.t === 'delA'){   // 아직 저장 안 된 같은 항목의 잔액 입력: 이름을 따라가거나(바꾸기) 버려요(삭제)
      const same = o => (o.t === 'a' || o.t === 'p') && o.fileId === q.fileId && o.y === q.y && o.big === q.big && o.mid === q.mid && o.small === q.small && (o.idx || 0) === (q.idx || 0);
      if (q.t === 'renA') S.queue.filter(same).forEach(o => { o.mid = q.to.mid; o.small = q.to.small; });
      else if (!q.after) S.queue = S.queue.filter(o => !same(o));   // 옮기기의 지우기(after)는 앞서 넣은 비우기 작업을 그대로 둬요
    }
    applyOp(S.yAll, op); S.queue.push(q); }
  saveQueue(); saveYears(); scopeRefresh(); render();
  flushQueue(!quiet);
}

// 시트 읽기 (계산되지 않은 원래 값)
async function readRanges(fileId, ranges, tok){
  const q = new URLSearchParams({valueRenderOption: 'UNFORMATTED_VALUE'}); ranges.forEach(r => q.append('ranges', r));
  const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values:batchGet?${q}`, {cache: 'no-store'}, tok)).json();
  return (j.valueRanges || []).map(v => v.values || []);
}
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
// 원금 줄의 대분류·중분류·소분류(·홈 분류) 수식 (위 표 topRow 줄을 따라가요)
const prinRefs = (top, home = false) => (home ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C']).map(c => `=IFERROR(IF($${c}${top}="","",$${c}${top}),"")`);   // 위 표 줄을 지워도 오류 대신 빈 칸
/* 원금 표 숨긴 계산 칸(양식 3 · 12/2): 요약의 '저축 (원금 기준)'이 써요. tools/build_template.py prin_help 와 똑같아요
   AA = 금융투자 항목이면 1(홈 분류 칸, 비었으면 중분류 이름) · AO~AZ = 그 달까지 마지막으로 적은 원금 · AB~AM = 그 달 원금이 늘어난 만큼(지난달까지 원금이 있을 때만)
   r: 원금 줄 번호(1부터), c0: 1월 열(0부터) */
const PRIN_HELP = 26;
function prinHelp(r, c0){
  const M = m => colL(c0 + m - 1), Q = m => colL(PRIN_HELP + 13 + m), out = Array(26).fill('');
  out[0] = `=IF(OR($D${r}="금융투자",AND($D${r}="",OR($B${r}="투자",$B${r}="퇴직금",$B${r}="코인"))),1,0)`;
  for (let m = 1; m <= 12; m++){
    out[13 + m] = m === 1 ? `=IF(ISNUMBER(${M(1)}${r}),${M(1)}${r},"")` : `=IF(ISNUMBER(${M(m)}${r}),${M(m)}${r},${Q(m - 1)}${r})`;
    out[m] = m === 1 ? 0 : `=IF(AND(ISNUMBER(${M(m)}${r}),ISNUMBER(${Q(m - 1)}${r})),(${M(m)}${r}-${Q(m - 1)}${r})*$AA${r},0)`;
  }
  return out;
}
let sheetIds = {};   // fileId → {시트이름: sheetId}
onAccountForget(() => { sheetIds = {}; });
async function sheetIdOf(fileId, title, tok){
  if (!sheetIds[fileId]){
    const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}?fields=sheets.properties(sheetId,title)`, {}, tok)).json();
    sheetIds[fileId] = Object.fromEntries((j.sheets || []).map(s => [s.properties.title, s.properties.sheetId]));
  }
  return sheetIds[fileId][title];
}
async function insertRow(fileId, title, rowNum, tok, fmtFrom){   // rowNum(1부터) 위치에 빈 행 넣기 (위 행 서식·드롭다운 이어받음)
  const sid = await sheetIdOf(fileId, title, tok); if (sid == null) throw new Error(`'${title}' 시트를 찾지 못했어요`);
  const requests = [{insertDimension: {range: {sheetId: sid, dimension: 'ROWS', startIndex: rowNum - 1, endIndex: rowNum}, inheritFromBefore: true}}];
  // fmtFrom(넣은 뒤 기준 1부터): 이 줄 서식을 새 줄에 복사해요 — 위가 머리글이라 머리글 서식(굵게·회색)을 이어받는 걸 막아요 (12/3)
  if (fmtFrom && fmtFrom !== rowNum) requests.push({copyPaste: {source: {sheetId: sid, startRowIndex: fmtFrom - 1, endRowIndex: fmtFrom, startColumnIndex: 0, endColumnIndex: 16},
    destination: {sheetId: sid, startRowIndex: rowNum - 1, endRowIndex: rowNum, startColumnIndex: 0, endColumnIndex: 16}, pasteType: 'PASTE_FORMAT'}});
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests})}, tok);
}
// rowNum(1부터) 위치의 c0~c1 열(0부터, c1 미포함)에만 n칸을 넣고 아래를 밀어요. fmtRow(1부터) 행의 서식·드롭다운을 새 칸에 복사.
async function insertCells(fileId, title, rowNum, c0, c1, n, tok, fmtRow = rowNum - 1){
  const sid = await sheetIdOf(fileId, title, tok); if (sid == null) throw new Error(`'${title}' 시트를 찾지 못했어요`);
  const g = (r0, r1) => ({sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1});
  const dst = g(rowNum - 1, rowNum - 1 + n), src = g(fmtRow - 1, fmtRow), requests = [{insertRange: {range: dst, shiftDimension: 'ROWS'}}];
  if (fmtRow >= 1 && fmtRow < rowNum) for (const pasteType of ['PASTE_FORMAT', 'PASTE_DATA_VALIDATION']) requests.push({copyPaste: {source: src, destination: dst, pasteType}});
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests})}, tok);
}
// 금액 칸에 시트와 같은 쉼표 서식(#,##0, 0은 '-')을 넣어요. 실패해도 저장은 그대로 (서식만이라)
const AMT_FMT = '#,##0;-#,##0;"-"';
async function amtFormat(fileId, title, spans, tok){
  try {
    const sid = await sheetIdOf(fileId, title, tok); if (sid == null) return;
    const requests = spans.map(([r0, r1, c]) => ({repeatCell: {range: {sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c, endColumnIndex: c + 1},
      cell: {userEnteredFormat: {numberFormat: {type: 'NUMBER', pattern: AMT_FMT}}}, fields: 'userEnteredFormat.numberFormat'}}));
    await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests})}, tok);
  } catch(e){ console.warn('amount format', e?.message); }
}
async function writeCells(fileId, data, tok, input = 'RAW'){
  if (!data.length) return;
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({valueInputOption: input, data})}, tok);
}

let flushing = false;
let flushRetryT = null;
async function flushQueue(interactive){
  if (flushing || !S.queue.length) return;
  if (typeof upLock !== 'undefined' && upLock.size) return;   // 시트를 새 양식으로 옮기는 중이면 끝난 뒤에 저장해요 (sheetup.js)
  if (!navigator.onLine){ updateStatus(); if (interactive) toast('오프라인이에요. 입력은 보관해 두고 연결되면 저장할게요'); return; }
  flushing = true; updateStatus();
  let saved = 0, curFile = null, curOps = [], again = false;
  try {
    let tok; try { tok = await gToken(interactive, 'sync'); } catch(e){ if (interactive) toast(uerr(e)); return; }
    if (!tok){ if (interactive) toast('로그인이 필요해요. 새로고침 버튼을 눌러 주세요'); return; }
    for (const o of S.queue){   // 지난번 실패 표시는 지우고 다시 판단해요
      delete o.err; const f = S.gfiles.find(g => g.id === o.fileId);
      if (!o.fileId || !f) o.err = `${o.y}년 시트가 연결돼 있지 않아요`;
      else if (f.gone) o.err = '시트를 찾을 수 없어요';
      else if (f.newer) o.err = NEWER_ERR;
      else if (f.pshared) o.err = '개인 시트가 다른 사람과 공유돼 있어 저장하지 않았어요';
      else if (f.ro) o.err = '보기 전용 시트라 저장할 수 없어요';
    }
    // 쓰기 직전에 시트 양식을 다시 확인해요 (그새 다른 기기·공유한 사람이 새 양식으로 바꿨을 수 있어요)
    for (const id of [...new Set(S.queue.filter(o => !o.err).map(o => o.fileId))]){
      let V; try { V = await readRanges(id, [`'설정'!A1:H20`, `'자산관리'!A1:A400`], tok); } catch(e){ continue; }   // 못 읽으면 아래 저장 단계의 기존 확인에 맡겨요
      if (sheetFmt(V[0], V[1]) <= SHEET_FMT) continue;
      const f = S.gfiles.find(g => g.id === id); if (f){ f.newer = true; gSave(); renderG(); }
      for (const o of S.queue) if (o.fileId === id) o.err = NEWER_ERR;
      newerNotice();
    }
    // 옮기기(personal.js): 들어갈 시트 쪽 작업(mv)이 모두 저장되기 전에는 원래 시트 쪽 지우기(after)를 하지 않아요
    const held = o => o.after && S.queue.some(q => q.mv === o.after);
    // 1) 새 항목 행부터 (행이 밀리니 하나씩)
    for (const op of S.queue.filter(o => !o.err && !held(o) && ['addB', 'addA', 'renB', 'delB', 'renA', 'delA', 'homeA'].includes(o.t))){ curFile = op.fileId; curOps = [op];
      try {
      if (op.t === 'renB' || op.t === 'delB'){
        for (const m of op.months){
          const title = m + '월', [V] = await readRanges(op.fileId, [`${qs(title)}!A1:Z2200`], tok), L = locateBudget(V);
          const hit = L && L.rows.find(r => r.kind === op.kind && r.name === op.name); if (!hit) continue;
          const h = V.findIndex(r => str((r || [])[0]).startsWith('구분')), C = ledgerCols(V, h);
          if (op.t === 'renB'){
            const data = [{range: `${qs(title)}!B${hit.row}`, values: [[op.to]]}];
            const P = C.rep >= 0 ? readReps(V, C.repH, C.rep, C.repEnd) : [], ren = new Map();
            for (const r of P) if (r.kind === op.kind && r.name === op.name) ren.set(repId(r), repId({...r, name: op.to}));   // 반복 거래 ID도 새 이름으로
            if (C.tx >= 0){ const T = readTx(V, C.txH, C.tx, m); for (const t of T) if (t.kind === op.kind && t.name === op.name){ data.push({range: `${qs(title)}!${colL(C.tx + 2)}${t.row}`, values: [[op.to]]});
              if (ren.has(t.id)) data.push({range: `${qs(title)}!${colL(C.tx + 7)}${t.row}`, values: [[ren.get(t.id)]]}); } }
            for (const r of P) if (r.kind === op.kind && r.name === op.name) data.push({range: `${qs(title)}!${colL(C.rep + 2)}${r.row}`, values: [[op.to]]});
            await writeCells(op.fileId, data, tok);
          } else {
            if (C.tx >= 0 && readTx(V, C.txH, C.tx, m).some(t => !t.skip && t.kind === op.kind && t.name === op.name)) continue;   // 그새 거래가 생겼으면 남겨요
            if (C.rep >= 0){ const P = readReps(V, C.repH, C.rep, C.repEnd), keep = P.filter(r => !(r.kind === op.kind && r.name === op.name));
              if (keep.length !== P.length){ const n = Math.max(0, ...P.map(r => r.row - C.repH - 1));
                await writeCells(op.fileId, [{range: `${qs(title)}!${colL(C.rep)}${C.repH + 2}:${colL(C.rep + REP_COLS - 1)}${C.repH + 1 + n}`, values: Array.from({length: n}, (_, i) => keep[i] ? repRow(keep[i]) : Array(REP_COLS).fill(''))}], tok); } }
            const sid = await sheetIdOf(op.fileId, title, tok);   // 왼쪽 표(A~F)만 한 칸 위로 (오른쪽 거래 내역은 그대로)
            await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${op.fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({requests: [{deleteRange: {range: {sheetId: sid, startRowIndex: hit.row - 1, endRowIndex: hit.row, startColumnIndex: 0, endColumnIndex: C.tx >= 0 ? leftW(C) : 6}, shiftDimension: 'ROWS'}}]})}, tok);
          }
        }
      } else if (op.t === 'addB'){
        // 12/3 QA: 달마다 읽기·칸 넣기·쓰기를 따로 해서(12달 × 4~5번) 새 항목 저장이 1분 넘게 걸렸어요 → 새 양식은 한 번에 읽고, 칸 넣기·쓰기를 묶어요
        const Vs = await readRanges(op.fileId, op.months.map(m => `${qs(m + '월')}!A1:X400`), tok), reqs = [], raw = [], fx = [], rest = [];
        for (let i = 0; i < op.months.length; i++){
          const m = op.months[i], title = m + '월', V = Vs[i] || [], L = locateBudget(V);
          if (!L) throw new Error(`${title} 시트에서 '구분' 머리글을 찾지 못했어요`);
          if (L.rows.some(r => r.kind === op.kind && r.name === op.name)) continue;
          const h = V.findIndex(r => str((r || [])[0]).startsWith('구분')), C = ledgerCols(V, h);
          if (C.tx < 0){ rest.push(m); continue; }
          const sid = await sheetIdOf(op.fileId, title, tok); if (sid == null) throw new Error(`'${title}' 시트를 찾지 못했어요`);
          const g = (r0, r1) => ({sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: 0, endColumnIndex: leftW(C)}), r = L.ins;
          reqs.push({insertRange: {range: g(r - 1, r), shiftDimension: 'ROWS'}});
          if (r - 1 >= 1) for (const pasteType of ['PASTE_FORMAT', 'PASTE_DATA_VALIDATION']) reqs.push({copyPaste: {source: g(r - 2, r - 1), destination: g(r - 1, r), pasteType}});
          raw.push({range: `${qs(title)}!A${r}:B${r}`, values: [[op.kind, op.name]]});
          const c = k => colL(C.tx + k), r0 = C.txH + 2, r1 = C.txEnd != null ? C.txEnd + 1 : 2100;   // 거래 합계 수식 (거래 내역 끝 '▲' 행까지)
          fx.push({range: `${qs(title)}!C${r}`, values: [[`=SUMIFS($${c(4)}$${r0}:$${c(4)}$${r1},$${c(1)}$${r0}:$${c(1)}$${r1},A${r},$${c(2)}$${r0}:$${c(2)}$${r1},B${r})`]]});
        }
        if (reqs.length) await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${op.fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests: reqs})}, tok);
        if (raw.length) await writeCells(op.fileId, raw, tok);   // 이름은 글자 그대로(RAW)
        if (fx.length) await writeCells(op.fileId, fx, tok, 'USER_ENTERED');
        for (const m of rest){   // 이전 양식(거래 내역 칸 없음): 예전처럼 한 달씩
          const title = m + '월', [V] = await readRanges(op.fileId, [`${qs(title)}!A1:X400`], tok), L = locateBudget(V);
          if (!L) throw new Error(`${title} 시트에서 '구분' 머리글을 찾지 못했어요`);
          if (L.rows.some(r => r.kind === op.kind && r.name === op.name)) continue;
          const h = V.findIndex(r => str((r || [])[0]).startsWith('구분')), C = ledgerCols(V, h);
          if (C.tx >= 0) await insertCells(op.fileId, title, L.ins, 0, leftW(C), 1, tok);   // 새 양식: 왼쪽 표에만 칸 넣기
          else await insertRow(op.fileId, title, L.ins, tok);
          await writeCells(op.fileId, [{range: `${qs(title)}!A${L.ins}:B${L.ins}`, values: [[op.kind, op.name]]}], tok);
          if (C.tx >= 0){ const c = k => colL(C.tx + k), r0 = C.txH + 2, r1 = C.txEnd != null ? C.txEnd + 1 : 2100, r = L.ins;   // 거래 합계 수식 (거래 내역 끝 '▲' 행까지)
            await writeCells(op.fileId, [{range: `${qs(title)}!C${r}`, values: [[`=SUMIFS($${c(4)}$${r0}:$${c(4)}$${r1},$${c(1)}$${r0}:$${c(1)}$${r1},A${r},$${c(2)}$${r0}:$${c(2)}$${r1},B${r})`]]}], tok, 'USER_ENTERED'); }
        }
      } else if (op.t === 'homeA'){   // 중분류의 홈 분류(양식 3 '홈 분류' 칸): 그 중분류 줄을 모두 고쳐요
        const [V] = await readRanges(op.fileId, [`'자산관리'!A1:Z600`], tok), L = locateAsset(V);
        if (L && L.home >= 0){ const lab = HOME_LAB[op.g] || '', data = L.rows.filter(r => r.big === op.big && r.mid === op.mid && str(r.r[L.home]) !== lab).map(r => ({range: `'자산관리'!${colL(L.home)}${r.row}`, values: [[lab]]}));
          if (data.length) await writeCells(op.fileId, data, tok); }
      } else if (op.t === 'renA' || op.t === 'delA'){   // 자산 항목 고치기·삭제
        const [V] = await readRanges(op.fileId, [`'자산관리'!A1:Z600`], tok), L = locateAsset(V);
        const hit = L && L.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small)[op.idx || 0];
        if (hit && op.t === 'renA') await writeCells(op.fileId, [{range: `'자산관리'!B${hit.row}:C${hit.row}`, values: [[op.to.mid, op.to.small]]},
          ...(L.home >= 0 && op.to.mid !== op.mid ? [{range: `'자산관리'!${colL(L.home)}${hit.row}`, values: [[homeLabOf(op, op.to.mid, op.to.small)]]}] : [])], tok);
        // 지울 줄에 다른 기기가 넣은 잔액이 있으면 줄을 지우지 않고 목록에서만 빼요(지난 잔액 보호)
        const zero = x => x == null || x === '' || !+String(x).replace(/[,\s원]/g, '');
        const P = op.t === 'delA' ? locatePrin(V) : null, ph = P && P.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small)[op.idx || 0];
        const blank = hit && Object.values(L.col).every(i => zero(hit.r[i])) && (!ph || Object.values(P.col).every(i => zero(ph.r[i])));
        if (hit && op.t === 'delA' && !blank && typeof hideA === 'function') hideA(op.y, {big: op.big, mid: op.mid, small: op.small}, true);
        if (hit && op.t === 'delA' && blank){
          const sid = await sheetIdOf(op.fileId, '자산관리', tok), del = r => ({deleteDimension: {range: {sheetId: sid, dimension: 'ROWS', startIndex: r - 1, endIndex: r}}});
          // 원금 줄(아래쪽)을 먼저 지워야 위 표 행 번호가 그대로예요
          await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${op.fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({requests: [...(ph && ph.row > hit.row ? [del(ph.row)] : []), del(hit.row)]})}, tok);
        }
      } else {
        const [V] = await readRanges(op.fileId, [`'자산관리'!A1:Z600`], tok), L = locateAsset(V);
        if (!L) throw new Error("'자산관리' 시트에서 '대분류' 머리글을 찾지 못했어요");
        if (!L.rows.some(r => r.big === op.big && r.mid === op.mid && r.small === op.small)){
          await insertRow(op.fileId, '자산관리', L.ins, tok, L.rows.length ? L.rows[0].row : 0);   // 첫 자산 줄 서식으로(위 줄이 다른 서식이어도 맞춰요)
          await writeCells(op.fileId, [{range: `'자산관리'!A${L.ins}:C${L.ins}`, values: [[op.big, op.mid, op.small]]},
            ...(L.home >= 0 ? [{range: `'자산관리'!${colL(L.home)}${L.ins}`, values: [[homeLabOf(op, op.mid, op.small)]]}] : [])], tok);
        }
      }
      } catch(e){   // 이 입력만 실패로 표시하고 다음 입력은 계속 (연결·권한·로그인 문제는 아래에서 한꺼번에) (12/2)
        if (e instanceof TypeError || e.auth || e.status === 403 || e.status === 404) throw e;
        op.err = uerr(e); if (e.busy){ clearTimeout(flushRetryT); flushRetryT = setTimeout(() => flushQueue(false), 60000); } continue;
      }
      S.queue = S.queue.filter(o => o !== op); saveQueue(); saved++;
    }
    // 2) 거래 내역·반복 거래·세부분류: 그 달 시트를 읽어 ID로 합친 뒤 블록을 통째로 다시 써요
    const LT = ['tx', 'reps', 'cat'], byMon = {};
    for (const op of S.queue.filter(o => !o.err && LT.includes(o.t))) (byMon[op.fileId + '|' + op.m] = byMon[op.fileId + '|' + op.m] || []).push(op);
    // 거래 옮기기(personal.js mvPair): 들어갈 시트 쪽(mv)을 먼저 쓰고, 원래 시트에서 지우기(after)는 그게 저장된 뒤에만 해요
    const groups = Object.values(byMon).sort((a, z) => z.some(o => o.mv) - a.some(o => o.mv));
    for (const all of groups){
      const ops = all.filter(o => !held(o)); if (!ops.length) continue;
      const fileId = ops[0].fileId, title = ops[0].m + '월'; curFile = fileId; curOps = ops;
      // 그 달 시트를 읽지 못하면(탭이 없음 등) 그 달 입력만 '저장 안 됨'으로 표시하고 다음 달은 계속해요.
      // 예전에는 여기서 멈춰서 '저장 대기'가 이유 없이 계속 남았어요(1.0.57 점검: 세부분류 추가·삭제 뒤 12건)
      let V; try { [V] = await readRanges(fileId, [`${qs(title)}!A1:Z2200`], tok); }
      catch (e){ if (e instanceof TypeError || e.status === 403 || e.status === 404) throw e; ops.forEach(o => o.err = `${title} 시트를 읽지 못했어요`); continue; }
      const h = V.findIndex(r => str((r || [])[0]).startsWith('구분')), C = h >= 0 ? ledgerCols(V, h) : null;
      if (!C || C.tx < 0 || C.rep < 0 || C.sub < 0){ ops.forEach(o => o.err = `${title} 시트에 거래 내역 칸이 없어요 (새 양식 시트가 필요해요)`); continue; }
      const curTx = readTx(V, C.txH, C.tx, ops[0].m), curRep = readReps(V, C.repH, C.rep, C.repEnd), L = locateBudget(V);
      let tx = curTx.map(({row, ...t}) => t), reps = null; const data = [];
      for (const op of ops){
        if (op.t === 'tx'){ const i = tx.findIndex(t => t.id === op.tx.id);
          if (op.act === 'del'){ if (i >= 0) tx.splice(i, 1); } else if (i >= 0) tx[i] = {...op.tx}; else tx.push({...op.tx}); }
        else if (op.t === 'reps') reps = op.reps;
        else { let hit = L.rows.filter(r => r.kind === op.kind && r.name === op.name)[0];
          if (!hit){   // 그 뒤에 이름을 바꿨으면 새 이름 줄에, 항목을 지웠으면 이 입력은 필요 없어서 조용히 빼요 (12/3 QA: 영원히 실패하던 문제)
            const cur = S.yAll?.[op.y]?.budget?.[op.m] || [];
            const to = cur.some(i => i.kind === op.kind && i.name === op.name) ? null : [...S.queue].reverse().find(o => o.t === 'renB' && o.y === op.y && o.kind === op.kind && o.name === op.name)?.to;
            if (to) hit = L.rows.filter(r => r.kind === op.kind && r.name === to)[0];
            if (!hit && !cur.some(i => i.kind === op.kind && i.name === (to || op.name))) continue;
            if (!hit){ op.err = '시트에서 항목을 찾지 못했어요'; continue; } }
          data.push({range: `${qs(title)}!${colL(C.sub)}${hit.row}`, values: [[op.subs.join(', ')]]});
          if (C.bud >= 0) data.push({range: `${qs(title)}!${colL(C.bud)}${hit.row}`, values: [[op.bud ?? '']]}); }
      }
      const block = (c, hh, w, rows, used) => { const n = Math.max(rows.length, used); if (!n) return null;
        return {range: `${qs(title)}!${colL(c)}${hh + 2}:${colL(c + w - 1)}${hh + 1 + n}`, values: Array.from({length: n}, (_, i) => rows[i] || Array(w).fill(''))}; };
      const usedTx = Math.max(0, ...curTx.map(t => t.row - C.txH - 1)), usedRep = Math.max(0, ...curRep.map(r => r.row - C.repH - 1));
      if (reps && reps.length > repCap(C)){   // 반복 거래 칸이 모자라면 오른쪽 블록에만 줄을 넣어 거래 내역을 아래로 밀어요
        const k = reps.length - repCap(C);
        await insertCells(fileId, title, C.repH + 2 + repCap(C), C.rep, C.rep + TX_COLS, k, tok, C.repH + 2);
        C.txH += k; C.repEnd += k; if (C.txEnd != null) C.txEnd += k;
      }
      tx.sort((a, z) => a.d - z.d);
      if (ops.some(o => o.t === 'tx') && tx.length > txCap(C)){   // 거래 내역 칸이 모자라면 '▲' 행 위에 줄을 넣어요 (시트 수식 범위도 같이 늘어나요)
        const k = tx.length - txCap(C) + 20;
        await insertCells(fileId, title, C.txEnd + 1, C.tx, C.tx + TX_COLS, k, tok, C.txEnd);
        C.txEnd += k;
      }
      const fmt = [];   // 금액 칸 쉼표 서식(12/1): 블록을 다시 쓰면 줄이 밀려 서식 없는 칸에 금액이 들어가는 일이 있어요
      if (ops.some(o => o.t === 'tx')){ const b = block(C.tx, C.txH, TX_COLS, tx.map(txRow), Math.min(usedTx, txCap(C))); if (b){ data.push(b); fmt.push([C.txH + 1, C.txH + 1 + b.values.length, C.tx + 4]); } }
      if (reps){ const b = block(C.rep, C.repH, REP_COLS, reps.map(repRow), Math.min(usedRep, repCap(C))); if (b){ data.push(b); fmt.push([C.repH + 1, C.repH + 1 + b.values.length, C.rep + 4]); } }
      if (C.bud >= 0) for (const op of ops) if (op.t === 'cat'){ const hit = L.rows.filter(r => r.kind === op.kind && r.name === op.name)[0]; if (hit) fmt.push([hit.row - 1, hit.row, C.bud]); }
      await writeCells(fileId, data, tok);
      if (fmt.length) await amtFormat(fileId, title, fmt, tok);
      const Yl = S.yAll?.[ops[0].y], mk = ops[0].src === 'p';   // 다른 기기·시트에서 넣은 거래도 화면에 바로 반영 (개인 시트면 그쪽만 바꿔요)
      if (Yl?.txMode && ops.some(o => o.t === 'tx')){ const mm = ops[0].m, side = t => isP(t.name) === mk, mark = x => ({...x, name: mk ? pOn(x.name) : x.name});
        Yl.tx[mm] = [...(Yl.tx[mm] || []).filter(t => !side(t)), ...tx.map(mark)]; if (reps) Yl.reps[mm] = [...(Yl.reps[mm] || []).filter(r => !side(r)), ...reps.map(mark)];
        for (const q of S.queue) if (q.fileId === fileId && q.m === mm && (q.t === 'tx' || q.t === 'reps') && !ops.includes(q)) applyOp(S.yAll, markOp(q));   // 아직 기다리는 작업(옮긴 거래 지우기 등)은 화면에 그대로
        recalcMonth(Yl, mm); saveYears(); scopeRefresh(); }
      const done = ops.filter(o => !o.err);
      S.queue = S.queue.filter(o => !done.includes(o)); saveQueue(); saved += done.length;
    }
    // 3) 값 쓰기: 파일·시트별로 한 번 읽고, 이름으로 칸을 찾아 비교 후 쓰기
    const byFile = {}; for (const op of S.queue.filter(o => !o.err && (o.t === 'b' || o.t === 'a' || o.t === 'p'))) (byFile[op.fileId] = byFile[op.fileId] || []).push(op);
    for (const [fileId, all] of Object.entries(byFile).sort((a, z) => z[1].some(o => o.mv) - a[1].some(o => o.mv))){
      const ops = all.filter(o => !held(o)); if (!ops.length) continue; curFile = fileId; curOps = ops;
      const titles = [...new Set(ops.map(o => o.t === 'b' ? o.m + '월' : '자산관리'))];
      let Vs = await readRanges(fileId, titles.map(t => t === '자산관리' ? `'자산관리'!A1:AZ600` : `${qs(t)}!A1:D400`), tok);
      // 원금: 원금 표에 그 항목 줄이 없으면(앱이나 시트에서 새로 만든 항목) 표 끝(▲) 위에 줄을 넣고 다시 읽어요
      const ai = titles.indexOf('자산관리');
      if (ai >= 0 && ops.some(o => o.t === 'p')){
        const A0 = locateAsset(Vs[ai]), P0 = locatePrin(Vs[ai]), added = new Set();
        if (P0 && A0) for (const op of ops.filter(o => o.t === 'p')){
          const top = A0.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small)[op.idx || 0];
          const have = P0.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small).length > (op.idx || 0);
          if (!top || have || added.has(top.row)) continue;
          const P = added.size ? locatePrin((await readRanges(fileId, [`'자산관리'!A1:AZ600`], tok))[0]) : P0, hm = P.home === 3;
          await insertRow(fileId, '자산관리', P.end, tok, P.rows.length ? P.rows[0].row : top.row);   // 첫 원금 줄 서식으로. 원금 줄이 없으면(위 줄 = 머리글) 자산 줄 서식 + 조건부 서식이 원금 표 색으로
          await writeCells(fileId, [{range: `'자산관리'!A${P.end}:${hm ? 'D' : 'C'}${P.end}`, values: [prinRefs(top.row, hm)]},
            ...(P.help ? [{range: `'자산관리'!AA${P.end}:AZ${P.end}`, values: [prinHelp(P.end, P.col[1])]}] : [])], tok, 'USER_ENTERED');   // 양식 3: 저축 계산 칸도
          added.add(top.row);
        }
        if (added.size) Vs = await readRanges(fileId, titles.map(t => t === '자산관리' ? `'자산관리'!A1:AZ600` : `${qs(t)}!A1:D400`), tok);
      }
      const loc = Object.fromEntries(titles.map((t, i) => [t, t === '자산관리' ? locateAsset(Vs[i]) : locateBudget(Vs[i])]));
      const prin = ai >= 0 ? locatePrin(Vs[ai]) : null;
      const data = [], done = [], conflicts = [];
      for (const op of ops){
        let range, cur;
        if (op.t === 'b'){
          const L = loc[op.m + '월'], hit = L && L.rows.filter(r => r.kind === op.kind && r.name === op.name)[op.idx || 0];
          if (!hit){ op.err = '시트에서 항목을 찾지 못했어요'; continue; }
          range = `${qs(op.m + '월')}!${op.f === 'memo' ? 'D' : 'C'}${hit.row}`; cur = op.f === 'memo' ? hit.memo : hit.amt;
        } else {
          const L = op.t === 'p' ? prin : loc['자산관리'];
          if (op.t === 'p' && !L){ op.err = '이전 양식 시트라 원금을 저장할 수 없어요'; continue; }
          const hit = L && L.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small)[op.idx || 0];
          if (!hit || L.col[op.m] == null){ op.err = '시트에서 항목이나 월 열을 찾지 못했어요'; continue; }
          range = `'자산관리'!${colL(L.col[op.m])}${hit.row}`; cur = hit.r[L.col[op.m]];
        }
        if (!op.force && !sameVal(cur, op.o, op.f === 'memo') && !sameVal(cur, op.v, op.f === 'memo')){ conflicts.push({op, cur}); continue; }
        data.push({range, values: [[op.v == null ? '' : op.v]]}); done.push(op);
      }
      await writeCells(fileId, data, tok);
      S.queue = S.queue.filter(o => !done.includes(o)); saveQueue(); saved += done.length;
      if (conflicts.length && interactive) await resolveConflicts(conflicts);
      else for (const c of conflicts) c.op.conflict = true;
    }
    if (S.queue.some(o => o.after && !o.err && !held(o))) again = true;   // 옮기기: 이번에 들어갈 쪽이 저장됐으면 원래 쪽 지우기를 이어서 해요
    const stuck = S.queue.filter(o => o.err);
    if (stuck.length) toast(`${stuck.length}건을 저장하지 못했어요: ${stuck[0].err}`);
    else if (saved && interactive) toast(withNote(`구글 시트에 저장했어요${saved > 1 ? ` (${saved}건)` : ''}`));
    S.meta.savedAt = Date.now(); LS.set('meta', S.meta);
  } catch(e){
    const f = curFile && S.gfiles.find(g => g.id === curFile);
    if (f && (e.status === 403 || e.status === 404)){   // 보기 전용·삭제된 시트: 그 시트 입력만 멈추고 나머지는 계속
      if (e.status === 404) f.gone = true; else f.ro = true; gSave();
      for (const o of S.queue) if (o.fileId === curFile) o.err = e.status === 404 ? '시트를 찾을 수 없어요' : '보기 전용 시트라 저장할 수 없어요';
      toast(e.status === 404 ? '시트를 찾을 수 없어 그 시트의 입력은 저장하지 못했어요' : '보기 전용 시트라 그 시트의 입력은 저장하지 못했어요');
      again = S.queue.some(o => o.fileId !== curFile);
    } else {
      // 연결 문제가 아니면 그 입력에 이유를 남겨요(저장 대기 목록에 빨간 글씨). 예전에는 이유 없이 '저장 대기 중'으로만 남았어요 (12/2)
      // 구글 요청 한도·서버 문제(busy)는 잠시 뒤 저절로 다시 저장해요(1분 뒤). 저장 대기 목록엔 이유만 보여 줘요
      if (!(e instanceof TypeError) && !e.auth) for (const o of curOps) if (S.queue.includes(o)) o.err = uerr(e);
      if (e.busy){ clearTimeout(flushRetryT); flushRetryT = setTimeout(() => flushQueue(false), 60000); }
      if (interactive) toast(e instanceof TypeError ? '연결이 불안정해 저장을 미뤘어요. 연결되면 다시 저장할게요' : e.busy ? e.message : '저장하지 못했어요: ' + uerr(e));
    }
  } finally { flushing = false; saveQueue(); render(); if (again) setTimeout(() => flushQueue(false), 0); }
}
window.addEventListener('online', () => flushQueue(false));

// 다른 곳에서 먼저 고친 칸: 하나씩 물어보기
function resolveConflicts(list){
  return new Promise(done => {
    const next = () => {
      const c = list.shift(); if (!c){ closeEd(); return done(); }
      const op = c.op, label = op.t === 'b' ? `${op.m}월 ${op.name}${op.f === 'memo' ? ' 메모' : ''}` : `${op.m}월 ${op.small}`;
      const show = v => op.f === 'memo' ? esc(str(v) || '(비어 있음)') : (toNum(v) == null ? '비어 있음' : fmtWon(toNum(v)) + '원');
      openEd(`<h4>시트 값이 바뀌었어요</h4><div class="esub">앱을 연 뒤 다른 곳에서 '${esc(label)}'이(가) 고쳐졌어요.</div>
        <div class="ecard"><div class="kv"><span>시트의 현재 값</span><b class="num">${show(c.cur)}</b></div><div class="kv"><span>지금 입력한 값</span><b class="num">${show(op.v)}</b></div></div>
        <button class="btn" id="cfMine">내 값으로 저장</button><button class="btn ghost" id="cfTheirs">시트 값 유지</button>`, {noClose: true});
      $('#cfMine').onclick = () => { op.force = true; delete op.conflict; saveQueue(); next(); setTimeout(() => flushQueue(true), 0); };
      $('#cfTheirs').onclick = () => { S.queue = S.queue.filter(o => o !== op); saveQueue();
        applyOp(S.yAll, markOp({...op, v: op.f === 'memo' ? str(c.cur) : toNum(c.cur)})); saveYears(); scopeRefresh(); next(); };
    };
    next();
  });
}

// 저장 대기 목록: 상단 '저장 대기 N건'을 누르면 열려요. 저장할 수 없는 입력은 버릴 수 있어요 (버리면 시트에서 다시 불러와요)
function opLabel(o){
  const m = o.m ? `${o.m}월 ` : '', t = o.tx || {};
  switch (o.t){
    case 'tx': return o.act === 'del' ? `${m}거래 삭제` : `${m}${t.d}일 ${t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name)} ${fmtWon(t.amt)}원`;
    case 'reps': return `${m}반복 거래 변경`;
    case 'cat': return `${m}${o.name} 세부분류·예산`;
    case 'b': return `${m}${o.name}${o.f === 'memo' ? ' 메모' : ''}`;
    case 'a': return `${m}${o.small} 잔액`;
    case 'p': return `${m}${o.small} 원금`;
    case 'addB': return `항목 추가 · ${o.name}`;
    case 'addA': return `자산 항목 추가 · ${o.small}`;
    case 'renA': return `자산 항목 고치기 · ${o.small} → ${o.to.small}`;
    case 'delA': return `자산 항목 삭제 · ${o.small}`;
    case 'homeA': return `홈 분류 · ${o.mid}`;
    case 'renB': return `이름 바꾸기 · ${o.name} → ${o.to}`;
    case 'delB': return `항목 삭제 · ${o.name}`;
  }
  return '입력';
}
function openPending(){
  const draw = () => {
    if (!S.queue.length){ closeEd(); if (S.dropped){ S.dropped = false; syncGoogle(true); } else toast('저장 대기 중인 입력이 없어요'); return; }
    openEd(`<h4>저장 대기 <button class="ex" id="edX">닫기</button></h4>
      <div class="esub">아직 구글 시트에 저장되지 않은 입력이에요. 저장할 수 없는 입력은 삭제하면 시트 내용으로 다시 맞춰요.</div>
      <div class="ecard">${S.queue.map((o, i) => `<div class="row"><div class="n">${esc(opLabel(o))}<small>${o.y ? o.y + '년 · ' : ''}${o.err ? `<b class="up">${esc(o.err)}</b>` : o.conflict ? '시트 값과 달라 확인이 필요해요' : '저장 대기 중'}</small></div><button class="pq-drop" data-i="${i}">삭제</button></div>`).join('')}</div>
      <button class="btn" id="pqRetry">다시 저장하기</button>`);
    $('#edX').onclick = () => { closeEd(); if (S.dropped){ S.dropped = false; syncGoogle(true); } };
    $('#pqRetry').onclick = () => { closeEd(); flushQueue(true); };
    $('#ed').querySelectorAll('.pq-drop').forEach(b => b.onclick = async () => {
      const i = +b.dataset.i, o = S.queue[i]; if (!o || !(await ask('앱 화면은 시트 내용으로 다시 맞춰요.', {title: `'${opLabel(o)}' 입력을 삭제할까요?`, ok: '삭제'})) || S.queue[i] !== o) return;
      S.queue.splice(i, 1); saveQueue(); S.dropped = true; updateStatus(); draw();
    });
  };
  draw();
}
