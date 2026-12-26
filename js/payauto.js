/* ───────── 결제 알림 자동 기록 (안드로이드 알림 읽기 · 아이폰 iOS 27 단축어, 12/26) ─────────
   - 휴대폰 설정에서 '알림 접근'을 허용하고 여기서 고른 카드사 앱 알림만 읽어요(PayListenerService).
     읽은 결제(가게·금액·카드)는 앱 전용 저장소에만 쌓이고, 앱을 열면 가계부에 넣어요. 서버로는 보내지 않아요.
   - 가게를 이미 한 번 분류했으면 그 항목으로 바로 넣고, 처음 보는 가게는 홈 '확인할 결제'에 모아 항목을 고르게 해요.
   - 알림 버튼: [그대로] [나눠 냄](→ 내 몫만 남기기) [빼기](→ 거래 지우기)
   - 앱 잠금 중이면 휴대폰 알림에 금액·가게를 보이지 않아요(네이티브가 conf.lock으로 처리).
   - 아이폰: 앱이 알림을 못 읽어서, 사용자가 만든 단축어 자동화(카드사 앱 알림 → '결제 알림 기록')가 알림 글자를 넘겨요(PayAuto.swift).
   저장: 'pa' {on, apps} 이 휴대폰 설정 · 'pam' {map: {가게: 'kind|name|sub'}, cards: {카드: 결제수단}} · 'pac' 확인할 결제 (계정별) */
const PA_APPS = [
  ['com.shcard.smartpay', '신한 SOL페이'], ['com.kbcard.cxh.appcard', 'KB Pay'], ['kr.co.samsungcard.mpocket', '삼성카드'],
  ['net.ib.android.smcard', '모니모'], ['com.hyundaicard.appcard', '현대카드'], ['nh.smart.nhallonepay', 'NH pay'],
  ['com.kakao.talk', '카카오톡 카드 알림톡'], ['viva.republica.toss', '토스']];
const PA_ID = /^[a-z0-9]{12}$/;
const paCfg = () => Object.assign({on: false, apps: []}, LS.get('pa', {}));
const paMem = () => { const v = LS.get('pam', {}); return {map: v.map && typeof v.map === 'object' ? v.map : {}, cards: v.cards && typeof v.cards === 'object' ? v.cards : {}}; };
const paChk = () => { const v = LS.get('pac', []); return Array.isArray(v) ? v : []; };
let PA_FAKE = null;   // 시험용 가짜 저장소(tools/qa/pay-checks.js)
const PA_IOS = (() => { try { return window.Capacitor?.getPlatform?.() === 'ios'; } catch(e){ return false; } })();
const paPlug = () => PA_FAKE || ((NATIVE && (IS_ANDROID || PA_IOS)) ? nativePlugin('PayAuto') : null);
const paMerch = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const paItemLabel = k => { const it = wqParse(k); return it ? wqLabel(it) : ''; };
let paBusy = false;

// 네이티브에 넘기는 설정: 켬 여부, 고른 앱, 앱 잠금, 가게 → 항목 이름(알림 글자용)
async function paPush(P = paPlug()){
  if (!P?.setConf) return;
  const c = paCfg(), M = paMem(), map = {};
  for (const [m, k] of Object.entries(M.map).slice(-300)) { const l = paItemLabel(k); if (l) map[m] = l; }
  const on = c.on && !!S.model && ['google', 'local'].includes(S.source) && !!S.use?.ledger;
  await P.setConf({data: JSON.stringify({on, apps: c.apps.filter(p => PA_APPS.some(a => a[0] === p)), lock: typeof lockCfg === 'function' && !!lockCfg().on, map})}).catch(() => {});
}

// 결제 → 거래. 같은 결제가 두 번 들어가지 않게 거래 id를 'P'+결제 id로 만들어요.
const paTxId = id => 'P' + id + (S.isGoogle && typeof MY_TAG === 'string' && MY_TAG ? '.' + MY_TAG : '');
function paFind(id){   // 넣어 둔 결제 거래 찾기 → {y, m, t}
  for (const [y, Y] of Object.entries(S.yAll || {})) for (const [m, L] of Object.entries(Y?.tx || {}))
    for (const t of L || []) if (String(t.id).split('.')[0] === 'P' + id) return {y: +y, m: +m, t};
  return null;
}
function paTxOp(e, k){
  const it = wqParse(k), dt = new Date(e.t), y = dt.getFullYear(), m = dt.getMonth() + 1;
  return {t: 'tx', y, m, act: 'set', tx: {id: paTxId(e.id), d: dt.getDate(), kind: it.kind, name: it.name, sub: it.sub || '', amt: e.a, pay: paMem().cards[e.c] || '', memo: e.m, skip: false}};
}

