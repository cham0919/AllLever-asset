import sys
OUT = sys.argv[1] if len(sys.argv) > 1 else "template.xlsx"
DEMO = sys.argv[2] if len(sys.argv) > 2 else None   # 예시 데이터(JSON: 앱 parseWorkbook 결과)
import json
DJ = json.load(open(DEMO)) if DEMO else None
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import DoughnutChart, BarChart, LineChart, Reference
from openpyxl.chart.marker import DataPoint, Marker
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties
from openpyxl.chart.layout import Layout, ManualLayout
C_IN, C_EX, C_SV, C_FX, C_LEFT, C_DEBT = "4A5FC1", "E5484D", "2A9D74", "F08A3C", "AFB1B5", "7C5CFC"
def paint(s, color, line=False, w=28575):
    s.graphicalProperties = GraphicalProperties()
    if line:
        s.graphicalProperties.line = LineProperties(solidFill=color, w=w); s.smooth = False
        s.marker = Marker(symbol="circle", size=6); s.marker.graphicalProperties = GraphicalProperties(solidFill=color); s.marker.graphicalProperties.line = LineProperties(solidFill="FFFFFF")
    else:
        s.graphicalProperties.solidFill = color; s.graphicalProperties.line = LineProperties(noFill=True)
def clean(ch):   # 눈금선 옅게 · 범례 아래
    ch.legend.position = "b"
    for ax in (ch.y_axis,):
        ax.majorGridlines.spPr = GraphicalProperties(ln=LineProperties(solidFill="E8E8E4"))
        ax.spPr = GraphicalProperties(ln=LineProperties(noFill=True))

from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import SeriesLabel
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule, CellIsRule
from openpyxl.utils import get_column_letter as L

FONT = "맑은 고딕"
INK = "1F2937"; SUB = "6B7280"; LINE = "E5E7EB"; HEAD = "F3F4F6"; ACC = "2563EB"; INPUT = "FFFBEB"; PRIN = "EEF2FF"; AUTO = "F3F4F6"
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

# ───────────────── 설정 ─────────────────
st = wb.active; st.title = "설정"
title(st, "설정 · 항목 관리", "파란 글씨·노란 칸이 직접 입력하는 칸입니다. 가계부 항목은 여기에만 적으면 1~12월 시트에 자동으로 들어가요.")
st["A4"] = "기준 연도"; body(st["A4"], bold=True)
st["B4"] = 2026; body(st["B4"], "0", inp=True)
# 양식 버전: 앱이 이 값을 보고 자기가 고칠 수 있는 양식인지 판단해요 (옛 앱은 읽기만 해요). 지우지 마세요.
st["C4"] = "양식 버전"; st["C4"].font = f(False, 8, "C0C4CC"); st["C4"].alignment = Alignment(horizontal="right"); st["D4"] = 2; st["D4"].font = f(False, 8, "C0C4CC")

BUDGET = [("수입", "월급"), ("수입", "기타수입"),
          ("고정비", "주거비"), ("고정비", "용돈"), ("고정비", "관리비"), ("고정비", "통신"),
          ("변동비", "할부금"), ("변동비", "생활비"), ("변동비", "초과금"), ("변동비", "의료비"), ("변동비", "기타"),
          ("저축", "적금"), ("저축", "투자")]
if DJ:   # 예시: 1월 항목 순서 그대로
    BUDGET = [(i["kind"], i["name"]) for i in DJ["budget"]["1"]]
    SUBS_D = {i["name"]: ", ".join(i.get("subs") or []) for i in DJ["budget"]["1"]}
BUD_N = max(30, len(BUDGET) + 15)   # 가계부 항목 칸 수 (빈 줄 포함, 1~12월 시트가 같은 줄을 따라가요)
st["A6"] = "가계부 항목"; st["A6"].font = f(True, 12)
st["B6"] = "▼ 새 항목은 맨 아래 빈 줄에"; st["B6"].font = f(True, 9, ACC)
for i, h in enumerate(["구분(1차)", "항목(2차)", "세부분류 (쉼표로 구분)"]): head(st.cell(7, 1 + i, h))
SUBS0 = {"생활비": "식비, 카페, 장보기, 교통, 쇼핑, 생활용품, 경조사", "주거비": "월세, 대출이자", "통신": "휴대폰, 인터넷",
         "의료비": "병원, 약국", "기타": "여행, 선물, 교육", "기타수입": "이자, 환급, 중고판매"}
for r in range(8, 8 + BUD_N):
    k = r - 8; a, b = BUDGET[k] if k < len(BUDGET) else (None, None)
    sub = (SUBS_D if DJ else SUBS0).get(b) if b else None
    body(st.cell(r, 1, a), inp=True); body(st.cell(r, 2, b), inp=True); body(st.cell(r, 3, sub or None), inp=True)
BUD_END = 8 + BUD_N - 1
dvS = DataValidation(type="list", formula1='"수입,고정비,변동비,저축"', allow_blank=True)
st.add_data_validation(dvS); dvS.add(f"A8:A{BUD_END}")

ASSETS = [("유동자산", "저축", "입출금통장"), ("유동자산", "저축", "예적금"), ("유동자산", "저축", "비상금"),
          ("유동자산", "투자", "주식계좌"), ("유동자산", "코인", "코인"),
          ("비유동자산", "부동산", "집"), ("비유동자산", "퇴직금", "퇴직연금"),
          ("비유동자산", "청약", "청약"),
          ("부채", "대출", "주택담보대출"), ("부채", "대출", "신용대출"), ("부채", "대출", "기타대출")]
