[← Nookline](../README.md)　 /　 [部署指南](setup.md)

# 从网关到终端

**判断设备能否接入，先看数据。** 在 Home Assistant 的开发者工具里找到实体，检查它的状态、单位、更新时间和历史。一个能稳定提供 °C 温度的实体，无论来自哪种网关，终端都可以用同一套温度视图。

![设备、网关、Home Assistant、Nookline 和终端的关系](images/flow.png)

## 兼容矩阵

| 输入或终端 | 支持方式 | 要满足的条件 |
| --- | --- | --- |
| ESP32-S3 + BLE | 提供 [ESPHome 配置](../examples/esp32/README.md) | HA 能解码设备广播，部分设备需要绑定密钥 |
| Zigbee | 通过 [ZHA](https://www.home-assistant.io/integrations/zha/) 或上游桥接 | 已有协调器，HA 已生成可用实体 |
| Matter | 通过 [HA Matter 集成](https://www.home-assistant.io/integrations/matter/) | 上游已经配网，并暴露对应属性 |
| MQTT | 通过 [HA MQTT 集成](https://www.home-assistant.io/integrations/mqtt/) | 先在 HA 将消息映射为实体，Nookline 不直连 broker |
| Wi-Fi、厂商网关 | 通过各自 HA 集成 | 更新速度和云端依赖取决于集成 |
| 其他数据源 | 需要适配器 | 实现状态查询与时间序列接口，在工厂中注册 |
| Web / PWA | 自适应浏览器客户端 | 可查看已配置设备及其指标。概览优先展示首个环境设备和体重设备 |
| Mac App / WidgetKit | SwiftUI 原生客户端 | macOS 14+，使用本机 8910 端口，展示首个含温度或湿度的设备 |
| iPhone / iPad | Safari 网页与 Scriptable 小组件 | 可达的私有 HTTPS 地址。脚本默认选第一个温湿度设备，可在 Parameter 中填设备 ID |

以上是接入路径。仓库不声称对所有型号做过硬件认证。ESPHome 示例只实现蓝牙代理，不能把 ESP32-S3 当作 Zigbee 协调器。控制、配对、OTA、告警和自动化仍由上游负责。

### 一次真实的替换需要改什么

假设原先使用蓝牙温度计，后来用另一只经 Zigbee 接入的传感器替代。保留 `indoor` 和 `temperature`，在 `.local/settings/devices.json` 里只改下面的一行。

```diff
- "entity": "sensor.ble_temperature",
+ "entity": "sensor.zigbee_temperature",
```

重启使用中的面板服务，历史链接仍为 `/#history?device=indoor&metric=temperature`。新查询读取新实体的历史。如果要保留两个来源供对照，给新设备另建 ID，保留旧映射。历史不会跨实体自动拼接。[替换映射测试](../services/panel/tests/test_portability.py) 校验了客户端 ID、温度值和体感计算。

## 怎么描述一个设备

下例是一个可独立使用的完整配置。对照 HA 的实体列表替换 `entity`。没有秤也能运行。

```json
[
  {
    "id": "indoor",
    "kind": "climate_sensor",
    "label": "室内传感器",
    "room": "客厅",
    "metrics": [
      {"key": "temperature", "label": "温度", "kind": "temperature", "unit": "°C", "entity": "sensor.indoor_temperature", "history": ["raw", "hour"]},
      {"key": "humidity", "label": "相对湿度", "kind": "humidity", "unit": "%", "entity": "sensor.indoor_humidity", "history": ["raw", "hour"]}
    ]
  }
]
```

- `id` 必须全局唯一。`key` 在设备内唯一。跨端温湿度请固定使用 `temperature`、`humidity` 两个键。`kind` 决定展示方式。
- 实体名不可重复。数值型指标要写单位，数值须已在上游转换为对应单位。仅改标签不会完成华氏度换算。
- 温度和湿度必须来自同一设备，有时间戳，分别使用 °C、%。THI 采用两项中更早的上报时间，见 [计算与参考](credits.md)。
- `history` 可省略。启用 `raw` 前确认 Recorder 记录了该实体，启用 `hour` 前确认该实体具有长期统计。文本状态适合设备页，数值图不绘制枚举值。
- 增加气压、照度或电池等数值指标时，可以复用设备页和历史页。新增专属首页布局、控制交互和小组件需要客户端代码。

<a id="contract"></a>
## 用一份契约接更多终端

所有端点都是只读 GET。[完整 OpenAPI](../contracts/openapi.json) · [Python 模型](../services/panel/nookline/models.py) · [TypeScript 类型](../apps/web/src/api-schema.ts)

| 端点 | 返回或约束 |
| --- | --- |
| `/healthz` · `/readyz` | 进程存活 · 存在可读实体且称重源能读取。就绪不代表每个传感器都在线 |
| `/api/v1/devices` | 稳定 ID、指标键、单位、来源与支持的历史粒度 |
| `/api/v1/overview` | `provider`、设备状态、读数、时间与可选的 `thermal_comfort` |
| `/api/v1/history` | 传入 `device_id`、`metric`、带时区的 `start` 与 `end`，可选 `resolution=raw` 或 `hour` |
| `/api/v1/weigh-ins` | 启用记录后的体重及时间。所有能访问面板的客户端均可读取 |

```sh
curl -fsS http://127.0.0.1:8910/api/v1/overview
curl -fsSG http://127.0.0.1:8910/api/v1/history \
  --data-urlencode device_id=indoor --data-urlencode metric=temperature \
  --data-urlencode start=2025-01-01T00:00:00Z --data-urlencode end=2025-01-02T00:00:00Z
```

演示模式按请求时段生成模拟环境数据。实机查询请换成有记录的时间段。区间是左闭右开，输出 UTC。HA 原始历史最长 10 天，小时统计或体重最长 366 天，每次最多 10,000 个点。`truncated=true` 时缩短窗口。原始序列使用 `initial_state` 表示起点状态，显式不可用用空值表示。没有新上报不等同于设备在线。

### 新增适配器

1. 参考 [DemoHome](../services/panel/nookline/demo.py)，实现 [HomeSource](../services/panel/nookline/sources.py) 的 `name`、`states(metrics)` 和 `history(metric, start, end, resolution)`。
2. 返回以实体名为键的 `Reading` 和按时间排序的 `HistorySlice`。保留真实时间、不可用区间和单位，禁止用 0 填补缺值。
3. 在 [from_environment](../services/panel/nookline/app.py) 注册数据源和必要的只读配置。使用已有字段即可复用客户端。如果变更契约，请同步维护 OpenAPI、网页和 Swift 解码器。
4. 用合成样本测试缺值、重复设备、切换实体、起点状态和离线恢复。提交方式见 [贡献指南](../CONTRIBUTING.md)。
