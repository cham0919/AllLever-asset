// 시트 쓰기 — 시트 양식(칸 위치·수식)을 아는 곳 ②
// 앱의 저장 작업(op)을 구글 시트 칸 쓰기로 바꾸는 일은 이 파일만 해요. sync.js(flushQueue)는 순서·대기열·오류만 맡고 칸 위치는 몰라요.
//   readRanges · writeCells · insertRow · insertCells · amtFormat · sheetsBatch  ← Sheets API 기본 동작
//   sheetWriteRow(op, tok, ctx) · sheetWriteMonth(fileId, m, ops, tok, ctx) · sheetWriteMonths(fileId, [{m, ops}], tok, ctx) · sheetWriteValues(fileId, ops, tok)  ← 단계별 쓰기
'use strict';
const colL = i => { let s = ''; i++; while (i){ const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const qs = s => `'${String(s).replace(/'/g, "''")}'`;   // 시트 이름 따옴표
// 시트 읽기 (계산되지 않은 원래 값)
async function readRanges(fileId, ranges, tok){
  const q = new URLSearchParams({valueRenderOption: 'UNFORMATTED_VALUE'}); ranges.forEach(r => q.append('ranges', r));
  const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values:batchGet?${q}`, {cache: 'no-store'}, tok)).json();
  return (j.valueRanges || []).map(v => v.values || []);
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
  await sheetsBatch(fileId, requests, tok);
}
// rowNum(1부터) 위치의 c0~c1 열(0부터, c1 미포함)에만 n칸을 넣고 아래를 밀어요. fmtRow(1부터) 행의 서식·드롭다운을 새 칸에 복사.
async function insertCells(fileId, title, rowNum, c0, c1, n, tok, fmtRow = rowNum - 1){
  const sid = await sheetIdOf(fileId, title, tok); if (sid == null) throw new Error(`'${title}' 시트를 찾지 못했어요`);
  const g = (r0, r1) => ({sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1});
  const dst = g(rowNum - 1, rowNum - 1 + n), src = g(fmtRow - 1, fmtRow), requests = [{insertRange: {range: dst, shiftDimension: 'ROWS'}}];
  if (fmtRow >= 1 && fmtRow < rowNum) for (const pasteType of ['PASTE_FORMAT', 'PASTE_DATA_VALIDATION']) requests.push({copyPaste: {source: src, destination: dst, pasteType}});
  await sheetsBatch(fileId, requests, tok);
}
// 금액 칸에 시트와 같은 쉼표 서식(#,##0, 0은 '-')을 넣어요. 실패해도 저장은 그대로 (서식만이라)
const AMT_FMT = '#,##0;-#,##0;"-"';
// 여러 시트(달)의 금액 서식을 한 번에: [[title, spans], ...]
async function amtFormatMany(fileId, list, tok){
  try {
    const requests = [];
    for (const [title, spans] of list){ const sid = await sheetIdOf(fileId, title, tok); if (sid == null) continue;
      for (const [r0, r1, c] of spans) requests.push({repeatCell: {range: {sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c, endColumnIndex: c + 1},
        cell: {userEnteredFormat: {numberFormat: {type: 'NUMBER', pattern: AMT_FMT}}}, fields: 'userEnteredFormat.numberFormat'}}); }
    if (requests.length) await sheetsBatch(fileId, requests, tok);
  } catch(e){ console.warn('amount format', e?.message); }
}
async function amtFormat(fileId, title, spans, tok){
  try {
    const sid = await sheetIdOf(fileId, title, tok); if (sid == null) return;
    const requests = spans.map(([r0, r1, c]) => ({repeatCell: {range: {sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c, endColumnIndex: c + 1},
      cell: {userEnteredFormat: {numberFormat: {type: 'NUMBER', pattern: AMT_FMT}}}, fields: 'userEnteredFormat.numberFormat'}}));
    await sheetsBatch(fileId, requests, tok);
  } catch(e){ console.warn('amount format', e?.message); }
}
// 지금 시트의 양식 버전 (쓰기 직전에 다시 확인 · sheet-read.js sheetFmt)
async function sheetFmtOf(fileId, tok){ const V = await readRanges(fileId, [`'설정'!A1:H20`, `'자산관리'!A1:A400`], tok); return sheetFmt(V[0], V[1]); }
// 새 시트(템플릿)의 기준 연도 칸
async function sheetSetYear(fileId, y, tok){
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values/${encodeURIComponent('설정!B4')}?valueInputOption=USER_ENTERED`,
    {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({values: [[y]]})}, tok);
}
// 여러 시트 구조 바꾸기(칸 넣기·지우기·서식)를 한 번에
async function sheetsBatch(fileId, requests, tok){
  if (!requests.length) return;
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests})}, tok);
}
async function writeCells(fileId, data, tok, input = 'RAW'){
  if (!data.length) return;
  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({valueInputOption: input, data})}, tok);
}

