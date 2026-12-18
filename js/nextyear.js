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
let nyBusy = false, nyForce = 0;   // nyForce: 12월 달력 카드로 직접 만드는 연도(날짜와 상관없이, 12/4)
const nyOwn = () => S.gfiles.filter(f => f.year && f.mime === MIME_SHEET && !f.gone && !f.newer && !f.ro && !isJoinedFile(f.id) && f.kind !== 'p');
// 만들 연도: [올해(작년 시트만 있을 때), 내년(10월부터)] 중 아직 연결 안 된 것, 바로 앞 연도의 내 시트가 있어야 해요
function nyTargets(now = new Date()){
  const cy = now.getFullYear(), have = y => S.gfiles.some(f => f.year === y), own = y => nyOwn().some(f => f.year === y);
  const out = [];
  if (!have(cy) && own(cy - 1)) out.push(cy);
  if (now.getMonth() + 1 >= NY_MONTH && !have(cy + 1) && (own(cy) || out.includes(cy))) out.push(cy + 1);
  if (nyForce && !out.includes(nyForce) && !have(nyForce) && own(nyForce - 1)) out.push(nyForce);
  return out;
}
// 개인 시트(personal.js) 다음 해: 작년 개인 시트가 있고, 그해 공유 시트는 있는데 개인 시트가 아직 없을 때 (공유받은 사람도 자기 개인 시트는 직접 만들어요)
function pyTargets(now = new Date()){
  const cy = now.getFullYear(), ys = [cy, ...(now.getMonth() + 1 >= NY_MONTH ? [cy + 1] : [])];
  if (!S.shareOn) return [];   // 개인 시트는 공유 중일 때만 (personal.js)
  if (nyForce && !ys.includes(nyForce)) ys.push(nyForce);
  return ys.filter(y => S.gfiles.some(f => f.kind === 'p' && f.year === y - 1 && !f.gone && !f.ro) && !gfileOf(y, 'p') && gfileOf(y));
}
async function nyProps(id, tok){ try { return (await (await drive(`${encodeURIComponent(id)}?fields=appProperties,trashed`, {cache: 'no-store'}, tok)).json()); } catch(e){ return null; } }
// 동기화가 끝난 뒤 뒤에서 불러요 (로그인 창은 띄우지 않아요)
async function nextYearAuto(){
  nyCheckInv();
  if (nyBusy || !S.isGoogle || !navigator.onLine || typeof gReady === 'function' && !gReady()) return;
  if (typeof upBusy !== 'undefined' && upBusy) return;   // 시트를 새 양식으로 옮기는 중이면 다음 동기화 때 (옮기는 시트를 건드리지 않게)
  const todo = nyOwn().length ? nyTargets() : [], ptodo = pyTargets(); if (!todo.length && !ptodo.length) return;
  const tries = LS.get('nyTry', {}) || {};
  if (todo.every(y => Date.now() - (tries[y] || 0) < NY_RETRY) && ptodo.every(y => Date.now() - (tries['p' + y] || 0) < NY_RETRY)) return;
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
      if (S.years?.[y] && S.years?.[y - 1]){ nyCarry(y); await nyFlush(); }   // 분류·예산·반복 거래를 시트에 다 쓴 뒤에 끝나요(12/4: 로딩이 먼저 풀려 반복 거래가 한동안 비어 보였어요)
      const mates = await nyShare(src, f, y, tok);
      toast(mates.length ? `${y}년 시트를 만들고 ${mates.join(', ')}님과 공유했어요` : `${y}년 시트를 만들었어요`);
    }
    // 개인 시트도 다음 해 것을 만들어요(그해 공유 시트가 생긴 뒤). 내 다른 기기가 만들었으면 연결만
    for (const y of pyTargets()){
      if (Date.now() - (tries['p' + y] || 0) < NY_RETRY) continue;
      tries['p' + y] = Date.now(); LS.set('nyTry', tries);
      const pv = S.gfiles.find(f => f.kind === 'p' && f.year === y - 1 && !f.gone && !f.ro); if (!pv) continue;
      const sp = await nyProps(pv.id, tok), made = sp?.appProperties?.['nx.' + y];
      if (made && FILE_ID.test(made)){ const j = await nyProps(made, tok); if (j && !j.trashed){ gAdd([{id: made, name: `가계부_${y}_개인`, mime: MIME_SHEET, kind: 'p'}]); await syncGoogle(false); continue; } }
      const {f} = await gMakeSheet(y, tok, `가계부_${y}_개인`, 'template-personal.xlsx');
      await setProps([pv], {['nx.' + y]: f.id}, tok);
      gAdd([{id: f.id, name: f.name, mime: f.mimeType, kind: 'p'}]);
      await syncGoogle(false);
      if (S.yAll?.[y] && S.yAll?.[y - 1]){ nyCarry(y, 'p'); await nyFlush(); }
    }
  } catch(e){ console.warn('next year', e?.message); }
  finally { nyBusy = false; }
}
// 옮긴 내용(대기열)을 시트에 다 쓰고, 반복 거래(그 해 앞날짜 거래)까지 넣어 쓴 뒤에 돌아와요. 오래 걸려도 1분까지
async function nyFlush(){ const t0 = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms));
  const drain = async () => { while (Date.now() - t0 < 60000 && navigator.onLine){ while (flushing && Date.now() - t0 < 60000) await wait(250); await flushQueue(false); if (!S.queue.some(o => !o.err && !o.conflict)) return; await wait(400); } };
  await drain(); if (typeof applyReps === 'function') applyReps(); await drain(); }
