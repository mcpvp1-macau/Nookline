import SwiftUI

// Mirrors the semantic colors in apps/web/src/style.css.
struct NooklinePalette {
    let dark: Bool

    private func pair(_ light: UInt32, _ night: UInt32) -> Color {
        let rgb = dark ? night : light
        return Color(.sRGB, red: Double(rgb >> 16) / 255,
                     green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }

    var background: Color { pair(0xffffff, 0x151617) }
    var ink: Color { pair(0x191a1c, 0xf2f3f4) }
    var muted: Color { pair(0x696c71, 0xaaacb0) }
    var line: Color { pair(0xe4e5e6, 0x353638) }
    var accent: Color { pair(0xe74d19, 0xff794e) }
    var warm: Color { pair(0xbf420e, 0xff8b60) }
    var humidity: Color { pair(0x1765b5, 0x72baff) }
    var alert: Color { pair(0xb52e1b, 0xff8478) }
    var success: Color { pair(0x26765c, 0x80cdb2) }
}

extension EnvironmentValues {
    var nookline: NooklinePalette { NooklinePalette(dark: colorScheme == .dark) }
}

struct ComfortStatus: View {
    @Environment(\.nookline) private var palette
    let comfort: ThermalComfort?
    var compact = false

    private var icon: (symbol: String, color: Color) {
        switch comfort?.band {
        case .cold: ("snowflake", palette.humidity)
        case .comfortable: ("face.smiling", palette.success)
        case .slightlyWarm, .warm: ("sun.max", palette.warm)
        case .hot, .veryHot, .extreme: ("flame", palette.alert)
        case nil: ("questionmark.circle", palette.muted)
        }
    }

    var body: some View {
        HStack(spacing: compact ? 4 : 8) {
            HStack(spacing: 4) {
                Image(systemName: icon.symbol).accessibilityHidden(true)
                Text(comfort?.label ?? "待评估")
            }
            .font(.system(size: compact ? 11 : 12, weight: .medium))
            .foregroundStyle(icon.color)
            if compact { Spacer(minLength: 0) }
            Text("THI " + (comfort?.text ?? "—"))
                .font(.system(size: compact ? 10 : 11))
                .monospacedDigit()
                .foregroundStyle(palette.muted)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .accessibilityElement(children: .combine)
    }
}
