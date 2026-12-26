package com.alllever.asset;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BiometricPlugin.class);   // 앱 잠금 (지문·얼굴·PIN)
        registerPlugin(SecureStorePlugin.class);
        registerPlugin(WidgetPlugin.class);      // 홈 화면 위젯에 이번 달 숫자 넘기기
        registerPlugin(PayPlugin.class);         // 12/26 결제 알림 자동 기록 (갤럭시)
        registerPlugin(AppSettingsPlugin.class); // 휴대폰 설정 › 앱 알림 화면 열기 // 로그인 세션 값 보관 (키스토어 암호화)
        super.onCreate(savedInstanceState);
    }
}
