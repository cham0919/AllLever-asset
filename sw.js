// 앱 화면 파일을 미리 받아 두고 저장본으로 바로 열어요. 새 버전은 이 파일의 SHELL 이름이 바뀌면 뒤에서 받아 두었다가 다음 실행 때 적용돼요.
// 구글 API 요청(가계부 데이터)은 캐시하지 않습니다.
const SHELL = 'alv-shell-v254';
const FILES = ['./', './index.html', './css/1-base.css', './css/2-ledger.css', './css/3-asset.css', './css/4-shell.css', './css/5-home-budget.css', './css/6-screens.css', './css/7-responsive.css', './css/8-parts.css', './js/boot-lock.js', './js/rules.js', './js/tax-text.js', './js/core.js', './js/state.js', './js/sheet-read.js', './js/sheet-write.js', './js/personal.js', './js/period.js', './js/views.js', './js/views-analysis.js', './js/views-ledger.js', './js/views-asset.js', './js/shell.js', './js/google.js', './js/google-files.js', './js/google-sync.js', './js/sync.js', './js/editor.js', './js/ui2.js', './js/ledger.js', './js/ledger-budget.js', './js/ledger-tx.js', './js/ledger-cats.js', './js/ledger-search.js', './js/onboard.js', './js/native.js', './js/notice.js', './js/share.js', './js/meta.js', './js/asset-auto.js', './js/holdings.js', './js/nextyear.js', './js/sheetup.js', './js/widget.js', './js/pay-parse.js', './js/payauto.js', './js/retire.js', './js/retireui.js', './js/rtx-css.js', './js/rtx.js', './js/rtx-dev.js', './js/dev-tools.js', './js/rtx-setup.js', './js/rtx-result.js', './js/rtx-detail.js', './js/rtx-improve.js', './js/rtx-report.js', './js/rtx-xlsx.js', './js/retire-worker.js', './vendor/exceljs.min.js', './js/ads.js', './js/tour.js', './js/main.js', './theme-boot.js', './fonts/PretendardVariable.subset.woff2', './vendor/xlsx.full.min.js', './vendor/chart.umd.min.js', './vendor/capacitor.js', './manifest.webmanifest', './icon-180.png', './icon-512.png', './demo.xlsx', './demo2025.xlsx', './template.xlsx', './template-personal.xlsx'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(SHELL).then(c => c.addAll(FILES.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));   // 브라우저 캐시를 건너뛰고 새로 받기
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('alv-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // 구글·로그인 서버 요청은 캐시하지 않음
  e.respondWith(caches.open(SHELL).then(c => c.match(e.request, {ignoreSearch: true}).then(hit => hit ||   // 저장본 먼저 (바로 열림)
    fetch(e.request).then(r => { if (r.ok && r.type === 'basic') c.put(e.request, r.clone()); return r; })
      .catch(() => c.match('./index.html')))));
});
