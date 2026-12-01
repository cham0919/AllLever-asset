// 전체 화면 점검(full census): 앱에서 열 수 있는 거의 모든 화면·팝업·고르기 창을 여러 상태 × 폭 × 테마 × 글자 크기로 열어
//  - 화면 깨짐(visual-sweep 검사): 가로 넘침, 잘린 글자, 한 글자 줄바꿈, 글자 겹침
//  - 문구: undefined·NaN·null 같은 값 새어 나옴, 존댓말(~습니다) 섞임, 확인창 두 문장 이상
//  - 디자인 규칙: 주 버튼 색 #4A5FC1, 삭제 글씨가 빨강이 아닌지, 너무 작은 글씨(<11px), 너무 작은 누르는 칸, 글자·바탕 대비
//  - 사진: 412 라이트 · 360 다크 큰 글자(1.3배)는 화면마다 스크롤 끝까지 이어 붙인 사진을 남겨요(사람이 훑어보기용)
// 상태: 예시 데이터(이 기기 저장) · 빈 데이터 · 극한 값(긴 이름·조 단위·음수) · 구글 + 개인 시트(테스트 도구 안전장치 안에서)
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/full-census.js [--out 폴더] [--quick]
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { pageHelpers, SCREENS: VS } = require('./visual-sweep.js');
const arg = (k, d) => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d;
const OUT = arg('--out', '/tmp/mm-census'), QUICK = process.argv.includes('--quick');
fs.mkdirSync(OUT, {recursive: true});
const COMBOS = QUICK ? [[412, 'light', 1]] : [[412, 'light', 1], [360, 'light', 1], [360, 'dark', 1], [412, 'dark', 1], [360, 'light', 1.3], [360, 'dark', 1.3], [412, 'light', 1.3]];
const SHOT = new Set(['412-light-1', '360-dark-1.3']);

