package com.alllever.asset;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;

// 홈 화면 위젯에 보일 글자를 앱 전용 저장소에 넣고 위젯을 다시 그려요.
// 넣는 건 화면에 보일 글자(이번 달·남은 돈·예산·오늘 쓴 돈)뿐이에요. 앱 잠금을 켜면 금액 없이 '잠금 중'만 와요.
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    static final String PREFS = "moneymuscle_widget", KEY = "data";

    @PluginMethod
    public void set(PluginCall call) {
        String s = call.getString("data", "");
        if (s == null || s.length() > 4000) { call.reject("bad data"); return; }
        Context c = getContext();
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, s).apply();
        MoneyWidget.updateAll(c);
        QuickWidget.updateAll(c);
        call.resolve();
    }

    // 12/19 바로 기록 위젯: 위젯에서 누른 기록(대기열)을 앱이 가져가요. 지우는 건 앱이 시트에 넣은 기록 id만(ack).
    @PluginMethod
    public void take(PluginCall call) {
        JSObject r = new JSObject(); r.put("data", QuickWidget.prefs(getContext()).getString(QuickWidget.QK, "[]")); call.resolve(r);
    }
    @PluginMethod
    public void ack(PluginCall call) {
        String js = call.getString("ids", "");
        if (js == null || js.length() > 20000) { call.reject("bad ids"); return; }
        try {
            JSONArray ids = new JSONArray(js); Set<String> drop = new HashSet<>();
            for (int i = 0; i < ids.length(); i++) drop.add(ids.optString(i));
            synchronized (QuickWidget.class) {
                JSONArray Q = QuickWidget.queue(getContext()), keep = new JSONArray();
                for (int i = 0; i < Q.length(); i++) { JSONObject e = Q.optJSONObject(i); if (e != null && !drop.contains(e.optString("id"))) keep.put(e); }
                QuickWidget.prefs(getContext()).edit().putString(QuickWidget.QK, keep.toString()).apply();
            }
            QuickWidget.updateAll(getContext());
            call.resolve();
        } catch (Exception e) { call.reject("bad ids"); }
    }
    // 계정을 바꾸면 남은 기록·누르던 상태를 지워요 (다른 계정 시트에 들어가지 않게)
    @PluginMethod
    public void clear(PluginCall call) {
        QuickWidget.prefs(getContext()).edit().remove(QuickWidget.QK).remove(QuickWidget.SK).apply();
        QuickWidget.updateAll(getContext());
        call.resolve();
    }
}
