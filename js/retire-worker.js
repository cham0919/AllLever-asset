// 은퇴 설계 무거운 계산(최적 방법 고르기·최대 월 생활비·계획 개선하기)을 화면과 따로 돌려요.
// 화면은 그동안에도 움직이고, 결과만 받아 그려요. 입력값은 이 기기 안에서만 오가요(밖으로 보내지 않아요).
'use strict';
importScripts('rules.js', 'retire.js');
const JOBS = {
  // 결과 화면: 엔진이 고른 방법과 그 방법으로 쓸 수 있는 최대 월 생활비
  plan(p, fixedOpt) { const opt = fixedOpt || Retire.optimize(p); return { opt, max: Retire.sustainableMonthly(p, opt) }; },
  // 계획 개선하기: 직접 할 방법·배당 비중 조정·함께 하면
  improve(p, base) {
    const im = Retire.improvements2(p), d = Retire.divMixAdvice(p, base);
    const ids = [...im.list.map(x => x.id), ...(d.best ? ['divMix'] : [])];
    const A = ids.length ? Retire.improveAll(p, ids) : { opt: base, ids: [], skipped: [] };
    return { im, d, A };
  },
  // 이미 적용된 방법마다 뺐을 때의 최대 월 생활비
  without(p, base) {
    const out = {};
    for (const k of Object.keys(base || {})) { if (!base[k] || k === 'divMix') continue; const o = Object.assign({}, base); delete o[k]; out[k] = { opt: o, max: Retire.sustainableMonthly(p, o) }; }
    return out;
  },
  monthly(p, opt) { return Retire.sustainableMonthly(p, opt); },
};
self.onmessage = e => {
  const { id, job, args } = e.data || {};
  try { if (!JOBS[job]) throw new Error('없는 계산: ' + job); self.postMessage({ id, ok: true, v: JOBS[job](...(args || [])) }); }
  catch (err) { self.postMessage({ id, ok: false, e: String(err && err.message || err) }); }
};
