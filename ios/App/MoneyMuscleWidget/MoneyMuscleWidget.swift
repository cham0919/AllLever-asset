import WidgetKit
import SwiftUI
import UIKit
import AppIntents

// 머니머슬 홈 화면 위젯: 작은 위젯(이번 달 예산), 중간 위젯(가계부 + 오늘 쓴 돈 + 거래 추가 버튼)
// 숫자는 앱이 마지막으로 열렸을 때 앱 그룹 저장소에 넣어 둔 글자 그대로예요 (서버·시트에 직접 접속하지 않아요).
// 앱 잠금을 켜면 앱이 금액 없이 'locked'만 넣어서 위젯도 금액을 가려요. 날짜가 바뀌면 '오늘 쓴 돈'은 0원으로 보여요.
let WG_GROUP = "group.com.alllever.asset"
let WG_KEY = "widget"

struct WData: Decodable {
    var locked: Bool? = nil
    var empty: Bool? = nil
    var day: String? = nil
    var title: String? = nil
    var head: String? = nil
    var big: String? = nil
    var word: String? = nil
    var over: Bool? = nil
    var pct: Double? = nil
    var sub: String? = nil
    var subM: String? = nil
    var today: String? = nil
    var add: Bool? = nil
    var q: [WBtn]? = nil     // 바로 기록 버튼 (12/19)
    var tn: Double? = nil    // 오늘 쓴 돈(숫자)
    var rn: Double? = nil    // 예산 남은 돈(숫자)
    var bt: Double? = nil    // 이번 달 예산(숫자)
    static func load() -> WData {
        guard let s = UserDefaults(suiteName: WG_GROUP)?.string(forKey: WG_KEY), let d = s.data(using: .utf8),
              let v = try? JSONDecoder().decode(WData.self, from: d) else { return WData(empty: true) }
        return v
    }
    var showable: Bool { locked != true && empty != true && big != nil }
}

struct WEntry: TimelineEntry { let date: Date; let d: WData }

struct WProvider: TimelineProvider {
    func placeholder(in context: Context) -> WEntry {
        WEntry(date: Date(), d: WData(day: nil, title: "12월 예산", head: "12월 가계부", big: "57만원", word: "남음", pct: 0.62, sub: "150만원 중 62% 썼어요", subM: "예산 150만원 중 62%", today: "1.8만원", add: true))
    }
    func getSnapshot(in context: Context, completion: @escaping (WEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : WEntry(date: Date(), d: WData.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<WEntry>) -> Void) {
        let now = Date(), d = WData.load()
        let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
        completion(Timeline(entries: [WEntry(date: now, d: d), WEntry(date: midnight, d: d)], policy: .after(midnight)))   // 자정에 '오늘 쓴 돈'을 0원으로
    }
}

private func dyn(_ l: UInt32, _ dk: UInt32) -> Color {
    func c(_ h: UInt32) -> UIColor { UIColor(red: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
    return Color(UIColor { $0.userInterfaceStyle == .dark ? c(dk) : c(l) })
}
let wgBg = dyn(0xF9F9F6, 0x1A1D22), wgInk = dyn(0x1E2027, 0xECEEF1), wgSub = dyn(0x6E7178, 0x9AA2AD)
let wgTrack = dyn(0xE4E4DF, 0x2A2E35), wgAccent = dyn(0x4A5FC1, 0x7D8EE8), wgOver = dyn(0xE5484D, 0xFF6B6F)
let wgAddURL = URL(string: "com.alllever.asset://add")!

private func todayKey(_ date: Date) -> String {
    let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
    return f.string(from: date)
}

struct WHeader: View {
    let text: String
    var body: some View {
        HStack(spacing: 6) {
            Image("WidgetIcon").resizable().frame(width: 16, height: 16).clipShape(RoundedRectangle(cornerRadius: 4))
            Text(text).font(.system(size: 13, weight: .medium)).foregroundColor(wgSub).lineLimit(1)
        }
    }
}

struct WBar: View {
    let pct: Double
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(wgTrack)
                Capsule().fill(wgAccent).frame(width: CGFloat(max(0, min(1, pct))) * g.size.width)
            }
        }.frame(height: 7)
    }
}

