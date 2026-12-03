// 시안 gen-improve2.js의 방법 설명(M·HINT)과 상세 보기·목록 줄 코드를 앱용 js/rtx-improve.js로 옮긴다
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../mockups/gen-improve2.js'), 'utf8').split('\n');
const at = (re, from = 0) => { const i = src.findIndex((l, j) => j >= from && re.test(l)); if (i < 0) throw new Error('못 찾음 ' + re); return i; };
const m0 = at(/^  const M = \{/), m1 = at(/^  \/\/ ── 방법 고르기 ──/, m0);
const d0 = at(/^  \/\/ ── 상세 보기\(모든 방법 같은 구조\)/, m1), d1 = at(/^  CAT\.reg = /, d0);
const part = (a, b) => src.slice(a, b).join('\n');
let MH = part(m0, m1), DT = part(d0, d1);
if (/sustainableMonthly/.test(MH + DT)) throw new Error('무거운 계산이 섞였어요');
const H = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = H('improve-head.js') + MH + '\n' + H('improve-mid.js') + DT + '\n' + H('improve-tail.js');
// 12/3: js/rtx-improve.js는 이제 원본이에요(시안 뒤에 앱에서 고친 내용이 있어 다시 만들면 사라져요). 시안과 비교만 할 때 --write 없이 실행
if (process.argv.includes('--write')) fs.writeFileSync(path.join(__dirname, '../../../js/rtx-improve.js'), out); else console.log('js/rtx-improve.js는 원본이라 쓰지 않았어요(시안 비교용)');
console.log('js/rtx-improve.js', out.split('\n').length, '줄');
