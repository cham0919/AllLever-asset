// 화면 비율·테마·큰 글자 점검(1.0.58 전 추가). 갤럭시·아이폰 폭 6가지 × 라이트·다크(+ 큰 글자 1.3배)로
// 가계부·자산·목표·설정·처음 화면·은퇴 설계(입력 단계·결과·개선·계산 내역·레포트)를 열어
//  - 자동 검사: 가로 넘침, 칸 밖으로 잘린 글자, 한 글자만 다음 줄로 넘어감, 글자끼리 겹침
//  - 화면 사진(스크롤 끝까지 이어 붙임) → 사람이 직접 훑어보기
// 큰 글자: 안드로이드 글자 크기 설정(WebView textZoom)처럼 CSS 글자 크기만 키워요(그래프 글자는 그대로)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/visual-sweep.js [--out 폴더] [--w 360,412] [--theme light] [--fs 1.3] [--shots]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const URL = 'http://localhost:8811/index.html';
const arg = (k, d) => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d;
const OUT = arg('--out', path.join(require('os').tmpdir(), 'mm-visual')), SHOTS = process.argv.includes('--shots');
const WIDTHS = arg('--w', '360,384,412,375,393,430').split(',').map(Number), THEMES = arg('--theme', 'light,dark').split(','), FSS = arg('--fs', '1').split(',').map(Number);
fs.mkdirSync(OUT, {recursive: true});

