// 처음 시작 · 앱만 사용하기 · 엑셀 내보내기
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
/* ───────── 처음 시작 (온보딩) ─────────
   한 화면에 질문 하나(은퇴 설계 입력과 같은 모양): 소개 → 누구와(혼자·함께) → 어디에(구글 시트·이 휴대폰) → 목표 순자산 → (구글) 시트 시작 방법
   함께: 새로 만들거나 쓰던 시트를 고른 뒤 초대 화면(obInvite), 초대 링크를 받았으면 링크를 누르라는 안내
   S.ob = {step, with: 'solo'|'together', path: 'google'|'local', sheet: 'new'|'mine'|'join'} (이 기기에 저장, 구글 로그인으로 화면을 떠났다 와도 이어서) */
S.ob = LS.get('ob', {step: 'intro', path: null});
const saveOb = () => LS.set('ob', S.ob);
const obOpt = (v, on, t, d, dis) => `<button type="button" class="opt${on ? ' on' : ''}" data-v="${v}" aria-pressed="${on}"${dis ? ' aria-disabled="true" style="opacity:.45"' : ''}><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span><i></i></button>`;
// 화면 한 장: 위(뒤로·진행 막대·n/N) + 본문 + 아래 버튼
const obPage = o => `<div class="app"><div class="top">${o.back ? '<button type="button" class="back" id="obBack" aria-label="뒤로">‹</button>' : '<button type="button" class="back" hidden></button>'}<div class="prog"${o.bar == null ? ' style="visibility:hidden"' : ''}><i style="width:${o.bar || 0}%"></i></div><span class="cnt">${o.cnt || ''}</span></div>
  <main class="body">${o.html}</main><div class="foot">${o.next ? `<button type="button" class="next" id="${o.nextId || 'obNext'}"${o.off ? ' disabled' : ''}>${o.next}</button>` : ''}${o.skip ? `<button type="button" class="skip" id="${o.skipId || 'obSkip'}">${o.skip}</button>` : ''}</div></div>`;
