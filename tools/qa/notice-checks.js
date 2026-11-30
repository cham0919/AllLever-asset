// 공지사항 점검: 종 버튼 빨간 점, 설정 › 공지사항 목록, 읽음, 글자만 표시(HTML 무해화), 허용 안 된 링크 숨김, 받은 글 저장
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/notice-checks.js [notices.json 경로]
'use strict';
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 360, height: 780}});
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  const real = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
  const fake = {items: [...(real?.items || []), {id: 'qa-x', date: '2026-11-29', title: '<img src=x onerror=alert(1)>제목', body: '줄1\n<b>줄2</b>', link: 'https://evil.example.com/'},
    {id: 'qa-old', date: '2020-01-01', title: '오래된 글', body: '옛날'}]};
  let hits = 0;
  await p.route('https://raw.githubusercontent.com/**', r => { hits++; r.fulfill({status: 200, contentType: 'text/plain', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(fake)}); });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(800);
  await p.evaluate(async () => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { const ys = {}; await xlsxReady(); for (const f of ['demo.xlsx']) { const r = await fetch(f); const md = parseWorkbook(await r.arrayBuffer()); ys[md.year] = md; } finishOb(); setYears(ys, {source: 'local'}); setYear(2026); go('home'); });
  await p.waitForTimeout(2500);
  const a = await p.evaluate(() => ({vis: getComputedStyle(document.getElementById('ntcBtn')).display !== 'none', dot: document.getElementById('ntcBtn').classList.contains('new'), n: ntUnread(), sv: document.getElementById('svNotice').textContent}));
  if (!hits) P('공지 파일을 받지 않음'); if (!a.vis || !a.dot || a.n !== fake.items.length - 1) P('새 글 표시 ' + JSON.stringify(a)); else OK(`종 버튼 빨간 점 (새 글 ${a.n}개, 2주 넘은 글은 읽음 처리)`);
  await p.screenshot({path: '/tmp/ntc-home.png'});
  await p.click('#ntcBtn'); await p.waitForTimeout(500); await p.screenshot({path: '/tmp/ntc-list.png'});
  const l = await p.evaluate(() => ({page: S.spage, n: document.querySelectorAll('#ntcList .ntc').length, img: !!document.querySelector('#ntcList img, #ntcList b b'), txt: document.querySelector('#ntcList').innerText, links: [...document.querySelectorAll('#ntcList [data-l]')].map(x => x.dataset.l), dot: document.getElementById('ntcBtn').classList.contains('new')}));
  if (l.page !== 'notice' || l.n !== fake.items.length) P('목록 ' + JSON.stringify(l)); else OK(`설정 › 공지사항 목록 ${l.n}개`);
  if (l.img || !l.txt.includes('<img src=x')) P('HTML이 그대로 실행됨'); else OK('제목·내용은 글자로만 보임');
  if (l.links.some(x => x.includes('evil'))) P('허용 안 된 링크가 보임'); else OK('허용된 링크만 (' + l.links.length + '개)');
  if (l.dot) P('열어 봤는데 빨간 점 남음'); else OK('열어 보면 읽음');
  await p.reload(); await p.waitForTimeout(300);
  const c = await p.evaluate(() => [NT.items.length, ntUnread()]); if (c[0] !== fake.items.length || c[1]) P('다시 열기 ' + c); else OK('다시 열어도 저장된 글·읽음 유지');
  await p.evaluate(() => openSheet()); await p.waitForTimeout(300); const sv = await p.evaluate(() => !!document.querySelector('[data-go="notice"]')); if (!sv) P('설정에 공지사항 없음'); else OK('설정 › 정보 › 공지사항');
  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
