// 은퇴 설계: 조건 입력(11/29 시안 v17). 한 화면에 질문 하나. 자산 탭·가계부 숫자로 미리 채워요.
// (12/3부터 js 파일이 원본 · 이 머리말은 예전 생성용) 생성 파일: node tools/retire/app/make-setup.js (시안 tools/retire/mockups/client-setup.js의 화면 코드를 그대로 가져와요)
// 입력값은 이 기기에만 저장해요(LS 'retire2'). 시트나 서버로 보내지 않아요.
'use strict';
function rtxSetupOpen(jumpTo){ return rtxOpen('setup', ROOT => {
  ROOT.innerHTML = `<div class="app">
  <div class="top"><button type="button" class="back" id="back" aria-label="뒤로">‹</button><div class="prog" aria-hidden="true"><i id="bar"></i></div><span class="cnt" id="cnt"></span></div>
  <main class="body" id="main"></main>
  <div class="foot"><button type="button" class="next" id="next">다음</button><button type="button" class="skip" id="skip" hidden></button></div>
</div><div class="toast" id="toast" role="status"></div>`;
  const $ = id => ROOT.querySelector('#' + id);
  // 키보드가 올라와 화면이 줄면, 입력 중인 칸이 아래 '다음' 버튼이나 키보드에 가리지 않게 화면 가운데로 옮겨요
  const kbFix = () => { if (!ROOT.isConnected) { window.removeEventListener('resize', kbFix); return; }
    const a = document.activeElement; if (a && a.tagName === 'INPUT' && ROOT.contains(a)) setTimeout(() => { if (document.activeElement !== a) return;
      // 이미 다 보이면(위 막대 아래, 아래 버튼 위) 움직이지 않아요. 가려질 때만 가운데로
      const r = a.getBoundingClientRect(), top = (ROOT.querySelector('.top')?.getBoundingClientRect().bottom || 0) + 8, bot = (ROOT.querySelector('.foot')?.getBoundingClientRect().top || innerHeight) - 8;
      if (r.top < top || r.bottom > Math.min(bot, (window.visualViewport ? visualViewport.height : innerHeight))) a.scrollIntoView({block: 'center'}); }, 80); };
  ROOT.addEventListener('focusin', kbFix); window.addEventListener('resize', kbFix);
  const NOW = rtNowYear();
  const won = v => { v = Math.round(v); const e = Math.floor(v / 1e4), m = v % 1e4; return (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + (e || m ? '원' : '0원'); };   // v: 만원
  const num = s => { const v = parseFloat(String(s).replace(/[^\d.]/g, '')); return isNaN(v) ? null : v; };
  const WHO = {me: '나', sp: '배우자'};
  const SAVED = RTX.load(), APP = (SAVED && SAVED.dev) || rtxAppData(), LEDGER = APP.ledger;   // dev: 테스트 모드 예시 상황
  const NEW = () => ({couple: null, by: {me: null, sp: null}, ra: 55, spend: LEDGER.spend || 300, sal: {me: null, sp: null},
    sev: {me: {m: null, amt: null, yrs: null, unk: true}, sp: {m: null, amt: null, yrs: null, unk: true}},
    nps: null, npsAmt: {me: null, sp: null}, npsY: {me: null, sp: null}, npsInc: {me: null, sp: null}, npsStart: {m: 'normal', y: 1}, npsStartSp: {m: 'normal', y: 1},
    inc: {me: null, sp: null}, biz: {me: null, sp: null}, ptab: 'me',
    work: null, wk: {me: {on: null, amt: null, to: 65, kind: '근로'}, sp: {on: null, amt: null, to: 65, kind: '근로'}},
    saving: LEDGER.saving > 0 ? LEDGER.saving : 0, mode: null, acc: [],
    saveMode: null, saveShare: {}, newHold: {}, editNew: null,
    invest: null, hold: [{nm: '', w: 100, r: 6, d: 1.5}], accHold: {}, editAcc: null,
    house: null, houses: [{pub: null, use: 'live', rent: null, dep: null, since: null, reg: false}], region: '대도시', dependent: null, planAge: 100,
    asm: {infl: 2, cash: 2, savG: null, houseG: null}});   // 계산 가정(%). savG·houseG가 null이면 물가만큼
  // 저장된 입력 + 자산 탭 최근 잔액. 계좌는 자산 탭 항목(key)으로 맞추고, 계좌 번호로 저장한 값(종목·저축 비율)도 새 번호로 옮겨요
  const S = Object.assign(NEW(), SAVED && SAVED.st ? JSON.parse(JSON.stringify(SAVED.st)) : {});
  if (SAVED && SAVED.st && !SAVED.st.npsStartSp) S.npsStartSp = Object.assign({}, S.npsStart);   // 예전 저장값: 배우자도 나와 같은 시기였어요
  { const old = S.acc || [], byKey = new Map(old.map((a, i) => [a.key, [a, i]])), map = {};
    S.acc = APP.acc.map((x, i) => { const s = byKey.get(x.key); if (!s) return {key: x.key, n: x.n, k: x.k, v: x.v};
      map[s[1]] = i; const a = Object.assign({}, s[0], {key: x.key, n: x.n}); if (S.mode !== 'direct' || a.v == null) a.v = x.v; if (!a.k) a.k = x.k; return a; });
    const re = o => { const n = {}; for (const [k, v] of Object.entries(o || {})) { if (k === 'cash') n.cash = v; else if (map[k] != null) n[map[k]] = v; } return n; };
    S.accHold = re(S.accHold); S.newHold = re(S.newHold); S.saveShare = re(S.saveShare); S.editAcc = S.editNew = null; }
  const S0 = JSON.stringify(S);   // 연 때의 입력값(확인 화면에서 바뀌었는지 비교)
  const CA = () => Retire.npsClaimAge(S.by.me || NOW - 40);   // 출생연도별 국민연금 받는 나이
  // 사람마다: 받는 나이, 아직 안 받는 사람(시기를 고를 수 있는 사람), 고른 시기(배우자는 npsStartSp, 예전 저장값은 나와 같게)
  const CAw = w => Retire.npsClaimAge(S.by[w] || NOW - 40);
  const NSW = () => people().filter(w => CAw(w) > NOW - (S.by[w] || NOW - 40));
  const NSQ = w => w === 'sp' ? (S.npsStartSp || (S.npsStartSp = Object.assign({}, S.npsStart))) : S.npsStart;
  const NSTXT = () => { const t = w => { const q = NSQ(w), a = NSW().includes(w) && q.m !== 'normal' ? CAw(w) + (q.m === 'early' ? -q.y : q.y) : CAw(w);
      return `<b>${a}세</b>부터${NSW().includes(w) && q.m !== 'normal' ? ` (${q.m === 'early' ? '일찍' : '늦게'})` : ''}`; };
    return S.couple ? `국민연금은 나 ${t('me')} · 배우자 ${t('sp')}` : `국민연금은 ${t('me')}`; };
  // 국민연금 '잘 몰라요': 연봉을 모르는 사람(바로 넣기·지금 소득 없음)은 낸 동안 평균 월급을 따로 받아요
  const NPS_A = Math.round(RULES['국민연금.A값']['2026'] / 1e4);   // 전체 가입자 평균 소득월액(만원)
  const npsIncNeed = w => S.nps === 'auto' && (S.mode === 'direct' || !(S.sal[w] > 0 || S.biz[w] > 0));
  const npsIncF = w => npsIncNeed(w) ? `<div style="margin-top:20px">${mini('ni_' + w, S.npsInc[w], '만원', '국민연금 낸 동안 평균 월급(세전)')}</div>` : '';