// ── 페이지 안에서 쓰는 함수 ──
function pageHelpers() {
  window.__scale = 1;
  window.__applyScale = () => { const f = window.__scale; if (f === 1) return; const done = window.__scaled || (window.__scaled = new WeakSet());
    const fix = v => v.replace(/([\d.]+)px/g, (_, n) => (+n * f).toFixed(2) + 'px');
    const walk = rules => { for (const r of rules) { if (r.cssRules) walk(r.cssRules); if (r.style && !done.has(r)) { done.add(r); const v = r.style.getPropertyValue('font-size'); if (/px/.test(v)) r.style.setProperty('font-size', fix(v), r.style.getPropertyPriority('font-size'));
        const fo = r.style.getPropertyValue('font'); if (/px/.test(fo)) r.style.setProperty('font', fo.replace(/([\d.]+)px/, (_, n) => (+n * f).toFixed(2) + 'px')); } } };
    for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
    for (const el of document.querySelectorAll('[style*="font-size"]')) { if (el.dataset.fz) continue; el.dataset.fz = 1; el.style.fontSize = fix(el.style.fontSize); } };
  // 지금 보이는 화면(맨 위 은퇴 설계 화면 또는 앱 화면)
  window.__root = () => { const st = window.RTX && RTX.stack; if (st && st.length) return st[st.length - 1].el; const ed = document.querySelector('#ed.on'); if (ed) return ed; return document.body; };
  window.__scroller = () => { const r = __root(); const c = [r, ...r.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4; });
    c.sort((a, z) => z.clientHeight - a.clientHeight); return c[0] || document.scrollingElement; };
  window.__check = () => { const vw = document.documentElement.clientWidth, out = [], R = __root(), seen = new Set();
    const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; for (let a = el; a && a !== document.body; a = a.parentElement) if (+getComputedStyle(a).opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    // 고정·sticky 칸(위 제목줄·아래 탭·편집 창 머리)은 아래 내용이 스크롤로 지나가는 게 정상이라, 같은 고정 칸 안끼리만 겹침을 봐요
    const pin = el => { for (let a = el; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return a; } return null; };
    const inHidden = el => !!el.closest('[hidden],[aria-hidden="true"] *,.dlg-bg.out,details:not([open]) > :not(summary)');   // 닫힌 <details> 안은 안 보여요
    const name = el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}`;
    if (document.documentElement.scrollWidth > vw + 1) out.push('페이지 가로 스크롤 ' + document.documentElement.scrollWidth);
    const all = [...R.querySelectorAll('*')].filter(el => !el.closest('canvas,svg,script,style') && !inHidden(el) && vis(el));
    for (const el of all) { const sh = el.closest('.sheet'); if (sh && sh.getBoundingClientRect().left >= vw - 1) continue;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      // 1) 화면 밖으로
      let sc = el.parentElement, clip = false; while (sc && sc !== document.body) { const t = getComputedStyle(sc); if (/(auto|scroll|hidden|clip)/.test(t.overflowX)) { clip = true; break; } sc = sc.parentElement; }
      if (!clip && (r.right > vw + 1 || r.left < -1) && s.position !== 'fixed') out.push(`화면 밖: ${name(el)} «${el.textContent.trim().slice(0, 16)}» ${Math.round(r.left)}~${Math.round(r.right)}`);
      const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      if (!txt) continue;
      // 2) 칸 안에서 잘린 글자(말줄임 없이)
      if (/(hidden|clip)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== 'ellipsis') out.push(`잘린 글자: ${name(el)} «${txt.slice(0, 20)}» ${el.scrollWidth}>${el.clientWidth}`);
      if (/(hidden|clip)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 3 && !/-webkit-box/.test(s.display) && el.clientHeight > 0 && s.overflowY !== 'auto') out.push(`위아래 잘린 글자: ${name(el)} «${txt.slice(0, 20)}» ${el.scrollHeight}>${el.clientHeight}`);
      if (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) out.push(`말줄임(…): ${name(el)} «${txt.slice(0, 24)}»`);
      // 3) 한 글자만 다음 줄로(한글 낱자 하나가 줄에 남음)
      if (txt.length >= 3 && txt.length <= 80) { const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.4;
        if (r.height > lh * 1.6) { const tn = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()); const rg = document.createRange(), lines = new Map();
          for (const n of tn) for (let i = 0; i < n.textContent.length; i++) { const ch = n.textContent[i]; if (!ch.trim()) continue; rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getClientRects()[0]; if (!b) continue; const k = Math.round(b.top / 4); lines.set(k, (lines.get(k) || '') + ch); }
          const L = [...lines.entries()].sort((a, z) => a[0] - z[0]).map(x => x[1]);
          if (L.length >= 2 && el.children.length === 0) { const last = L[L.length - 1]; if (last.replace(/[.,)·!?…%]/g, '').length <= 1) out.push(`한 글자 줄바꿈: ${name(el)} «${L.join(' / ').slice(0, 40)}»`); } } }
      seen.add(el); }
    // 4) 글자 겹침: 글자가 있는 칸끼리 겹치면(한쪽이 다른 쪽을 품지 않을 때)
    const T = [...seen].filter(el => el.getBoundingClientRect().bottom > 0 && el.getBoundingClientRect().top < innerHeight * 6).slice(0, 500), B = T.map(el => { const rg = document.createRange(); rg.selectNodeContents(el); return [...rg.getClientRects()].filter(x => x.width > 2 && x.height > 2); });
    const PN = T.map(pin);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], z = T[j]; if (a.contains(z) || z.contains(a) || PN[i] !== PN[j]) continue;
      pair: for (const p of B[i]) for (const q of B[j]) { const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 3 && h > 4) { out.push(`글자 겹침: ${name(a)} «${a.textContent.trim().slice(0, 12)}» ↔ ${name(z)} «${z.textContent.trim().slice(0, 12)}»`); break pair; } } }
    return out; };
}

const SCREENS = [];
// 편집 창 닫기: 닫은 뒤 history.back()이 끝날 때까지 기다려요(바로 다른 창을 열면 뒤로 가기가 꼬여 페이지를 벗어나요 — 사람 손으로는 생기지 않는 속도)
const close = async p => { await p.evaluate(() => { if (document.querySelector('#ed.on')) closeEd(); }); await p.waitForTimeout(350); };
const S = (name, fn, opt = {}) => SCREENS.push({name, fn, ...opt});
// 처음 화면
S('처음-소개', async p => { await p.evaluate(() => { S.ob = {step: 'intro', path: null}; saveOb(); S.years = {}; S.model = null; render(); }); }, {fresh: true});
S('처음-누구와', async p => { await p.evaluate(() => { S.ob = {step: 'who', with: 'together', path: 'google'}; render(); }); });
S('처음-어디에', async p => { await p.evaluate(() => { S.ob = {step: 'where', with: 'together', path: 'google'}; render(); }); });
S('처음-목표', async p => { await p.evaluate(() => { S.ob = {step: 'goal', with: 'solo', path: 'google'}; render(); }); });
S('처음-시트(함께)', async p => { await p.evaluate(() => { S.ob = {step: 'sheet', with: 'together', path: 'google', sheet: 'new'}; render(); }); });
S('처음-초대링크안내', async p => { await p.evaluate(() => { S.ob = {step: 'join', with: 'together', path: 'google', sheet: 'join'}; render(); }); });
// 가계부·자산 (예시 데이터를 이 기기 저장으로)
const ledger = async p => { await p.evaluate(async () => { if (S.meta.source === 'local' && yearsList().length) return; const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); setYear(new Date().getFullYear()); }); };
S('홈', async p => { await ledger(p); await p.evaluate(() => go('home')); });
S('가계부-달력', async p => { await p.evaluate(() => { go('budget'); S.bview = 'cal'; render(); }); });
S('가계부-예산', async p => { await p.evaluate(() => { S.bview = 'bud'; render(); }); });
S('가계부-달력(25일 기준)', async p => { await p.evaluate(() => { setPeriod({day: 25, hol: true}); S.month.budget = 3; S.sel = null; S.bview = 'cal'; render(); }); });
S('가계부-예산(25일 기준)', async p => { await p.evaluate(() => { S.bview = 'bud'; render(); setPeriod({day: 1, hol: false}); }); });
S('레포트-월간', async p => { await p.evaluate(() => { S.bview = 'rep'; S.rview = 'm'; render(); }); });
S('레포트-연간', async p => { await p.evaluate(() => { S.bview = 'rep'; S.rview = 'y'; render(); }); });
S('거래-입력', async p => { await p.evaluate(() => { S.bview = 'cal'; render(); editTx(null); }); });
S('검색', async p => { await close(p); await p.evaluate(() => { openSearch(); const i = document.querySelector('.ed input'); if (i) { i.value = '식비'; i.dispatchEvent(new Event('input', {bubbles: true})); } }); });
S('분류-관리', async p => { await close(p); await p.evaluate(() => openCats()); });
S('자산', async p => { await close(p); await p.evaluate(() => go('asset')); });
S('자산-입력', async p => { await p.evaluate(() => editAssetMonth(new Date().getMonth() + 1)); });
S('자산-입력(부채)', async p => { await p.evaluate(() => { const b = [...document.querySelectorAll('#ed .eseg button')].find(x => /부채/.test(x.textContent)); b && b.click(); }); });
S('목표', async p => { await close(p); await close(p); await p.evaluate(() => { S.gview = 'goal'; go('analysis'); }); });
S('설정', async p => { await p.evaluate(() => openSheet()); });
for (const pg of ['google', 'share', 'view', 'use', 'lock', 'noti', 'goal', 'contact', 'period']) S('설정-' + pg, async p => { await p.evaluate(() => openSheet()); await p.waitForTimeout(300); await p.evaluate(pg => sPage(pg), pg); await p.waitForTimeout(300); });
// 은퇴 설계: 테스트 모드 예시 상황(부부)로 입력 단계를 끝까지 넘겨 보고 결과·개선·계산 내역·레포트
const rtSample = async (p, base) => { await p.evaluate(() => { for (let i = 0; i < 8 && RTX.stack.length; i++) rtxPop(); closeSheet(); }); await p.waitForTimeout(350); await p.evaluate(base => { const x = rtxDevSample(base); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); S.gview = 'retire'; go('analysis'); }, base); };
S('은퇴-첫화면', async p => { await rtSample(p, 'couple'); });
const rtSetup = base => async p => { await rtSample(p, base); await p.evaluate(base => { const x = rtxDevSample(base); RTX.save({done: false, st: x.st, dev: x.app}); rtxSetupOpen(); }, base); };   // done:false → 첫 단계부터(값은 채운 채)
S('은퇴-입력(부부)', rtSetup('couple'), {steps: true});
S('은퇴-입력(혼자)', rtSetup('low'), {steps: true});
S('은퇴-결과', async p => { await rtSample(p, 'couple'); await p.evaluate(() => rtxResultOpen()); }, {wait: 2500});
S('은퇴-계획조절', async p => { await p.evaluate(() => { const b = RTX.stack.at(-1).el.querySelector('#openPlan'); b && b.click(); }); }, {wait: 600});
S('은퇴-개선', async p => { await p.evaluate(() => rtxImproveOpen()); }, {wait: 4000});
S('은퇴-계산내역', async p => { await p.evaluate(() => { for (let i = 0; i < 8 && RTX.stack.length; i++) rtxPop(); rtxDetailOpen(); }); }, {wait: 2500});
S('은퇴-레포트', async p => { await p.evaluate(() => { for (let i = 0; i < 8 && RTX.stack.length; i++) rtxPop(); rtxReportOpen(); }); }, {wait: 3000});
S('은퇴-결과(이미 은퇴)', async p => { await rtSample(p, 'retired'); await p.evaluate(() => rtxResultOpen()); }, {wait: 2500});
S('은퇴-레포트(혼자·바닥)', async p => { await rtSample(p, 'low'); await p.evaluate(() => rtxReportOpen()); }, {wait: 3000});

module.exports = {pageHelpers, SCREENS, close};   // full-census.js가 같은 검사·화면 목록을 써요
if (require.main === module) (async () => {
  const b = await chromium.launch(); const issues = {}, errs = [];
  for (const fsz of FSS) for (const theme of THEMES) for (const W of WIDTHS) {
    const H = Math.round(W * 2.16), key = `${W}-${theme}${fsz !== 1 ? '-fs' + fsz : ''}`, dir = path.join(OUT, key); fs.mkdirSync(dir, {recursive: true});
    const ctx = await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, hasTouch: true, isMobile: true, colorScheme: theme});
    await ctx.addInitScript(([t, f]) => { try { localStorage.setItem('alv.theme', JSON.stringify(t)); } catch (e) {} window.__fs0 = f; }, [theme, fsz]);
    await ctx.addInitScript(`(${pageHelpers})(); window.__scale = ${fsz};`);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${key} ${e.message}`)); p.on('dialog', d => d.accept());
    await p.goto(URL); await p.waitForTimeout(900);
    let n = 0;
    const shoot = async name => { await p.evaluate(() => __applyScale()); await p.waitForTimeout(250);
      const found = await p.evaluate(() => __check()); if (found.length) (issues[name] = issues[name] || []).push(...found.map(x => `[${key}] ${x}`));
      if (!SHOTS) return; const base = path.join(dir, String(++n).padStart(2, '0') + '-' + name.replace(/[\/ ]/g, '_'));
      // 스크롤 끝까지 화면을 이어 붙여요(최대 6장)
      const parts = []; await p.evaluate(() => { const s = __scroller(); s.scrollTop = 0; }); await p.waitForTimeout(120);
      for (let k = 0; k < 6; k++) { const f = `${base}.${k}.png`; await p.screenshot({path: f}); parts.push(f);
        const more = await p.evaluate(h => { const s = __scroller(); const before = s.scrollTop; s.scrollTop += h * 0.85; return s.scrollTop > before + 4; }, H); if (!more) break; await p.waitForTimeout(200);
        const ff = await p.evaluate(() => __check()); if (ff.length) (issues[name] = issues[name] || []).push(...ff.map(x => `[${key}] ${x}`)); }
      execFileSync('convert', [...parts, '-append', base + '.png']); parts.forEach(f => fs.unlinkSync(f));
      await p.evaluate(() => { const s = __scroller(); s.scrollTop = 0; }); };
    for (const sc of SCREENS) {
      if (sc.fresh) { await p.evaluate(() => localStorage.clear()); await p.evaluate(t => localStorage.setItem('alv.theme', JSON.stringify(t)), theme); await p.reload(); await p.waitForTimeout(900); }
      try { await sc.fn(p); } catch (e) { errs.push(`${key} ${sc.name}: ${e.message.split('\n')[0]}`); continue; }
      await p.waitForTimeout(sc.wait || 700);
      if (!sc.steps) { await shoot(sc.name); continue; }
      // 입력 단계: '다음'을 눌러 끝(검토)까지
      let last = '';
      for (let k = 0; k < 40; k++) { const cnt = await p.evaluate(() => { const r = RTX.stack.at(-1); return r && r.page === 'setup' ? (r.el.querySelector('#cnt').textContent + ' ' + r.el.querySelector('#main').innerText.slice(0, 30)).trim() : null; });
        if (!cnt || cnt === last) break; last = cnt; await shoot(`${sc.name}-${String(k + 1).padStart(2, '0')}`);
        await p.evaluate(() => RTX.stack.at(-1).el.querySelector('#next').click()); await p.waitForTimeout(500); }
      for (let i = 0; i < 8 && await p.evaluate(() => RTX.stack.length); i++) { await p.evaluate(() => rtxPop()); await p.waitForTimeout(80); }
    }
    await ctx.close(); process.stdout.write(`${key} `);
  }
  console.log('\n── 자동 검사 ──');
  let tot = 0; for (const [k, v] of Object.entries(issues)) { const u = [...new Set(v)]; tot += u.length; console.log(`■ ${k} (${u.length})\n  ` + u.slice(0, 30).join('\n  ')); }
  console.log(`합계 ${tot}건 / 오류 ${errs.length}건\n` + errs.slice(0, 20).join('\n'));
  console.log('사진: ' + OUT);
  await b.close();
})();
