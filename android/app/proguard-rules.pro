# 머니머슬 R8 규칙 (12/17, 1.0.67부터 minifyEnabled true)
# 대부분은 따로 적지 않아도 지켜져요:
# - Capacitor 플러그인(com.getcapacitor.Plugin을 상속한 우리 BiometricPlugin·SecureStorePlugin·WidgetPlugin·AppSettingsPlugin 포함)은
#   @capacitor/android의 consumer 규칙이 클래스·메서드 이름을 그대로 둠(JS에서 이름으로 부르기 때문)
# - 위젯(MoneyWidget)·액티비티·리시버처럼 AndroidManifest.xml에 적힌 클래스는 빌드 도구가 자동으로 지킴
# - AdMob·Play 인앱 리뷰·androidx는 각 라이브러리가 자체 규칙을 가지고 옴

# 우리 패키지의 플러그인·위젯은 한 번 더 명시(위 규칙이 바뀌어도 앱이 멈추지 않게). 우리 코드는 작아서 난독화 비율에는 영향이 거의 없음
-keep class com.alllever.asset.*Plugin { *; }
-keep class com.alllever.asset.MoneyWidget { *; }
-keep class com.alllever.asset.QuickWidget** { *; }
-keep class com.alllever.asset.QuickReceiver { *; }
-keep class com.alllever.asset.Pay** { *; }

# 충돌 보고에서 줄 번호를 볼 수 있게(파일 이름은 숨김)
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
