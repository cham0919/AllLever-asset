// 공지사항 점검: 종(맨 오른쪽)·빨간 점, 종 → 한 줄 목록(최근 3개) → 글 상세, 전체 보기 → 목록 → 상세, 뒤로 가기, 읽음(상세를 열어야),
// 글자만 표시(HTML 무해화), 링크 기능 없음, 받은 글 저장, 설정 › 공지사항
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/notice-checks.js [notices.json 경로] [--shots 폴더]
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 360, height: 780}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  const file = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null, SH = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
  const shot = n => SH && p.screenshot({path: `${SH}/${n}.png`});
  const dAgo = n => new Date(Date.now() - n * 864e5 + 9 * 36e5).toISOString().slice(0, 10);   // 12/14: 오늘 기준 날짜(고정 날짜는 2주 뒤 '오래된 글'이 돼서 실패했어요)
  const real = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {items: [{id: 'r1', date: dAgo(1), title: '1.0.60 업데이트 안내', body: '• 첫 줄\n• 둘째 줄'}]};
  const fake = {items: [...real.items, {id: 'qa-x', date: dAgo(2), title: '<img src=x onerror=alert(1)>제목', body: '줄1\n<b>줄2</b>', link: 'https://evil.example.com/'},
    {id: 'qa-y', date: dAgo(3), title: '세 번째 글', body: '셋\n넷\n다섯', imgs: [{src: 'ok-1.png', line: 1, alt: '<b>설명</b>'}, {src: 'missing.png', line: 0}, {src: 'https://evil.example.com/t.png'}, {src: '../x.png'}, {src: 'a.svg'}, {src: 'Up.PNG'}, {src: 'end.webp'}]}, {id: 'qa-z', date: dAgo(4), title: '네 번째 글', body: '넷'}, {id: 'qa-old', date: '2020-01-01', title: '오래된 글', body: '옛날'}]};
  let hits = 0;
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), imgReq = [];
  await p.route(u => /\.(png|webp|jpe?g)$/.test(u.pathname) && u.host !== 'localhost:8811', r => { imgReq.push(r.request().url()); return /missing/.test(r.request().url()) ? r.fulfill({status: 404}) : r.fulfill({status: 200, contentType: 'image/png', body: PNG}); });
  await p.route('https://raw.githubusercontent.com/**/notices*.json', r => { hits++; r.fulfill({status: 200, contentType: 'text/plain', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(fake)}); });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { const ys = {}; await xlsxReady(); const r = await fetch('demo.xlsx'); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; finishOb(); setYears(ys, {source: 'local'}); setYear(2026); go('budget'); });
  await p.waitForTimeout(2500);
  const st = () => p.evaluate(() => ({tab: S.tab, sp: S.spage, dot: document.getElementById('ntcBtn').classList.contains('new'), unread: ntUnread(), pop: !!document.querySelector('.npop')}));
  const a = await p.evaluate(() => { const bt = document.getElementById('ntcBtn'); return {last: bt === bt.parentElement.lastElementChild || bt.nextElementSibling?.id === 'setBtn', dot: bt.classList.contains('new'), n: ntUnread()}; });
  if (!hits) P('공지 파일을 받지 않음');
  if (!a.last) P('종이 맨 오른쪽이 아님'); if (!a.dot || a.n !== fake.items.length - 1) P('빨간 점 ' + JSON.stringify(a)); else OK(`종 맨 오른쪽 · 빨간 점 (안 읽은 글 ${a.n}개, 2주 넘은 글은 읽음 처리)`);
  await shot('1-tab');
  // 종 → 한 줄 목록
  await p.click('#ntcBtn'); await p.waitForTimeout(300); await shot('2-pop');
  const pop = await p.evaluate(() => ({rows: document.querySelectorAll('.npop .nrow').length, all: !!document.querySelector('.npop .all'), dots: document.querySelectorAll('.npop .nrow b i').length, img: !!document.querySelector('.npop img'), exp: document.getElementById('ntcBtn').getAttribute('aria-expanded')}));
  if (pop.rows !== Math.min(10, fake.items.length) || !pop.all || pop.img || pop.exp !== 'true') P('한 줄 목록 ' + JSON.stringify(pop)); else OK('종 → 최근 글 목록(10개까지, 넘치면 스크롤) + 전체 보기');
  await p.click('.ndim', {position: {x: 20, y: 700}}); await p.waitForTimeout(200); if ((await st()).pop) P('바깥을 눌러도 안 닫힘'); else OK('바깥 누르면 닫힘');
  await p.click('#ntcBtn'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(150); if ((await st()).pop) P('Esc로 안 닫힘');
  // 한 줄 목록 → 상세 → 뒤로 = 원래 화면(가계부)
  await p.click('#ntcBtn'); await p.waitForTimeout(200); await p.click('.npop .nrow >> nth=1'); await p.waitForTimeout(400); await shot('3-detail');
  const d1 = await p.evaluate(() => ({sp: S.spage, back: document.getElementById('ntvBack').textContent, h: document.querySelector('#ntvBody h3')?.textContent, html: document.querySelector('#ntvBody').innerHTML, links: document.querySelectorAll('#ntvBody a, #ntvBody [data-l]').length}));
  if (d1.sp !== 'noticeView' || !d1.h?.includes('<img src=x') || d1.html.includes('<img') || d1.html.includes('<b>줄2') || d1.links) P('상세 ' + JSON.stringify(d1)); else OK('글 누르면 상세(글자로만, 링크 없음)');
  let s = await st(); if (s.unread !== fake.items.length - 2) P('상세를 열었는데 읽음 안 됨 ' + s.unread); else OK('상세를 연 글만 읽음, 빨간 점은 안 읽은 글이 남아 있으면 유지');
  await p.click('#ntvBack'); await p.waitForTimeout(500); s = await st(); if (s.tab !== 'budget') P('뒤로 → ' + JSON.stringify(s)); else OK('종에서 연 상세 → 뒤로 = 원래 화면(가계부)');
  // 전체 보기 → 목록 → 상세 → 뒤로 = 목록
  await p.click('#ntcBtn'); await p.waitForTimeout(200); await p.click('.npop .all'); await p.waitForTimeout(400); await shot('4-list');
  const L = await p.evaluate(() => ({sp: S.spage, rows: document.querySelectorAll('#ntcList .nrow').length, open: document.querySelectorAll('#ntcList p').length}));
  if (L.sp !== 'notice' || L.rows !== fake.items.length) P('전체 보기 ' + JSON.stringify(L)); else OK(`전체 보기 → 공지 목록 ${L.rows}개(접기·펼치기 없음)`);
  await p.click('#ntcList .nrow >> nth=0'); await p.waitForTimeout(400); await shot('5-detail');
  const d2 = await p.evaluate(() => [S.spage, document.getElementById('ntvBack').textContent]); if (d2[0] !== 'noticeView' || d2[1] !== '‹ 공지사항') P('목록 → 상세 ' + d2);
  await p.evaluate(() => history.back()); await p.waitForTimeout(500); s = await st(); if (s.sp !== 'notice') P('상세 → 휴대폰 뒤로 ' + JSON.stringify(s)); else OK('목록에서 연 상세 → 뒤로(휴대폰 뒤로 포함) = 목록');
  for (let k = 0; k < fake.items.length; k++){ await p.click(`#ntcList .nrow >> nth=${k}`); await p.waitForTimeout(250); await p.click('#ntvBack'); await p.waitForTimeout(300); }
  s = await st(); if (s.dot || s.unread) P('모두 읽었는데 빨간 점 ' + JSON.stringify(s)); else OK('모두 읽으면 빨간 점 사라짐');
  // 설정 › 공지사항
  await p.evaluate(() => { go('home'); openSheet(); }); await p.waitForTimeout(300); await p.click('[data-go="notice"]'); await p.waitForTimeout(400);
  if ((await p.evaluate(() => [S.spage, document.querySelectorAll('#ntcList .nrow').length])).join() !== 'notice,' + fake.items.length) P('설정 › 공지사항'); else OK('설정 › 정보 › 공지사항 = 같은 목록');
  await p.reload(); await p.waitForTimeout(300);
  const c = await p.evaluate(() => [NT.items.length, ntUnread()]); if (c[0] !== fake.items.length || c[1]) P('다시 열기 ' + c); else OK('다시 열어도 저장된 글·읽음 유지');
  // 12/4 이미지: 정해진 폴더의 허용된 이름만, 정해진 줄 뒤에, 못 받은 이미지는 칸째 지움
  await p.evaluate(() => noticeView('qa-y', false)); await p.waitForTimeout(800);
  const im = await p.evaluate(() => { const b = document.getElementById('ntvBody'); return {src: [...b.querySelectorAll('.nimg img')].map(i => i.getAttribute('src')), alt: b.querySelector('.nimg img')?.getAttribute('alt'),
    order: [...b.children].map(e => e.tagName === 'FIGURE' ? 'I' : e.tagName === 'P' ? 'P:' + e.textContent : '').filter(Boolean).join('|'), ref: b.querySelector('.nimg img')?.referrerPolicy}; });
  const base = 'https://raw.githubusercontent.com/cham0919/alllever-asset/notices/img/';
  if (im.src.join() !== [base + 'ok-1.png', base + 'end.webp'].join() || im.order !== 'P:셋|I|P:넷다섯|I' || im.alt !== '<b>설명</b>' || im.ref !== 'no-referrer' || imgReq.some(u => !u.startsWith(base)))
    P('공지 이미지 ' + JSON.stringify({im, imgReq})); else OK('공지 이미지: 공지 폴더의 허용된 파일만 · 정해진 줄 뒤에 · 다른 주소·svg·../ 무시 · 못 받은 이미지는 지움');
  await p.evaluate(() => goBack()); await p.waitForTimeout(300);
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
