import Foundation

enum ClimateMetric: String, CaseIterable, Codable, Identifiable {
    case temperature
    case humidity

    var id: Self { self }
    var title: String { self == .temperature ? "温度" : "湿度" }
    var symbol: String { self == .temperature ? "thermometer.medium" : "drop.fill" }
    var defaultUnit: String { self == .temperature ? "°C" : "%" }
}

struct ClimateReading: Equatable {
    let value: Double
    let unit: String
    let receivedAt: Date?

    var text: String {
        value.formatted(.number.precision(.fractionLength(0...2)))
    }
}

struct ThermalComfort: Decodable, Equatable {
    enum Band: String, Decodable {
        case cold, comfortable, slightlyWarm = "slightly_warm", warm, hot, veryHot = "very_hot", extreme
    }

    let thi: Double
    let band: Band
    let label: String
    let basedOn: String

    var text: String { thi.formatted(.number.precision(.fractionLength(2))) }
}

struct ClimateDay {
    struct Point: Identifiable {
        let at: Date
        let value: Double
        let segment: Int
        var id: Date { at }
    }

    let points: [Point]
    let minimum: Double
    let maximum: Double

    var rangeLabel: String {
        let style = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...1))
        return minimum.formatted(style) + "–" + maximum.formatted(style)
    }
}

struct ClimateSnapshot: Equatable {
    let deviceID: String
    let temperature: ClimateReading?
    let humidity: ClimateReading?
    let comfort: ThermalComfort?

    static let empty = Self(deviceID: "", temperature: nil, humidity: nil, comfort: nil)

    subscript(metric: ClimateMetric) -> ClimateReading? {
        metric == .temperature ? temperature : humidity
    }

    var lastReading: Date? {
        [temperature?.receivedAt, humidity?.receivedAt].compactMap { $0 }.max()
    }
}

enum ClimateAPI {
    static let site = URL(string: "http://127.0.0.1:8910/")!
    static let historyActionScheme = "nookline"

    static func latest() async throws -> ClimateSnapshot {
        try decode(await payload(site.appending(path: "api/v1/overview")))
    }

    static func lastDay(deviceID: String, metric: ClimateMetric, now: Date) async -> ClimateDay? {
        guard !deviceID.isEmpty else { return nil }
        let since = now.addingTimeInterval(-86_400)
        var url = URLComponents(url: site.appending(path: "api/v1/history"), resolvingAgainstBaseURL: false)!
        url.queryItems = [
            URLQueryItem(name: "device_id", value: deviceID),
            URLQueryItem(name: "metric", value: metric.rawValue),
            URLQueryItem(name: "start", value: since.ISO8601Format()),
            URLQueryItem(name: "end", value: now.ISO8601Format()),
        ]
        guard let address = url.url, let data = try? await payload(address) else { return nil }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        guard let history = try? decoder.decode(History.self, from: data) else { return nil }
        var points: [ClimateDay.Point] = []
        var segment = 0
        if let value = history.initialState?.value {
            points.append(.init(at: since, value: value, segment: segment))
        }
        for sample in history.points {
            guard let time = parseTimestamp(sample.at) else { continue }
            if let value = sample.value {
                points.append(.init(at: time, value: value, segment: segment))
            } else {
                segment += 1
            }
        }
        if let last = points.last, last.segment == segment, !history.truncated, last.at < now {
            points.append(.init(at: now, value: last.value, segment: segment))
        }
        let values = points.map(\.value)
        guard let low = values.min(), let high = values.max() else { return nil }
        return ClimateDay(points: points, minimum: low, maximum: high)
    }

