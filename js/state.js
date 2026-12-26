// 앱 상태 한 곳 (core.js 바로 다음에 읽어요)
// 지금 상태를 '변수처럼' 읽어요. 다른 파일에서 같은 판단 식(S.meta.source === 'google', LS 'pshare' 비교 등)을 새로 쓰지 말고 여기 이름을 쓰세요.
//   S.source   'google' · 'local'(앱만 사용) · 'demo'(예시) · 'file' · null(처음)
//   S.isGoogle · S.isLocal · S.isDemo   데이터 출처
//   S.signedIn                          구글 계정으로 로그인했는지(메일을 알면)
//   S.shareOn                           다른 사람과 시트를 함께 쓰는 중인지 → 개인 시트·함께/공유/개인 보기를 쓸 수 있는지
//   Share.*                             공유 기록(받은 시트·공유 상대·확인 결과) 읽기·쓰기
//   accountForget()                     계정에 딸린 기기 저장값을 한 번에 지우기(계정 삭제·처음 화면으로)
'use strict';
const SRC = () => S.meta?.source || null;
Object.defineProperties(S, {
  source:   {get: SRC},
  isGoogle: {get: () => SRC() === 'google'},
  isLocal:  {get: () => SRC() === 'local'},
  isDemo:   {get: () => SRC() === 'demo'},
  signedIn: {get: () => !!S.guser},
  shareOn:  {get: () => shareOn()},
});

/* ───────── 공유 기록 (LS 키는 여기서만 읽고 써요) ───────── */
//  sjoinedf: 남이 공유해 준 시트 id들 · smates: 내가 공유한 상대 메일들 · pshare: 동기화 뒤 드라이브 권한으로 확인한 공유 여부 {u, on, at}
const Share = {
  joinedIds: () => LS.get('sjoinedf', []) || [],
  setJoined: ids => LS.set('sjoinedf', [...new Set(ids)]),
  isJoined: id => Share.joinedIds().includes(id),
  mates: () => LS.get('smates', []) || [],
  setMates: list => LS.set('smates', list),
  checked: () => { const k = LS.get('pshare', null); return k && k.u === S.guser ? k : null; },   // 지금 계정으로 확인한 결과만
  setChecked: on => LS.set('pshare', {u: S.guser, on: !!on, at: Date.now()}),
  forgetChecked: () => LS.del('pshare'),
};
const isJoinedFile = id => Share.isJoined(id);
// 공유 중인지: 남이 공유해 준 시트를 쓰는 중 → 확인한 결과 → (확인 전) 공유 상대 기록·연결된 개인 시트로 짐작
function shareOn(){
  if (!S.isGoogle) return false;
  if (S.gfiles.some(f => f.kind !== 'p' && Share.isJoined(f.id))) return true;
  const k = Share.checked(); if (k) return !!k.on;
  return Share.mates().length > 0 || S.gfiles.some(f => f.kind === 'p');
}

/* ───────── 계정에 딸린 기기 저장값 ───────── */
// 다른 계정으로 로그인해도 전 계정의 저장 대기·공유 상대·시트 캐시가 섞이지 않게, 계정을 지울 때 한 번에 지워요.
// 새 기능이 계정별 값을 기기에 저장하면 키를 여기 넣고, 메모리에 들고 있는 값은 onAccountForget으로 비우는 함수를 등록하세요.
const ACCOUNT_KEYS = [
  'queue',                                                   // 시트에 아직 못 쓴 입력 (그 계정의 시트에만 쓸 수 있어요)
  'sjoinedf', 'snames', 'sjoined', 'smates', 'pjoin', 'pshare', 'pcode', 'pnonce', 'mytag', 'burnLater', 'leaveLater', 'svShareTxt',   // 공유
  'nyInv', 'nyTry', 'nyFill', 'nyChk',                       // 다음 연도 시트
  'gdirs', 'groot', 'gfolder', 'ymeta', 'newerSeen', 'trashAsked',   // 드라이브 폴더·시트 속성 캐시 · 휴지통 시트 물어봄(12/16)
  'hpx', 'hpxAt', 'wq', 'pam', 'pac',                                            // 보유 종목 시세 기억 (holdings.js, 12/18)
  'aauto', 'aautoL', 'aautoF',                                       // 자산 자동 입력 기록·마지막으로 맞춘 달 (asset-auto.js)
];
const ACCOUNT_RESET = [];
const onAccountForget = fn => { ACCOUNT_RESET.push(fn); };
// login: true면 로그인 정보(메일)도 지워요(계정 삭제). 시트 연결·화면 데이터는 부르는 쪽에서 정해요
function accountForget({login = false} = {}){
  for (const k of ACCOUNT_KEYS) LS.del(k);
  if (login){ S.guser = null; LS.del('guser'); }
  S.queue = [];
  for (const fn of ACCOUNT_RESET){ try { fn(); } catch(e){ console.warn('account reset', e?.message); } }
}