if DJ: ASSETS = [(a["big"], a["mid"], a["small"]) for a in DJ["assets"]]
ASSET_N = max(25, len(ASSETS) + 10)   # 자산관리 분류 칸 수 (빈 줄 포함)
st["E6"] = "사용 방법"; st["I6"].font = f(True, 12)
guide = ["자세한 방법은 맨 앞 '사용방법' 시트를 보세요.",
         "1) 매달 'N월' 시트 오른쪽 '거래 내역'에 날짜(일)·구분·항목·금액을 적으면 왼쪽 요약·달력(날짜별 지출)·구분별 금액이 자동으로 계산됩니다.",
         "   월 예산·메모·반복 거래는 달마다 그 시트에 적어요.",
         "2) 가계부 항목은 이 시트 '가계부 항목' 표 맨 아래 빈 줄에만 추가하세요. 1~12월 시트에 자동으로 들어가요.",
         "   중간에 끼우거나 지우면 월별 시트의 월 예산·메모가 다른 항목 옆으로 밀려요. 지우기·순서 바꾸기는 앱에서 하세요.",
         "3) 자산 항목은 '자산관리' 시트 표의 빈 줄에 적으면 바로 추가돼요(행 추가 필요 없음). 위 표는 정렬하지 마세요.",
         "   대분류는 유동자산·비유동자산·부채 중 하나. 투자 항목은 아래 '투자 원금' 표에 그달 원금을 적으면 수익률이 계산돼요.",
         "4) 부채는 양수로 입력하세요 (예: 대출 잔액 300,000,000).",
         "   저축은 가계부에 '저축' 구분으로 직접 입력해요 (적금·투자 이체 등). 남은 돈 = 수입 − 지출 − 저축.",
         "5) 세부분류는 '가계부 항목' 표 C열에 쉼표로 적어요.",
         "6) 자산 묶음은 중분류 기준입니다: 투자·퇴직금·코인 = 금융투자, 저축·청약 = 현금, 부동산 = 부동산. 소분류 이름은 자유롭게 바꾸세요.",
         "7) 앱은 시트 이름(1월~12월, 자산관리)과 '구분'/'대분류' 머리글을 기준으로 읽습니다. 이름은 바꾸지 마세요."]
for i, g in enumerate(guide): st.cell(7 + i, 5, g).font = f(False, 10, SUB)
for col, w in zip("ABCDE", [14, 14, 34, 3, 100]): st.column_dimensions[col].width = w

