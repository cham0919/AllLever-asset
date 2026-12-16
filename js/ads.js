/* ───────── 광고 (12/8, AdMob 배너 · 아이폰·안드로이드 앱에서만) ─────────
   - 홈·가계부·자산·목표 탭: 탭 메뉴 바로 위에 고정 배너. 배너 위 한 줄에 '광고'와 '닫기 ✕'(배너와 겹치지 않게 줄을 나눔)
   - 설정 첫 화면: 머리(제목 줄) 바로 아래에 고정 배너, 그 아래 한 줄에 '광고'·'닫기'
     (한 번에 배너 하나만 띄울 수 있어서 설정에서는 아래 배너 대신 위 배너)
   - '닫기'를 누르면 앱을 다시 열 때까지 광고를 띄우지 않아요(메모리에만 기억)
   - 광고를 띄우지 않는 곳: 입력 화면(#ed)·아래에서 올라오는 창·확인 창·기간 고르기 창·공지 창·은퇴 설계 화면·처음 시작·잠금·키보드가 올라올 때(입력칸을 누르는 순간)·설정 상세
     · 그 밖에 무엇이든 '닫기'를 덮고 있을 때(12/16)
   - 맞춤형 광고는 쓰지 않아요(npa) — 그래서 '앱 추적 허용' 질문(ATT)을 띄우지 않아요. 유럽 등 동의가 필요한 곳은 구글 동의 창(UMP)을 먼저
   - 실제 광고 ID(AD_REAL)가 있는 기기만 실제 광고, 없으면 구글 공개 '테스트 광고'(12/9: 안드로이드·아이폰 모두 실제 ID)
     앱 ID는 AndroidManifest(strings.xml admob_app_id)·Info.plist(GADApplicationIdentifier)에 따로 있어요
   - 배너는 앱 화면 위에 따로 얹히는 네이티브 화면이라, 시트·가계부 내용에 접근하지 못해요 */
const AD_REAL = {android: 'ca-app-pub-6567188323613993/8872512956', ios: 'ca-app-pub-6567188323613993/2099668151'};   // 실제 배너 광고 단위 ID(공개되는 값이라 비밀 아님)
const AD_TESTID = {android: 'ca-app-pub-3940256099942544/9214589741', ios: 'ca-app-pub-3940256099942544/2435281174'};   // 구글 공개 테스트 배너(적응형)
/* ⚠ 출시 전에 AD_TMODE = false (12/9 대표님 결정: 테스트 빌드로 직접 확인한 뒤, 스토어 제출 빌드에서는 끔)
   광고 테스트 모드: '광고' 글자를 7번 누르면 이 기기만 구글 테스트 광고로(내 폰에서 실제 광고를 누르는 사고 막기). 다시 7번이면 끔
   숨은 기능이라 애플 가이드라인 2.3.1에 걸릴 수 있어서 스토어 출시 빌드에는 넣지 않아요 */
const AD_TMODE = false;   // 12/9 출시 빌드: 끔(테스트 빌드로 확인할 때만 true)
const AD_MINH = 600;   // 화면 높이(CSS px)가 이보다 낮으면 광고 안 띄움
const adTest = () => (AD_TMODE && !!LS.get('adTest', false)) || !AD_REAL[adPlat()];
const AD_ROW = 30;   // '광고 · 닫기' 줄 높이
const AD = {closed: false, init: null, cur: null, shown: false, h: 0, busy: false, again: false, wait: null};   // wait: 광고를 받는 중인 자리(미리 빈 상자로 자리 잡기)
const adPlug = () => window.__adPlug || (NATIVE ? nativePlugin('AdMob') : null);   // __adPlug: 점검 도구용 가짜 플러그인
const adPlat = () => window.__adPlug ? (window.__adPlat || 'android') : (window.Capacitor?.getPlatform?.() === 'ios' ? 'ios' : 'android');

