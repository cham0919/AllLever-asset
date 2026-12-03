import sys, os
OUT = sys.argv[1] if len(sys.argv) > 1 else "template.xlsx"
PERSONAL = len(sys.argv) > 2 and sys.argv[2] == "personal"   # 나만 보는 개인 시트용: 기본 항목 없이, 설정에 '시트 종류' = '개인'
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import PieChart, BarChart, LineChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import SeriesLabel
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule, CellIsRule
from openpyxl.utils import get_column_letter as L

FONT = "맑은 고딕"
INK = "1F2937"; SUB = "6B7280"; LINE = "E5E7EB"; HEAD = "F3F4F6"; ACC = "2563EB"; INPUT = "FFFBEB"
WON = '#,##0;-#,##0;"-"'
PCT = '0.0%;-0.0%;"-"'
thin = Side(style="thin", color=LINE)
BOX = Border(top=thin, bottom=thin, left=thin, right=thin)

def f(bold=False, size=10, color=INK):
    return Font(name=FONT, bold=bold, size=size, color=color)

def head(c):
    c.font = f(True, 10); c.fill = PatternFill("solid", fgColor=HEAD)
    c.alignment = Alignment(horizontal="center", vertical="center"); c.border = BOX

def body(c, fmt=None, inp=False, bold=False, color=INK):
    c.font = f(bold, 10, "0000FF" if inp else color); c.border = BOX
    if inp: c.fill = PatternFill("solid", fgColor=INPUT)
    if fmt: c.number_format = fmt

def title(ws, text, sub=None):
    ws["A1"] = text; ws["A1"].font = f(True, 16)
    if sub: ws["A2"] = sub; ws["A2"].font = f(False, 9, SUB)
    ws.sheet_view.showGridLines = False

wb = Workbook()
# 시트 안내 문구 — 앱이 예전 시트를 옮길 때도 같은 글로 바꿔요(js/sheetup.js UP3_TXT, 점검이 비교해요)
TXT_ST = "이 파일의 기준 연도예요. 양식 버전 칸은 지우지 마세요."
TXT_MON = "오른쪽 '거래 내역'에 적으면 요약·달력·항목별 합계가 자동으로 계산돼요."
TXT_H6 = "오늘 날짜 기준으로 자동으로 바뀌어요."

# ───────────────── 설정 ─────────────────
st = wb.active; st.title = "설정"
title(st, "설정", TXT_ST)
st["A4"] = "기준 연도"; body(st["A4"], bold=True)
st["B4"] = 2026; body(st["B4"], "0", inp=True)
# 양식 버전: 앱이 이 값을 보고 자기가 고칠 수 있는 양식인지 판단해요 (옛 앱은 읽기만 해요). 지우지 마세요.
# 2 = 자산관리 아래 '투자 원금' 표가 있는 양식 (앱 1.0.63~)
# 3 = 2 + 맨 앞 '사용 방법' 시트, 설정의 '자산 분류'·'가계부 항목' 목록 없음, 자산관리 '중분류 합계' 표 없음 (12/2)
st["C4"] = "양식 버전"; st["C4"].font = f(False, 8, "C0C4CC"); st["C4"].alignment = Alignment(horizontal="right")
st["D4"] = 3; st["D4"].font = f(False, 8, "C0C4CC")
if PERSONAL:
    st["E4"] = "시트 종류"; st["E4"].font = f(False, 8, "C0C4CC"); st["E4"].alignment = Alignment(horizontal="right")
    st["F4"] = "개인"; st["F4"].font = f(False, 8, "C0C4CC")

BUDGET = [("수입", "월급"), ("수입", "기타수입"),
          ("고정비", "주거비"), ("고정비", "용돈"), ("고정비", "관리비"), ("고정비", "통신"),
          ("변동비", "할부금"), ("변동비", "생활비"), ("변동비", "초과금"), ("변동비", "의료비"), ("변동비", "기타"),
          ("저축", "적금"), ("저축", "투자")]
if PERSONAL: BUDGET = []
# 가계부 항목은 달마다 '항목별 합계' 표에서만 관리해요(양식 3 · 12/2: 설정의 '가계부 항목' 목록 없앰)

ASSETS = [("유동자산", "저축", "입출금통장"), ("유동자산", "저축", "예적금"), ("유동자산", "저축", "비상금"),
          ("유동자산", "투자", "주식계좌"), ("유동자산", "코인", "코인"),
          ("비유동자산", "부동산", "집"), ("비유동자산", "퇴직금", "퇴직연금"),
          ("비유동자산", "청약", "청약"),
          ("부채", "대출", "주택담보대출"), ("부채", "대출", "신용대출"), ("부채", "대출", "기타대출")]
if PERSONAL: ASSETS = []
for col, w in zip("AB", [14, 14]): st.column_dimensions[col].width = w

# ───────────────── 월별 가계부 ─────────────────
EX = {  # 예시 값 (1~3월)
    1: [4200000, 3300000, 100000, 1200000, 600000, 250000, 120000, 300000, 1500000, 200000, 50000, 150000],
    2: [4200000, 3300000, 0, 1200000, 600000, 280000, 120000, 300000, 1650000, 0, 120000, 90000],
    3: [4200000, 3300000, 1500000, 1200000, 600000, 230000, 120000, 300000, 1400000, 350000, 0, 200000],
}
HDR = 8; A0 = HDR + 1; A_END = A0 + len(ASSETS)   # 자산관리: 1~7행 제목 + 1월 대비 요약
S0 = A_END + 2; DEBT_ROW = S0 + 4                  # 요약 블록 머리글 / 부채 합계 행
# ── 월 시트 배치 ──
# 왼쪽(A~G) 위→아래: 요약(4~8행) · 달력(10~23행) · 수입 배분 그래프(25행~) · 항목별 표(42행 머리글)
# 오른쪽(I~P) 위→아래: 반복 거래(4행 머리글, 20줄) · 거래 내역(27행 머리글)
CAL_T = 10; CAL_H = 11; CAL0 = 12            # 달력 제목 / 요일 / 첫 주
CHART_ROW = 25                               # 수입 배분 그래프 (달력 아래)
T0 = 43                                      # 항목별 표 첫 행 (머리글 42행)
T_END = T0 + len(BUDGET)                     # 마커 행 (범위에 포함 → 위에 삽입 시 범위 자동 확장)
RC = 9                                       # 오른쪽 블록 시작 열 (I)
REP_H0 = 4; REP_CAP = 20                     # 반복 거래 머리글 행 / 칸 수
TX_H0 = REP_H0 + REP_CAP + 3                 # 거래 내역 머리글 행 (27)
TX0 = TX_H0 + 1; TX_FMT = 100; TX_END = TX0 + TX_FMT   # 거래 내역 100줄 + 마지막 '▲' 행 (범위에 포함 → 위에 행을 넣으면 수식 범위도 늘어나요)
TX_H = ["일", "구분", "항목", "세부분류", "금액", "결제수단", "메모", "ID"]
REP_H = ["일", "구분", "항목", "세부분류", "금액", "결제수단", "메모"]
cl = lambda k: L(RC + k)                     # 오른쪽 블록 k번째 열 글자
TXR = lambda k: f"${cl(k)}${TX0}:${cl(k)}${TX_END}"   # 거래 내역 k열 범위
SUBS = {"생활비": "식비, 카페, 장보기, 교통, 쇼핑, 생활용품, 경조사", "주거비": "월세, 대출이자", "통신": "휴대폰, 인터넷",
        "의료비": "병원, 약국", "기타": "여행, 선물, 교육", "기타수입": "이자, 환급, 중고판매"}
