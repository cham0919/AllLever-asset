// 공지사항: 오른쪽 위 종 버튼 + 설정 › 공지사항
// 글은 GitHub 저장소의 'notices' 브랜치 notices.json 한 파일이에요 (앱 화면에서 쓰는 기능 없음, 앱 업데이트 없이 바뀜).
//  - 받는 곳은 이 주소 하나뿐(CSP connect-src에도 이것만 열어요). 개인정보·기록은 보내지 않아요(그냥 파일 받기).
//  - 글은 글자로만 보여줘요(HTML 안 씀). 링크는 alllever.app·앱스토어 주소만 열어요.
//  - 읽은 글 표시는 이 기기에만 저장해요.
// notices.json 모양: {"items":[{"id":"2026-12-01-period","date":"2026-12-01","title":"제목","body":"내용\n줄바꿈","link":"https://alllever.app/support.html"}]}
const NOTICE_URL = 'https://raw.githubusercontent.com/cham0919/AllLever-asset/notices/notices.json';
const NOTICE_LINK = /^https:\/\/(alllever\.app\/|apps\.apple\.com\/|play\.google\.com\/)/;
const NT = {items: LS.get('notices', []) || [], at: LS.get('noticesAt', 0) || 0, busy: false};
const ntClean = j => (Array.isArray(j?.items) ? j.items : []).slice(0, 50).map(x => ({
  id: String(x?.id || '').slice(0, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(x?.date) ? x.date : '',
  title: String(x?.title || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 80), body: String(x?.body || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 2000),
  link: typeof x?.link === 'string' && NOTICE_LINK.test(x.link) ? x.link.slice(0, 300) : ''})).filter(x => x.id && x.title)
  .sort((a, z) => z.date.localeCompare(a.date));
const ntRead = () => new Set(LS.get('noticeRead', []) || []);
const ntUnread = () => { const r = ntRead(); return NT.items.filter(x => !r.has(x.id)).length; };
async function noticeFetch(force){
  if (NT.busy || (!force && Date.now() - NT.at < 30 * 60 * 1000)) return;
  NT.busy = true;
  try {
    const r = await fetch(NOTICE_URL, {cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(8000)});
    if (!r.ok) return;
    const txt = await r.text(); if (txt.length > 200000) return;
    NT.items = ntClean(JSON.parse(txt)); NT.at = Date.now();
    // 처음 받을 때: 2주보다 오래된 글은 읽은 것으로 (새로 설치해도 지난 글이 모두 '새 글'로 뜨지 않게)
    if (LS.get('noticeRead', null) == null){ const old = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); LS.set('noticeRead', NT.items.filter(x => x.date && x.date < old).map(x => x.id)); }
    LS.set('notices', NT.items); LS.set('noticesAt', NT.at);
  } catch(e){} finally { NT.busy = false; noticePaint(); }
}
function noticePaint(){
  const n = ntUnread();
  $('#ntcBtn').classList.toggle('new', n > 0); $('#ntcBtn').setAttribute('aria-label', n ? `공지사항 새 글 ${n}개` : '공지사항');
  $('#svNotice').textContent = n ? '새 글' : ''; $('#svNotice').classList.toggle('new', n > 0);
  if (S.tab === 'settings' && S.spage === 'notice') noticeList();
}
const ntDate = d => d ? d.replace(/^(\d{4})-0?(\d+)-0?(\d+)$/, '$1. $2. $3.') : '';
function noticeList(){
  const el = $('#ntcList'), r = ntRead();
  el.innerHTML = NT.items.length ? NT.items.map(x => `<article class="ntc${r.has(x.id) ? '' : ' new'}"><div class="d">${esc(ntDate(x.date))}</div><b>${esc(x.title)}</b>
    <p>${esc(x.body).replace(/\n/g, '<br>')}</p>${x.link ? `<button class="ntc-l" data-l="${esc(x.link)}">자세히 보기 ›</button>` : ''}</article>`).join('')
    : '<p class="note" style="text-align:center;margin-top:28px">공지사항이 없어요</p>';
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { if (NOTICE_LINK.test(b.dataset.l)) openExternal(b.dataset.l); });
}
function noticeShow(){
  noticeList();
  LS.set('noticeRead', [...new Set([...ntRead(), ...NT.items.map(x => x.id)])].slice(-200));   // 본 글은 읽음
  setTimeout(noticePaint, 0); noticeFetch(true);
}
$('#ntcBtn').onclick = () => { openSheet('notice'); noticeShow(); };
document.querySelector('[data-go="notice"]')?.addEventListener('click', () => setTimeout(noticeShow, 0));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') noticeFetch(); });
noticePaint(); setTimeout(() => noticeFetch(), 1500);
