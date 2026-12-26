// 구글 시트 동기화(syncGoogle) · 새 양식 안내 · 설정 버튼 연결 · 공통 클릭 동작(data-act) (google-files.js 다음에 읽어요)
let gSyncing = false;
async function syncGoogle(interactive, show = false){
  if (typeof TOUR !== 'undefined' && TOUR.on) return;   // 12/15: 앱 둘러보기 동안은 불러오지 않아요(예시 화면을 덮지 않게)   // show: 시트를 새로 연결했을 때처럼 기다리는 화면을 띄워요
  if (gSyncing || !S.gfiles.length) return;
  gSyncing = true; $('#syncBtn').classList.add('spin');
  if (show) busy('시트를 불러오는 중이에요', S.gfiles.length > 1 ? `연결한 시트 ${S.gfiles.length}개를 받고 있어요` : '');
  try {
    let tok;
    try { tok = await gToken(interactive); } catch(e){ if (interactive) toast(uerr(e)); return; }
    if (!tok){ if (!S.model || gServer()) toast('새로고침 버튼을 눌러 구글 로그인을 이어가 주세요'); return; }   // 자동 동기화: 로그인 만료
    if (!S.guser) await gWhoAmI(tok);
    let res = await Promise.all(S.gfiles.map(f => gDownload(f, tok).then(m => ({f, m}), e => ({f, e}))));
    // 새 양식으로 옮긴 시트: 예전 파일 '설정'의 '새 양식 파일'을 보고 새 파일로 연결을 바꾼 뒤 다시 받아요 (한 번만)
    //  - 내 다른 기기가 옮긴 내 시트, 그리고 공유받은 시트(주인 앱이 옮기고 나에게 다시 공유해 둔 새 파일)
    //  - 공유받은 시트는 새 파일이 나에게 실제로 열리는지(휴지통 아님) 먼저 확인해요. 안 열리면 예전 파일을 읽기만 해요
    let mv = res.filter(r => r.m?.movedTo && r.m.movedTo !== r.f.id && !S.gfiles.some(g => g.id === r.m.movedTo));
    if (mv.length && !syncGoogle.moving){
      const ok = [];
      for (const r of mv){ if (!isJoinedFile(r.f.id)){ ok.push(r); continue; }
        try { const j = await (await gFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(r.m.movedTo) + '?fields=id,trashed', {cache: 'no-store'}, tok)).json(); if (j.id === r.m.movedTo && !j.trashed) ok.push(r); } catch(e){} }
      mv = ok;
    }
    if (mv.length && !syncGoogle.moving){
      for (const r of mv){ const old = r.f.id; r.f.id = r.m.movedTo; delete r.f.mod; delete r.f.ro; delete r.f.path; for (const o of S.queue) if (o.fileId === old) o.fileId = r.f.id;
        if (isJoinedFile(old)) Share.setJoined(Share.joinedIds().map(id => id === old ? r.f.id : id)); }
      gSave(); if (typeof saveQueue === 'function') saveQueue();
      syncGoogle.moving = true; gSyncing = false;
      try { return await syncGoogle(interactive, show); } finally { syncGoogle.moving = false; }
    }
    const old = S.isGoogle ? (S.yAll || {}) : {}, next = {}, dup = [], fail = [];
    // 개인 시트(personal.js): 해마다 하나, 표시를 붙여 공유 시트 데이터와 합쳐요. 못 받은 해는 이전 데이터의 개인 몫을 써요
    const pnext = {};
    // 12/3: 공유 중이 아니면 개인 시트는 연결하지 않아요 (같은 해에 시트 두 개가 붙지 않게)
    const pNew = res.filter(r => r.m?.personal && r.f.kind !== 'p' && !r.f.solo && !isJoinedFile(r.f.id) && !S.shareOn);
    const pBlock = pNew.filter(r => res.some(o => o !== r && o.m && !o.m.personal && o.m.year === r.m.year) || S.gfiles.some(g => g !== r.f && g.year === r.m.year));
    for (const r of pNew) if (!pBlock.includes(r)){ r.f.solo = true; gSave(); }   // 그해 다른 시트가 없으면 개인 시트를 보통 시트로 써요
    if (pBlock.length){ S.gfiles = S.gfiles.filter(f => !pBlock.some(r => r.f === f)); res = res.filter(r => !pBlock.includes(r)); gSave(); toast('개인 시트는 시트를 함께 쓸 때만 연결할 수 있어요'); }
    for (const r of res) if (r.m?.personal && r.f.kind !== 'p' && !r.f.solo && !isJoinedFile(r.f.id)){ r.f.kind = 'p'; gSave(); }   // 다른 기기에서 고른 개인 시트
    for (const r of res.filter(r => r.f.kind === 'p')){
      r.f.gone = !r.m && !!r.e?.gone;
      if (!r.m){ const y = r.f.year; if (y && old[y] && !pnext[y] && hasPersonal(old[y])) pnext[y] = partModel(old[y], true); continue; }
      if (pnext[r.m.year] && r.f.year !== r.m.year) continue;   // 같은 해 개인 시트가 이미 있으면 먼저 것만
      r.f.year = r.m.year; pnext[r.m.year] = markModel(r.m);
    }
    const pRes = res.filter(r => r.f.kind === 'p'); res = res.filter(r => r.f.kind !== 'p');
    for (const r of res) if (r.m && !r.m.__cached) r.m = pScrub(r.m);
    // 같은 연도 시트는 하나만: 먼저 연결한 시트를 남기고, 나중에 연결한 시트는 연결을 풀어요 (드라이브 파일은 그대로)
    const owner = {};
    for (const r of res) if (r.m && r.f.year === r.m.year && !(r.m.year in owner)) owner[r.m.year] = r.f;   // 이미 그 연도로 쓰던 시트 우선
    const swapped = [];
    for (const r of res){
      r.f.gone = !r.m && !!r.e?.gone;
      if (!r.m){ fail.push(r); continue; }
      const y = r.m.year;
      if (owner[y] && owner[y] !== r.f || next[y]){
        // 같은 연도 시트가 이미 있으면 바꿀지 물어봐요 (새로 연결한 시트만, 저장 못 한 기록이 있는 시트는 바꾸지 않아요)
        const old = owner[y], isNew = !r.f.year;
        if (isNew && old && !S.queue.some(o => o.fileId === old.id) && await ask(`${old.name} → ${r.f.name}`, {title: `${y}년 시트를 바꿀까요?`, ok: '바꾸기', cancel: '취소'})){
          dup.push(old); swapped.push(y); next[y] = r.m; r.f.year = y; owner[y] = r.f; continue; }
        dup.push(r.f); continue;
      }
      next[y] = r.m; r.f.year = y; owner[y] = r.f;
    }
    if (dup.length) S.gfiles = S.gfiles.filter(f => !dup.includes(f));
    for (const r of fail){ const y = r.f.year; if (y && old[y] && !next[y]) next[y] = hasPersonal(old[y]) ? partModel(old[y], false) : old[y]; }   // 실패한 연도는 이전 데이터 유지
    // 12/16: 휴지통에 있는 시트는 '불러오지 못했어요' 대신 한 번만 물어요 (google-files.js gTrashAsk)
    const trashF = fail.filter(r => r.e?.trashed && !gTrashQuiet(r)).map(r => r.f), failT = fail.filter(r => !r.e?.trashed);
    if (trashF.length) setTimeout(() => gTrashAsk(trashF), 600);
    for (const [y, P] of Object.entries(pnext)) next[y] = mergeModel(next[y], P);   // 공유 + 개인
    gSave(); renderG(); newerNotice();
    const dropped = typeof shareGone === 'function' ? shareGone(res) : [];   // 공유받은 시트를 주인이 끊었으면 알리고 목록에서 빼요
    for (const f of dropped) if (f.year && !S.gfiles.some(g => g.year === f.year)) delete next[f.year];
    if (dropped.length){ if (!res.some(r => r.m)) return; }
    else if (typeof shareWatch === 'function') shareWatch(tok);   // 내가 공유한 상대가 나갔는지 (뒤에서)
    if (typeof pShareVerify === 'function') setTimeout(() => pShareVerify(tok).catch(() => {}), 1500);   // 공유 중인지 확인 → 아니면 개인 시트 연결 풀기 (personal.js)
    if (!res.some(r => r.m)){   // 하나도 못 받았으면 기존 데이터·동기화 시각을 그대로 둬요
      if (fail.length && !failT.length) return;   // 휴지통 시트뿐이면 따로 물어봐요
      toast(fail.some(r => r.e.auth) ? '구글 로그인이 만료됐어요. 새로고침 버튼을 눌러 다시 로그인해 주세요' : '불러오기 실패: ' + uerr((failT[0] || fail[0]).e)); return; }
    for (const r of [...res, ...pRes]) if (r.m) delete r.m.__cached;
    // 새로고침은 늘 새로 받아서 __cached가 없어요 → 받은 내용이 지금과 같으면 '최신 데이터예요' (12/3 QA)
    const J = o => { try { return JSON.stringify(o); } catch(e){ return '?'; } };
    const same = !dup.length && Object.keys(next).length === Object.keys(old).length && Object.keys(next).every(y => J(next[y]) === J(old[y]));
    if (same){ S.meta.syncedAt = Date.now(); LS.set('meta', S.meta); updateStatus(); if ($('#svSync')) $('#svSync').textContent = fmtTime(S.meta.syncedAt); applyReps(); holdRefresh(!!interactive); if (interactive) toast('최신 데이터예요'); return; }   // 바뀐 게 없으면 화면은 그대로, '업데이트' 시각만 바꿔요
    finishOb(); setYears(next, {source: 'google'}, S.isGoogle); applyReps(); holdRefresh(true);   // 12/18 보유 종목 시세
    const kept = dup.filter(d => !swapped.includes(res.find(r => r.f === d)?.m?.year ?? d.year));
    if (swapped.length) toast(`${swapped.join(', ')}년 시트를 변경했어요`);
    else if (kept.length){ const d = kept[0], y = res.find(r => r.f === d).m.year;
      toast(`${y}년 시트는 이미 연결돼 있어서 '${d.name}'${dup.length > 1 ? ` 외 ${dup.length - 1}개` : ''}는 연결하지 않았어요`); }
    else if (failT.length) toast(`${failT.length}개 시트를 불러오지 못했어요: ${uerr(failT[0].e)}`);
    else if (interactive) toast('최신 데이터로 업데이트했어요');
  } finally { gSyncing = false; $('#syncBtn').classList.remove('spin'); if (show) busy(); if (typeof nextYearAuto === 'function') setTimeout(nextYearAuto, 1500); if (typeof sheetUpAuto === 'function') setTimeout(sheetUpAuto, 0); if (typeof sumFixAuto === 'function') setTimeout(sumFixAuto, 2500); if (typeof nyFillAuto === 'function') setTimeout(nyFillAuto, 4000); if (typeof metaLoad === 'function') setTimeout(metaLoad, 1200); }   // 숨긴 항목·홈 분류 표시 (뒤에서)   // 다음 연도 시트 준비 (뒤에서)
}
// 새 양식 시트를 처음 봤을 때 한 번 알려요 (시트마다 한 번)
const STORE_URL = () => window.Capacitor?.getPlatform?.() === 'android' ? 'https://play.google.com/store/apps/details?id=com.alllever.asset' : 'https://apps.apple.com/app/id6829369619';
async function newerNotice(){
  const seen = LS.get('newerSeen', []) || [], f = S.gfiles.find(g => g.newer && !seen.includes(g.id)); if (!f) return;
  LS.set('newerSeen', [...seen, f.id].slice(-50));
  if (!NATIVE) return toast('새 양식 시트라 앱을 업데이트해야 입력할 수 있어요');
  if (await ask('새 양식 시트라 앱을 업데이트해야 입력할 수 있어요', {ok: '업데이트', cancel: '닫기'})) openExternal(STORE_URL());
}
function syncNow(interactive){
  if (S.gfiles.length){ if (!interactive) return syncGoogle(false);   // 사용자가 직접 누른 새로고침: 수정 시각과 상관없이 새로 받아요
    syncGoogle.fresh = true; return Promise.resolve(syncGoogle(true)).finally(() => { syncGoogle.fresh = false; }); } if (interactive){ toast('설정에서 구글 시트를 연결하세요'); openSheet('google'); } }
