package com.alllever.asset;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 12/26 카드사 결제 알림 읽기 규칙. 안드로이드 기능은 쓰지 않아서 따로 시험할 수 있어요(tools/qa/pay-parser-test).
// 알림 글자 형식은 카드사가 공개하지 않아 공개된 실제 문자·다른 개발자 예시(card-sms-formats.md)를 기준으로 만들었어요.
// 실제 알림으로 다시 확인해야 해요. 금액을 못 찾거나 결제가 아니면 null(그 알림은 버려요).
public final class PayParser {
    public static final class Pay { public long amt; public String merchant = ""; public String card = ""; public boolean cancel; }

    static final String[][] CARDS = {   // 알림 글자 속 카드사 이름 → 보여 줄 이름 (긴 것 먼저)
        {"KB국민", "KB국민카드"}, {"국민", "KB국민카드"}, {"신한", "신한카드"}, {"삼성", "삼성카드"}, {"현대", "현대카드"},
        {"롯데", "롯데카드"}, {"우리", "우리카드"}, {"하나", "하나카드"}, {"농협", "NH농협카드"}, {"NH", "NH농협카드"}, {"BC", "BC카드"}, {"비씨", "BC카드"}};
    static final Pattern WON = Pattern.compile("(\\d{1,3}(?:,\\d{3})+|\\d{1,9})\\s*원");
    static final Pattern FOREIGN = Pattern.compile("(USD|JPY|EUR|CNY|GBP|해외)");
    static final Pattern DATE = Pattern.compile("\\d{1,2}/\\d{1,2}\\s*\\d{1,2}:\\d{2}");
    static final Pattern NOPE = Pattern.compile("(거절|실패|한도초과|인증번호|광고|이벤트|혜택|청구|결제예정|납부|출금예정|명세서|포인트\\s*적립)");
    static final Pattern CARD_IN = Pattern.compile("(KB국민|국민|신한|삼성|현대|롯데|우리|하나|농협|NH|BC|비씨)\\s*(?:카드|BC)?\\s*\\(?\\d{0,4}\\)?\\s*(?:해외)?\\s*승인");

    public static Pay parse(String defCard, String title, String text) {
        String all = ((title == null ? "" : title) + "\n" + (text == null ? "" : text)).replace("[Web발신]", "").trim();
        if (all.length() > 600 || !(all.contains("승인") || all.contains("결제"))) return null;
        if (NOPE.matcher(all).find() || FOREIGN.matcher(all).find()) return null;   // 해외 결제는 1단계에서 빼요(원화 환산 필요)
        Pay p = new Pay();
        p.cancel = all.contains("취소");
        // 금액: '누적'·'잔액'·'한도' 바로 뒤 금액은 이번 결제가 아니에요
        Matcher m = WON.matcher(all);
        while (m.find()) {
            String before = all.substring(Math.max(0, m.start() - 6), m.start());
            if (before.contains("누적") || before.contains("잔액") || before.contains("한도") || before.contains("잔여")) continue;
            try { p.amt = Long.parseLong(m.group(1).replace(",", "")); } catch (NumberFormatException e) { return null; }
            break;
        }
        if (p.amt <= 0 || p.amt > 100000000L) return null;
        // 카드사: '○○카드(1234)승인'처럼 승인 바로 앞에 붙은 이름을 먼저, 없으면 앱의 카드사
        Matcher c = CARD_IN.matcher(all);
        p.card = c.find() ? cardName(c.group(1)) : (defCard == null ? "" : defCard);
        p.merchant = merchant(all);
        return p;
    }

    static String cardName(String k) { for (String[] x : CARDS) if (x[0].equals(k)) return x[1]; return k + "카드"; }

    // 가게: 날짜·시각 바로 뒤 글자 → 없으면 금액·승인·누적·이름이 없는 줄 중 마지막
    static String merchant(String all) {
        Matcher d = DATE.matcher(all);
        if (d.find()) {   // 날짜 뒤 같은 줄, 없으면 바로 다음 줄(12/26 우리카드 알림톡: 날짜 다음 줄이 가게)
            String[] rest = all.substring(d.end()).split("\n");
            for (int i = 0; i < rest.length && i < 2; i++) { String v = clean(rest[i]); if (!v.isEmpty()) return v; }
        }
        String best = "";
        for (String line : all.split("\n")) {
            String l = line.trim();
            if (l.isEmpty() || WON.matcher(l).find() || l.contains("승인") || l.contains("누적") || l.contains("일시불") || l.contains("개월")
                || l.endsWith("님") || l.contains("*") || DATE.matcher(l).find() || l.matches(".*(카드|페이|Pay)\\s*$")
                || l.matches(".*(KB국민|국민|신한|삼성|현대|롯데|우리|하나|농협|NH|BC|비씨)\\s*\\(?\\d{3,4}\\)?.*")) continue;   // 가린 이름(홍*동)·카드 끝자리 줄은 가게가 아니에요
            best = l;
        }
        return clean(best);
    }
    static String clean(String s) {
        String v = s.replaceAll("누적.*$", "").replaceAll("(잔액|잔여).*$", "").replaceAll("[\\p{Cntrl}]", "").trim();
        return v.length() > 30 ? v.substring(0, 30) : v;
    }
}
