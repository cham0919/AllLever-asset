// 코드 구조 규칙 점검(몇 초, 브라우저 없음) — ARCHITECTURE.md 8장 '코드 구조 규칙'
//  1) 시트 양식(Sheets API 주소·시트 범위 'XX'!A1)은 시트 양식 층(sheet-read·sheet-write·sheetup)에만
//  2) 데이터 출처는 S.isGoogle 등으로: S.meta.source를 직접 비교하지 않기 (state.js만)
//  3) 공유 기록 LS 키(sjoinedf·smates·pshare)는 state.js의 Share로만
//  4) 세법 숫자는 세법 대장(js/rules.js ← tools/rules)에서: 은퇴·목표 화면 문구는 TX.이름, 계산은 R()/TXN (직접 쓴 세법 숫자 금지)
//  5) 계정 삭제 때 지우는 키 목록(ACCOUNT_KEYS)에 공유·저장 대기 키가 들어 있는지
'use strict';
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', '..', 'js');
const SHEET_LAYER = ['sheet-read.js', 'sheet-write.js', 'sheetup.js'];
const GEN = ['rules.js', 'rtx-css.js', 'rtx-report.js', 'rtx-xlsx.js'];
const bad = [];
for (const f of fs.readdirSync(JS).filter(f => f.endsWith('.js') && !GEN.includes(f))){
  const lines = fs.readFileSync(path.join(JS, f), 'utf8').split('\n');
  lines.forEach((l, i) => {
    const at = `${f}:${i + 1}`, code = l.replace(/\/\/.*$/, '');
    if (!SHEET_LAYER.includes(f) && /sheets\.googleapis\.com|'[^'\n]{1,12}'!\$?[A-Z]{1,2}\$?\d/.test(code)) bad.push(`${at} 시트 양식은 시트 양식 층에서만: ${l.trim().slice(0, 90)}`);
    if (f !== 'state.js' && /S\.meta\??\.source\s*[!=]==/.test(code)) bad.push(`${at} S.meta.source 비교 대신 S.isGoogle·S.isLocal·S.isDemo·S.source: ${l.trim().slice(0, 90)}`);
    if (f !== 'state.js' && /LS\.(get|set|del)\('(sjoinedf|smates|pshare)'/.test(code)) bad.push(`${at} 공유 기록은 Share.*로: ${l.trim().slice(0, 90)}`);
  });
}
// 4) 세법 숫자: 화면 문구에 자주 쓰던 세법 숫자와, 계산 코드에 직접 적혀 있던 숫자가 다시 생기면 실패
const TAX_TEXT = /900만원|1,500만원|1,800만원|13\.2%|16\.5%|15\.4%|250만원|22%|9\.9%|3\.3~5\.5%|6\.6~49\.5%|1,000만원|2,000만원|41만~659만원|119만~149만원|200만원\(서민형/;
const TAX_FILES = f => /^(retire|rtx-|retireui|views-analysis)/.test(f) && !['rtx-css.js', 'rtx-xlsx.js'].includes(f);
const ENGINE_NUM = /\b(33e6|70e6|120e6|740000|660000|9e8|6e8|3e8|1\.485|1\.29|0\.004|2e7|9e6|15e6|0\.154)\b|\* 0\.15\b|- 0\.154/;
for (const f of fs.readdirSync(JS).filter(TAX_FILES)){
  fs.readFileSync(path.join(JS, f), 'utf8').split('\n').forEach((l, i) => { const code = l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '');
    if (TAX_TEXT.test(code)) bad.push(`${f}:${i + 1} 문구 속 세법 숫자는 \${TX.이름}으로(js/tax-text.js): ${code.trim().match(TAX_TEXT)[0]}`);
    if (f !== 'rtx-dev.js' && ENGINE_NUM.test(code)) bad.push(`${f}:${i + 1} 계산 속 세법 숫자는 세법 대장(R('…')·TXN)에서: ${code.trim().match(ENGINE_NUM)[0]}`); });
}
if (/0\.154|0\.14\b/.test(fs.readFileSync(path.join(JS, 'core.js'), 'utf8').replace(/\/\/.*$/gm, ''))) bad.push('core.js 배당소득세는 TXN.divDom으로');
const st = fs.readFileSync(path.join(JS, 'state.js'), 'utf8');
for (const k of ['queue', 'sjoinedf', 'smates', 'pshare', 'snames', 'mytag']) if (!new RegExp(`'${k}'`).test(st.split('const ACCOUNT_KEYS')[1] || '')) bad.push(`state.js ACCOUNT_KEYS에 '${k}'가 없어요`);
if (bad.length){ bad.forEach(b => console.log('✗ ' + b)); console.log(`\n${bad.length}개 문제`); process.exit(1); }
console.log('✓ 시트 양식은 시트 층에만 · 데이터 출처·공유 기록은 state.js 이름으로 · 세법 숫자는 대장에서(문구 TX·계산 R/TXN) · 계정 삭제 키 목록\n\n문제 없음');
