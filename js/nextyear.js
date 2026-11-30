/* ───────── 다음 연도 시트 자동 준비 ─────────
   - 시트 주인(내가 만든·고른 시트, 공유받은 시트 아님): 10월부터(10월이 지났으면 바로) 다음 연도 시트가 없으면
     템플릿으로 만들어요. 1월에 올해 시트가 없고 작년 시트가 있으면 올해 시트도 만들어요.
     이어받는 것: 가계부 분류(구분·항목·세부분류·예산)·반복 거래(12월 기준), 자산 항목 이름. 금액·거래 내역은 안 옮겨요.
   - 같은 사람과 계속 함께 쓰기: 작년(지금) 시트에 공유된 사람에게 같은 권한(조회·수정 / 조회)으로 새 시트를 공유해요.
     새 시트에 그 사람 몫의 일회용 코드('i.<코드>' = 그 사람 표시)를 적고, 지금 시트에 'x.<그 사람 표시>' = '연도|시트id|코드|내 표시'를 남겨요.
   - 공유받은 사람: 동기화 때 지금 시트에서 'x.<내 표시>'를 보면 홈에 '연결하기' 카드를 보여줘요.
     누르면 초대 링크와 같은 흐름(구글 선택 창에서 그 시트만 보여 주기 → 코드 확인)으로 연결해요.
   - 내 다른 기기와 겹치지 않게: 만들면 지금 시트에 'nx.<연도>' = 새 시트 id를 남기고, 다른 기기는 새로 만들지 않고 그 시트를 연결해요.
   - 앱 전용 속성(appProperties) 값은 함께 쓰는 사람이 바꿀 수 있어서, 읽을 때 모양을 검사하고 화면에는 글자로만 보여요. */
