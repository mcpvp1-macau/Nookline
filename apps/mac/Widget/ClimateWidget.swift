import Charts
import SwiftUI
import WidgetKit

struct ClimateEntry: TimelineEntry {
    let date: Date
    let climate: ClimateSnapshot
    let unavailable: Bool
    var days: [ClimateMetric: ClimateDay] = [:]
}

struct ClimateTimeline: TimelineProvider {
    func placeholder(in context: Context) -> ClimateEntry {
        ClimateEntry(date: .now, climate: .empty, unavailable: false)
    }

    func getSnapshot(in context: Context, completion: @escaping (ClimateEntry) -> Void) {
        Task { completion(await entry(for: context.family)) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ClimateEntry>) -> Void) {
        Task {
            let snapshot = await entry(for: context.family)
            let next = Date.now.addingTimeInterval(snapshot.unavailable ? 10 * 60 : 20 * 60)
            completion(Timeline(entries: [snapshot], policy: .after(next)))
        }
    }

    private func entry(for family: WidgetFamily) async -> ClimateEntry {
        do {
            let climate = try await ClimateAPI.latest()
            let now = Date.now
            var entry = ClimateEntry(date: now, climate: climate, unavailable: false)
            if family != .systemSmall {
                async let temperature = ClimateAPI.lastDay(deviceID: climate.deviceID, metric: .temperature, now: now)
                async let humidity = ClimateAPI.lastDay(deviceID: climate.deviceID, metric: .humidity, now: now)
                entry.days = await [ClimateMetric.temperature: temperature, .humidity: humidity].compactMapValues { $0 }
            }
            return entry
        } catch {
            return ClimateEntry(date: .now, climate: .empty, unavailable: true)
        }
    }
}

struct ClimateWidgetView: View {
    let entry: ClimateEntry
    let family: WidgetFamily
    private var compact: Bool { family == .systemSmall }

    @Environment(\.nookline) private var palette

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                if !compact {
                    Text("室内环境").font(.system(size: 14, weight: .semibold))
                    Spacer(minLength: 4)
                }
                ComfortStatus(comfort: entry.climate.comfort, compact: compact)
            }
            if entry.unavailable {
                Spacer()
                Text("暂时无法连接").font(.headline)
                Text("点击查看历史").font(.caption).foregroundStyle(palette.muted)
                Spacer()
            } else if compact {
                Spacer(minLength: 2)
                ForEach(ClimateMetric.allCases) { metric in
                    HStack(spacing: 3) {
                        Text(metric.title).font(.system(size: 11, weight: .medium))
                        Spacer(minLength: 0)
                        ReadingNumber(reading: entry.climate[metric], size: 34)
                    }
                    .accessibilityElement(children: .combine)
                }
                Spacer(minLength: 2)
                Text(ClimateAPI.timeLabel(entry.climate.lastReading))
                    .font(.system(size: 10))
                    .monospacedDigit()
                    .foregroundStyle(palette.muted)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            } else {
                Spacer(minLength: 5)
                HStack(alignment: .top, spacing: 14) {
                    ForEach(ClimateMetric.allCases) { metric in
                        Link(destination: ClimateAPI.action(for: metric, deviceID: entry.climate.deviceID)) {
                            ReadingTile(metric: metric, reading: entry.climate[metric],
                                        size: family == .systemLarge ? 46 : 41, day: entry.days[metric])
                        }
                    }
                }
                if family == .systemLarge {
                    Spacer(minLength: 6)
                    Rectangle().fill(palette.line).frame(height: 1)
                    Spacer(minLength: 6)
                    Text("过去 24 小时趋势").font(.system(size: 12, weight: .semibold))
                    ForEach(ClimateMetric.allCases) { metric in
                        Spacer(minLength: 6)
                        WidgetTrend(metric: metric, day: entry.days[metric], end: entry.date)
                    }
                }
            }
        }
        .foregroundStyle(palette.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .containerBackground(for: .widget) { palette.background }
        .widgetURL(ClimateAPI.action(for: .temperature, deviceID: entry.climate.deviceID))
    }
}

private struct WidgetTrend: View {
    @Environment(\.nookline) private var palette
    let metric: ClimateMetric
    let day: ClimateDay?
    let end: Date

    private var color: Color { metric == .temperature ? palette.accent : palette.humidity }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(metric.title).font(.system(size: 11, weight: .medium))
            if let day {
                Chart {
                    ForEach(day.points) { point in
                        LineMark(x: .value("时间", point.at), y: .value(metric.title, point.value),
                                 series: .value("数据区间", point.segment))
                            .interpolationMethod(.stepEnd)
                            .foregroundStyle(color)
                            .lineStyle(StrokeStyle(lineWidth: 1.5, lineCap: .round))
                    }
                    if let last = day.points.last {
                        PointMark(x: .value("时间", last.at), y: .value(metric.title, last.value))
                            .foregroundStyle(color)
                            .symbolSize(20)
                    }
                }
                .chartXAxis(.hidden)
                .chartYAxis(.hidden)
                .chartXScale(domain: end.addingTimeInterval(-86_400)...end, range: .plotDimension(padding: 3))
                .chartYScale(domain: (day.minimum - 0.5)...(day.maximum + 0.5))
                .background {
                    VStack {
                        Rectangle().fill(palette.line).frame(height: 0.5)
                        Spacer()
                        Rectangle().fill(palette.line).frame(height: 0.5)
                    }
                }
                .accessibilityLabel("过去 24 小时" + metric.title + "范围 " + day.rangeLabel)
                .frame(minHeight: 28, idealHeight: 51, maxHeight: 56)
            } else {
                Text("暂无历史").font(.caption).foregroundStyle(palette.muted).frame(height: 44)
            }
        }
    }
}

struct NooklineClimate: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NooklineClimate", provider: ClimateTimeline()) { entry in
            ClimateWidgetFamilyView(entry: entry)
        }
        .configurationDisplayName("Nookline 温湿度")
        .description("温湿度、THI 舒适度和最近更新时间。中号显示近 24 小时范围，大号加上趋势。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct ClimateWidgetFamilyView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ClimateEntry

    var body: some View { ClimateWidgetView(entry: entry, family: family) }
}

@main
struct NooklineWidgets: WidgetBundle {
    var body: some Widget { NooklineClimate() }
}
