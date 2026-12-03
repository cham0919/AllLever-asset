/* ───────── 시트 양식 올리기: 양식 1 → 2 (1.0.63~) ─────────
   - 양식 2 = 양식 1 + '설정'의 '양식 버전' 2 + '자산관리' 아래 '투자 원금' 표(위 표의 같은 줄을 수식으로 따라가요).
   - 동기화가 끝난 뒤 뒤에서, 내가 만든·고른(공유받지 않은) 수정 가능한 양식 1 시트를 새 파일로 옮겨요.
       1) 예전 파일을 그대로 복사(드라이브 복사: 거래·잔액·서식·수식 그대로)
       2) 복사본에 '양식 버전'과 '투자 원금' 표를 넣고, 앱 표시(숨긴 항목·홈 분류)를 옮겨요
       3) 복사본을 다시 받아 읽고, 예전 데이터와 하나하나 같은지 확인해요. 다르면 복사본을 휴지통으로 보내고 예전 파일을 계속 써요
       4) 연결을 새 파일로 바꾸고, 예전 파일은 이름 끝에 '(이전 양식)'을 붙이고 '설정'에 '양식 버전' 2와 '새 양식 파일'(새 파일 id)을 적어요
          → 예전 앱(1.0.61~)은 새 양식으로 보고 읽기만 하며 업데이트를 안내하고, 다른 기기의 새 앱은 새 파일로 연결을 바꿔요(syncGoogle)
   - 내가 다른 사람과 공유한 시트(12/1 개인 시트 1단계): 새 파일도 같은 사람에게 같은 권한으로 다시 공유해요(알림 메일 없이).
     공유받은 사람의 앱은 예전 파일의 '새 양식 파일'을 보고 새 파일로 연결을 바꿔요(syncGoogle). 링크 공개·도메인 공유가 있으면 옮기지 않아요.
   - 공유받은 시트, 보기 전용 시트는 이 앱이 옮기지 않아요(주인 앱이 옮겨요 · 원금 입력 자리에 이전 양식 안내).
   - 옮기는 동안 그 파일의 저장(flushQueue)은 잠시 미뤄요(upLock). 실패하면 6시간 뒤 다시 해요. */
// 실패하면 이번에 앱을 쓰는 동안은 다시 하지 않고, 다음에 앱을 열 때 바로 다시 해요 (12/2 · 예전에는 6시간 기다렸어요)
const upTried = new Set();
let upBusy = false;
const upLock = new Set();
const upEnc = id => encodeURIComponent(id);
function upDrive(path, opt, tok){ return drive(path, opt, tok); }   // 드라이브 API (점검에서 바꿔 끼워요)
const upTargets = () => S.gfiles.filter(f => f.year && (f.mime || MIME_SHEET) === MIME_SHEET && !f.gone && !f.newer && !f.ro && !isJoinedFile(f.id) && f.kind !== 'p'
  && S.years?.[f.year] && (S.years[f.year].fmt || 1) < SHEET_FMT && !S.years[f.year].movedTo);
// '설정'에서 '기준 연도' 줄의 C열부터 vals를 적을 빈칸을 찾아요(없으면 1~10행 중 C열부터 빈 줄)
function upFreeCells(St, vals){
  const col = i => String.fromCharCode(67 + i), empty = r => vals.every((_, i) => str((St[r] || [])[2 + i]) === '');
  const yr = (St || []).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === '기준연도');
  const cand = [yr, ...Array.from({length: 10}, (_, i) => i)].filter(r => r >= 0);
  const r = cand.find(empty); if (r == null) return null;
  return {range: `'설정'!C${r + 1}:${col(vals.length - 1)}${r + 1}`, values: [vals]};
}
/* ───────── 양식 3 (12/2): 맨 앞 '사용 방법' 시트 · '설정'의 '자산 분류' 표(와 오른쪽 사용 방법 글) 없앰 · '자산관리' '중분류 합계' 표 없앰
   데이터 칸(가계부·거래·잔액·원금)은 건드리지 않아요. 구글 시트 batchUpdate 한 번(전부 되거나 전부 안 되거나) + 양식 버전 쓰기.
   여러 번 해도 같은 결과예요(이미 있으면 건너뜀). 글은 tools/build_template.py 의 GUIDE·BUD_NOTE 와 같아요. */
const UP3_HELPER = 26;   // 자산관리 그래프용 숨긴 보조 칸 시작(AA열)
const UP3_SHEET = '사용 방법';
// '사용 방법' 시트 (12/2 개편): B열 짧은 제목 · C열 설명, 묶음마다 색 띠. tools/build_template.py 의 GUIDE 와 글이 같아요(tools/qa/sheetup-checks.js가 비교해요)
//   [종류, B열, C열, 강조할 글(파란 굵은 글씨)]  종류: title·sub·sp(빈 줄)·head(파란 띠)·warn(주황 띠)·item·witem(주의)·app(앱 이름+소개 · 아이콘 그림은 템플릿에만)·links
//   A1의 UP3_GUIDE_VER: 이 글·모양으로 쓴 시트인지 표시(글자는 흰색). 다르면 앱이 시트를 통째로 다시 써요(앱이 관리하는 시트)
const UP3_GUIDE_VER = '안내 4';   // 12/3: 주의사항 '붙여넣기' 줄 추가
// 잔액·원금 칸 입력 규칙: 숫자만(빈 칸은 괜찮아요). 템플릿 tools/build_template.py 의 dvN 과 같아요
const UP3_NUM_RULE = {condition: {type: 'NUMBER_BETWEEN', values: [{userEnteredValue: '-999999999999999'}, {userEnteredValue: '999999999999999'}]}, inputMessage: '숫자만 적어요.', strict: true};
/* 자산관리 서식 맞추기 (12/3 · tools/build_template.py 와 같은 모양)
   a0~a1: 자산 줄(0부터, a1 = '▲' 줄) · p0~p1: 원금 줄(p1 = '▲ 원금 표 끝' 줄)
   - 자산 줄: 첫 줄 서식을 나머지 줄에 복사(예전에 '▲' 서식을 이어받은 줄·다른 글꼴 줄을 맞춰요)
   - 원금 줄: 템플릿과 같은 글꼴·색·테두리(이전 양식에서 만든 원금 표는 기본 글꼴이었어요)
   - '▲' 줄: 글꼴·크기·숫자 서식을 줄과 같게(그 위에 행을 넣으면 이 서식을 이어받아요)
   - 조건부 서식: 이름이 적힌 줄은 입력 칸 색(노랑·파랑 글씨 / 원금 표는 회색·연파랑)으로 */