const NY_MONTH = 10;   // 이 달부터 다음 연도 시트를 준비해요
const NY_RETRY = 6 * 3600 * 1000;
const NY_VAL = /^(\d{4})\|([\w-]{10,200})\|([A-Za-z0-9_-]{16,64})\|([A-Za-z0-9]{6})$/;
let nyBusy = false;
const nyOwn = () => S.gfiles.filter(f => f.year && f.mime === MIME_SHEET && !f.gone && !f.newer && !f.ro && !isJoinedFile(f.id));
// 만들 연도: [올해(작년 시트만 있을 때), 내년(10월부터)] 중 아직 연결 안 된 것, 바로 앞 연도의 내 시트가 있어야 해요
function nyTargets(now = new Date()){
  const cy = now.getFullYear(), have = y => S.gfiles.some(f => f.year === y), own = y => nyOwn().some(f => f.year === y);
  const out = [];
  if (!have(cy) && own(cy - 1)) out.push(cy);
  if (now.getMonth() + 1 >= NY_MONTH && !have(cy + 1) && (own(cy) || out.includes(cy))) out.push(cy + 1);
  return out;
}
async function nyProps(id, tok){ try { return (await (await drive(`${encodeURIComponent(id)}?fields=appProperties,trashed`, {cache: 'no-store'}, tok)).json()); } catch(e){ return null; } }
// 동기화가 끝난 뒤 뒤에서 불러요 (로그인 창은 띄우지 않아요)
async function nextYearAuto(){
  nyCheckInv();
  if (nyBusy || S.meta.source !== 'google' || !navigator.onLine || !nyOwn().length || typeof gReady === 'function' && !gReady()) return;
  const todo = nyTargets(); if (!todo.length) return;
  const tries = LS.get('nyTry', {}) || {};
  if (todo.every(y => Date.now() - (tries[y] || 0) < NY_RETRY)) return;
  nyBusy = true;
  try {
    const tok = await gToken(false); if (!tok) return;
    await shareInitTag();
    for (const y of todo){
      if (Date.now() - (tries[y] || 0) < NY_RETRY) continue;
      tries[y] = Date.now(); LS.set('nyTry', tries);
      const src = nyOwn().filter(f => f.year === y - 1)[0]; if (!src) continue;
      // 내 다른 기기가 이미 만들었으면 그 시트를 연결만 해요
      const sp = await nyProps(src.id, tok), made = sp?.appProperties?.['nx.' + y];
      if (made && FILE_ID.test(made)){
        const j = await nyProps(made, tok);
        if (j && !j.trashed){ gAdd([{id: made, name: `가계부_${y}`, mime: MIME_SHEET}]); await syncGoogle(false); continue; }
      }
      const {f} = await gMakeSheet(y, tok);
      await setProps([src], {['nx.' + y]: f.id}, tok);
      gAdd([{id: f.id, name: f.name, mime: f.mimeType}]);
      await syncGoogle(false);
      if (S.years?.[y] && S.years?.[y - 1]) nyCarry(y);
      const mates = await nyShare(src, f, y, tok);
      toast(mates.length ? `${y}년 시트를 만들고 ${mates.join(', ')}님과 공유했어요` : `${y}년 시트를 만들었어요`);
    }
  } catch(e){ console.warn('next year', e?.message); }
  finally { nyBusy = false; }
}
// 작년 시트의 분류·예산·반복 거래(마지막 달 기준)와 자산 항목 이름을 새 시트로 옮겨요 (저장은 대기열로)
function nyCarry(y){
  const A = S.years[y - 1], B = S.years[y];
  const lastM = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].find(m => (A.budget[m] || []).length) || 12;
  const src = (A.budget[lastM] || []).filter(i => !(typeof isHidB === 'function' && isHidB(y - 1, i.kind, i.name))), tgt = B.budget[1] || [], months = Array.from({length: 12}, (_, i) => i + 1);
  const has = (L, i) => L.some(x => x.kind === i.kind && x.name === i.name);
  const ops = [];
  if (src.length){
    for (const i of tgt) if (!has(src, i)) ops.push({t: 'delB', y, kind: i.kind, name: i.name, months});
    for (const i of src) if (!has(tgt, i)) ops.push({t: 'addB', y, kind: i.kind, name: i.name, months});
    if (B.txMode) for (const i of src) if ((i.subs || []).length || i.bud != null)
      for (const m of months) ops.push({t: 'cat', y, m, kind: i.kind, name: i.name, subs: [...(i.subs || [])], bud: i.bud ?? null});
  }
  const reps = (A.reps?.[lastM] || []).filter(r => r.amt != null && src.some(i => i.kind === r.kind && i.name === r.name));
  if (B.txMode && reps.length) for (const m of months) ops.push({t: 'reps', y, m, reps: reps.map(r => ({...r}))});
  const aKey2 = a => a.big + '|' + a.mid + '|' + a.small, srcA = (A.assets || []).filter(a => !(typeof isHidA === 'function' && isHidA(y - 1, a))), tgtA = B.assets || [];
  if (srcA.length){
    for (const a of tgtA) if (!srcA.some(x => aKey2(x) === aKey2(a))) ops.push({t: 'delA', y, big: a.big, mid: a.mid, small: a.small, idx: 0});
    for (const a of srcA) if (!tgtA.some(x => aKey2(x) === aKey2(a))) ops.push({t: 'addA', y, big: a.big, mid: a.mid, small: a.small});
  }
  if (ops.length) commit(ops, true);
  return ops;
}
// 지금 시트에 공유된 사람에게 같은 권한으로 새 시트를 공유하고, 그 사람 앱이 찾을 수 있게 표시를 남겨요 → 이름 목록
async function nyShare(src, f, y, tok){
  let perms = [];
  try { perms = (await (await drive(`${encodeURIComponent(src.id)}/permissions?fields=permissions(type,role,emailAddress)`, {cache: 'no-store'}, tok)).json()).permissions || []; } catch(e){ return []; }
  const me = String(S.guser || '').toLowerCase();
  const people = perms.filter(p => p.type === 'user' && p.emailAddress && p.emailAddress.toLowerCase() !== me && ['writer', 'commenter', 'reader'].includes(p.role));
  if (!people.length) return [];
  const names = shareNames(), done = [], newProps = {}, srcProps = {};
  for (const [k, v] of Object.entries((await nyProps(src.id, tok))?.appProperties || {})) if (k.startsWith('n.')) newProps[k] = v;   // 이름표도 이어서
  for (const p of people){
    const email = p.emailAddress.toLowerCase(), tag = await tagOf(email), code = b64url(crypto.getRandomValues(new Uint8Array(18)));
    const q = new URLSearchParams({sendNotificationEmail: 'true', fields: 'id', emailMessage: `${y}년 머니머슬 가계부를 공유했어요. 머니머슬 앱 홈에서 연결하기를 눌러 주세요.`});
    try { await drive(`${encodeURIComponent(f.id)}/permissions?` + q, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'user', role: p.role, emailAddress: email})}, tok); }
    catch(e){ console.warn('ny share', e?.message); continue; }
    newProps['i.' + code] = tag; srcProps['x.' + tag] = `${y}|${f.id}|${code}|${MY_TAG}`;
    done.push(names[tag] || email.split('@')[0]);
  }
  if (done.length){ await setProps([f], newProps, tok); await setProps([src], srcProps, tok); }
  return done;
}