/* ───────── '보유 종목' 탭 쓰기 (12/18, 칸 설명은 sheet-read.js HOLD_HEAD) ─────────
   종목 코드는 칸 참조($D)로만 수식에 들어가요 — 사용자가 적은 글이 수식 글자로 섞이지 않게(수식 주입 방지). 값 칸(A~F)은 RAW로 써요 */
const holdF = r => [
  `=IF($D${r}="","",IF(OR($D${r}="${HOLD_CASH}",$D${r}="${HOLD_MAN}"),1,IFERROR(GOOGLEFINANCE($D${r}),"")))`,
  `=IF($D${r}="","",IF(OR($D${r}="${HOLD_CASH}",$D${r}="${HOLD_MAN}"),"KRW",IF(LEFT($D${r},9)="CURRENCY:",RIGHT($D${r},3),IFERROR(GOOGLEFINANCE($D${r},"currency"),""))))`,   // 12/21 코인(CURRENCY:BTCKRW)은 통화 값이 안 나와 코드 끝 세 글자
  `=IF(H${r}="","",IF(H${r}="KRW",1,IFERROR(GOOGLEFINANCE("CURRENCY:"&H${r}&"KRW"),"")))`,
  `=IF(OR(F${r}="",G${r}="",I${r}=""),"",F${r}*G${r}*I${r})`,
  `=IF($D${r}="","",IF(OR($D${r}="${HOLD_CASH}",$D${r}="${HOLD_MAN}"),1,IF(LEFT($D${r},9)="CURRENCY:","",IFERROR(GOOGLEFINANCE($D${r},"closeyest"),""))))`];   // 코인은 전일 종가가 없어요
