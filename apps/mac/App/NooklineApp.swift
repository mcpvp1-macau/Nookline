import AppKit
import SwiftUI
import WidgetKit

@MainActor
final class ClimateStore: ObservableObject {
    @Published private(set) var snapshot = ClimateSnapshot.empty
    @Published private(set) var connected: Bool?
    private var refreshTask: Task<Void, Never>?
    private var isRefreshing = false

    func start() {
        guard refreshTask == nil else { return }
        refreshTask = Task { [weak self] in
            while !Task.isCancelled {
                await self?.refresh()
                try? await Task.sleep(for: .seconds(10))
            }
        }
    }

    func refresh() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }
        do {
            snapshot = try await ClimateAPI.latest()
            connected = true
        } catch {
            connected = false
        }
    }

    var status: String {
        switch connected {
        case true: "已连接 Nookline"
        case false: snapshot == .empty ? "暂时无法连接 Nookline" : "连接已断开 · 显示上次读数"
        case nil: "正在读取温湿度"
        }
    }

    var menuLabel: String {
        let values = ClimateMetric.allCases.compactMap { metric in
            snapshot[metric].map { $0.text + (metric == .temperature ? "°" : "%") }
        }
        return values.isEmpty ? "Nookline" : values.joined(separator: " · ")
    }
}

@main
struct NooklineApp: App {
    @StateObject private var store = ClimateStore()
    @AppStorage("showMenuBar") private var showMenuBar = true

    var body: some Scene {
        WindowGroup("Nookline", id: "dashboard") {
            ContentPanel(store: store, showMenuBar: $showMenuBar, inMenu: false)
                .frame(minWidth: 360, idealWidth: 400, minHeight: 260)
                .task { store.start() }
                .onOpenURL { url in
                    if let web = ClimateAPI.website(for: url) {
                        NSWorkspace.shared.open(web)
                    }
                }
        }
        .defaultSize(width: 400, height: 285)
        .windowResizability(.contentSize)

        MenuBarExtra(isInserted: $showMenuBar) {
            ContentPanel(store: store, showMenuBar: $showMenuBar, inMenu: true)
                .frame(width: 310)
        } label: {
            Label { Text(store.menuLabel).monospacedDigit() } icon: { Image(nsImage: NooklineMark.menuIcon) }
                .help(store.status)
                .task { store.start() }
        }
        .menuBarExtraStyle(.window)
    }
}