    private static func payload(_ url: URL) async throws -> Data {
        var request = URLRequest(url: url)
        request.timeoutInterval = 6
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            throw URLError(.badServerResponse)
        }
        return data
    }

    static func decode(_ data: Data) throws -> ClimateSnapshot {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let overview = try decoder.decode(Overview.self, from: data)
        let climateDevices = overview.devices.filter { device in
            device.metrics.contains { ClimateMetric(rawValue: $0.metric.kind) != nil }
        }
        guard let device = climateDevices.first else {
            return .empty
        }
        func collect(_ metric: ClimateMetric) -> ClimateReading? {
            guard let item = device.metrics.first(where: { $0.metric.kind == metric.rawValue }),
                  item.reading.status == "available",
                  let value = item.reading.value,
                  value.isFinite else { return nil }
            return ClimateReading(
                value: value,
                unit: item.metric.unit ?? metric.defaultUnit,
                receivedAt: item.reading.receivedAt.flatMap(parseTimestamp)
            )
        }
        return ClimateSnapshot(
            deviceID: device.id, temperature: collect(.temperature), humidity: collect(.humidity),
            comfort: device.thermalComfort
        )
    }

    static func action(for metric: ClimateMetric, deviceID: String) -> URL {
        var action = URLComponents()
        action.scheme = historyActionScheme
        action.host = "history"
        action.queryItems = query(metric: metric, deviceID: deviceID)
        return action.url!
    }

    static func website(for action: URL) -> URL? {
        guard let action = URLComponents(url: action, resolvingAgainstBaseURL: false),
              action.scheme == historyActionScheme,
              action.host == "history" else { return nil }
        let items = action.queryItems ?? []
        let metric = items.first { $0.name == "metric" }?.value.flatMap(ClimateMetric.init(rawValue:)) ?? .temperature
        let deviceID = items.first { $0.name == "device" }?.value ?? ""
        return history(for: metric, deviceID: deviceID)
    }

    static func history(for metric: ClimateMetric, deviceID: String) -> URL {
        var url = URLComponents(url: site, resolvingAgainstBaseURL: false)!
        var filters = URLComponents()
        filters.queryItems = query(metric: metric, deviceID: deviceID)
        url.percentEncodedFragment = "history?" + (filters.percentEncodedQuery ?? "")
        return url.url!
    }

    static func timeLabel(_ date: Date?) -> String {
        guard let date else { return "暂无更新时间" }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = TimeZone(identifier: "Asia/Shanghai")
        formatter.doesRelativeDateFormatting = false
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = formatter.timeZone
        formatter.dateFormat = calendar.isDateInToday(date) ? "HH:mm" : "MM-dd HH:mm"
        return formatter.string(from: date) + " 更新"
    }

    private static func parseTimestamp(_ timestamp: String) -> Date? {
        (try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(timestamp))
            ?? (try? Date.ISO8601FormatStyle().parse(timestamp))
    }

    private static func query(metric: ClimateMetric, deviceID: String) -> [URLQueryItem] {
        [URLQueryItem(name: "device", value: deviceID), URLQueryItem(name: "metric", value: metric.rawValue)]
    }

    private struct Overview: Decodable {
        let devices: [Device]
    }

    private struct Device: Decodable {
        let id: String
        let metrics: [MetricState]
        let thermalComfort: ThermalComfort?
    }

    private struct MetricState: Decodable {
        let metric: Metric
        let reading: Reading
    }

    private struct Metric: Decodable {
        let kind: String
        let unit: String?
    }

    private struct History: Decodable {
        struct Sample: Decodable {
            let at: String
            let value: Double?
        }

        let points: [Sample]
        let initialState: Sample?
        let truncated: Bool
    }

    private struct Reading: Decodable {
        let value: Double?
        let status: String
        let receivedAt: String?

        init(from decoder: any Decoder) throws {
            let fields = try decoder.container(keyedBy: CodingKeys.self)
            // The shared API also includes binary entities whose values are strings.
            value = try? fields.decode(Double.self, forKey: .value)
            status = try fields.decode(String.self, forKey: .status)
            receivedAt = try fields.decodeIfPresent(String.self, forKey: .receivedAt)
        }

        private enum CodingKeys: String, CodingKey { case value, status, receivedAt }
    }
}
