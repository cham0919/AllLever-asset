// 국내 종목 코드 → 한글 이름 파일 만들기 (12/18, GitHub Actions 'KRX names'가 하루 한 번 돌려요)
// 출처: 금융위원회 공공데이터(공공데이터포털) — KRX상장종목정보(주식) · 증권상품시세정보(ETF). 공공누리 1유형(출처표시)
// 인증키는 환경 변수 DATA_GO_KR_KEY로만 받아요(저장소·로그·결과 파일에 남기지 않아요).
// 단축코드: 주식은 'A000040'처럼 앞에 A, ETF는 '0000D0'처럼 영문이 섞여요. 시장 구분 KOSPI/KOSDAQ/KONEX(코넥스는 빼요). 한 번에 최대 10,000건
// 결과: out/krx-names.json = {at: '기준일 YYYYMMDD', src, n: {'005930': ['삼성전자', 'K'], ...}}  K 코스피 · Q 코스닥 · E ETF
import {mkdirSync, writeFileSync} from 'node:fs';
const KEY = process.env.DATA_GO_KR_KEY;
if (!KEY){ console.error('DATA_GO_KR_KEY가 없어요'); process.exit(1); }
const B = 'https://apis.data.go.kr/1160100';
// 주소: 활용자가이드(12/18 받은 V3) 기준. 예전 버전 주소는 V3가 안 될 때만 시도해요
const LISTED = [`${B}/GetKrxListedInfoService_V3/getItemInfo_V3`, `${B}/service/GetKrxListedInfoService/getItemInfo`];
const ETF = [`${B}/GetSecuritiesProductInfoService_V3/getETFPriceInfo_V3`, `${B}/service/GetSecuritiesProductInfoService/getETFPriceInfo`];
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const safe = s => String(s).replace(KEY, '***').replace(encodeURIComponent(KEY), '***');
async function page(url, q){
  const u = `${url}?serviceKey=${encodeURIComponent(KEY)}&resultType=json&${new URLSearchParams(q)}`;
  const r = await fetch(u, {signal: AbortSignal.timeout(30000)});
  const t = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status} ${safe(t).slice(0, 120)}`);
  let j; try { j = JSON.parse(t); } catch(e){ throw new Error('JSON 아님: ' + safe(t).slice(0, 120)); }
  const b = j?.response?.body, code = j?.response?.header?.resultCode;
  if (code && code !== '00') throw new Error(`resultCode ${code} ${j.response.header.resultMsg || ''}`);
  const it = b?.items?.item; return {items: Array.isArray(it) ? it : it ? [it] : [], total: +b?.totalCount || 0};
}
// 가장 최근 기준일(오늘부터 10일 전까지 거꾸로) 하루치를 모두 받아요
async function latest(urls, label){
  let err;
  for (const url of urls){
    try {
      for (let k = 0; k < 10; k++){
        const d = ymd(new Date(Date.now() + 9 * 3600e3 - k * 86400e3));
        const first = await page(url, {basDt: d, numOfRows: 5000, pageNo: 1});
        if (!first.total) continue;
        const all = [...first.items];
        for (let p = 2; all.length < first.total && p <= 20; p++) all.push(...(await page(url, {basDt: d, numOfRows: 5000, pageNo: p})).items);
        console.log(`${label}: ${url.replace(B, '')} 기준일 ${d} ${all.length}개`);
        return {d, items: all};
      }
      throw new Error('최근 10일 자료 없음');
    } catch(e){ err = e; console.log(`${label}: ${url.replace(B, '')} 실패 — ${safe(e.message)}`); }
  }
  throw new Error(`${label}: 받을 수 있는 주소가 없어요 (${safe(err?.message)})`);
}
const code6 = s => { s = String(s || '').trim().toUpperCase(); if (/^A[0-9A-Z]{6}$/.test(s)) s = s.slice(1); return /^[0-9][0-9A-Z]{5}$/.test(s) ? s : null; };
const nm = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
const n = {}; let at = '';
const L = await latest(LISTED, '상장종목');
for (const x of L.items){ const c = code6(x.srtnCd), mk = String(x.mrktCtg || '').toUpperCase(), name = nm(x.itmsNm);
  if (!c || !name) continue; if (mk === 'KOSPI') n[c] = [name, 'K']; else if (mk === 'KOSDAQ') n[c] = [name, 'Q']; }
at = L.d;
const E = await latest(ETF, 'ETF');
for (const x of E.items){ const c = code6(x.srtnCd), name = nm(x.itmsNm); if (c && name && !n[c]) n[c] = [name, 'E']; }
const cnt = Object.keys(n).length, by = t => Object.values(n).filter(v => v[1] === t).length;
console.log(`합계 ${cnt}개 (코스피 ${by('K')} · 코스닥 ${by('Q')} · ETF ${by('E')})`);
if (by('K') < 500 || by('Q') < 800 || by('E') < 300) { console.error('목록이 너무 적어요 — 올리지 않아요'); process.exit(1); }
mkdirSync('out', {recursive: true});
writeFileSync('out/krx-names.json', JSON.stringify({at, src: '금융위원회, 공공데이터포털(공공누리 제1유형)', n}));
