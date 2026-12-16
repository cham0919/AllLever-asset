// 12/15 점검: 거래 삭제 되돌리기 · 늘고 줄음 ▲▼(검정 굵게) · 지난달 돌아보기 카드 · 별점 요청(웹에서는 안 보임)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1215-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : ''));
async function page(b, when){
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); const p = await ctx.newPage();
  if (when) await p.clock.setFixedTime(new Date(when));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { await xlsxReady(); const y = new Date().getFullYear(), m = new Date().getMonth() + 1;
    const a = demoFill(parseWorkbook(await (await fetch('demo2025.xlsx')).arrayBuffer()), y - 1, 12), c = demoFill(parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()), y, m);
    finishOb(); LS.del('tourAuto'); setYears({[y - 1]: a, [y]: c}, {source: 'local'}); setYear(y); });
  await p.waitForTimeout(500); return {p, errs, ev: (f, a) => p.evaluate(f, a), w: t => p.waitForTimeout(t)};
}
(async () => { const b = await chromium.launch();
  // ── 1) 거래 삭제 되돌리기 (이 기기 저장)
  { const {p, errs, ev, w} = await page(b);
    const r = await ev(() => { const y = S.year, m = new Date().getMonth() + 1, L = S.yAll[y].tx[m], i = 1, t = L[i];
      txDrop(t.id, y, m); const gone = !S.yAll[y].tx[m].some(x => x.id === t.id), saved = !JSON.parse(localStorage.getItem(LSP + 'years'))[y].tx[m].some(x => x.id === t.id);
      const tt = document.querySelector('#toast'); return {id: t.id, i, gone, saved, msg: tt.querySelector('span')?.textContent, btn: tt.querySelector('.tact')?.textContent, on: tt.classList.contains('on'), pe: getComputedStyle(tt).pointerEvents}; });
    chk(r.gone && r.saved, '지우면 화면·기기 저장에서 바로 빠짐', r);
    chk(/거래를 삭제했어요$/.test(r.msg || '') && r.btn === '되돌리기' && r.on && r.pe === 'auto', "아래에 '○○ 거래를 삭제했어요 · 되돌리기'(누를 수 있음)", r);
    await ev(() => document.querySelector('#toast .tact').click()); await w(200);
    const u = await ev(({id, i}) => { const y = S.year, m = new Date().getMonth() + 1, L = S.yAll[y].tx[m];
      return {back: L.findIndex(x => x.id === id), saved: JSON.parse(localStorage.getItem(LSP + 'years'))[y].tx[m].some(x => x.id === id), toastOn: document.querySelector('#toast').classList.contains('on')}; }, r);
    chk(u.back === r.i && u.saved && !u.toastOn, '되돌리기: 원래 자리로 돌아오고 기기에도 다시 저장, 안내 띠는 닫힘', u);
    // 5초가 지나면 버튼이 사라짐
    await ev(() => { const y = S.year, m = new Date().getMonth() + 1; txDrop(S.yAll[y].tx[m][0].id, y, m); }); await w(5400);
    chk(await ev(() => !document.querySelector('#toast').classList.contains('on')), '5초가 지나면 안내 띠가 사라짐');
    // 보통 알림이 뜨면 버튼은 없어짐
    await ev(() => toast('다른 알림')); chk(await ev(() => !document.querySelector('#toast .tact') && !document.querySelector('#toast').classList.contains('act')), '다른 알림이 뜨면 되돌리기 버튼은 없어짐');
    // ── 시트에 저장하는 경우: 삭제는 5초 동안 보내지 않고(hold), 되돌리면 대기 작업을 빼고 시트는 안 건드림
    const g = await ev(() => { const y = S.year, m = new Date().getMonth() + 1; const src0 = S.meta.source; S.meta.source = 'google'; const sent = []; window.__fq = flushQueue; flushQueue = () => sent.push(S.queue.map(o => ({t: o.t, act: o.act, hold: o.hold})));
      const t = S.yAll[y].tx[m][2]; delTxUndo([{t: 'tx', y, m, act: 'del', tx: {id: t.id}}], 'x 거래를 삭제했어요');
      const q = S.queue.find(o => o.t === 'tx' && o.act === 'del' && o.tx.id === t.id); const held = !!q && q.hold > Date.now() + 4000;
      document.querySelector('#toast .tact').click();
      const r = {held, qLeft: S.queue.filter(o => o.t === 'tx').length, back: S.yAll[y].tx[m].some(x => x.id === t.id)};
      flushQueue = window.__fq; S.meta.source = src0; S.queue = []; return r; });
    chk(g.held && g.qLeft === 0 && g.back, '시트 저장: 삭제는 5초 넘게 기다렸다 보내고, 되돌리면 보낼 작업을 빼고 거래를 되살림', g);
    const sy = require('fs').readFileSync(__dirname + '/../../js/sync.js', 'utf8');
    chk(/const held = o => \(o\.hold && o\.hold > Date\.now\(\)\)/.test(sy), '저장 대기 처리(flushQueue)가 기다리는 삭제(hold)는 건너뜀');
    chk(!errs.length, '페이지 오류 없음(1)', errs); await p.context().close(); }
  // ── 2) 늘고 줄음: ▲▼ + 검정 굵게, 3) 지난달 돌아보기(12월 3일)
  { const {p, errs, ev, w} = await page(b, '2026-12-03T10:00:00');
    await ev(() => go('home')); await w(600);
    const h = await ev(() => { const s = document.querySelector('.hnet .sub .num'); const cs = getComputedStyle(s);
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
      return {t: s.textContent, cls: s.className, col: cs.color, fw: cs.fontWeight, ink, rates: [...document.querySelectorAll('.hrate b')].map(x => x.textContent)}; });
    chk(/^[▲▼] /.test(h.t) && /dchg/.test(h.cls) && +h.fw >= 700, `순자산 변화는 ▲▼ + 굵게 (${h.t})`, h);
    chk(h.col === 'rgb(30, 32, 39)', '색은 검정(빨강·파랑 아님)', h);
    chk(h.rates.every(x => x === '-' || /^[▲▼] \d/.test(x)), '월평균 증가 %도 ▲▼', h.rates);
    chk(await ev(() => !/up|down/.test([...document.querySelectorAll('.hnet .sub span, .hrate b')].map(e => e.className).join(' '))), '늘고 줄음에는 빨강(up)·파랑(down) 글자를 안 씀');
    const L = await ev(() => { const c = document.querySelector('main .hlook'); return c ? {first: c === document.querySelector('main section'), label: c.querySelector('.label').textContent, big: c.querySelector('.big').textContent, top: [...c.querySelectorAll('.lk-r span')].map(e => e.textContent), go: c.querySelector('.lk-go').textContent} : null; });
    chk(L && L.first && L.label === '11월 돌아보기' && /모았어요|썼어요/.test(L.big) && L.top.length === 3 && /11월 레포트 보기/.test(L.go), '12월 3일: 홈 맨 위에 11월 돌아보기(모은 돈·많이 쓴 곳 3개·레포트 보기)', L);
    await ev(s => { const e = document.querySelector(s); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).click(); }, 'main .hlook .big'); await w(500);   // 12/16: 사람처럼 카드 글자 위를 눌러요(투명 버튼이 받음)
    const g = await ev(() => ({tab: S.tab, bv: S.bview, m: S.month.budget, y: S.year}));
    chk(g.tab === 'budget' && g.bv === 'rep' && g.m === 11, '누르면 가계부 › 레포트 11월로', g);
    await ev(() => go('home')); await w(400);
    await ev(() => document.querySelector('main .hlook .lkx').click()); await w(300);
    chk(await ev(() => !document.querySelector('main .hlook') && S.tab === 'home' && LS.get('lookHide', '') === '2026-11'), '× 누르면 그달은 숨김(홈에 그대로 있음)');
    await p.reload(); await w(900); await ev(() => go('home')); await w(400);
    chk(await ev(() => !document.querySelector('main .hlook')), '숨긴 달은 앱을 다시 열어도 안 보임');
    // 웹: 별점 줄은 안 보임
    chk(await ev(() => document.getElementById('btnRate')?.hidden === true && typeof reviewSoon === 'function' && typeof rvTxCount === 'function' && rvTxCount() > 30), "웹에서는 '앱 평가하기' 숨김 · 직접 넣은 거래 수 세기 동작");
    chk(!errs.length, '페이지 오류 없음(2)', errs); await p.context().close(); }
  { const {p, errs, ev, w} = await page(b, '2026-12-10T10:00:00');
    await ev(() => go('home')); await w(500);
    chk(await ev(() => !document.querySelector('main .hlook')), '8일부터는 돌아보기 카드가 안 보임');
    chk(!errs.length, '페이지 오류 없음(3)', errs); await p.context().close(); }
  // ── 4) 12/16: 반복 거래 '자산 연결' ⓘ 설명
  { const {p, errs, ev, w} = await page(b);
    await ev(() => { S.bview = 'cal'; go('budget'); }); await w(600);
    await ev(() => editRep(0)); await w(600);
    chk(await ev(() => !!document.querySelector('#rpLinkB .fl .finfo[aria-hidden="true"]')), "'자산 연결' 옆에 ⓘ 모양이 있음");
    // 12/16: 진짜 ⓘ 버튼은 줄 버튼 밖(나란히)이고, 모양 위에 겹쳐 있음
    const pos = await ev(() => { const b = document.getElementById('rpLinkI'), ph = document.querySelector('#rpLinkB .finfo'), r = b.getBoundingClientRect(), q = ph.getBoundingClientRect();
      return {tag: b.tagName, inside: !!b.closest('#rpLinkB'), nested: document.querySelectorAll('button button, button [role=button], button [tabindex]').length, lab: b.getAttribute('aria-label'), dx: Math.round((r.left + r.width / 2) - (q.left + q.width / 2)), dy: Math.round((r.top + r.height / 2) - (q.top + q.height / 2)), w: Math.round(r.width),
        top: document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.id}; });
    chk(pos.tag === 'BUTTON' && !pos.inside && pos.nested === 0 && pos.lab === '자산 연결 설명', '진짜 ⓘ 버튼은 줄 버튼 밖에 따로(버튼 안에 버튼 없음)', pos);
    chk(Math.abs(pos.dx) <= 1 && Math.abs(pos.dy) <= 1 && pos.w >= 44 && pos.top === 'rpLinkI', 'ⓘ 모양 위에 정확히 겹치고 누르는 범위 44px', pos);
    await ev(() => document.getElementById('rpLinkI').click()); await w(500);
    const info = await ev(() => { const s = [...document.querySelectorAll('.psh-bg')].pop(); return s && {t: s.querySelector('.psh-t')?.textContent, ex: s.querySelectorAll('.li-ex > div').length, txt: s.querySelector('.psh-b').textContent, asset: !!document.querySelector('.psh-bg .apk, .psh-bg [data-ak]')}; });
    chk(info && info.t === '자산 연결' && info.ex === 2 && /자동으로 더해지거나 빠져요/.test(info.txt) && !/직접 고친/.test(info.txt), 'ⓘ 누르면 설명 창(한 문장 + 예시 2줄)만 열림', info);
    chk(await ev(() => document.querySelectorAll('.psh-bg').length === 1), 'ⓘ를 눌러도 자산 고르기 창은 안 열림');
    await ev(() => document.getElementById('liOk').click()); await w(400);
    chk(await ev(() => !document.querySelector('.psh-bg') && !!document.getElementById('rpLinkB')), '확인 누르면 닫히고 반복 거래 편집 화면 그대로');
    await ev(() => document.getElementById('rpLinkI').focus()); await p.keyboard.press('Enter'); await w(400);
    chk(await ev(() => document.querySelectorAll('.psh-bg .li-ex').length === 1), '키보드(Enter)로도 열림');
    await ev(() => document.querySelector('.psh-bg').remove());
    await ev(() => document.querySelector('#rpLinkB .fv').click()); await w(500);
    chk(await ev(() => !!document.querySelector('.psh-bg') && !document.querySelector('.psh-bg .li-ex')), '줄의 다른 곳을 누르면 원래대로 자산 고르기');
    chk(!errs.length, '페이지 오류 없음(4)', errs); await p.context().close(); }
  const src = f => require('fs').readFileSync(__dirname + '/../../' + f, 'utf8');
  chk(/AppStore\.requestReview\(in: scene\)/.test(src('ios/App/App/WebAuthPlugin.swift')) && /CAPPluginMethod\(name: "review"/.test(src('ios/App/App/WebAuthPlugin.swift')), '아이폰: 애플 공식 별점 창(AppStore.requestReview)');
  chk(/launchReviewFlow/.test(src('android/app/src/main/java/com/alllever/asset/AppSettingsPlugin.java')) && /com\.google\.android\.play:review:/.test(src('android/app/build.gradle')), '갤럭시: 구글 플레이 공식 별점 창(launchReviewFlow)');
  chk(/RV = \{days: 14, tx: 30, gap: 120\}/.test(src('js/native.js')), '별점 조건: 14일 · 30건 · 120일');
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
