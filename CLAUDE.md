# 머니머슬 저장소 안내 (작업 시작 전에 읽기)

- 코드 구조·파일 지도·영향 범위: [ARCHITECTURE.md](ARCHITECTURE.md) — 먼저 읽으세요.
- 빌드 도구 없음: `index.html`이 `css/1~8`과 `js/*.js`를 순서대로 읽고 같은 전역 범위를 써요.
- 화면 파일(`index.html`, `js/`, `css/`, `theme-boot.js`, 엑셀 템플릿)을 바꾸면 `sw.js`의 `SHELL` 숫자를 올리세요. 새 파일은 `index.html`과 `sw.js` FILES에 둘 다 넣으세요. → `node tools/qa/files-check.js`가 확인해요.
- 생성 파일은 직접 고치지 말고 생성기에서: `js/rules.js`(tools/rules/gen.py), `js/rtx-css.js`·`js/rtx-report.js`·`js/rtx-xlsx.js`(tools/retire/). `js/rtx-setup.js`·`js/rtx-improve.js`는 12/3부터 원본(직접 고침).
- 세법 숫자(세율·한도·공제액)는 `tools/rules/세법수치대장.json`에만: 계산은 `R('항목')`·`TXN`, 화면 문구는 `${TX.이름}`(js/tax-text.js). 코드·문구에 '900만원'·'16.5%'를 직접 쓰지 않아요(structure-check가 확인). 대장 원본은 옵시디언 → 저장소 복사본과 맞춰요.
- 고친 뒤: `npm run qa`(빠른 점검), 큰 변경은 `npm run qa:all`. 화면이 그대로여야 하는 정리 작업은 `tools/qa/pixel-compare.js`.
- 코드 구조 규칙(ARCHITECTURE.md 8장): 시트 양식(시트 이름·칸 위치·수식·Sheets API)은 `js/sheet-read.js`·`js/sheet-write.js`·`js/sheetup.js`에만 · 상태 판단은 `S.isGoogle`·`S.shareOn`·`Share.*`(js/state.js) · 계정별 저장값은 `ACCOUNT_KEYS`·`onAccountForget` · 화면 파일은 그리기와 `commit(ops)`만.
- 리팩토링은 기능을 바꾸지 않아요: `npm run qa:all` + `tools/qa/pixel-compare.js`.
- 개인 시트 표시 글자(`⁣`)가 시트로 나가면 안 돼요. 시트에 쓰는 값은 `stripOp`를 거쳐요.
- 사용자 문구는 한국어, 출시 노트는 '~습니다' 문체.
