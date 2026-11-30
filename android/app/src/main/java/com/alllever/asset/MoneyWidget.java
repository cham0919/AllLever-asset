package com.alllever.asset;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

// 홈 화면 위젯: 작은 위젯(이번 달 예산)과 중간 위젯(가계부 + 오늘 쓴 돈 + 거래 추가 버튼)
// 숫자는 앱이 마지막으로 열렸을 때 넘긴 글자 그대로예요. 날짜가 바뀌었으면 '오늘 쓴 돈'은 0원으로 보여요.
public abstract class MoneyWidget extends AppWidgetProvider {
    abstract int layout();
    abstract boolean medium();

    public static class Small extends MoneyWidget { int layout() { return R.layout.widget_small; } boolean medium() { return false; } }
    public static class Medium extends MoneyWidget { int layout() { return R.layout.widget_medium; } boolean medium() { return true; } }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, build(c)); }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (MoneyWidget w : new MoneyWidget[]{new Small(), new Medium()}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, w.getClass()));
            for (int id : ids) m.updateAppWidget(id, w.build(c));
        }
    }

    private static PendingIntent open(Context c, String uri, int code) {
        Intent i = new Intent(c, MainActivity.class);   // 우리 앱 화면으로만 (다른 앱이 받지 않게 대상을 정해요)
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (uri != null) { i.setAction(Intent.ACTION_VIEW); i.setData(Uri.parse(uri)); }
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout());
        JSONObject d;
        try { d = new JSONObject(c.getSharedPreferences(WidgetPlugin.PREFS, Context.MODE_PRIVATE).getString(WidgetPlugin.KEY, "{}")); }
        catch (Exception e) { d = new JSONObject(); }
        v.setOnClickPendingIntent(R.id.wg_root, open(c, null, 1));
        boolean locked = d.optBoolean("locked"), empty = !locked && (d.optBoolean("empty") || !d.has("big"));
        v.setViewVisibility(R.id.wg_body, locked || empty ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.wg_msg, locked || empty ? View.VISIBLE : View.GONE);
        if (locked || empty) {
            v.setTextViewText(R.id.wg_title, "머니머슬");
            v.setTextViewText(R.id.wg_msg_text, locked ? "앱 잠금 중이라 금액을 가렸어요" : "앱을 열어 가계부를 연결하세요");
            v.setViewVisibility(R.id.wg_lock_icon, locked ? View.VISIBLE : View.GONE);
        } else {
            v.setTextViewText(R.id.wg_title, d.optString(medium() ? "head" : "title"));
            v.setTextViewText(R.id.wg_big, d.optString("big"));
            v.setTextViewText(R.id.wg_word, d.optString("word"));
            v.setTextColor(R.id.wg_word, c.getColor(d.optBoolean("over") ? R.color.wg_over : R.color.wg_sub));
            double pct = d.optDouble("pct", -1);
            v.setViewVisibility(R.id.wg_bar, pct < 0 ? View.GONE : View.VISIBLE);
            if (pct >= 0) v.setProgressBar(R.id.wg_bar, 1000, (int) Math.round(pct * 1000), false);
            v.setTextViewText(R.id.wg_sub, d.optString(medium() ? "subM" : "sub"));
            if (medium()) {
                String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
                boolean hasToday = d.optString("today").length() > 0;
                v.setViewVisibility(R.id.wg_today_box, hasToday ? View.VISIBLE : View.GONE);
                v.setTextViewText(R.id.wg_today, today.equals(d.optString("day")) ? d.optString("today") : "0원");
            }
        }
        if (medium()) {
            boolean add = locked || d.optBoolean("add");   // 잠금 중이어도 + 는 보여요 (앱이 열리면 잠금부터 풀어요)
            v.setViewVisibility(R.id.wg_add, add ? View.VISIBLE : View.GONE);
            v.setOnClickPendingIntent(R.id.wg_add, open(c, "com.alllever.asset://add", 2));
        }
        return v;
    }
}