async function paImport(P = paPlug()){   // P: 시험할 때 가짜 저장소를 넘겨요
  if (!P?.take || paBusy || !S.model || (typeof TOUR !== 'undefined' && TOUR.on)) return 0;
  if (!['google', 'local'].includes(S.source)) return 0;
  paBusy = true;
  try {
    let L, D, sp = ''; try { const r = await P.take(); L = JSON.parse(r?.data || '[]'); D = JSON.parse(r?.del || '[]'); sp = String(r?.split || ''); } catch(e){ return 0; }
    if (PA_ID.test(sp)) setTimeout(() => paSplitOpen(`${APP_SCHEME}://pay?split=${sp}`), 50);   // 아이폰 알림 [나눠 냄]은 앱이 열릴 때 넘겨받아요
    if (!Array.isArray(L)) L = []; if (!Array.isArray(D)) D = [];
    if (!L.length && !D.length) return 0;
    const now = Date.now(), M = paMem(), ops = [], done = [], dels = [];
    let chk = paChk(), nChk = 0, nDel = 0;
    for (const e0 of L.slice(0, 300)){
      const id = String(e0?.id || ''), a = Math.round(+e0?.a), t = +e0?.t, m = paMerch(e0?.m), c = String(e0?.c || '').slice(0, 20);
      if (!PA_ID.test(id) || !(a > 0 && a <= 1e10) || !(t > now - 400 * 864e5 && t < now + 864e5)){ if (id) done.push(id); continue; }   // 모양이 이상한 기록은 버려요
      const e = {id, a, t, m, c}, y = new Date(t).getFullYear();
      if (+e0.x === 1){   // 이미 넣은 결제의 승인취소: 같은 카드·금액·가게의 결제 거래를 지워요
        const ci = chk.findIndex(x => x.a === a && x.c === c && x.m === m);
        if (ci >= 0) { chk.splice(ci, 1); nDel++; }
        else {
          let hit = null;
          for (const [yy, Y] of Object.entries(S.yAll || {})) for (const [mm, TL] of Object.entries(Y?.tx || {}))
            for (const x of TL || []) if (!hit && /^P[a-z0-9]{12}/.test(x.id) && x.memo === m && x.amt === a && canEdit(+yy)) hit = {y: +yy, m: +mm, id: x.id};
          if (hit){ ops.push({t: 'tx', y: hit.y, m: hit.m, act: 'del', tx: {id: hit.id}}); nDel++; }
        }
        done.push(id); continue;
      }
      if (paFind(id) || chk.some(x => x.id === id)){ done.push(id); continue; }
      const k = m && M.map[m];
      if (k && wqParse(k)){
        if (!S.yAll?.[y] || !canEdit(y)) continue;   // 그해 시트가 아직 없거나 고칠 수 없으면 대기열에 남겨 둬요
        ops.push(paTxOp(e, k));
      } else { chk.push(e); nChk++; }
      done.push(id);
    }
    for (const id0 of D.slice(0, 300)){   // 알림에서 [빼기]를 누른 결제
      const id = String(id0 || ''); if (!PA_ID.test(id)) continue;
      const ci = chk.findIndex(x => x.id === id);
      if (ci >= 0) { chk.splice(ci, 1); nDel++; dels.push(id); continue; }
      const f = paFind(id);
      if (f && !canEdit(f.y)) continue;
      if (f) { ops.push({t: 'tx', y: f.y, m: f.m, act: 'del', tx: {id: f.t.id}}); nDel++; }
      dels.push(id);
    }
    chk = chk.slice(-100); LS.set('pac', chk);
    if (ops.length) commit(ops, true);
    if (done.length || dels.length) await P.ack({ids: JSON.stringify(done), dels: JSON.stringify(dels)}).catch(() => {});
    const nAdd = ops.filter(o => o.act === 'set').length;
    if (nAdd || nChk || nDel) toast([nAdd && `결제 ${nAdd}건을 넣었어요`, nChk && `확인할 결제 ${nChk}건`, nDel && `${nDel}건을 뺐어요`].filter(Boolean).join(' · '));
    if ((nChk || nDel) && !ops.length) render();
    return nAdd;
  } finally { paBusy = false; }
}

