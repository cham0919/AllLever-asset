// 12/26 아이폰용 읽기 규칙(js/pay-parse.js)을 안드로이드 PayParserTest.java와 같은 문장으로 시험해요: node tools/qa/pay-parser/parse-test.js
'use strict';
const fs = require('fs'), path = require('path');
const PAY_PARSE = new Function(fs.readFileSync(path.join(__dirname, '../../../js/pay-parse.js'), 'utf8') + '\nreturn PAY_PARSE;')();
const src = fs.readFileSync(path.join(__dirname, 'PayParserTest.java'), 'utf8');
const unq = s => JSON.parse(s.replace(/\\n/g, '\\n'));
const re = /t\("((?:[^"\\]|\\.)*)","((?:[^"\\]|\\.)*)","((?:[^"\\]|\\.)*)",(-?\d+),"((?:[^"\\]|\\.)*)","((?:[^"\\]|\\.)*)",(true|false)\)/g;
let n = 0, bad = 0, m;
while ((m = re.exec(src))){
  n++;
  const [card, title, text] = [m[1], m[2], m[3]].map(x => unq('"' + x + '"')), amt = +m[4], mer = unq('"' + m[5] + '"'), c = unq('"' + m[6] + '"'), cancel = m[7] === 'true';
  const p = PAY_PARSE(card, title, text);
  const ok = amt < 0 ? p === null : (p && p.amt === amt && p.merchant === mer && p.card === c && p.cancel === cancel);
  if (!ok){ bad++; console.log('✗ ' + text.replace(/\n/g, '/') + ' → ' + JSON.stringify(p)); } else console.log('✓ ' + text.replace(/\n/g, '/').slice(0, 40));
}
if (n < 10){ console.log('시험 문장을 못 읽었어요'); process.exit(1); }
console.log(bad ? `${bad}개 실패` : `${n}개 모두 통과 (안드로이드와 같은 결과)`); process.exit(bad ? 1 : 0);
