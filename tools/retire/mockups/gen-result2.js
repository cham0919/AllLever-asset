// 결과 화면 v2 시안(11/29): 화면 안에서 엔진을 돌려 은퇴 나이·은퇴 전/후 운용을 바꿔 보고, 엑셀로 받는다.
const fs = require('fs');
const {CSS} = require('./common.js');
const P = require('./data.js').P(), NOW = P.baseYear - P.birthYear;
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
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tiles div{display:flex;flex-direction:column;background:var(--bg);border-radius:14px;padding:12px 10px}.tiles small{display:block;font-size:13px;color:var(--sub);line-height:1.35;text-wrap:balance}.tiles b{display:block;font-size:17px;margin-top:auto;padding-top:6px;white-space:nowrap}
.tiles div.hl{background:var(--accent-soft)}.tiles div.hl b{color:var(--accent)}.dl{display:block;min-height:17px;font-size:12px;font-weight:800;margin-top:2px}.dl.pos{color:var(--c-pen)}.dl.neg{color:var(--bad)}
/* 계획 조절하기 */
.ctl .grp{padding:14px 0;border-top:1px solid var(--line)}.ctl .grp:first-of-type{border-top:0;padding-top:4px}
.ctl h3{margin:0 0 10px;font-size:15px;color:var(--sub);font-weight:700}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px}.row > span{font-size:16px;font-weight:600}
.stp{display:flex;align-items:center;gap:10px}.stp button{width:36px;height:36px;border:0;border-radius:12px;background:var(--chip);font-size:20px;cursor:pointer}.stp b{min-width:86px;text-align:center;font-size:17px}
.lab{font-size:14px;color:var(--sub);font-weight:600;margin:10px 0 6px}
.seg{display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--chip)}.seg button{flex:1;min-width:0;height:40px;border:0;border-radius:9px;background:transparent;color:var(--sub);font-size:14px;font-weight:700;line-height:1.2;cursor:pointer;padding:0 4px;word-break:keep-all}.seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.1)}
.sl{padding:14px 0 6px;border-top:1px solid var(--line)}.sl:first-of-type{border-top:0}.sl[hidden]{display:none}
.slh{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.slh span{font-size:16px;font-weight:600}.slh b{font-size:20px;font-weight:800}
.slw{position:relative;margin-top:6px}
.slw input{width:100%;height:32px;margin:0;appearance:none;-webkit-appearance:none;background:transparent;cursor:pointer;--p:50%}
.slw input::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--accent) var(--p),var(--chip) var(--p))}
.slw input::-moz-range-track{height:6px;border-radius:3px;background:var(--chip)}.slw input::-moz-range-progress{height:6px;border-radius:3px;background:var(--accent)}
.slw input::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-9px;border-radius:50%;background:var(--card);border:2px solid var(--accent);box-shadow:0 1px 4px rgba(0,0,0,.2)}
.slw input::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:var(--card);border:2px solid var(--accent)}
.slw .mk{position:absolute;top:4px;width:2px;height:24px;margin-left:-1px;border-radius:1px;background:var(--ink);opacity:.45;pointer-events:none}
.slsub{margin:0;font-size:13px;color:var(--sub)}
.dock{position:fixed;left:0;right:0;bottom:0;z-index:20;padding:10px 16px calc(12px + env(safe-area-inset-bottom,0px));background:linear-gradient(transparent,var(--bg) 35%)}body.planning .dock,body.nodock .dock{display:none}body.nodock .wrap{padding-bottom:32px}
.dockin{position:relative;max-width:440px;margin:0 auto}.dockx{position:absolute;top:-10px;right:-6px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:var(--ink);color:var(--card);cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.2)}.dockx::before{content:"";position:absolute;inset:-8px}
.planbtn{display:flex;align-items:center;gap:10px;width:100%;max-width:440px;margin:0 auto;padding:13px 18px;border:0;border-radius:18px;background:var(--card);box-shadow:0 4px 18px rgba(0,0,0,.12),0 0 0 1.5px var(--accent) inset;color:var(--ink);text-align:left;cursor:pointer}
.planbtn span{flex:1;min-width:0}.planbtn b{display:block;font-size:16px;color:var(--accent)}.planbtn small{display:block;font-size:13px;color:var(--sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.planbtn em{flex:none;font-style:normal;font-size:12px;font-weight:800;color:#fff;background:var(--accent);border-radius:10px;padding:3px 8px}.planbtn em:empty{display:none}.planbtn i{font-style:normal;font-size:20px;color:var(--accent)}
.plan{position:fixed;left:0;right:0;bottom:0;z-index:29;max-width:440px;max-height:60dvh;margin:0 auto;display:flex;flex-direction:column;background:var(--card);border-radius:22px 22px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.2);transform:translateY(105%);visibility:hidden;transition:transform .28s cubic-bezier(.2,.8,.2,1),visibility .28s}
.plan.on{transform:none;visibility:visible}
.ph{display:flex;align-items:center;gap:10px;padding:16px 18px 6px}.ph h2{margin:0;font-size:19px;flex:1}.ph button{border:0;background:none;font-size:15px;font-weight:700;color:var(--sub);cursor:pointer;padding:6px}
.pprev{padding:4px 18px 12px;border-bottom:1px solid var(--line)}.pprev p{margin:0 0 8px;font-size:15px;font-weight:700}
.pprev .tiles div{padding:10px 8px}.pprev .tiles b{font-size:15px}
.pbody{padding:0 18px}
.pfoot{display:flex;gap:8px;padding:12px 18px calc(14px + env(safe-area-inset-bottom,0px))}.pfoot button{height:50px;border:0;border-radius:16px;font-size:16px;font-weight:700;cursor:pointer}.pfoot button:disabled{opacity:.4;cursor:default}
#reset2{flex:1;background:var(--chip);color:var(--sub)}#apply2{flex:2;background:var(--accent);color:#fff}

@media (prefers-reduced-motion: reduce){.plan{transition:none}}
body.planning .repbtn,body.planning .hero small.k,body.planning .fine,body.planning #age,body.planning .sel{display:none}
body.planning .wrap{padding-bottom:calc(var(--ph,40dvh) + 16px)}
body.planning .hero .big{font-size:21px;margin:2px 0 10px}body.planning .hero .big br{display:none}
.plan .sl{padding:8px 0 2px}.plan .slh span{font-size:15px}.plan .slh b{font-size:17px}.plan .slw{margin-top:2px}
.tiles b.stale{opacity:.45}.dl.wait{color:var(--sub);font-weight:600}
body.planning .hero{padding-top:14px;padding-bottom:14px}body.planning .tiles div{padding:9px 10px}body.planning .tiles b{margin-top:3px}
.calc{display:none;font-size:13px;color:var(--accent);font-weight:700}.calc.on{display:inline}
svg.ch{display:block;width:100%;height:auto;touch-action:pan-y;cursor:pointer}svg.ch text{font-size:11px;fill:var(--sub);font-family:var(--f-body)}
.rng{display:block;width:100%;height:44px;margin:-8px 0 -10px;accent-color:var(--accent)}
.sel{margin-top:10px;padding:14px 16px;border-radius:14px;background:var(--bg)}.sel .t{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.sel .t b{font-size:20px}.sel .t span{font-size:14px;color:var(--sub)}.sel .tot{font-size:24px;font-weight:800;margin:4px 0 8px}
.rw{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:36px;font-size:16px}.rw b{white-space:nowrap}.rw.sub{min-height:28px;font-size:14px;color:var(--sub);padding-left:18px}.rw.sub b{font-weight:600}
.neg{color:var(--bad)}.dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}
.lgd{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--sub);margin-top:6px}.lgd i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}.lgd .ln{width:16px;height:0;border-top:2px dashed var(--ink);border-radius:0;vertical-align:3px}
.chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin:0 0 12px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;height:38px;padding:0 14px;border:1px solid var(--line);border-radius:19px;background:var(--card);font-size:15px;font-weight:700;color:var(--sub);cursor:pointer}.chips button.on{background:var(--ink);border-color:var(--ink);color:var(--card)}
.stack{display:flex;height:18px;border-radius:5px;overflow:hidden;margin:4px 0 10px}.stack i{display:block;height:100%}
.net{display:flex;justify-content:space-between;align-items:center;min-height:52px;margin-top:6px;padding:0 14px;border-radius:12px;background:var(--accent-soft);font-size:16px;font-weight:800}.net b{font-size:21px;color:var(--accent)}
.taxln{display:flex;align-items:center;gap:8px;width:100%;min-height:48px;margin-top:4px;padding:0;border:0;border-top:1px solid var(--line);background:none;font:inherit;font-size:16px;color:var(--ink);cursor:pointer;text-align:left}.taxln span{flex:1}.taxln i{font-style:normal;color:var(--faint);font-size:20px}
details{border-top:1px solid var(--line);margin-top:4px}summary{display:flex;justify-content:space-between;align-items:center;min-height:44px;font-size:16px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary b{color:var(--bad)}summary span::after{content:" ⌄";color:var(--faint)}details[open] summary span::after{content:" ⌃"}
.tx{display:flex;flex-direction:column;gap:8px;margin-top:6px}.tx div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;font-size:15px}.tx i{grid-column:1 / -1;display:block;height:8px;border-radius:4px;background:var(--bad);opacity:.75}
.xl{display:flex;align-items:center;gap:14px;width:100%;padding:18px;border:0;border-radius:20px;background:var(--card);text-align:left;cursor:pointer;margin-bottom:14px}.xl svg{flex:none}.xl span{flex:1}.xl b{display:block;font-size:17px}.xl small{display:block;font-size:14px;color:var(--sub);margin-top:3px;line-height:1.5}.xl:disabled{opacity:.6}
.links{display:flex;flex-direction:column}.links button:disabled{opacity:.6}.links button{display:flex;justify-content:space-between;align-items:center;min-height:56px;border:0;border-top:1px solid var(--line);background:none;font-size:16px;font-weight:700;text-align:left;cursor:pointer}.links button:first-child{border-top:0}.links i{font-style:normal;color:var(--faint);font-size:20px}
.toast{position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:40;padding:12px 18px;border-radius:12px;background:var(--ink);color:var(--card);font-size:15px;opacity:0;transition:opacity .2s;pointer-events:none;max-width:calc(100% - 32px)}.toast.on{opacity:1}
.aply{display:flex;align-items:center;gap:8px;width:100%;margin-top:12px;padding:10px 0 0;border:0;border-top:1px dashed var(--line);background:none;font:inherit;font-size:13px;color:var(--sub);text-align:left;cursor:pointer}.aply span{flex:1;line-height:1.5}.aply b{color:var(--ink);font-weight:700}.aply i{font-style:normal;font-size:16px}.aply[hidden]{display:none}
button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>
<div class="wrap">
<div class="bar"><span>‹ 분석</span><b>은퇴 설계</b><span style="text-align:right">설정</span></div>
<button type="button" class="repbtn" data-toast="은퇴 계산 레포트가 열려요"><span><b>은퇴 계산 레포트</b></span><i>›</i></button>

