/* ───────── 공유 (가계부를 다른 사람과 함께 쓰기) ─────────
   - 초대: 연결된 구글 시트를 상대 구글 계정에 편집자로 공유해요 (Drive permissions, drive.file 권한).
     구글이 상대에게 알림 메일을 보내고, 앱은 초대 링크(https://alllever.app/join#f=시트id…)를 보내요.
     링크가 새도 구글이 공유한 계정이 아니면 시트를 열 수 없어요.
   - 공유받기: 링크를 열면 구글 '앱용 선택 창'(trigger_onepick, file_ids)에서 그 시트만 보여 주고,
     한 번 고르면 이 앱(drive.file)이 그 시트를 볼 수 있어요. 아이폰도 PC 없이 돼요.
   - 누가 넣었는지: 새 거래 ID 끝에 사람 표시(.xxxxxx, 메일의 해시)를 붙여요(화면 표시는 아직 끔). 시트 모양(열·탭)은 바꾸지 않아요.
     표시 ↔ 이름은 드라이브 파일의 앱 전용 속성(appProperties, 시트 화면에 안 보임)에 'n.<표시>'로 저장해요.
     상대가 연결하면 'j.<표시>'를 남겨 "연결됨"을 알 수 있어요. 메일 주소는 시트·ID에 남기지 않아요.
   - 일회용 초대 링크: 초대할 때마다 코드(c)를 만들어 'i.<코드>' = 초대받은 사람 표시로 시트에 적어 둬요.
     연결할 때 코드가 있고 내 표시와 같아야 연결하고, 연결하면 지워요. 다시 보내기·그만두기 때 예전 코드도 지워요. */
