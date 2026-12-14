// 시작
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 시작 ───────── */
// 앱: 화면 저장 공간이 비어 있으면(iOS가 정리한 경우) 기기 파일에서 되살린 뒤 다시 불러요
nativeRestore().then(ok => { if (ok) location.reload(); else boot(); }, () => boot());
function boot(){
  applyTheme();
  ['token','authState','clientId','fileRef'].forEach(k => LS.del(k));   // 이전 로그인 방식 흔적 정리
  if (!S.yAll){ const m = LS.get('model', null); S.years = m ? {[m.year]: m} : {}; saveYears(); LS.del('model'); }
  scopeRefresh();   // 개인 시트 보기 (personal.js)
  if (S.ob.step !== 'done' && (S.gfiles.length || (S.model && !S.isDemo))) { S.ob.step = 'done'; saveOb(); }   // 기존 사용자
  // 12/14: 앱을 새로 열면 늘 오늘이 든 해·달로 시작해요(A안). 전에는 마지막에 본 연도(LS 'year')로 열어서, 2027년을 한 번 보면
  //   다음부터 2027년 '기록이 있는 마지막 달'(반복 거래가 미리 든 12월)로 열렸어요. 앱을 쓰는 동안 다른 해로 넘어가는 건 그대로
  setYear(defaultYear());
  render();
  nativeInit();   // 앱(아이폰·안드로이드)에서만: 잠금·알림
  if (S.isLocal) applyReps();
  if (typeof adWatch === 'function') adWatch();   // 12/8 광고 (앱에서만, js/ads.js)
  const gPending = gReturn();
  if (gPending === 'pick') gPick();
  else if (gPending && gPending.startsWith('joined:')){ const c = LS.get('pcode', ''); LS.del('pcode'); shareFinish(shareIds(gPending.slice(7)), c); }
  else if (gPending === 'join'){ const p = LS.get('pjoin', null); LS.del('pjoin'); if (p?.ids?.length){ Object.assign(jn, p); joinLayer(); sharePick(p.ids); } }
  else if (gPending && gPending.startsWith('create:')) gCreate(+gPending.slice(7));
  const stale = () => S.gfiles.length && Date.now() - (S.meta.syncedAt || 0) > 60 * 1000;
  if (!gPending && typeof upLaunchNeeded === 'function' && upLaunchNeeded()) upLaunch();   // 구버전 시트: 로딩창 안에서 저장·동기화·새 양식으로 옮기기 (sheetup.js)
  else {
  if (S.queue.length) flushQueue(false);   // 지난번에 못 쓴 입력부터 저장
  if (gPending === 'sync' && S.gfiles.length) syncGoogle(true, true);
  else if (!gPending && S.gfiles.length && (S.source !== 'file' && !S.isDemo || !S.model) && stale()) syncNow(false);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.isGoogle && stale()) syncNow(false);
    else if (document.visibilityState === 'visible' && S.isLocal) applyReps();   // 날짜가 바뀌었으면 반복 거래·자산 자동 입력
  });
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:')   // 앱은 파일이 기기 안에 있어서 필요 없어요
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  if (NATIVE) persistNow();   // 업데이트 후 처음: 지금 데이터를 기기 파일로도 옮겨 둬요
}