<section class="card hero">
  <small class="k" id="hK"></small>
  <p class="big" id="hBig"></p>
  <div class="tiles"><div><small>은퇴할 때</small><b class="num" id="hAt"></b><span class="dl" id="hAtd"></span></div><div><small>100세에 남는 돈</small><b class="num" id="hLeft"></b><span class="dl" id="hLeftd"></span></div><div class="hl"><small>최대로 쓰면 한 달</small><b class="num" id="hMax"></b><span class="dl" id="hMaxd"></span></div></div>
  <button type="button" class="aply" id="aply" data-toast="계획 개선하기가 열려요"><span id="aplyT"></span><i aria-hidden="true">›</i></button>
  <p class="fine">현재 물가 기준 · 집 제외</p>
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
  <button type="button" class="taxln" id="mTax" data-toast="계산 내역이 열려요"><span>세금·건보료</span><b class="num neg" id="mTaxT"></b><i aria-hidden="true">›</i></button>
  <div class="net"><span>손에 남는 돈</span><b class="num" id="mNet"></b></div>
</section>


<section class="card links">
  <button type="button" id="openPlan2" aria-controls="plan"><span>계획 조절하기</span><i>›</i></button>
  <button type="button" data-toast="계획 개선하기가 열려요"><span>계획 개선하기</span><i>›</i></button>
  <button type="button" id="xlsx"><span>엑셀 다운로드</span><i aria-hidden="true">›</i></button>
  <button type="button" data-toast="처음 설정 화면이 열려요"><span>처음 설정 다시 보기</span><i>›</i></button>