# ───────────────── 월별 가계부 ─────────────────
EX = {  # 예시 값 (1~3월)
    1: [4200000, 3300000, 100000, 1200000, 600000, 250000, 120000, 300000, 1500000, 200000, 50000, 150000],
    2: [4200000, 3300000, 0, 1200000, 600000, 280000, 120000, 300000, 1650000, 0, 120000, 90000],
    3: [4200000, 3300000, 1500000, 1200000, 600000, 230000, 120000, 300000, 1400000, 350000, 0, 200000],
}
HDR = 8; A0 = HDR + 1; A_END = A0 + ASSET_N        # 자산관리: 1~7행 제목 + 1월 대비 요약 · 분류 칸(빈 줄 포함) · 마커
S0 = A_END + 2; DEBT_ROW = S0 + 4                  # 요약 블록 머리글 / 부채 합계 행
# ── 월 시트 배치 ──
# 왼쪽(A~G) 위→아래: 요약(4~8행) · 달력(10~23행) · 수입 배분 그래프(25행~) · 항목별 표(42행 머리글)
# 오른쪽(I~P) 위→아래: 반복 거래(4행 머리글, 20줄) · 거래 내역(27행 머리글)
CAL_T = 10; CAL_H = 11; CAL0 = 12            # 달력 제목 / 요일 / 첫 주
CHART_ROW = 25                               # 수입 배분 그래프 (달력 아래)
T0 = 43                                      # 항목별 표 첫 행 (머리글 42행)
T_END = T0 + BUD_N                          # 마커 행 (설정 가계부 항목 칸 수만큼)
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
    ws["A2"] = "오른쪽 '거래 내역'에 적으면 요약·달력·항목별 금액이 자동으로 계산돼요. 저축은 '저축' 구분으로 직접 입력, 남은 돈 = 수입 − 지출 − 저축"; ws["A2"].font = f(False, 9, SUB)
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
        [("총 수입", f'=SUMIF({rngA},"수입",{rngC})', WON, INK), ("고정비", f'=SUMIF({rngA},"고정비",{rngC})', WON, INK),
         ("변동비", f'=SUMIF({rngA},"변동비",{rngC})', WON, INK), ("총 지출", "=B6+C6", WON, INK),
         ("저축", f'=SUMIF({rngA},"저축",{rngC})', WON, ACC), ("남은 돈", "=A6-D6-E6", WON, INK), ("저축률", "=IF(A6=0,0,E6/A6)", PCT, ACC)],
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
    ws.cell(T0 - 2, 3, "구분·항목은 '설정'에서 자동 · 금액은 거래 내역 합계 · 메모·월 예산만 직접 입력").font = f(False, 9, SUB)
    for i, h in enumerate(["구분(1차)", "항목(2차)", "금액", "메모", "월 예산"]): head(ws.cell(T0 - 1, 1 + i, h))
    head(ws.cell(T0 - 1, 8, "세부분류"))   # H열 (숨김): 앱의 세부분류 목록, 쉼표로 구분
    for i in range(BUD_N):
        r = T0 + i; sr = 8 + i   # 설정 시트의 같은 순서 줄
        for j, col in ((1, "A"), (2, "B")):
            c = ws.cell(r, j, f'=IF(설정!${col}{sr}="","",설정!${col}{sr})'); body(c); c.fill = PatternFill("solid", fgColor=AUTO)
        body(ws.cell(r, 3, f'=IF(B{r}="","",SUMIFS({TXR(4)},{TXR(1)},A{r},{TXR(2)},B{r}))'), WON)
        body(ws.cell(r, 4), inp=True); body(ws.cell(r, 5), WON, inp=True)
        body(ws.cell(r, 8, f'=IF(설정!$C{sr}="","",설정!$C{sr})'))
    mk = ws.cell(T_END, 1, "▲ 항목은 '설정' 시트 가계부 항목 표 맨 아래 빈 줄에 추가하세요")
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
    ws.add_data_validation(dvk); dvk.add(f"{cl(1)}{TX0}:{cl(1)}{TX_END - 1}"); dvk.add(REPR(1))
    dvp = DataValidation(type="list", formula1='"신용카드,체크카드,현금"', allow_blank=True, showErrorMessage=True, errorStyle="information",
                         error="신용카드·체크카드·현금 중에서 고르는 걸 권해요. 그대로 쓰려면 '예'를 누르세요.")
    ws.add_data_validation(dvp); dvp.add(f"{cl(5)}{TX0}:{cl(5)}{TX_END - 1}"); dvp.add(REPR(5))
    dv2 = DataValidation(type="list", formula1=f"=설정!$B$8:$B${BUD_END}", allow_blank=True,
                         showErrorMessage=True, errorStyle="information",
                         error="설정 시트 목록에 없는 항목입니다. 그대로 사용하려면 '예'를 누르세요.")
    ws.add_data_validation(dv2); dv2.add(f"{cl(2)}{TX0}:{cl(2)}{TX_END - 1}"); dv2.add(REPR(2))

    # ── 수입 배분 그래프 (왼쪽, 달력 아래) · 그래프가 쓰는 값은 그래프 뒤에 가려진 칸(B27:C30)에 둬요
    GR = CHART_ROW + 2
    for i, (lab, fm) in enumerate([("고정비", "=B6"), ("변동비", "=C6"), ("저축", "=E6"), ("남은 돈", "=MAX(F6,0)")]):
        ws.cell(GR + i, 2, lab).font = f(False, 8, SUB)
        c = ws.cell(GR + i, 3, fm); c.font = f(False, 8, SUB); c.number_format = WON
    pie = DoughnutChart(holeSize=58); pie.title = f"{m}월 수입 배분"; pie.style = 2
    pie.add_data(Reference(ws, min_col=3, min_row=GR, max_row=GR + 3), titles_from_data=False)
    pie.set_categories(Reference(ws, min_col=2, min_row=GR, max_row=GR + 3))
    ser = pie.series[0]
    for i, col in enumerate([C_FX, C_EX, C_SV, C_LEFT]):
        pt = DataPoint(idx=i, spPr=GraphicalProperties(solidFill=col, ln=LineProperties(solidFill="FFFFFF", w=19050))); ser.dPt.append(pt)
    pie.dataLabels = DataLabelList(); pie.dataLabels.showPercent = True
    pie.dataLabels.showVal = False; pie.dataLabels.showCatName = False; pie.dataLabels.showSerName = False; pie.dataLabels.showLeaderLines = False; pie.dataLabels.showLegendKey = False
    pie.legend.position = "r"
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
for s_, c_ in zip(bar.series, (C_IN, C_EX, C_SV)): paint(s_, c_)
bar.gapWidth = 60; bar.overlap = -10
bar.set_categories(cats)
ln = LineChart()
ln.add_data(Reference(ys, min_col=8, min_row=4, max_row=16), titles_from_data=True)
paint(ln.series[0], C_FX, line=True)
ln.y_axis.axId = 200; ln.y_axis.majorGridlines = None; ln.y_axis.title = "저축률"; ln.y_axis.numFmt = "0%"; ln.y_axis.crosses = "max"
bar.y_axis.delete = False; ln.y_axis.delete = False; bar.x_axis.delete = False
clean(bar); bar += ln
bar.height = 9; bar.width = 22
ys.add_chart(bar, "L4")

sv = BarChart(); sv.type = "col"; sv.grouping = "stacked"; sv.overlap = 100
sv.title = "월별 저축 · 남은 돈"; sv.y_axis.numFmt = "#,##0"
for col in (6, 7):
    sv.add_data(Reference(ys, min_col=col, min_row=4, max_row=16), titles_from_data=True)
for s_, c_ in zip(sv.series, (C_SV, C_LEFT)): paint(s_, c_)
sv.gapWidth = 60; clean(sv)
sv.set_categories(cats); sv.y_axis.delete = False; sv.x_axis.delete = False
sv.height = 9; sv.width = 22
ys.add_chart(sv, "L23")

cu = LineChart(); cu.title = "누적 저축"; cu.y_axis.numFmt = "#,##0"
cu.add_data(Reference(ys, min_col=9, min_row=4, max_row=16), titles_from_data=True)
paint(cu.series[0], C_SV, line=True, w=34925); clean(cu); cu.legend = None
cu.set_categories(cats); cu.y_axis.delete = False; cu.x_axis.delete = False
cu.height = 9; cu.width = 22
ys.add_chart(cu, "L42")
for col, w in zip("ABCDEFGHI", [14, 14, 14, 13, 13, 14, 14, 9, 15]): ys.column_dimensions[col].width = w
ys.freeze_panes = "B5"

