/* ───────── 숨긴 항목 · 중분류 홈 분류 (함께 쓰는 사람과 같이 보여요) ─────────
   - 가계부 항목·자산 항목을 지우면 시트의 기록은 그대로 두고 앱 목록에서만 숨겨요.
   - 구글 시트: 그 해 시트 파일의 앱 전용 속성(appProperties)에 짧은 표시로 저장해요. 같은 시트를 쓰는 사람의 앱도 같은 표시를 읽어요.
       hb0~hb3: 숨긴 가계부 항목, ha0~ha3: 숨긴 자산 항목, mh0~mh1: 중분류의 홈 분류(금융투자·현금·부동산·없음)
       ra0~ra5: 반복 거래를 넣은 달(12/4) — '해시:a3f'(12비트, 1월=1). 넣은 달에서 거래를 지우면(앱·엑셀) 다시 넣지 않아요
       rl0~rl3: 반복 거래 ↔ 자산 항목 연결(12/7) — '반복해시:자산해시'. 잔액 입력 때 지난 잔액에 그 달 반복 금액을 더하거나(부채는 빼서) 미리 채워요
       rr0~rr3: 반복 거래 규칙(12/4) — '해시:u202704'(2027년 4월까지) · '해시:y03'(매년 3월). 없으면 매달.
         달마다 시트에 적힌 반복 목록이 기준이고, 이 규칙은 다음 해 시트를 만들거나 다음 해까지 넣을 때만 써요.
     값은 이름의 짧은 해시(영문·숫자 6자)라 시트 속성에 이름이 드러나지 않아요. 속성 하나는 124바이트까지라 여러 칸에 나눠 담아요.
   - 이 기기 저장·예시 데이터: 이 기기(LS 'ymeta')에만 저장해요.
   - 앱 전용 속성은 함께 쓰는 사람도 바꿀 수 있어서, 읽을 때 모양을 검사하고 맞지 않는 값은 버려요. 화면에는 쓰지 않아요(해시만 비교). */
