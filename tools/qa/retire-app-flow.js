// 은퇴 설계 앱 화면 독립 점검 B·C·D: 조건 입력을 실제로 눌러 끝까지 → 결과 → 계획 조절 → 계산 내역 → 계획 개선하기 → 레포트 → 뒤로 가기.
// 화면끼리 숫자가 맞는지(C), 네트워크·저장·주입(D)도 함께 봐요.
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/retire-app-flow.js [--only 이름] [--par 3] [--out 폴더]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const URL = arg('--url', 'http://localhost:8811/index.html'), OUT = arg('--out', '/tmp/retire-app-flow') + '/', ONLY = arg('--only', null), PAR = +arg('--par', 3);
fs.mkdirSync(OUT, {recursive: true});
const NOW = new Date().getFullYear();

// ── 시나리오: 차원을 골고루 ──
// kinds: 자산 탭 항목 이름 → 고를 종류(없으면 앱이 추측한 값, 추측 못 한 항목은 '빼기')
const K0 = {'주식계좌1': '해외주식', '주식계좌2': '국내상장 해외ETF', '비트코인': '빼기'};
const SC = [
  {name: 's01-혼자-월급-퇴직금모름', couple: false, byMe: 1985, ra: 55, mode: 'grow', inc: {me: ['wage', 6000]}, sev: {me: ['yes', 10]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2400, kinds: K0, invest: 'def', saveMode: 'def', house: [{pub: 50000, since: 2015}], region: 0, dependent: 'no', dark: true},
  {name: 's02-부부-월급둘-퇴직금앎', couple: true, byMe: 1980, bySp: 1982, ra: 60, mode: 'grow', inc: {me: ['wage', 8000], sp: ['wage', 5000]}, sev: {me: ['yes', 15, 6000], sp: ['yes', 8]}, nps: 'know', npsAmt: {me: 140, sp: 90}, npsStart: ['late', 2], npsStartSp: ['early', 2], work: null, saving: 3000, kinds: K0, owners: {'주식계좌2': '배우자', '현금': '공동명의'}, invest: 'all', saveMode: 'set', house: [{pub: 60000, since: 2010, o: '공동명의', js: 60}], region: 0, dependent: 'no'},
  {name: 's03-혼자-이미은퇴-1960', couple: false, byMe: 1960, ra: 60, mode: 'grow', inc: {me: ['none']}, nps: 'know', npsAmt: {me: 120}, npsStart: ['normal'], work: null, kinds: K0, invest: 'def', house: null, region: 1, dependent: 'yes'},
  {name: 's04-혼자-바로넣기-국민연금모름', couple: false, byMe: 1975, ra: 58, mode: 'direct', nps: 'auto', npsStart: ['early', 3], work: null, kinds: K0, directV: {'주식계좌1': 50000, '퇴직연금1': 20000}, invest: 'per', house: [{pub: 40000}], region: 0, dependent: 'no'},
  {name: 's05-부부-사업+월급-은퇴후일', couple: true, byMe: 1970, bySp: 1972, ra: 62, mode: 'grow', inc: {me: ['biz', 5000], sp: ['both', 4000, 2000]}, sev: {sp: ['dc']}, nps: 'auto', npsStart: ['early', 1], work: {me: ['사업·프리랜서', 150, 70], sp: ['근로', 100, 68]}, saving: 1200, kinds: {...K0, '주식계좌2': 'ISA'}, invest: 'def', saveMode: 'def', house: [{pub: 30000, use: 'live'}, {pub: 25000, use: 'rent', rent: 120, dep: 5000, reg: true}], region: 0, dependent: 'no'},
  {name: 's06-혼자-1956-늦게5', couple: false, byMe: 1956, ra: 65, mode: 'grow', inc: {me: ['none']}, nps: 'know', npsAmt: {me: 100}, npsStart: ['late', 5], work: null, kinds: K0, invest: 'def', house: null, region: 2, dependent: 'no'},
  {name: 's07-혼자-1957-일찍5', couple: false, byMe: 1965, ra: 59, mode: 'grow', inc: {me: ['wage', 7000]}, sev: {me: ['no']}, nps: 'auto', npsStart: ['early', 5], work: null, saving: 0, kinds: K0, invest: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's08-혼자-1969-연금나누기입력', couple: false, byMe: 1969, ra: 60, mode: 'grow', inc: {me: ['wage', 9000]}, sev: {me: ['yes', 25, 20000]}, nps: 'know', npsAmt: {me: 150}, npsStart: ['normal'], work: null, saving: 2000, kinds: {...K0, '퇴직연금2': '연금저축'}, pension: 'fill', basis: 'fill', invest: 'per', saveMode: 'set', newHold: true, house: [{pub: 90000, since: 2005}], region: 0, dependent: 'no'},
  {name: 's09-부부-배우자만퇴직금', couple: true, byMe: 1978, bySp: 1980, ra: 57, mode: 'grow', inc: {me: ['none'], sp: ['wage', 6000]}, sev: {sp: ['yes', 12]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 1500, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's10-부부-배우자나이많음-퇴직금질문', couple: true, byMe: 1980, bySp: 1960, ra: 50, mode: 'grow', inc: {me: ['wage', 6000], sp: ['wage', 5000]}, sev: {me: ['yes', 10], sp: ['yes', 20]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2000, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no', expectSevFor: ['me', 'sp']},
  {name: 's11-부부-나는은퇴-배우자어림', couple: true, byMe: 1965, bySp: 1985, ra: 60, mode: 'grow', inc: {me: ['none'], sp: ['wage', 5000]}, sev: {sp: ['yes', 5]}, nps: 'know', npsAmt: {me: 110, sp: 0}, npsStart: ['normal'], work: {sp: ['근로', 300, 65]}, kinds: K0, invest: 'def', house: [{pub: 45000, o: '배우자'}], region: 1, dependent: 'no'},
  {name: 's12-혼자-저축0-현금만', couple: false, byMe: 1990, ra: 60, mode: 'grow', inc: {me: ['wage', 4000]}, sev: {me: ['yes', 3]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 0, kinds: {'주식계좌1': '빼기', '주식계좌2': '빼기', '비트코인': '빼기', '퇴직연금1': '빼기', '퇴직연금2': '빼기'}, invest: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's13-혼자-집여러채-임대사업자-경비입력', couple: false, byMe: 1972, ra: 60, mode: 'grow', inc: {me: ['biz', 8000]}, nps: 'know', npsAmt: {me: 90}, npsStart: ['normal'], work: null, saving: 3000, kinds: K0, invest: 'all', saveMode: 'def', house: [{pub: 80000, since: 2000}, {pub: 40000, use: 'rent', rent: 200, dep: 10000, reg: true, exp: 500}, {pub: 20000, use: 'empty'}], region: 0, dependent: 'no'},
  {name: 's14-부부-바로넣기-은퇴후일-명의', couple: true, byMe: 1983, bySp: 1985, ra: 55, mode: 'direct', nps: 'know', npsAmt: {me: 130, sp: 80}, npsStart: ['late', 1], work: {me: ['근로', 200, 60]}, kinds: K0, owners: {'퇴직연금2': '배우자', '청약1': '공동명의'}, directV: {'주식계좌1': 80000}, pension: 'pu', basis: 'bu', invest: 'def', house: [{pub: 70000, o: '공동명의', js: 50}], region: 0, dependent: 'yes'},
  {name: 's15-혼자-1953-이미은퇴-집', couple: false, byMe: 1953, ra: 65, mode: 'grow', inc: {me: ['none']}, nps: 'know', npsAmt: {me: 70}, npsStart: ['normal'], work: null, kinds: K0, invest: 'def', house: [{pub: 35000, since: 1995}], region: 2, dependent: 'yes'},
  {name: 's16-혼자-2000-젊음', couple: false, byMe: 2000, ra: 45, mode: 'grow', inc: {me: ['wage', 4500]}, sev: {me: ['yes', 2, 800]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 1800, kinds: {...K0, '주식계좌1': '국내주식'}, invest: 'def', saveMode: 'set', house: null, region: 0, dependent: 'no'},
  {name: 's17-부부-1961/1964-일찍2', couple: true, byMe: 1961, bySp: 1964, ra: 66, mode: 'grow', inc: {me: ['none'], sp: ['none']}, nps: 'know', npsAmt: {me: 120, sp: 60}, npsStart: ['early', 2], work: null, kinds: K0, invest: 'def', house: [{pub: 55000, since: 1999}], region: 1, dependent: 'no'},
  {name: 's18-혼자-1968-사업-은퇴후사업', couple: false, byMe: 1968, ra: 58, mode: 'grow', inc: {me: ['biz', 6000]}, nps: 'auto', npsStart: ['late', 3], work: {me: ['사업·프리랜서', 200, 70]}, saving: 2500, kinds: {...K0, '주식계좌2': 'ISA'}, invest: 'per', saveMode: 'def', newHold: true, house: [{pub: 25000, use: 'rent', rent: 80, dep: 2000}], region: 0, dependent: 'no'},
  {name: 's19-혼자-바로넣기-금액0계좌', couple: false, byMe: 1980, ra: 60, mode: 'direct', nps: 'know', npsAmt: {me: 100}, npsStart: ['normal'], work: null, kinds: K0, directV: {'현금': 0, '포인트': 0, '주식계좌1': 100000}, invest: 'all', house: null, region: 0, dependent: 'no'},
  {name: 's20-부부-1952경계', couple: true, byMe: 1952, bySp: 1957, ra: 60, mode: 'grow', inc: {me: ['none'], sp: ['none']}, nps: 'know', npsAmt: {me: 80, sp: 50}, npsStart: ['late', 2], work: null, kinds: K0, invest: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's21-혼자-생활비많음-소진', couple: false, byMe: 1975, ra: 50, mode: 'grow', spend: 900, inc: {me: ['wage', 5000]}, sev: {me: ['no']}, nps: 'auto', npsStart: ['normal'], work: null, saving: 500, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's22-부부-사업둘-1965/1966', couple: true, byMe: 1966, bySp: 1965, ra: 63, mode: 'grow', inc: {me: ['biz', 7000], sp: ['biz', 3000]}, nps: 'auto', npsStart: ['normal'], work: {sp: ['사업·프리랜서', 80, 70]}, saving: 4000, kinds: {...K0, '주식계좌2': '연금저축'}, owners: {'주식계좌2': '배우자'}, pension: 'fill', invest: 'all', saveMode: 'set', house: [{pub: 100000, since: 2012}], region: 0, dependent: 'no'},
  {name: 's23-혼자-수정후다시계산', couple: false, byMe: 1988, ra: 55, mode: 'grow', inc: {me: ['wage', 6500]}, sev: {me: ['yes', 6]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2400, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no', editFromReview: true},
  {name: 's24-혼자-중간에나갔다오기', couple: false, byMe: 1979, ra: 57, mode: 'grow', inc: {me: ['wage', 5500]}, sev: {me: ['dc']}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2000, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no', leaveAndReturn: true},
  {name: 's25-부부-다크-집세준집', couple: true, byMe: 1974, bySp: 1976, ra: 60, mode: 'grow', inc: {me: ['wage', 9000], sp: ['none']}, sev: {me: ['yes', 20]}, nps: 'know', npsAmt: {me: 160, sp: 40}, npsStart: ['normal'], work: null, saving: 3600, kinds: K0, owners: {'주식계좌1': '배우자'}, invest: 'def', saveMode: 'def', house: [{pub: 70000, since: 2008}, {pub: 30000, use: 'rent', rent: 0, dep: 30000}], region: 0, dependent: 'no', dark: true},
  {name: 's26-혼자-계산가정바꾸기', couple: false, byMe: 1982, ra: 58, mode: 'grow', inc: {me: ['wage', 7000]}, sev: {me: ['yes', 12]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2400, kinds: K0, invest: 'def', saveMode: 'def', house: [{pub: 40000}], region: 0, dependent: 'no', asm: true},
  {name: 's27-혼자-1964/일찍4-ISA', couple: false, byMe: 1964, ra: 62, mode: 'grow', inc: {me: ['none']}, nps: 'auto', npsStart: ['early', 4], work: null, kinds: {...K0, '주식계좌1': 'ISA', '주식계좌2': 'ISA'}, basis: 'fill', invest: 'per', house: null, region: 0, dependent: 'no'},
  {name: 's28-부부-바로넣기-배우자일', couple: true, byMe: 1970, bySp: 1971, ra: 60, mode: 'direct', nps: 'auto', npsStart: ['normal'], work: {sp: ['근로', 150, 65]}, kinds: K0, invest: 'def', house: [{pub: 50000}], region: 1, dependent: 'no'},
  {name: 's29-혼자-빚남음', couple: false, byMe: 1968, ra: 60, mode: 'grow', inc: {me: ['wage', 4000]}, sev: {me: ['no']}, nps: 'auto', npsStart: ['normal'], work: null, saving: 300, kinds: {...K0, '주식계좌1': '빼기'}, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's30-혼자-1961-은퇴후월급', couple: false, byMe: 1961, ra: 66, mode: 'grow', inc: {me: ['none']}, nps: 'know', npsAmt: {me: 110}, npsStart: ['normal'], work: {me: ['근로', 250, 70]}, kinds: K0, invest: 'all', house: [{pub: 30000, since: 2020}], region: 0, dependent: 'no'},
  {name: 's31-부부-배우자어림-월급-퇴직금', couple: true, byMe: 1975, bySp: 1990, ra: 60, mode: 'grow', inc: {me: ['none'], sp: ['wage', 5000]}, sev: {sp: ['yes', 5]}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2000, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no'},
  {name: 's32-혼자-물가7', couple: false, byMe: 1985, ra: 60, mode: 'grow', inc: {me: ['wage', 6000]}, sev: {me: ['no']}, nps: 'auto', npsStart: ['normal'], work: null, saving: 2400, kinds: K0, invest: 'def', saveMode: 'def', house: null, region: 0, dependent: 'no', asmInfl: 7},
];

const money = s => { s = String(s).replace(/\s/g, ''); if (/1만원미만/.test(s)) return 0; const neg = /^[−-]/.test(s); const e = (s.match(/(\d+)억/) || [0, 0])[1], m = (s.match(/([\d,]+)만/) || [0, '0'])[1].replace(/,/g, ''); return (neg ? -1 : 1) * (+e * 1e4 + +m); };   // 만원
const BAD = /NaN|undefined|Infinity|\bnull\b|\[object/;

async function run(browser, sc){
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, acceptDownloads: true});
  const p = await ctx.newPage();
  const R = {name: sc.name, issues: [], notes: [], net: [], t0: Date.now()};
  const issue = (area, msg) => R.issues.push(`[${area}] ${msg}`);
  p.on('pageerror', e => issue('오류', 'pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error') issue('오류', 'console ' + m.text().slice(0, 200)); });
  p.on('request', r => { const u = r.url(); if (!/^http:\/\/localhost:8811\//.test(u) && !/^(data|blob):/.test(u)) R.net.push(r.method() + ' ' + u); });
  p.on('dialog', d => { issue('오류', 'dialog ' + d.message()); d.dismiss(); });
  const T = '.rtx:not([hidden])';
  const shot = async n => { try { await p.screenshot({path: OUT + sc.name + '-' + n + '.png'}); } catch (e) {} };
  const q = () => p.evaluate(T => { const e = document.querySelector(T + ' .q'); return e ? e.textContent.replace(/\s/g, '') : ''; }, T);
  const wait = ms => p.waitForTimeout(ms);
  const nx = async () => { const dis = await p.evaluate(T => document.querySelector(T + ' #next').disabled, T); if (dis) { issue('흐름', `다음 버튼이 눌리지 않음: ${await q()}`); return false; } await p.click(T + ' #next'); await wait(120); return true; };
  const fill = async (id, v) => { const s = `${T} #${id}`; if (!(await p.$(s))) { issue('흐름', `입력칸 없음 #${id} (${await q()})`); return; } await p.fill(s, String(v)); };
  const click = async sel => { const s = `${T} ${sel}`; if (!(await p.$(s))) { issue('흐름', `버튼 없음 ${sel} (${await q()})`); return; } await p.click(s); await wait(100); };
  const scan = async where => { const r = await p.evaluate(({T, src}) => { const el = document.querySelector(T); if (!el) return ''; const re = new RegExp(src);
      const t = el.innerText; const attrs = [...el.querySelectorAll('[aria-label],[title],[placeholder]')].map(x => (x.getAttribute('aria-label') || '') + ' ' + (x.getAttribute('title') || '') + ' ' + (x.getAttribute('placeholder') || '')).join(' ');
      const m = (t + ' ' + attrs).match(re); return m ? (t + ' ' + attrs).slice(Math.max(0, m.index - 40), m.index + 40) : ''; }, {T, src: BAD.source});
    if (r) issue('화면', `${where}: 이상한 글자 «${r.replace(/\n/g, ' ')}»`); };
  // 12/1: 선택지를 눌러도 넘어가지 않으니 '다음'까지 눌러요
  const pick = async sel => { await click(sel); await nx(); };
  const stack = () => p.evaluate(() => RTX.stack.length);
  try {
    await p.goto(URL); await wait(1000);
    if (sc.dark) await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await p.evaluate(() => loadDemo()); await wait(1500);
    if (sc.name.startsWith('s29')) await p.evaluate(() => { const y = Object.keys(S.years).at(-1); S.years[y].assets.forEach(a => { if (a.big !== '부채' && a.v) a.v = a.v.map(v => v == null ? v : Math.round(v * 0.15)); }); });
    await p.evaluate(() => { S.tab = 'analysis'; S.gview = 'retire'; render(); }); await wait(300);
    await p.click('#rtxGo'); await wait(300);
    // ── 조건 입력 ──
    const sevSeen = new Set(); let left = false, visited = [];
    for (let step = 0; step < 80; step++) {
      const t = await q(); visited.push(t.slice(0, 14));
      if (/이대로계산할까요/.test(t)) break;
      if (/쓸수있을지계산해/.test(t)) { await nx(); continue; }
      if (/누구와함께/.test(t)) { await pick(sc.couple ? '#c1' : '#c0'); continue; }
      if (/태어났나요/.test(t)) { await fill('by_me', sc.byMe); if (sc.couple) await fill('by_sp', sc.bySp); await nx(); continue; }
      if (/몇살에/.test(t)) { for (let i = 0; i < 60; i++) { const v = +(await p.textContent(T + ' #raV')); if (v === sc.ra) break; await p.click(T + (v < sc.ra ? ' #up' : ' #dn')); } await nx(); continue; }
      if (/얼마를쓰고싶나요/.test(t)) { await fill('spend', sc.spend || 300); await nx();
        if (sc.leaveAndReturn && !left) { left = true; await p.goBack(); await wait(400); if ((await stack()) !== 0) issue('흐름', '입력 중 뒤로 가기로 나가지지 않음 stack=' + await stack());
          await p.click('#rtxGo'); await wait(300); const t2 = await q(); if (!/쓸수있을지/.test(t2)) R.notes.push('다시 들어오니 첫 화면 아님: ' + t2);
          // 값 유지 확인: 앞으로 가서 출생연도가 남았는지
          for (let i = 0; i < 6; i++) { const tt = await q(); if (/태어났나요/.test(tt)) { const v = await p.inputValue(T + ' #by_me'); if (+v !== sc.byMe) issue('흐름', `나갔다 오니 출생연도 사라짐(${v})`); else R.notes.push('나갔다 와도 출생연도 유지'); }
            if (/얼마를쓰고싶나요/.test(tt)) { const v = await p.inputValue(T + ' #spend'); if (+v !== (sc.spend || 300)) issue('흐름', `나갔다 오니 생활비 사라짐(${v})`); await nx(); break; }
            if (/누구와함께/.test(tt)) { await pick(sc.couple ? '#c1' : '#c0'); continue; }
            await nx(); } }
        continue; }
      if (/어떻게계산할까요/.test(t)) { await pick(sc.mode === 'grow' ? '#md0' : '#md1'); continue; }
      if (/어떻게돈을버나요/.test(t)) { for (const w of sc.couple ? ['me', 'sp'] : ['me']) { const [k, a, b] = (sc.inc && sc.inc[w]) || ['none'];
          if (sc.couple) await click(`[data-pt="${w}"]`);
          await click(`[data-sg="ik"][data-v="${k}"]`); if (k === 'wage' || k === 'both') await fill('sal_' + w, a); if (k === 'biz') await fill('biz_' + w, a); if (k === 'both') await fill('biz_' + w, b); }
        await nx(); const t2 = await q(); if (/어떻게돈을버나요/.test(t2)) await nx(); continue; }
      if (/퇴직금을받나요/.test(t)) { for (const w of ['me', 'sp']) { if (!(await p.$(`${T} [data-sv="${w}"]`))) continue; sevSeen.add(w); const [m, yrs, amt] = (sc.sev && sc.sev[w]) || ['no'];
          await click(`[data-sv="${w}"][data-v="${m}"]`); if (m === 'yes') { await fill('sy_' + w, yrs); if (amt) { await click(`[data-su="${w}"]`); await fill('sa_' + w, amt); } } }
        await shot('severance'); await nx(); continue; }
      if (/국민연금예상액/.test(t)) { if (sc.nps === 'know') { await click('#n0'); for (const w of sc.couple ? ['me', 'sp'] : ['me']) await fill('na_' + w, sc.npsAmt[w]); await nx(); } else await pick('#n1'); continue; }
      if (/몇년내게/.test(t)) { await nx(); continue; }
      if (/언제부터받을까요/.test(t)) {
        if (await p.$(`${T} #ns0`)) { const [m, y] = sc.npsStart; if (m === 'normal') { await pick('#ns0'); continue; } await click(m === 'early' ? '#ns1' : '#ns2'); for (let i = 1; i < y; i++) await click('[data-nsu="me"]'); await nx(); continue; }
        // 부부(1.0.58): 사람마다 한 줄 선택. 배우자는 npsStartSp(없으면 정해진 나이)
        for (const [w, q] of [['me', sc.npsStart], ['sp', sc.npsStartSp || ['normal']]]) { if (!(await p.$(`${T} [data-sg="ns_${w}"]`))) continue;
          await click(`[data-sg="ns_${w}"][data-v="${q[0]}"]`); for (let i = 1; i < (q[1] || 1); i++) await click(`[data-nsu="${w}"]`); }
        await nx(); continue; }
      if (/버는돈이있나요/.test(t)) { if (!sc.work) { await pick('#w0'); continue; } await click('#w1');
        for (const w of sc.couple ? ['me', 'sp'] : ['me']) { if (sc.couple) await click(`[data-pt="${w}"]`); const x = sc.work[w];
          if (!x) { if (sc.couple) await click('[data-sg="wk"][data-v="none"]'); continue; }
          await click(`[data-sg="wk"][data-v="${x[0]}"]`); await fill('wa_' + w, x[1]); await fill('wt_' + w, x[2]); }
        await nx(); const t2 = await q(); if (/버는돈이있나요/.test(t2)) await nx(); continue; }
      if (/얼마씩모으나요/.test(t)) { await fill('sav', sc.saving ?? 0); await nx(); continue; }
      if (/이자산으로|계좌별로넣어/.test(t)) {
        const names = await p.$$eval(T + ' .ac b', bs => bs.map(b => b.textContent));
        for (let i = 0; i < names.length; i++) { const want = (sc.kinds || {})[names[i]]; const need = await p.$(`${T} [data-i="${i}"].need`);
          if (want || need) { await p.click(`${T} [data-i="${i}"]`); await wait(80); await p.click(`${T} [data-k="${want || '빼기'}"]`); await wait(80); } }
        if (sc.mode === 'direct' && sc.directV) for (let i = 0; i < names.length; i++) if (sc.directV[names[i]] != null) await fill('av' + i, sc.directV[names[i]]);
        await shot('acc'); await nx(); continue; }
      if (/누구이름으로/.test(t)) { for (const [n, o] of Object.entries(sc.owners || {})) { const i = await p.evaluate(({T, n}) => { const h = [...document.querySelectorAll(T + ' .hc')].find(x => x.querySelector('.hch b').textContent === n); return h ? h.querySelector('[data-own]').dataset.own : null; }, {T, n});
          if (i == null) { issue('흐름', `명의 줄 없음 ${n}`); continue; } await click(`[data-own="${i}"][data-o="${o}"]`); if (o === '공동명의') await fill('js' + i, 70); } await nx(); continue; }
      if (/연금계좌에이런돈/.test(t)) { const ids = await p.$$eval(T + ' [data-pu]', bs => bs.map(b => b.dataset.pu));
        for (const i of ids) { if (sc.pension === 'fill') { await fill('sv' + i, 1000); await fill('nd' + i, 300); } else await click(`[data-pu="${i}"]`); }
        await nx(); continue; }
      if (/넣은원금/.test(t)) { const ids = await p.$$eval(T + ' [data-bu]', bs => bs.map(b => b.dataset.bu)); for (const i of ids) { if (sc.basis === 'fill') await fill('bs' + i, 1000); else await click(`[data-bu="${i}"]`); } await nx(); continue; }
      if (/수익률과배당률은/.test(t)) { await pick(sc.invest === 'all' ? '#iv0' : sc.invest === 'per' ? '#iv1' : '#iv2'); continue; }
      if (/나눠서알려주세요/.test(t)) { await fill('gw0', 60); await fill('gr0', 9); await fill('gd0', 0.5); await click('#hadd'); await fill('gw1', 40); await fill('gr1', 6); await fill('gd1', 3.5); await nx(); continue; }
      if (/계좌마다수익률과/.test(t)) { const eds = await p.$$eval(T + ' [data-ed]', bs => bs.map(b => b.dataset.ed));
        if (eds.length) { await click(`[data-ed="${eds[0]}"]`); await click('[data-le="0"]'); await p.fill(T + ' #sr', '8'); await p.click(T + ' #sok'); await wait(100); await nx(); }
        await nx(); continue; }
      if (/어느계좌에넣나요/.test(t)) { await pick(sc.saveMode === 'set' ? '#sv1' : '#sv0'); continue; }
      if (/몇%씩/.test(t)) { const ids = await p.$$eval(T + ' [id^="ss"]', xs => xs.filter(x => x.tagName === 'INPUT').map(x => x.id.slice(2)));
        const share = ids.map((_, j) => j === 0 ? 100 - 10 * (ids.length - 1) : 10); for (let j = 0; j < ids.length; j++) await fill('ss' + ids[j], share[j]); await nx(); continue; }
      if (/새로넣는돈으로/.test(t) && await p.$(T + ' [data-nb]')) { if (sc.newHold) { const nb = await p.$eval(T + ' [data-nb]', b => b.dataset.nb); await click(`[data-nb="${nb}"]`);
          const t2 = await q(); if (/새로넣는돈으로/.test(t2) && await p.$(T + ' #nw0')) { await fill('nw0', 100); await fill('nr0', 11); await fill('nd0', 0); } else { await click('[data-le="0"]'); if (await p.$(T + ' #sr')) { await p.fill(T + ' #sr', '10'); await p.click(T + ' #sok'); await wait(100); } }
          await nx(); }
        await nx(); continue; }
      if (/집이있나요/.test(t)) { await pick(sc.house ? '#h1' : '#h0'); continue; }
      if (/어떤집인가요/.test(t)) { for (let i = 0; i < sc.house.length; i++) { const h = sc.house[i]; if (i) await click('#hadd');
          await fill('hp' + i, h.pub); if (h.since) await fill('hs' + i, h.since);
          if (sc.couple && h.o) { await click(`[data-ho="${i}"][data-v="${h.o}"]`); if (h.js != null) await fill('hj' + i, h.js); }
          const use = h.use || 'live'; await click(`[data-hu="${i}"][data-v="${use}"]`);
          if (use === 'rent') { await fill('hr' + i, h.rent); await fill('hd' + i, h.dep); if (h.reg) await click(`[data-hreg="${i}"]`); if (h.exp != null) { await click(`[data-hxu="${i}"]`); await fill('hx' + i, h.exp); } } }
        await shot('house'); await nx(); continue; }
      if (/어디에사나요/.test(t)) { await pick('#rg' + (sc.region || 0)); continue; }
      if (/가족이있나요/.test(t)) { await pick(sc.dependent === 'yes' ? '#dp0' : '#dp1'); continue; }
      issue('흐름', '모르는 화면: ' + t); if (!(await nx())) break;
    }
    R.visited = visited.length;
    if (sc.expectSevFor) for (const w of sc.expectSevFor) if (!sevSeen.has(w)) issue('흐름', `퇴직금 질문에 ${w === 'me' ? '나' : '배우자'}가 없음(연봉 있음, 은퇴하는 해 ${sc.byMe + sc.ra} > ${NOW})`);
    if (!/이대로계산할까요/.test(await q())) { issue('흐름', '확인 화면에 닿지 못함'); await shot('stuck'); throw new Error('stop'); }
    await scan('확인 화면'); await shot('review');
    // 계산 가정 시트 범위
    if (sc.asm || sc.asmInfl) {
      await p.evaluate(T => { const d = document.querySelector(T + ' details.asm'); d.open = true; }, T);
      const tryV = async (k, v) => { await click(`[data-asm="${k}"]`); await p.fill(T + ' #asmV', String(v)); await p.click(T + ' #asmOk'); await wait(100); const e = await p.evaluate(T => { const x = document.querySelector(T + ' #asmE'); return x && !x.hidden ? x.textContent : ''; }, T); if (e) await p.click(T + ' #asmX'); await wait(80); return e; };
      if (sc.asm) {
        if (!(await tryV('infl', 12))) issue('가정', '물가 12%가 막히지 않음');
        if (!(await tryV('plan', 40))) issue('가정', '계획 나이 40세가 막히지 않음');
        await tryV('savG', '-5'); const sg = await p.evaluate(() => RTX.load().st.asm.savG); if (sg !== -5) issue('가정', `저축 증가 −5% 입력 → 저장된 값 ${sg} (시트 범위는 −10~20%인데 음수를 넣을 수 없음)`);
        if (await tryV('infl', 3)) issue('가정', '물가 3%가 막힘');
        await click('[data-asm="houseG"]'); await p.click(T + ' .schips [data-v="null"]'); await p.click(T + ' #asmOk'); await wait(100);
        const a = await p.evaluate(() => RTX.load().st.asm); if (a.infl !== 3 || a.houseG !== null) issue('가정', '가정 저장값 다름 ' + JSON.stringify(a));
      }
      if (sc.asmInfl) { if (await tryV('infl', sc.asmInfl)) issue('가정', '물가 입력 막힘'); }
    }
    await nx(); // 계산하기
    // 처음 계산하면 레포트가 먼저 열리고(결과 > 레포트), 뒤로 가면 결과 화면이에요
    { let ok = false; for (let i = 0; i < 40; i++) { const st = await p.evaluate(() => RTX.stack.map(x => x.page).join('>')); if (st === 'result>report') { ok = true; break; } await wait(250); }
      if (!ok) issue('흐름', '처음 계산 뒤 레포트가 먼저 열리지 않음: ' + await p.evaluate(() => RTX.stack.map(x => x.page).join('>')));
      else { await wait(2500); await scan('레포트(처음)'); await p.evaluate(() => rtxBack()); await wait(600); } }
    // ── 결과 ──
    const waitResult = async (lab) => { for (let i = 0; i < 120; i++) { const t = await p.evaluate(() => { const e = document.querySelector('.rtx:not([hidden]) #hBig'), m = document.querySelector('.rtx:not([hidden]) #hMax'); return e && m && m.textContent !== '–' ? e.textContent : null; }); if (t && !/계산 중/.test(t)) return t; await wait(250); } issue('결과', lab + ': 30초 넘게 계산 중…'); return null; };
    let big = await waitResult('처음 결과'); await wait(300);
    if ((await p.evaluate(() => RTX.stack.at(-1).page)) !== 'result') issue('흐름', '계산하기 뒤 결과 화면 아님');
    if ((await stack()) !== 1) issue('흐름', `결과 화면 stack 길이 ${await stack()} (기대 1)`);
    await scan('결과'); await shot('result');
    const N0 = await p.evaluate(async () => { const N = await rtxPlanNow(); return {last: N.r.lastAge, max: N.max, plan: N.p.planAge, spend: N.p.spendMonthly, ra: N.p.retireAge, debtLeft: N.r.atRetire && N.r.atRetire.debtLeft}; });
    R.N0 = N0;
    const resNum = async () => p.evaluate(() => { const r = document.querySelector('.rtx:not([hidden])'); const g = id => r.querySelector('#' + id) ? r.querySelector('#' + id).textContent : ''; return {big: g('hBig'), max: g('hMax'), at: g('hAt'), left: g('hLeft'), k: g('hK')}; });
    let RN = await resNum();
    const bigAge = /(\d+)세에/.exec(RN.big); const expBig = N0.last > 100 ? '100세 넘어서' : N0.last >= (N0.plan || 95) ? N0.last + '세' : (N0.last + 1) + '세';   // 1.0.58: 계획 나이까지 버티면 'N세까지 쓸 수 있어요'
    if (!(RN.big.includes(expBig))) issue('C', `결과 큰 글 «${RN.big}» vs 엔진 lastAge ${N0.last}`);
    // 매달 꺼내 쓰는 곳: 시기마다 꺼내는 돈 − 세금 = 손에 남는 돈, 손에 남는 돈 = 생활비(모자라지 않는 시기)
    const chips = await p.$$eval(T + ' #chips button', bs => bs.map(b => b.textContent));
    for (let i = 0; i < chips.length; i++) { await p.click(`${T} #chips [data-i="${i}"]`); await wait(60);
      const v = await p.evaluate(T => { const r = document.querySelector(T); const rows = [...r.querySelectorAll('#mRows .rw')].map(x => x.querySelector('b').textContent); return {gross: rows.at(-1), tax: r.querySelector('#mTaxT').textContent, net: r.querySelector('#mNet').textContent, more: [...r.querySelectorAll('#mMore .rw b')].map(b => b.textContent)}; }, T);
      const g = money(v.gross), tx = money(v.tax), nt = money(v.net), mo = (v.more || []).reduce((t, x) => t + money(x), 0), a0 = +(/^(\d+)/.exec(chips[i]) || [0, 0])[1], a1 = /~(\d+)세/.test(chips[i]) ? +/~(\d+)세/.exec(chips[i])[1] : 100;
      if (Math.abs(g + tx + mo - nt) > 2) issue('C', `결과 '매달 꺼내 쓰는 곳' ${chips[i]}: 꺼내는 돈 ${v.gross} − 세금 ${v.tax.replace('−', '')}${(v.more || []).length ? ' ' + v.more.join(' ') : ''} ≠ 손에 남는 돈 ${v.net} (차이 ${g + tx + mo - nt}만원)`);
      if (a1 <= N0.last && Math.abs(nt - N0.spend / 1e4) > 1) issue('C', `결과 ${chips[i]}: 손에 남는 돈 ${v.net} ≠ 생활비 ${N0.spend / 1e4}만원(모자라지 않는 시기)`);
    }
    // 엑셀
    try { const [dl] = await Promise.all([p.waitForEvent('download', {timeout: 15000}), p.click(T + ' #xlsx')]); const f = OUT + sc.name + '.xlsx'; await dl.saveAs(f); const sz = fs.statSync(f).size; if (sz < 3000) issue('C', '엑셀 크기 ' + sz); else R.notes.push('엑셀 ' + sz + 'B'); }
    catch (e) { issue('C', '엑셀 다운로드 이벤트 없음 ' + e.message.slice(0, 80)); }
    // ── 계획 조절하기: 슬라이더 3개 → 되돌리기 → 다시 바꾸고 적용 ──
    await p.evaluate(T => document.querySelector(T + ' #openPlan2').click(), T); await wait(300);
    const setS = async (k, v) => p.evaluate(({T, k, v}) => { const el = document.querySelector(T + ' #s_' + k); if (el.disabled) return 'disabled'; el.value = v; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); return el.value; }, {T, k, v});
    const waitCalc = async () => { for (let i = 0; i < 120; i++) { const h = await p.evaluate(T => document.querySelector(T + ' #calc').hidden, T); if (h) return true; await wait(250); } issue('결과', '계획 조절 계산이 끝나지 않음'); return false; };
    const ra2 = sc.mode === 'direct' ? null : Math.min(70, N0.ra + 2), sp2 = (N0.spend + 500000), rate2 = 7.5;
    const r1 = await setS('ra', ra2 ?? N0.ra); const r2 = await setS('spend', sp2); const r3 = await setS('rate', rate2); await waitCalc();
    if (sc.mode === 'direct' && r1 !== 'disabled') issue('결과', '바로 넣기인데 은퇴 나이 슬라이더가 움직임');
    RN = await resNum(); await scan('계획 조절 중'); await shot('plan');
    if (!RN.k.includes(Math.round(sp2 / 1e4).toLocaleString('ko-KR'))) issue('C', `슬라이더 생활비 ${sp2 / 1e4}만원이 머리글에 안 보임: ${RN.k}`);
    await p.click(T + ' #reset2'); await waitCalc(); await wait(200); const RNr = await resNum();
    if (!RNr.k.startsWith(N0.ra + '세 은퇴') && !/^지금 \d+세 · /.test(RNr.k)) issue('C', `되돌리기 뒤 머리글 ${RNr.k}`);   // 이미 은퇴한 나이면 '지금 N세'
    // 두 번째는 처음과 다른 값으로(같은 값이면 캐시 적중 + 미루어 둔 다시 그리기가 겹쳐 '손 떼면 계산'에 멈추는 문제가 있어 따로 점검: probe-slider)
    const sp3 = sp2 + 100000, rate3 = rate2 + 0.5;
    await setS('ra', ra2 ?? N0.ra); await setS('spend', sp3); await setS('rate', rate3); await waitCalc(); await wait(200);
    if (await p.evaluate(T => !document.querySelector(T + ' #calc').hidden, T)) issue('결과', '계획 조절: 계산 표시가 남음(손 떼면 계산)');
    const applyDis = await p.evaluate(T => document.querySelector(T + ' #apply2').disabled, T);
    if (applyDis) issue('결과', '이대로 바꾸기 버튼이 꺼져 있음'); else { await p.click(T + ' #apply2'); await wait(400); }
    const plan = await p.evaluate(() => RTX.load().plan); if (!plan || plan.spend !== sp3 || plan.rate !== rate3) issue('C', '적용한 계획이 저장되지 않음 ' + JSON.stringify(plan));
    // 12/1: 계획 조절 값이 처음 설정(확인 화면)에도 같이 보여야 해요
    const st2 = await p.evaluate(() => { const d = RTX.load(); return {ra: d.plan.ra ?? d.st.ra, spend: d.st.spend}; });
    if (st2.spend !== Math.round(sp3 / 1e4) || (sc.mode !== 'direct' && st2.ra !== (ra2 ?? N0.ra))) issue('C', '계획 조절 값이 확인 화면 설정에 반영 안 됨 ' + JSON.stringify(st2));
    await p.evaluate(T => { const c = document.querySelector(T + ' #closePlan'); if (document.querySelector(T + ' #plan.on')) c.click(); }, T); await wait(200);
    RN = await resNum();
    const N1 = await p.evaluate(async () => { const N = await rtxPlanNow(); return {last: N.r.lastAge, max: N.max, spend: N.p.spendMonthly, ra: N.p.retireAge}; }); R.N1 = N1;
    if (money(RN.max) !== Math.round(N1.max / 1e4) && N1.max < 4.99e7) issue('C', `적용 후 결과 '최대로 쓰면' ${RN.max} vs 다른 화면 계산(rtxPlanNow) ${Math.round(N1.max / 1e4)}만원`);
    if (!RN.big.includes(N1.last > 100 ? '100세 넘어서' : N1.last >= (N0.plan || 95) ? N1.last + '세' : (N1.last + 1) + '세')) issue('C', `적용 후 결과 큰 글 «${RN.big}» vs rtxPlanNow lastAge ${N1.last}`);
    // ── 계산 내역: 모든 시기 ──
    await p.click(T + ' #mTax'); for (let i = 0; i < 80; i++) { if (await p.$(T + ' #stg')) break; await wait(250); }
    if (!(await p.$(T + ' #stg'))) { issue('계산 내역', '탭이 안 나옴'); await scan('계산 내역'); }
    else { if ((await stack()) !== 2) issue('흐름', '계산 내역 stack ' + await stack());
      const tabs = await p.$$eval(T + ' #stg button', bs => bs.length);
      for (let i = 0; i < tabs; i++) { await p.click(`${T} #stg [data-i="${i}"]`); await wait(60); await scan('계산 내역 탭' + i);
        const L = await p.evaluate(T => { const v = document.querySelector(T + ' #v'); const hd = [...v.querySelectorAll('.ln.hd')].map(x => [x.querySelector('.nm').textContent, x.querySelector('b').textContent]); const tot = v.querySelector('.total b').textContent, need = v.querySelector('.total small').textContent, gap = v.querySelector('.ln.gap b'); return {hd, tot, need, gap: gap ? gap.textContent : null, tab: document.querySelectorAll(T + ' #stg button')[0] && document.querySelector(T + ' #stg [aria-selected="true"] b').textContent}; }, T);
        const get = n => { const x = L.hd.find(h => h[0].startsWith(n)); return x ? money(x[1]) : 0; };
        const inS = get('들어오는 돈'), tx = get('세금·건보료'), db = get('남은 빚 갚기'), ex = get('다시 투자'), nt = money(L.tot);
        const lhs = inS + tx + db + ex;   // tx·db·ex는 −로 읽힘
        if (Math.abs(lhs - nt) > 3 && !L.gap) issue('C', `계산 내역 ${L.tab}: 들어오는 돈 ${inS} − 세금 ${-tx} − 빚 ${-db} − 다시 투자 ${-ex} = ${lhs} ≠ 손에 남는 돈 ${nt} (만원)`);
        if (Math.abs(money(L.need.replace('생활비', '')) - N1.spend / 1e4) > 1) R.notes.push(`계산 내역 ${L.tab}: '생활비 ${L.need}' ≠ 계획 생활비 ${N1.spend / 1e4}만원${db ? ' (빚 갚기 포함)' : ''}`);
      }
      await shot('detail');
      await p.evaluate(T => { const d = document.querySelector(T + ' details'); if (d) d.open = true; }, T); await scan('계산 내역 가정');
      const fineAsm = await p.evaluate(T => document.querySelector(T + ' details summary small').textContent, T); if (/\d\.\d{4,}/.test(fineAsm)) issue('화면', `계산 내역 계산 가정 «${fineAsm}» 소수점 오차`);
    }
    await p.goBack(); await wait(300); if ((await stack()) !== 1) issue('흐름', '계산 내역에서 뒤로 → stack ' + await stack());
    // ── 계획 개선하기 ──
    const maxBefore = money((await resNum()).max);
    await p.click(T + ' #rImp');
    for (let i = 0; i < 240; i++) { if (await p.$(T + ' #iBody .card.top') || await p.evaluate(T => /계산하지 못했어요/.test(document.querySelector(T).innerText), T)) break; await wait(250); }
    if (!(await p.$(T + ' #iBody .card.top'))) { issue('개선', '60초 안에 안 나옴 또는 계산 실패'); await shot('improve-fail'); }
    else {
      await scan('계획 개선하기');
      const top = await p.evaluate(T => { const c = document.querySelector(T + ' .card.top'); return {big: c.querySelector('.big').textContent, rows: [...c.querySelectorAll('.ln2')].map(x => [x.querySelector('span').textContent, x.querySelector('b').textContent])}; }, T);
      R.improveTop = top;
      const allM = /변화 없음/.test(top.big) ? 0 : money(top.big);
      if (allM < 0) issue('C', '개선 효과(함께 하면)가 음수 ' + top.big);
      const dep = (top.rows.find(r => r[0].startsWith('자산 소진')) || [0, ''])[1];
      const expDep = N1.last >= N0.plan ? `${N0.plan}세 이후` : (N1.last + 1) + '세';
      if (!dep.startsWith(expDep)) issue('C', `개선하기 자산 소진 시점 «${dep}» vs 결과 lastAge ${N1.last}(+1)`);
      // 모든 줄 펼치기
      const ihs = await p.$$(T + ' .ih'); for (const h of ihs) { const ex = await h.getAttribute('aria-expanded'); if (ex !== 'true') await h.click(); }
      await wait(100); await scan('개선하기 펼침'); await shot('improve');
      const hidden = await p.evaluate(T => [...document.querySelectorAll(T + ' .id')].filter(x => x.hidden).length, T); if (hidden) issue('개선', `펼쳐지지 않은 줄 ${hidden}`);
      // 상세 보기 모두 열고 뒤로
      const mores = await p.$$eval(T + ' [data-more]', bs => bs.map(b => b.dataset.more));
      for (const m of mores) { await p.click(`${T} [data-more="${m}"]`); await wait(250); if ((await stack()) !== 3) issue('흐름', `상세 보기 ${m} stack ${await stack()}`); await scan('상세 ' + m);
        const ttl = await p.evaluate(T => document.querySelector(T + ' #mt').textContent, T); if (!ttl) issue('개선', '상세 제목 없음 ' + m); await p.goBack(); await wait(250); }
      if (mores.length) R.notes.push(`상세 보기 ${mores.length}개`);
      // 적용하기
      const ap = await p.$(T + ' #iApply');
      if (ap) { await ap.click(); await wait(900); if ((await stack()) !== 1) issue('흐름', '적용하기 뒤 결과로 안 돌아감 stack ' + await stack());
        await wait(300); await waitResult('적용 뒤'); await wait(500);
        for (let i = 0; i < 60 && /계산 중/.test((await resNum()).big); i++) await wait(250);
        const after = money((await resNum()).max);
        const NA = await p.evaluate(async () => { const N = await rtxPlanNow(); return {max: N.max, last: N.r.lastAge}; });
        R.apply = {before: maxBefore, allM, after, planNow: Math.round(NA.max / 1e4)};
        if (Math.abs(after - maxBefore - allM) > 1) issue('C', `개선 적용: 결과 '최대로 쓰면' ${maxBefore} → ${after}만원(+${after - maxBefore}) vs 개선 효과 +${allM}만원; 다른 화면(rtxPlanNow)은 ${Math.round(NA.max / 1e4)}만원`);
        // 빼기
        await p.click(T + ' #rImp'); for (let i = 0; i < 240; i++) { if (await p.$(T + ' #iBody .card.top')) break; await wait(250); }
        const un = await p.$(T + ' #iUndo'); if (!un) issue('개선', '적용 뒤 빼기 버튼 없음'); else { await un.click(); await wait(900); await waitResult('빼기 뒤'); if (await p.evaluate(() => !!RTX.load().opt)) issue('개선', '빼기 뒤 opt 남음'); }
      } else { R.notes.push('적용하기 버튼 없음(개선 방법 없음)'); await p.goBack(); await wait(300); }
    }
    if ((await stack()) !== 1) issue('흐름', '개선하기 뒤 stack ' + await stack());
    // ── 레포트 ──
    await waitResult('레포트 전'); const RN2 = await resNum(); const NR = await p.evaluate(async () => { const N = await rtxPlanNow(); return {max: N.max, last: N.r.lastAge, spend: N.p.spendMonthly, ra: Math.max(N.p.retireAge, N.p.baseYear - N.p.birthYear)}; });
    const rr = await p.$(T + ' #rRep'); if (!rr) issue('레포트', '레포트 버튼 없음'); else {
      await rr.click(); for (let i = 0; i < 120; i++) { if (await p.$(T + ' .rep') || await p.evaluate(T => /계산하지 못했어요/.test(document.querySelector(T).innerText), T)) break; await wait(250); }
      if (!(await p.$(T + ' .rep'))) { issue('레포트', '레포트가 안 그려짐: ' + (await p.evaluate(T => document.querySelector(T).innerText.slice(0, 80), T)).replace(/\n/g, ' ')); await shot('report-fail'); }
      else {
        for (let y = 0; y < 40; y++) { const done = await p.evaluate(({T, y}) => { const r = document.querySelector(T); r.scrollTo(0, y * 700); return r.scrollTop + r.clientHeight >= r.scrollHeight - 2; }, {T, y}); await wait(60); if (done) break; }
        await wait(300); await scan('레포트'); await shot('report-end');
        const lead = await p.evaluate(T => document.querySelector(T + ' .lead').textContent, T);
        const repMax = await p.evaluate(T => { const k = [...document.querySelectorAll(T + ' .kv.hl')].find(x => /최대로 쓰면/.test(x.textContent)); return k ? k.querySelector('b.num').textContent : ''; }, T);
        const expLead = NR.last > 100 ? '100세 넘어서까지' : NR.last >= (N0.plan || 95) ? NR.last + '세까지' : (NR.last + 1) + '세에 자산이 바닥나요';   // 1.0.58
        if (!(NR.last < NR.ra ? /자산이 모자라요/.test(lead) : lead.replace(/\s/g, '').includes(expLead.replace(/\s/g, '')))) issue('C', `레포트 리드 «${lead}» vs lastAge ${NR.last}`);   // 은퇴 첫해부터 모자라면 '자산이 모자라요'
        if (!lead.includes(NR.ra + '세에 은퇴') && !/^지금(부터)?/.test(lead)) issue('C', `레포트 리드 은퇴 나이 «${lead}» vs ${NR.ra}`);   // 이미 은퇴: '지금부터'
        if (!lead.includes((NR.spend / 1e4).toLocaleString('ko-KR') + '만원') && NR.spend < 1e8) issue('C', `레포트 리드 생활비 «${lead}» vs ${NR.spend / 1e4}만원(슬라이더 반영)`);
        const rm = money(repMax.replace('한 달', '')), resM = money(RN2.max);
        if (NR.max < 4.99e7 && rm !== resM) issue('C', `레포트 '최대로 쓰면' ${repMax} vs 결과 ${RN2.max}`);
        const tlLast = await p.evaluate(T => { const j = [...document.querySelectorAll(T + ' .tl .jump')].at(-1); return j ? j.innerText.replace(/\n/g, ' ') : ''; }, T);
        if (NR.last <= 100 && !/모자라|바닥/.test(tlLast) && !new RegExp(`^${NR.last + 1}세`).test(tlLast)) R.notes.push(`레포트 한눈에 마지막 줄 «${tlLast}» (lastAge ${NR.last})`);
        // 용어 풀이 모두
        const terms = await p.$$eval(T + ' .term', bs => bs.map(b => b.dataset.t)); const seen = new Set();
        for (let i = 0; i < terms.length; i++) { if (seen.has(terms[i])) continue; seen.add(terms[i]); await p.evaluate(({T, i}) => document.querySelectorAll(T + ' .term')[i].click(), {T, i}); await wait(80);
          const s = await p.evaluate(T => ({on: document.querySelector(T + ' #sheet').classList.contains('on'), t: document.querySelector(T + ' #shT').textContent, b: document.querySelector(T + ' #shP').textContent}), T);
          if (!s.on || !s.t || !s.b) issue('레포트', '용어 풀이 안 열림 ' + terms[i]); await p.evaluate(T => document.querySelector(T + ' #shX').click(), T); }
        R.notes.push('용어 ' + seen.size + '개');
        if (/\d\.\d{4,}%/.test(await p.evaluate(T => document.querySelector(T).innerText, T))) issue('화면', '레포트에 소수점 오차가 있는 % 표기: ' + (await p.evaluate(T => (document.querySelector(T).innerText.match(/[^\n]{0,20}\d\.\d{4,}%[^\n]{0,10}/) || [''])[0], T)));
        if (sc.dark) await shot('report-dark');
      }
      await p.goBack(); await wait(300);
    }
    // ── 수정으로 값 바꾸고 다시 계산 ──
    if (sc.editFromReview) {
      await p.click(T + ' #rSet'); await wait(300); if (!/이대로계산할까요/.test(await q())) issue('흐름', '설정 → 확인 화면 아님: ' + await q());
      await click('[data-go="spend"]'); await fill('spend', 420); const lab = await p.textContent(T + ' #next'); if (lab !== '확인') R.notes.push('수정 화면 버튼 글: ' + lab);
      await nx(); if (!/이대로계산할까요/.test(await q())) issue('흐름', '수정 뒤 확인 화면으로 안 돌아옴: ' + await q());
      await nx(); await wait(400); await waitResult('수정 뒤'); await wait(800);
      const k = (await resNum()).k; const sv = await p.evaluate(() => ({st: RTX.load().st.spend, plan: RTX.load().plan}));
      R.notes.push(`수정 뒤 머리글 «${k}», 저장 ${JSON.stringify(sv)}`);
      if (!k.includes('420만원')) issue('C', `확인 화면에서 생활비를 420만원으로 고쳤는데 결과 머리글은 «${k}» (계획 조절로 저장한 생활비 ${sv.plan && sv.plan.spend / 1e4}만원이 그대로 이김)`);
      if ((await stack()) !== 1) issue('흐름', '수정 뒤 stack ' + await stack());
    }
    // ── 뒤로 가기로 목표 탭까지 ──
    let n = await stack(); while (n > 0) { await p.goBack(); await wait(250); const m = await stack(); if (m !== n - 1) { issue('흐름', `뒤로 가기 ${n} → ${m}`); break; } n = m; }
    await wait(800);
    const goal = await p.evaluate(() => ({tab: S.tab, line: document.querySelector('#rtxLine') && document.querySelector('#rtxLine').textContent, max: document.querySelector('#rtxMax') && document.querySelector('#rtxMax').textContent}));
    for (let i = 0; i < 40 && goal.line && /계산 중/.test(goal.line); i++) { await wait(250); Object.assign(goal, await p.evaluate(() => ({line: document.querySelector('#rtxLine').textContent, max: document.querySelector('#rtxMax').textContent}))); }
    R.goal = goal;
    if (goal.tab !== 'analysis' || !goal.line) issue('흐름', '뒤로 가기 끝이 목표 탭 은퇴 카드가 아님 ' + JSON.stringify(goal));
    else { const NG = await p.evaluate(async () => { const N = await rtxPlanNow(); return {max: N.max, last: N.r.lastAge}; });
      if (money(goal.max.replace('최대로 쓰면 한 달', '')) !== Math.round(NG.max / 1e4) && NG.max < 4.99e7) issue('C', `목표 탭 카드 ${goal.max} vs ${Math.round(NG.max / 1e4)}만원`);
      // 결과 화면을 다시 열어 비교
      await p.click('#rtxGo'); await waitResult('다시 열기'); await wait(500); const RN3 = await resNum();
      if (money(RN3.max) !== money(goal.max.replace('최대로 쓰면 한 달', ''))) issue('C', `목표 탭 카드 ${goal.max} vs 결과 화면 ${RN3.max}`);
      if (sc.dark) await shot('result-dark');
      // 다 입력한 사람은 확인 화면부터
      await p.goBack(); await wait(400); await p.click('#rtxEdit'); await wait(300); if (!/이대로계산할까요/.test(await q())) issue('흐름', '처음 설정 다시 보기 → 확인 화면 아님: ' + await q());
      await p.click(T + ' #back'); await wait(300); if ((await stack()) !== 0) issue('흐름', '확인 화면 ‹ → 목표 탭으로 안 감 stack ' + await stack());
    }
    if (sc.dark) { await p.evaluate(() => rtxSetupOpen()); await wait(300); await shot('setup-dark');
      const c = await p.evaluate(() => { const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
        const bgOf = el => { while (el) { const b = getComputedStyle(el).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; el = el.parentElement; } return 'rgb(255,255,255)'; };
        return [...document.querySelectorAll('.rtx:not([hidden]) .q, .rtx:not([hidden]) .opt b, .rtx:not([hidden]) .sline span, .rtx:not([hidden]) .hint')].slice(0, 30).map(e => { const a = lum(getComputedStyle(e).color), b = lum(bgOf(e)); return [(Math.max(a, b) + .05) / (Math.min(a, b) + .05), e.className, getComputedStyle(e).color, bgOf(e)]; }).filter(x => x[0] < 3); });
      if (c.length) issue('화면', '다크 모드 대비 낮음 ' + JSON.stringify(c.slice(0, 3)));
      await p.goBack(); await wait(200); }
    // 저장 키
    R.ls = await p.evaluate(() => Object.keys(localStorage).filter(k => /retire/.test(k)));
  } catch (e) { if (e.message !== 'stop') issue('실행', e.message.split('\n')[0]); await shot('error'); }
  R.sec = Math.round((Date.now() - R.t0) / 1000); delete R.t0;
  await ctx.close();
  return R;
}

(async () => {
  const t0 = Date.now(); const b = await chromium.launch();
  const list = SC.filter(s => !ONLY || s.name.includes(ONLY)); const res = []; let i = 0;
  await Promise.all(Array.from({length: PAR}, async () => { while (i < list.length) { const s = list[i++]; const r = await run(b, s); res.push(r); console.error(`${r.name} ${r.sec}s 문제 ${r.issues.length}`); } }));
  await b.close();
  res.sort((a, c) => a.name.localeCompare(c.name));
  fs.writeFileSync(OUT + 'flow.json', JSON.stringify(res, null, 1));
  console.log(JSON.stringify({scenarios: res.length, sec: Math.round((Date.now() - t0) / 1000), withIssues: res.filter(r => r.issues.length).length, external: [...new Set(res.flatMap(r => r.net))]}, null, 1));
  for (const r of res) { console.log('\n## ' + r.name + ` (${r.sec}s)`); r.issues.forEach(x => console.log('  - ' + x)); r.notes.forEach(x => console.log('  · ' + x)); if (r.apply) console.log('  · apply ' + JSON.stringify(r.apply)); }
})();
