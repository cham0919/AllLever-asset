/* ───────── 시트 양식 올리기: 양식 1 → 2 (1.0.63~) ─────────
   - 양식 2 = 양식 1 + '설정'의 '양식 버전' 2 + '자산관리' 아래 '투자 원금' 표(위 표의 같은 줄을 수식으로 따라가요).
   - 동기화가 끝난 뒤 뒤에서, 내가 만든·고른(공유받지 않은) 수정 가능한 양식 1 시트를 새 파일로 옮겨요.
       1) 예전 파일을 그대로 복사(드라이브 복사: 거래·잔액·서식·수식 그대로)
       2) 복사본에 '양식 버전'과 '투자 원금' 표를 넣고, 앱 표시(숨긴 항목·홈 분류)를 옮겨요
       3) 복사본을 다시 받아 읽고, 예전 데이터와 하나하나 같은지 확인해요. 다르면 복사본을 휴지통으로 보내고 예전 파일을 계속 써요
       4) 연결을 새 파일로 바꾸고, 예전 파일은 이름 끝에 '(이전 양식)'을 붙이고 '설정'에 '양식 버전' 2와 '새 양식 파일'(새 파일 id)을 적어요
          → 예전 앱(1.0.61~)은 새 양식으로 보고 읽기만 하며 업데이트를 안내하고, 다른 기기의 새 앱은 새 파일로 연결을 바꿔요(syncGoogle)
   - 내가 다른 사람과 공유한 시트(12/1 개인 시트 1단계): 새 파일도 같은 사람에게 같은 권한으로 다시 공유해요(알림 메일 없이).
     공유받은 사람의 앱은 예전 파일의 '새 양식 파일'을 보고 새 파일로 연결을 바꿔요(syncGoogle). 링크 공개·도메인 공유가 있으면 옮기지 않아요.
   - 공유받은 시트, 보기 전용 시트는 이 앱이 옮기지 않아요(주인 앱이 옮겨요 · 원금 입력 자리에 이전 양식 안내).
   - 옮기는 동안 그 파일의 저장(flushQueue)은 잠시 미뤄요(upLock). 실패하면 6시간 뒤 다시 해요. */
// 실패하면 이번에 앱을 쓰는 동안은 다시 하지 않고, 다음에 앱을 열 때 바로 다시 해요 (12/2 · 예전에는 6시간 기다렸어요)
const upTried = new Set();
let upBusy = false;
const upLock = new Set();
const upEnc = id => encodeURIComponent(id);
function upDrive(path, opt, tok){ return drive(path, opt, tok); }   // 드라이브 API (점검에서 바꿔 끼워요)
const upTargets = () => S.gfiles.filter(f => f.year && (f.mime || MIME_SHEET) === MIME_SHEET && !f.gone && !f.newer && !f.ro && !isJoinedFile(f.id) && f.kind !== 'p'
  && S.years?.[f.year] && (S.years[f.year].fmt || 1) < 2 && !S.years[f.year].movedTo);
