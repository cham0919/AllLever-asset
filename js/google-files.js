// 구글 시트 파일: 내려받기 · 고르기(앱·웹) · 드라이브 폴더 · 새 시트 만들기 · 설정 › 연결된 시트 목록 (google.js 다음에 읽어요)
// 개인 시트가 다른 사람과 공유돼 있으면(드라이브에서 직접 공유한 경우) 저장을 멈추고 한 번 알려요 (personal.js)
async function pShareCheck(f, tok){
  try { const j = await (await gFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '/permissions?fields=permissions(role)', {cache: 'no-store'}, tok)).json();
    f.pshared = (j.permissions || []).some(p => p.role !== 'owner');
    if (f.pshared){ f.ro = true; if (!f.pwarned){ f.pwarned = true; toast('개인 시트가 다른 사람과 공유돼 있어서 저장을 멈췄어요'); } } else delete f.pwarned; }
  catch(e){ if (e.auth) throw e; }
}
async function gDownload(f, tok){
  try {   // 편집 권한 (보기 전용 공유 시트는 앱에서 입력을 막아요) · 휴지통
    const c = await (await gFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '?fields=capabilities(canEdit),trashed,modifiedTime,name', {cache: 'no-store'}, tok)).json();
    if (c.trashed) throw Object.assign(new Error('시트가 휴지통에 있어요'), {gone: true, trashed: true, status: 404});
    f.ro = c.capabilities?.canEdit === false;
    if (typeof c.name === 'string' && c.name && c.name !== f.name){ f.name = c.name; gSave(); }   // 드라이브에서 바뀐 이름(새 양식으로 옮긴 파일·직접 바꾼 이름)을 목록·공유 화면에 반영
    if (f.kind === 'p') await pShareCheck(f, tok);   // 개인 시트: 내려받기 생략할 때도 공유 여부는 늘 확인
    // 마지막으로 받은 뒤 시트가 바뀌지 않았고 저장 대기 중인 입력도 없으면, 기기에 있는 데이터를 그대로 써요 (엑셀 변환·내려받기 생략)
    const have = S.isGoogle && f.year && S.yAll?.[f.year];
    // 새로고침·'지금 불러오기'를 직접 누르면 늘 새로 받아요: 구글 시트는 고친 뒤 수정 시각이 몇 분 늦게 바뀌어서 예전 값을 보여 줄 수 있어요
    if (c.modifiedTime && f.mod === c.modifiedTime && have && !syncGoogle.fresh && !S.queue.some(o => o.fileId === f.id)){
      const Y = S.yAll[f.year];   // 개인 시트가 있는 해는 합친 데이터에서 이 파일 몫만 꺼내요 (personal.js)
      if (f.kind === 'p') return Object.assign(unmarkModel(partModel(Y, true)), {__cached: true});
      return Object.assign(hasPersonal(Y) ? partModel(Y, false) : Y, {__cached: true});
    }
    f.modNext = c.modifiedTime || null;
  } catch(e){ if (e.gone || e.auth) throw e; }
  const base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id);
  const url = f.mime === MIME_SHEET || !f.mime ? `${base}/export?mimeType=${encodeURIComponent(MIME_XLSX)}` : `${base}?alt=media`;
  const buf = await (await gFetch(url, {cache: 'no-store'}, tok)).arrayBuffer(), h = new Uint8Array(buf.slice(0, 2));
  if (h[0] !== 0x50 || h[1] !== 0x4B) throw new Error('스프레드시트 파일이 아니에요');
  await xlsxReady(); const M = parseWorkbook(buf); f.mod = f.modNext; delete f.modNext; f.newer = (M.fmt || 1) > SHEET_FMT;
  if (M.movedTo) f.ro = true;   // 새 양식으로 옮긴 예전 파일: 고치지 않아요(새 파일로 연결을 바꿔요 · syncGoogle)
  if (f.kind !== 'p' && !f.solo && M.personal) await pShareCheck(f, tok);   // 다른 기기에서 고른 개인 시트 (처음)
  return M;
}
function gSave(){ LS.set('gfiles', S.gfiles); }
function gAdd(list){
  let n = 0;
  for (const d of list) if (!S.gfiles.some(f => f.id === d.id)){ S.gfiles.push({id: d.id, name: d.name, mime: d.mime, year: null, ...(d.path != null ? {path: d.path} : {}), ...(d.kind === 'p' ? {kind: 'p'} : {})}); n++; }
  gSave(); renderG(); return n;
}
// 시트 고르기: 먼저 이 앱이 접근할 수 있는 시트(전에 고른 시트·앱이 만든 시트)를 드라이브에서 직접 목록으로 보여주고,
// 목록에 없는 시트는 구글 선택 창(Picker)으로 추가해요. 홈 화면 앱에서는 Picker가 막힐 수 있어서 이 순서로 해요.
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const leaveLocalOk = async () => !S.isLocal || !yearsList().length ||
  ask('구글 시트를 연결하면 이 기기에만 저장된 데이터 대신 시트 데이터를 보여줘요.\n먼저 설정 → 백업 파일 만들기로 백업하세요.', {title: '구글 시트로 바꿀까요?', ok: '계속'});
