// 12/14 점검: 자산 잔액 입력 — 저장 버튼 '저장', 중분류마다 '+ ○○ 항목 추가', 추가해도 화면이 넘어가거나 맨 위로 가지 않고 새 항목 칸으로
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1214b-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(500);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026); });
  await w(400); await ev(() => go('asset')); await w(400);
  const t = await ev(() => { editAssetMonth.state = null; editAssetMonth(3, '유동자산'); const v = $('#edSave').textContent.trim(); closeEd(); return v; });
  chk(t === '저장', "잔액 입력 저장 버튼은 '저장'", t);
  chk(!/시트에 저장<\/button>|'시트에 저장'/.test(require('fs').readFileSync(__dirname + '/../../js/editor.js', 'utf8')), "구글 시트를 써도 편집 화면 버튼은 '저장'(가계부 월 입력 포함)");
  await ev(() => { editAssetMonth.state = null; editAssetMonth(3, '유동자산'); }); await w(500);
  const g0 = await ev(() => ({mids: [...document.querySelectorAll('#ed .mtag')].map(e => e.dataset.mid), adds: [...document.querySelectorAll('#ed .fadd')].map(e => [e.dataset.mid, e.textContent.trim(), e.parentElement.classList.contains('frm')]), adA: !!$('#adA'), adM: !!$('#adM')}));
  chk(g0.mids.length > 1 && g0.adds.length === g0.mids.length && g0.adds.every(([md, t, inFrm], i) => md === g0.mids[i] && t === `+ ${md} 항목 추가` && inFrm), '중분류마다 그 카드 맨 아래에 \'+ ○○ 항목 추가\'', g0);
  chk(!g0.adA && g0.adM, "맨 아래는 '+ 중분류'만(중분류가 있으면 '+ 항목'은 각 자리로 옮김)", g0);
  // 입력해 둔 값 + 마지막 중분류에서 추가
  const last = g0.mids.at(-1);
  await p.fill('#ed .fr[data-k] input', '1234567'); await w(150);
  await ev(() => { const e = $('#ed'); e.scrollTop = e.scrollHeight; }); await w(200);
  const top0 = await ev(() => $('#ed').scrollTop);
  await ev(md => document.querySelector(`#ed .fadd[data-mid="${md}"]`).click(), last); await w(300);
  const pf = await ev(() => ({fix: document.querySelector('.dlg-bg .pf-fix')?.textContent, seg: !!document.querySelector('.dlg-bg #niMid')}));
  chk(pf.fix === last && !pf.seg, `'+ ${last} 항목 추가'로 열면 위치가 ${last}로 정해져 있어요`, pf);
  await p.fill('#niName', '새계좌'); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await w(700);
  const af = await ev(md => { const e = $('#ed'), a = S.years[2026].assets.find(x => x.small === '새계좌'), r = e.querySelector(`.fr[data-k="${S.years[2026].assets.indexOf(a)}"]`), rb = r?.getBoundingClientRect();
    return {on: e.classList.contains('on'), swap: e.classList.contains('swap'), tab: S.tab, mid: a?.mid, inView: rb && rb.top >= 0 && rb.bottom <= innerHeight, focus: document.activeElement === r?.querySelector('input'), top: e.scrollTop, kept: e.querySelector('.fr[data-k] input').value}; }, last);
  chk(af.on && af.tab === 'asset' && !af.swap, '추가해도 잔액 입력 화면 그대로(새 화면처럼 넘어가지 않음)', af);
  chk(af.mid === last && af.inView && af.focus, '새 항목이 그 중분류에 생기고, 그 잔액 칸이 화면에 보이며 바로 입력할 수 있어요', af);
  chk(af.top > 0, '맨 위로 돌아가지 않아요', {top0, top: af.top});
  chk(af.kept === '1,234,567', '추가 전에 입력하던 잔액은 그대로', af.kept);
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