/* ───── 공유받은 사람: 홈 '연결하기' 카드 ───── */
// shareLoadNames가 읽은 앱 전용 속성에서 나에게 온 다음 연도 시트를 찾아요
function nyFound(props){
  if (!MY_TAG) return;
  const v = props?.['x.' + MY_TAG], m = NY_VAL.exec(String(v || '')); if (!m) return;
  const y = +m[1]; if (!(y >= 2000 && y <= 2100)) return;
  const list = (LS.get('nyInv', []) || []).filter(x => x.id !== m[2] && x.y !== y);
  list.push({y, id: m[2], code: m[3], from: m[4]}); LS.set('nyInv', list.slice(-5));
}
// 공유받은 시트에서 '연결하기' 표시 찾기: 10월~3월에만, 30분에 한 번
let nyChecking = false;
async function nyCheckInv(now = new Date()){
  const mo = now.getMonth() + 1, joined = shareSheets().filter(f => isJoinedFile(f.id));
  if (nyChecking || S.meta.source !== 'google' || !joined.length || (mo < NY_MONTH && mo > 3) || Date.now() - (LS.get('nyChk', 0) || 0) < 30 * 60 * 1000) return;
  nyChecking = true;
  try {
    const tok = await gToken(false); if (!tok) return;
    await shareInitTag(); LS.set('nyChk', Date.now());
    const before = JSON.stringify(nyPending());
    for (const f of joined){ const j = await nyProps(f.id, tok); if (j) nyFound(j.appProperties); }
    if (JSON.stringify(nyPending()) !== before && S.tab === 'home') render();
  } catch(e){} finally { nyChecking = false; }
}
const nyPending = () => (LS.get('nyInv', []) || []).filter(x => !S.gfiles.some(f => f.id === x.id || f.year === x.y));
function nyCard(){
  if (S.meta.source !== 'google') return '';
  const x = nyPending()[0]; if (!x) return '';
  const who = cleanName(shareNames()[x.from]) || '함께 쓰는 사람';
  return `<section class="card nycard"><div><b>${esc(who)}님이 ${x.y}년 가계부를 공유했어요</b><small>가계부_${x.y}</small></div>
    <button class="btn" data-act="nyJoin" data-id="${esc(x.id)}">연결하기</button></section>`;
}
async function nyJoin(id){
  const x = nyPending().find(v => v.id === id); if (!x) return;
  jn.ids = [x.id]; jn.code = x.code; jn.from = cleanName(shareNames()[x.from]); jn.quiet = true;
  await joinGo();
}
// 연결을 마치면 지금 시트의 내 표시를 지워요 (카드가 다시 뜨지 않게)
async function nyJoined(ids, tok){
  const inv = LS.get('nyInv', []) || [], hit = inv.filter(x => ids.includes(x.id)); if (!hit.length) return;
  LS.set('nyInv', inv.filter(x => !ids.includes(x.id)));
  const old = shareSheets().filter(f => isJoinedFile(f.id) && !ids.includes(f.id));
  await setProps(old, {['x.' + MY_TAG]: null}, tok);
}
