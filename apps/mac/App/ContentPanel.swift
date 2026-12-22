import SwiftUI
import WidgetKit

struct ContentPanel: View {
    @ObservedObject var store: ClimateStore
    @Binding var showMenuBar: Bool
    let inMenu: Bool
    @Environment(\.openURL) private var openURL
    @Environment(\.openWindow) private var openWindow
    @Environment(\.nookline) private var palette

    var body: some View {
        VStack(alignment: .leading, spacing: inMenu ? 14 : 12) {
            HStack(spacing: 7) {
                Image(nsImage: NooklineMark.panelIcon(palette)).accessibilityHidden(true)
                Text("室内温湿度").font(.system(size: 15, weight: .semibold))
                Spacer(minLength: 4)
                if let comfort = store.snapshot.comfort {
                    ComfortStatus(comfort: comfort)
                }
                Button {
                    Task { await store.refresh() }
                } label: {
                    Image(systemName: "arrow.clockwise")
                        .font(.system(size: 13, weight: .medium))
                        .frame(width: 24, height: 24)
                        .contentShape(Rectangle())
                }
                .help("刷新温湿度")
                .accessibilityLabel("刷新温湿度")
            }
            HStack(spacing: 14) {
                ForEach(ClimateMetric.allCases) { metric in
                    Button {
                        openURL(ClimateAPI.history(for: metric, deviceID: store.snapshot.deviceID))
                    } label: {
                        ReadingTile(metric: metric, reading: store.snapshot[metric], size: inMenu ? 39 : 46)
                    }
                    .help("查看" + metric.title + "历史")
                }
            }
            Text(store.status)
                .font(.system(size: 11))
                .foregroundStyle(store.connected == false ? palette.alert : palette.muted)
            Rectangle().fill(palette.line).frame(height: 1)
            if inMenu {
                HStack {
                    Button("打开 Nookline") { openWindow(id: "dashboard") }
                    Spacer()
                    Button("隐藏菜单栏") { showMenuBar = false }
                }
            } else {
                Toggle("在菜单栏显示温湿度", isOn: $showMenuBar)
                    .toggleStyle(.switch)
                    .controlSize(.small)
                HStack {
                    Button("打开网页面板") { openURL(ClimateAPI.site) }
                    Spacer()
                    Button("刷新桌面小组件") {
                        WidgetCenter.shared.reloadTimelines(ofKind: "NooklineClimate")
                    }
                }
            }
        }
        .buttonStyle(PanelButtonStyle())
        .font(.system(size: 13, weight: .medium))
        .tint(palette.accent)
        .foregroundStyle(palette.ink)
        .padding(.horizontal, inMenu ? 16 : 22)
        .padding(.vertical, 16)
        .frame(maxWidth: .infinity, maxHeight: inMenu ? nil : .infinity, alignment: .topLeading)
        .background(palette.background)
    }
}

private struct PanelButtonStyle: ButtonStyle {
    @Environment(\.nookline) private var palette

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(configuration.isPressed ? palette.warm : palette.ink)
            .opacity(configuration.isPressed ? 0.55 : 1)
    }
}
