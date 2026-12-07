// 12/7 화면 이동 전수 점검 — 밀어서 넘기기(메뉴·메뉴 안 탭·달)·밀어서 뒤로(편집 화면 겹·설정 상세·은퇴 설계 화면)
//  경로마다 프레임별로 "지금 보이는 화면"의 위치를 기록해서 확인해요
//   1) 넘어가는 순간: 들어오던 화면(옆 화면·아래 깔린 화면)의 위치 = 진짜 화면이 된 뒤 위치 (위아래로 밀림 없음)
//   2) 넘어간 뒤: 화면이 다시 움직이지 않아요(두 번 미끄러짐·0.3초 뒤 맞춰짐·깜빡임 없음)
//   3) 미는 동안: 화면 폭·높이가 그대로(아래 메뉴가 흔들리지 않음)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/nav-sweep.js [--only 이름일부] [--w 390] [--theme dark]
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const arg = (k, d) => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d;
const ONLY = arg('--only', ''), W = +arg('--w', 390), H = 844, THEME = arg('--theme', 'light');
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };

// ── 페이지 안: 지금 화면 찾기·위치 기록 ──
function inPage(){
  const kids = (el, n = 5) => { if (!el) return null; const o = []; for (const c of el.children){ if (c.classList.contains('pglead')) continue; const r = c.getBoundingClientRect(); if (!r.height || getComputedStyle(c).display === 'none') continue; o.push([Math.round(r.left), Math.round(r.top), Math.round(r.height)]); if (o.length >= n) break; } return o; };
  window.__cur = () => {
    const st = typeof RTX === 'object' ? RTX.stack : [], ed = document.querySelector('#ed.on');
    if (st.length){ const L = st.at(-1).el; return {id: 'rtx:' + st.map(x => x.page).join('>') + ':' + (L.querySelector('.qt,.q,h1,h2')?.textContent || '').slice(0, 20), C: L.querySelector(':scope > .wrap') || L}; }
    if (ed) return {id: 'ed:' + (document.querySelector('#edTitle')?.textContent || '') + ':' + (document.querySelector('#segMtx') && typeof mtxKind !== 'undefined' ? mtxKind : [...ed.querySelectorAll('.eseg button.on, .seg button.on')].map(b => b.textContent).join(',')), C: ed};
    if (S.tab === 'settings') return {id: 'set:' + S.spage, C: document.querySelector('#sheet .spage.on')};
    return {id: pageNow() + '@' + S.year + '.' + S.month.budget + '/' + S.month.asset, C: document.querySelector('#view')};
  };
  window.__inc = () => {   // 들어오는(아래 깔린·옆) 화면
    const g = document.querySelector('main.pghost:not(.pghide)'); if (g) return kids(g.classList.contains('pgset') ? g.querySelector('.spage.on') : g);
    const mg = document.querySelector('main.vghost:not(.pghost)'); if (mg) return kids(mg);
    const eu = document.querySelector('.edunder'); if (eu) return kids(eu);
    const su = document.querySelector('.sunder .spage'); if (su) return kids(su);
    const st = typeof RTX === 'object' ? RTX.stack : []; if (st.length > 1 && !st.at(-2).el.hidden){ const u = st.at(-2).el; return kids(u.querySelector(':scope > .wrap') || u); }
    return null; };
  window.__rec = ms => { window.__F = []; const t0 = performance.now();
    const L = () => { const c = __cur(), cr = c.C?.getBoundingClientRect();
      const ps = document.querySelector('.psh-bg .psh');
      __F.push({t: Math.round(performance.now() - t0), id: c.id, cx: cr ? Math.round(cr.left) : null, C: kids(c.C), U: __inc(), vw: document.documentElement.scrollWidth, ih: innerHeight, sh: ps ? Math.round(ps.getBoundingClientRect().top) : null});
      if (performance.now() - t0 < ms) requestAnimationFrame(L); }; L(); };
  // 미는 자리: 밀어서 삭제 줄·달력·차트·입력칸·가로로 넘기는 칸이 아닌 곳
  window.__spot = (x0, avoidCal) => { for (let y = 260; y < 720; y += 20){ const e = document.elementFromPoint(x0, y); if (!e) continue;
      if (e.closest('.swrap,canvas,input,select,textarea,svg.ch,.tscroll,nav.tabs,.fab,.chips,button.fab') || (avoidCal && e.closest('.calcard'))) continue;
      let hs = false; for (let a = e; a && a !== document.body; a = a.parentElement){ const o = getComputedStyle(a).overflowX; if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth + 2) hs = true; }
      if (!hs) return y; } return 300; };
}

