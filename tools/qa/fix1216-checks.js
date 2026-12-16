// 12/16 점검: 공유 다시 시작 때 예전 개인 시트 다시 연결 · 휴지통 시트는 한 번만 묻기 · 폰 글자 크기를 키웠을 때(1.5배) · 공지 소제목 줄
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/fix1216-checks.js
'use strict';
const { chromium } = require('playwright');
const URL = 'http://localhost:8811/index.html';
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : ''));
async function page(b, w = 390){
  const ctx = await b.newContext({viewport: {width: w, height: 844}, hasTouch: true, isMobile: true, serviceWorkers: 'block'}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { await xlsxReady(); const y = new Date().getFullYear(), m = new Date().getMonth() + 1;
    const a = demoFill(parseWorkbook(await (await fetch('demo2025.xlsx')).arrayBuffer()), y - 1, 12), c = demoFill(parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()), y, m);
    finishOb(); LS.del('tourAuto'); setYears({[y - 1]: a, [y]: c}, {source: 'local'}); setYear(y); go('home'); });
  await p.waitForTimeout(500); return {p, errs, ev: (f, a) => p.evaluate(f, a), w: t => p.waitForTimeout(t)};
}
const dlg = ev => ev(() => { const d = [...document.querySelectorAll('.dlg-bg')].pop(); return d ? {t: d.querySelector('.dlg-t')?.textContent || '', m: d.querySelector('.dlg-m')?.textContent || '', ok: d.querySelector('.dlg-o')?.textContent, c: d.querySelector('.dlg-c')?.textContent} : null; });
const press = (ev, sel) => ev(s => [...document.querySelectorAll('.dlg-bg')].pop()?.querySelector(s)?.click(), sel);
(async () => { const b = await chromium.launch();
  // ── 1) 개인 시트: 예전 시트가 드라이브에 남아 있으면 다시 연결할지 물음
  { const {p, errs, ev, w} = await page(b);
    await ev(() => { devGoogle(); window.__qa = {files: [], adds: 0, syncs: 0};
      Share.setChecked(true); window.gToken = async () => 'tok';
      window.gFetch = async (u) => ({json: async () => /drive\/v3\/files\?/.test(u) ? {files: __qa.files} : {}}); window.syncGoogle = async () => { __qa.syncs++; };
      window.gMakeSheet = async () => { __qa.made = true; return {f: {id: 'NEWP', name: 'x', mimeType: MIME_SHEET}}; }; });
    chk(await ev(() => S.shareOn), '공유 중으로 맞춤(점검 준비)');
    const y = await ev(() => S.year);
    await ev(y => { __qa.files = [{id: 'OLDP2', name: `가계부_${y}_개인 (2)`, mimeType: MIME_SHEET, ownedByMe: true}, {id: 'OTHER', name: `가계부_${y}_개인 복사본`, mimeType: MIME_SHEET, ownedByMe: true}]; pCreate(); }, y); await w(400);
    const d1 = await dlg(ev);
    chk(d1 && d1.t === '예전 개인 시트가 있어요' && d1.ok === '다시 연결' && d1.m.includes(`가계부_${y}_개인 (2)`), "예전 개인 시트가 있으면 '다시 연결할까요'를 먼저 물음(이름 규칙에 맞는 것만)", d1);
    await press(ev, '.dlg-o'); await w(500);
    const r1 = await ev(() => ({f: S.gfiles.find(f => f.id === 'OLDP2'), made: !!__qa.made, syncs: __qa.syncs, toast: document.querySelector('#toast span')?.textContent || document.querySelector('#toast')?.textContent}));
    chk(r1.f && r1.f.kind === 'p' && !r1.made && r1.syncs === 1, '다시 연결: 새로 만들지 않고 예전 시트를 개인 시트로 연결 후 불러옴', r1);
    chk(/다시 연결했어요/.test(r1.toast || ''), "'다시 연결했어요' 안내", r1.toast);
    // 이미 연결된 시트·휴지통은 후보가 아님 → 없으면 원래대로 새로 만들기 확인
    await ev(y => { S.gfiles = S.gfiles.filter(f => f.id !== 'OLDP2'); __qa.files = []; pCreate(); }, y); await w(400);
    const d2 = await dlg(ev);
    chk(d2 && d2.t === `${y}년 개인 시트를 만들까요?`, '예전 시트가 없으면 원래대로 새로 만들기 확인', d2);
    await press(ev, '.dlg-c'); await w(300);
    chk(await ev(() => !__qa.made), '취소하면 만들지 않음');
    chk(await ev(() => /trashed=false/.test(String(pFindOld)) && /ownedByMe/.test(String(pFindOld))), '찾을 때 휴지통·남의 파일은 빼요');
    chk(!errs.length, '페이지 오류 없음(1)', errs); await p.context().close(); }

  // ── 2) 휴지통 시트: 동기화마다 '불러오지 못했어요' 대신 한 번만 묻기
  { const {p, errs, ev, w} = await page(b);
    const trashSync = () => ev(async () => { const fs = S.gfiles; devDownloads(f => f === fs[0] ? (() => { throw Object.assign(new Error('시트가 휴지통에 있어요'), {gone: true, trashed: true, status: 404}); })() : null); window.__toasts = []; const o = window.toast; window.toast = (m, ...a) => { __toasts.push(m); return o(m, ...a); }; await devSync(); window.toast = o; return __toasts; });
    await ev(() => devGoogle());
    const t1 = await trashSync(); await w(900);
    const d1 = await dlg(ev), nm = await ev(() => S.gfiles[0].name);
    chk(!t1.some(m => /불러오지 못했어요/.test(m)), "휴지통 시트 때문에 '불러오지 못했어요'를 띄우지 않음", t1);
    chk(d1 && d1.t === '드라이브 휴지통에 있는 시트예요' && d1.m === `'${nm}' 연결을 해제할까요?` && d1.ok === '연결 해제' && d1.c === '그대로 두기', '대신 한 번 물음(한 문장)', d1);
    await press(ev, '.dlg-c'); await w(300);
    const t2 = await trashSync(); await w(900);
    chk(!(await dlg(ev)) && !t2.some(m => /불러오지 못했어요|휴지통/.test(m)), "'그대로 두기' 뒤에는 다시 동기화해도 묻지도 알리지도 않음", t2);
    chk(await ev(() => S.gfiles.length === Object.keys(S.yAll).length && !!S.yAll[S.gfiles[0].year]), '그대로 두면 연결과 이전 데이터 유지');
    chk(await ev(() => ACCOUNT_KEYS.includes('trashAsked')), '물어본 기록은 계정별 저장값(계정을 바꾸면 지워짐)');
    // 다른 시트에서 '연결 해제'
    await ev(() => { LS.del('trashAsked'); }); await trashSync(); await w(900);
    await press(ev, '.dlg-o'); await w(500);
    const r = await ev(() => ({n: S.gfiles.length, ids: S.gfiles.map(f => f.id), toast: document.querySelector('#toast')?.textContent}));
    chk(r.n === 1 && /연결을 해제했어요/.test(r.toast || ''), "'연결 해제'를 누르면 목록에서 빼고 안내", r);
    // 아직 못 쓴 기록이 있는 시트는 해제하자고 하지 않음
    await ev(() => { devGoogle(); LS.del('trashAsked'); S.queue.push(devQueueOp(S.gfiles[0])); });
    const t3 = await trashSync(); await w(900);
    chk(!(await dlg(ev)), '저장 못 한 기록이 있는 시트는 해제 질문 없이', t3);
    chk(!errs.length, '페이지 오류 없음(2)', errs); await p.context().close(); }

  // ── 3) 폰 글자 크기 1.5배(안드로이드 글자 크기 설정처럼 CSS 글자만 키움) · 폭 360
  { const {p, errs, ev, w} = await page(b, 360);
    await ev(() => { const f = 1.5, fix = v => v.replace(/([\d.]+)px/g, (_, n) => (+n * f).toFixed(2) + 'px');
      const walk = rs => { for (const r of rs){ if (r.cssRules) walk(r.cssRules); if (r.style){ const v = r.style.getPropertyValue('font-size'); if (/px/.test(v)) r.style.setProperty('font-size', fix(v), r.style.getPropertyPriority('font-size')); } } };
      for (const s of document.styleSheets){ try { walk(s.cssRules); } catch(e){} }
      fzZ = null; document.getElementById('status').textContent = '업데이트 12/16 14:05'; render(); document.getElementById('status').textContent = '업데이트 12/16 14:05'; });
    await w(600);
    chk(await ev(() => fzZoom() > 1.3 && fzZoom() < 1.7), '글자 배율을 알아냄(약 1.5)', await ev(() => fzZoom()));
    const hd = await ev(() => { const t = document.querySelector('#title').getBoundingClientRect(), s = document.querySelector('#status').getBoundingClientRect(); return {gap: Math.round(s.left - t.right)}; });
    chk(hd.gap >= 12, "머리: 제목과 '업데이트 …' 사이가 붙지 않음", hd);
    const hm = await ev(() => { const row = document.querySelector('.hl-row'); const sp = [...row.children].map(s => { const r = s.getBoundingClientRect(); return {h: Math.round(r.height), lh: parseFloat(getComputedStyle(s).lineHeight) || parseFloat(getComputedStyle(s).fontSize) * 1.5}; });
      const bs = [...document.querySelectorAll('.hl3 b')].map(e => ({fit: e.scrollWidth <= e.clientWidth + 1, lines: Math.round(e.getBoundingClientRect().height / (parseFloat(getComputedStyle(e).fontSize) * 1.15)), lab: getComputedStyle(e.querySelector('.nw')).color === getComputedStyle(e).color}));
      return {sp, bs}; });
    chk(hm.sp.every(s => s.h <= s.lh * 1.3), "홈 '예산 … 중 54%'·'오늘까지 적정 …'은 각각 한 줄(덩어리째 다음 줄로)", hm.sp);
    chk(hm.bs.every(x => x.fit && x.lines <= 1 && x.lab), "홈 수입·지출·저축 금액이 칸 안에 한 줄로('+900만' / '원'으로 안 끊김, 색 유지)", hm.bs);
    await ev(() => { S.bview = 'cal'; go('budget'); }); await w(700);
    const cal = await ev(() => [...document.querySelectorAll('.cal .d small')].map(e => ({t: e.textContent, over: e.scrollWidth - (e.parentElement.clientWidth - 2), px: parseFloat(getComputedStyle(e).fontSize)})));
    chk(cal.length > 5 && cal.every(c => c.over <= 0.5), "달력 금액이 칸 안에 다 들어감('-4.'처럼 안 잘림)", cal.filter(c => c.over > 0.5));
    chk(cal.every(c => c.px >= 8 / 1.5 - 0.05), '줄여도 눈에 보이는 크기 8px 이상', cal.map(c => c.px).sort((a, z) => a - z)[0]);
    const s3 = await ev(() => [...document.querySelectorAll('.sum3 b')].every(e => e.scrollWidth <= e.clientWidth + 1));
    chk(s3, '달력 위 수입·지출·저축 금액도 칸 안에');
    chk(!errs.length, '페이지 오류 없음(3)', errs); await p.context().close(); }
  // 보통 글자에서는 그대로
  { const {p, errs, ev, w} = await page(b, 390);
    chk(await ev(() => fzZoom() >= 1 && fzZoom() < 1.1), '보통 글자 크기: 배율 1', await ev(() => fzZoom()));
    chk(await ev(() => { const r = document.querySelector('.hl-row'); return [...r.children].every(s => s.getBoundingClientRect().top === r.children[0].getBoundingClientRect().top); }), "보통 글자: 홈 예산 줄은 한 줄 그대로");
    chk(await ev(() => [...document.querySelectorAll('.hl3 b .nw')].every(n => getComputedStyle(n).fontSize === getComputedStyle(n.parentElement).fontSize)), '보통 글자: 금액 글자 크기 그대로');
    chk(!errs.length, '페이지 오류 없음(4)', errs); await p.context().close(); }

  // ── 4) 공지 소제목 줄
  { const {p, errs, ev, w} = await page(b);
    await p.route('**/notices*.json', r => r.fulfill({contentType: 'application/json', body: JSON.stringify({items: [{id: 'qa-h', date: '2026-12-16', title: '테스트 공지', body: '■ 새로운 기능\n• 첫 번째\n보통 줄\n[안내] 점검 일정\n■앞에 공백 없음\n  ■ 들여 쓴 소제목\n가격은 [1만원] 이에요'}]})}));
    await ev(() => { LS.del('noticesAt'); LS.del('notices'); }); await ev(() => noticeFetch(true)); await w(600);
    await ev(() => noticeView('qa-h', false)); await w(500);
    const r = await ev(() => ({hd: [...document.querySelectorAll('#ntvBody .nhd')].map(e => ({t: e.textContent, fw: getComputedStyle(e).fontWeight, d: getComputedStyle(e).display})), bul: document.querySelectorAll('#ntvBody .nbul').length, html: document.querySelector('#ntvBody p')?.innerHTML.slice(0, 400)}));
    chk(r.hd.map(h => h.t).join('|') === '■ 새로운 기능|[안내] 점검 일정|■앞에 공백 없음|■ 들여 쓴 소제목', "'■'·'[ ]'로 시작하는 줄만 소제목(가운데 [ ]는 보통 줄)", r);
    chk(r.hd.every(h => +h.fw >= 700 && h.d === 'block') && r.bul === 1, '소제목은 굵게·한 줄 차지, 글머리 줄은 그대로', r);
    chk(await ev(() => !/<script|onerror/i.test(document.querySelector('#ntvBody').innerHTML)), '소제목 글자도 그대로 글자로만(태그로 해석 안 함)');
    await ev(() => { window.__x = 1; }); 
    chk(!errs.length, '페이지 오류 없음(5)', errs); await p.context().close(); }
  // ── 5) 공지 → 관련 메뉴로 가기 (정해 둔 메뉴 이름만)
  { const {p, errs, ev, w} = await page(b);
    await p.route('**/notices*.json', r => r.fulfill({contentType: 'application/json', body: JSON.stringify({items: [
      {id: 'g1', date: '2026-12-16', title: '반복', body: '본문', go: 'reps'}, {id: 'g2', date: '2026-12-15', title: '기간', body: '본문', go: 'period'},
      {id: 'g3', date: '2026-12-14', title: '주소', body: '본문', go: 'https://evil.example'}, {id: 'g4', date: '2026-12-13', title: '없는 메뉴', body: '본문', go: '__proto__'},
      {id: 'g5', date: '2026-12-12', title: '은퇴', body: '본문', go: 'retire'}, {id: 'g6', date: '2026-12-11', title: '자산', body: '본문', go: 'asset'}]})}));
    await ev(() => noticeFetch(true)); await w(600);
    chk(await ev(() => NT.items.map(x => x.go || '-').join(',')) === 'reps,period,-,-,retire,asset', "정해 둔 메뉴 이름만 남기고 주소·이상한 값은 버림", await ev(() => NT.items.map(x => x.go || '-')));
    await ev(() => noticeView('g1', false)); await w(400);
    chk(await ev(() => document.querySelector('#ntvBody .ntgo')?.textContent.replace('›', '').trim()) === '반복 거래로 가기', "글 아래 '반복 거래로 가기' 버튼");
    await ev(() => document.getElementById('ntGo').click()); await w(700);
    chk(await ev(() => S.tab === 'budget' && !!document.querySelector('#ed.on') && /반복/.test(document.querySelector('#ed.on').textContent)), '누르면 가계부 › 반복 거래 화면이 열림');
    await ev(() => closeEd()); await w(300);
    await ev(() => noticeView('g2', false)); await w(400); await ev(() => document.getElementById('ntGo').click()); await w(600);
    chk(await ev(() => S.tab === 'settings' && S.spage === 'period'), '한 달 기준 설정으로 이동');
    await ev(() => noticeView('g3', false)); await w(400);
    chk(await ev(() => !document.querySelector('#ntvBody .ntgo')), '주소를 적은 글은 버튼 없음');
    await ev(() => noticeView('g5', false)); await w(400); await ev(() => document.getElementById('ntGo').click()); await w(700);
    chk(await ev(() => S.tab === 'analysis' && S.gview === 'retire'), '은퇴 설계로 이동');
    await ev(() => { S.use.asset = false; }); await ev(() => noticeView('g6', false)); await w(400);
    chk(await ev(() => !document.querySelector('#ntvBody .ntgo')), "꺼 둔 기능(자산)으로 가는 버튼은 숨김");
    await ev(() => { S.use.asset = true; });
    chk(!errs.length, '페이지 오류 없음(6)', errs); await p.context().close(); }
  // ── 6) 은퇴 결과·레포트: 모자라는 나이는 검정 굵게(빨간색 아님)
  { const {p, errs, ev, w} = await page(b);
    await ev(() => { const x = rtxDevSample('low'); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); });
    await ev(() => rtxResultOpen()); await w(2800);
    const a = await ev(() => { const e = RTX.stack.at(-1).el.querySelector('#hBig em.bad'); const ink = getComputedStyle(RTX.stack.at(-1).el).getPropertyValue('--ink').trim(); return e && {c: getComputedStyle(e).color, fw: getComputedStyle(e).fontWeight, ink, t: e.textContent}; });
    await ev(() => rtxPop()); await w(300); await ev(() => rtxReportOpen()); await w(2800);
    const r = await ev(() => { const e = RTX.stack.at(-1).el.querySelector('.lead em.bad'); return e && {c: getComputedStyle(e).color, fw: getComputedStyle(e).fontWeight}; });
    const red = c => /217, 54, 62|255, 107, 111/.test(c || '');
    chk(a && !red(a.c) && +a.fw >= 700, "결과 화면 '…세에 생활비가 모자라요'의 나이: 검정 굵게", a);
    chk(r && !red(r.c) && +r.fw >= 700, "레포트 첫 문장의 나이: 검정 굵게", r);
    chk(!errs.length, '페이지 오류 없음(7)', errs); await p.context().close(); }
  // ── 7) 알림이 연달아 오면 차례로 (앞 알림 최소 2초)
  { const {p, errs, ev, w} = await page(b);
    await ev(() => { window.__toastQueue = true; window.__tl = []; const t = document.querySelector('#toast'); new MutationObserver(() => __tl.push([Date.now(), t.classList.contains('on') ? t.textContent : ''])).observe(t, {childList: true, characterData: true, subtree: true, attributes: true}); });
    const t0 = await ev(() => { toast('2027년 시트를 만들었어요'); setTimeout(() => toast('12월 자산 3개를 지난달 잔액으로 채웠어요'), 300); return Date.now(); });
    await w(800); chk(await ev(() => document.querySelector('#toast').textContent) === '2027년 시트를 만들었어요', '0.8초: 아직 첫 알림(덮지 않음)');
    await w(1500); const s2 = await ev(() => ({t: document.querySelector('#toast').textContent, on: document.querySelector('#toast').classList.contains('on')}));
    chk(s2.on && s2.t === '12월 자산 3개를 지난달 잔액으로 채웠어요', '2초 뒤: 다음 알림', s2);
    await w(3000); chk(await ev(() => !document.querySelector('#toast').classList.contains('on')), '다 보여 준 뒤 닫힘');
    // 같은 글은 한 번, 기다리는 알림은 3개까지
    await ev(() => { toast('A'); toast('B'); toast('B'); toast('C'); toast('D'); toast('E'); }); 
    chk(await ev(() => TQ.q.join(',')) === 'C,D,E', '같은 글은 한 번만, 기다리는 알림은 최근 3개', await ev(() => TQ.q));
    await ev(() => { TQ.q = []; clearTimeout(TQ.nt); }); await w(2800);
    // 앞 알림이 2초 넘게 보였으면 바로 바꿈
    await ev(() => toast('먼저')); await w(2100); await ev(() => toast('나중'));
    chk(await ev(() => document.querySelector('#toast').textContent) === '나중', '앞 알림이 2초 넘게 보였으면 바로 바꿈');
    // 버튼 알림: 바로 뜨고, 그동안 온 보통 알림은 버튼 알림이 끝난 뒤
    await w(2800); await ev(() => { window.__undo = 0; toast('보통'); toastAct('거래를 삭제했어요', '되돌리기', () => { __undo++; toast('되돌렸어요'); }, 3000); });
    chk(await ev(() => !!document.querySelector('#toast .tact')), "'되돌리기' 알림은 기다리지 않고 바로");
    await ev(() => toast('자동 저장했어요')); await w(2300);
    chk(await ev(() => !!document.querySelector('#toast .tact')), '버튼 알림이 떠 있는 동안 온 알림이 버튼을 없애지 않음');
    await ev(() => document.querySelector('#toast .tact').click()); await w(200);
    chk(await ev(() => __undo === 1 && document.querySelector('#toast').textContent === '되돌렸어요'), "'되돌리기'를 누르면 그 결과 알림이 바로");
    await w(2300); chk(await ev(() => document.querySelector('#toast').textContent) === '자동 저장했어요', '기다리던 알림은 그다음에', await ev(() => ({t: document.querySelector('#toast').textContent, q: TQ.q, on: document.querySelector('#toast').className})));
    await ev(() => { window.__toastQueue = false; toast('x'); }); chk(await ev(() => { toast('y'); return document.querySelector('#toast').textContent; }) === 'y', '자동 점검 기본값: 예전처럼 바로 바꿈(다른 점검과 맞춤)');
    chk(!errs.length, '페이지 오류 없음(8)', errs); await p.context().close(); }
  // ── 8) 알림 띠 읽기 표시 · '계획 조절하기' 요약 줄(큰 글자에서 안 잘림)
  { const {p, errs, ev, w} = await page(b, 360);
    chk(await ev(() => { const t = document.getElementById('toast'); return t.getAttribute('role') === 'status' && t.getAttribute('aria-live') === 'polite'; }), "아래 알림 띠: 화면 읽기 기능이 읽어 줌(role=status)");
    await ev(() => { const x = rtxDevSample('retired'); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app}); }); await ev(() => rtxResultOpen()); await w(2800);
    const one = await ev(() => { const e = RTX.stack.at(-1).el.querySelector('#planSum'); return {lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 0) || 0), h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize)}; });
    chk(one.h <= one.fs * 1.6, '보통 글자: 요약은 한 줄 그대로', one);
    await ev(() => { const f = 1.3, fix = v => v.replace(/([\d.]+)px/g, (_, n) => (+n * f).toFixed(2) + 'px'); const walk = rs => { for (const r of rs){ if (r.cssRules) walk(r.cssRules); if (r.style){ const v = r.style.getPropertyValue('font-size'); if (/px/.test(v)) r.style.setProperty('font-size', fix(v), r.style.getPropertyPriority('font-size')); } } }; for (const s of document.styleSheets){ try { walk(s.cssRules); } catch(e){} } }); await w(400);
    const big = await ev(() => { const e = RTX.stack.at(-1).el.querySelector('#planSum'), i = RTX.stack.at(-1).el.querySelector('.planbtn i'); const r = e.getBoundingClientRect(), ri = i.getBoundingClientRect(); return {cut: e.scrollWidth > e.clientWidth + 1, overI: r.right > ri.left + 1, txt: e.textContent}; });
    chk(!big.cut && !big.overI, "1.3배 글자: '수익률 …'이 잘리지 않고 › 와 겹치지 않음", big);
    chk(!errs.length, '페이지 오류 없음(9)', errs); await p.context().close(); }
  // ── 9) 홈 카드: 버튼 안에 버튼 없이(카드를 덮는 투명 버튼) · 누르는 곳은 예전과 같음
  { const {p, errs, ev, w} = await page(b);
    const NEST = 'button button, button [tabindex], button a, [role=button] button, [role=button] [role=button], [role=button] a, a button';
    const nests = {};
    for (const t of ['home', 'budget', 'asset', 'analysis', 'settings']){ await ev(t => go(t), t); await w(500); nests[t] = await ev(N => [...document.querySelectorAll(N)].map(e => e.className || e.tagName).slice(0, 3), NEST); }
    chk(Object.values(nests).every(v => !v.length), '탭 화면 어디에도 버튼 안에 버튼이 없음', nests);
    await ev(() => go('home')); await w(400);
    const cv = await ev(() => { const c = document.querySelector('main .hledger'), b = c.querySelector(':scope > .cst'), r = c.getBoundingClientRect(), q = b.getBoundingClientRect();
      return {same: Math.abs(r.width - q.width) < 1 && Math.abs(r.height - q.height) < 1, lab: b.getAttribute('aria-label'), role: c.getAttribute('role')}; });
    chk(cv.same && /월 가계부 보기$/.test(cv.lab || '') && !cv.role, '가계부 카드: 투명 버튼이 카드 전체를 덮음(이름: ○월 가계부 보기)', cv);
    await ev(s => { const e = document.querySelector(s); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).click(); }, 'main .hledger .big'); await w(600);
    chk(await ev(() => S.tab === 'budget' && S.bview === 'cal'), '카드 글자 위를 누르면 예전처럼 가계부 달력으로');
    await ev(() => { const y = S.year, m = new Date().getMonth() + 1; S.yAll[y].budget[m].forEach(i => { if (EXP_KINDS.includes(i.kind)) i.bud = null; }); go('home'); }); await w(500);
    const hasLink = await ev(() => !!document.querySelector('main .hledger .hl-link'));
    if (hasLink){ await ev(s => { const e = document.querySelector(s); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).click(); }, 'main .hledger .hl-link'); await w(700);
      chk(await ev(() => S.tab === 'budget' && S.bview === 'bud'), "안쪽 '예산 정하기'를 누르면 그 버튼만 동작(예산 화면)"); }
    else { await ev(() => { go('home'); }); await w(400);   // 예산이 이어져 와서 버튼이 없으면: 같은 모양의 버튼을 카드에 넣어 겹침 순서만 확인
      await ev(() => document.querySelector('main .hledger').insertAdjacentHTML('beforeend', '<div class="hl-row"><span></span><button class="hl-link" data-act="homeBud">예산 정하기 ›</button></div>'));
      const top = await ev(() => { const e = document.querySelector('main .hledger .hl-link'); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t === e; });
      chk(top, "안쪽 '예산 정하기' 버튼이 투명 버튼보다 위(그 버튼만 눌림)"); }
    chk(!errs.length, '페이지 오류 없음(10)', errs); await p.context().close(); }
  await b.close();
  console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
