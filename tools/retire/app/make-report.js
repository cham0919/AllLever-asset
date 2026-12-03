// 시안 gen-report.js(레포트)를 앱용 js/rtx-report.js로 옮긴다.
// 시안은 예시 부부(1985년생, 집 두 채, 배우자 사업) 기준 문장이 있어서, 입력에 맞게 바뀌는 문장으로 바꿔 넣는다.
const fs = require('fs'), path = require('path');
const M = f => fs.readFileSync(path.join(__dirname, '../mockups', f), 'utf8'), H = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const gen = M('gen-report.js'), common = M('common.js'), client = M('client.js');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('못 찾음: ' + a + ' / ' + b); return s.slice(i, j); };
const R = (s, list) => { for (const [a, b] of list) { if (!s.includes(a)) throw new Error('못 찾음: ' + a.slice(0, 60)); s = s.split(a).join(b); } return s; };
// 1) 공통 글자 함수(fmt·sh·esc·용어 풀이)
const COMMON = cut(common, 'const MAN = 1e4;', 'const CSS = `');
// 2) 레포트 본문 만드는 코드(시기 글·전략·흐름 그림 데이터·그래프)
let body = cut(gen, "const NAME = {", 'const page = `');
body = R(body, [
  ["if (!pv) return s.a0 < 65 ? '국민연금 받기 전' : '';", "if (!pv) return s.a0 < D.npsStart ? '국민연금 받기 전' : '';"],
  ["return '배우자 일 끝남';", "return '일 그만둠';"],
  ["`배우자가 일하는 동안 버는 한 달 ${fmt(s.src.work)}과 `", "`일하는 동안 버는 한 달 ${fmt(s.src.work)}과 `"],
  ["else if (tag === '배우자 일 끝남') w = `배우자가 일을 그만둬서", "else if (tag === '일 그만둠') w = `${X.work ? X.work.who : ''}은퇴 후 하던 일을 그만둬서"],
  ['1985년생은 65세부터예요.', '${D.by}년생은 ${D.npsNormal}세부터 받아요.${D.npsMe !== D.npsNormal ? ` ${Math.abs(D.npsMe - D.npsNormal)}년 ${D.npsMe < D.npsNormal ? \'앞당겨\' : \'미뤄\'} ${D.npsMe}세부터 받는 것으로 계산했어요.` : \'\'}${D.npsSp ? ` 배우자(${D.npsSp.by}년생)는 ${D.npsSp.age}세부터 받아요. 그때 내 나이는 ${D.npsSp.myAge}세예요.` : \'\'}'],
  ["['배우자 일', 'var(--c-work)', span(s => s.src.work)]", "['은퇴 후 일', 'var(--c-work)', span(s => s.src.work)]"],
  ['const ticks = [A0, 65, 80, 100]', 'const ticks = [A0, D.npsStart, 80, 100]'],
  ["`집이 두 채라 월세에 세금이 붙어요. 1년 월세가 2,000만원 이하라 14%로 따로 내는 것과 다른 소득과 합쳐 내는 것 중 적은 쪽으로 계산했어요. 한 달 약 ${fmt(X.rentTax)}이에요.`, '', '경비를 몰라서 재산세만 경비로 봤어요. 실제 경비를 넣으면 세금이 줄 수 있어요.'",
   "X.rentTax >= 1e4 ? `월세에 세금이 붙어요. 1년 월세가 2,000만원 이하면 14%로 따로 내는 것과 다른 소득과 합쳐 내는 것 중 적은 쪽으로 계산했어요. 한 달 약 ${fmt(X.rentTax)}이에요.` : '집이 한 채이고 공시가격 12억원 이하라 월세에 세금이 없어요.', '', X.houses.some(h => h.use === 'rent' && h.expense == null) && X.rentTax >= 1e4 ? '경비를 몰라서 재산세만 경비로 봤어요. 실제 경비를 넣으면 세금이 줄 수 있어요.' : ''"],
  ["cards.push(['var(--c-work)', '배우자 일', `배우자 ${X.work.to - X.work.gap}세까지 한 달 ${fmt(X.work.m)}`, '사업 순수입이라 소득세와 지역 건강보험료가 붙어요. 일하는 동안은 계좌에서 그만큼 덜 꺼내요.', '', '']);",
   // 사람마다 따로(나·배우자의 일하는 나이와 소득 종류가 다를 수 있어요)
   "{ const W = X.works.length ? X.works : [{who: X.work.who ? 1 : 0, m: X.work.m, to: X.work.to, biz: X.work.biz}], two = W.length > 1, nm = w => w.who ? '배우자' : '나';\n    const rule = W.map(w => `${two || w.who ? nm(w) + ' ' : ''}${w.to}세까지 한 달 ${fmt(w.m)}`).join(', ');\n    const kinds = [...new Set(W.map(w => w.biz))], why = kinds.length > 1 ? W.map(w => `${nm(w)}는 ${w.biz ? '사업 순수입이라 소득세와 지역 건강보험료' : '월급이라 소득세와 4대보험'}`).join(', ') + '가 붙어요.' : kinds[0] ? '사업 순수입이라 소득세와 지역 건강보험료가 붙어요.' : '월급이라 소득세와 4대보험이 붙어요.';\n    cards.push(['var(--c-work)', '은퇴 후 일', rule, why + (two ? ' 나이는 각자 나이예요.' : '') + ' 일하는 동안은 계좌에서 그만큼 덜 꺼내요.', '', '']); }"],
  ["cards.push(['var(--c-cash)', '집 세금·건강보험료', '해마다 재산세·종부세와 건보료', `집 두 채(사는 집은 부부 공동명의)라 1세대 1주택 공제를 받지 못해요. 재산세·종부세와 집값이 들어가는 ${T('건보료')}를 매년 내요.`, '', '']);",
   "if (X.houses.length) cards.push(['var(--c-cash)', '집 세금·건강보험료', '해마다 재산세·종부세와 건보료', `${X.houses.length > 1 ? `집이 ${X.houses.length}채라 1세대 1주택 공제를 받지 못해요. ` : '집 한 채는 1세대 1주택으로 계산했어요. '}재산세·종부세와 집값(공시가격)이 들어가는 ${T('건보료')}를 매년 내요.`, '', '']);"],
  ["const ORD = ['은퇴 전', '퇴직금', '배우자 일',", "const ORD = ['은퇴 전', '퇴직금', '은퇴 후 일',"],
  ['`${X.sevNominal.years}년 일한 퇴직금 기준이에요.`', '`${X.sevYears} 일한 퇴직금 기준이에요.`'],
]);
if (/배우자 일|두 채|1985|공동명의\)/.test(body)) throw new Error('예시 문장이 남았어요: ' + (body.match(/.{30}(배우자 일|두 채|1985|공동명의\)).{30}/) || [''])[0]);
// 3) 화면(레포트 본문 마크업)
let page = cut(gen, '<div class="rep">', '<div class="dim" id="dim"></div>');
page = R(page, [
  ['<small>부부 · 지금 ${D.nowAge}세 · ${D.R}세 은퇴 · 2026년 세법 기준</small>', '<small>${X.couple ? \'부부\' : \'혼자\'} · ${X.retired ? `지금 ${D.nowAge}세` : `${X.direct ? \'\' : `지금 ${D.nowAge}세 · `}${D.R}세 은퇴`} · ${Retire.BASE_YEAR}년 세법 기준</small>'],
  ['<small>연금저축·IRP에 남아요 · 세금 내기 전</small>', '<small>세금 내기 전</small>'],
  ['집 두 채 ${fmt(D.house)}은 꺼내 쓰지 않아요. 월세와 집 세금·건보료만 계산에 넣었어요.', '${D.house > 0 ? `집(시세 ${fmt(D.house)})은 꺼내 쓰지 않아요. ${X.rentM > 0 ? \'월세와 \' : \'\'}집 세금·건보료만 계산에 넣었어요.` : \'\'}'],
  ['연금저축·IRP는 1년에 1,500만원 한도 안에서 천천히 꺼내서 마지막까지 남아요. 세금을 내기 전 금액이라, 한꺼번에 찾으면 세금이 붙어요.<br>', '${D.left100[1] >= 1e4 ? \'연금저축·IRP는 1년에 1,500만원 한도 안에서 천천히 꺼내서 마지막까지 남아요. \' : \'\'}세금을 내기 전 금액이라, 한꺼번에 찾으면 세금이 붙어요.<br>'],
  ['<button type="button" class="card go">', '<button type="button" class="card go" id="rpGo">'],
  ['${D.infl * 100}%', '${Math.round(D.infl * 1000) / 10}%'],
  ['<li>2026년 세법으로 계산했어요.', '<li>${Retire.BASE_YEAR}년 세법으로 계산했어요.'],
  ['<li>수익률 ${D.ret * 100}%', '<li>투자 계좌 수익률 평균 ${Math.round(D.ret * 1000) / 10}%'],
  ['<p class="fine">수익률 ${D.ret * 100}%에서', '<p class="fine">투자 계좌 평균 수익률 ${Math.round(D.ret * 1000) / 10}%에서'],
]);
// 4) 화면 움직임(용어 풀이·흐름 그림·막대 그래프): 문서 전체 → 레포트 화면(ROOT) 안
const anim = cut(gen, '// 은퇴 후 자산 흐름: 모든 막대가', '</script>');
let js = client + '\n' + anim;
js = js.replace(/localStorage\.getItem\('rtMode'\) \|\| 'play'/, "'play'").replace(/localStorage\.setItem\('rtMode', m\)/, 'void 0');
js = js.split('document.getElementById(').join('$id(').split('document.querySelectorAll(').join('ROOT.querySelectorAll(').split('document.querySelector(').join('ROOT.querySelector(')
  .split('document.addEventListener(').join('ROOT.addEventListener(').replace(/^(\s*)addEventListener\('scroll'/gm, "$1ROOT.addEventListener('scroll'");
if (/document\.|^\s*addEventListener\('scroll'/m.test(js)) throw new Error('문서 전체를 쓰는 코드가 남았어요');
let out = `// 은퇴 설계: 레포트(11/29 시안). 생성 파일: node tools/retire/app/make-report.js
// 시안 tools/retire/mockups/gen-report.js·client.js를 앱에서 바로 계산하게 옮기고, 예시 부부 기준 문장은 입력에 맞게 바꿨어요.
'use strict';
RTX.report = true;
${H('report-data.js')}
function rtxReportOpen(){
  return rtxOpen('report', ROOT => {
    const $id = id => ROOT.querySelector('#' + id);
    ROOT.innerHTML = \`<div class="wrap"><div class="bar"><button type="button" class="rbk" id="rpBack">‹ 뒤로</button><b>은퇴 계산 레포트</b><span></span></div><section class="card"><p class="fine">계산 중…</p></section></div>\`;
    $id('rpBack').onclick = rtxBack;
    rtxPlanNow().then(N => { if (!N || !ROOT.isConnected) return; rtxReportFill(ROOT, $id, N); })
      .catch(() => { const c = ROOT.querySelector('.card .fine'); if (c) c.textContent = '계산하지 못했어요'; });
  });
}
function rtxReportFill(ROOT, $id, N){
${COMMON}
const D = rtxReportData(N);
${body}
ROOT.innerHTML = \`<div class="wrap"><div class="bar"><button type="button" class="rbk" id="rpBack">‹ 뒤로</button><b>은퇴 계산 레포트</b><span></span></div>
${page}<div class="dim" id="dim"></div>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><h3 id="shT"></h3><p id="shP"></p><button type="button" id="shX">닫기</button></div>\`;
$id('rpBack').onclick = rtxBack;
$id('rpGo').onclick = () => { if (RTX.stack.length > 1 && RTX.stack.at(-2).page === 'result') rtxBack(); else { rtxBack(); setTimeout(() => rtxResultOpen(), 50); } };
const FLOWS = F;
${js}
}
`;
// 앱에서 직접 다듬은 문구(12/1~12/2)를 생성기에도 남겨요 (다시 만들 때 사라지지 않게)
out = R(out, [
  ["'연금저축·IRP 900만원을 먼저 채우고, '", "'연금저축·IRP에 먼저(한 해 900만원 한도) 넣고, '"],
  ['<small>연금저축·IRP에 넣어 돌려받은 돈</small>', '<small>연금저축·IRP에 넣어 돌려받은&nbsp;돈</small>'],
  // 12/3 QA: 주식 줄은 모든 주식(해외·국내·국내상장 해외ETF)의 매도·배당 합이라 국내주식만 있어도 '해외주식'으로 보였어요 → 이름을 맞추고 국내 카드 추가
  ["['해외주식', 'var(--c-stock)', span(s => s.src.div + s.src.sell)]", "[has('국내') ? '주식' : '해외주식', 'var(--c-stock)', span(s => s.src.div + s.src.sell)]"],
  ["  if (has('해외주식')) cards.push(['var(--c-stock)', T('배당', '배당'),", "  if (has('국내')) cards.push(['var(--c-stock)', has('국내주식') ? '국내주식' : '국내상장 해외ETF', '모자라는 만큼 팔기', `${has('국내주식') ? '국내 상장 주식은 대주주가 아니면 팔아도 양도세가 없어요. ' : ''}${has('국내상장') ? '국내상장 해외ETF는 판 이익에 15.4%가 붙어요. ' : ''}해외주식을 먼저 쓰고 그다음에 꺼내요.`, '', '']);\n  if (has('해외주식')) cards.push(['var(--c-stock)', T('배당', '배당'),"],
  ["'현금', '해외주식', '배당',", "'현금', '해외주식', '국내', '배당',"],
]);
// 5) 문구 속 세법 숫자 → TX 이름(js/tax-text.js), 계산 속 세법 숫자 → TXN (세법 대장 하나만 고치면 레포트도 같이 바뀌어요)
{ const {rewrite, verify} = require('../../rules/tx-rewrite.js'), {COMMON} = require('../../rules/tx-rules.js'), {TX} = require('../../../js/tax-text.js');
  const r = rewrite(out, COMMON); if (!verify(out, r.code, TX)) throw new Error('세법 문구 바꾸기 뒤 글자가 달라졌어요'); out = r.code;
  out = R(out, [['capReal = a => 15e6 / infl(a)', 'capReal = a => TXN.penSep / infl(a)']]); }
fs.writeFileSync(path.join(__dirname, '../../../js/rtx-report.js'), out);
console.log('js/rtx-report.js', out.split('\n').length, '줄');
