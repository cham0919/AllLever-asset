// 결과 화면 v2 시안(11/29): 화면 안에서 엔진을 돌려 은퇴 나이·은퇴 전/후 운용을 바꿔 보고, 엑셀로 받는다.
const fs = require('fs');
const {CSS} = require('./common.js');
const P = require('./data.js').P();
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const seg = (k, items) => `<div class="seg" role="radiogroup">${items.map(([v, t]) => `<button type="button" role="radio" data-c="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
const stepper = (id, dn, up, lab) => `<div class="stp"><button type="button" id="${dn}" aria-label="${lab} 줄이기">−</button><b id="${id}" class="num"></b><button type="button" id="${up}" aria-label="${lab} 늘리기">+</button></div>`;
const page = `<title>은퇴 설계 결과</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${CSS}
.wrap{padding-bottom:120px}
.repbtn{display:flex;align-items:center;gap:12px;width:100%;margin:4px 0 12px;padding:16px 18px;border:0;border-radius:18px;background:var(--accent);color:#fff;text-align:left;cursor:pointer}.repbtn span{flex:1}.repbtn b{font-size:17px}.repbtn i{font-style:normal;font-size:22px}
.card{border-radius:20px}
.h2{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 0 4px}.h2 h2{margin:0;font-size:19px}.h2 small{font-size:13px;color:var(--sub)}
.hint{font-size:14px;color:var(--sub);margin:0 0 10px}
.hero small.k{font-size:15px;color:var(--sub)}.hero .big{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1.35;margin:4px 0 14px}.hero .big em{font-style:normal;color:var(--accent)}.hero .big em.bad{color:var(--bad)}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tiles div{background:var(--bg);border-radius:14px;padding:12px 10px}.tiles small{display:block;font-size:13px;color:var(--sub);line-height:1.35}.tiles b{display:block;font-size:17px;margin-top:6px;white-space:nowrap}
.tiles div.hl{background:var(--accent-soft)}.tiles div.hl b{color:var(--accent)}.dl{display:block;min-height:17px;font-size:12px;font-weight:800;margin-top:2px}.dl.pos{color:var(--c-pen)}.dl.neg{color:var(--bad)}
/* 계획 조절하기 */
.ctl .grp{padding:14px 0;border-top:1px solid var(--line)}.ctl .grp:first-of-type{border-top:0;padding-top:4px}
.ctl h3{margin:0 0 10px;font-size:15px;color:var(--sub);font-weight:700}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px}.row > span{font-size:16px;font-weight:600}
.stp{display:flex;align-items:center;gap:10px}.stp button{width:36px;height:36px;border:0;border-radius:12px;background:var(--chip);font-size:20px;cursor:pointer}.stp b{min-width:86px;text-align:center;font-size:17px}
.lab{font-size:14px;color:var(--sub);font-weight:600;margin:10px 0 6px}
.seg{display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--chip)}.seg button{flex:1;min-width:0;height:40px;border:0;border-radius:9px;background:transparent;color:var(--sub);font-size:14px;font-weight:700;line-height:1.2;cursor:pointer;padding:0 4px;word-break:keep-all}.seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.1)}
.calc{display:none;font-size:13px;color:var(--accent);font-weight:700}.calc.on{display:inline}
.applybar{position:fixed;left:0;right:0;bottom:0;z-index:20;padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(transparent,var(--bg) 30%)}
.applybar > div{max-width:440px;margin:0 auto;display:flex;gap:8px}.applybar button{height:52px;border:0;border-radius:16px;font-size:16px;font-weight:700;cursor:pointer}
#reset{flex:1;background:var(--chip);color:var(--sub)}#applyBtn{flex:2;background:var(--accent);color:#fff}
svg.ch{display:block;width:100%;height:auto;touch-action:pan-y;cursor:pointer}svg.ch text{font-size:11px;fill:var(--sub);font-family:var(--f-body)}
.rng{width:100%;margin:6px 0 2px;accent-color:var(--accent)}
.sel{margin-top:10px;padding:14px 16px;border-radius:14px;background:var(--bg)}.sel .t{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.sel .t b{font-size:20px}.sel .t span{font-size:14px;color:var(--sub)}.sel .tot{font-size:24px;font-weight:800;margin:4px 0 8px}
.rw{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:36px;font-size:16px}.rw b{white-space:nowrap}.rw.sub{min-height:28px;font-size:14px;color:var(--sub);padding-left:18px}.rw.sub b{font-weight:600}
.neg{color:var(--bad)}.dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
.lgd{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--sub);margin-top:6px}.lgd i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}.lgd .ln{width:16px;height:0;border-top:2px dashed var(--ink);border-radius:0;vertical-align:3px}
.chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin:0 0 12px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;height:38px;padding:0 14px;border:1px solid var(--line);border-radius:19px;background:var(--card);font-size:15px;font-weight:700;color:var(--sub);cursor:pointer}.chips button.on{background:var(--ink);border-color:var(--ink);color:var(--card)}
.stack{display:flex;height:18px;border-radius:5px;overflow:hidden;margin:4px 0 10px}.stack i{display:block;height:100%}
.net{display:flex;justify-content:space-between;align-items:center;min-height:52px;margin-top:6px;padding:0 14px;border-radius:12px;background:var(--accent-soft);font-size:16px;font-weight:800}.net b{font-size:21px;color:var(--accent)}
details{border-top:1px solid var(--line);margin-top:4px}summary{display:flex;justify-content:space-between;align-items:center;min-height:44px;font-size:16px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary b{color:var(--bad)}summary span::after{content:" ⌄";color:var(--faint)}details[open] summary span::after{content:" ⌃"}
.tx{display:flex;flex-direction:column;gap:8px;margin-top:6px}.tx div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;font-size:15px}.tx i{grid-column:1 / -1;display:block;height:8px;border-radius:4px;background:var(--bad);opacity:.75}
.xl{display:flex;align-items:center;gap:14px;width:100%;padding:18px;border:0;border-radius:20px;background:var(--card);text-align:left;cursor:pointer;margin-bottom:14px}.xl svg{flex:none}.xl span{flex:1}.xl b{display:block;font-size:17px}.xl small{display:block;font-size:14px;color:var(--sub);margin-top:3px;line-height:1.5}.xl:disabled{opacity:.6}
.links{display:flex;flex-direction:column}.links button{display:flex;justify-content:space-between;align-items:center;min-height:56px;border:0;border-top:1px solid var(--line);background:none;font-size:16px;font-weight:700;text-align:left;cursor:pointer}.links button:first-child{border-top:0}.links i{font-style:normal;color:var(--faint);font-size:20px}
.toast{position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:40;padding:12px 18px;border-radius:12px;background:var(--ink);color:var(--card);font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none;max-width:calc(100% - 32px)}.toast.on{opacity:1}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>
<div class="wrap">
<div class="bar"><span>‹ 분석</span><b>은퇴 설계</b><span style="text-align:right">설정</span></div>
<button type="button" class="repbtn" data-toast="은퇴 계산 레포트가 열려요"><span><b>은퇴 계산 레포트</b></span><i>›</i></button>

<section class="card hero">
  <small class="k" id="hK"></small>
  <p class="big" id="hBig"></p>
  <div class="tiles"><div><small>은퇴할 때</small><b class="num" id="hAt"></b><span class="dl" id="hAtd"></span></div><div><small>100세에 남는 돈</small><b class="num" id="hLeft"></b><span class="dl" id="hLeftd"></span></div><div class="hl"><small>최대로 쓰면 한 달</small><b class="num" id="hMax"></b><span class="dl" id="hMaxd"></span></div></div>
  <p class="fine">현재 물가 기준 · 집 제외</p>
</section>

<section class="card ctl">
  <div class="h2"><h2>계획 조절하기</h2><small><span class="calc" id="calc">계산 중…</span> <span id="chgN"></span></small></div>
  <p class="hint">바꾸면 바로 다시 계산해요. 마음에 들면 아래 "이대로 바꾸기"를 눌러 저장하세요.</p>
  <div class="grp"><h3>은퇴 시기</h3>
    <div class="row"><span>은퇴 나이</span>${stepper('cRa', 'raDn', 'raUp', '은퇴 나이')}</div></div>
  <div class="grp" id="preSec"><h3>은퇴할 때까지</h3>
    <div class="row"><span>1년 저축</span>${stepper('cSave', 'svDn', 'svUp', '1년 저축')}</div>
    <p class="lab">저축 넣는 곳</p>${seg('where', [['auto', '세금 혜택 큰 계좌부터'], ['ratio', '지금 계좌 비율대로']])}
    <p class="lab">새로 넣는 돈으로 사는 것</p>${seg('buy', [['same', '지금 비중대로'], ['growth', '성장주'], ['div', '배당주']])}</div>
  <div class="grp"><h3>은퇴한 뒤</h3>
    <div class="row"><span>한 달 생활비</span>${stepper('cSpend', 'spDn', 'spUp', '한 달 생활비')}</div>
    <p class="lab">갖고 있는 주식의 배당주 비중</p>${seg('mix', [['now', '지금'], ['none', '0%'], ['half', '50%'], ['all', '100%']])}
    <p class="lab">국민연금 받기 시작</p>${seg('nps', [['early', '3년 일찍'], ['normal', '제때(65세)'], ['late', '3년 늦게']])}
    <p class="lab">연금저축·IRP 꺼내는 방식</p>${seg('pen', [['auto', '가장 유리하게'], ['early', '한도까지 미리'], ['last', '맨 나중에']])}</div>
</section>

<section class="card">
  <div class="h2"><h2>나이별 자산</h2><small>집 제외</small></div>
  <svg class="ch" id="ach" viewBox="0 0 320 190" role="img" aria-label="나이별 자산 그래프"></svg>
  <div class="lgd"><span><i style="background:var(--c-stock)"></i>주식</span><span><i style="background:var(--c-pen)"></i>연금계좌</span><span><i style="background:var(--c-cash)"></i>ISA·현금</span><span id="lgdSaved" hidden><i class="ln"></i>지금 계획</span></div>
  <input class="rng" id="age" type="range" max="100" step="1" aria-label="나이 고르기">
  <div class="sel" aria-live="polite"><div class="t"><b id="sAge"></b><span id="sPhase"></span></div><div class="tot num" id="sTot"></div><div id="sRows"></div></div>
</section>

<section class="card">
  <div class="h2"><h2>매달 꺼내 쓰는 곳</h2><small>한 달 평균</small></div>
  <div class="chips" id="chips" role="group" aria-label="시기 고르기"></div>
  <div class="stack" id="mStack"></div>
  <div id="mRows"></div>
  <details><summary><span>세금·건보료</span><b class="num" id="mTaxT"></b></summary><div id="mTaxRows"></div></details>
  <div class="net"><span>손에 남는 돈</span><b class="num" id="mNet"></b></div>
</section>

<section class="card">
  <div class="h2"><h2>은퇴 후 내는 세금·건보료</h2><small>100세까지 합계</small></div>
  <p class="num" id="txTot" style="font-size:24px;font-weight:800;margin:6px 0 4px"></p>
  <div class="tx" id="txRows"></div>
</section>

<button type="button" class="xl" id="xlsx"><svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#1F7A4D"/><path d="M13 12l6 8-6 8M27 12l-6 8 6 8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>
  <span><b>엑셀로 받기</b><small>나이별 자산 · 생활비가 들어오는 곳 · 세금을 정리한 표 (지금 화면의 계획 그대로)</small></span></button>

<section class="card links">
  <button type="button" data-toast="나이별 숫자 표가 열려요"><span>계산 내역</span><i>›</i></button>
  <button type="button" data-toast="계획 개선하기가 열려요"><span>계획 개선하기</span><i>›</i></button>
  <button type="button" data-toast="처음 설정 화면이 열려요"><span>처음 설정 다시 보기</span><i>›</i></button>
</section>
</div>
<div class="applybar" id="apply" hidden><div><button type="button" id="reset">되돌리기</button><button type="button" id="applyBtn">이대로 바꾸기</button></div></div>
<div class="toast" id="toast" role="status"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"></script>
<script>${read('../../../js/rules.js')}</script>
<script>${read('../../../js/retire.js')}</script>
<script>${read('xlsx-build.js')}</script>
<script>
const BASE = ${JSON.stringify(P)};
${read('client-result2.js').replace("$('apply').onclick", "$('applyBtn').onclick")}
</script>`;
fs.writeFileSync(__dirname + '/retire-result2.html', page);
console.log('ok', page.length);