async function setup(p){
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto(URL); await p.waitForTimeout(600); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; finishOb();
    const it = md.budget[12].find(i => i.kind === '변동비'); md.tx[12] = [...(md.tx[12] || []), {id: 'Tnav1', d: 3, kind: it.kind, name: it.name, sub: '', amt: 12000, pay: '', memo: '점심'}, {id: 'Tnav2', d: 5, kind: it.kind, name: it.name, sub: '', amt: 30000, pay: '', memo: '장보기'}];
    setYears({2026: md}, {source: 'local'}); setYear(2026);
    const x = rtxDevSample('couple'); RTX.save({done: true, st: x.st, dev: x.app}); });
  await p.evaluate(inPage);
}

// 판정
function judge(name, F, want){
  const id0 = F[0].id, i = F.findIndex(f => f.id !== id0);
  if (i < 0) return P(`${name}: 화면이 넘어가지 않았어요(${id0})`);
  const fin = F.at(-1); if (want && !want(fin.id)) return P(`${name}: 엉뚱한 화면 ${fin.id}`);
  const grow = F.filter(f => f.vw > W + 1 || f.ih !== H); if (grow.length) return P(`${name}: 미는 동안 화면 폭·높이가 바뀜(${grow[0].vw}×${grow[0].ih})`);
  const near = (a, b, tol = 2) => a && b && a.length === b.length && a.every((r, k) => Math.abs(r[0] - b[k][0]) <= tol && Math.abs(r[1] - b[k][1]) <= tol && Math.abs(r[2] - b[k][2]) <= tol);
  // 1) 넘어가는 순간
  const pre = F[i - 1], post = F[i];
  let jump = '';
  if (pre.U && pre.U.length && post.C){ const n = Math.min(pre.U.length, post.C.length, 3); if (!near(pre.U.slice(0, n), post.C.slice(0, n))) jump = `넘어가는 순간 위치가 바뀜 ${JSON.stringify(pre.U.slice(0, n))} → ${JSON.stringify(post.C.slice(0, n))}`; }
  // 2) 넘어간 뒤 다시 움직임
  const after = F.slice(i).filter(f => f.id === fin.id), mv = after.filter(f => f.cx !== fin.cx || !near(f.C, fin.C, 1));
  const dif = (A, B) => { const k = (A || []).findIndex((r, j) => !B || !B[j] || Math.abs(r[0] - B[j][0]) > 1 || Math.abs(r[1] - B[j][1]) > 1 || Math.abs(r[2] - B[j][2]) > 1); return k < 0 ? (A || []).length !== (B || []).length ? 'len' : -1 : k; };
  const move = mv.length ? `넘어간 뒤 ${mv.length}프레임 더 움직임(처음 ${mv[0].t - post.t}ms: x ${mv[0].cx}→${fin.cx}, #${dif(mv[0].C, fin.C)} ${JSON.stringify((mv[0].C || [])[Math.max(0, dif(mv[0].C, fin.C))])}→${JSON.stringify((fin.C || [])[Math.max(0, dif(mv[0].C, fin.C))])})` : '';
  if (jump || move) P(`${name}: ${[jump, move].filter(Boolean).join(' / ')}`); else OK(`${name}: ${id0.split('@')[0]} → ${fin.id.split('@')[0]}`);
}

