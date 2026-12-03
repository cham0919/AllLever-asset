// 12/3 폰링크 QA에서 고친 것 점검: 알림 정확 알람 끔 · 반복 거래 이름 바꿔도 중복 없음 · 항목 목록 밖 거래도 합계 · 요약 수식 자동 고침
//   · 구글 429 재시도 · 초대 코드 지우기 실패 시 나중에 다시 · 영어 오류 숨김 · 화면 다듬기(V5·V8·V9·V13·V14·V28·V36·토스트)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1203b-checks.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 360, height: 740}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => p.evaluate(f, a);
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await ev(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026;
    finishOb(); S.gfiles = []; setYears({2026: md}, {source: 'local'}); setYear(2026); S.month.budget = 12; go('budget'); render(); });
  await p.waitForTimeout(400);

  // 1) 알림: 정확한 알람(권한 화면이 반복해서 뜨던 원인)을 쓰지 않아요
  const src = f => fs.readFileSync(f, 'utf8');
  const nat = src('js/native.js'), dev = src('js/dev-tools.js');
  const sch = (nat.match(/\.schedule\(\{notifications/g) || []).length, ex = (nat.match(/isExactNotification: false/g) || []).length;
  if (!sch || ex < 1 || !/isExactNotification: false/.test(dev) || /isExactNotification: true/.test(nat + dev)) P(`알림 정확 알람 schedule ${sch} / false ${ex}`);
  else OK('알림 예약·테스트 알림 모두 isExactNotification: false (정확한 알람 권한 화면 안 뜸)');

  // 2) 반복 거래: 항목 이름을 바꿔도 같은 달 거래가 두 번 들어가지 않아요
  await ev(() => { commit([{t: 'addB', y: 2026, kind: '고정비', name: 'QA통신', months: [10, 11, 12]}]);
    commit([10, 11, 12].map(m => ({t: 'reps', y: 2026, m, reps: [...(S.years[2026].reps[m] || []), {day: 5, kind: '고정비', name: 'QA통신', sub: '', amt: 33000, pay: '', memo: ''}]}))); applyReps(); });
  await ev(() => { commit([{t: 'renB', y: 2026, kind: '고정비', name: 'QA통신', to: 'QA휴대폰', months: [10, 11, 12]}]); applyReps(); applyReps(); });
  const rp = await ev(() => [10, 11, 12].map(m => (S.years[2026].tx[m] || []).filter(t => /^QA/.test(t.name)).map(t => t.name + ':' + t.amt)));
  if (rp.some(L => L.length !== 1 || L[0] !== 'QA휴대폰:33000')) P('반복 이름 바꾸기 중복 ' + JSON.stringify(rp));
  else OK('반복 거래 항목 이름을 바꾸고 다시 채워도 10~12월 각 1건(QA휴대폰 33,000원)');

  // 3) 항목 목록에 없는 이름의 거래도 그 달 지출 합계에 들어가요
  const tx = await ev(() => { const m = 11, before = bMonth(m, 2026).expense;
    commit([{t: 'tx', y: 2026, m, act: 'set', tx: {id: newTxId(), d: 3, kind: '변동비', name: 'QA목록밖', sub: '', amt: 12345, pay: '', memo: '', skip: false}}]);
    const it = bMonth(m, 2026); return [it.expense - before, (it.items || it.list || []).length >= 0]; });
  if (tx[0] !== 12345) P('목록 밖 거래 합계 ' + JSON.stringify(tx)); else OK('항목 목록에 없는 이름의 거래 12,345원도 그 달 지출 합계에 더해짐');

  // 4) 기존 시트 요약 수식: 항목 표만 더하던 SUMIF를 거래 내역 전체를 더하는 식으로 고칠 칸 찾기
  const sf = await ev(() => { const F = Array.from({length: 26}, () => Array(7).fill(''));
    F[5][0] = '=SUMIF($A$43:$A$57,"수입",$C$43:$C$57)'; F[5][1] = '=SUMIF($A$43:$A$57,"고정비",$C$43:$C$57)'; F[5][2] = '=SUMIF(J5:J9,"변동비",M5:M9)';
    F[14][1] = '=SUMIFS($M$40:$M$400,$I$40:$I$400,B$10,$J$40:$J$400,"수입")';
    return [sumFixCells('10월', F), sumFixCells('11월', Array.from({length: 26}, () => Array(7).fill('')))]; });
  const f0 = sf[0].map(c => c.range + ' ' + c.values[0][0]).join(' | ');
  if (sf[0].length !== 2 || !/'?10월'?!A6 =SUMIF\(\$J\$40:\$J\$400,"수입",\$M\$40:\$M\$400\)/.test(f0) || !/B6 =SUMIF\(\$J\$40:\$J\$400,"고정비"/.test(f0) || sf[1].length) P('요약 수식 고칠 칸 ' + f0 + ' / ' + sf[1].length);
  else OK('요약 수식: 예전 SUMIF 칸(A6·B6)만 거래 내역 전체 기준으로 바꾸고, 이미 바뀐 칸·수식 없는 달은 그대로');

  // 5) 구글 429: 잠시 기다렸다 다시 요청, 계속 막히면 한국어 '잠시 뒤 다시 저장' 오류
  const g = await ev(async () => { const f0 = window.fetch; let n = 0; const res = (st) => new Response('{}', {status: st, headers: {'Retry-After': '0.01'}});
    window.fetch = async () => (++n === 1 ? res(429) : res(200)); let a; try { a = (await gFetch('https://x.test/a', {}, 't')).status; } catch(e){ a = 'err ' + e.message; }
    const n1 = n; n = 0; window.fetch = async () => (n++, res(429)); let c; try { await gFetch('https://x.test/b', {}, 't'); c = 'ok'; } catch(e){ c = [e.message, !!e.busy]; }
    const n2 = n; window.fetch = async () => new Response('{}', {status: 400}); let d; try { await gFetch('https://x.test/c', {}, 't'); } catch(e){ d = e.message; }
    window.fetch = f0; return {a, n1, c, n2, d}; });
  if (g.a !== 200 || g.n1 !== 2 || g.n2 !== 5 || g.c[0] !== '구글 요청이 많아 잠시 뒤 다시 저장할게요' || !g.c[1] || !/[가-힣]/.test(g.d)) P('429 재시도 ' + JSON.stringify(g));
  else OK(`구글 429: 한 번 막히면 다시 요청해 성공, 5번 막히면 '${g.c[0]}'(나중에 다시), 그 밖의 오류도 한국어`);

  // 6) 초대 코드: 지우기에 실패하면 기억했다가 다음 동기화 때 다시 지워요
  const cb = await ev(async () => { const g0 = window.gFetch; let fail = true, calls = 0;
    window.gFetch = async () => { calls++; if (fail) throw new Error('net'); return new Response('{}'); };
    const st0 = window.setTimeout; window.setTimeout = (fn, ms, ...a) => st0(fn, Math.min(ms, 5), ...a);
    LS.set('burnLater', []); await codeBurn([{id: 'FILE1'}], 'CODE1', 't'); const left = JSON.stringify(LS.get('burnLater', []));
    fail = false; await codeBurnLater('t'); const after = JSON.stringify(LS.get('burnLater', []));
    window.gFetch = g0; window.setTimeout = st0; return {left, after, calls}; });
  if (cb.left !== '[{"id":"FILE1","c":"CODE1"}]' || cb.after !== '[]' || cb.calls !== 4) P('초대 코드 지우기 ' + JSON.stringify(cb));
  else OK('초대 코드: 3번 시도해도 못 지우면 기억해 두고, 다음 동기화 때 지움(재사용 막기)');

  // 7) 오류 문구: 영어 원문은 화면에 안 보여요
  const ue = await ev(() => [uerr(new Error('Failed to fetch')), uerr(new Error('구글 로그인이 만료됐어요')), uerr(null)]);
  if (ue[0] !== '잠시 뒤 다시 해 주세요' || ue[1] !== '구글 로그인이 만료됐어요' || ue[2] !== '잠시 뒤 다시 해 주세요') P('오류 문구 ' + JSON.stringify(ue));
  else OK("오류 문구: 영어 원문(Failed to fetch)은 '잠시 뒤 다시 해 주세요', 한국어 문구는 그대로");

  // 8) 화면 다듬기
  const ui = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const o = {};
    go('budget'); S.bview = 'cal'; render(); await w(300);
    const ex = document.querySelector('.sum3 b.exp'); o.v5 = ex ? getComputedStyle(ex).color === getComputedStyle(document.body).color : 'none';
    // V13: 같은 중분류는 목록 점과 막대 색이 같아요
    o.v13 = midCol('유동자산', midsOf('유동자산')[0]) === PALETTE[0] && midCol('비유동자산', midsOf('비유동자산')[0]) === PALETTE[midsOf('유동자산').length % PALETTE.length];
    // V9: 예산 편집 저장 바 왼쪽에 바뀐 개수
    S.month.budget = 12; openBudEdit(); await w(300); const s0 = document.querySelector('#bdSum')?.textContent;
    const inp = document.querySelector('#ed .bin'); inp.value = '123,000'; inp.dispatchEvent(new Event('input', {bubbles: true})); await w(50);
    o.v9 = [s0, document.querySelector('#bdSum')?.textContent]; closeEd(); await w(200);
    // V14: 아주 큰 금액은 글자를 줄여 끝까지 보여요
    const el = document.createElement('div'); el.className = 'btop2'; el.innerHTML = '<div class="r"><div><div class="v num" id="qaV" style="width:200px"></div></div></div>';
    document.body.append(el); const v = el.querySelector('#qaV'); v.textContent = '3,140억 2,693만원'; fitLine(v); await w(60);
    o.v14 = [v.scrollWidth <= v.clientWidth + 1, parseFloat(getComputedStyle(v).fontSize)]; el.remove();
    // V28: 시트 이름 괄호 번호가 앞말에 붙어요
    o.v28 = nbP('가계부_2027 (2)') === '가계부_2027 (2)';
    // 토스트가 + 버튼 위로
    go('budget'); render(); await w(200); toast('QA'); await w(250); const t = document.querySelector('.toast'), f = document.querySelector('main .fab');
    o.toast = t && f ? t.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 1 : 'none';
    return o; });
  const bad = [];
  if (ui.v5 !== true) bad.push('V5 ' + ui.v5);
  if (!ui.v13) bad.push('V13');
  if (!ui.v9 || ui.v9[0] !== '바뀐 항목 없음' || ui.v9[1] !== '1개 바뀜') bad.push('V9 ' + JSON.stringify(ui.v9));
  if (!ui.v14[0] || ui.v14[1] < 15) bad.push('V14 ' + JSON.stringify(ui.v14));
  if (!ui.v28) bad.push('V28');
  if (ui.toast !== true) bad.push('토스트 ' + ui.toast);
  const lb = src('js/ledger-budget.js'), rs = src('js/rtx-setup.js'), c8 = src('css/8-parts.css');
  if (!/white-space:nowrap">\$\{bs\.left\}일 남음/.test(lb) || !/nowrap">\(예정 포함\)/.test(lb)) bad.push('V8');
  if (!/&nbsp;\(\$1\)/.test(rs) || !/\.sum2 \.sv\{word-break:keep-all/.test(c8)) bad.push('V36');
  if (bad.length) P('화면 다듬기 ' + bad.join(' / '));
  else OK(`화면: 달력 위 지출 기본 글자색 · 중분류 색 일치 · 예산 편집 '${ui.v9[1]}' · 큰 금액 ${ui.v14[1]}px로 줄여 다 보임 · 괄호 번호 붙음 · '일 남음' 안 끊김 · 토스트가 + 버튼 위`);

  // 9) 12/3 결정: 계획 나이 100세 통일(예전 기본값 95 → 100 한 번 옮김, 직접 고른 값은 유지) · 은퇴 변화 숫자 기본 글자색 · '=' 보조 표시는 1억 이상만
  const dc = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const o = {};
    const x = rtxDevSample('couple'); rtClearAll();
    LS.set('retire2', {v: 2, done: true, st: {...x.st, planAge: 95}, dev: x.app}); o.mig = RTX.load().st.planAge;
    RTX.save({...RTX.load(), st: {...RTX.load().st, planAge: 95}}); o.keep = RTX.load().st.planAge;
    RTX.save({done: true, st: {...x.st, planAge: 100}, dev: x.app}); rtxResultOpen(); await w(3500);
    const el = RTX.stack.at(-1).el; o.lab = [...el.querySelectorAll('.tiles small')].map(s => s.textContent).join('|');
    const d = el.querySelector('.dl'); d.className = 'dl neg'; o.neg = getComputedStyle(d).color === getComputedStyle(el.querySelector('.tiles b')).color;
    RTX.stack.forEach(r => r.el.remove()); RTX.stack.length = 0;
    rtClearAll(); RTX.save({done: false, st: x.st, dev: x.app}); rtxSetupOpen('salary'); await w(900);
    const R = RTX.stack.at(-1).el, inp = R.querySelector('#main input'), c = R.querySelector('[id$="_c"]');
    const typeV = async v => { inp.value = String(v); inp.dispatchEvent(new Event('input', {bubbles: true})); await w(60); return c ? c.textContent : 'none'; };
    o.eq = [await typeV(6000), await typeV(12000)];
    RTX.stack.forEach(r => r.el.remove()); RTX.stack.length = 0; rtClearAll(); return o; });
  if (dc.mig !== 100 || dc.keep !== 95 || !/100세에 남는 돈\|100세까지 최대 한 달/.test(dc.lab) || !dc.neg || dc.eq[0] !== '' || dc.eq[1].replace(/\s/g, ' ') !== '= 1억 2,000만원') P('12/3 결정 ' + JSON.stringify(dc));
  else OK(`12/3 결정: 예전 기본 95세 계획 → 100세(직접 고른 95세는 유지) · '${dc.lab.split('|').slice(1).join("' '")}' · 줄어든 숫자도 기본 글자색 · 연봉 6,000만원엔 '=' 없음, 1억 2,000만원엔 '${dc.eq[1]}'`);

  // 10) 12/3 웹 QA(요청서 기준)에서 고친 것
  const wq = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const o = {};
    o.won = ['1억2천만', '1억 2000만', '3천만', '2만3천', '1억5000', '1만2억', '1천만5백'].map(v => parseWon(v));
    // 저장 연타: 거래 1건만
    go('budget'); S.bview = 'cal'; S.month.budget = 12; render(); await w(200); editTx(null, 3); await w(300);
    const i = $('#txAmt'); i.value = '4,040'; i.dispatchEvent(new Event('input', {bubbles: true})); $('#txMemo').value = 'QA연타'; for (let k = 0; k < 5; k++) $('#edSave').click(); await w(400);
    o.dbl = (S.years[2026].tx[12] || []).filter(t => t.memo === 'QA연타').length;
    // 목표 시뮬레이터 처음 값 = 위 카드 달성 달
    S.sim = null; go('analysis'); S.gview = 'goal'; render(); await w(400); const t = document.querySelector('main').innerText; const hero = (t.match(/(\d{4}년 \d+월) 달성 예상/) || [])[1];
    const sim = [...document.querySelectorAll('main section')].find(s => /목표 시뮬레이터/.test(s.innerText))?.innerText || ''; o.sim = !!hero && sim.includes(hero) && /현재 추세와 같아요/.test(sim);
    // 목표 설정 범위
    openSheet('goal'); await w(250); const r = $('#gRate'), r0 = S.goal.planRate; r.value = '999'; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('blur')); o.rate = S.goal.planRate === r0; go('home');
    return o; });
  // 가져오기: 엑셀이 아닌 파일
  await p.evaluate(() => openSheet('main')); await p.waitForTimeout(200);
  const tmp = require('os').tmpdir() + '/qa-not-xlsx.csv'; fs.writeFileSync(tmp, 'a,b\n1,2\n');
  await p.evaluate(() => { window.__T = []; const f = window.toast; window.toast = m => { window.__T.push(m); f(m); }; return 1; });
  await p.setInputFiles('#fileInput', tmp); await p.waitForTimeout(800); const timp = await p.evaluate(() => window.__T.join());
  // 같은 앱 탭 두 개: 다른 탭 저장을 받아 와서 덮어쓰지 않음
  const ctx2 = await b.newContext(), q1 = await ctx2.newPage(); await q1.goto('http://localhost:8811/index.html'); await q1.waitForTimeout(800);
  await q1.evaluate(async () => { localStorage.clear(); await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; S.ob = {step: 'done', path: 'local', with: 'solo'}; LS.set('ob', S.ob); finishOb(); setYears({2026: md}, {source: 'local'}); });
  const q2 = await ctx2.newPage(); await q2.goto('http://localhost:8811/index.html'); await q2.waitForTimeout(900);
  const addQ = (pg, id) => pg.evaluate(id => commit([{t: 'tx', y: 2026, m: 12, act: 'set', tx: {id, d: 2, kind: '변동비', name: '생활비', sub: '', amt: 5000, pay: '', memo: id, skip: false}}], true), id);
  await addQ(q1, 'TABP'); await q1.waitForTimeout(200); await addQ(q2, 'TABQ'); await q2.waitForTimeout(300);
  const tabs = await q1.evaluate(() => (JSON.parse(localStorage.getItem('alv.years'))[2026].tx[12] || []).map(t => t.memo).filter(m => /^TAB/.test(m)).sort().join(',')); await ctx2.close();
  // 확인 창 한 문장
  const one = !/먼저 저장하려면 취소를 누르세요|설정돼 있지 않아요\. 기기 설정에서/.test(src('js/editor.js') + src('js/native.js'));
  const bad2 = [];
  if (!(wq.won[0] === 120000000 && wq.won[1] === 120000000 && wq.won[2] === 30000000 && wq.won[3] === 23000 && wq.won[4] === 150000000 && [5, 6].every(k => wq.won[k] == null || Number.isNaN(wq.won[k])))) bad2.push('금액 단위 ' + JSON.stringify(wq.won));
  if (wq.dbl !== 1) bad2.push('저장 연타 ' + wq.dbl + '건');
  if (!wq.sim) bad2.push('시뮬레이터 처음 값');
  if (!wq.rate) bad2.push('수익률 999% 받음');
  if (!/엑셀 파일\(\.xlsx\)이 아니라서 읽지 못했어요/.test(timp)) bad2.push('가져오기 안내 ' + timp);
  if (tabs !== 'TABP,TABQ') bad2.push('탭 두 개 ' + tabs);
  if (!one) bad2.push('확인 창 두 문장');
  if (bad2.length) P('웹 QA 고친 것 ' + bad2.join(' / '));
  else OK("웹 QA: '1억2천만'·'2만3천'·'1억5000' 금액 읽기 · 저장 5번 연타 → 1건 · 목표 시뮬레이터 처음 값 = 위 카드 + '현재 추세와 같아요' · 수익률 999% 막기 · .csv 가져오기 안내 · 탭 두 개 입력 둘 다 남음 · 확인 창 한 문장");

  // 11) 개인 시트는 공유 중일 때만 (12/3 결정): 주인은 공유 시트만, 초대받았던 사람은 개인 시트만 남겨요
  const ps = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const T = []; const t0 = window.toast; window.toast = m => { T.push(m); t0(m); };
    await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const pm = JSON.parse(JSON.stringify(md)); pm.assets = pm.assets.slice(0, 2); pm.assets.forEach(a => a.small = 'P_' + a.small);
    const setup = joined => { S.guser = 'me@x.com'; S.gfiles = [{id: joined ? 'J26' : 'S26', name: '가계부_2026', year: 2026, mime: MIME_SHEET}, {id: 'P26', name: '가계부_2026_개인', year: 2026, mime: MIME_SHEET, kind: 'p'}]; gSave();
      LS.set('sjoinedf', joined ? ['J26'] : []); LS.del('pshare'); LS.del('smates'); S.queue = []; setYears({2026: mergeModel(JSON.parse(JSON.stringify(md)), markModel(pm))}, {source: 'google'}); setYear(2026); };
    const o = {}, g0 = window.gFetch, perms = L => async () => new Response(JSON.stringify({permissions: L.map(e => ({type: 'user', emailAddress: e}))}));
    setup(false); window.gFetch = perms(['me@x.com', 'you@x.com']); await pShareVerify('tok'); o.keep = S.gfiles.map(f => f.id).join() + '|' + !!scopeSeg();
    setup(false); window.gFetch = perms(['me@x.com']); await pShareVerify('tok'); window.gFetch = g0;
    o.owner = S.gfiles.map(f => f.id).join() + '|' + S.yAll[2026].assets.filter(a => isP(a.small)).length + '|' + !scopeSeg() + '|' + (pSegH(2026) === '') + '|' + !mvOk(2026);
    setup(true); shareDrop([S.gfiles[0]]); await w(100); o.inv = S.gfiles.map(f => f.id + (f.solo ? ':solo' : '') + (f.kind ? ':' + f.kind : '')).join() + '|' + S.yAll[2026].assets.map(a => a.small).join() + '|' + canEdit(2026);
    LS.set('pshare', {u: 'me@x.com', on: false}); S.gfiles = [{id: 'S26', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; await pCreate(); o.create = T.at(-1);
    window.toast = t0; S.gfiles = []; gSave(); LS.del('pshare'); LS.del('sjoinedf'); return o; });
  if (ps.keep !== 'S26,P26|true' || ps.owner !== 'S26|0|true|true|true' || ps.inv !== 'P26:solo|P_현금,P_포인트|true' || ps.create !== '개인 시트는 시트를 함께 쓸 때만 만들 수 있어요') P('개인 시트 공유 조건 ' + JSON.stringify(ps));
  else OK('개인 시트: 공유 중이면 그대로 · 공유 상대가 없으면 주인은 공유 시트만 남김(개인 보기·공유/개인 선택·옮기기 숨김) · 초대받은 쪽은 공유가 끊기면 개인 시트만 보통 시트로 · 공유 안 할 때 개인 시트 만들기 막음');

  // 12) 설정에서 구글 해제(계정 삭제·시트 해제) → 같은 화면에서 다시 로그인·시트 연결 → 가계부 탭이 가계부로 열려요 (12/3 폰 제보 확인)
  const rl = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const keep = {}; for (const k of ['gReady', 'gToken', 'sidGet', 'sidDel', 'gWhoAmI', 'gDownload', 'gFetch', 'leaveLocalOk']) keep[k] = window[k];
    await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const F = {id: 'RL2026xxxxxxxxxxxxxxxxxxxx', name: '가계부_2026', mimeType: MIME_SHEET, modifiedTime: new Date().toISOString()};
    Object.assign(window, {gReady: () => true, gToken: async () => 'tok', sidGet: async () => null, sidDel: async () => {}, gWhoAmI: async () => { S.guser = 'me@x.com'; }, leaveLocalOk: async () => true,
      gDownload: async () => JSON.parse(JSON.stringify(md)), gFetch: async u => new Response(JSON.stringify(/drive\/v3\/files\?/.test(u) ? {files: [F]} : /permissions/.test(u) ? {permissions: []} : {}))});
    const out = [];
    try { for (const how of ['out', 'remove']){
      S.guser = 'me@x.com'; S.gfiles = [{id: F.id, name: F.name, year: 2026, mime: MIME_SHEET}]; gSave(); S.queue = []; setYears({2026: JSON.parse(JSON.stringify(md))}, {source: 'google'}); setYear(2026); go('budget'); openSheet('google'); await w(150);
      const pr = how === 'out' ? gSignOut(true) : gRemove(0); await w(150); document.querySelector('.dlg-bg:not(.out) .dlg-o')?.click(); await pr; await w(200);
      gPick(); await w(400); document.querySelector('#gcOk')?.click(); await w(1500);
      document.querySelector('nav.tabs button[data-tab="budget"]').click(); await w(300);
      out.push(how + ':' + S.tab + '|' + !!S.model + '|' + document.body.classList.contains('onboarding') + '|' + /달력/.test($('#view').innerText)); }
    } finally { Object.assign(window, keep); S.gfiles = []; S.guser = null; gSave(); }
    return out.join(','); });
  if (rl !== 'out:budget|true|false|true,remove:budget|true|false|true') P('구글 해제 후 다시 연결 → 가계부 탭 ' + rl);
  else OK('설정에서 계정 삭제·시트 해제 → 같은 화면에서 다시 로그인·연결 → 가계부 탭: 처음 화면이 아니라 가계부');

  // 13) 계정 삭제 뒤 다른 계정으로 로그인: 전 계정의 저장 대기 기록·공유 기록이 섞이지 않아요 (12/3 · state.js accountForget)
  const ac = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const keep = {}; for (const k of ['gReady', 'gToken', 'sidGet', 'sidDel', 'gWhoAmI', 'gDownload', 'gFetch', 'leaveLocalOk']) keep[k] = window[k];
    await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); md.year = 2026; const D = []; const mo = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.classList?.contains('dlg-bg') && D.push(n.innerText)))); mo.observe(document.body, {childList: true});
    S.guser = 'a@x.com'; S.gfiles = [{id: 'AAAA2026xxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; gSave(); setYears({2026: JSON.parse(JSON.stringify(md))}, {source: 'google'}); setYear(2026);
    Share.setMates(['partner.a@x.com']); LS.set('snames', {t1: '배우자A'}); Share.setChecked(true);
    S.queue = [{t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'AQ1', d: 5, kind: '변동비', name: 'A의 비밀 지출', amt: 77777}, id: 'q1', fileId: 'AAAA2026xxxxxxxxxxxxxxxx'}]; saveQueue();
    Object.assign(window, {gReady: () => true, gToken: async () => 'tok', sidGet: async () => null, sidDel: async () => {}, gWhoAmI: async () => { S.guser = 'b@x.com'; }, leaveLocalOk: async () => true,
      gDownload: async () => JSON.parse(JSON.stringify(md)), gFetch: async u => new Response(JSON.stringify(/drive\/v3\/files\?/.test(u) ? {files: [{id: 'BBBB2026xxxxxxxxxxxxxxxx', name: '가계부_2026', mimeType: MIME_SHEET, modifiedTime: new Date().toISOString()}]} : /permissions/.test(u) ? {permissions: [{type: 'user', emailAddress: 'b@x.com'}]} : {}))});
    const o = {};
    try {
      openSheet('google'); await w(100); const pr = gSignOut(true); await w(150); o.note = /저장하지 못한 기록 1건도 지워져요/.test(document.querySelector('.dlg-bg:not(.out) .dlg-m')?.textContent || ''); document.querySelector('.dlg-bg:not(.out) .dlg-o')?.click(); await pr; await w(200);
      o.left = [S.queue.length, LS.get('queue', []).length, Share.mates().length, LS.get('snames', null), LS.get('pshare', null), S.guser].map(String).join(',');
      gPick(); await w(400); document.querySelector('#gcOk')?.click(); await w(2500);
      o.mix = JSON.stringify(S.yAll[2026]).includes('A의 비밀 지출'); o.falseAlert = D.some(t => /공유가 끊겼어요/.test(t)); o.user = S.guser;
    } finally { mo.disconnect(); Object.assign(window, keep); S.gfiles = []; S.guser = null; gSave(); }
    return o; });
  if (!(ac.note && ac.left === '0,0,0,null,null,null' && !ac.mix && !ac.falseAlert && ac.user === 'b@x.com')) P('계정 삭제 뒤 다른 계정 ' + JSON.stringify(ac));
  else OK("계정 삭제: 확인 창에 '저장하지 못한 기록 N건도 지워져요' · 저장 대기·공유 상대·공유 확인·로그인 메일 지움 → 다른 계정으로 연결해도 전 계정 기록이 화면에 안 섞이고 '공유가 끊겼어요' 잘못된 안내 없음");

  // 14) 공유받은 쪽이 그만두기: 상대(주인) 쪽 '연결됨' 표시·내 권한을 못 지우면 알리고 다음 동기화 때 다시 지워요 (12/3 폰 제보)
  const lv = await ev(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const T = []; const t0 = window.toast; window.toast = m => { T.push(m); t0(m); };
    const g0 = window.gFetch, k0 = window.gToken, calls = [];
    let fail = true; window.gToken = async () => 'tok';
    window.gFetch = async (u, o = {}) => { calls.push((o.method || 'GET') + ' ' + u.replace(/^.*\/files\//, '')); if (fail && (o.method === 'DELETE' || o.method === 'PATCH')) throw Object.assign(new Error('insufficientFilePermissions'), {status: 403});
      return new Response(JSON.stringify(/permissions\?/.test(u) ? {permissions: [{id: 'PME', emailAddress: 'me@x.com'}]} : {})); };
    S.guser = 'me@x.com'; S.gfiles = [{id: 'JOINEDxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}]; gSave(); Share.setJoined(['JOINEDxxxxxxxxxxxxxxx']); LS.del('leaveLater');
    const o = {};
    try {
      const pr = shareLeave([S.gfiles[0]]); await w(150); document.querySelector('.dlg-bg:not(.out) .dlg-o')?.click(); await pr;
      o.toast1 = T.at(-1); o.later = (LS.get('leaveLater', []) || []).join(); o.gone = S.gfiles.length;
      fail = false; calls.length = 0; await codeBurnLater('tok');
      o.retry = calls.some(c => /^PATCH JOINED/.test(c)) && calls.some(c => c === 'DELETE JOINEDxxxxxxxxxxxxxxx/permissions/PME'); o.later2 = (LS.get('leaveLater', []) || []).length;
    } finally { window.gFetch = g0; window.gToken = k0; window.toast = t0; S.gfiles = []; S.guser = null; gSave(); Share.setJoined([]); LS.del('leaveLater'); }
    return o; });
  if (!(/상대 화면에는 연결되면 다시 알려요/.test(lv.toast1) && lv.later === 'JOINEDxxxxxxxxxxxxxxx' && lv.gone === 0 && lv.retry && lv.later2 === 0)) P('공유 그만두기 정리 ' + JSON.stringify(lv));
  else OK("공유받은 쪽 그만두기: 상대 쪽 '연결됨' 표시·내 권한을 못 지우면 '상대 화면에는 연결되면 다시 알려요' + 다음 동기화 때 다시 지움");

  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  OKS.forEach(m => console.log('✓ ' + m)); PR.forEach(m => console.log('✗ ' + m));
  console.log(PR.length ? `\n${PR.length}개 문제` : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