CALAMT = '+#,##0;-#,##0;""'   # 날짜별 합계: 수입은 +, 지출·저축은 −
WEEK = ["일", "월", "화", "수", "목", "금", "토"]
SUN = "DC2626"; SAT = "2563EB"; CALBG = "F9FAFB"; TODAY = "DBEAFE"
for m in range(1, 13):
    ws = wb.create_sheet(f"{m}월")
    title(ws, None)
    ws["A1"] = f'=설정!$B$4&"년 {m}월 가계부"'; ws["A1"].font = f(True, 16)
    ws["A2"] = TXT_MON; ws["A2"].font = f(False, 9, SUB)
    rngA = f"$A${T0}:$A${T_END}"; rngC = f"$C${T0}:$C${T_END}"; rngF = f"$E${T0}:$E${T_END}"

    # ── 달력 보조값 (숨김 서식): 연도 · 날짜 수 · 1일 요일 칸 ──
    ws.cell(CAL_T, 1, "달력 · 날짜별 합계").font = f(True, 12)
    ws.cell(CAL_T, 3, "수입 +, 지출·저축 −").font = f(False, 9, SUB)
    for col, fm in ((5, "=설정!$B$4"), (6, f"=DAY(EOMONTH(DATE($E${CAL_T},{m},1),0))"), (7, f"=WEEKDAY(DATE($E${CAL_T},{m},1))-1")):
        c = ws.cell(CAL_T, col, fm); c.number_format = ";;;"; c.font = f(False, 8, SUB)
    YR, ND, OFF = f"$E${CAL_T}", f"$F${CAL_T}", f"$G${CAL_T}"

    # ── 요약 (4~8행) ──
    ws["A4"] = "요약"; ws["A4"].font = f(True, 12)
    TODAYN = f"IF(AND(YEAR(TODAY())={YR},MONTH(TODAY())={m}),DAY(TODAY()),IF(DATE({YR},{m},1)>TODAY(),0,{ND}))"
    SUMS = [  # (라벨, 수식, 서식, 색)
        # 수입·지출·저축은 거래 내역 전체를 구분별로 더해요 (항목 목록에 없는 이름도 빠지지 않게 — 달력과 같은 기준, 12/3 QA S2-1)
        [("총 수입", f'=SUMIF({TXR(1)},"수입",{TXR(4)})', WON, INK), ("고정비", f'=SUMIF({TXR(1)},"고정비",{TXR(4)})', WON, INK),
         ("변동비", f'=SUMIF({TXR(1)},"변동비",{TXR(4)})', WON, INK), ("총 지출", "=B6+C6", WON, INK),
         ("저축", f'=SUMIF({TXR(1)},"저축",{TXR(4)})', WON, ACC), ("남은 돈", "=A6-D6-E6", WON, INK), ("저축률", "=IF(A6=0,0,E6/A6)", PCT, ACC)],
        [("지출 예산", f'=SUMIF({rngA},"고정비",{rngF})+SUMIF({rngA},"변동비",{rngF})', WON, INK),
         ("예산 남은 금액", '=IF(A8=0,"",A8-D6)', WON, INK), ("하루 평균 지출", f"=IF({TODAYN}=0,0,D6/{TODAYN})", WON, INK)],
    ]
    for k, line in enumerate(SUMS):
        r = 5 + k * 2
        for j, (lab, fm, fmt, color) in enumerate(line):
            c = ws.cell(r, 1 + j, lab); c.font = f(False, 9, SUB); c.fill = PatternFill("solid", fgColor=HEAD); c.border = BOX
            c.alignment = Alignment(horizontal="center")
            v = ws.cell(r + 1, 1 + j, fm); body(v, fmt, bold=True, color=color); v.alignment = Alignment(horizontal="right")

    # ── 달력 (요일 머리글 + 6주 × [날짜, 지출]) ──
    for k, w in enumerate(WEEK):
        c = ws.cell(CAL_H, 1 + k, w); head(c); c.font = f(True, 10, SUN if k == 0 else SAT if k == 6 else INK)
    for w in range(6):
        dr, ar = CAL0 + w * 2, CAL0 + w * 2 + 1
        for k in range(7):
            n = w * 7 + k + 1; col = L(1 + k)
            d = ws.cell(dr, 1 + k, f'=IF(AND({n}-{OFF}>=1,{n}-{OFF}<={ND}),{n}-{OFF},"")')
            d.font = f(True, 10, SUN if k == 0 else SAT if k == 6 else INK); d.fill = PatternFill("solid", fgColor=CALBG); d.number_format = "0"
            d.alignment = Alignment(horizontal="left", vertical="top"); d.border = Border(top=thin, left=thin, right=thin)
            S_ = lambda kind: f'SUMIFS({TXR(4)},{TXR(0)},{col}{dr},{TXR(1)},"{kind}")'
            a = ws.cell(ar, 1 + k, f'=IF({col}{dr}="","",{S_("수입")}-{S_("고정비")}-{S_("변동비")}-{S_("저축")})')
            a.font = f(True, 10); a.number_format = CALAMT; a.alignment = Alignment(horizontal="right", vertical="center")
            a.border = Border(bottom=thin, left=thin, right=thin)
        ws.row_dimensions[ar].height = 22
        ws.conditional_formatting.add(f"A{ar}:G{ar}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(bold=True, color=ACC)))   # 수입이 많은 날 파랑
        ws.conditional_formatting.add(f"A{ar}:G{ar}", CellIsRule(operator="lessThan", formula=["0"], font=Font(bold=True, color=SUN)))     # 쓴 날 빨강
        for rr in (dr, ar):   # 오늘 칸 강조
            ws.conditional_formatting.add(f"A{rr}:G{rr}", FormulaRule(formula=[f'AND(A${dr}<>"",DATE({YR},{m},A${dr})=TODAY())'],
                                                                      fill=PatternFill("solid", fgColor=TODAY, bgColor=TODAY)))

    # ── 구분별 표 ──
    ws.cell(T0 - 2, 1, "항목별 합계").font = f(True, 12)
    ws.cell(T0 - 2, 3, "금액은 거래 내역 합계 · 월 예산은 직접 입력").font = f(False, 9, SUB)
    for i, h in enumerate(["구분(1차)", "항목(2차)", "금액", "메모", "월 예산"]): head(ws.cell(T0 - 1, 1 + i, h))
    head(ws.cell(T0 - 1, 8, "세부분류"))   # H열 (숨김): 앱의 세부분류 목록, 쉼표로 구분
    for i, (k, n) in enumerate(BUDGET):
        r = T0 + i
        body(ws.cell(r, 1, k), inp=True); body(ws.cell(r, 2, n), inp=True)
        body(ws.cell(r, 3, f"=SUMIFS({TXR(4)},{TXR(1)},A{r},{TXR(2)},B{r})"), WON)
        body(ws.cell(r, 4), inp=True); body(ws.cell(r, 5), WON, inp=True); body(ws.cell(r, 8, SUBS.get(n)), inp=True)
    mk = ws.cell(T_END, 1, "▲ 항목 추가 시 이 행 위에 행 삽입")
    mk.font = f(False, 9, SUB)
    ws.merge_cells(start_row=T_END, start_column=1, end_row=T_END, end_column=5)

    # ── 오른쪽: 반복 거래 (위) · 거래 내역 (아래) ──
    ws.cell(REP_H0 - 1, RC, "반복 거래 · 매달 이 날짜에 거래 내역으로 자동 입력").font = f(True, 12)
    for i, h in enumerate(REP_H): head(ws.cell(REP_H0, RC + i, h))
    for r in range(REP_H0 + 1, REP_H0 + 1 + REP_CAP):
        for j in range(len(REP_H)): body(ws.cell(r, RC + j), WON if j == 4 else None, inp=True)
    ws.cell(TX_H0 - 1, RC, "거래 내역 · 앱에서 입력하면 아래로 쌓여요 (ID는 앱이 써요)").font = f(True, 12)
    for i, h in enumerate(TX_H): head(ws.cell(TX_H0, RC + i, h))
    mk2 = ws.cell(TX_END, RC, "▲ 거래가 더 필요하면 이 행 위에 행 삽입 (앱은 자동으로 늘려요)"); mk2.font = f(False, 9, SUB)
    for r in range(TX0, TX0 + TX_FMT):
        for j in range(len(TX_H)): body(ws.cell(r, RC + j), WON if j == 4 else None, inp=j < 7)
        ws.cell(r, RC + 7).font = f(False, 8, "9CA3AF")
    REPR = lambda k: f"{cl(k)}{REP_H0 + 1}:{cl(k)}{REP_H0 + REP_CAP}"
    dvk = DataValidation(type="list", formula1='"수입,고정비,변동비,저축"', allow_blank=True)
    ws.add_data_validation(dvk); dvk.add(f"{cl(1)}{TX0}:{cl(1)}{TX_END - 1}"); dvk.add(REPR(1)); dvk.add(f"A{T0}:A{max(T0, T_END - 1)}")
    dvp = DataValidation(type="list", formula1='"신용카드,체크카드,현금"', allow_blank=True, showErrorMessage=True, errorStyle="information",
                         error="신용카드·체크카드·현금 중에서 고르는 걸 권해요. 그대로 쓰려면 '예'를 누르세요.")
    ws.add_data_validation(dvp); dvp.add(f"{cl(5)}{TX0}:{cl(5)}{TX_END - 1}"); dvp.add(REPR(5))
    # 거래 내역·반복 거래 '항목' 칸: 그 달 '항목별 합계' 표에서 골라요(▲ 행까지 범위에 넣어 위에 행을 넣으면 목록도 늘어나요 · 없는 이름은 경고만)
    dvi = DataValidation(type="list", formula1=f"=$B${T0}:$B${T_END}", allow_blank=True, showErrorMessage=True, errorStyle="information",
                         error="그 달 '항목별 합계' 표에 없는 항목이에요. 그대로 쓰려면 '예'를 누르세요.")
    ws.add_data_validation(dvi); dvi.add(f"{cl(2)}{TX0}:{cl(2)}{TX_END - 1}"); dvi.add(REPR(2))

    # ── 수입 배분 그래프 (왼쪽, 달력 아래) · 그래프가 쓰는 값은 그래프 뒤에 가려진 칸(B27:C30)에 둬요
    GR = CHART_ROW + 2
    for i, (lab, fm) in enumerate([("고정비", "=B6"), ("변동비", "=C6"), ("저축", "=E6"), ("남은 돈", "=MAX(F6,0)")]):
        ws.cell(GR + i, 2, lab).font = f(False, 8, SUB)
        c = ws.cell(GR + i, 3, fm); c.font = f(False, 8, SUB); c.number_format = WON
    pie = PieChart(); pie.title = f"{m}월 수입 배분"
    pie.add_data(Reference(ws, min_col=3, min_row=GR, max_row=GR + 3), titles_from_data=False)
    pie.set_categories(Reference(ws, min_col=2, min_row=GR, max_row=GR + 3))
    pie.dataLabels = DataLabelList(); pie.dataLabels.showPercent = True; pie.dataLabels.showCatName = True
    pie.height = 7.5; pie.width = 15
    ws.add_chart(pie, f"A{CHART_ROW}")
    widths = [13, 13, 13, 13, 18, 13, 13, 3, 6, 9, 12, 10, 12, 12, 18, 10, 3]
    for i, w in enumerate(widths): ws.column_dimensions[L(1 + i)].width = w
    ws.column_dimensions["H"].hidden = True   # 세부분류 목록 (앱이 읽고 써요)
    ws.freeze_panes = "A3"

# ───────────────── 월별추이 ─────────────────
ys = wb.create_sheet("월별추이", 13)
title(ys, None)
ys["A1"] = '=설정!$B$4&"년 월별 수입·지출·저축 추이"'; ys["A1"].font = f(True, 16)
ys["A2"] = "각 월 시트에서 자동으로 가져옵니다 (입력 불필요)"; ys["A2"].font = f(False, 9, SUB)
H = ["월", "총 수입", "총 지출", "고정비", "변동비", "저축", "남은 돈", "저축률", "누적 저축"]
for i, h in enumerate(H): head(ys.cell(4, 1 + i, h))
SRC = ["$A$6", "$D$6", "$B$6", "$C$6", "$E$6", "$F$6"]   # 수입, 지출, 고정, 변동, 저축, 남은 돈
for m in range(1, 13):
    r = 4 + m; sh = f"'{m}월'!"
    body(ys.cell(r, 1, f"{m}월"))
    for j, cell in enumerate(SRC):
        body(ys.cell(r, 2 + j, f"={sh}{cell}"), WON, color="008000", bold=(j == 4))
    body(ys.cell(r, 8, f"=IF(B{r}=0,0,F{r}/B{r})"), PCT)
    body(ys.cell(r, 9, f"=SUM($F$5:F{r})"), WON, bold=True)
body(ys.cell(17, 1, "합계"), bold=True)
for j in range(2, 8):
    c = L(j); body(ys.cell(17, j, f"=SUM({c}5:{c}16)"), WON, bold=True)
body(ys.cell(17, 8, "=IF(B17=0,0,F17/B17)"), PCT, bold=True)
body(ys.cell(17, 9, "=F17"), WON, bold=True)
body(ys.cell(18, 1, "월평균(입력월)"), bold=True)
for j in range(2, 8):
    c = L(j); body(ys.cell(18, j, f'=IFERROR(AVERAGEIF($B$5:$B$16,">0",{c}5:{c}16),0)'), WON)
body(ys.cell(18, 8, "=IF(B18=0,0,F18/B18)"), PCT)
body(ys.cell(18, 9), WON)

cats = Reference(ys, min_col=1, min_row=5, max_row=16)
bar = BarChart(); bar.type = "col"; bar.grouping = "clustered"
bar.title = "월별 수입 · 지출 · 저축"; bar.y_axis.title = "원"; bar.y_axis.numFmt = "#,##0"
for col in (2, 3, 6):
    bar.add_data(Reference(ys, min_col=col, min_row=4, max_row=16), titles_from_data=True)
bar.set_categories(cats)
ln = LineChart()
ln.add_data(Reference(ys, min_col=8, min_row=4, max_row=16), titles_from_data=True)
ln.y_axis.axId = 200; ln.y_axis.title = "저축률"; ln.y_axis.numFmt = "0%"; ln.y_axis.crosses = "max"
bar.y_axis.delete = False; ln.y_axis.delete = False; bar.x_axis.delete = False
bar += ln
bar.height = 9; bar.width = 22
ys.add_chart(bar, "L4")

sv = BarChart(); sv.type = "col"; sv.grouping = "stacked"; sv.overlap = 100
sv.title = "월별 저축 · 남은 돈"; sv.y_axis.numFmt = "#,##0"
for col in (6, 7):
    sv.add_data(Reference(ys, min_col=col, min_row=4, max_row=16), titles_from_data=True)
sv.set_categories(cats); sv.y_axis.delete = False; sv.x_axis.delete = False
sv.height = 9; sv.width = 22
ys.add_chart(sv, "L23")

cu = LineChart(); cu.title = "누적 저축"; cu.y_axis.numFmt = "#,##0"
cu.add_data(Reference(ys, min_col=9, min_row=4, max_row=16), titles_from_data=True)
cu.set_categories(cats); cu.y_axis.delete = False; cu.x_axis.delete = False
cu.height = 9; cu.width = 22
ys.add_chart(cu, "L42")
for col, w in zip("ABCDEFGHI", [14, 14, 14, 13, 13, 14, 14, 9, 15]): ys.column_dimensions[col].width = w
ys.freeze_panes = "B5"

# ───────────────── 자산관리 ─────────────────
aw = wb.create_sheet("자산관리", 14)
title(aw, None)
aw["A1"] = '=설정!$B$4&"년 자산관리"'; aw["A1"].font = f(True, 16)
aw["A2"] = "매월 말 기준 잔액을 노란 칸에 입력하세요. 부채는 양수로 입력합니다."; aw["A2"].font = f(False, 9, SUB)
# 양식 3 (12/2): D열 '홈 분류'(머니머슬 앱 홈 화면의 자산 묶음 · 요약의 저축 계산에도 써요) → 1월 = E열
MC = 5
HOME_COL = 4
HOME_OF = {"저축": "현금", "청약": "현금", "투자": "금융투자", "코인": "금융투자", "퇴직금": "금융투자", "부동산": "부동산"}
HOME_NOTE = "홈 분류(D열): 머니머슬 앱 홈 화면에서 자산을 묶는 기준이에요. 요약의 저축 계산에도 쓰여요."
assert A0 == HDR + 1
for i, h in enumerate(["대분류", "중분류", "소분류", "홈 분류"] + [f"{m}월" for m in range(1, 13)]): head(aw.cell(HDR, 1 + i, h))
for i, (a, b, c) in enumerate(ASSETS):
    r = A0 + i
    for j, v in enumerate((a, b, c)): body(aw.cell(r, 1 + j, v), inp=True)
    body(aw.cell(r, HOME_COL, HOME_OF.get(b) if a != "부채" else None), inp=True)
    for m in range(1, 13):
        body(aw.cell(r, MC + m - 1, None), WON, inp=True)
aw.cell(A_END, 1, "▲ 항목 추가 시 이 행 위에 행 삽입").font = f(False, 10, SUB)
# '▲' 줄도 표와 같은 글꼴·크기·숫자 서식·테두리(12/3): 그 위에 행을 넣으면 이 서식을 이어받아요. 색은 아래 조건부 서식이 맞춰요
for col in range(1, MC + 12):
    c = aw.cell(A_END, col); c.border = BOX
    if col >= MC: c.font = f(False, 10, "0000FF"); c.number_format = WON
aw.merge_cells(start_row=A_END, start_column=1, end_row=A_END, end_column=HOME_COL)
aw.cell(3, 1, HOME_NOTE).font = f(False, 9, SUB)
dvA = DataValidation(type="list", formula1='"유동자산,비유동자산,부채"', allow_blank=True)
aw.add_data_validation(dvA); dvA.add(f"A{A0}:A{max(A0, A_END - 1)}")
dvH = DataValidation(type="list", formula1='"현금,금융투자,부동산,없음"', allow_blank=True)
aw.add_data_validation(dvH); dvH.add(f"D{A0}:D{max(A0, A_END - 1)}")

rA = f"$A${A0}:$A${A_END}"; rB = f"$B${A0}:$B${A_END}"; rD = f"$D${A0}:$D${A_END}"
assert S0 == A_END + 2 and DEBT_ROW == S0 + 4
for i, h in enumerate(["요약", "", "", ""] + [f"{m}월" for m in range(1, 13)]): head(aw.cell(S0, 1 + i, h))
aw.merge_cells(start_row=S0, start_column=1, end_row=S0, end_column=HOME_COL)
# 요약 10줄(12/2): 순자산 증감 = 저축(원금 기준) + 투자 수익·시세. 저축은 앱 '자산' 탭과 같은 방식이에요
#   현금·없음 항목: 늘어난 만큼 / 금융투자 항목: 원금이 늘어난 만큼(아래 원금 표의 숨긴 계산 칸) / 부동산: 0 / 부채: 줄어든 만큼
#   홈 분류가 빈 칸이면 중분류 이름으로 봐요(투자·퇴직금·코인 = 금융투자, 부동산 = 부동산, 그 밖 = 현금)
SUM_N = 10
SUM_END = S0 + SUM_N
PT = SUM_END + 2; PR0 = PT + 2; PR_END = PR0 + len(ASSETS)
HELP = 27                          # 원금 표 숨긴 계산 칸: AA = 금융투자 여부, AB~AM = 달마다 원금이 늘어난 만큼, AO~AZ = 그 달까지 마지막 원금
KC = lambda m: L(HELP + m)         # 원금 증가분(m월)
QC = lambda m: L(HELP + 13 + m)    # 마지막 원금(m월)
INV = f'(({rD}="금융투자")+({rD}="")*(({rB}="투자")+({rB}="퇴직금")+({rB}="코인")))'
EST = f'(({rD}="부동산")+({rD}="")*({rB}="부동산"))'
def save_f(c, p, m):
    if p is None: return ""
    d = f"({c}${A0}:{c}${A_END}-{p}${A0}:{p}${A_END})"
    return (f'=IF({c}{S0+7}="","",SUMPRODUCT((({rA}="유동자산")+({rA}="비유동자산"))*(1-{INV}-{EST})*{d})'
            f'-SUMPRODUCT(({rA}="부채")*{d})+SUM(${KC(m)}${PR0}:${KC(m)}${PR_END}))')
SUM_ROWS = [  # (라벨, 수식 생성 함수, 서식, 굵게)
    ("유동자산 합계", lambda c, p, m: f'=SUMIF({rA},"유동자산",{c}${A0}:{c}${A_END})', WON, False),
    ("비유동자산 합계", lambda c, p, m: f'=SUMIF({rA},"비유동자산",{c}${A0}:{c}${A_END})', WON, False),
    ("총자산", lambda c, p, m: f"={c}{S0+1}+{c}{S0+2}", WON, True),
    ("부채 합계", lambda c, p, m: f'=SUMIF({rA},"부채",{c}${A0}:{c}${A_END})', WON, False),
    ("순자산", lambda c, p, m: f"={c}{S0+3}-{c}{S0+4}", WON, True),
    ("부채비율 (부채/총자산)", lambda c, p, m: f"=IF({c}{S0+3}=0,0,{c}{S0+4}/{c}{S0+3})", PCT, False),
    ("전월 대비 순자산 증감", lambda c, p, m: "" if p is None else f'=IF(OR(COUNT({c}${A0}:{c}${A_END})=0,COUNT({p}${A0}:{p}${A_END})=0),"",{c}{S0+5}-{p}{S0+5})', WON, True),
    ("├ 저축 (원금 기준)", save_f, WON, False),
    ("└ 투자 수익·시세", lambda c, p, m: "" if p is None else f'=IF({c}{S0+7}="","",{c}{S0+7}-{c}{S0+8})', WON, False),
    ("투자 수익률 (저축 제외)", lambda c, p, m: "" if p is None else f'=IF(OR({c}{S0+9}="",{p}{S0+5}=0),"",{c}{S0+9}/{p}{S0+5})', PCT, True),
]
assert len(SUM_ROWS) == SUM_N
for i, (lab, fn, fmt, b) in enumerate(SUM_ROWS):
    r = S0 + 1 + i
    body(aw.cell(r, 1, lab), bold=b)
    aw.merge_cells(start_row=r, start_column=1, end_row=r, end_column=HOME_COL)
    for m in range(1, 13):
        c = L(MC + m - 1); p = L(MC + m - 2) if m > 1 else None
        v = fn(c, p, m)
        hl = ACC if "수익률" in lab else ("008000" if "저축" in lab else INK)
        body(aw.cell(r, MC + m - 1, v if v != "" else None), fmt, bold=b, color=hl)

# ── 상단: 1월 대비 현재(가장 최근 입력월) 총자산·순자산 증가율 ──
T_ROW, N_ROW, D_ROW = S0 + 3, S0 + 5, S0 + 4          # 총자산 / 순자산 / 부채 요약 행
rng = lambda r: f"$E${r}:$P${r}"
IDX = f"(COLUMN({rng(T_ROW)})-COLUMN($E${T_ROW})+1)"
HASV = f"((({rng(T_ROW)}<>0)+({rng(D_ROW)}<>0))>0)"
aw["A4"] = "1월 대비 현재"; aw["A4"].font = f(True, 12)
aw["E4"] = "오늘 기준월"; aw["E4"].font = f(False, 9, SUB)
# 오늘 날짜의 월 (설정 연도보다 지난 해면 12월, 아직 오지 않은 해면 0)
aw["F4"] = "=IF(YEAR(TODAY())>설정!$B$4,12,IF(YEAR(TODAY())<설정!$B$4,0,MONTH(TODAY())))"
aw["F4"].number_format = '0"월";;"-"'; aw["F4"].font = f(True, 10, ACC)
aw["G4"] = "표시월"; aw["G4"].font = f(False, 9, SUB)
# 기준월 이하에서 값이 입력된 가장 최근 달 (이번 달 미입력이면 직전 입력월)
aw["H4"] = f"=SUMPRODUCT(MAX({HASV}*{IDX}*({IDX}<=$F$4)))"
aw["H4"].number_format = '0"월";;"-"'; aw["H4"].font = f(True, 10, ACC)
for i, h in enumerate(["구분", "", "", "", "1월", '="현재 ("&$H$4&"월)"', "증감액", "증가율"]):
    head(aw.cell(5, 1 + i, h if h else None))
aw.merge_cells("A5:D5")
for k, (lab, src) in enumerate([("총자산", T_ROW), ("순자산", N_ROW)]):
    r = 6 + k
    body(aw.cell(r, 1, lab), bold=True); aw.merge_cells(start_row=r, start_column=1, end_row=r, end_column=HOME_COL)
    body(aw.cell(r, 5, f"=$E${src}"), WON)
    body(aw.cell(r, 6, f'=IF($H$4=0,0,INDEX({rng(src)},$H$4))'), WON, bold=True)
    body(aw.cell(r, 7, f'=IF(OR($H$4<2,E{r}=0),"",F{r}-E{r})'), WON)
    body(aw.cell(r, 8, f'=IF(OR($H$4<2,E{r}=0),"",(F{r}-E{r})/ABS(E{r}))'), PCT, bold=True, color=ACC)
aw["I5"] = '=IF(AND($F$4>0,$H$4<$F$4),$F$4&"월 자산 미입력 → "&$H$4&"월 기준으로 표시","")'
aw["I5"].font = f(False, 9, "D97706")
aw["I6"] = TXT_H6; aw["I6"].font = f(False, 9, SUB)

# ── 투자 원금 (양식 2): 위 표의 같은 줄을 따라와요(대분류·중분류·소분류·홈 분류는 수식). 앱이 홈 분류 '금융투자' 항목의 원금을 적어요.
#    빈 달은 지난달 원금을 써요. 위 표에 항목을 추가하면 앱이 이 표에도 줄을 넣어요(직접 추가할 땐 위 줄을 통째로 복사해 ▲ 행 위에 붙여 넣어요)
#    숨긴 계산 칸(AA~AZ)은 js/sheetup.js prinHelp 와 똑같이 맞춰 두세요(tools/qa/sheetup-checks.js가 비교해요)
aw.cell(PT, 1, "투자 원금").font = f(True, 12)
aw.cell(PT, MC, "증권사 앱의 매입금액(원금)을 매월 말 적어요. 빈 달은 지난달 원금을 써요.").font = f(False, 9, SUB)
PRIN = "EEF2FF"; AUTO = "F3F4F6"
for i, h in enumerate(["대분류", "중분류", "소분류", "홈 분류"] + [f"{m}월" for m in range(1, 13)]):
    c = aw.cell(PT + 1, 1 + i, h); head(c)
aw.cell(PT + 1, HELP, "저축 계산용 (앱이 관리해요)")
def prin_help(r):   # AA~AZ (AN은 비워요)
    M = lambda m: L(MC + m - 1)
    out = {HELP: f'=IF(OR($D{r}="금융투자",AND($D{r}="",OR($B{r}="투자",$B{r}="퇴직금",$B{r}="코인"))),1,0)'}
    for m in range(1, 13):
        out[HELP + 13 + m] = f'=IF(ISNUMBER({M(1)}{r}),{M(1)}{r},"")' if m == 1 else f'=IF(ISNUMBER({M(m)}{r}),{M(m)}{r},{QC(m - 1)}{r})'
        out[HELP + m] = 0 if m == 1 else f'=IF(AND(ISNUMBER({M(m)}{r}),ISNUMBER({QC(m - 1)}{r})),({M(m)}{r}-{QC(m - 1)}{r})*$AA{r},0)'
    return out
for k in range(len(ASSETS)):
    r = PR0 + k; src = A0 + k
    for j in range(4):
        c = aw.cell(r, 1 + j, f'=IFERROR(IF(${L(1 + j)}{src}="","",${L(1 + j)}{src}),"")'); body(c, color=SUB); c.fill = PatternFill("solid", fgColor=AUTO)   # 위 표 줄을 지워도 오류 대신 빈 칸
    for m in range(1, 13):
        c = aw.cell(r, MC + m - 1); body(c, WON, inp=True); c.fill = PatternFill("solid", fgColor=PRIN)
    for col, v in prin_help(r).items(): aw.cell(r, col, v)
aw.cell(PR_END, 1, "▲ 원금 표 끝 (앱이 관리해요)").font = f(False, 10, SUB)
for col in range(1, MC + 12):
    c = aw.cell(PR_END, col); c.border = BOX
    if col >= MC: c.font = f(False, 10, "0000FF"); c.number_format = WON
# 조건부 서식(12/3 · js/sheetup.js up3FmtReqs 와 같아요): 이름이 적힌 줄은 입력 칸 색으로 — 새로 넣은 줄도 다른 줄과 같아 보여요
def cf_row(rng, r0, bg, color):
    aw.conditional_formatting.add(rng, FormulaRule(formula=[f'AND($C{r0}<>"",LEFT($A{r0},1)<>"▲")'],
        fill=PatternFill("solid", fgColor=bg, bgColor=bg), font=Font(color=color)))
cf_row(f"A{A0}:{L(MC + 11)}{A_END}", A0, INPUT, "0000FF")
cf_row(f"A{PR0}:D{PR_END}", PR0, AUTO, SUB)
cf_row(f"{L(MC)}{PR0}:{L(MC + 11)}{PR_END}", PR0, PRIN, "0000FF")
# 잔액·원금 칸은 숫자만(글자를 넣으면 요약 저축이 #VALUE!로 깨져요 · 12/3). js/sheetup.js UP3_NUM_RULE 과 같아요
dvN = DataValidation(type="decimal", operator="between", formula1="-999999999999999", formula2="999999999999999", allow_blank=True,
                     showErrorMessage=True, errorStyle="stop", error="숫자만 적어요.", showInputMessage=False)
aw.add_data_validation(dvN)
dvN.add(f"{L(MC)}{A0}:{L(MC + 11)}{A_END}"); dvN.add(f"{L(MC)}{PR0}:{L(MC + 11)}{PR_END}")   # ▲ 줄까지(그 위에 넣은 행이 이어받아요)
aw.merge_cells(start_row=PR_END, start_column=1, end_row=PR_END, end_column=HOME_COL)
aw.column_dimensions.group(L(HELP), L(HELP + 25), hidden=True)

# 그래프: 요약 표를 직접 참조 (입력 없는 달은 막대가 비어 보임)
cats = Reference(aw, min_col=MC, max_col=MC + 11, min_row=HDR)
lc = BarChart(); lc.type = "col"; lc.grouping = "clustered"
lc.title = "총자산 · 순자산 · 부채 추이"; lc.y_axis.numFmt = "#,##0"
for i, (lab, r) in enumerate([("총자산", S0 + 3), ("순자산", S0 + 5), ("부채", S0 + 4)]):
    lc.add_data(Reference(aw, min_col=MC, max_col=MC + 11, min_row=r), from_rows=True, titles_from_data=False)
    lc.series[i].tx = SeriesLabel(v=lab)
lc.set_categories(cats)
lc.y_axis.delete = False; lc.x_axis.delete = False
lc.height = 9; lc.width = 20
aw.add_chart(lc, f"R{HDR}")

sc = BarChart(); sc.type = "col"; sc.grouping = "stacked"; sc.overlap = 100
sc.title = "자산 구성 변화"; sc.y_axis.numFmt = "#,##0"   # 요약 표의 유동자산·비유동자산 합계 (양식 3: 중분류 합계 표 없음)
for i, (lab, r) in enumerate([("유동자산", S0 + 1), ("비유동자산", S0 + 2)]):
    sc.add_data(Reference(aw, min_col=MC, max_col=MC + 11, min_row=r), from_rows=True, titles_from_data=False)
    sc.series[i].tx = SeriesLabel(v=lab)
sc.set_categories(cats)
sc.y_axis.delete = False; sc.x_axis.delete = False
sc.height = 9; sc.width = 20
aw.add_chart(sc, f"R{HDR+20}")

aw.column_dimensions["A"].width = 12; aw.column_dimensions["B"].width = 10; aw.column_dimensions["C"].width = 16; aw.column_dimensions["D"].width = 10
for m in range(12): aw.column_dimensions[L(MC + m)].width = 15
aw.freeze_panes = f"E{A0}"

# ───────────────── 사용 방법 (맨 앞, 양식 3 · 12/2 개편) ─────────────────
# 글은 js/sheetup.js UP3_GUIDE 와 똑같이 맞춰 두세요 (tools/qa/sheetup-checks.js가 비교해요).
# 구글 시트로 만들 때 앱이 이 시트를 같은 글로 다시 꾸며요(아이콘·여러 링크는 앱이 넣어요 · A1에 판 표시가 없으면 다시 써요)
LINKS = [("앱 사이트", "https://alllever.app"), ("App Store", "https://apps.apple.com/app/id6829369619"), ("Google Play", "https://play.google.com/store/apps/details?id=com.alllever.asset")]
GUIDE = [
    ("title", "사용 방법"),
    ("sub", "머니머슬 가계부 시트 안내예요. 엑셀만 써도, 앱과 함께 써도 돼요."),
    ("sp",),
    ("head", "① 시트 구성"),
    ("item", "월별추이", "1~12월 수입·지출·저축을 자동으로 모아 보여 줘요. 적을 칸이 없어요."),
    ("item", "자산관리", "매월 말 자산 잔액과 투자 원금을 적어요."),
    ("item", "1월 ~ 12월", "그 달 가계부예요. 오른쪽 '거래 내역'에 적으면 나머지는 자동으로 계산돼요."),
    ("item", "설정", "기준 연도와 양식 버전이 있어요. 지우지 마세요."),
    ("sp",),
    ("head", "② 가계부 쓰기"),
    ("item", "거래 적기", "'N월' 시트 오른쪽 '거래 내역'에 일·구분·항목·금액을 적어요. 요약·달력·항목별 합계가 자동으로 채워져요."),
    ("item", "항목 고르기", "항목 칸을 누르면 그 달 '항목별 합계' 표의 이름이 나와요. 목록에 없는 이름은 합계에 들어가지 않아요."),
    ("item", "저축", "구분을 '저축'으로 적어요. 남은 돈 = 수입 − 지출 − 저축", "남은 돈 = 수입 − 지출 − 저축"),
    ("item", "항목 추가", "'▲ 항목 추가 시 이 행 위에 행 삽입' 줄 위에 행을 넣고 구분·항목을 적어요. 항목은 달마다 따로라 다른 달에도 각각 넣어요."),
    ("item", "항목 삭제", "그 행을 통째로 삭제해요."),
    ("item", "거래 100건 이상", "거래 내역 끝 '▲' 줄 위에 행을 넣어요."),
    ("item", "세부분류", "자유롭게 적어요. 합계에는 쓰이지 않아요."),
    ("sp",),
    ("head", "③ 자산 쓰기"),
    ("item", "잔액", "'자산관리' 노란 칸에 매월 말 잔액을 적어요. 부채도 양수로 적어요."),
    ("item", "항목 추가", "표의 '▲' 줄 위에 행을 넣고 대분류·중분류·소분류·홈 분류를 적어요. 대분류는 유동자산·비유동자산·부채 중 하나예요."),
    ("item", "항목 삭제", "그 행을 통째로 삭제하고, '투자 원금' 표의 같은 항목 줄도 삭제해요."),
    ("item", "홈 분류", "앱 홈 화면에서 자산을 묶는 기준이에요(현금·금융투자·부동산·없음). 요약의 저축 계산에도 쓰여요. 비워 두면 중분류 이름으로 정해요."),
    ("item", "투자 원금", "아래 '투자 원금' 표에 증권사 앱의 매입금액을 매월 말 적어요. 빈 달은 지난달 원금을 써요."),
    ("item", "원금 줄 추가", "원금 표 마지막 줄을 복사해 '▲' 줄 위에 붙여 넣고 금액만 적어요."),
    ("item", "요약 보기", "전월 대비 순자산 증감 = 저축(원금 기준) + 투자 수익·시세", "전월 대비 순자산 증감 = 저축(원금 기준) + 투자 수익·시세"),
    ("sp",),
    ("warn", "④ 주의사항"),
    ("witem", "시트·머리글", "시트 이름(1월~12월·자산관리·설정)과 '구분'·'대분류'·'1월~12월' 머리글은 바꾸지 마세요."),
    ("witem", "'▲' 줄", "'▲' 줄은 지우지 말고, 새 행은 꼭 그 위에 넣어요. 표 밖에 적은 줄은 합계에 들어가지 않아요."),
    ("witem", "금액", "금액 칸에는 숫자만 적어요. '원'이나 글자를 함께 적으면 계산이 안 돼요."),
    ("witem", "붙여넣기", "다른 시트에서 복사해 올 땐 '값만 붙여넣기'(Ctrl+Shift+V)를 써요. 그래야 글씨 모양이 표와 같아요."),
    ("witem", "자동 칸", "회색 글씨 칸, '앱이 관리해요' 표시, 숨긴 열(AA~AZ)은 수식이라 고치지 마세요."),
    ("witem", "거래 ID", "'거래 내역'의 ID 칸은 앱이 거래를 찾는 번호예요. 지우거나 바꾸지 마세요."),
    ("witem", "설정", "'설정' 시트의 기준 연도와 양식 버전은 지우지 마세요."),
    ("sp",),
    ("head", "⑤ 머니머슬 앱"),
    ("app", "머니머슬", "이 시트를 휴대폰에서 쉽게 쓰게 해 주는 가계부·자산관리 앱이에요.\n앱을 내려받아 이 시트를 연결하면, 휴대폰에서 적은 내용이 시트에 바로 저장되고 시트에서 고친 내용도 앱에 그대로 보여요. 엑셀을 열지 않아도 편하게 관리할 수 있어요."),
    ("item", "가계부", "거래를 휴대폰에서 바로 적어요. 반복 거래는 날짜에 맞춰 자동으로 들어가요."),
    ("item", "자산", "매월 잔액을 적으면 저축과 투자 수익·시세를 나눠 그래프로 보여 줘요."),
    ("item", "목표", "목표 순자산에 언제 닿는지, 은퇴 후 생활비가 충분한지 계산해요."),
    ("item", "함께 쓰기", "가족과 같은 시트를 함께 쓸 수 있어요."),
    ("links", "내려받기", " · ".join(t for t, _ in LINKS)),
]
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
G_ACC = "4A5FC1"; G_WARN = "C2410C"; G_Z = "F7F8FC"; G_WZ = "FFF7ED"; G_LINE = Side(style="thin", color="E5E7EB")
gw = wb.create_sheet("사용 방법"); gw.sheet_view.showGridLines = False
gw.column_dimensions["A"].width = 2.5; gw.column_dimensions["B"].width = 20; gw.column_dimensions["C"].width = 86
zi = 0
for r, g in enumerate(GUIDE, 1):
    k = g[0]; b = g[1] if len(g) > 1 else ""; c = g[2] if len(g) > 2 else ""; em = g[3] if len(g) > 3 else None
    top = Alignment(vertical="top", wrap_text=True, indent=1); mid = Alignment(vertical="center", wrap_text=True, indent=1)
    if k == "sp": gw.row_dimensions[r].height = 9; continue
    if k in ("title", "sub", "head", "warn"):
        x = gw.cell(r, 2, b); gw.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3); x.alignment = mid
        if k == "title": x.font = f(True, 20); gw.row_dimensions[r].height = 38
        elif k == "sub": x.font = f(False, 10, SUB); gw.row_dimensions[r].height = 20
        else:
            x.font = Font(name=FONT, bold=True, size=12, color="FFFFFF"); x.fill = PatternFill("solid", fgColor=G_WARN if k == "warn" else G_ACC)
            gw.row_dimensions[r].height = 26; zi = 0
        continue
    if k == "app":
        # 앱 아이콘 그림(구글 시트로 바꿔도 그림이 그대로 떠 있어요 · 외부 주소를 쓰지 않아요)
        from openpyxl.drawing.image import Image as XImage
        from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker
        from openpyxl.drawing.xdr import XDRPositiveSize2D
        from openpyxl.utils.units import pixels_to_EMU
        ic = XImage(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icon-180.png")); ic.width = ic.height = 64
        ic.anchor = OneCellAnchor(_from=AnchorMarker(col=1, colOff=pixels_to_EMU(12), row=r - 1, rowOff=pixels_to_EMU(10)), ext=XDRPositiveSize2D(pixels_to_EMU(64), pixels_to_EMU(64)))
        gw.add_image(ic)
        x = gw.cell(r, 3, CellRichText(TextBlock(InlineFont(rFont=FONT, b=True, sz=15), b + "\n"), TextBlock(InlineFont(rFont=FONT, sz=10, color=SUB), c)))
        x.alignment = mid; gw.row_dimensions[r].height = 78; zi = 0
        for col in (2, 3): gw.cell(r, col).border = Border(bottom=G_LINE)
        continue
    w = k == "witem"; z = zi % 2 == 1; zi += 1
    lab = gw.cell(r, 2, b); lab.font = f(True, 10, "9A3412" if w else "374151"); lab.alignment = top
    if em and em in c:
        i0 = c.index(em); parts = [TextBlock(InlineFont(rFont=FONT, sz=10, color=INK), c[:i0])] if i0 else []
        parts.append(TextBlock(InlineFont(rFont=FONT, sz=10, b=True, color=G_ACC), em))
        if i0 + len(em) < len(c): parts.append(TextBlock(InlineFont(rFont=FONT, sz=10, color=INK), c[i0 + len(em):]))
        val = gw.cell(r, 3, CellRichText(*parts))
    else:
        val = gw.cell(r, 3, c); val.font = f(False, 10, "1A73E8" if k == "links" else INK)
    if k == "links": val.hyperlink = LINKS[0][1]
    val.alignment = top
    for x in (lab, val):
        x.border = Border(bottom=G_LINE)
        if z: x.fill = PatternFill("solid", fgColor=G_WZ if w else G_Z)
    gw.row_dimensions[r].height = max(24, 10 + 15 * -(-len(c) // 46))

# 시트 순서: 사용 방법, 월별추이, 자산관리, 1~12월, 설정
wb._sheets = [wb["사용 방법"], wb["월별추이"], wb["자산관리"]] + [wb[f"{m}월"] for m in range(1, 13)] + [wb["설정"]]
wb.active = 0
wb.save(OUT)

# openpyxl은 수식 칸에 빈 결과값(<v></v>)을 함께 저장해요. 구글 시트는 이 빈 값을 그대로 믿고 다시 계산하지 않는 경우가 있어서
# (예: 달력 날짜처럼 입력이 바뀌지 않는 수식은 계속 빈 칸), 빈 결과값을 지워 열 때 반드시 계산하게 해요.
import zipfile, re as _re, shutil, os
tmp = OUT + ".tmp"
with zipfile.ZipFile(OUT) as zi, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zo:
    for it in zi.infolist():
        data = zi.read(it.filename)
        if it.filename.startswith("xl/worksheets/sheet") and it.filename.endswith(".xml"):
            data = _re.sub(rb"(</f>)<v\s*/?>(</v>)?", rb"\1", data)
        zo.writestr(it, data)
shutil.move(tmp, OUT)
print("rows", A0, A_END, S0, SUM_END, PT, PR_END)
