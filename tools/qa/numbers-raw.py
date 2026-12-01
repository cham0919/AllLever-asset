# 화면 숫자 점검(numbers-checks.js)용: 엑셀 파일을 앱과 다른 방법(openpyxl)으로 읽어 원본 값만 JSON으로 내보내요.
# 앱의 엑셀 읽기(parseWorkbook)를 쓰지 않아야 앱이 잘못 읽었을 때도 잡아낼 수 있어요.
# 사용: python3 tools/qa/numbers-raw.py demo.xlsx demo2025.xlsx  → 표준 출력에 JSON
import sys, json, re
from openpyxl import load_workbook

def num(v):
    if v is None or v == '': return None
    if isinstance(v, (int, float)): return v
    s = re.sub(r'[,\s원]', '', str(v))
    try: return float(s)
    except ValueError: return None

def read(path):
    wb = load_workbook(path, data_only=True)
    st = wb['설정']; year = None
    for row in st.iter_rows(values_only=True):
        for i, c in enumerate(row):
            if c == '기준 연도' and i + 1 < len(row): year = int(row[i + 1])
    out = {'year': year, 'months': {}, 'assets': []}
    for m in range(1, 13):
        ws = wb[f'{m}월']; rows = list(ws.iter_rows(values_only=True))
        h = next((i for i, r in enumerate(rows) if r and r[0] == '구분(1차)'), None)
        if h is None: continue
        hdr = list(rows[h]); cid = hdr.index('ID') if 'ID' in hdr else None   # 거래 내역 칸이 없으면 옛 양식(항목별 월 합계만)
        cbud = hdr.index('월 예산') if '월 예산' in hdr else None
        tx, items = ([] if cid is not None else None), []
        for r in rows[h + 1:]:
            if r[0] and str(r[0]).startswith('▲'): break
            if r[0] in ('수입', '고정비', '변동비', '저축'): items.append({'kind': r[0], 'name': str(r[1]), 'amt': num(r[2]), 'bud': num(r[cbud]) if cbud is not None else None})
        if cid is None:
            out['months'][m] = {'tx': None, 'items': items}; continue
        c0 = cid - 7   # 일 구분 항목 세부분류 금액 결제수단 메모 ID
        for r in rows[h + 1:]:
            if len(r) <= cid: continue
            d, k, n, sub, amt, idv = r[c0], r[c0 + 1], r[c0 + 2], r[c0 + 3], num(r[c0 + 4]), r[cid]
            if isinstance(d, (int, float)) and k in ('수입', '고정비', '변동비', '저축') and amt is not None:
                tx.append({'d': int(d), 'kind': k, 'name': str(n), 'sub': str(sub or ''), 'amt': amt, 'id': str(idv or ''), 'memo': str(r[c0 + 6] or '')})
        out['months'][m] = {'tx': tx, 'items': items}
    ws = wb['자산관리']; rows = list(ws.iter_rows(values_only=True))
    h = next(i for i, r in enumerate(rows) if r and r[0] == '대분류')
    for r in rows[h + 1:]:
        if r[0] and str(r[0]).startswith('▲'): break
        if r[0] in ('유동자산', '비유동자산', '부채'): out['assets'].append({'big': r[0], 'mid': str(r[1]), 'small': str(r[2]), 'v': [num(x) for x in r[3:15]], 'p': None})
    # 투자 원금 표(양식 2): 같은 순서·이름
    t = next((i for i, r in enumerate(rows) if r and r[0] == '투자 원금'), None)
    if t is not None:
        ph = next(i for i in range(t + 1, len(rows)) if rows[i] and rows[i][0] == '대분류')
        k = 0
        for r in rows[ph + 1:]:
            if r[0] and str(r[0]).startswith('▲'): break
            if k < len(out['assets']):
                ps = [num(x) for x in r[3:15]]
                if any(x is not None for x in ps): out['assets'][k]['p'] = ps
            k += 1
    return out

print(json.dumps([read(p) for p in sys.argv[1:]], ensure_ascii=False))