// '가계부_2027 (2)'처럼 이름 뒤 괄호 번호가 혼자 다음 줄로 떨어지지 않게 앞 칸을 붙여요 (V28)
const nbP = n => String(n).replace(/ \(/g, '\u00a0(');
// 시트 이름은 이름 단위로만 줄을 바꿔요('가계부_2026_ / 개인'처럼 이름 가운데서 끊기지 않게, 12/3 폰 QA). 화면용 HTML(esc 거침)
const nbName = n => `<span style="white-space:nowrap">${esc(nbP(n))}</span>`;
const JOIN_URL = 'https://alllever.app/join';
const FILE_ID = /^[\w-]{10,200}$/;
const shareIds = s => { const m = /[#?&]f=([\w,-]+)/.exec(String(s || '')) || /^([\w-]{10,200}(?:,[\w-]{10,200})*)$/.exec(String(s || '').trim());
  return m ? m[1].split(',').filter(x => FILE_ID.test(x)).slice(0, 10) : []; };
const joinCode = s => { const m = /[#?&]c=([A-Za-z0-9_-]{16,64})/.exec(String(s || '')); return m ? m[1] : ''; };
const joinFrom = s => { const m = /[#&]n=([^&]*)/.exec(String(s || '')); try { return m ? decodeURIComponent(m[1]).replace(/[\u0000-\u001f<>]/g, '').slice(0, 20) : ''; } catch(e){ return ''; } };
const shareSheets = () => S.gfiles.filter(f => f.mime === MIME_SHEET && !f.gone && f.kind !== 'p');   // 개인 시트는 공유 목록에서 늘 빼요
const NAME_MAX = 20;
const cleanName = v => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX);

// 사람 표시: 메일을 소문자로 바꿔 해시한 앞 6글자 (메일을 되돌릴 수 없게)
let MY_TAG = LS.get('mytag', null)?.e === S.guser ? LS.get('mytag').t : '';
async function tagOf(email){ return (await sha256b64u('alv-share:' + String(email).trim().toLowerCase())).replace(/[^A-Za-z0-9]/g, '').slice(0, 6); }
async function shareInitTag(){
  if (!S.guser){ MY_TAG = ''; return ''; }
  if (LS.get('mytag', null)?.e !== S.guser){ MY_TAG = await tagOf(S.guser); LS.set('mytag', {e: S.guser, t: MY_TAG}); }
  else MY_TAG = LS.get('mytag').t;
  return MY_TAG;
}
const txTag = id => { const m = /\.([A-Za-z0-9]{6})$/.exec(String(id || '')); return m ? m[1] : ''; };
const shareNames = () => LS.get('snames', {}) || {};
// 거래 목록에 넣은 사람 이름은 아직 보여 주지 않아요 (결정 기록 11/24). 켤 때는 txTag(t.id)로 shareNames()에서 찾으면 돼요.

const drive = (path, opt, tok) => gFetch('https://www.googleapis.com/drive/v3/files/' + path, opt, tok);
async function setProps(files, props, tok){   // → 못 쓴 파일 수
  let bad = 0;
  for (const f of files){ try { await drive(`${encodeURIComponent(f.id)}?fields=id`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({appProperties: props})}, tok); }
    catch(e){ bad++; console.warn('appProperties', f.id, e?.message); } }
  return bad;
}
// 연결된 시트들의 이름표를 모아요 (동기화 뒤 뒤에서). 바뀌었으면 화면을 다시 그려요.
async function shareLoadNames(tok){
  if (tok) codeBurnLater(tok).catch(() => {});
  const files = shareSheets(); if (!files.length || !tok) return;
  await shareInitTag();
  const names = {}, joined = {};
  await Promise.all(files.map(async f => {
    try { const j = await (await drive(`${encodeURIComponent(f.id)}?fields=appProperties`, {cache: 'no-store'}, tok)).json();
      for (const [k, v] of Object.entries(j.appProperties || {})){
        if (k.startsWith('n.')) names[k.slice(2)] = cleanName(v);
        if (k.startsWith('j.')) joined[k.slice(2)] = true; }
      if (isJoinedFile(f.id) && typeof nyFound === 'function') nyFound(j.appProperties); }   // 다음 연도 시트 공유 (홈 '연결하기' 카드)
    catch(e){}
  }));
  const before = JSON.stringify(shareNames()), nyBefore = JSON.stringify(LS.get('nyInv', []));
  LS.set('snames', names); LS.set('sjoined', joined);
  if (JSON.stringify(names) !== before || JSON.stringify(LS.get('nyInv', [])) !== nyBefore) render();
}

/* ───── 설정 › 공유 ───── */
const sh = {step: 'list', email: '', pick: {}, mates: [], busy: false};
onAccountForget(() => { MY_TAG = ''; sh.mates = []; sh.step = 'list'; });   // 계정 삭제·처음 화면으로 (state.js)
async function shareOpen(){
  sh.step = 'list'; shPaint();
  if (!S.guser || !shareSheets().length) return;
  try {
    const tok = await gToken(false); if (!tok) return;
    await shareInitTag();
    // 연결된 시트마다 권한 목록을 보고 상대를 모아요 (내 시트를 공유한 상대 + 나에게 공유해 준 사람)
    const me = S.guser.toLowerCase(), byEmail = {};
    await Promise.all(shareSheets().map(async f => {
      try { const j = await (await drive(`${encodeURIComponent(f.id)}/permissions?fields=permissions(id,type,role,emailAddress)`, {cache: 'no-store'}, tok)).json();
        for (const p of j.permissions || []) if (p.type === 'user' && p.emailAddress && p.emailAddress.toLowerCase() !== me && ['writer', 'owner'].includes(p.role)){
          const e = p.emailAddress.toLowerCase(), m = byEmail[e] || (byEmail[e] = {email: p.emailAddress, own: [], joined: []});
          (isJoinedFile(f.id) ? m.joined : m.own).push(f.id); } }
      catch(e){ console.warn('share perms', f.id, e?.message); }
    }));
    sh.mates = [];
    for (const m of Object.values(byEmail)) sh.mates.push({...m, tag: await tagOf(m.email)});
    Share.setMates(sh.mates.filter(m => m.own.length).map(m => m.email.toLowerCase()));   // 내가 공유한 상대 (나갔는지 알아채려고)
    shPaint();
    await shareLoadNames(tok);   // 상대가 연결했는지(j.표시)·이름표를 새로 받아 다시 그려요
    shPaint();
  } catch(e){ console.warn('share open', e?.message); }
}
function shPaint(){
  const files = shareSheets(), names = shareNames(), joined = LS.get('sjoined', {}) || {}, myName = names[MY_TAG] || (S.guser || '').split('@')[0];
  for (const k of ['list', 'form', 'confirm']) $('#sh-' + k).hidden = sh.step !== k;
  { const t = document.querySelector('#sheet .spage[data-page="share"] .shead b'); if (t) t.textContent = sh.step === 'list' ? '공유' : '초대하기'; }
  $('#svShare').textContent = sh.mates.length ? (names[sh.mates[0].tag] || sh.mates[0].email.split('@')[0]) : '';
  LS.set('svShareTxt', $('#svShare').textContent);   // 설정 첫 화면에서 공유 화면을 열기 전에도 보이게 (12/3 QA)
  if (sh.step === 'list'){
    $('#shMe').innerHTML = S.guser ? `${esc(myName)} <small>${esc(S.guser)}</small>` : '<small>구글 계정 연결 안 됨</small>';
    $('#shMates').innerHTML = sh.mates.length ? sh.mates.map(m => `<div>${esc(names[m.tag] || m.email.split('@')[0])} <small>${esc(m.email)}</small><small class="st" style="display:block">${!m.own?.length || joined[m.tag] ? '연결됨' : '초대함'}</small></div>`).join('') : '<small>없음</small>';
    $('#shSheets').innerHTML = files.length ? files.map(f => nbName(f.name)).join(' · ') : '없음';
    const joinedSide = files.some(f => isJoinedFile(f.id));
    $('#shInvite').hidden = !!sh.mates.length; $('#shStop').hidden = !sh.mates.length; $('#shResend').hidden = !sh.mates.length || joinedSide;
    // 개인 시트: 공유 중일 때만 (personal.js)
    const pf = S.gfiles.filter(f => f.kind === 'p' && !f.gone).sort((a, z) => (z.year || 0) - (a.year || 0));
    $('#shPRow').hidden = $('#shPLine').hidden = !sh.mates.length && !(pf.length && S.shareOn);
    $('#shP').innerHTML = pf.length ? pf.map(f => nbName(f.name)).join(' · ') : '<span class="lk">만들기 ›</span>';
  }
  if (sh.step === 'form'){
    $('#shPick').innerHTML = files.map(f => { const on = sh.pick[f.id] !== false; return `<button type="button" class="pli${on ? ' on' : ''}" data-id="${esc(f.id)}" aria-pressed="${on}" aria-label="${esc(f.name)} ${on ? '빼기' : '넣기'}"><span>${esc(f.name)}</span><i>✓</i></button>`; }).join('');
  }
  if (sh.step === 'confirm'){
    $('#shCEmail').textContent = sh.email;
    $('#shCSheets').textContent = files.filter(f => sh.pick[f.id] !== false).map(f => nbP(f.name)).join(' · ');
  }
}
$('#shMeRow').onclick = async () => {
  if (!S.guser || !shareSheets().length) return;
  const v = cleanName(await askText('내 이름', {value: shareNames()[MY_TAG] || S.guser.split('@')[0], ok: '저장', max: NAME_MAX}));
  if (!v) return;
  try { const tok = await gToken(true); await shareInitTag(); busy('저장하는 중이에요');
    await setProps(shareSheets(), {['n.' + MY_TAG]: v}, tok); LS.set('snames', {...shareNames(), [MY_TAG]: v}); }
  catch(e){ toast(uerr(e)); } finally { busy(); shPaint(); }
};
$('#shInvite').onclick = () => {
  if (!S.guser || !shareSheets().length) return toast('먼저 구글 시트를 연결해 주세요');
  sh.step = 'form'; sh.pick = {}; $('#shEmail').value = sh.email; shPaint();
};
$('#shPick').onclick = e => { const b = e.target.closest('button'); if (!b) return;
  if (sh.pick[b.dataset.id] === false){ delete sh.pick[b.dataset.id]; haptic('light'); return shPaint(); }   // 다시 넣기
  if (shareSheets().filter(f => sh.pick[f.id] !== false).length <= 1) return toast('시트를 하나 이상 남겨 주세요');
  sh.pick[b.dataset.id] = false; haptic('light'); shPaint(); };
// 초대할 메일 확인 (설정 › 공유, 처음 시작의 초대 화면 같이 써요) → 문제가 있으면 안내 문구
function inviteCheck(email, files){
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '구글 계정 메일 주소를 확인해 주세요';
  if (email === String(S.guser).toLowerCase()) return '내 계정은 초대할 수 없어요';
  if (!files.length) return '공유할 시트를 골라 주세요';
  return '';
}
$('#shNext').onclick = () => {
  const email = $('#shEmail').value.trim().toLowerCase(), bad = inviteCheck(email, shareSheets().filter(f => sh.pick[f.id] !== false));
  if (bad){ if (!/골라/.test(bad)) $('#shEmail').focus(); return toast(bad); }
  sh.email = email; sh.step = 'confirm'; shPaint();
};
$('#shBack').onclick = () => { sh.step = 'form'; shPaint(); };
function inviteLink(files, code){
  const me = shareNames()[MY_TAG] || (S.guser || '').split('@')[0];
  return JOIN_URL + '#f=' + files.map(f => f.id).join(',') + '&c=' + code + '&n=' + encodeURIComponent(me);
}
// 일회용 코드 만들기: 이 사람에게 예전에 만든 코드는 지우고 새 코드를 적어요
async function newInviteCode(files, tag, tok){
  const code = b64url(crypto.getRandomValues(new Uint8Array(18)));
  const props = {['i.' + code]: tag};
  for (const f of files){
    try { const j = await (await drive(`${encodeURIComponent(f.id)}?fields=appProperties`, {cache: 'no-store'}, tok)).json();
      for (const [k, v] of Object.entries(j.appProperties || {})) if (k.startsWith('i.') && v === tag) props[k] = null; } catch(e){}
  }
  props['i.' + code] = tag;
  await setProps(files, props, tok);
  return code;
}
async function sendInvite(link){
  const text = `머니머슬 가계부를 공유했어요. 이 링크를 눌러 연결해 주세요.\n${link}`;
  const Share = nativePlugin('Share');
  try { if (Share){ await holdLock(() => Share.share({title: '머니머슬 공유', text})); return; } if (navigator.share){ await navigator.share({text}); return; } } catch(e){ if (/cancel/i.test(e?.message || '')) return; }
  try { await navigator.clipboard.writeText(link); toast('초대 링크를 복사했어요'); } catch(e){ toast('초대 링크: ' + link); }
}
// 시트를 상대 계정에 '수정' 권한으로 공유하고 일회용 초대 링크를 보내요. 성공하면 true
async function shareInvite(email, files){
  if (sh.busy) return false; sh.busy = true;
  const failed = [];
  busy('공유하는 중이에요');
  try {
    const tok = await gToken(true); await shareInitTag();
    const link = inviteLink(files, await newInviteCode(files, await tagOf(email), tok));
    for (const f of files){
      const q = new URLSearchParams({sendNotificationEmail: 'true', fields: 'id', emailMessage: `머니머슬 가계부를 공유했어요. 이 링크를 눌러 연결해 주세요: ${link}`});
      try { await drive(`${encodeURIComponent(f.id)}/permissions?` + q, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'user', role: 'writer', emailAddress: email})}, tok); }
      catch(e){ failed.push(f.name); console.warn('share', f.id, e?.message); }
    }
    if (failed.length === files.length) throw new Error('공유하지 못했어요. 시트 주인 계정인지 확인해 주세요');
    if (!shareNames()[MY_TAG]){ const props = {['n.' + MY_TAG]: S.guser.split('@')[0]};   // 내 이름표 (초대 링크의 '보낸 사람')
      await setProps(files, props, tok); LS.set('snames', {...shareNames(), [MY_TAG]: props['n.' + MY_TAG]}); }
    busy(); haptic('success');
    if (failed.length) toast(`공유하지 못한 시트: ${failed.join(', ')}`);
    sh.email = ''; sh.busy = false; await shareOpen();
    await sendInvite(link);
    return true;
  } catch(e){ toast(uerr(e) || '공유하지 못했어요'); return false; }
  finally { busy(); sh.busy = false; }
}
$('#shGo').onclick = () => shareInvite(sh.email, shareSheets().filter(f => sh.pick[f.id] !== false));
$('#shResend').onclick = async () => {   // 새 일회용 코드로 다시 보내기 (예전 링크는 만료)
  const m = sh.mates.find(x => x.own?.length); if (!m) return;
  const files = shareSheets().filter(f => m.own.includes(f.id));
  busy('링크를 만드는 중이에요');
  let link = '';
  try { const tok = await gToken(true); await shareInitTag(); link = inviteLink(files, await newInviteCode(files, m.tag, tok)); }
  catch(e){ toast(uerr(e)); } finally { busy(); }
  if (link) sendInvite(link);
};
$('#shStop').onclick = async () => {
  const m = sh.mates[0]; if (!m) return;
  if (!m.own?.length){ const mine = shareSheets().filter(f => (m.joined || []).includes(f.id)); if (mine.length) return shareLeave(mine); }   // 공유받은 쪽: 내 권한을 지우고 나가요
  const ok = await ask('', {title: `${m.email} 계정과 시트 공유를 그만둘까요?`, ok: '그만두기', danger: true});
  if (!ok) return;
  Share.setMates(Share.mates().filter(e => e !== m.email.toLowerCase()));   // 내가 끊은 건 알림 안 띄우게
  busy('공유를 그만두는 중이에요');
  try {
    const tok = await gToken(true);
    for (const f of shareSheets().filter(g => !isJoinedFile(g.id))){   // 내 시트에서만 상대 권한을 지워요
      try { const j = await (await drive(`${encodeURIComponent(f.id)}/permissions?fields=permissions(id,emailAddress)`, {cache: 'no-store'}, tok)).json();
        for (const p of j.permissions || []) if ((p.emailAddress || '').toLowerCase() === m.email.toLowerCase())
          await drive(`${encodeURIComponent(f.id)}/permissions/${encodeURIComponent(p.id)}`, {method: 'DELETE'}, tok); }
      catch(e){ console.warn('unshare', f.id, e?.message); }
    }
    const own = shareSheets().filter(g => !isJoinedFile(g.id)), clear = {['j.' + m.tag]: null, ['n.' + m.tag]: null};
    for (const f of own){ try { const j = await (await drive(`${encodeURIComponent(f.id)}?fields=appProperties`, {cache: 'no-store'}, tok)).json();
      for (const [k, v] of Object.entries(j.appProperties || {})) if (k.startsWith('i.') && v === m.tag) clear[k] = null; } catch(e){} }
    await setProps(own, clear, tok);   // 상대 연결 표시·이름표·남은 초대 코드 지우기 (다시 초대하면 '초대함'부터)   // 상대 연결 표시·이름표 지우기 (다시 초대하면 '초대함'부터)
    toast('공유를 그만뒀어요');
    if (typeof pShareVerify === 'function') await pShareVerify(tok);   // 다른 상대가 없으면 공유 시트만 남겨요 (personal.js)
  } catch(e){ toast(uerr(e)); }
  finally { busy(); shareOpen(); }
};

/* ───── 공유가 끊겼을 때 ───── */
// 시트와 그 연도 데이터를 앱에서 빼요 (드라이브 파일은 그대로)
function shareDrop(files){
  const ids = files.map(f => f.id);
  S.gfiles = S.gfiles.filter(f => !ids.includes(f.id)); gSave();
  Share.setJoined(Share.joinedIds().filter(id => !ids.includes(id)));
  if (!Share.joinedIds().length){ LS.del('snames'); LS.del('sjoined'); }
  let changed = false;
  for (const f of files) if (S.isGoogle && f.year && !S.gfiles.some(g => g.year === f.year)){ delete S.yAll[f.year]; changed = true; }
  if (changed){ saveYears(); scopeRefresh(); setYear(S.year); render(); }
  renderG(); syncSheet();
  if (typeof pAutoUnlink === 'function' && !Share.joinedIds().length && !Share.mates().length){ Share.setChecked(false); pAutoUnlink(); }   // 초대받았던 사람: 개인 시트만 남겨요 (personal.js)
}
// 공유받은 쪽: 동기화 때 시트를 열 수 없게 됐으면(주인이 공유를 그만둠) 알리고 정리해요
function shareGone(res){
  const gone = res.filter(r => !r.m && r.e && (r.e.gone || r.e.status === 403) && isJoinedFile(r.f.id)).map(r => r.f);
  if (!gone.length) return [];
  shareDrop(gone);
  ask('상대방에 의해 시트 공유가 끊겼어요.', {ok: '확인', cancel: ''});
  return gone;
}
// 공유한 쪽: 상대가 나갔으면(내 시트 권한 목록에서 사라짐) 알리고 정리해요
let watching = false;
async function shareWatch(tok){
  const before = Share.mates();
  const own = shareSheets().filter(g => !isJoinedFile(g.id));
  if (watching || !before.length || !own.length || !tok) return;
  watching = true;
  try {
    const now = [];
    for (const f of own){ const j = await (await drive(`${encodeURIComponent(f.id)}/permissions?fields=permissions(type,role,emailAddress)`, {cache: 'no-store'}, tok)).json();
      for (const p of j.permissions || []) if (p.type === 'user' && p.emailAddress) now.push(p.emailAddress.toLowerCase()); }
    const left = before.filter(e => !now.includes(e));
    if (!left.length) return;
    Share.setMates(before.filter(e => now.includes(e)));
    const props = {};
    for (const e of left){ const tag = await tagOf(e); props['n.' + tag] = null; props['j.' + tag] = null; }
    await setProps(shareSheets().filter(g => !isJoinedFile(g.id)), props, tok);   // 상대 이름표·연결 표시 지우기
    const names = shareNames(); for (const k of Object.keys(props)) delete names[k.slice(2)]; LS.set('snames', names);
    sh.mates = sh.mates.filter(m => !left.includes(m.email.toLowerCase())); if (S.spage === 'share') shPaint();
    await ask('상대방에 의해 시트 공유가 끊겼어요.', {ok: '확인', cancel: ''});
  } catch(e){ console.warn('share watch', e?.message); }
  finally { watching = false; }
}
// 공유받은 쪽이 나가기: 내 권한을 지우고(주인 쪽에 알림이 가요) 앱에서 시트를 빼요
async function shareLeave(files){
  const ok = await ask('공유받은 시트에서 나갈까요?', {ok: '그만두기', danger: true});
  if (!ok) return;
  busy('공유를 그만두는 중이에요');
  try {
    const tok = await gToken(true); await shareInitTag();
    const left = await leaveCleanup(files.map(f => f.id), tok);   // 상대 화면의 '연결됨' 표시·내 권한 지우기
    if (left.length) LS.set('leaveLater', [...new Set([...(LS.get('leaveLater', []) || []), ...left])].slice(-20));   // 못 지운 건 다음 동기화 때 다시 (12/3: 지우기 실패를 알리지 않아 상대 쪽에 '연결됨'이 남았어요)
    shareDrop(files); sh.mates = []; sPage('main');
    toast(left.length ? '공유를 그만뒀어요. 상대 화면에는 연결되면 다시 알려요' : '공유를 그만뒀어요');
  } catch(e){ toast(uerr(e)); }
  finally { busy(); }
}
// 공유받은 시트에서 나가며 정리: 'j.<내 표시>' 지우기 + 내 편집 권한 지우기(주인 쪽 공유 목록에서 빠져요) → 못 한 시트 id
async function leaveCleanup(ids, tok){
  const left = [];
  for (const id of ids){
    let ok = !(await setProps([{id}], {['j.' + MY_TAG]: null}, tok));
    try { const j = await (await drive(`${encodeURIComponent(id)}/permissions?fields=permissions(id,emailAddress)`, {cache: 'no-store'}, tok)).json();
      const me = (j.permissions || []).find(p => (p.emailAddress || '').toLowerCase() === S.guser.toLowerCase());
      if (me) await drive(`${encodeURIComponent(id)}/permissions/${encodeURIComponent(me.id)}`, {method: 'DELETE'}, tok); }
    catch(e){ if (!e.gone && e.status !== 404) ok = false; console.warn('leave', id, e?.message); }   // 이미 볼 수 없으면(404) 나간 거예요
    if (!ok) left.push(id);
  }
  return left;
}

/* ───── 공유받기 ───── */
const jn = {ids: [], from: '', code: ''};
// 초대 코드 지우기: 실패하면 두 번 더 해 보고, 그래도 안 되면 다음에 앱을 열 때 다시 지워요 (12/3 QA 보안 1: 지우기 실패를 그냥 넘겨 같은 링크를 다시 쓸 수 있었어요)
async function codeBurn(files, code, tok){
  if (!code) return;
  const left = [];
  for (const f of files){ let ok = false;
    for (let k = 0; k < 3 && !ok; k++){ try { await drive(`${encodeURIComponent(f.id)}?fields=id`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({appProperties: {['i.' + code]: null}})}, tok); ok = true; } catch(e){ await new Promise(r => setTimeout(r, 1500 * (k + 1))); } }
    if (!ok) left.push(f.id); }
  const P = (LS.get('burnLater', []) || []).filter(b => !(b.c === code && files.some(f => f.id === b.id)));
  LS.set('burnLater', [...P, ...left.map(id => ({id, c: code}))].slice(-50));
}
async function codeBurnLater(tok){   // 지난번에 못 지운 초대 코드·나가기 정리 (동기화 뒤)
  const lv = LS.get('leaveLater', []) || [];
  if (lv.length && S.guser){ await shareInitTag(); const left = await leaveCleanup(lv, tok); LS.set('leaveLater', left); }
  const L = LS.get('burnLater', []) || []; if (!L.length) return;
  LS.set('burnLater', []);
  for (const b of L) await codeBurn([{id: b.id}], b.c, tok);
}
const EXPIRED = '만료된 초대 링크예요.';
function joinOpen(url){
  const ids = shareIds(url), code = joinCode(url); if (!ids.length) return toast('초대 링크를 확인해 주세요');
  if (!code || (LS.get('usedcodes', []) || []).includes(code)) return ask(EXPIRED, {ok: '확인', cancel: ''});   // 이 기기에서 이미 쓴 링크
  jn.ids = ids; jn.from = joinFrom(url); jn.code = code;
  joinLayer();
}
// 초대받은 가계부 연결 화면 (처음 시작과 같은 모양의 전체 화면)
const joinTop = () => RTX.stack.at(-1)?.el?.querySelector('#jGo') ? RTX.stack.at(-1) : null;
function joinLayer(){
  const paint = ROOT => {
    ROOT.innerHTML = obPage({bar: null, next: S.guser ? '연결하기' : '구글로 로그인하고 연결하기', nextId: 'jGo', skip: '취소', skipId: 'jCancel', html: `<h1 class="q" style="font-size:23px">초대받은 가계부를 연결할까요?</h1>
      <div class="opts" style="margin-top:20px"><div class="opt" style="cursor:default"><span><b>보낸 사람</b><small id="jFrom">${esc(jn.from || '알 수 없음')}</small></span></div>
      <div class="opt" style="cursor:default"><span><b>가계부</b><small id="jCount">시트 ${jn.ids.length}개 · 조회 · 수정</small></span></div>
      ${S.guser ? `<div class="opt" style="cursor:default"><span><b>내 계정</b><small id="jMe">${esc(S.guser)}</small></span></div>` : ''}</div>`});
    ROOT.querySelector('#jCancel').onclick = () => { jn.ids = []; rtxBack(); };
    ROOT.querySelector('#jGo').onclick = () => joinGo(() => paint(ROOT));
  };
  const top = joinTop(); if (top){ paint(top.el); return; }
  rtxOpen('setup', ROOT => { paint(ROOT); });
}
async function joinGo(repaint){
  if (!jn.ids.length) return;
  if (!(await leaveLocalOk())) return;
  if (!S.guser){
    if (!NATIVE){ LS.set('pjoin', jn); return gLogin('join'); }
    try { await nativeLogin(); } catch(e){ if (!e.canceled) toast(uerr(e)); return; }
    repaint?.();
  }
  await sharePick(jn.ids);
}
// 연결을 마쳤을 때: 같은 가계부가 연결됐어요
function joinDone(){
  const build = ROOT => { ROOT.innerHTML = obPage({bar: null, next: '시작하기', nextId: 'jDone', html: `<h1 class="q">같은 가계부가<br>연결됐어요</h1>
    <div class="intro"><div><em>✓</em><span>보낸 사람과 같은 시트를 함께 써요.</span></div><div><em>✓</em><span>한 사람이 입력하면 다른 사람 휴대폰에도 보여요.</span></div></div>`});
    ROOT.querySelector('#jDone').onclick = () => { rtxBack(); go('home'); }; };
  if (joinTop()) rtxReplace('setup', build); else rtxOpen('setup', build);
}
async function sharePick(ids){
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const q = new URLSearchParams({file: ids.join(','), nonce, hint: S.guser});
  if (!NATIVE){ LS.set('pnonce', nonce); LS.set('pcode', jn.code); q.set('return', location.origin + location.pathname); location.href = gServer() + '/auth/pick-start?' + q; return; }
  q.set('return', `${APP_SCHEME}://picked`);
  try {
    const back = await nativeAuthSession(gServer() + '/auth/pick-start?' + q, 'picked');
    const h = new URLSearchParams(String(back).split('#')[1] || '');
    if (h.get('alv_nonce') !== nonce) throw new Error('이 기기에서 시작한 요청이 아니에요. 다시 시도해 주세요');
    if (h.has('alv_err')) throw new Error(['access_denied', 'denied', 'none'].includes(h.get('alv_err')) ? '시트를 고르지 않았어요' : '시트를 연결하지 못했어요 (' + h.get('alv_err') + ')');
    await shareFinish(shareIds(h.get('alv_picked')), jn.code);
  } catch(e){ if (!e.canceled) toast(uerr(e)); }
}
function shareReturn(h){   // 웹: 구글에서 돌아왔을 때 (gReturn에서 불러요)
  history.replaceState(null, '', location.pathname + location.search);
  const nonce = LS.get('pnonce', null); LS.del('pnonce');
  if (h.get('alv_nonce') !== nonce){ toast('이 기기에서 시작한 요청이 아니라서 무시했어요'); return null; }
  if (h.has('alv_err')){ toast('시트를 연결하지 못했어요 (' + h.get('alv_err') + ')'); return null; }
  return 'joined:' + shareIds(h.get('alv_picked')).join(',');
}
async function shareFinish(ids, code){
  if (!ids.length) return toast('고른 시트가 없어요');
  busy('시트를 연결하는 중이에요');
  try {
    const tok = await gToken(true), found = [];
    await shareInitTag();
    for (const id of ids){
      try { const j = await (await drive(`${encodeURIComponent(id)}?fields=id,name,mimeType,trashed,appProperties`, {cache: 'no-store'}, tok)).json();
        if (j.id && !j.trashed && j.mimeType === MIME_SHEET) found.push({id: j.id, name: String(j.name || '').slice(0, 200), mime: j.mimeType, ok: !!code && (j.appProperties || {})['i.' + code] === MY_TAG}); }
      catch(e){ console.warn('join read', id, e?.message); }
    }
    busy();
    const used = () => code && LS.set('usedcodes', [...(LS.get('usedcodes', []) || []), code].slice(-50));   // 이 기기에서 쓴 링크 (다시 열면 바로 만료 안내)
    if (!found.length) return ask('이 계정으로는 열 수 없는 초대 링크예요.', {ok: '확인', cancel: ''});
    const docs = found.filter(d => d.ok).map(({ok, ...d}) => d);
    if (!docs.length){ used(); if (joinTop()) rtxBack(); return ask(EXPIRED, {ok: '확인', cancel: ''}); }
    const quiet = jn.quiet; jn.quiet = false;
    const n = gAdd(docs); jn.ids = [];
    if (n) await syncGoogle(true, true); else toast('이미 연결된 시트예요');
    // 실제로 연결된 시트에만 '연결됨' 표시를 남겨요 (같은 연도 시트 변경을 취소했으면 남기지 않아요)
    const kept = docs.filter(d => S.gfiles.some(f => f.id === d.id));
    if (!kept.length){ used(); await codeBurn(docs, code, tok); return; }   // 12/3: 같은 연도 시트 변경을 취소해도 링크는 한 번 열면 끝 (다시 초대받아야 해요)
    used();
    Share.setJoined([...Share.joinedIds(), ...kept.map(d => d.id)]);   // 내가 공유받은 시트
    if (quiet){ const y = S.gfiles.find(f => f.id === kept[0].id)?.year; toast(y ? `${y}년 가계부를 연결했어요` : '가계부를 연결했어요'); if (typeof nyJoined === 'function') nyJoined(kept.map(d => d.id), tok); render(); }
    else joinDone();
    const props = {['j.' + MY_TAG]: '1'};   // 연결됨 표시
    if (!shareNames()[MY_TAG]) props['n.' + MY_TAG] = S.guser.split('@')[0];
    await setProps(kept, props, tok);
    await codeBurn(docs, code, tok);   // 쓴 초대 코드 지우기 (일회용 · 같은 사람도 다른 기기에서 다시 못 써요)
    shareLoadNames(tok);
  } catch(e){ busy(); toast(uerr(e) || '시트를 연결하지 못했어요'); }
}

// 앱: https://alllever.app/join#… (유니버설 링크·앱 링크) 또는 com.alllever.asset://join#… 으로 열렸을 때
if (NATIVE){
  const isJoin = u => /^https:\/\/alllever\.app\/join\b/.test(u) || u.startsWith(`${APP_SCHEME}://join`);
  const App = nativePlugin('App');
  App?.addListener('appUrlOpen', e => { const u = String(e.url || ''); if (isJoin(u)) joinOpen(u); });
  App?.getLaunchUrl?.().then(r => { const u = String(r?.url || ''); if (isJoin(u)) setTimeout(() => joinOpen(u), 300); }).catch(() => {});
}
shareInitTag();
