// 폰 테스트 전 '극단값' 화면 점검(12/3): visual-sweep과 같은 검사(넘침·잘림·한 글자 줄바꿈·겹침)를
//   긴 이름(30자)·큰 금액(9천억대)·음수·항목 많음·하루 거래 많음·긴 메모 데이터로, 좁은 폭(320)·큰 글자(1.3배)·가로 화면에서 해요.
//   + 화면을 오가며 뒤로 가기·탭 빠르게 바꾸기 뒤 남는 창, 페이지 오류, 빨간 강조 글씨(디자인 규칙)도 봐요.
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/stress-sweep.js
'use strict';
const { chromium } = require('playwright');
const { pageHelpers, SCREENS, close } = require('./visual-sweep.js');
const URL = 'http://localhost:8811/index.html';
const VIEWS = [[320, 690, 1, 'light'], [360, 780, 1.3, 'dark'], [412, 915, 1.3, 'light'], [844, 390, 1, 'light']];   // [폭, 높이, 글자 배율, 테마] 마지막은 가로 화면

// 극단값 데이터: 예시 엑셀을 읽어 이름·금액·개수를 늘려요(이 기기 저장, 밖으로 나가는 요청 없음)
function stressData(){
  return (async () => {
    await xlsxReady(); const ys = {};
    for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; }
    const Y = ys[2026], long = s => (s + ' 아주긴이름테스트항목입니다가나다라마바사').slice(0, 30);
    for (let m = 1; m <= 12; m++){
      const B = Y.budget[m] || []; B.slice(0, 3).forEach(i => { const old = i.name; i.name = long(i.name); (Y.tx?.[m] || []).forEach(t => { if (t.name === old) t.name = i.name; }); (Y.reps?.[m] || []).forEach(r => { if (r.name === old) r.name = i.name; }); });
      for (let k = 0; k < 25; k++) B.push({kind: ['고정비', '변동비'][k % 2], name: '추가 항목 ' + (k + 1), amt: 0, memo: '', filled: false, subs: [], bud: k % 3 ? 123456789 : null});
      if (Y.txMode){ const T = Y.tx[m] = Y.tx[m] || [];
        for (let k = 0; k < 22; k++) T.push({id: `X${m}-${k}`, d: 15, kind: '변동비', name: B[k % B.length].kind === '변동비' ? B[k % B.length].name : '추가 항목 2', sub: '', amt: k === 0 ? 987654321098 : 12345 * (k + 1), pay: '신용카드 아주긴결제수단이름', memo: '메모가 아주 길어요 '.repeat(5).slice(0, 80)});
        recalcMonth(Y, m); }
    }
    Y.assets.forEach((a, i) => { if (i < 3) a.small = long(a.small); if (i === 0) a.v = a.v.map(v => v == null ? v : 987654321000); if (a.big === '부채' && i % 2) a.v = a.v.map(v => v == null ? v : -12345678); });
    for (let k = 0; k < 15; k++) Y.assets.push({big: '유동자산', mid: '투자', small: '추가 계좌 ' + (k + 1), v: Array(12).fill(1e8 + k)});
    S.ob = {step: 'done', path: 'local', with: 'solo'}; LS.set('ob', S.ob); document.body.classList.remove('onboarding'); S.gfiles = [];
    setYears(ys, {source: 'local'}); setYear(2026); S.goal.target = 9.99e11; go('home'); render();
  })();
}
// 빨간 강조 글씨(디자인 규칙: 빨간 강조 없음 · 삭제 글씨 회색). 금액 감소 표시 등 의도한 곳은 목록으로만 보여 줘요
function redText(){
  const out = new Set();
  for (const el of document.querySelectorAll('body *')){ if (!el.childElementCount && el.textContent.trim() && el.offsetParent){ const c = getComputedStyle(el).color.match(/\d+/g).map(Number);
    if (c[0] > 180 && c[1] < 110 && c[2] < 110) out.add(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} «${el.textContent.trim().slice(0, 14)}»`); } }
  return [...out];
}

(async () => {
  const b = await chromium.launch(), issues = {}, errs = [], reds = {}, flows = [];
  for (const [W, H, fz, theme] of VIEWS){
    const key = `${W}x${H}${fz !== 1 ? '-fs' + fz : ''}-${theme}`;
    const ctx = await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, hasTouch: true, isMobile: W < 600, colorScheme: theme});
    await ctx.addInitScript(([t, f]) => { try { localStorage.setItem('alv.theme', JSON.stringify(t)); } catch (e) {} window.__fs0 = f; }, [theme, fz]);
    await ctx.addInitScript(`(${pageHelpers})(); window.__scale = ${fz};`);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${key} ${e.message}`)); p.on('dialog', d => d.accept());
    await p.goto(URL); await p.waitForTimeout(900);
    await p.evaluate(`(${stressData})()`); await p.waitForTimeout(800);
    for (const sc of SCREENS.filter(s => !s.fresh && !/^처음/.test(s.name) && !s.steps)){
      try { if (sc.name === '홈') await p.evaluate(() => go('home')); else await sc.fn(p); } catch (e) { errs.push(`${key} ${sc.name}: ${e.message.split('\n')[0]}`); continue; }
      await p.waitForTimeout(sc.wait || 700); await p.evaluate(() => { __applyScale(); if (typeof calFit === 'function') calFit(); for (const id of ['#aNet', '#bdTot']) if (document.querySelector(id)) fitLine(document.querySelector(id)); }); await p.waitForTimeout(250);   // 글자를 키운 뒤 앱의 글자 맞춤을 다시(실기기는 처음부터 큰 글자)
      const found = await p.evaluate(() => __check()); if (found.length) (issues[sc.name] = issues[sc.name] || []).push(...found.map(x => `[${key}] ${x}`));
      // 아래로 끝까지 내려가며 한 번 더
      for (let k = 0; k < 4; k++){ const more = await p.evaluate(h => { const s = __scroller(); const b0 = s.scrollTop; s.scrollTop += h * 0.85; return s.scrollTop > b0 + 4; }, H); if (!more) break; await p.waitForTimeout(150);
        const ff = await p.evaluate(() => __check()); if (ff.length) (issues[sc.name] = issues[sc.name] || []).push(...ff.map(x => `[${key}] ${x}`)); }
      await p.evaluate(() => { const s = __scroller(); s.scrollTop = 0; });
      const r = await p.evaluate(redText); if (r.length) (reds[sc.name] = reds[sc.name] || new Set()) && r.forEach(x => reds[sc.name].add(x));
    }
    // 12/7: 사람처럼 뒤로 가기로 닫아요 — rtxPop()을 바로 부르면 뒤로 가기 기록이 남아서 뒤 흐름 점검이 '은퇴 화면 1개 남음'으로 잘못 나왔어요
    for (let i = 0; i < 8 && await p.evaluate(() => RTX.stack.length); i++){ await p.evaluate(() => history.back()); await p.waitForTimeout(250); }
    await close(p);
    // 흐름: 탭 빠르게 바꾸기 · 편집 창 열고 뒤로 · 설정 상세에서 뒤로 · 은퇴 화면 쌓고 뒤로 → 남는 창 없이 원래 화면
    const left = () => p.evaluate(() => ({ed: !!document.querySelector('#ed.on'), dlg: document.querySelectorAll('.dlg-bg:not(.out)').length, rtx: RTX.stack.length, sheet: document.querySelectorAll('.psh-bg:not(.out)').length, tab: S.tab, spage: S.spage}));
    await p.evaluate(async () => { for (const t of ['budget', 'asset', 'analysis', 'home', 'settings', 'budget', 'home']) { go(t); await new Promise(r => setTimeout(r, 30)); } });
    await p.waitForTimeout(500); let st = await left(); if (st.tab !== 'home' || st.ed || st.dlg) flows.push(`[${key}] 탭 빠르게 바꾼 뒤 ${JSON.stringify(st)}`);
    await p.evaluate(() => { go('budget'); editTx(null); }); await p.waitForTimeout(500); await p.evaluate(() => history.back()); await p.waitForTimeout(600);
    st = await left(); if (st.ed || st.tab !== 'budget') flows.push(`[${key}] 거래 입력 → 뒤로 ${JSON.stringify(st)}`);
    await p.evaluate(() => { openSheet(); }); await p.waitForTimeout(300); await p.evaluate(() => sPage('google')); await p.waitForTimeout(300); await p.evaluate(() => history.back()); await p.waitForTimeout(600);
    st = await left(); if (st.spage !== 'main' || st.tab !== 'settings') flows.push(`[${key}] 설정 상세 → 뒤로 ${JSON.stringify(st)}`);
    // 사람처럼 버튼으로 열어요(코드로 바로 열면 뒤로 가기 기록이 없어서 결과가 남는 것처럼 보여요)
    await p.evaluate(() => { closeSheet(); const x = rtxDevSample('couple'); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); S.gview = 'retire'; go('analysis'); }); await p.waitForTimeout(800);
    // 12/7: 은퇴 결과는 탭 안에 바로 있어요 → 계산 내역(위에 뜨는 화면) → 뒤로 한 번이면 탭으로
    await p.waitForTimeout(2000); await p.evaluate(() => document.querySelector('#view .rtx-inl #mTax')?.click()); await p.waitForTimeout(1500);
    const opened = await p.evaluate(() => RTX.stack.length); await p.evaluate(() => history.back()); await p.waitForTimeout(700);
    st = await left(); if (!opened || st.rtx) flows.push(`[${key}] 은퇴 결과(탭 안) → 계산 내역 → 뒤로 뒤 은퇴 화면 ${st.rtx}개 남음(열림 ${opened})`);
    await p.evaluate(() => { go('budget'); editTx(null); }); await p.waitForTimeout(400); await p.evaluate(() => go('asset')); await p.waitForTimeout(500);
    st = await left(); if (st.ed) flows.push(`[${key}] 거래 입력 중 탭 바꾸면 편집 창이 남음`);
    await ctx.close(); process.stdout.write(key + ' ');
  }
  console.log('\n── 화면 검사(극단값) ──');
  let tot = 0; for (const [k, v] of Object.entries(issues)){ const u = [...new Set(v)]; tot += u.length; console.log(`■ ${k} (${u.length})\n  ` + u.slice(0, 25).join('\n  ')); }
  console.log(`\n── 흐름 ──\n${flows.join('\n') || '문제 없음'}`);
  console.log(`\n── 빨간 글씨(의도한 곳인지 확인) ──`); for (const [k, v] of Object.entries(reds)) console.log(`■ ${k}: ${[...v].slice(0, 8).join(' · ')}`);
  console.log(`\n합계 화면 ${tot}건 · 흐름 ${flows.length}건 · 페이지 오류 ${errs.length}건\n` + [...new Set(errs)].slice(0, 20).join('\n'));
  await b.close(); process.exit(tot + flows.length + errs.length ? 1 : 0);
})();
