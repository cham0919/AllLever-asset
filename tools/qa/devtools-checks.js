// 테스트 도구(js/dev-tools.js) 점검: 모든 상황을 열어 보고
//  1) 페이지 오류가 없고 상황마다 기대한 화면·문구가 나오는지
//  2) 진짜 저장값(localStorage)이 하나도 안 바뀌는지 (테스트 중에는 메모리에만 써야 해요)
//  3) 구글·서버·다른 사이트로 나간 요청이 하나도 없는지
//  4) '테스트 끝내기'(다시 열기) 뒤 원래 데이터 그대로인지
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/devtools-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}), p = await ctx.newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m), out = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('기본 확인 창: ' + d.message()); d.accept(); });
  p.on('request', r => { const u = new URL(r.url()); if (u.origin !== 'http://localhost:8811') out.push(u.origin + u.pathname); });
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  await p.goto('http://localhost:8811/index.html'); await wait(900);
  // 진짜 데이터: 예시 파일을 '앱만 사용하기'로 저장해 둔 상태 + 테스트 모드 켬
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; }
    finishOb(); setYears(ys, {source: 'local'}); LS.set('rtxDev', true); });
  await p.goto('http://localhost:8811/index.html?r=' + Date.now()); await wait(900);
  const snap = () => ev(() => { const o = {}; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  // 설정에 '테스트 도구'가 보이고 화면이 열려요
  const ui = await ev(async () => { openSheet(); await new Promise(r => setTimeout(r, 300)); const row = $('#devRow'); row?.click(); await new Promise(r => setTimeout(r, 300));
    return {row: !!row && !row.hidden, page: !!document.querySelector('.spage.on[data-page="dev"]'), n: document.querySelectorAll('[data-dev]').length}; });
  await wait(500); const before = await snap(); out.length = 0;   // 테스트 도구 화면까지 연 뒤의 진짜 저장값
  if (!ui.row || !ui.page || ui.n < 20) P('테스트 도구 화면 ' + JSON.stringify(ui)); else OK(`설정 › 테스트 도구: 상황 ${ui.n}개`);
  // 상황마다 열고, 보이는 글자로 확인 [키, 기대 글자(정규식), 확인 뒤 닫기]
  const CASES = [
    ['shareList', /partner\.test@example\.com|파트너/],
    ['shareInvite', /partner\.test@example\.com/],
    ['shareJoin', /보낸 사람[\s\S]*파트너/],
    ['shareCut', /공유가 끊겼어요/],
    ['pShared', /공유돼 있어서 저장을 멈췄어요|저장 안 됨|대기/],
    ['pOwnerAlone', /연결을 해제했어요/],
    ['pJoinEnd', /만 이어서 써요/],
    ['accountDel', /계정을 삭제할까요/],
    ['loginExpired', /로그인이 만료됐어요/],
    ['offline', /오프라인/],
    ['sheetNewer', /새 양식 시트라 앱을 업데이트/],
    ['sheetRo', /보기 전용/],
    ['sheetGone', /휴지통|찾을 수 없/],
    ['conflict', /시트 값이 바뀌었어요/],
    ['saveFail', /항목을 찾지 못했어요|저장 안 됨/],
    ['dDec', /다음 해|2027|가계부/],
    ['dNew', /./],
    ['dReal', /실제 날짜/],
    ['budgetOver', /예산을 넘었어요/],
    ['noticeNew', /./],
    ['onboard', /시작/],
  ];
  for (const [k, re] of CASES){ console.error('…', k);
    await p.goto('http://localhost:8811/index.html?c=' + k); await wait(800);   // 상황마다 새로 열어요(앞 상황의 열린 화면·뒤로 가기 기록이 섞이지 않게)
    await ev(async k => { document.querySelectorAll('.toast').forEach(t => t.textContent = ''); devRun(k); }, k);
    await wait(k === 'accountDel' ? 400 : 900);
    let txt = await ev(() => [...document.querySelectorAll('.toast, .dlg-bg, #sheet .spage.on, #ed.on, .rtx-layer, #status, main')].map(e => e.innerText).join('\n'));
    if (k === 'accountDel'){ await ev(() => document.querySelector('.dlg-bg .dlg-o')?.click()); await wait(1500); txt += '\n' + await ev(() => [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' ')); }
    if (!re.test(txt)) P(`${k}: 기대한 화면이 안 보여요 ` + txt.replace(/\s+/g, ' ').slice(0, 160)); else OK(`${k}`);
    await ev(() => { document.querySelectorAll('.dlg-bg').forEach(d => { const c = d.querySelector('.dlg-c'); (c && c.offsetParent && c.textContent.trim() ? c : d.querySelector('.dlg-o'))?.click(); });  });
    await wait(300);
  }
  // 한 번 연 채로 여러 상황을 이어서: 계정 삭제(데이터가 비워짐) 뒤에도 다음 상황이 처음 상태에서 시작해요
  await p.goto('http://localhost:8811/index.html?seq=1'); await wait(800);
  await ev(() => { devRun('accountDel'); }); await wait(400); await ev(() => document.querySelector('.dlg-bg .dlg-o')?.click()); await wait(1500);
  await ev(() => { devRun('shareList'); }); await wait(900);
  const seq = await ev(() => ({t: document.querySelector('#sheet .spage.on')?.innerText || '', years: Object.keys(S.yAll || {}).length}));
  if (!/partner\.test@example\.com/.test(seq.t) || seq.years !== 2) P('이어서 연 상황이 처음 상태가 아님 ' + JSON.stringify(seq).slice(0, 200)); else OK('상황을 이어서 열어도 매번 처음 상태에서 시작(계정 삭제 → 공유 화면)');
  const bar = await ev(() => !!$('#devBar')); if (!bar) P('테스트 중 표시가 없어요'); else OK("'테스트 중 · 끝내기' 표시");
  const after = await snap(), changed = Object.keys({...before, ...after}).filter(k => before[k] !== after[k]);
  if (changed.length) P('진짜 저장값이 바뀌었어요: ' + changed.join(', ')); else OK(`진짜 저장값 ${Object.keys(before).length}개 그대로`);
  if (out.length) P('밖으로 나간 요청: ' + [...new Set(out)].join(', ')); else OK('구글·서버·다른 사이트로 나간 요청 0건');
  await p.goto('http://localhost:8811/index.html?r=' + Date.now()); await wait(900);
  const back = await ev(() => ({src: S.meta.source, years: Object.keys(S.yAll || {}).length, gf: S.gfiles.length, ob: S.ob.step, bar: !!$('#devBar')}));
  if (back.src !== 'local' || back.years !== 2 || back.gf || back.ob !== 'done' || back.bar) P('다시 연 뒤 원래대로 아님 ' + JSON.stringify(back)); else OK('다시 열면 원래 데이터 그대로(앱만 사용 · 2개 연도 · 구글 연결 없음)');
  if (errs.length) P('페이지 오류 ' + [...new Set(errs)].join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
