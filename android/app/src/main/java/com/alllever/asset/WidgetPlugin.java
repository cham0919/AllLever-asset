package com.alllever.asset;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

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
        call.resolve();
    }
}
