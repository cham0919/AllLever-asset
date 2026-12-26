package com.alllever.asset;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;

// 12/26 결제 알림 읽기(갤럭시). 사용자가 설정에서 알림 접근을 허용하고, 앱에서 고른 카드사 앱 알림만 읽어요.
// 고른 앱이 아니거나 결제 알림이 아니면 아무것도 저장하지 않고 바로 버려요. 읽은 내용은 기기 밖으로 보내지 않아요.
public class PayListenerService extends NotificationListenerService {
    // 카드사 앱(패키지 이름은 결제대행사 개발 문서에서 확인한 것만) → 알림에 카드사 이름이 없을 때 쓸 이름
    static final String[][] APPS = {
        {"com.shcard.smartpay", "신한카드"}, {"com.kbcard.cxh.appcard", "KB국민카드"}, {"kr.co.samsungcard.mpocket", "삼성카드"},
        {"net.ib.android.smcard", "삼성카드"}, {"com.hyundaicard.appcard", "현대카드"}, {"nh.smart.nhallonepay", "NH농협카드"},
        {"com.kakao.talk", ""}, {"viva.republica.toss", ""}};

    static String defCard(String pkg) { for (String[] a : APPS) if (a[0].equals(pkg)) return a[1]; return null; }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName(); String def = defCard(pkg);
            if (def == null || getPackageName().equals(pkg)) return;
            JSONObject cf = PayStore.conf(this); if (!cf.optBoolean("on")) return;
            JSONArray apps = cf.optJSONArray("apps"); boolean picked = false;
            for (int i = 0; apps != null && i < apps.length(); i++) if (pkg.equals(apps.optString(i))) picked = true;
            if (!picked) return;
            Bundle ex = sbn.getNotification().extras;
            CharSequence t = ex.getCharSequence(Notification.EXTRA_TITLE), x = ex.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (x == null) x = ex.getCharSequence(Notification.EXTRA_TEXT);
            String title = t == null ? "" : t.toString(), text = x == null ? "" : x.toString();
            // 카카오톡은 카드사 알림톡만(보낸 이름에 '카드'가 있는 것), 개인 대화는 읽지 않아요
            if (pkg.equals("com.kakao.talk") && !(title.contains("카드") && (text.contains("승인") || text.contains("결제")))) return;
            PayParser.Pay pay = PayParser.parse(def, title, text);
            if (pay == null) return;
            JSONObject e = PayStore.add(this, pay);
            if (e != null) PayStore.notifyPay(this, e);
        } catch (Exception ignored) {}
    }
}