// 버튼·뒤로 버튼처럼 일부러 넣은 짧은 움직임이 있는 이동: 움직임은 한 번만(끊겼다 다시 움직이지 않음), 0.5초 안에 끝, 그 뒤 그대로
function judgeAnim(name, F, want){
  const id0 = F[0].id, i = F.findIndex(f => f.id !== id0);
  if (i < 0) return P(`${name}: 화면이 넘어가지 않았어요(${id0})`);
  const fin = F.at(-1); if (want && !want(fin.id)) return P(`${name}: 엉뚱한 화면 ${fin.id}`);
  if (F.some(f => f.vw > W + 1 || f.ih !== H)) return P(`${name}: 화면 폭·높이가 바뀜`);
  const near = (a, b) => a && b && a.length === b.length && a.every((r, k) => Math.abs(r[0] - b[k][0]) <= 1 && Math.abs(r[1] - b[k][1]) <= 1 && Math.abs(r[2] - b[k][2]) <= 1);
  const after = F.slice(i).filter(f => f.id === fin.id), mov = after.map(f => f.cx !== fin.cx || !near(f.C, fin.C));
  let seg = 0; mov.forEach((m, k) => { if (m && !mov[k - 1]) seg++; });
  const lastK = mov.lastIndexOf(true), dur = lastK < 0 ? 0 : after[lastK].t - after[0].t;
  if (seg > 1) P(`${name}: 넘어간 뒤 ${seg}번 나눠 움직임(두 번 미끄러짐)`); else if (dur > 520) P(`${name}: 움직임이 ${dur}ms로 길어요`); else OK(`${name}: ${id0.split('@')[0]} → ${fin.id.split('@')[0]}${dur ? ` (움직임 ${dur}ms 한 번)` : ''}`);
}
// 아래에서 올라온 창 닫기: 닫히는 동안 위로 되튀지 않고 0.45초 안에 사라져요, 뒤 화면은 그대로
function judgeSheet(name, F, wantId, lim = 700){
  const k0 = F.findIndex(f => f.sh == null); const open = F.slice(0, k0 < 0 ? F.length : k0).map(f => f.sh);
  if (k0 < 0) return P(`${name}: 창이 닫히지 않았어요`);
  let up = 0; for (let k = 1; k < open.length; k++) if (open[k] < open[k - 1] - 2) up++;
  const fin = F.at(-1), back = F.slice(k0).filter(f => f.cx !== fin.cx).length, dur = F[k0].t - F[0].t;
  if (wantId && !wantId(fin.id)) return P(`${name}: 닫힌 뒤 화면 ${fin.id}`);
  if (up) P(`${name}: 닫히다가 위로 되튐(${up}프레임) ${JSON.stringify(open.slice(0, 12))}`); else if (back) P(`${name}: 닫힌 뒤 뒤 화면이 움직임`); else if (dur > lim) P(`${name}: 닫히는 데 ${dur}ms`); else OK(`${name}: 끊김 없이 닫힘(${dur}ms)`);
}