const HOLD_MAX = 300;
// 탭의 sheetId (없으면 make일 때 만들어요). 다른 기기가 만든 탭도 찾게 기억해 둔 목록을 한 번 새로 받아요
async function holdTab(fileId, tok, make){
  let sid = await sheetIdOf(fileId, HOLD_TAB, tok);
  if (sid == null){ delete sheetIds[fileId]; sid = await sheetIdOf(fileId, HOLD_TAB, tok); }
  if (sid != null || !make) return sid ?? null;
  const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({requests: [{addSheet: {properties: {title: HOLD_TAB, gridProperties: {rowCount: HOLD_MAX + 2, columnCount: 17, frozenRowCount: 1}}}}]})}, tok)).json();
  sid = j.replies?.[0]?.addSheet?.properties?.sheetId; delete sheetIds[fileId];
  await writeCells(fileId, [{range: `${qs(HOLD_TAB)}!A1:K1`, values: [HOLD_HEAD]}], tok);
  try { await sheetsBatch(fileId, [
    {repeatCell: {range: {sheetId: sid, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 11}, cell: {userEnteredFormat: {textFormat: {bold: true}}}, fields: 'userEnteredFormat.textFormat.bold'}},
    {repeatCell: {range: {sheetId: sid, startRowIndex: 1, endRowIndex: HOLD_MAX + 2, startColumnIndex: 9, endColumnIndex: 10}, cell: {userEnteredFormat: {numberFormat: {type: 'NUMBER', pattern: AMT_FMT}}}, fields: 'userEnteredFormat.numberFormat'}},
    {updateDimensionProperties: {range: {sheetId: sid, dimension: 'COLUMNS', startIndex: 13, endIndex: 17}, properties: {hiddenByUser: true}, fields: 'hiddenByUser'}}], tok); } catch(e){ console.warn('hold format', e?.message); }
  return sid;
}
// 읽기 (현재가는 시트가 계산한 값). 탭이 없으면 null
async function holdRead(fileId, tok){
  if (await holdTab(fileId, tok, false) == null) return null;
  const [V] = await readRanges(fileId, [`${qs(HOLD_TAB)}!A2:K${HOLD_MAX + 1}`], tok);
  return holdRows(V);
}
// 항목별 보유 종목 바꾸기: list = [{big, mid, small, hold: {rows: [{code, name, qty}], cash} | null}] (표시 뗀 이름). 그 항목 줄만 바꾸고 나머지 항목 줄은 그대로
async function holdWrite(fileId, list, tok){
  if (await holdTab(fileId, tok, list.some(o => o.hold)) == null) return;
  const [V] = await readRanges(fileId, [`${qs(HOLD_TAB)}!A2:F${HOLD_MAX + 1}`], tok);
  const old = (V || []).filter(r => (r || []).some(c => c !== '' && c != null));
  let rows = old.map(r => [0, 1, 2, 3, 4, 5].map(i => r[i] ?? ''));
  for (const o of list){
    const same = r => str(r[0]) === o.big && str(r[1]) === o.mid && str(r[2]) === o.small, at = rows.findIndex(same);
    rows = rows.filter(r => !same(r));
    if (o.hold){ const add = [...o.hold.rows.map(x => [o.big, o.mid, o.small, x.code, x.name || '', x.code === HOLD_MAN ? x.amt ?? 0 : x.qty ?? 0]), [o.big, o.mid, o.small, HOLD_CASH, '', o.hold.cash ?? 0]];
      rows.splice(at >= 0 ? Math.min(at, rows.length) : rows.length, 0, ...add); }
  }
  if (rows.length > HOLD_MAX) throw new Error('보유 종목이 너무 많아요');
  const n = Math.max(rows.length, (V || []).length, 1), blank = () => ['', '', '', '', '', ''];
  await writeCells(fileId, [{range: `${qs(HOLD_TAB)}!A2:F${n + 1}`, values: [...rows, ...Array.from({length: n - rows.length}, blank)]}], tok, 'RAW');
  await writeCells(fileId, [{range: `${qs(HOLD_TAB)}!G2:K${n + 1}`, values: Array.from({length: n}, (_, i) => i < rows.length ? holdF(i + 2) : ['', '', '', '', ''])}], tok, 'USER_ENTERED');
}
// 자산 항목 이름이 바뀌거나 지워졌을 때 그 항목 줄 따라가기 (to: {mid, small} 또는 null = 지우기). 탭이 없으면 할 일 없음
async function holdRekey(fileId, from, to, tok){
  if (await holdTab(fileId, tok, false) == null) return;
  const [V] = await readRanges(fileId, [`${qs(HOLD_TAB)}!A2:C${HOLD_MAX + 1}`], tok);
  const hit = (V || []).map((r, i) => [r, i]).filter(([r]) => str(r?.[0]) === from.big && str(r?.[1]) === from.mid && str(r?.[2]) === from.small);
  if (!hit.length) return;
  if (!to) return holdWrite(fileId, [{...from, hold: null}], tok);
  await writeCells(fileId, hit.map(([, i]) => ({range: `${qs(HOLD_TAB)}!B${i + 2}:C${i + 2}`, values: [[to.mid, to.small]]})), tok, 'RAW');
}
// 종목 찾기: 코드들 → [{code, name, p, cur} | null]. 숨긴 O~Q 칸에 수식을 잠깐 적고, 쓰는 요청의 응답으로 계산값을 바로 받아요(12/18: 5초 → 1초 안팎)
// 아직 계산 중이면 짧게 몇 번 더 읽고, 지우기는 기다리지 않아요(다음 찾기 전에만 끝났는지 봐요)
// 코드는 앱이 형식을 검사한 글(영문 대문자·숫자·점·콜론·빼기)만 받아 수식 글자로 넣어요 — 따옴표 등 다른 글자는 여기서 한 번 더 막아요
const HOLD_CODE_OK = /^[A-Z0-9.:\-]{1,24}$/;
let holdClearP = null;
async function holdProbe(fileId, codes, tok){
  if (!codes.length || codes.some(c => !HOLD_CODE_OK.test(c))) throw new Error('종목 코드를 확인해 주세요');
  if (holdClearP){ await holdClearP; holdClearP = null; }
  await holdTab(fileId, tok, true);
  const n = codes.length, R = `${qs(HOLD_TAB)}!O2:Q${n + 1}`;
  const F = codes.map(c => [`=IFERROR(GOOGLEFINANCE("${c}","name"),"-")`, `=IFERROR(GOOGLEFINANCE("${c}"),"-")`, `=IFERROR(GOOGLEFINANCE("${c}","currency"),"-")`]);
  const pend = r => r[1] == null || r[1] === '' || /loading/i.test(String(r[0])) || /loading/i.test(String(r[1]));
  const take = V => { const rows = codes.map((_, i) => (V || [])[i] || []); if (rows.some(pend)) return null;
    return rows.map((r, i) => toNum(r[1]) == null ? null : {code: codes[i], name: str(r[0]) === '-' ? '' : str(r[0]), p: toNum(r[1]), cur: str(r[2]) === '-' ? '' : str(r[2])}); };
  let out = null;
  try {
    const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${fileId}/values:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({valueInputOption: 'USER_ENTERED', data: [{range: R, values: F}], includeValuesInResponse: true, responseValueRenderOption: 'UNFORMATTED_VALUE'})}, tok)).json();
    out = take(j.responses?.[0]?.updatedData?.values);
    for (let t = 0; t < 12 && !out; t++){ await new Promise(r => setTimeout(r, t < 4 ? 250 : 500)); out = take((await readRanges(fileId, [R], tok))[0]); }
  } finally { holdClearP = writeCells(fileId, [{range: `${qs(HOLD_TAB)}!N2:Q${n + 1}`, values: codes.map(() => ['', '', '', ''])}], tok).catch(() => {}); }
  return out;
}

