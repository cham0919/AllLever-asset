# 코드 구조 안내

머니머슬 앱 코드를 처음 보는 사람(또는 새 Claude 세션)이 10분 안에 어디를 고칠지 찾도록 정리한 문서예요.
고치기 전에 **1. 큰 그림 → 3. 파일 지도 → 6. 고칠 때 영향 범위**를 먼저 보세요.

## 1. 큰 그림

- 빌드 도구 없이 `index.html`이 `css/*.css`와 `js/*.js`를 **순서대로** 읽어요. 모든 파일이 같은 전역 범위를 써요(모듈 아님).
  - 그래서 파일을 나누거나 순서를 바꿀 때는 "읽는 순간 실행되는 코드"가 아직 안 읽힌 파일의 함수를 부르지 않는지만 조심하면 돼요. 클릭·화면 그리기처럼 나중에 실행되는 코드는 순서와 상관없어요.
- 같은 코드를 웹(GitHub Pages, 저장소 루트)과 앱(Capacitor, `www/` 복사본)이 함께 써요.
- 데이터 원본은 **사용자 구글 드라이브의 시트**예요(앱만 사용하기를 고르면 기기 저장). 서버는 구글 로그인 유지만 맡고 가계부 데이터는 받지 않아요.

```
구글 시트(xlsx로 내려받기) ─parseWorkbook→ 연도별 데이터 ─합치기(공유+개인)→ S.yAll ─보기(함께/공유/개인)→ S.years → render()
        [sheet-read.js]                                                  ↑
화면에서 고치기 → commit(ops) → applyOp(S.yAll)로 화면에 바로 반영 + S.queue(저장 대기열) → flushQueue() → sheetWrite*() → 시트
                                                                                  [sync.js: 순서·대기열]  [sheet-write.js: 칸 위치]
```

### 층 나누기 (12/3 리팩토링)

| 층 | 파일 | 아는 것 | 모르는 것 |
|---|---|---|---|
| 시트 양식(어댑터) | `sheet-read.js` · `sheet-write.js` · `sheetup.js`(옛 양식 옮기기) | 시트 이름·머리글·칸 위치·수식, Sheets API | 화면, `S` 상태 |
| 상태 | `state.js` (+ `core.js`의 `S`·`LS`) | 데이터 출처·로그인·공유 여부, 계정별 저장값 | 시트 칸 위치 |
| 데이터·저장 | `personal.js` · `sync.js` · `google*.js` | 앱 데이터(`S.yAll`), 저장 대기열, 로그인·동기화 순서 | 시트 칸 위치 |
| 화면 | `views*.js` · `ledger*.js` · `editor.js` · `shell.js` … | 앱 데이터와 상태 이름(`S.isGoogle`, `S.shareOn`) | 시트 칸 위치, LS 키 |

- 시트 양식이 바뀌면 **시트 양식 층만** 고쳐요. 화면·계산 코드는 `parseWorkbook`이 만든 앱 데이터 `{year, budget, assets, tx, reps, …}`만 봐요.
- 시트 쓰기 함수는 앱 상태(`S`)를 직접 보지 않고, 필요한 판단은 `ctx`(콜백)로 받아요. 예: `sheetWriteRow(op, tok, {homeLab, keepRow})`.

## 2. 꼭 알아야 할 상태 (js/core.js `S`, js/personal.js)

| 이름 | 뜻 |
|---|---|
| `S.yAll` | 연도 → 데이터. 공유 시트 + 개인 시트를 합친 **진짜 데이터**. 바꾸기는 늘 여기에 해요 |
| `S.years` | 지금 보기(함께/공유/개인)만 담은 사본(getter). 화면 그리기는 이걸 읽어요. 함께 보기면 `S.yAll`과 같아요 |
| `S.model` | 지금 고른 연도(`S.year`)의 `S.years[S.year]` |
| `S.scope` | 보기: `'all'` 함께 · `'s'` 공유 · `'p'` 개인. 가계부·자산 탭이 아니면 `'all'`로 돌아가요 |
| `S.queue` | 시트에 아직 못 쓴 작업(op) 목록. 기기에 저장돼서 앱을 다시 열어도 이어서 저장해요 |
| `S.gfiles` | 연결된 시트 `[{id, name, year, kind}]`. `kind: 'p'`면 개인 시트 |
| `S.source` · `S.isGoogle` · `S.isLocal` · `S.isDemo` | 데이터 출처(state.js getter). `S.meta.source`를 직접 비교하지 말고 이걸 써요 |
| `S.signedIn` · `S.shareOn` | 구글 로그인 여부 · 다른 사람과 시트를 함께 쓰는 중인지(개인 시트를 쓸 수 있는지) |
| `Share.*` | 공유 기록 읽기·쓰기(`joinedIds/setJoined`, `mates/setMates`, `checked/setChecked`). LS 키 `sjoinedf`·`smates`·`pshare`는 여기서만 |
| `accountForget()` | 계정에 딸린 기기 저장값(`ACCOUNT_KEYS`) 한 번에 지우기. 계정별 값을 새로 저장하면 키를 넣고, 메모리 값은 `onAccountForget(fn)`으로 비우기 |
| `LS` | localStorage 감싼 것(`LS.get/set/del`). 저장 키 이름은 코드에서 `LS.get('키'` 로 찾으세요 |

