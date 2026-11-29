  // 입력 중인 값 저장: 이미 저장된 계산 상태(done·계획 조절·개선 방법)는 그대로 두고 입력값만 바꿔요
  const persist = () => { const d = RTX.load() || {done: false}; d.st = S; RTX.save(d); };
  $('next').onclick = () => {
    if ($('next').disabled) return;
    if (curKey() === 'holdEdit') { S.editAcc = null; render(); ROOT.scrollTo(0, 0); return; }
    if (curKey() === 'newEdit') { S.editNew = null; render(); ROOT.scrollTo(0, 0); return; }
    if (flow()[cur] === 'review') { document.activeElement?.blur?.(); const had = SAVED && SAVED.done; RTX.save({done: true, st: S}); done = true; if (had && RTX.stack.length > 1) rtxBack(); else rtxResultOpen(true); return; }
    const t = tabNext(); if (t) { S.ptab = t; render(); ROOT.scrollTo(0, 0); return; }
    go(1); persist();
  };
  $('back').onclick = () => { if (curKey() === 'holdEdit') { S.editAcc = null; render(); return; } if (curKey() === 'newEdit') { S.editNew = null; render(); return; }
    if (cur === 0 || (back2review && flow()[cur] === 'review')) { persist(); rtxBack(); return; } back2review = false; go(-1); };
  // 입력칸 밖을 누르면 자판을 내려요(아래 버튼이 가려지지 않게)
  ROOT.addEventListener('pointerdown', e => { const a = document.activeElement; if (a && a.tagName === 'INPUT' && !e.target.closest('input, label')) a.blur(); });
  // 다시 들어오면: 다 입력했던 사람은 확인 화면부터
  if (jumpTo) cur = Math.max(0, flow().indexOf(jumpTo)); else if (SAVED && SAVED.done) { cur = flow().indexOf('review'); }
  render();
  let done = false;
  return () => { if (!done) persist(); };
}); }
