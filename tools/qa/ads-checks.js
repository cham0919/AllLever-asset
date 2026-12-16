// 12/8 점검: 광고 배너 자리 (js/ads.js) — 가짜 AdMob 플러그인(window.__adPlug)으로 화면 쪽 동작만 확인해요
//   탭 메뉴 위 배너 · '광고 · 닫기' 줄 · + 버튼 올림 · 입력 화면/창에서 숨김 · 설정 첫 화면은 위 배너 · 설정 상세는 숨김 · 닫으면 다시 안 띄움
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/ads-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d) : ''));
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await ctx.addInitScript(() => {
    const L = {}, log = [];
    const fire = (n, d) => (L[n] || []).forEach(f => f(d));
    window.__adLog = log;
    window.__adPlug = {
      initialize: async o => { log.push(['init', o]); },
      requestConsentInfo: async () => ({status: 'NOT_REQUIRED', isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'NOT_REQUIRED'}),
      showConsentForm: async () => {},
      showBanner: async o => { log.push(['show', o]); setTimeout(() => { if (window.__adFail) return fire('bannerAdFailedToLoad', {code: 3}); fire('bannerAdLoaded'); fire('bannerAdSizeChanged', {width: 390, height: 50}); }, window.__adDelay || 20); },
      hideBanner: async () => { log.push(['hide']); }, resumeBanner: async () => { log.push(['resume']); }, removeBanner: async () => { log.push(['remove']); },
      addListener: (n, f) => { (L[n] = L[n] || []).push(f); return {remove(){}}; },
    };
  });
  const ev = (f, a) => p.evaluate(f, a), w = t => p.waitForTimeout(t);
  const last = () => ev(() => window.__adLog.at(-1)?.[0]);
  const bar = () => ev(() => { const e = document.querySelector('#adBar'); if (!e) return null; const r = e.getBoundingClientRect(); return {top: Math.round(r.top), bottom: Math.round(r.bottom), cls: e.className, adb: document.body.classList.contains('adb'), adt: document.body.classList.contains('adt')}; });
  await p.goto(URL); await w(700); await ev(() => localStorage.clear()); await p.reload(); await w(600);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb(); setYears({2026: md}, {source: 'local'}); setYear(2026); go('home'); });
  await w(700);
  const s1 = await ev(() => window.__adLog.filter(x => x[0] === 'show').at(-1)?.[1]);
  const navTop = await ev(() => Math.round(document.querySelector('nav.tabs').getBoundingClientRect().top));
  chk(s1 && s1.position === 'BOTTOM_CENTER' && s1.npa === true && s1.isTesting === false && s1.adId === 'ca-app-pub-6567188323613993/8872512956' && Math.abs(s1.margin - (844 - navTop)) <= 1, '홈: 탭 메뉴 위 배너(맞춤형 아님·안드로이드 실제 광고 ID), 여백 = 탭 메뉴 높이', s1);
  chk(await ev(() => { const r = AD_REAL.ios ? AD_REAL.ios.startsWith('ca-app-pub-6567188323613993/') : AD_TESTID.ios.startsWith('ca-app-pub-3940256099942544/'); return r && AD_REAL.android.startsWith('ca-app-pub-6567188323613993/'); }), '광고 ID: 실제 ID가 없는 기기(아이폰)는 구글 테스트 ID로');
  const b1 = await bar();
  chk(b1 && b1.adb && b1.bottom === navTop && b1.bottom - b1.top === 80, "'광고 · 닫기' 줄 + 배너 자리(50)가 탭 메뉴 바로 위", b1);
  chk(await ev(() => /광고/.test(document.querySelector('#adBar .adrow').textContent) && !!document.querySelector('#adBar .adx')), "'광고' 표시와 '닫기' 버튼");
  // 광고 테스트 모드('광고' 글자 7번)
  const TM = await ev(() => AD_TMODE);
  if (!TM){   // 출시 빌드: 테스트 모드 없음(애플 2.3.1 숨은 기능)
    const n7 = await ev(() => window.__adLog.filter(x => x[0] === 'show').length);
    await ev(() => { for (let i = 0; i < 7; i++) document.querySelector('#adBar .adrow span').click(); }); await w(600);
    chk(await ev(() => window.__adLog.filter(x => x[0] === 'show').length) === n7 && await ev(() => !LS.get('adTest', false) && document.querySelector('#adBar .adrow span').textContent === '광고'), "출시 빌드: '광고' 7번을 눌러도 아무 일 없음(숨은 테스트 모드 꺼짐)");
  } else {
    await ev(() => { for (let i = 0; i < 7; i++) document.querySelector('#adBar .adrow span').click(); }); await w(600);
    const t1 = await ev(() => window.__adLog.filter(x => x[0] === 'show').at(-1)?.[1]);
    chk(t1 && t1.isTesting === true && t1.adId === 'ca-app-pub-3940256099942544/9214589741' && await ev(() => !!LS.get('adTest', false) && /테스트 광고/.test(document.querySelector('#adBar .adrow span').textContent)), "'광고' 7번: 이 기기는 테스트 광고로 다시 받고 '테스트 광고' 표시", t1);
    await ev(() => { for (let i = 0; i < 7; i++) document.querySelector('#adBar .adrow span').click(); }); await w(600);
    const t2 = await ev(() => window.__adLog.filter(x => x[0] === 'show').at(-1)?.[1]);
    chk(t2 && t2.isTesting === false && t2.adId === 'ca-app-pub-6567188323613993/8872512956' && await ev(() => !LS.get('adTest', false) && document.querySelector('#adBar .adrow span').textContent === '광고'), "다시 7번: 실제 광고로 돌아와요", t2);
    chk(await ev(() => { document.querySelector('#adBar .adrow span').click(); document.querySelector('#adBar .adrow span').click(); return !LS.get('adTest', false); }), '몇 번만 누르면 바뀌지 않아요');
  }
  // 광고가 오기 전 미리 자리 잡기(빈 상자)
  const tap7 = async () => { await w(300); await ev(() => { AD.cur = null; adSync(); }); };   // 배너 다시 받기
  await ev(() => { window.__adDelay = 1500; }); await tap7(); await w(300);
  const pw = await ev(() => { const e = document.querySelector('#adBar'); return e && {wait: e.classList.contains('wait'), h: Math.round(e.getBoundingClientRect().height), ph: !!e.querySelector('.adph'), adb: document.body.classList.contains('adb'), bg: getComputedStyle(e.querySelector('.adph')).backgroundColor}; });
  chk(pw && pw.wait && pw.ph && pw.adb && pw.h === 80, '광고를 받는 동안: 빈 상자로 자리(지난번 높이 50 + 광고 줄)를 먼저 잡아요', pw);
  await w(1500);
  chk(await ev(() => !document.querySelector('#adBar').classList.contains('wait') && Math.round(document.querySelector('#adBar').getBoundingClientRect().height) === 80), '광고가 오면 같은 자리에 그대로(화면이 밀리지 않음)');
  await ev(() => { window.__adFail = true; }); await tap7(); await w(300);
  chk(await ev(() => !!document.querySelector('#adBar.wait')), '실패할 광고도 받는 동안은 자리를 잡아요');
  await w(1500);
  chk(await ev(() => { const e = document.querySelector('#adBar');
    if (!AD_TMODE) return !e && !document.body.classList.contains('adb') && getComputedStyle(document.documentElement).getPropertyValue('--adsp').trim() === '0px';
    return e && !e.classList.contains('wait') && /못 받음\(코드 3\)/.test(e.querySelector('.adrow span').textContent) && Math.round(e.getBoundingClientRect().height) === AD_ROW; }), '광고를 못 받으면 빈 상자를 치워요(테스트 빌드는 못 받은 이유만 한 줄로)');
  await ev(() => { window.__adFail = false; window.__adDelay = 0; LS.del('adTest'); AD.cur = null; adSync(); }); await w(400);
  // 화면 크기가 바뀌면(가로로 돌리기 등) 그 크기로 다시 받기
  const nR = await ev(() => window.__adLog.filter(x => x[0] === 'show').length);
  await p.setViewportSize({width: 1024, height: 700}); await w(900);
  const rs = await ev(() => window.__adLog.filter(x => x[0] === 'show'));
  const navTop2 = await ev(() => document.querySelector('nav.tabs').getBoundingClientRect().top);
  chk(rs.length === nR + 1 && Math.abs(rs.at(-1)[1].margin - (700 - navTop2)) <= 1, '화면을 가로로 돌리면 새 폭·여백으로 배너를 다시 받아요', [rs.length - nR, rs.at(-1)?.[1].margin, navTop2]);
  await p.setViewportSize({width: 390, height: 844}); await w(900);
  chk(await ev(() => window.__adLog.filter(x => x[0] === 'show').length) === nR + 2, '다시 세로로 돌려도 맞춰 받아요');
  await w(100); await ev(() => adSync()); await w(300);
  // 낮은 화면(600 미만)은 광고 안 띄움
  await p.setViewportSize({width: 361, height: 399}); await w(900);
  chk(await ev(() => adWant() === null && !document.querySelector('#adBar') && !document.body.classList.contains('adb')), '화면 높이 600 미만(플립 바깥 화면 등): 광고 안 띄움');
  await p.setViewportSize({width: 390, height: 844}); await w(900);
  chk(await ev(() => adWant() === 'bottom' && !!document.querySelector('#adBar')), '다시 높아지면 광고 띄움');
  const nShow = await ev(() => window.__adLog.filter(x => x[0] === 'show').length);
  await ev(() => go('budget')); await w(500);
  const fab = await ev(() => { const f = document.querySelector('.fab').getBoundingClientRect(), a = document.querySelector('#adBar').getBoundingClientRect(); return [Math.round(f.bottom), Math.round(a.top)]; });
  chk(fab[0] <= fab[1] - 8, '가계부: + 버튼이 광고 줄보다 위', fab);
  chk(await ev(() => window.__adLog.filter(x => x[0] === 'show').length) === nShow, '같은 아래 자리끼리 탭을 옮기면 배너를 다시 받지 않아요');
  // 입력 화면 · 창에서는 숨김
  await ev(() => document.querySelector('.fab').click()); await w(500);
  chk(await last() === 'hide' && !(await bar()), '거래 입력 화면이 열리면 배너를 숨겨요');
  await ev(() => closeEd()); await w(600);
  chk(await last() === 'resume' && !!(await bar()), '입력 화면을 닫으면 다시 보여요');
  await ev(() => pickSheet({title: '테스트', html: '<p>x</p>'})); await w(400);
  chk(await last() === 'hide', '아래에서 올라오는 창이 열리면 숨겨요');
  await ev(() => document.querySelector('.psh-bg').click()); await w(500);
  chk(await last() === 'resume', '창을 닫으면 다시 보여요');
  // 12/16: 덮는 창이 '닫기'를 가리면 숨김 · 입력칸을 누르는 순간 숨김(키보드에 딸려 올라오지 않게)
  await ev(() => { window.__adFail = false; window.__adDelay = 20; go('home'); }); await w(700);
  const cnt = () => ev(() => window.__adLog.length);
  if (!(await bar())){ await ev(() => { AD.cur = null; adSync(); }); await w(500); }
  await ev(() => { wheelPick('한 달 시작일', 1); }); await w(500);
  chk(await last() === 'hide' && !(await bar()), "기간 고르기 창(.wsh-bg)이 열리면 숨겨요('닫기'가 가려진 채 배너만 남지 않게)");
  await ev(() => document.querySelector('.wsh-bg .wsh-ok').click()); await w(600);
  chk(await last() === 'resume' && !!(await bar()), '창을 닫으면 다시 보여요');
  await ev(() => { const d = document.createElement('div'); d.id = 'qaCover'; d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:300px;z-index:40;background:#fff'; document.body.append(d); }); await w(600);
  const c0 = await cnt(); await w(800);
  chk(await last() === 'hide' && !(await bar()) && await cnt() === c0, "이름 모를 요소가 '닫기'를 덮어도 숨기고, 덮은 동안 깜빡이지 않아요");
  await ev(() => document.getElementById('qaCover').remove()); await w(600);
  chk(await last() === 'resume' && !!(await bar()), '덮던 요소가 없어지면 다시 보여요');
  await ev(() => { const i = document.createElement('input'); i.id = 'qaIn'; i.style.cssText = 'position:fixed;top:120px;left:20px;z-index:31'; document.body.append(i); }); await w(400);
  const h0 = await ev(() => window.__adLog.filter(x => x[0] === 'hide').length);
  for (let i = 0; i < 20 && !(await ev(() => !!AD.cur && !AD.busy)); i++) await w(150);   // 앞 화면 처리가 끝난 뒤에
  const pd = await ev(() => { const was = AD.cur; AD.busy = true; const i = document.getElementById('qaIn'); i.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); AD.busy = false; i.focus(); /* 실제로는 누르면 바로 입력칸에 포커스가 가요 */ const r = {was, cur: AD.cur, again: !!AD.hideAgain}; AD.hideAgain = false; return r; });
  await w(250);
  chk(await ev(() => window.__adLog.filter(x => x[0] === 'hide').length) >= h0 + 1 && !(await bar()) && pd.was && !pd.cur, '입력칸을 누르는 순간(키보드가 뜨기 전) 바로 숨겨요 — 다른 처리 중이어도 기다리지 않음', pd);
  await w(300); await ev(() => document.getElementById('qaIn').blur()); await w(600);
  chk(await last() === 'resume' && !!(await bar()), '입력을 마치면(키보드가 내려가면) 다시 보여요');
  await ev(() => document.getElementById('qaIn').remove()); await w(300);
  // 설정 첫 화면: 위 배너, 상세: 숨김
  await ev(() => go('settings')); await w(700);
  const s2 = await ev(() => window.__adLog.filter(x => x[0] === 'show').at(-1)?.[1]), hb = await ev(() => Math.round(document.querySelector('header.top').getBoundingClientRect().bottom));
  chk(s2 && s2.position === 'TOP_CENTER' && Math.abs(s2.margin - hb) <= 1, '설정 첫 화면: 머리 아래 위 배너', [s2, hb]);
  chk(await ev(() => { const r = document.querySelector('#adBar .adrow').getBoundingClientRect(); return [...document.querySelectorAll('#adBar .adrow>span, #adBar .adx')].every(e => { const b = e.getBoundingClientRect(); return Math.abs(b.top - r.top) < 1 && Math.abs(b.bottom - r.bottom) < 1 && getComputedStyle(e).alignItems === 'center'; }); }), "설정: '광고'·'닫기' 글자가 줄 높이 안에서 세로 가운데");
  chk(await ev(() => { const e = document.querySelector('#adBar'), c = getComputedStyle(e), r = e.querySelector('.adrow').getBoundingClientRect(), b = e.getBoundingClientRect(); return c.paddingTop === '0px' && c.paddingBottom === '0px' && c.paddingLeft === '0px' && Math.abs(r.bottom - (b.bottom - 1)) < 1 && !e.classList.contains('top'); }), "설정: 위 광고 상자에 머리(header.top) 여백이 붙지 않아요('광고 · 닫기' 줄이 상자 맨 아래)");
  chk(await ev(() => { adSafe(); return getComputedStyle(document.querySelector('#adSafe')).boxSizing === 'content-box'; }), '안전 영역 재는 칸은 content-box(아래 안전 영역이 0으로 재지지 않게)');
  const im = await ev(() => { window.__adPlat = 'ios'; const r = [adMargin('top'), adMargin('bottom')]; delete window.__adPlat; return r; });
  chk(Math.abs(im[0] + hb) <= 1 && im[1] > 0, '아이폰: 위 배너 여백은 음수(플러그인이 반대 방향으로 붙임), 아래는 양수', im);
  const b2 = await bar();
  chk(b2 && b2.adt && /top/.test(b2.cls) && b2.top === hb, "설정: 배너 자리 + 아래 '광고 · 닫기' 줄이 머리 바로 아래", b2);
  const firstRow = await ev(() => Math.round(document.querySelector('#sheet .spage.on').getBoundingClientRect().top));
  chk(firstRow >= b2.bottom, '설정 목록이 광고 아래에서 시작', [firstRow, b2.bottom]);
  await ev(() => { const r = document.querySelector('#sheet .spage.on [data-sp]'); r ? r.click() : sPage('noti'); }); await w(600);
  chk(await last() === 'hide' && !(await bar()), '설정 상세로 들어가면 숨겨요');
  await ev(() => sPage('main', true)); await w(600);
  chk(await last() === 'resume', '설정 첫 화면으로 돌아오면 다시 보여요');
  // 닫기 → 앱을 다시 열 때까지 안 띄움
  await ev(() => document.querySelector('#adBar .adx').click()); await w(400);
  chk(await last() === 'remove' && !(await bar()), "'닫기'를 누르면 배너를 없애요");
  const n0 = await ev(() => window.__adLog.length);
  await ev(() => go('home')); await w(500); await ev(() => go('asset')); await w(500);
  chk(await ev(() => window.__adLog.length) === n0 && !(await bar()), '닫은 뒤에는 탭을 옮겨도 다시 띄우지 않아요');
  chk(await ev(() => !document.body.classList.contains('adb') && getComputedStyle(document.documentElement).getPropertyValue('--adsp').trim() === '0px'), '닫으면 여백도 원래대로');
  await p.reload(); await w(900);
  chk(await ev(() => !!window.__adLog.find(x => x[0] === 'show')), '앱을 다시 열면 다시 보여요');
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close();
  console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
