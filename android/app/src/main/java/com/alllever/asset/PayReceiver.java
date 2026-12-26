package com.alllever.asset;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

// 12/26 우리 결제 알림의 버튼. 매니페스트에서 exported=false라 우리 알림만 보낼 수 있어요.
// [빼기]는 앱을 열지 않고 처리하고 "뺐어요 · [되돌리기]"로 바꿔요.
public class PayReceiver extends BroadcastReceiver {
    static final String KEEP = "com.alllever.asset.pay.KEEP", DEL = "com.alllever.asset.pay.DEL", UNDO = "com.alllever.asset.pay.UNDO";

    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction(), id = in.getStringExtra("id");
        if (a == null || id == null || !id.matches("[a-z0-9]{12}")) return;
        try {
            synchronized (PayStore.class) {
                if (KEEP.equals(a)) { PayStore.cancelNoti(c, id); return; }
                JSONArray q = PayStore.arr(c, PayStore.Q), del = PayStore.arr(c, PayStore.DEL);
                JSONObject stash = PayStore.obj(c, PayStore.STASH);
                if (DEL.equals(a)) {
                    JSONObject hit = null;
                    for (int i = 0; i < q.length(); i++) if (id.equals(q.getJSONObject(i).optString("id"))) { hit = q.getJSONObject(i); q.remove(i); break; }
                    if (hit != null) { stash.put(id, hit); PayStore.put(c, PayStore.Q, q); }      // 앱에 넣기 전: 대기열에서 빼고 되돌리기용으로 보관
                    else { boolean has = false; for (int i = 0; i < del.length(); i++) has |= id.equals(del.optString(i)); if (!has) del.put(id); PayStore.put(c, PayStore.DEL, del);
                           hit = stash.optJSONObject("i" + id); }                                   // 이미 넣은 뒤: 앱이 열리면 지울 목록
                    PayStore.put(c, PayStore.STASH, trim(stash));
                    PayStore.notifyRemoved(c, id, hit == null ? 0 : hit.optLong("a"), hit == null ? "" : hit.optString("m"));
                } else if (UNDO.equals(a)) {
                    JSONObject back = stash.optJSONObject(id);
                    if (back != null) { q.put(back); stash.remove(id); PayStore.put(c, PayStore.Q, q); PayStore.notifyPay(c, back); }
                    else {
                        JSONArray keep = new JSONArray(); for (int i = 0; i < del.length(); i++) if (!id.equals(del.optString(i))) keep.put(del.optString(i));
                        PayStore.put(c, PayStore.DEL, keep); PayStore.cancelNoti(c, id);
                    }
                    PayStore.put(c, PayStore.STASH, trim(stash));
                }
            }
        } catch (Exception ignored) {}
    }
    static JSONObject trim(JSONObject s) {   // 되돌리기용 보관은 최근 50개만
        if (s.length() <= 50) return s;
        JSONObject out = new JSONObject(); java.util.Iterator<String> it = s.keys(); int skip = s.length() - 50;
        while (it.hasNext()) { String k = it.next(); if (skip-- > 0) continue; try { out.put(k, s.get(k)); } catch (Exception ignored) {} }
        return out;
    }
}
