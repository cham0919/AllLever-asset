package com.alllever.asset;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.SecureRandom;
import java.text.NumberFormat;
import java.util.Locale;

// 12/26 결제 알림 자동 기록 — 기기 안 저장소와 우리 알림.
// 대기열(q): 앱에 아직 안 넣은 결제 {id, t, a, m(가게), c(카드), x(1=승인취소)}
// 뺀 것(del): 앱에 이미 넣은 뒤 알림에서 [빼기]를 누른 결제 id → 앱이 열리면 거래를 지워요
// 설정(conf): 앱이 넘겨줌 {on, apps:[패키지], lock, map:{가게: 항목 이름}}
// 모두 앱 전용 저장소(MODE_PRIVATE)에만 두고 밖으로 보내지 않아요.
final class PayStore {
    static final String PREFS = "moneymuscle_pay", Q = "q", DEL = "del", CONF = "conf", STASH = "stash", CH = "pay";
    static SharedPreferences p(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static JSONArray arr(Context c, String k) { try { return new JSONArray(p(c).getString(k, "[]")); } catch (Exception e) { return new JSONArray(); } }
    static JSONObject obj(Context c, String k) { try { return new JSONObject(p(c).getString(k, "{}")); } catch (Exception e) { return new JSONObject(); } }
    static void put(Context c, String k, Object v) { p(c).edit().putString(k, v.toString()).apply(); }
    static JSONObject conf(Context c) { return obj(c, CONF); }

    static String newId() {
        String a = "abcdefghijkmnpqrstuvwxyz23456789"; SecureRandom r = new SecureRandom(); StringBuilder b = new StringBuilder();
        for (int i = 0; i < 12; i++) b.append(a.charAt(r.nextInt(a.length())));
        return b.toString();
    }
    static String won(long n) { return NumberFormat.getIntegerInstance(Locale.KOREA).format(n) + "원"; }
    static int nid(String id) { return 70000 + (id.hashCode() & 0xFFFF); }

    // 새 결제를 대기열에 넣어요. 10분 안에 같은 카드·같은 금액이 이미 있으면(여러 알림으로 온 같은 결제) 넣지 않아요.
    // 승인취소는 아직 앱에 안 넣은 같은 결제를 지우고, 이미 넣었으면 취소로 남겨 앱이 지우게 해요.
    static synchronized JSONObject add(Context c, PayParser.Pay pay) {
        try {
            long now = System.currentTimeMillis(); JSONArray q = arr(c, Q);
            for (int i = q.length() - 1; i >= 0; i--) {
                JSONObject e = q.getJSONObject(i);
                boolean same = e.optLong("a") == pay.amt && e.optString("c").equals(pay.card) && now - e.optLong("t") < 10 * 60 * 1000L;
                if (!same) continue;
                if ((e.optInt("x") == 1) == pay.cancel) return null;                                   // 같은 결제가 또 옴
                if (pay.cancel && e.optInt("x") == 0) { q.remove(i); put(c, Q, q); cancelNoti(c, e.optString("id")); return null; }   // 넣기 전 취소
            }
            JSONObject e = new JSONObject().put("id", newId()).put("t", now).put("a", pay.amt).put("m", pay.merchant).put("c", pay.card).put("x", pay.cancel ? 1 : 0);
            q.put(e); while (q.length() > 300) q.remove(0); put(c, Q, q);
            return e;
        } catch (Exception ex) { return null; }
    }

    static void channel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "결제 기록", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setShowBadge(false); nm.createNotificationChannel(ch);
        }
    }

    static PendingIntent act(Context c, String action, String id, int k) {
        Intent i = new Intent(c, PayReceiver.class); i.setAction(action); i.putExtra("id", id);
        return PendingIntent.getBroadcast(c, nid(id) * 4 + k, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent open(Context c, String uri, int code) {
        Intent i = new Intent(c, MainActivity.class); i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (uri != null) { i.setAction(Intent.ACTION_VIEW); i.setData(Uri.parse(uri)); }
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static Notification.Action button(Context c, String label, PendingIntent pi, boolean lock) {
        Notification.Action.Builder b = new Notification.Action.Builder(null, label, pi);
        if (lock && Build.VERSION.SDK_INT >= 31) b.setAuthenticationRequired(true);   // 앱 잠금 중이면 휴대폰 잠금을 풀어야 눌려요
        return b.build();
    }
    static Notification.Builder base(Context c, String id) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        return b.setSmallIcon(R.drawable.ic_stat_pay).setAutoCancel(true).setShowWhen(true).setContentIntent(open(c, null, nid(id)));
    }

    // 결제 직후 알림: "저녁 48,000원 기록했어요 / 외식 · 신한카드" + [그대로][나눠 냄][빼기] (12/26 결정: 모든 결제에 버튼)
    static void notifyPay(Context c, JSONObject e) {
        try {
            channel(c); JSONObject cf = conf(c); boolean lock = cf.optBoolean("lock");
            String id = e.optString("id"), m = e.optString("m"), card = e.optString("c"); long a = e.optLong("a");
            String cat = cf.optJSONObject("map") != null ? cf.optJSONObject("map").optString(m, "") : "";
            Notification.Builder b = base(c, id);
            if (e.optInt("x") == 1) {   // 이미 넣은 결제의 승인취소
                b.setContentTitle(lock ? "결제 취소 1건을 반영해요" : (m.isEmpty() ? "" : m + " ") + won(a) + " 취소를 반영해요");
            } else if (lock) {           // 12/26 결정: 앱 잠금 중이면 금액·가게를 가려요
                b.setContentTitle("결제 1건 기록했어요").setVisibility(Notification.VISIBILITY_PRIVATE);
            } else {
                if (cat.isEmpty()) b.setContentTitle((m.isEmpty() ? "결제" : m) + " " + won(a)).setContentText("항목 고르기" + (card.isEmpty() ? "" : " · " + card));   // 처음 보는 가게
                else b.setContentTitle((m.isEmpty() ? "결제" : m) + " " + won(a) + " 기록했어요").setContentText(cat + (card.isEmpty() ? "" : " · " + card));
            }
            if (e.optInt("x") == 0) {
                b.addAction(button(c, "그대로", act(c, PayReceiver.KEEP, id, 0), lock));
                b.addAction(new Notification.Action.Builder(null, "나눠 냄", open(c, "com.alllever.asset://pay?split=" + id, nid(id) * 4 + 1)).build());
                b.addAction(button(c, "빼기", act(c, PayReceiver.DEL, id, 2), lock));
            }
            c.getSystemService(NotificationManager.class).notify(nid(id), b.build());
        } catch (Exception ignored) {}
    }
    static void notifyRemoved(Context c, String id, long a, String m) {
        channel(c); boolean lock = conf(c).optBoolean("lock");
        Notification.Builder b = base(c, id).setContentTitle(lock ? "결제 1건 뺐어요" : (m.isEmpty() ? "결제" : m) + " " + won(a) + " 뺐어요");
        b.addAction(button(c, "되돌리기", act(c, PayReceiver.UNDO, id, 3), lock));
        c.getSystemService(NotificationManager.class).notify(nid(id), b.build());
    }
    static void cancelNoti(Context c, String id) { try { c.getSystemService(NotificationManager.class).cancel(nid(id)); } catch (Exception ignored) {} }
}
