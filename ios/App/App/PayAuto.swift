import UIKit
import Capacitor
import UserNotifications
import JavaScriptCore
import Security
#if canImport(AppIntents)
import AppIntents
#endif

/* 12/26 결제 알림 자동 기록 (아이폰, iOS 27 단축어)
   - 아이폰은 앱이 다른 앱 알림을 읽을 수 없어요. 사용자가 단축어 자동화(카드사 앱 알림을 받으면 → '머니머슬 결제 알림 기록')를
     만들면, 단축어가 알림의 제목·부제·본문을 이 앱의 동작(PayRecordIntent)에 넘겨요.
   - 읽기 규칙은 웹 파일 js/pay-parse.js(안드로이드 PayParser.java와 같은 규칙)를 JavaScriptCore로 실행해요.
   - 읽은 결제는 이 앱 저장소(UserDefaults.standard)에만 쌓이고 앱을 열면 가계부에 넣어요. 서버로 보내지 않아요.
   - 결제 직후 우리 알림: [그대로] [나눠 냄] [빼기] (안드로이드와 같음). 앱 잠금 중이면 금액·가게를 가리고 버튼은 기기 잠금을 풀어야 눌려요. */
enum PayCore {
    static let Q = "pay.q", DEL = "pay.del", CONF = "pay.conf", STASH = "pay.stash", LAST = "pay.last", SPLIT = "pay.split"
    static let lock = NSLock()
    static var ud: UserDefaults { UserDefaults.standard }

