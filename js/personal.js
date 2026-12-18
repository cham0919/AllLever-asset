/* ───────── 개인 시트 (공유 중일 때) ─────────
   - 공유 시트는 함께 쓰고, 개인 비상금·개인 계좌·개인 지출은 내 드라이브의 개인 시트('가계부_2026_개인')에 따로 적어요.
     개인 시트는 공유하지 않는 별도 파일이라 상대는 볼 수 없어요. 합치기는 이 앱 안에서만 해요.
   - 화면 데이터(S.yAll)는 공유 시트 + 개인 시트를 합친 것. 개인 시트에서 온 가계부 항목·거래·반복 거래 이름과 자산 항목 이름 끝에는
     보이지 않는 표시(PMK)를 붙여요 → 같은 이름이어도 공유 항목과 늘 따로예요(12/1 결정: 같은 이름도 따로 관리).
     시트에 쓸 때는 표시를 떼고 개인 시트로만 써요(대기열의 작업은 표시를 뗀 값 + src:'p').
   - 보기(S.scope): 'all' 함께 · 's' 공유만 · 'p' 개인. S.years는 고른 보기만 담은 사본이에요(항목 객체는 같은 것).
     함께 보기거나 개인 시트가 없으면 S.years === S.yAll 이라 지금까지와 똑같이 움직여요.
   - 저장(LS 'years')은 늘 S.yAll(saveYears). 바꾸기(commit)는 S.yAll에 하고 보기 사본을 다시 만들어요(scopeRefresh). */
const PMK = '⁣';   // 보이지 않는 구분 기호 (개인 시트 표시)
const isP = s => typeof s === 'string' && s.endsWith(PMK);
const pOn = s => typeof s !== 'string' || !s || isP(s) ? s : s + PMK;
const pOff = s => typeof s === 'string' ? s.split(PMK).join('') : s;
const pClean = s => pOff(s);   // 사용자가 입력한 이름에서 표시 기호를 지워요
const pName = (name, p) => p ? pOn(pOff(name)) : pOff(name);   // 이름을 공유/개인 쪽으로
// 개인 시트 데이터에 표시 붙이기 (새 객체)
function markModel(M){
  const X = JSON.parse(JSON.stringify(M));
  for (const m of Object.keys(X.budget || {})) for (const i of X.budget[m] || []) i.name = pOn(i.name);
  for (const m of Object.keys(X.tx || {})) for (const t of X.tx[m] || []) t.name = pOn(t.name);
  for (const m of Object.keys(X.reps || {})) for (const r of X.reps[m] || []) r.name = pOn(r.name);
  for (const a of X.assets || []) a.small = pOn(a.small);
  return X;
}
// 공유 + 개인 합치기 (공유 쪽이 먼저). 합계는 더하고 줄은 따로예요
function mergeModel(Ms, Mp){
  if (!Mp) return Ms; if (!Ms) return Mp;
  const Y = {...Ms, budget: {}, assets: [...(Ms.assets || []), ...(Mp.assets || [])], fmt: Math.min(Ms.fmt || 1, Mp.fmt || 1), hasP: true};
  const txMode = !!(Ms.txMode || Mp.txMode); if (txMode){ Y.txMode = true; Y.tx = {}; Y.reps = {}; }
  for (let m = 1; m <= 12; m++){
    Y.budget[m] = [...(Ms.budget?.[m] || []), ...(Mp.budget?.[m] || [])];
    if (txMode){ Y.tx[m] = [...(Ms.tx?.[m] || []), ...(Mp.tx?.[m] || [])]; Y.reps[m] = [...(Ms.reps?.[m] || []), ...(Mp.reps?.[m] || [])]; }
  }
  if (txMode && typeof recalcMonth === 'function') for (let m = 1; m <= 12; m++) recalcMonth(Y, m);
  return Y;
}
function unmarkModel(M){
  const X = JSON.parse(JSON.stringify(M));
  for (const m of Object.keys(X.budget || {})) for (const i of X.budget[m] || []) i.name = pOff(i.name);
  for (const m of Object.keys(X.tx || {})) for (const t of X.tx[m] || []) t.name = pOff(t.name);
  for (const m of Object.keys(X.reps || {})) for (const r of X.reps[m] || []) r.name = pOff(r.name);
  for (const a of X.assets || []) a.small = pOff(a.small);
  delete X.hasP; return X;
}
// 합친 데이터에서 한쪽만 (표시는 그대로) — 이전 데이터 유지·보기 사본에 써요
function partModel(Y, p){
  if (!Y) return Y;
  const keep = n => isP(n) === !!p, X = {...Y, budget: {}, assets: (Y.assets || []).filter(a => keep(a.small))};
  if (Y.txMode){ X.tx = {}; X.reps = {}; }
  for (let m = 1; m <= 12; m++){
    X.budget[m] = (Y.budget?.[m] || []).filter(i => keep(i.name));
    if (Y.txMode){ X.tx[m] = (Y.tx?.[m] || []).filter(t => keep(t.name)); X.reps[m] = (Y.reps?.[m] || []).filter(r => keep(r.name)); }
  }
  return X;
}
// 공유 시트에서 받은 데이터에 표시 기호가 섞여 있으면 지워요 (시트에 직접 그 글자를 적어도 개인 항목으로 오인하지 않게)
const pScrub = M => M && JSON.stringify(M).includes(PMK) ? unmarkModel(M) : M;
const hasPersonal = Y => !!Y && ((Y.assets || []).some(a => isP(a.small)) || Object.values(Y.budget || {}).some(L => (L || []).some(i => isP(i.name))));