struct WAmount: View {
    let d: WData
    var body: some View {
        HStack(alignment: .lastTextBaseline, spacing: 3) {
            Text(d.big ?? "").font(.system(size: 26, weight: .bold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.6)
            Text(d.word ?? "").font(.system(size: 13)).foregroundColor(d.over == true ? wgOver : wgSub)
        }
    }
}

struct WMessage: View {
    let locked: Bool
    var body: some View {
        VStack(spacing: 6) {
            if locked { Image(systemName: "lock").font(.system(size: 20)).foregroundColor(wgSub) }
            Text(locked ? "앱 잠금 중이라 금액을 가렸어요" : "앱을 열어 가계부를 연결하세요")
                .font(.system(size: 12)).foregroundColor(wgSub).multilineTextAlignment(.center)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct WAddButton: View {
    var body: some View {
        Link(destination: wgAddURL) {
            Image(systemName: "plus").font(.system(size: 22, weight: .semibold)).foregroundColor(.white)
                .frame(width: 50, height: 50).background(RoundedRectangle(cornerRadius: 15).fill(Color(red: 74/255, green: 95/255, blue: 193/255)))
        }.accessibilityLabel("거래 추가")
    }
}

struct SmallView: View {
    let e: WEntry
    var body: some View {
        let d = e.d
        VStack(alignment: .leading, spacing: 0) {
            WHeader(text: d.showable ? (d.title ?? "") : "머니머슬")
            if d.showable {
                WAmount(d: d).padding(.top, 10)
                if (d.pct ?? -1) >= 0 { WBar(pct: d.pct ?? 0).padding(.top, 12) }
                Text(d.sub ?? "").font(.system(size: 12)).foregroundColor(wgSub).lineLimit(2).padding(.top, 8)
                Spacer(minLength: 0)
            } else { WMessage(locked: d.locked == true) }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct MediumView: View {
    let e: WEntry
    var body: some View {
        let d = e.d
        let same = d.day == todayKey(e.date)
        VStack(alignment: .leading, spacing: 0) {
            WHeader(text: d.showable ? (d.head ?? "") : "머니머슬")
            HStack(alignment: .bottom, spacing: 12) {
                if d.showable {
                    VStack(alignment: .leading, spacing: 0) {
                        WAmount(d: d)
                        if (d.pct ?? -1) >= 0 { WBar(pct: d.pct ?? 0).padding(.top, 12) }
                        Text(d.subM ?? "").font(.system(size: 12)).foregroundColor(wgSub).lineLimit(1).padding(.top, 8)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    if let t = d.today, !t.isEmpty {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(same ? t : "0원").font(.system(size: 20, weight: .bold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.6)
                            Text("오늘 쓴 돈").font(.system(size: 12)).foregroundColor(wgSub)
                            Spacer(minLength: 0)
                        }.frame(maxHeight: .infinity, alignment: .top)
                    }
                } else { WMessage(locked: d.locked == true) }
                if d.locked == true || d.add == true { WAddButton() }
            }.padding(.top, 8)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

extension View {
    @ViewBuilder func wgBackground() -> some View {
        if #available(iOS 17.0, *) { self.containerBackground(wgBg, for: .widget) }
        else { self.padding(16).background(wgBg) }
    }
}

struct SmallWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneyMuscleSmall", provider: WProvider()) { e in SmallView(e: e).wgBackground() }
            .configurationDisplayName("이번 달 예산").description("이번 달 예산에서 남은 돈").supportedFamilies([.systemSmall])
    }
}
struct MediumWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneyMuscleMedium", provider: WProvider()) { e in MediumView(e: e).wgBackground() }
            .configurationDisplayName("가계부").description("이번 달 가계부와 오늘 쓴 돈, 거래 추가").supportedFamilies([.systemMedium])
    }
}


// ───────── 바로 기록 위젯 (12/19) ─────────
// 자주 쓰는 지출 버튼 4개. 누른 기록은 앱 그룹 저장소의 대기열(wq.queue)에만 쌓고, 앱을 열면 앱이 가져가 시트에 넣어요.
// 위젯은 구글 로그인·시트·인터넷에 접속하지 않아요. 앱 잠금 중이면 앱이 버튼을 넘기지 않아 버튼이 없어요.
// iOS 17부터 위젯 안에서 바로 누를 수 있고(App Intents), iOS 15·16은 누르면 앱이 열려 그 버튼으로 채운 거래 추가 창이 떠요.
struct WBtn: Codable { var k: String; var l: String; var a: Double; var f: Int }
struct WQItem: Codable { var id: String; var t: Double; var k: String; var a: Double }
struct WQState: Codable { var m: String; var s: Int; var k: String; var l: String; var a: Double; var id: String?; var at: Double }

enum WQ {
    static var ud: UserDefaults? { UserDefaults(suiteName: WG_GROUP) }
    static func queue() -> [WQItem] {
        guard let s = ud?.string(forKey: "wq.queue"), let d = s.data(using: .utf8), let v = try? JSONDecoder().decode([WQItem].self, from: d) else { return [] }
        return v
    }
    static func setQueue(_ q: [WQItem]) {
        if let d = try? JSONEncoder().encode(Array(q.suffix(200))), let s = String(data: d, encoding: .utf8) { ud?.set(s, forKey: "wq.queue") }
    }
    static func state(_ now: Date = Date()) -> WQState? {
        guard let s = ud?.string(forKey: "wq.st"), let d = s.data(using: .utf8), let v = try? JSONDecoder().decode(WQState.self, from: d) else { return nil }
        let age = now.timeIntervalSince1970 - v.at
        if v.m == "add" && age > 600 { return nil }      // 10분 지나면 원래 화면으로
        if v.m == "done" && age > 4 { return nil }       // '기록했어요'는 4초 정도
        return v
    }
    static func setState(_ v: WQState?) {
        guard let v = v, let d = try? JSONEncoder().encode(v), let s = String(data: d, encoding: .utf8) else { ud?.removeObject(forKey: "wq.st"); return }
        ud?.set(s, forKey: "wq.st")
    }
    static func newId() -> String {
        let c = Array("abcdefghijkmnpqrstuvwxyz23456789")
        return String((0..<12).map { _ in c[Int.random(in: 0..<c.count)] })
    }
    static func record(k: String, l: String, a: Double, slot: Int) {
        guard a > 0, a <= 1e10 else { return }
        let id = newId(), now = Date().timeIntervalSince1970 * 1000
        var q = queue(); q.append(WQItem(id: id, t: now, k: k, a: a)); setQueue(q)
        setState(WQState(m: "done", s: slot, k: k, l: l, a: a, id: id, at: Date().timeIntervalSince1970))
    }
    // 아직 앱에 안 넣은 기록: 오늘 것 합계 · 전체 합계
    static func pending(_ now: Date) -> (today: Double, all: Double) {
        let cal = Calendar.current; var t = 0.0, a = 0.0
        for e in queue() { a += e.a; if cal.isDate(Date(timeIntervalSince1970: e.t / 1000), inSameDayAs: now) { t += e.a } }
        return (t, a)
    }
}

func wonShort(_ n: Double) -> String {   // 앱의 shortWon과 같은 모양 (1.8만원, 57만원, 1억 2,000만원)
    let a = abs(n.rounded()), sg = n < 0 ? "-" : ""
    let g = NumberFormatter(); g.numberStyle = .decimal; g.locale = Locale(identifier: "ko_KR")
    func f(_ x: Double) -> String { g.string(from: NSNumber(value: x)) ?? String(Int(x)) }
    if a >= 1e8 { var e = (a / 1e8).rounded(.down), m = ((a.truncatingRemainder(dividingBy: 1e8)) / 1e4).rounded(); if m >= 10000 { e += 1; m = 0 }
        return sg + f(e) + "억" + (m > 0 ? " " + f(m) + "만" : "") + "원" }
    if a >= 1e5 { return sg + f((a / 1e4).rounded()) + "만원" }
    if a >= 1e4 { let v = (a / 1e3).rounded() / 10; return sg + (v == v.rounded() ? String(Int(v)) : String(v)) + "만원" }
    return sg + f(a) + "원"
}
func wonFull(_ n: Double) -> String {
    let g = NumberFormatter(); g.numberStyle = .decimal; g.locale = Locale(identifier: "ko_KR")
    return (g.string(from: NSNumber(value: n.rounded())) ?? String(Int(n))) + "원"
}

@available(iOS 17.0, *)
struct WQTap: AppIntent {
    static var title: LocalizedStringResource = "버튼 누르기"
    static var isDiscoverable: Bool = false
    @Parameter(title: "버튼") var slot: Int
    init() {}
    init(slot: Int) { self.slot = slot }
    func perform() async throws -> some IntentResult {
        let d = WData.load()
        guard d.locked != true, let q = d.q, slot >= 0, slot < q.count else { return .result() }
        let b = q[slot]
        if b.f == 1 && b.a > 0 { WQ.record(k: b.k, l: b.l, a: b.a, slot: slot) }
        else { WQ.setState(WQState(m: "add", s: slot, k: b.k, l: b.l, a: 0, id: nil, at: Date().timeIntervalSince1970)) }
        return .result()
    }
}
@available(iOS 17.0, *)
struct WQPlus: AppIntent {
    static var title: LocalizedStringResource = "금액 더하기"
    static var isDiscoverable: Bool = false
    @Parameter(title: "금액") var amount: Int
    init() {}
    init(amount: Int) { self.amount = amount }
    func perform() async throws -> some IntentResult {
        guard var st = WQ.state(), st.m == "add" else { return .result() }
        st.a = min(st.a + Double(amount), 1e9); st.at = Date().timeIntervalSince1970; WQ.setState(st)
        return .result()
    }
}
@available(iOS 17.0, *)
struct WQAct: AppIntent {   // clear 지우기 · back 원래 화면 · save 기록 · undo 취소
    static var title: LocalizedStringResource = "바로 기록"
    static var isDiscoverable: Bool = false
    @Parameter(title: "동작") var act: String
    init() {}
    init(act: String) { self.act = act }
    func perform() async throws -> some IntentResult {
        let st = WQ.state()
        switch act {
        case "clear": if var s = st, s.m == "add" { s.a = 0; s.at = Date().timeIntervalSince1970; WQ.setState(s) }
        case "save": if let s = st, s.m == "add", s.a > 0, WData.load().locked != true { WQ.record(k: s.k, l: s.l, a: s.a, slot: s.s) }
        case "undo": if let s = st, s.m == "done", let id = s.id { WQ.setQueue(WQ.queue().filter { $0.id != id }) }; WQ.setState(nil)
        default: WQ.setState(nil)
        }
        return .result()
    }
}

struct QEntry: TimelineEntry { let date: Date; let d: WData; let st: WQState?; let today: Double; let pend: Double }

struct QProvider: TimelineProvider {
    func sample() -> WData {
        WData(day: nil, title: "12월 예산", head: "12월 가계부", big: "57만원", word: "남음", pct: 0.62, sub: "150만원 중 62% 썼어요", subM: "예산 150만원 중 62%", today: "1.8만원", add: true,
              q: [WBtn(k: "", l: "커피", a: 4500, f: 1), WBtn(k: "", l: "점심", a: 0, f: 0), WBtn(k: "", l: "택시", a: 0, f: 0), WBtn(k: "", l: "편의점", a: 0, f: 0)], tn: 18000, rn: 570000, bt: 1500000)
    }
    func make(_ now: Date) -> QEntry {
        let d = WData.load(), p = WQ.pending(now)
        let base = d.day == todayKey(now) ? (d.tn ?? 0) : 0
        return QEntry(date: now, d: d, st: WQ.state(now), today: base + p.today, pend: p.all)
    }
    func placeholder(in context: Context) -> QEntry { QEntry(date: Date(), d: sample(), st: nil, today: 18000, pend: 0) }
    func getSnapshot(in context: Context, completion: @escaping (QEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : make(Date()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<QEntry>) -> Void) {
        let now = Date(), e = make(now), midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
        var list = [e]
        if let st = e.st {   // '기록했어요'·금액 더하기 화면이 끝나는 때 원래 화면으로
            let end = Date(timeIntervalSince1970: st.at + (st.m == "done" ? 4.2 : 601))
            if end > now { list.append(QEntry(date: end, d: e.d, st: nil, today: e.today, pend: e.pend)) }
        }
        list.append(make(midnight))
        list.sort { $0.date < $1.date }   // 자정 바로 전에 눌렀을 때도 시간 순서대로
        completion(Timeline(entries: list, policy: .after(midnight)))
    }
}

let wgChip = dyn(0xEDEDE8, 0x262A31)
let QPLUS = [10000, 5000, 1000, 100], QPLUS_L = ["+1만", "+5천", "+1천", "+100"]   // 12/19 사용자 결정: 가장 작은 단위 +100

struct QBtnLabel: View {
    let top: String; let bottom: String?; let big: Bool
    var body: some View {
        VStack(spacing: 3) {
            Text(top).font(.system(size: big ? 16 : 14, weight: .semibold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.7)
            if let b = bottom { Text(b).font(.system(size: 11)).foregroundColor(wgSub).lineLimit(1).minimumScaleFactor(0.7) }
        }.frame(maxWidth: .infinity, maxHeight: .infinity).padding(.horizontal, 4)
        .background(RoundedRectangle(cornerRadius: 14).fill(wgChip))
    }
}

// 버튼 하나: iOS 17은 위젯 안에서 바로, 15·16은 앱을 열어요
struct QSlot: View {
    let i: Int; let b: WBtn; let big: Bool
    var body: some View {
        let lab = QBtnLabel(top: b.l, bottom: b.f == 1 ? wonFull(b.a) : "금액 더하기", big: big)
        if #available(iOS 17.0, *) {
            Button(intent: WQTap(slot: i)) { lab }.buttonStyle(.plain).accessibilityLabel(b.f == 1 ? "\(b.l) \(wonFull(b.a)) 기록" : "\(b.l) 금액 더하기")
        } else {
            Link(destination: URL(string: "com.alllever.asset://quick?s=\(i)")!) { lab }
        }
    }
}

@available(iOS 17.0, *)
struct QAddPanel: View {   // 금액 더하기: [+1만][+5천][+1천][+100] · [지우기][기록]
    let st: WQState
    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                ForEach(0..<4, id: \.self) { i in
                    Button(intent: WQPlus(amount: QPLUS[i])) {
                        Text(QPLUS_L[i]).font(.system(size: 15, weight: .semibold)).foregroundColor(wgInk)
                            .frame(maxWidth: .infinity, maxHeight: .infinity).background(RoundedRectangle(cornerRadius: 12).fill(wgChip))
                    }.buttonStyle(.plain)
                }
            }
            HStack(spacing: 8) {
                Button(intent: WQAct(act: "clear")) {
                    Text("지우기").font(.system(size: 14, weight: .medium)).foregroundColor(wgSub)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).background(RoundedRectangle(cornerRadius: 12).fill(wgChip))
                }.buttonStyle(.plain)
                Button(intent: WQAct(act: "save")) {
                    Text("기록").font(.system(size: 15, weight: .bold)).foregroundColor(.white)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).background(RoundedRectangle(cornerRadius: 12).fill(Color(red: 74/255, green: 95/255, blue: 193/255).opacity(st.a > 0 ? 1 : 0.45)))
                }.buttonStyle(.plain)
            }
        }
    }
}

@available(iOS 17.0, *)
struct QAddHead: View {
    let st: WQState
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Button(intent: WQAct(act: "back")) {
                Text("‹ \(st.l)").font(.system(size: 15, weight: .semibold)).foregroundColor(wgInk).lineLimit(1)
            }.buttonStyle(.plain).accessibilityLabel("돌아가기")
            Spacer(minLength: 8)
            Text(wonFull(st.a)).font(.system(size: 22, weight: .bold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.6)
        }
    }
}

@available(iOS 17.0, *)
struct QDone: View {
    let st: WQState
    var body: some View {
        Button(intent: WQAct(act: "undo")) {
            VStack(spacing: 6) {
                Image(systemName: "checkmark.circle.fill").font(.system(size: 26)).foregroundColor(wgAccent)
                Text("\(st.l) \(wonFull(st.a)) 기록했어요").font(.system(size: 15, weight: .semibold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.7)
                Text("누르면 취소").font(.system(size: 12)).foregroundColor(wgSub)
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }.buttonStyle(.plain)
    }
}

struct QGrid: View {   // 버튼 4개: 중간 위젯은 한 줄, 큰 위젯은 2×2
    let q: [WBtn]; let big: Bool
    var body: some View {
        if big {
            VStack(spacing: 8) {
                HStack(spacing: 8) { ForEach(0..<2, id: \.self) { i in cell(i) } }
                HStack(spacing: 8) { ForEach(2..<4, id: \.self) { i in cell(i) } }
            }
        } else {
            HStack(spacing: 8) { ForEach(0..<4, id: \.self) { i in cell(i) } }
        }
    }
    @ViewBuilder func cell(_ i: Int) -> some View {
        if i < q.count { QSlot(i: i, b: q[i], big: big) } else { Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity) }
    }
}

struct QBody: View {   // 버튼 자리: 기록했어요 / 금액 더하기 / 버튼 4개
    let e: QEntry; let big: Bool
    var body: some View {
        if #available(iOS 17.0, *) { QBody17(e: e, big: big) } else { QButtons(q: e.d.q ?? [], big: big) }
    }
}
struct QButtons: View {
    let q: [WBtn]; let big: Bool
    var body: some View {
        if q.isEmpty {
            Text("버튼으로 쓸 지출 기록이 없어요").font(.system(size: 12)).foregroundColor(wgSub).frame(maxWidth: .infinity, maxHeight: .infinity)
        } else { QGrid(q: q, big: big) }
    }
}
@available(iOS 17.0, *)
struct QBody17: View {
    let e: QEntry; let big: Bool
    var body: some View {
        if let st = e.st, st.m == "done" { QDone(st: st) }
        else if let st = e.st, st.m == "add" { VStack(spacing: 10) { QAddHead(st: st); QAddPanel(st: st) } }
        else { QButtons(q: e.d.q ?? [], big: big) }
    }
}

struct QuickMediumView: View {
    let e: QEntry
    var body: some View {
        let d = e.d
        VStack(alignment: .leading, spacing: 10) {
            if d.locked == true || d.empty == true || d.q == nil { WHeader(text: "바로 기록"); WMessage(locked: d.locked == true) }
            else {
                if e.st == nil {
                    HStack(alignment: .firstTextBaseline) {
                        WHeader(text: "바로 기록"); Spacer(minLength: 8)
                        if d.tn != nil { Text("오늘 \(wonShort(e.today))").font(.system(size: 13, weight: .semibold)).foregroundColor(wgInk).lineLimit(1) }
                    }
                }
                QBody(e: e, big: false)
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct QuickLargeView: View {
    let e: QEntry
    var body: some View {
        let d = e.d
        VStack(alignment: .leading, spacing: 0) {
            WHeader(text: d.showable ? (d.title ?? "") : "바로 기록")
            if d.locked == true || d.empty == true || d.q == nil { WMessage(locked: d.locked == true) }
            else {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 0) {
                        if let rn = d.rn, let bt = d.bt, bt > 0 {
                            let rem = rn - e.pend, used = max(0, min(1, (bt - rem) / bt))
                            HStack(alignment: .lastTextBaseline, spacing: 3) {
                                Text(wonShort(abs(rem))).font(.system(size: 26, weight: .bold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.6)
                                Text(rem >= 0 ? "남음" : "넘음").font(.system(size: 13)).foregroundColor(rem < 0 ? wgOver : wgSub)
                            }
                            WBar(pct: used).padding(.top, 10)
                            Text("예산 \(wonShort(bt)) 중 \(Int((used * 100).rounded()))%").font(.system(size: 12)).foregroundColor(wgSub).lineLimit(1).padding(.top, 6)
                        } else { WAmount(d: d) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    if d.tn != nil {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(wonShort(e.today)).font(.system(size: 20, weight: .bold)).foregroundColor(wgInk).lineLimit(1).minimumScaleFactor(0.6)
                            Text("오늘 쓴 돈").font(.system(size: 12)).foregroundColor(wgSub)
                        }.padding(.leading, 12)
                    }
                }.padding(.top, 10)
                QBody(e: e, big: true).padding(.top, 14)
                Link(destination: wgAddURL) {
                    Text("직접 입력").font(.system(size: 14, weight: .medium)).foregroundColor(wgAccent)
                        .frame(maxWidth: .infinity).frame(height: 40).background(RoundedRectangle(cornerRadius: 12).stroke(wgTrack, lineWidth: 1.5))
                }.padding(.top, 10)
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct QuickMediumWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneyMuscleQuick", provider: QProvider()) { e in QuickMediumView(e: e).wgBackground() }
            .configurationDisplayName("바로 기록").description("자주 쓰는 지출을 바로 기록").supportedFamilies([.systemMedium])
    }
}
struct QuickLargeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MoneyMuscleQuickL", provider: QProvider()) { e in QuickLargeView(e: e).wgBackground() }
            .configurationDisplayName("예산 · 바로 기록").description("예산 남은 돈과 자주 쓰는 지출 바로 기록").supportedFamilies([.systemLarge])
    }
}

@main
struct MoneyMuscleWidgets: WidgetBundle {
    var body: some Widget { SmallWidget(); MediumWidget(); QuickMediumWidget(); QuickLargeWidget() }
}
