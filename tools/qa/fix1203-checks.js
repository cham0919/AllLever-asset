// 12/3 고친 것 점검(갤럭시 테스트에서 찾은 것): 새로고침은 늘 새로 받기 · 드라이브 이름 반영 · 금액 1조 상한 · 달성한 목표 문구
//   · 연결 해제 확인 한 문장 · 잔액 화면 긴 이름 말줄임 · 시트 옮길 때 숫자만 규칙·서식 맞추기 · 템플릿 서식·조건부 서식
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1203-checks.js
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 412, height: 915}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await p.evaluate(async () => { await xlsxReady(); const ys = {}; for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'demo'}); render(); });

  // 1) 금액 상한: 1조 이상은 받지 않아요
  const w = await p.evaluate(() => [parseWon('999,999,999,999'), parseWon('1,000,000,000,000'), parseWon('99999억'), parseWon('-5')]);
  if (w[0] !== 999999999999 || !Number.isNaN(w[1]) || !Number.isNaN(w[2]) || w[3] !== -5) P('금액 상한 ' + JSON.stringify(w)); else OK('금액: 999,999,999,999원까지 받고 1조 원 이상은 숫자로 보지 않음');
  const inp = await p.evaluate(async () => { document.body.insertAdjacentHTML('beforeend', '<input id="qaW">'); const i = $('#qaW'); bindWon(i);
    i.value = '99999999999999999999'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 50)); const v = i.value; i.remove(); return [v, parseWon(v)]; });
  if (inp[1] !== 999999999999) P('금액 칸 자릿수 ' + JSON.stringify(inp)); else OK(`금액 칸에 20자리를 넣으면 12자리(${inp[0]})로 잘리고 안내`);

  // 2) 새로고침: 수정 시각이 같아도 직접 누르면 새로 받고, 드라이브 이름을 목록에 반영
  const dl = await p.evaluate(async () => {
    const f = {id: 'F1', name: '가계부_2026 (이전 양식)', year: 2026, mod: 'T1'}; S.meta.source = 'google'; S.gfiles = [f];
    const g0 = window.gFetch; let exported = 0;
    window.gFetch = async url => { if (url.includes('/export')) { exported++; return {arrayBuffer: async () => new ArrayBuffer(4)}; }
      return {json: async () => ({capabilities: {canEdit: true}, trashed: false, modifiedTime: 'T1', name: '가계부_2026'})}; };
    const r = [];
    try { const m = await gDownload(f, 'tok'); r.push(!!m.__cached, exported, f.name); } catch(e){ r.push('err ' + e.message); }
    syncGoogle.fresh = true; try { await gDownload(f, 'tok'); } catch(e){} syncGoogle.fresh = false; r.push(exported);
    window.gFetch = g0; S.gfiles = []; S.meta.source = 'demo'; return r; });
  if (dl[0] !== true || dl[1] !== 0 || dl[2] !== '가계부_2026' || dl[3] !== 1) P('새로고침·이름 ' + JSON.stringify(dl));
  else OK('자동 동기화는 수정 시각이 같으면 건너뛰고, 새로고침을 누르면 새로 받음 · 드라이브 이름(가계부_2026)으로 목록 이름 갱신');

  // 3) 이미 달성한 목표: '달성 예상' 대신 달성한 달
  const gl = await p.evaluate(async () => { S.goal.target = 1e7; go('analysis'); render(); await new Promise(r => setTimeout(r, 400));
    const a = document.querySelector('.gwhen')?.textContent || ''; go('home'); render(); await new Promise(r => setTimeout(r, 300));
    const h = document.querySelector('.hgoal .hg-row span')?.textContent || ''; S.goal.target = 1e8; return [a, h]; });
  if (!/\d+년 \d+월 달성$/.test(gl[0]) || /예상/.test(gl[0]) || !/^\d+년 \d+월 달성$/.test(gl[1])) P('달성 문구 ' + JSON.stringify(gl)); else OK(`이미 달성한 목표: 목표 탭 '${gl[0]}', 홈 '${gl[1]}'`);

  // 4) 연결 해제 확인 창: 한 문장
  const dg = await p.evaluate(async () => { S.gfiles = [{id: 'F9', name: '가계부_2028', year: 2028}]; const t = gRemove(0); await new Promise(r => setTimeout(r, 200));
    const box = document.querySelector('.dlg, .dialog, [role="dialog"]'); const txt = box ? box.innerText : document.body.innerText.slice(-200);
    document.querySelector('.dlg .cancel, [data-k="cancel"], .dlg button')?.click(); S.gfiles = []; return txt; });
  const sentences = (dg.match(/[요다]\?|[요다]\./g) || []).length;
  if (!/'가계부_2028' 연결을 해제할까요\?/.test(dg) || sentences !== 1) P('해제 확인 ' + JSON.stringify(dg)); else OK("연결 해제 확인 창: \"'가계부_2028' 연결을 해제할까요?\" 한 문장");

  // 5) 잔액 화면: 긴 이름은 한 줄 말줄임, 순자산 카드는 한 줄
  const lay = await p.evaluate(async () => { const Y = S.years[2026]; Y.assets.push({big: '유동자산', mid: '저축', small: '아주아주아주아주아주긴이름의항목입니다정말로길어요끝', v: Array(12).fill(null), p: Array(12).fill(null)});
    const src = S.meta.source; S.meta.source = 'local'; S.year = 2026; editAssetMonth(3); await new Promise(r => setTimeout(r, 400));
    const an = [...document.querySelectorAll('#ed .fr.bre .an')].find(e => e.textContent.includes('아주아주')), cs = getComputedStyle(an), r1 = an.getBoundingClientRect();
    const v = getComputedStyle(document.querySelector('#ed .btop2 .v'));
    const out = {ws: cs.whiteSpace, ov: cs.textOverflow, h: Math.round(r1.height), vws: v.whiteSpace}; Y.assets.pop(); editAssetMonth.state = null; closeEd(); S.meta.source = src; return out; });
  if (lay.ws !== 'nowrap' || lay.ov !== 'ellipsis' || lay.h > 44 || lay.vws !== 'nowrap') P('잔액 화면 ' + JSON.stringify(lay)); else OK(`잔액 화면: 긴 항목명 한 줄 말줄임(높이 ${lay.h}px), 순자산 카드 한 줄 고정`);

  // 6) 시트 옮길 때(양식 2 → 3): 숫자만 규칙·쉼표 서식·서식 맞추기·조건부 서식 요청
  const fr = await p.evaluate(() => {
    const R = up3FmtReqs(7, 8, 20, 35, 40), k = R.map(q => Object.keys(q)[0]);
    const cf = R.filter(q => q.addConditionalFormatRule).map(q => [q.addConditionalFormatRule.rule.ranges[0].startRowIndex, q.addConditionalFormatRule.rule.booleanRule.condition.values[0].userEnteredValue]);
    return {k, cf, cp: R.find(q => q.copyPaste)?.copyPaste, num: UP3_NUM_RULE.condition.type}; });
  if (fr.k.filter(x => x === 'addConditionalFormatRule').length !== 3 || fr.cp?.source.startRowIndex !== 8 || fr.cp.destination.startRowIndex !== 9 || fr.cp.destination.endRowIndex !== 20
    || fr.cf[0][1] !== '=AND($C9<>"",LEFT($A9,1)<>"▲")' || fr.cf[1][1] !== '=AND($C36<>"",LEFT($A36,1)<>"▲")' || fr.num !== 'NUMBER_BETWEEN') P('서식 맞추기 요청 ' + JSON.stringify(fr));
  else OK('옮길 때: 첫 자산 줄 서식을 나머지 줄에 복사, 원금 표·▲ 줄 글꼴 맞춤, 조건부 서식 3개(줄 번호 맞음), 잔액·원금 칸 숫자만');

  // 7) 앱이 자산 줄을 넣을 때: 첫 자산 줄 서식 복사 요청
  const ins = await p.evaluate(async () => { const calls = [], g0 = window.gFetch; sheetIds.Q = {'자산관리': 7};
    window.gFetch = async (url, opt = {}) => { calls.push(opt.body ? JSON.parse(opt.body) : null); return {json: async () => ({})}; };
    await insertRow('Q', '자산관리', 21, 'tok', 9); window.gFetch = g0; delete sheetIds.Q; return calls[0]?.requests.map(q => Object.keys(q)[0]).join(); });
  if (ins !== 'insertDimension,copyPaste') P('줄 넣기 서식 ' + ins); else OK('앱이 자산·원금 줄을 넣으면 첫 줄 서식을 복사(머리글·▲ 서식을 이어받지 않음)');

  // 8) 템플릿: ▲ 줄 글꼴·숫자 서식, 조건부 서식, 숫자만 규칙, 붙여넣기 안내
  const py = execFileSync('python3', ['-c', `
import openpyxl
wb = openpyxl.load_workbook('template.xlsx'); aw = wb['자산관리']
rows = [r for r in range(1, 80) if str(aw.cell(r, 1).value or '').startswith('▲')]
up = [(aw.cell(r, 1).font.sz, aw.cell(r, 6).font.name, aw.cell(r, 6).font.sz, aw.cell(r, 6).number_format) for r in rows]
cf = [str(rg.sqref) for rg in aw.conditional_formatting]
dv = [str(d.sqref) for d in aw.data_validations.dataValidation if d.type == 'decimal']
g = [str(c.value) for row in wb['사용 방법'].iter_rows() for c in row if c.value]
print(len(rows), up, cf, dv, any('값만 붙여넣기' in x for x in g))
`], {cwd: process.cwd()}).toString().trim();
  if (!/^2 /.test(py) || !/맑은 고딕', 10/.test(py) || (py.match(/'[A-P]\d+:[A-P]\d+'/g) || []).length < 3 || !/True$/.test(py)) P('템플릿 ' + py); else OK('템플릿: ▲ 줄 2개 글꼴 10·숫자 서식, 조건부 서식 3개, 잔액·원금 숫자만 규칙, 사용 방법에 붙여넣기 안내 · ' + py.slice(0, 120));
  const gv = await p.evaluate(() => [UP3_GUIDE_VER, up3GuideText().some(r => r.join(' ').includes('값만 붙여넣기'))]);
  if (gv[0] !== '안내 4' || !gv[1]) P('안내 판 ' + gv); else OK("사용 방법 판 '안내 4'(이미 꾸민 시트도 다시 씀), 붙여넣기 안내 줄");

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  OKS.forEach(m => console.log('✓ ' + m)); PR.forEach(m => console.log('✗ ' + m));
  console.log(PR.length ? `\n${PR.length}개 문제` : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
