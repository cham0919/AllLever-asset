// 입력 값을 구글 시트에 저장 (대기열 · 충돌 처리)
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 입력: 앱에서 고친 값을 구글 시트에 저장 ─────────
   - 고친 값은 먼저 화면(기기 데이터)에 반영하고 저장 대기열(queue)에 넣은 뒤 시트에 써요.
   - 시트에 쓰기 직전, 해당 시트를 다시 읽어 행 위치를 이름으로 찾고(구분+항목 / 대분류+중분류+소분류),
     그 칸의 현재 값이 앱이 알던 값과 다르면 덮어쓰기 전에 물어봐요.
   - 인터넷이 끊기면 대기열에 남겨 두고, 연결되면 다시 저장해요.
   - 합계·저축·그래프 수식은 건드리지 않아요. 금액·메모·잔액 칸과 새 항목 행만 써요. */
S.queue = LS.get('queue', []);
const saveQueue = () => LS.set('queue', S.queue);
const NEWER_ERR = '새 양식 시트라 앱을 업데이트해야 저장할 수 있어요';
// 같은 연도에 휴지통·삭제로 못 읽는 시트와 새로 연결한 시트가 같이 있으면 읽을 수 있는 쪽을 써요 (12/3 폰 QA: 공유받은 뒤에도 '시트를 찾을 수 없어요'로 입력이 막혔어요)
const gfileOf = (y, k) => { const L = S.gfiles.filter(f => f.year === y && (f.kind === 'p') === (k === 'p')); return L.find(f => !f.gone) || L[0]; };   // k 'p' = 개인 시트 (personal.js)
const canEdit = (y = S.year) => S.isLocal ? !!S.years?.[y]
  : S.isGoogle && !!gfileOf(y) && (gfileOf(y).mime || MIME_SHEET) === MIME_SHEET && !gfileOf(y).ro && !gfileOf(y).gone && !gfileOf(y).newer;
const editNote = y => S.isDemo ? '예시 데이터는 고칠 수 없어요' : !S.isGoogle ? '구글 시트를 연결하거나 "앱만 사용하기"로 시작하면 입력할 수 있어요'
  : !gfileOf(y) ? `${y}년 시트가 연결돼 있지 않아요` : gfileOf(y).gone ? `${y}년 시트를 찾을 수 없어요. 설정 › 구글 계정 · 시트에서 연결을 확인해 주세요`
  : gfileOf(y).newer ? `${y}년 시트는 새 양식이라 앱을 업데이트해야 입력할 수 있어요`
  : gfileOf(y).ro ? `${y}년 시트는 보기 전용이에요. 시트 주인에게 편집 권한을 받아야 입력할 수 있어요` : '엑셀(.xlsx) 파일은 구글 시트로 변환해야 앱에서 입력할 수 있어요';
const parseWon = s => { s = String(s ?? '').replace(/[,\s원]/g, ''); if (!s) return null;
  const m = /^(-?\d+(?:\.\d+)?)(억|만)?$/.exec(s); let v;
  if (m) v = Math.round(+m[1] * (m[2] === '억' ? 1e8 : m[2] === '만' ? 1e4 : 1));
  else v = wonUnits(s);   // 12/3 QA: '1억2천만', '1억 2000만', '3천만', '5천'처럼 단위를 섞어 써도 읽어요
  return Number.isNaN(v) || Math.abs(v) >= MAX_WON ? NaN : v; };
