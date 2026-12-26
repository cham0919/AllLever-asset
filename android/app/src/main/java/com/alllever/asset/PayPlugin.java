package com.alllever.asset;

import android.Manifest;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;

// 12/26 결제 알림 자동 기록 ↔ 앱(js/payauto.js)
@CapacitorPlugin(name = "PayAuto")
public class PayPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        ComponentName me = new ComponentName(getContext(), PayListenerService.class);
        boolean on = !TextUtils.isEmpty(flat) && flat.contains(me.flattenToString());
        JSONArray apps = new JSONArray();
        for (String[] a : PayListenerService.APPS) {
            boolean has; try { getContext().getPackageManager().getPackageInfo(a[0], 0); has = true; } catch (Exception e) { has = false; }
            try { apps.put(new JSONObject().put("pkg", a[0]).put("installed", has)); } catch (Exception ignored) {}
        }
        JSObject r = new JSObject(); r.put("granted", on); r.put("apps", apps.toString()); call.resolve(r);
    }
    // 안드로이드 13+: 우리 '기록했어요' 알림을 띄우려면 알림 권한이 필요해요(없어도 기록은 돼요)
    @PluginMethod
    public void askNoti(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getActivity() != null
            && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7301);
        call.resolve();
    }
    // 앱에서 먼저 알린 뒤에만 부르는 휴대폰 설정 › 알림 접근 화면
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 30) {
            i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            i.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(getContext(), PayListenerService.class).flattenToString());
        } else i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) { getContext().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        call.resolve();
    }
    @PluginMethod
    public void setConf(PluginCall call) {
        String js = call.getString("data", "{}");
        if (js == null || js.length() > 20000) { call.reject("too big"); return; }
        try { new JSONObject(js); } catch (Exception e) { call.reject("bad"); return; }
        PayStore.put(getContext(), PayStore.CONF, js); call.resolve();
    }
    @PluginMethod
    public void take(PluginCall call) {
        JSObject r = new JSObject();
        r.put("data", PayStore.arr(getContext(), PayStore.Q).toString()); r.put("del", PayStore.arr(getContext(), PayStore.DEL).toString());
        call.resolve(r);
    }
    // 앱이 넣은 결제 id만 대기열에서 지우고, 지운 거래 id는 '뺀 것' 목록에서 지워요. 넣은 결제는 되돌리기용으로 짧게 기억해요.
    @PluginMethod
    public void ack(PluginCall call) {
        try {
            Set<String> ids = set(call.getString("ids", "[]")), dels = set(call.getString("dels", "[]"));
            synchronized (PayStore.class) {
                JSONArray q = PayStore.arr(getContext(), PayStore.Q), keep = new JSONArray(); JSONObject st = PayStore.obj(getContext(), PayStore.STASH);
                for (int i = 0; i < q.length(); i++) { JSONObject e = q.getJSONObject(i); if (ids.contains(e.optString("id"))) st.put("i" + e.optString("id"), e); else keep.put(e); }
                PayStore.put(getContext(), PayStore.Q, keep); PayStore.put(getContext(), PayStore.STASH, PayReceiver.trim(st));
                JSONArray d = PayStore.arr(getContext(), PayStore.DEL), dk = new JSONArray();
                for (int i = 0; i < d.length(); i++) if (!dels.contains(d.optString(i))) dk.put(d.optString(i));
                PayStore.put(getContext(), PayStore.DEL, dk);
            }
            call.resolve();
        } catch (Exception e) { call.reject("bad ids"); }
    }
    // 테스트 빌드(디버그 APK)에서만: 카드사 알림 예시를 진짜 알림처럼 처리해요. 출시용에서는 막혀 있어요.
    @PluginMethod
    public void test(PluginCall call) {
        if ((getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) { call.reject("테스트 빌드에서만 돼요"); return; }
        String t = call.getString("title", ""), x = call.getString("text", "");
        if (t == null || x == null || t.length() > 300 || x.length() > 600) { call.reject("bad"); return; }
        PayParser.Pay pay = PayParser.parse("", t, x);
        if (pay == null) { call.reject("결제 알림이 아니에요"); return; }
        JSONObject e = PayStore.add(getContext(), pay);
        if (e != null) PayStore.notifyPay(getContext(), e);
        call.resolve();
    }
    @PluginMethod
    public void clear(PluginCall call) {
        PayStore.p(getContext()).edit().clear().apply(); call.resolve();
    }
    static Set<String> set(String js) throws Exception {
        if (js == null || js.length() > 20000) throw new Exception("big");
        JSONArray a = new JSONArray(js); Set<String> s = new HashSet<>(); for (int i = 0; i < a.length(); i++) s.add(a.optString(i)); return s;
    }
}