const OB_BACK = {who: 'intro', where: 'who', goal: 'where', sheet: 'goal', join: 'sheet'};
function obGo(step){ S.ob.step = step; saveOb(); render(); }
function viewOnboard(){
  document.body.classList.add('onboarding'); rtxStyle('setup');
  const O = S.ob, st = OB_BACK[O.step] || O.step === 'intro' ? O.step : 'intro', N = O.path === 'local' ? 3 : 4, y = new Date().getFullYear(), tog = O.with === 'together';
  let pg;
  if (st === 'who') pg = {back: 1, bar: 100 / N, cnt: `1/${N}`, next: '다음', off: !O.with, html: `<h1 class="q">가계부를 누구와<br>쓸 건가요?</h1>
    <div class="opts">${obOpt('solo', O.with === 'solo', '혼자 쓸게요', '나 혼자 기록해요')}${obOpt('together', tog, '배우자·가족과 함께', '같은 가계부를 둘이 함께 쓰고 고쳐요')}</div>`};
  else if (st === 'where') pg = {back: 1, bar: 200 / N, cnt: `2/${N}`, next: '다음', off: !O.path, html: `<h1 class="q">기록을 어디에<br>저장할까요?</h1>
    <div class="opts">${obOpt('google', O.path === 'google', '내 구글 시트', '내 구글 드라이브에 저장돼요. PC에서도 볼 수 있어요')}${obOpt('local', O.path === 'local', '이 휴대폰에만', tog ? '함께 쓰려면 구글 시트가 필요해요' : '이 휴대폰 안에만 저장돼요', tog)}</div>`};
  else if (st === 'goal'){ const g = +O.goal > 0 && +O.goal < 1e4 ? +O.goal : 1;   // 저장된 값은 숫자만
    pg = {back: 1, bar: 300 / N, cnt: `3/${N}`, next: O.path === 'local' ? '시작하기' : '다음', html: `<h1 class="q">목표 순자산은<br>얼마인가요?</h1><p class="qs">목표까지 몇 %인지, 언제 닿을지 알려줘요. 나중에 바꿀 수 있어요.</p>
    <div class="field"><label class="big"><input id="obGoal" type="number" inputmode="decimal" step="0.5" min="0" value="${g}" aria-label="목표 순자산(억원)"><em>억원</em></label></div>
    <div class="chips">${[1, 5, 10, 20, 30].map(v => `<button type="button" data-g="${v}"${v === g ? ' class="on"' : ''}>${v}억</button>`).join('')}</div>`}; }
  else if (st === 'sheet') pg = {back: 1, bar: 100, cnt: '4/4', next: O.sheet === 'join' ? '다음' : '구글 계정으로 계속', off: !O.sheet,
    html: tog ? `<h1 class="q">함께 쓸 가계부를<br>어떻게 시작할까요?</h1><div class="opts">${obOpt('new', O.sheet === 'new', '내가 새로 만들고 초대할게요', '빈 가계부를 만들고 다음 화면에서 초대해요')}${obOpt('mine', O.sheet === 'mine', '쓰던 시트로 초대할게요', '머니머슬로 만든 시트를 골라 초대해요')}${obOpt('join', O.sheet === 'join', '초대 링크를 받았어요', '받은 링크를 누르면 같은 가계부가 연결돼요')}</div>`
      : `<h1 class="q">가계부 시트를<br>어떻게 시작할까요?</h1><div class="opts">${obOpt('new', O.sheet === 'new', '새 시트 만들기', `${y}년 빈 가계부를 내 구글 드라이브에 만들어요`)}${obOpt('mine', O.sheet === 'mine', '이미 쓰던 시트 고르기', '머니머슬로 만든 시트를 골라요')}</div>`};
  else if (st === 'join') pg = {back: 1, bar: null, skip: '혼자 먼저 시작할게요', html: `<h1 class="q">받은 초대 링크를<br>눌러 주세요</h1>
    <div class="intro"><div><em>1</em><span>카카오톡·문자에서 받은 초대 링크를 눌러요.</span></div><div><em>2</em><span>앱이 열리면 구글 계정으로 시트 사용을 허락해요.</span></div><div><em>3</em><span>보낸 사람과 같은 가계부가 바로 연결돼요.</span></div></div>`};
  else pg = {bar: null, next: '시작하기', skip: '예시로 둘러보기', html: `<h1 class="q">돈 근육을 키우는 가계부,<br>머니머슬이에요</h1>
    <div class="intro"><div><em>1</em><span>가계부: 날짜별로 적고 이번 달 예산과 비교해요.</span></div><div><em>2</em><span>공유: 배우자·가족과 같은 가계부를 함께 써요.</span></div><div><em>3</em><span>자산·목표·은퇴 설계: 순자산이 언제 목표에 닿을지, 은퇴 후 매달 얼마 쓸지 알려줘요.</span></div></div>`};
  $('#view').innerHTML = `<div class="rtx" data-p="setup" id="obL">${obPage(pg)}</div>`;
  const L = $('#obL'); L.scrollTop = 0;
  $('#obBack')?.addEventListener('click', () => obGo(OB_BACK[st]));
  L.querySelectorAll('.opt[data-v]').forEach(b => b.onclick = () => {
    const v = b.dataset.v;
    if (b.getAttribute('aria-disabled') === 'true') return toast('함께 쓰려면 구글 시트가 필요해요.');
    if (st === 'who'){ O.with = v; if (v === 'together') O.path = 'google'; O.sheet = null; }
    else if (st === 'where') O.path = v; else if (st === 'sheet') O.sheet = v;
    haptic('light'); saveOb(); render();
  });
  if (st === 'goal'){ L.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { $('#obGoal').value = b.dataset.g; L.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x === b)); });
    $('#obGoal').oninput = e => L.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x.dataset.g === e.target.value)); }
  $('#obSkip')?.addEventListener('click', () => st === 'intro' ? loadDemo() : (O.with = 'solo', O.path = 'local', saveOb(), startLocal()));
  $('#obNext')?.addEventListener('click', () => {
    if (st === 'intro') return obGo('who');
    if (st === 'who') return O.with && obGo('where');
    if (st === 'where'){ if (!O.path) return; if (O.path === 'google' && !gReady()) return toast('구글 연결 설정이 아직 없어요'); return obGo('goal'); }
    if (st === 'goal'){ const v = parseFloat($('#obGoal').value); if (!(v > 0)) return toast('목표 금액을 넣어 주세요');
      O.goal = v; S.goal = {...S.goal, target: Math.round(v * 1e8), planYear: y}; LS.set('goal', S.goal); saveOb();
      return O.path === 'local' ? startLocal() : obGo('sheet'); }
    if (st === 'sheet'){ if (O.sheet === 'join') return obGo('join'); if (O.sheet === 'new') return gCreate(y); if (O.sheet === 'mine') return gPick(); }
  });
}
// 끝: 함께 쓰기로 시트를 새로 만들었거나 골랐으면 바로 초대 화면을 띄워요(한 번만)
function finishOb(){
  const inv = S.ob.step !== 'done' && S.ob.with === 'together' && ['new', 'mine'].includes(S.ob.sheet);
  S.ob = {step: 'done', path: S.ob.path, with: S.ob.with}; saveOb(); document.body.classList.remove('onboarding');
  if (inv) setTimeout(() => obInvite(), 600);
}
function obInvite(){
  const files = typeof shareSheets === 'function' ? shareSheets().filter(f => !isJoinedFile(f.id)) : [];
  if (!files.length || !S.guser) return;
  rtxOpen('setup', ROOT => {
    ROOT.innerHTML = obPage({bar: null, next: '초대 링크 보내기', nextId: 'oiGo', skip: '나중에 할게요', skipId: 'oiLater', html: `<h1 class="q">함께 쓸 사람을<br>초대해 주세요</h1><p class="qs">구글 계정 메일을 넣으면 초대 링크를 만들어요. 카카오톡·문자로 보내면 돼요.</p>
      <div class="field"><label class="big"><input id="oiMail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="254" placeholder="이메일 주소" style="font-size:24px" aria-label="함께 쓸 사람 구글 계정 메일"></label></div>
      <div class="intro" style="margin-top:22px">${files.map(f => `<div><em>✓</em><span>'${esc(f.name)}' 시트를 연결했어요.</span></div>`).join('')}</div>`});
    ROOT.querySelector('#oiLater').onclick = rtxBack;
    ROOT.querySelector('#oiGo').onclick = async () => {
      const email = ROOT.querySelector('#oiMail').value.trim().toLowerCase(), bad = inviteCheck(email, files);
      if (bad){ ROOT.querySelector('#oiMail').focus(); return toast(bad); }
      if (await shareInvite(email, files)) rtxBack();
    };
  });
}
async function restartOb(){
  if (S.queue?.length) return toast('아직 시트에 저장하지 못한 기록이 있어요. 저장된 뒤 다시 시도해 주세요');
  // 무엇이 지워지는지 그대로 말해요: 이 기기 저장 데이터·은퇴 설계 입력(구글 시트·백업 파일은 그대로)
  const src = S.meta.source, rt = !!RTX.load()?.st;
  // 예시 데이터를 보기 전에 구글 시트를 쓰고 있었으면: 처음 화면이 아니라 그 시트(와 은퇴 설계 입력)로 돌아가요
  const bak = src === 'demo' ? LS.get('demoBak', null) : null;
  if (bak?.src === 'google' && bak.years && S.gfiles.length){
    if (!(await ask('', {title: '내 구글 시트로 돌아갈까요?', ok: '돌아가기'}))) return;
    closeSheet(); setYears(bak.years, bak.meta || {source: 'google'}); go('home'); syncGoogle(false); return;
  }
  const local = src === 'local' && yearsList().length;
  const msg = local ? `이 기기에만 저장된 가계부·자산${rt ? ' 데이터와 은퇴 설계 입력이' : ' 데이터가'} 지워져요.`
    : src === 'google' ? (rt ? '구글 시트는 그대로 두고 이 기기의 은퇴 설계 입력만 지워져요.' : '연결한 구글 시트는 그대로 남아요.')
    : rt ? `${src === 'demo' ? '예시 데이터로 만든 ' : ''}은퇴 설계 입력이 지워져요.` : '';
  if (msg){
    const r = await popForm({title: '처음 화면으로 갈까요?', ok: src === 'google' && !rt ? '처음으로' : '지우고 처음으로',
      body: pfNote(msg).replace('class="pf-n"', 'class="pf-n" style="margin-top:2px;font-size:15px"') + (local ? '<button type="button" class="qf" id="rsBk">백업 파일 먼저 만들기</button>' : ''),
      onOpen: el => { const b = el.querySelector('#rsBk'); if (b) b.onclick = () => { el.querySelector('.dlg-c').click(); setTimeout(() => exportAll(), 200); }; }});
    if (!r) return;
  }
  // 구글 시트 연결도 앱에서만 풀어요 (드라이브의 시트와 공유는 그대로). 연결이 남아 있으면 처음 화면 대신 '불러오지 못했어요'가 떠요.
  S.gfiles = []; gSave(); for (const k of ['sjoinedf', 'snames', 'sjoined', 'smates', 'pjoin']) LS.del(k);
  S.years = {}; S.meta = {}; LS.set('years', {}); LS.set('meta', {}); setYear(null);
  if (!(src === 'demo' && demoRestoreRt())) rtClearAll();   // 은퇴 설계 입력값도 지워요 (예시에서 나갈 때는 예시를 보기 전 입력으로 돌려놔요)
  S.ob = {step: 'intro', path: null}; saveOb(); closeSheet(); go('home');
}

