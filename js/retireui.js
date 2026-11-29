// 은퇴 설계 공통 조각 (목표 탭 위 전환, 자산 탭 항목 종류 추측). 화면은 js/rtx*.js(11/29 시안)에 있어요.
// (app.js를 나눈 파일이에요. index.html의 순서대로 불러와 같은 전역 범위를 써요)
// 입력값은 이 기기에만 저장해요(LS 'retire2', 옛 화면은 'retire'). 시트나 서버로 보내지 않아요.
S.gview = LS.get('gview', 'goal');   // 목표 탭 위 전환: goal 목표 순자산 / retire 은퇴 설계
const rtNowYear = () => new Date().getFullYear();
let RT = null;   // 옛 화면 입력값(쓰지 않아요)
// 옛 은퇴 화면(11/29 이전) 입력값은 새 화면이 쓰지 않아서, 앱을 열 때 남아 있으면 이 기기에서 한 번 지워요
try { if (localStorage.getItem(LSP + 'retire') != null) LS.del('retire'); } catch (e) {}
// 은퇴 설계 입력값을 이 기기에서 모두 지워요(앱 초기화·구글 연결 해제)
function rtClearAll(){ RT = null; ['retire', 'retire2', 'retire.hideDock'].forEach(k => LS.del(k)); if (typeof RTX !== 'undefined') RTX.cache.clear(); }

/* ───────── 자산 탭 → 계좌 종류 추측 ───────── */
const rtKey = a => a.big + '|' + a.mid + '|' + a.small;
function rtGuess(a){
  const n = (a.mid + ' ' + a.small).replace(/\s/g, '').toUpperCase();
  if (homeGroupOf(a) === 'estate' || /부동산|아파트|주택|빌라|오피스텔/.test(n)) return '집';
  if (/IRP|퇴직/.test(n)) return 'IRP';
  if (/연금/.test(n)) return '연금저축';
  if (/ISA/.test(n)) return 'ISA';
  if (/청약|예금|적금|파킹|통장|CMA|현금|MMF|저축/.test(n) || homeGroupOf(a) === 'cash') return '현금';
  if (/해외|미국|나스닥|S&P|QQQ|SCHD|TQQQ|QLD|VOO|SPY|JEPI/.test(n)) return '해외주식';
  if (/국내|코스피|코스닥|삼성전자/.test(n)) return '국내주식';
  return null;   // 확인 필요
}
/* ───────── 목표 탭 위 전환 ───────── */
function goalSegHtml(){
  return `<div class="seg rt-top" id="segGview"><button data-v="goal">목표 순자산</button><button data-v="retire">은퇴 설계</button></div>`;
}
function goalSegBind(){
  seg('#segGview', S.gview, v => { S.gview = v; LS.set('gview', v); window.scrollTo(0, 0); render(); });
}