// 보기 · 데이터 자리
S.scope = ['all', 's', 'p'].includes(LS.get('scope', 'all')) ? LS.get('scope', 'all') : 'all';
S.yAll = S.years; delete S.years; S._yv = null;
Object.defineProperty(S, 'years', {configurable: true, enumerable: true,
  get(){ return S._yv || S.yAll; },
  set(v){ S.yAll = v; scopeRefresh(); }});
// 12/3: 개인 시트는 다른 사람과 시트를 함께 쓸 때만(공유 중, S.shareOn · state.js) 보이고 쓸 수 있어요.
//  - 공유 중인지는 동기화 뒤 드라이브 권한을 보고 정해요(pShareVerify → Share.setChecked). 확인 전에는 공유 상대 기록으로 짐작해요
//  - 공유 중이 아니면: 함께·공유·개인 보기, 새 항목의 공유/개인, 옮기기, 개인 시트 만들기·연결·다음 해 개인 시트를 막아요
// 동기화 뒤(뒤에서): 내 시트를 나 말고 누가 볼 수 있는지 드라이브 권한으로 확인해요. 공유 중이 아닌데 개인 시트가 연결돼 있으면 연결을 풀어요
async function pShareVerify(tok){
  if (!S.isGoogle || !tok || !S.guser) return;
  const me = S.guser.toLowerCase(), own = S.gfiles.filter(f => f.kind !== 'p' && f.mime === MIME_SHEET && !f.gone && !isJoinedFile(f.id));
  let on = S.gfiles.some(f => f.kind !== 'p' && isJoinedFile(f.id));
  if (!on) for (const f of own){
    try { const j = await (await drive(`${encodeURIComponent(f.id)}/permissions?fields=permissions(type,emailAddress)`, {cache: 'no-store'}, tok)).json();
      if ((j.permissions || []).some(p => p.type === 'user' && p.emailAddress && p.emailAddress.toLowerCase() !== me)){ on = true; break; } }
    catch(e){ return; } }   // 확인을 못 하면 아무것도 바꾸지 않아요
  const was = S.shareOn; Share.setChecked(on);
  if (!on) pAutoUnlink(); else if (!was) render();
}
// 공유 중이 아닌데 개인 시트가 연결돼 있으면 정리해요 (12/3 결정). 드라이브 파일은 그대로, 저장 못 한 개인 기록이 있으면 다음에
//  - 같은 해 공유 시트가 있으면(공유 시트 주인, 예전 오류로 둘 다 연결된 경우): 공유 시트만 남기고 개인 시트 연결을 풀어요
//  - 같은 해 공유 시트가 없으면(초대받았던 사람: 공유가 끊기며 공유 시트가 빠짐): 개인 시트만 남겨 그해의 보통 시트로 써요
function pAutoUnlink(){
  const waitP = f => S.queue.some(o => o.fileId === f.id || (o.src === 'p' && o.y === f.year));
  const ps = S.gfiles.filter(f => f.kind === 'p' && f.year && !waitP(f));
  const cut = ps.filter(f => gfileOf(f.year)), solo = ps.filter(f => !gfileOf(f.year));
  if (!cut.length && !solo.length) return;
  if (cut.length){ S.gfiles = S.gfiles.filter(f => !cut.includes(f)); for (const f of cut){ const Y = S.yAll?.[f.year]; if (Y && hasPersonal(Y)) S.yAll[f.year] = partModel(Y, false); } }
  for (const f of solo){ delete f.kind; f.solo = true; const Y = S.yAll?.[f.year]; if (Y) S.yAll[f.year] = unmarkModel(partModel(Y, true)); }
  gSave();
  if (S.scope !== 'all'){ S.scope = 'all'; LS.set('scope', 'all'); }
  saveYears(); scopeRefresh(); if (S.year != null) setYear(S.year); render(); if (typeof renderG === 'function') renderG(); if (typeof syncSheet === 'function' && S.tab === 'settings') syncSheet();
  if (cut.length) toast(`공유하지 않는 중이라 '${cut.map(f => f.name).join("', '")}' 연결을 해제했어요. 드라이브 파일은 그대로예요.`);
  else toast(`공유가 끝나서 '${solo.map(f => f.name).join("', '")}'만 이어서 써요.`);
}
function scopeRefresh(){
  // 개인 시트가 비어 있어도(항목 없음) 연결돼 있으면 나눠 보여요 — 안 그러면 '개인'에 공유 거래가 그대로 보여요 (12/3 폰 QA)
  const any = S.yAll && (Object.values(S.yAll).some(hasPersonal) || (S.gfiles || []).some(f => f.kind === 'p'));
  if (S.scope === 'all' || !any || !S.shareOn) S._yv = null;
  else { const v = {}; for (const [y, Y] of Object.entries(S.yAll || {})) v[y] = partModel(Y, S.scope === 'p'); S._yv = v; }
  if (S.year != null) S.model = S.years?.[S.year] || null;
}
function setScope(sc){ if (!['all', 's', 'p'].includes(sc) || sc === S.scope) return; S.scope = sc; LS.set('scope', sc); scopeRefresh(); render(); }
function saveYears(){ if (typeof TOUR !== 'undefined' && TOUR.on) return; LS.set('years', S.yAll); }   // 12/15: 앱 둘러보기 동안(예시 데이터)은 저장 안 함 (tour.js)
const scopeSeg = () => S.isGoogle && S.shareOn && (hasPersonal(S.yAll?.[S.year]) || !!gfileOf(S.year, 'p'))   // 12/3 QA: 개인 시트가 비어 있어도 연결돼 있으면 보여요
  ? `<div class="scopeseg" role="tablist">${[['all', '함께'], ['s', '공유'], ['p', '개인']].map(([v, l]) => `<button role="tab" aria-selected="${S.scope === v}" data-scope="${v}"${S.scope === v ? ' class="on"' : ''}>${l}</button>`).join('')}</div>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-scope]'); if (b) setScope(b.dataset.scope); });
const pBadge = n => isP(n) ? '<span class="pme">개인</span>' : '';

// 대기열 작업: 어느 시트 쪽인지, 시트에 쓸 값(표시 떼기), 화면에 다시 반영할 값(표시 붙이기)
function opSrc(op){
  if (op.src) return op.src;
  if (op.t === 'tx' && typeof op.tx?.name !== 'string'){   // 거래 삭제처럼 ID만 있으면 화면 데이터에서 어느 쪽 거래인지 찾아요
    const t = (S.yAll?.[op.y]?.tx?.[op.m] || []).find(x => x.id === op.tx?.id); return t && isP(t.name) ? 'p' : 's'; }
  const n = op.t === 'tx' ? op.tx?.name : ['a', 'p', 'addA', 'renA', 'delA', 'hold'].includes(op.t) ? op.small : op.name;
  return isP(n) ? 'p' : 's';
}
function stripOp(op){
  const o = JSON.parse(JSON.stringify(op));
  for (const k of ['name', 'small']) if (typeof o[k] === 'string') o[k] = pOff(o[k]);
  if (typeof o.to === 'string') o.to = pOff(o.to); else if (o.to && typeof o.to === 'object' && typeof o.to.small === 'string') o.to.small = pOff(o.to.small);
  if (o.tx) o.tx.name = pOff(o.tx.name);
  if (Array.isArray(o.reps)) o.reps = o.reps.map(r => ({...r, name: pOff(r.name)}));
  return o;
}
function markOp(op){
  if (op.src !== 'p') return op;
  const o = JSON.parse(JSON.stringify(op));
  for (const k of ['name', 'small']) if (typeof o[k] === 'string') o[k] = pOn(o[k]);
  if (typeof o.to === 'string') o.to = pOn(o.to); else if (o.to && typeof o.to === 'object' && typeof o.to.small === 'string') o.to.small = pOn(o.to.small);
  if (o.tx) o.tx.name = pOn(o.tx.name);
  if (Array.isArray(o.reps)) o.reps = o.reps.map(r => ({...r, name: pOn(r.name)}));
  return o;
}
// 반복 거래 묶음(그 달 전체 목록)은 시트마다 나눠 써요
function splitRepsOps(ops){
  const out = [];
  for (const op of ops){
    if (op.t !== 'reps' || op.src || !gfileOf(op.y, 'p')){ out.push(op); continue; }
    out.push({...op, src: 's', reps: op.reps.filter(r => !isP(r.name))}, {...op, src: 'p', reps: op.reps.filter(r => isP(r.name))});
  }
  return out;
}

// 개인 시트 만들기 (설정 › 공유, 공유 중일 때만): 그해 공유 시트가 있어야 해요. 새 양식 템플릿으로 '가계부_2026_개인'을 만들어요
async function pCreate(){
  const y = S.year || new Date().getFullYear();
  if (!S.shareOn) return toast('개인 시트는 시트를 함께 쓸 때만 만들 수 있어요');
  if (gfileOf(y, 'p')) return toast(`${y}년 개인 시트가 이미 있어요`);
  if (!gfileOf(y)) return toast(`${y}년 공유 시트를 먼저 연결해 주세요`);
  // 12/16: 공유를 그만뒀다가 다시 시작하면 예전 개인 시트가 드라이브에 남아 있어요. 새로 만들면 '(2)'가 붙고 예전 내용이 안 보였어요
  //  → 예전 개인 시트가 있으면 새로 만들지 않고 그 시트를 다시 연결할지 먼저 물어요
  let tok0 = null, old = null;
  try { tok0 = await gToken(true, 'pcreate:' + y); if (!tok0) return; old = await pFindOld(y, tok0); } catch(e){}
  if (old){
    if (!(await ask(`'${old.name}'을(를) 다시 연결하면 그때 적은 내용이 그대로 보여요.\n상대는 이 시트를 볼 수 없어요.`, {title: '예전 개인 시트가 있어요', ok: '다시 연결'}))) return;
    try {
      busy('예전 개인 시트를 연결하는 중이에요');
      gAdd([{id: old.id, name: old.name, mime: old.mimeType, kind: 'p'}]);
      await syncGoogle(true);
      busy(); toast(`'${old.name}' 시트를 다시 연결했어요`); if (typeof shPaint === 'function') shPaint();
    } catch(e){ busy(); toast('시트를 연결하지 못했어요: ' + uerr(e)); }
    return;
  }
  if (!(await ask('상대는 이 시트를 볼 수 없어요.', {title: `${y}년 개인 시트를 만들까요?`, ok: '만들기'}))) return;
  try {
    const tok = tok0 || await gToken(true, 'pcreate:' + y); if (!tok) return;
    busy(`${y}년 개인 시트를 만드는 중이에요`);
    const {f} = await gMakeSheet(y, tok, `가계부_${y}_개인`, 'template-personal.xlsx');
    gAdd([{id: f.id, name: f.name, mime: f.mimeType, kind: 'p'}]);
    busy('거의 다 됐어요', '만든 시트를 불러오고 있어요');
    await syncGoogle(true);
    busy(); toast(`'${f.name}' 시트를 만들었어요`); if (typeof shPaint === 'function') shPaint();
  } catch(e){ busy(); toast('시트를 만들지 못했어요: ' + uerr(e)); }
}
// 드라이브에 남아 있는 y년 개인 시트(앱이 만든 것만 보여요 · drive.file): '가계부_2026_개인' 또는 '가계부_2026_개인 (2)'. 지금 연결된 시트·휴지통은 빼고, 가장 최근에 고친 것
async function pFindOld(y, tok){
  const base = `가계부_${y}_개인`, re = new RegExp(`^${base}( \\(\\d+\\))?$`);
  const q = `mimeType='${MIME_SHEET}' and trashed=false and name contains '${base}'`;
  const j = await (await gFetch('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({q, orderBy: 'modifiedTime desc', pageSize: '20', fields: 'files(id,name,mimeType,ownedByMe)'}), {cache: 'no-store'}, tok)).json();
  const have = new Set(S.gfiles.map(f => f.id));
  return (j.files || []).find(f => re.test(f.name || '') && f.ownedByMe !== false && !have.has(f.id)) || null;
}
document.addEventListener('click', e => { if (e.target.closest('#shPRow') && !S.gfiles.some(f => f.kind === 'p' && f.year === (S.year || new Date().getFullYear()))) pCreate(); });
const nm = s => esc(s) + pBadge(s);   // 화면에 보이는 이름 + 개인 시트 '개인' 표시
// 새 항목 팝업의 '공유 / 개인' (그해 개인 시트가 있을 때만). '개인' 보기에서 열면 '개인'이 먼저 골라져 있어요
const pSegH = (y, side0) => gfileOf(y, 'p') && S.isGoogle && S.shareOn ? pfLab('시트') + segH('pSide', [['s', '공유'], ['p', '개인']], side0 || (S.scope === 'p' ? 'p' : 's')) : '';
const pSide = (el, y) => !!gfileOf(y, 'p') && S.isGoogle && S.shareOn && segVal(el, 'pSide') === 'p';

/* ───── 거래 옮기기 (공유 ↔ 개인, 고른 거래만) ─────
   들어갈 시트에 먼저 쓰고(mv), 그게 저장된 뒤에만 원래 시트에서 지워요(after). 어디서 멈춰도 거래가 사라지지 않아요.
   반복 거래로 들어간 거래는 그 달 한 건만: 원래 쪽은 '건너뜀'으로 남기고 반복 규칙은 그대로예요. */
const sideOf = n => isP(n) ? 'p' : 's';
const sideName = sd => sd === 'p' ? '개인 시트' : '공유 시트';
// 두 시트가 다 있고 둘 다 쓸 수 있을 때만 옮길 수 있어요
const mvOk = y => S.isGoogle && S.shareOn && ['s', 'p'].every(k => { const f = gfileOf(y, k); return f && !f.ro && !f.pshared && !f.newer && !f.gone; });
// old: 원래 거래(m0월), tx: 들어갈 거래(tx.name = 대상 쪽 이름, toM월) → [추가, 원래 쪽 삭제]
function mvPair(y, m0, old, toM, tx){
  const key = 'mv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const add = {t: 'tx', y, m: toM, act: 'set', tx: {...tx, id: newTxId(), skip: false}, mv: key};
  if (typeof repMarkDone === 'function') repMarkDone(y, m0, old.id);   // 12/4: 반복 거래는 '넣은 달' 표시를 남기고 줄을 지워요(다시 안 생겨요)
  const del = {t: 'tx', y, m: m0, act: 'del', tx: {id: old.id}, after: key};
  return [add, del];
}
// 대상 항목에 없는 세부분류를 m월~12월에 더해요
function mvSubOps(y, m, kind, name, subs){
  const ops = [], YA = S.yAll[y];
  for (let mm = m; mm <= 12; mm++){ const it = findBudget(YA, mm, kind, name, 0); if (!it) continue;
    const add = [...new Set(subs.filter(Boolean))].filter(s => !(it.subs || []).includes(s));
    if (add.length) ops.push({t: 'cat', y, m: mm, kind, name, subs: [...(it.subs || []), ...add], bud: it.bud ?? null}); }
  return ops;
}
// 옮겨 갈 항목은 반대쪽의 같은 구분·같은 이름 항목이에요. 없으면 만들어요(fresh) → {kind, name, base, fresh, miss}
function mvTarget(y, months, kind, name, toSide){
  const base = pOff(name), tn = pName(base, toSide === 'p'), YA = S.yAll[y], has = mm => (YA.budget[mm] || []).some(i => i.kind === kind && i.name === tn);
  const all = Array.from({length: 12}, (_, i) => i + 1), fresh = !all.some(has);
  return {kind, name: tn, base, fresh, miss: fresh ? all : [...new Set(months)].filter(mm => !has(mm))};
}
// 항목이 없거나 숨겨져 있으면 먼저 만들어요/다시 보여요 (거래보다 먼저 저장돼요)
function mvEnsure(y, T){ hideB(y, T.kind, T.name, false); if (T.miss.length) commit([{t: 'addB', y, kind: T.kind, name: T.name, months: T.miss}], true); }
// 확인 제목(개인 → 공유)과 알림 문구
const mvAsk = (T, n) => T.fresh ? `공유 시트에 '${T.base}' 항목을 추가하고 ${n > 1 ? n + '건을 ' : ''}옮길까요?` : `${n > 1 ? n + '건을 ' : ''}공유 시트로 옮길까요?`;
const mvDone = (T, to, n) => T.fresh ? `${sideName(to)}에 '${T.base}' 항목을 추가하고 ${n > 1 ? n + '건을 ' : ''}옮겼어요` : `${n > 1 ? n + '건을 ' : ''}${sideName(to)}로 옮겼어요`;

/* ───── 자산 옮기기 (항목 하나, 어느 달부터) ─────
   기본은 이번 달부터: 지난달까지의 잔액은 원래 시트에 남고(목록에서는 빼요), 그 달부터의 잔액·원금만 반대쪽으로 가요.
   '1월부터 전부'면 원래 쪽 항목을 지우고 1~12월을 모두 옮겨요. 저장 순서는 거래와 같아요(들어갈 쪽 먼저 → 원래 쪽). */
// a: 옮길 항목(S.yAll의 객체), to: 'p'|'s', from: 옮기기 시작하는 달, dest: {mid, small(표시 없는 이름)} → {ops, T} 또는 {clash}
function assetMoveOps(y, a, to, from, dest){
  const YA = S.yAll[y], key = 'mv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const tn = pName(dest.small, to === 'p'), mid = dest.mid, ta = findAsset(YA, a.big, mid, tn, 0);
  const months = Array.from({length: 13 - from}, (_, i) => from + i);
  const vAt = (x, k) => x?.v?.[k - 1] ?? null, pAt = (x, k) => x?.p?.[k - 1] ?? null;
  const clash = ta ? months.filter(k => (vAt(a, k) != null && vAt(ta, k) != null) || (pAt(a, k) != null && pAt(ta, k) != null)) : [];
  if (clash.length) return {clash, name: dest.small};
  const ops = [], src = {big: a.big, mid: a.mid, small: a.small, idx: occ(YA.assets, a, aKey)}, dst = {big: a.big, mid, small: tn, idx: 0};
  if (!ta) ops.push({t: 'addA', y, big: a.big, mid, small: tn, mv: key});
  for (const k of months){
    if (vAt(a, k) != null) ops.push({t: 'a', y, m: k, ...dst, v: vAt(a, k), o: vAt(ta, k), mv: key});
    if (pAt(a, k) != null) ops.push({t: 'p', y, m: k, ...dst, v: pAt(a, k), o: pAt(ta, k), mv: key});
  }
  // 원래 쪽: 옮긴 달의 잔액·원금을 비워요. '1월부터 전부'면 다 비운 뒤(key2) 줄을 지워요
  // (잔액이 남은 줄은 시트에서 지우지 않고 숨기기만 해서, 비우기가 먼저여야 해요)
  const all = from === 1, key2 = key + 'c';
  for (const k of months){
    if (vAt(a, k) != null) ops.push({t: 'a', y, m: k, ...src, v: null, o: vAt(a, k), after: key, ...(all ? {mv: key2} : {})});
    if (pAt(a, k) != null) ops.push({t: 'p', y, m: k, ...src, v: null, o: pAt(a, k), after: key, ...(all ? {mv: key2} : {})});
  }
  if (all) ops.push({t: 'delA', y, ...src, after: ops.some(o => o.mv === key2) ? key2 : key});
  // 옮길 값이 하나도 없으면(빈 항목) 들어갈 쪽 저장을 기다릴 것이 없어요
  if (!ops.some(o => o.mv === key)) ops.forEach(o => { if (o.after === key) delete o.after; });
  return {ops, all, T: {fresh: !ta, base: dest.small, target: {big: a.big, mid, small: tn}}};
}