const META_KEYS = {hb: 4, ha: 4, mh: 2, rr: 4, ra: 6, rl: 4}, META_RA = /^[0-9a-f]{3}$/, META_HASH = /^[0-9a-z]{6}$/, META_RR = /^(u20\d\d(0[1-9]|1[0-2])|y(0[1-9]|1[0-2]))$/, META_G = {i: 'invest', c: 'cash', e: 'estate', n: 'none'};
let META = LS.get('ymeta', {}) || {};
onAccountForget(() => { META = {}; });
const mHash = s => ('000000' + hash36(String(s))).slice(-6);
const metaOf = y => { const v = META[y] = META[y] || {}; v.hb = Array.isArray(v.hb) ? v.hb : []; v.ha = Array.isArray(v.ha) ? v.ha : []; v.mh = v.mh && typeof v.mh === 'object' ? v.mh : {}; v.rr = v.rr && typeof v.rr === 'object' ? v.rr : {}; v.ra = v.ra && typeof v.ra === 'object' ? v.ra : {}; v.rl = v.rl && typeof v.rl === 'object' ? v.rl : {}; return v; };
const bHide = (kind, name) => mHash('b|' + kind + '|' + name), aHide = a => mHash('a|' + a.big + '|' + a.mid + '|' + a.small), mhKey = (big, mid) => mHash('m|' + big + '|' + mid);
const isHidB = (y, kind, name) => !!META[y] && metaOf(y).hb.includes(bHide(kind, name));
const isHidA = (y, a) => !!META[y] && metaOf(y).ha.includes(aHide(a));
function setHid(y, type, h, on, follow = true){
  // 다음 해 시트가 이미 있으면 숨김·다시 보이기도 다음 해에 똑같이 해요 (분류·자산 항목을 다음 해에도 맞추는 것과 같이)
  if (follow && S.years?.[y + 1] && canEdit(y + 1)) setHid(y + 1, type, h, on, false);
  const M = metaOf(y), L = M[type], has = L.includes(h);
  if (on === has) return false;
  M[type] = on ? [...L, h] : L.filter(x => x !== h);
  metaSave(y); return true;
}
const hideB = (y, kind, name, on = true) => setHid(y, 'hb', bHide(kind, name), on);
const hideA = (y, a, on = true) => setHid(y, 'ha', aHide(a), on);
// 시트 속성 값으로 묶기·풀기
function metaPack(M){
  const out = {};
  for (const [k, n] of Object.entries(META_KEYS)){
    const items = k === 'mh' ? Object.entries(M.mh || {}).map(([h, g]) => h + ':' + (Object.keys(META_G).find(c => META_G[c] === g) || 'n'))
      : k === 'rr' ? Object.entries(M.rr || {}).filter(([h, c]) => META_HASH.test(h) && META_RR.test(c)).map(([h, c]) => h + ':' + c)
      : k === 'rl' ? Object.entries(M.rl || {}).filter(([h, c]) => META_HASH.test(h) && META_HASH.test(c)).map(([h, c]) => h + ':' + c)
      : k === 'ra' ? Object.entries(M.ra || {}).filter(([h, c]) => META_HASH.test(h) && META_RA.test(c) && c !== '000').map(([h, c]) => h + ':' + c) : (M[k] || []);
    const per = Math.floor(120 / (k === 'mh' ? 9 : k === 'rr' ? 15 : k === 'ra' ? 11 : k === 'rl' ? 14 : 7));
    for (let i = 0; i < n; i++){ const part = items.slice(i * per, (i + 1) * per); out[k + i] = part.length ? part.join(',') : null; }
  }
  return out;
}
function metaUnpack(p){
  const M = {hb: [], ha: [], mh: {}, rr: {}, ra: {}, rl: {}};
  for (const [k, n] of Object.entries(META_KEYS)) for (let i = 0; i < n; i++){
    const v = p?.[k + i]; if (typeof v !== 'string' || v.length > 124) continue;
    for (const x of v.split(',')){
      if (k === 'mh'){ const [h, c] = x.split(':'); if (META_HASH.test(h) && META_G[c]) M.mh[h] = META_G[c]; }
      else if (k === 'rr'){ const [h, c] = x.split(':'); if (META_HASH.test(h) && META_RR.test(c || '')) M.rr[h] = c; }
      else if (k === 'ra'){ const [h, c] = x.split(':'); if (META_HASH.test(h) && META_RA.test(c || '')) M.ra[h] = c; }
      else if (k === 'rl'){ const [h, c] = x.split(':'); if (META_HASH.test(h) && META_HASH.test(c || '')) M.rl[h] = c; }
      else if (META_HASH.test(x) && !M[k].includes(x)) M[k].push(x);
    }
  }
  return M;
}
// 저장: 이 기기 + (구글 시트면) 그 해 시트 속성. 고칠 수 있는 시트만 써요
const metaDirty = new Set(); let metaT = null;
function metaSave(y){
  LS.set('ymeta', META);
  if (!S.isGoogle || !gfileOf(y) || !canEdit(y)) return;
  metaDirty.add(y); clearTimeout(metaT); metaT = setTimeout(metaFlush, 600);
}
async function metaFlush(){
  const ys = [...metaDirty]; metaDirty.clear(); if (!ys.length) return;
  try { const tok = await gToken(false); if (!tok) return;
    for (const y of ys){ const f = gfileOf(y), pf = gfileOf(y, 'p'), [Ms, Mp] = metaSplit(y);
      if (f && canEdit(y)) await setProps([f], metaPack(Ms), tok);
      if (pf && !pf.ro && !pf.gone) await setProps([pf], metaPack(Mp), tok); } }
  catch(e){ console.warn('meta save', e?.message); }
}
// 개인 시트(personal.js)가 있는 해: 개인 항목의 숨김·개인에만 있는 중분류의 홈 분류는 개인 시트 속성에만 적어요 (공유 시트에 흔적을 남기지 않게)
function metaSplit(y){
  const M = metaOf(y), Y = S.yAll?.[y];
  if (!gfileOf(y, 'p') || !Y) return [M, {hb: [], ha: [], mh: {}, rr: {}, ra: {}, rl: {}}];
  const pb = new Set(), pa = new Set(), pm = new Set(), sm = new Set();
  for (const L of Object.values(Y.budget || {})) for (const i of L || []) if (isP(i.name)) pb.add(bHide(i.kind, i.name));
  for (const a of Y.assets || []){ if (isP(a.small)){ pa.add(aHide(a)); pm.add(mhKey(a.big, a.mid)); } else sm.add(mhKey(a.big, a.mid)); }
  const mhS = {}, mhP = {}; for (const [h, g] of Object.entries(M.mh || {})) (pm.has(h) && !sm.has(h) ? mhP : mhS)[h] = g;
  const pr = new Set(); for (const L of Object.values(Y.reps || {})) for (const r of L || []) if (isP(r.name)) pr.add(rrKey(r));   // 개인 반복 거래 규칙은 개인 시트에만
  const rrS = {}, rrP = {}; for (const [h, c] of Object.entries(M.rr || {})) (pr.has(h) ? rrP : rrS)[h] = c;
  const raS = {}, raP = {}; for (const [h, c] of Object.entries(M.ra || {})) (pr.has(h) ? raP : raS)[h] = c;
  const rlS = {}, rlP = {}; for (const [h, c] of Object.entries(M.rl || {})) (pr.has(h) || pa.has(c) ? rlP : rlS)[h] = c;   // 개인 반복이나 개인 자산과 이은 것은 개인 시트에만
  return [{hb: M.hb.filter(h => !pb.has(h)), ha: M.ha.filter(h => !pa.has(h)), mh: mhS, rr: rrS, ra: raS, rl: rlS}, {hb: M.hb.filter(h => pb.has(h)), ha: M.ha.filter(h => pa.has(h)), mh: mhP, rr: rrP, ra: raP, rl: rlP}];
}
// 동기화 뒤 뒤에서: 연결된 시트들의 표시를 읽어요 (바뀌었으면 다시 그려요)
let metaLoading = false;
async function metaLoad(){
  if (metaLoading || !S.isGoogle || !navigator.onLine) return;
  metaLoading = true;
  try {
    const tok = await gToken(false); if (!tok) return;
    const before = JSON.stringify(META) + JSON.stringify(MID_HOME);
    const got = {};   // 해마다 공유 시트 + 개인 시트 표시를 합쳐요
    for (const f of S.gfiles.filter(f => f.year && f.mime === MIME_SHEET && !f.gone).sort((a, z) => (a.kind === 'p') - (z.kind === 'p'))){
      if (metaDirty.has(f.year)) continue;   // 아직 저장 전인 내 변경이 있으면 덮지 않아요
      try { const j = await (await drive(`${encodeURIComponent(f.id)}?fields=appProperties`, {cache: 'no-store'}, tok)).json();
        const U = metaUnpack(j.appProperties || {}), G = got[f.year];
        const M = G ? {hb: [...new Set([...G.hb, ...U.hb])], ha: [...new Set([...G.ha, ...U.ha])], mh: {...G.mh, ...U.mh}, rr: {...G.rr, ...U.rr}, ra: raMerge(G.ra, U.ra), rl: {...G.rl, ...U.rl}} : U; got[f.year] = M; META[f.year] = M;
        for (const a of S.years[f.year]?.assets || []){ const g = M.mh[mhKey(a.big, a.mid)]; if (g && MID_HOME[a.big + '|' + a.mid] !== g) MID_HOME[a.big + '|' + a.mid] = g; } }
      catch(e){}
    }
    LS.set('ymeta', META); LS.set('midHome', MID_HOME);
    if (JSON.stringify(META) + JSON.stringify(MID_HOME) !== before) render();
  } catch(e){} finally { metaLoading = false; if (!metaReady){ metaReady = true; if (typeof applyReps === 'function') applyReps(); } }
}
// 중분류 홈 분류를 고치면 그 중분류가 있는 해의 시트에도 적어요
function metaMidHome(big, mid, g){
  for (const y of yearsList()) if ((S.years[y]?.assets || []).some(a => a.big === big && a.mid === mid)){
    const M = metaOf(y), k = mhKey(big, mid); if (g) M.mh[k] = g; else delete M.mh[k]; metaSave(y); }
}