(async () => {
  const b = await chromium.launch();
  const run = async (name, prep, gesture, want, ms = 2600, J = judge) => {
    if (ONLY && !name.includes(ONLY)) return;
    const ctx = await b.newContext({viewport: {width: W, height: H}, hasTouch: true, isMobile: true, colorScheme: THEME}); const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-07T09:00:00+09:00'));
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    try {
      await setup(p); const cd = await ctx.newCDPSession(p);
      const T = (type, x, y) => cd.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
      const swipe = async (x0, y, dx, steps = 10) => { await T('touchStart', x0, y); for (let k = 1; k <= steps; k++) await T('touchMove', x0 + dx * k / steps, y); await T('touchEnd'); };
      await prep(p); await p.waitForTimeout(1500);
      // 은퇴 계산(워커)이 미리 그린 옆 화면까지 끝난 뒤에 밀어요 — 점검 기계가 바쁠 때 '계산 중'이 늦게 채워지는 건 화면 이동 문제가 아니라서
      await p.waitForFunction(() => ![...document.querySelectorAll('main')].some(m => /계산 중/.test(m.textContent)), null, {timeout: 8000}).catch(() => {}); await p.waitForTimeout(200);
      await p.evaluate(ms => __rec(ms), ms); await gesture(p, swipe); await p.waitForTimeout(ms + 200);
      J(name, await p.evaluate(() => __F), want);
      if (errs.length) P(`${name}: 오류 ${errs[0]}`);
    } catch (e){ P(`${name}: 점검 실패 ${e.message.split('\n')[0]}`); }
    await ctx.close();
  };
  const ev = (p, f, a) => p.evaluate(f, a);
  const pageSwipe = dir => async (p, swipe) => { const y = await ev(p, () => __spot(195, true)); await swipe(195, y, dir * 180); };
  const edge = async (p, swipe) => { await swipe(10, 420, 280, 12); };

  console.log('── 메뉴·메뉴 안 탭 밀어서 넘기기 ──');
  const pages = ['home', 'budget:cal', 'budget:bud', 'budget:rep', 'asset', 'analysis:goal', 'analysis:retire', 'settings'];
  for (let k = 0; k < pages.length; k++){
    for (const dir of [-1, 1]){ const to = pages[k - dir]; if (!to) continue;   // 왼쪽으로 밀면(dir -1) 다음 화면
      for (const sc of [0, 300]){ if (sc && ['settings', 'analysis:retire'].includes(pages[k])) continue;
        await run(`${pages[k]} → ${to}${sc ? ' (스크롤 ' + sc + ')' : ''}`, async p => { await ev(p, ([pg, sc]) => { goPage(pg); setTimeout(() => scrollTo(0, sc), 300); }, [pages[k], sc]); },
          pageSwipe(dir), id => id.startsWith(to.startsWith('settings') ? 'set:' : to)); } } }

  console.log('── 달 넘기기 ──');
  for (const dir of [-1, 1]) await run(`가계부 달력 달 넘기기 ${dir < 0 ? '다음 달' : '이전 달'}`, async p => { await ev(p, () => { goPage('budget:cal'); S.month.budget = 11; render(); }); },
    async (p, swipe) => { const y = await ev(p, () => { const c = document.querySelector('.calcard').getBoundingClientRect(); return Math.round(c.top + c.height / 2); }); await swipe(195, y, dir * 200); });

  console.log('── 편집 화면 겹 · 밀어서 뒤로 ──');
  const edBack = (name, open, want) => run(name, async p => { await ev(p, () => goPage('budget:cal')); await p.waitForTimeout(300); await open(p); }, edge, want);
  await edBack('반복 거래 목록 › 반복 거래 수정 → 뒤로', async p => { await ev(p, () => openReps()); await p.waitForTimeout(500); await ev(p, () => document.querySelector('#ed .rpw [data-ri]').click()); }, id => id.startsWith('ed:반복 거래:'));
  await edBack('이 달 거래 › 거래 → 뒤로', async p => { await ev(p, () => openMonthTx(2026, 12)); await p.waitForTimeout(500); await ev(p, () => document.querySelector('#ed [data-tx]').click()); }, id => /^ed:12월/.test(id));
  await edBack('예산 편집 › 예산 추가 → 뒤로', async p => { await ev(p, () => openBudEdit()); await p.waitForTimeout(500); await ev(p, () => [...document.querySelectorAll('#ed button')].find(b => /예산 추가/.test(b.textContent)).click()); }, id => id.startsWith('ed:') && !id.startsWith('ed:예산 추가'));
  await edBack('항목 거래 목록 › 거래 → 뒤로', async p => { await ev(p, () => { const i = (S.years[2026].budget[12] || []).findIndex(x => x.kind === '변동비'); openItemTx(12, i, () => closeEd()); }); await p.waitForTimeout(500); await ev(p, () => document.querySelector('#ed [data-tx]').click()); }, id => id.startsWith('ed:') && !id.startsWith('ed:거래'));
  await edBack('거래 추가 → 밀어서 닫기', async p => { await ev(p, () => editTx(null)); }, id => id.startsWith('budget:cal'));
  await edBack('반복 거래 목록 → 밀어서 닫기', async p => { await ev(p, () => openReps()); }, id => id.startsWith('budget:cal'));
  await run('자산 잔액 입력 → 밀어서 닫기', async p => { await ev(p, () => goPage('asset')); await p.waitForTimeout(300); await ev(p, () => editAssetMonth(3)); }, edge, id => id.startsWith('asset'));

  console.log('── 편집 화면 안 탭 밀기 ──');
  for (const dir of [-1, 1]) await run(`이 달 거래 안 탭 ${dir < 0 ? '→' : '←'}`, async p => { await ev(p, () => goPage('budget:cal')); await p.waitForTimeout(300); await ev(p, () => openMonthTx(2026, 12)); await p.waitForTimeout(400);
    if (dir > 0) await ev(p, () => [...document.querySelectorAll('#ed .eseg button, #ed .seg button')][1]?.click()); }, async (p, swipe) => { await swipe(195, 500, dir * 200); }, id => id.startsWith('ed:'));

  console.log('── 설정 상세 · 밀어서 뒤로 ──');
  const sgo = await (async () => { const ctx = await b.newContext({viewport: {width: W, height: H}}); const p = await ctx.newPage(); await setup(p); await ev(p, () => go('settings')); await p.waitForTimeout(400);
    const r = await ev(p, () => ({main: [...new Set([...document.querySelectorAll('#sheet .spage[data-page=main] [data-go]')].map(e => e.dataset.go))], goal: [...new Set([...document.querySelectorAll('#sheet .spage[data-page=goal] [data-go]')].map(e => e.dataset.go))]})); await ctx.close(); return r; })();
  for (const g of sgo.main.filter(g => !['contact', 'share'].includes(g)).slice(0, 12)) await run(`설정 › ${g} → 뒤로`, async p => { await ev(p, g => { go('settings'); setTimeout(() => { syncSheet(); sPage(g); }, 200); }, g); }, edge, id => id === 'set:main');
  for (const g of sgo.goal.filter(g => g !== 'main').slice(0, 6)) await run(`목표 설정 › ${g} → 뒤로`, async p => { await ev(p, g => { go('settings'); setTimeout(() => { syncSheet(); sPage('goal'); setTimeout(() => sPage(g), 200); }, 200); }, g); }, edge, id => id === 'set:goal');

  console.log('── 은퇴 설계 화면 · 밀어서 뒤로 ──');
  const rtx = (name, open, want) => run(name, async p => { await ev(p, () => goPage('analysis:retire')); await p.waitForTimeout(1500); await open(p); await p.waitForTimeout(800); }, edge, want, 3000);
  await rtx('은퇴 레포트 → 뒤로', async p => ev(p, () => rtxReportOpen()), id => id.startsWith('analysis:retire'));
  await rtx('계획 개선하기 → 뒤로', async p => ev(p, () => rtxImproveOpen()), id => id.startsWith('analysis:retire'));
  await rtx('계산 내역 → 뒤로', async p => ev(p, () => rtxDetailOpen(null)), id => id.startsWith('analysis:retire'));
  await rtx('조건 수정(확인 화면) → 뒤로', async p => ev(p, () => rtxSetupOpen('review')), id => id.startsWith('analysis:retire'));
  await rtx('조건 수정 › 한 단계 → 뒤로(확인 화면으로)', async p => { await ev(p, () => rtxSetupOpen('review')); await p.waitForTimeout(600); await ev(p, () => RTX.stack.at(-1).el.querySelector('[data-go]')?.click()); }, id => id.startsWith('rtx:setup'));
  await rtx('은퇴 레포트 › 계산 내역 → 뒤로', async p => { await ev(p, () => rtxReportOpen()); await p.waitForTimeout(600); await ev(p, () => rtxDetailOpen(null)); }, id => id.startsWith('rtx:report'));

  console.log('── ‹ 뒤로 버튼 · 안드로이드 뒤로 ──');
  const btn = (name, open, act, want) => run(name, async p => { await ev(p, () => goPage('budget:cal')); await p.waitForTimeout(300); await open(p); await p.waitForTimeout(500); }, async p => act(p), want, 2000, judgeAnim);
  const repDetail = async p => { await ev(p, () => openReps()); await p.waitForTimeout(500); await ev(p, () => document.querySelector('#ed .rpw [data-ri]').click()); };
  await btn('반복 거래 수정 ‹ 뒤로', repDetail, p => ev(p, () => $('#edBack, #edX')?.click()), id => id.startsWith('ed:반복 거래:'));
  await btn('반복 거래 수정 안드로이드 뒤로', repDetail, p => ev(p, () => history.back()), id => id.startsWith('ed:반복 거래:'));
  await btn('이 달 거래 › 거래 ‹ 뒤로', async p => { await ev(p, () => openMonthTx(2026, 12)); await p.waitForTimeout(500); await ev(p, () => document.querySelector('#ed [data-tx]').click()); }, p => ev(p, () => $('#edBack, #edX')?.click()), id => /^ed:12월/.test(id));
  await btn('거래 추가 ‹ 닫기', async p => ev(p, () => editTx(null)), p => ev(p, () => $('#edBack, #edX')?.click()), id => id.startsWith('budget:cal'));
  await btn('거래 추가 안드로이드 뒤로', async p => ev(p, () => editTx(null)), p => ev(p, () => history.back()), id => id.startsWith('budget:cal'));
  const setBtn = (name, g, act) => run(name, async p => { await ev(p, g => { go('settings'); setTimeout(() => { syncSheet(); sPage(g); }, 200); }, g); }, async p => act(p), id => id === 'set:main', 2000, judgeAnim);
  await setBtn('설정 › 화면 ‹ 뒤로', 'view', p => ev(p, () => document.querySelector('#sheet .spage.on .sback, #sheet .spage.on [data-go="main"]')?.click()));
  await setBtn('설정 › 화면 안드로이드 뒤로', 'view', p => ev(p, () => history.back()));
  const rtBtn = (name, open, act) => run(name, async p => { await ev(p, () => goPage('analysis:retire')); await p.waitForTimeout(1500); await open(p); await p.waitForTimeout(800); }, async p => act(p), id => id.startsWith('analysis:retire'), 3000, judgeAnim);
  await rtBtn('은퇴 레포트 ‹ 뒤로', p => ev(p, () => rtxReportOpen()), p => ev(p, () => RTX.stack.at(-1).el.querySelector('.rbk, #back, [aria-label="뒤로"]')?.click()));
  await rtBtn('은퇴 레포트 안드로이드 뒤로', p => ev(p, () => rtxReportOpen()), p => ev(p, () => history.back()));

  console.log('── 거래 추가 지출·수입·저축 밀기 ──');
  for (const dir of [-1, 1]) await run(`거래 추가 종류 밀기 ${dir < 0 ? '→' : '←'}`, async p => { await ev(p, () => goPage('budget:cal')); await p.waitForTimeout(300); await ev(p, () => editTx(null)); await p.waitForTimeout(400);
    if (dir > 0) await ev(p, () => document.querySelector('#txKind [data-v="1"]').click()); }, async (p, swipe) => { const y = await ev(p, () => { const r = document.querySelector('#ed .frm .fr.tap').getBoundingClientRect(); return Math.round(r.y + r.height / 2); }); await swipe(dir < 0 ? 300 : 120, y, dir * 200); }, id => id.startsWith('ed:'), 2000, judgeAnim);

  console.log('── 아래에서 올라오는 창 ──');
  const sheet = (name, close, lim) => run(name, async p => { await ev(p, () => goPage('budget:cal')); await p.waitForTimeout(300); await ev(p, () => editTx(null)); await p.waitForTimeout(400); await ev(p, () => document.querySelector('#txPayB').click()); await p.waitForTimeout(500); },
    close, id => id.startsWith('ed:'), 1500, (n, F, w) => judgeSheet(n, F, w, lim));
  await sheet('결제수단 창 끌어 내려 닫기', async (p, swipe) => { const r = await ev(p, () => { const g = document.querySelector('.psh .psh-g, .psh .psh-t').getBoundingClientRect(); return [Math.round(g.x + g.width / 2), Math.round(g.y + g.height / 2)]; });
    const cd = await p.context().newCDPSession(p); const T = (type, y) => cd.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x: r[0], y}]});
    await T('touchStart', r[1]); for (let k = 1; k <= 10; k++) await T('touchMove', r[1] + k * 25); await T('touchEnd'); }, 1200);   // 끄는 시간 포함
  await sheet('결제수단 창 바깥 눌러 닫기', async p => { await p.mouse.click(195, 60); });
  await sheet('결제수단 창 고르면 닫힘', async p => { await ev(p, () => document.querySelector('.psh .psh-b [data-p]')?.click()); });

  await b.close();
  console.log(bad.length ? `\n문제 ${bad.length}건` : '\n문제 없음'); process.exit(bad.length ? 1 : 0);
})();
