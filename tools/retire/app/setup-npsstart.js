    npsStart: {
      // 국민연금 받는 시기: 사람마다 따로(이미 받는 나이가 지난 사람은 빼요). 혼자면 큰 선택지, 부부면 사람마다 한 줄 선택(1.0.57 점검)
      html: () => { const ws = NSW(), one = ws.length === 1 && !S.couple;
        const pctOf = q => q.m === 'early' ? -6 * q.y : q.m === 'late' ? 7.2 * q.y : 0;
        const hint = (w, q) => q.m !== 'normal' ? `<div class="stepper" style="margin-top:${one ? 24 : 10}px"><button type="button" data-nsd="${w}" aria-label="1년 줄이기">−</button><b><span>${q.y}</span><small>년 ${q.m === 'early' ? '앞당겨' : '미뤄'}</small></b><button type="button" data-nsu="${w}" aria-label="1년 늘리기">+</button></div>
          <p class="hint"><b>${CAw(w) + (q.m === 'early' ? -q.y : q.y)}세</b>부터 받고, 금액은 <b>${pctOf(q) > 0 ? '+' : ''}${Math.round(pctOf(q) * 10) / 10}%</b>가 돼요.</p>` : '';
        if (one) { const q = NSQ('me');
          return `<h1 class="q">국민연금을<br>언제부터 받을까요?</h1><p class="qs">${S.by.me}년생은 <b style="color:var(--ink)">${CAw('me')}세</b>부터 받아요. 최대 5년 앞당기거나 미룰 수 있어요.</p>
          <div class="opts">${opt('ns0', q.m === 'normal', CAw('me') + '세부터', '정해진 나이에 받아요')}${opt('ns1', q.m === 'early', '일찍 받기', '1년 앞당길 때마다 6%씩 줄어요')}${opt('ns2', q.m === 'late', '늦게 받기', '1년 미룰 때마다 7.2%씩 늘어요')}</div>${hint('me', q)}`; }
        return `<h1 class="q">국민연금을<br>언제부터 받을까요?</h1><p class="qs">태어난 해마다 받는 나이가 달라요. 사람마다 최대 5년 앞당기거나 미룰 수 있어요. 1년 앞당기면 6%씩 줄고, 미루면 7.2%씩 늘어요.</p>
          ${people().map(w => { const q = NSQ(w);
            if (!ws.includes(w)) return `<div class="flab">${WHO[w]} · ${S.by[w]}년생</div><p class="hint" style="margin:0">이미 받는 나이(${CAw(w)}세)가 지나서 그대로 계산해요.</p>`;
            return `<div class="flab">${WHO[w]} · ${S.by[w]}년생은 ${CAw(w)}세부터</div>${seg('ns_' + w, [['normal', CAw(w) + '세부터'], ['early', '일찍'], ['late', '늦게']], q.m)}${hint(w, q)}`; }).join('')}`; },
      bind: () => { const one = NSW().length === 1 && !S.couple;
        if (one) { on('ns0', () => { NSQ('me').m = 'normal'; go(1); }); on('ns1', () => { NSQ('me').m = 'early'; render(); }); on('ns2', () => { NSQ('me').m = 'late'; render(); }); }
        else people().forEach(w => bindSeg('ns_' + w, v => { NSQ(w).m = v; render(); }));
        ROOT.querySelectorAll('[data-nsd]').forEach(b => b.onclick = () => { const q = NSQ(b.dataset.nsd); q.y = Math.max(1, q.y - 1); render(); });
        ROOT.querySelectorAll('[data-nsu]').forEach(b => b.onclick = () => { const q = NSQ(b.dataset.nsu); q.y = Math.min(5, q.y + 1); render(); }); },
      ok: () => true},
