import SwiftUI

struct ReadingNumber: View {
    @Environment(\.nookline) private var palette
    let reading: ClimateReading?
    let size: CGFloat

    var body: some View {
        HStack(alignment: .top, spacing: size * 0.08) {
            Text(reading?.text ?? "—")
                .font(.system(size: size))
                .monospacedDigit()
                .tracking(-size * 0.045)
                .minimumScaleFactor(0.58)
            if let reading {
                Text(reading.unit)
                    .font(.system(size: size * 0.36, weight: .medium))
                    .padding(.top, size * 0.12)
                    .fixedSize()
            }
        }
        .foregroundStyle(palette.ink)
        .lineLimit(1)
    }
}

struct ReadingTile: View {
    @Environment(\.nookline) private var palette
    let metric: ClimateMetric
    let reading: ClimateReading?
    let size: CGFloat
    var day: ClimateDay?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Text(metric.title).font(.system(size: 12, weight: .medium))
                Image(systemName: "chevron.right")
                    .font(.system(size: 8, weight: .medium))
                    .foregroundStyle(palette.muted)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(palette.ink)
            ReadingNumber(reading: reading, size: size)
            Text(ClimateAPI.timeLabel(reading?.receivedAt))
            if let day {
                Text("24 小时 " + day.rangeLabel + metric.defaultUnit)
            }
        }
        .font(.system(size: 11))
        .monospacedDigit()
        .foregroundStyle(palette.muted)
        .lineLimit(1)
        .minimumScaleFactor(0.78)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