# ───────────────── 자산관리 ─────────────────
aw = wb.create_sheet("자산관리", 14)
title(aw, None)
aw["A1"] = '=설정!$B$4&"년 자산관리"'; aw["A1"].font = f(True, 16)
aw["A2"] = "매월 말 기준 잔액을 노란 칸에 입력하세요. 부채는 양수로 입력합니다. 새 항목은 아래 빈 줄에 적기만 하면 돼요(행 추가 필요 없음). 투자 원금은 맨 아래 표에 적어요."; aw["A2"].font = f(False, 9, SUB)
aw["A3"] = "⚠ 위 표는 정렬하지 마세요. 아래 투자 원금이 다른 항목에 붙을 수 있어요."; aw["A3"].font = f(True, 9, "D97706")
MC = 4  # 1월 = D열
assert A0 == HDR + 1
for i, h in enumerate(["대분류", "중분류", "소분류"] + [f"{m}월" for m in range(1, 13)]): head(aw.cell(HDR, 1 + i, h))
for k in range(ASSET_N):
    r = A0 + k; a = ASSETS[k] if k < len(ASSETS) else (None, None, None)
    for j, v in enumerate(a): body(aw.cell(r, 1 + j, v), inp=True)
    for m in range(1, 13): body(aw.cell(r, MC + m - 1), WON, inp=True)
aw.cell(A_END, 1, "▲ 빈 줄이 모자라면 이 행 위에 행 삽입").font = f(False, 9, SUB)
aw.merge_cells(start_row=A_END, start_column=1, end_row=A_END, end_column=3)
dvA = DataValidation(type="list", formula1='"유동자산,비유동자산,부채"', allow_blank=True)
aw.add_data_validation(dvA); dvA.add(f"A{A0}:A{A_END - 1}")
dvM = DataValidation(type="list", formula1='"저축,투자,코인,부동산,퇴직금,청약,대출"', allow_blank=True, showErrorMessage=True, errorStyle="information",
                     error="목록에 없는 중분류예요. 그대로 쓰려면 '예'를 누르세요.")
aw.add_data_validation(dvM); dvM.add(f"B{A0}:B{A_END - 1}")

rA = f"$A${A0}:$A${A_END}"; rB = f"$B${A0}:$B${A_END}"
assert S0 == A_END + 2 and DEBT_ROW == S0 + 4
for i, h in enumerate(["요약", "", ""] + [f"{m}월" for m in range(1, 13)]): head(aw.cell(S0, 1 + i, h))
aw.merge_cells(start_row=S0, start_column=1, end_row=S0, end_column=3)
SUM_ROWS = [  # (라벨, 수식 생성 함수, 서식, 굵게)
    ("유동자산 합계", lambda c, p, m: f'=SUMIF({rA},"유동자산",{c}${A0}:{c}${A_END})', WON, False),
    ("비유동자산 합계", lambda c, p, m: f'=SUMIF({rA},"비유동자산",{c}${A0}:{c}${A_END})', WON, False),
    ("총자산", lambda c, p, m: f"={c}{S0+1}+{c}{S0+2}", WON, True),
    ("부채 합계", lambda c, p, m: f'=SUMIF({rA},"부채",{c}${A0}:{c}${A_END})', WON, False),
    ("순자산", lambda c, p, m: f"={c}{S0+3}-{c}{S0+4}", WON, True),
    ("부채비율 (부채/총자산)", lambda c, p, m: f"=IF({c}{S0+3}=0,0,{c}{S0+4}/{c}{S0+3})", PCT, False),
    ("전월 대비 총자산 증감", lambda c, p, m: "" if p is None else f'=IF(OR(COUNT({c}${A0}:{c}${A_END})=0,COUNT({p}${A0}:{p}${A_END})=0),"",{c}{S0+3}-{p}{S0+3})', WON, False),
    ("총자산 증감률", lambda c, p, m: "" if p is None else f'=IF(OR({c}{S0+7}="",{p}{S0+3}=0),"",{c}{S0+7}/{p}{S0+3})', PCT, False),
    ("전월 대비 순자산 증감", lambda c, p, m: "" if p is None else f'=IF(OR(COUNT({c}${A0}:{c}${A_END})=0,COUNT({p}${A0}:{p}${A_END})=0),"",{c}{S0+5}-{p}{S0+5})', WON, True),
    ("순자산 증감률 (수익률)", lambda c, p, m: "" if p is None else f'=IF(OR({c}{S0+9}="",{p}{S0+5}=0),"",{c}{S0+9}/{p}{S0+5})', PCT, True),
    ("이번 달 저축 (가계부)", lambda c, p, m: f"='{m}월'!$E$6", WON, True),
    ("저축 외 자산 변동 (투자손익 등)", lambda c, p, m: "" if p is None else f'=IF({c}{S0+9}="","",{c}{S0+9}-{c}{S0+11})', WON, False),
    ("저축 제외 수익률", lambda c, p, m: "" if p is None else f'=IF(OR({c}{S0+12}="",{p}{S0+5}=0),"",{c}{S0+12}/{p}{S0+5})', PCT, False),
]
for i, (lab, fn, fmt, b) in enumerate(SUM_ROWS):
    r = S0 + 1 + i
    body(aw.cell(r, 1, lab), bold=b)
    aw.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    for m in range(1, 13):
        c = L(MC + m - 1); p = L(MC + m - 2) if m > 1 else None
        v = fn(c, p, m)
        hl = ACC if "수익률" in lab else ("008000" if lab.startswith("이번 달") and "합계" not in lab else INK)
        body(aw.cell(r, MC + m - 1, v if v != "" else None), fmt, bold=b, color=hl)
