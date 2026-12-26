/* 12/26 카드사 결제 알림 읽기 규칙 (아이폰용) — 안드로이드 PayParser.java와 같은 규칙이에요. 한쪽을 고치면 다른 쪽도 같이 고쳐요.
   아이폰 앱은 단축어가 넘긴 알림 글자를 이 파일로 읽어요(PayAuto.swift가 JavaScriptCore로 실행, 화면은 안 씀).
   점검: node tools/qa/pay-parser/parse-test.js (안드로이드와 같은 시험 문장) */
var PAY_PARSE = (function(){
  var CARDS = [['KB국민', 'KB국민카드'], ['국민', 'KB국민카드'], ['신한', '신한카드'], ['삼성', '삼성카드'], ['현대', '현대카드'],
    ['롯데', '롯데카드'], ['우리', '우리카드'], ['하나', '하나카드'], ['농협', 'NH농협카드'], ['NH', 'NH농협카드'], ['BC', 'BC카드'], ['비씨', 'BC카드']];
  var WON = /(\d{1,3}(?:,\d{3})+|\d{1,9})\s*원/g;
  var FOREIGN = /(USD|JPY|EUR|CNY|GBP|해외)/;
  var DATE = /\d{1,2}\/\d{1,2}\s*\d{1,2}:\d{2}/;
  var NOPE = /(거절|실패|한도초과|인증번호|광고|이벤트|혜택|청구|결제예정|납부|출금예정|명세서|포인트\s*적립)/;
  var CARD_IN = /(KB국민|국민|신한|삼성|현대|롯데|우리|하나|농협|NH|BC|비씨)\s*(?:카드|BC)?\s*\(?\d{0,4}\)?\s*(?:해외)?\s*승인/;
  var CARD_LINE = /(KB국민|국민|신한|삼성|현대|롯데|우리|하나|농협|NH|BC|비씨)\s*\(?\d{3,4}\)?/;
  function cardName(k){ for (var i = 0; i < CARDS.length; i++) if (CARDS[i][0] === k) return CARDS[i][1]; return k + '카드'; }
  function clean(s){ var v = String(s).replace(/누적.*$/, '').replace(/(잔액|잔여).*$/, '').replace(/[\x00-\x1F\x7F]/g, '').trim(); return v.length > 30 ? v.slice(0, 30) : v; }
  function merchant(all){
    var d = DATE.exec(all);
    if (d){   // 날짜 뒤 같은 줄, 없으면 바로 다음 줄(12/26 우리카드 알림톡: 날짜 다음 줄이 가게)
      var rest = all.slice(d.index + d[0].length).split('\n');
      for (var j = 0; j < rest.length && j < 2; j++){ var v = clean(rest[j]); if (v) return v; }
    }
    var best = '', lines = all.split('\n');
    for (var i = 0; i < lines.length; i++){
      var l = lines[i].trim();
      if (!l || /(\d{1,3}(?:,\d{3})+|\d{1,9})\s*원/.test(l) || l.indexOf('승인') >= 0 || l.indexOf('누적') >= 0 || l.indexOf('일시불') >= 0 || l.indexOf('개월') >= 0
        || /님$/.test(l) || l.indexOf('*') >= 0 || DATE.test(l) || /(카드|페이|Pay)\s*$/.test(l) || CARD_LINE.test(l)) continue;   // 가린 이름(홍*동)·카드 끝자리 줄은 가게가 아니에요
      best = l;
    }
    return clean(best);
  }
  // 결제가 아니거나 금액을 못 찾으면 null
  return function(defCard, title, text){
    var all = ((title || '') + '\n' + (text || '')).replace(/\[Web발신\]/g, '').trim();
    if (all.length > 600 || !(all.indexOf('승인') >= 0 || all.indexOf('결제') >= 0)) return null;
    if (NOPE.test(all) || FOREIGN.test(all)) return null;   // 해외 결제는 1단계에서 빼요(원화 환산 필요)
    var p = {amt: 0, merchant: '', card: '', cancel: all.indexOf('취소') >= 0}, m;
    WON.lastIndex = 0;
    while ((m = WON.exec(all))){
      var before = all.slice(Math.max(0, m.index - 6), m.index);
      if (/누적|잔액|한도|잔여/.test(before)) continue;   // '누적'·'잔액'·'한도' 바로 뒤 금액은 이번 결제가 아니에요
      p.amt = parseInt(m[1].replace(/,/g, ''), 10); break;
    }
    if (!(p.amt > 0 && p.amt <= 100000000)) return null;
    var c = CARD_IN.exec(all);
    p.card = c ? cardName(c[1]) : (defCard || '');
    p.merchant = merchant(all);
    return p;
  };
})();
