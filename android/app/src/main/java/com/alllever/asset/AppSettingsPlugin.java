package com.alllever.asset;

import android.content.Intent;
import android.graphics.Color;
import android.view.Window;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 휴대폰 설정 › 머니머슬 (알림) 화면 열기
@CapacitorPlugin(name = "AppSettings")
public class AppSettingsPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String pkg = getContext().getPackageName();
        Intent i;
        if ("notifications".equals(call.getString("page")) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
        } else {
            i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); call.resolve(); } catch (Exception e) { call.reject("설정을 열 수 없어요"); }
    }

    // 12/9: 상단(시계·배터리)·하단(내비게이션) 바 뒤 바탕색을 앱 테마색으로.
    // 웹뷰가 바 뒤까지 그리지 못하는 폰(웹뷰 140 미만 등)은 바 뒤가 휴대폰 다크 모드 색(검정)으로 남아,
    // 앱이 라이트 테마면 검은 글자가 검은 바탕 위에 올라가 안 보였어요. SystemBars.setStyle 뒤에 불러요(그쪽이 바탕을 휴대폰 테마색으로 되돌려서)
    @PluginMethod
    public void barColor(PluginCall call) {
        String top = call.getString("top", ""), bottom = call.getString("bottom", "");
        if (!top.matches("#[0-9A-Fa-f]{6}") || !bottom.matches("#[0-9A-Fa-f]{6}")) { call.reject("색 형식이 아니에요"); return; }
        final int t = Color.parseColor(top), b = Color.parseColor(bottom);
        getActivity().runOnUiThread(() -> {
            try {
                Window w = getActivity().getWindow();
                w.getDecorView().setBackgroundColor(t);
                if (Build.VERSION.SDK_INT < 35) { w.setStatusBarColor(t); w.setNavigationBarColor(b); }   // 15부터는 바가 투명(바탕색이 비침)
                call.resolve();
            } catch (Exception e) { call.reject("바 색을 바꿀 수 없어요"); }
        });
    }
}