SUM_END = S0 + len(SUM_ROWS)

# ── 투자 원금 (요약 아래) · 분류 이름은 위 표의 같은 줄을 따라와요(위 표에 적으면 여기에도 생겨요) ──
PT = SUM_END + 3; PR0 = PT + 2; PR_END = PR0 + ASSET_N   # 제목 / 첫 줄 / 마지막 다음 줄
INV = '"투자","퇴직금","코인"'
aw.cell(PT, 1, "투자 원금").font = f(True, 12)
aw.cell(PT, 4, "증권사 앱의 '매입금액(투자원금)'을 매월 말 적어요. 빈 달은 지난달 값을 써요. 투자·퇴직금·코인 항목만 적으면 돼요.").font = f(False, 9, ACC)
for i, h in enumerate(["대분류", "중분류", "소분류"] + [f"{m}월" for m in range(1, 13)] + ["수익", "수익률"]):
    c = aw.cell(PT + 1, 1 + i, h); head(c); c.fill = PatternFill("solid", fgColor="E0E7FF")
for k in range(ASSET_N):
    r = PR0 + k; src = A0 + k
    for j in range(3):
        c = aw.cell(r, 1 + j, f'=IF({L(1 + j)}{src}="","",{L(1 + j)}{src})'); body(c, color=SUB); c.fill = PatternFill("solid", fgColor=AUTO)
    for m in range(1, 13):
        c = aw.cell(r, MC + m - 1); body(c, WON, inp=True); c.fill = PatternFill("solid", fgColor=PRIN)
    # 마지막으로 적은 달의 값 (엑셀·구글 시트 모두 배열 입력 없이 동작: SUMPRODUCT 안에서 MAX)
    nth = lambda row: f'SUMPRODUCT(MAX(($D{row}:$O{row}<>"")*(COLUMN($D{row}:$O{row})-COLUMN($D{row})+1)))'
    LB = f'INDEX($D{src}:$O{src},{nth(src)})'; LP = f'INDEX($D{r}:$O{r},{nth(r)})'
    NO = f'OR({nth(src)}=0,{nth(r)}=0)'
    body(aw.cell(r, MC + 12, f'=IF({NO},"",{LB}-{LP})'), WON)
    body(aw.cell(r, MC + 13, f'=IF({NO},"",IF({LP}=0,"",{LB}/{LP}-1))'), PCT, color=ACC)
# 투자가 아닌 줄은 흐리게 (원금을 안 적어도 되는 줄)
aw.conditional_formatting.add(f"A{PR0}:{L(MC + 13)}{PR_END - 1}", FormulaRule(formula=[f'AND($B{PR0}<>"",$B{PR0}<>"투자",$B{PR0}<>"퇴직금",$B{PR0}<>"코인")'],
    font=Font(color="C0C4CC"), fill=PatternFill("solid", fgColor="FAFAFA", bgColor="FAFAFA")))
aw.cell(PR_END, 1, "위 표에 항목을 적으면 여기에도 같은 줄이 생겨요 · 위 표는 정렬하지 마세요(원금이 다른 항목에 붙어요)").font = f(False, 9, SUB)

# ── 상단: 1월 대비 현재(가장 최근 입력월) 총자산·순자산 증가율 ──
T_ROW, N_ROW, D_ROW = S0 + 3, S0 + 5, S0 + 4          # 총자산 / 순자산 / 부채 요약 행
rng = lambda r: f"$D${r}:$O${r}"
IDX = f"(COLUMN({rng(T_ROW)})-COLUMN($D${T_ROW})+1)"
HASV = f"((({rng(T_ROW)}<>0)+({rng(D_ROW)}<>0))>0)"
aw["A4"] = "1월 대비 현재"; aw["A4"].font = f(True, 12)
aw["D4"] = "오늘 기준월"; aw["D4"].font = f(False, 9, SUB)
# 오늘 날짜의 월 (설정 연도보다 지난 해면 12월, 아직 오지 않은 해면 0)
aw["E4"] = "=IF(YEAR(TODAY())>설정!$B$4,12,IF(YEAR(TODAY())<설정!$B$4,0,MONTH(TODAY())))"
aw["E4"].number_format = '0"월";;"-"'; aw["E4"].font = f(True, 10, ACC)
aw["F4"] = "표시월"; aw["F4"].font = f(False, 9, SUB)
# 기준월 이하에서 값이 입력된 가장 최근 달 (이번 달 미입력이면 직전 입력월)
aw["G4"] = f"=SUMPRODUCT(MAX({HASV}*{IDX}*({IDX}<=$E$4)))"
aw["G4"].number_format = '0"월";;"-"'; aw["G4"].font = f(True, 10, ACC)
for i, h in enumerate(["구분", "", "", "1월", '="현재 ("&$G$4&"월)"', "증감액", "증가율"]):
    head(aw.cell(5, 1 + i, h if h else None))
