// 12/9 점검: 상단·하단 바 (js/shell.js nativeBars) — 갤럭시에서 휴대폰 다크 모드·앱 라이트 테마일 때 바 뒤가 검정으로 남아 시계·배터리가 안 보이던 것
//   SystemBars.setStyle(글자색) 다음에 AppSettings.barColor(바 뒤 바탕 = 앱 --bg)를 부르는지, 아이폰은 부르지 않는지, 휴대폰 테마가 바뀌면 다시 맞추는지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/bars-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 390, height: 844}})).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(1200);
  // NATIVE·nativePlugin·플랫폼을 바꿔 끼운 nativeBars로 호출 순서만 확인(브라우저에는 앱 플러그인이 없어서)
  const run = (plat, t) => p.evaluate(async ([plat, t]) => {
    const log = [];
    const stub = n => ({SystemBars: {setStyle: async o => { await new Promise(r => setTimeout(r, 30)); log.push(['style', o.style]); }},
                        AppSettings: {barColor: async o => { log.push(['color', o.top, o.bottom]); }}})[n];
    const f = new Function('NATIVE', 'nativePlugin', 'window', 'return ' + nativeBars.toString())(true, stub, {Capacitor: {getPlatform: () => plat}});
    f(t); await new Promise(r => setTimeout(r, 120)); return log;
  }, [plat, t]);
  const a = await run('android', 'light');
  chk(JSON.stringify(a) === JSON.stringify([['style', 'LIGHT'], ['color', '#F1F1EE', '#F1F1EE']]), '안드로이드 라이트: 검은 글자 → 그다음 바 뒤를 앱 바탕색(#F1F1EE)으로', a);
  const d = await run('android', 'dark');
  chk(JSON.stringify(d) === JSON.stringify([['style', 'DARK'], ['color', '#0E1013', '#0E1013']]), '안드로이드 다크: 흰 글자 → 바 뒤 #0E1013', d);
  const i = await run('ios', 'light');
  chk(JSON.stringify(i) === JSON.stringify([['style', 'LIGHT']]), '아이폰: 글자색만(바 색 부르지 않음)', i);
  chk(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toUpperCase()) === '#F1F1EE', '바 색이 앱 라이트 --bg와 같아요');
  chk(/mq\.addEventListener\?\.\('change'[^\n]*else nativeBars\(/.test(require('fs').readFileSync(__dirname + '/../../js/shell.js', 'utf8')), '휴대폰 테마가 바뀌면(앱 테마 고정이어도) 다시 맞춰요');
  // 12/9: 낮은 화면(플립 바깥 화면)의 처음 화면 — 아래 버튼이 설명을 덮지 않고, 끝까지 밀면 버튼·'예시로 둘러보기'가 보여요
  const q = await (await b.newContext({viewport: {width: 361, height: 399}, hasTouch: true, isMobile: true})).newPage();
  await q.goto(URL); await q.waitForTimeout(1500);
  const ob = await q.evaluate(() => { const L = document.querySelector('#obL'), f = L.querySelector('.foot'), it = [...L.querySelectorAll('.intro div')].at(-1);
    const before = f.getBoundingClientRect().top >= it.getBoundingClientRect().bottom;   // 버튼이 마지막 설명 아래
    L.scrollTop = 9999; const sk = L.querySelector('.skip').getBoundingClientRect();
    return {pos: getComputedStyle(f).position, before, skipIn: sk.bottom <= innerHeight + 1}; });
  chk(ob.pos === 'static' && ob.before && ob.skipIn, "낮은 화면 처음 화면: 버튼이 설명 뒤에 오고, 밀면 '예시로 둘러보기'까지 보여요", ob);
  await q.close();
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