// 지금 화면에 광고를 둘 자리: 'bottom' | 'top' | null
function adWant(){
  if (AD.closed || !adPlug() || typeof S === 'undefined' || !S.tab || (typeof TOUR !== 'undefined' && TOUR.on)) return null;   // 12/15: 앱 둘러보기 동안은 광고 숨김
  if (innerHeight < AD_MINH) return null;   // 12/9: 낮은 화면(플립 바깥 화면·가로로 눕힌 폰 등)은 광고를 빼서 내용 자리를 지켜요
  const H = document.documentElement, B = document.body;
  if (H.classList.contains('locked') || H.classList.contains('kb') || H.classList.contains('rtx-on') || B.classList.contains('onboarding')) return null;
  // 12/16: 기간 고르기 창(.wsh-bg)·처리 중 창(.busy.on)도 — 덮인 채로 배너만 남으면 '닫기'가 가려졌어요
  if ($('#ed')?.classList.contains('on') || document.querySelector('.psh-bg, .dlg-bg, .wsh-bg, .npop, .busy.on')) return null;
  if (adCovered()) return null;   // 12/16: 어떤 화면이든 '닫기'가 가려져 있으면 광고를 띄우지 않아요(닫을 수 없는 광고를 남기지 않게)
  if (S.tab === 'settings') return (S.spage || 'main') === 'main' ? 'top' : null;
  return ['home', 'budget', 'asset', 'analysis'].includes(S.tab) ? 'bottom' : null;
}
// '닫기' 버튼 가운데를 다른 화면 요소가 덮고 있는지
//   덮어서 숨긴 뒤에는 '광고 줄'이 없어지니, 그 자리를 기억해 두고 같은 요소가 아직 그 자리를 덮는 동안은 계속 숨겨요(숨김·보임이 번갈아 깜빡이지 않게)
function adCovered(){
  if (AD.cover){ const {el, x, y} = AD.cover, e = el.isConnected && document.elementFromPoint(x, y); if (e && (e === el || el.contains(e))) return true; AD.cover = null; }
  const b = $('#adBar .adx'); if (!b || !AD.cur) return false;
  const r = b.getBoundingClientRect(); if (!r.width || !r.height) return false;
  const x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
  if (!e || e.closest('#adBar') || e.closest('#ed:not(.on), .psh-bg.out, .out')) return false;   // 닫히며 빠져나가는 중인 창은 덮은 게 아니에요
  AD.cover = {el: e, x, y}; clearTimeout(AD.coverT); AD.coverT = setTimeout(function re(){ if (!AD.cover) return; adSoon(); AD.coverT = setTimeout(re, 700); }, 700);   // 덮던 요소가 조용히 치워져도(화면 변화 알림 없이) 다시 확인
  return true;
}
// 화면 아래·위 안전 영역(아이폰 홈 막대·노치). 배너는 플러그인이 안전 영역 안쪽에 붙여서 그만큼 빼요
function adSafe(){
  let p = $('#adSafe'); if (!p){ p = document.createElement('div'); p.id = 'adSafe'; p.style.cssText = 'position:fixed;left:0;top:0;width:0;box-sizing:content-box;visibility:hidden;pointer-events:none;height:env(safe-area-inset-bottom);padding-top:env(safe-area-inset-top)'; document.body.append(p); }
  const r = p.getBoundingClientRect(); return {bottom: r.height - (parseFloat(getComputedStyle(p).paddingTop) || 0), top: parseFloat(getComputedStyle(p).paddingTop) || 0};
}
const adNavH = () => { const n = $('nav.tabs'); return n ? innerHeight - n.getBoundingClientRect().top : 0; };
const adHeadB = () => { const h = $('header.top'); return h ? Math.max(0, h.getBoundingClientRect().bottom) : 0; };
// 12/9 폰 확인: 아이폰 플러그인은 위 배너 여백을 반대 방향(-margin)으로 붙여서, 위 배너는 음수로 넘겨야 머리 아래로 내려와요(안드로이드는 양수 그대로)
// 안전 영역 재는 칸은 content-box로(앱 전체 border-box면 아래 안전 영역이 0으로 재져서 아래 배너가 그만큼 위로 떴어요)
function adMargin(pos){ const s = adSafe(), m = Math.max(0, Math.round(pos === 'top' ? adHeadB() - s.top : adNavH() - s.bottom)); return pos === 'top' && adPlat() === 'ios' ? -m : m; }