aw.merge_cells("A5:C5")
for k, (lab, src) in enumerate([("총자산", T_ROW), ("순자산", N_ROW)]):
    r = 6 + k
    body(aw.cell(r, 1, lab), bold=True); aw.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    body(aw.cell(r, 4, f"=$D${src}"), WON)
    body(aw.cell(r, 5, f'=IF($G$4=0,0,INDEX({rng(src)},$G$4))'), WON, bold=True)
    body(aw.cell(r, 6, f'=IF(OR($G$4<2,D{r}=0),"",E{r}-D{r})'), WON)
    body(aw.cell(r, 7, f'=IF(OR($G$4<2,D{r}=0),"",(E{r}-D{r})/ABS(D{r}))'), PCT, bold=True, color=ACC)
aw["H5"] = '=IF(AND($E$4>0,$G$4<$E$4),$E$4&"월 자산 미입력 → "&$G$4&"월 기준으로 표시","")'
aw["H5"].font = f(False, 9, "D97706")
aw["H6"] = "매일 오늘 날짜 기준으로 자동 갱신 · 1월 값이 없거나 2월 이후 입력이 없으면 비워 둡니다"; aw["H6"].font = f(False, 9, SUB)

# 그래프: 요약/중분류 표를 직접 참조 (입력 없는 달은 막대가 비어 보임)
cats = Reference(aw, min_col=MC, max_col=MC + 11, min_row=HDR)
lc = BarChart(); lc.type = "col"; lc.grouping = "clustered"
lc.title = "총자산 · 순자산 · 부채 추이"; lc.y_axis.numFmt = "#,##0"
for i, (lab, r) in enumerate([("총자산", S0 + 3), ("순자산", S0 + 5), ("부채", S0 + 4)]):
    lc.add_data(Reference(aw, min_col=MC, max_col=MC + 11, min_row=r), from_rows=True, titles_from_data=False)
    lc.series[i].tx = SeriesLabel(v=lab)
for s_, c_ in zip(lc.series, (C_IN, C_SV, C_EX)): paint(s_, c_)
lc.gapWidth = 60; clean(lc)
lc.set_categories(cats)
lc.y_axis.delete = False; lc.x_axis.delete = False
lc.height = 9; lc.width = 20
aw.add_chart(lc, f"Q{HDR}")

aw.column_dimensions["A"].width = 12; aw.column_dimensions["B"].width = 10; aw.column_dimensions["C"].width = 16
for m in range(12): aw.column_dimensions[L(MC + m)].width = 15
aw.column_dimensions[L(MC + 12)].width = 14; aw.column_dimensions[L(MC + 13)].width = 9
aw.freeze_panes = f"D{A0}"

# ── 예시 데이터 채우기 (DEMO json이 있을 때만) ──
if DJ:
    for k, a in enumerate(DJ["assets"][:ASSET_N]):
        for m in range(12):
            if a["v"][m] is not None: aw.cell(A0 + k, MC + m).value = a["v"][m]
        if a["mid"] in ("투자", "퇴직금", "코인"):   # 원금 예시: 1월 값, 2월은 더 넣은 달만, 3월은 비움(지난달 값 사용)
            base = round((a["v"][0] or 0) * 0.78, -5)
            aw.cell(PR0 + k, MC).value = base
            if a["small"].endswith("1"): aw.cell(PR0 + k, MC + 1).value = base + 1000000
    names = [b for _, b in BUDGET]
    for m in range(1, 13):
        ws = wb[f"{m}월"]
        for i, it in enumerate(DJ["budget"].get(str(m), [])):
            if it["name"] in names:
                r = T0 + names.index(it["name"])
                bud = it.get("bud") or {"관리비": 240000, "통신": 130000, "할부금": 300000, "초과금": 300000, "의료비": 100000, "기타": 300000}.get(it["name"]) if m <= 3 else it.get("bud")
                if bud: ws.cell(r, 5).value = bud
                if m == 3 and it["name"] == "기타": ws.cell(r, 4).value = "어머니 생신 선물"
                if it.get("memo"): ws.cell(r, 4).value = it["memo"]
        for i, t in enumerate(sorted(DJ["tx"].get(str(m), []), key=lambda t: t["d"])[:TX_FMT]):
            row = [t["d"], t["kind"], t["name"], t.get("sub") or None, None if t.get("skip") else t["amt"], t.get("pay") or None, t.get("memo") or None, t["id"]]
            for j, v in enumerate(row): ws.cell(TX0 + i, RC + j).value = v
        for i, rp in enumerate(DJ["reps"].get(str(m), [])[:REP_CAP]):
            row = [rp["day"], rp["kind"], rp["name"], rp.get("sub") or None, rp.get("amt"), rp.get("pay") or None, rp.get("memo") or None]
            for j, v in enumerate(row): ws.cell(REP_H0 + 1 + i, RC + j).value = v

# ───────────────── 사용방법 ─────────────────
import os
from openpyxl.drawing.image import Image as XLImage
gw = wb.create_sheet("사용방법")
gw.sheet_view.showGridLines = False
BR = "4A5FC1"; BRS = "E6E9F7"; WARN = "FFF4E5"; WARNT = "B45309"; GRAY = "F7F7F5"
for col, w in zip("ABCDEF", [3, 10, 27, 96, 3, 3]): gw.column_dimensions[col].width = w
fill = lambda c: PatternFill("solid", fgColor=c)
def band(r, text, sub=None):   # 구역 제목 띠
    for col in range(2, 5): gw.cell(r, col).fill = fill(BR)
    c = gw.cell(r, 2, "  " + text); c.font = Font(name=FONT, bold=True, size=13, color="FFFFFF"); c.alignment = Alignment(vertical="center")
    if sub: s_ = gw.cell(r, 4, sub); s_.font = Font(name=FONT, size=10, color="E6E9F7"); s_.alignment = Alignment(horizontal="right", vertical="center")
    gw.row_dimensions[r].height = 30
