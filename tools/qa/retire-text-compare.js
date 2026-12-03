// 리팩토링 전후 은퇴 화면 글자 비교(pixel-compare의 은퇴 설계판): 예시 4가지 × 결과·계산 내역·개선·레포트·확인 + 조건 입력 화면 + 목표 탭
// 실행: 바꾸기 전 코드를 다른 폴더에서 python3 -m http.server 8812, 지금 코드를 8811로 띄운 뒤 node tools/qa/retire-text-compare.js
'use strict';
const { chromium } = require('playwright');
const pages = async port => {
  const b = await chromium.launch(), p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage(), out = {};
  await p.goto(`http://localhost:${port}/index.html`); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(700);
  await p.addInitScript(() => { const D = Date; const t = new D('2026-03-28T10:00:00').getTime(); window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [t])); } static now(){ return t; } }; });
  await p.reload(); await p.waitForTimeout(800);
  await p.evaluate(() => loadDemo()); await p.waitForTimeout(1500);
  const txt = () => p.evaluate(() => [...document.querySelectorAll('.rtx')].map(e => e.innerText).join('\n§\n'));
  for (const k of ['couple', 'low', 'retired', 'work']){
    await p.evaluate(k => { const x = rtxDevSample(k); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); while (RTX.stack.length) rtxPop(); go('analysis'); render(); rtxResultOpen(); }, k); await p.waitForTimeout(3500);
    out[k + ' 결과'] = await txt();
    await p.evaluate(() => rtxDetailOpen()); await p.waitForTimeout(1500); out[k + ' 계산 내역'] = await txt(); await p.evaluate(() => { while (RTX.stack.length > 1) rtxPop(); });
    await p.evaluate(() => rtxImproveOpen()); await p.waitForTimeout(9000); out[k + ' 개선'] = await txt();
    // 개선 방법 상세 모두
    const n = await p.evaluate(() => document.querySelectorAll('.rtx:last-child [data-d], .rtx:last-child .row[data-id], .rtx:last-child button.it').length);
    out[k + ' 개선 상세 수'] = String(n);
    await p.evaluate(() => { while (RTX.stack.length > 1) rtxPop(); });
    await p.evaluate(() => rtxReportOpen()); await p.waitForTimeout(3000); out[k + ' 레포트'] = await txt(); await p.evaluate(() => { while (RTX.stack.length > 1) rtxPop(); });
    await p.evaluate(() => rtxSetupOpen('review')); await p.waitForTimeout(1200); out[k + ' 확인'] = await txt(); await p.evaluate(() => { while (RTX.stack.length) rtxPop(); });
  }
  // 조건 입력 화면 하나씩(새로 시작)
  await p.evaluate(() => { rtClearAll(); rtxSetupOpen(); }); await p.waitForTimeout(800);
  for (let i = 0; i < 25; i++){ out['입력 ' + i] = await txt(); const ok = await p.evaluate(() => { const r = [...document.querySelectorAll('.rtx')].pop(); const o = r.querySelector('.opts button, .opt, [data-v], .chips button'); if (o) o.click(); const n = r.querySelector('#next, .next, button.btn:not(.ghost)'); if (!n || n.disabled) return false; n.click(); return true; }); await p.waitForTimeout(500); if (!ok) break; }
  // 개선 방법 모든 경우(테스트 모드 미리보기)
  await p.evaluate(() => { LS.set('rtxDev', true); RTX.preview = 'improve'; try { rtxImproveOpen(); } catch(e){} }); await p.waitForTimeout(6000); out['개선 모든 경우'] = await txt();
  const fire = await p.evaluate(() => { while (RTX.stack.length) rtxPop(); go('analysis'); S.gview = 'goal'; render(); return document.querySelector('main')?.innerText || ''; }); out['목표 탭'] = fire;
  await b.close(); return out;
};
(async () => {
  const [A, B] = await Promise.all([pages(8812), pages(8811)]);
  let diff = 0;
  for (const k of Object.keys(A)){ if (A[k] !== B[k]){ diff++; const a = A[k], b = B[k]; let i = 0; while (i < a.length && a[i] === b[i]) i++; console.log('다름', k, JSON.stringify(a.slice(Math.max(0, i - 40), i + 60)), '→', JSON.stringify((b || '').slice(Math.max(0, i - 40), i + 60))); } }
  console.log(`${Object.keys(A).length}개 화면 중 ${diff}개 다름 · 글자 수 ${Object.values(B).reduce((t, v) => t + v.length, 0)}`);
})();