/* ───────── 엑셀 파일 만들기 ───────── */
// 연도 데이터 → 엑셀 파일(백업·내보내기). 시트와 같은 양식이라 '엑셀 파일 가져오기'(parseWorkbook)로 다시 읽어요 → {name, wb}
function sheetToXlsx(M, y){
  const wb = XLSX.utils.book_new();
  const st = [['기준 연도', y, '양식 버전', SHEET_FMT], [], ['이 파일은 머니머슬 앱에서 내보낸 백업이에요. 앱 설정 탭 → "엑셀 파일 가져오기"로 다시 불러올 수 있어요.']];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(st), '설정');
  for (let m = 1; m <= 12; m++){
    const rows = [[`${m}월 가계부`], [], ['구분(1차)', '항목(2차)', '금액', '메모']];
    if (!M.txMode){
      for (const i of M.budget[m] || []) rows.push([i.kind, i.name, i.filled ? i.amt : null, i.memo || null]);
      rows.push(['▲ 항목 추가 시 이 행 위에 행 삽입']);
    } else {   // 새 양식: 왼쪽 요약·달력·구분별 표, 오른쪽 반복 거래(위)·거래 내역(아래) — 값만 (수식 없음)
      const its = M.budget[m] || [], T = (M.tx[m] || []).slice().sort((a, z) => a.d - z.d), P = M.reps[m] || [];
      const put = (r, c, v) => { while (rows.length <= r) rows.push([]); const R = rows[r]; while (R.length < c) R.push(null); R[c] = v; };
      rows.length = 0; put(0, 0, `${y}년 ${m}월 가계부`);
      const b = bMonth(m, y), live = T.filter(t => !t.skip), bud = its.filter(i => EXP_KINDS.includes(i.kind)).reduce((a, i) => a + (i.bud || 0), 0);
      put(3, 0, '요약');
      [['총 수입', b.income], ['고정비', b.fixed], ['변동비', b.variable], ['총 지출', b.expense], ['저축', b.save], ['남은 돈', b.left], ['저축률', b.rate]]
        .forEach(([k, v], j) => { put(4, j, k); put(5, j, v); });
      [['지출 예산', bud || null], ['예산 남은 금액', bud ? bud - b.expense : null]].forEach(([k, v], j) => { put(6, j, k); put(7, j, v); });
      put(9, 0, '달력 · 날짜별 지출'); WD.forEach((w, k) => put(10, k, w));
      const off = new Date(y, m - 1, 1).getDay(), nd = daysIn(y, m);
      for (let d = 1; d <= nd; d++){ const i = off + d - 1, w = Math.floor(i / 7), k = i % 7;
        const v = live.filter(t => t.d === d && EXP_KINDS.includes(t.kind)).reduce((a, t) => a + t.amt, 0);
        put(11 + w * 2, k, d); put(12 + w * 2, k, v || null); }
      const T0 = 42; put(T0 - 2, 0, '항목별 합계');
      ['구분(1차)', '항목(2차)', '금액', '메모', '월 예산'].forEach((h, j) => put(T0 - 1, j, h)); put(T0 - 1, 7, '세부분류');
      its.forEach((it, i) => { [it.kind, it.name, it.amt, it.memo || null, it.bud ?? null].forEach((v, j) => put(T0 + i, j, v)); put(T0 + i, 7, (it.subs || []).join(', ') || null); });
      put(T0 + its.length, 0, '▲ 항목 추가 시 이 행 위에 행 삽입');
      const RC = 8, RH = 3, cap = Math.max(20, P.length), TH = RH + cap + 3;
      put(RH - 1, RC, '반복 거래 · 매달 이 날짜에 거래 내역으로 자동 입력');
      ['일', '구분', '항목', '세부분류', '금액', '결제수단', '메모'].forEach((h, j) => put(RH, RC + j, h));
      P.forEach((r, i) => repRow(r).forEach((v, j) => put(RH + 1 + i, RC + j, v === '' ? null : v)));
      put(TH - 1, RC, '거래 내역 · 앱에서 입력하면 아래로 쌓여요 (ID는 앱이 써요)');
      ['일', '구분', '항목', '세부분류', '금액', '결제수단', '메모', 'ID'].forEach((h, j) => put(TH, RC + j, h));
      T.forEach((t, i) => txRow(t).forEach((v, j) => put(TH + 1 + i, RC + j, v === '' ? null : v)));
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), `${m}월`);
  }
  const ar = [['자산관리'], [], ['대분류', '중분류', '소분류', '홈 분류', ...Array.from({length: 12}, (_, i) => `${i + 1}월`)]];   // 홈 분류(양식 3): 지금 앱의 묶음
  for (const a of M.assets) ar.push([a.big, a.mid, a.small, a.big === '부채' ? null : (g => g ? HOME_LAB[g] : '없음')(homeGroupOf(a)), ...a.v.map(v => v ?? null)]);
  ar.push(['▲ 항목 추가 시 이 행 위에 행 삽입']);
  // 투자 원금 (양식 2): 위 표와 같은 순서·이름으로 값만 적어요
  ar.push([], ['투자 원금'], ['대분류', '중분류', '소분류', ...Array.from({length: 12}, (_, i) => `${i + 1}월`)]);
  for (const a of M.assets) ar.push([a.big, a.mid, a.small, ...(a.p || Array(12).fill(null)).map(v => v ?? null)]);
  ar.push(['▲ 원금 표 끝']);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ar), '자산관리');
  return {name: `머니머슬_${y}_백업.xlsx`, wb};
}