// 12/4 반복 거래 규칙 (기간·매년). 반복 ID(이름·항목·메모)의 짧은 해시로 저장 — 시트 속성에 이름이 드러나지 않아요
//  rule: {t: 'm'} 매달 · {t: 'u', y, m} 그 달까지 · {t: 'y', m} 매년 그 달
const rrKey = r => mHash('r|' + repId(r));
const rrDec = c => !c || !META_RR.test(c) ? {t: 'm'} : c[0] === 'y' ? {t: 'y', m: +c.slice(1)} : {t: 'u', y: +c.slice(1, 5), m: +c.slice(5)};
const rrEnc = R => R?.t === 'y' ? 'y' + String(R.m).padStart(2, '0') : R?.t === 'u' ? 'u' + R.y + String(R.m).padStart(2, '0') : null;
const repRule = (y, r) => rrDec(META[y] ? metaOf(y).rr[rrKey(r)] : null);
// 반복 거래를 넣은 달(12비트). 두 시트(공유·개인)·다른 기기에서 읽은 값은 합쳐요(한 번 넣은 달은 계속 넣은 달)
const raMerge = (A = {}, B = {}) => { const o = {...A}; for (const [h, c] of Object.entries(B)) o[h] = ((parseInt(o[h] || '0', 16) | parseInt(c, 16)) & 4095).toString(16).padStart(3, '0'); return o; };
const raGet = (y, r) => META[y] ? parseInt(metaOf(y).ra[rrKey(r)] || '0', 16) : 0;
function raSet(y, r, bits, save = true){ if (!S.years?.[y] && !S.yAll?.[y]) return; const M = metaOf(y), k = rrKey(r), c = (bits & 4095).toString(16).padStart(3, '0');
  if ((M.ra[k] || '000') === c) return; if (c === '000') delete M.ra[k]; else M.ra[k] = c; if (save) metaSave(y); }