// 억 → 천만 → 백만 → 만 → 천 → 원 순서로만(큰 단위부터 한 번씩). 순서가 틀리거나 다른 글자가 있으면 NaN
function wonUnits(s){
  const neg = s[0] === '-'; if (neg) s = s.slice(1);
  const U = [['억', 1e8], ['천만', 1e7], ['백만', 1e6], ['만', 1e4], ['천', 1e3]];
  let v = 0, k = 0, any = false;
  while (s){
    const m = /^(\d+(?:\.\d+)?)(억|천만|백만|만|천)?/.exec(s); if (!m || !m[0]) return NaN;
    if (!m[2]){ if (m[0] !== s) return NaN; v += +m[1] * (k === 1 && +m[1] < 1e4 ? 1e4 : 1); any = true; break; }   // 끝의 단위 없는 숫자 = 원. 단 '1억5000'처럼 억 바로 뒤 네 자리 이하는 만원
    const i = U.findIndex(u => u[0] === m[2]); if (i < k) return NaN; k = i + 1;
    v += +m[1] * U[i][1]; any = true; s = s.slice(m[0].length);
  }
  return any ? Math.round(neg ? -v : v) : NaN;
}   // 1조 원 이상은 받지 않아요 (그보다 크면 자릿수가 틀어져 시트와 앱 값이 달라져요)
const MAX_WON = 1e12;
const fmtWon = n => n == null || isNaN(n) ? '' : Math.round(n).toLocaleString('ko-KR');
const sameVal = (a, b, memo) => memo ? str(a) === str(b) : (toNum(a) ?? null) === (toNum(b) ?? null);

// 시트 '홈 분류' 칸에 쓸 글: 화면 데이터의 그 항목(applyOp에서 정한 값)
function homeLabOf(op, mid, small){ const o = markOp({...op, small}), a = findAsset(S.yAll?.[op.y], op.big, mid, o.small); return a && a.home ? HOME_LAB[a.home] || '' : ''; }
// 화면 데이터에서 항목 찾기 (같은 이름이 여러 번이면 순서로 구분)
function findBudget(Y, m, kind, name, idx){ return (Y?.budget?.[m] || []).filter(i => i.kind === kind && i.name === name)[idx || 0]; }
function findAsset(Y, big, mid, small, idx){ return (Y?.assets || []).filter(a => a.big === big && a.mid === mid && a.small === small)[idx || 0]; }
function occ(list, it, keyFn){ const k = keyFn(it); return list.filter(x => keyFn(x) === k).indexOf(it); }
const bKey = i => i.kind + '|' + i.name, aKey = a => a.big + '|' + a.mid + '|' + a.small;

