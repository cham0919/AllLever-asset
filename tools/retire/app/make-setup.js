// 시안 client-setup.js의 화면 코드(19~442줄)를 앱용 js/rtx-setup.js로 옮긴다. 바꾸는 것: 문서 전체 → 화면 층(ROOT), 65세 → 출생연도별 나이
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../mockups/client-setup.js'), 'utf8').split('\n');
const s0 = src.findIndex(l => l.startsWith('  const KINDS = ')), s1 = src.findIndex(l => l.startsWith("  $('next').onclick"));
if (s0 < 0 || s1 < 0) throw new Error('시안 구조가 바뀌었어요');
let mid = src.slice(s0, s1).join('\n');
const rep = (a, b) => { if (!mid.includes(a)) throw new Error('못 찾음: ' + a); mid = mid.split(a).join(b); };
rep('document.querySelectorAll(', 'ROOT.querySelectorAll(');
rep('document.body.appendChild(d)', 'ROOT.appendChild(d)');
mid = mid.replace(/(?<![.\w])scrollTo\(0, 0\)/g, 'ROOT.scrollTo(0, 0)');
rep('<b style="color:var(--ink)">65세</b>', '<b style="color:var(--ink)">${CA()}세</b>');
rep("opt('ns0', q.m === 'normal', '65세부터'", "opt('ns0', q.m === 'normal', CA() + '세부터'");
rep('${65 + (q.m', '${CA() + (q.m');
rep("'국민연금은 <b>65세</b>부터'", "`국민연금은 <b>${CA()}세</b>부터`");
rep('${65 + (S.npsStart.m', '${CA() + (S.npsStart.m');
rep("$('back').hidden = cur === 0;", "$('back').hidden = false;");
// 몇 살까지 계획할까요(본인 기준) — 확인 화면의 기본값 줄
rep('<div class="rw"><span>몇 살까지 계획할까요</span><b>95세</b></div>', '<div class="rw"><span>몇 살까지 계획할까요</span><b>${S.planAge || 95}세</b></div>');
// 가계부 기록이 없으면 평균 안내 줄을 빼요
rep('<p class="hint">가계부 최근 6개월 평균 지출은 <b>${LEDGER.spend}만원</b>이에요. ', '<p class="hint">${LEDGER.spend ? `가계부 최근 6개월 평균 지출은 <b>${LEDGER.spend}만원</b>이에요. ` : \'\'}');
rep('<p class="hint">가계부 최근 12개월 저축은 <b>${won(LEDGER.saving)}</b>이에요.</p>', '${LEDGER.saving ? `<p class="hint">가계부 최근 12개월 저축은 <b>${won(LEDGER.saving)}</b>이에요.</p>` : \'\'}');
const out = fs.readFileSync(path.join(__dirname, 'setup-head.js'), 'utf8') + mid + '\n' + fs.readFileSync(path.join(__dirname, 'setup-tail.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, '../../../js/rtx-setup.js'), out);
console.log('js/rtx-setup.js', out.split('\n').length, '줄');
// 엑셀 만들기는 시안 파일을 그대로 써요
fs.writeFileSync(path.join(__dirname, '../../../js/rtx-xlsx.js'), '// 생성 파일: tools/retire/mockups/xlsx-build.js 사본 (node tools/retire/app/make-setup.js가 함께 복사)\n' + fs.readFileSync(path.join(__dirname, '../mockups/xlsx-build.js'), 'utf8'));
