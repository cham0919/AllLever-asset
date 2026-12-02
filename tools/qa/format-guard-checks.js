// 새 양식 시트 보호 점검: 이 앱보다 새 양식(설정 '양식 버전' 또는 자산관리 '투자 원금' 표)이면 읽기만 하고 시트를 고치지 않는지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/format-guard-checks.js [새 양식 xlsx 경로]
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 800}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  // 12/2: 이 앱은 양식 3까지 고쳐요. '더 새 양식'은 양식 4 시트(tools/qa/fixtures/sheet-v4.xlsx = 템플릿의 양식 버전만 4)로 흉내 내요
  const v2 = fs.readFileSync(process.argv[2] || 'tools/qa/fixtures/sheet-v4.xlsx'), v1 = fs.readFileSync('demo.xlsx');
  let mode = 'v2'; const writes = [];
  await p.route('https://www.googleapis.com/**', r => {
    const u = r.request().url();
    if (u.includes('/export') || u.includes('alt=media')) return r.fulfill({status: 200, contentType: 'application/octet-stream', body: mode === 'v2' ? v2 : v1});
    if (u.includes('/drive/v3/files/')) return r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({capabilities: {canEdit: true}, trashed: false, modifiedTime: 't-' + mode + Date.now()})});
    return r.fulfill({status: 200, contentType: 'application/json', body: '{}'});
  });
  await p.route('https://sheets.googleapis.com/**', r => {
    const u = r.request().url(), m = r.request().method();
    if (m !== 'GET'){ writes.push(u); return r.fulfill({status: 200, contentType: 'application/json', body: '{}'}); }
    if (u.includes('values:batchGet') && decodeURIComponent(u).includes("'설정'!A1:H20"))
      return r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({valueRanges: [{values: [['기준 연도', 2026, '양식 버전', mode === 'v2' ? 4 : 3]]}, {values: [['대분류']]}]})});
    return r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({valueRanges: [{values: []}]})});
  });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  // 1) 양식 판단
  const f = await p.evaluate(async () => { await xlsxReady();
    const get = async u => parseWorkbook(await (await fetch(u)).arrayBuffer()).fmt;
    return {demo: await get('demo.xlsx'), tpl: await get('template.xlsx'), v2: await get('tools/qa/fixtures/sheet-v4.xlsx'),
      noMark: sheetFmt([['기준 연도', 2026]], [['대분류'], ['투자 원금']]), v1rows: sheetFmt([['기준 연도', 2026]], [['대분류'], ['요약']]), max: SHEET_FMT}; });
  if (f.demo !== 2 || f.tpl !== 3 || f.v2 !== 4 || f.noMark !== 2 || f.v1rows !== 1 || f.max !== 3) P('양식 판단 ' + JSON.stringify(f)); else OK('양식 판단: 지금 템플릿 = 3, 예시 = 2, 더 새 양식 = 4, 양식 버전 칸을 지워도 투자 원금 표로 2');
  // 2) 새 양식 시트를 받으면: 입력 막힘 + 안내 + 목록 표시
  await p.evaluate(async () => { S.gfiles = [{id: 'f1', name: 'v2', mime: MIME_SHEET}]; gSave(); gToken = async () => 'tok'; S.guser = 'qa@example.com'; await syncGoogle(false); });
  await p.waitForTimeout(800);
  const a = await p.evaluate(() => ({newer: S.gfiles[0].newer, year: S.gfiles[0].year, can: canEdit(2026), note: editNote(2026), seen: LS.get('newerSeen', []), toast: document.querySelector('.toast')?.textContent || '', list: document.getElementById('gList')?.innerHTML || ''}));
  if (!a.newer || a.can || !a.note.includes('새 양식') || !a.seen.includes('f1') || !a.list.includes('앱 업데이트 필요')) P('새 양식 받기 ' + JSON.stringify(a).slice(0, 400)); else OK(`새 양식 시트: 입력 막힘("${a.note}"), 시트 목록에 '앱 업데이트 필요', 안내는 한 번`);
  // 3) 반복 거래 자동 입력도 안 함
  const q0 = await p.evaluate(() => { applyReps(); return S.queue.length; }); if (q0) P('새 양식인데 반복 거래를 대기열에 넣음 ' + q0); else OK('새 양식이면 반복 거래 자동 입력도 안 함');
  // 4) 저장 직전 확인: 옛 양식으로 알던 시트가 그새 새 양식이 됐으면 쓰지 않음
  writes.length = 0;
  const c = await p.evaluate(async () => { const f = S.gfiles[0]; f.newer = false; gSave();
    S.queue = [{t: 'tx', y: 2026, m: 1, fileId: 'f1', act: 'set', tx: {id: 'qa1', d: 1, kind: '변동비', name: '생활비', amt: 1000}}]; saveQueue();
    await flushQueue(false); return {err: S.queue[0]?.err, newer: f.newer, want: NEWER_ERR}; });
  if (c.err !== c.want || !c.newer || writes.length) P('저장 직전 확인 ' + JSON.stringify(c) + ' writes ' + writes.length); else OK('저장 직전에 새 양식으로 바뀐 걸 알면 쓰지 않고 대기열에 "앱 업데이트 필요"로 남김');
  // 5) 지금 양식 시트는 그대로 저장 단계로 감
  mode = 'v1'; writes.length = 0;
  const d = await p.evaluate(async () => { const f = S.gfiles[0]; f.newer = false; f.mod = null; gSave(); S.queue.forEach(o => delete o.err); saveQueue();
    await flushQueue(false); return {err: S.queue[0]?.err || null, left: S.queue.length, want: NEWER_ERR}; });
  if (d.err === d.want) P('지금 양식인데 막음 ' + JSON.stringify(d)); else OK(`지금 양식 시트는 막지 않음 (저장 시도 ${writes.length}번)`);
  await p.evaluate(async () => { await syncGoogle(false); }); await p.waitForTimeout(500);
  const e = await p.evaluate(() => ({newer: S.gfiles[0].newer, can: canEdit(2026)}));
  if (e.newer || !e.can) P('지금 양식으로 다시 받으면 풀려야 함 ' + JSON.stringify(e)); else OK('지금 양식 시트를 다시 받으면 입력 가능');
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
