// 시안 CSS를 앱용으로 옮긴다: 시안 html의 <style>을 꺼내, 모든 규칙을 `.rtx[data-p="화면"]` 안으로 한정해 js/rtx-css.js에 쓴다.
// 실행: node tools/retire/build-app.js   (시안 html은 생성 스크립트로 먼저 만든다)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const M = path.join(__dirname, 'mockups');
const PAGES = { setup: ['gen-setup.js', 'retire-setup.html'], result: ['gen-result2.js', 'retire-result2.html'], detail: ['gen-detail.js', 'retire-detail.html'],
  improve: ['gen-improve2.js', 'retire-improve2.html'], report: ['gen-report.js', 'retire-report.html'] };

// 규칙 하나씩 나누기(중괄호 짝 맞춤). @media 안은 다시 나눈다
function split(css) {
  const out = []; let i = 0;
  while (i < css.length) {
    const o = css.indexOf('{', i); if (o < 0) break;
    let d = 1, j = o + 1;
    while (j < css.length && d) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; }
    out.push([css.slice(i, o).trim(), css.slice(o + 1, j - 1)]); i = j;
  }
  return out;
}
function scopeSel(sel, root) {
  return sel.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    if (/^(html|body|html\s*,\s*body)$/.test(s)) return root;
    if (s.startsWith('body::')) return null;   // 시안 전용 장식
    const b = s.match(/^body((?:\.[\w-]+|:not\([^)]*\))+)\s*(.*)$/);   // body.planning .x → 화면 층에 붙인 상태 클래스
    if (b) return root + b[1] + (b[2] ? ' ' + b[2] : '');
    const m = s.match(/^:root((?::not\([^)]*\)|\[[^\]]*\])*)\s*(.*)$/);
    if (m) return (m[1] ? ':root' + m[1] + ' ' : '') + root + (m[2] ? ' ' + m[2] : '');
    if (s === '*') return root + ', ' + root + ' *';
    return root + ' ' + s;
  }).filter(Boolean).join(',');
}
function scope(css, root) {
  return split(css.replace(/\/\*[\s\S]*?\*\//g, '')).map(([sel, body]) => {
    if (sel.startsWith('@keyframes')) return `${sel.replace(/@keyframes\s+(\S+)/, (_, n) => '@keyframes rtx-' + n)}{${body}}`;
    if (sel.startsWith('@media') || sel.startsWith('@supports')) return `${sel}{${scope(body, root)}}`;
    const s = scopeSel(sel, root); return s ? `${s}{${body}}` : '';
  }).join('\n');
}
const out = {};
for (const [k, [gen, html]] of Object.entries(PAGES)) {
  execFileSync(process.execPath, [path.join(M, gen)], { cwd: M, stdio: 'ignore' });
  const src = fs.readFileSync(path.join(M, html), 'utf8');
  const css = [...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  // 애니메이션 이름을 rtx- 접두어로(앱의 같은 이름과 섞이지 않게)
  // 앱 본체 CSS(index.html의 .top·.card·main·button 같은 공통 규칙)가 새어 들어오지 않게, 화면 안 요소는 먼저 브라우저 기본값으로 되돌린 뒤
  // 시안 CSS를 얹어요(시안을 만들 때와 같은 출발점). 그림(svg)은 속성으로 색을 칠해서 빼요
  // 범위 선택자에 .rtx를 두 번 써서(0,3,0) 앱 공통 규칙(대부분 0,2,x 이하)보다 항상 우선하게 해요
  const R = `.rtx.rtx[data-p="${k}"]`;
  out[k] = `${R} :where(:not(svg):not(svg *)){all:revert}\n${R} [hidden]{display:none!important}\n` +
    // 앱의 !important 색 규칙(.card .good/.bad)은 시안 색으로 되돌려요
    `${R} .card .bad{color:var(--bad)!important}\n${R} .card .good{color:var(--c-pen)!important}\n` + scope(css, R).replace(/animation:\s*([a-z][\w-]*)/g, (a, n) => /^(none|inherit|initial)$/.test(n) ? a : 'animation:rtx-' + n);
}
fs.writeFileSync(path.join(__dirname, '../../js/rtx-css.js'), `// 생성 파일: node tools/retire/build-app.js (시안 CSS를 .rtx 화면 안으로 한정)\n'use strict';\nconst RTX_CSS = ${JSON.stringify(out, null, 0)};\n`);
console.log('js/rtx-css.js', Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(' · '));
