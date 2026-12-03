// 은퇴 설계 테스트 모드와 예시 상황(개발·테스트 전용, 출시 앱에서는 꺼져 있어요). rtx.js 다음에 읽어요.
/* ───────── 테스트 모드(설정 › 버전 7번 누르기) ─────────
   화면 확인용이에요. 이 기기의 은퇴 계산 저장값(retire2)만 바꾸고, 가계부·자산 탭·구글 시트·서버는 건드리지 않아요.
   스토어 출시 버전에서는 꺼져 있어요(앱스토어 가이드라인 2.5.19: 숨긴 기능 금지).
   켜지는 곳: 테스트 빌드(App build 워크플로의 디버그 APK·시뮬레이터, window.ALV_DEV) · 이 컴퓨터에서 연 웹(localhost) */
const RTX_DEV_ENABLED = !!window.ALV_DEV || (!NATIVE && ['localhost', '127.0.0.1'].includes(location.hostname));
const rtxDevOn = () => RTX_DEV_ENABLED && !!LS.get('rtxDev', false);
{ let n = 0, t = 0;
  document.addEventListener('click', e => { if (!RTX_DEV_ENABLED || !e.target.closest || !e.target.closest('#sVerRow')) return;
    const now = Date.now(); n = now - t < 1500 ? n + 1 : 1; t = now;
    if (n < 7) return; n = 0;
    const on = !rtxDevOn(); if (on) LS.set('rtxDev', true); else LS.del('rtxDev');
    toast(on ? '테스트 모드를 켰어요. 목표 › 은퇴 설계에 테스트 버튼이 보여요' : '테스트 모드를 껐어요'); }); }
const RTX_DEV_SAMPLES = [
  ['couple', '부부 · 모으기 · 집 두 채'], ['low', '혼자 · 바로 넣기 · 자산 모자람'],
  ['retired', '이미 은퇴 · 빚 있음'], ['work', '부부 · 사업소득 · 은퇴 후 일']];