def item(r, no, label, desc, warn=False, h=24):
    bg = WARN if warn else (GRAY if r % 2 == 0 else "FFFFFF")
    for col in range(2, 5): gw.cell(r, col).fill = fill(bg); gw.cell(r, col).border = Border(bottom=Side(style="thin", color="E5E7EB"))
    n = gw.cell(r, 2, no); n.font = Font(name=FONT, bold=True, size=11, color=WARNT if warn else BR); n.alignment = Alignment(horizontal="center", vertical="center")
    l = gw.cell(r, 3, label); l.font = Font(name=FONT, bold=True, size=11, color=WARNT if warn else INK); l.alignment = Alignment(vertical="center")
    d = gw.cell(r, 4, desc); d.font = Font(name=FONT, size=10.5, color=INK); d.alignment = Alignment(wrap_text=True, vertical="center")
    gw.row_dimensions[r].height = max(h, 36 if len(desc) > 62 else 0)
# 머리
gw.row_dimensions[2].height = 30; gw.row_dimensions[3].height = 22; gw.row_dimensions[4].height = 10
t = gw.cell(2, 2, "가계부 · 자산관리 시트 사용방법"); t.font = Font(name=FONT, bold=True, size=20, color=INK)
st_ = gw.cell(3, 2, "노란 칸만 적으면 요약·달력·그래프·수익률은 자동으로 계산돼요. 회색 칸은 자동으로 채워지니 고치지 마세요."); st_.font = Font(name=FONT, size=10.5, color=SUB)
r = 6
def sect(title_, rows, sub=None, h=24):
    global r
    band(r, title_, sub); r += 1
    for row in rows:
        no, lab, desc = row[:3]; warn = len(row) > 3 and row[3]
        item(r, no, lab, desc, warn=warn, h=h); r += 1
    r += 1
sect("처음 시작하기", [
    ("1", "기준 연도 확인", "'설정' 시트 맨 위 '기준 연도'를 올해로 적어요. 모든 시트의 제목과 달력이 이 연도로 바뀌어요."),
    ("2", "가계부 항목 정리", "'설정' 시트 '가계부 항목' 표에서 쓰지 않는 항목은 비우고, 필요한 항목은 맨 아래 빈 줄에 적어요."),
    ("3", "내 자산 적기", "'자산관리' 시트 위 표에 계좌·부동산·대출을 한 줄씩 적고, 1월 말 잔액부터 적어요."),
    ("4", "거래 적기 시작", "이번 달 'N월' 시트 오른쪽 '거래 내역'에 쓴 돈과 들어온 돈을 적어요."),
], "4단계")
sect("시트 구성", [
    ("·", "사용방법", "지금 보고 있는 안내 시트예요."),
    ("·", "월별추이", "1~12월 수입·지출·저축이 자동으로 모여요. 적을 칸은 없어요."),
    ("·", "자산관리", "매월 말 잔액을 적어요. 맨 아래 '투자 원금' 표에 원금을 적으면 수익률이 나와요."),
    ("·", "1월 ~ 12월", "달마다 거래를 적어요. 요약·달력·항목별 합계가 자동으로 계산돼요."),
    ("·", "설정", "기준 연도와 가계부 항목(구분·항목·세부분류)을 관리해요."),
])
sect("가계부 쓰기", [
    ("1", "거래 적기", "'N월' 시트 오른쪽 '거래 내역'에 일·구분·항목·금액을 적어요. 결제수단·메모는 적고 싶을 때만 적어요."),
    ("2", "반복 거래", "월세·통신비처럼 매달 나가는 돈은 '반복 거래'에 적어 두면 한눈에 볼 수 있어요. 앱을 쓰면 그 날짜에 거래로 넣어 줘요."),
    ("3", "월 예산 · 메모", "'N월' 시트 '항목별 합계' 표의 월 예산·메모 칸에 달마다 적어요. 맨 위 요약에 예산 남은 금액이 보여요."),
    ("4", "저축", "적금·투자 이체는 '저축' 구분으로 적어요. 남은 돈 = 수입 − 지출 − 저축이에요."),
    ("5", "결과 보기", "'N월' 시트 위쪽 요약·달력, '월별추이' 시트에서 한 해 흐름을 봐요."),
], "매일 · 매달")
sect("자산 관리하기", [
    ("1", "잔액 적기", "'자산관리' 시트에 매월 말 잔액을 적어요. 부채는 양수로 적어요 (예: 대출 잔액 300,000,000)."),
    ("2", "항목 추가", "위 표의 빈 줄에 대분류·중분류·소분류를 적으면 끝이에요. 행을 넣을 필요 없고, 아래 '투자 원금' 표에도 같은 줄이 생겨요."),
    ("3", "투자 원금", "증권사 앱의 '매입금액(투자원금)'을 매월 말 적어요. 빈 달은 지난달 값을 쓰니 돈을 넣거나 판 달에만 적어도 돼요."),
    ("4", "결과 보기", "요약 표에서 총자산·순자산·증감률을, '투자 원금' 표 오른쪽에서 항목별 수익·수익률을 봐요."),
], "매달 말")
sect("항목 관리하기", [
    ("·", "가계부 항목 추가", "'설정' 시트 가계부 항목 표의 맨 아래 빈 줄에 구분·항목을 적으면 1~12월 시트에 자동으로 들어가요."),
    ("·", "세부분류", "'설정' 시트 가계부 항목 표 C열에 쉼표로 적어요 (예: 식비, 카페, 장보기)."),
    ("·", "자산 항목 추가", "'자산관리' 위 표의 빈 줄에 적어요. 빈 줄이 모자라면 '▲' 줄 위에 행을 넣어요."),
])
sect("꼭 지켜 주세요", [
    ("!", "가계부 항목은 맨 아래에만", "표 중간에 끼우거나 지우면 월 예산·메모가 다른 항목 옆으로 밀려요.", True),
    ("!", "자산 표는 정렬하지 않기", "'자산관리' 위 표를 정렬하면 투자 원금이 다른 항목에 붙을 수 있어요.", True),
    ("!", "이름은 그대로", "시트 이름(1월~12월, 자산관리, 설정)과 머리글(구분, 대분류 등)은 바꾸지 마세요.", True),
])
# ── 앱과 연결하면 (추가 안내) ──
band(r, "앱과 연결하면 더 편해요", "머니머슬 · 무료 · 아이폰 · 갤럭시"); r += 1
gw.row_dimensions[r].height = 8; r += 1
ICON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon-180.png")
if not os.path.exists(ICON): ICON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icon-180.png")
im = XLImage(ICON); im.width = im.height = 54; gw.add_image(im, f"B{r}")
nm = gw.cell(r, 3, "머니머슬"); nm.font = Font(name=FONT, bold=True, size=14, color=INK); nm.alignment = Alignment(vertical="center")
ds = gw.cell(r, 4, "이 시트를 그대로 쓰는 가계부·자산관리 앱이에요. 휴대폰에서 적은 내용이 이 시트에 바로 저장돼요."); ds.font = Font(name=FONT, size=10.5, color=SUB); ds.alignment = Alignment(vertical="center", wrap_text=True)
gw.row_dimensions[r].height = 22; r += 1
gw.row_dimensions[r].height = 22; r += 2
for no, lab, desc in [("📒", "가계부", "달력에서 날짜를 누르고 거래를 넣어요. 예산·고정비 '냈어요' 체크, 월간·연간 레포트도 볼 수 있어요."),
                      ("👥", "공유", "배우자·가족과 같은 시트를 함께 써요. 한 사람이 적으면 다른 사람 휴대폰에도 바로 보여요."),
                      ("📈", "자산 · 목표 · 은퇴 설계", "순자산이 언제 목표에 닿을지, 은퇴 후 매달 얼마를 쓸 수 있는지 알려줘요."),
                      ("🔗", "연결 방법", "앱을 열고 '내 구글 시트'를 고른 뒤 '이미 쓰던 시트 고르기'로 이 파일을 골라요.")]:
    item(r, no, lab, desc); r += 1
