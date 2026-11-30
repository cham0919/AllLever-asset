import WidgetKit
import SwiftUI
import UIKit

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

@main
struct MoneyMuscleWidgets: WidgetBundle {
    var body: some Widget { SmallWidget(); MediumWidget() }
}