// 대기열 작업을 화면 데이터에 반영
function applyOp(years, op){
  const Y = years?.[op.y]; if (!Y) return;
  if (op.t === 'b'){ const it = findBudget(Y, op.m, op.kind, op.name, op.idx); if (!it) return;
    if (op.f === 'memo') it.memo = op.v || ''; else { it.amt = op.v ?? 0; it.filled = op.v != null; } }
  else if (op.t === 'a'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a) a.v[op.m - 1] = op.v; }
  else if (op.t === 'p'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a){ a.p = a.p || Array(12).fill(null); a.p[op.m - 1] = op.v; if (a.p.every(v => v == null)) delete a.p; } }
  else if (op.t === 'addB'){ for (const m of op.months){ const L = Y.budget[m] = Y.budget[m] || [];
      if (!L.some(i => i.kind === op.kind && i.name === op.name)) L.push({kind: op.kind, name: op.name, amt: 0, memo: '', filled: false, subs: [], bud: null}); } }
  else if (op.t === 'addA'){ if (!findAsset(Y, op.big, op.mid, op.small)){ const a = {big: op.big, mid: op.mid, small: op.small, v: Array(12).fill(null)};
      if (Y.homeCol || Y.assets.some(x => x.home !== undefined)) a.home = midHomeOf(Y, op.big, op.mid);   // 홈 분류 칸이 있는 시트: 같은 중분류를 따라요
      Y.assets.push(a); } }
  else if (op.t === 'renA'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a){ if (a.home !== undefined && op.to.mid !== a.mid) a.home = midHomeOf(Y, op.big, op.to.mid, a); a.mid = op.to.mid; a.small = op.to.small; } }
  else if (op.t === 'hold'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a){ if (op.hold) a.hold = holdClone(op.hold); else delete a.hold; } }   // 12/18 보유 종목 (holdings.js)
  else if (op.t === 'homeA'){ for (const a of Y.assets) if (a.big === op.big && a.mid === op.mid && a.home !== undefined) a.home = op.g; }
  else if (op.t === 'delA'){ const a = findAsset(Y, op.big, op.mid, op.small, op.idx); if (a) Y.assets.splice(Y.assets.indexOf(a), 1); }
  else if (op.t === 'tx'){ const L = (Y.tx = Y.tx || {})[op.m] = Y.tx[op.m] || [], i = L.findIndex(t => t.id === op.tx.id);
    if (op.act === 'del'){ if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = {...op.tx}; else L.push({...op.tx}); }
  else if (op.t === 'cat'){ const it = findBudget(Y, op.m, op.kind, op.name, 0); if (it){ it.subs = [...op.subs]; it.bud = op.bud ?? null; } }
  else if (op.t === 'reps'){ const R = Y.reps = Y.reps || {};   // src가 있으면 그쪽(공유/개인) 반복 거래만 바꿔요
    R[op.m] = op.src ? [...(R[op.m] || []).filter(r => (isP(r.name) ? 'p' : 's') !== op.src), ...op.reps.map(r => ({...r}))] : op.reps.map(r => ({...r})); }
  else if (op.t === 'renB') for (const m of op.months){ const it = findBudget(Y, m, op.kind, op.name, 0); if (it) it.name = op.to;
    // 반복 거래 ID는 이름으로 만들어서, 이름을 바꾸면 이미 넣은 반복 거래 ID도 새 이름 기준으로 바꿔요 (안 바꾸면 applyReps가 한 번 더 넣음)
    const ren = new Map(); for (const r of Y.reps?.[m] || []) if (r.kind === op.kind && r.name === op.name) ren.set(repId(r), repId({...r, name: op.to}));
    for (const t of Y.tx?.[m] || []) if (t.kind === op.kind && t.name === op.name){ t.name = op.to; if (ren.has(t.id)) t.id = ren.get(t.id); }
    for (const r of Y.reps?.[m] || []) if (r.kind === op.kind && r.name === op.name) r.name = op.to; }
  else if (op.t === 'delB') for (const m of op.months){ const L = Y.budget[m] || [], i = L.findIndex(x => x.kind === op.kind && x.name === op.name); if (i >= 0) L.splice(i, 1);
    if (Y.reps?.[m]) Y.reps[m] = Y.reps[m].filter(r => !(r.kind === op.kind && r.name === op.name)); }
  if (op.m) recalcMonth(Y, op.m); else if (op.months) op.months.forEach(m => recalcMonth(Y, m));
}
function reapplyQueue(years){ for (const op of S.queue) applyOp(years, markOp(op)); }   // 개인 시트 작업은 표시를 다시 붙여 반영

