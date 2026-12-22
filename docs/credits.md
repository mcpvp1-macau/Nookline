[← Nookline](../README.md)

# 致谢与参考资料

这条链路从设备发出的一次广播开始，到屏幕上的一个数字结束。感谢每一段背后的开发者、维护者和文档作者。

| 层 | 项目与贡献 |
| --- | --- |
| 设备 | [ESPHome Bluetooth Proxy](https://esphome.io/components/bluetooth_proxy/) 让 ESP32 代收蓝牙广播。[Home Assistant](https://github.com/home-assistant/core) 提供实体、历史、统计和设备集成，包括 [Xiaomi BLE](https://www.home-assistant.io/integrations/xiaomi_ble/)。 |
| 存储与网络 | [SQLite](https://sqlite.org/) 支持只读历史查询。[HTTPX](https://github.com/encode/httpx) 和 [websockets](https://github.com/python-websockets/websockets) 连接 HA。 |
| API | [FastAPI](https://github.com/fastapi/fastapi)、[Starlette](https://github.com/Kludex/starlette)、[Pydantic](https://github.com/pydantic/pydantic)、[Uvicorn](https://github.com/Kludex/uvicorn) 提供路由、验证和服务进程。 |
| 客户端 | [React](https://github.com/facebook/react)、[TypeScript](https://github.com/microsoft/TypeScript)、[Vite](https://github.com/vitejs/vite)、[openapi-typescript](https://github.com/openapi-ts/openapi-typescript) 支持类型化网页。[Apache ECharts](https://echarts.apache.org/) 绘制历史，[Lucide](https://lucide.dev/) 提供界面图标。 |
| 系统集成 | [SwiftUI](https://developer.apple.com/xcode/swiftui/)、[WidgetKit](https://developer.apple.com/widgets/)、[Swift Charts](https://developer.apple.com/documentation/charts) 和 [Scriptable](https://scriptable.app/docs/) 提供原生桌面与主屏幕组件。 |
| 部署 | [Docker Compose](https://github.com/docker/compose) 组织服务与只读挂载。[Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) 提供可选的私网 HTTPS 访问。 |

### 舒适度如何计算

采用 Thom 温湿不适指数的摄氏度形式，`T` 是摄氏温度，`RH` 是百分比相对湿度。

```text
THI = T − (0.55 − 0.0055 × RH) × (T − 14.5)
```

[公式和分档参考](https://www.mdpi.com/3042-5743/35/1/48) · [WHO Housing and Health Guidelines](https://www.who.int/publications/i/item/9789241550376) · [实现](../services/panel/nookline/comfort.py)

界面将 THI 分档简写为「适宜、略暖、偏热、闷热、很热、极热」。室温低于 18 °C 时另行显示「偏冷」。标签是产品的简化表达，实际体感还取决于衣着、活动和风速。请勿用作健康诊断或安全告警。

### 项目展示

首页的信息组织参考了 [Immich](https://github.com/immich-app/immich)、[Homepage](https://github.com/gethomepage/homepage)、[Actual Budget](https://github.com/actualbudget/actual) 与 [Uptime Kuma](https://github.com/louislam/uptime-kuma) 展示产品、快速上手和贡献指南的方式。图示使用 Nookline 的界面与模拟数据。

### 许可边界

Nookline 自有代码和文档依 [MIT](../LICENSE) 发布。第三方库、平台、商标、设备固件与外部项目保留各自的许可和权利。分发编译产物请保留适用的上游许可证、版权和 NOTICE。依赖版本见 [npm 锁文件](../apps/web/package-lock.json) 和 [Python 依赖](../services/panel/requirements.txt)。此项目独立维护，不代表上述项目或厂商。
