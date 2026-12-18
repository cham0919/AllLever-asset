// 시트 양식 2(투자 원금) 점검 — 구글 API는 가짜(함수 바꿔 끼우기)로 흉내 내요
//  1) 새 템플릿·백업 엑셀: 양식 2로 읽히고, 원금 표가 항목에 붙어요(내보내기 → 다시 읽기)
//  2) 원금 방식 계산: 저축(현금·원금 증가·빚 갚기) + 투자 수익·시세 = 순자산 변화
//  3) 원금 저장: 원금 표의 맞는 칸에 쓰고, 줄이 없으면 ▲ 위에 줄을 넣어요 · 이전 양식 시트면 저장하지 않아요
//  4) 양식 1 → 2 옮기기: 복사 → 원금 표·양식 버전 → 확인 → 연결 바꾸기 → 예전 파일 이름·표시
//     데이터가 다르면 복사본을 휴지통으로 보내고 예전 파일을 그대로 써요 · 공유한 시트는 옮기지 않아요
//  5) 다른 기기: 예전 파일의 '새 양식 파일'을 보고 새 파일로 연결을 바꿔요 · 예전 파일은 고치지 않아요
//  6) 잔액 입력 화면: 금융투자 항목에만 원금 줄, 이전 양식 시트면 안내 한 줄
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/sheetup-checks.js
'use strict';
const UP3_TXT_ST = "이 파일의 기준 연도예요. 양식 버전 칸은 지우지 마세요.", UP3_TXT_MON = "오른쪽 '거래 내역'에 적으면 요약·달력·항목별 합계가 자동으로 계산돼요.", UP3_TXT_H6 = '오늘 날짜 기준으로 자동으로 바뀌어요.';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 360, height: 780}, serviceWorkers: 'block'})).newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 2, 28, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  await ev(() => { globalThis.__flush = flushQueue; globalThis.__sync = syncGoogle; globalThis.__upAuto = sheetUpAuto;
    // 진짜 구글 로그인·뒤 작업이 끼어들지 않게 막아요
    globalThis.gToken = async () => null; globalThis.nextYearAuto = async () => {}; globalThis.sheetUpAuto = async () => {}; globalThis.metaLoad = async () => {}; globalThis.newerNotice = () => {}; globalThis.shareWatch = async () => {}; globalThis.shareGone = () => []; });

  // ── 1) 템플릿·백업 엑셀 ──
  const t1 = await ev(async () => { await xlsxReady(); const T = parseWorkbook(await (await fetch('template.xlsx', {cache: 'no-store'})).arrayBuffer());
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    const a = md.assets.find(x => x.small === '주식계좌1'); a.p = Array(12).fill(null); a.p[0] = 70e6; a.p[2] = 72e6;
    setYears({2026: md}, {source: 'local'}); setYear(2026);
    const {wb} = exportYear(2026), out = XLSX.write(wb, {type: 'array', bookType: 'xlsx'}), R = parseWorkbook(out);
    const ra = R.assets.find(x => x.small === '주식계좌1'), other = R.assets.filter((x, i) => x.small !== '주식계좌1' && JSON.stringify(x.p || null) !== JSON.stringify(md.assets[i].p || null));   // 예시의 다른 원금은 그대로
    return {tfmt: T.fmt, tAssets: T.assets.length, rfmt: R.fmt, rp: ra.p, other: other.length, sameV: JSON.stringify(R.assets.map(x => x.v)) === JSON.stringify(md.assets.map(x => x.v))}; });
  if (t1.tfmt !== 3 || !t1.tAssets) P('템플릿 양식 ' + JSON.stringify(t1)); else OK(`새 템플릿은 양식 3 (자산 ${t1.tAssets}줄)`);
  if (t1.rfmt !== 3 || t1.rp?.[0] !== 70e6 || t1.rp?.[2] !== 72e6 || t1.rp?.[1] != null || t1.other || !t1.sameV) P('백업 엑셀 원금 ' + JSON.stringify(t1)); else OK('백업 엑셀(이 기기 저장): 양식 3, 원금 표 내보내기 → 다시 읽기 그대로');

  // ── 2) 원금 방식 계산 ──
  const c2 = await ev(() => {
    const Y = S.years[2026], A = n => Y.assets.find(x => x.small === n);
    Y.assets.forEach(a => { delete a.p; a.v = Array(12).fill(null); });
    const set = (n, v1, v2) => { const a = A(n); a.v[0] = v1; a.v[1] = v2; };
    set('현금', 1000, 1300);                 // 현금 +300 → 저축
    set('주식계좌1', 10000, 11500); A('주식계좌1').p = [9000, 10000, ...Array(10).fill(null)];   // 원금 +1000 저축, 수익 +500
    set('주식계좌2', 5000, 5400);            // 원금 없음 → 시세 +400
    const house = Y.assets.find(x => homeGroupOf(x) === 'estate'); house.v[0] = 50000; house.v[1] = 52000;   // 부동산 +2000 → 시세
    const loan = Y.assets.find(x => x.big === '부채'); loan.v[0] = 3000; loan.v[1] = 2800;          // 빚 −200 → 저축 +200
    const f = flowOf(2), an = analysis(2);
    const ledger = (() => { const s = S.meta.source; S.meta.source = 'google'; Y.fmt = 1; const r = flowOf(2); S.meta.source = s; Y.fmt = 2; return r; })();
    return {f, an: {saving: an.saving, other: an.other, mode: an.mode}, ledger: ledger.mode};
  });
  const want = {save: 300 + 1000 + 200, dNet: 300 + 1500 + 400 + 2000 + 200};
  if (c2.f.save !== want.save || c2.f.dNet !== want.dNet || c2.f.gain !== want.dNet - want.save || c2.an.mode !== 'prin' || c2.ledger !== 'ledger') P('원금 방식 계산 ' + JSON.stringify(c2));
  else OK(`원금 방식: 저축 ${c2.f.save}(현금 300 + 원금 1000 + 빚 갚기 200) + 투자 수익·시세 ${c2.f.gain} = 순자산 변화 ${c2.f.dNet} · 이전 양식 시트는 가계부 방식`);

  // ── 3) 원금 저장 (가짜 시트) ──
  const c3 = await ev(async () => {
    const keep = {gToken, readRanges, writeCells, insertRow, sheetIdOf, gFetch};
    const prinHdr = ['대분류', '중분류', '소분류', ...Array.from({length: 12}, (_, i) => `${i + 1}월`)];
    let A = [['자산관리'], [], ['대분류', '중분류', '소분류', ...prinHdr.slice(3)], ['유동자산', '투자', '주식계좌1', 10000], ['유동자산', '투자', '새계좌'], ['▲ 항목 추가 시 이 행 위에 행 삽입'], [],
      ['투자 원금'], prinHdr, ['유동자산', '투자', '주식계좌1', 9000], ['▲ 원금 표 끝']];
    const writes = [], inserts = [];
    try {
      S.meta.source = 'google'; S.gfiles = [{id: 'F2026xxxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; S.years[2026].fmt = 2;
      globalThis.gToken = async () => 'tok'; globalThis.sheetIdOf = async () => 1;
      globalThis.readRanges = async (id, R) => R.map(() => A.map(r => [...r]));
      globalThis.insertRow = async (id, t, row) => { inserts.push(row); A.splice(row - 1, 0, []); };
      globalThis.writeCells = async (id, data, tok, input) => { for (const d of data){ writes.push({...d, input}); const m = /!([A-Z])(\d+)/.exec(d.range), c = m[1].charCodeAt(0) - 65, r = +m[2] - 1;
        d.values[0].forEach((v, j) => { const mm = /^=(?:IFERROR\()?IF\(\$([A-D])(\d+)=/.exec(String(v)); A[r][c + j] = mm ? A[+mm[2] - 1][mm[1].charCodeAt(0) - 65] : v; }); } };
      S.queue = [{t: 'p', y: 2026, m: 2, big: '유동자산', mid: '투자', small: '주식계좌1', idx: 0, v: 9500, o: null, fileId: S.gfiles[0].id},
                 {t: 'p', y: 2026, m: 3, big: '유동자산', mid: '투자', small: '새계좌', idx: 0, v: 300, o: null, fileId: S.gfiles[0].id}];
      await __flush(false);
      const r1 = A.findIndex(r => r[0] === '투자 원금');
      return {q: S.queue.length, writes, inserts, rows: A.slice(r1 + 2).map(r => r.slice(0, 6))};
    } finally { Object.assign(globalThis, keep); }
  });
  const pr = c3.rows;
  if (c3.q || !c3.inserts.length || pr[0][4] !== 9500 || pr[1]?.[2] !== '새계좌' || pr[1]?.[5] !== 300 || !String(pr[2]?.[0]).startsWith('▲')
      || !c3.writes.some(w => w.input === 'USER_ENTERED' && /IF\(\$A5=/.test(JSON.stringify(w.values)))) P('원금 저장 ' + JSON.stringify(c3));
  else OK('원금 저장: 주식계좌1 2월 칸에 9,500 · 표에 없던 새계좌는 ▲ 위에 수식 줄(=IF($A5…))을 넣고 3월 칸에 300');
  const c3b = await ev(async () => {
    const keep = {gToken, readRanges, writeCells};
    try { globalThis.gToken = async () => 'tok'; const A = [['대분류', '중분류', '소분류', '1월', '2월'], ['유동자산', '투자', '주식계좌1', 1], ['▲']];
      globalThis.readRanges = async (id, R) => R.map(() => A); let w = 0; globalThis.writeCells = async (id, data) => { if (data.length) w++; };
      S.queue = [{t: 'p', y: 2026, m: 2, big: '유동자산', mid: '투자', small: '주식계좌1', idx: 0, v: 1, o: null, fileId: S.gfiles[0].id}];
      await __flush(false); const e = S.queue[0]?.err; S.queue = []; return {e, w}; }
    finally { Object.assign(globalThis, keep); }
  });
  if (!/이전 양식/.test(c3b.e || '') || c3b.w) P('이전 양식 시트 원금 저장 ' + JSON.stringify(c3b)); else OK('이전 양식 시트에는 원금을 쓰지 않아요: ' + c3b.e);

  // ── 4) 양식 1 → 2 옮기기 ──
  const run4 = async (mode) => ev(async (mode) => {
    const keep = {gToken, readRanges, writeCells, upDrive, setProps, gDownload, nyProps, gFetch};
    const store = {}, calls = [];
    const mo = Array.from({length: 12}, (_, i) => `${i + 1}월`);
    const v1 = () => ({sheets: ['월별추이', '자산관리', '1월', '설정'],
      St: [['설정 · 항목 관리'], [], [], ['기준 연도', 2026], [], ['가계부 항목', '', '', '', '자산 분류', '', '', '', '사용 방법'], ['구분(1차)', '항목(2차)', '', '', '대분류', '중분류', '소분류', '', '1) …'], ['수입', '월급', '', '', '유동자산', '저축', '현금']],
      A: [['자산관리'], [], ['대분류', '중분류', '소분류', ...mo], ['유동자산', '저축', '현금', 100], ['유동자산', '투자', '주식계좌1', 200], ['▲ 항목 추가 시 이 행 위에 행 삽입'], [], ['요약', '', '', ...mo], ['유동자산 합계'], ['비유동자산 합계'],
        [], ['대분류', '중분류', '', ...mo], ['유동자산', '저축', '', 100], ['유동자산', '투자', '', 200], ['중분류를 새로 만들었다면 이 표에도 한 줄 추가하세요 (대분류·중분류만 적으면 자동 합산).']]});
    store['OLD2026xxxxxxxxxxxxxxxx'] = v1();
    const evalF = (sh, v) => { const mm = /^=(?:IFERROR\()?IF\(\$([A-D])(\d+)=/.exec(String(v)); return mm ? (sh[+mm[2] - 1] || [])[mm[1].charCodeAt(0) - 65] : v; };
    try {
      S.meta.source = 'google'; S.queue = [];
      const M = S.years[2026]; M.fmt = 1; delete M.movedTo; M.assets = [{big: '유동자산', mid: '저축', small: '현금', v: [100, ...Array(11).fill(null)]}, {big: '유동자산', mid: '투자', small: '주식계좌1', v: [200, ...Array(11).fill(null)]}];
      S.gfiles = [{id: 'OLD2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}];
      const B0 = JSON.parse(JSON.stringify(M));   // 시트(예전 파일)에 있는 데이터
      globalThis.gToken = async () => 'tok';
      globalThis.upDrive = async (path, opt = {}) => { calls.push([path, opt.method || 'GET', opt.body || '']);
        const id = decodeURIComponent(path.split(/[/?]/)[0]);
        const json = x => ({json: async () => x});
        if (/\/permissions\?fields/.test(path)) return json({permissions: mode === 'shared' ? [{role: 'owner', type: 'user', emailAddress: 'me@x.com'}, {role: 'writer', type: 'user', emailAddress: 'b@x.com'}] : mode === 'link' ? [{role: 'owner', type: 'user'}, {role: 'reader', type: 'anyone'}] : [{role: 'owner', type: 'user'}]});
        if (/\/permissions\?/.test(path)) return json({id: 'perm1'});
        if (/\/copy/.test(path)){ const nid = 'NEW2026xxxxxxxxxxxxxxxx'; store[nid] = JSON.parse(JSON.stringify(store[id])); return json({id: nid, name: JSON.parse(opt.body).name, mimeType: MIME_SHEET}); }
        if (/fields=modifiedTime$/.test(path)) return json(mode === 'moved' ? {modifiedTime: '2026-12-02T06:00:01Z'} : {modifiedTime: '2026-12-02T06:00:00Z'});
        if (/appProperties/.test(path)) return json({modifiedTime: '2026-12-02T06:00:00Z', name: '가계부_2026', parents: ['FOLDERxxxxxxxx'], appProperties: {ha0: 'abc123', 'x.zzz': 'nope', 'n.Ab12Cd': '민지', 'i.codeAAAAAAAAAAAAAAAA': 'tag'}});
        return json({});
      };
      globalThis.setProps = async (files, props) => { calls.push(['props', files.map(f => f.id).join(), JSON.stringify(props)]); };
      globalThis.nyProps = async () => null;
      globalThis.gFetch = async (url, opt = {}) => { const id = (url.match(/spreadsheets\/([^/:?]+)/) || [])[1], st = store[id], json = x => ({json: async () => x});
        if (!opt.method) return json({sheets: st.sheets.map((t, i) => ({properties: {sheetId: 100 + ['월별추이', '자산관리', '1월', '설정'].indexOf(t), title: t, index: i, gridProperties: {rowCount: 1000, columnCount: 26}}}))});
        for (const q of JSON.parse(opt.body).requests){ calls.push(['up3', id, Object.keys(q)[0]]);
          if (q.addSheet) st.sheets.splice(q.addSheet.properties.index, 0, q.addSheet.properties.title);
          if (q.deleteDimension) st.A.splice(q.deleteDimension.range.startIndex, q.deleteDimension.range.endIndex - q.deleteDimension.range.startIndex);
          if (q.updateCells?.range) for (let r = q.updateCells.range.startRowIndex; r < Math.min(st.St.length, q.updateCells.range.endRowIndex); r++) st.St[r] = (st.St[r] || []).slice(0, q.updateCells.range.startColumnIndex);
          if (q.updateCells?.start && q.updateCells.start.sheetId === 103){ const {rowIndex: r, columnIndex: c} = q.updateCells.start; while (st.St[r].length < c) st.St[r].push(''); st.St[r][c] = q.updateCells.rows[0].values[0].userEnteredValue.stringValue; } }
        return json({}); };
      globalThis.readRanges = async (id, R) => R.map(r => /설정/.test(r) ? store[id].St : store[id].A).map(x => x.map(r => [...r]));
      globalThis.writeCells = async (id, data) => { if (mode === 'edit') M.assets[0].v[0] = 555;   // 옮기는 중 사용자가 앱에서 잔액을 고침(화면 데이터만 바뀌고 저장은 대기)
        for (const d of data){ const sh = /설정/.test(d.range) ? store[id].St : store[id].A, m = /!([A-Z])(\d+)/.exec(d.range), c = m[1].charCodeAt(0) - 65, r0 = +m[2] - 1;
        d.values.forEach((row, i) => { while (sh.length <= r0 + i) sh.push([]); row.forEach((v, j) => { sh[r0 + i][c + j] = evalF(sh, v); }); }); } };
      globalThis.gDownload = async f => { const s = store[f.id], N = JSON.parse(JSON.stringify(B0)); N.fmt = sheetFmt(s.St, s.A); if (mode === 'diff') N.assets[0].v[0] = 999; return N; };
      const f = S.gfiles[0]; let err = null, r = null; const steps = []; LS.set('upJob', null);
      try { r = await sheetUp(f, 'tok', n => steps.push(n)); } catch(e){ err = e.message; }
      const nw = store['NEW2026xxxxxxxxxxxxxxxx'], old = store['OLD2026xxxxxxxxxxxxxxxx'];
      return {locks: [...upLock], steps, job: LS.get('upJob', null), err, r, fid: f.id, newSheets: nw?.sheets, newSt6: nw?.St[5], newMid: !!nw && nw.A.some(r => str(r[0]).startsWith('중분류를 새로') || (str(r[0]) === '대분류' && str(r[2]) === '')), newPrinAt: nw ? nw.A.findIndex(r => str(r[0]) === '투자 원금') : -1, oldSt: old.St[3], newSt: nw?.St[3], newA: nw?.A.map(r => r.slice(0, 4)), oldA: old.A.length,
        trashed: calls.some(c => /NEW/.test(c[0]) && /trashed/.test(c[2])), renamed: calls.find(c => /OLD/.test(c[0]) && c[1] === 'PATCH')?.[2] || '',
        props: calls.filter(c => c[0] === 'props').map(c => c[2]), copied: calls.some(c => /\/copy/.test(c[0])), parents: (calls.find(c => /\/copy/.test(c[0])) || [])[2] || '', reshare: calls.filter(c => /NEW.*\/permissions\?/.test(c[0]) && c[1] === 'POST').map(c => [c[0].includes('sendNotificationEmail=false'), c[2]])};
    } finally { Object.assign(globalThis, keep); }
  }, mode);
  const ok4 = await run4('ok');
  const nA = (ok4.newA || []).slice(ok4.newPrinAt);
  if (ok4.err || ok4.fid !== 'NEW2026xxxxxxxxxxxxxxxx' || nA[0]?.[0] !== '투자 원금' || nA[2]?.[2] !== '현금' || nA[3]?.[2] !== '주식계좌1' || !String(nA[4]?.[0]).startsWith('▲') || ok4.newPrinAt !== 11
      || ok4.newSt?.[2] !== '양식 버전' || ok4.newSt?.[3] !== 3 || ok4.trashed || !/이전 양식/.test(ok4.renamed) || !/FOLDER/.test(ok4.parents)) P('양식 옮기기 ' + JSON.stringify(ok4));
  else OK(`양식 1 → 3: 같은 폴더에 복사, 원금 표(현금·주식계좌1 줄) + 양식 버전 3, 연결을 새 파일로, 예전 파일은 이름 '…(이전 양식)'`);
  if (ok4.newSheets?.[0] !== '사용 방법' || ok4.newMid || (ok4.newSt6 || []).some(c => str(c))) P('양식 3 정리 ' + JSON.stringify([ok4.newSheets, ok4.newMid, ok4.newSt6]));
  else OK("양식 3: 맨 앞 '사용 방법' 시트 · 설정 6행부터(가계부 항목·자산 분류·사용 방법 글) 비움 · 중분류 합계 표 없앰 → 원금 표가 요약 아래 한 줄 띄우고(12행)");
  if (JSON.stringify(ok4.oldSt) !== JSON.stringify(['기준 연도', 2026, '양식 버전', 3, '새 양식 파일', 'NEW2026xxxxxxxxxxxxxxxx'])) P('예전 파일 표시 ' + JSON.stringify(ok4.oldSt));
  else OK("예전 파일 '설정'에 '양식 버전 3'(예전 앱은 읽기만) + '새 양식 파일'(다른 기기 새 앱이 따라가요)");
  if (ok4.props.length !== 1 || !/ha0/.test(ok4.props[0]) || /x\.zzz/.test(ok4.props[0])) P('앱 표시 옮기기 ' + JSON.stringify(ok4.props)); else OK('숨긴 항목·홈 분류 표시만 새 파일로 옮겨요(공유 표시는 안 옮김)');
  // 양식 3 요청: 실제 시트 모양(테스트 시트 12/2 확인)으로 · 그래프 교체 · 다시 해도 같은 결과 · 템플릿과 같은 글
  const u3 = await ev(async () => {
    const mo = Array.from({length: 12}, (_, i) => `${i + 1}월`), sid = 77;
    const A = [['2026년 자산관리'], [], [], [], [], [], [], ['대분류', '중분류', '소분류', ...mo], ['유동자산', '저축', '통장'], ['비유동자산', '부동산', '집'], ['▲ 항목 추가 시 이 행 위에 행 삽입'], [], ['요약', '', '', ...mo], ['유동자산 합계'], ['비유동자산 합계'], ['총자산'], ['부채 합계'], ['순자산'],
      [], ['대분류', '중분류', '', ...mo], ['유동자산', '저축', ''], ['비유동자산', '부동산', ''], ['중분류를 새로 만들었다면 이 표에도 한 줄 추가하세요 (대분류·중분류만 적으면 자동 합산).'], [], ['투자 원금'], ['대분류', '중분류', '소분류', ...mo], ['▲ 원금 표 끝']];
    const ser = r => ({series: {sourceRange: {sources: [{sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: 3, endColumnIndex: 15}]}}});
    const meta = {sheets: [{properties: {sheetId: 1, title: '설정', gridProperties: {rowCount: 1000, columnCount: 26}}}, {properties: {sheetId: sid, title: '자산관리', gridProperties: {rowCount: 1000, columnCount: 29}},
      charts: [{chartId: 11, spec: {title: '총자산 · 순자산 · 부채 추이', basicChart: {series: [ser(8), ser(9), ser(15)]}}, position: {overlayPosition: {anchorCell: {sheetId: sid, rowIndex: 7, columnIndex: 16}}}},   // 엉킨 그래프(항목 줄까지)
               {chartId: 12, spec: {title: '자산 구성 변화 (중분류)', basicChart: {series: [ser(20), ser(21)]}}, position: {overlayPosition: {anchorCell: {sheetId: sid, rowIndex: 29, columnIndex: 16}}}}]}]};
    const St = [['설정'], [], [], ['기준 연도', 2026, '양식 버전', 2], [], ['가계부 항목', '', '', '', '자산 분류'], ['구분(1차)', '항목(2차)', '', '', '대분류']];
    const R = up3Requests(meta, St, A), k = R.filter(q => !(!q.addSheet && JSON.stringify(q).includes('"sheetId":7300001'))).map(q => Object.keys(q)[0]);
    const del = R.find(q => q.deleteDimension)?.deleteDimension.range, ads = R.filter(q => q.addChart).map(q => q.addChart.chart), ch = ads[1], rm = R.filter(q => q.deleteEmbeddedObject).map(q => q.deleteEmbeddedObject.objectId);
    // 이미 양식 3이면 아무 요청 없음
    const meta3 = {sheets: [{properties: {sheetId: 9, title: '사용 방법'}}, ...meta.sheets]}, A3 = A.slice(0, 19).concat(A.slice(24)).map(r => { const x = [...r]; if (x.length > 3) x.splice(3, 0, ''); return x; }), St3 = [['설정'], [], [], ['기준 연도', 2026, '양식 버전', 3]];
    const dom = {domains: [{domain: {sourceRange: {sources: [{sheetId: sid, startRowIndex: 7, endRowIndex: 8, startColumnIndex: 3, endColumnIndex: 15}]}}}]};
    // 이미 양식 3: 보조 칸(AA 이름 · AB~AM 1~12월)이 있고 그래프가 보조 칸을 봄
    const H = r => ({series: {sourceRange: {sources: [{sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: 26, endColumnIndex: 39}]}}});
    const hd = {domains: [{domain: {sourceRange: {sources: [{sheetId: sid, startRowIndex: 12, endRowIndex: 13, startColumnIndex: 26, endColumnIndex: 39}]}}}], headerCount: 1};
    const put = (r, v) => { A3[r] = [...(A3[r] || [])]; while (A3[r].length < 26) A3[r].push(''); A3[r].splice(26, 13, ...v); };
    A3[7][3] = '홈 분류'; A3[20][3] = '홈 분류'; while (A3[20].length < 27) A3[20].push(''); A3[20][26] = UP3_PRIN_HELP;   // 양식 3: 홈 분류 칸 · 원금 계산 칸
    put(12, ['그래프용 (앱이 관리해요)', ...mo]); [[13, '유동자산'], [14, '비유동자산'], [15, '총자산'], [16, '부채'], [17, '순자산']].forEach(([r, n]) => put(r, [n, ...Array(12).fill(0)]));
    const goodCharts = [{chartId: 21, spec: {title: '총자산 · 순자산 · 부채 추이', hiddenDimensionStrategy: 'SHOW_ALL', basicChart: {...hd, series: [H(15), H(17), H(16)]}}}, {chartId: 22, spec: {title: '자산 구성 변화', hiddenDimensionStrategy: 'SHOW_ALL', basicChart: {...hd, series: [H(13), H(14)]}}}];
    const again = up3Requests({sheets: meta3.sheets.map(x => x.properties.title === '자산관리' ? {...x, charts: goodCharts} : x)}, St3, A3);
    // 템플릿과 같은 글인지
    await xlsxReady(); const wb = XLSX.read(await (await fetch('template.xlsx', {cache: 'no-store'})).arrayBuffer(), {type: 'array'});
    const g = XLSX.utils.sheet_to_json(wb.Sheets['사용 방법'], {header: 1, defval: null, range: 'A1:C80'}).filter(r => r[1] || r[2]).map(r => [r[1] || '', r[2] || '']);   // B·C열 글
    const UP3_NOTE0 = 'empty';
    const note = !XLSX.utils.sheet_to_json(wb.Sheets['설정'], {header: 1, defval: null}).slice(5).some(r => (r || []).some(c => c != null && c !== '')) ? UP3_NOTE0 : null;
    const rowsOf = n => XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: null}), txOk = rowsOf('설정')[1]?.[0] === UP3_TXT.st[1] && rowsOf('1월')[1]?.[0] === UP3_TXT.mon[1] && rowsOf('자산관리')[5]?.[8] === UP3_TXT.h6[1];
    const hl = R.filter(q => q.updateCells?.start?.columnIndex === 26 && q.updateCells.rows[0].values.length === 13).map(q => [q.updateCells.start.rowIndex, q.updateCells.rows[0].values[0].userEnteredValue.stringValue, q.updateCells.rows[0].values[1].userEnteredValue.formulaValue || q.updateCells.rows[0].values[1].userEnteredValue.stringValue]);
    const hide = R.find(q => q.updateDimensionProperties?.properties?.hiddenByUser)?.updateDimensionProperties.range, app = R.find(q => q.appendDimension)?.appendDimension.length;
    const dm = ads[0]?.spec.basicChart.domains[0].domain.sourceRange.sources[0];
    return {hl, hide: hide && [hide.startIndex, hide.endIndex], app, dm: dm && [dm.startRowIndex, dm.startColumnIndex, dm.endColumnIndex], hc: ads.map(a => a.spec.basicChart.headerCount + a.spec.hiddenDimensionStrategy), k, del, rm, tot: ads[0]?.spec.basicChart.series.map(x => x.series.sourceRange.sources[0].startRowIndex), totPos: ads[0]?.position.overlayPosition.anchorCell.rowIndex, chSeries: ch?.spec.basicChart.series.map(x => x.series.sourceRange.sources[0].startRowIndex), chPos: ch?.position.overlayPosition.anchorCell.rowIndex, again: again.length,
      first: wb.SheetNames[0], sameGuide: JSON.stringify(g) === JSON.stringify(up3GuideText()), note: note === UP3_NOTE0 && txOk};
  });
  if (u3.k.join() !== 'insertDimension,addSheet,unmergeCells,updateCells,deleteEmbeddedObject,deleteEmbeddedObject,appendDimension,updateCells,setDataValidation,updateCells,updateCells,updateCells,setDataValidation,repeatCell,setDataValidation,repeatCell,copyPaste,repeatCell,repeatCell,repeatCell,repeatCell,addConditionalFormatRule,addConditionalFormatRule,addConditionalFormatRule,updateCells,updateCells,updateCells,updateCells,updateCells,updateCells,updateDimensionProperties,deleteDimension,addChart,addChart' || u3.del.startIndex !== 19 || u3.del.endIndex !== 24
      || u3.rm.join() !== '11,12' || u3.chSeries.join() !== '13,14' || u3.chPos !== 29) P('양식 3 요청 ' + JSON.stringify(u3));
  else OK("양식 3 요청: 그래프 지우기 → 중분류 표 20~24행(머리글~안내·빈 줄) 지우기 → 같은 자리에 요약 표(유동·비유동 합계)로 다시 그리기 (테스트 시트에서 실제로 통과)");
  if (u3.tot?.join() !== '15,17,16' || u3.totPos !== 7) P('총자산 그래프 ' + JSON.stringify(u3)); else OK("엉킨 '총자산 · 순자산 · 부채 추이' 그래프(자산 항목 줄까지 그림)는 같은 자리에 총자산·순자산·부채 합계 3줄로만 다시 그려요 (테스트 시트에서 실제로 통과)");
  if (JSON.stringify(u3.hl) !== JSON.stringify([[15, '총자산', '=E16'], [17, '순자산', '=E18'], [16, '부채', '=E17'], [12, '그래프용 (앱이 관리해요)', '1월'], [13, '유동자산', '=E14'], [14, '비유동자산', '=E15']])
      || u3.hide?.join() !== '26,52' || u3.app !== 22 || u3.dm?.join() !== '12,26,39' || u3.hc.join() !== '1SHOW_ALL,1SHOW_ALL') P('그래프 범례 보조 칸 ' + JSON.stringify(u3));
  else OK("그래프 범례 이름: 숨긴 보조 칸(AA 이름 · AB~AM 1~12월은 요약 줄을 따라가는 수식, 가로축은 '요약' 줄 오른쪽)을 그래프가 봐요 · 열이 모자라면 늘림 (테스트 시트에서 실제로 범례 이름 확인 중)");
  if (u3.again !== 0) P('양식 3 두 번 ' + u3.again); else OK('이미 양식 3이고 그래프가 맞게 그려진 시트에는 요청을 보내지 않아요(여러 번 해도 같은 결과)');
  // 홈 분류 칸·요약 10줄 (12/2): 실제 양식 2 시트 모양(테스트 시트 2027, 실제로 적용해 앱 계산과 같은 결과 확인)
  const hm = await ev(() => {
    const mo = Array.from({length: 12}, (_, i) => `${i + 1}월`), sid = 1971751867;
    const AS = [['유동자산','저축','입출금통장'],['유동자산','저축','예적금'],['유동자산','저축','비상금'],['유동자산','투자','주식계좌'],['유동자산','코인','코인'],['비유동자산','부동산','집'],['비유동자산','퇴직금','퇴직연금'],['비유동자산','청약','청약'],['부채','대출','주택담보대출'],['부채','대출','신용대출'],['부채','대출','기타대출']];
    const A = [['2027년 자산관리'], ['매월 말 기준 잔액을 노란 칸에 입력하세요. 부채는 양수로 입력합니다.'], [], ['1월 대비 현재','','','오늘 기준월','-','표시월','-'], ['구분','','','1월','현재 (0월)','증감액','증가율'],
      ['총자산','','','-','-','','',UP3_TXT.h6[0]], ['순자산','','','-','-'], ['대분류','중분류','소분류',...mo], ...AS, ['▲ 항목 추가 시 이 행 위에 행 삽입'], [], ['요약','','',...mo],
      ...['유동자산 합계','비유동자산 합계','총자산','부채 합계','순자산','부채비율 (부채/총자산)','전월 대비 총자산 증감','총자산 증감률','전월 대비 순자산 증감','순자산 증감률 (수익률)','이번 달 저축 (가계부)','저축 외 자산 변동 (투자손익 등)','저축 제외 수익률'].map(x => [x]),
      [], ['대분류','중분류','',...mo], ['유동자산','저축',''], ['유동자산','투자',''], ['비유동자산','부동산',''], ['비유동자산','퇴직금',''], ['비유동자산','청약',''], ['부채','대출',''], ['중분류를 새로 만들었다면 이 표에도 한 줄 추가하세요 (대분류·중분류만 적으면 자동 합산).'], [],
      ['투자 원금','','','증권사 앱의 매입금액(원금)을 매월 말 적어요. 빈 달은 지난달 원금을 써요.'], ['대분류','중분류','소분류',...mo], ...AS, ['▲ 원금 표 끝 (앱이 관리해요)']];
    const merges = [4,5,6,19,21,22,23,24,25,26,27,28,29,30,31,32,33,34].map(r => ({sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: 0, endColumnIndex: 3}));
    const src = r => ({sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: 3, endColumnIndex: 15});
    const charts = [{chartId: 1, spec: {title: '총자산 · 순자산 · 부채 추이', basicChart: {domains: [{domain: {sourceRange: {sources: [src(7)]}}}], series: [24, 26, 25].map(r => ({series: {sourceRange: {sources: [src(r)]}}}))}}, position: {overlayPosition: {anchorCell: {sheetId: sid, rowIndex: 7, columnIndex: 16}}}},
      {chartId: 2, spec: {title: '자산 구성 변화 (중분류)', basicChart: {domains: [{domain: {sourceRange: {sources: [src(7)]}}}], series: [37, 38].map(r => ({series: {sourceRange: {sources: [src(r)]}}}))}}, position: {overlayPosition: {anchorCell: {sheetId: sid, rowIndex: 27, columnIndex: 16}}}}];
    const meta = {sheets: [{properties: {sheetId: sid, title: '자산관리', gridProperties: {rowCount: 1000, columnCount: 29, frozenColumnCount: 3}}, merges, charts}]};
    const home = (big, mid) => ({저축: '현금', 투자: '금융투자', 코인: '없음', 부동산: '부동산', 퇴직금: '금융투자', 청약: '현금'})[mid];
    const R = up3Requests(meta, [], A, {home}), k = R.map(q => Object.keys(q)[0]);
    const cell = q => q.updateCells?.rows?.[0]?.values?.[0]?.userEnteredValue, at = (r, c) => R.filter(q => q.updateCells?.start?.rowIndex === r && q.updateCells.start.columnIndex === c).map(cell).map(v => v?.stringValue ?? v?.formulaValue);
    const D = AS.map((_, i) => at(8 + i, 3)[0] || '').join();
    const sumRow = r => R.find(q => q.updateCells?.start?.rowIndex === r && q.updateCells.start.columnIndex === 0 && q.updateCells.rows[0].values.length === 16)?.updateCells.rows[0].values;
    const g = {a0: 9, a1: 20, p0: 48, p1: 59, dNet: 31, save: 33, gain: 34, net: 27};
    const sumOk = [[32, 'save', '├ 저축 (원금 기준)'], [33, 'gain', '└ 투자 수익·시세'], [34, 'rate', '투자 수익률 (저축 제외)']].every(([r, kk, lab]) => { const v = sumRow(r); return v && v[0].userEnteredValue.stringValue === lab && !v[4].userEnteredValue
      && Array.from({length: 11}, (_, i) => i + 2).every(m => v[3 + m].userEnteredValue.formulaValue === up3SumF(kk, colL(3 + m), colL(2 + m), m, g)); });
    const help = R.filter(q => q.updateCells?.start?.columnIndex === 26 && q.updateCells.rows[0].values.length === 26);
    const helpOk = help.length === 11 && help.every((q, i) => JSON.stringify(q.updateCells.rows[0].values.map(x => x.userEnteredValue ? (x.userEnteredValue.formulaValue ?? x.userEnteredValue.numberValue) : '')) === JSON.stringify(prinHelp(48 + i, 4)));
    const drops = R.filter(q => q.deleteDimension).map(q => q.deleteDimension.range.startIndex + '-' + q.deleteDimension.range.endIndex);
    const merged = R.filter(q => q.mergeCells && q.mergeCells.range.sheetId === sid).map(q => q.mergeCells.range.endColumnIndex);
    const anchors = R.filter(q => q.addChart).map(q => q.addChart.chart.position.overlayPosition.anchorCell.columnIndex);
    // 한 번 더(이미 바꾼 시트): 홈 분류·요약·원금 계산 칸은 다시 쓰지 않아요
    const A2 = A.map(r => { const x = [...r]; if (x.length > 3) x.splice(3, 0, ''); return x; }); A2[7][3] = '홈 분류'; A2[46][3] = '홈 분류'; while (A2[46].length < 27) A2[46].push(''); A2[46][26] = UP3_PRIN_HELP;
    for (let r = 47; r < 58; r++){ while (A2[r].length < 27) A2[r].push(''); A2[r][26] = '=1'; }
    A2[32] = [UP3_SUM.save]; A2[33] = [UP3_SUM.gain]; A2[34] = [UP3_SUM.rate];
    const again = up3Requests({sheets: [{properties: {sheetId: sid, title: '자산관리', gridProperties: {rowCount: 1000, columnCount: 52, frozenColumnCount: 4}}, merges: [], charts: []}]}, [], A2, {home}).map(q => Object.keys(q)[0]).filter(x => x !== 'addChart' && x !== 'updateCells' && x !== 'updateDimensionProperties' && x !== 'deleteDimension');
    const againHome = up3Requests({sheets: [{properties: {sheetId: sid, title: '자산관리', gridProperties: {rowCount: 1000, columnCount: 52}}, merges: [], charts: []}]}, [], A2, {home}).filter(q => (q.updateCells?.start?.columnIndex === 3) || q.updateCells?.rows?.[0]?.values?.length === 16 || q.updateCells?.rows?.[0]?.values?.length === 26).length;
    return {first: k.slice(0, 2).join(), D, sumOk, helpOk, drops, merged: [...new Set(merged)].join(), anchors: anchors.join(), h6: at(5, 8)[0], note: at(2, 0)[0], prinD: (R.find(q => q.updateCells?.start?.rowIndex === 47 && q.updateCells.start.columnIndex === 0)?.updateCells.rows[0].values || []).map(v => v.userEnteredValue?.formulaValue).join('|'), ins: again.includes('insertDimension'), againHome};
  });
  if (hm.first !== 'insertDimension,updateSheetProperties' || hm.D !== '현금,현금,현금,금융투자,없음,부동산,금융투자,현금,,,' || hm.prinD !== ['A', 'B', 'C', 'D'].map(c => `=IFERROR(IF($${c}9="","",$${c}9),"")`).join('|') || hm.merged !== '4' || hm.anchors !== '17,17' || hm.h6 !== UP3_TXT_H6 || !hm.note) P('홈 분류 칸 넣기 ' + JSON.stringify(hm));
  else OK("홈 분류 칸: D열을 먼저 넣고(고정 열 A~D) 항목마다 지금 앱의 홈 분류로 채움(부채는 비움) · 원금 표 A~D열은 위 표를 따라감(위 줄을 지워도 오류 대신 빈 칸) · 이름 칸 병합 A~D · 그래프는 한 칸 오른쪽(R열) · 안내 글 (테스트 시트에서 실제로 통과)");
  if (!hm.sumOk || !hm.helpOk || hm.drops.join() !== '36-45,31-32,29-30,28-29') P('요약 10줄 ' + JSON.stringify(hm));
  else OK("요약: 가계부 저축 3줄 → '├ 저축 (원금 기준)·└ 투자 수익·시세·투자 수익률 (저축 제외)'(템플릿과 같은 수식) · 원금 계산 칸 11줄 · 중분류 표 지운 뒤 겹치는 3줄(총자산 증감·증감률·순자산 증감률)을 아래부터 지움 (테스트 시트에서 저축 2,500,000·1,700,000 = 앱 계산)");
  if (hm.ins || hm.againHome) P('홈 분류 두 번 ' + JSON.stringify(hm)); else OK('이미 바꾼 시트: 열을 다시 넣거나 홈 분류·요약·원금 계산 칸을 다시 쓰지 않아요');
  if (u3.first !== '사용 방법' || !u3.sameGuide || !u3.note) P('템플릿 글 ' + JSON.stringify(u3)); else OK("템플릿과 옮긴 시트의 '사용 방법' 글·설정 안내 문구가 같아요");
  // 안내 문구: 예전 글 그대로면 새 글로(고친 글은 그대로) · 사용 방법 글이 바뀌었으면 새 글로
  const tx = await ev(() => {
    const meta = {sheets: [{properties: {sheetId: 5, title: '사용 방법', gridProperties: {rowCount: 40}}}, {properties: {sheetId: 1, title: '설정'}}, {properties: {sheetId: 2, title: '자산관리'}}, {properties: {sheetId: 31, title: '1월'}}, {properties: {sheetId: 32, title: '2월'}}]};
    const St = [['설정 · 항목 관리'], [UP3_TXT.st[0]]], A = [[], [], [], [], [], ['총자산', '', '', '', '', '', '', '', UP3_TXT.h6[0]]];
    const R = up3Requests(meta, St, A, {guide: [['', '사용 방법'], ['', '예전 글']], mon: {1: UP3_TXT.mon[0], 2: '내가 고친 글'}});
    const vals = R.filter(q => q.updateCells?.rows?.length === 1 && q.updateCells.start).map(q => [q.updateCells.start.sheetId, q.updateCells.start.rowIndex, q.updateCells.start.columnIndex, q.updateCells.rows[0].values[0].userEnteredValue?.stringValue]);
    const g = R.filter(q => q.updateCells && q.updateCells.range?.sheetId === 5 || q.updateCells?.start?.sheetId === 5).length, gRe = R.some(q => q.unmergeCells?.range?.sheetId === 5) && R.some(q => q.updateCells?.start?.sheetId === 5 && q.updateCells.rows[0].values[0].userEnteredValue?.stringValue === UP3_GUIDE_VER)
      && (j => !j.includes('=IMAGE(') && UP3_LINKS.every(([, u]) => j.includes(u)))(JSON.stringify(R));   // 내려받기 링크 3개 · 외부 그림 수식 없음(구글이 허용 전까지 #REF!)
    const same = up3Requests(meta, [['설정'], [UP3_TXT.st[1]]], [[], [], [], [], [], ['', '', '', '', '', '', '', '', UP3_TXT.h6[1]]], {guide: [[UP3_GUIDE_VER]], mon: {1: UP3_TXT.mon[1]}}).length;
    const dv = up3Requests(meta, [['설정'], [UP3_TXT.st[1]], [], [], [], ['가계부 항목'], ['구분(1차)', '항목(2차)'], ['수입', '월급']], [], {guide: [[UP3_GUIDE_VER]]})
      .filter(q => q.setDataValidation).map(q => [q.setDataValidation.range.sheetId, q.setDataValidation.range.startColumnIndex, q.setDataValidation.rule ? 'rule' : 'clear']);
    return {vals: vals.filter(v => v[0] !== 5), g, gRe, same, dv};
  });
  const wantTx = [[1, 0, 0, '설정'], [1, 1, 0, UP3_TXT_ST], [2, 5, 8, UP3_TXT_H6], [31, 1, 0, UP3_TXT_MON]];
  if (JSON.stringify(tx.dv) !== '[[31,1,"clear"],[32,1,"clear"]]') P('설정 목록 없앨 때 월 시트 고르기 목록 ' + JSON.stringify(tx.dv)); else OK("설정의 '가계부 항목' 목록을 없앨 때 월 시트 '항목별 합계' 항목 칸의 고르기 목록(설정 목록을 보던 것)도 같이 없애요");
  if (JSON.stringify(tx.vals) !== JSON.stringify(wantTx) || tx.g !== 2 || !tx.gRe || tx.same !== 0) P('안내 문구 바꾸기 ' + JSON.stringify(tx));
  else OK('안내 문구: 설정 A2·자산관리 H6·월 시트 A2는 예전 글 그대로일 때만 새 글로(직접 고친 2월 글은 그대로) · 사용 방법 시트는 판 표시가 다르면 통째로 다시(내려받기 링크 3개) · 이미 새 글이면 요청 없음');

  // 거래 내역·반복 거래 '항목' 칸 고르기 목록 = 그 달 '항목별 합계' 표(▲ 행까지)
  const pick = await ev(async () => {
    await xlsxReady(); const wb = XLSX.read(await (await fetch('template.xlsx', {cache: 'no-store'})).arrayBuffer(), {type: 'array'});
    const V = XLSX.utils.sheet_to_json(wb.Sheets['3월'], {header: 1, defval: null});
    const meta = {sheets: [{properties: {sheetId: 33, title: '3월'}}]};
    const R = up3Requests(meta, [], [], {monV: {3: V}}).filter(q => q.setDataValidation).map(q => { const d = q.setDataValidation; return [d.range.startRowIndex, d.range.endRowIndex, d.range.startColumnIndex, d.rule.condition.values[0].userEnteredValue, d.rule.strict]; });
    const none = up3Requests(meta, [], [], {}).filter(q => q.setDataValidation).length;
    return {R, none};
  });
  if (JSON.stringify(pick.R) !== JSON.stringify([[27, 127, 10, '=$B$43:$B$56', false], [4, 24, 10, '=$B$43:$B$56', false]]) || pick.none) P('항목 고르기 목록 ' + JSON.stringify(pick));
  else OK("거래 내역(K28:K127)·반복 거래(K5:K24) '항목' 칸: 그 달 '항목별 합계' 표(B43:B56, ▲ 행까지라 행을 넣으면 목록도 늘어남)에서 고르기 · 없는 이름은 경고만 (테스트 시트에서 실제로 통과)");

  // 양식 2 → 3: 같은 파일에서 (복사 없음)
  const ip = await ev(async () => {
    const keep = {gFetch, readRanges, writeCells, gDownload}; const calls = [];
    try {
      const M = S.years[2026]; M.fmt = 2; delete M.movedTo; const base = JSON.parse(JSON.stringify(M));
      globalThis.gFetch = async (url, opt = {}) => { calls.push(opt.method || 'GET'); return {json: async () => opt.method ? {} : {sheets: [{properties: {sheetId: 1, title: '설정', gridProperties: {rowCount: 100, columnCount: 26}}}, {properties: {sheetId: 2, title: '자산관리'}}]}}; };
      globalThis.readRanges = async () => [[['설정'], [], [], ['기준 연도', 2026, '양식 버전', 2]], [['대분류', '중분류', '소분류']]];
      const w = []; globalThis.writeCells = async (id, d) => { w.push(d[0].range + '=' + d[0].values[0][0]); };
      globalThis.gDownload = async () => ({...JSON.parse(JSON.stringify(base)), fmt: 3, year: 2026});
      const steps = []; const f = {id: 'FILE2026xxxxxxxxxxxxxx', name: '가계부_2026', year: 2026};
      const r = await sheetUpInPlace(f, 'tok', n => steps.push(n));
      return {r, steps, w, calls, id: f.id, lock: upLock.has(f.id), left: [...upLock]};
    } finally { Object.assign(globalThis, keep); }
  });
  if (!ip.r?.inPlace || ip.steps.join() !== '1,2,3' || ip.w.join() !== "'설정'!D4=3" || ip.calls.join() !== 'GET,POST' || ip.id !== 'FILE2026xxxxxxxxxxxxxx' || ip.lock) P('양식 2 → 3 ' + JSON.stringify(ip));
  else OK("양식 2 → 3: 복사하지 않고 같은 파일에서 한 번에 바꾸고(구글 요청 1번) 양식 버전 칸만 3으로 · 연결은 그대로");

  if (ok4.locks.length) P('옮긴 뒤 잠금이 남음(저장이 멈춰요) ' + JSON.stringify(ok4.locks)); else OK('옮긴 뒤 저장 잠금이 모두 풀려요(예전 파일·새 파일)');
  const bad = await run4('diff');
  if (!bad.err || bad.fid !== 'OLD2026xxxxxxxxxxxxxxxx' || !bad.trashed || bad.renamed) P('확인 실패 시 ' + JSON.stringify(bad)); else OK('옮긴 데이터가 다르면: 복사본은 휴지통, 예전 파일 그대로 (' + bad.err + ')');
  const sh = await run4('shared');
  if (sh.err || sh.fid !== 'NEW2026xxxxxxxxxxxxxxxx' || sh.reshare.length !== 1 || !sh.reshare[0][0] || !/"role":"writer"/.test(sh.reshare[0][1]) || !/b@x\.com/.test(sh.reshare[0][1])
      || !/n\.Ab12Cd/.test(sh.props[0] || '') || /i\.code/.test(sh.props[0] || '')) P('공유 시트 옮기기 ' + JSON.stringify(sh));
  else OK('내가 공유한 시트도 옮기고, 새 파일을 같은 사람(b@x.com)에게 같은 권한(writer)으로 알림 메일 없이 다시 공유 · 이름표는 옮기고 일회용 초대 코드는 안 옮김');
  if (!/n\.Ab12Cd/.test(ok4.props[0] || '') === false) P('혼자 쓰는 시트에 이름표를 옮김 ' + ok4.props[0]); else OK('혼자 쓰는 시트는 숨김·홈 분류 표시만 옮겨요');
  const ln = await run4('link');
  if (ln.r || ln.copied || ln.fid !== 'OLD2026xxxxxxxxxxxxxxxx') P('링크 공개 시트 ' + JSON.stringify(ln)); else OK('링크 공개·도메인 공유가 있는 시트는 옮기지 않아요(공유 범위를 넓히지 않게)');

  const ed = await run4('edit');
  if (ed.err || ed.fid !== 'NEW2026xxxxxxxxxxxxxxxx' || ed.trashed) P('옮기는 중 앱에서 수정 ' + JSON.stringify(ed)); else OK('옮기는 중에 앱에서 고쳐도: 시작할 때 데이터로 비교해 옮기기는 그대로 끝나요(고친 값은 저장 대기 → 새 파일로)');
  const mv = await run4('moved');
  if (!mv.err || mv.fid !== 'OLD2026xxxxxxxxxxxxxxxx' || !mv.trashed || mv.renamed) P('옮기는 중 예전 파일이 바뀜 ' + JSON.stringify(mv)); else OK('옮기는 중에 예전 파일이 바뀌면(다른 기기·시트 직접 수정): 복사본은 휴지통, 예전 파일 그대로, 다음에 다시 (' + mv.err + ')');

  if (ok4.steps.join() !== '1,2,3' || ok4.job || bad.job || bad.steps.join() !== '1,2') P('로딩 단계·진행 기록 ' + JSON.stringify([ok4.steps, ok4.job, bad.steps, bad.job]));
  else OK('로딩창 단계: 복사(1) → 확인(2) → 연결(3) · 끝나거나 실패하면 진행 기록을 지움');
  // 옮기다 앱이 꺼진 뒤 다음에 열 때 정리 · 로딩창 모양
  const rc = await ev(async () => {
    const keep = {upDrive, readRanges, writeCells, nyProps}; const calls = [], out = {};
    const St = [['설정'], [], [], ['기준 연도', 2026]];
    globalThis.upDrive = async (path, opt = {}) => { calls.push([decodeURIComponent(path.split(/[/?]/)[0]), opt.method || 'GET', opt.body || '']); return {json: async () => ({})}; };
    globalThis.readRanges = async () => [St.map(r => [...r])];
    globalThis.writeCells = async (id, data) => { calls.push([id, 'WRITE', JSON.stringify(data)]); };
    globalThis.nyProps = async () => null;
    try {
      S.gfiles = [{id: 'OLD2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}];
      LS.set('upJob', {y: 2026, old: 'OLD2026xxxxxxxxxxxxxxxx', nf: 'NEW2026xxxxxxxxxxxxxxxx', name: '가계부_2026', phase: 'copy'});
      await upRecover('tok'); out.copy = {calls: calls.splice(0), job: LS.get('upJob', null)};
      S.gfiles = [{id: 'NEW2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}];
      LS.set('upJob', {y: 2026, old: 'OLD2026xxxxxxxxxxxxxxxx', nf: 'NEW2026xxxxxxxxxxxxxxxx', name: '가계부_2026', phase: 'switched'});
      await upRecover('tok'); out.sw = {calls: calls.splice(0), job: LS.get('upJob', null)};
      LS.set('upJob', {y: 2026, old: '../evil', nf: 'NEW2026xxxxxxxxxxxxxxxx', phase: 'copy'}); await upRecover('tok'); out.bad = {calls: calls.splice(0), job: LS.get('upJob', null)};
    } finally { Object.assign(globalThis, keep); }
    upBusyShow(3); const box = $('#busy .box');
    out.ui = {on: $('#busy').classList.contains('on'), t: $('#busyT').textContent, s: $('#busyS').textContent, bar: [...box.querySelectorAll('.up-bar i')].map(i => i.classList.contains('on') ? 1 : 0).join(''), warn: box.querySelector('.up-warn')?.textContent};
    upBusyHide(); out.ui.after = [$('#busy').classList.contains('on'), !!box.querySelector('.up-bar')];
    busy('다른 작업 중이에요'); upBusyHide(); out.ui.other = $('#busy').classList.contains('on'); busy();
    return out; });
  if (rc.copy.job || !rc.copy.calls.some(c => c[0] === 'NEW2026xxxxxxxxxxxxxxxx' && c[1] === 'PATCH' && /trashed/.test(c[2])) || rc.copy.calls.some(c => c[0] === 'OLD2026xxxxxxxxxxxxxxxx'))
    P('꺼진 뒤 정리(복사 중) ' + JSON.stringify(rc.copy));
  else OK('복사 중에 앱이 꺼졌으면: 다음에 열 때 남은 복사본을 휴지통으로(예전 시트는 그대로)');
  const wr = rc.sw.calls.find(c => c[1] === 'WRITE'), rn = rc.sw.calls.find(c => c[0] === 'OLD2026xxxxxxxxxxxxxxxx' && c[1] === 'PATCH');
  if (rc.sw.job || !wr || !/새 양식 파일/.test(wr[2]) || !/NEW2026/.test(wr[2]) || !rn || !/이전 양식/.test(rn[2]) || rc.sw.calls.some(c => /trashed/.test(c[2]))) P('꺼진 뒤 정리(연결 바꾼 뒤) ' + JSON.stringify(rc.sw));
  else OK("연결을 바꾼 뒤 꺼졌으면: 예전 시트에 '새 양식 파일' 표시와 '(이전 양식)' 이름을 마저 남김(다른 기기가 따라오게)");
  if (rc.bad.calls.length || rc.bad.job) P('이상한 진행 기록 ' + JSON.stringify(rc.bad)); else OK('진행 기록의 파일 id가 이상하면 아무 요청 없이 지움');
  const u = rc.ui;
  if (!u.on || u.t !== '시트를 새 양식으로 바꾸는 중이에요' || u.s !== '옮긴 내용을 확인하는 중 (3/4)' || u.bar !== '1110' || u.warn !== '끝날 때까지 앱을 끄지 마세요' || u.after.join() !== 'false,false' || !u.other) P('로딩창 ' + JSON.stringify(u));
  else OK('로딩창: 제목·단계(3/4)·막대 3칸·"끝날 때까지 앱을 끄지 마세요" · 닫으면 막대 제거 · 다른 로딩창은 안 닫음');

  const gen = await ev(async () => {
    const keep = {sheetUp, gToken, upRecover, gReady, syncGoogle, flushQueue, sheetUpAuto}; const tried = [], order = []; globalThis.gReady = () => true; globalThis.sheetUpAuto = __upAuto;
    try {
      S.meta.source = 'google'; S.queue = []; const M = S.years[2026]; M.fmt = 1; delete M.movedTo;
      S.gfiles = [{id: 'OLD2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026}];   // mime 기록이 없는 예전 연결도 대상
      globalThis.gToken = async () => 'tok'; globalThis.upRecover = async () => {};
      globalThis.sheetUp = async (f, tok, step) => { tried.push(f.id); step(1); order.push('up:' + $('#busyS').textContent); throw new Error('실패 흉내'); };
      globalThis.syncGoogle = async () => { order.push('sync:' + $('#busyS').textContent); };
      globalThis.flushQueue = async () => { order.push('flush'); };
      upTried.clear(); const need = upLaunchNeeded();
      await upLaunch(); const a = tried.length, shownAfter = $('#busy').classList.contains('on');
      await __upAuto(); const b = tried.length - a;   // 같은 실행 중 다른 동기화: 다시 안 함
      const needAgain = upLaunchNeeded();
      upTried.clear(); const relaunch = upLaunchNeeded();   // 앱을 다시 열면(기록이 비어요) 바로 다시
      return {need, a, b, needAgain, relaunch, order, shownAfter};
    } finally { Object.assign(globalThis, keep); upTried.clear(); }
  });
  if (!gen.need || gen.a !== 1 || gen.b !== 0 || gen.needAgain || !gen.relaunch || gen.shownAfter || gen.order.join('|') !== 'sync:최신 내용을 받는 중 (1/4)|up:시트를 복사하는 중 (2/4)')
    P('앱 열 때 옮기기 ' + JSON.stringify(gen));
  else OK('앱을 열면: 로딩창부터 띄우고(최신 내용 받기 1/4) 그 안에서 동기화 → 복사(2/4) … · 실패하면 이번 실행 중엔 다시 안 하고, 다시 열면 바로 다시 · mime 기록 없는 예전 연결도 대상');

  // ── 5) 다른 기기: 새 파일로 따라가기 ──
  const c5 = await ev(async () => {
    const keep = {gToken, gDownload, flushQueue}; const got = [];
    try {
      S.meta.source = 'google'; S.queue = [{t: 'a', y: 2026, m: 1, fileId: 'OLD2026xxxxxxxxxxxxxxxx', big: '유동자산', mid: '저축', small: '현금', idx: 0, v: 1, o: null}];
      S.gfiles = [{id: 'OLD2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}];
      const base = JSON.parse(JSON.stringify(S.years[2026]));
      globalThis.gToken = async () => 'tok'; globalThis.flushQueue = async () => {};
      globalThis.gDownload = async f => { got.push(f.id); const N = JSON.parse(JSON.stringify(base)); N.year = 2026;
        if (f.id.startsWith('OLD')){ N.fmt = 2; N.movedTo = 'NEW2026xxxxxxxxxxxxxxxx'; f.ro = true; } else N.fmt = 2; return N; };
      await __sync(false);
      return {got, id: S.gfiles[0].id, ro: !!S.gfiles[0].ro, q: S.queue[0]?.fileId};
    } finally { Object.assign(globalThis, keep); S.queue = []; }
  });
  if (c5.id !== 'NEW2026xxxxxxxxxxxxxxxx' || c5.ro || c5.q !== c5.id || c5.got.join() !== 'OLD2026xxxxxxxxxxxxxxxx,NEW2026xxxxxxxxxxxxxxxx') P('다른 기기 따라가기 ' + JSON.stringify(c5));
  else OK('다른 기기: 예전 파일의 표시를 보고 새 파일로 연결을 바꿔 다시 받아요(저장 대기 입력도 새 파일로)');
  const c5j = await ev(async () => {
    const run = async (open) => { const keep = {gToken, gDownload, flushQueue, gFetch};
      try {
        S.meta.source = 'google'; S.queue = []; S.gfiles = [{id: 'OLD2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; LS.set('sjoinedf', ['OLD2026xxxxxxxxxxxxxxxx']);
        const base = JSON.parse(JSON.stringify(S.years[2026]));
        globalThis.gToken = async () => 'tok'; globalThis.flushQueue = async () => {};
        globalThis.gFetch = async u => ({json: async () => open ? {id: 'NEW2026xxxxxxxxxxxxxxxx', trashed: false} : (() => { throw new Error('404'); })()});
        globalThis.gDownload = async f => { const N = JSON.parse(JSON.stringify(base)); N.year = 2026; N.fmt = 2; if (f.id.startsWith('OLD')){ N.movedTo = 'NEW2026xxxxxxxxxxxxxxxx'; f.ro = true; } return N; };
        await __sync(false);
        return {id: S.gfiles[0].id, ro: !!S.gfiles[0].ro, joined: LS.get('sjoinedf', [])};
      } finally { Object.assign(globalThis, keep); S.queue = []; LS.set('sjoinedf', []); } };
    return {open: await run(true), closed: await run(false)}; });
  if (c5j.open.id !== 'NEW2026xxxxxxxxxxxxxxxx' || c5j.open.joined[0] !== 'NEW2026xxxxxxxxxxxxxxxx' || c5j.closed.id !== 'OLD2026xxxxxxxxxxxxxxxx' || !c5j.closed.ro) P('공유받은 시트 따라가기 ' + JSON.stringify(c5j));
  else OK('공유받은 사람: 새 파일이 나에게 열리면 따라가고(공유받은 표시도 새 파일로), 안 열리면 예전 파일을 읽기만');
  const c5b = await ev(async () => { await xlsxReady(); const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['기준 연도', 2026, '양식 버전', 2, '새 양식 파일', 'NEW2026xxxxxxxxxxxxxxxx']]), '설정');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['대분류', '중분류', '소분류', '1월'], ['유동자산', '저축', '현금', 1], ['▲']]), '자산관리');
    const M = parseWorkbook(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}));
    const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([['기준 연도', 2026, '새 양식 파일', '<script>bad']]), '설정');
    XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([['대분류', '중분류', '소분류', '1월'], ['▲']]), '자산관리');
    return {moved: M.movedTo, fmt: M.fmt, bad: parseWorkbook(XLSX.write(wb2, {type: 'array', bookType: 'xlsx'})).movedTo || null}; });
  if (c5b.moved !== 'NEW2026xxxxxxxxxxxxxxxx' || c5b.fmt !== 2 || c5b.bad) P('새 양식 파일 표시 읽기 ' + JSON.stringify(c5b)); else OK('예전 파일의 새 파일 표시는 파일 id 모양일 때만 따라가요');

  // ── 6) 잔액 입력 화면 ──
  const c6 = await ev(async () => {
    const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; md.fmt = 2;
    globalThis.gToken = async () => null; globalThis.syncGoogle = async () => {}; globalThis.nextYearAuto = async () => {}; globalThis.sheetUpAuto = async () => {}; globalThis.metaLoad = async () => {};
    S.gfiles = [{id: 'NEW2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; S.years = {2026: md}; S.meta.source = 'google'; setYear(2026);
    globalThis.flushQueue = async () => {};
    editAssetMonth.state = null; editAssetMonth(3, '유동자산'); await new Promise(r => setTimeout(r, 200));
    // 12/18: 원금은 목록 줄이 아니라 투자 항목 아래 창 안(holdSheet)
    const prinIn = async () => { document.querySelector('#ed .fr.itap input').click(); await new Promise(r => setTimeout(r, 150)); const has = !!document.querySelector('.hsh #hvPrin'); document.querySelector('.psh-bg')?.remove(); return has; };
    const rows = [...document.querySelectorAll('#ed .fr.itap')].map(r => S.years[2026].assets[+r.dataset.k].small);
    const note = !!document.querySelector('#ed .pnote'), in2 = await prinIn();
    md.fmt = 1; editAssetMonth.state = null; editAssetMonth(3, '유동자산'); await new Promise(r => setTimeout(r, 200));
    const rows1 = (await prinIn()) ? 1 : 0, note1 = document.querySelector('#ed .pnote')?.textContent || ''; md.fmt = 2;
    return {rows: in2 ? rows : [], note, rows1, note1};
  });
  if (c6.rows.join() !== '주식계좌1,주식계좌2,비트코인' || c6.note || c6.rows1 || !c6.note1) P('원금 줄 ' + JSON.stringify(c6)); else OK(`원금은 금융투자 항목 아래 창에만(${c6.rows.join('·')}) · 이전 양식 시트면 "${c6.note1}"`);

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
