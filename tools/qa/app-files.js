// 파일·처음 화면 점검(1.0.58 전 추가). 구글 연결 없이 확인할 수 있는 것만:
//  1) 백업 파일 만들기(설정 → 버튼) → 내려받은 파일을 다시 읽으면 앱 데이터와 같은지(연도마다, 거래·반복·예산·자산)
//  2) 엑셀 파일 가져오기: 내보낸 파일 / 같은 연도 덮어쓰기 확인 / 엉뚱한 파일(글자 파일·빈 엑셀·다른 표) → 쉬운 말 안내
//  3) 처음 화면: 소개 → 앱만 사용하기 → 목표 → 시작 / 뒤로 / 예시로 둘러보기 / 구글(설정 없음)
//  4) 설정: 새 연도 추가(전년도 항목 가져오기·중복·잘못된 값), 예시 데이터로 바꾸기, 처음 화면으로(데이터·은퇴 설계 지움)
//  5) 은퇴 설계 엑셀 다운로드: 파일 숫자가 결과 화면·계산과 같은지
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/app-files.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const URL = 'http://localhost:8811/index.html';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-files-'));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, acceptDownloads: true});
  const p = await ctx.newPage(); const errs = [], problems = [], ok = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errs.push('console ' + m.text().slice(0, 200)); });
  p.on('dialog', d => { problems.push('기본 확인 창이 떴어요: ' + d.message()); d.accept(); });
  const P = m => problems.push(m), OK = m => ok.push(m), wait = ms => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a);
  const toast = () => ev(() => { const t = window.__toasts || []; window.__toasts = []; return t.at(-1) || ''; });
  const dlg = () => ev(() => { const d = document.querySelector('.dlg-bg:not(.out)'); return d ? d.innerText.replace(/\s+/g, ' ').trim() : null; });
  const dlgPress = (okBtn, value) => ev(({okBtn, value}) => { const d = document.querySelector('.dlg-bg:not(.out)'); if (!d) return false; const i = d.querySelector('.dlg-i'); if (i && value != null) i.value = value; d.querySelector(okBtn ? '.dlg-o' : '.dlg-c').click(); return true; }, {okBtn, value});
  const openSet = async () => { await ev(() => openSheet()); await wait(300); };
  const click = async sel => { await ev(s => { const e = document.querySelector(s); if (!e) throw new Error('없음 ' + s); e.click(); }, sel); await wait(300); };
  const visible = sel => ev(s => { const e = document.querySelector(s); return !!(e && e.offsetParent); }, sel);
  // 앱 데이터를 비교하기 쉬운 모양으로
  const snap = () => ev(() => { const o = {}; for (const y of yearsList()) { const M = S.years[y];
      o[y] = {txMode: !!M.txMode, assets: M.assets.map(a => [a.big, a.mid, a.small, ...a.v.map(v => v ?? null)].join('|')),
        budget: Object.fromEntries(Object.entries(M.budget).map(([m, L]) => [m, L.map(i => [i.kind, i.name, i.filled || M.txMode ? i.amt : '', i.memo || '', M.txMode ? (i.bud ?? '') : '', M.txMode ? (i.subs || []).join(',') : ''].join('|'))])),
        tx: M.txMode ? Object.fromEntries(Object.entries(M.tx).map(([m, L]) => [m, L.map(t => [t.d, t.kind, t.name, t.sub || '', t.amt, t.pay || '', t.memo || '', t.id].join('|')).sort()])) : null,
        reps: M.txMode ? Object.fromEntries(Object.entries(M.reps).map(([m, L]) => [m, L.map(r => [r.day, r.kind, r.name, r.sub || '', r.amt, r.pay || '', r.memo || ''].join('|')).sort()])) : null}; }
    return o; });
  const diff = (a, z, pre = '') => { const out = []; if (JSON.stringify(a) === JSON.stringify(z)) return out;
    if (a && z && typeof a === 'object' && typeof z === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(z)])) out.push(...diff(a[k], z[k], pre + '.' + k)); return out; }
    return [`${pre}: ${JSON.stringify(a)} → ${JSON.stringify(z)}`]; };

  await p.addInitScript(() => { window.__toasts = []; document.addEventListener('DOMContentLoaded', () => { const t = document.querySelector('#toast'); new MutationObserver(() => t.textContent && window.__toasts.push(t.textContent)).observe(t, {childList: true, characterData: true, subtree: true}); }); });
  await p.goto(URL); await wait(900);
  await ev(() => { localStorage.clear(); }); await p.reload(); await wait(900);
  // ── 3) 처음 화면 ──
  const intro = await ev(() => ({ob: document.body.classList.contains('onboarding'), btns: [...document.querySelectorAll('#view button')].map(b => b.textContent.trim())}));
  if (!intro.ob || !intro.btns.includes('시작하기') || !intro.btns.includes('예시로 둘러보기')) P('처음 화면이 안 나옴: ' + JSON.stringify(intro)); else OK('처음 화면(소개)');
  const obS = () => ev(() => ({st: S.ob.step, cnt: document.querySelector('#obL .cnt')?.textContent, off: document.querySelector('#obNext')?.disabled, opts: [...document.querySelectorAll('#obL .opt')].map(o => o.querySelector('b').textContent + (o.classList.contains('on') ? '*' : '') + (o.getAttribute('aria-disabled') ? '!' : ''))}));
  const opt = t => ev(t => [...document.querySelectorAll('#obL .opt')].find(o => o.querySelector('b').textContent === t).click(), t);
  // 함께: 누구와 → 어디에(이 휴대폰 막힘) → 목표 4단계 중 3 → 시트 시작 방법 3가지 → 초대 링크 받았어요 안내 (구글 로그인 직전까지만)
  await click('#obNext'); let r = await obS();
  if (r.st !== 'who' || r.cnt !== '1/4' || !r.off) P('누구와 단계: ' + JSON.stringify(r)); else OK('누구와(1/4): 고르기 전 다음 막힘');
  await opt('배우자·가족과 함께'); await click('#obNext'); r = await obS();
  if (r.st !== 'where' || r.opts.join() !== '내 구글 시트*,이 휴대폰에만!') P('함께 → 어디에: ' + JSON.stringify(r)); else OK('함께 → 저장 위치는 구글 시트(이 휴대폰 막힘)');
  await opt('이 휴대폰에만'); await wait(100); r = await obS(); const tt = await toast();
  if (r.opts[1].includes('*') || !/구글 시트가 필요/.test(tt || '')) P('이 휴대폰 눌림: ' + JSON.stringify(r) + tt); else OK('이 휴대폰 누르면 안내: ' + tt);
  await click('#obNext'); r = await obS(); if (r.st !== 'goal' || r.cnt !== '3/4') P('목표 단계: ' + JSON.stringify(r));
  await click('#obNext'); r = await obS();
  if (r.st !== 'sheet' || r.opts.length !== 3 || !r.off) P('시트 시작 방법: ' + JSON.stringify(r)); else OK('함께 쓸 가계부 시작 방법 3가지(4/4)');
  await opt('초대 링크를 받았어요'); const nx = await ev(() => document.querySelector('#obNext').textContent); await click('#obNext'); r = await obS();
  const jb = await ev(() => [document.querySelector('#obL .q').textContent, document.querySelector('#obSkip')?.textContent, !!document.querySelector('#obNext')]);
  if (nx !== '다음' || r.st !== 'join' || jb[1] !== '혼자 먼저 시작할게요' || jb[2]) P('초대 링크 받았어요: ' + JSON.stringify([nx, r, jb])); else OK('초대 링크 받았어요 → 링크를 눌러 주세요 안내');
  for (const want of ['sheet', 'goal', 'where', 'who']){ await click('#obBack'); if ((await ev(() => S.ob.step)) !== want) P('뒤로 → ' + want + ' 아님'); }
  OK('뒤로: 안내 → 시트 → 목표 → 어디에 → 누구와');
  // 혼자 + 이 휴대폰: 3단계
  await opt('혼자 쓸게요'); await click('#obNext'); r = await obS();
  if (r.opts.join() !== '내 구글 시트*,이 휴대폰에만') P('혼자 → 어디에: ' + JSON.stringify(r));
  await opt('이 휴대폰에만'); await click('#obNext'); r = await obS();
  if (r.st !== 'goal' || r.cnt !== '3/3' || (await ev(() => document.querySelector('#obNext').textContent)) !== '시작하기') P('혼자·이 휴대폰 목표: ' + JSON.stringify(r)); else OK('혼자·이 휴대폰: 목표(3/3) 시작하기');
  await ev(() => { document.querySelector('#obGoal').value = ''; }); await click('#obNext');
  if ((await ev(() => S.ob.step)) !== 'goal') P('목표를 비웠는데 시작됨'); else OK('목표 빈칸 막기: ' + await toast());
  await ev(() => { [...document.querySelectorAll('#obL .chips button')].find(b => /5억/.test(b.textContent)).click(); }); await wait(100);
  if ((await ev(() => document.querySelector('#obGoal').value)) !== '5') P('5억 칩을 눌렀는데 입력칸이 5가 아님');
  await click('#obNext'); await wait(800);
  { const r = await ev(() => ({tab: S.tab, src: S.meta.source, goal: S.goal.target, ob: document.body.classList.contains('onboarding'), y: yearsList(), edit: canEdit(), items: (S.years[S.year].budget[1] || []).length}));
    if (r.ob || r.src !== 'local' || r.goal !== 5e8 || !r.edit || !r.items) P('앱만 사용하기 시작 상태: ' + JSON.stringify(r)); else OK(`앱만 사용하기 시작(${r.y}년, 항목 ${r.items}개, 목표 5억)`); }
  await p.reload(); await wait(900);
  if (await ev(() => document.body.classList.contains('onboarding'))) P('시작한 뒤 다시 열면 처음 화면이 또 나옴'); else OK('다시 열어도 그대로');

  // ── 4) 새 연도 추가 ──
  const Y = new Date().getFullYear();
  await ev(() => { const M = S.years[S.year]; M.budget[3][0].amt = 123; M.budget[3][0].filled = true; LS.set('years', S.years); });
  await openSet(); if (!(await visible('#btnAddYear'))) P('설정에 새 연도 추가 버튼이 안 보임');
  await click('#btnAddYear'); { const v = await ev(() => document.querySelector('.dlg-bg .dlg-i')?.value); if (v !== String(Y + 1)) P('새 연도 입력 창 기본값: ' + v); }
  await dlgPress(true); await wait(500);
  { const r = await ev(Y => ({ys: yearsList(), cur: S.year, same: JSON.stringify(S.years[Y + 1]?.budget[1].map(i => i.name)) === JSON.stringify(S.years[Y].budget[1].map(i => i.name)), empty: (S.years[Y + 1]?.budget[3] || []).every(i => !i.amt), txMode: S.years[Y + 1]?.txMode === S.years[Y].txMode, t: document.querySelector('#toast').textContent}), Y);
    if (!r.ys.includes(Y + 1) || r.cur !== Y + 1 || !r.same || !r.empty || !r.txMode) P('새 연도 추가 결과: ' + JSON.stringify(r)); else OK('새 연도 추가: ' + r.t); }
  await openSet(); await click('#btnAddYear'); await dlgPress(true, String(Y)); await wait(300); { const t = await toast(); if (!/이미 있어요/.test(t)) P('있는 연도를 또 추가할 때 안내: ' + t); else OK('같은 연도: ' + t); }
  await openSet(); await click('#btnAddYear'); await dlgPress(true, '20x'); await wait(300); { const t = await toast(); if (!/숫자/.test(t)) P('잘못된 연도 안내: ' + t); else OK('잘못된 연도: ' + t); }
  await openSet(); await click('#btnAddYear'); await dlgPress(false); await wait(300); if ((await ev(() => yearsList().length)) !== 2) P('새 연도 취소했는데 연도 수가 바뀜');
  await ev(() => closeSheet && closeSheet()); await wait(200);

  // ── 1) 백업 파일: 예시 데이터를 이 기기 저장으로 바꾼 뒤 거래를 몇 개 넣고 내보내기 ──
  await ev(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo2025.xlsx', 'demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; } setYears(ys, {source: 'local'}); render(); }); await wait(600);
  await ev(() => { const y = Math.max(...yearsList()), M = S.years[y];
    if (M.txMode) { M.tx[2] = M.tx[2] || []; M.tx[2].push({id: 'qa1', d: 9, kind: '변동비', name: M.budget[2].find(i => i.kind === '변동비').name, sub: '', amt: 12345, pay: '카드', memo: '쉼표, "따옴표"·<태그>'}); recalcMonth(M, 2); }
    LS.set('years', S.years); });
  const before = await snap();
  const dls = []; p.on('download', d => dls.push(d));
  await openSet(); if (!(await visible('#btnExport'))) P('설정에 백업 파일 만들기 버튼이 안 보임');
  await click('#btnExport'); await wait(2500);
  if (dls.length !== Object.keys(before).length) P(`백업 파일 수 ${dls.length} (연도 ${Object.keys(before).length})`);
  const files = []; for (const d of dls) { const f = path.join(TMP, `backup-${files.length}.xlsx`); await d.saveAs(f); files.push(f); }
  OK('백업 파일 ' + files.length + '개 / ' + await toast());
  // 내려받은 파일을 다시 읽어서 비교
  const fileOf = {};
  for (const f of files) {
    const b64 = fs.readFileSync(f).toString('base64');
    const back = await ev(b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const M = parseWorkbook(u.buffer);
      return {year: M.year, txMode: !!M.txMode, assets: M.assets.map(a => [a.big, a.mid, a.small, ...a.v.map(v => v ?? null)].join('|')),
        budget: Object.fromEntries(Object.entries(M.budget).map(([m, L]) => [m, L.map(i => [i.kind, i.name, i.filled || M.txMode ? i.amt : '', i.memo || '', M.txMode ? (i.bud ?? '') : '', M.txMode ? (i.subs || []).join(',') : ''].join('|'))])),
        tx: M.txMode ? Object.fromEntries(Object.entries(M.tx).map(([m, L]) => [m, L.map(t => [t.d, t.kind, t.name, t.sub || '', t.amt, t.pay || '', t.memo || '', t.id].join('|')).sort()])) : null,
        reps: M.txMode ? Object.fromEntries(Object.entries(M.reps).map(([m, L]) => [m, L.map(r => [r.day, r.kind, r.name, r.sub || '', r.amt, r.pay || '', r.memo || ''].join('|')).sort()])) : null}; }, b64);
    const y = back.year; delete back.year; fileOf[y] = f; const d = diff(before[y], back);
    if (d.length) P(`${y}년 백업 파일을 다시 읽으면 달라짐(${d.length}곳): ` + d.slice(0, 4).join(' / ')); else OK(`${y}년 백업 → 다시 읽기 같음`);
  }
  // ── 2) 가져오기 ──
  // 파일 이름은 영어로: Playwright가 한글·띄어쓰기 이름 파일은 두 번째부터 넣지 못해요(앱 문제 아님)
  const setFile = async f => { await p.setInputFiles('#fileInput', f); await wait(900); };
  const lastY = Math.max(...Object.keys(before).map(Number)), lastF = fileOf[lastY];
  if (lastF) {
    await ev(y => { S.years[y].tx[2] = (S.years[y].tx[2] || []).filter(t => t.id !== 'qa1'); LS.set('years', S.years); }, lastY);
    await setFile(lastF); { const d = await dlg(); if (!d || !d.includes(`${lastY}년`)) P('같은 연도 파일을 가져올 때 덮어쓰기 확인이 없음: ' + d); else OK('덮어쓰기 확인: ' + d); }
    await dlgPress(false); await wait(300); if (await ev(y => (S.years[y].tx[2] || []).some(t => t.id === 'qa1'), lastY)) P('취소했는데 파일 내용으로 바뀜');
    await setFile(lastF); await dlgPress(true); await wait(600);
    { const r = await ev(y => ({has: (S.years[y].tx[2] || []).some(t => t.id === 'qa1'), ys: yearsList(), src: S.meta.source}), lastY);
      if (!r.has || r.ys.length !== Object.keys(before).length || r.src !== 'local') P('가져오기 결과: ' + JSON.stringify(r)); else OK('가져오기(다른 연도는 그대로): ' + await toast()); }
  }
  const bad = [['text.xlsx', 'hello,world\n1,2'], ['empty.xlsx', ''], ['image.xlsx', Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])]];
  for (const [n, c] of bad) fs.writeFileSync(path.join(TMP, n), c);
  // 다른 사람이 만든 표(양식이 다른 엑셀)
  await ev(() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['이름', '금액'], ['커피', 4500]]), 'Sheet1'); window.__other = XLSX.write(wb, {type: 'base64', bookType: 'xlsx'}); });
  fs.writeFileSync(path.join(TMP, 'other.xlsx'), Buffer.from(await ev(() => window.__other), 'base64'));
  const keep = await snap();
  for (const n of ['text.xlsx', 'empty.xlsx', 'image.xlsx', 'other.xlsx']) {
    await setFile(path.join(TMP, n));const d = await dlg(); if (d) { P(`${n}: 확인 창이 떴어요(${d})`); await dlgPress(false); }
    const t = await toast(); const same = JSON.stringify(await snap()) === JSON.stringify(keep);
    if (!same) P(`${n}: 엉뚱한 파일인데 데이터가 바뀜`);
    if (!t) P(`${n}: 아무 안내 없음`); else if (/[A-Za-z]{4,}|undefined|null|NaN/.test(t.replace('.xlsx', ''))) P(`${n}: 안내에 영어·코드 말: «${t}»`); else OK(`${n}: «${t}»`);
  }
  { const n = path.join(TMP, 'template.xlsx'); fs.copyFileSync(path.join(__dirname, '../../template.xlsx'), n); await setFile(n); const d = await dlg(); if (d) await dlgPress(false); OK('빈 양식(template.xlsx): ' + (d || await toast())); }

  // ── 5) 은퇴 설계 엑셀 ──
  for (const base of ['couple', 'retired']) {
    await ev(base => { const x = rtxDevSample(base); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); }, base);
    await ev(() => rtxResultOpen()); await wait(2500);
    const n0 = dls.length; await ev(() => { const el = RTX.stack.at(-1).el; el.querySelector('#xlsx').click(); }); await wait(3000);
    if (dls.length === n0) { P(`은퇴 엑셀(${base}): 파일이 안 만들어짐 / ${await ev(() => (RTX.stack.at(-1).el.querySelector('.rtx-toast,.toast') || {}).textContent)}`); }
    else { const d = dls.at(-1), f = path.join(TMP, `retire-${base}.xlsx`); await d.saveAs(f);
      const chk = await ev(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(u.buffer);
        const N = await rtxPlanNow(), rows = N.r.rows, el = RTX.stack.at(-1).el, out = {sheets: wb.worksheets.map(w => w.name), bad: [], txt: []};
        // 시트마다 머리글(5번째 줄) 기준으로 읽기
        const read = name => { const ws = wb.getWorksheet(name); const H = ws.getRow(5).values.map(v => typeof v === 'string' ? v : ''); const R = [];
          ws.eachRow((r, i) => { if (i > 5) R.push(Object.fromEntries(H.map((h, j) => [h, r.getCell(j || 1).value]).filter(([h]) => h))); }); return {H: H.filter(Boolean), R}; };
        const A = read('나이별 자산'), Wd = read('꺼내 쓰는 돈');
        out.cols = Wd.H.join('|');
        const gi = Wd.H.indexOf('꺼낸 돈'), minus = Wd.H.slice(gi + 1, -1);   // 세금·건보료, 남은 빚 갚기, 다시 투자(음수)
        for (const r of Wd.R) { const src = Wd.H.slice(1, gi).reduce((t, h) => t + (r[h] || 0), 0), net = r['꺼낸 돈'] + minus.reduce((t, h) => t + (r[h] || 0), 0);
          if (Math.abs(src - r['꺼낸 돈']) > gi && out.bad.length < 4) out.bad.push(`꺼내 쓰는 돈 ${r['나이']}세: 칸 합 ${src} ≠ 꺼낸 돈 ${r['꺼낸 돈']}`);
          if (Math.abs(net - r['손에 남는 돈']) > minus.length + 1 && out.bad.length < 4) out.bad.push(`꺼내 쓰는 돈 ${r['나이']}세: ${r['꺼낸 돈']} ${minus.map(h => h + ' ' + r[h]).join(' ')} ≠ 손에 남는 돈 ${r['손에 남는 돈']}`); }
        // 화면 레포트와 같은 계산(rtxPlanNow)의 기초연금이 엑셀에 있는지
        const basicYears = rows.filter(x => x.phase === 'retire' && x.basicPension > 12e4).length; out.basicYears = basicYears;
        if (basicYears && !Wd.H.includes('기초연금')) out.bad.push(`기초연금을 받는 해가 ${basicYears}년인데 '꺼내 쓰는 돈'에 기초연금 칸이 없음`);
        for (const r of A.R) { const t = (r['주식'] || 0) + (r['연금저축·IRP'] || 0) + (r['ISA·현금'] || 0); if (Math.abs(t - r['합계']) > 2 && out.bad.length < 6) out.bad.push(`나이별 자산 ${r['나이']}세 합계 ${r['합계']} ≠ ${t}`); }
        wb.eachSheet(w => w.eachRow(r => r.values.forEach(v => { const s = typeof v === 'string' ? v : v && v.richText ? v.richText.map(t => t.text).join('') : ''; if (/undefined|NaN|null|\$\{/.test(s)) out.txt.push(w.name + ': ' + s.slice(0, 40)); })));
        const sum = wb.getWorksheet('요약'); out.sum = []; sum.eachRow(r => out.sum.push(r.values.filter(v => v != null && v !== '').map(v => typeof v === 'object' ? (v.richText ? v.richText.map(t => t.text).join('') : v.result ?? JSON.stringify(v)) : v).join(' | ')));
        out.screen = el.querySelector('#hBig') ? el.querySelector('#hBig').textContent : ''; out.rowKeys = Object.keys(rows[0]).join(','); out.lastAge = N.r.lastAge;
        return out; }, fs.readFileSync(f).toString('base64'));
      if (base === 'retired' && !chk.sum.some(l => /^지금 자산/.test(l))) P(`은퇴 엑셀(retired) 요약에 '지금 자산'이 없음`);
      if (chk.txt.length) P(`은퇴 엑셀(${base}) 이상한 글자: ` + chk.txt.slice(0, 3).join(' / '));
      if (chk.bad.length) P(`은퇴 엑셀(${base}) 숫자가 계산과 다름: ` + chk.bad.join(' / '));
      OK(`은퇴 엑셀(${base}) ${path.basename(f)} 시트 ${chk.sheets.join('·')}; 화면 «${chk.screen}» lastAge ${chk.lastAge}\n      열: ${chk.cols}\n      요약: ${chk.sum.slice(0, 14).join('\n             ')}`);
      fs.writeFileSync(path.join(TMP, base + '-keys.txt'), chk.rowKeys); }
    for (let i = 0; i < 6 && await ev(() => RTX.stack.length); i++) { await ev(() => rtxPop()); await wait(100); }
  }

  // ── 4) 예시 데이터로 바꾸기(이 기기 저장일 때 확인) → 처음 화면으로 ──
  const rtBefore = await ev(() => JSON.stringify(LS.get('retire2', null)));   // 예시를 보기 전 은퇴 설계 입력 (12/1: 예시에서 나가면 이걸로 돌아와요)
  await openSet(); await click('#btnDemo'); { const d = await dlg(); if (!d) P('이 기기 저장인데 예시로 바꿀 때 확인이 없음'); else { OK('예시로 바꾸기 확인: ' + d); await dlgPress(true); await wait(1200); } }
  if ((await ev(() => S.meta.source)) !== 'demo') P('예시 데이터로 안 바뀜');
  { const st = await ev(() => document.querySelector('#status').textContent); if (!/내 데이터로 시작/.test(st)) P('예시 데이터일 때 위쪽 안내: ' + st); else OK('예시 데이터: ' + st); }
  await ev(() => { const x = rtxDevSample('couple'); RTX.save({done: true, st: x.st, dev: x.app}); });
  await openSet(); { const v = await visible('#btnRestart'); if (!v) P('예시 데이터에서 처음 화면으로 버튼이 안 보임'); else { await click('#btnRestart'); const d = await dlg(); OK('예시 데이터 → 처음 화면으로 확인: ' + d); if (!d || /구글 시트/.test(d) || !/은퇴 설계/.test(d)) P(`예시 데이터(은퇴 설계 있음) → 처음 화면으로 확인 창: «${d}»`); if (d) await dlgPress(true); await wait(600); } }
  { const r = await ev(() => ({ob: document.body.classList.contains('onboarding'), ys: yearsList().length, rt: JSON.stringify(LS.get('retire2', null))})); if (!r.ob || r.ys || r.rt !== rtBefore) P('처음 화면으로 결과: ' + JSON.stringify({...r, rtBefore: rtBefore.slice(0, 60)})); else OK('처음 화면으로: 예시 데이터는 지우고 은퇴 설계는 예시 보기 전 입력으로'); }
  // 이 기기 저장에서 처음 화면으로: 확인 창 문구
  await click('#obSkip'); await wait(1200); await ev(() => { setYears({...S.years}, {source: 'local'}); finishOb(); render(); const x = rtxDevSample('couple'); RTX.save({done: true, st: x.st, dev: x.app}); }); await wait(300);
  await openSet(); await click('#btnRestart'); { const d = await dlg(); OK('이 기기 저장 → 처음 화면으로 확인: ' + d); if (d && !/은퇴/.test(d)) P(`처음 화면으로 확인 창이 은퇴 설계 입력도 지워진다는 말을 안 함: «${d}»`); await dlgPress(false); await wait(300); }
  if (await ev(() => document.body.classList.contains('onboarding'))) P('취소했는데 처음 화면으로 감');

  console.log('── 확인됨 ──\n' + ok.map(x => ' ✓ ' + x).join('\n'));
  console.log('── 문제 ──\n' + (problems.length ? problems.map(x => ' ✗ ' + x).join('\n') : ' 없음'));
  console.log('── 오류 ──\n' + (errs.length ? errs.join('\n') : ' 없음'));
  console.log('파일: ' + TMP);
  await b.close(); process.exit(problems.length || errs.length ? 1 : 0);
})();
