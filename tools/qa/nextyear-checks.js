// 다음 연도 시트 자동 준비 점검: 10월부터 만들기 · 분류·반복 거래 이어받기 · 같은 권한으로 공유 · 공유받은 사람 홈 '연결하기' 카드 · 시트 고르기 기본 전체 선택
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/nextyear-checks.js
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 800}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  const X26 = fs.readFileSync('demo.xlsx'), X27 = fs.readFileSync('tools/qa/tpl2027.xlsx');
  const SRC = 'src2026aaaaaaaa', NEW = 'new2027bbbbbbbb', CODE = 'C'.repeat(24);
  const props = {[SRC]: {}, [NEW]: {}}, perms = {[SRC]: [{type: 'user', role: 'owner', emailAddress: 'me@example.com'}, {type: 'user', role: 'writer', emailAddress: 'jiwon@example.com'}], [NEW]: []};
  const log = {patch: [], perm: [], upload: 0};
  const J = (r, o) => r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(o)});
  await p.route('https://www.googleapis.com/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), path = decodeURIComponent(u.pathname);
    if (path.startsWith('/upload/')){ log.upload++; return J(r, {id: NEW, name: '가계부_2027', mimeType: 'application/vnd.google-apps.spreadsheet'}); }
    const id = (/\/files\/([^/]+)/.exec(path) || [])[1];
    if (!id) return J(r, {files: path.endsWith('/files') && (u.searchParams.get('q') || '').includes('folder') ? [{id: 'folder1', name: '머니머슬'}] : []});
    if (path.endsWith('/export')) return r.fulfill({status: 200, contentType: 'application/octet-stream', body: id === NEW ? X27 : X26});
    if (path.endsWith('/permissions')){ if (m === 'POST'){ const bd = JSON.parse(r.request().postData()); log.perm.push({id, ...bd}); perms[id].push({type: 'user', ...bd}); return J(r, {id: 'p1'}); } return J(r, {permissions: perms[id] || []}); }
    if (m === 'PATCH'){ const bd = JSON.parse(r.request().postData()); log.patch.push({id, ...bd}); for (const [k, v] of Object.entries(bd.appProperties || {})){ if (v == null) delete props[id][k]; else props[id][k] = v; } return J(r, {id}); }
    return J(r, {id, name: id === NEW ? '가계부_2027' : '가계부_2026', mimeType: 'application/vnd.google-apps.spreadsheet', trashed: false, capabilities: {canEdit: true}, modifiedTime: 'm' + Date.now(), appProperties: props[id] || {}});
  });
  await p.route('https://sheets.googleapis.com/**', r => J(r, {valueRanges: [{values: []}]}));
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const setup = (email, joined) => p.evaluate(async ([email, joined, SRC]) => {
    /* 12/9: 나온 알림을 모두 모아 봐요 — 자산 자동 입력 알림('12월 자산 N개를 채웠어요')이 다음 연도 알림을 덮을 수 있어서(오늘이 12월이면 끼어들어요) */ window.__toasts = []; new MutationObserver(() => { const t = document.querySelector('.toast')?.textContent; if (t && window.__toasts.at(-1) !== t) window.__toasts.push(t); }).observe(document.body, {subtree: true, childList: true, characterData: true});
    gToken = async () => 'tok'; sheetUp = sheetUpInPlace = async () => null; window.__fl = [];   /* 12/4: 모의 시트는 양식 바꾸기 대상에서 빼요(저장 대기가 비면 바꾸기를 시도해 '못 바꿨어요' 알림이 끼어들었어요) */ flushQueue = async () => { window.__fl.push(...S.queue.map(x => x.t + ':' + x.y)); S.queue.length = 0; }; S.guser = email; LS.set('guser', email);
    S.gfiles = [{id: SRC, name: '가계부_2026', mime: MIME_SHEET}]; gSave(); LS.set('sjoinedf', joined ? [SRC] : []); LS.del('nyTry'); LS.del('nyChk'); LS.del('nyInv');
    finishOb(); await syncGoogle(false); }, [email, joined, SRC]);

  // 1) 만들 연도
  const t = await p.evaluate(([SRC]) => { const f = [{id: SRC, year: 2026, mime: MIME_SHEET}], save = S.gfiles; S.gfiles = f;
    const r = {sep: nyTargets(new Date(2026, 8, 30)), oct: nyTargets(new Date(2026, 9, 1)), jan: nyTargets(new Date(2027, 0, 5)), janOct: nyTargets(new Date(2027, 9, 5))};
    S.gfiles = save; return r; }, [SRC]);
  if (t.sep.length || t.oct.join() !== '2027' || t.jan.join() !== '2027' || t.janOct.join() !== '2027,2028') P('만들 연도 ' + JSON.stringify(t));
  else OK('만들 연도: 9월엔 없음, 10월부터 내년, 해가 바뀌어 올해 시트가 없으면 올해(10월 이후 처음 열면 올해+내년)');

  // 2) 시트 주인: 자동으로 만들고 이어받고 공유
  await setup('me@example.com', false);
  await p.waitForFunction(() => S.gfiles.some(f => f.year === 2027), null, {timeout: 15000}).catch(() => {});
  await p.waitForFunction(() => !nyBusy, null, {timeout: 70000}).catch(() => {});   // 12/4: 옮긴 내용을 시트에 다 쓰고 공유까지 끝난 뒤
  await p.waitForTimeout(800);
  const o = await p.evaluate(() => ({files: S.gfiles.map(f => f.year), q: S.queue.map(x => x.t), fl: window.__fl, toast: (window.__toasts || []).join(' | ') || document.querySelector('.toast')?.textContent || '',
    items26: S.years[2026].budget[12].map(i => i.name).join(','), items27: S.years[2027].budget[1].map(i => i.name).join(','),
    a26: S.years[2026].assets.map(a => a.small).join(','), a27: S.years[2027].assets.map(a => a.small).join(','),
    reps27: (S.years[2027].reps?.[3] || []).length, reps26: (S.years[2026].reps?.[12] || []).filter(r => r.amt != null).length, tag: MY_TAG}));
  const jt = await p.evaluate(() => tagOf('jiwon@example.com'));
  if (log.upload !== 1 || !o.files.includes(2027)) P('만들기 ' + JSON.stringify({upload: log.upload, files: o.files}));
  else OK('10월 이후 동기화 뒤 2027년 시트를 자동으로 만듦 (한 번)');
  const sameSet = (a, b) => a.split(',').sort().join() === b.split(',').sort().join();
  if (!sameSet(o.items26, o.items27) || !sameSet(o.a26, o.a27) || o.reps27 !== o.reps26) P('이어받기 ' + JSON.stringify(o));
  else if (o.q.length || !o.fl.some(x => x === 'tx:2027') || !o.fl.some(x => x === 'cat:2027')) P('만들기가 끝났는데 저장 대기가 남음 ' + JSON.stringify({q: o.q, fl: [...new Set(o.fl)]})); else OK(`분류 ${o.items27.split(',').length}개·반복 거래 ${o.reps27}개·자산 항목 ${o.a27.split(',').length}개를 이어받아 만들기가 끝나기 전에 시트에 다 저장`);
  const pm = log.perm.find(x => x.id === NEW);
  if (!pm || pm.role !== 'writer' || pm.emailAddress !== 'jiwon@example.com' || log.perm.some(x => x.emailAddress === 'me@example.com')) P('공유 ' + JSON.stringify(log.perm));
  else OK('작년 시트에 공유된 사람(지원)에게 같은 권한(수정)으로 공유');
  const xv = props[SRC]['x.' + jt] || '', code = (xv.split('|')[2] || '');
  if (props[SRC]['nx.2027'] !== NEW || !xv.startsWith('2027|' + NEW + '|') || props[NEW]['i.' + code] !== jt) P('표시 ' + JSON.stringify(props));
  else OK('작년 시트에 다음 연도 표시(nx.2027, x.<상대>)를, 새 시트에 상대 몫 일회용 코드를 남김');
  if (!/2027년 시트를 만들고 .+님과 공유했어요/.test(o.toast)) P('알림 ' + o.toast); else OK(`알림: "${o.toast}"`);
  // 다시 동기화해도 또 만들지 않음 · 다른 기기(같은 계정)는 만든 시트를 연결만 함
  await p.evaluate(async () => { LS.del('nyTry'); await syncGoogle(false); }); await p.waitForTimeout(2500);
  await p.evaluate(async ([SRC]) => { S.gfiles = [{id: SRC, name: '가계부_2026', mime: MIME_SHEET, year: 2026}]; gSave(); LS.del('nyTry'); await nextYearAuto(); }, [SRC]); await p.waitForTimeout(1500);
  const o2 = await p.evaluate(() => S.gfiles.map(f => f.year));
  if (log.upload !== 1 || !o2.includes(2027)) P('다른 기기 ' + JSON.stringify({upload: log.upload, o2})); else OK('다른 기기·다시 동기화: 새로 만들지 않고 이미 만든 2027년 시트를 연결');

  // 3) 공유받은 사람: 홈 카드 → 연결하기
  delete props[NEW]['j.' + jt];
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(([n]) => LS.set('snames', {[n]: '참'}), [o.tag]);
  await setup('jiwon@example.com', true);
  await p.waitForTimeout(1500);
  await p.evaluate(() => go('home')); await p.waitForTimeout(400);
  const c = await p.evaluate(() => ({card: document.querySelector('.nycard')?.innerText || '', inv: LS.get('nyInv', []), up: 0}));
  if (!/참님이 2027년 가계부를 공유했어요/.test(c.card) || log.upload !== 1) P('카드 ' + JSON.stringify(c)); else OK('공유받은 사람 홈: "참님이 2027년 가계부를 공유했어요 [연결하기]" (자동으로 만들지 않음)');
  await p.evaluate(() => { sharePick = async ids => shareFinish(ids, jn.code); });
  await p.click('.nycard [data-act="nyJoin"]'); await p.waitForTimeout(2500);
  const d = await p.evaluate(() => ({files: S.gfiles.map(f => f.year), card: !!document.querySelector('.nycard'), toast: (window.__toasts || []).join(' | ') || document.querySelector('.toast')?.textContent || '', layer: !!document.querySelector('#jDone'), joined: LS.get('sjoinedf', [])}));
  if (!d.files.includes(2027) || d.card || d.layer || !d.toast.includes('2027년 가계부를 연결했어요') || props[SRC]['x.' + jt] || props[NEW]['i.' + code] || props[NEW]['j.' + jt] !== '1') P('연결 ' + JSON.stringify(d) + JSON.stringify(props));
  else OK('연결하기 → 2027년 시트 연결, 카드 사라짐, 일회용 코드·표시 지움, 알림만(완료 화면 없음)');
  // 남이 바꾼 이상한 값은 무시
  const bad = await p.evaluate(() => { LS.set('nyInv', []); nyFound({['x.' + MY_TAG]: '2027|<img src=x>|' + 'C'.repeat(24) + '|abcdef'}); nyFound({['x.' + MY_TAG]: '1999|abcdefghijkl|' + 'C'.repeat(24) + '|abcdef'}); return LS.get('nyInv', []).length; });
  if (bad) P('이상한 표시를 받아들임'); else OK('모양이 틀린 표시(이상한 id·연도)는 무시');

  // 3-2) 다음 해 시트 빈자리 채우기(12/1): 올해에만 있는 항목은 추가만, 숨긴 항목·이미 있는 항목은 그대로, 해마다 한 번
  const fl = await p.evaluate(() => {
    const B = (kind, name) => ({kind, name, amt: 0}), A = (big, mid, small) => ({big, mid, small, v: [1000, ...Array(11).fill(null)]});   // 금액이 있던 자산 (12/2: 빈 자산은 안 옮겨요)
    const save = {yAll: S.yAll, src: S.meta.source, commit: window.commit, gf: S.gfiles};
    S.yAll = {2026: {year: 2026, budget: {12: [B('고정비', '통신'), B('변동비', '생활비'), B('변동비', '숨김항목')]}, assets: [A('유동자산', '저축', '통장'), A('유동자산', 'GOLD', 'GOLD'), A('유동자산', '투자', 'ISA')]},
      2027: {year: 2027, budget: {1: [B('고정비', '통신')]}, assets: [A('유동자산', '저축', '통장')]}};
    hideB(2026, '변동비', '숨김항목'); hideA(2026, {big: '유동자산', mid: '투자', small: 'ISA'});
    const ops = nyFillOps(2026).map(o => o.t + ':' + (o.name || o.small) + ':' + o.y + ':' + (o.ny || 0));
    S.meta.source = 'google'; S.gfiles = [{id: 'f2026aaaaaaaa', year: 2026, mime: MIME_SHEET}, {id: 'f2027bbbbbbbb', year: 2027, mime: MIME_SHEET}]; let sent = []; window.commit = o => { sent = o; }; LS.del('nyFill');
    const n1 = nyFillAuto().length, n2 = nyFillAuto().length;
    hideB(2026, '변동비', '숨김항목', false); hideA(2026, {big: '유동자산', mid: '투자', small: 'ISA'}, false);
    S.yAll = save.yAll; S.meta.source = save.src; window.commit = save.commit; S.gfiles = save.gf; LS.del('nyFill');
    return {ops, n1, n2, sent: sent.length};
  });
  if (fl.ops.join() !== 'addB:생활비:2027:1,addA:GOLD:2027:1' || fl.n1 !== 2 || fl.n2 !== 0 || fl.sent !== 2) P('다음 해 빈자리 채우기 ' + JSON.stringify(fl));
  else OK('다음 해 빈자리 채우기: 올해에만 있는 생활비·GOLD만 추가(숨긴 항목·이미 있는 항목 제외), 두 번째 열 때는 다시 안 함');

  // 4) 시트 고르기 목록: 기본 전체 선택
  const ch = await p.evaluate(() => { gChooser([{id: 'aaaaaaaaaaaa', name: 'A', mimeType: MIME_SHEET, modifiedTime: '2026-11-01'}, {id: 'bbbbbbbbbbbb', name: 'B', mimeType: MIME_SHEET, modifiedTime: '2026-11-01'}]);
    return [...document.querySelectorAll('#gChooser input[type=checkbox]')].map(i => i.checked); });
  if (ch.length !== 2 || ch.some(x => !x)) P('기본 전체 선택 ' + ch); else OK('시트 고르기 목록은 기본으로 모두 선택');
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