// ── 페이지 안 추가 검사 ──
function extraChecks(){
  window.__extra = () => {
    const out = [], R = __root(), vw = innerWidth, vh = innerHeight;
    const vis = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false;
      return !el.closest('[hidden],.dlg-bg.out,details:not([open]) > :not(summary)'); };
    const rgb = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return {r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1}; };
    const lum = c => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const bgOf = el => { for (let a = el; a; a = a.parentElement){ const c = rgb(getComputedStyle(a).backgroundColor); if (c && c.a > .5) return c; } return rgb(getComputedStyle(document.body).backgroundColor) || {r: 255, g: 255, b: 255}; };
    const name = el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''}`;
    const els = [...R.querySelectorAll('*')].filter(el => !el.closest('canvas,svg,script,style') && vis(el));
    const seenTxt = new Set();
    for (const el of els){
      const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); if (!txt) continue;
      const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh * 6) continue;
      const s = getComputedStyle(el), fz = parseFloat(s.fontSize);
      if (/\b(undefined|NaN|null|Infinity)\b|\[object/.test(txt)) out.push(`값 새어 나옴: ${name(el)} «${txt.slice(0, 30)}»`);
      if (/(합니다|습니다|십시오)[.!]?$/.test(txt) && !el.closest('.ntc-body,.nview,.privacy,[data-formal]')) out.push(`존댓말 문체: «${txt.slice(0, 30)}»`);
      if (fz < 11 && !seenTxt.has('fz' + txt)) { seenTxt.add('fz' + txt); out.push(`작은 글씨 ${fz}px: «${txt.slice(0, 16)}»`); }
      const fg = rgb(s.color); if (fg){ const bg = bgOf(el), L1 = lum(fg), L2 = lum(bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        const need = fz >= 18 || (fz >= 14 && +s.fontWeight >= 700) ? 3 : 3.2;   // 보조 글씨(회색)는 3:1 이상이면 통과로 봐요
        if (cr < need && fg.a > .6 && !seenTxt.has('cr' + txt)) { seenTxt.add('cr' + txt); out.push(`대비 낮음 ${cr.toFixed(2)}: «${txt.slice(0, 16)}»`); } }
      if (/삭제|지우기|해제/.test(txt) && fg && fg.r > 180 && fg.g < 110 && fg.b < 110) out.push(`삭제 글씨가 빨강: «${txt.slice(0, 16)}»`);
    }
    for (const b of R.querySelectorAll('.btn:not(.ghost):not(.danger):not(:disabled)')){ if (!vis(b)) continue; const c = rgb(getComputedStyle(b).backgroundColor);
      if (c && c.a > .5 && !(Math.abs(c.r - 74) < 6 && Math.abs(c.g - 95) < 6 && Math.abs(c.b - 193) < 6) && !(Math.abs(c.r - 125) < 6 && Math.abs(c.g - 142) < 6 && Math.abs(c.b - 232) < 6)) out.push(`주 버튼 색 다름 rgb(${c.r},${c.g},${c.b}): «${b.textContent.trim().slice(0, 14)}»`); }
    for (const b of R.querySelectorAll('button,a[href],[role=button],[data-act],input:not([type=hidden]),select,label.fr')){ if (!vis(b)) continue; const r = b.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue; if ((r.height < 30 || r.width < 30) && !b.closest('.cal,.calg,.cgrid')) out.push(`작은 누르는 칸 ${Math.round(r.width)}×${Math.round(r.height)}: ${name(b)} «${(b.textContent || b.value || '').trim().slice(0, 12)}»`); }
    for (const d of document.querySelectorAll('.dlg-bg:not(.out) .dlg')){ const msg = [...d.querySelectorAll('.dlg-m,.dlg-msg,p')].map(x => x.innerText).join(' ').trim();
      const n = (msg.match(/[.?!요](\s|$)/g) || []).length; if (n > 1 && !/·/.test(msg)) out.push(`확인창 문장 ${n}개: «${msg.slice(0, 40)}»`); }
    return out;
  };
}

// ── 화면 목록 ──
const L = [];
const add = (state, name, fn, opt = {}) => L.push({state, name, fn, ...opt});
const pe = f => async p => p.evaluate(f);
// 상태 준비
const STATES = {
  demo: async p => { await p.evaluate(async () => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(800);
    await p.evaluate(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); render(); }); },
  empty: async p => { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
    await p.evaluate(async () => { finishOb(); setYears({2026: {year: 2026, budget: Object.fromEntries([...Array(12)].map((_, i) => [i + 1, []])), assets: [], txMode: true, tx: {}, reps: {}, fmt: 2}}, {source: 'local'}); render(); }); },
  stress: async p => { await STATES.demo(p); await p.evaluate(() => { const Y = S.yAll[2026], long = '아주아주긴항목이름입니다확인용테스트'.slice(0, 30);
    for (let m = 1; m <= 12; m++){ const it = Y.budget[m].find(i => i.kind === '변동비'); if (it){ const old = it.name; it.name = long; for (const t of Y.tx[m] || []) if (t.name === old) t.name = long; for (const r of Y.reps[m] || []) if (r.name === old) r.name = long; } }
    Y.tx[3].push({id: 'Tbig1', d: 27, kind: '수입', name: Y.budget[3].find(i => i.kind === '수입').name, sub: '', amt: 987654321098, pay: '', memo: '아주 긴 메모 '.repeat(8), skip: false});
    const a = Y.assets.find(x => x.big === '유동자산'); a.v[2] = 1234567890123; a.small = '아주긴자산항목이름확인용테스트계좌';
    const d = Y.assets.find(x => x.big === '부채'); if (d) d.v[2] = 0; for (let m = 1; m <= 12; m++) recalcMonth(Y, m); saveYears(); scopeRefresh(); render(); }); },
  personal: async p => { await STATES.demo(p); await p.evaluate(() => { LS.set('rtxDev', true); devSandbox(); devGoogle({personal: true});
    const Y = S.yAll[2026];   // 개인 시트 항목을 몇 개 섞어요(메모리에만)
    for (let m = 1; m <= 12; m++){ Y.budget[m].push({kind: '변동비', name: pOn('생활비'), amt: 0, memo: '', filled: false, subs: ['식비'], bud: 300000}); (Y.tx[m] = Y.tx[m] || []).push({id: 'TP' + m, d: 5, kind: '변동비', name: pOn('생활비'), sub: '식비', amt: 12000, pay: '', memo: '혼밥', skip: false}); recalcMonth(Y, m); }
    Y.assets.push({big: '유동자산', mid: '저축', small: pOn('비상금'), v: [1e6, 1.2e6, 1.5e6, ...Array(9).fill(null)]}); scopeRefresh(); render(); }); },
};
// 공통 화면 (상태마다)
const COMMON = [
  ['홈', pe(() => go('home'))],
  ['가계부-달력', pe(() => { S.month.budget = 3; S.bview = 'cal'; go('budget'); })],
  ['가계부-달력-날짜', pe(() => { S.sel = {y: 2026, m: 3, d: 15}; render(); })],
  ['가계부-예산', pe(() => { S.bview = 'bud'; go('budget'); })],
  ['가계부-레포트-월', pe(() => { S.bview = 'rep'; S.rview = 'm'; go('budget'); })],
  ['가계부-레포트-연', pe(() => { S.bview = 'rep'; S.rview = 'y'; go('budget'); })],
  ['거래-추가-지출', pe(() => { S.bview = 'cal'; go('budget'); editTx(null, 5); })],
  ['거래-추가-수입', pe(() => { editTx(null, 5); document.querySelector('#txKind [data-v="1"]')?.click(); })],
  ['거래-추가-저축', pe(() => { editTx(null, 5); document.querySelector('#txKind [data-v="2"]')?.click(); })],
  ['거래-고치기', pe(() => { const t = (S.years[2026]?.tx?.[3] || []).find(x => x.id.startsWith('T') || x.id.startsWith('D')); if (t) editTx(t.id, null, {y: 2026, m: 3}); })],
  ['거래-고치기-반복', pe(() => { const t = (S.years[2026]?.tx?.[3] || []).find(x => x.id.startsWith('R')); if (t) editTx(t.id, null, {y: 2026, m: 3}); })],
  ['항목-고르기', pe(() => { editTx(null, 5); document.querySelector('#txItemB')?.click(); })],
  ['결제수단-고르기', pe(() => { editTx(null, 5); document.querySelector('#txPayB')?.click(); })],
  ['새-항목-팝업', pe(() => { newItemPop(2026, ['고정비', '변동비'], '변동비'); })],
  ['반복-거래-관리', pe(() => openReps())],
  ['반복-거래-고치기', pe(() => { openReps(); setTimeout(() => document.querySelector('#ed [data-ri]')?.click(), 100); })],
  ['예산-편집', pe(() => { S.month.budget = 3; openBudEdit(); })],
  ['예산-항목-추가', pe(() => openBudAdd())],
  ['항목-거래-목록', pe(() => { const L = S.years[2026]?.budget?.[3] || []; const i = L.findIndex(x => x.kind === '변동비'); if (i >= 0) openItemTx(3, i); })],
  ['분류-관리', pe(() => openCats())],
  ['분류-관리-항목', pe(() => { openCats(); setTimeout(() => document.querySelector('#ed [data-k]')?.click(), 100); })],
  ['검색-결과', pe(() => { openSearch(); const i = document.querySelector('#ed input'); if (i){ i.value = '식비'; i.dispatchEvent(new Event('input', {bubbles: true})); } })],
  ['검색-없음', pe(() => { openSearch(); const i = document.querySelector('#ed input'); if (i){ i.value = 'zzz없는말'; i.dispatchEvent(new Event('input', {bubbles: true})); } })],
  ['자산', pe(() => { S.month.asset = 3; go('asset'); })],
  ['자산-1월', pe(() => { S.month.asset = 1; go('asset'); })],
  ['자산-중분류-상세', pe(() => { go('asset'); const a = S.model?.assets?.[0]; if (a) openMidDetail(a.big, a.mid); })],
  ['잔액-입력-유동', pe(() => editAssetMonth(3, '유동자산'))],
  ['잔액-입력-비유동', pe(() => editAssetMonth(3, '비유동자산'))],
  ['잔액-입력-부채', pe(() => editAssetMonth(3, '부채'))],
  ['자산-항목-팝업', pe(() => { editAssetMonth(3, '유동자산'); const a = S.years[2026]?.assets?.find(x => x.big === '유동자산'); if (a) setTimeout(() => assetItemMenu(3, '유동자산', a), 150); })],
  ['자산-중분류-팝업', pe(() => { editAssetMonth(3, '유동자산'); const a = S.years[2026]?.assets?.find(x => x.big === '유동자산'); if (a) setTimeout(() => midMenu(3, '유동자산', a.mid), 150); })],
  ['자산-새-항목', pe(() => { editAssetMonth(3, '유동자산'); setTimeout(() => addAssetItem(3, '유동자산'), 150); })],
  ['자산-새-중분류', pe(() => { editAssetMonth(3, '유동자산'); setTimeout(() => addAssetMid(3, '유동자산'), 150); })],
  ['목표', pe(() => { S.gview = 'goal'; go('analysis'); })],
  ['목표-은퇴', pe(() => { S.gview = 'retire'; go('analysis'); })],
  ['삭제-확인창', pe(() => { go('home'); ask('', {title: '이 거래를 삭제할까요?', ok: '삭제'}); })],
  ['저장-대기-목록', pe(() => { go('home'); openPending(); })],
  ...['main', 'google', 'share', 'view', 'use', 'lock', 'noti', 'goal', 'gTarget', 'gYear', 'gRate', 'gSave', 'gBase', 'gDiv', 'contact', 'period', 'notice'].map(pg => ['설정-' + pg, pe(`() => { openSheet(); setTimeout(() => sPage('${pg}'), 150); }`)]),
];
for (const st of ['demo', 'empty', 'stress', 'personal']) for (const [n, f] of COMMON) add(st, n, f);
// 개인 시트 상태에서만
add('personal', '가계부-예산-개인보기', pe(() => { S.bview = 'bud'; go('budget'); setScope('p'); }));
add('personal', '가계부-달력-공유보기', pe(() => { S.bview = 'cal'; go('budget'); setScope('s'); }));
add('personal', '거래-고치기-시트줄', pe(() => { setScope('all'); const t = S.yAll[2026].tx[3].find(x => !isP(x.name) && !x.skip && !x.id.startsWith('R')); editTx(t.id, null, {y: 2026, m: 3}); }));
add('personal', '여러건-옮기기', pe(() => { const L = S.years[2026].budget[3]; const i = L.findIndex(x => pOff(x.name) === '생활비' && !isP(x.name)); openItemTx(3, i, null, new Set()); }));
add('personal', '자산-항목-시트줄', pe(() => { editAssetMonth(3, '유동자산'); const a = S.yAll[2026].assets.find(x => x.big === '유동자산' && !isP(x.small)); setTimeout(() => assetItemMenu(3, '유동자산', a), 150); }));
add('personal', '설정-공유-개인', pe(() => { openSheet(); setTimeout(() => { sPage('share'); sh.mates = [{email: 'partner.test@example.com', tag: 'Pt34Cd', own: [S.gfiles[0].id], joined: []}]; shPaint(); }, 150); }));
add('personal', '설정-테스트도구', pe(() => { openSheet(); setTimeout(() => sPage('dev'), 150); }));
for (const k of ['shareJoin', 'accountDel', 'conflict', 'sheetNewer', 'saveFail', 'loginExpired', 'offline', 'sheetGone']) add('personal', '테스트도구-' + k, pe(`() => { devRun('${k}'); }`), {wait: 1200});
// visual-sweep의 처음 화면·은퇴 설계 화면(입력 단계 포함)
const vsKeep = VS.filter(s => /^처음|^은퇴/.test(s.name));

(async () => {
  const b = await chromium.launch(), issues = {}, errs = [], t0 = Date.now();
  for (const [W, theme, fz] of COMBOS){
    const key = `${W}-${theme}-${fz}`, H = Math.round(W * 2.16), dir = path.join(OUT, key); fs.mkdirSync(dir, {recursive: true});
    const ctx = await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, hasTouch: true, isMobile: true, colorScheme: theme, serviceWorkers: 'block'});
    await ctx.addInitScript(() => { const D = Date, fixed = new D(2026, 2, 28, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
    await ctx.addInitScript(t => { try { localStorage.setItem('alv.theme', JSON.stringify(t)); } catch (e) {} }, theme);
    await ctx.addInitScript(`(${pageHelpers})(); (${extraChecks})(); window.__scale = ${fz};`);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${key} ${e.message}`)); p.on('dialog', d => d.accept());
    await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(900);
    await p.addStyleTag({content: '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important}'});
    let n = 0, cur = null;
    const reset = async () => { await p.evaluate(() => { document.querySelectorAll('.dlg-bg').forEach(d => d.querySelector('.dlg-c')?.click()); document.querySelectorAll('.dlg-bg,.psh-bg').forEach(x => x.remove());
      if (typeof H === 'object') H.open = false; if ($('#ed').classList.contains('on')) closeEd(); document.querySelectorAll('#ed.on,.sheet.ed.on').forEach(e => e.classList.remove('on', 'swap')); while (typeof RTX !== 'undefined' && RTX.stack.length) rtxPop(); if (typeof closeSheet === 'function') try { closeSheet(); } catch (e) {} if (typeof busy === 'function') busy(); window.scrollTo(0, 0); }); await p.waitForTimeout(200); };
    const shoot = async (name) => {
      await p.evaluate(() => { __applyScale(); document.querySelectorAll('.toast').forEach(t => t.style.visibility = 'hidden'); }); await p.waitForTimeout(150);
      const found = [...await p.evaluate(() => __check()), ...await p.evaluate(() => __extra())];
      if (found.length) (issues[name] = issues[name] || []).push(...found.map(x => `[${key}] ${x}`));
      if (!SHOT.has(key)) return;
      const base = path.join(dir, String(++n).padStart(3, '0') + '-' + name.replace(/[\/ ]/g, '_')), parts = [];
      await p.evaluate(() => { const s = __scroller(); s.scrollTop = 0; }); await p.waitForTimeout(100);
      for (let k = 0; k < 5; k++){ const f = `${base}.${k}.png`; await p.screenshot({path: f}); parts.push(f);
        const more = await p.evaluate(h => { const s = __scroller(); const b0 = s.scrollTop; s.scrollTop += h * 0.85; return s.scrollTop > b0 + 4; }, H); if (!more) break; await p.waitForTimeout(150);
        const ff = await p.evaluate(() => [...__check(), ...__extra()]); if (ff.length) (issues[name] = issues[name] || []).push(...ff.map(x => `[${key}] ${x}`)); }
      execFileSync('convert', [...parts, '-append', base + '.png']); parts.forEach(f => fs.unlinkSync(f));
    };
    const list = [...L.map(x => ({...x, label: `${x.state}/${x.name}`})), ...vsKeep.map(x => ({...x, state: 'vs', label: `기본/${x.name}`}))];
    for (const sc of list){
      try {
        if (sc.state !== cur && sc.state !== 'vs'){ await STATES[sc.state](p); cur = sc.state; await p.waitForTimeout(400); }
        if (sc.state === 'vs' && cur !== 'vs'){ cur = 'vs'; await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800); }
        await reset();
        await sc.fn(p); await p.waitForTimeout(sc.wait || 600);
        if (sc.steps){ let last = '';
          for (let k = 0; k < 40; k++){ const c = await p.evaluate(() => { const r = RTX.stack.at(-1); return r && r.page === 'setup' ? (r.el.querySelector('#cnt')?.textContent + ' ' + r.el.querySelector('#main')?.innerText.slice(0, 30)).trim() : null; });
            if (!c || c === last) break; last = c; await shoot(`${sc.label}-${String(k + 1).padStart(2, '0')}`); await p.evaluate(() => RTX.stack.at(-1).el.querySelector('#next')?.click()); await p.waitForTimeout(450); }
        } else await shoot(sc.label);
      } catch (e){ errs.push(`${key} ${sc.label}: ${String(e.message).split('\n')[0]}`); try { await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800); cur = null; } catch (e2){} }
    }
    await ctx.close(); process.stdout.write(`${key} (${Math.round((Date.now() - t0) / 1000)}초) `);
  }
  await b.close();
  const rep = []; let tot = 0;
  for (const [k, v] of Object.entries(issues)){ const u = [...new Set(v)]; tot += u.length; rep.push(`■ ${k} (${u.length})\n  ` + u.slice(0, 40).join('\n  ')); }
  fs.writeFileSync(path.join(OUT, 'report.txt'), rep.join('\n') + `\n\n오류 ${errs.length}건\n` + errs.join('\n'));
  console.log(`\n화면 ${L.length + vsKeep.length}종 × ${COMBOS.length}조합 · 지적 ${tot}건 · 오류 ${errs.length}건 → ${OUT}/report.txt`);
})();
