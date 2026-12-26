import UIKit
import Capacitor
import UserNotifications
import AuthenticationServices
import LocalAuthentication
import Security
import WidgetKit
import StoreKit

// 앱 첫 화면: Capacitor 기본 화면에 우리 플러그인(WebAuth)을 등록해요. (Main.storyboard가 이 클래스를 써요)
class MainViewController: CAPBridgeViewController {
    private var cover: UIView?

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WebAuthPlugin())
        bridge?.registerPluginInstance(BiometricPlugin())
        bridge?.registerPluginInstance(SecureStorePlugin())
        bridge?.registerPluginInstance(AppSettingsPlugin())
        bridge?.registerPluginInstance(WidgetPlugin())
        bridge?.registerPluginInstance(PayPlugin())
        // 12/26 결제 알림: Capacitor가 알림 대리자를 자기 것으로 바꿨으면 우리 것으로 되돌리고, 다른 알림은 Capacitor 쪽으로 넘겨요
        let unc = UNUserNotificationCenter.current()
        if let d = unc.delegate, d !== PayNoti.shared { PayNoti.shared.next = d }
        else if let r = bridge?.notificationRouter { PayNoti.shared.next = r }
        unc.delegate = PayNoti.shared
        // Xcode 27(iOS 26 이후 SDK)로 빌드하면 iOS가 웹 화면 위·아래 끝에 '스크롤 가장자리 효과'를 그려서
        // 상태바 뒤가 하얀 띠로 보여요. 화면(CSS)이 안전 영역을 직접 칠하므로 이 효과는 꺼요.
        if #available(iOS 26.0, *), let scroll = webView?.scrollView {
            scroll.topEdgeEffect.isHidden = true
            scroll.bottomEdgeEffect.isHidden = true
        }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(hideContent), name: UIApplication.willResignActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(showContent), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    // 앱 잠금을 켠 경우: 앱 전환 화면에 금액이 보이지 않게 가림막을 덮어요
    @objc private func hideContent() {
        guard BiometricPlugin.privacyOn, cover == nil, let v = view else { return }
        let c = UIView(frame: v.bounds)
        c.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        c.backgroundColor = UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 14/255, green: 16/255, blue: 19/255, alpha: 1)
            : UIColor(red: 241/255, green: 241/255, blue: 238/255, alpha: 1) }
        v.addSubview(c); cover = c
    }
    @objc private func showContent() { cover?.removeFromSuperview(); cover = nil }
}

// 로그인 세션 값 보관: 아이폰 키체인 (이 기기에서만, 잠금 해제 후에만 읽을 수 있어요. 백업·다른 기기로 옮겨지지 않아요)
// 앱을 지웠다 다시 깔면 키체인에 남은 값은 쓰지 않고 지워요 (앱 저장 공간에 표시가 없으면 새 설치로 봐요).
@objc(SecureStorePlugin)
public class SecureStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SecureStorePlugin"
    public let jsName = "SecureStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]
    private let service = "com.alllever.asset.secure"
    private let installedKey = "alv.secure.installed"

    private func key(_ call: CAPPluginCall) -> String? {
        guard let k = call.getString("key"), k.range(of: "^[a-z]{1,32}$", options: .regularExpression) != nil else {
            call.reject("잘못된 요청이에요", "bad_args"); return nil
        }
        return k
    }
    private func base(_ k: String) -> [String: Any] {
        return [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: k]
    }

    @objc func get(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        if !UserDefaults.standard.bool(forKey: installedKey) {   // 새로 설치: 예전 설치에서 남은 값은 지워요
            SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service] as CFDictionary)
            UserDefaults.standard.set(true, forKey: installedKey)
            call.resolve(["value": NSNull()]); return
        }
        var q = base(k); q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        let st = SecItemCopyMatching(q as CFDictionary, &out)
        if st == errSecSuccess, let d = out as? Data, let v = String(data: d, encoding: .utf8) { call.resolve(["value": v]) }
        else if st == errSecItemNotFound { call.resolve(["value": NSNull()]) }
        else { call.reject("키체인을 읽지 못했어요 (\(st))", "failed") }
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        guard let v = call.getString("value"), !v.isEmpty, v.count <= 512 else { call.reject("잘못된 요청이에요", "bad_args"); return }
        UserDefaults.standard.set(true, forKey: installedKey)
        SecItemDelete(base(k) as CFDictionary)
        var q = base(k)
        q[kSecValueData as String] = Data(v.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let st = SecItemAdd(q as CFDictionary, nil)
        if st == errSecSuccess { call.resolve() } else { call.reject("키체인에 저장하지 못했어요 (\(st))", "failed") }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        SecItemDelete(base(k) as CFDictionary)
        call.resolve()
    }
}

// 앱 잠금: 기기의 Face ID·Touch ID (실패하면 기기 암호). 얼굴·지문 정보는 앱이 받지 않고 성공/실패만 받아요.
@objc(BiometricPlugin)
// 아이폰 설정 › 머니머슬 (알림) 화면 열기
public class AppSettingsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppSettingsPlugin"
    public let jsName = "AppSettings"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "review", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "store", returnType: CAPPluginReturnPromise)
    ]

    // 12/15: 애플 공식 별점 창. 실제로 뜰지·언제 뜰지는 애플이 정해요(1년에 몇 번 제한). 결과는 알 수 없어요
    @objc func review(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let scene = UIApplication.shared.connectedScenes.first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene {
                if #available(iOS 16.0, *) { AppStore.requestReview(in: scene) } else { SKStoreReviewController.requestReview(in: scene) }
            }
            call.resolve()
        }
    }

    // 12/15: 설정 › 앱 평가하기 — App Store 앱의 리뷰 쓰기 화면으로 (주소는 고정, 바깥에서 받지 않아요)
    @objc func store(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: "https://apps.apple.com/app/id6829369619?action=write-review") else { call.reject("열 수 없어요"); return }
            UIApplication.shared.open(url) { ok in ok ? call.resolve() : call.reject("열 수 없어요") }
        }
    }

    @objc func open(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var s = UIApplication.openSettingsURLString
            if call.getString("page") == "notifications", #available(iOS 16.0, *) { s = UIApplication.openNotificationSettingsURLString }
            guard let url = URL(string: s) else { call.reject("설정을 열 수 없어요"); return }
            UIApplication.shared.open(url) { ok in ok ? call.resolve() : call.reject("설정을 열 수 없어요") }
        }
    }
}