</section>
</div>
<div class="plan" id="plan" role="region" aria-labelledby="planT" aria-hidden="true">
  <div class="ph"><h2 id="planT">계획 조절하기</h2><span class="calc" id="calc" hidden></span><button type="button" id="closePlan">닫기</button></div>
  <div class="pbody">
  
  
  <div class="sl" id="g_ra"><div class="slh"><span>은퇴 나이</span><b id="v_ra" class="num"></b></div><div class="slw"><input type="range" id="s_ra" min="${NOW}" max="70" step="1" aria-label="은퇴 나이"><i class="mk" id="m_ra" title="지금 계획" hidden></i></div></div>
  <div class="sl" id="g_spend"><div class="slh"><span>은퇴 후 한 달 생활비</span><b id="v_spend" class="num"></b></div><div class="slw"><input type="range" id="s_spend" min="1000000.0" max="${Math.max(1.5e7, P.spendMonthly * 2)}" step="100000.0" aria-label="은퇴 후 한 달 생활비"><i class="mk" id="m_spend" title="지금 계획" hidden></i></div></div>
  <div class="sl" id="g_rate"><div class="slh"><span>투자 1년 수익률</span><b id="v_rate" class="num"></b></div><div class="slw"><input type="range" id="s_rate" min="3" max="12" step="0.5" aria-label="투자 1년 수익률"><i class="mk" id="m_rate" title="지금 계획" hidden></i></div></div>
</div>
  <div class="pfoot"><button type="button" id="reset2" disabled>되돌리기</button><button type="button" id="apply2" disabled>이대로 바꾸기</button></div>
</div>
<div class="dock" id="dock"><div class="dockin"><button type="button" class="planbtn" id="openPlan" aria-expanded="false" aria-controls="plan"><span><b>계획 조절하기</b><small id="planSum"></small></span><em id="chgN"></em><i aria-hidden="true">›</i></button><button type="button" class="dockx" id="hideDock" aria-label="계획 조절하기 버튼 숨기기"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div></div>
<div class="toast" id="toast" role="status"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"></script>
<script>${read('../../../js/rules.js')}</script>
<script>${read('../../../js/retire.js')}</script>
<script>${read('xlsx-build.js')}</script>
<script>
const BASE = ${JSON.stringify(P)};
${read('client-result2.js')}
</script>`;
fs.writeFileSync(__dirname + '/retire-result2.html', page);
console.log('ok', page.length);
