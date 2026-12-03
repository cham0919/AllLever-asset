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
// 계산 가정(물가·현금 이자·계획 나이·저축·집값)을 눌러서 바꾸는 줄로(11/29). 화면 코드는 setup-tail.js의 asmHtml·asmBind
{ const a = mid.indexOf('<details class="asm">'), b = mid.indexOf('</details>', a); if (a < 0 || b < 0) throw new Error('계산 가정 칸을 못 찾음'); mid = mid.slice(0, a) + '${asmHtml()}' + mid.slice(b + '</details>'.length); }
rep("bind: () => ROOT.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { back2review = true;", "bind: () => { asmBind(); ROOT.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { back2review = true;");
rep("render(); ROOT.scrollTo(0, 0); }),\n      ok: () => true, next: '계산하기'}", "render(); ROOT.scrollTo(0, 0); }); },\n      ok: () => true, next: '계산하기'}");
// 가계부 기록이 없으면 평균 안내 줄을 빼요
rep('<p class="hint">가계부 최근 6개월 평균 지출은 <b>${LEDGER.spend}만원</b>이에요. ', '<p class="hint">${LEDGER.spend ? `가계부 최근 6개월 평균 지출은 <b>${LEDGER.spend}만원</b>이에요. ` : \'\'}');
rep('<p class="hint">가계부 최근 12개월 저축은 <b>${won(LEDGER.saving)}</b>이에요.</p>', '${LEDGER.saving ? `<p class="hint">가계부 최근 12개월 저축은 <b>${won(LEDGER.saving)}</b>이에요.</p>` : \'\'}');
rep('<i>고치기</i></button>', '<i>수정</i></button>');
rep('aria-label="고치기"', 'aria-label="수정"');
// ── 11/29 점검 반영 ──
// 8) 자산 탭 계좌 이름·직접 넣은 종목 이름은 화면에 넣을 때 이스케이프(공유받은 시트 이름 등)
mid = mid.split('${a.n}').join('${esc(a.n)}').split('${r.n}').join('${esc(r.n)}').split('${x.a.n}').join('${esc(x.a.n)}')
  .split("${h.nm || ''}").join("${esc(h.nm || '')}").split("${h.nm || '종목 ' + (i + 1)}").join("${h.nm ? esc(h.nm) : '종목 ' + (i + 1)}");
