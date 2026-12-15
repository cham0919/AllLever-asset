/* ───────── 홈 화면 위젯 (아이폰·안드로이드) ─────────
   - 앱이 화면을 그릴 때 홈 '가계부' 카드와 같은 숫자를 글자로 만들어 휴대폰 위젯 저장소에 넘겨요.
     아이폰: 앱 그룹(group.com.alllever.asset) 저장소, 안드로이드: 앱 전용 저장소. 서버로는 보내지 않아요.
   - 넘기는 건 화면에 보일 글자 몇 개뿐이에요(이번 달 이름·기간, 남은 돈, 예산, 오늘 쓴 돈). 거래 내역·시트 정보·계정은 넘기지 않아요.
   - 앱 잠금을 켰으면 금액 없이 '잠금 중'만 넘겨요. 처음 화면으로·계정 삭제로 데이터가 없어지면 위젯도 비워요.
   - 위젯의 + 버튼은 com.alllever.asset://add 로 앱을 열어 거래 입력 창을 띄워요. */
const WG_ADD = 'add';
let wgLast = null, wgTimer = null;
const wgYmd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function widgetData(){
  if (typeof lockCfg === 'function' && lockCfg().on) return {v: 1, locked: true};
  if (!S.model || !S.use?.ledger || !['google', 'local', 'demo'].includes(S.source)) return {v: 1, empty: true};
  const P = homeLedgerPos(); if (!P || !P.cur) return {v: 1, empty: true};
  const Y = S.years[P.y]; if (!Y) return {v: 1, empty: true};
  const R = perRange(P.y, P.m), b = pMonth(P.m, P.y), now = new Date();
  const today = Y.txMode ? (S.years[now.getFullYear()]?.tx?.[now.getMonth() + 1] || []).filter(t => !t.skip && t.d === now.getDate() && EXP_KINDS.includes(t.kind)).reduce((a, t) => a + t.amt, 0) : null;
  const bs = Y.txMode ? budState(P.y, P.m) : null, w = n => shortWon(Math.abs(Math.round(n || 0)));
  const d = {v: 1, day: wgYmd(now), m: P.m, title: `${P.m}월 예산`, head: `${P.m}월 가계부` + (R.cal ? '' : ` · ${perShort(R)}`),
    today: today == null ? '' : w(today), add: !!(Y.txMode && canEdit(P.y))};
  if (bs?.total){
    const rem = bs.total - bs.spent, r = bs.spent / bs.total;
    Object.assign(d, {big: w(rem), word: rem >= 0 ? '남음' : '넘음', over: rem < 0, pct: Math.max(0, Math.min(1, r)),
      sub: `${w(bs.total)} 중 ${Math.round(r * 100)}% 썼어요`, subM: `예산 ${w(bs.total)} 중 ${Math.round(r * 100)}%`});
  } else Object.assign(d, {title: `${P.m}월 가계부`, big: w(b.expense), word: '썼어요', over: false, pct: -1, sub: '예산 없음', subM: '예산 없음'});
  return d;
}
// 화면을 그린 뒤 불러요. 바뀐 게 있을 때만 휴대폰에 넘겨요.
function widgetPush(now){
  if (!NATIVE || (typeof TOUR !== 'undefined' && TOUR.on)) return;   // 12/15: 앱 둘러보기의 예시 숫자를 위젯에 보내지 않아요
  clearTimeout(wgTimer);
  const send = () => {
    let d; try { d = widgetData(); } catch(e){ d = {v: 1, empty: true}; }
    const s = JSON.stringify(d); if (s === wgLast) return;
    const W = nativePlugin('Widget'); if (!W?.set) return;
    W.set({data: s}).then(() => { wgLast = s; }).catch(() => {});
  };
  if (now) send(); else wgTimer = setTimeout(send, 400);
}
// 위젯 + 버튼 → 거래 입력
function widgetOpen(u){
  if (!String(u || '').startsWith(`${APP_SCHEME}://${WG_ADD}`)) return;
  const run = () => {
    if (!S.model){ go('home'); return; }
    const P = homeLedgerPos(); if (!P || !S.years[P.y]?.txMode || !canEdit(P.y)){ go('home'); return; }
    setYear(P.y); S.month.budget = P.m; go('home'); editTx(null);
  };
  setTimeout(run, 300);
}
if (NATIVE){
  const App = nativePlugin('App');
  App?.addListener('appUrlOpen', e => widgetOpen(e.url));
  App?.getLaunchUrl?.().then(r => widgetOpen(r?.url)).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden'){ wgLast = null; widgetPush(true); } });   // 앱을 나갈 때 한 번 더 (오늘 날짜·잠금 설정 반영)
}