**개인 시트 표시(PMK)**: 개인 시트에서 온 항목·거래 이름 끝에 보이지 않는 글자 `⁣`을 붙여 공유 쪽과 구분해요.
`isP(name)`, `pOn/pOff`, 화면 표시는 `nm(name)`(이름 + '개인' 표시). **시트에 쓸 때는 반드시 뗀 값**이 나가야 해요(`stripOp`, 테스트가 확인).

**개인 시트는 공유 중일 때만(12/3)**: `S.shareOn`이 거짓이면 함께·공유·개인 보기, 새 항목의 공유/개인, 옮기기, 개인 시트 만들기·연결, 다음 해 개인 시트를 막아요.
공유 여부는 동기화 뒤 `pShareVerify`가 드라이브 권한을 보고 `Share.setChecked`로 적어요(LS `pshare` {u, on, at}). 공유가 아니면 `pAutoUnlink`: 같은 해 공유 시트가 있으면(주인) 개인 시트 연결을 풀고, 없으면(초대받았던 사람) 개인 시트를 보통 시트(`solo: true`)로 써요. 드라이브 파일은 그대로예요.
새 조건 화면을 만들 때 개인 시트 관련 UI는 `S.shareOn`으로 감싸세요. 점검: `fix1203b-checks.js` 11번, 테스트 도구 › 공유.

## 3. 파일 지도 (읽는 순서)