/* ───────── 단계별 쓰기 (sync.js flushQueue가 순서대로 불러요) ─────────
   op의 뜻은 ARCHITECTURE.md '저장 작업(op) 종류'. 시트에서 항목을 못 찾는 등 그 입력만의 문제는 op.err에 이유를 적어요.
   앱 데이터가 필요한 판단은 ctx로 받아요(이 파일은 S·화면을 직접 보지 않아요). */

// 1단계: 항목 줄 넣기·이름 바꾸기·지우기·홈 분류 (행이 밀리니 하나씩)
//   ctx.homeLab(mid, small) → 새 줄의 '홈 분류' 칸 값 · ctx.keepRow() → 잔액이 남아 줄을 못 지울 때(앱에서 숨김)
async function sheetWriteRow(op, tok, ctx){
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
        await sheetsBatch(op.fileId, [{deleteRange: {range: {sheetId: sid, startRowIndex: hit.row - 1, endRowIndex: hit.row, startColumnIndex: 0, endColumnIndex: C.tx >= 0 ? leftW(C) : 6}, shiftDimension: 'ROWS'}}], tok);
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
    if (reqs.length) await sheetsBatch(op.fileId, reqs, tok);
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
      ...(L.home >= 0 && op.to.mid !== op.mid ? [{range: `'자산관리'!${colL(L.home)}${hit.row}`, values: [[ctx.homeLab(op.to.mid, op.to.small)]]}] : [])], tok);
    // 지울 줄에 다른 기기가 넣은 잔액이 있으면 줄을 지우지 않고 목록에서만 빼요(지난 잔액 보호)
    const zero = x => x == null || x === '' || !+String(x).replace(/[,\s원]/g, '');
    const P = op.t === 'delA' ? locatePrin(V) : null, ph = P && P.rows.filter(r => r.big === op.big && r.mid === op.mid && r.small === op.small)[op.idx || 0];
    const blank = hit && Object.values(L.col).every(i => zero(hit.r[i])) && (!ph || Object.values(P.col).every(i => zero(ph.r[i])));
    if (hit && op.t === 'delA' && !blank) ctx.keepRow();
    if (hit && op.t === 'delA' && blank){
      const sid = await sheetIdOf(op.fileId, '자산관리', tok), del = r => ({deleteDimension: {range: {sheetId: sid, dimension: 'ROWS', startIndex: r - 1, endIndex: r}}});
      // 원금 줄(아래쪽)을 먼저 지워야 위 표 행 번호가 그대로예요
      await sheetsBatch(op.fileId, [...(ph && ph.row > hit.row ? [del(ph.row)] : []), del(hit.row)], tok);
    }
  } else {
    const [V] = await readRanges(op.fileId, [`'자산관리'!A1:Z600`], tok), L = locateAsset(V);
    if (!L) throw new Error("'자산관리' 시트에서 '대분류' 머리글을 찾지 못했어요");
    if (!L.rows.some(r => r.big === op.big && r.mid === op.mid && r.small === op.small)){
      await insertRow(op.fileId, '자산관리', L.ins, tok, L.rows.length ? L.rows[0].row : 0);   // 첫 자산 줄 서식으로(위 줄이 다른 서식이어도 맞춰요)
      await writeCells(op.fileId, [{range: `'자산관리'!A${L.ins}:C${L.ins}`, values: [[op.big, op.mid, op.small]]},
        ...(L.home >= 0 ? [{range: `'자산관리'!${colL(L.home)}${L.ins}`, values: [[ctx.homeLab(op.mid, op.small)]]}] : [])], tok);
    }
  }
}

