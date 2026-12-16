// 12/15 점검: 공지 버전별 공개 (js/notice.js ntShow · notices-v2.json, tools/notices-split.mjs)
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/notice-ver-checks.js
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const bad = [], OK = m => console.log('  ✓ ' + m), P = m => { bad.push(m); console.log('  ✗ ' + m); };
const chk = (c, m, d) => c ? OK(m) : P(m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : ''));
const dAgo = n => new Date(Date.now() - n * 864e5 + 9 * 36e5).toISOString().slice(0, 10);
const V2 = {items: [
  {id: 'all', date: dAgo(1), title: '모두에게', body: '공통'},
  {id: 'v66', date: dAgo(1), title: '1.0.66부터', body: '새 기능', minVer: '1.0.66'},
  {id: 'and66', date: dAgo(1), title: '갤럭시 1.0.66부터', body: '갤럭시 먼저', minVer: {android: '1.0.66'}},
  {id: 'upd', date: dAgo(1), title: '업데이트해 주세요', body: '예전 버전용', belowVer: '1.0.66'},
  {id: 'junk', date: dAgo(1), title: '모양이 틀린 조건', body: 'x', minVer: '최신'},
]};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 390, height: 844}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let mode = 'v2', hits = [];
  await p.route('https://raw.githubusercontent.com/**/notices*.json', r => {
    const u = r.request().url(); hits.push(u.split('/').pop());
    if (u.endsWith('notices-v2.json')) return mode === 'v2' ? r.fulfill({status: 200, contentType: 'text/plain', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(V2)}) : r.fulfill({status: 404, headers: {'access-control-allow-origin': '*'}, body: '404: Not Found'});
    return r.fulfill({status: 200, contentType: 'text/plain', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify({items: [{id: 'old', date: dAgo(1), title: '예전 파일 글', body: 'o'}]})});
  });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(700);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2600);
  // 1) 규칙(기기·버전별)
  const tab = await p.evaluate(() => { const c = [['android', '1.0.65'], ['android', '1.0.66'], ['ios', '1.0.65'], ['ios', '1.0.66'], ['ios', '1.0.70'], ['android', undefined], ['web', undefined]];
    return Object.fromEntries(c.map(([pl, v]) => [pl + '@' + v, NT.items.filter(x => ntShow(x, pl, v)).map(x => x.id).join(',')])); });
  const exp = {'android@1.0.65': 'all,upd', 'android@1.0.66': 'all,v66,and66', 'ios@1.0.65': 'all,upd', 'ios@1.0.66': 'all,v66', 'ios@1.0.70': 'all,v66', 'android@undefined': 'all', 'web@undefined': 'all,v66,and66'};
  for (const k in exp) chk(tab[k] === exp[k], `${k}: ${exp[k]}`, tab[k]);
  // 2) 웹 화면: 새 파일(notices-v2.json)을 받고, 업데이트 권유 글은 숨김
  const w = await p.evaluate(() => { noticePop(); const rows = [...document.querySelectorAll('.npop .nrow b')].map(e => e.textContent); noticePopClose(); return {rows, n: ntUnread(), forv: LS.get('noticesFor', '')}; });
  chk(hits[0] === 'notices-v2.json' && !hits.includes('notices.json'), '1.0.66 앱은 notices-v2.json을 받음', hits);
  chk(w.rows.length === 3 && !w.rows.includes('업데이트해 주세요') && w.n === 3, '웹: 업데이트 권유 글·조건을 잘못 적은 글은 빼고 보여요(안 읽은 글 수도 보이는 글만)', w);
  // 3) 보이지 않는 글은 열 수도 없어요
  chk(await p.evaluate(() => { noticeView('upd', false); return S.spage !== 'noticeView'; }), '숨긴 글은 id로 열어도 안 열림');
  // 4) 새 파일이 아직 없으면(404) 예전 파일
  await p.evaluate(async () => { for (let i = 0; i < 50 && NT.busy; i++) await new Promise(r => setTimeout(r, 100)); });
  mode = '404'; hits = [];
  const f = await p.evaluate(async () => { for (let i = 0; i < 50 && NT.busy; i++) await new Promise(r => setTimeout(r, 100)); await noticeFetch(true); return NT.items.map(x => x.id).join(','); });   // 12/16: 앱이 스스로 받는 중이면(NT.busy) 끝난 뒤에 — 바로 부르면 건너뛰어 가끔 실패했어요
  chk(hits.join(',') === 'notices-v2.json,notices.json' && f === 'old', 'notices-v2.json이 없으면 notices.json으로', {hits, f});
  // 5) 앱 버전이 바뀌면 30분 안이라도 바로 새로 받음
  mode = 'v2'; hits = [];
  await p.evaluate(async () => { await noticeFetch(); }); const h1 = hits.length;
  await p.evaluate(async () => { LS.set('noticesFor', 'android@1.0.65'); await noticeFetch(); });
  chk(h1 === 0 && hits.length === 1, '같은 버전은 30분 동안 다시 안 받고, 버전이 바뀌면 바로 받음', {h1, h: hits.length});
  // 6) 나누기 도구: 1.0.65 앱용 notices.json에는 1.0.65에서 보여도 되는 글만, 조건 칸은 지움
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nsplit-')); fs.writeFileSync(path.join(d, 'notices-v2.json'), JSON.stringify(V2));
  execFileSync('node', [path.join(__dirname, '..', 'notices-split.mjs'), d], {stdio: 'pipe'});
  const old = JSON.parse(fs.readFileSync(path.join(d, 'notices.json'), 'utf8')).items;
  chk(old.map(x => x.id).join(',') === 'all,upd' && old.every(x => !('minVer' in x) && !('belowVer' in x)), '나누기 도구: 예전 앱용 파일엔 공통·업데이트 권유 글만', old.map(x => x.id));
  fs.rmSync(d, {recursive: true});
  chk(!errs.length, '페이지 오류 없음', errs);
  await b.close(); console.log(bad.length ? `\n✗ ${bad.length}건` : '\n✓ 모두 통과'); process.exit(bad.length ? 1 : 0);
})();
