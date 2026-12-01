// 은퇴 설계 앱 화면 독립 점검 D(보안): 자산 이름 주입(XSS)·CSP·저장 키·지우기·서비스워커 캐시 목록·생성 HTML 이벤트 속성.
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/retire-app-security.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOTDIR = path.join(__dirname, '..', '..'), URL = 'http://localhost:8811/index.html';
const out = {};
const ST = acc => ({couple: true, by: {me: 1980, sp: 1982}, ra: 60, spend: 300, sal: {me: 6000, sp: 4000}, sev: {me: {m: 'no', unk: true}, sp: {m: 'no', unk: true}},
  nps: 'auto', npsAmt: {me: null, sp: null}, npsY: {me: 20, sp: 20}, npsStart: {m: 'normal', y: 1}, inc: {me: 'wage', sp: 'wage'}, biz: {me: null, sp: null}, ptab: 'me',
  work: false, wk: {me: {on: null, amt: null, to: 65, kind: '근로'}, sp: {on: null, amt: null, to: 65, kind: '근로'}}, saving: 2400, mode: 'grow', acc,
  saveMode: 'set', saveShare: {}, newHold: {}, invest: 'per', hold: [{nm: '', w: 100, r: 6, d: 1.5}], accHold: {}, house: false, houses: [{pub: null, use: 'live'}], region: '대도시', dependent: 'no', planAge: 95,
  asm: {infl: 2, cash: 2, savG: null, houseG: null}});