$('#gPick').onclick = gPick; $('#gCreate').onclick = () => gCreate(); $('#gOut').onclick = gSignOut;

// 화면 안 버튼 동작 (CSP 때문에 onclick 속성 대신 위임)
document.addEventListener('click', e => { const t = e.target.closest('#view [data-tx]'); if (t) return editTx(t.dataset.tx, null, txAt(t)); });
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'pending') return openPending();
  if (a === 'openSheet') openSheet('google'); else if (a === 'loadDemo') loadDemo(); else if (a === 'obRestart') restartOb(); else if (a === 'sync') syncNow(true);
  else if (a === 'editBudget') editBudgetMonth(S.month.budget); else if (a === 'editAsset') editAssetMonth(S.month.asset); else if (a === 'prevAsset') loadPrevAsset(S.month.asset);
  else if (a === 'eb'){ const [m, k] = b.dataset.k.split('|').map(Number), L = S.years[S.year].budget[m], it = L[k];
    if (S.years[S.year].txMode) openItemTx(m, k); else editBudgetItem(m, it.kind, it.name, occ(L, it, bKey)); }
  else if (a === 'addTx') editTx(null); else if (a === 'reps') openReps(); else if (a === 'addRep') editRep(null, true); else if (a === 'cats') openCats(); else if (a === 'budEdit') openBudEdit(); else if (a === 'monthTx') openMonthTx(S.year, S.month.budget);
  else if (a === 'homeLedger' || a === 'homeBud' || a === 'homeAddTx'){ const P = homeLedgerPos(); if (!P) return; ledgerYear(P.y, P.m);   // 가계부만 그 해로 (자산 탭 연도는 그대로)
    if (a === 'homeAddTx') return editTx(null);
    if (a === 'homeLedger' && P.cur){ const n = new Date(); S.sel = {y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate()}; }   // 홈 '오늘 ›': 오늘 날짜를 골라 둔 달력으로
    S.bview = a === 'homeBud' ? 'bud' : 'cal'; LS.set('bview', S.bview); go('budget'); if (a === 'homeBud') openBudEdit(); }
  else if (a === 'homeGoal') go('analysis');
  else if (a === 'payChk') payCheckList();   // 12/26 결제 알림 '확인할 결제'
  else if (a === 'lookX'){ e.stopPropagation(); LS.set('lookHide', b.dataset.k); render(); }   // 12/15 지난달 돌아보기 닫기(그달만)
  else if (a === 'homeLook'){ const [y, m] = b.dataset.k.split('-').map(Number); if (!S.years?.[y]) return; ledgerYear(y, m); S.bview = 'rep'; LS.set('bview', 'rep'); go('budget'); }
  else if (a === 'nyJoin') nyJoin(b.dataset.id);
  else if (a === 'nyMake') nyMakeNow(+b.dataset.y);
  else if (a === 'homeAsset'){ const c = assetPoints().at(-1); if (c){ setYear(c.y); S.month.asset = c.m; } go('asset'); } else if (a === 'budAdd') openBudAdd(); else if (a === 'goBud'){ S.bview = 'bud'; LS.set('bview', 'bud'); render(); }
  else if (a === 'addB') addBudgetItem(S.month.budget, b.dataset.kind);
  else if (a === 'zeroItems'){ S.showZero = !S.showZero; render(); } });