// 홈 '확인할 결제' 카드
function payHome(){
  const L = paChk(); if (!L.length || !paPlug()) return '';
  const sum = L.reduce((t, e) => t + e.a, 0);
  return `<section class="card hpay" data-act="payChk" role="button" tabindex="0">
    <div class="hl-top"><span class="label">확인할 결제 ${L.length}건</span><span class="go">›</span></div>
    <div class="sub num">${esc(L.slice(-2).reverse().map(e => (e.m || '결제') + ' ' + fmtWon(e.a) + '원').join(', '))}${L.length > 2 ? ` 외 ${L.length - 2}건` : ''} · 합계 ${fmtWon(sum)}원</div>
  </section>`;
}
const paWhen = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function payCheckList(){
  const L = paChk().slice().reverse(); if (!L.length) return render();
  const P = pickSheet({title: '확인할 결제', cls: 'pchk', html: L.map(e => `<button type="button" class="pli pchk-r" data-id="${esc(e.id)}"><span>${esc(e.m || '결제')}<small>${esc(paWhen(e.t) + (e.c ? ' · ' + e.c : ''))}</small></span><b class="num">${fmtWon(e.a)}원</b></button>`).join('')});
  P.body.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { P.close(); payClassify(b.dataset.id); });
}
// 처음 보는 가게: 항목을 고르면 거래로 넣고, 그 가게는 다음부터 그 항목으로 바로 넣어요
function payClassify(id){
  const e = paChk().find(x => x.id === id); if (!e) return;
  const dt = new Date(e.t), y = dt.getFullYear(), m = dt.getMonth() + 1;
  if (!S.yAll?.[y] || !canEdit(y)) return toast(typeof editNote === 'function' ? editNote(y) : `${y}년 가계부가 없어요`);
  itemPicker({y, m, mode: 0, cur: {kind: null, name: null, sub: ''}, U: usage(y), title: (e.m || '결제') + ' ' + fmtWon(e.a) + '원', onPick: r => {
    if (!r?.kind || !r?.name) return;
    const k = [r.kind, r.name, r.sub || '', ''].join('|');
    if (e.m){ const M = paMem(); delete M.map[e.m]; M.map[e.m] = k; const ks = Object.keys(M.map); if (ks.length > 500) for (const x of ks.slice(0, ks.length - 500)) delete M.map[x]; LS.set('pam', M); }
    LS.set('pac', paChk().filter(x => x.id !== id));
    commit([paTxOp(e, k)]); paPush();
    toast(`${wqLabel(r)}에 넣었어요`);
  }});
}

// 알림 [나눠 냄] → 내 몫만 남기기 (12/26 결정 1.A)
function paSplitOpen(u){
  const q = String(u || '').match(new RegExp(`^${APP_SCHEME}://pay\\?split=([a-z0-9]{12})$`)); if (!q) return;
  setTimeout(async () => {
    if (!S.model) return go('home');
    await paImport();
    const id = q[1], f = paFind(id), c = paChk().find(x => x.id === id);
    const a0 = f ? f.t.amt : c?.a; if (!(a0 > 0)) return go('home');
    if (f && !canEdit(f.y)) return toast(editNote(f.y));
    go('home');
    const r = await popForm({title: '나눠 냄', ok: '저장',
      body: `<div class="pf-big num">${fmtWon(a0)}원</div>` + pfLab('몇 명이서') + segH('paN', [['2', '2명'], ['3', '3명'], ['4', '4명'], ['5', '5명'], ['0', '직접']], '2')
        + `<div id="paMW" hidden>${pfLab('내 몫')}<input class="pf-in" id="paM" inputmode="numeric" autocomplete="off"></div>`,
      onOpen: el => { const W = el.querySelector('#paMW'), sync = () => { W.hidden = segVal(el, 'paN') !== '0'; };
        el.querySelectorAll('#paN button').forEach(x => x.addEventListener('click', () => setTimeout(sync))); sync(); bindWon(el.querySelector('#paM'), () => {}); },
      onOk: el => { const n = +segVal(el, 'paN');
        const mine = n ? Math.round(a0 / n) : Math.round(parseWon(el.querySelector('#paM').value));
        if (!(mine > 0 && mine <= a0)) return toast('내 몫을 넣어 주세요');
        return {mine, n}; }});
    if (!r) return;
    const note = r.n ? ` (${r.n}명 나눔)` : ' (나눔)';
    if (f){ const t = f.t; commit([{t: 'tx', y: f.y, m: f.m, act: 'set', tx: {...t, amt: r.mine, memo: String(t.memo || '').replace(/ \((\d명 )?나눔\)$/, '') + note}}]); }
    else { LS.set('pac', paChk().map(x => x.id === id ? {...x, a: r.mine} : x)); render(); }
    toast(`내 몫 ${fmtWon(r.mine)}원만 남겼어요`);
  }, 300);
}