if (/\$\{(a\.n|r\.n|x\.a\.n)\}|\$\{h\.nm \|\|/.test(mid)) throw new Error('이스케이프 안 된 이름이 남았어요');
// 4) 퇴직금 질문: 부부는 같은 해에 은퇴(내 출생연도 + 은퇴 나이)
rep('const earners = () => people().filter(w => S.sal[w] > 0 && S.by[w] + S.ra > NOW);', 'const earners = () => people().filter(w => S.sal[w] > 0 && S.by.me + S.ra > NOW);   // 부부는 같은 해에 은퇴');
// 16) 계좌마다 넣기 기본값: 연금저축·IRP 4.5%, ISA 6%, 일반 6%·배당 1.5%(기본값 화면과 같게)
rep("const accH = i => S.accHold[i] || (S.accHold[i] = SHELTER(S.acc[i].k) ? [{nm: '', w: 100, r: 6, d: 0}] : [{nm: '', w: 100, r: 6, d: 1.5}]);",
    "const accH = i => S.accHold[i] || (S.accHold[i] = PENSION(S.acc[i].k) ? [{nm: '', w: 100, r: 4.5, d: 0}] : SHELTER(S.acc[i].k) ? [{nm: '', w: 100, r: 6, d: 0}] : [{nm: '', w: 100, r: 6, d: 1.5}]);");
// 10) 이미 국민연금을 받는 나이면 '언제부터 받을까요' 화면을 건너뜀
rep("'npsStart', 'work',", "...(CA() > NOW - S.by.me ? ['npsStart'] : []), 'work',");
// 5) 국민연금 '잘 몰라요' + 연봉을 모르는 사람: 낸 동안 평균 월급(비우면 전체 가입자 평균 A값)
rep("${S.couple ? people().map(w => `<div class=\"flab\">${WHO[w]}</div>${st(w)}`).join('') : st('me')}",
    "${people().map(w => `${S.couple ? `<div class=\"flab\">${WHO[w]}</div>` : ''}${st(w)}${npsIncF(w)}`).join('')}");
rep("10년보다 적으면 연금으로 받을 수 없어요.</p>`; },", "10년보다 적으면 연금으로 받을 수 없어요.${people().some(npsIncNeed) ? ` 평균 월급을 비워 두면 전체 가입자 평균(약 ${NPS_A}만원)으로 계산해요. 국민연금에는 월 41만~659만원까지만 반영돼요.` : ''}</p>`; },");
rep("$('ny_' + w).textContent = S.npsY[w]; }); },\n      ok: () => true},\n    npsStart: {", "$('ny_' + w).textContent = S.npsY[w]; }); people().forEach(w => inp('ni_' + w, v => S.npsInc[w] = v)); },\n      ok: () => people().every(w => S.npsY[w] != null)},\n    npsStart: {");   // 나중에 '배우자와 함께'로 바꾸면 배우자 낸 기간을 꼭 물어봐요
rep("${S.couple ? `·배우자 ${S.npsY.sp}년` : ''} 낸 것으로 대신 계산해요`", "${S.couple ? `·배우자 ${S.npsY.sp}년` : ''} 낸 것으로 대신 계산해요${people().filter(npsIncNeed).map(w => ` · ${S.couple ? WHO[w] + ' ' : ''}평균 월급 ${won(S.npsInc[w] || NPS_A)}`).join('')}`");
// 24) 국민연금 받는 시기: 사람마다 따로(배우자는 S.npsStartSp). 화면 코드는 setup-npsstart.js
{ const a = mid.indexOf('    npsStart: {'), b = mid.indexOf('      ok: () => true},', a); if (a < 0 || b < 0) throw new Error('국민연금 시기 화면을 못 찾음');
  mid = mid.slice(0, a) + fs.readFileSync(path.join(__dirname, 'setup-npsstart.js'), 'utf8').replace(/\n$/, '') + mid.slice(b + '      ok: () => true},'.length); }
rep("...(CA() > NOW - S.by.me ? ['npsStart'] : []), 'work',", "...(NSW().length ? ['npsStart'] : []), 'work',");
rep("['npsStart', S.npsStart.m === 'normal' ? `국민연금은 <b>${CA()}세</b>부터` : `국민연금은 <b>${CA() + (S.npsStart.m === 'early' ? -S.npsStart.y : S.npsStart.y)}세</b>부터 (${S.npsStart.m === 'early' ? '일찍' : '늦게'})`],", "['npsStart', NSTXT()],");
const out = fs.readFileSync(path.join(__dirname, 'setup-head.js'), 'utf8') + mid + '\n' + fs.readFileSync(path.join(__dirname, 'setup-tail.js'), 'utf8');
// 12/3: js/rtx-setup.js는 이제 원본이에요(시안 뒤에 앱에서 고친 내용이 많아 다시 만들면 사라져요). 이 스크립트는 rtx-xlsx.js만 복사해요.
if (process.argv.includes('--setup')) fs.writeFileSync(path.join(__dirname, '../../../js/rtx-setup.js'), out);
console.log('js/rtx-setup.js', out.split('\n').length, '줄');
// 엑셀 만들기는 시안 파일을 그대로 써요
fs.writeFileSync(path.join(__dirname, '../../../js/rtx-xlsx.js'), '// 생성 파일: tools/retire/mockups/xlsx-build.js 사본 (node tools/retire/app/make-setup.js가 함께 복사)\n' + fs.readFileSync(path.join(__dirname, '../mockups/xlsx-build.js'), 'utf8'));