// 2단계: 그 달 거래 내역·반복 거래·세부분류 — 시트를 읽어 ID로 합친 뒤 블록을 통째로 다시 써요
//   ctx.catTarget(op) → {to, exists}: 세부분류 입력의 항목이 시트에 없을 때 새 이름·앱에 아직 있는지
//   → {tx, reps}: 시트에 쓴 그 달 거래(날짜순)·반복 거래(안 바꿨으면 null). 그 달을 못 쓰면 null(op.err에 이유)
// 12/4: 여러 달을 한 번에 — 시트 읽기 1번(batchGet) · 쓰기 1번(batchUpdate) · 금액 서식 1번. 반복 거래 하나를 넣으면 13~24달이 바뀌어서
//   예전처럼 달마다 읽고 쓰면 요청이 40번 넘게 나갔어요. 칸을 늘려야 하는 달(insertCells)만 그 자리에서 따로 요청해요.
//   groups: [{m, ops}] → {[m]: {tx, reps}} (그 달을 못 읽었으면 그 달 ops에 err를 남기고 결과에서 빠져요)
async function sheetWriteMonths(fileId, groups, tok, ctx){
  let Vs; try { Vs = await readRanges(fileId, groups.map(g => `${qs(g.m + '월')}!A1:Z2200`), tok); }
  catch (e){ if (e instanceof TypeError || e.status === 403 || e.status === 404) throw e;
    const out = {}; for (const g of groups){ const w = await sheetWriteMonth(fileId, g.m, g.ops, tok, ctx); if (w) out[g.m] = w; } return out; }   // 한 달 시트가 없어서 묶음 읽기가 실패하면 달마다 (예전 방식)
  const data = [], fmt = [], out = {};
  for (let i = 0; i < groups.length; i++){ const g = groups[i], P = await monthPlan(fileId, g.m, g.ops, Vs[i] || [], tok, ctx); if (!P) continue;
    data.push(...P.data); if (P.fmt.length) fmt.push([g.m + '월', P.fmt]); out[g.m] = {tx: P.tx, reps: P.reps}; }
  await writeCells(fileId, data, tok);
  if (fmt.length) await amtFormatMany(fileId, fmt, tok);
  return out;
}
async function sheetWriteMonth(fileId, m, ops, tok, ctx){
  const title = m + '월';
  let V; try { [V] = await readRanges(fileId, [`${qs(title)}!A1:Z2200`], tok); }
  catch (e){ if (e instanceof TypeError || e.status === 403 || e.status === 404) throw e; ops.forEach(o => o.err = `${title} 시트를 읽지 못했어요`); return null; }
  const P = await monthPlan(fileId, m, ops, V, tok, ctx); if (!P) return null;
  await writeCells(fileId, P.data, tok);
  if (P.fmt.length) await amtFormat(fileId, title, P.fmt, tok);
  return {tx: P.tx, reps: P.reps};
}
// 그 달 시트 값(V)에 ops를 합쳐 쓸 칸(data)·금액 서식 줄(fmt)을 만들어요. 칸이 모자라면 여기서 줄을 넣어요
async function monthPlan(fileId, m, ops, V, tok, ctx){
  const title = m + '월';
  const h = V.findIndex(r => str((r || [])[0]).startsWith('구분')), C = h >= 0 ? ledgerCols(V, h) : null;
  if (!C || C.tx < 0 || C.rep < 0 || C.sub < 0){ ops.forEach(o => o.err = `${title} 시트에 거래 내역 칸이 없어요 (새 양식 시트가 필요해요)`); return null; }
  const curTx = readTx(V, C.txH, C.tx, m), curRep = readReps(V, C.repH, C.rep, C.repEnd), L = locateBudget(V);
  let tx = curTx.map(({row, ...t}) => t), reps = null; const data = [];
  for (const op of ops){
    if (op.t === 'tx'){ const i = tx.findIndex(t => t.id === op.tx.id);
      if (op.act === 'del'){ if (i >= 0) tx.splice(i, 1); } else if (i >= 0) tx[i] = {...op.tx}; else tx.push({...op.tx}); }
    else if (op.t === 'reps') reps = op.reps;
    else { let hit = L.rows.filter(r => r.kind === op.kind && r.name === op.name)[0];
      if (!hit){   // 그 뒤에 이름을 바꿨으면 새 이름 줄에, 항목을 지웠으면 이 입력은 필요 없어서 조용히 빼요 (12/3 QA: 영원히 실패하던 문제)
        const {to, exists} = ctx.catTarget(op);
        if (to) hit = L.rows.filter(r => r.kind === op.kind && r.name === to)[0];
        if (!hit && !exists) continue;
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
  return {data, fmt, tx, reps};
}

// 3단계: 값 쓰기(월 금액·메모·자산 잔액·원금) — 파일·시트별로 한 번 읽고, 이름으로 칸을 찾아 비교 후 쓰기
//   → {done, conflicts}: 쓴 입력 · 그새 다른 곳에서 바뀐 칸({op, cur})
async function sheetWriteValues(fileId, ops, tok){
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
  return {done, conflicts};
}