/* 설정 › 결제 알림 */
let paGranted = false, paInst = {}, paLast = 0, paOk = true;   // paOk: 아이폰은 알림 받기 자동화가 생긴 iOS 27부터(네이티브가 알려 줌)
async function paStatus(){
  const P = paPlug(); if (!P?.status) return;
  try { const r = await P.status(); paGranted = !!r.granted; paLast = +r.last || 0; paOk = r.ok !== false; paInst = {}; for (const a of JSON.parse(r.apps || '[]')) paInst[a.pkg] = !!a.installed; } catch(e){}
}
function paSave(c){ LS.set('pa', c); paPush(); paSync(); }
async function paTurnOn(){
  if (PA_IOS){ await paPlug()?.askNoti?.().catch(() => {}); return paSave({...paCfg(), on: true}); }   // 아이폰: 우리 알림 권한만 물어요(읽기는 사용자가 만든 단축어가 해요)
  await paStatus();
  if (!paGranted){
    // 구글 플레이 '눈에 띄는 공개': 알림 접근 화면으로 보내기 전에 무엇을 읽고 어디에 두는지 먼저 알려요
    const ok = await ask('고른 카드사 앱의 결제 알림에서 가게·금액·카드만 읽어 이 휴대폰 안의 가계부에 넣어요.', {title: '결제 알림 읽기', ok: '허용하러 가기'});
    if (!ok) return paSync();
    const c = paCfg(); if (!c.apps.length) c.apps = PA_APPS.filter(a => paInst[a[0]] && a[0] !== 'com.kakao.talk' && a[0] !== 'viva.republica.toss').map(a => a[0]);
    c.on = true; LS.set('pa', c); paPush();
    await paPlug()?.askNoti?.().catch(() => {});
    await paPlug()?.openSettings?.().catch(() => {});
    return;
  }
  await paPlug()?.askNoti?.().catch(() => {});
  const c = paCfg(); c.on = true; if (!c.apps.length) c.apps = PA_APPS.filter(a => paInst[a[0]] && a[0] !== 'com.kakao.talk' && a[0] !== 'viva.republica.toss').map(a => a[0]);
  paSave(c);
}
async function paSync(){
  const sec = $('#sPaSec'); if (!sec) return;
  sec.hidden = !paPlug() || !S.use?.ledger;
  if (sec.hidden) return;
  await paStatus();
  if (!paOk){ sec.hidden = true; return; }
  const c = paCfg(), on = c.on && (paGranted || PA_IOS);
  $('#svPa').textContent = on ? '켜짐' : c.on ? '허용 필요' : '꺼짐';
  seg('#segPa', on ? 'on' : 'off', v => { if (v === 'on') paTurnOn(); else paSave({...paCfg(), on: false}); });
  const L = $('#paList'); if (!L) return;
  const rows = [];
  if (PA_IOS){   // 아이폰: 단축어 자동화 만들기 · 마지막으로 받은 때
    const ago = paLast ? Math.round((Date.now() - paLast) / 60000) : -1;
    rows.push(`<h5 class="shd">단축어 자동화</h5>`,
      ...['단축어 › 자동화 › 새 자동화', '알림 › 카드사 앱 고르기', '바로 실행', `동작 '결제 알림 기록' › 본문·제목에 알림 내용`].map((t, i) => `<div class="srow srow-info pa-step"><b>${i + 1}</b><span>${esc(t)}</span></div>`),
      '<button class="srow" id="paShort"><span>단축어 열기</span><i>›</i></button>',
      `<div class="srow srow-info"><span>받은 결제</span><em>${ago < 0 ? '아직 없음' : ago < 1 ? '방금' : ago < 60 ? ago + '분 전' : ago < 1440 ? Math.round(ago / 60) + '시간 전' : Math.round(ago / 1440) + '일 전'}</em></div>`);
  }
  if (!PA_IOS && c.on && !paGranted) rows.push('<button class="srow" id="paGrant"><span>알림 접근 허용</span><em>꺼짐</em><i>›</i></button>');
  const apps = PA_APPS.filter(a => paInst[a[0]] || c.apps.includes(a[0]));
  if (!PA_IOS) rows.push(`<h5 class="shd">카드사 앱</h5>`);
  if (!PA_IOS) rows.push(...(apps.length ? apps.map(a => `<button class="srow" data-pk="${esc(a[0])}"><span>${esc(a[1])}${paInst[a[0]] ? '' : '<small>설치 안 됨</small>'}</span><em class="${c.apps.includes(a[0]) ? 'on' : ''}">${c.apps.includes(a[0]) ? '읽기' : '안 읽기'}</em></button>`)
    : ['<div class="srow srow-info"><span>지원하는 카드사 앱이 없어요</span></div>']));
  const M = paMem(), cards = [...new Set([...Object.keys(M.cards), ...paChk().map(e => e.c).filter(Boolean)])];
  if (cards.length){
    rows.push(`<h5 class="shd">카드별 결제수단</h5>`);
    rows.push(...cards.map(k => `<button class="srow" data-cd="${esc(k)}"><span>${esc(k)}</span><em>${esc(M.cards[k] || '없음')}</em><i>›</i></button>`));
  }
  const nMap = Object.keys(M.map).length;
  if (nMap) rows.push(`<h5 class="shd">기억한 가게</h5><button class="srow" id="paForget"><span>가게 ${nMap}곳</span><em>모두 잊기</em></button>`);
  if (window.ALV_DEV) rows.push(`<h5 class="shd">테스트</h5><button class="srow" id="paTest"><span>가짜 결제 알림 보내기</span><i>›</i></button>`);   // 테스트 빌드에만
  L.innerHTML = rows.join('');
  L.querySelector('#paGrant')?.addEventListener('click', () => paPlug()?.openSettings?.().catch(() => {}));
  L.querySelector('#paShort')?.addEventListener('click', () => paPlug()?.openSettings?.().catch(() => {}));
  L.querySelector('#paTest')?.addEventListener('click', () => paTest());
  L.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { const n = paCfg(), p = b.dataset.pk;
    n.apps = n.apps.includes(p) ? n.apps.filter(x => x !== p) : [...n.apps, p]; paSave(n); });
  L.querySelectorAll('[data-cd]').forEach(b => b.onclick = () => { const k = b.dataset.cd;
    payPicker(paMem().cards[k] || '', p => { const n = paMem(); if (p) n.cards[k] = p; else delete n.cards[k]; LS.set('pam', n); paSync(); }); });
  L.querySelector('#paForget')?.addEventListener('click', async () => {
    const ok = await ask('다음 결제부터 가게마다 항목을 다시 골라요.', {title: '기억한 가게 잊기', ok: '잊기'});
    if (ok){ const n = paMem(); n.map = {}; LS.set('pam', n); paPush(); paSync(); } });
}