// 화면에 바로 반영하고 대기열에 넣은 뒤 저장 시도
function commit(ops, quiet, opt){   // opt.hold(ms): 거래 삭제를 그 시간 동안 시트에 보내지 않아요(되돌리기, 12/15) · opt.silent: 앱이 맞춘 값(시세)은 진동 없이(12/18)
  if (!ops.length || (typeof TOUR !== 'undefined' && TOUR.on)) return;   // 12/15: 앱 둘러보기 동안(예시 데이터)은 저장 안 함
  if (typeof aaOnCommit === 'function') setTimeout(() => aaOnCommit(ops), 0);   // 12/7: 자산 자동 입력 다시 맞추기 (asset-auto.js)
  if (typeof nyMirrorOps === 'function') ops = nyMirrorOps(ops);   // 다음 해 시트가 이미 있으면 바꾼 구성을 다음 해에도 맞춰요
  const snap = budgetSnap(ops);
  // 기록 알림은 '그날 돈 쓴 기록을 남겼는지'만 봐요: 거래 입력(반복 거래 자동 입력·삭제 제외)이나 월 합계 금액 입력일 때만
  const recorded = ops.some(o => (o.t === 'tx' && o.act !== 'del' && !String(o.tx?.id || '').startsWith('R')) || (o.t === 'b' && o.f !== 'memo' && o.v != null));
  setTimeout(() => { budgetCross(snap, budgetSnap(ops)); if (!opt?.silent) haptic(); if (recorded){ LS.set('lastInput', ymdKey(new Date())); notiSoon(); if (typeof reviewSoon === 'function') reviewSoon(); } }, 0);
  if (S.isLocal){   // 이 기기에만 저장
    for (const op of ops) applyOp(S.yAll, op);
    saveYears(); scopeRefresh(); S.meta.savedAt = Date.now(); LS.set('meta', S.meta); render(); if (!quiet) toast(withNote('저장했어요')); return;
  }
  ops = splitRepsOps(ops);   // 반복 거래 목록은 공유·개인 시트로 나눠요
  const bt = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);   // 12/4: 한 번 저장한 묶음 — 저장 대기는 묶음 단위로 세요
  for (const op of ops){
    // 개인 시트 쪽 작업은 표시를 뗀 값으로 대기열에 넣고 개인 시트로만 보내요 (personal.js)
    const src = opSrc(op), q = src === 'p' ? {...stripOp(op), src: 'p'} : op;
    q.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); q.bt = bt; q.fileId = gfileOf(op.y, src)?.id;
    if (opt?.hold && q.t === 'tx' && q.act === 'del') q.hold = Date.now() + opt.hold;
    if (q.t === 'renA' || q.t === 'delA'){   // 아직 저장 안 된 같은 항목의 잔액 입력: 이름을 따라가거나(바꾸기) 버려요(삭제)
      const same = o => (o.t === 'a' || o.t === 'p' || o.t === 'hold') && o.fileId === q.fileId && o.y === q.y && o.big === q.big && o.mid === q.mid && o.small === q.small && (o.idx || 0) === (q.idx || 0);
      if (q.t === 'renA') S.queue.filter(same).forEach(o => { o.mid = q.to.mid; o.small = q.to.small; });
      else if (!q.after) S.queue = S.queue.filter(o => !same(o));   // 옮기기의 지우기(after)는 앞서 넣은 비우기 작업을 그대로 둬요
    }
    applyOp(S.yAll, op); S.queue.push(q); }
  saveQueue(); saveYears(); scopeRefresh(); render();
  flushQueue(!quiet);
  if (opt?.hold) setTimeout(() => flushQueue(false), opt.hold + 150);   // 되돌리기 시간이 지나면 보내요
}


