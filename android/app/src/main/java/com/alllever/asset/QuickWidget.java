package com.alllever.asset;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.SecureRandom;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

// 12/19 바로 기록 위젯: 자주 쓰는 지출 버튼 4개(중간), 예산 남은 돈 + 버튼 4개 + 직접 입력(큰).
// 누른 기록은 앱 전용 저장소의 대기열(wq.queue)에만 쌓고, 앱을 열면 앱이 가져가 시트에 넣어요(WidgetPlugin.take/ack).
// 위젯은 구글 로그인·시트·인터넷에 접속하지 않아요. 앱 잠금 중이면 앱이 버튼을 넘기지 않아 버튼이 없어요.
public abstract class QuickWidget extends AppWidgetProvider {
    abstract int layout();
    abstract boolean large();

    public static class Medium extends QuickWidget { int layout() { return R.layout.widget_quick; } boolean large() { return false; } }
    public static class Large extends QuickWidget { int layout() { return R.layout.widget_quick_large; } boolean large() { return true; } }

    static final String QK = "wq.queue", SK = "wq.st";
    static final int[] PLUS = {10000, 5000, 1000, 100};   // 12/19 사용자 결정: 가장 작은 단위 +100
    static final int[] BTN = {R.id.wq_b0, R.id.wq_b1, R.id.wq_b2, R.id.wq_b3};
    static final int[] BTN_T = {R.id.wq_b0_t, R.id.wq_b1_t, R.id.wq_b2_t, R.id.wq_b3_t};
    static final int[] BTN_S = {R.id.wq_b0_s, R.id.wq_b1_s, R.id.wq_b2_s, R.id.wq_b3_s};
    static final int[] PL = {R.id.wq_p0, R.id.wq_p1, R.id.wq_p2, R.id.wq_p3};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, build(c)); }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (QuickWidget w : new QuickWidget[]{new Medium(), new Large()}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, w.getClass()));
            for (int id : ids) m.updateAppWidget(id, w.build(c));
        }
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(WidgetPlugin.PREFS, Context.MODE_PRIVATE); }
    static JSONObject data(Context c) {
        try { return new JSONObject(prefs(c).getString(WidgetPlugin.KEY, "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    static JSONArray queue(Context c) {
        try { return new JSONArray(prefs(c).getString(QK, "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    static JSONObject state(Context c) {   // 금액 더하기는 10분, '기록했어요'는 4초 지나면 원래 화면
        try {
            JSONObject s = new JSONObject(prefs(c).getString(SK, ""));
            double age = System.currentTimeMillis() / 1000.0 - s.optDouble("at", 0);
            if ("add".equals(s.optString("m")) && age > 600) return null;
            if ("done".equals(s.optString("m")) && age > 4.5) return null;
            return s;
        } catch (Exception e) { return null; }
    }
    static String newId() {
        String a = "abcdefghijkmnpqrstuvwxyz23456789"; SecureRandom r = new SecureRandom(); StringBuilder b = new StringBuilder();
        for (int i = 0; i < 12; i++) b.append(a.charAt(r.nextInt(a.length())));
        return b.toString();
    }

    static String full(double n) { return NumberFormat.getIntegerInstance(Locale.KOREA).format(Math.round(n)) + "원"; }
    static String shortWon(double n) {   // 앱의 shortWon과 같은 모양
        long a = Math.abs(Math.round(n)); String s = n < 0 ? "-" : ""; NumberFormat f = NumberFormat.getIntegerInstance(Locale.KOREA);
        if (a >= 100000000L) { long e = a / 100000000L, m = Math.round((a % 100000000L) / 10000.0); if (m >= 10000) { e++; m = 0; }
            return s + f.format(e) + "억" + (m > 0 ? " " + f.format(m) + "만" : "") + "원"; }
        if (a >= 100000) return s + f.format(Math.round(a / 10000.0)) + "만원";
        if (a >= 10000) { double v = Math.round(a / 1000.0) / 10.0; return s + (v == Math.floor(v) ? String.valueOf((long) v) : String.valueOf(v)) + "만원"; }
        return s + f.format(a) + "원";
    }

    static PendingIntent act(Context c, String action, int extra, int code) {
        Intent i = new Intent(c, QuickReceiver.class);   // 우리 앱 리시버로만 (내보내지 않은 리시버)
        i.setAction(action); i.putExtra("v", extra);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent open(Context c, String uri, int code) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (uri != null) { i.setAction(Intent.ACTION_VIEW); i.setData(Uri.parse(uri)); }
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout());
        JSONObject d = data(c); JSONArray q = d.optJSONArray("q"); JSONObject st = state(c);
        boolean locked = d.optBoolean("locked"), empty = !locked && (d.optBoolean("empty") || q == null);
        v.setOnClickPendingIntent(R.id.wg_root, open(c, null, 30));
        // 아직 앱에 안 넣은 기록: 오늘 쓴 돈에 더하고 예산 남은 돈에서 빼요
        double pendToday = 0, pendAll = 0; JSONArray Q = queue(c); Calendar now = Calendar.getInstance(), t = Calendar.getInstance();
        for (int i = 0; i < Q.length(); i++) { JSONObject e = Q.optJSONObject(i); if (e == null) continue; double a = e.optDouble("a", 0); pendAll += a;
            t.setTimeInMillis((long) e.optDouble("t", 0)); if (t.get(Calendar.YEAR) == now.get(Calendar.YEAR) && t.get(Calendar.DAY_OF_YEAR) == now.get(Calendar.DAY_OF_YEAR)) pendToday += a; }
        String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        double today = (todayKey.equals(d.optString("day")) ? d.optDouble("tn", 0) : 0) + pendToday;
        boolean hasToday = d.has("tn");

        String mode = locked || empty ? "msg" : st != null ? st.optString("m") : "btn";
        v.setViewVisibility(R.id.wq_grid, "btn".equals(mode) && q.length() > 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.wq_panel, "add".equals(mode) ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.wq_done, "done".equals(mode) ? View.VISIBLE : View.GONE);
        boolean msg = "msg".equals(mode) || ("btn".equals(mode) && q.length() == 0);
        v.setViewVisibility(R.id.wg_msg, msg ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.wg_lock_icon, locked ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.wg_msg_text, locked ? "앱 잠금 중이라 금액을 가렸어요" : empty ? "앱을 열어 가계부를 연결하세요" : "버튼으로 쓸 지출 기록이 없어요");

        // 머리 줄
        boolean add = "add".equals(mode);
        v.setViewVisibility(R.id.wq_icon, add ? View.GONE : View.VISIBLE);
        if (add) {
            v.setTextViewText(R.id.wg_title, "‹ " + st.optString("l")); v.setTextColor(R.id.wg_title, c.getColor(R.color.wg_ink));
            v.setOnClickPendingIntent(R.id.wg_title, act(c, QuickReceiver.BACK, 0, 40));
            v.setTextViewText(R.id.wq_right, full(st.optDouble("a", 0))); v.setTextViewTextSize(R.id.wq_right, android.util.TypedValue.COMPLEX_UNIT_SP, 20);
        } else {
            v.setTextViewText(R.id.wg_title, large() && !locked && !empty ? d.optString("title") : "바로 기록"); v.setTextColor(R.id.wg_title, c.getColor(R.color.wg_sub));
            v.setOnClickPendingIntent(R.id.wg_title, open(c, null, 30));
            v.setTextViewTextSize(R.id.wq_right, android.util.TypedValue.COMPLEX_UNIT_SP, 13);
            v.setTextViewText(R.id.wq_right, !large() && !locked && !empty && hasToday ? "오늘 " + shortWon(today) : "");
        }

        if (large()) {   // 예산 남은 돈 · 오늘 쓴 돈
            boolean body = !locked && !empty;
            v.setViewVisibility(R.id.wg_body, body ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.wq_direct, body ? View.VISIBLE : View.GONE);
            if (body) {
                if (d.has("rn") && d.optDouble("bt", 0) > 0) {
                    double bt = d.optDouble("bt"), rem = d.optDouble("rn") - pendAll, used = Math.max(0, Math.min(1, (bt - rem) / bt));
                    v.setTextViewText(R.id.wg_big, shortWon(Math.abs(rem))); v.setTextViewText(R.id.wg_word, rem >= 0 ? "남음" : "넘음");
                    v.setTextColor(R.id.wg_word, c.getColor(rem < 0 ? R.color.wg_over : R.color.wg_sub));
                    v.setViewVisibility(R.id.wg_bar, View.VISIBLE); v.setProgressBar(R.id.wg_bar, 1000, (int) Math.round(used * 1000), false);
                    v.setTextViewText(R.id.wg_sub, "예산 " + shortWon(bt) + " 중 " + Math.round(used * 100) + "%");
                } else {
                    v.setTextViewText(R.id.wg_big, d.optString("big")); v.setTextViewText(R.id.wg_word, d.optString("word"));
                    v.setTextColor(R.id.wg_word, c.getColor(R.color.wg_sub)); v.setViewVisibility(R.id.wg_bar, View.GONE); v.setTextViewText(R.id.wg_sub, d.optString("subM"));
                }
                v.setViewVisibility(R.id.wg_today_box, hasToday ? View.VISIBLE : View.GONE);
                v.setTextViewText(R.id.wg_today, shortWon(today));
                v.setOnClickPendingIntent(R.id.wq_direct, open(c, "com.alllever.asset://add", 31));
            }
        }

        // 버튼 4개
        for (int i = 0; i < 4; i++) {
            JSONObject b = q != null ? q.optJSONObject(i) : null;
            v.setViewVisibility(BTN[i], b == null ? View.INVISIBLE : View.VISIBLE);
            if (b == null) continue;
            boolean fix = b.optInt("f") == 1 && b.optDouble("a", 0) > 0;
            v.setTextViewText(BTN_T[i], b.optString("l"));
            v.setTextViewText(BTN_S[i], fix ? full(b.optDouble("a")) : "금액 더하기");
            v.setContentDescription(BTN[i], b.optString("l") + (fix ? " " + full(b.optDouble("a")) + " 기록" : " 금액 더하기"));
            v.setOnClickPendingIntent(BTN[i], act(c, QuickReceiver.TAP, i, 50 + i));
        }
        // 금액 더하기 · 기록했어요
        for (int i = 0; i < 4; i++) v.setOnClickPendingIntent(PL[i], act(c, QuickReceiver.PLUS, PLUS[i], 60 + i));
        v.setOnClickPendingIntent(R.id.wq_clear, act(c, QuickReceiver.CLEAR, 0, 41));
        v.setOnClickPendingIntent(R.id.wq_save, act(c, QuickReceiver.SAVE, 0, 42));
        v.setOnClickPendingIntent(R.id.wq_done, act(c, QuickReceiver.UNDO, 0, 43));
        if (st != null && "done".equals(mode)) v.setTextViewText(R.id.wq_done_t, st.optString("l") + " " + full(st.optDouble("a", 0)) + " 기록했어요");
        return v;
    }
}