// '광고 · 닫기' 줄 + 배너 뒤 바탕(내용이 배너 아래로 비치지 않게) + 본문 여백
function adBar(){
  let el = $('#adBar');
  // 12/9: 광고가 오기 전에도 자리를 먼저 잡아요(빈 상자) — 광고가 늦게 와도 화면이 밀리지 않게. 못 받으면 자리를 치워요
  const pos = AD.cur || AD.wait, diag = AD_TMODE && AD.err != null && !!AD.cur && !AD.shown && !AD.wait;   // diag: 테스트 빌드에서 못 받은 이유만 줄로
  const h = diag ? 0 : AD.h || (AD.wait ? (+LS.get('adH', 0) || 50) : 0);
  const on = !AD.closed && !!pos && (diag || ((AD.shown || !!AD.wait) && h > 0));
  document.body.classList.toggle('adb', on && pos === 'bottom'); document.body.classList.toggle('adt', on && pos === 'top');
  document.documentElement.style.setProperty('--adsp', on ? (h + AD_ROW + 8) + 'px' : '0px');
  if (!on){ el?.remove(); return; }
  if (!el){
    el = document.createElement('div'); el.id = 'adBar'; el.setAttribute('aria-label', '광고');
    el.innerHTML = '<div class="adrow"><span>광고</span><button type="button" class="adx" aria-label="광고 닫기">닫기 ✕</button></div><div class="adph"></div>';
    el.querySelector('.adx').onclick = adClose; el.querySelector('.adrow span').onclick = adTap; document.body.append(el);
  }
  el.querySelector('.adrow span').textContent = (AD_TMODE && LS.get('adTest', false) ? '테스트 광고' : '광고') + (diag ? ` 못 받음(코드 ${AD.err})` : '');
  el.classList.toggle('attop', pos === 'top'); el.classList.toggle('wait', !AD.shown && !diag);   // 12/9: 'top'은 머리(header.top) 이름과 겹쳐 머리 여백(위 안전영역+16·아래 8·양옆 16)이 붙었어요 → attop
  if (pos === 'top'){ el.style.top = adHeadB() + 'px'; el.style.bottom = ''; }
  else { el.style.bottom = adNavH() + 'px'; el.style.top = ''; }
  el.style.height = (h + AD_ROW) + 'px';
}
async function adStart(){
  const P = adPlug();
  try { await P.initialize({initializeForTesting: adTest()}); } catch(e){}
  try {   // 동의가 필요한 지역(유럽 등)이면 구글 동의 창을 먼저
    const c = await P.requestConsentInfo();
    if (c && c.isConsentFormAvailable && c.status === 'REQUIRED') await P.showConsentForm();
    AD.privacy = c?.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch(e){}
  try {
    P.addListener('bannerAdSizeChanged', s => { AD.h = Math.round(s?.height || 0); if (AD.h > 0) LS.set('adH', AD.h); adBar(); });   // adH: 다음에 미리 잡을 자리 높이
    P.addListener('bannerAdLoaded', () => { AD.shown = true; AD.wait = null; AD.err = null; if (!AD.h) AD.h = 50; adBar(); });
    P.addListener('bannerAdFailedToLoad', e => {   // 광고가 없으면 빈 자리도 남기지 않아요
      AD.shown = false; AD.wait = null;
      // 테스트 빌드만: 왜 못 받았는지 '광고' 줄에 남겨요(0 내부 오류·1 잘못된 요청·2 네트워크·3 보낼 광고 없음). 줄이 남아 있어야 '광고' 7번으로 테스트 모드도 켤 수 있어요
      AD.err = AD_TMODE ? (e?.code ?? e?.errorCode ?? '?') + '' : null;
      adBar();
    });
  } catch(e){}
}
// 화면이 바뀔 때마다: 둘 자리가 바뀌었으면 배너를 다시 띄우거나 숨겨요
async function adSync(){
  if (!adPlug()) return;
  if (AD.busy){ AD.again = true; return; }
  AD.busy = true;
  try {
    const want = adWant(), P = adPlug();
    if (want && !AD.init){ AD.init = adStart(); AD.wait = want; adBar(); }   // 처음 준비하는 동안에도 자리부터
    if (AD.init) await AD.init;
    const w = adWant();   // 동의 창을 기다리는 사이 화면이 바뀌었을 수 있어요
    // 12/9: 화면 폭·여백이 바뀌면(가로로 돌리기 등) 배너를 그 크기로 다시 받아요. 적응형 배너는 받을 때의 폭으로 크기가 정해져서
    const k = w ? w + ':' + Math.round(innerWidth) + ':' + adMargin(w) : '';
    if (!w){ AD.wait = null; if (AD.cur || AD.hideAgain){ AD.hideAgain = false; try { await P.hideBanner(); } catch(e){} if (AD.cur) AD.hid = AD.cur; AD.cur = null; AD.shown = false; } }
    else if (w === AD.hid && !AD.cur && k === AD.k){ try { await P.resumeBanner(); AD.cur = w; AD.shown = true; } catch(e){} AD.hid = null; }
    else if (w !== AD.cur || k !== AD.k){
      try { await P.removeBanner(); } catch(e){}
      AD.cur = w; AD.k = k; AD.hid = null; AD.shown = false; AD.h = 0; AD.wait = w; AD.err = null; adBar();
      try { await P.showBanner({adId: adTest() ? AD_TESTID[adPlat()] : AD_REAL[adPlat()], adSize: 'ADAPTIVE_BANNER', position: w === 'top' ? 'TOP_CENTER' : 'BOTTOM_CENTER', margin: adMargin(w), npa: true, isTesting: adTest()}); } catch(e){ AD.cur = null; AD.wait = null; }
    }
    adBar();
  } finally {
    AD.busy = false;
    if (AD.again){ AD.again = false; adSync(); }
  }
}
// 광고 테스트 모드 켜고 끄기('광고' 글자 7번). 켜고 끄면 배너를 새로 받아요
let adN = 0, adTT = 0;
async function adTap(){
  if (!AD_TMODE) return;
  const now = Date.now(); adN = now - adTT < 1500 ? adN + 1 : 1; adTT = now;
  if (adN < 7) return; adN = 0;
  const on = !LS.get('adTest', false); if (on) LS.set('adTest', true); else LS.del('adTest');
  toast(on ? '광고 테스트 모드를 켰어요. 이 기기에는 테스트 광고만 나와요' : '광고 테스트 모드를 껐어요');
  AD.cur = null; AD.hid = null; AD.shown = false; AD.wait = null; adBar();
  try { await adPlug()?.removeBanner(); } catch(e){}
  adSync();
}
async function adClose(){
  AD.closed = true; AD.cur = null; AD.hid = null; AD.shown = false; AD.wait = null; adBar();
  try { await adPlug()?.removeBanner(); } catch(e){}
}
/* 12/16: 키보드가 올라올 때 배너가 키보드 위로 딸려 올라오던 문제
   안드로이드는 화면이 키보드 위로 줄어들면서 아래 배너도 같이 올라가요. 입력칸 포커스(kb) 뒤에 숨기면 이미 늦어서,
   입력칸을 '누르는 순간'(키보드가 뜨기 전) 바로 숨겨요. 다른 화면 동기화(adSync)가 진행 중이어도 기다리지 않아요 */
const adTyping = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color|date|hidden)$/i.test(el.type)) || el.isContentEditable);
function adHideNow(){
  if (!AD.cur && !AD.wait) return;
  const P = adPlug(); if (!P) return;
  if (AD.cur) AD.hid = AD.cur; AD.cur = null; AD.shown = false; AD.wait = null;
  if (AD.busy) AD.hideAgain = true;   // 띄우는 중이었다면 끝난 뒤 한 번 더 숨겨요
  adBar(); P.hideBanner().catch(() => {});
}
// 화면 변화 지켜보기: 탭·설정 화면은 render/sPage에서 부르고, 창·키보드·입력 화면은 여기서
let adT = 0; const adSoon = () => { if (!adPlug()) return; cancelAnimationFrame(adT); adT = requestAnimationFrame(() => adSync()); };
function adWatch(){
  if (!adPlug()) return;
  const mo = new MutationObserver(adSoon);
  mo.observe(document.body, {childList: true, attributes: true, attributeFilter: ['class']});
  mo.observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
  const ed = $('#ed'); if (ed) mo.observe(ed, {attributes: true, attributeFilter: ['class']});
  addEventListener('resize', adSoon); document.addEventListener('visibilitychange', adSoon);
  const pre = e => { const t = e.target?.closest?.('input,textarea,[contenteditable="true"]'); if (adTyping(t) && !t.disabled && !t.readOnly) adHideNow(); };
  document.addEventListener('touchstart', pre, {capture: true, passive: true}); document.addEventListener('pointerdown', pre, {capture: true, passive: true});
  document.addEventListener('focusin', e => { if (adTyping(e.target)) adHideNow(); }, true);
  adSoon();
}