// 세부분류·예산(cat) 입력의 항목이 시트에 없을 때: 그 뒤에 이름을 바꿨으면 새 이름(to), 앱에 그 항목이 아직 있는지(exists)
// 항목을 지웠으면 이 입력은 필요 없어서 조용히 빼요 (12/3 QA: 영원히 실패하던 문제)
function catTarget(op){
  const cur = S.yAll?.[op.y]?.budget?.[op.m] || [];
  const to = cur.some(i => i.kind === op.kind && i.name === op.name) ? null : [...S.queue].reverse().find(o => o.t === 'renB' && o.y === op.y && o.kind === op.kind && o.name === op.name)?.to;
  return {to, exists: cur.some(i => i.kind === op.kind && i.name === (to || op.name))};
}
let flushing = false;
let flushRetryT = null;
async function flushQueue(interactive){
  if (flushing || !S.queue.length || (typeof TOUR !== 'undefined' && TOUR.on)) return;   // 12/15: 둘러보기가 끝난 뒤에 보내요
  if (typeof upLock !== 'undefined' && upLock.size) return;   // 시트를 새 양식으로 옮기는 중이면 끝난 뒤에 저장해요 (sheetup.js)
  if (!navigator.onLine){ updateStatus(); if (interactive) toast('오프라인이에요. 입력은 보관해 두고 연결되면 저장할게요'); return; }
  flushing = true; updateStatus();
  let saved = 0, curFile = null, curOps = [], again = false;
  try {
    let tok; try { tok = await gToken(interactive, 'sync'); } catch(e){ if (interactive) toast(uerr(e)); return; }
    if (!tok){ if (interactive) toast('로그인이 필요해요. 새로고침 버튼을 눌러 주세요'); return; }
    for (const o of S.queue){   // 지난번 실패 표시는 지우고 다시 판단해요
      delete o.err; const f = S.gfiles.find(g => g.id === o.fileId);
      if (!o.fileId || !f) o.err = `${o.y}년 시트가 연결돼 있지 않아요`;
      else if (f.gone) o.err = '시트를 찾을 수 없어요';
      else if (f.newer) o.err = NEWER_ERR;
      else if (f.pshared) o.err = '개인 시트가 다른 사람과 공유돼 있어 저장하지 않았어요';
      else if (f.ro) o.err = '보기 전용 시트라 저장할 수 없어요';
    }
    // 쓰기 직전에 시트 양식을 다시 확인해요 (그새 다른 기기·공유한 사람이 새 양식으로 바꿨을 수 있어요)
    for (const id of [...new Set(S.queue.filter(o => !o.err).map(o => o.fileId))]){
      let v; try { v = await sheetFmtOf(id, tok); } catch(e){ continue; }   // 못 읽으면 아래 저장 단계의 기존 확인에 맡겨요
      if (v <= SHEET_FMT) continue;
      const f = S.gfiles.find(g => g.id === id); if (f){ f.newer = true; gSave(); renderG(); }
      for (const o of S.queue) if (o.fileId === id) o.err = NEWER_ERR;
      newerNotice();
    }
    // 옮기기(personal.js): 들어갈 시트 쪽 작업(mv)이 모두 저장되기 전에는 원래 시트 쪽 지우기(after)를 하지 않아요
    const held = o => (o.hold && o.hold > Date.now()) || (o.after && S.queue.some(q => q.mv === o.after));   // 12/15 hold: 되돌리기를 기다리는 거래 삭제
    // 1) 새 항목 행부터 (행이 밀리니 하나씩)
    for (const op of S.queue.filter(o => !o.err && !held(o) && ['addB', 'addA', 'renB', 'delB', 'renA', 'delA', 'homeA'].includes(o.t))){ curFile = op.fileId; curOps = [op];
      try {
      await sheetWriteRow(op, tok, {homeLab: (mid, small) => homeLabOf(op, mid, small),
        keepRow: () => typeof hideA === 'function' && hideA(op.y, {big: op.big, mid: op.mid, small: op.small}, true)});   // 잔액이 남은 줄은 시트에서 안 지우고 숨김
      } catch(e){   // 이 입력만 실패로 표시하고 다음 입력은 계속 (연결·권한·로그인 문제는 아래에서 한꺼번에) (12/2)
        if (e instanceof TypeError || e.auth || e.status === 403 || e.status === 404) throw e;
        op.err = uerr(e); if (e.busy){ clearTimeout(flushRetryT); flushRetryT = setTimeout(() => flushQueue(false), 60000); } continue;
      }
      if (op.t === 'renA' || op.t === 'delA') try { await holdRekey(op.fileId, {big: op.big, mid: op.mid, small: op.small}, op.t === 'renA' ? op.to : null, tok); } catch(e){ console.warn('hold rekey', e?.message); }   // 보유 종목 줄도 따라가요
      S.queue = S.queue.filter(o => o !== op); saveQueue(); saved++;
    }
    // 1-2) 보유 종목(12/18): 파일마다 한 번에 — 그 항목 줄만 바꿔요
    const byFileH = {}; for (const o of S.queue.filter(o => !o.err && !held(o) && o.t === 'hold')) (byFileH[o.fileId] = byFileH[o.fileId] || []).push(o);
    for (const [fileId, ops] of Object.entries(byFileH)){ curFile = fileId; curOps = ops;
      try { await holdWrite(fileId, ops.map(o => ({big: o.big, mid: o.mid, small: o.small, hold: o.hold})), tok); }
      catch(e){ if (e instanceof TypeError || e.auth || e.status === 403 || e.status === 404) throw e; ops.forEach(o => o.err = uerr(e)); continue; }
      S.queue = S.queue.filter(o => !ops.includes(o)); saveQueue(); saved += ops.length; }
    // 2) 거래 내역·반복 거래·세부분류: 그 달 시트를 읽어 ID로 합친 뒤 블록을 통째로 다시 써요
    const LT = ['tx', 'reps', 'cat'];
    // 옮기기: 들어갈 쪽(mv)을 쓴 뒤에야 원래 쪽 지우기(after)가 풀려서, 풀린 작업이 없을 때까지 몇 번 돌아요
    for (let pass = 0, prog = true; prog && pass < 4; pass++){ prog = false; const byMon = {};
    for (const op of S.queue.filter(o => !o.err && LT.includes(o.t))) (byMon[op.fileId + '|' + op.m] = byMon[op.fileId + '|' + op.m] || []).push(op);
    // 거래 옮기기(personal.js mvPair): 들어갈 시트 쪽(mv)을 먼저 쓰고, 원래 시트에서 지우기(after)는 그게 저장된 뒤에만 해요
    // 12/4: 같은 시트 파일의 여러 달은 한 번에 읽고 한 번에 써요(sheetWriteMonths). 옮기기(mv)가 있는 파일부터
    const byFileM = new Map();
    for (const all of Object.values(byMon).sort((a, z) => z.some(o => o.mv) - a.some(o => o.mv))){
      const ops = all.filter(o => !held(o)); if (!ops.length) continue;
      const k = ops[0].fileId; if (!byFileM.has(k)) byFileM.set(k, []); byFileM.get(k).push({m: ops[0].m, ops}); }
    for (const [fileId, gs] of byFileM){
      curFile = fileId; curOps = gs.flatMap(g => g.ops);
      const W = await sheetWriteMonths(fileId, gs, tok, {catTarget: op => catTarget(op)});
      for (const {m: mm, ops} of gs){ const w = W[mm]; if (!w) continue;
      const {tx, reps} = w;
      const Yl = S.yAll?.[ops[0].y], mk = ops[0].src === 'p';   // 다른 기기·시트에서 넣은 거래도 화면에 바로 반영 (개인 시트면 그쪽만 바꿔요)
      if (Yl?.txMode && ops.some(o => o.t === 'tx')){ const side = t => isP(t.name) === mk, mark = x => ({...x, name: mk ? pOn(x.name) : x.name});
        Yl.tx[mm] = [...(Yl.tx[mm] || []).filter(t => !side(t)), ...tx.map(mark)]; if (reps) Yl.reps[mm] = [...(Yl.reps[mm] || []).filter(r => !side(r)), ...reps.map(mark)];
        for (const q of S.queue) if (q.fileId === fileId && q.m === mm && (q.t === 'tx' || q.t === 'reps') && !ops.includes(q)) applyOp(S.yAll, markOp(q));   // 아직 기다리는 작업(옮긴 거래 지우기 등)은 화면에 그대로
        recalcMonth(Yl, mm); saveYears(); scopeRefresh(); }
      const done = ops.filter(o => !o.err);
      S.queue = S.queue.filter(o => !done.includes(o)); saveQueue(); saved += done.length; if (done.length) prog = true;
      }
    }
    }
    // 3) 값 쓰기: 파일·시트별로 한 번 읽고, 이름으로 칸을 찾아 비교 후 쓰기
    const byFile = {}; for (const op of S.queue.filter(o => !o.err && (o.t === 'b' || o.t === 'a' || o.t === 'p'))) (byFile[op.fileId] = byFile[op.fileId] || []).push(op);
    for (const [fileId, all] of Object.entries(byFile).sort((a, z) => z[1].some(o => o.mv) - a[1].some(o => o.mv))){
      const ops = all.filter(o => !held(o)); if (!ops.length) continue; curFile = fileId; curOps = ops;
      const {done, conflicts} = await sheetWriteValues(fileId, ops, tok);
      S.queue = S.queue.filter(o => !done.includes(o)); saveQueue(); saved += done.length;
      if (conflicts.length && interactive) await resolveConflicts(conflicts);
      else for (const c of conflicts) c.op.conflict = true;
    }
    if (S.queue.some(o => o.after && !o.err && !held(o))) again = true;   // 옮기기: 이번에 들어갈 쪽이 저장됐으면 원래 쪽 지우기를 이어서 해요
    const stuck = S.queue.filter(o => o.err);
    if (stuck.length) toast(`${new Set(stuck.map(o => o.bt || o.id)).size}건을 저장하지 못했어요: ${stuck[0].err}`);   // 건수는 저장 묶음 단위 (12/4)
    else if (saved && interactive) toast(withNote('구글 시트에 저장했어요'));
    S.meta.savedAt = Date.now(); LS.set('meta', S.meta);
  } catch(e){
    const f = curFile && S.gfiles.find(g => g.id === curFile);
    if (f && (e.status === 403 || e.status === 404)){   // 보기 전용·삭제된 시트: 그 시트 입력만 멈추고 나머지는 계속
      if (e.status === 404) f.gone = true; else f.ro = true; gSave();
      for (const o of S.queue) if (o.fileId === curFile) o.err = e.status === 404 ? '시트를 찾을 수 없어요' : '보기 전용 시트라 저장할 수 없어요';
      toast(e.status === 404 ? '시트를 찾을 수 없어 그 시트의 입력은 저장하지 못했어요' : '보기 전용 시트라 그 시트의 입력은 저장하지 못했어요');
      again = S.queue.some(o => o.fileId !== curFile);
    } else {
      // 연결 문제가 아니면 그 입력에 이유를 남겨요(저장 대기 목록에 빨간 글씨). 예전에는 이유 없이 '저장 대기 중'으로만 남았어요 (12/2)
      // 구글 요청 한도·서버 문제(busy)는 잠시 뒤 저절로 다시 저장해요(1분 뒤). 저장 대기 목록엔 이유만 보여 줘요
      if (!(e instanceof TypeError) && !e.auth) for (const o of curOps) if (S.queue.includes(o)) o.err = uerr(e);
      if (e.busy){ clearTimeout(flushRetryT); flushRetryT = setTimeout(() => flushQueue(false), 60000); }
      if (interactive) toast(e instanceof TypeError ? '연결이 불안정해 저장을 미뤘어요. 연결되면 다시 저장할게요' : e.busy ? e.message : '저장하지 못했어요: ' + uerr(e));
    }
  } finally { flushing = false; saveQueue(); render(); if (again) setTimeout(() => flushQueue(false), 0); }
}
window.addEventListener('online', () => flushQueue(false));