async function gPick(){
  if (!gReady()) return toast('개발자 설정이 필요해요');
  if (!(await leaveLocalOk())) return;
  try {
    const tok = await gToken(true, 'pick');
    busy('구글 드라이브를 확인하는 중이에요', '연결할 수 있는 시트를 찾고 있어요');
    if (!S.guser) await gWhoAmI(tok);
    if (S.tab !== 'settings' || S.spage !== 'google') openSheet('google');
    const q = `(mimeType='${MIME_SHEET}' or mimeType='${MIME_XLSX}') and trashed=false`;
    const j = await (await gFetch('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({q, orderBy: 'modifiedTime desc', pageSize: '100',
      fields: 'files(id,name,mimeType,modifiedTime)'}), {cache: 'no-store'}, tok)).json();
    const files = (j.files || []).filter(f => !S.gfiles.some(g => g.id === f.id));
    busy(); gChooser(files, !S.gfiles.length);
  } catch(e){ busy(); toast(uerr(e)); }
}
function gChooser(files, first = false){   // first: 처음 연결(처음 시작·처음 화면으로) → 연결하면 홈으로 (12/3 QA)
  const el = $('#gChooser'), sa = isStandalone() && !NATIVE;
  // 앱(아이폰·안드로이드)도 로그인 서버의 구글 선택 창으로 고를 수 있어요(nativePicker)
  const noPicker = false;
  const day = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} 수정`; };
  // 12/1: 이름에 연도가 있으면 미리 체크할 시트를 골라 두어요(목록은 최근 수정순). 잘못 눌러 쓰던 시트가 바뀌지 않게
  //  - 이미 연결된 해의 다른 시트, 같은 해의 두 번째 시트: 체크 빼고 이유 표시
  //  - 연결된 해보다 앞선 해(일부러 빼 둔 지난 시트일 수 있어요): 체크만 빼요
  //  - 12/3: 아무것도 연결 안 된 상태(처음 시작·처음 화면으로)면 올해보다 앞선 해는 체크하지 않아요(예전에 안 쓰던 시트가 따라 붙지 않게)
  //  - 12/3: 이름에 '개인'이 있는 시트는 개인 시트로 따로 봐요(같은 해 공유 시트와 겹치지 않게). 연결하면 시트의 '시트 종류'로 개인 시트가 돼요
  const isPn = f => /개인/.test(String(f.name));
  const G = S.gfiles.filter(g => g.year), have = G.filter(g => g.kind !== 'p').map(g => g.year), haveP = G.filter(g => g.kind === 'p').map(g => g.year);
  const blockP = new Set(), pre = {}, off = new Set(), note = {}, top = have.length ? Math.max(...have) : new Date().getFullYear(), seen = new Set(have), seenP = new Set(haveP);
  for (const f of files){ const y = +((String(f.name).match(/(?:^|\D)((?:19|20)\d{2})(?!\d)/) || [])[1] || 0); if (!y) continue;
    if (isPn(f) && !S.shareOn && (have.includes(y) || files.some(o => o !== f && !isPn(o) && String(o.name).includes(String(y))))){ pre[f.id] = '개인 시트는 함께 쓸 때만'; blockP.add(f.id); continue; }   // 12/3: 공유 중이 아니면 같은 해 시트 두 개(공유+개인)를 연결하지 않아요
    if (isPn(f)){ if (haveP.includes(y)) pre[f.id] = `${y}년 개인 시트는 이미 연결됨`; else if (seenP.has(y)) pre[f.id] = `같은 ${y}년 개인 시트`; else { note[f.id] = '개인 시트'; if (y < top) off.add(f.id); } seenP.add(y); continue; }
    if (have.includes(y)) pre[f.id] = `${y}년은 이미 연결됨`; else if (seen.has(y)) pre[f.id] = `같은 ${y}년 시트`; else if (y < top) off.add(f.id); seen.add(y); }
  el.innerHTML = `<h5>연결할 시트 고르기</h5>
    ${files.length ? files.map(f => `<label><input type="checkbox" value="${esc(f.id)}"${pre[f.id] || off.has(f.id) ? '' : ' checked'}${blockP.has(f.id) ? ' disabled' : ''}><span>${esc(f.name)}<small>${day(f.modifiedTime)}${pre[f.id] ? ` · <b class="gcHas">${pre[f.id]}</b>` : note[f.id] ? ` · ${note[f.id]}` : ''}<i data-p="${esc(f.id)}"></i></small></span></label>`).join('')
      : S.gfiles.length ? `<p class="note" style="margin:0 0 4px">이 앱이 볼 수 있는 시트는 모두 연결돼 있어요.${noPicker ? '' : ' 다른 시트는 아래 <b>구글 선택 창</b>에서 찾아 주세요.'}</p>`
      : `<p class="note" style="margin:0 0 4px">이 앱이 볼 수 있는 시트가 아직 없어요. ${noPicker ? '' : '아래 <b>구글 선택 창</b>에서 시트를 고르거나, '}<b>템플릿으로 새 시트 만들기</b>를 눌러 주세요.</p>`}
    <div class="row2">${files.length ? '<button class="btn" id="gcOk">연결하기</button>' : ''}<button class="btn ghost" id="gcCancel">닫기</button></div>
    ${noPicker ? '' : '<button class="btn tlink" id="gcPicker">목록에 없는 시트 찾기 ›</button>'}
    ${sa ? `<p class="note">홈 화면 앱에서는 구글 선택 창이 열리지 않을 수 있어요. 그럴 땐 <b>사파리</b>에서 이 주소를 열고 같은 계정으로 시트를 한 번 고르면, 이 목록에 나타나요.</p>` : ''}`;
  el.hidden = false; $('#gActs').hidden = true;   // 12/4: 고르는 동안 아래 '시트 선택·새 시트' 버튼은 숨겨요(같은 모양 버튼이 겹쳐 헷갈림)
  el.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  $('#gcCancel').onclick = gChooserClose;
  gFillPaths(files, () => files.forEach(f => { const i = el.querySelector(`[data-p="${CSS.escape(f.id)}"]`); if (i && f.path) i.textContent = ' · ' + f.path; }));
  if (!noPicker) $('#gcPicker').onclick = () => gPicker();
  if (files.length) $('#gcOk').onclick = () => {
    const ids = [...el.querySelectorAll('input:checked')].map(i => i.value);
    if (!ids.length) return toast('연결할 시트를 골라 주세요');
    gChooserClose();
    const n = gAdd(files.filter(f => ids.includes(f.id)).map(f => ({id: f.id, name: f.name, mime: f.mimeType, ...(f.path != null ? {path: f.path} : {})})));
    if (n) Promise.resolve(syncGoogle(true, true)).then(() => { if (first && S.gfiles.some(g => g.year)){ go('home'); toast('시트를 연결했어요'); } });
  };
}
function gChooserClose(){ $('#gChooser').hidden = true; $('#gActs').hidden = false; }
async function gPicker(){
  if (NATIVE) return nativePicker();
  try {
    const tok = await gToken(true, 'pick');
    await loadJs('https://apis.google.com/js/api.js');
    await new Promise(ok => gapi.load('picker', ok));
    const P = google.picker;
    const view = new P.DocsView(P.ViewId.SPREADSHEETS).setMode(P.DocsViewMode.LIST).setIncludeFolders(false);
    const picker = new P.PickerBuilder().setOAuthToken(tok).setDeveloperKey(GOOGLE.apiKey).setAppId(GOOGLE.appId)
      .addView(view).enableFeature(P.Feature.MULTISELECT_ENABLED).setLocale('ko').setTitle('머니머슬에서 쓸 연도별 시트를 고르세요')
      .setCallback(async d => {
        if (d[P.Response.ACTION] !== P.Action.PICKED) return;
        const docs = d[P.Response.DOCUMENTS].map(x => ({id: x[P.Document.ID], name: x[P.Document.NAME], mime: x[P.Document.MIME_TYPE]}));
        gChooserClose();
        const n = gAdd(docs); if (n) syncGoogle(true, true); else toast('이미 연결된 시트예요');
      }).build();
    picker.setVisible(true);
  } catch(e){ toast(uerr(e)); }
}
// 앱: 공유 초대를 받을 때와 같은 방식으로, 로그인 서버의 구글 선택 창(시스템 로그인 창)을 열어 내 드라이브에서 시트를 고르고
// 고른 파일 id만 돌려받아요. 아이폰의 사파리 추적 방지에 막히지 않아요. 이름·종류는 앱이 드라이브에서 다시 확인해요.
async function nativePicker(){
  try {
    const tok = await gToken(true, 'pick');
    const nonce = b64url(crypto.getRandomValues(new Uint8Array(24)));
    const q = new URLSearchParams({mode: 'choose', nonce, return: `${APP_SCHEME}://picked`}); if (S.guser) q.set('hint', S.guser);
    const back = await nativeAuthSession(gServer() + '/auth/pick-start?' + q, 'picked');
    const h = new URLSearchParams(String(back).split('#')[1] || '');
    if (h.get('alv_nonce') !== nonce) throw new Error('이 기기에서 시작한 요청이 아니에요. 다시 시도해 주세요');
    if (h.has('alv_err')) { if (['access_denied', 'denied', 'none'].includes(h.get('alv_err'))) return; throw new Error('시트를 연결하지 못했어요 (' + h.get('alv_err') + ')'); }
    const ids = String(h.get('alv_picked') || '').split(',').filter(id => /^[\w-]{10,200}$/.test(id)).slice(0, 10);
    const docs = [];
    for (const id of ids){ try { const j = await (await gFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,trashed`, {cache: 'no-store'}, tok)).json();
      if (j.id && !j.trashed && [MIME_SHEET, MIME_XLSX].includes(j.mimeType)) docs.push({id: j.id, name: String(j.name || '').slice(0, 200), mime: j.mimeType}); } catch(e){} }
    if (!docs.length) return toast('구글 시트를 골라 주세요');
    gChooserClose();
    const n = gAdd(docs); if (n) syncGoogle(true, true); else toast('이미 연결된 시트예요');
  } catch(e){ if (!e.canceled) toast(uerr(e)); }
}
// 앱에 들어 있는 빈 템플릿(template.xlsx)을 구글 시트로 변환해서 업로드하고, 기준 연도·전년 말 부채를 채워요.
function busy(t, sub = ''){   // 전체 화면 로딩창 (t 없으면 닫기)
  const el = $('#busy'); if (!el) return;
  if (!t){ el.classList.remove('on'); return; }
  $('#busyT').textContent = t; $('#busyS').textContent = sub; el.classList.add('on');
}
// 새 시트를 넣을 드라이브 폴더 '머니머슬': 앱이 전에 만든 폴더가 있으면 그대로 쓰고, 없으면 내 드라이브 맨 위에 만들어요.
// 예전 이름('자산관리')으로 만든 폴더는 찾아서 '머니머슬'로 이름만 바꿔요 (안의 시트는 그대로).
// (drive.file 권한이라 앱이 만든 폴더만 보여요. 직접 만든 같은 이름 폴더와는 따로 생길 수 있어요)
const FOLDER = '머니머슬', FOLDER_OLD = '자산관리', MIME_FOLDER = 'application/vnd.google-apps.folder';
async function gFolder(tok){
  const info = async id => { try { const j = await (await gFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,trashed`, {cache: 'no-store'}, tok)).json(); return j.id && !j.trashed ? j : null; } catch(e){ return null; } };
  const find = async name => (await (await gFetch('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({q: `mimeType='${MIME_FOLDER}' and name='${name}' and trashed=false`, fields: 'files(id,name)', orderBy: 'createdTime', pageSize: '1'}), {cache: 'no-store'}, tok)).json()).files?.[0] || null;
  const saved = LS.get('gfolder', null);
  let f = (saved && await info(saved)) || await find(FOLDER) || await find(FOLDER_OLD);
  if (f && f.name === FOLDER_OLD){   // 예전 이름이면 새 이름으로
    try { await gFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?fields=id`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: FOLDER})}, tok); } catch(e){}
  }
  let id = f?.id;
  if (!id) id = (await (await gFetch('https://www.googleapis.com/drive/v3/files?fields=id', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({name: FOLDER, mimeType: MIME_FOLDER})}, tok)).json()).id;
  if (!id) throw new Error('드라이브에 폴더를 만들지 못했어요');
  LS.set('gfolder', id); return id;
}
// 같은 폴더에 같은 이름의 시트가 있으면 뒤에 (2), (3)… 을 붙여요 (앱이 볼 수 있는 파일 기준)
async function gFreeName(base, parent, tok){
  try {
    const q = `'${parent}' in parents and trashed=false and name contains '${base.replace(/'/g, "\\'")}'`;
    const j = await (await gFetch('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({q, fields: 'files(name)', pageSize: '200'}), {cache: 'no-store'}, tok)).json();
    const names = new Set((j.files || []).map(f => f.name));
    if (!names.has(base)) return base;
    let n = 2; while (names.has(`${base} (${n})`)) n++;
    return `${base} (${n})`;
  } catch(e){ return base; }
}
// 시트 경로 (내 드라이브 › 머니머슬): 폴더 이름은 기기에 기억해 두고, 볼 수 없는 폴더는 '…'으로
const gDirs = LS.get('gdirs', {});
let gRootId = LS.get('groot', null);
onAccountForget(() => { for (const k of Object.keys(gDirs)) delete gDirs[k]; gRootId = null; });
async function gPathOf(id, tok){
  const get = async (fid, fields) => { const r = await gFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fid)}?fields=${fields}&supportsAllDrives=true`, {cache: 'no-store'}, tok); return r.json(); };
  if (!gRootId){   // 내 드라이브(맨 위) 폴더 id: 바로 묻고, 안 되면 앱이 맨 위에 만든 '머니머슬' 폴더의 상위 폴더로 알아내요
    try { gRootId = (await get('root', 'id')).id || null; } catch(e){}
    if (!gRootId && LS.get('gfolder', null)){ try { gRootId = (await get(LS.get('gfolder'), 'parents')).parents?.[0] || null; } catch(e){} }
    if (gRootId) LS.set('groot', gRootId);
  }
  let p; try { p = (await get(id, 'parents')).parents?.[0]; } catch(e){ return ''; }
  if (!p) return '공유 문서함';
  const parts = [];
  for (let i = 0; p && i < 6; i++){
    if (p === gRootId){ parts.unshift('내 드라이브'); break; }
    let d = gDirs[p];
    if (!d){ try { const j = await get(p, 'name,parents'); d = gDirs[p] = {n: j.name, p: j.parents?.[0] || null}; } catch(e){ parts.unshift('…'); break; } }
    parts.unshift(d.n); p = d.p;
  }
  LS.set('gdirs', gDirs);
  return parts.join(' › ');
}
let gPathsBusy = false;
async function gFillPaths(list, after){   // list: 경로를 채울 파일들 ({id, path?})
  if (gPathsBusy) return; const need = list.filter(f => f.path == null); if (!need.length) return;
  gPathsBusy = true;
  try { const tok = await gToken(false); if (!tok) return;
    for (const f of need){ f.path = await gPathOf(f.id, tok); after(); } }
  catch(e){} finally { gPathsBusy = false; }
}
// 템플릿으로 y년 시트를 드라이브 '머니머슬' 폴더에 만들고 기준 연도를 적어요 → {f: {id, name, mimeType}, folder}
async function gMakeSheet(y, tok, base = `가계부_${y}`, file = 'template.xlsx'){   // file: 개인 시트는 template-personal.xlsx (기본 항목 없이, '시트 종류' 개인)
  const tpl = await fetch(file); if (!tpl.ok) throw new Error('템플릿 파일을 찾지 못했어요');
  let folder = null; try { folder = await gFolder(tok); } catch(e){}   // 폴더를 못 만들면 내 드라이브 맨 위에라도 만들어요
  const name = await gFreeName(base, folder || 'root', tok);   // 같은 폴더에 같은 이름이 있으면 '가계부_2026 (2)'처럼
  const meta = {name, mimeType: MIME_SHEET, ...(folder ? {parents: [folder]} : {})};
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], {type: 'application/json'}));
  form.append('file', new Blob([await tpl.arrayBuffer()], {type: MIME_XLSX}));
  const f = await (await gFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType', {method: 'POST', body: form}, tok)).json();
  if (!f.id) throw new Error('시트를 만들지 못했어요');
  await sheetSetYear(f.id, y, tok);   // 기준 연도 (sheet-write.js)
  // 자산관리 그래프: 엑셀 템플릿을 구글 시트로 바꾸면 범례 이름이 빠져요 → 앱이 범례 이름이 나오는 그래프로 다시 그려요(sheetup.js up3Apply · 실패해도 시트는 그대로 써요)
  if (typeof up3Apply === 'function') try { await up3Apply(f.id, tok); } catch(e){ console.warn('new sheet charts', e?.message); }
  return {f, folder};
}
async function gCreate(year){
  if (!gReady()) return toast('개발자 설정이 필요해요');
  if (!(await leaveLocalOk())) return;
  if (S.gfiles.some(f => !f.year)) await syncGoogle(false);   // 연도를 아직 모르는 시트가 있으면 먼저 확인
  const used = new Set(S.gfiles.map(f => f.year).filter(Boolean)), cy = new Date().getFullYear();
  let y = year;
  if (!y){
    y = cy; while (used.has(y)) y++;
    const ans = await askText('몇 년도 시트를 만들까요?', {value: String(y), mode: 'numeric', max: 4, ok: '만들기'}); if (ans == null) return;
    y = parseInt(ans, 10);
  }
  if (!(y >= 2000 && y <= 2100)) return toast('연도를 숫자로 넣어 주세요');
  if (used.has(y)) return toast(`${y}년 시트는 이미 연결돼 있어요`);
  try {
    const tok = await gToken(true, 'create:' + y); if (!S.guser) await gWhoAmI(tok);
    busy(`${y}년 시트를 만드는 중이에요`);
    const {f, folder} = await gMakeSheet(y, tok);
    gAdd([{id: f.id, name: f.name, mime: f.mimeType}]);
    busy('거의 다 됐어요', '만든 시트를 불러오고 있어요');
    await syncGoogle(true);
    busy(); toast(folder ? `'${FOLDER}' 폴더에 '${f.name}' 시트를 만들었어요` : `'${f.name}' 시트를 만들었어요 (내 드라이브 맨 위)`);
  } catch(e){ busy(); toast('시트를 만들지 못했어요: ' + uerr(e)); }
}
// 12/16: 휴지통에 들어간 시트가 연결 목록에 남으면 동기화마다 '불러오지 못했어요'가 떴어요
//  → 시트마다 한 번만 물어요(연결 해제 / 그대로 두기). 그 뒤로는 그 시트 때문에 알림을 띄우지 않아요
//  · 아직 시트에 못 쓴 기록이 있는 시트는 해제하자고 하지 않아요(복원하면 이어서 저장돼요)
let gTrashBusy = false;
async function gTrashAsk(files){
  if (gTrashBusy) return; gTrashBusy = true;
  try {
    const asked = LS.get('trashAsked', []) || [];
    for (const f of files){
      if (asked.includes(f.id) || !S.gfiles.includes(f)) continue;
      asked.push(f.id); LS.set('trashAsked', asked.slice(-50));
      if (S.queue.some(o => o.fileId === f.id || (f.year && o.y === f.year))){ toast(`'${f.name}' 시트가 드라이브 휴지통에 있어요. 복원하면 저장하지 못한 기록을 이어서 저장해요`); continue; }
      if (!(await ask(`'${f.name}' 연결을 해제할까요?`, {title: '드라이브 휴지통에 있는 시트예요', ok: '연결 해제', cancel: '그대로 두기'}))) continue;
      const i = S.gfiles.indexOf(f); if (i < 0) continue;
      S.gfiles.splice(i, 1); gSave();
      if (S.isGoogle && f.year && !S.gfiles.some(g => g.year === f.year)){ delete S.yAll[f.year]; saveYears(); scopeRefresh(); setYear(S.year); render(); }
      renderG(); if (S.tab === 'settings') syncSheet(); toast('연결을 해제했어요. 휴지통에서 복원하면 다시 연결할 수 있어요');
    }
  } finally { gTrashBusy = false; }
}
const gTrashQuiet = r => r.e?.trashed && (LS.get('trashAsked', []) || []).includes(r.f.id);   // 이미 물어본 휴지통 시트
async function gRemove(i){
  const f = S.gfiles[i]; if (!(await ask(`'${f.name}' 연결을 해제할까요?`, {ok: '해제', danger: true}))) return;   // 확인 창은 한 문장(디자인 규칙) · 드라이브 파일은 그대로라는 건 해제 뒤 알려 줘요
  S.gfiles.splice(i, 1); gSave();
  if (S.isGoogle && f.year && !S.gfiles.some(g => g.year === f.year)){ delete S.yAll[f.year]; saveYears(); scopeRefresh(); setYear(S.year); render(); }
  syncSheet(); toast('연결을 해제했어요. 드라이브 파일은 그대로예요.');
}
async function gSignOut(dry){   // dry === true: 테스트 도구(dev-tools.js) — 확인·진행·완료 화면만, 세션·서버는 건드리지 않아요
  dry = dry === true;
  const nq = S.queue.length ? qBatches().length : 0;   // 시트에 아직 못 쓴 입력: 권한을 취소하면 저장할 수 없어서 같이 지워져요(다른 계정 화면에 섞이지 않게)
  if (!(await ask('· 이 앱에 준 구글 권한을 취소해요\n· 로그인 서버에 저장된 로그인 정보를 모든 기기에서 삭제해요\n· 이 기기의 시트 목록과 공유 기록을 지워요' + (nq ? `\n· 시트에 아직 저장하지 못한 기록 ${nq}건도 지워져요` : '') + '\n\n구글 드라이브의 시트 파일은 내 파일이라 그대로 남아요.', {title: '계정을 삭제할까요?', ok: '계정 삭제', danger: true}))) return;
  busy('계정을 삭제하는 중이에요');
  try {
    const sid = dry ? null : await sidGet();
    if (dry) await new Promise(r => setTimeout(r, 900));
    if (sid) await fetch(gServer() + '/logout', {method: 'POST', headers: {Authorization: 'Bearer ' + sid}, signal: AbortSignal.timeout?.(8000)}).catch(() => {});   // 서버 세션 삭제 + 구글 권한 취소
    if (!dry) await sidDel();
    gTok = null; S.gfiles = []; gSave(); accountForget({login: true});   // 저장 대기·공유 기록·시트 캐시까지 (state.js)
    if (S.isGoogle){ S.years = {}; LS.set('years', {}); S.meta = {}; LS.set('meta', {}); setYear(null); rtClearAll(); render(); }
  } finally { busy(); }
  syncSheet(); toast('계정을 삭제했어요');
}
function renderG(){
  const ok = gReady();
  $('#gCfg').hidden = ok; $('#gPick').disabled = $('#gCreate').disabled = !ok;
  $('#gUser').textContent = S.guser || (S.gfiles.length ? '로그인 필요' : '연결 안 됨');
  $('#gOut').hidden = !(S.guser || S.gfiles.length);
  const list = S.gfiles.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999));
  $('#gList').innerHTML = list.length ? list.map(f => `<div class="src"><span class="y">${f.year ? f.year + '년' : '확인 전'}${f.kind === 'p' ? ' · 개인' : ''}${f.gone ? ' · <b class="up">찾을 수 없음</b>' : f.newer ? ' · <b class="up">앱 업데이트 필요</b>' : f.ro ? ' · 보기 전용' : ''}</span>
      <span class="u">${esc(f.name)}${f.path ? `<small>${esc(f.path)}</small>` : ''}</span><a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(f.id)}/edit" target="_blank" rel="noopener">열기</a><button data-i="${S.gfiles.indexOf(f)}">해제</button></div>`).join('')
    : '';
  $('#gList').querySelectorAll('button').forEach(b => b.onclick = () => gRemove(+b.dataset.i));
  if (S.tab === 'settings' && S.spage === 'google') gFillPaths(S.gfiles, () => { gSave(); renderG(); });
}