function rtxDevHtml(done){
  if (!rtxDevOn()) return '';
  return `<section class="card rtx-dev"><div class="label">테스트 모드</div>
    <div class="rtx-dev-b">${done ? '<button class="btn ghost" id="rtxDevImp">계획 개선하기 모든 경우 보기</button>' : ''}
    ${RTX_DEV_SAMPLES.map(([k, n]) => `<button class="btn ghost" data-dev-sample="${k}">예시: ${n}</button>`).join('')}
    <button class="btn ghost" id="rtxDevReset">은퇴 계산 초기화</button></div></section>`;
}
function rtxDevBind(){
  if (!rtxDevOn()) return;
  const r = $('#rtxDevReset'); if (r) r.onclick = async () => { if (!(await ask('', {title: '이 기기에 저장된 은퇴 계산을 모두 지울까요?', ok: '지우기', danger: true}))) return; rtClearAll(); toast('은퇴 계산을 지웠어요'); render(); };
  const im = $('#rtxDevImp'); if (im) im.onclick = () => { RTX.preview = 'improve'; rtxImproveOpen(); };
  document.querySelectorAll('[data-dev-sample]').forEach(b => b.onclick = async () => {
    const cur = RTX.load(); if (cur && cur.st && !(await ask('지금 값은 지워져요.', {title: '저장된 은퇴 계산을 예시로 바꿀까요?', ok: '바꾸기'}))) return;
    const x = rtxDevSample(b.dataset.devSample); rtClearAll(); RTX.save({done: true, st: x.st, dev: x.app});
    render(); rtxResultOpen(); if (RTX.report) rtxReportOpen(); });
}
// 예시 상황: 조건 입력 값(st) + 자산 탭 대신 쓸 값(app, 단위 원·만원은 rtxAppData와 같아요)
function rtxDevSample(k){
  const NOW = rtNowYear();
  const st = {couple: false, by: {me: NOW - 45, sp: null}, ra: 60, spend: 300, sal: {me: 6000, sp: null},
    sev: {me: {m: 'no', amt: null, yrs: null, unk: true}, sp: {m: 'no', amt: null, yrs: null, unk: true}},
    nps: 'auto', npsAmt: {me: null, sp: null}, npsY: {me: 20, sp: null}, npsInc: {me: null, sp: null}, npsStart: {m: 'normal', y: 1}, npsStartSp: {m: 'normal', y: 1},
    inc: {me: 'wage', sp: null}, biz: {me: null, sp: null}, ptab: 'me',
    work: false, wk: {me: {on: null, amt: null, to: 65, kind: '근로'}, sp: {on: null, amt: null, to: 65, kind: '근로'}},
    saving: 2400, mode: 'grow', acc: [], saveMode: 'def', saveShare: {}, newHold: {}, editNew: null,
    invest: 'def', hold: [{nm: '', w: 100, r: 6, d: 1.5}], accHold: {}, editAcc: null,
    house: false, houses: [], region: '대도시', dependent: 'no', planAge: 100,
    asm: {infl: 2, cash: 2, savG: null, houseG: null}};
  const app = {acc: [], estate: 0, debt: 0, repay: 0, ledger: {spend: 300, saving: 2400}};
  let seq = 0; const A = (n, kind, v, o) => Object.assign({key: 'dev' + seq++, n, k: kind, v}, o || {});   // 계좌마다 다른 key(같으면 설정 화면에서 계좌가 서로 덮여요)
  const couple = (bySp, salSp) => { st.couple = true; st.by.sp = bySp; st.sal.sp = salSp; st.inc.sp = salSp ? 'wage' : 'none'; st.npsY.sp = 15; };
  if (k === 'couple') { couple(NOW - 43, 4500); st.spend = 450; st.saving = 3600; st.sev.me = {m: 'yes', amt: null, yrs: 10, unk: true};
    st.acc = [A('생활비 통장', '현금', 3000, {o: '공동명의', js: 50}), A('해외주식 계좌', '해외주식', 12000, {o: '나', bs: 9000}), A('국내주식', '국내주식', 4000, {o: '배우자'}),
      A('ISA', 'ISA', 2500, {o: '나', bs: 2000}), A('연금저축', '연금저축', 6000, {o: '나', sv: 3000}), A('IRP', 'IRP', 3000, {o: '배우자', pu: true})];
    st.house = true; st.houses = [{pub: 60000, use: 'live', rent: null, dep: null, since: 2015, reg: false, o: '공동명의', js: 50},
      {pub: 30000, use: 'rent', rent: 120, dep: 5000, since: 2020, reg: false, o: '나'}];
    Object.assign(app, {estate: 12e8, debt: 2e8, repay: 2.4e7}); }
  else if (k === 'low') { st.by.me = NOW - 62; st.ra = 63; st.mode = 'direct'; st.spend = 400; st.saving = 0; st.sal.me = 3000; st.npsY.me = 10;
    st.acc = [A('예금', '현금', 3000), A('국내주식', '국내주식', 2000), A('연금저축', '연금저축', 1500, {pu: true})]; }
  else if (k === 'retired') { st.by.me = NOW - 66; st.ra = 60; st.spend = 250; st.saving = 0; st.sal.me = 0; st.inc.me = 'none'; st.npsY.me = 25;
    st.acc = [A('예금', '현금', 15000), A('해외주식', '해외주식', 20000, {bu: true}), A('IRP', 'IRP', 8000, {pu: true})];
    st.house = true; st.houses = [{pub: 45000, use: 'live', rent: null, dep: null, since: 2005, reg: false}];
    Object.assign(app, {estate: 7e8, debt: 1.5e8, repay: 1.8e7}); }
  else if (k === 'work') { couple(NOW - 48, 0); st.by.me = NOW - 50; st.ra = 58; st.spend = 380; st.inc.me = 'both'; st.sal.me = 4000; st.biz.me = 3000;
    st.work = true; st.wk.me = {on: true, amt: 200, to: 70, kind: '사업·프리랜서'}; st.wk.sp = {on: true, amt: 100, to: 65, kind: '근로'};
    st.acc = [A('현금', '현금', 5000, {o: '나'}), A('해외ETF', '국내상장 해외ETF', 8000, {o: '나', bs: 6000}), A('ISA', 'ISA', 3000, {o: '배우자', bu: true}), A('연금저축', '연금저축', 4000, {o: '배우자', pu: true})];
    Object.assign(app, {debt: 5e7, repay: 1.2e7}); }
  app.acc = st.acc.map(a => ({key: a.key, n: a.n, sub: a.n, k: a.k, v: a.v}));
  app.ledger = {spend: st.spend, saving: st.saving};
  return {st, app};
}
