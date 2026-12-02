// 12/2 고친 것 점검: 날짜 합계에 저축 포함 · 자산 구성 범례(값 없는 분류 빼기) · 스크롤 띠 · 메모칸 커서 끝 · 시트 금액 쉼표 서식 · 시트 '중분류 표' 채우기
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1202-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 412, height: 915}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await p.evaluate(async () => { await xlsxReady(); const ys = {}; for (const f of ['demo2025.xlsx', 'demo.xlsx']){ const md = parseWorkbook(await (await fetch(f)).arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'demo'}); render(); });

  // 1) 날짜 합계: 저축만 있는 날도 0원이 아니에요
  const d = await p.evaluate(async () => { const Y = S.years[2026], m = 3, d = 9;
    Y.tx[m] = (Y.tx[m] || []).filter(t => t.d !== d); Y.tx[m].push({id: 'Tsv', d, kind: '저축', name: '적금', sub: '', amt: 300000, pay: '', memo: ''}); recalcMonth(Y, m);
    S.year = 2026; S.month.budget = m; go('budget'); S.sel = {y: 2026, m, d}; render(); await new Promise(r => setTimeout(r, 300));
    const c = document.querySelector(`[data-day$="-${d}"], [data-day="${d}"]`); c?.click(); await new Promise(r => setTimeout(r, 300));
    return document.querySelector('.dayhead .num')?.textContent || ''; });
  if (d !== '-300,000원') P('저축만 있는 날 합계 ' + d); else OK('날짜 합계에 저축 포함: 저축 300,000원만 있는 날 → -300,000원');

  // 2) 자산 구성 변화: 값이 없는 분류는 범례·막대에서 빠져요
  const lg = await p.evaluate(async () => { go('asset'); render(); await new Promise(r => setTimeout(r, 600));
    const ch = Chart.getChart(document.getElementById('cMix')); return ch ? ch.data.datasets.map(x => [x.label, x.data.some(v => v)]) : null; });
  if (!lg || !lg.length || lg.some(([, has]) => !has)) P('범례 ' + JSON.stringify(lg)); else OK(`자산 구성 변화 범례: 값이 있는 분류만 ${lg.length}개`);

  // 3) 스크롤하면 머리 아래 띠
  const sc = await p.evaluate(async () => { go('budget'); render(); await new Promise(r => setTimeout(r, 300)); window.scrollTo(0, 300); await new Promise(r => setTimeout(r, 200));
    const on = document.documentElement.classList.contains('scrolled'), op = getComputedStyle(document.querySelector('.top'), '::after').opacity; window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 200));
    return {on, op, off: document.documentElement.classList.contains('scrolled')}; });
  if (!sc.on || sc.off) P('스크롤 띠 ' + JSON.stringify(sc)); else OK('내리면 머리 아래 띠(html.scrolled), 맨 위에서는 없음');

  // 4) 메모칸: 누르면 커서가 글 끝
  const cu = await p.evaluate(async () => { document.body.insertAdjacentHTML('beforeend', '<input class="fin" id="qaMemo" value="테스트">'); const i = $('#qaMemo'); i.setSelectionRange(0, 0); i.focus(); await new Promise(r => setTimeout(r, 50)); const r = [i.selectionStart, i.value.length]; i.remove(); return r; });
  if (cu[0] !== cu[1]) P('메모 커서 ' + cu); else OK('메모칸을 누르면 커서가 글 끝(이어 쓰면 뒤에 붙음)');

  // 5·6) 시트 쓰기: 금액 서식 요청 · 중분류 표 채우기 (구글 요청은 가짜로)
  const sh = await p.evaluate(async () => {
    const calls = [], V = [['2026년 자산관리'], [], ['대분류', '중분류', '소분류', '1월', '2월'], ['유동자산', '저축', '통장', 1, 2], ['유동자산', 'GOLD', 'GOLD', 3, 4], ['유동자산', '코인', '코인', 0, 0], ['▲ 항목 추가 시 이 행 위에 행 삽입'], [],
      ['요약'], [], ['대분류', '중분류', '', '1월', '2월'], ['유동자산', '저축', '', '=x', '=x'], ['중분류를 새로 만들었다면 …']];
    const g0 = window.gFetch; window.gFetch = async (url, opt = {}) => { calls.push({url, body: opt.body ? JSON.parse(opt.body) : null});
      if (url.includes('values:batchGet')) return {json: async () => ({valueRanges: [{values: V}]})};
      if (url.includes('fields=sheets.properties')) return {json: async () => ({sheets: [{properties: {title: '자산관리', sheetId: 7}}, {properties: {title: '3월', sheetId: 8}}]})};
      return {json: async () => ({})}; };
    sheetIds = {};
    const n = typeof midTableFix, ins = [], wr = [];   // 양식 3(12/2): 중분류 합계 표와 자동 채우기를 없앴어요
    calls.length = 0; await amtFormat('fileAAAAAAAAAAAA', '3월', [[27, 30, 12]], 'tok');
    const fm = calls.find(c => c.body?.requests)?.body.requests[0]?.repeatCell;
    window.gFetch = g0; return {n, ins, wr, fm};
  });
  if (sh.n !== 'undefined') P('중분류 표 자동 채우기가 남아 있음'); else OK('양식 3: 중분류 합계 표 자동 채우기 없음(표를 없앴어요)');
  if (!sh.fm || sh.fm.range.startRowIndex !== 27 || sh.fm.range.startColumnIndex !== 12 || sh.fm.cell.userEnteredFormat.numberFormat.pattern !== '#,##0;-#,##0;"-"' || sh.fm.fields !== 'userEnteredFormat.numberFormat')
    P('금액 서식 ' + JSON.stringify(sh.fm));
  else OK('시트 금액 칸 서식: 거래 블록을 쓴 줄의 금액 열에 #,##0 서식만 다시 넣음(값은 안 건드림)');

  // 7) 화면 점검 남은 것(12/2 2차): 달력 금액 10.5px·긴 금액은 칸에 맞춤 · 다크 오늘/체크 대비 · 한 글자 이름 버튼 폭
  const ui = await p.evaluate(async () => {
    const lum = c => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const cr = (a, b) => { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); };
    const Y = S.years[2026], m = 3; Y.tx[m].push({id: 'Tbig', d: 10, kind: '지출', name: '생활비', sub: '', amt: 123456789, pay: '', memo: ''}); recalcMonth(Y, m);
    S.month.budget = m; S.bview = 'cal'; go('budget'); render(); await new Promise(r => setTimeout(r, 300));
    const sm = [...document.querySelectorAll('.cal .d small')], fz = sm.map(e => parseFloat(getComputedStyle(e).fontSize));
    const over = sm.filter(e => e.scrollWidth > e.parentElement.clientWidth).length, big = sm.find(e => e.textContent.replace(/\D/g, '').length >= 5), bigFz = big ? parseFloat(getComputedStyle(big).fontSize) : null, bigT = big?.textContent;
    document.documentElement.dataset.theme = 'dark'; await new Promise(r => setTimeout(r, 50));
    const t0 = new Date(); S.year = t0.getFullYear(); S.month.budget = t0.getMonth() + 1; render(); await new Promise(r => setTimeout(r, 300));
    const td = document.querySelector('.cal .d.today span'), tc = td ? cr(getComputedStyle(td).color, getComputedStyle(td).backgroundColor) : 0;
    go('analysis'); render(); await new Promise(r => setTimeout(r, 500));
    const ck = document.querySelector('.ms.done .ck'), kc = ck ? cr(getComputedStyle(ck).color, getComputedStyle(ck).backgroundColor) : 0;
    document.documentElement.dataset.theme = 'light';
    document.body.insertAdjacentHTML('beforeend', '<div id="qaAn"><div class="fr" style="display:flex"><button class="an">집 <i>›</i></button></div><div class="frow" style="display:flex"><button class="an">집</button></div></div>');
    const an = [...document.querySelectorAll('.fr .an,.frow .an')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect().width);
    $('#qaAn').remove();
    return {max: Math.max(...fz), bigFz, over, tc, kc, anMin: Math.min(...an), big: bigT}; });
  if (ui.max !== 10.5 || !(ui.bigFz < 10.5 && ui.bigFz >= 8) || ui.over) P('달력 금액 ' + JSON.stringify(ui)); else OK(`달력 금액 10.5px, 긴 금액(${ui.big})은 ${ui.bigFz}px로 줄여 칸 안에 맞춤`);
  if (ui.tc < 4.5 || ui.kc < 4.5) P('다크 대비 ' + JSON.stringify(ui)); else OK(`다크 모드 대비: 오늘 날짜 ${ui.tc.toFixed(1)}:1 · 목표 체크 ${ui.kc.toFixed(1)}:1`);
  if (!(ui.anMin >= 44)) P('이름 버튼 폭 ' + ui.anMin); else OK(`자산 이름 버튼 최소 폭 ${Math.round(ui.anMin)}px`);

  // 8) 저장 멈춤(12/2 폰 테스트): '▲' 글자를 지운 자산 표 · 한 입력 실패가 나머지를 막지 않음 · 구글 응답 대기 제한 · 빈 템플릿 자산은 다음 해로 안 옮김
  const st = await p.evaluate(async () => {
    const out = {};
    // 실제 사용자 시트와 같은 모양: 자산 표 끝 '▲' 줄이 빈 줄로 바뀌어 있음 (21행 마지막 자산, 22행 빈 줄, 23행 요약)
    const V = [['2026년 자산관리'], [], [], [], [], [], [], ['대분류', '중분류', '소분류', '1월', '2월'],
      ...Array.from({length: 13}, (_, i) => ['유동자산', '투자', '주식' + i, 1, 2]), [], ['요약', '', '', '1월', '2월']];
    out.loc = (({marker, ins}) => ({marker, ins}))(locateAsset(V));
    const calls = [], g0 = window.gFetch, t0 = window.gToken, q0 = S.queue, f0 = S.gfiles, s0 = window.toast, msgs = [];
    window.toast = m => msgs.push(m); window.gToken = async () => 'tok';
    window.gFetch = async (url, opt = {}) => { calls.push({url, body: opt.body ? JSON.parse(opt.body) : null});
      if (url.includes('values:batchGet')){ const n = new URL(url).searchParams.getAll('ranges').length;
        const bad = url.includes('BADxxxxxxxxxxxxxxxxx'); return {json: async () => ({valueRanges: Array.from({length: n}, () => ({values: bad ? [['아무것도 없음']] : V}))})}; }
      if (url.includes('fields=sheets.properties')) return {json: async () => ({sheets: [{properties: {title: '자산관리', sheetId: 7}}]})};
      return {json: async () => ({})}; };
    sheetIds = {};
    S.gfiles = [{id: 'BADxxxxxxxxxxxxxxxxx', year: 2025, mime: MIME_SHEET}, {id: 'GOODxxxxxxxxxxxxxxxx', year: 2026, mime: MIME_SHEET}];
    S.queue = [{t: 'addA', y: 2025, fileId: 'BADxxxxxxxxxxxxxxxxx', big: '유동자산', mid: '저축', small: '비상금'},
               {t: 'addA', y: 2026, fileId: 'GOODxxxxxxxxxxxxxxxx', big: '유동자산', mid: '저축', small: '입출금통장'}];
    try { await flushQueue(true); } finally { window.gFetch = g0; window.gToken = t0; window.toast = s0; }
    out.ins = calls.filter(c => c.url.includes('GOOD') && c.body?.requests?.[0]?.insertDimension).map(c => c.body.requests[0].insertDimension.range.startIndex);
    out.wr = calls.filter(c => c.url.includes('GOOD') && c.url.includes('values:batchUpdate')).map(c => c.body.data[0].range)[0];
    out.left = S.queue.map(o => [o.small, o.err || '']); out.msgs = msgs;
    S.queue = q0; S.gfiles = f0;
    // 구글 응답 대기 제한: 시간이 지나 끊긴 요청은 연결 오류(TypeError)로 (저장 대기에 남겨 다시 시도)
    out.to = [G_TIMEOUT('https://www.googleapis.com/drive/v3/files/x/export?mimeType=a', {}), G_TIMEOUT('https://sheets.googleapis.com/v4/spreadsheets/x/values:batchGet', {}), G_TIMEOUT('https://sheets.googleapis.com/v4/spreadsheets/x:batchUpdate', {method: 'POST'})];
    const f1 = window.fetch; window.fetch = (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), {name: 'AbortError'}))));
    const ac = new AbortController(); setTimeout(() => ac.abort(), 30);
    try { await gFetch('https://sheets.googleapis.com/v4/x', {signal: ac.signal}, 'tok'); out.abort = 'no error'; } catch(e){ out.abort = [e instanceof TypeError, e.message]; } finally { window.fetch = f1; }
    // 다음 해 빈자리 채우기: 그해 금액이 한 번도 없던 자산은 옮기지 않음
    const yA0 = S.yAll; S.yAll = {2025: {year: 2025, budget: {}, assets: [{big: '유동자산', mid: '저축', small: '빈통장', v: Array(12).fill(null)}, {big: '유동자산', mid: '저축', small: '쓴통장', v: [null, 5, ...Array(10).fill(null)]}]}, 2026: {year: 2026, budget: {}, assets: []}};
    out.ny = nyFillOps(2025).filter(o => o.t === 'addA').map(o => o.small); S.yAll = yA0;
    return out; });
  if (st.loc.marker !== null || st.loc.ins !== 22) P('▲ 없는 자산 표 ' + JSON.stringify(st.loc)); else OK("'▲' 글자를 지운 자산 표: 마지막 자산 줄 바로 아래(22행)를 새 항목 자리로 씀");
  if (st.ins.join() !== '21' || st.wr !== "'자산관리'!A22:C22") P('▲ 없는 시트에 자산 추가 ' + JSON.stringify(st)); else OK('그 시트에 자산 추가: 22행에 줄을 넣고 대분류·중분류·소분류를 씀 (저장 대기에서 빠짐)');
  if (st.left.length !== 1 || st.left[0][0] !== '비상금' || !/대분류/.test(st.left[0][1]) || !st.msgs.some(m => /1건을 저장하지 못했어요/.test(m))) P('실패 격리 ' + JSON.stringify(st.left) + JSON.stringify(st.msgs));
  else OK(`한 입력이 실패해도 다른 시트 입력은 저장 · 실패한 입력엔 이유가 남음("${st.left[0][1]}")`);
  if (st.to.join() !== '90000,30000,60000' || !Array.isArray(st.abort) || !st.abort[0]) P('응답 대기 제한 ' + JSON.stringify([st.to, st.abort])); else OK(`구글 응답 대기 제한: 내려받기 90초·읽기 30초·쓰기 60초, 끊기면 연결 오류로 처리("${st.abort[1]}")`);
  if (st.ny.join() !== '쓴통장') P('빈자리 채우기 ' + st.ny); else OK('다음 해 빈자리 채우기: 금액이 있던 자산만 옮김(빈 템플릿 줄은 안 옮김)');

  // 9) 가계부(월별) 시트도 '▲' 글자가 지워져 있으면 마지막 항목 줄 아래에 새 항목
  const bg = await p.evaluate(async () => {
    const V = [['2026년 3월 가계부'], [], ['구분(1차)', '항목(2차)', '금액', '메모'], ['수입', '월급', 0], ['고정비', '통신', 0], ['변동비', '생활비', 0], [], ['메모장']];
    const L = locateBudget(V), calls = [], g0 = window.gFetch, t0 = window.gToken, q0 = S.queue, f0 = S.gfiles, s0 = window.toast;
    window.toast = () => {}; window.gToken = async () => 'tok';
    window.gFetch = async (url, opt = {}) => { calls.push({url, body: opt.body ? JSON.parse(opt.body) : null});
      if (url.includes('values:batchGet')){ const n = new URL(url).searchParams.getAll('ranges').length; return {json: async () => ({valueRanges: Array.from({length: n}, () => ({values: V}))})}; }
      if (url.includes('fields=sheets.properties')) return {json: async () => ({sheets: [{properties: {title: '3월', sheetId: 9}}]})};
      return {json: async () => ({})}; };
    sheetIds = {}; S.gfiles = [{id: 'GOODxxxxxxxxxxxxxxxx', year: 2026, mime: MIME_SHEET}];
    S.queue = [{t: 'addB', y: 2026, fileId: 'GOODxxxxxxxxxxxxxxxx', kind: '변동비', name: '여행', months: [3]}];
    try { await flushQueue(true); } finally { window.gFetch = g0; window.gToken = t0; window.toast = s0; }
    const ins = calls.filter(c => c.body?.requests?.[0]?.insertDimension).map(c => c.body.requests[0].insertDimension.range.startIndex);
    const wr = calls.filter(c => c.url.includes('values:batchUpdate')).map(c => c.body.data[0].range + '=' + c.body.data[0].values[0].join());
    const left = S.queue.length; S.queue = q0; S.gfiles = f0;
    return {marker: L.marker, lins: L.ins, ins, wr, left}; });
  if (bg.marker !== null || bg.lins !== 7 || bg.ins.join() !== '6' || bg.wr[0] !== "'3월'!A7:B7=변동비,여행" || bg.left) P('가계부 ▲ 없음 ' + JSON.stringify(bg));
  else OK("가계부 시트의 '▲' 글자가 지워져 있어도: 마지막 항목(생활비, 6행) 바로 아래 7행에 '변동비·여행'을 넣고 저장 대기에서 빠짐");

  // 10) 홈 분류 칸(D열)·요약 저축(원금 기준) (12/2): 시트 수식 결과(LibreOffice로 계산한 fixtures/home3.xlsx) = 앱 계산 · 템플릿 수식 = 앱이 옮길 때 쓰는 수식
  const hm = await p.evaluate(async () => {
    await xlsxReady();
    const buf = await (await fetch('tools/qa/fixtures/home3.xlsx', {cache: 'no-store'})).arrayBuffer(), Y = parseWorkbook(buf);
    const ys0 = S.years; S.years = {...S.years, 2026: Y}; const y0 = S.year; S.year = 2026;
    const f2 = flowOf(2, 2026), f3 = flowOf(3, 2026);
    const ws = XLSX.read(buf, {type: 'array'}).Sheets['자산관리'], v = a => ws[a]?.v ?? null;
    const sheet = [v('F30'), v('G30'), v('F31'), v('G31')];
    const homes = Y.assets.map(a => a.small + ':' + (a.home || '-')).join(',');
    const groups = Y.assets.map(a => homeGroupOf(a) || '-').join(',');
    S.years = ys0; S.year = y0;
    // 템플릿 수식 = up3SumF · prinHelp
    const T = XLSX.read(await (await fetch('template.xlsx', {cache: 'no-store'})).arrayBuffer(), {type: 'array', cellFormula: true, sheetStubs: true}).Sheets['자산관리'], fo = a => T[a]?.f != null ? '=' + T[a].f : (T[a]?.v ?? '');
    const g = {a0: 9, a1: 20, p0: 36, p1: 47, dNet: 29, save: 30, gain: 31, net: 27}, bad = [];
    for (let m = 2; m <= 12; m++){ const c = colL(3 + m), p = colL(2 + m);
      for (const [k, r] of [['save', 30], ['gain', 31], ['rate', 32]]) if (fo(c + r) !== up3SumF(k, c, p, m, g)) bad.push(c + r); }
    const ph = prinHelp(36, 4); ph.forEach((x, i) => { if (i !== 13 && String(fo(colL(26 + i) + 36)) !== String(x)) bad.push(colL(26 + i) + 36); });
    return {f2: f2.save, f3: f3.save, g2: f2.gain, sheet, homes, groups, bad, hdr: [fo('D8'), fo('E8'), fo('D36'), fo('AA35')]};
  });
  if (hm.f2 !== 2500000 || hm.f3 !== 1700000 || hm.sheet.join() !== '2500000,1700000,11500000,-4000000' || hm.g2 !== 11500000) P('저축 원금 기준 앱 = 시트 ' + JSON.stringify(hm));
  else OK('요약 저축(원금 기준): 시트 수식 결과 = 앱 계산 (2월 2,500,000 · 3월 1,700,000 · 투자 수익·시세 11,500,000 / -4,000,000 · 현금·없음·금융투자 원금·부동산·부채 섞어서)');
  if (!/^입출금통장:cash,.*주식계좌:invest,코인:none,집:estate,퇴직연금:invest,청약:cash,주택담보대출:-/.test(hm.homes) || !/invest,-,estate,invest/.test(hm.groups)) P('홈 분류 읽기 ' + JSON.stringify(hm));
  else OK("'홈 분류' 칸 읽기: 항목마다(코인을 '없음'으로 바꾸면 그 항목만 묶음 없음) · 부채는 비움");
  if (hm.bad.length || hm.hdr.join('|') !== '홈 분류|1월|=IFERROR(IF($D9="","",$D9),"")|저축 계산용 (앱이 관리해요)') P('템플릿 수식 = 옮기기 수식 ' + JSON.stringify([hm.bad, hm.hdr]));
  else OK('템플릿의 요약 3줄(2~12월)·원금 계산 칸 수식이 앱이 예전 시트를 옮길 때 쓰는 수식과 같아요');

  // 11) 앱에서 홈 분류 바꾸기·항목 추가 → 시트 D열 (구글 요청은 가짜로)
  const hw = await p.evaluate(async () => {
    const V = [['2026년 자산관리'], [], [], [], [], [], [], ['대분류', '중분류', '소분류', '홈 분류', '1월'], ['유동자산', '투자', '주식A', '금융투자', 1], ['유동자산', '투자', '주식B', '금융투자', 2], ['유동자산', '저축', '통장', '현금', 3], ['▲ 항목 추가 시 이 행 위에 행 삽입']];
    const calls = [], g0 = window.gFetch, t0 = window.gToken, q0 = S.queue, f0 = S.gfiles, s0 = window.toast, src0 = S.meta.source, ys0 = S.yAll;
    window.toast = () => {}; window.gToken = async () => 'tok';
    window.gFetch = async (url, opt = {}) => { calls.push({url, body: opt.body ? JSON.parse(opt.body) : null});
      if (url.includes('values:batchGet')){ const n = new URL(url).searchParams.getAll('ranges').length; return {json: async () => ({valueRanges: Array.from({length: n}, () => ({values: V}))})}; }
      if (url.includes('fields=sheets.properties')) return {json: async () => ({sheets: [{properties: {title: '자산관리', sheetId: 9}}]})};
      return {json: async () => ({})}; };
    const Y = {year: 2026, fmt: 3, homeCol: true, budget: {}, assets: [{big: '유동자산', mid: '투자', small: '주식A', home: 'invest', v: Array(12).fill(null)}, {big: '유동자산', mid: '투자', small: '주식B', home: 'invest', v: Array(12).fill(null)}, {big: '유동자산', mid: '저축', small: '통장', home: 'cash', v: Array(12).fill(null)}]};
    sheetIds = {}; S.gfiles = [{id: 'HOMExxxxxxxxxxxxxxxx', year: 2026, mime: MIME_SHEET}]; S.meta.source = 'google'; S.years = {2026: Y}; S.queue = [];
    const out = {};
    try {
      setHome('유동자산', '투자', 'none');
      out.local = Y.assets.map(a => a.home).join();
      out.q = S.queue.map(o => o.t + ':' + o.g).join();
      const idle = async () => { for (let i = 0; i < 60 && (flushing || S.queue.length); i++){ if (!flushing && S.queue.length) await flushQueue(true); await new Promise(r => setTimeout(r, 50)); } };
      await idle(); 
      out.w1 = calls.filter(c => c.url.includes('values:batchUpdate')).flatMap(c => c.body.data.map(d => d.range + '=' + d.values[0].join()));
      calls.length = 0;
      commit([{t: 'addA', y: 2026, big: '유동자산', mid: '저축', small: '파킹'}], true); await idle();
      out.addHome = findAsset(Y, '유동자산', '저축', '파킹')?.home;
      out.w2 = calls.filter(c => c.url.includes('values:batchUpdate')).flatMap(c => c.body.data.map(d => d.range + '=' + d.values[0].join()));
      out.left = S.queue.length;
    } finally { window.gFetch = g0; window.gToken = t0; window.toast = s0; S.queue = q0; S.gfiles = f0; S.meta.source = src0; S.years = ys0; }
    return out; });
  if (hw.local !== 'none,none,cash' || hw.q !== 'homeA:none' || hw.w1.join('|') !== "'자산관리'!D9=없음|'자산관리'!D10=없음" || hw.addHome !== 'cash' || !hw.w2.includes("'자산관리'!D12=현금") || hw.left) P('홈 분류 시트 쓰기 ' + JSON.stringify(hw));
  else OK("앱에서 중분류 '투자'를 '없음'으로 → 그 중분류 두 줄 D열을 '없음'으로 · 새 항목(저축 중분류)은 D열에 '현금'(같은 중분류를 따라요)");

  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
