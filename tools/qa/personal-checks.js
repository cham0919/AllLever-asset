// 개인 보는 개인 시트 점검 (personal.js) — 구글 API는 가짜(함수 바꿔 끼우기)
//  1) 합치기: 공유 + 개인, 같은 이름도 따로 줄, 합계는 더함
//  2) 저장 나누기: 개인 항목 작업은 개인 시트로, 표시를 떼고 · 반복 거래 목록은 시트마다
//  3) 시트에 쓰는 값에 표시 기호가 섞이지 않음 · 개인 거래가 공유 시트에 한 글자도 안 쓰임
//  4) 보기(함께·공유·개인), '개인' 표시, 다른 탭으로 가면 '함께'
//  5) 새 항목 '공유 / 개인', 이름 바꾸기는 개인 쪽 그대로
//  6) 개인 시트가 공유돼 있으면 저장 멈춤 · 공유 목록에서 빠짐 · 숨김 표시는 개인 시트 속성으로
//  7) 개인 시트 만들기 메뉴는 공유 중일 때만 · 다음 해 개인 시트로 구성 이어받기
//  9) 자산 옮기기: 이번 달부터(지난 잔액은 원래 시트)·1월부터 전부, 저장 막히면 원래 쪽 그대로, 같은 달 양쪽 잔액이면 안 옮김
//  8) 거래 옮기기: 1건·여러 건, 들어갈 시트 먼저 → 원래 시트 삭제, 저장 막히면 안 지움, 반복 거래 건너뜀, 개인 거래 삭제 위치
// 실행: (서버) python3 -m http.server 8811 → node tools/qa/personal-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: 360, height: 780}, serviceWorkers: 'block'})).newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 2, 28, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  await ev(() => { globalThis.__flush = flushQueue; globalThis.__sync = syncGoogle; globalThis.__pShare = pShareCheck;
    globalThis.gToken = async () => 'tok'; globalThis.nextYearAuto = async () => {}; globalThis.sheetUpAuto = async () => {}; globalThis.metaLoad = async () => {};
    globalThis.newerNotice = () => {}; globalThis.shareWatch = async () => {}; globalThis.shareGone = () => []; globalThis.flushQueue = async () => {}; globalThis.pShareCheck = async () => {}; });

  // 준비: 공유 시트(예시 데이터) + 개인 시트(생활비·비상금·개인적금)
  const setup = await ev(async () => {
    await xlsxReady(); finishOb();
    const Ms = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); Ms.year = 2026;
    const Mp = parseWorkbook(await (await fetch('template-personal.xlsx', {cache: 'no-store'})).arrayBuffer()); Mp.year = 2026;
    for (let m = 1; m <= 12; m++){ Mp.budget[m] = [{kind: '변동비', name: '생활비', amt: 0, memo: '', filled: false, subs: ['식비'], bud: 300000}, {kind: '변동비', name: '취미', amt: 0, memo: '', filled: false, subs: [], bud: null}]; Mp.reps[m] = []; Mp.tx[m] = []; }
    Mp.tx[3] = [{id: 'Tp1', d: 5, kind: '변동비', name: '생활비', sub: '식비', amt: 12000, pay: '', memo: '혼밥', skip: false}];
    Mp.reps[3] = [{day: 10, kind: '변동비', name: '취미', sub: '', amt: 30000, pay: '', memo: ''}];
    Mp.assets = [{big: '유동자산', mid: '저축', small: '비상금', v: [1e6, 1.2e6, 1.5e6, ...Array(9).fill(null)]}, {big: '유동자산', mid: '투자', small: '개인계좌', v: [5e6, 5.1e6, 5.3e6, ...Array(9).fill(null)]}];
    S.gfiles = [{id: 'SHAREDxxxxxxxxxxxxxxxxx', name: '가계부_2026', year: 2026, mime: MIME_SHEET}, {id: 'PERSONALxxxxxxxxxxxxxxx', name: '가계부_2026_개인', year: 2026, mime: MIME_SHEET, kind: 'p'}]; gSave();
    S.meta.source = 'google';
    const keep = gDownload; globalThis.gDownload = async f => JSON.parse(JSON.stringify(f.kind === 'p' ? Mp : Ms));
    await __sync(false); globalThis.gDownload = keep;
    const Y = S.yAll[2026], sh = Ms.assets.length;
    return {assets: Y.assets.length, sh, hasP: hasPersonal(Y), b3: Y.budget[3].filter(i => pOff(i.name) === '생활비').map(i => [isP(i.name), i.amt]),
      tx3: Y.tx[3].length, tp1: Y.tx[3].some(t => t.id === 'Tp1' && isP(t.name)), txS: Ms.tx[3].length, same: S.years === S.yAll, sharedNet: (() => { const s = S.scope; return aMonth(3).net; })()};
  });
  const sv = setup.b3;
  if (setup.assets !== setup.sh + 2 || !setup.hasP || sv.length !== 2 || !sv[1][0] || sv[1][1] !== 12000 || sv[0][0] || setup.tx3 < setup.txS + 1 || !setup.tp1 || !setup.same) P('합치기 ' + JSON.stringify(setup));
  else OK(`합치기: 자산 ${setup.sh}+2줄, 공유 '생활비'와 개인 '생활비'(쓴 돈 12,000원)가 따로 줄, 거래 ${setup.txS}건 + 개인 거래(반복 거래 포함) ${setup.tx3 - setup.txS}건`);

  // 4) 보기
  const sc = await ev(async () => {
    S.tab = 'budget'; S.bview = 'cal'; const all = aMonth(3).net; setScope('s'); const s = aMonth(3).net, sb = S.model.budget[3].some(i => isP(i.name)); setScope('p'); const pp = aMonth(3).net, pb = S.model.budget[3].every(i => isP(i.name));
    S.tab = 'budget'; S.bview = 'bud'; render(); const seg = !!document.querySelector('.scopeseg [data-scope="p"].on'), badge = document.querySelectorAll('#view .pme').length;
    go('home'); await new Promise(r => setTimeout(r, 50)); const back = S.scope;
    return {all, s, pp, sb, pb, seg, badge, back, sum: Math.abs(all - (s + pp)) < 1}; });
  if (!sc.sum || sc.sb || !sc.pb || !sc.seg || !sc.badge || sc.back !== 'all') P('보기 ' + JSON.stringify(sc));
  else OK(`보기: 함께 순자산 = 공유 + 개인(${sc.pp.toLocaleString()}원), 개인 보기엔 개인 항목만·'개인' 표시 ${sc.badge}개, 홈으로 가면 '함께'`);

  // 2·3) 저장 나누기
  const sp = await ev(async () => {
    S.queue = []; const Y = S.yAll[2026];
    const pLife = Y.budget[3].find(i => isP(i.name) && pOff(i.name) === '생활비');
    commit([{t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'Tq1', d: 6, kind: '변동비', name: pLife.name, sub: '식비', amt: 5000, pay: '', memo: '', skip: false}},
            {t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'Tq2', d: 6, kind: '변동비', name: '생활비', sub: '식비', amt: 7000, pay: '', memo: '', skip: false}},
            {t: 'reps', y: 2026, m: 4, reps: [...(Y.reps[4] || []), {day: 3, kind: '변동비', name: pOn('취미'), sub: '', amt: 1000, pay: '', memo: ''}]}], true);
    const q = S.queue.map(o => ({t: o.t, f: o.fileId.slice(0, 6), src: o.src || '', n: o.tx?.name || '', reps: (o.reps || []).map(r => r.name).join(','), pmk: JSON.stringify(o).includes(PMK)}));
    const life = Y.budget[3].filter(i => pOff(i.name) === '생활비').map(i => i.amt);
    return {q, life, reps4: (Y.reps[4] || []).map(r => (isP(r.name) ? 'p:' : 's:') + pOff(r.name))}; });
  const qs = sp.q;
  const qt = qs.filter(o => o.t === 'tx'), qr = qs.filter(o => o.t === 'reps');
  if (qt[0]?.f !== 'PERSON' || qt[0]?.src !== 'p' || qt[1]?.f !== 'SHARED' || qs.some(o => o.pmk) || qr.length !== 2 || !qr.some(o => o.f === 'PERSON' && o.reps === '취미') || !qr.some(o => o.f === 'SHARED' && !o.reps.includes('취미')))
    P('저장 나누기 ' + JSON.stringify(sp));
  else OK('저장 나누기: 개인 생활비 거래 → 개인 시트(표시 뗀 이름), 공유 생활비 거래 → 공유 시트, 반복 거래 목록은 시트마다 따로 · 대기열에 표시 기호 없음');

  // 3) 실제 쓰기 흉내: 개인 시트 작업이 공유 시트에 안 쓰임
  const wr = await ev(async () => {
    const keep = {readRanges, writeCells, insertRow, insertCells, sheetIdOf, gFetch}; const writes = [];
    const load = async u => { const wb = XLSX.read(await (await fetch(u, {cache: 'no-store'})).arrayBuffer()); const o = {}; for (const n of wb.SheetNames) o[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: '', raw: true}); return o; };
    const store = {SHARED: await load('demo.xlsx'), PERSON: await load('template-personal.xlsx')};
    try {
      globalThis.sheetIdOf = async () => 1; globalThis.insertRow = async () => {}; globalThis.insertCells = async () => {};
      globalThis.gFetch = async (u, o) => { if (o && o.body) writes.push({id: (u.match(/spreadsheets\/([^/:]+)/) || [])[1] || u, data: String(o.body)}); return {json: async () => ({replies: [], spreadsheets: []}), ok: true}; };
      globalThis.readRanges = async (id, R) => R.map(r => { const n = /^'?([^'!]+)'?!/.exec(r)?.[1]; return (store[id.slice(0, 6)]?.[n] || []).map(x => [...x]); });
      globalThis.writeCells = async (id, data) => { writes.push({id, data: JSON.stringify(data)}); };
      await __flush(false);
    } finally { Object.assign(globalThis, keep); }
    const toShared = writes.filter(w => w.id.startsWith('SHARED')).map(w => w.data).join(''), toP = writes.filter(w => w.id.startsWith('PERSON')).map(w => w.data).join('');
    return {pmk: writes.some(w => w.data.includes(PMK)), sharedHasPersonal: /Tq1|\b5000\b/.test(toShared), pGot: /\b5000\b/.test(toP), pLeak: /\b7000\b/.test(toP), sGot: /\b7000\b/.test(toShared), errs: S.queue.map(o => o.err).filter(Boolean), n: writes.length, ids: writes.map(w => w.id.slice(0, 6)), left: S.queue.length};
  });
  if (wr.pmk || wr.sharedHasPersonal || !wr.pGot || wr.pLeak || !wr.sGot || wr.left) P('시트 쓰기 ' + JSON.stringify(wr)); else OK(`시트 쓰기: 표시 기호가 시트로 나가지 않고, 개인 거래 5,000원은 개인 시트에만, 공유 거래 7,000원은 공유 시트에만 (쓰기 ${wr.n}번)`);
  await ev(() => { S.queue = []; saveQueue(); });

  // 5) 새 항목 '공유 / 개인' · 이름 바꾸기
  const ni = await ev(async () => {
    S.tab = 'budget'; const pr = newItemPop(2026, ['고정비', '변동비'], '변동비'); await new Promise(r => setTimeout(r, 150));
    const seg = !!document.querySelector('.dlg #pSide'); document.querySelector('#pSide [data-v="p"]').click(); document.querySelector('#niName').value = '반려동물';
    document.querySelector('.dlg-bg .dlg-o').click(); await pr; await new Promise(r => setTimeout(r, 100));
    const it = S.yAll[2026].budget[3].find(i => pOff(i.name) === '반려동물');
    return {seg, p: isP(it?.name), q: S.queue.filter(o => o.t === 'addB').map(o => [o.fileId.slice(0, 6), o.name.includes(PMK)])}; });
  if (!ni.seg || !ni.p || ni.q[0]?.[0] !== 'PERSON' || ni.q[0]?.[1]) P('새 항목 개인 ' + JSON.stringify(ni)); else OK("새 항목 팝업 '시트: 공유 / 개인' → 개인 고르면 개인 시트에 추가");
  await ev(() => { S.queue = []; saveQueue(); });
  const rn = await ev(() => { const a = S.yAll[2026].assets.find(x => pOff(x.small) === '비상금' && isP(x.small)); const n2 = pName(aClean(a.small + '2'), isP(a.small)); return {off: pOff(n2), p: isP(n2)}; });
  if (!rn.p || rn.off !== '비상금2') P('이름 바꾸기 ' + JSON.stringify(rn)); else OK('개인 항목 이름을 바꿔도 개인 쪽 그대로');

  // 6) 공유 목록에서 빠짐 · 숨김 표시 나누기 · 공유된 개인 시트
  const g6 = await ev(() => {
    const share = shareSheets().map(f => f.id.slice(0, 6));
    const pa = S.yAll[2026].assets.find(a => isP(a.small)); hideA(2026, pa, true); const sa = S.yAll[2026].assets.find(a => !isP(a.small)); hideA(2026, sa, true);
    const [Ms, Mp] = metaSplit(2026); hideA(2026, pa, false); hideA(2026, sa, false);
    return {share, sHasP: Ms.ha.includes(aHide(pa)), pHasP: Mp.ha.includes(aHide(pa)), sHasS: Ms.ha.includes(aHide(sa))}; });
  if (g6.share.join() !== 'SHARED' || g6.sHasP || !g6.pHasP || !g6.sHasS) P('공유 목록·숨김 표시 ' + JSON.stringify(g6)); else OK('개인 시트는 공유 목록에서 빠지고, 개인 항목 숨김 표시는 개인 시트 속성에만');
  const g6c = await ev(async () => {
    const kf = gFetch, kt = toast; let t = '';
    const run = async (perms, f) => { globalThis.gFetch = async () => ({json: async () => ({permissions: perms})}); globalThis.toast = m => { t = m; }; try { await __pShare(f, 'tok'); } finally { globalThis.gFetch = kf; globalThis.toast = kt; } return f; };
    const f = await run([{role: 'owner'}, {role: 'reader'}], {id: 'P1', kind: 'p'}); const shared = {ro: f.ro, ps: f.pshared, t};
    const g = await run([{role: 'owner'}], {id: 'P2', kind: 'p'});
    return {shared, alone: {ro: !!g.ro, ps: g.pshared}}; });
  if (!g6c.shared.ro || !g6c.shared.ps || !/공유/.test(g6c.shared.t) || g6c.alone.ro || g6c.alone.ps) P('공유된 개인 시트 ' + JSON.stringify(g6c)); else OK(`개인 시트가 다른 사람과 공유돼 있으면 저장 멈춤 + "${g6c.shared.t}"`);

  // 7) 만들기 메뉴는 공유 중일 때만 · 다음 해 이어받기
  const m7 = await ev(() => {
    const pf = S.gfiles.filter(f => f.kind === 'p'); S.gfiles = S.gfiles.filter(f => f.kind !== 'p');
    sh.mates = []; sh.step = 'list'; shPaint(); const hidden = $('#shPRow').hidden;
    sh.mates = [{email: 'b@x.com', tag: 'Ab12Cd', own: ['SHAREDxxxxxxxxxxxxxxxxx'], joined: []}]; shPaint(); const shown = !$('#shPRow').hidden, txt = $('#shP').textContent;
    S.gfiles.push(...pf); sh.mates = []; return {hidden, shown, txt}; });
  if (!m7.hidden || !m7.shown || !/만들기/.test(m7.txt)) P('만들기 메뉴 ' + JSON.stringify(m7)); else OK("'개인 시트 만들기'는 공유 중일 때만 보여요");
  const c7 = await ev(() => {
    const Y = S.yAll[2026], N = JSON.parse(JSON.stringify(partModel(Y, false)));   // 2027: 공유 구성만 있는 상태
    S.yAll[2027] = N; S.gfiles.push({id: 'P2027xxxxxxxxxxxxxxxxxx', name: '가계부_2027_개인', year: 2027, mime: MIME_SHEET, kind: 'p'}, {id: 'S2027xxxxxxxxxxxxxxxxxx', name: '가계부_2027', year: 2027, mime: MIME_SHEET});
    S.queue = []; const ops = nyCarry(2027, 'p');
    const q = S.queue.map(o => [o.t, o.fileId.slice(0, 5), o.name || o.small || '']); delete S.yAll[2027]; S.gfiles = S.gfiles.filter(f => f.year !== 2027); S.queue = []; saveQueue(); scopeRefresh();
    return {n: ops.length, q: q.slice(0, 6), onlyP: q.every(x => x[1] === 'P2027'), names: [...new Set(q.map(x => x[2]))]}; });
  if (!c7.n || !c7.onlyP || !c7.names.includes('생활비') || !c7.names.includes('비상금')) P('다음 해 개인 이어받기 ' + JSON.stringify(c7)); else OK(`다음 해 개인 시트: 개인 구성만 개인 시트로 이어받아요 (${c7.names.join('·')})`);

  const sc2 = await ev(() => { const M = pScrub({budget: {3: [{name: '공과금' + PMK}]}, tx: {3: [{name: '공과금' + PMK}]}, reps: {}, assets: [{small: '통장' + PMK, v: []}]}); return [M.budget[3][0].name, M.tx[3][0].name, M.assets[0].small].some(isP); });
  if (sc2) P('공유 시트 표시 기호 지우기'); else OK('공유 시트에 표시 기호를 직접 적어도 개인 항목으로 오인하지 않아요');

  // ───── 거래 옮기기 (공유 ↔ 개인, 고른 거래만) ─────
  await ev(async () => {
    const load = async u => { const wb = XLSX.read(await (await fetch(u, {cache: 'no-store'})).arrayBuffer()); const o = {}; for (const n of wb.SheetNames) o[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: '', raw: true}); return o; };
    const store = {SHARED: await load('demo.xlsx'), PERSON: await load('template-personal.xlsx')};
    globalThis.__fakeFlush = async () => {
      const keep = {readRanges, writeCells, insertRow, insertCells, sheetIdOf, gFetch}, writes = [];
      try {
        globalThis.sheetIdOf = async () => 1; globalThis.insertRow = async () => {}; globalThis.insertCells = async () => {};
        globalThis.gFetch = async (u, o) => { if (o && o.body) writes.push({id: (u.match(/spreadsheets\/([^/:]+)/) || [])[1] || u, data: String(o.body)}); return {json: async () => ({replies: [], spreadsheets: []}), ok: true}; };
        globalThis.readRanges = async (id, R) => R.map(r => { const n = /^'?([^'!]+)'?!/.exec(r)?.[1]; return (store[id.slice(0, 6)]?.[n] || []).map(x => [...x]); });
        globalThis.writeCells = async (id, data) => { writes.push({id, data: JSON.stringify(data)}); };
        await __flush(false);
      } finally { Object.assign(globalThis, keep); }
      return writes;
    };
    S.queue = []; saveQueue();
  });
  // A) 1건: 공유 거래 → 개인 (거래 고치기의 '시트' 줄)
  const mA = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    S.tab = 'budget'; setScope('all'); const L = S.yAll[2026].tx[3], t = L.find(x => pOff(x.name) === '생활비' && !isP(x.name) && x.id.startsWith('T'));
    editTx(t.id, null, {y: 2026, m: 3}); await sleep(200);
    const row = !!document.querySelector('#txSide');
    document.querySelector('#txSide [data-v="p"]').click(); await sleep(100);
    const label = document.querySelector('#txItemB .fv').textContent;
    document.querySelector('#edSave').click(); await sleep(300);
    const q = S.queue.map(o => ({t: o.t, f: o.fileId.slice(0, 6), mv: !!o.mv, after: !!o.after, act: o.act || '', id: o.tx?.id || '', pmk: JSON.stringify(o).includes(PMK)}));
    const now = S.yAll[2026].tx[3].filter(x => x.amt === t.amt && x.d === t.d && pOff(x.name) === '생활비' && x.memo === t.memo);
    const toastTxt = document.querySelector('.toast')?.textContent || '';
    const w = await __fakeFlush();
    const sharedW = w.filter(x => x.id.startsWith('SHARED')).map(x => x.data).join(''), pW = w.filter(x => x.id.startsWith('PERSON')).map(x => x.data).join('');
    const newId = q.find(o => o.mv)?.id;
    return {row, label, q, once: now.length === 1 && isP(now[0].name), toastTxt, oldGone: sharedW.length > 0 && !sharedW.includes(t.id), newIn: pW.includes(newId), left: S.queue.length}; });
  const qa = mA.q;
  if (!mA.row || !/개인/.test(mA.label) || qa.length < 2 || qa.find(o => o.mv)?.f !== 'PERSON' || qa.find(o => o.after)?.f !== 'SHARED' || qa.find(o => o.after)?.act !== 'del' || qa.some(o => o.pmk) || !mA.once || !mA.oldGone || !mA.newIn || mA.left)
    P('1건 옮기기 ' + JSON.stringify(mA));
  else OK(`1건 옮기기(공유 → 개인): 개인 시트에 먼저 쓰고 공유 시트에서 지움, 화면엔 1건 · 알림 "${mA.toastTxt}"`);

  // B) 들어갈 시트에 못 쓰면(보기 전용) 원래 시트에서도 안 지움 → 거래가 사라지지 않음
  const mB = await ev(async () => {
    const t = S.yAll[2026].tx[3].find(x => !isP(x.name) && !x.skip && !String(x.id).startsWith('R') && ['고정비', '변동비'].includes(x.kind));
    const dest = S.yAll[2026].budget[3].find(i => isP(i.name) && EXP_KINDS.includes(i.kind));
    commit(mvPair(2026, 3, t, 3, {...t, kind: dest.kind, name: dest.name}), true);
    const pf = S.gfiles.find(f => f.kind === 'p'); pf.ro = true;
    const w = await __fakeFlush(); pf.ro = false;
    const sharedTouched = w.filter(x => x.id.startsWith('SHARED')).some(x => x.data.includes('3월'));
    const held = S.queue.filter(o => o.after).length, failed = S.queue.filter(o => o.mv && o.err).length;
    const w2 = await __fakeFlush();   // 다시 쓸 수 있게 되면 이어서 저장
    return {sharedTouched, held, failed, after: S.queue.length, second: w2.filter(x => x.id.startsWith('SHARED')).some(x => !x.data.includes('\\"' + t.id + '\\"') && x.data.includes('3월'))}; });
  if (mB.sharedTouched || mB.held !== 1 || mB.failed !== 1 || mB.after || !mB.second) P('옮기기 실패 안전장치 ' + JSON.stringify(mB));
  else OK('들어갈 시트에 저장이 막히면 원래 시트에서도 안 지움 → 다시 저장되면 그때 지움');

  // C) 개인 → 공유는 한 번 확인 · 반복 거래로 들어간 거래도 원래 쪽 줄을 지워요(넣은 달 표시)
  const mC = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)); S.queue = []; saveQueue();
    const hb = S.yAll[2026].budget[3].find(i => isP(i.name) && i.kind === '변동비');
    applyOp(S.yAll, {t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'Rtest1', d: 10, kind: hb.kind, name: hb.name, sub: '', amt: 30000, pay: '', memo: '반복', skip: false}}); scopeRefresh();
    const r = S.yAll[2026].tx[3].find(x => x.id === 'Rtest1');
    if (!r) return {noR: true};
    editTx(r.id, null, {y: 2026, m: 3}); await sleep(200);
    document.querySelector('#txSide [data-v="s"]').click(); await sleep(150);
    if (document.querySelector('.psh-bg')){ document.querySelector('.psh-bg .pk2-l [data-k]')?.click(); await sleep(250); }
    document.querySelector('#edSave').click(); await sleep(250);
    const dlg = document.querySelector('.dlg-bg')?.textContent || '';
    document.querySelector('.dlg-bg .dlg-o').click(); await sleep(250);
    const q = S.queue.map(o => ({f: o.fileId.slice(0, 6), mv: !!o.mv, after: !!o.after, act: o.act, skip: !!o.tx?.skip, id: o.tx?.id}));
    const src = S.yAll[2026].tx[3].find(x => x.id === r.id);
    S.queue = []; saveQueue(); return {dlg, q, srcLeft: !!src && isP(src.name)}; });   // 12/4: 반복 거래도 원래 쪽 줄을 지워요('넣은 달' 표시로 다시 안 생겨요)
  const qc = mC.q || [];
  if (mC.noR || !/공유 시트로 옮길까요/.test(mC.dlg) || qc.find(o => o.mv)?.f !== 'SHARED' || !qc.find(o => o.after && o.f === 'PERSON' && o.act === 'del' && o.id.startsWith('R')) || mC.srcLeft) P('개인 → 공유·반복 거래 ' + JSON.stringify(mC));
  else OK("개인 → 공유는 '공유 시트로 옮길까요?' 확인 · 반복 거래로 들어간 건도 원래 쪽 줄을 지워요(다시 안 생겨요)");

  // D) 여러 건: 항목별 거래 목록에서 2건 골라 옮기기
  const mD = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)); S.queue = []; saveQueue(); S.year = 2026; S.month.budget = 3; setScope('all');
    const i = S.years[2026].budget[3].findIndex(x => pOff(x.name) === '생활비' && !isP(x.name));
    openItemTx(3, i); await sleep(250);
    const btn = !!document.querySelector('#mvOn'); document.querySelector('#mvOn').click(); await sleep(200);
    const rows = [...document.querySelectorAll('[data-mv]')]; rows[0].click(); rows[2].click();
    const txt = document.querySelector('#mvGo').textContent, ids = [rows[0].dataset.mv, rows[2].dataset.mv];
    document.querySelector('#mvGo').click(); await sleep(300);
    const first = document.querySelector('.psh-bg') ? '항목 고르기가 뜸' : '생활비';
    const q = S.queue.filter(o => o.t === 'tx').map(o => ({f: o.fileId.slice(0, 6), mv: !!o.mv, after: !!o.after}));
    const stillS = S.yAll[2026].tx[3].filter(x => ids.includes(x.id)).length;
    S.queue = []; saveQueue(); closeEd();
    return {btn, txt, first, q, stillS}; });
  if (!mD.btn || !/2건 개인 시트로 옮기기/.test(mD.txt) || !/생활비/.test(mD.first) || mD.q.filter(o => o.mv && o.f === 'PERSON').length !== 2 || mD.q.filter(o => o.after && o.f === 'SHARED').length !== 2 || mD.stillS)
    P('여러 건 옮기기 ' + JSON.stringify(mD));
  else OK(`여러 건 옮기기: 2건 골라 '${mD.txt}' → 항목 그대로(개인 생활비) → 개인 시트에 2건 추가, 공유 시트에서 2건 삭제`);

  // E) 개인 거래 삭제는 개인 시트로 (예전엔 ID만 있어서 공유 시트로 갔어요)
  const mE = await ev(() => { S.queue = []; const it = S.yAll[2026].budget[3].find(i => isP(i.name) && i.kind === '변동비'); applyOp(S.yAll, {t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'Tdel1', d: 3, kind: it.kind, name: it.name, sub: '', amt: 1000, pay: '', memo: '', skip: false}}); const t = {id: 'Tdel1'};
    commit([{t: 'tx', y: 2026, m: 3, act: 'del', tx: {id: t.id}}], true); const f = S.queue[0]?.fileId.slice(0, 6); S.queue = []; saveQueue(); return f; });
  if (mE !== 'PERSON') P('개인 거래 삭제 위치 ' + mE); else OK('개인 거래를 삭제하면 개인 시트에서 지워요');

  // F) 개인 시트를 쓸 수 없으면 옮기기 메뉴가 안 보여요
  const mF = await ev(async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)); const pf = S.gfiles.find(f => f.kind === 'p'); pf.pshared = true;
    const t = S.yAll[2026].tx[3].find(x => !isP(x.name) && !x.skip); editTx(t.id, null, {y: 2026, m: 3}); await sleep(150);
    const row = !!document.querySelector('#txSide'); closeEd(); await sleep(100);
    const i = S.years[2026].budget[3].findIndex(x => !isP(x.name) && pOff(x.name) === '생활비'); openItemTx(3, i); await sleep(150);
    const mv = !!document.querySelector('#mvOn'); closeEd(); pf.pshared = false; return {row, mv}; });
  if (mF.row || mF.mv) P('쓸 수 없는 개인 시트 ' + JSON.stringify(mF)); else OK('개인 시트가 공유돼 저장이 멈춘 상태면 옮기기 메뉴를 숨겨요');

  // G) 반대쪽에 같은 항목이 없으면 같은 이름으로 만들고 알려요 (1건 · 여러 건 · 개인 → 공유 확인)
  const mG = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)); S.queue = []; saveQueue(); setScope('all');
    const t = S.yAll[2026].tx[3].find(x => !isP(x.name) && !x.skip && x.kind === '고정비' && !S.yAll[2026].budget[3].some(i => i.name === pOn(x.name)));
    if (!t) return {none: true};
    editTx(t.id, null, {y: 2026, m: 3}); await sleep(200);
    document.querySelector('#txSide [data-v="p"]').click(); await sleep(150);
    const label = document.querySelector('#txItemB .fv').textContent, pick = !!document.querySelector('.psh-bg');
    document.querySelector('#edSave').click(); await sleep(300);
    const toast1 = [...document.querySelectorAll('.toast')].map(x => x.textContent).join('|');
    const q1 = S.queue.map(o => o.t + ':' + o.fileId.slice(0, 6) + (o.name ? ':' + o.name : '')).join(',');
    const made = S.yAll[2026].budget[3].some(i => i.name === pOn(pOff(t.name)) && i.kind === t.kind);
    S.queue = []; saveQueue();
    // 개인 → 공유: 공유 쪽에 없는 개인 항목
    const hb = S.yAll[2026].budget[3].find(i => isP(i.name) && i.name === pOn('취미'));
    applyOp(S.yAll, {t: 'tx', y: 2026, m: 3, act: 'set', tx: {id: 'Tg1', d: 4, kind: hb.kind, name: hb.name, sub: '', amt: 5000, pay: '', memo: '', skip: false}}); scopeRefresh();
    editTx('Tg1', null, {y: 2026, m: 3}); await sleep(200);
    document.querySelector('#txSide [data-v="s"]').click(); await sleep(150);
    document.querySelector('#edSave').click(); await sleep(250);
    const dlg = document.querySelector('.dlg-bg')?.textContent || ''; document.querySelector('.dlg-bg .dlg-o').click(); await sleep(300);
    const q2 = S.queue.filter(o => o.t === 'addB').map(o => o.fileId.slice(0, 6) + ':' + o.name).join(',');
    S.queue = []; saveQueue();
    return {label, pick, toast1, q1, made, dlg, q2}; });
  if (mG.none || mG.pick || !/개인/.test(mG.label) || !/항목을 추가하고 옮겼어요/.test(mG.toast1) || !/^addB:PERSON/.test(mG.q1) || !mG.made || !/공유 시트에 '취미' 항목을 추가하고 옮길까요/.test(mG.dlg) || mG.q2 !== 'SHARED:취미')
    P('없는 항목 만들기 ' + JSON.stringify(mG));
  else OK(`반대쪽에 항목이 없으면 같은 이름으로 만들어요 · "${mG.toast1.split('|').pop()}" · 개인 → 공유 확인 "${mG.dlg}"`);

  // ───── 자산 옮기기 (항목 하나, 어느 달부터) ─────
  await ev(async () => {
    const load = async u => { const wb = XLSX.read(await (await fetch(u, {cache: 'no-store'})).arrayBuffer()); const o = {}; for (const n of wb.SheetNames) o[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: '', raw: true}); return o; };
    globalThis.__astore = {SHARED: await load('demo.xlsx'), PERSON: await load('template-personal.xlsx')};
    const col = c => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    globalThis.__fakeFlush2 = async () => {
      const keep = {readRanges, writeCells, insertRow, insertCells, sheetIdOf, gFetch}, writes = [], st = __astore;
      try {
        globalThis.sheetIdOf = async () => 1; globalThis.insertCells = async () => {};
        globalThis.gFetch = async (u, o) => { const id = (u.match(/spreadsheets\/([^/:]+)/) || [])[1] || '';
          for (const rq of JSON.parse(o?.body || '{}').requests || []) if (rq.deleteDimension){ const r = rq.deleteDimension.range; st[id.slice(0, 6)]['자산관리'].splice(r.startIndex, r.endIndex - r.startIndex); writes.push({id, data: 'delete ' + r.startIndex}); }
          return {json: async () => ({replies: []}), ok: true}; };
        globalThis.insertRow = async (id, title, rowNum) => { const S0 = st[id.slice(0, 6)][title]; S0.splice(rowNum - 1, 0, []); writes.push({id, data: 'insert ' + title + ' ' + rowNum}); };
        globalThis.readRanges = async (id, R) => R.map(r => { const n = /^'?([^'!]+)'?!/.exec(r)?.[1]; return (st[id.slice(0, 6)]?.[n] || []).map(x => [...x]); });
        globalThis.writeCells = async (id, data) => { for (const d of data){ const m = /^'?([^'!]+)'?!([A-Z]+)(\d+)/.exec(d.range); const Sh = st[id.slice(0, 6)][m[1]], c0 = col(m[2]), r0 = +m[3] - 1;
          d.values.forEach((row, i) => { const R = Sh[r0 + i] = Sh[r0 + i] || []; row.forEach((v, j) => { while (R.length <= c0 + j) R.push(''); R[c0 + j] = v; }); }); }
          writes.push({id, data: JSON.stringify(data)}); };
        await __flush(false);
      } finally { Object.assign(globalThis, keep); }
      return writes;
    };
    globalThis.__sheetAsset = (who, small) => { const V = __astore[who]['자산관리'], L = locateAsset(V); const r = L.rows.find(x => x.small === small); return r ? Array.from({length: 12}, (_, k) => V[r.row - 1][L.col[k + 1]]).map(v => v === '' || v === undefined ? null : v) : null; };   // 1월 열부터(양식 3은 E열)
    S.queue = []; saveQueue();
  });
  const H = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)); setScope('all'); S.tab = 'asset'; S.month.asset = 3; render();
    const a = S.yAll[2026].assets.find(x => !isP(x.small) && x.big === '유동자산' && x.v[0] != null && x.v[2] != null && !x.p && !S.yAll[2026].assets.some(b => b.small === pOn(x.small)));
    const before = [1, 2, 3].map(m => aMonth(m).net), shared2 = (() => { setScope('s'); const v = aMonth(2).net; setScope('all'); S.tab = 'asset'; return v; })();
    const vals = a.v.slice();
    editAssetMonth(3, '유동자산'); await sleep(200); assetItemMenu(3, '유동자산', a); await sleep(250);
    const seg = !!document.querySelector('#aiSide'), radio = getComputedStyle(document.querySelector('#aiSide button.on'), '::before').content !== 'none';
    document.querySelector('#aiSide [data-v="p"]').click(); document.querySelector('.dlg-bg .dlg-o').click(); await sleep(300);
    const t2 = document.querySelector('.dlg-bg')?.textContent || ''; document.querySelector('.dlg-bg .dlg-o').click(); await sleep(300);
    const toastT = [...document.querySelectorAll('.toast')].map(x => x.textContent).pop() || '';
    const q = S.queue.map(o => o.t + ':' + o.fileId.slice(0, 6) + ':' + (o.m || '') + (o.mv ? ':mv' : '') + (o.after ? ':after' : '') + (JSON.stringify(o).includes(PMK) ? ':PMK' : ''));
    closeEd(); await sleep(150);
    const after = [1, 2, 3].map(m => aMonth(m).net); setScope('s'); const shared2b = aMonth(2).net; setScope('all'); S.tab = 'asset';
    const src = S.yAll[2026].assets.find(x => x === a), tgt = S.yAll[2026].assets.find(x => x.small === pOn(a.small));
    // 시트에 쓰기: 1번째 저장 → 들어갈 쪽, 2번째 → 원래 쪽 비우기
    await __fakeFlush2(); await __fakeFlush2();
    const sh = __sheetAsset('SHARED', pOff(a.small)), ps = __sheetAsset('PERSON', pOff(a.small));
    return {name: pOff(a.small), seg, radio, t2, toastT, q, same: JSON.stringify(before) === JSON.stringify(after), shared2, shared2b,
      srcPast: src && src.v[0] === vals[0] && src.v[1] === vals[1] && src.v[2] == null, srcHid: src && isHidA(2026, src), tgt3: tgt?.v[2] === vals[2], tgt1: tgt?.v[0],
      sheetS: sh && sh[0] === vals[0] && sh[1] === vals[1] && sh[2] == null, sheetP: ps && ps[2] === vals[2] && ps[0] == null, left: S.queue.length, errs: S.queue.map(o => o.err)}; });
  if (!H.seg || !H.radio || !/어느 달부터 옮길까요/.test(H.t2) || !/개인 시트에 '.+' 항목을 추가하고 3월부터 옮겼어요/.test(H.toastT) || !H.q.some(x => x.startsWith('addA:PERSON') && x.endsWith(':mv')) || !H.q.some(x => x.startsWith('a:SHARED:3') && x.endsWith(':after')) || H.q.some(x => x.includes('PMK'))
      || !H.same || H.shared2 !== H.shared2b || !H.srcPast || !H.srcHid || !H.tgt3 || H.tgt1 != null || !H.sheetS || !H.sheetP || H.left)
    P('자산 옮기기(이번 달부터) ' + JSON.stringify(H));
  else OK(`자산 '${H.name}' 3월부터 개인으로: 함께 순자산 그대로, 2월 공유 순자산 그대로, 시트도 1~2월은 공유·3월부터는 개인 · "${H.toastT}"`);

  // 1월부터 전부 · 저장 막히면 원래 쪽 그대로 · 같은 달 양쪽 잔액이면 안 옮김 · 지난 잔액 없으면 바로(개인 → 공유는 확인)
  const I = await ev(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)); S.queue = []; saveQueue();
    const a = S.yAll[2026].assets.find(x => !isP(x.small) && x.v[0] != null && !x.p && !S.yAll[2026].assets.some(b => b.small === pOn(x.small)) && !isHidA(2026, x));
    const R = assetMoveOps(2026, a, 'p', 1, {mid: a.mid, small: a.small});
    const kinds = R.ops.map(o => o.t + (o.mv ? ':mv' : '') + (o.after ? ':after' : '')), srcVals = a.v.filter(v => v != null).length;
    commit(R.ops, true);
    const pf = S.gfiles.find(f => f.kind === 'p'); pf.ro = true; await __fakeFlush2(); pf.ro = false;
    const stillS = !!__sheetAsset('SHARED', a.small), heldDel = S.queue.some(o => o.t === 'delA' && !o.err);
    await __fakeFlush2(); await __fakeFlush2(); await __fakeFlush2();
    const goneS = !__sheetAsset('SHARED', a.small), inP = !!__sheetAsset('PERSON', a.small), left = S.queue.length;
    // 같은 달 양쪽 잔액
    const b2 = S.yAll[2026].assets.find(x => !isP(x.small) && x.v[2] != null && !x.p && !isHidA(2026, x));
    applyOp(S.yAll, {t: 'addA', y: 2026, big: b2.big, mid: b2.mid, small: pOn(b2.small)}); applyOp(S.yAll, {t: 'a', y: 2026, m: 3, big: b2.big, mid: b2.mid, small: pOn(b2.small), v: 1000});
    const C = assetMoveOps(2026, b2, 'p', 3, {mid: b2.mid, small: b2.small});
    // 개인 → 공유, 지난 잔액 없음: 확인 한 번
    const pa = S.yAll[2026].assets.find(x => isP(x.small) && x.v.slice(0, 2).every(v => v == null) && x.v[2] != null);
    let dlg = ''; if (pa){ assetMove(3, pa.big, pa, 's', {mid: pa.mid, small: pOff(pa.small)}); await sleep(250); dlg = document.querySelector('.dlg-bg')?.textContent || ''; document.querySelector('.dlg-bg .dlg-c')?.click(); await sleep(200); }
    closeEd(); S.queue = []; saveQueue();
    return {kinds, stillS, heldDel, goneS, inP, left, clash: C.clash, dlg, noPa: !pa}; });
  if (!I.kinds.includes('delA:after') || !I.kinds.includes('a:mv:after') || !I.stillS || !I.heldDel || !I.goneS || !I.inP || I.left || !(I.clash || []).includes(3) || (!I.noPa && !/공유 시트로 옮길까요/.test(I.dlg)))
    P('자산 옮기기(전부·안전장치·겹침) ' + JSON.stringify(I));
  else OK('1월부터 옮기기 · 개인 시트 저장이 막히면 공유 시트 항목 그대로 · 같은 달 양쪽 잔액이면 안 옮김' + (I.noPa ? '' : ' · 개인 → 공유는 확인'));
  if (errs.length) P('페이지 오류 ' + errs.join(' | '));
  console.log(OKS.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
  await b.close(); process.exit(PR.length ? 1 : 0);
})();