    static func arr(_ k: String) -> [[String: Any]] {
        guard let s = ud.string(forKey: k), let a = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [[String: Any]] else { return [] }
        return a
    }
    static func strs(_ k: String) -> [String] {
        guard let s = ud.string(forKey: k), let a = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String] else { return [] }
        return a
    }
    static func obj(_ k: String) -> [String: Any] {
        guard let s = ud.string(forKey: k), let o = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any] else { return [:] }
        return o
    }
    static func put(_ k: String, _ v: Any) {
        if let d = try? JSONSerialization.data(withJSONObject: v), let s = String(data: d, encoding: .utf8) { ud.set(s, forKey: k) }
    }
    static var conf: [String: Any] { obj(CONF) }
    static var locked: Bool { (conf["lock"] as? Bool) ?? false }

    static func newId() -> String {
        let a = Array("abcdefghijkmnpqrstuvwxyz23456789")
        var b = [UInt8](repeating: 0, count: 12)
        if SecRandomCopyBytes(kSecRandomDefault, b.count, &b) != errSecSuccess { b = (0..<12).map { _ in UInt8.random(in: 0...255) } }
        return String(b.map { a[Int($0) % a.count] })
    }
    static func won(_ n: Int64) -> String {
        let f = NumberFormatter(); f.numberStyle = .decimal; f.locale = Locale(identifier: "ko_KR")
        return (f.string(from: NSNumber(value: n)) ?? "\(n)") + "원"
    }

    // 읽기 규칙(js/pay-parse.js) — 앱에 들어 있는 웹 파일을 한 번만 읽어 둬요
    private static var js: JavaScriptCore.JSContext?
    private static var fn: JavaScriptCore.JSValue?   // Capacitor에도 JSValue가 있어서 이름을 밝혀 써요
    static func parse(title: String, body: String) -> (amt: Int64, merchant: String, card: String, cancel: Bool)? {
        if fn == nil {
            guard let url = Bundle.main.url(forResource: "pay-parse", withExtension: "js", subdirectory: "public/js"),
                  let src = try? String(contentsOf: url, encoding: .utf8) else { return nil }
            let ctx: JavaScriptCore.JSContext = JavaScriptCore.JSContext()
            ctx.evaluateScript(src)
            js = ctx; fn = ctx.objectForKeyedSubscript("PAY_PARSE")
        }
        guard let f = fn, let r = f.call(withArguments: ["", String(title.prefix(300)), String(body.prefix(600))]), r.isObject,
              let d = r.toDictionary() else { return nil }
        let amt = (d["amt"] as? NSNumber)?.int64Value ?? 0
        guard amt > 0, amt <= 100_000_000 else { return nil }
        return (amt, (d["merchant"] as? String) ?? "", (d["card"] as? String) ?? "", (d["cancel"] as? Bool) ?? false)
    }

    // 단축어(또는 시험 버튼)가 넘긴 알림 하나 처리 → 사용자에게 보일 짧은 결과
    @discardableResult
    static func ingest(title: String, subtitle: String, body: String) -> String {
        lock.lock(); defer { lock.unlock() }
        guard (conf["on"] as? Bool) == true else { return "머니머슬 설정에서 결제 알림을 켜 주세요" }
        let text = [subtitle, body].filter { !$0.isEmpty }.joined(separator: "\n")
        guard let p = parse(title: title, body: text) else { return "결제 알림이 아니에요" }
        ud.set(Date().timeIntervalSince1970 * 1000, forKey: LAST)
        let now = Date().timeIntervalSince1970 * 1000
        var q = arr(Q)
        // 10분 안 같은 카드·금액은 같은 결제(여러 알림으로 온 경우), 넣기 전 승인취소는 대기열에서 지워요
        for i in stride(from: q.count - 1, through: 0, by: -1) {
            let e = q[i]
            let same = ((e["a"] as? NSNumber)?.int64Value ?? 0) == p.amt && (e["c"] as? String ?? "") == p.card && now - ((e["t"] as? NSNumber)?.doubleValue ?? 0) < 600_000
            if !same { continue }
            let x = ((e["x"] as? NSNumber)?.intValue ?? 0) == 1
            if x == p.cancel { return "이미 기록했어요" }
            if p.cancel && !x { q.remove(at: i); put(Q, q); cancel(e["id"] as? String ?? ""); return "결제 취소를 반영했어요" }
        }
        let e: [String: Any] = ["id": newId(), "t": now, "a": p.amt, "m": p.merchant, "c": p.card, "x": p.cancel ? 1 : 0]
        q.append(e); if q.count > 300 { q.removeFirst(q.count - 300) }
        put(Q, q)
        notifyPay(e)
        return p.cancel ? "결제 취소를 반영할게요" : "\(p.merchant.isEmpty ? "결제" : p.merchant) \(won(p.amt)) 기록했어요"
    }

    static func nid(_ id: String) -> String { "pay." + id }
    static func cancel(_ id: String) {
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [nid(id)])
    }

    // 알림 버튼 종류: 앱 잠금 중이면 버튼을 누를 때 기기 잠금을 풀어야 해요
    static func setupCategories() {
        func a(_ id: String, _ t: String, _ o: UNNotificationActionOptions) -> UNNotificationAction { UNNotificationAction(identifier: id, title: t, options: o) }
        let cats: Set<UNNotificationCategory> = [
            UNNotificationCategory(identifier: "pay", actions: [a("keep", "그대로", []), a("split", "나눠 냄", [.foreground]), a("del", "빼기", [])], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "pay.lock", actions: [a("keep", "그대로", [.authenticationRequired]), a("split", "나눠 냄", [.foreground, .authenticationRequired]), a("del", "빼기", [.authenticationRequired])],
                                   intentIdentifiers: [], hiddenPreviewsBodyPlaceholder: "", options: []),
            UNNotificationCategory(identifier: "payundo", actions: [a("undo", "되돌리기", [])], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "payundo.lock", actions: [a("undo", "되돌리기", [.authenticationRequired])], intentIdentifiers: [], options: [])]
        let c = UNUserNotificationCenter.current()
        c.getNotificationCategories { old in c.setNotificationCategories(old.filter { !$0.identifier.hasPrefix("pay") }.union(cats)) }   // 다른 알림(알림 플러그인)의 종류는 그대로 둬요
    }

    static func post(_ id: String, _ title: String, _ body: String, _ cat: String, _ e: [String: Any]?) {
        let ct = UNMutableNotificationContent()
        ct.title = title; ct.body = body; ct.categoryIdentifier = cat; ct.sound = nil
        ct.userInfo = ["payId": id]
        if #available(iOS 15.0, *) { ct.interruptionLevel = .active }
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: nid(id), content: ct, trigger: nil))
    }
    static func notifyPay(_ e: [String: Any]) {
        let id = e["id"] as? String ?? "", m = e["m"] as? String ?? "", card = e["c"] as? String ?? ""
        let a = (e["a"] as? NSNumber)?.int64Value ?? 0, lk = locked
        let map = conf["map"] as? [String: String] ?? [:], cat = map[m] ?? ""
        if ((e["x"] as? NSNumber)?.intValue ?? 0) == 1 {
            post(id, lk ? "결제 취소 1건을 반영해요" : "\(m.isEmpty ? "" : m + " ")\(won(a)) 취소를 반영해요", "", "payundo.none", nil); return
        }
        if lk { post(id, "결제 1건 기록했어요", "", "pay.lock", e); return }
        if cat.isEmpty { post(id, "\(m.isEmpty ? "결제" : m) \(won(a))", "항목 고르기" + (card.isEmpty ? "" : " · " + card), "pay", e) }
        else { post(id, "\(m.isEmpty ? "결제" : m) \(won(a)) 기록했어요", cat + (card.isEmpty ? "" : " · " + card), "pay", e) }
    }

    // 알림 버튼 처리 (앱 안에서만)
    static func handle(action: String, id: String) {
        guard id.range(of: "^[a-z0-9]{12}$", options: .regularExpression) != nil else { return }
        lock.lock(); defer { lock.unlock() }
        var q = arr(Q), del = strs(DEL), stash = obj(STASH)
        switch action {
        case "keep": cancel(id)
        case "split": ud.set(id, forKey: SPLIT)   // 앱이 열리면 js가 가져가 '나눠 냄' 창을 열어요
        case "del":
            var hit = q.first { ($0["id"] as? String) == id }
            if let h = hit { q.removeAll { ($0["id"] as? String) == id }; stash[id] = h; put(Q, q) }
            else { if !del.contains(id) { del.append(id) }; put(DEL, del); hit = stash["i" + id] as? [String: Any] }
            put(STASH, trim(stash))
            let a = (hit?["a"] as? NSNumber)?.int64Value ?? 0, m = hit?["m"] as? String ?? ""
            post(id, locked ? "결제 1건 뺐어요" : "\(m.isEmpty ? "결제" : m) \(won(a)) 뺐어요", "", locked ? "payundo.lock" : "payundo", nil)
        case "undo":
            if let back = stash[id] as? [String: Any] { q.append(back); stash.removeValue(forKey: id); put(Q, q); put(STASH, trim(stash)); notifyPay(back) }
            else { put(DEL, del.filter { $0 != id }); cancel(id) }
        default: break
        }
    }
    static func trim(_ s: [String: Any]) -> [String: Any] {
        if s.count <= 50 { return s }
        var o = s; for k in s.keys.sorted().prefix(s.count - 50) { o.removeValue(forKey: k) }; return o
    }
}

