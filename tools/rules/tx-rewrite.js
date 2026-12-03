// 화면 문구 속 세법 숫자를 TX.이름(js/tax-text.js)으로 바꾸는 도구.
// 문자열('…'·"…"·`…`) 안만 바꾸고, 따옴표 문자열은 `…` 템플릿으로 바꿔 ${TX.이름}을 넣어요. 주석·코드는 건드리지 않아요.
//   rewrite(code, rules) → {code, hits}   rules: [[정규식 또는 글자, '바꿀 글자({이름} = ${TX.이름})'], …] (앞에서부터 차례로)
// 바꾼 뒤 TX 값을 다시 넣으면 원래 글자와 같아야 해요(verify).
'use strict';
const path = require('path'), { execSync } = require('child_process');
let ts; try { ts = require('typescript'); } catch (e) { ts = require(path.join(execSync('npm root -g').toString().trim(), 'typescript')); }

function pieces(code){   // 문자열 조각: {start, end, kind: 'q'(따옴표) | 't'(템플릿 조각)}
  const sf = ts.createSourceFile('x.js', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), out = [];
  const visit = n => {
    const k = n.kind, SK = ts.SyntaxKind;
    if (k === SK.StringLiteral) out.push({start: n.getStart(sf) + 1, end: n.getEnd() - 1, kind: 'q', node: [n.getStart(sf), n.getEnd()]});
    else if (k === SK.NoSubstitutionTemplateLiteral) out.push({start: n.getStart(sf) + 1, end: n.getEnd() - 1, kind: 't'});
    else if (k === SK.TemplateHead) out.push({start: n.getStart(sf) + 1, end: n.getEnd() - 2, kind: 't'});
    else if (k === SK.TemplateMiddle) out.push({start: n.getStart(sf) + 1, end: n.getEnd() - 2, kind: 't'});
    else if (k === SK.TemplateTail) out.push({start: n.getStart(sf) + 1, end: n.getEnd() - 1, kind: 't'});
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out.sort((a, b) => a.start - b.start);
}
const fill = s => s.replace(/\{(\w+)\}/g, (_, k) => '\u0000' + k + '\u0001');   // 자리표시(문자열 안 '{'와 헷갈리지 않게)
function rewrite(code, rules){
  const P = pieces(code), hits = {};
  let out = '', at = 0;
  for (const p of P){
    let raw = code.slice(p.start, p.end), t = raw;
    for (const [re, to] of rules){ const r = typeof re === 'string' ? new RegExp(re.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
      t = t.replace(r, (...m) => { hits[String(re)] = (hits[String(re)] || 0) + 1; return fill(to).replace(/\$(\d)/g, (_, i) => m[+i] ?? ''); }); }
    if (t === raw){ continue; }
    if (p.kind === 'q'){
      const [s0, s1] = p.node, q = code[s0];
      let body = t.split('\\' + q).join(q);                        // \' → '
      body = body.replace(/`/g, '\\`').replace(/\$\{/g, '\\${');     // 템플릿에서 특별한 글자
      body = body.replace(/\u0000(\w+)\u0001/g, '${TX.$1}');
      out += code.slice(at, s0) + '`' + body + '`'; at = s1;
    } else {
      out += code.slice(at, p.start) + t.replace(/\u0000(\w+)\u0001/g, '${TX.$1}'); at = p.end;
    }
  }
  return {code: out + code.slice(at), hits};
}
// 검증: ${TX.이름}을 값으로 되돌렸을 때 원래 코드와 문자열 내용이 같은지(따옴표 종류만 다를 수 있어요)
function verify(before, after, TX){
  const cook = code => pieces(code).map(p => code.slice(p.start, p.end)).join('\u0002');
  const back = after.replace(/\$\{TX\.(\w+)\}/g, (_, k) => { if (!(k in TX)) throw new Error('TX에 없는 이름: ' + k); return TX[k]; });
  const norm = s => s.replace(/\\`/g, '`').replace(/\\\$\{/g, '${').replace(/\\'/g, "'").replace(/\\"/g, '"');
  const a = cook(before).split('\u0002').map(norm).join(''), b = cook(back).split('\u0002').map(norm).join('');
  // 따옴표 문자열을 템플릿으로 바꾸면 조각 수가 같으니 이어 붙인 글자로 비교
  return a === b;
}
module.exports = {rewrite, verify, pieces};