// 테스트 빌드: 카드사 알림 예시를 진짜 알림을 받은 것처럼 처리해요(네이티브도 테스트 빌드에서만 받아요)
const PA_SAMPLES = [
  ['신한카드', '신한카드(1234)승인 홍*동 12,800원(일시불)12/26 12:30 김밥천국 누적120,190원'],
  ['KB Pay', 'KB국민카드1234승인\n홍*동님\n48,000원 일시불\n12/26 19:30\n을지로골뱅이\n누적 1,234,000원'],
  ['삼성카드', '삼성1234승인 홍*동\n4,500원 일시불\n12/26 08:10 스타벅스'],
  ['신한카드', '신한카드(1234)승인취소 홍*동 12,800원 12/26 12:40 김밥천국']];
let paTestN = 0;
async function paTest(){
  const P = paPlug(); if (!P?.test || !paCfg().on) return toast('결제 알림을 먼저 켜 주세요');
  const [t, b] = PA_SAMPLES[paTestN++ % PA_SAMPLES.length];
  await P.test({title: t, text: b}).then(() => toast('가짜 결제 알림을 보냈어요')).catch(() => toast('테스트 빌드에서만 돼요'));
}

if (NATIVE && (IS_ANDROID || PA_IOS)){
  const App = nativePlugin('App');
  if (IS_ANDROID){ App?.addListener('appUrlOpen', e => paSplitOpen(e.url)); App?.getLaunchUrl?.().then(r => paSplitOpen(r?.url)).catch(() => {}); }   // 아이폰은 take()의 split으로 받아요(밖에서 주소로 못 열게)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => { paImport(); paPush(); if (document.querySelector('.spage.on[data-page="pay"]')) paSync(); }, 1300); });
  onAccountForget?.(() => { const P = paPlug(); P?.clear?.().then(() => paPush(P)).catch(() => {}); });   // 계정을 바꾸면 쌓인 결제가 다른 계정 시트에 들어가지 않게 비워요
}