// 우리 결제 알림의 버튼을 받아요. 다른 알림은 Capacitor 알림 대리자(알림 플러그인이 쓰는 곳)로 그대로 넘겨요.
// - 앱이 꺼진 채 버튼을 누르면 화면 없이 앱이 깨어나요 → AppDelegate에서 바로 이 객체를 알림 대리자로 둬요
// - 화면(Capacitor)이 뜨면 Capacitor가 대리자를 자기 것으로 바꿔서, MainViewController가 다시 이 객체로 두고 나머지를 넘겨요
final class PayNoti: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PayNoti()
    var next: UNUserNotificationCenterDelegate?
    static func isPay(_ n: UNNotification) -> Bool { n.request.content.categoryIdentifier.hasPrefix("pay") }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        guard PayNoti.isPay(notification) else {
            if let n = next, n.responds(to: #selector(UNUserNotificationCenterDelegate.userNotificationCenter(_:willPresent:withCompletionHandler:))) {
                n.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: done)
            } else { done([]) }
            return
        }
        if #available(iOS 14.0, *) { done([.banner, .list]) } else { done([.alert]) }
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        let n = response.notification
        guard PayNoti.isPay(n) else {
            if let x = next, x.responds(to: #selector(UNUserNotificationCenterDelegate.userNotificationCenter(_:didReceive:withCompletionHandler:))) {
                x.userNotificationCenter?(center, didReceive: response, withCompletionHandler: done)
            } else { done() }
            return
        }
        let id = n.request.content.userInfo["payId"] as? String ?? ""
        let act = response.actionIdentifier == UNNotificationDefaultActionIdentifier ? "keep" : response.actionIdentifier
        PayCore.handle(action: act, id: id)
        done()
    }
}