public class BiometricPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BiometricPlugin"
    public let jsName = "Biometric"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrivacy", returnType: CAPPluginReturnPromise)
    ]
    static var privacyOn = UserDefaults.standard.bool(forKey: "alv.privacy")

    @objc func check(_ call: CAPPluginCall) {
        let ctx = LAContext(); var err: NSError?
        let bio = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
        let any = LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        var type = "none"
        switch ctx.biometryType {
        case .faceID: type = "faceID"
        case .touchID: type = "touchID"
        default: if #available(iOS 17.0, *), ctx.biometryType == .opticID { type = "opticID" }
        }
        call.resolve(["available": any, "biometrics": bio, "type": type])
    }

    @objc func authenticate(_ call: CAPPluginCall) {
        let reason = call.getString("reason") ?? "머니머슬 잠금 해제"
        let ctx = LAContext(); ctx.localizedCancelTitle = "취소"
        ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, error in
            DispatchQueue.main.async {
                if ok { call.resolve(["ok": true]); return }
                let code = (error as? LAError)?.code
                if code == .userCancel || code == .appCancel || code == .systemCancel { call.reject("취소했어요", "canceled") }
                else if code == .passcodeNotSet { call.reject("기기 암호가 설정돼 있지 않아요", "unavailable") }
                else { call.reject(error?.localizedDescription ?? "인증하지 못했어요", "failed") }
            }
        }
    }

    @objc func setPrivacy(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        BiometricPlugin.privacyOn = on
        UserDefaults.standard.set(on, forKey: "alv.privacy")
        call.resolve()
    }
}

// 구글 로그인·시트 선택을 애플이 권장하는 로그인 창(ASWebAuthenticationSession)으로 열고,
// com.alllever.asset:// 주소로 돌아오면 그 주소를 앱(JS)에 넘겨줘요.
@objc(WebAuthPlugin)
public class WebAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "WebAuthPlugin"
    public let jsName = "WebAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?

    @objc func start(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s), url.scheme == "https",
              let scheme = call.getString("scheme"), !scheme.isEmpty else {
            call.reject("잘못된 요청이에요", "bad_args"); return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callback, error in
                self?.session = nil
                if let callback = callback {
                    call.resolve(["url": callback.absoluteString])
                } else if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
                    call.reject("로그인 창을 닫았어요", "canceled")
                } else {
                    call.reject(error?.localizedDescription ?? "로그인 창을 열지 못했어요", "failed")
                }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false   // 사파리의 구글 로그인 상태를 같이 써요 (시트 선택에 필요)
            self.session = session
            if !session.start() { self.session = nil; call.reject("로그인 창을 열지 못했어요", "failed") }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}

// 홈 화면 위젯: 앱이 만든 글자(이번 달·남은 돈·예산·오늘 쓴 돈)를 앱 그룹 저장소에 넣고 위젯을 다시 그려요.
// 앱 그룹(group.com.alllever.asset)은 이 앱과 위젯만 읽을 수 있어요. 앱 잠금을 켜면 금액 없이 '잠금 중'만 와요.
public class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetPlugin"
    public let jsName = "Widget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "take", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]

    @objc func set(_ call: CAPPluginCall) {
        let s = call.getString("data") ?? ""
        guard s.count <= 4000, let ud = UserDefaults(suiteName: "group.com.alllever.asset") else { call.reject("위젯 저장소를 열 수 없어요"); return }
        ud.set(s, forKey: "widget")
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }

    // 12/19 바로 기록 위젯: 위젯에서 누른 기록(대기열)을 앱이 가져가요. 지우는 건 앱이 시트에 넣은 기록 id만(ack).
    @objc func take(_ call: CAPPluginCall) {
        let s = UserDefaults(suiteName: "group.com.alllever.asset")?.string(forKey: "wq.queue") ?? "[]"
        call.resolve(["data": s])
    }
    @objc func ack(_ call: CAPPluginCall) {
        guard let ud = UserDefaults(suiteName: "group.com.alllever.asset"), let js = call.getString("ids"), js.count <= 20000,
              let ids = try? JSONSerialization.jsonObject(with: Data(js.utf8)) as? [String] else { call.reject("bad ids"); return }
        let drop = Set(ids)
        if let s = ud.string(forKey: "wq.queue"), let arr = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [[String: Any]] {
            let keep = arr.filter { !drop.contains(($0["id"] as? String) ?? "") }
            if let d = try? JSONSerialization.data(withJSONObject: keep), let out = String(data: d, encoding: .utf8) { ud.set(out, forKey: "wq.queue") }
        }
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }
    // 계정을 바꾸면 남은 기록·누르던 상태를 지워요 (다른 계정 시트에 들어가지 않게)
    @objc func clear(_ call: CAPPluginCall) {
        let ud = UserDefaults(suiteName: "group.com.alllever.asset")
        ud?.removeObject(forKey: "wq.queue"); ud?.removeObject(forKey: "wq.st")
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }
}
