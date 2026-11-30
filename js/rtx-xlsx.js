// 생성 파일: tools/retire/mockups/xlsx-build.js 사본 (node tools/retire/app/make-setup.js가 함께 복사)
// 은퇴 설계 엑셀 만들기 — 브라우저(ExcelJS 전역)와 Node(require('exceljs')) 둘 다에서 쓴다.
// M: client가 만든 계산 결과 {cond, sum, years:[{age, year, phase, g:[주식,연금,현금], src:{...}, tax:{...}, net}]} (금액은 현재 물가, 원)
(function (root) {
  const MAN = 1e4;
  const C = {ink: 'FF1E2027', sub: 'FF62656C', line: 'FFE3E3DD', head: 'FF4A5FC1', headSoft: 'FFE6E9F7', zebra: 'FFF7F7F4',
    stock: 'FFF08A3C', pen: 'FF2A9D74', cash: 'FF8E9196', nps: 'FF7C5CFC', basic: 'FFA48CF5', rent: 'FF2F8FD8', work: 'FFC2779B', bad: 'FFD9363E', retire: 'FFFFF4D6'};
  const soft = argb => 'FF' + argb.slice(2).match(/../g).map(h => Math.round(255 - (255 - parseInt(h, 16)) * 0.18).toString(16).padStart(2, '0')).join('').toUpperCase();
  const fill = argb => ({type: 'pattern', pattern: 'solid', fgColor: {argb}});
  const thin = {style: 'thin', color: {argb: C.line}};
  const NUM = '#,##0;[Red]-#,##0;"–"';

  async function build(ExcelJS, M) {
    const wb = new ExcelJS.Workbook();
    wb.creator = '머니머슬'; wb.created = new Date();

    // 공통: 제목 줄, 머리글, 표
    function title(ws, t, sub, span) {
      ws.mergeCells(1, 1, 1, span); ws.getCell(1, 1).value = t;
      ws.getCell(1, 1).font = {size: 16, bold: true, color: {argb: C.ink}};
      ws.mergeCells(2, 1, 2, span); ws.getCell(2, 1).value = sub;
      ws.getCell(2, 1).font = {size: 10, color: {argb: C.sub}};
      ws.getRow(1).height = 26; ws.getRow(2).height = 18;
    }
    function table(ws, r0, cols, rows, opt = {}) {
      // 그룹 머리글(색 띠)
      if (opt.groups) {
        let c = 1;
        opt.groups.forEach(([name, n, color]) => {
          if (n > 1) ws.mergeCells(r0, c, r0, c + n - 1);
          const cell = ws.getCell(r0, c); cell.value = name;
          cell.font = {bold: true, size: 10, color: {argb: color ? 'FFFFFFFF' : C.sub}};
          cell.fill = fill(color || 'FFFFFFFF'); cell.alignment = {horizontal: 'center', vertical: 'middle'};
          c += n;
        });
        ws.getRow(r0).height = 20; r0++;
      }
      cols.forEach((col, i) => {
        const cell = ws.getCell(r0, i + 1); cell.value = col.h;
        cell.font = {bold: true, size: 10, color: {argb: col.color ? C.ink : C.sub}};
        cell.fill = fill(col.color ? soft(col.color) : C.headSoft);
        cell.alignment = {horizontal: i < (opt.left || 1) ? 'left' : 'right', vertical: 'middle', wrapText: true};
        cell.border = {bottom: {style: 'medium', color: {argb: col.color || C.head}}};
        ws.getColumn(i + 1).width = col.w || 12;
      });
      ws.getRow(r0).height = 30;
      rows.forEach((row, j) => {
        const r = r0 + 1 + j, ex = row._style || {};
        row.v.forEach((v, i) => {
          const cell = ws.getCell(r, i + 1); cell.value = v;
          const col = cols[i];
          if (typeof v === 'number') { cell.numFmt = col.fmt || NUM; cell.alignment = {horizontal: 'right'}; }
          cell.font = {size: 10, bold: !!(ex.bold || col.bold), color: {argb: ex.color || (col.neg ? C.bad : C.ink)}};
          cell.fill = fill(ex.fill || (j % 2 ? C.zebra : 'FFFFFFFF'));
          cell.border = {bottom: thin};
        });
        ws.getRow(r).height = 18;
      });
      ws.views = [{state: 'frozen', xSplit: opt.freezeX || 1, ySplit: r0}];
      return r0 + rows.length;
    }
    const m = v => Math.round(v / MAN);   // 만원

    // 1) 요약
    {
      const ws = wb.addWorksheet('요약', {properties: {tabColor: {argb: C.head}}});
      title(ws, '내 은퇴 계획', `만든 날 ${new Date().toLocaleDateString('ko-KR')} · 금액은 현재 물가 기준(만원) · 2026년 세법`, 3);
      ws.getColumn(1).width = 24; ws.getColumn(2).width = 18; ws.getColumn(3).width = 40;
      let r = 4;
      const sec = t => { ws.mergeCells(r, 1, r, 3); const c = ws.getCell(r, 1); c.value = t; c.font = {bold: true, size: 12, color: {argb: 'FFFFFFFF'}}; c.fill = fill(C.head); ws.getRow(r).height = 22; r++; };
      const kv = (k, v, note, hl) => { ws.getCell(r, 1).value = k; ws.getCell(r, 2).value = v; ws.getCell(r, 3).value = note || '';
        ws.getCell(r, 2).numFmt = typeof v === 'number' ? '#,##0"만원"' : '@'; ws.getCell(r, 2).alignment = {horizontal: 'right'};
        [1, 2, 3].forEach(i => { const c = ws.getCell(r, i); c.border = {bottom: thin}; c.font = {size: 11, bold: i === 2, color: {argb: i === 3 ? C.sub : C.ink}}; if (hl) c.fill = fill(C.headSoft); });
        r++; };
      sec('결과');
      kv('버티는 나이', M.sum.lastAge > 100 ? '100세 넘어서' : M.sum.lastAge + '세', '', true);
      kv(M.sum.retired ? '지금 자산' : '은퇴할 때 자산', m(M.sum.atL), '집 제외');
      kv('100세에 남는 돈', m(M.sum.left100), '세금 내기 전');
      kv('최대로 쓰면 한 달', m(M.sum.maxMonthly), '계획 나이까지 바닥나지 않는 가장 큰 금액', true);
      r++; sec('조건');
      M.cond.forEach(([k, v]) => kv(k, v));
    }

    // 2) 나이별 자산 흐름
    {
      const ws = wb.addWorksheet('나이별 자산', {properties: {tabColor: {argb: C.pen}}});
      title(ws, '나이별 자산 흐름', '그해 끝에 남은 자산(만원, 현재 물가). 노란 줄이 은퇴하는 해예요.', 8);
      const cols = [{h: '나이', w: 7}, {h: '연도', w: 8, fmt: '0'}, {h: '시기', w: 9},
        {h: '주식', w: 12, color: C.stock}, {h: '연금저축·IRP', w: 13, color: C.pen}, {h: 'ISA·현금', w: 12, color: C.cash},
        {h: '합계', w: 13, bold: true}, {h: '1년 변화', w: 12}];
      const rows = M.years.map((y, i) => { const t = y.g[0] + y.g[1] + y.g[2], p = i ? M.years[i - 1].g.reduce((a, b) => a + b, 0) : null;
        return {v: [y.age, y.year, y.phase === 'work' ? '모으기' : '은퇴 후', m(y.g[0]), m(y.g[1]), m(y.g[2]), m(t), p == null ? null : m(t - p)],
          _style: y.age === M.sum.retireAge ? {fill: C.retire, bold: true} : {}}; });
      const end = table(ws, 4, cols, rows, {left: 3, freezeX: 1, groups: [['', 3], ['계좌별 자산', 3, C.head], ['', 2]]});
      // 합계에 막대(데이터 막대), 1년 변화는 빨강/초록
      ws.addConditionalFormatting({ref: `G6:G${end}`, rules: [{type: 'dataBar', cfvo: [{type: 'min'}, {type: 'max'}], color: {argb: 'FF8FA0E6'}, gradient: false}]});
      ws.addConditionalFormatting({ref: `H6:H${end}`, rules: [
        {type: 'cellIs', operator: 'lessThan', formulae: ['0'], style: {font: {color: {argb: C.bad}}}},
        {type: 'cellIs', operator: 'greaterThan', formulae: ['0'], style: {font: {color: {argb: C.pen}}}}]});
    }

    // 3) 꺼내 쓰는 돈 (은퇴 후 해마다, 한 달 평균)
    {
      const ws = wb.addWorksheet('꺼내 쓰는 돈', {properties: {tabColor: {argb: C.stock}}});
      title(ws, '은퇴 후 생활비는 어디서 오나요', '한 달 기준(만원, 현재 물가). 꺼낸 돈에서 세금·건보료(그리고 남은 빚 갚기·다시 투자)를 빼면 손에 남는 돈이에요.', 15);
      const S = [['nps', '국민연금', C.nps], ['basic', '기초연금', C.basic], ['rent', '월세', C.rent], ['work', '은퇴 후 번 돈', C.work], ['pen', '연금저축·IRP', C.pen], ['div', '주식 배당', C.stock], ['sell', '주식 판 돈', C.stock], ['cash', 'ISA·현금', C.cash]];
      const used = S.filter(([k]) => M.years.some(y => y.src && y.src[k] >= MAN));
      // 결과 화면 '한 달 생활비'와 같은 등식: 꺼낸 돈 − 세금·건보료 − 남은 빚 갚기 − 다시 투자 = 손에 남는 돈
      const RT = M.years.filter(y => y.phase === 'retire').map(y => { const g = used.reduce((t, [k]) => t + (y.src[k] || 0), 0), tx = Object.values(y.tax).reduce((a, b) => a + b, 0),
        paid = Math.min(y.debt || 0, Math.max(0, g - tx)), net = Math.min(y.net, Math.max(0, g - tx - paid)), extra = Math.max(0, g - tx - paid - net); return {y, g, tx, paid, extra, net}; });
      const hasPaid = RT.some(r => r.paid >= MAN), hasExtra = RT.some(r => r.extra >= MAN);
      const cols = [{h: '나이', w: 7}, ...used.map(([, h, c]) => ({h, w: 11, color: c})), {h: '꺼낸 돈', w: 11, bold: true}, {h: '세금·건보료', w: 11, neg: true},
        ...(hasPaid ? [{h: '남은 빚 갚기', w: 11, neg: true}] : []), ...(hasExtra ? [{h: '다시 투자', w: 11, neg: true}] : []), {h: '손에 남는 돈', w: 12, bold: true}];
      const rows = RT.map(({y, g, tx, paid, extra, net}) => ({v: [y.age, ...used.map(([k]) => m(y.src[k])), m(g), -m(tx), ...(hasPaid ? [-m(paid)] : []), ...(hasExtra ? [-m(extra)] : []), m(net)]}));
      const end = table(ws, 4, cols, rows, {groups: [['', 1], ['생활비가 들어오는 곳', used.length, C.head], ['', cols.length - 1 - used.length]]});
      ws.addConditionalFormatting({ref: `${String.fromCharCode(65 + cols.length - 1)}6:${String.fromCharCode(65 + cols.length - 1)}${end}`, rules: [{type: 'dataBar', cfvo: [{type: 'num', value: 0}, {type: 'max'}], color: {argb: 'FF8FA0E6'}, gradient: false}]});
    }

    // 4) 세금·건보료
    {
      const ws = wb.addWorksheet('세금·건보료', {properties: {tabColor: {argb: C.bad}}});
      title(ws, '은퇴 후 내는 세금·건강보험료', '1년 기준(만원, 현재 물가).', 10);
      const TN = [['health', '건강보험료'], ['house', '재산세·종부세'], ['income', '종합소득세'], ['pensionAcct', '연금저축·IRP 세금'], ['stock', '해외주식 양도세'], ['foreignDivTax', '해외 배당 세금'], ['rent', '월세 소득세'], ['social', '일하는 동안 4대보험'], ['isa', 'ISA 세금']];
      const used = TN.filter(([k]) => M.years.some(y => y.tax && y.tax[k] >= MAN / 12));
      const cols = [{h: '나이', w: 7}, ...used.map(([, h]) => ({h, w: 12})), {h: '합계', w: 12, bold: true}];
      const rows = M.years.filter(y => y.phase === 'retire').map(y => ({v: [y.age, ...used.map(([k]) => m(y.tax[k] * 12)), m(Object.values(y.tax).reduce((a, b) => a + b, 0) * 12)]}));
      const tot = used.map(([k]) => M.years.filter(y => y.phase === 'retire').reduce((t, y) => t + y.tax[k] * 12, 0));
      rows.push({v: ['합계', ...tot.map(m), m(tot.reduce((a, b) => a + b, 0))], _style: {bold: true, fill: C.headSoft}});
      table(ws, 4, cols, rows);
    }
    return wb;
  }
  const api = {build};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RetireXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