// 12/26 결제 알림 자동 기록 ↔ 앱(js/payauto.js). 안드로이드 PayPlugin과 같은 이름·모양이에요.
public class PayPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PayPlugin"
    public let jsName = "PayAuto"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askNoti", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setConf", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "take", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "test", returnType: CAPPluginReturnPromise)
    ]
    @objc func status(_ call: CAPPluginCall) {
        // 단축어 '알림을 받으면' 자동화는 iOS 27부터 (화면 글자의 버전은 iOS 26부터 고정돼서 네이티브에서 알려 줘요)
        let ok = ProcessInfo.processInfo.isOperatingSystemAtLeast(OperatingSystemVersion(majorVersion: 27, minorVersion: 0, patchVersion: 0))
        UNUserNotificationCenter.current().getNotificationSettings { s in
            call.resolve(["ios": true, "ok": ok, "granted": s.authorizationStatus == .authorized || s.authorizationStatus == .provisional,
                          "last": PayCore.ud.double(forKey: PayCore.LAST), "apps": "[]"])
        }
    }
    @objc func askNoti(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in call.resolve() }
    }
    // 단축어 앱 열기 (자동화는 사용자가 직접 만들어요)
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let u = URL(string: "shortcuts://") { UIApplication.shared.open(u) }
            call.resolve()
        }
    }
    @objc func setConf(_ call: CAPPluginCall) {
        guard let s = call.getString("data"), s.count <= 20000, (try? JSONSerialization.jsonObject(with: Data(s.utf8))) is [String: Any] else { call.reject("bad"); return }
        PayCore.ud.set(s, forKey: PayCore.CONF); call.resolve()
    }
    @objc func take(_ call: CAPPluginCall) {
        PayCore.lock.lock()
        let q = PayCore.ud.string(forKey: PayCore.Q) ?? "[]", d = PayCore.ud.string(forKey: PayCore.DEL) ?? "[]", sp = PayCore.ud.string(forKey: PayCore.SPLIT) ?? ""
        PayCore.ud.removeObject(forKey: PayCore.SPLIT)
        PayCore.lock.unlock()
        call.resolve(["data": q, "del": d, "split": sp])
    }
    @objc func ack(_ call: CAPPluginCall) {
        guard let ij = call.getString("ids"), let dj = call.getString("dels"), ij.count <= 20000, dj.count <= 20000,
              let ids = try? JSONSerialization.jsonObject(with: Data(ij.utf8)) as? [String], let dels = try? JSONSerialization.jsonObject(with: Data(dj.utf8)) as? [String] else { call.reject("bad ids"); return }
        PayCore.lock.lock(); defer { PayCore.lock.unlock() }
        let I = Set(ids), D = Set(dels)
        var st = PayCore.obj(PayCore.STASH), keep: [[String: Any]] = []
        for e in PayCore.arr(PayCore.Q) { let id = e["id"] as? String ?? ""; if I.contains(id) { st["i" + id] = e } else { keep.append(e) } }
        PayCore.put(PayCore.Q, keep); PayCore.put(PayCore.STASH, PayCore.trim(st))
        PayCore.put(PayCore.DEL, PayCore.strs(PayCore.DEL).filter { !D.contains($0) })
        call.resolve()
    }
    // 테스트 빌드(Debug)에서만: 카드사 알림 예시를 단축어가 넘긴 것처럼 처리해요. 출시용(TestFlight·스토어)에서는 막혀 있어요.
    @objc func test(_ call: CAPPluginCall) {
        #if DEBUG
        let r = PayCore.ingest(title: String((call.getString("title") ?? "").prefix(300)), subtitle: "", body: String((call.getString("text") ?? "").prefix(600)))
        call.resolve(["result": r])
        #else
        call.reject("테스트 빌드에서만 돼요")
        #endif
    }
    @objc func clear(_ call: CAPPluginCall) {
        PayCore.lock.lock(); defer { PayCore.lock.unlock() }
        for k in [PayCore.Q, PayCore.DEL, PayCore.CONF, PayCore.STASH, PayCore.LAST, PayCore.SPLIT] { PayCore.ud.removeObject(forKey: k) }
        call.resolve()
    }
}

#if canImport(AppIntents)
// 단축어 동작 '머니머슬 결제 알림 기록': 앱을 열지 않고 실행돼요. 단축어 자동화(카드사 앱 알림을 받으면)에서 알림의 제목·부제·본문을 넣어요.
@available(iOS 16.0, *)
struct PayRecordIntent: AppIntent {
    static var title: LocalizedStringResource = "결제 알림 기록"
    static var description = IntentDescription("카드 결제 알림을 머니머슬 가계부에 넣어요.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "본문") var body: String
    @Parameter(title: "제목", default: "") var title: String
    @Parameter(title: "부제", default: "") var subtitle: String

    static var parameterSummary: some ParameterSummary {
        Summary("\(\.$body) 결제 알림 기록") { \.$title; \.$subtitle }
    }
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let r = PayCore.ingest(title: String(title.prefix(300)), subtitle: String(subtitle.prefix(300)), body: String(body.prefix(600)))
        return .result(value: r)
    }
}
#endif
