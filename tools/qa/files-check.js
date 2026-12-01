// 파일 목록 점검 (브라우저 없이 몇 초): 새 파일을 만들거나 나눌 때 빠뜨리기 쉬운 곳을 봐요.
//  1) index.html이 읽는 js·css가 모두 있고, 웹 저장본(sw.js FILES)에도 들어 있는지
//  2) sw.js FILES의 파일이 모두 있는지 · 앱 빌드(tools/build-www.mjs)가 js·css 폴더를 복사하는지
//  3) 앱 화면 파일이 origin/main과 달라졌는데 웹 저장본 이름(SHELL)이 그대로면 경고
//     (웹은 저장본을 먼저 열어서, 이름을 안 올리면 사용자에게 바뀐 화면이 가지 않아요)
// 실행: node tools/qa/files-check.js   (git이 없거나 origin/main을 못 찾으면 3번은 건너뛰어요)
'use strict';
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PR = [], OK = [];
const html = rd('index.html'), sw = rd('sw.js'), www = rd('tools/build-www.mjs');
const FILES = JSON.parse(sw.match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
const used = [...html.matchAll(/<script src="([^"]+)"/g), ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]).filter(s => !/^https?:/.test(s));
for (const f of used){
  if (!fs.existsSync(path.join(ROOT, f))) PR.push(`index.html이 읽는 파일이 없어요: ${f}`);
  if (!FILES.includes('./' + f)) PR.push(`sw.js FILES에 빠졌어요: ./${f}`);
}
for (const f of FILES) if (f !== './' && !fs.existsSync(path.join(ROOT, f))) PR.push(`sw.js FILES의 파일이 없어요: ${f}`);
for (const d of ['js', 'css', 'fonts', 'vendor']) if (!new RegExp(`DIRS = \\[[^\\]]*'${d}'`).test(www)) PR.push(`tools/build-www.mjs DIRS에 '${d}'가 없어요 (앱 빌드에 빠져요)`);
if (!PR.length) OK.push(`index.html이 읽는 파일 ${used.length}개 · 웹 저장본 목록 ${FILES.length}개 일치`);
try {
  let base = '';   // 원격 main 최신 (가져오지 못하면 기기에 있는 origin/main)
  try { execSync('git fetch -q origin main', {cwd: ROOT, timeout: 20000, stdio: 'ignore'}); base = execSync('git rev-parse --verify -q FETCH_HEAD', {cwd: ROOT}).toString().trim(); } catch (e){}
  if (!base) base = execSync('git rev-parse --verify -q origin/main', {cwd: ROOT}).toString().trim();
  const changed = execSync(`git diff --name-only ${base}`, {cwd: ROOT}).toString().split('\n').filter(Boolean);
  const app = changed.filter(f => /^(index\.html|theme-boot\.js|manifest\.webmanifest|js\/|css\/|fonts\/|vendor\/|demo|template)/.test(f));
  const shellNow = (sw.match(/const SHELL = '([^']+)'/) || [])[1];
  const shellBase = (execSync(`git show ${base}:sw.js`, {cwd: ROOT}).toString().match(/const SHELL = '([^']+)'/) || [])[1];
  if (app.length && shellNow === shellBase) PR.push(`화면 파일 ${app.length}개가 바뀌었는데 sw.js SHELL(${shellNow})이 그대로예요 → 숫자를 하나 올려 주세요`);
  else OK.push(app.length ? `웹 저장본 이름 ${shellBase} → ${shellNow}` : '바뀐 화면 파일 없음');
} catch (e){ OK.push('git 비교는 건너뜀'); }
console.log(OK.map(m => '✓ ' + m).join('\n')); console.log(PR.length ? PR.map(m => '✗ ' + m).join('\n') : '\n문제 없음');
process.exit(PR.length ? 1 : 0);
