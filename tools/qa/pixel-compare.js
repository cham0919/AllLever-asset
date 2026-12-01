// 리팩토링 전후 화면 비교: 같은 화면을 두 서버(바꾸기 전 · 바꾼 뒤)에서 찍어 픽셀이 같은지 봐요.
// 실행: 바꾸기 전 코드를 다른 폴더에서 python3 -m http.server 8812, 지금 코드를 8811로 띄운 뒤
//       node tools/qa/pixel-compare.js [기준 포트=8812] [비교 포트=8811]
// 날짜를 2026-03-28로 고정해요(오늘 날짜에 따라 화면이 달라지지 않게).
'use strict';
const { chromium } = require('playwright');
const A = process.argv[2] || '8812', B = process.argv[3] || '8811';
const SHOTS = [
  ['홈', () => go('home')],
  ['달력', () => { S.bview = 'cal'; go('budget'); }],
  ['예산', () => { S.bview = 'bud'; go('budget'); }],
  ['레포트', () => { S.bview = 'rep'; go('budget'); }],
  ['자산', () => go('asset')],
  ['목표', () => go('analysis')],
  ['설정', () => openSheet()],
  ['잔액 입력', () => { go('asset'); editAssetMonth(3, '유동자산'); }],
  ['거래 추가', () => { go('budget'); editTx(null, 5); }],
  ['새 항목', () => { go('budget'); newItemPop(2026, ['고정비', '변동비'], '변동비'); }],
  ['확인창', () => { go('home'); ask('설명 한 줄이에요.', {title: '삭제할까요?', ok: '삭제'}); }],
  ['로딩창', () => { go('home'); busy('시트를 불러오고 있어요', '가계부_2026'); }],
];
async function shoot(port, scheme, width){
  const b = await chromium.launch(), ctx = await b.newContext({viewport: {width, height: 844}, colorScheme: scheme, serviceWorkers: 'block', deviceScaleFactor: 1});
  await ctx.addInitScript(() => { const D = Date, fixed = new D(2026, 2, 28, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${port}/index.html`); await p.waitForTimeout(900);
  await p.addStyleTag({content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'});
  await p.evaluate(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); render(); });
  await p.waitForTimeout(500);
  const out = [];
  for (const [n, f] of SHOTS){
    await p.evaluate(() => { document.querySelectorAll('.dlg-bg,.psh-bg').forEach(x => x.remove()); if (typeof busy === 'function') busy(); if ($('#ed').classList.contains('on')) closeEd(); if (typeof closeSheet === 'function') try { closeSheet(); } catch(e){} window.scrollTo(0, 0); document.querySelectorAll('.toast').forEach(t => t.style.visibility = 'hidden'); });
    await p.waitForTimeout(250);
    await p.evaluate(`(${f.toString()})()`); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.style.visibility = 'hidden'));
    out.push([n, await p.screenshot({fullPage: false})]);
  }
  await b.close(); return {out, errs};
}
(async () => {
  let bad = 0, n = 0;
  for (const scheme of ['light', 'dark']) for (const width of [360, 430]){
    const [x, y] = [await shoot(A, scheme, width), await shoot(B, scheme, width)];
    if (y.errs.length) { console.log('페이지 오류', scheme, width, y.errs.join(' | ')); bad++; }
    for (let i = 0; i < x.out.length; i++){ n++;
      const same = Buffer.compare(x.out[i][1], y.out[i][1]) === 0;
      if (!same){ bad++; const f = `/tmp/pixdiff-${scheme}-${width}-${i}`; require('fs').writeFileSync(f + '-a.png', x.out[i][1]); require('fs').writeFileSync(f + '-b.png', y.out[i][1]); console.log('다름', scheme, width, x.out[i][0], f); }
    }
  }
  console.log(bad ? `\n${n}장 중 ${bad}장 다름` : `\n${n}장 모두 같음`); process.exit(bad ? 1 : 0);
})();