gw.row_dimensions[r].height = 8; r += 1
def button(r, col, text, url):
    c = gw.cell(r, col, text); c.hyperlink = url
    c.font = Font(name=FONT, bold=True, size=11, color=BR); c.fill = fill(BRS); c.alignment = Alignment(horizontal="center", vertical="center")
    c.border = Border(top=Side(style="thin", color=BR), bottom=Side(style="thin", color=BR), left=Side(style="thin", color=BR), right=Side(style="thin", color=BR))
dl = gw.cell(r, 2, "받기"); dl.font = Font(name=FONT, bold=True, size=11, color=BR); dl.alignment = Alignment(horizontal="center", vertical="center")
button(r, 3, "App Store (아이폰) ›", "https://apps.apple.com/app/id6829369619"); gw.row_dimensions[r].height = 30; r += 1
gw.row_dimensions[r].height = 6; r += 1
button(r, 3, "Google Play (갤럭시) ›", "https://play.google.com/store/apps/details?id=com.alllever.asset")
n_ = gw.cell(r, 4, "  공식 앱은 이 두 스토어에서만 받을 수 있어요."); n_.font = Font(name=FONT, size=10, color=SUB); n_.alignment = Alignment(vertical="center")
gw.row_dimensions[r].height = 30; r += 2
sect("데이터와 보안", [
    ("·", "저장 위치", "가계부·자산 데이터는 내 구글 드라이브의 이 시트에만 있어요. 머니머슬 서버로 보내지 않아요."),
    ("·", "앱 권한", "앱은 내가 고르거나 앱에서 만든 시트만 볼 수 있어요. 드라이브의 다른 파일은 보지 않아요."),
])
r -= 1
item(r, "·", "문의", "앱 설정 › 문의하기, 또는 고객 지원 페이지 ›"); gw.cell(r, 4).hyperlink = "https://alllever.app/support.html"; gw.cell(r, 4).font = Font(name=FONT, size=10.5, color=BR, underline="single"); r += 1
gw.sheet_view.zoomScale = 110
gw.print_area = f'A1:E{r}'; gw.sheet_properties.pageSetUpPr.fitToPage = True; gw.page_setup.fitToWidth = 1; gw.page_setup.fitToHeight = 1

# 시트 순서: 설정, 월별추이, 자산관리, 1~12월
for ws_ in wb.worksheets:   # 인쇄·PDF: 가로 한 장 폭에 맞춤
    ws_.page_setup.orientation = "landscape"; ws_.sheet_properties.pageSetUpPr.fitToPage = True
    ws_.page_setup.fitToWidth = 1; ws_.page_setup.fitToHeight = 0
wb._sheets = [wb["사용방법"], wb["월별추이"], wb["자산관리"]] + [wb[f"{m}월"] for m in range(1, 13)] + [wb["설정"]]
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
print("rows", A0, A_END, S0, SUM_END)