const UP3_FONT = 'Malgun Gothic';
const UP3_RGB = h => ({red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255});
function up3FmtReqs(sid, a0, a1, p0, p1){
  const R = [], gr = (r0, r1, c0, c1) => ({sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1});
  const line = {style: 'SOLID', colorStyle: {rgbColor: UP3_RGB('E5E7EB')}}, box = {top: line, bottom: line, left: line, right: line};
  const fmt = (range, color, bg, num) => R.push({repeatCell: {range, cell: {userEnteredFormat: {textFormat: {fontFamily: UP3_FONT, fontSize: 10, bold: false, foregroundColorStyle: {rgbColor: UP3_RGB(color)}},
    ...(bg ? {backgroundColorStyle: {rgbColor: UP3_RGB(bg)}} : {}), borders: box, ...(num ? {numberFormat: {type: 'NUMBER', pattern: '#,##0;-#,##0;"-"'}, horizontalAlignment: 'RIGHT'} : {})}},
    fields: ['textFormat', 'borders', ...(bg ? ['backgroundColorStyle'] : []), ...(num ? ['numberFormat', 'horizontalAlignment'] : [])].map(k => 'userEnteredFormat.' + k).join(',')}});   // 괄호 묶음(userEnteredFormat(a,b))은 API가 받지 않아요
  if (a1 - a0 > 1) R.push({copyPaste: {source: gr(a0, a0 + 1, 0, 16), destination: gr(a0 + 1, a1, 0, 16), pasteType: 'PASTE_FORMAT'}});
  if (p1 > p0){ fmt(gr(p0, p1, 0, 4), '6B7280', 'F3F4F6'); fmt(gr(p0, p1, 4, 16), '0000FF', 'EEF2FF', true); }
  for (const r of [a1, p1]){ fmt(gr(r, r + 1, 0, 4), '6B7280', 'FFFFFF'); fmt(gr(r, r + 1, 4, 16), '0000FF', 'FFFFFF', true); }
  const cf = (r0, r1, c0, c1, bg, color) => R.push({addConditionalFormatRule: {index: 0, rule: {ranges: [gr(r0, r1, c0, c1)],
    booleanRule: {condition: {type: 'CUSTOM_FORMULA', values: [{userEnteredValue: `=AND($C${r0 + 1}<>"",LEFT($A${r0 + 1},1)<>"▲")`}]}, format: {backgroundColorStyle: {rgbColor: UP3_RGB(bg)}, textFormat: {foregroundColorStyle: {rgbColor: UP3_RGB(color)}}}}}}});
  cf(a0, a1 + 1, 0, 16, 'FFFBEB', '0000FF');
  cf(p0, p1 + 1, 0, 4, 'F3F4F6', '6B7280'); cf(p0, p1 + 1, 4, 16, 'EEF2FF', '0000FF');
  return R;
}
const UP3_LINKS = [['앱 사이트', 'https://alllever.app'], ['App Store', 'https://apps.apple.com/app/id6829369619'], ['Google Play', 'https://play.google.com/store/apps/details?id=com.alllever.asset']];
const UP3_GUIDE = [
  ['title', '사용 방법'],
  ['sub', '머니머슬 가계부 시트 안내예요. 엑셀만 써도, 앱과 함께 써도 돼요.'],
  ['sp'],
  ['head', '① 시트 구성'],
  ['item', '월별추이', '1~12월 수입·지출·저축을 자동으로 모아 보여 줘요. 적을 칸이 없어요.'],
  ['item', '자산관리', '매월 말 자산 잔액과 투자 원금을 적어요.'],
  ['item', '1월 ~ 12월', "그 달 가계부예요. 오른쪽 '거래 내역'에 적으면 나머지는 자동으로 계산돼요."],
  ['item', '설정', '기준 연도와 양식 버전이 있어요. 지우지 마세요.'],
  ['sp'],
  ['head', '② 가계부 쓰기'],
  ['item', '거래 적기', "'N월' 시트 오른쪽 '거래 내역'에 일·구분·항목·금액을 적어요. 요약·달력·항목별 합계가 자동으로 채워져요."],
  ['item', '항목 고르기', "항목 칸을 누르면 그 달 '항목별 합계' 표의 이름이 나와요. 목록에 없는 이름은 합계에 들어가지 않아요."],
  ['item', '저축', "구분을 '저축'으로 적어요. 남은 돈 = 수입 − 지출 − 저축", '남은 돈 = 수입 − 지출 − 저축'],
  ['item', '항목 추가', "'▲ 항목 추가 시 이 행 위에 행 삽입' 줄 위에 행을 넣고 구분·항목을 적어요. 항목은 달마다 따로라 다른 달에도 각각 넣어요."],
  ['item', '항목 삭제', '그 행을 통째로 삭제해요.'],
  ['item', '거래 100건 이상', "거래 내역 끝 '▲' 줄 위에 행을 넣어요."],
  ['item', '세부분류', '자유롭게 적어요. 합계에는 쓰이지 않아요.'],
  ['sp'],
  ['head', '③ 자산 쓰기'],
  ['item', '잔액', "'자산관리' 노란 칸에 매월 말 잔액을 적어요. 부채도 양수로 적어요."],
  ['item', '항목 추가', "표의 '▲' 줄 위에 행을 넣고 대분류·중분류·소분류·홈 분류를 적어요. 대분류는 유동자산·비유동자산·부채 중 하나예요."],
  ['item', '항목 삭제', "그 행을 통째로 삭제하고, '투자 원금' 표의 같은 항목 줄도 삭제해요."],
  ['item', '홈 분류', '앱 홈 화면에서 자산을 묶는 기준이에요(현금·금융투자·부동산·없음). 요약의 저축 계산에도 쓰여요. 비워 두면 중분류 이름으로 정해요.'],
  ['item', '투자 원금', "아래 '투자 원금' 표에 증권사 앱의 매입금액을 매월 말 적어요. 빈 달은 지난달 원금을 써요."],
  ['item', '원금 줄 추가', "원금 표 마지막 줄을 복사해 '▲' 줄 위에 붙여 넣고 금액만 적어요."],
  ['item', '요약 보기', '전월 대비 순자산 증감 = 저축(원금 기준) + 투자 수익·시세', '전월 대비 순자산 증감 = 저축(원금 기준) + 투자 수익·시세'],
  ['sp'],
  ['warn', '④ 주의사항'],
  ['witem', '시트·머리글', "시트 이름(1월~12월·자산관리·설정)과 '구분'·'대분류'·'1월~12월' 머리글은 바꾸지 마세요."],
  ['witem', "'▲' 줄", "'▲' 줄은 지우지 말고, 새 행은 꼭 그 위에 넣어요. 표 밖에 적은 줄은 합계에 들어가지 않아요."],
  ['witem', '금액', "금액 칸에는 숫자만 적어요. '원'이나 글자를 함께 적으면 계산이 안 돼요."],
  ['witem', '붙여넣기', "다른 시트에서 복사해 올 땐 '값만 붙여넣기'(Ctrl+Shift+V)를 써요. 그래야 글씨 모양이 표와 같아요."],
  ['witem', '자동 칸', "회색 글씨 칸, '앱이 관리해요' 표시, 숨긴 열(AA~AZ)은 수식이라 고치지 마세요."],
  ['witem', '거래 ID', "'거래 내역'의 ID 칸은 앱이 거래를 찾는 번호예요. 지우거나 바꾸지 마세요."],
  ['witem', '설정', "'설정' 시트의 기준 연도와 양식 버전은 지우지 마세요."],
  ['sp'],
  ['head', '⑤ 머니머슬 앱'],
  ['app', '머니머슬', '이 시트를 휴대폰에서 쉽게 쓰게 해 주는 가계부·자산관리 앱이에요.\n앱을 내려받아 이 시트를 연결하면, 휴대폰에서 적은 내용이 시트에 바로 저장되고 시트에서 고친 내용도 앱에 그대로 보여요. 엑셀을 열지 않아도 편하게 관리할 수 있어요.'],
  ['item', '가계부', '거래를 휴대폰에서 바로 적어요. 반복 거래는 날짜에 맞춰 자동으로 들어가요.'],
  ['item', '자산', '매월 잔액을 적으면 저축과 투자 수익·시세를 나눠 그래프로 보여 줘요.'],
  ['item', '목표', '목표 순자산에 언제 닿는지, 은퇴 후 생활비가 충분한지 계산해요.'],
  ['item', '함께 쓰기', '가족과 같은 시트를 함께 쓸 수 있어요.'],
  ['links', '내려받기', UP3_LINKS.map(x => x[0]).join(' · ')],
];
// 시트에 보이는 글(B·C열)만 — 템플릿과 비교할 때
const up3GuideText = () => UP3_GUIDE.filter(g => g[0] !== 'sp').map(g => g[0] === 'app' ? ['', `${g[1]}\n${g[2]}`] : [g[1] || '', g[2] || '']);   // app 줄 B열은 아이콘
const UP3_C = {acc: {red: 0.29, green: 0.373, blue: 0.757}, warn: {red: 0.761, green: 0.255, blue: 0.047}, white: {red: 1, green: 1, blue: 1}, ink: {red: 0.122, green: 0.161, blue: 0.216},
  lab: {red: 0.216, green: 0.255, blue: 0.318}, wlab: {red: 0.604, green: 0.204, blue: 0.071}, sub: {red: 0.42, green: 0.447, blue: 0.502}, z: {red: 0.969, green: 0.973, blue: 0.988},
  wz: {red: 1, green: 0.969, blue: 0.929}, line: {red: 0.898, green: 0.906, blue: 0.922}, link: {red: 0.102, green: 0.451, blue: 0.91}};
