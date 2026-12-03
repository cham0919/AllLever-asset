// 은퇴 설계: 계획 개선하기(11/29 시안). 직접 해야 하는 것 · 결과에 이미 적용된 방법 · 계산 전 안내, 방법마다 상세 보기.
// (12/3부터 js 파일이 원본 · 이 머리말은 예전 생성용) 생성 파일: node tools/retire/app/make-improve.js (방법 설명은 시안 tools/retire/mockups/gen-improve2.js의 M·HINT를 그대로 가져와요)
// 무거운 계산(방법 찾기·최대 월 생활비)은 Web Worker에서 해요.
'use strict';
function rtxImproveOpen(){
  return rtxOpen('improve', ROOT => {
    ROOT.innerHTML = `<div class="wrap"><div class="bar"><button type="button" class="rbk" id="iBack">‹ 뒤로</button><b>계획 개선하기</b><span></span></div><div id="iBody"><section class="card"><p class="fine">방법을 찾는 중…</p></section></div></div><div class="toast" id="toast" role="status"></div>`;
    ROOT.querySelector('#iBack').onclick = rtxBack;
    rtxImproveBuild(ROOT).catch(() => { const b = ROOT.querySelector('#iBody'); if (b) b.innerHTML = '<section class="card"><p class="fine">계산하지 못했어요</p></section>'; });
  });
}
async function rtxImproveBuild(ROOT){
  const N = await rtxPlanNow(); if (!N || !ROOT.isConnected) return;
  const P = N.p, baseOpt = N.opt, baseMax = N.max;
  // 같은 방법 조합으로 여러 번 계산하지 않게 결과를 기억해요(휴대폰에서 이 화면이 느렸던 원인)
  const SIM = new Map(), E = Object.assign({}, Retire, {simulate: (p, a, o) => { if (p !== P || a) return Retire.simulate(p, a, o);
    const k = JSON.stringify(o || null); if (!SIM.has(k)) SIM.set(k, Retire.simulate(p, a, o)); return SIM.get(k); }});
  const [W, WO] = await Promise.all([rtxCalc('improve', P, baseOpt), rtxCalc('without', P, baseOpt)]);
  const allMax = await rtxCalc('monthly', P, W.A.opt);
  if (!ROOT.isConnected) return;
  const plan = P.planAge || 100, R = Math.max(P.retireAge, P.baseYear - P.birthYear);
  const won = v => { const n = v < 0; v = Math.round(Math.abs(v) / 1e4); if (!v) return '0원'; const e = Math.floor(v / 1e4), m = v % 1e4;
    return (n ? '−' : '') + (e ? e + '억' : '') + (m ? (e ? '\u00a0' : '') + m.toLocaleString('ko-KR') + '만' : '') + '원'; };
  const ageN = a => a >= plan ? `${plan}세 이후` : (a + 1) + '세';   // 자산 소진 시점 = 돈이 모자라기 시작하는 나이(lastAge + 1, 검토 M13)
  const U = o => o, b = E.simulate(P, null, baseOpt), bU = b;
  const pm = v => { const a = Math.abs(v); if (a < 500) return '변화 없음'; return (v < 0 ? '−' : '+') + (a < 1e4 ? Math.round(a / 1e3) + '천원' : won(a)); }, pc = v => Math.round(v * 100) + '%';
  const unit = '월 생활비', val = x => x.m;
