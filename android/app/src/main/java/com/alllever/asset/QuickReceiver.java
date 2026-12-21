package com.alllever.asset;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONArray;
import org.json.JSONObject;

// 12/19 바로 기록 위젯 버튼 처리. 매니페스트에서 exported=false라 우리 위젯(PendingIntent)만 보낼 수 있어요.
// 하는 일은 앱 전용 저장소의 대기열·상태만 바꾸는 것뿐이에요(인터넷·시트 접속 없음).
public class QuickReceiver extends BroadcastReceiver {
    static final String TAP = "com.alllever.asset.wq.TAP", PLUS = "com.alllever.asset.wq.PLUS", CLEAR = "com.alllever.asset.wq.CLEAR",
        SAVE = "com.alllever.asset.wq.SAVE", BACK = "com.alllever.asset.wq.BACK", UNDO = "com.alllever.asset.wq.UNDO";

    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction(); if (a == null) return;
        int v = in.getIntExtra("v", 0);
        String doneId;
        synchronized (QuickWidget.class) { doneId = handle(c, a, v); }
        QuickWidget.updateAll(c);
        if (doneId != null) {   // 4초 뒤 '기록했어요'를 버튼 화면으로
            final String id = doneId; final PendingResult pr = goAsync();
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                try { synchronized (QuickWidget.class) { JSONObject s = QuickWidget.state(c); if (s == null || id.equals(s.optString("id"))) setState(c, null); } QuickWidget.updateAll(c); }
                finally { pr.finish(); }
            }, 4200);
        }
    }

    // 대기열·상태 바꾸기. '기록했어요'가 되면 그 기록 id를 돌려줘요
    static String handle(Context c, String a, int v) {
        JSONObject d = QuickWidget.data(c), st = QuickWidget.state(c);
        boolean locked = d.optBoolean("locked");
        double now = System.currentTimeMillis() / 1000.0;
        String doneId = null;
        try {
            switch (a) {
                case TAP: {
                    JSONArray q = d.optJSONArray("q"); if (locked || q == null || v < 0 || v >= q.length()) break;
                    JSONObject b = q.getJSONObject(v);
                    if (b.optInt("f") == 1 && b.optDouble("a", 0) > 0) doneId = record(c, b.optString("k"), b.optString("l"), b.optDouble("a"), v);
                    else setState(c, new JSONObject().put("m", "add").put("s", v).put("k", b.optString("k")).put("l", b.optString("l")).put("a", 0).put("at", now));
                    break;
                }
                case PLUS: {
                    boolean ok = false; for (int p : QuickWidget.PLUS) ok |= p == v;   // 정해 둔 단위만 더해요
                    if (ok && st != null && "add".equals(st.optString("m"))) setState(c, st.put("a", Math.min(st.optDouble("a", 0) + v, 1e9)).put("at", now));
                    break;
                }
                case CLEAR: if (st != null && "add".equals(st.optString("m"))) setState(c, st.put("a", 0).put("at", now)); break;
                case SAVE:
                    if (!locked && st != null && "add".equals(st.optString("m")) && st.optDouble("a", 0) > 0)
                        doneId = record(c, st.optString("k"), st.optString("l"), st.optDouble("a"), st.optInt("s"));
                    break;
                case UNDO:
                    if (st != null && "done".equals(st.optString("m"))) {
                        String id = st.optString("id"); JSONArray Q = QuickWidget.queue(c), keep = new JSONArray();
                        for (int i = 0; i < Q.length(); i++) { JSONObject e = Q.optJSONObject(i); if (e != null && !id.equals(e.optString("id"))) keep.put(e); }
                        QuickWidget.prefs(c).edit().putString(QuickWidget.QK, keep.toString()).apply();
                    }
                    setState(c, null); break;
                default: setState(c, null);
            }
        } catch (Exception e) { setState(c, null); }
        return doneId;
    }

    static void setState(Context c, JSONObject s) {
        if (s == null) QuickWidget.prefs(c).edit().remove(QuickWidget.SK).apply();
        else QuickWidget.prefs(c).edit().putString(QuickWidget.SK, s.toString()).apply();
    }
    static String record(Context c, String k, String l, double a, int slot) throws Exception {
        if (!(a > 0 && a <= 1e10) || k.isEmpty()) return null;
        String id = QuickWidget.newId();
        JSONArray Q = QuickWidget.queue(c);
        Q.put(new JSONObject().put("id", id).put("t", System.currentTimeMillis()).put("k", k).put("a", Math.round(a)));
        while (Q.length() > 200) Q.remove(0);
        QuickWidget.prefs(c).edit().putString(QuickWidget.QK, Q.toString()).apply();
        setState(c, new JSONObject().put("m", "done").put("s", slot).put("k", k).put("l", l).put("a", a).put("id", id).put("at", System.currentTimeMillis() / 1000.0));
        return id;
    }
}