// '설정'에서 '기준 연도' 줄의 C열부터 vals를 적을 빈칸을 찾아요(없으면 1~10행 중 C열부터 빈 줄)
function upFreeCells(St, vals){
  const col = i => String.fromCharCode(67 + i), empty = r => vals.every((_, i) => str((St[r] || [])[2 + i]) === '');
  const yr = (St || []).findIndex(r => str((r || [])[0]).replace(/\s/g, '') === '기준연도');
  const cand = [yr, ...Array.from({length: 10}, (_, i) => i)].filter(r => r >= 0);
  const r = cand.find(empty); if (r == null) return null;
  return {range: `'설정'!C${r + 1}:${col(vals.length - 1)}${r + 1}`, values: [vals]};
}
// 예전 데이터(M)와 복사본(N)이 같은지: 자산 이름·잔액, 달마다 가계부 항목·예산·세부분류, 거래, 반복 거래
function upSame(M, N){
  const J = x => JSON.stringify(x);
  const as = Y => (Y.assets || []).map(a => [a.big, a.mid, a.small, a.v]);
  if (J(as(M)) !== J(as(N))) return false;
  for (let m = 1; m <= 12; m++){
    const bs = Y => (Y.budget?.[m] || []).map(i => [i.kind, i.name, i.amt, i.bud ?? null, (i.subs || []).join(',')]);
    const ts = Y => (Y.tx?.[m] || []).map(t => [t.id, t.d, t.kind, t.name, t.sub || '', t.amt, t.skip ? 1 : 0]).sort((a, z) => String(a[0]).localeCompare(String(z[0])));
    const rs = Y => (Y.reps?.[m] || []).map(r => [r.d, r.kind, r.name, r.amt]);
    if (J(bs(M)) !== J(bs(N)) || J(ts(M)) !== J(ts(N)) || J(rs(M)) !== J(rs(N))) return false;
  }
  return true;
}
async function sheetUp(f, tok, step = () => {}){
  // 옮기는 동안 앱에서 고친 값이 비교에 섞이지 않게, 시작할 때의 데이터를 따로 떠 둬요 (12/2 · 예전에는 그때마다 옮기기가 실패했어요)
  const M = JSON.parse(JSON.stringify(S.years[f.year]));
  // 공유: 사람(user)에게 준 권한만 새 파일에 그대로 다시 줘요. 링크 공개·도메인·그룹 공유는 옮기지 않아요(범위를 넓히지 않게)
  const pj = await (await upDrive(`${upEnc(f.id)}/permissions?fields=permissions(type,role,emailAddress)`, {cache: 'no-store'}, tok)).json();
  const others = (pj.permissions || []).filter(p => p.role !== 'owner');
  if (others.some(p => p.type !== 'user' || !p.emailAddress || !['writer', 'reader', 'commenter'].includes(p.role))) return null;
  const meta = await (await upDrive(`${upEnc(f.id)}?fields=name,parents,appProperties,modifiedTime`, {cache: 'no-store'}, tok)).json();
  const name = String(meta.name || f.name || `가계부_${f.year}`).slice(0, 180);
  upLock.add(f.id);
  let nf = null, switched = false;
  try {
    step(1);
    // 1) 복사
    nf = await (await upDrive(`${upEnc(f.id)}/copy?fields=id,name,mimeType`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name, ...(Array.isArray(meta.parents) ? {parents: meta.parents} : {})})}, tok)).json();
    if (!nf?.id || !FILE_ID_RE.test(nf.id)) throw new Error('시트를 복사하지 못했어요');
    upLock.add(nf.id);
    LS.set('upJob', {y: f.year, old: f.id, nf: nf.id, name, phase: 'copy'});   // 앱이 꺼지면 다음에 열 때 정리해요(upRecover)
    // 2) 양식 버전 · 투자 원금 표
    const [St, A] = await readRanges(nf.id, [`'설정'!A1:H10`, `'자산관리'!A1:O600`], tok);
    const ver = upFreeCells(St, ['양식 버전', SHEET_FMT]); if (!ver) throw new Error("'설정' 시트에 양식 버전을 적을 칸이 없어요");
    const L = locateAsset(A); if (!L || !L.ins) throw new Error("'자산관리' 시트에서 '대분류' 머리글을 찾지 못했어요");
    if (locatePrin(A)) throw new Error('이미 원금 표가 있어요');
    const PT = A.length + 2, months = Array.from({length: 12}, (_, i) => `${i + 1}월`);
    const rows = [['투자 원금', '', '', '증권사 앱의 매입금액(원금)을 매월 말 적어요. 빈 달은 지난달 원금을 써요.'], ['대분류', '중분류', '소분류', ...months],
      ...L.rows.map(r => prinRefs(r.row)), ['▲ 원금 표 끝 (앱이 관리해요)']];
    await writeCells(nf.id, [ver, {range: `'자산관리'!A${PT}:O${PT + rows.length - 1}`, values: rows.map(r => [...r, ...Array(15 - r.length).fill('')])}], tok, 'USER_ENTERED');
    // 3) 앱 표시(숨긴 항목·홈 분류)
    // 공유한 시트면 이름표(n.)·연결 표시(j.)·다음 해 초대(x.)도 옮겨요. 일회용 초대 코드(i.)는 예전 파일에만 두어요(그 링크로 들어오면 예전 파일 → 새 파일로 따라와요)
    const keep = others.length ? /^((hb|ha|mh)\d|[nj]\.[A-Za-z0-9]{6}|x\.[A-Za-z0-9]{6}|nx\.\d{4})$/ : /^(hb|ha|mh)\d$/;
    const props = Object.fromEntries(Object.entries(meta.appProperties || {}).filter(([k, v]) => keep.test(k) && typeof v === 'string' && v.length <= 124));
    if (Object.keys(props).length) await setProps([{id: nf.id}], props, tok);
    step(2);
    // 4) 확인: 원금 표가 위 표 줄마다 있는지, 다시 받아 읽은 데이터가 예전과 같은지
    const [A2] = await readRanges(nf.id, [`'자산관리'!A1:O600`], tok), P2 = locatePrin(A2), L2 = locateAsset(A2);
    if (!P2 || !L2 || P2.rows.length !== L2.rows.length || P2.rows.some((p, i) => p.big !== L2.rows[i].big || p.mid !== L2.rows[i].mid || p.small !== L2.rows[i].small))
      throw new Error('원금 표가 위 표와 맞지 않아요');
    const N = await gDownload({id: nf.id, mime: MIME_SHEET, name}, tok);
    if ((N.fmt || 1) !== SHEET_FMT || N.year !== f.year || !upSame(M, N)) throw new Error('옮긴 시트의 데이터가 예전 시트와 달라요');
    step(3);
    // 4-2) 같은 사람에게 같은 권한으로 다시 공유 (하나라도 실패하면 옮기지 않아요)
    for (const p of others){
      const q = new URLSearchParams({sendNotificationEmail: 'false', fields: 'id'});
      await upDrive(`${upEnc(nf.id)}/permissions?` + q, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'user', role: p.role, emailAddress: p.emailAddress})}, tok);
    }
    // 4-3) 복사한 뒤 예전 파일이 바뀌었으면(다른 기기·공유한 사람·시트에서 직접 고침) 그 내용이 새 파일에 없어요 → 옮기지 않고 다음에 다시 (12/2)
    const now = await (await upDrive(`${upEnc(f.id)}?fields=modifiedTime`, {cache: 'no-store'}, tok)).json();
    if ((now.modifiedTime || null) !== (meta.modifiedTime || null)) throw new Error('옮기는 동안 예전 시트가 바뀌었어요. 다음에 다시 옮겨요');
    // 5) 연결 바꾸기 (저장 대기 중인 입력도 새 파일로)
    const old = {id: f.id, name};
    f.id = nf.id; f.name = nf.name || name; delete f.mod; delete f.path; gSave(); switched = true;
    LS.set('upJob', {y: f.year, old: old.id, nf: nf.id, name, phase: 'switched'});
    for (const o of S.queue) if (o.fileId === old.id) o.fileId = nf.id;
    if (typeof saveQueue === 'function') saveQueue();
    // 6) 예전 파일: 예전 앱은 읽기만, 다른 기기의 새 앱은 새 파일로 (실패해도 새 파일은 그대로 써요)
    if (await upMarkOld(old.id, nf.id, name, f.year, tok)) LS.set('upJob', null);
    return {y: f.year, name: f.name, old: `${name} (이전 양식)`};
  } catch(e){
    if (nf?.id && !switched) try { await upDrive(upEnc(nf.id), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({trashed: true})}, tok); LS.set('upJob', null); } catch(_){}
    throw e;
  } finally { upLock.delete(f.id); if (nf?.id) upLock.delete(nf.id); }
}
// 예전 파일 표시: '설정'에 양식 버전 2·새 양식 파일, 이름 끝 '(이전 양식)', 작년 시트의 '다음 해 시트' 표시도 새 파일로. 다 됐으면 true
async function upMarkOld(oldId, nfId, name, year, tok){
  try {
    const [St0] = await readRanges(oldId, [`'설정'!A1:H10`], tok);
    const done = (St0 || []).some(r => (r || []).some((c, i) => str(c) === '새 양식 파일' && str((r || [])[i + 1]) === nfId));
    if (!done){ const mark = upFreeCells(St0, ['양식 버전', SHEET_FMT, '새 양식 파일', nfId]); if (mark) await writeCells(oldId, [mark], tok); }
    await upDrive(upEnc(oldId), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: `${name} (이전 양식)`.slice(0, 200)})}, tok);
    const prev = S.gfiles.find(g => g.year === year - 1 && !isJoinedFile(g.id));   // 작년 시트의 '다음 해 시트' 표시도 새 파일로
    if (prev && typeof nyProps === 'function'){ const pp = await nyProps(prev.id, tok); if (pp?.appProperties?.['nx.' + year] === oldId) await setProps([prev], {['nx.' + year]: nfId}, tok); }
    return true;
  } catch(e){ console.warn('sheet up mark', e?.message); return false; }
}
// 옮기다 앱이 꺼졌으면(12/2): 연결을 바꾸기 전이면 남은 복사본을 휴지통으로, 바꾼 뒤면 예전 파일 표시를 마저 해요
async function upRecover(tok){
  const j = LS.get('upJob', null); if (!j || !FILE_ID_RE.test(j.old || '') || !FILE_ID_RE.test(j.nf || '')) { if (j) LS.set('upJob', null); return; }
  try {
    const linked = S.gfiles.some(g => g.id === j.nf);
    if (j.phase === 'copy' && !linked){
      await upDrive(upEnc(j.nf), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({trashed: true})}, tok);
      LS.set('upJob', null);
    } else if (await upMarkOld(j.old, j.nf, String(j.name || '').slice(0, 180) || `가계부_${j.y}`, j.y, tok)) LS.set('upJob', null);
  } catch(e){ if (e?.status === 404) LS.set('upJob', null); console.warn('sheet up recover', e?.message); }
}
// 로딩창(12/2): 앱을 열자마자 띄워요. 최신 내용 받기 → 복사 → 확인 → 연결, '앱을 끄지 마세요'
const UP_STEPS = ['최신 내용을 받는 중', '시트를 복사하는 중', '옮긴 내용을 확인하는 중', '새 시트로 연결하는 중'];
function upBusyShow(n){
  busy('시트를 새 양식으로 바꾸는 중이에요', `${UP_STEPS[n - 1]} (${n}/${UP_STEPS.length})`);
  const box = $('#busy .box'); if (!box) return;
  let bar = box.querySelector('.up-bar');
  if (!bar){ box.insertAdjacentHTML('beforeend', `<div class="up-bar" aria-hidden="true">${'<i></i>'.repeat(UP_STEPS.length)}</div><div class="up-warn">끝날 때까지 앱을 끄지 마세요</div>`); bar = box.querySelector('.up-bar'); }
  bar.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < n));
}
function upBusyHide(){ if (!$('#busy .up-bar')) return; $('#busy .up-bar').remove(); $('#busy .up-warn')?.remove(); busy(); }   // 다른 로딩창은 건드리지 않아요
// 앱을 열 때: 옮길 구버전 시트(기기에 받아 둔 데이터 기준)가 있으면 로딩창을 먼저 띄우고, 그 안에서 저장 대기 → 동기화 → 옮기기 (main.js)
const upLaunchNeeded = () => S.meta.source === 'google' && navigator.onLine && (typeof gReady !== 'function' || gReady()) && upTargets().some(f => !upTried.has(f.id));
let upLaunching = false;
async function upLaunch(){
  upLaunching = true; upBusyShow(1);
  try {
    if (S.queue.length) await flushQueue(false);
    await syncGoogle(false);
  } catch(e){ console.warn('sheet up launch', e?.message); }
  finally { upLaunching = false; }
  try { await sheetUpAuto(true); } finally { upBusyHide(); }
}
// 동기화 뒤에도 불러요(새로 연결한 시트 등). 로그인 창은 띄우지 않아요. launch: 앱을 열 때 로딩창 안에서
async function sheetUpAuto(launch = false){
  if (upBusy || upLaunching || S.meta.source !== 'google' || !navigator.onLine || (typeof gReady === 'function' && !gReady())) return;
  const todo = upTargets().filter(f => !upTried.has(f.id));
  if (!todo.length){   // 옮길 시트가 없어도, 지난번에 옮기다 꺼진 일이 있으면 정리만 해요
    if (LS.get('upJob', null)){ upBusy = true; try { const tok = await gToken(false); if (tok) await upRecover(tok); } catch(e){} finally { upBusy = false; } }
    return;
  }
  upBusy = true; const done = []; let failed = 0;
  try {
    const tok = await gToken(false); if (!tok) return;
    await upRecover(tok);
    for (const f of todo){
      if (S.queue.some(o => o.fileId === f.id)) continue;   // 저장 대기 중인 입력이 있으면 저장된 뒤에
      upTried.add(f.id);
      let shown = false;
      try { const r = await sheetUp(f, tok, n => { shown = true; upBusyShow(n + 1); }); if (r) done.push(r); }
      catch(e){ console.warn('sheet up', f.year, e?.message); if (shown) failed++; }
      finally { if (shown && !launch) upBusyHide(); }
    }
  } catch(e){ console.warn('sheet up', e?.message); }
  finally { upBusy = false; if (!launch) upBusyHide(); }
  if (failed && !done.length) toast('새 양식으로 바꾸지 못했어요. 지금 시트를 그대로 써요');
  if (!done.length && S.queue.length) flushQueue(false);   // 옮기지 못했어도 미뤄 둔 저장은 이어서 해요 (12/2)
  if (done.length){
    await syncGoogle(false);
    toast(done.length === 1 ? `${done[0].y}년 시트를 새 양식으로 바꿨어요` : `시트 ${done.length}개를 새 양식으로 바꿨어요`);
    if (S.queue.length) flushQueue(false);
  }
}