const PAY = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
async function xss(bypassCSP){
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, bypassCSP}); const p = await ctx.newPage();
  const csp = []; p.on('console', m => { if (/Content Security Policy|Refused/.test(m.text())) csp.push(m.text().slice(0, 160)); });
  await p.goto(URL); await p.waitForTimeout(1000); await p.evaluate(() => loadDemo()); await p.waitForTimeout(1500);
  // 공유받은 시트에서 온 이름이라고 보고 자산 탭 항목 이름을 바꿈
  await p.evaluate(PAY => { const y = Object.keys(S.years).at(-1); S.years[y].assets.forEach((a, i) => { if (a.big !== '부채' && a.mid !== '부동산') a.small = PAY.replace('__xss', '__xss') + '#' + i; }); }, PAY);
  const res = {};
  // 화면마다: 조건 입력의 계좌·명의·연금·원금·계좌별 수익률·저축 나누기·새 돈
  await p.evaluate(`window.__ST = ${ST.toString()}`);
  await p.evaluate(() => { const app = rtxAppData(); const acc = app.acc.map((a, i) => ({...a, k: ['해외주식', 'ISA', 'IRP', '현금', '연금저축', '국내상장 해외ETF'][i % 6]}));
    const st = window.__ST(acc); st.saveShare = {1: 50, cash: 50}; RTX.save({done: true, st}); });
  for (const scr of ['acc', 'owner', 'pensionSrc', 'basis', 'investPer', 'saveTo', 'saveSplit', 'saveBuy', 'review']) {
    console.error('  화면', scr); await p.evaluate(s => { while (RTX.stack.length) rtxPop(); rtxSetupOpen(s); }, scr); await p.waitForTimeout(250);
    if (scr === 'investPer') { const ed = await p.$('.rtx:not([hidden]) [data-ed]'); if (ed) { await ed.click(); await p.waitForTimeout(150); } }
    res[scr] = await p.evaluate(() => ({q: (document.querySelector('.rtx:not([hidden]) .q') || {}).textContent, imgs: document.querySelectorAll('.rtx:not([hidden]) img[src="x"]').length, xss: window.__xss || 0}));
  }
  // 결과·계산 내역·개선하기·레포트에 이름이 나오는지(계좌 종류만 쓰면 안 나옴)
  await p.evaluate(() => { while (RTX.stack.length) rtxPop(); rtxResultOpen(); }); await p.waitForTimeout(6000);
  res.result = await p.evaluate(() => ({imgs: document.querySelectorAll('.rtx img[src="x"]').length, xss: window.__xss || 0}));
  await p.evaluate(() => rtxReportOpen()); await p.waitForTimeout(5000);
  res.report = await p.evaluate(() => ({imgs: document.querySelectorAll('.rtx img[src="x"]').length, xss: window.__xss || 0}));
  // 보유 종목 이름(직접 입력)도: value 속성 깨고 나오는지
  await p.evaluate(() => { while (RTX.stack.length) rtxPop(); const d = RTX.load(); d.st.invest = 'all'; d.st.hold = [{nm: '"><img src=x onerror="window.__xss2=1">', w: 100, r: 6, d: 1.5}]; RTX.save(d); rtxSetupOpen('investAll'); }); await p.waitForTimeout(300);
  res.holdName = await p.evaluate(() => ({imgs: document.querySelectorAll('.rtx:not([hidden]) img[src="x"]').length, xss2: window.__xss2 || 0}));
  // 자산 탭 자체(비교용)
  await p.evaluate(() => { while (RTX.stack.length) rtxPop(); S.tab = 'home'; render(); }); await p.waitForTimeout(400);
  res.assetTab = await p.evaluate(() => ({imgs: document.querySelectorAll('#view img[src="x"]').length}));
  await p.screenshot({path: '/tmp/claude-0/-home-claude/891dc864-20b5-572b-bc92-b200fcad8970/scratchpad/agentqa/xss-' + (bypassCSP ? 'nocsp' : 'csp') + '.png'});
  res.cspMsgs = [...new Set(csp)].slice(0, 3);
  await b.close(); return res;
}
async function storage(){
  const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
  await p.goto(URL); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.setItem('alv.retire', JSON.stringify({old: 1, salary: 7000})));
  await p.reload(); await p.waitForTimeout(800);
  const r = {oldAfterReload: await p.evaluate(() => localStorage.getItem('alv.retire'))};
  await p.evaluate(() => loadDemo()); await p.waitForTimeout(1500);
  await p.evaluate(`window.__ST = ${ST.toString()}`);
  await p.evaluate(() => { const st = window.__ST(rtxAppData().acc.map(a => ({...a, k: a.k || '해외주식'}))); RTX.save({done: true, st, plan: {ra: 60, spend: 3e6, saving: 2.4e7, rate: 6}}); LS.set('retire.hideDock', true); });
  const v = await p.evaluate(() => JSON.parse(localStorage.getItem('alv.retire2')));
  r.retire2Keys = Object.keys(v); r.stKeys = Object.keys(v.st); r.hasMoney = {sal: v.st.sal, accSample: v.st.acc[0]};
  r.hideDock = await p.evaluate(() => localStorage.getItem('alv.retire.hideDock'));
  r.allKeys = await p.evaluate(() => Object.keys(localStorage));
  await p.evaluate(() => rtClearAll());
  r.afterClear = await p.evaluate(() => Object.keys(localStorage).filter(k => /retire/.test(k)));
  // 앱 초기화(restartOb)로 지워지는지
  await p.evaluate(() => { RTX.save({done: true, st: {}}); LS.set('retire.hideDock', true); localStorage.setItem('alv.retire', '{}'); });
  await p.evaluate(() => { window.ask = async () => true; S.meta.source = 'demo'; S.queue = []; restartOb(); }).catch(e => r.restartErr = String(e).slice(0, 200));
  await p.waitForTimeout(800).catch(() => {});
  r.afterRestart = await p.evaluate(() => Object.keys(localStorage).filter(k => /retire/.test(k))).catch(e => 'page: ' + String(e).slice(0, 80));
  await b.close(); return r;
}
async function genHtml(){
  // 모든 은퇴 화면을 열어 생성된 HTML에 on*= 속성·<script>·javascript: 가 있는지
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
  const net = []; p.on('request', r => { if (!r.url().startsWith('http://localhost:8811/')) net.push(r.url()); });
  const workers = []; p.on('worker', w => workers.push(w.url()));
  await p.goto(URL); await p.waitForTimeout(800); await p.evaluate(() => loadDemo()); await p.waitForTimeout(1500);
  await p.evaluate(`window.__ST = ${ST.toString()}`);
  await p.evaluate(() => { const st = window.__ST(rtxAppData().acc.map(a => ({...a, k: a.k || '해외주식'}))); st.saveMode = 'def'; st.invest = 'def'; RTX.save({done: true, st}); rtxResultOpen(); });
  await p.waitForTimeout(6000);
  const scanAll = () => p.evaluate(() => { const bad = []; document.querySelectorAll('.rtx *').forEach(e => { for (const a of e.attributes) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) bad.push(e.tagName + ' ' + a.name); if (e.tagName === 'SCRIPT') bad.push('SCRIPT'); }); return bad; });
  const r = {result: await scanAll()};
  await p.evaluate(() => rtxDetailOpen()); await p.waitForTimeout(2000); r.detail = await scanAll();
  await p.goBack(); await p.waitForTimeout(300);
  await p.evaluate(() => rtxImproveOpen()); await p.waitForTimeout(15000); r.improve = await scanAll();
  await p.goBack(); await p.waitForTimeout(300);
  await p.evaluate(() => rtxReportOpen()); await p.waitForTimeout(4000); r.report = await scanAll();
  await p.goBack(); await p.waitForTimeout(300);
  await p.evaluate(() => rtxSetupOpen('review')); await p.waitForTimeout(300); r.setup = await scanAll();
  r.excelScripts = await p.evaluate(() => [...document.scripts].map(s => s.src).filter(s => /excel/i.test(s)));
  r.net = net; r.workers = workers;
  await b.close(); return r;
}
function swList(){
  const sw = fs.readFileSync(path.join(ROOTDIR, 'sw.js'), 'utf8'), FILES = JSON.parse(sw.match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const html = fs.readFileSync(path.join(ROOTDIR, 'index.html'), 'utf8'), srcs = [...html.matchAll(/<script src="([^"]+)"/g), ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => './' + m[1]);
  const extra = ['./js/retire-worker.js', './vendor/exceljs.min.js'];
  const missing = [...srcs, ...extra].filter(f => !FILES.includes(f)), notFound = FILES.filter(f => f !== './' && !fs.existsSync(path.join(ROOTDIR, f)));
  return {shell: (sw.match(/const SHELL = '([^']+)'/) || [])[1], missing, notFound, files: FILES.length};
}
const step = async (n, f) => { console.error('…', n); const t = setTimeout(() => console.error('멈춤?', n), 90000); try { return await f(); } catch (e) { return {err: String(e).slice(0, 300)}; } finally { clearTimeout(t); } };
(async () => {
  out.sw = swList();
  if (process.env.ONLY_STORAGE) { console.log(JSON.stringify(await storage(), null, 1)); process.exit(0); }
  out.xssWithCSP = await step('xssWithCSP', () => xss(false));
  out.xssWithoutCSP = await step('xssWithoutCSP', () => xss(true));
  out.storage = await step('storage', () => storage());
  out.genHtml = await step('genHtml', () => genHtml());
  console.log(JSON.stringify(out, null, 1));
})();