// 다른 곳에서 먼저 고친 칸: 하나씩 물어보기
function resolveConflicts(list){
  return new Promise(done => {
    const next = () => {
      const c = list.shift(); if (!c){ closeEd(); return done(); }
      const op = c.op, label = op.t === 'b' ? `${op.m}월 ${op.name}${op.f === 'memo' ? ' 메모' : ''}` : `${op.m}월 ${op.small}`;
      const show = v => op.f === 'memo' ? esc(str(v) || '(비어 있음)') : (toNum(v) == null ? '비어 있음' : fmtWon(toNum(v)) + '원');
      openEd(`<h4>시트 값이 바뀌었어요</h4><div class="esub">앱을 연 뒤 다른 곳에서 '${esc(label)}'이(가) 고쳐졌어요.</div>
        <div class="ecard"><div class="kv"><span>시트의 현재 값</span><b class="num">${show(c.cur)}</b></div><div class="kv"><span>지금 입력한 값</span><b class="num">${show(op.v)}</b></div></div>
        <button class="btn" id="cfMine">내 값으로 저장</button><button class="btn ghost" id="cfTheirs">시트 값 유지</button>`, {noClose: true});
      $('#cfMine').onclick = () => { op.force = true; delete op.conflict; saveQueue(); next(); setTimeout(() => flushQueue(true), 0); };
      $('#cfTheirs').onclick = () => { S.queue = S.queue.filter(o => o !== op); saveQueue();
        applyOp(S.yAll, markOp({...op, v: op.f === 'memo' ? str(c.cur) : toNum(c.cur)})); saveYears(); scopeRefresh(); next(); };
    };
    next();
  });
}

