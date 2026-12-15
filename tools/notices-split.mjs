// 12/15 공지 파일 나누기: notices-v2.json(모든 글, 버전 조건 포함) → notices.json(1.0.65 이하 앱용)
// 1.0.65 이하 앱은 버전 조건(minVer·belowVer)을 몰라서 받은 글을 모두 보여 줘요.
// 그래서 notices.json에는 '갤럭시·아이폰 1.0.65에서 모두 보여도 되는 글'만 남겨요. 조건 칸은 지워요(예전 앱은 어차피 무시).
// 실행: node tools/notices-split.mjs <notices 브랜치 폴더>   (예: git worktree로 꺼낸 /tmp/nwt)
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2]; if (!dir){ console.error('사용법: node tools/notices-split.mjs <notices 브랜치 폴더>'); process.exit(1); }
const LEGACY = '1.0.65';
const ver = v => typeof v === 'string' && /^\d{1,4}(\.\d{1,4}){0,3}$/.test(v) ? v.split('.').map(Number) : null;
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++){ const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
const pick = (c, p) => typeof c === 'string' ? c : c?.[p];
// js/notice.js ntShow와 같은 규칙(웹 빼고)
const show = (x, p, v) => {
  if (x.minVer != null){ const m = ver(pick(x.minVer, p)); if (!m || cmp(v, m) < 0) return false; }
  if (x.belowVer != null){ const m = ver(pick(x.belowVer, p)); if (m && cmp(v, m) >= 0) return false; }
  return true;
};
const src = JSON.parse(readFileSync(`${dir}/notices-v2.json`, 'utf8'));
const items = Array.isArray(src.items) ? src.items : [];
const lv = ver(LEGACY);
const old = items.filter(x => show(x, 'android', lv) && show(x, 'ios', lv)).map(({minVer, belowVer, ...rest}) => rest);
writeFileSync(`${dir}/notices.json`, JSON.stringify({items: old}, null, 2) + '\n');
console.log(`notices-v2.json ${items.length}개 → notices.json ${old.length}개 (빠진 글: ${items.filter(x => !old.some(o => o.id === x.id)).map(x => x.id).join(', ') || '없음'})`);