let metaReady = false;   // 구글: 이번에 앱을 연 뒤 시트 속성(넣은 달 표시)을 한 번 읽었는지 — 읽기 전엔 반복 거래를 넣지 않아요(새 기기에서 지운 거래가 되살아나지 않게)
function setRepRule(y, r, R){ if (!S.years?.[y]) return; const M = metaOf(y), k = rrKey(r), c = rrEnc(R);
  if ((M.rr[k] || null) === c) return; if (c) M.rr[k] = c; else delete M.rr[k]; metaSave(y); }
// 규칙대로 그 해(Y)에 넣을 달 (from: 그 해에서 처음 넣을 수 있는 달)
function rrMonths(R, Y, from = 1){
  const all = Array.from({length: 13 - from}, (_, i) => from + i);
  if (R.t === 'y') return all.filter(m => m === R.m);
  if (R.t === 'u') return Y > R.y ? [] : all.filter(m => Y < R.y || m <= R.m);
  return all;
}

// 12/7 #27: 반복 거래 ↔ 자산 항목 연결. 자산은 aHide와 같은 해시(대분류|중분류|항목)로 — 이름이 시트 속성에 드러나지 않아요
const repLinkGet = (y, r) => META[y] ? metaOf(y).rl[rrKey(r)] || null : null;
function repLinkSet(y, r, a){ if (!S.years?.[y]) return; const M = metaOf(y), k = rrKey(r), c = a ? aHide(a) : null;
  if ((M.rl[k] || null) === c) return; if (c) M.rl[k] = c; else delete M.rl[k]; metaSave(y); if (typeof assetAutoSoon === 'function') assetAutoSoon(); }
const repLinkAsset = (y, r) => { const h = repLinkGet(y, r); return h ? (S.years[y]?.assets || []).find(a => aHide(a) === h) || null : null; };
// 그 달 그 자산에 이어진 반복 거래(그 달 실제로 들어간 거래 기준, 지운 달은 빼요) — 날짜 순 [{d, v}]. 부채는 갚은 만큼 줄어서 v가 음수
// Ym: 연도별 데이터(기본은 보기 S.years, 자동 입력은 S.yAll) — 자산은 이름 해시로 찾아서 어느 해 목록의 항목이든 돼요
function repLinkSteps(y, m, a, Ym = S.years){
  const Y = Ym?.[y]; if (!Y || !META[y]) return []; const h = aHide(a), L = metaOf(y).rl, out = [], sg = a.big === '부채' ? -1 : 1;
  for (const r of Y.reps?.[m] || []){ if (L[rrKey(r)] !== h) continue; const id = repId(r);
    const d = Math.min(r.day, daysIn(y, m)), T = (Y.tx?.[m] || []).filter(x => !x.skip && Number.isFinite(+x.amt));
    const hit = T.filter(x => x.id === id); for (const x of hit.length ? hit : T.filter(x => /^R/.test(x.id) && x.d === d && x.kind === r.kind && x.name === r.name && (x.sub || '') === (r.sub || ''))) out.push({d: x.d || d, v: sg * +x.amt}); }
  return out.sort((p, q) => p.d - q.d);
}
// 합: lim일까지 들어간 것만(기본은 그 달 전체)
const repLinkDelta = (y, m, a, lim = 99, Ym) => repLinkSteps(y, m, a, Ym).reduce((t, s) => s.d <= lim ? t + s.v : t, 0);
