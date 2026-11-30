  // ── 방법 고르기(무거운 계산은 Web Worker 결과) ──
  const appliedIds = Object.keys(baseOpt).filter(k => baseOpt[k] && M[k]);
  const im2 = W.im, dmA = W.d, IA = W.A;
  const cands = im2.list.filter(x => M[x.id]).map(x => ({id: x.id, title: M[x.id].name, opt: x.opt, m: x.monthlyGain}));
  if (dmA.best && !baseOpt.divMix) cands.push({id: 'divMix', title: M.divMix.name, opt: dmA.best.opt, dm: dmA.best, m: dmA.best.monthlyGain});
  const taxOf = o => E.taxAll(E.simulate(P, null, U(o)), plan), tax0 = taxOf(baseOpt);   // 오늘부터 계획 나이까지 세금·건보료 전체(현재 물가)
  const measure = (o, ref, m) => ({t: taxOf(ref) - taxOf(o), v: E.netWealthAt(E.simulate(P, null, o), plan) - E.netWealthAt(E.simulate(P, null, ref), plan), m, r: E.simulate(P, null, o), r0: E.simulate(P, null, ref)});
  const items = cands.map(c => ({...c, ...measure(c.opt, baseOpt, c.m)})).filter(x => (x.m > 1000 || (x.m > -1000 && x.v > 1e6)) && x.r.lastAge >= b.lastAge).sort((a, c) => c.m - a.m || c.v - a.v);
  // 이미 적용된 방법: 그 방법을 뺐을 때와 비교한 효과
  const autos = appliedIds.filter(k => WO[k]).map(k => { const off = WO[k].opt;
    // 배당 비중 조정을 이미 적용했으면 상세 화면에 쓸 비중(지금 → 적용한 값)을 같이 넘겨요
    const dm = k === 'divMix' ? {x: baseOpt.divMix.x, n: baseOpt.divMix.n, cur: dmA.cur || baseOpt.divMix.x, convTax: b.convTax || 0, opt: baseOpt} : undefined;
    return {id: k, auto: true, title: M[k].nameAuto || M[k].name, opt: baseOpt, offOpt: off, dm, ...measure(baseOpt, off, baseMax - WO[k].max)}; });
  const allOpt = IA.opt, all = E.simulate(P, null, allOpt);   // 함께 하면: 좋아질 때만 하나씩 더함
  items.forEach(x => { x.skip = IA.skipped.includes(x.id); });
  // 함께 하면이 지금보다 나쁘면(이미 다 적용한 경우 등) 변화 없음으로 보여요
  const allBad = allMax < baseMax - 500;
  const allV = allBad ? 0 : E.netWealthAt(E.simulate(P, null, allOpt), plan) - E.netWealthAt(bU, plan), allM = allBad ? 0 : allMax - baseMax, allT = allBad ? 0 : tax0 - taxOf(allOpt);
  // ── 테스트 모드: '계획 개선하기 모든 경우 보기' ── 모든 방법·이미 적용된 방법·계산 전 안내를 예시 숫자로 한 화면에(숫자와 흐름은 맞지 않아요. 화면 깨짐 확인용)
  const PV = RTX.preview === 'improve'; RTX.preview = null;   // 한 번만(다음에 열면 실제 화면)
  if (PV) {
    // 켜 본 값으로 엔진이 돌지 않는 방법(값이 객체인 방법 등)은 바뀌지 않은 값으로 그려요
    const fakeOpt = id => { const o = Object.assign({}, baseOpt, {[id]: id === 'divMix' ? {x: [0.3, 0.3], n: 3} : true}); try { E.simulate(P, null, U(o)); return o; } catch (e) { return baseOpt; } };
    const fake = (id, i, auto) => ({id, auto, title: auto ? (M[id].nameAuto || M[id].name) : M[id].name, opt: fakeOpt(id), offOpt: baseOpt,
      m: 12000 * (i + 1), t: 1.5e6 * (i + 1), v: 4e6 * (i + 1), r: b, r0: b, skip: i === 1,
      dm: {x: [0.3, null], cur: [0.6, null], n: 3, convTax: 2.4e6, opt: baseOpt, monthlyGain: 12000}});
    const safe = (id, i, auto) => { const x = fake(id, i, auto); try { M[id].why(x); M[id].principle(x); M[id].steps(x); if (M[id].extra) M[id].extra(x); return x; } catch (e) { return Object.assign(x, {title: `${x.title} (화면 오류: ${e.message})`, bad: true}); } };
    items.length = 0; autos.length = 0;
    Object.keys(M).forEach((id, i) => { items.push(safe(id, i, false)); autos.push(safe(id, i, true)); });
    for (let i = items.length - 1; i >= 0; i--) if (items[i].bad) { const x = items.splice(i, 1)[0]; rtxToast(ROOT, x.title); }
    for (let i = autos.length - 1; i >= 0; i--) if (autos[i].bad) autos.splice(i, 1);
    dmA.hint = Object.keys(HINT).map(kind => ({kind, stockTaxYearly: 3.2e6, finYearly: 1.4e7, overYears: 12, healthYearly: 1.1e6}));
  }
