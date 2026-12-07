# tools

- `build_template.py` — `template.xlsx`(빈 양식)를 만들어요. `python3 tools/build_template.py template.xlsx` 후 수식 재계산(LibreOffice)을 한 번 돌려 주세요.
- `make_demo_tx.py` — 예시 파일(월 합계만 있는 옛 양식)에 거래 내역·반복 거래·세부분류 칸을 채워 새 양식으로 바꿔요.
- `qa/` — 점검 도구. `npm run qa`(빠른 점검, 약 20분) · `npm run qa:all`(전체, 약 75분: + 은퇴 경우의 수·화면 이동 전수·화면 깨짐). 이름 일부로 골라 돌리기: `node tools/qa/run.js personal ledger`
  - `qa/nav-sweep.js` — 화면 이동 전수(약 80가지): 밀어서 넘기기·밀어서 뒤로·‹ 뒤로·안드로이드 뒤로·아래 창 닫기. `--only 이름일부` `--w 360` `--theme dark`
  - `qa/visual-sweep.js` — 화면 깨짐(폭 6 × 라이트·다크). `--w 360,412`로 줄여 돌리기
  - `qa/fixMMDD-checks.js` — 그날 고친 것 점검(다시 깨지지 않게)
- `retire/` — 은퇴 화면 생성기(`rtx-css.js`·`rtx-report.js`·`rtx-xlsx.js`는 여기서 만들어요: `node tools/retire/app/make-report.js` → `node tools/retire/build-app.js`)
- `rules/` — 세법 수치 대장 → `js/rules.js`(`python3 tools/rules/gen.py`)
