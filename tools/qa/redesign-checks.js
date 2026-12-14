// 12/1 디자인 개편 점검: 항목 고르기 창 · 새 항목 팝업 · 분류 관리(이름 바꾸기·숨기기) · 반복 날짜 말일 · 예산 추가 고르기
//   · 자산 잔액 입력(0원일 때만 숨기기·다시 추가하면 되살리기) · 중분류 상세 · 매달 늘어난 순자산 · 숨김 표시 묶기/풀기(이상한 값 버리기)
//   · 목표 중간 목표 점 · 처음 화면으로 확인 창 · 공유 시트 고르기 ✓
// 실행: (서버) python3 -m http.server 8811 & → node tools/qa/redesign-checks.js
'use strict';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}); const p = await ctx.newPage();
  const errs = [], PR = [], OKS = [], P = m => PR.push(m), OK = m => OKS.push(m); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const D = Date; const fixed = new D(2026, 2, 25, 12).getTime(); globalThis.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixed])); } static now(){ return fixed; } }; });
  await p.goto('http://localhost:8811/index.html'); await p.waitForTimeout(600); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(async () => { await xlsxReady(); const md = parseWorkbook(await (await fetch('demo.xlsx')).arrayBuffer()); finishOb(); setYears({[md.year]: md}, {source: 'local'}); setYear(md.year); S.month.budget = 3; S.month.asset = 3; S.bview = 'cal'; go('budget'); });
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const clean = () => ev(() => { document.querySelectorAll('.dlg-bg,.psh-bg').forEach(e => e.remove()); if ($('#ed').classList.contains('on')) closeEd(); });

  // 1) 거래 추가: 항목 줄 → 고르기 창 → '+ 항목' → 새 항목(위치 변동비) → 고른 항목이 새 항목
  await ev(() => editTx(null)); await wait(400);
  await p.click('#txItemB'); await wait(300);
  const left = await ev(() => [...document.querySelectorAll('.psh .pk2-l [data-k]')].map(b => b.textContent));
  await p.click('.psh [data-add]'); await wait(250);
  await p.fill('#niName', '반려동물'); await ev(() => document.querySelector('.dlg-bg #niKind [data-v="변동비"]').click()); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(400);
  // 12/7: 새 항목을 추가하면 고르지 않고 고르기 창으로 돌아와요(새 항목이 목록에 표시) → 눌러서 고르면 창이 닫혀요
  const sel0 = await ev(() => ({open: !!document.querySelector('.psh-bg:not(.out)'), on: document.querySelector('.psh .pk2-l .on')?.textContent || '', label: document.querySelector('#txItemB .fv')?.textContent || '', inBud: (S.years[2026].budget[3] || []).some(i => i.kind === '변동비' && i.name === '반려동물')}));
  await ev(() => [...document.querySelectorAll('.psh .pk2-l [data-k]')].find(b => /반려동물/.test(b.textContent))?.click()); await wait(400);
  const sel = await ev(() => ({open: !!document.querySelector('.psh-bg:not(.out)'), label: document.querySelector('#txItemB .fv')?.textContent || ''}));
  if (!left.length || !sel0.open || !/반려동물/.test(sel0.on) || /반려동물/.test(sel0.label) || !sel0.inBud || sel.open || !/반려동물/.test(sel.label)) P('새 항목 ' + JSON.stringify({sel0, sel})); else OK(`고르기 창 '+ 항목' → 창으로 돌아와 새 항목이 목록에 표시(아직 안 고름) → 누르면 고르고 닫힘 (왼쪽 ${left.length}개)`);
  // 같은 이름은 막기
  await p.click('#txItemB'); await wait(300); await p.click('.psh [data-add]'); await wait(250); await p.fill('#niName', '반려동물'); await ev(() => document.querySelector('.dlg-bg #niKind [data-v="변동비"]').click()); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(300);
  const dup = await ev(() => ({open: !!document.querySelector('.dlg-bg:not(.out)'), toast: document.querySelector('.toast')?.textContent || ''}));
  if (!dup.open || !/이미 있어요/.test(dup.toast)) P('같은 이름 막기 ' + JSON.stringify(dup)); else OK('같은 이름 항목은 막음');
  await clean(); await wait(300);

  // 2) 세부분류 이름 바꾸기 → 지난 거래도 함께
  const sub0 = await ev(() => { const L = S.years[2026].tx; const t = Object.values(L).flat().find(t => !t.skip && t.name === '생활비' && t.sub); return t.sub; });
  const n0 = await ev(s => Object.values(S.years[2026].tx).flat().filter(t => !t.skip && t.name === '생활비' && t.sub === s).length, sub0);
  await ev(() => { catSel = {kind: '변동비', name: '생활비'}; openCats(); }); await wait(400);
  const j = await ev(s => [...document.querySelectorAll('.pk2-r [data-sj]')].findIndex(b => b.textContent.startsWith(s)), sub0);
  await ev(j => document.querySelectorAll('.pk2-r [data-sj]')[j].click(), j); await wait(300);
  const note = await ev(() => document.querySelector('.dlg-bg .pf-n')?.textContent || '');
  await p.fill('#sbName', sub0 + '2'); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(500);
  const n1 = await ev(s => ({old: Object.values(S.years[2026].tx).flat().filter(t => !t.skip && t.name === '생활비' && t.sub === s).length, nw: Object.values(S.years[2026].tx).flat().filter(t => !t.skip && t.name === '생활비' && t.sub === s + '2').length, subs: findBudget(S.years[2026], 3, '변동비', '생활비', 0).subs}), sub0);
  if (!note.includes(`${n0}건`) || n1.old !== 0 || n1.nw !== n0 || !n1.subs.includes(sub0 + '2')) P('세부분류 이름 바꾸기 ' + JSON.stringify({note, n0, n1})); else OK(`세부분류 이름 바꾸기: 지난 거래 ${n0}건도 함께, 팝업 안내 "${note}"`);
  await clean(); await wait(300);

  // 3) 항목 삭제 = 숨기기: 거래가 있는 항목 → 고르기·분류 관리에서 빠지고 거래는 그대로
  const before = await ev(() => Object.values(S.years[2026].tx).flat().filter(t => !t.skip && t.name === '의료비').length);
  await ev(() => { catSel = {kind: '변동비', name: '의료비'}; openCats(); }); await wait(400);
  await p.click('#ciDel'); await wait(300);
  const dmsg = await ev(() => document.querySelector('.dlg-bg .dlg-m')?.textContent || '');
  await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(500);
  const hid = await ev(() => ({hid: isHidB(2026, '변동비', '의료비'), pick: itemsFor(2026, 3, 0).some(i => i.name === '의료비'), cat: [...document.querySelectorAll('#ed [data-ci]')].some(b => /의료비/.test(b.textContent)), tx: Object.values(S.years[2026].tx).flat().filter(t => !t.skip && t.name === '의료비').length}));
  if (before && (!hid.hid || hid.pick || hid.cat || hid.tx !== before || !dmsg.includes(`${before}건`))) P('항목 숨기기 ' + JSON.stringify({before, dmsg, hid})); else OK(`항목 삭제 → 목록에서만 숨김 (거래 ${hid.tx}건 그대로, 안내 "${dmsg}")`);
  // 같은 이름으로 다시 추가하면 되살아남
  await p.click('#ciAdd'); await wait(250); await p.fill('#niName', '의료비'); await ev(() => document.querySelector('.dlg-bg #niKind [data-v="변동비"]').click()); await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(400);
  const back = await ev(() => ({hid: isHidB(2026, '변동비', '의료비'), pick: itemsFor(2026, 3, 0).some(i => i.name === '의료비')}));
  if (back.hid || !back.pick) P('다시 추가 ' + JSON.stringify(back)); else OK('지운 항목을 같은 이름으로 다시 추가하면 되살아남');
  await clean(); await wait(300);

  // 4) 반복 날짜: 말일 = 31로 저장, 그 달 마지막 날에 들어가요
  await ev(() => editRep(null, true)); await wait(400);
  await p.fill('#rpAmt', '9900'); await p.click('#rpDayB'); await wait(250);
  const days = await ev(() => [...document.querySelectorAll('.psh .dgrid [data-d]')].map(b => b.textContent));
  await ev(() => document.querySelector('.psh .dgrid .last').click()); await wait(250);
  const dl = await ev(() => document.querySelector('#rpDayB .fv').textContent);
  await p.fill('#rpMemo', '말일점검'); await ev(() => document.querySelector('#edSave').click()); await wait(600);
  const rp = await ev(() => { const r = (S.years[2026].reps[4] || []).find(r => r.memo === '말일점검'); const t = (S.years[2026].tx[4] || []).find(t => t.memo === '말일점검'); return {day: r?.day, txd: t?.d}; });
  if (days.length !== 29 || days.includes('29') || dl !== '매달 말일' || rp.day !== 31 || rp.txd !== 30) P('반복 말일 ' + JSON.stringify({n: days.length, dl, rp})); else OK('반복 날짜 1~28일 + 말일 (4월 말일 → 30일에 들어감)');
  await clean(); await wait(300);

  // 5) 예산 추가: 항목 고르기(고정비·변동비) → 참고 줄 → 추가
  await ev(() => { S.bview = 'bud'; render(); }); await wait(300);
  await ev(() => openBudAdd()); await wait(700);
  const bp = await ev(() => ({left: [...document.querySelectorAll('.psh .pk2-l [data-k]')].map(b => b.dataset.k), add: !!document.querySelector('.psh .pk2-r [data-add]')}));
  const pickName = await ev(() => { const b = document.querySelector('.psh .pk2-r [data-n]'); if (!b) return null; b.click(); return b.dataset.n; }); await wait(400);
  const ref = await ev(() => [...document.querySelectorAll('#ed .fgrp')].map(e => e.textContent).join('|'));
  if (pickName){ await p.fill('#baAmt', '77000'); await ev(() => document.querySelector('#edSave').click()); await wait(400); }
  const bud = pickName ? await ev(n => (S.years[2026].budget[3] || []).find(i => i.name === n)?.bud, pickName) : null;
  if (bp.left.join() !== '고정비,변동비' || !bp.add || !pickName || bud !== 77000 || !ref.includes('쓴 돈')) P('예산 추가 ' + JSON.stringify({bp, pickName, bud, ref})); else OK(`예산 추가: 고르기(고정비·변동비 + '+ 항목') → ${pickName} 77,000원, 참고 줄 "${ref}"`);
  await clean(); await wait(300);

  // 6) 자산: 잔액이 있으면 숨기지 않음, 0원이면 숨김, 다시 추가하면 되살아남
  await ev(() => editAssetMonth(3, '유동자산')); await wait(400);
  await ev(() => [...document.querySelectorAll('.fr[data-k] .an')].find(b => /포인트/.test(b.textContent)).click()); await wait(300);
  await ev(() => document.querySelector('.dlg-bg .pf-x').click()); await wait(300);
  const t1 = await ev(() => ({toast: document.querySelector('.toast')?.textContent || '', hid: isHidA(2026, S.years[2026].assets.find(a => a.small === '포인트'))}));
  if (!/0원으로 바꾼 뒤/.test(t1.toast) || t1.hid) P('잔액 있는 항목 숨기기 ' + JSON.stringify(t1)); else OK('잔액이 있으면 "잔액을 0원으로 바꾼 뒤 삭제해 주세요."');
  await clean(); await wait(200);
  await ev(() => { const a = S.years[2026].assets.find(a => a.small === '포인트'); commit([{t: 'a', y: 2026, m: 3, big: a.big, mid: a.mid, small: a.small, idx: 0, v: 0, o: a.v[2]}]); editAssetMonth(3, '유동자산'); }); await wait(400);
  await ev(() => [...document.querySelectorAll('.fr[data-k] .an')].find(b => /포인트/.test(b.textContent)).click()); await wait(300);
  await ev(() => document.querySelector('.dlg-bg .pf-x').click()); await wait(300);
  await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(500);
  const t2 = await ev(() => ({hid: isHidA(2026, S.years[2026].assets.find(a => a.small === '포인트')), row: [...document.querySelectorAll('.fr[data-k] .an')].some(b => /포인트/.test(b.textContent)), feb: S.years[2026].assets.find(a => a.small === '포인트').v[1]}));
  if (!t2.hid || t2.row || t2.feb == null) P('0원 항목 숨기기 ' + JSON.stringify(t2)); else OK('0원 항목은 숨김 (지난달 잔액은 그대로)');
  const fill = await ev(() => { S.month.asset = 4; loadPrevAsset(4); const st = editAssetMonth.state; return [...st.val.keys()].map(a => a.small); });
  if (fill.includes('포인트')) P('전월 불러오기가 숨긴 항목을 채움'); else OK('전월 불러오기는 숨긴 항목을 건너뜀');
  await clean(); await ev(() => { editAssetMonth.state = null; editAssetMonth(3, '유동자산'); }); await wait(300);
  await ev(() => document.querySelector('#ed .fadd[data-mid="저축"]').click()); await wait(250); await p.fill('#niName', '포인트');   /* 12/14: 중분류 아래 '+ 저축 항목 추가' */ await ev(() => document.querySelector('.dlg-bg .dlg-o').click()); await wait(400);
  const t3 = await ev(() => ({hid: isHidA(2026, S.years[2026].assets.find(a => a.small === '포인트')), n: S.years[2026].assets.filter(a => a.small === '포인트').length}));
  if (t3.hid || t3.n !== 1) P('자산 되살리기 ' + JSON.stringify(t3)); else OK('숨긴 자산 항목을 같은 이름으로 추가하면 되살아남 (줄이 늘지 않음)');
  await clean(); await wait(200);

  // 7) 자산 첫 화면: 매달 늘어난 순자산, 항목별 추이 없음, 중분류 → 상세
  await ev(() => { S.month.asset = 3; go('asset'); }); await wait(600);
  const av = await ev(() => ({grow: !!Chart.getChart('cGrow'), pick: !!document.querySelector('#pick'), mids: document.querySelectorAll('.amid[data-mid]').length}));
  await ev(() => document.querySelector('.amid[data-mid="투자"]').click()); await wait(400);
  const md = await ev(() => ({t: $('#edTitle').textContent, svg: document.querySelectorAll('#ed svg.svgc').length, rows: document.querySelectorAll('#ed .arow2').length}));
  if (!av.grow || av.pick || !av.mids || md.t !== '투자' || md.svg < 2 || md.rows !== 2) P('자산 화면 ' + JSON.stringify({av, md})); else OK(`자산: 매달 늘어난 순자산 그래프 · 중분류 ${av.mids}줄 → 상세(그래프 ${md.svg}개, 항목 ${md.rows}개)`);
  await clean(); await wait(200);

  // 8) 숨김 표시 묶기·풀기: 길이 제한·이상한 값 버리기
  const mp = await ev(() => { const M = {hb: Array.from({length: 40}, (_, i) => mHash('b|' + i)), ha: [mHash('a|x')], mh: {[mhKey('유동자산', '투자')]: 'invest'}}; const pk = metaPack(M);
    const lens = Object.values(pk).filter(Boolean).map(v => v.length), back = metaUnpack(pk);
    const bad = metaUnpack({hb0: '<img src=x>,abcdef,ABCDEF,zzzzzzzz', hb1: 'abcdef,' + 'z'.repeat(200), mh0: 'abcdef:q,abcdeg:i', ha0: 12});
    return {max: Math.max(...lens), same: back.hb.length === 40 && back.ha.length === 1 && back.mh[mhKey('유동자산', '투자')] === 'invest', bad}; });
  if (mp.max > 124 || !mp.same || mp.bad.hb.join() !== 'abcdef' || Object.keys(mp.bad.mh).join() !== 'abcdeg' || mp.bad.ha.length) P('숨김 표시 ' + JSON.stringify(mp)); else OK(`숨김 표시: 칸마다 ${mp.max}바이트 이하, 모양이 틀린 값은 버림`);

  // 9) 다음 연도로 이어받을 때 숨긴 항목은 빼요
  const ny = await ev(() => { const Y0 = S.years[2026]; S.years[2027] = JSON.parse(JSON.stringify(Y0)); hideB(2026, '변동비', '기타'); const ops = nyCarry(2027); delete S.years[2027]; hideB(2026, '변동비', '기타', false);
    return ops.filter(o => o.name === '기타' && o.kind === '변동비').map(o => o.t); });
  if (!ny.includes('delB')) P('다음 연도 이어받기에 숨긴 항목 ' + JSON.stringify(ny)); else OK('다음 연도 시트에는 숨긴 항목을 넘기지 않음');

  // 10) 목표: 중간 목표가 경로 카드 안 + 그래프 점
  await ev(() => { S.gview = 'goal'; go('analysis'); }); await wait(700);
  const g = await ev(() => { const c = Chart.getChart('cPath'); const ds = c?.data.datasets.find(d => d.label === '중간 목표'); return {inCard: !!document.querySelector('.msin .ms'), pts: ds ? ds.data.filter(v => v != null).length : -1}; });
  if (!g.inCard || g.pts < 1) P('중간 목표 ' + JSON.stringify(g)); else OK(`목표: 중간 목표가 경로 카드 안, 그래프 점 ${g.pts}개`);

  // 11) 처음 화면으로: 한 문장 + 백업 버튼, 취소하면 그대로
  await ev(() => { go('settings'); sPage('main'); }); await wait(300);
  await p.click('#btnRestart'); await wait(300);
  const rs = await ev(() => ({t: document.querySelector('.dlg-bg .dlg-t')?.textContent, m: document.querySelector('.dlg-bg .pf-n')?.textContent, bk: !!document.querySelector('.dlg-bg #rsBk'), ok: document.querySelector('.dlg-bg .dlg-o')?.textContent}));
  await ev(() => document.querySelector('.dlg-bg .dlg-c').click()); await wait(300);
  const still = await ev(() => yearsList().length);
  if (!rs.bk || (rs.m || '').split('.').filter(s => s.trim()).length !== 1 || !still) P('처음 화면으로 ' + JSON.stringify({rs, still})); else OK(`처음 화면으로: "${rs.m}" + 백업 버튼, 취소하면 그대로`);

  console.log('── 확인됨 ──\n' + OKS.map(x => ' ✓ ' + x).join('\n') + '\n── 문제 ──\n' + (PR.length ? PR.map(x => ' ✗ ' + x).join('\n') : ' 없음') + '\n── 오류 ──\n' + (errs.join('\n') || ' 없음'));
  await b.close(); process.exit(PR.length || errs.length ? 1 : 0);
})();