// 작년 시트의 분류·예산·반복 거래(마지막 달 기준)와 자산 항목 이름을 새 시트로 옮겨요 (저장은 대기열로)
function nyCarry(y, side = 's'){   // side 'p' = 개인 시트 쪽만 (personal.js)
  const A = partModel(S.yAll[y - 1], side === 'p'), B = partModel(S.yAll[y], side === 'p');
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
  // 반복 거래: 마지막 달 목록(매달·기간)은 규칙대로 달을 골라 넣고, 매년 반복은 올해 어느 달에 있든 같은 달에 넣어요 (12/4 meta.js rr)
  const okR = r => r.amt != null && src.some(i => i.kind === r.kind && i.name === r.name);
  const reps = (A.reps?.[lastM] || []).filter(r => okR(r) && repRule(y - 1, r).t !== 'y'), yearly = new Map();
  for (const mm of months) for (const r of A.reps?.[mm] || []) if (okR(r) && repRule(y - 1, r).t === 'y') yearly.set(repId(r), r);
  if (B.txMode && (reps.length || yearly.size)) for (const m of months){
    const L = [...reps, ...yearly.values()].filter(r => rrMonths(repRule(y - 1, r), y).includes(m));
    if (L.length || reps.length) ops.push({t: 'reps', y, m, src: side, reps: L.map(r => ({...r}))}); }
  for (const r of [...reps, ...yearly.values()]){ const R = repRule(y - 1, r); if (R.t !== 'm' && rrMonths(R, y).length) setRepRule(y, r, R);
    const lk = typeof repLinkGet === 'function' ? repLinkGet(y - 1, r) : null; if (lk && S.years?.[y]){ metaOf(y).rl[rrKey(r)] = lk; metaSave(y); } }   // 12/7: 자산 연결도 다음 해로
  const aKey2 = a => a.big + '|' + a.mid + '|' + a.small, srcA = (A.assets || []).filter(a => !(typeof isHidA === 'function' && isHidA(y - 1, a))), tgtA = B.assets || [];
  if (srcA.length){
    for (const a of tgtA) if (!srcA.some(x => aKey2(x) === aKey2(a))) ops.push({t: 'delA', y, big: a.big, mid: a.mid, small: a.small, idx: 0});
    for (const a of srcA) if (!tgtA.some(x => aKey2(x) === aKey2(a))) ops.push({t: 'addA', y, big: a.big, mid: a.mid, small: a.small});
    for (const a of srcA) if (a.hold && typeof holdPlain === 'function') ops.push({t: 'hold', y, big: a.big, mid: a.mid, small: a.small, idx: 0, hold: holdPlain(a.hold)});   // 12/18 보유 종목
  }
  ops.forEach(o => o.ny = 1);   // 새 시트로 옮기는 변경은 그다음 해로 다시 따라가지 않게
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
  if (nyChecking || !S.isGoogle || !joined.length || (mo < NY_MONTH && mo > 3) || Date.now() - (LS.get('nyChk', 0) || 0) < 30 * 60 * 1000) return;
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
  if (!S.isGoogle) return '';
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

/* ───────── 다음 해 시트가 이미 있을 때 올해 바꾼 구성을 다음 해에도 맞추기 ─────────
   다음 해 시트는 10월에 미리 만들어져서, 11·12월에 바꾼 분류·반복 거래·자산 항목이 다음 해에 빠지는 일이 생겨요.
   올해(y)에 구성을 바꾸면 다음 해(y+1)를 고칠 수 있을 때 같은 변경을 덧붙여요. 금액·거래 내역·예산 금액은 건드리지 않아요.
   - 항목 추가·이름 바꾸기, 자산 항목 추가·이름 바꾸기: 다음 해에 없으면 추가, 옛 이름만 있으면 바꾸기
   - 항목·자산 삭제: 다음 해에 기록(거래·잔액)이 없을 때만 지워요 (있으면 숨김 표시만 따라가요)
   - 세부분류·반복 거래: 12월 기준으로 더해지거나 빠진 것만 다음 해 모든 달에 반영해요 */
const NY_MIRROR = new Set(['addB', 'renB', 'delB', 'cat', 'reps', 'addA', 'renA', 'delA', 'hold']);
const nyNextOk = y => !!(y && S.years?.[y + 1] && canEdit(y + 1));
const ny12 = Array.from({length: 12}, (_, i) => i + 1);
function nyMirror1(op, A, B, y1){
  const out = [], has = (m, k, n) => !!findBudget(B, m, k, n, 0), hasAny = (k, n) => ny12.some(m => has(m, k, n));
  if (op.t === 'addB'){ if (!hasAny(op.kind, op.name)) out.push({t: 'addB', y: y1, kind: op.kind, name: op.name, months: ny12}); }
  else if (op.t === 'renB'){ const ms = ny12.filter(m => has(m, op.kind, op.name) && !has(m, op.kind, op.to)); if (ms.length) out.push({t: 'renB', y: y1, kind: op.kind, name: op.name, to: op.to, months: ms}); }
  else if (op.t === 'delB'){ const used = Object.values(B.tx || {}).some(L => (L || []).some(t => t.kind === op.kind && t.name === op.name)) || ny12.some(m => findBudget(B, m, op.kind, op.name, 0)?.filled);
    const ms = ny12.filter(m => has(m, op.kind, op.name)); if (!used && ms.length) out.push({t: 'delB', y: y1, kind: op.kind, name: op.name, months: ms}); }
  else if (op.t === 'cat' && op.m === 12){
    const old = findBudget(A, 12, op.kind, op.name, 0)?.subs || [], add = op.subs.filter(s => !old.includes(s)), rm = old.filter(s => !op.subs.includes(s));
    if (add.length || rm.length) for (const m of ny12){ const f = findBudget(B, m, op.kind, op.name, 0); if (!f) continue;
      const cur = f.subs || [], s2 = [...cur.filter(s => !rm.includes(s)), ...add.filter(s => !cur.includes(s))];
      if (s2.join('|') !== cur.join('|')) out.push({t: 'cat', y: y1, m, kind: op.kind, name: op.name, subs: s2, bud: f.bud ?? null}); } }
  else if (op.t === 'reps' && op.m === 12){
    const J = r => JSON.stringify([r.day, r.kind, r.name, r.sub || '', r.amt, r.pay || '', r.memo || '']);
    const old = A.reps?.[12] || [], oJ = new Set(old.map(J)), nJ = new Set(op.reps.map(J));
    const added = op.reps.filter(r => !oJ.has(J(r))), gone = new Set(old.filter(r => !nJ.has(J(r))).map(repId));
    if (added.length || gone.size){ const now = new Date(), addIds = new Set(added.map(repId));
      // 12/4: 기간·매년 규칙이 있는 반복은 규칙에 맞는 달에만 (없으면 매달)
      for (const m of ny12){ const L = B.reps?.[m] || [], L2 = [...L.filter(r => !gone.has(repId(r)) && !addIds.has(repId(r))), ...added.filter(r => rrMonths(repRule(y1 - 1, r), y1).includes(m)).map(r => ({...r}))];
        if (JSON.stringify(L2) !== JSON.stringify(L)) out.push({t: 'reps', y: y1, m, reps: L2});
        // 바뀌거나 그만둔 반복으로 미리 넣어 둔 앞날짜 거래는 지워요 (바뀐 내용으로 다시 들어가요)
        for (const t of B.tx?.[m] || []) if ((gone.has(t.id) || addIds.has(t.id)) && !t.skip && new Date(y1, m - 1, t.d) > now) out.push({t: 'tx', y: y1, m, act: 'del', tx: {id: t.id}}); }
      // 12/4: 바뀐 반복은 앞으로 올 달의 '넣은 달' 표시를 지워 다시 넣게 해요 (meta.js ra)
      const fut = ny12.filter(m => new Date(y1, m, 0) > now).reduce((b, m) => b | (1 << (m - 1)), 0);
      if (typeof raSet === 'function') for (const r of added) raSet(y1, r, raGet(y1, r) & ~fut); } }
  else if (op.t === 'addA'){ if (!findAsset(B, op.big, op.mid, op.small)) out.push({t: 'addA', y: y1, big: op.big, mid: op.mid, small: op.small}); }
  else if (op.t === 'renA'){ if (findAsset(B, op.big, op.mid, op.small, 0) && !findAsset(B, op.big, op.to.mid, op.to.small)) out.push({t: 'renA', y: y1, big: op.big, mid: op.mid, small: op.small, idx: 0, to: {...op.to}}); }
  else if (op.t === 'hold'){ if (findAsset(B, op.big, op.mid, op.small, 0)) out.push({t: 'hold', y: y1, big: op.big, mid: op.mid, small: op.small, idx: 0, hold: op.hold}); }   // 12/18 보유 종목도 다음 해 시트로
  else if (op.t === 'delA'){ const a = findAsset(B, op.big, op.mid, op.small, 0); if (a && a.v.every(v => v == null || v === 0)) out.push({t: 'delA', y: y1, big: op.big, mid: op.mid, small: op.small, idx: 0}); }
  return out;
}
// commit에서 불러요: 원래 변경 + 다음 해에 맞출 변경 (같은 변경 안에서 순서대로 계산하려고 복사본에 적용해 가며 만들어요)
function nyMirrorOps(ops){
  if (!ops.some(o => NY_MIRROR.has(o.t) && !o.ny && nyNextOk(o.y))) return ops;
  const out = [], C = {}, cp = y => C[y] || (C[y] = S.years?.[y] ? JSON.parse(JSON.stringify(S.years[y])) : null);
  for (const op of ops){
    out.push(op);
    if (op.ny || !NY_MIRROR.has(op.t) || !nyNextOk(op.y)){ if (C[op.y]) applyOp(C, op); continue; }
    // 12/4: 다음 해에 옮긴 작업을 그다음 해(이미 만든 시트)에도 이어서 옮겨요 — 반복 거래를 지우면 2027년만 지워지고 2028년엔 남았어요
    const chain = (o, d) => { const A = cp(o.y), B = cp(o.y + 1), M = d < 20 && A && B && nyNextOk(o.y) ? nyMirror1(o, A, B, o.y + 1) : [];
      applyOp(C, o); if (d) out.push(o);
      for (const m of M){ m.ny = 1; chain(m, d + 1); } };
    chain(op, 0);
  }
  return out;
}

// 12/1: 12월 달력에서 다음 해 시트가 없으면(연결을 풀었거나 아직 못 만들었을 때) 달력 위에 작은 카드로 알려요.
// 내가 만든·고른 시트일 때만(공유받은 사람은 주인이 만든 시트를 '연결하기' 카드로 받아요)
// 12/4: 날짜와 상관없이 어느 해든 12월을 보면 보여요(2026년에 2027년 12월을 보면 2028년 만들기). 기기 저장도 같아요
const nyCanMake = y1 => S.isGoogle ? !S.gfiles.some(f => f.year === y1) && nyOwn().some(f => f.year === y1 - 1)
  : S.isLocal && !S.years?.[y1] && !!S.years?.[y1 - 1];
function nyCalCard(y, m){
  if (m !== 12 || y + 1 > new Date().getFullYear() + 5 || !nyCanMake(y + 1)) return '';
  return `<section class="card nycard sm"><div><b>${y + 1}년 가계부가 없어요</b></div><button class="btn" data-act="nyMake" data-y="${y + 1}">만들기</button></section>`;
}
// 카드의 '만들기': 6시간 기다리지 않고 바로 만들어요(내 다른 기기가 이미 만든 시트가 있으면 그 시트를 연결)
async function nyMakeNow(y){
  if (!S.isGoogle){ if (S.isLocal && nyCanMake(y)) await addLocalYear(y); return; }
  if (nyBusy) return toast('시트를 만드는 중이에요');
  let tok; try { tok = await gToken(true); } catch(e){ return toast(uerr(e)); }
  if (!tok) return;
  const t = LS.get('nyTry', {}) || {}; delete t[y]; LS.set('nyTry', t);
  busy(`${y}년 시트를 만드는 중이에요`);
  nyForce = y;
  try { await nextYearAuto(); } finally { nyForce = 0; busy(); }
  if (!S.gfiles.some(f => f.year === y)) toast(`${y}년 시트를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요`);
  render();
}

/* ───────── 다음 해 시트 빈자리 채우기 (12/1) ─────────
   '다음 해에도 맞추기'(nyMirrorOps)는 1.0.63부터라, 그 전에 올해 추가한 항목(예: 자산 GOLD)은 다음 해 시트에 빠져 있을 수 있어요.
   앱을 연 뒤(동기화가 끝나고) 올해·다음 해 시트가 둘 다 있으면, 올해에만 있는 가계부 항목·자산 항목을 다음 해에 '추가만' 해요.
   - 해마다 한 번만 해요('nyFill'). 그 뒤 바뀌는 구성은 nyMirrorOps가 따라가고, 다음 해에서만 지운 항목을 되살리지 않게요.
   - 숨긴 항목(올해·다음 해)은 넣지 않아요. 금액·거래·예산은 건드리지 않아요. 개인 시트 항목은 다음 해 개인 시트가 있을 때만. */
function nyFillOps(y){
  const A = S.yAll?.[y], B = S.yAll?.[y + 1]; if (!A || !B) return [];
  const ops = [], months = Array.from({length: 12}, (_, i) => i + 1), hid = (fn, ...a) => typeof fn === 'function' && fn(...a);
  const lastM = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].find(m => (A.budget?.[m] || []).length) || 12;
  for (const i of A.budget?.[lastM] || []){
    if (hid(isHidB, y, i.kind, i.name) || hid(isHidB, y + 1, i.kind, i.name)) continue;
    if (months.some(m => findBudget(B, m, i.kind, i.name, 0)) || ops.some(o => o.t === 'addB' && o.kind === i.kind && o.name === i.name)) continue;
    ops.push({t: 'addB', y: y + 1, kind: i.kind, name: i.name, months});
  }
  for (const a of A.assets || []){
    if (!(a.v || []).some(v => v != null && v !== 0)) continue;   // 그해 한 번도 금액이 없던 자산(빈 템플릿 줄)은 옮기지 않아요 (12/2)
    if (hid(isHidA, y, a) || hid(isHidA, y + 1, a) || findAsset(B, a.big, a.mid, a.small)) continue;
    if (ops.some(o => o.t === 'addA' && o.big === a.big && o.mid === a.mid && o.small === a.small)) continue;
    ops.push({t: 'addA', y: y + 1, big: a.big, mid: a.mid, small: a.small});
  }
  return ops.filter(o => opSrc(o) !== 'p' || gfileOf(y + 1, 'p')).map(o => ({...o, ny: 1}));
}
function nyFillAuto(){
  if (!S.isGoogle || !S.yAll) return [];
  const done = LS.get('nyFill', {}) || {}, out = [];
  for (const y of Object.keys(S.yAll).map(Number).sort()){
    if (done[y] || !nyNextOk(y)) continue;
    out.push(...nyFillOps(y)); done[y] = Date.now();
  }
  LS.set('nyFill', done);
  if (out.length) commit(out, true);
  return out;
}