// 저장 대기 목록: 상단 '저장 대기 N건'을 누르면 열려요. 저장할 수 없는 입력은 버릴 수 있어요 (버리면 시트에서 다시 불러와요)
function opLabel(o){
  const m = o.m ? `${o.m}월 ` : '', t = o.tx || {};
  switch (o.t){
    case 'tx': return o.act === 'del' ? `${m}거래 삭제` : `${m}${t.d}일 ${t.memo && t.memo !== '반복' ? t.memo : (t.sub || t.name)} ${fmtWon(t.amt)}원`;
    case 'reps': return `${m}반복 거래 변경`;
    case 'cat': return `${m}${o.name} 세부분류·예산`;
    case 'b': return `${m}${o.name}${o.f === 'memo' ? ' 메모' : ''}`;
    case 'a': return `${m}${o.small} 잔액`;
    case 'p': return `${m}${o.small} 원금`;
    case 'hold': return `${o.small} 보유 종목`;
    case 'addB': return `항목 추가 · ${o.name}`;
    case 'addA': return `자산 항목 추가 · ${o.small}`;
    case 'renA': return `자산 항목 고치기 · ${o.small} → ${o.to.small}`;
    case 'delA': return `자산 항목 삭제 · ${o.small}`;
    case 'homeA': return `홈 분류 · ${o.mid}`;
    case 'renB': return `이름 바꾸기 · ${o.name} → ${o.to}`;
    case 'delB': return `항목 삭제 · ${o.name}`;
  }
  return '입력';
}
// 저장 대기를 한 번 저장한 묶음(bt)으로 (예전 대기 입력은 하나씩)
function qBatches(){ const M = new Map(); for (const o of S.queue){ const k = o.bt || o.id; if (!M.has(k)) M.set(k, []); M.get(k).push(o); } return [...M.values()]; }
function openPending(){
  const draw = () => {
    if (!S.queue.length){ closeEd(); if (S.dropped){ S.dropped = false; syncGoogle(true); } else toast('저장 대기 중인 입력이 없어요'); return; }
    openEd(`<h4>저장 대기 <button class="ex" id="edX">닫기</button></h4>
      <div class="esub">아직 구글 시트에 저장되지 않은 입력이에요. 저장할 수 없는 입력은 삭제하면 시트 내용으로 다시 맞춰요.</div>
      <div class="ecard">${qBatches().map((B, i) => { const o = B.find(x => x.err) || B.find(x => x.conflict) || B[0], more = B.length > 1 ? ` 외 ${B.length - 1}건` : '';
        return `<div class="row"><div class="n">${esc(opLabel(B[0]) + more)}<small>${o.y ? o.y + '년 · ' : ''}${o.err ? `<b class="up">${esc(o.err)}</b>` : o.conflict ? '시트 값과 달라 확인이 필요해요' : '저장 대기 중'}</small></div><button class="pq-drop" data-i="${i}">삭제</button></div>`; }).join('')}</div>
      <button class="btn" id="pqRetry">다시 저장하기</button>`);
    $('#edX').onclick = () => { closeEd(); if (S.dropped){ S.dropped = false; syncGoogle(true); } };
    $('#pqRetry').onclick = () => { closeEd(); flushQueue(true); };
    $('#ed').querySelectorAll('.pq-drop').forEach(b => b.onclick = async () => {
      const B = qBatches()[+b.dataset.i]; if (!B || !(await askDel(`'${opLabel(B[0])}' 입력을 삭제할까요?`, '앱 화면은 시트 내용으로 다시 맞춰요.'))) return;
      S.queue = S.queue.filter(o => !B.includes(o)); saveQueue(); S.dropped = true; updateStatus(); draw();
    });
  };
  draw();
}