/* ───────── 앱만 사용하기 (이 기기에 저장) ───────── */
// 새 연도 데이터: 전년도가 있으면 그 항목 구성을 그대로 쓰고(금액은 비움), 없으면 템플릿 항목으로 시작해요.
async function blankYear(y){
  const prev = S.years?.[y - 1] || S.years?.[Math.max(...yearsList().filter(v => v < y))];
  let M;
  if (prev){
    M = {year: y, budget: {}, assets: prev.assets.map(a => ({big: a.big, mid: a.mid, small: a.small, v: Array(12).fill(null)}))};
    const last = prev.budget[12]?.length ? prev.budget[12] : Object.values(prev.budget).filter(L => L.length).pop() || [];
    for (let m = 1; m <= 12; m++) M.budget[m] = last.map(i => ({kind: i.kind, name: i.name, amt: 0, memo: '', filled: false, subs: [...(i.subs || [])], bud: i.bud ?? null}));
    if (prev.txMode){ const lr = prev.reps?.[12] || []; Object.assign(M, {txMode: true, tx: {}, reps: {}});
      for (let m = 1; m <= 12; m++){ M.tx[m] = []; M.reps[m] = lr.map(r => ({...r})); } }
  } else {
    const r = await fetch('template.xlsx'); if (!r.ok) throw new Error('템플릿을 불러오지 못했어요');
    await xlsxReady(); M = parseWorkbook(await r.arrayBuffer()); M.year = y;
  }
  return M;
}
async function startLocal(){
  try {
    const y = new Date().getFullYear(), M = await blankYear(y);
    finishOb(); setYears({[y]: M}, {source: 'local'}); S.bview = 'cal'; go('budget');
    toast('준비됐어요. 이번 달 가계부부터 입력해 보세요');
  } catch(e){ toast(e.message); }
}
async function addLocalYear(){
  const ys = yearsList(), next = ys.length ? Math.max(...ys) + 1 : new Date().getFullYear();
  const ans = await askText('추가할 연도', {value: String(next), mode: 'numeric', max: 4, ok: '추가'}); if (ans == null) return;
  const y = parseInt(ans, 10); if (!(y >= 2000 && y <= 2100)) return toast('연도를 숫자로 넣어 주세요');
  if (S.years[y]) return toast(`${y}년은 이미 있어요`);
  const M = await blankYear(y); S.yAll[y] = M; saveYears(); scopeRefresh(); setYear(y); closeSheet(); render();
  toast(`${y}년을 추가했어요${y - 1 in S.years ? ' (전년도 항목 구성을 가져왔어요)' : ''}`);
}

