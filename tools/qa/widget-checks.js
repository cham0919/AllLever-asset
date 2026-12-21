// 홈 화면 위젯 글자 점검: 홈 가계부 카드와 같은 숫자 · 앱 잠금이면 금액 없음 · 데이터 없으면 비움 · + 버튼 주소로 거래 입력 창
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/widget-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 800}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const e0 = await p.evaluate(() => widgetData()); if (!e0.empty) P('데이터 없을 때 ' + JSON.stringify(e0)); else OK('데이터가 없으면 위젯은 비움(금액 없음)');
  await p.evaluate(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); finishOb(); setYears({[md.year]: md}, {source: 'local'}); go('home'); });
  await p.waitForTimeout(800);
  const d = await p.evaluate(() => ({w: widgetData(), card: document.querySelector('.hledger .big')?.innerText || '', sub: document.querySelector('.hledger .hl-row span')?.innerText || '', tday: document.querySelector('.hl-tday')?.innerText || ''}));
  const w = d.w, keys = Object.keys(w).sort().join();
  // 12/1: 홈 카드 예산은 원 단위(1,500,000원), 위젯은 칸이 좁아 억·만원(150만원) → 금액이 같은지 숫자로 비교
  const wonOf = t => { t = String(t).replace(/[\s,]/g, ''); const m = /^(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)만)?(\d+)?원/.exec(t); return m ? Math.round((+m[1] || 0) * 1e8 + (+m[2] || 0) * 1e4 + (+m[3] || 0)) : NaN; };
  const cv = wonOf(d.card), wv = wonOf(w.big);
  if (!w.big || !(Math.abs(cv - wv) <= Math.max(5000, cv * 0.005))) P('카드와 다름 ' + JSON.stringify({...d, cv, wv})); else OK(`홈 카드와 같은 숫자: ${w.big} ${w.word} · ${w.subM} · 오늘 ${w.today}`);
  if (/tx|id|mail|sheet|file|name/i.test(keys) || /"id"/.test(JSON.stringify(w)) || JSON.stringify(w).length > 1500) P('넘기는 값이 너무 많음 ' + keys); else OK('넘기는 값은 화면 글자뿐: ' + keys);
  const l = await p.evaluate(() => { LS.set('lock', {on: true}); const r = widgetData(); LS.set('lock', {on: false}); return r; });
  if (!l.locked || Object.keys(l).length > 2) P('잠금 ' + JSON.stringify(l)); else OK('앱 잠금을 켜면 금액 없이 잠금 중만');
  await p.evaluate(() => widgetOpen('com.alllever.asset://add')); await p.waitForTimeout(800);
  const ed = await p.evaluate(() => document.getElementById('ed').classList.contains('on')); if (!ed) P('+ 버튼 주소로 거래 입력 창이 안 열림'); else OK('+ 버튼(com.alllever.asset://add) → 거래 입력 창');
  const o = await p.evaluate(() => { closeEd(); widgetOpen('com.alllever.asset://join#f=x'); widgetOpen('https://evil.example/add'); return document.getElementById('ed').classList.contains('on'); });
  await p.waitForTimeout(500); if (o) P('다른 주소로도 열림'); else OK('다른 주소는 무시');
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
