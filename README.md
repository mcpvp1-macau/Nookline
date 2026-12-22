<p align="center">
  <img src="docs/images/cover.png" width="100%" alt="Nookline · From gateway to glance. 一个本地 API，把家庭传感器接到网页和小组件。">
</p>

<p align="center">
  <strong>简体中文</strong>　·　<a href="README.en.md">English</a>
</p>
<p align="center">
  <a href="#start">本地试用</a>　 /　 <a href="docs/compatibility.md">兼容性</a>　 /　 <a href="docs/setup.md">接入设备</a>　 /　 <a href="contracts/openapi.json">OpenAPI</a>　 /　 <a href="#credits">致谢</a>
</p>

# Nookline

**从家庭网关到终端设备的本地数据引擎。** 把不同网关接入 Home Assistant 的读数，整理成一套稳定的设备、指标和历史接口。网页、Mac 桌面和 iPhone 主屏幕都能读这套接口。

最早想解决的事情很小。看一眼室内温度，不必掏出手机找应用。称完体重，不必等着蓝牙同步。后来发现，换一只传感器时，最不想做的是把每块屏幕都改一遍。

所以 Nookline 把**设备在家里叫什么**和**网关怎么称呼它**分开。今天用 ESP32 接收蓝牙广播，明天换成 Zigbee 温湿度计，只要 Home Assistant 能提供相同单位的实体，就可以在一处改映射，继续用原来的历史链接和小组件。

![同一套演示数据，桌面浅色网页与手机深色网页并排显示温湿度、舒适度和体重](docs/images/overview.png)

<sub>本页截图全部来自模拟数据。网页界面目前使用简体中文，时间按北京时间显示。</sub>

<a id="start"></a>
## 先看它跑起来

安装 Git 和带 Compose 的 Docker。演示模式自带模拟数据，不需要硬件、Home Assistant 账号或访问令牌。

```sh
git clone https://github.com/mcpvp1-macau/Nookline.git
cd Nookline
docker compose up -d --build --wait
```

打开 [本机面板](http://127.0.0.1:8910/)，试试切换湿度曲线，再点温度数字查看历史。开发者可以从 [交互式 API 文档](http://127.0.0.1:8910/docs) 开始。运行 `docker compose down` 停止演示。

**准备接入自己的设备？**　[使用 Home Assistant API](docs/setup.md#api)　·　[读取本地 SQLite](docs/setup.md#recorder)　·　[配置 ESP32-S3](examples/esp32/README.md)

## 网关负责接入，终端负责展示

![上游的 BLE、Zigbee、Matter、MQTT 通过 Home Assistant 进入 Nookline，统一输出到浏览器、WidgetKit 和 Scriptable](docs/images/flow.png)

| 这一层 | 它负责什么 | 换设备时要改哪里 |
| --- | --- | --- |
| 传感器与网关 | 蓝牙代理、协调器或网关负责采集，Home Assistant 集成负责解码 | 配对设备，确认实体有值 |
| 数据源 | 通过 HA REST 与 WebSocket 读取状态和历史，或只读查询 Recorder SQLite | 选择部署方式和访问权限 |
| **Nookline** | 按设备 ID 和指标键整理读数、时间、单位、可用状态、趋势与 THI | 在私有配置中替换实体名 |
| 终端 | 网页、PWA、WidgetKit、菜单栏、Scriptable 共享 `/api/v1` | 相同指标无需重写终端，新视图可以直接使用 API |

蓝牙链路提供 [ESPHome 示例](examples/esp32/proxy.yaml)。Zigbee、Matter 和 MQTT 依赖对应的 Home Assistant 集成。新协议如果能提供已有指标，可以复用展示层。完全不同的数据源可以实现 [HomeSource 接口](services/panel/nookline/sources.py)。

> **兼容边界**　当前聚焦读数和历史。设备配对、协议解码、开关控制和自动化留在上游。更换实体不会自动迁移旧实体的历史。详见 [兼容矩阵和替换示例](docs/compatibility.md)。

## 看现在，也能看一段时间

| 日常问题 | Nookline 怎么回答 |
| --- | --- |
| 室内现在舒服吗？ | 温度、相对湿度、各自的上报时间和 THI 体感提示一起显示。缺少输入时不计算。 |
| 昨夜湿度真的没变吗？ | 原始图沿用上一次有效状态，遇到明确离线时留白。表格只列实际记录，长时间跨度可查看小时统计。 |
| 今天称过了吗？ | 可选记录器按秤的稳定信号归档，体重历史支持 CSV 导出。按单人使用设计，不做身份识别。 |

![过去七天的湿度记录与移动端设备详情，展示不同时间粒度和传感器状态](docs/images/history.png)

## 放在每天都会看到的地方

![由同一套模拟数据渲染的 macOS 小号、中号组件和菜单栏弹窗](docs/images/surfaces.png)

- **Web / PWA**　手机、平板和电脑自适应。前台每 10 秒查询概览，设备上报频率由上游决定。
- **macOS 14+**　[构建本地 App](docs/setup.md#mac)。三个尺寸的 WidgetKit 小组件，菜单栏可独立开关，点击读数进入历史。
- **iPhone / iPad**　[通过 Tailscale 访问](docs/setup.md#remote)。Safari 可把网页添加到主屏幕，另有 Scriptable 脚本显示读数。小组件刷新由系统安排。

## 把数据留在家里

默认只监听 `127.0.0.1`。演示不挂载真实数据库。实机配置、令牌和体重文件保存在被 Git 忽略的 `.local/` 下。局域网或公网访问需要另行设计认证，**请勿直接转发面板端口**。获得面板访问权的人能查看全部已接入的指标，包括体重。

[部署与备份](docs/setup.md)　·　[API 与扩展](docs/compatibility.md#contract)　·　[贡献指南](CONTRIBUTING.md)　·　[安全策略](SECURITY.md)

<a id="credits"></a>
## 致谢

Nookline 的每条读数都经过几个项目的接力。感谢这些项目的维护者与贡献者。

| 项目 | 在这里发挥的作用 |
| --- | --- |
| [Home Assistant](https://github.com/home-assistant/core) · [ESPHome](https://github.com/esphome/esphome) | 让不同设备成为可读的实体，把蓝牙接收位置延伸到家中其他空间 |
| [FastAPI](https://github.com/fastapi/fastapi) · [Pydantic](https://github.com/pydantic/pydantic) · [openapi-typescript](https://github.com/openapi-ts/openapi-typescript) | 让 Python 数据模型与网页类型共享一份契约 |
| [React](https://github.com/facebook/react) · [Vite](https://github.com/vitejs/vite) · [Apache ECharts](https://github.com/apache/echarts) · [Lucide](https://github.com/lucide-icons/lucide) | 页面交互、构建、时间序列绘制与图标 |
| [Docker Compose](https://github.com/docker/compose) · [Tailscale](https://github.com/tailscale/tailscale) | 本机部署与可选的私有网络访问 |
| [WidgetKit](https://developer.apple.com/widgets/) · [Scriptable](https://scriptable.app/) | 让数据出现在 Mac 和 iPhone 桌面 |

[完整依赖与参考资料](docs/credits.md) · [MIT License](LICENSE) © 2026 Nookline contributors