| 파일 | 하는 일 |
|---|---|
| `theme-boot.js` | 첫 화면 깜빡임 없이 다크/라이트 정하기 |
| `css/1-base.css` ~ `css/8-parts.css` | 화면 모양. **번호 순서대로** 읽고 뒤 파일이 앞을 덮어써요. 새 공통 부품은 `8-parts.css` |
| `js/boot-lock.js` | 앱 잠금(Face ID)을 화면보다 먼저 |
| `js/core.js` | `S`·`LS`·포맷(`won`, `money`)·계산(`aMonth`, `bMonth`, `flowOf`)·차트. 화면 색 `css('--변수')`는 기억해 두고 테마가 바뀌면 비워요(12/7). 차트 `mk(id, cfg, onMade)`는 **다음 프레임에** 그려요 — 만든 차트가 필요하면 `onMade`로 받고 `charts.at(-1)`로 바로 찾지 않기 |
| `js/state.js` | 상태 getter(`S.isGoogle`·`S.shareOn` …)·공유 기록(`Share`)·계정별 저장값 지우기(`accountForget`) |
| `js/sheet-read.js` | **시트 → 앱 데이터**: `parseWorkbook`·`sheetFmt`·'N월' 표 읽기(`ledgerCols`·`readTx`·`readReps`)·줄 위치 찾기(`locate*`) |
| `js/sheet-write.js` | **앱 → 시트**: Sheets API(`readRanges`·`writeCells`·`sheetsBatch`…)·단계별 쓰기(`sheetWriteRow`·`sheetWriteMonth`·`sheetWriteValues`)·엑셀 만들기(`sheetToXlsx`) |
| `js/personal.js` | 개인 시트: 합치기/나누기, 보기 전환, 대기열 작업 표시 붙이기·떼기, 거래·자산 옮기기 작업 만들기 |
| `js/period.js` | 한 달 기준(매달 N일 ~) |
| `js/views.js` · `views-analysis.js` · `views-ledger.js` · `views-asset.js` | 탭 화면 그리기: 홈 · 목표(분석) · 가계부 요약/월별 추이 · 자산 |
| `js/shell.js` | `render()`·탭 이동(`go`)·테마·설정 화면·문의하기·**밀어서 넘기기(옆 화면 미리 그리기, 아래 '화면 이동' 참고)** |
| `js/google.js` | 구글 로그인·토큰·`gFetch` (토큰은 메모리에만) |
| `js/google-files.js` | 시트 내려받기(`gDownload`)·고르기·폴더·새 시트 만들기(`gMakeSheet`)·연결 목록 화면·로딩창(`busy`) |
| `js/google-sync.js` | `syncGoogle()`: 시트들 받아 합치기, 같은 연도 정리, 새 양식 안내, 공통 클릭(`data-act`) |
| `js/sync.js` | 저장: `commit` → `applyOp` → `flushQueue`(순서·대기열·오류만. 칸 쓰기는 `sheetWrite*`). `gfileOf(y, 'p'/'s')` |
| `js/editor.js` | 전체 화면 편집(`openEd`/`closeEd`)·뒤로 가기·예산 편집·잔액 입력·자산 항목(옮기기 `assetMove`) |
| `js/ui2.js` | 공통 부품: `segH`(선택지)·`pickSheet`(아래 고르기 창)·`popForm`(가운데 팝업)·줄 카드 `frow*` |
| `js/ledger.js` | 가계부 공통(거래 ID·반복 거래 넣기 `applyReps`)·달력 |
| `js/ledger-budget.js` | 예산·통계 |
| `js/ledger-tx.js` | 거래 입력·고치기(`editTx`, 1건 옮기기)·반복 거래 관리 |
| `js/ledger-cats.js` | 분류 관리·항목 하나의 거래 목록(`openItemTx`, 여러 건 옮기기) |
| `js/ledger-search.js` | 거래 검색 |
| `js/onboard.js` | 처음 시작·앱만 사용하기·엑셀 내보내기(`exportYear` → `sheetToXlsx`) |
| `js/native.js` | 확인창(`ask`)·앱 전용(잠금·알림·진동·기기 파일 저장) |
| `js/notice.js` | 공지사항 |
| `js/share.js` | 공유(초대 링크·참여·끊기). 개인 시트는 공유 목록에서 빠져요 |
| `js/meta.js` | 숨긴 항목·중분류 홈 분류·반복 규칙(`rr`)·반복 넣은 달(`ra`)·**반복 ↔ 자산 연결(`rl`, 12/7)**을 시트 파일 속성(appProperties)에 해시로 저장 |
| `js/asset-auto.js` | 자산 자동 입력(12/7): 1일 빈 칸 채우기·반복 날짜 지난 연결 자산 맞추기·'자동' 판단·미래 달 '예상'(3-3) |
| `js/ads.js` | 광고 배너(12/8, 앱에서만): 자리 고르기·숨기기·닫기·동의(3-4) |
| `js/holdings.js` | 매일 움직이는 순자산(12/18): 투자 항목 '주식 수'·시세 받기(`holdRefresh`)·이번 달 잔액 맞추기(`holdApplyVal`)·홈 '오늘 순자산'(`homeLive`)·잔액 입력 아래 창(`holdSheet`)(3-5) |
| `js/nextyear.js` | 다음 연도 시트 자동 준비·12월 카드 |
| `js/sheetup.js` | 시트 양식 1 → 2 자동 옮기기(새 파일 복사 → 확인 → 바꾸기) |
| `js/widget.js` | 홈 화면 위젯 데이터 |
| `js/rules.js` | **생성 파일** 세법 수치(`tools/rules/세법수치대장.json` → `tools/rules/gen.py`) — 직접 고치지 않기. `core.js`보다 먼저 읽어요 |
| `js/tax-text.js` | 화면 문구용 세법 숫자 `TX`('900만원', '16.5%' …)와 계산용 `TXN`. 모두 `RULES`에서 만들어요 |
| `js/retire.js`, `js/retire-worker.js` | 은퇴 계산 엔진(무거운 계산은 워커) |
| `js/retireui.js`, `js/rtx*.js` | 은퇴 설계 화면. `rtx-css.js`·`rtx-report.js`·`rtx-xlsx.js`는 **생성 파일**(`tools/retire/`). 결과 화면 그리기는 `rtxResultMake(ROOT, inl)` 하나 — 목표 › 은퇴 설계 탭 안(`inl`, 12/7)과 위에 뜨는 화면(`rtxResultOpen`)이 같이 써요. 결과로 갈 때는 `rtxResultGo()` |
| `js/rtx-dev.js` | 은퇴 테스트 모드·예시 상황(출시 앱에서는 꺼짐, 테스트가 씀) |
| `js/dev-tools.js` | 설정 › 테스트 도구(테스트 모드일 때만): 공유·계정 삭제·시트 상태·가상 오늘·알림 상황. 열면 '테스트 중'이 돼서 저장은 메모리에만, 밖으로 나가는 요청은 막아요. 새 상황은 `DEV_CASES`·`DEV_RUN`에 추가하고 `tools/qa/devtools-checks.js`에도 넣어요 |
| `js/main.js` | 시작(`boot`) — 맨 마지막 |
| `sw.js` | 웹 저장본(서비스 워커). **화면 파일을 바꾸면 `SHELL` 숫자를 올려야** 웹 사용자에게 전달돼요 |

