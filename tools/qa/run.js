// 점검을 한 번에 돌려요. 로컬 서버(8811)가 없으면 직접 띄우고, 끝나면 표로 정리해요.
//   node tools/qa/run.js          빠른 점검(약 20분): 파일 목록 + 앱 동작 점검 + 은퇴 엔진
//   node tools/qa/run.js all      전체(약 75분): 빠른 점검 + 은퇴 경우의 수 + 화면 이동 전수 + 화면 깨짐 검사
//   한 번에 오래 못 돌리는 환경이면 나눠서: run.js retire-app-flow · run.js nav-sweep · run.js visual
//   node tools/qa/run.js personal ledger   이름이 들어간 점검만
// 준비: playwright가 필요해요 (npm i -D playwright 또는 전역 설치 후 NODE_PATH=$(npm root -g)).
'use strict';
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
// [파일, 무엇을 보는지, 전체에서만?]
const SUITES = [
  ['files-check.js', '파일 목록 · 웹 저장본 이름'],
  ['structure-check.js', '코드 구조 규칙(시트 양식 층·상태 이름·계정 키)'],
  ['personal-checks.js', '개인 시트 · 함께/공유/개인 보기 · 거래·자산 옮기기'],
  ['sheetup-checks.js', '시트 양식 1 → 2 옮기기'],
  ['format-guard-checks.js', '새 양식 시트는 읽기만'],
  ['ledger-checks.js', '가계부·자산 기본 동작'],
  ['period-checks.js', '한 달 기준(매달 N일~)'],
  ['nextyear-checks.js', '다음 연도 시트'],
  ['hold-checks.js', '12/18 매일 움직이는 순자산(주식 수·시세·오늘 순자산)'],
  ['wq-checks.js', '12/19 위젯에서 바로 기록(버튼·대기열·설정)'],
  ['pay-parser/parse-test.js', '12/26 아이폰 결제 알림 읽기 규칙 = 안드로이드와 같은 결과'],
  ['pay-checks.js', '12/26 결제 알림 자동 기록(대기열·확인할 결제·취소·빼기·나눠 냄)'],
  ['share-scenarios.js', '공유(초대·참여·끊기)'],
  ['widget-checks.js', '홈 화면 위젯 데이터'],
  ['notice-checks.js', '공지사항'],
  ['notice-ver-checks.js', '12/15 공지 버전별 공개 · notices-v2.json · 나누기 도구'],
  ['fix1215-checks.js', '12/15 거래 삭제 되돌리기 · 늘고 줄음 ▲▼ · 지난달 돌아보기 · 별점 요청'],
  ['fix1216-checks.js', '12/16 예전 개인 시트 다시 연결 · 휴지통 시트 한 번만 묻기 · 큰 글자(1.5배) · 공지 소제목'],
  ['app-features.js', '화면 기능 전반'],
  ['app-files.js', '엑셀 내보내기·가져오기'],
  ['redesign-checks.js', '12/1 디자인 개편'],
  ['ui1201-checks.js', '12/1 화면 정리'],
  ['fix1201-checks.js', '12/1 고친 것'],
  ['flow1201-checks.js', '12/1 흐름'],
  ['fix1202-checks.js', '12/2 고친 것(날짜 합계·범례·스크롤 띠·메모 커서·시트 서식·중분류 표)'],
  ['fix1203-checks.js', '12/3 고친 것(새로고침·시트 이름·금액 상한·달성 문구·해제 창·긴 이름·시트 서식 맞추기)'],
  ['fix1203b-checks.js', '12/3 폰 QA 고친 것(알림·반복 중복·목록 밖 거래·요약 수식·429·초대 코드·오류 문구·화면 다듬기)'],
  ['fix1203c-checks.js', '12/3 갤럭시 전체 테스트 고친 것(자산 빈 달·빈 개인 시트·휴지통 시트·한 달 기준 연도·반복 이번 달부터·가져오기 문구·이름 줄바꿈·큰 글씨)'],
  ['fix1204-checks.js', '12/4 밀어서 탭 이동·반복 거래 기간'],
  ['fix1207-checks.js', '12/7 반복 거래 자산 연결·은퇴 탭 안 결과'],
  ['asset-auto-checks.js', '12/7 자산 자동 입력(1일 채우기·반복 날짜·직접 입력 지키기·예상)'],
  ['ads-checks.js', '12/8 광고 배너 자리(탭 메뉴 위·설정 위·숨김·닫기)'],
  ['bars-checks.js', '12/9 안드로이드 상단·하단 바 바탕색 · 낮은 화면 처음 화면'],
  ['fix1214-checks.js', '12/14 앱을 새로 열면 오늘이 든 해·달로 시작'],
  ['fix1214b-checks.js', '12/14 자산 잔액 입력: 저장 문구 · 중분류마다 항목 추가 · 추가 뒤 자리 유지'],
  ['tour-checks.js', '12/15 앱 둘러보기 · 예시 데이터 채우기 · 내 데이터 보호'],
  ['numbers-checks.js', '화면 숫자 = 엑셀 원본 계산(홈·자산·레포트·예산)'],
  ['devtools-checks.js', '테스트 도구(진짜 저장값·외부 요청 안 건드림)'],
  ['retire-scenarios.js', '은퇴 엔진 시나리오 300개'],
  ['retire-app-content.js', '은퇴 화면 내용'],
  ['retire-app-security.js', '보안(XSS·외부 요청·저장값)'],
  ['../retire/engine.test.js', '은퇴 엔진 단위 테스트'],
  ['retire-improve-cases.js', '계획 개선 128경우', true],
  ['retire-app-cases.js', '은퇴 화면 경우의 수', true],
  ['retire-app-flow.js', '은퇴 화면 흐름 6가지', true],
  ['retire-cases.js', '은퇴 계산 1656경우', true],
  ['nav-sweep.js', '화면 이동 전수(밀어서 넘기기·뒤로)', true],
  ['visual-sweep.js', '화면 깨짐(폭 6 × 라이트·다크)', true],
];
const args = process.argv.slice(2), all = args.includes('all'), names = args.filter(a => a !== 'all');
const pick = SUITES.filter(([f, , heavy]) => names.length ? names.some(n => f.includes(n)) : (all || !heavy));
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xlsx': 'application/octet-stream', '.webmanifest': 'application/manifest+json'};
const up = () => new Promise(ok => { const r = http.get('http://localhost:8811/index.html', res => { res.resume(); ok(res.statusCode === 200); }); r.on('error', () => ok(false)); });
function serve(){   // 저장소 폴더만, 읽기 전용
  return http.createServer((q, s) => {
    const p = path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^([/\\])+/, '') || 'index.html', f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ s.writeHead(404); return s.end(); }
    s.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s);
  }).listen(8811, '127.0.0.1');
}
const run = f => new Promise(ok => { const t0 = Date.now(), c = spawn(process.execPath, [path.join(__dirname, f)], {cwd: ROOT, env: process.env}); let out = '';
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  const to = setTimeout(() => c.kill(), 40 * 60e3);
  c.on('close', code => { clearTimeout(to); ok({code, sec: Math.round((Date.now() - t0) / 1000), out}); }); });
(async () => {
  let srv = null; if (!(await up())) srv = serve();
  const rows = []; let bad = 0;
  for (const [f, what] of pick){
    process.stdout.write(`… ${f} `); const r = await run(f); const ok = r.code === 0; if (!ok) bad++;
    console.log(ok ? `✓ ${r.sec}초` : `✗ ${r.sec}초`); rows.push([ok, f, what, r.sec]);
    if (!ok) console.log(r.out.split('\n').filter(l => /✗|Error|오류|FAIL|not ok/.test(l)).slice(0, 8).map(l => '    ' + l.slice(0, 240)).join('\n'));
  }
  if (srv) srv.close();
  console.log('\n' + rows.map(([ok, f, w, s]) => `${ok ? '✓' : '✗'} ${f.padEnd(26)} ${w} (${s}초)`).join('\n'));
  console.log(bad ? `\n${bad}개 실패` : `\n${rows.length}개 모두 통과`); process.exit(bad ? 1 : 0);
})();
