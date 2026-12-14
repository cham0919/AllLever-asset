// 12/14 점검: 앱을 새로 열면 늘 오늘이 든 해·달로 시작(A안)
//   전에는 마지막에 본 연도(LS 'year')로 열어서, 다른 해를 한 번 보면 다음부터 그 해 '기록이 있는 마지막 달'(예: 2027년 12월)로 열렸어요
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1214-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(1200);
  await p.getByText('예시로 둘러보기').click(); await p.waitForTimeout(1800);
  const now = await p.evaluate(() => ({y: new Date().getFullYear(), m: new Date().getMonth() + 1, ys: yearsList()}));
  const other = now.ys.find(y => y !== now.y);
  chk(other != null, '예시 데이터에 올해가 아닌 해가 있어요', now.ys);
  // 앱을 쓰는 동안 다른 해로 넘어가기(그대로 돼야 함) — 자산 탭에서 앞 달로 계속 넘김
  await p.evaluate(() => go('asset')); await p.waitForTimeout(500);
  const moved = await p.evaluate(async other => { let n = 0; while (S.year !== other && n++ < 40){ if (!canShift(other < S.year ? -1 : 1)) break; stepState(other < S.year ? -1 : 1); render(); } return {y: S.year, m: S.month.asset, saved: LS.get('year', null)}; }, other);
  chk(moved.y === other && moved.saved === other, '앱을 쓰는 동안에는 다른 해로 넘어가요(그때 보던 연도가 기기에 저장되는 것도 그대로)', moved);
  // 앱을 새로 열기
  await p.reload(); await p.waitForTimeout(1800);
  const st = await p.evaluate(() => { go('asset'); return {y: S.year, m: S.month.asset, want: canEdit() ? new Date().getMonth() + 1 : lastWith(aMonth)}; });   // 예시(읽기 전용)는 올해 '기록이 있는 마지막 달'
  chk(st.y === now.y && st.m === st.want, '앱을 새로 열면 오늘이 든 해·달로 시작해요(마지막에 본 다른 해가 아니라)', {st, now});
  const bd = await p.evaluate(() => { go('budget'); const pc = perCur(); return {y: S.year, m: S.month.budget, pc}; });
  chk(bd.y === bd.pc.y || bd.y === now.y, '가계부도 오늘이 든 기간(한 달 기준)으로 시작해요', bd);
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