/* ───────── 백업 파일 만들기 (앱만 사용하기: 백업·다른 기기로 옮기기) ─────────
   구글 시트를 쓰는 경우는 exportGoogle()이 시트를 구글이 엑셀로 바꾼 파일(서식·수식·그래프 그대로)을 받아요.
   앱이 다시 읽을 수 있는 형식(설정·1~12월·자산관리)으로 연도별 파일을 만들어요. 서식·수식·그래프는 없어요. */
function exportYear(y){   // → {name, wb}
  const M = S.years[y]; if (!M) return null;
  const wb = XLSX.utils.book_new();
  const st = [['기준 연도', y, '양식 버전', SHEET_FMT], [], ['이 파일은 머니머슬 앱에서 내보낸 백업이에요. 앱 설정 탭 → "엑셀 파일 가져오기"로 다시 불러올 수 있어요.']];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(st), '설정');
  for (let m = 1; m <= 12; m++){
    const rows = [[`${m}월 가계부`], [], ['구분(1차)', '항목(2차)', '금액', '메모']];
    if (!M.txMode){
      for (const i of M.budget[m] || []) rows.push([i.kind, i.name, i.filled ? i.amt : null, i.memo || null]);
      rows.push(['▲ 항목 추가 시 이 행 위에 행 삽입']);
    } else {   // 새 양식: 왼쪽 요약·달력·구분별 표, 오른쪽 반복 거래(위)·거래 내역(아래) — 값만 (수식 없음)
      const its = M.budget[m] || [], T = (M.tx[m] || []).slice().sort((a, z) => a.d - z.d), P = M.reps[m] || [];
      const put = (r, c, v) => { while (rows.length <= r) rows.push([]); const R = rows[r]; while (R.length < c) R.push(null); R[c] = v; };
      rows.length = 0; put(0, 0, `${y}년 ${m}월 가계부`);
      const b = bMonth(m, y), live = T.filter(t => !t.skip), bud = its.filter(i => EXP_KINDS.includes(i.kind)).reduce((a, i) => a + (i.bud || 0), 0);
      put(3, 0, '요약');
      [['총 수입', b.income], ['고정비', b.fixed], ['변동비', b.variable], ['총 지출', b.expense], ['저축', b.save], ['남은 돈', b.left], ['저축률', b.rate]]
        .forEach(([k, v], j) => { put(4, j, k); put(5, j, v); });
      [['지출 예산', bud || null], ['예산 남은 금액', bud ? bud - b.expense : null]].forEach(([k, v], j) => { put(6, j, k); put(7, j, v); });
      put(9, 0, '달력 · 날짜별 지출'); WD.forEach((w, k) => put(10, k, w));
      const off = new Date(y, m - 1, 1).getDay(), nd = daysIn(y, m);
      for (let d = 1; d <= nd; d++){ const i = off + d - 1, w = Math.floor(i / 7), k = i % 7;
        const v = live.filter(t => t.d === d && EXP_KINDS.includes(t.kind)).reduce((a, t) => a + t.amt, 0);
        put(11 + w * 2, k, d); put(12 + w * 2, k, v || null); }
      const T0 = 42; put(T0 - 2, 0, '항목별 합계');
      ['구분(1차)', '항목(2차)', '금액', '메모', '월 예산'].forEach((h, j) => put(T0 - 1, j, h)); put(T0 - 1, 7, '세부분류');
      its.forEach((it, i) => { [it.kind, it.name, it.amt, it.memo || null, it.bud ?? null].forEach((v, j) => put(T0 + i, j, v)); put(T0 + i, 7, (it.subs || []).join(', ') || null); });
      put(T0 + its.length, 0, '▲ 항목 추가 시 이 행 위에 행 삽입');
      const RC = 8, RH = 3, cap = Math.max(20, P.length), TH = RH + cap + 3;
      put(RH - 1, RC, '반복 거래 · 매달 이 날짜에 거래 내역으로 자동 입력');
      ['일', '구분', '항목', '세부분류', '금액', '결제수단', '메모'].forEach((h, j) => put(RH, RC + j, h));
      P.forEach((r, i) => repRow(r).forEach((v, j) => put(RH + 1 + i, RC + j, v === '' ? null : v)));
      put(TH - 1, RC, '거래 내역 · 앱에서 입력하면 아래로 쌓여요 (ID는 앱이 써요)');
      ['일', '구분', '항목', '세부분류', '금액', '결제수단', '메모', 'ID'].forEach((h, j) => put(TH, RC + j, h));
      T.forEach((t, i) => txRow(t).forEach((v, j) => put(TH + 1 + i, RC + j, v === '' ? null : v)));
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), `${m}월`);
  }
  const ar = [['자산관리'], [], ['대분류', '중분류', '소분류', '홈 분류', ...Array.from({length: 12}, (_, i) => `${i + 1}월`)]];   // 홈 분류(양식 3): 지금 앱의 묶음
  for (const a of M.assets) ar.push([a.big, a.mid, a.small, a.big === '부채' ? null : (g => g ? HOME_LAB[g] : '없음')(homeGroupOf(a)), ...a.v.map(v => v ?? null)]);
  ar.push(['▲ 항목 추가 시 이 행 위에 행 삽입']);
  // 투자 원금 (양식 2): 위 표와 같은 순서·이름으로 값만 적어요
  ar.push([], ['투자 원금'], ['대분류', '중분류', '소분류', ...Array.from({length: 12}, (_, i) => `${i + 1}월`)]);
  for (const a of M.assets) ar.push([a.big, a.mid, a.small, ...(a.p || Array(12).fill(null)).map(v => v ?? null)]);
  ar.push(['▲ 원금 표 끝']);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ar), '자산관리');
  return {name: `머니머슬_${y}_백업.xlsx`, wb};
}
async function exportAll(){
  if (S.meta.source === 'google' && S.gfiles.length) return exportGoogle();
  const ys = yearsList(); if (!ys.length) return toast('내보낼 데이터가 없어요');
  try { await xlsxReady(); if (await saveFiles(ys.map(exportYear).filter(Boolean))) toast(`${ys.length}개 연도 백업 파일을 만들었어요`); }
  catch(e){ toast('파일을 만들지 못했어요: ' + e.message); }
}
// 구글 시트 → 엑셀: 구글이 바꿔 주는 파일이라 시트와 서식·수식·그래프가 같아요
async function exportGoogle(){
  const files = S.gfiles.filter(f => !f.gone).sort((a, z) => (z.year || 0) - (a.year || 0));
  if (!files.length) return toast('내보낼 시트가 없어요');
  try {
    const tok = await gToken(true, 'sync'); if (!tok) return;
    busy('엑셀 파일을 만드는 중이에요', `구글 시트 ${files.length}개를 엑셀로 바꾸고 있어요`);
    const out = [];
    for (const f of files){
      const base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id);
      const url = f.mime === MIME_SHEET || !f.mime ? `${base}/export?mimeType=${encodeURIComponent(MIME_XLSX)}` : `${base}?alt=media`;
      const buf = await (await gFetch(url, {cache: 'no-store'}, tok)).arrayBuffer();
      out.push({name: `${String(f.name || '시트').replace(/[\\/:*?"<>|]/g, ' ').trim()}.xlsx`, buf});
    }
    busy();
    if (await saveFiles(out)) toast(`구글 시트 ${out.length}개를 엑셀 파일로 내보냈어요`);
  } catch(e){ busy(); toast('엑셀 파일을 만들지 못했어요: ' + e.message); }
}
