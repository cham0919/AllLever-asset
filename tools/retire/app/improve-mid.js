  // ── 방법 고르기(무거운 계산은 Web Worker 결과) ──
  const appliedIds = Object.keys(baseOpt).filter(k => baseOpt[k] && M[k]);
  const im2 = W.im, dmA = W.d, IA = W.A;
  const cands = im2.list.filter(x => M[x.id]).map(x => ({id: x.id, title: M[x.id].name, opt: x.opt, m: x.monthlyGain}));
  if (dmA.best) cands.push({id: 'divMix', title: M.divMix.name, opt: dmA.best.opt, dm: dmA.best, m: dmA.best.monthlyGain});
  const taxOf = o => E.taxAll(E.simulate(P, null, U(o)), plan), tax0 = taxOf(baseOpt);   // 오늘부터 계획 나이까지 세금·건보료 전체(현재 물가)
  const measure = (o, ref, m) => ({t: taxOf(ref) - taxOf(o), v: E.netWealthAt(E.simulate(P, null, o), plan) - E.netWealthAt(E.simulate(P, null, ref), plan), m, r: E.simulate(P, null, o), r0: E.simulate(P, null, ref)});
  const items = cands.map(c => ({...c, ...measure(c.opt, baseOpt, c.m)})).filter(x => (x.m > 1000 || (x.m > -1000 && x.v > 1e6)) && x.r.lastAge >= b.lastAge).sort((a, c) => c.m - a.m || c.v - a.v);
  // 이미 적용된 방법: 그 방법을 뺐을 때와 비교한 효과
  const autos = appliedIds.filter(k => WO[k]).map(k => { const off = WO[k].opt; return {id: k, auto: true, title: M[k].nameAuto || M[k].name, opt: baseOpt, offOpt: off, ...measure(baseOpt, off, baseMax - WO[k].max)}; });
  const allOpt = IA.opt, all = E.simulate(P, null, allOpt);   // 함께 하면: 좋아질 때만 하나씩 더함
  items.forEach(x => { x.skip = IA.skipped.includes(x.id); });
  const allV = E.netWealthAt(E.simulate(P, null, allOpt), plan) - E.netWealthAt(bU, plan), allM = allMax - baseMax, allT = tax0 - taxOf(allOpt);