// 요청 만들기: gid 시트에 처음부터 써요(rc·cc: 지금 시트 크기, 없으면 새 시트)
function up3GuideReqs(gid, rc, cc){
  const R = [], n = UP3_GUIDE.length + 2, C = UP3_C;
  if (rc != null){   // 있던 시트: 병합·값·서식·고르기 목록을 모두 지우고 다시
    R.push({unmergeCells: {range: {sheetId: gid}}});
    R.push({updateCells: {range: {sheetId: gid}, fields: 'userEnteredValue,userEnteredFormat,dataValidation,note,textFormatRuns'}});
    R.push({updateSheetProperties: {properties: {sheetId: gid, gridProperties: {hideGridlines: true, rowCount: Math.max(rc, n), columnCount: Math.max(cc || 0, 4), frozenRowCount: 0, frozenColumnCount: 0}}, fields: ['hideGridlines', 'rowCount', 'columnCount', 'frozenRowCount', 'frozenColumnCount'].map(k => 'gridProperties.' + k).join(',')}});
  }
  const dim = (d, s, e, px) => R.push({updateDimensionProperties: {range: {sheetId: gid, dimension: d, startIndex: s, endIndex: e}, properties: {pixelSize: px}, fields: 'pixelSize'}});
  dim('COLUMNS', 0, 1, 18); dim('COLUMNS', 1, 2, 150); dim('COLUMNS', 2, 3, 620);
  const fmt = (o = {}) => ({verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP', ...o});
  const tf = (o = {}) => ({fontSize: 10, foregroundColor: C.ink, ...o});
  const txt = (s, f, runs) => ({userEnteredValue: {stringValue: s}, userEnteredFormat: f, ...(runs ? {textFormatRuns: runs} : {})});
  const rows = [], merges = [], lines = [], hs = [];
  let zi = 0;
  UP3_GUIDE.forEach((g, i) => {
    const [k, b = '', c = '', em] = g, r = i;
    const A = i === 0 ? txt(UP3_GUIDE_VER, {textFormat: {fontSize: 6, foregroundColor: C.white}}) : {};
    let h = 30, vals;
    if (k === 'sp'){ vals = [A]; h = 12; }
    else if (k === 'title'){ vals = [A, txt(b, fmt({textFormat: tf({fontSize: 20, bold: true})}))]; merges.push(r); h = 50; }
    else if (k === 'sub'){ vals = [A, txt(b, fmt({textFormat: tf({fontSize: 10, foregroundColor: C.sub})}))]; merges.push(r); h = 26; }
    else if (k === 'head' || k === 'warn'){ const bg = k === 'warn' ? C.warn : C.acc;
      vals = [A, txt(b, fmt({backgroundColor: bg, textFormat: tf({fontSize: 12, bold: true, foregroundColor: C.white}), padding: {left: 10}})), {userEnteredFormat: {backgroundColor: bg}}]; merges.push(r); h = 34; zi = 0; }
    else if (k === 'app'){
      const s = `${b}\n${c}`;
      // 아이콘: 템플릿으로 만든 새 시트는 템플릿에 넣은 그림이 이 칸 위에 떠 있어요. =IMAGE(외부 주소)는 구글이 '외부 데이터 허용'을 받기 전까지 #REF!라 쓰지 않아요(12/2 테스트 시트 확인)
      vals = [A, {userEnteredValue: {stringValue: ''}, userEnteredFormat: fmt()},
        txt(s, fmt({textFormat: tf({fontSize: 10, foregroundColor: C.sub})}), [{startIndex: 0, format: {bold: true, fontSize: 15, foregroundColor: C.ink}}, {startIndex: b.length, format: {fontSize: 10, foregroundColor: C.sub}}])];
      h = 104; lines.push(r); zi = 0;
    } else {   // item·witem·links
      const w = k === 'witem', z = zi++ % 2 === 1, bg = z ? (w ? C.wz : C.z) : C.white;
      let runs = null;
      if (k === 'links'){ runs = []; let p = 0; UP3_LINKS.forEach(([t, u], j) => { if (j){ runs.push({startIndex: p, format: {foregroundColor: C.sub, underline: false}}); p += 3; }
          runs.push({startIndex: p, format: {link: {uri: u}, foregroundColor: C.link, underline: true}}); p += t.length; }); }
      else if (em && c.includes(em)){ const s0 = c.indexOf(em); runs = [...(s0 ? [{startIndex: 0, format: {}}] : []), {startIndex: s0, format: {bold: true, foregroundColor: C.acc}}, ...(s0 + em.length < c.length ? [{startIndex: s0 + em.length, format: {}}] : [])]; }
      vals = [A, txt(b, fmt({backgroundColor: bg, verticalAlignment: 'TOP', textFormat: tf({bold: true, foregroundColor: w ? C.wlab : C.lab}), padding: {top: 6, left: 10}})),
        txt(c, fmt({backgroundColor: bg, textFormat: tf(), padding: {top: 6, bottom: 6, left: 6}}), runs)];
      h = Math.max(32, 14 + 20 * Math.ceil([...c].length / 46));
      lines.push(r);
    }
    rows.push({values: vals}); hs.push(h);
  });
  for (let i = 0; i < hs.length;){ let j = i; while (j + 1 < hs.length && hs[j + 1] === hs[i]) j++; dim('ROWS', i, j + 1, hs[i]); i = j + 1; }   // 같은 높이 줄은 한 번에
  R.push({updateCells: {start: {sheetId: gid, rowIndex: 0, columnIndex: 0}, rows, fields: 'userEnteredValue,userEnteredFormat,textFormatRuns'}});
  for (const r of merges) R.push({mergeCells: {range: {sheetId: gid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: 1, endColumnIndex: 3}, mergeType: 'MERGE_ALL'}});
  const ln = {style: 'SOLID', width: 1, colorStyle: {rgbColor: C.line}};   // 이어진 줄들은 한 번에(아래 선 + 사이 선)
  for (let i = 0; i < lines.length;){ let j = i; while (j + 1 < lines.length && lines[j + 1] === lines[j] + 1) j++;
    R.push({updateBorders: {range: {sheetId: gid, startRowIndex: lines[i], endRowIndex: lines[j] + 1, startColumnIndex: 1, endColumnIndex: 3}, bottom: ln, innerHorizontal: ln}}); i = j + 1; }
  return R;
}
// 예전 안내 문구 → 새 문구 (예전 글 그대로일 때만 바꿔요. 사용자가 고친 글은 그대로)
const UP3_TXT = {"stt": ["설정 · 항목 관리", "설정"], "st": ["파란 글씨·노란 칸이 직접 입력하는 칸입니다. 항목을 추가·삭제하면 각 시트의 드롭다운 목록에 반영됩니다.", "이 파일의 기준 연도예요. 양식 버전 칸은 지우지 마세요."], "mon": ["오른쪽 '거래 내역'에 적으면 요약·달력·항목별 금액이 자동으로 계산돼요. 저축은 '저축' 구분으로 직접 입력, 남은 돈 = 수입 − 지출 − 저축", "오른쪽 '거래 내역'에 적으면 요약·달력·항목별 합계가 자동으로 계산돼요."], "h6": ["매일 오늘 날짜 기준으로 자동 갱신 · 1월 값이 없거나 2월 이후 입력이 없으면 비워 둡니다", "오늘 날짜 기준으로 자동으로 바뀌어요."]};
// '자산관리'의 중분류 합계 표: 머리글(대분류·중분류·빈칸·1월…) 줄부터 대분류 줄들, 안내 한 줄('중분류를 새로…'), 그 뒤 빈 줄까지 (0부터 센 행)
function up3MidTable(A){   // '홈 분류' 칸을 넣는 중이면(앞에서 D열에 빈 칸을 끼워 넣은 값) 1월이 한 칸 오른쪽이에요
  const h = (A || []).findIndex(r => str((r || [])[0]) === '대분류' && str((r || [])[1]) === '중분류' && str((r || [])[2]) === '' && (/^1월$/.test(str((r || [])[3])) || (str((r || [])[3]) === '' && /^1월$/.test(str((r || [])[4]))))); if (h < 0) return null;
  let i = h + 1; while (i < A.length && BIGS.includes(str((A[i] || [])[0]))) i++;
  const last = i - 1;
  if (i < A.length && str((A[i] || [])[0]).startsWith('중분류를 새로')) i++;
  if (i < A.length && !(A[i] || []).some(c => str(c) !== '') && str((A[i + 1] || [])[0]) !== '') i++;   // 다음 표 앞 빈 줄 하나 (두 줄 띄움 → 한 줄)
  return {h, last, end: i};
}
/* '자산관리' 홈 분류 칸·요약 10줄 (12/2)
   - D열에 '홈 분류'를 넣어요(열 삽입 → 1월~12월은 E~P열, 수식·그래프 범위는 구글이 따라 옮겨요). 값은 지금 앱의 홈 분류로 채워요
   - 요약: '전월 대비 총자산 증감'·'총자산 증감률'·'순자산 증감률' 줄을 지우고, 가계부 저축으로 계산하던 아래 세 줄을
     '├ 저축 (원금 기준)'·'└ 투자 수익·시세'·'투자 수익률 (저축 제외)'로 바꿔요(앱 '자산' 탭과 같은 방식). 사용자가 이름을 고친 줄은 그대로
   - 원금 표: D열 홈 분류(위 표를 따라가는 수식)와 숨긴 계산 칸(AA~AZ, prinHelp) */
const UP3_HOME_NOTE = '홈 분류(D열): 머니머슬 앱 홈 화면에서 자산을 묶는 기준이에요. 요약의 저축 계산에도 쓰여요.';
const UP3_PRIN_HELP = '저축 계산용 (앱이 관리해요)';
const UP3_SUM = {save: '├ 저축 (원금 기준)', gain: '└ 투자 수익·시세', rate: '투자 수익률 (저축 제외)'};
const UP3_SUM_OLD = {save: '이번달저축(가계부)', gain: '저축외자산변동(투자손익등)', rate: '저축제외수익률', drop: ['전월대비총자산증감', '총자산증감률', '순자산증감률(수익률)']};
// 요약 수식 (tools/build_template.py SUM_ROWS 와 같아요). g: {a0, a1: 자산 표 첫 줄·▲ 줄, p0, p1: 원금 표 첫 줄·▲ 줄, dNet, save, gain, net: 요약 줄 번호(1부터)}
function up3SumF(kind, c, p, m, g){
  if (!p) return '';
  const rA = `$A$${g.a0}:$A$${g.a1}`, rB = `$B$${g.a0}:$B$${g.a1}`, rD = `$D$${g.a0}:$D$${g.a1}`;
  if (kind === 'save'){
    const INV = `((${rD}="금융투자")+(${rD}="")*((${rB}="투자")+(${rB}="퇴직금")+(${rB}="코인")))`, EST = `((${rD}="부동산")+(${rD}="")*(${rB}="부동산"))`;
    const d = `(${c}$${g.a0}:${c}$${g.a1}-${p}$${g.a0}:${p}$${g.a1})`, K = colL(PRIN_HELP + m);
    return `=IF(${c}${g.dNet}="","",SUMPRODUCT(((${rA}="유동자산")+(${rA}="비유동자산"))*(1-${INV}-${EST})*${d})-SUMPRODUCT((${rA}="부채")*${d})+SUM($${K}$${g.p0}:$${K}$${g.p1}))`;
  }
  if (kind === 'gain') return `=IF(${c}${g.dNet}="","",${c}${g.dNet}-${c}${g.save})`;
  return `=IF(OR(${c}${g.gain}="",${p}${g.net}=0),"",${c}${g.gain}/${p}${g.net})`;
}
// 요청 목록 만들기 (점검에서 확인할 수 있게 따로)
function up3Requests(meta, St, A, X = {}){   // X: {guide: '사용 방법' A열 글들, mon: {1: '1월'!A2, …}, monV: {1: '1월' 값들, …}(옮길 때만 · 항목 고르기 목록), home: (대분류, 중분류) → 홈 분류 글}
  const sh = Object.fromEntries((meta.sheets || []).map(x => [x.properties.title, x])), reqs = [], tail = [];
  // '홈 분류' 칸이 없으면 D열을 먼저 넣고, 아래 계산은 모두 넣은 뒤의 칸 위치로 해요(읽은 값에도 D열 빈 칸을 끼워 넣어요)
  const hdr0 = (A || []).findIndex(r => str((r || [])[0]) === '대분류'), needCol = !!sh['자산관리'] && hdr0 >= 0 && homeColOf(A[hdr0]) < 0;
  if (needCol){
    A = A.map(r => { const x = (r || []).slice(); if (x.length > 3) x.splice(3, 0, ''); return x; });
    reqs.push({insertDimension: {range: {sheetId: sh['자산관리'].properties.sheetId, dimension: 'COLUMNS', startIndex: 3, endIndex: 4}, inheritFromBefore: true}});
    // 고정 열(A~C)이 있으면 D까지 고정해요(고정 경계를 넘는 병합은 구글이 막아요 · 템플릿도 A~D 고정)
    const fz = sh['자산관리'].properties.gridProperties?.frozenColumnCount || 0;
    if (fz > 0 && fz <= 3) reqs.push({updateSheetProperties: {properties: {sheetId: sh['자산관리'].properties.sheetId, gridProperties: {frozenColumnCount: 4}}, fields: 'gridProperties.frozenColumnCount'}});
  }
  // 사용 방법 시트: 표시(A1)가 지금 판과 다르면 통째로 다시 써요 (앱이 관리하는 시트 · 템플릿으로 만든 새 시트도 여기서 꾸며요)
  if (sh[UP3_SHEET] && X.guide && str(((X.guide[0] || [])[0])) !== UP3_GUIDE_VER){
    const p = sh[UP3_SHEET].properties; reqs.push(...up3GuideReqs(p.sheetId, p.gridProperties?.rowCount || 40, p.gridProperties?.columnCount || 4));
  }
  // 예전 안내 문구 → 새 문구 (예전 글 그대로일 때만)
  const swap = (sheet, r, c, cur, key) => { if (sheet && str(cur) === UP3_TXT[key][0]) reqs.push({updateCells: {start: {sheetId: sheet.properties.sheetId, rowIndex: r, columnIndex: c}, rows: [{values: [{userEnteredValue: {stringValue: UP3_TXT[key][1]}}]}], fields: 'userEnteredValue'}}); };
  swap(sh['설정'], 0, 0, ((St || [])[0] || [])[0], 'stt');
  swap(sh['설정'], 1, 0, ((St || [])[1] || [])[0], 'st');
  swap(sh['자산관리'], 5, 8, ((A || [])[5] || [])[8], 'h6');   // H6 → (홈 분류 칸을 넣은 뒤) I6
  for (let m = 1; m <= 12; m++) swap(sh[m + '월'], 1, 0, (X.mon || {})[m], 'mon');
  // 거래 내역·반복 거래 '항목' 칸: 그 달 '항목별 합계' 표에서 고르기(없는 이름은 경고만) — 옮길 때 한 번 (12/2)
  for (const [m, V] of Object.entries(X.monV || {})){
    const ms = sh[m + '월'], h = (V || []).findIndex(r => str((r || [])[0]).startsWith('구분')); if (!ms || h < 0) continue;
    const C = ledgerCols(V, h), L = locateBudget(V); if (C.tx < 0 || !L?.ins) continue;
    const sid = ms.properties.sheetId, rule = {condition: {type: 'ONE_OF_RANGE', values: [{userEnteredValue: `=$B$${h + 2}:$B$${L.ins}`}]}, strict: false, showCustomUi: true};
    const dv = (r0, r1, c) => reqs.push({setDataValidation: {range: {sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c, endColumnIndex: c + 1}, rule}});
    dv(C.txH + 1, C.txEnd != null ? C.txEnd : C.txH + 101, C.tx + 2);
    if (C.rep >= 0) dv(C.repH + 1, C.repEnd != null ? C.repEnd - 1 : C.repH + 21, C.rep + 2);   // 반복 거래 칸(거래 내역 위 빈 줄 하나는 빼고 · repCap과 같아요)
  }
  if (!sh[UP3_SHEET]){
    const used = new Set((meta.sheets || []).map(x => x.properties.sheetId)); let gid = 7300001; while (used.has(gid)) gid++;
    reqs.push({addSheet: {properties: {sheetId: gid, title: UP3_SHEET, index: 0, gridProperties: {rowCount: UP3_GUIDE.length + 2, columnCount: 4, hideGridlines: true}}}});
    reqs.push(...up3GuideReqs(gid));
  }
  const ss = sh['설정'];
  if (ss){
    const g = ss.properties.gridProperties || {}, sid = ss.properties.sheetId, rc = g.rowCount || 1000, cc = g.columnCount || 26;
    // 6행부터 아래(가계부 항목 목록·자산 분류 표·사용 방법 글)를 모두 비워요. 1~4행(제목·기준 연도·양식 버전 등)은 그대로 (12/2: 가계부 항목은 달마다 '항목별 합계' 표에서만 관리)
    if ((St || []).slice(5).some(r => (r || []).some(c => str(c) !== ''))){
      reqs.push({unmergeCells: {range: {sheetId: sid, startRowIndex: 5, endRowIndex: rc, startColumnIndex: 0, endColumnIndex: cc}}});
      reqs.push({updateCells: {range: {sheetId: sid, startRowIndex: 5, endRowIndex: rc, startColumnIndex: 0, endColumnIndex: cc}, fields: 'userEnteredValue,userEnteredFormat,dataValidation,note'}});
      // 월 시트 '항목별 합계' 항목 칸의 고르기 목록이 설정 목록을 보고 있었어요 → 같이 없애요 (B열에는 다른 고르기 목록이 없어요)
      for (let m = 1; m <= 12; m++){ const ms = sh[m + '월']; if (ms) reqs.push({setDataValidation: {range: {sheetId: ms.properties.sheetId, startRowIndex: 0, endRowIndex: ms.properties.gridProperties?.rowCount || 1000, startColumnIndex: 1, endColumnIndex: 2}}}); }
    }
  }
  const as = sh['자산관리'], T = up3MidTable(A);
  if (as){
    const sid = as.properties.sheetId, L = locateAsset(A), hdr = (A || []).findIndex(r => str((r || [])[0]) === '대분류');
    const s0 = (A || []).findIndex(r => str((r || [])[0]) === '요약'), lab = t => { if (s0 < 0) return -1; const k = A.slice(s0 + 1).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === t); return k < 0 ? -1 : s0 + 1 + k; };
    const inMid = src => T && (src.sheetId == null || src.sheetId === sid) && src.startRowIndex <= T.last && (src.endRowIndex ?? src.startRowIndex + 1) > T.h;
    const srcs = c => { const b = c.spec?.basicChart; return b ? [...(b.series || []).map(x => x.series), ...(b.domains || []).map(x => x.domain)].flatMap(d => d?.sourceRange?.sources || []) : []; };
    const charts = as.charts || [], gone = new Set(), dels = [], adds = [];
    // 2) 자산관리 그래프 두 개를 요약 표의 정확한 줄로 (12/2: 예전 시트는 항목을 추가하며 범위가 엉켜 자산 항목 줄·엉뚱한 요약 줄까지 그리고 있었어요)
    //    이미 맞게 그려져 있으면 그대로 두고, 아니면 지우고 같은 자리에 다시 그려요. 요약 표 줄을 못 찾으면 건드리지 않아요
    const c0 = L?.col?.[1], c1 = L?.col?.[12] != null ? L.col[12] + 1 : null;
    const W = [
      {re: /총자산/, title: '총자산 · 순자산 · 부채 추이', rows: [lab('총자산'), lab('순자산'), lab('부채합계')], names: ['총자산', '순자산', '부채'], stack: false, row: hdr},
      {re: /자산\s*구성|중분류/, title: '자산 구성 변화', rows: [lab('유동자산합계'), lab('비유동자산합계')], names: ['유동자산', '비유동자산'], stack: true, row: hdr + 21},
    ];
    // 범례 이름(12/2): 요약 표는 이름 칸(A~C 병합)과 1월 칸(D)이 떨어져 있어 구글이 계열 이름을 못 읽어요.
    //  → 오른쪽 숨긴 보조 칸(AA열 = 이름, AB~AM열 = 그 줄 1~12월을 따라가는 수식)을 그래프가 봐요. 앱은 A~Z열만 읽어요
    const HC0 = UP3_HELPER, HC1 = UP3_HELPER + 13, HZ = UP3_HELPER + 26, helper = r => ({sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: HC0, endColumnIndex: HC1});
    const dom = () => helper(s0);   // 가로축(1월~12월)도 보조 칸에: '요약' 줄 오른쪽 AB~AM (구글은 가로축과 계열이 같은 열이어야 계열을 받아요)
    const helps = [];   // 그래프 보조 칸은 AA~AM(요약 줄), 원금 계산 칸은 AA~AZ(원금 줄) → AA~AZ를 숨겨요
    const MON = Array.from({length: 12}, (_, k) => `${k + 1}월`);
    const hdrOk = s0 >= 0 && MON.every((m, k) => str(((A || [])[s0] || [])[HC0 + 1 + k]) === m);
    const same = (a, b) => a && a.startRowIndex === b.startRowIndex && a.endRowIndex === b.endRowIndex && a.startColumnIndex === b.startColumnIndex && a.endColumnIndex === b.endColumnIndex;
    for (const w of W){
      const mine = charts.filter(c => !gone.has(c.chartId) && (w.re.test(c.spec?.title || '') || (w.stack && srcs(c).some(inMid))));
      const okRows = hdr >= 0 && c0 != null && c1 != null && w.rows.every(r => r > s0 && (!T || r < T.h));
      if (!okRows){ for (const c of mine) if (srcs(c).some(inMid)){ gone.add(c.chartId); dels.push({deleteEmbeddedObject: {objectId: c.chartId}}); } continue; }   // 줄을 못 찾으면: 지워질 표를 쓰는 그래프만 지워요
      w.rows.forEach((r, i) => { if (str(((A || [])[r] || [])[HC0]) !== w.names[i]) helps.push({r, name: w.names[i]}); });
      if (!hdrOk && !helps.some(h => h.r === s0)) helps.push({r: s0, head: true});
      const good = mine.length === 1 && (() => { const c = mine[0], b = c.spec?.basicChart; if (!b || (b.series || []).length !== w.rows.length || (b.domains || []).length !== 1 || b.headerCount !== 1 || c.spec.hiddenDimensionStrategy !== 'SHOW_ALL') return false;
        return same(b.domains[0].domain?.sourceRange?.sources?.[0], dom()) && b.series.every((x, i) => (x.series?.sourceRange?.sources || []).length === 1 && same(x.series.sourceRange.sources[0], helper(w.rows[i]))); })();
      if (good) continue;
      for (const c of mine){ gone.add(c.chartId); dels.push({deleteEmbeddedObject: {objectId: c.chartId}}); }
      const op = mine[0]?.position?.overlayPosition;
      const ac = op && needCol && op.anchorCell && (op.anchorCell.columnIndex || 0) >= 3 ? {...op.anchorCell, columnIndex: op.anchorCell.columnIndex + 1} : op?.anchorCell;   // 홈 분류 칸을 넣으면 한 칸 오른쪽
      const pos = {overlayPosition: op ? {anchorCell: ac, ...(op.widthPixels ? {widthPixels: op.widthPixels} : {}), ...(op.heightPixels ? {heightPixels: op.heightPixels} : {})} : {anchorCell: {sheetId: sid, rowIndex: Math.max(0, w.row), columnIndex: 17}, widthPixels: 755, heightPixels: 340}};
      adds.push({addChart: {chart: {position: pos, spec: {title: w.title, hiddenDimensionStrategy: 'SHOW_ALL', basicChart: {chartType: 'COLUMN', ...(w.stack ? {stackedType: 'STACKED'} : {}), legendPosition: 'RIGHT_LEGEND', headerCount: 1,
        axis: [{position: 'BOTTOM_AXIS'}, {position: 'LEFT_AXIS'}],
        domains: [{domain: {sourceRange: {sources: [dom()]}}}],
        series: w.rows.map(r => ({series: {sourceRange: {sources: [helper(r)]}}, targetAxis: 'LEFT_AXIS'}))}}}}});
    }
    // 홈 분류 칸 · 원금 표 계산 칸 · 요약 줄 (12/2)
    const hm = up3HomeReqs(sid, A, L, X, needCol, as.merges || []), hreq = [...hm.reqs];
    // 보조 칸 쓰기(없거나 이름이 다를 때만) + 숨기기
    if (helps.length || hm.cols){
      const cc = (as.properties.gridProperties?.columnCount || 26) + (needCol ? 1 : 0);
      if (cc < HZ) hreq.unshift({appendDimension: {sheetId: sid, dimension: 'COLUMNS', length: HZ - cc}});
      for (const {r, name, head} of helps) hreq.push({updateCells: {start: {sheetId: sid, rowIndex: r, columnIndex: HC0}, fields: 'userEnteredValue',
        rows: [{values: head ? [{userEnteredValue: {stringValue: '그래프용 (앱이 관리해요)'}}, ...MON.map(m => ({userEnteredValue: {stringValue: m}}))]
          : [{userEnteredValue: {stringValue: name}}, ...Array.from({length: 12}, (_, k) => ({userEnteredValue: {formulaValue: `=${colL(c0 + k)}${r + 1}`}}))]}]}});
      hreq.push({updateDimensionProperties: {range: {sheetId: sid, dimension: 'COLUMNS', startIndex: HC0, endIndex: HZ}, properties: {hiddenByUser: true}, fields: 'hiddenByUser'}});
    }
    // 순서: 그래프 지우기 → 중분류 합계 표 지우기 → 그래프 다시 그리기 (요약 표는 중분류 표 위라 줄 번호가 그대로예요)
    reqs.push(...dels, ...hreq);
    if (T) reqs.push({deleteDimension: {range: {sheetId: sid, dimension: 'ROWS', startIndex: T.h, endIndex: T.end}}});
    reqs.push(...adds);
    // 마지막: 요약의 겹치는 줄 지우기(아래 줄부터 · 중분류 합계 표보다 위라 앞의 줄 번호는 그대로예요)
    for (const r of hm.drop.sort((a, z) => z - a)) reqs.push({deleteDimension: {range: {sheetId: sid, dimension: 'ROWS', startIndex: r, endIndex: r + 1}}});
  }
  return reqs;
}
function up3HomeReqs(sid, A, L, X, needCol, merges){
  const out = {reqs: [], drop: [], cols: false}, R = out.reqs, hdr = (A || []).findIndex(r => str((r || [])[0]) === '대분류');
  if (!L || hdr < 0) return out;
  const cell = (r, c, v) => ({updateCells: {start: {sheetId: sid, rowIndex: r, columnIndex: c}, fields: 'userEnteredValue', rows: [{values: [typeof v === 'number' ? {userEnteredValue: {numberValue: v}} : String(v).startsWith('=') ? {userEnteredValue: {formulaValue: v}} : {userEnteredValue: {stringValue: v}}]}]}});
  const rowCells = (r, c, vals) => ({updateCells: {start: {sheetId: sid, rowIndex: r, columnIndex: c}, fields: 'userEnteredValue', rows: [{values: vals.map(v => v === '' ? {} : typeof v === 'number' ? {userEnteredValue: {numberValue: v}} : String(v).startsWith('=') ? {userEnteredValue: {formulaValue: v}} : {userEnteredValue: {stringValue: v}})}]}});
  if (needCol){
    R.push(cell(hdr, 3, '홈 분류'));
    // 이름 칸(A~C 병합)을 A~D로 넓혀요: 1월 대비 현재·요약·▲ 줄
    for (const g of merges) if (g.startColumnIndex === 0 && g.endColumnIndex === 3 && g.startRowIndex !== hdr){
      const rg = {sheetId: sid, startRowIndex: g.startRowIndex, endRowIndex: g.endRowIndex, startColumnIndex: 0, endColumnIndex: 4};
      R.push({unmergeCells: {range: rg}}, {mergeCells: {range: rg, mergeType: 'MERGE_ALL'}}); }
    for (const r of L.rows) if (r.big !== '부채'){ const lab = X.home ? X.home(r.big, r.mid) : ''; if (lab) R.push(cell(r.row - 1, 3, lab)); }
    if (L.rows.length) R.push({setDataValidation: {range: {sheetId: sid, startRowIndex: hdr + 1, endRowIndex: L.ins - 1, startColumnIndex: 3, endColumnIndex: 4},
      rule: {condition: {type: 'ONE_OF_LIST', values: ['현금', '금융투자', '부동산', '없음'].map(v => ({userEnteredValue: v}))}, strict: true, showCustomUi: true}}});
    if (!(A[2] || []).some(c => str(c) !== '')) R.push({updateCells: {start: {sheetId: sid, rowIndex: 2, columnIndex: 0}, fields: 'userEnteredValue,userEnteredFormat.textFormat',
      rows: [{values: [{userEnteredValue: {stringValue: UP3_HOME_NOTE}, userEnteredFormat: {textFormat: {fontSize: 9, foregroundColor: {red: 0.42, green: 0.45, blue: 0.5}}}}]}]}});
  }
  // 원금 표: D열(위 표를 따라가는 수식) · 숨긴 계산 칸
  const P = locatePrin(A), t = (A || []).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === '투자원금');
  if (P && t >= 0 && P.col[1] === 4){
    const ph = t + 1, key = r => r.big + '|' + r.mid + '|' + r.small, seen = {};
    if (needCol || str((A[ph] || [])[3]) === ''){
      R.push(cell(ph, 3, '홈 분류'));
      // 위 표를 따라가는 수식(대분류·중분류·소분류·홈 분류): 위 표 줄을 지워도 오류 대신 빈 칸이 되게 IFERROR로 (12/2 · 오류면 요약 저축까지 오류가 나요)
      for (const p of P.rows){ const k = key(p), n = seen[k] = (seen[k] ?? -1) + 1, top = L.rows.filter(r => key(r) === k)[n];
        if (top && str(p.r[3]) === '') R.push(rowCells(p.row - 1, 0, prinRefs(top.row, true))); }
    }
    if (str((A[ph] || [])[PRIN_HELP]) !== UP3_PRIN_HELP || P.rows.some(p => str(p.r[PRIN_HELP]) === '')){
      out.cols = true;
      R.push(cell(ph, PRIN_HELP, UP3_PRIN_HELP));
      for (const p of P.rows) R.push(rowCells(p.row - 1, PRIN_HELP, prinHelp(p.row, 4)));
    }
  }
  // 잔액·원금 칸(1~12월): 숫자만 받고(글자를 넣으면 요약 저축이 #VALUE!로 깨져요 · 12/3) 쉼표 서식을 맞춰요
  const numRange = (r0, r1) => { if (!(r1 > r0)) return;
    const range = {sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: 4, endColumnIndex: 16};
    R.push({setDataValidation: {range, rule: UP3_NUM_RULE}},
      {repeatCell: {range, cell: {userEnteredFormat: {numberFormat: {type: 'NUMBER', pattern: '#,##0;-#,##0;"-"'}}}, fields: 'userEnteredFormat.numberFormat'}}); };
  // 템플릿으로 만든 시트(홈 분류 칸이 이미 있음)는 템플릿에 이미 있어요 → 옮길 때(needCol)만. 두 번 넣으면 조건부 서식이 겹쳐요
  // '▲' 줄까지 넣어요: 그 위에 새 행을 넣으면 '▲' 줄 규칙·서식을 이어받아요
  if (needCol && L.col[1] === 4) numRange(hdr + 1, L.ins);
  if (needCol && P && P.col[1] === 4) numRange(P.rows.length ? P.rows[0].row - 1 : P.end - 1, P.end);
  // 서식 맞추기(12/3): 엑셀·시트에서 '▲' 위에 행을 넣거나 앱이 줄을 더해도 다른 줄과 같은 글씨·색으로 보이게
  if (needCol && L.col[1] === 4 && P && P.col[1] === 4) R.push(...up3FmtReqs(sid, hdr + 1, L.ins - 1, P.rows.length ? P.rows[0].row - 1 : P.end - 1, P.end - 1));
  // 요약 10줄
  const s0 = (A || []).findIndex(r => str((r || [])[0]) === '요약');
  const lab = t2 => { if (s0 < 0) return -1; const k = A.slice(s0 + 1).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === t2); return k < 0 ? -1 : s0 + 1 + k; };
  const rows = {save: lab(UP3_SUM_OLD.save), gain: lab(UP3_SUM_OLD.gain), rate: lab(UP3_SUM_OLD.rate), dNet: lab('전월대비순자산증감'), net: lab('순자산')};
  if (P && P.col[1] === 4 && L.col[1] === 4 && lab(UP3_SUM.save.replace(/\s/g, '')) < 0 && Object.values(rows).every(r => r > s0 && s0 >= 0)){
    const g = {a0: hdr + 2, a1: L.ins, p0: P.rows.length ? P.rows[0].row : P.end, p1: P.end, dNet: rows.dNet + 1, save: rows.save + 1, gain: rows.gain + 1, net: rows.net + 1};
    for (const k of ['save', 'gain', 'rate']){
      const vals = [UP3_SUM[k], '', '', ''];
      for (let m = 1; m <= 12; m++) vals.push(up3SumF(k, colL(L.col[m]), m > 1 ? colL(L.col[m - 1]) : '', m, g));
      R.push({updateCells: {start: {sheetId: sid, rowIndex: rows[k], columnIndex: 0}, fields: 'userEnteredValue', rows: [{values: vals.map(v => v === '' ? {} : {userEnteredValue: String(v).startsWith('=') ? {formulaValue: v} : {stringValue: v}})}]}});
    }
    for (const d of UP3_SUM_OLD.drop){ const r = lab(d); if (r > s0) out.drop.push(r); }
  }
  return out;
}
async function up3Apply(id, tok, full = false){   // full: 옮길 때(월 시트 항목 고르기 목록까지). 새 시트(템플릿)는 이미 있어요
  const meta = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=${encodeURIComponent('sheets(properties(sheetId,title,index,gridProperties(rowCount,columnCount,frozenColumnCount)),merges,charts(chartId,spec(title,hiddenDimensionStrategy,basicChart(domains,series,headerCount)),position))')}`, {cache: 'no-store'}, tok)).json();
  const names = new Set((meta.sheets || []).map(x => x.properties.title)), ms = Array.from({length: 12}, (_, i) => i + 1).filter(m => names.has(m + '월'));
  const [St, A, ...rest] = await readRanges(id, [`'설정'!A1:Z200`, `'자산관리'!A1:AZ600`, ...(names.has(UP3_SHEET) ? [`'${UP3_SHEET}'!A1:C80`] : []), ...ms.map(m => full ? `'${m}월'!A1:Q1200` : `'${m}월'!A1:A2`)], tok);
  const G = names.has(UP3_SHEET) ? rest.shift() : null, mon = Object.fromEntries(ms.map((m, i) => [m, ((rest[i] || [])[1] || [])[0]]));
  const home = (big, mid) => { const g = homeGroupOf({big, mid, v: []}); return g ? HOME_LAB[g] : '없음'; };   // 홈 분류 칸이 없던 시트: 지금 앱의 홈 분류로 채워요
  const reqs = up3Requests(meta, St, A, {guide: G, mon, home, ...(full ? {monV: Object.fromEntries(ms.map((m, i) => [m, rest[i] || []]))} : {})});
  if (reqs.length) await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({requests: reqs})}, tok);
  delete sheetIds[id];   // 시트 목록이 바뀌었어요(새로 읽게)
  // 양식 버전: 이미 있는 칸이면 그 옆 값을, 없으면 빈칸에
  const vr = (St || []).findIndex(r => (r || []).some(c => str(c).replace(/\s/g, '') === '양식버전'));
  if (vr >= 0){ const ci = St[vr].findIndex(c => str(c).replace(/\s/g, '') === '양식버전') + 1;
    if (toNum(St[vr][ci]) !== SHEET_FMT) await writeCells(id, [{range: `'설정'!${colL(ci)}${vr + 1}`, values: [[SHEET_FMT]]}], tok); }
  else { const ver = upFreeCells(St, ['양식 버전', SHEET_FMT]); if (!ver) throw new Error("'설정' 시트에 양식 버전을 적을 칸이 없어요"); await writeCells(id, [ver], tok); }
}
// 양식 2 → 3: 같은 파일에서 바꿔요(데이터 칸은 그대로라 복사하지 않아요). 공유 중인 시트도 그대로(권한 변화 없음)
async function sheetUpInPlace(f, tok, step = () => {}){
  const M = JSON.parse(JSON.stringify(S.years[f.year]));
  upLock.add(f.id);
  try {
    step(1); await up3Apply(f.id, tok, true);
    step(2); const N = await gDownload({id: f.id, mime: MIME_SHEET, name: f.name}, tok);
    if ((N.fmt || 1) !== SHEET_FMT) throw new Error('새 양식으로 바뀌지 않았어요');
    if (!upSame(M, N)) console.warn('sheet up3: 데이터가 그새 바뀌었어요(다른 기기·시트에서 고침)');
    step(3);
    return {y: f.year, name: f.name, inPlace: true};
  } finally { upLock.delete(f.id); }
}
// 예전 데이터(M)와 복사본(N)이 같은지: 자산 이름·잔액, 달마다 가계부 항목·예산·세부분류, 거래, 반복 거래
function upSame(M, N){
  const J = x => JSON.stringify(x);
  const as = Y => (Y.assets || []).map(a => [a.big, a.mid, a.small, a.v]);
  if (J(as(M)) !== J(as(N))) return false;
  for (let m = 1; m <= 12; m++){
    const bs = Y => (Y.budget?.[m] || []).map(i => [i.kind, i.name, i.amt, i.bud ?? null, (i.subs || []).join(',')]);
    const ts = Y => (Y.tx?.[m] || []).map(t => [t.id, t.d, t.kind, t.name, t.sub || '', t.amt, t.skip ? 1 : 0]).sort((a, z) => String(a[0]).localeCompare(String(z[0])));
    const rs = Y => (Y.reps?.[m] || []).map(r => [r.d, r.kind, r.name, r.amt]);
    if (J(bs(M)) !== J(bs(N)) || J(ts(M)) !== J(ts(N)) || J(rs(M)) !== J(rs(N))) return false;
  }
  return true;
}
async function sheetUp(f, tok, step = () => {}){
  // 옮기는 동안 앱에서 고친 값이 비교에 섞이지 않게, 시작할 때의 데이터를 따로 떠 둬요 (12/2 · 예전에는 그때마다 옮기기가 실패했어요)
  const M = JSON.parse(JSON.stringify(S.years[f.year]));
  // 공유: 사람(user)에게 준 권한만 새 파일에 그대로 다시 줘요. 링크 공개·도메인·그룹 공유는 옮기지 않아요(범위를 넓히지 않게)
  const pj = await (await upDrive(`${upEnc(f.id)}/permissions?fields=permissions(type,role,emailAddress)`, {cache: 'no-store'}, tok)).json();
  const others = (pj.permissions || []).filter(p => p.role !== 'owner');
  if (others.some(p => p.type !== 'user' || !p.emailAddress || !['writer', 'reader', 'commenter'].includes(p.role))) return null;
  const meta = await (await upDrive(`${upEnc(f.id)}?fields=name,parents,appProperties,modifiedTime`, {cache: 'no-store'}, tok)).json();
  const name = String(meta.name || f.name || `가계부_${f.year}`).slice(0, 180);
  const oldId = f.id;   // 옮기면 f.id가 새 파일로 바뀌어요 → 잠금은 처음 id로 풀어야 해요 (12/2: 예전에는 예전 파일 잠금이 남아 앱을 다시 켤 때까지 저장이 멈췄어요)
  upLock.add(oldId);
  let nf = null, switched = false;
  try {
    step(1);
    // 1) 복사
    nf = await (await upDrive(`${upEnc(f.id)}/copy?fields=id,name,mimeType`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name, ...(Array.isArray(meta.parents) ? {parents: meta.parents} : {})})}, tok)).json();
    if (!nf?.id || !FILE_ID_RE.test(nf.id)) throw new Error('시트를 복사하지 못했어요');
    upLock.add(nf.id);
    LS.set('upJob', {y: f.year, old: f.id, nf: nf.id, name, phase: 'copy'});   // 앱이 꺼지면 다음에 열 때 정리해요(upRecover)
    // 2) 양식 버전 · 투자 원금 표
    const [St, A] = await readRanges(nf.id, [`'설정'!A1:H10`, `'자산관리'!A1:O600`], tok);
    const ver = upFreeCells(St, ['양식 버전', SHEET_FMT]); if (!ver) throw new Error("'설정' 시트에 양식 버전을 적을 칸이 없어요");
    const L = locateAsset(A); if (!L || !L.ins) throw new Error("'자산관리' 시트에서 '대분류' 머리글을 찾지 못했어요");
    if (locatePrin(A)) throw new Error('이미 원금 표가 있어요');
    const PT = A.length + 2, months = Array.from({length: 12}, (_, i) => `${i + 1}월`);
    const rows = [['투자 원금', '', '', '증권사 앱의 매입금액(원금)을 매월 말 적어요. 빈 달은 지난달 원금을 써요.'], ['대분류', '중분류', '소분류', ...months],
      ...L.rows.map(r => prinRefs(r.row)), ['▲ 원금 표 끝 (앱이 관리해요)']];
    await writeCells(nf.id, [ver, {range: `'자산관리'!A${PT}:O${PT + rows.length - 1}`, values: rows.map(r => [...r, ...Array(15 - r.length).fill('')])}], tok, 'USER_ENTERED');
    await up3Apply(nf.id, tok, true);   // 양식 3: 사용 방법 시트 · 설정 정리 · 중분류 합계 표 없앰
    // 3) 앱 표시(숨긴 항목·홈 분류)
    // 공유한 시트면 이름표(n.)·연결 표시(j.)·다음 해 초대(x.)도 옮겨요. 일회용 초대 코드(i.)는 예전 파일에만 두어요(그 링크로 들어오면 예전 파일 → 새 파일로 따라와요)
    const keep = others.length ? /^((hb|ha|mh)\d|[nj]\.[A-Za-z0-9]{6}|x\.[A-Za-z0-9]{6}|nx\.\d{4})$/ : /^(hb|ha|mh)\d$/;
    const props = Object.fromEntries(Object.entries(meta.appProperties || {}).filter(([k, v]) => keep.test(k) && typeof v === 'string' && v.length <= 124));
    if (Object.keys(props).length) await setProps([{id: nf.id}], props, tok);
    step(2);
    // 4) 확인: 원금 표가 위 표 줄마다 있는지, 다시 받아 읽은 데이터가 예전과 같은지
    const [A2] = await readRanges(nf.id, [`'자산관리'!A1:P600`], tok), P2 = locatePrin(A2), L2 = locateAsset(A2);
    if (!P2 || !L2 || P2.rows.length !== L2.rows.length || P2.rows.some((p, i) => p.big !== L2.rows[i].big || p.mid !== L2.rows[i].mid || p.small !== L2.rows[i].small))
      throw new Error('원금 표가 위 표와 맞지 않아요');
    const N = await gDownload({id: nf.id, mime: MIME_SHEET, name}, tok);
    if ((N.fmt || 1) !== SHEET_FMT || N.year !== f.year || !upSame(M, N)) throw new Error('옮긴 시트의 데이터가 예전 시트와 달라요');
    step(3);
    // 4-2) 같은 사람에게 같은 권한으로 다시 공유 (하나라도 실패하면 옮기지 않아요)
    for (const p of others){
      const q = new URLSearchParams({sendNotificationEmail: 'false', fields: 'id'});
      await upDrive(`${upEnc(nf.id)}/permissions?` + q, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'user', role: p.role, emailAddress: p.emailAddress})}, tok);
    }
    // 4-3) 복사한 뒤 예전 파일이 바뀌었으면(다른 기기·공유한 사람·시트에서 직접 고침) 그 내용이 새 파일에 없어요 → 옮기지 않고 다음에 다시 (12/2)
    const now = await (await upDrive(`${upEnc(f.id)}?fields=modifiedTime`, {cache: 'no-store'}, tok)).json();
    if ((now.modifiedTime || null) !== (meta.modifiedTime || null)) throw new Error('옮기는 동안 예전 시트가 바뀌었어요. 다음에 다시 옮겨요');
    // 5) 연결 바꾸기 (저장 대기 중인 입력도 새 파일로)
    const old = {id: f.id, name};
    f.id = nf.id; f.name = nf.name || name; delete f.mod; delete f.path; gSave(); switched = true;
    LS.set('upJob', {y: f.year, old: old.id, nf: nf.id, name, phase: 'switched'});
    for (const o of S.queue) if (o.fileId === old.id) o.fileId = nf.id;
    if (typeof saveQueue === 'function') saveQueue();
    // 6) 예전 파일: 예전 앱은 읽기만, 다른 기기의 새 앱은 새 파일로 (실패해도 새 파일은 그대로 써요)
    if (await upMarkOld(old.id, nf.id, name, f.year, tok)) LS.set('upJob', null);
    return {y: f.year, name: f.name, old: `${name} (이전 양식)`};
  } catch(e){
    if (nf?.id && !switched) try { await upDrive(upEnc(nf.id), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({trashed: true})}, tok); LS.set('upJob', null); } catch(_){}
    throw e;
  } finally { upLock.delete(oldId); if (nf?.id) upLock.delete(nf.id); }
}
// 예전 파일 표시: '설정'에 양식 버전 2·새 양식 파일, 이름 끝 '(이전 양식)', 작년 시트의 '다음 해 시트' 표시도 새 파일로. 다 됐으면 true
async function upMarkOld(oldId, nfId, name, year, tok){
  try {
    const [St0] = await readRanges(oldId, [`'설정'!A1:H10`], tok);
    const done = (St0 || []).some(r => (r || []).some((c, i) => str(c) === '새 양식 파일' && str((r || [])[i + 1]) === nfId));
    if (!done){ const mark = upFreeCells(St0, ['양식 버전', SHEET_FMT, '새 양식 파일', nfId]); if (mark) await writeCells(oldId, [mark], tok); }
    await upDrive(upEnc(oldId), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: `${name} (이전 양식)`.slice(0, 200)})}, tok);
    const prev = S.gfiles.find(g => g.year === year - 1 && !isJoinedFile(g.id));   // 작년 시트의 '다음 해 시트' 표시도 새 파일로
    if (prev && typeof nyProps === 'function'){ const pp = await nyProps(prev.id, tok); if (pp?.appProperties?.['nx.' + year] === oldId) await setProps([prev], {['nx.' + year]: nfId}, tok); }
    return true;
  } catch(e){ console.warn('sheet up mark', e?.message); return false; }
}
// 옮기다 앱이 꺼졌으면(12/2): 연결을 바꾸기 전이면 남은 복사본을 휴지통으로, 바꾼 뒤면 예전 파일 표시를 마저 해요
async function upRecover(tok){
  const j = LS.get('upJob', null); if (!j || !FILE_ID_RE.test(j.old || '') || !FILE_ID_RE.test(j.nf || '')) { if (j) LS.set('upJob', null); return; }
  try {
    const linked = S.gfiles.some(g => g.id === j.nf);
    if (j.phase === 'copy' && !linked){
      await upDrive(upEnc(j.nf), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({trashed: true})}, tok);
      LS.set('upJob', null);
    } else if (await upMarkOld(j.old, j.nf, String(j.name || '').slice(0, 180) || `가계부_${j.y}`, j.y, tok)) LS.set('upJob', null);
  } catch(e){ if (e?.status === 404) LS.set('upJob', null); console.warn('sheet up recover', e?.message); }
}
// 로딩창(12/2): 앱을 열자마자 띄워요. 최신 내용 받기 → 복사 → 확인 → 연결, '앱을 끄지 마세요'
const UP_STEPS = ['최신 내용을 받는 중', '시트를 복사하는 중', '옮긴 내용을 확인하는 중', '새 시트로 연결하는 중'];
const UP_STEPS_IN = ['최신 내용을 받는 중', '시트 구성을 바꾸는 중', '바뀐 내용을 확인하는 중', '마무리하는 중'];   // 양식 2 → 3 (같은 파일)
function upBusyShow(n, inPlace = false){
  const L = inPlace ? UP_STEPS_IN : UP_STEPS;
  busy('시트를 새 양식으로 바꾸는 중이에요', `${L[n - 1]} (${n}/${L.length})`);
  const box = $('#busy .box'); if (!box) return;
  let bar = box.querySelector('.up-bar');
  if (!bar){ box.insertAdjacentHTML('beforeend', `<div class="up-bar" aria-hidden="true">${'<i></i>'.repeat(UP_STEPS.length)}</div><div class="up-warn">끝날 때까지 앱을 끄지 마세요</div>`); bar = box.querySelector('.up-bar'); }
  bar.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < n));
}
function upBusyHide(){ if (!$('#busy .up-bar')) return; $('#busy .up-bar').remove(); $('#busy .up-warn')?.remove(); busy(); }   // 다른 로딩창은 건드리지 않아요
// 앱을 열 때: 옮길 구버전 시트(기기에 받아 둔 데이터 기준)가 있으면 로딩창을 먼저 띄우고, 그 안에서 저장 대기 → 동기화 → 옮기기 (main.js)
const upLaunchNeeded = () => S.meta.source === 'google' && navigator.onLine && (typeof gReady !== 'function' || gReady()) && upTargets().some(f => !upTried.has(f.id));
let upLaunching = false;
async function upLaunch(){
  upLaunching = true; upBusyShow(1);
  try {
    if (S.queue.length) await flushQueue(false);
    await syncGoogle(false);
    if (typeof metaLoad === 'function') await metaLoad();   // 홈 분류 칸을 채울 때 쓰는 앱 홈 분류를 최신으로
  } catch(e){ console.warn('sheet up launch', e?.message); }
  finally { upLaunching = false; }
  try { await sheetUpAuto(true); } finally { upBusyHide(); }
}
// 동기화 뒤에도 불러요(새로 연결한 시트 등). 로그인 창은 띄우지 않아요. launch: 앱을 열 때 로딩창 안에서
async function sheetUpAuto(launch = false){
  if (upBusy || upLaunching || S.meta.source !== 'google' || !navigator.onLine || (typeof gReady === 'function' && !gReady())) return;
  const todo = upTargets().filter(f => !upTried.has(f.id));
  if (!todo.length){   // 옮길 시트가 없어도, 지난번에 옮기다 꺼진 일이 있으면 정리만 해요
    if (LS.get('upJob', null)){ upBusy = true; try { const tok = await gToken(false); if (tok) await upRecover(tok); } catch(e){} finally { upBusy = false; } }
    return;
  }
  upBusy = true; const done = []; let failed = 0;
  try {
    const tok = await gToken(false); if (!tok) return;
    await upRecover(tok);
    for (const f of todo){
      if (S.queue.some(o => o.fileId === f.id)) continue;   // 저장 대기 중인 입력이 있으면 저장된 뒤에
      upTried.add(f.id);
      let shown = false;
      const inPlace = (S.years[f.year]?.fmt || 1) >= 2, run = inPlace ? sheetUpInPlace : sheetUp;
      try { const r = await run(f, tok, n => { shown = true; upBusyShow(n + 1, inPlace); }); if (r) done.push(r); }
      catch(e){ console.warn('sheet up', f.year, e?.message); if (shown) failed++; }
      finally { if (shown && !launch) upBusyHide(); }
    }
  } catch(e){ console.warn('sheet up', e?.message); }
  finally { upBusy = false; if (!launch) upBusyHide(); }
  if (failed && !done.length) toast('새 양식으로 바꾸지 못했어요. 지금 시트를 그대로 써요');
  if (!done.length && S.queue.length) flushQueue(false);   // 옮기지 못했어도 미뤄 둔 저장은 이어서 해요 (12/2)
  if (done.length){
    await syncGoogle(false);
    toast(done.length === 1 ? `${done[0].y}년 시트를 새 양식으로 바꿨어요` : `시트 ${done.length}개를 새 양식으로 바꿨어요`);
    if (S.queue.length) flushQueue(false);
  }
}

/* ───────── 월 시트 요약 수식 고치기 (12/3 QA S2-1) ─────────
   예전 요약(총 수입·고정비·변동비·저축)은 '항목별 합계' 표(목록에 있는 항목만)를 더해서, 거래 내역에 목록에 없는 이름이 있으면
   달력에는 잡히는데 총 지출에서는 빠졌어요. 같은 달 달력 칸 수식(거래 내역 기준 SUMIFS)에서 범위를 가져와
   요약을 거래 내역 구분별 SUMIF로 바꿔요. 데이터 칸은 건드리지 않고, 이미 바꾼 달은 건너뛰어요(여러 번 해도 같음).
   고칠 게 있을 때만 로딩창을 보여 줘요. 공유받은 시트도 편집 권한이 있으면 고쳐요(시트만 쓰는 사람도 같은 합계를 보게). */
const SUMFIX_KINDS = [['A6', '수입'], ['B6', '고정비'], ['C6', '변동비'], ['E6', '저축']];
const sumFixDone = new Set();
let sumFixBusy = false;
// 한 달치: 요약 A6:E6 수식과 달력 수식(10~25행)을 보고 고칠 칸 목록을 돌려줘요 (없으면 [])
function sumFixCells(title, F){
  const cell = (a1) => { const c = a1.charCodeAt(0) - 65, r = +a1.slice(1) - 1; return str((F[r] || [])[c]); };
  const old = SUMFIX_KINDS.filter(([a1]) => /^=SUMIF\(\$A\$\d+:\$A\$\d+,/i.test(cell(a1)));
  if (!old.length) return [];
  let rng = null;
  for (const row of F) for (const v of row || []){ const m = /SUMIFS\((\$[A-Z]+\$\d+:\$[A-Z]+\$\d+),\$[A-Z]+\$\d+:\$[A-Z]+\$\d+,[^,]+,(\$[A-Z]+\$\d+:\$[A-Z]+\$\d+),"수입"\)/.exec(str(v)); if (m){ rng = {amt: m[1], kind: m[2]}; break; } }
  if (!rng) return [];
  return old.map(([a1, kind]) => ({range: `${qs(title)}!${a1}`, values: [[`=SUMIF(${rng.kind},"${kind}",${rng.amt})`]]}));
}
async function sumFixAuto(){
  if (sumFixBusy || S.meta.source !== 'google' || !navigator.onLine || (typeof gReady === 'function' && !gReady())) return;
  const files = S.gfiles.filter(f => f.year && (f.mime || MIME_SHEET) === MIME_SHEET && !f.gone && !f.newer && !f.ro && !sumFixDone.has(f.id) && !LS.get('sumfix:' + f.id, false));
  if (!files.length) return;
  sumFixBusy = true; let shown = false;
  try {
    const tok = await gToken(false); if (!tok) return;
    for (const f of files){
      if (upLock.has(f.id)) continue;
      sumFixDone.add(f.id);
      try {
        const meta = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${f.id}?fields=${encodeURIComponent('sheets.properties.title')}`, {cache: 'no-store'}, tok)).json();
        const names = new Set((meta.sheets || []).map(x => x.properties.title));
        const ms = Array.from({length: 12}, (_, i) => i + 1).filter(m => names.has(m + '월')), q = new URLSearchParams({valueRenderOption: 'FORMULA'});
        if (!ms.length){ LS.set('sumfix:' + f.id, true); continue; }
        ms.forEach(m => q.append('ranges', `${qs(m + '월')}!A6:G26`));
        const j = await (await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${f.id}/values:batchGet?${q}`, {cache: 'no-store'}, tok)).json();
        const data = (j.valueRanges || []).flatMap((v, i) => { const F = [[], [], [], [], [], ...(v.values || [])]; return sumFixCells(ms[i] + '월', F); });
        if (data.length){
          if (!shown){ shown = true; busy('시트 요약 수식을 고치는 중이에요'); }
          await writeCells(f.id, data, tok, 'USER_ENTERED');
        }
        LS.set('sumfix:' + f.id, true);
      } catch(e){ console.warn('sum fix', f.year, e?.message); }
    }
  } catch(e){ console.warn('sum fix', e?.message); }
  finally { sumFixBusy = false; if (shown){ busy(); toast('시트 요약 수식을 고쳤어요'); } }
}