## 3-1. 화면 이동 (12/6~12/7)

화면이 넘어간 뒤 다시 그려지거나 위치가 바뀌면 '깜빡임·조정'으로 보여요. 그래서 **들어올 화면을 미리 그려 두고, 넘어가는 순간 그 화면을 그대로 진짜 화면으로** 써요.

| 이동 | 어떻게 | 코드 |
|---|---|---|
| 메뉴·메뉴 안 탭 밀기 | 옆 화면을 쉴 때 미리 그려 둠(`pageGhostPrefetch` → `PGC` 캐시, id는 `data-pid`로 숨김). 손 떼면 `pageAdopt`가 그 노드를 `#view`로 옮겨요(다시 그리지 않음) | shell.js `pageGhost*`·`pageAdopt` |
| 날짜 줄이 있는↔없는 화면 | 옆 화면 맨 위에 자기 날짜 줄(`.pglead`)을 달고 제목 줄 바로 아래(`.cross`, 머리말 위)로 들어와요. 지금 날짜 줄은 같이 밀려 나가요 | shell.js `pgLead`·`crossTop` |
| 스크롤해 둔 메뉴 안 탭 | 탭 막대까지 같이 넘기고 새 탭은 맨 위부터(`.flat`) | shell.js |
| 편집 화면 겹(#ed) 밀어 뒤로 | 앞 화면 사본(`.edunder`)을 아래 깔고, 끝나면 진짜 앞 화면을 그린 뒤 **움직임 없이** 제자리(`still`) | editor.js `underOn`·`still`·`whenClosed` |
| 설정 상세 밀어 뒤로 | 설정 목록 사본(`.sunder`)을 깔고, 뒤로가 끝난 뒤 걷어요. 돌아온 화면은 인라인 `animation:none`(sPage가 다음에 풀어요) | editor.js `spUnder` |
| 은퇴 설계 위 화면 | 앞 층을 아래 펼쳐 보이고, 조건 입력 안쪽 단계는 그 화면의 ‹와 같게(`ROOT._inner/_back`) | rtx.js |
| 이 달 거래 탭 | 옆 탭 목록(`.mtxg`)이 손가락을 따라 들어와요 | ledger-cats.js `mtxRows`·`mtxSwipe` |

- 숨긴 미리 화면은 `position:fixed`(문서 스크롤·폭에 안 잡히게), `body{position:relative}`라 밀리는 화면이 body 안에서 잘려요 — 바꾸면 미는 동안 모바일 화면 폭이 넓어져 아래 메뉴가 흔들려요.
- 새 화면·새 밀기를 만들면 `tools/qa/nav-sweep.js`에 경로를 넣어요(넘어가는 순간 위치 같음 · 넘어간 뒤 안 움직임 · 화면 폭 그대로).
- 밀어서 넘긴 옆 화면은 **끝까지 와서 멈춘 뒤**(transitionend + 위치 확인) 진짜 화면이 돼요. 시간만 재면 바쁜 폰에서 덜 온 채 바뀌어 툭 맞춰졌어요(12/7).
- 편집 화면 안 선택 막대(지출·수입·저축, 이 달 거래 탭)도 미는 동안 `segPill(null, n, 막대)`로 선택 표시가 따라와요.
- 은퇴 설계 탭 안 결과는 다시 그릴 때 `el._off()`로 키 감지를 풀어요(안 그러면 쌓여요). 위 화면이 닫혀 돌아올 때 입력값이 그대로면 다시 그리지 않아요(`_sig`).

## 3-2. 반복 거래 ↔ 자산 연결 (12/7)

반복 거래 수정 화면 '자산 연결'(`assetPicker`) → `repLinkSet(y, rep, asset)`가 `meta.rl[반복해시] = 자산해시(aHide)`로 저장(이 해 + 다음 해들, 다음 해 시트를 만들 때 `nextyear.js`가 이어받기).
잔액 입력(`editAssetMonth`)은 빈 칸이면 `지난 잔액 + repLinkDelta(y, m, 자산)`(그 달 실제 들어간 반복 거래 합, 부채는 빼기)으로 미리 채우고 '자동' 표시. 개인 반복·개인 자산과 이은 것은 개인 시트 속성에만(`metaSplit`).

## 3-3. 자산 자동 입력 (12/7, `js/asset-auto.js`)

규칙 하나: **'자동' 칸은 앱이 늘 `지난달 잔액 + 그 달 이미 지난 연결 반복 거래(repLinkSteps, 부채는 빼기)`로 맞추고, 사람이 입력한 칸은 바꾸지 않아요.**
- 언제: `applyReps()` 끝(앱 열 때·동기화 뒤·이 기기 저장은 화면이 다시 보일 때) → `assetAutoSoon()`. 잔액·거래·반복 목록을 저장하면(`commit` → `aaOnCommit`) 다시 맞춰요. 자동으로 쓴 op는 `_aa: true`(다시 부르지 않음).
- 어느 달: 지난번에 맞춘 달(LS `aautoL`, 처음이면 잔액이 있는 마지막 달) 다음 달 ~ 이번 달은 빈 칸 채우기, 그 전 달은 '자동' 기록이 있는 달만 다시 맞추기. 숨긴 항목·지난달 값이 없는 항목은 빼요. 그 해 시트가 없거나 고칠 수 없으면 거기서 멈추고 다음에 다시.
- '자동'인지: 이 기기가 그 달에 쓴 값(LS `aauto` = {'y-m': {대분류|중분류|항목: 값}})과 같으면 자동. 기록이 없는 달은 기능을 처음 쓴 달(LS `aautoF`) 뒤에만 "지난달 + 반복 일부"와 같은지로 봐요(공유 상대 기기가 쓴 값).
- 사람이 입력한 칸(앱·엑셀·0원 포함)은 그 달은 그대로, 다음 달은 그 값에서 다시 자동. 되돌리기 버튼은 없어요(사용자 결정).
- 아직 오지 않은 달: 시트에 쓰지 않고 `aMonth`(ACARRY로 이어 볼 때)가 `aaProj`만큼 더한 값을 `proj: true`로 돌려줘요 → 자산 탭 '예상' 표시, 그래프는 이번 달 뒤를 점선. 미래 달 잔액 입력은 열려 있어요(가계부 예산은 그대로 막음).
- 표시: 자산 탭 순자산 카드 '자동 입력 N개 포함'(`aaCount`), 중분류 상세·잔액 입력은 항목마다 '자동'.
- 점검: `tools/qa/asset-auto-checks.js`.

## 3-4. 광고 (12/8, `js/ads.js`, 앱에서만)

- AdMob 배너 하나(@capacitor-community/admob 8.5.1). 홈·가계부·자산·목표 탭은 탭 메뉴 바로 위(BOTTOM_CENTER), 설정 첫 화면은 머리 바로 아래(TOP_CENTER). 한 번에 배너 하나라 자리가 바뀌면 지우고 다시 띄워요.
- `#adBar`: 배너 자리 바탕 + '광고 · 닫기' 줄(배너와 줄을 나눠 겹치지 않게). body `adb`/`adt` + `--adsp`로 본문 여백·+ 버튼·토스트를 올려요.
- 숨김: 입력 화면(#ed.on)·`.psh-bg`·`.dlg-bg`·`.npop`·`html.rtx-on`·`html.kb`·`html.locked`·`body.onboarding`·설정 상세. 화면이 바뀌면 `render`/`sPage`가 `adSoon()`, 창·키보드는 MutationObserver.
- 미리 자리 잡기(12/9): 광고를 받는 동안 `AD.wait` 자리에 빈 상자(`.adph`, 높이는 지난번 배너 높이 LS `adH` 또는 50). 받으면 그 위를 배너가 덮고, 못 받으면 자리를 치움.
- 크기 맞추기: 적응형 배너(`ADAPTIVE_BANNER`, 폭 = 화면 폭, 높이는 구글이 폭에 맞춰 정함). 위치·폭이 바뀌면(`AD.k` = 자리:폭:여백, 가로 돌리기 등) 다시 받음. 같은 아래 자리끼리 탭 이동은 그대로.
- 안전 영역: `adSafe()` 재는 칸은 content-box. 아이폰 플러그인은 위 배너 margin을 반대로 붙여서 위 배너는 음수로 넘김(`adMargin`).
- '닫기' = 앱을 다시 열 때까지(메모리). 맞춤형 광고 안 씀(npa) → ATT 질문 없음. 동의가 필요한 지역은 UMP 동의 창.
- 실제 ID(12/9): 배너 `AD_REAL`(js/ads.js), 앱 ID `admob_app_id`(android strings.xml)·`GADApplicationIdentifier`(ios Info.plist). 실제 ID가 없는 기기는 구글 테스트 ID(`AD_TESTID`).
- 광고 테스트 모드(`AD_TMODE`): '광고' 글자 7번 → 이 기기만 테스트 광고(LS `adTest`), 표시는 '테스트 광고'. 숨은 기능(애플 2.3.1)이라 **스토어 제출 빌드 전에 `AD_TMODE = false`**.
- 웹(PWA)에는 광고 없음. 점검: `tools/qa/ads-checks.js`(가짜 플러그인 `window.__adPlug`).

## 3-5. 매일 움직이는 순자산 (12/18, `js/holdings.js`)

- 잔액 입력에서 투자(홈 분류 금융투자) 항목 금액 칸은 누르는 칸 → 아래 창 `holdSheet`: [금액 | 주식 수] + 원금. 목록에는 이름·잔액만(지난달 금액·원금 줄 없음). 앱만 사용하기는 [주식 수] 없음.
- 데이터: 자산 항목 `a.hold = {rows: [{code, name, qty, p, cur, fx, prev}], cash}`. 시트 '보유 종목' 탭(A 대분류·B 중분류·C 항목·D 코드·E 이름·F 수량 + G~K GOOGLEFINANCE 수식, 예수금 줄은 D='예수금'). 처음 '주식 수'를 쓸 때 탭을 만들어요(양식 버전과 무관).
- 시트 층: `holdRows`(sheet-read.js, xlsx·API 둘 다) · `holdTab`·`holdRead`·`holdWrite`·`holdRekey`·`holdProbe`(sheet-write.js). 코드는 칸 참조로만 수식에 들어가고 값 칸은 RAW(수식 주입 방지). 앱 쪽 코드 검사 `holdCodes`.
- 종목 추가: 코드 → `holdProbe`(숨긴 N~Q 칸에 잠깐 적고 읽은 뒤 지움). 국내 6자리는 KRX:·KOSDAQ: 둘 다, 원달러도 함께. 국내 이름은 시트가 영어로만 줘서 사용자가 고칠 수 있어요.
- 시세: 동기화 뒤·앱이 다시 보일 때 `holdRefresh`(3분 간격) → 시트 값이 기준(다른 기기 변경도 따라감, 저장 대기 중인 내 입력은 그대로) → `holdApplyVal`이 이번 달(달력) 잔액을 평가액으로(`_hv`, 진동 없이 `commit(ops, true, {silent})`). 시세를 모르는 종목이 있으면 그 항목은 두어요. 지난달은 안 바꿔요.
- 자산 자동 입력(3-3)은 `a.hold` 항목을 건너뛰어요. 다음 해 시트로 이어받기(nextyear `hold`).
- 홈 '오늘 순자산': 이번 달 순자산(이어 보기) + 어제보다(전일 종가 기준, 환율은 오늘 값).
- 국내 한글 이름(12/18): `.github/workflows/krx-names.yml`이 평일 하루 한 번 `tools/krx/names.mjs`로 공공데이터포털(금융위원회 KRX상장종목정보·증권상품시세정보, 공공누리 1유형)에서 '코드 → 한글 이름·시장(K/Q/E)'을 만들어 `krx-names` 브랜치에 올려요(Secret `DATA_GO_KR_KEY`, 키는 앱·저장소에 없음). 앱은 `krnLoad`로 raw.githubusercontent.com에서 받아 LS `krn`에 2일 기억 → 이름 칸 미리 채우기·시장 알기(`holdCodes`)·영어 이름 대신 보여 주기(`holdName`). 출처는 설정 › 정보 '종목 이름 출처'.
- 기기 기억: LS `hpx`(시세)·`hpxAt`(받은 시각) — ACCOUNT_KEYS. 점검: `tools/qa/hold-checks.js`.

## 4. 저장 작업(op) 종류 (js/sync.js `applyOp`)

| `t` | 뜻 | 시트에 쓰는 단계 |
|---|---|---|
| `addB` `renB` `delB` | 가계부 항목 추가·이름 바꾸기·삭제 | 1 |
| `addA` `renA` `delA` | 자산 항목 추가·바꾸기·삭제(잔액 남은 줄은 지우지 않고 숨김) | 1 |
| `tx` | 거래 하나(`act: 'set'/'del'`) | 2 |
| `reps` | 그 달 반복 거래 목록 통째로 | 2 |
| `cat` | 항목의 세부분류·예산 | 2 |
| `hold` | 자산 항목 하나의 보유 종목 통째로(`hold: null`이면 지우기, 12/18) | 1-2 |
| `b` `a` `p` | 월 금액·자산 잔액·투자 원금 값 | 3 |

- 개인 시트 작업은 대기열에 **표시를 뗀 값 + `src: 'p'`**로 들어가요(`commit`이 처리).
- **옮기기**: 들어갈 시트 작업에 `mv: 키`, 원래 시트 작업에 `after: 키`를 붙이면, `mv`가 다 저장된 뒤에만 `after`를 써요(모든 단계 공통).

## 5. 시트 양식

- 템플릿: `template.xlsx`(공유)·`template-personal.xlsx`(개인) ← `python3 tools/build_template.py [out] [personal]`
- '설정' C4/D4 = 양식 버전(지금 2). 앱보다 새 양식이면 읽기만 해요(`sheetFmt`, `SHEET_FMT`).
- 개인 시트: '설정' E4/F4 = '시트 종류'/'개인'.
- 양식을 바꾸면: `SHEET_FMT` 올리기 · `sheet-read.js`(읽기·`locate*`) · `sheet-write.js`(쓰기·`sheetToXlsx`) · `sheetup.js` 옮기기 · 테스트 픽스처만 봐요. 화면 코드는 고치지 않아요.

## 6. 고칠 때 영향 범위

| 고치는 곳 | 같이 확인할 것 | 돌릴 점검 |
|---|---|---|
| 화면 모양(css) | 라이트·다크, 폭 360~430 | `npm run qa -- visual`, 바뀐 화면은 눈으로 확인 |
| `core.js` 계산(`aMonth`, `flowOf` 등) | 홈·목표·자산 숫자, 위젯 | `numbers`(화면 숫자 = 원본 계산), 그다음 `npm run qa` 전체 |
| `sheet-read.js` · `sheet-write.js` · `sync.js` | 공유·개인 시트, 양식 1/2/3, 옮기기 | `personal` `sheetup` `format-guard` `share` `ledger` `app-files` |
| `state.js` | 계정 삭제·처음 화면으로, 공유 여부 | `fix1203b` `share` `personal` `devtools` |
| 세법 대장·`retire.js`·`tax-text.js` | 은퇴 계산 결과·화면 문구 | `structure-check` `../retire/engine.test.js` `retire-*`(qa:all) |
| `personal.js` | 표시 기호가 시트로 새지 않는지 | `personal` |
| 가계부(`ledger*.js`) | 반복 거래, 한 달 기준, 개인 시트 | `ledger` `period` `personal` `fix1201` |
| 공유(`share.js`) | 개인 시트 제외, 초대·끊기 | `share-scenarios` |
| 은퇴(`retire*.js`, `rtx*.js`) | 생성 파일은 생성기에서 고치기 | `npm run qa:all` |
| 구조 규칙 | 시트 양식 층·상태 이름·계정 키 | `structure-check`(몇 초) |
| 새 js/css 파일 추가·이름 바꾸기 | `index.html` 순서, `sw.js` FILES, `SHELL` 올리기 | `files-check` |
| 화면 이동·밀기(`shell.js` 밀기, `editor.js` 뒤로, `rtx.js` 층) | 넘어가는 순간·넘어간 뒤 위치, 스크롤해 둔 상태, 날짜 줄 있는↔없는 화면 | `nav-sweep` `fix1204` `fix1207` |

## 7. 점검 돌리기

```
npm run qa            # 빠른 점검(약 20분): 파일 목록 + 앱 동작 + 은퇴 엔진
npm run qa:all        # 전체(약 75분): + 은퇴 경우의 수 + 화면 이동 전수(nav-sweep) + 화면 깨짐 검사
npm run qa -- personal ledger   # 이름이 들어간 점검만
node tools/qa/files-check.js    # 몇 초: 새 파일 등록·웹 저장본 이름
```

- `numbers-checks`는 엑셀 원본을 openpyxl로 따로 읽어요(`pip install openpyxl`). 앱 계산 261개·화면 숫자 344개를 원본 계산과 맞춰 봐요.
- 로컬 서버(8811)가 없으면 `run.js`가 직접 띄워요. playwright가 필요해요(`NODE_PATH=$(npm root -g)` 또는 `npm i -D playwright`).
- 폰 테스트 전(빌드 전): `node tools/qa/stress-sweep.js`(극단값·좁은 폭·큰 글자·가로 화면·뒤로 가기 흐름) + `node tools/qa/full-census.js --quick`(화면 247종 문구·디자인 규칙). 극단 금액에서만 생기는 지적과 말줄임(…)은 화면을 열어 보고 판단해요.
- 리팩토링처럼 화면이 그대로여야 하는 작업: 바꾸기 전 코드를 다른 폴더에서 8812로 띄우고 `node tools/qa/pixel-compare.js`(화면 48장 픽셀 비교) + `node tools/qa/retire-text-compare.js`(은퇴 화면 29개 글자 비교).

## 8. 규칙

### 코드 구조 규칙 (독립성·확장성)
- **세법 숫자는 세법 대장에만.** 세율·한도·공제액은 `tools/rules/세법수치대장.json`(원본은 옵시디언 대장)에 넣고 `python3 tools/rules/gen.py`로 `js/rules.js`를 만들어요.
  - 계산(`retire.js`)은 `R('항목')`, 그 밖의 계산은 `TXN.이름`, 화면 문구는 `${TX.이름}`(js/tax-text.js)으로 써요. '900만원'·'16.5%'·`9e6`처럼 직접 쓰지 않아요.
  - 대장에 숫자가 글(식)로만 있으면 숫자 표를 같이 넣어요(예: '근로소득세액공제'.한도_표, '국민연금.기본연금액'.상수_표).
  - 세법이 바뀌면: 대장 고치기 → gen.py → `npm run qa:all`(은퇴 계산 경우의 수·화면 문구). 화면 문구도 같이 바뀌어요.
  - 은퇴 화면 파일(`rtx-setup.js`·`rtx-improve.js`)은 12/3부터 원본이라 직접 고쳐요. `rtx-report.js`는 생성 파일이고 생성기(`make-report.js`)가 문구 속 세법 숫자를 TX로 바꿔요(`tools/rules/tx-rewrite.js`·`tx-rules.js`).
- **시트 양식은 시트 양식 층만 알아요.** 시트 이름·머리글·칸 위치·수식·Sheets API 주소는 `sheet-read.js`·`sheet-write.js`(·`sheetup.js`)에만 써요. 다른 파일에서 `'자산관리'!A1` 같은 범위나 `sheets.googleapis.com`을 쓰지 않아요.
- **시트 층은 앱 상태를 직접 보지 않아요.** 앱 판단이 필요하면 `ctx` 콜백으로 받아요. 그래야 시트 층만 따로 바꾸거나 시험할 수 있어요.
- **상태 판단은 이름으로.** 데이터 출처는 `S.isGoogle`·`S.isLocal`·`S.isDemo`, 공유 중인지는 `S.shareOn`, 공유 기록은 `Share.*`. 같은 판단 식을 새로 쓰지 말고 필요하면 `state.js`에 getter를 더해요.
- **계정별로 기기에 저장하는 값**은 `state.js` `ACCOUNT_KEYS`에 넣고, 메모리에 들고 있으면 `onAccountForget(fn)`으로 비우는 함수를 등록해요(다른 계정으로 로그인해도 섞이지 않게).
- **화면 파일은 그리기만.** 데이터 바꾸기는 `commit(ops)`(→ 저장 대기열)로, 시트에 직접 쓰지 않아요.
- 새 기능은 이미 있는 부품(`popForm`·`pickSheet`·`segH`·`ask`·`sheetsBatch` 등)을 먼저 찾아 쓰고, 두 곳 이상에서 같은 코드가 생기면 함수로 빼요.
- 리팩토링은 기능을 바꾸지 않아요: `npm run qa:all` + `pixel-compare.js`(화면 48장 픽셀 같음)로 확인해요.

- 사용자에게 보이는 문구·디자인 규칙: 프로젝트 문서 `claude/design-rules.md`(Claude 프로젝트) — 버튼 색 #4A5FC1, 삭제 글씨 회색, 안내 문장 넣지 않기, 확인창은 한 문장.
- 보안: 비밀값을 코드·로그에 넣지 않기, 사용자 입력·시트 값은 화면에 넣을 때 `esc()`, 외부 요청은 CSP(`index.html` 맨 위)에 있는 곳만.
- 출시: `package.json` version과 `sw.js` SHELL을 함께 올리고, 출시 노트는 '~습니다' 문체.
