[← Nookline](../README.md)　 /　 [兼容矩阵](compatibility.md)

# 在自己的设备上部署

使用带 BuildKit 的新版 Docker Engine 和 Compose 插件，建议 Engine 25+、Compose 2.24+。示例命令从仓库根目录执行，适用于 macOS 和 Linux 的 POSIX shell。使用 Docker Desktop 时需允许访问项目目录。默认端口 8910 如已占用，可用 `NOOKLINE_PORT=18910 docker compose up -d --build --wait` 尝试演示，Mac 客户端仍默认访问 8910。

## 第一次运行

```sh
docker compose up -d --build --wait
curl -fsS http://127.0.0.1:8910/readyz
docker compose down
sh deploy/init.sh
```

前三行启动、验证和关闭演示。最后一行初始化实机配置，不会覆盖现有文件。若已有 `.env`，手动补入 `NOOKLINE_UID` 与 `NOOKLINE_GID`，分别取 `id -u`、`id -g` 的数值。优先使用普通用户。

| 路径 | 内容 |
| --- | --- |
| `deploy/settings/devices.json` | 用于演示和初始化的公开样例，请勿写入自己的实体 |
| `.local/settings/devices.json` | 私有设备映射，按 [最小示例](compatibility.md) 删除未使用的设备并替换实体 |
| `.local/secrets/ha-token` | 仅 API 模式需要，保存一行令牌 |
| `.local/records/` | 体重 CSV 和记录起点标记，未接入秤时保留初始化文件 |
| `.local/settings/tailnet-access.json` | 可选的远程身份配置 |
| `.env` | 用户 ID、端口、HA 地址、目录或可选记录器参数 |

每次启动选择下面一种组合。只运行 `docker compose up` 会启动演示。修改设备映射后，使用相同的 `-f` 参数执行 `restart panel`。变更环境变量后重新执行 `up -d --wait`。

<a id="api"></a>
## A · 通过 Home Assistant API 接入

适用于已有 Home Assistant 实例，或 Recorder 不是 SQLite 的情况。参考 [HA REST API](https://developers.home-assistant.io/docs/api/rest/) 和 [WebSocket API](https://developers.home-assistant.io/docs/api/websocket/)。

1. 用权限尽量小的专用 HA 用户生成长期令牌。在本机编辑 `.local/secrets/ha-token`，粘贴一行纯令牌，执行 `chmod 600 .local/secrets/ha-token`。不要在命令行参数、Issue 或网页代码中写令牌。
2. 在 `.env` 填入容器能访问的 `NOOKLINE_HA_URL`。Docker Desktop 同机默认使用 `http://host.docker.internal:8123`。Linux 需确认宿主服务监听地址允许容器访问。跨机器使用 HTTPS，保留证书校验。
3. 配置实体后运行下面的命令。

```sh
docker compose -f compose.yaml -f deploy/compose.api.yaml up -d --build --wait
curl -fsS http://127.0.0.1:8910/readyz
```

状态和原始历史通过 REST 获取，小时统计通过 WebSocket 查询。网页前台按 10 秒间隔轮询。面板只读取已配置指标，但上游令牌本身可能拥有更广权限。

<a id="recorder"></a>
## B · 从 SQLite Recorder 只读接入

在 `.env` 设置 `HA_RECORDER_DIR=/absolute/path/to/recorder`。这个目录必须包含 `home-assistant_v2.db`。本机用户需要读取数据库和相关 WAL 文件的权限。将包含整个 HA 配置的目录挂载进容器会使容器能读取其中其他文件，优先选择隔离目录或 API 模式。

```sh
docker compose -f compose.yaml -f deploy/compose.recorder.yaml up -d --build --wait
```

使用只读挂载和 SQLite `mode=ro`。此模式依赖 [Recorder](https://www.home-assistant.io/integrations/recorder/) 的内部表结构。升级前用一致的数据库备份验证。不要单独复制运行中的数据库主文件，也不要为排错放开写权限。

### 可选的单人体重记录

仅适用于上述 SQLite 部署，要求上游有体重实体和稳定状态实体。在 `.env` 中填写 `WEIGHT_ENTITY`、`STABLE_ENTITY`，可选 `NOOKLINE_TZ`，默认 `Asia/Shanghai`。面板映射中的 `weight` 必须保留 `source: weigh_ins`。如需显示稳定状态，映射里的二进制实体应与 `STABLE_ENTITY` 一致。

```sh
docker compose -f compose.yaml -f deploy/compose.recorder.yaml --profile scale up -d --build --wait
```

记录器每 10 秒检查一次，等待测量结束后按稳定状态的变化写入 `.local/records/体重记录.csv`。只接受大于 0 且不超过 150 kg 的值。默认起点为初始化时间。没有使用者识别，也不向第三方健康平台写回。若多人共用秤，请勿启用自动记录。

<a id="mac"></a>
## Mac 桌面与菜单栏

使用 macOS 14+ 和包含 macOS SDK 的 Xcode Command Line Tools。在运行面板的 Mac 执行 `sh apps/mac/build.sh`，将 `apps/mac/build/Nookline.app` 放入「应用程序」并打开。默认采用本机 ad hoc 签名，非公证分发包。需要证书签名时设置 `NOOKLINE_SIGN_IDENTITY`。

右键桌面 → 编辑小组件 → 搜索 Nookline。小号点按进入温度历史，中号与大号可分别点按温湿度。菜单栏可在 App 中独立开关。桌面组件会请求约 20 分钟后刷新，最终时机由 [WidgetKit](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date) 决定。

<a id="remote"></a>
## 私有访问与 iPhone 小组件

默认只在本机使用。远程示例限 API 或 Recorder 模式，使用 [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) 提供的身份头。请先确认自己的设备和账号适用。不要使用 Funnel。

1. 在 `.local/settings/tailnet-access.json` 写入自己的完整主机名和登录身份，主机名不含协议与端口。以下仅为占位值。
2. 重启当前模式的 `panel`，确认本机 `/readyz` 正常，再执行 `tailscale serve --bg --https=8445 http://127.0.0.1:8910`。务必保持面板绑定回环地址，只信任 Serve 代理。用已授权身份检查可以访问，未授权身份应得到 403 或被网络策略拒绝。
3. 在 iPhone 上连接同一私有网络，用 Safari 打开 Serve 提供的 HTTPS 地址。分享 → 添加到主屏幕可安装网页。
4. 要在主屏幕显示读数，另外安装 [Scriptable](https://scriptable.app/)，在上述 HTTPS 地址后打开 `/assets/iphone-v1/install.html`，按页面提示复制脚本。脚本只缓存最近读数，断线时最多使用一天内的缓存。需要查看其他房间时，在小组件的 Parameter 参数里填写对应设备 ID。

```json
{"host":"panel.example.ts.net","login":"owner@example.invalid"}
```

网页与小组件都依赖面板持续运行。Mac 休眠、Tailscale 断开或上游不可达都会影响刷新。网页可缓存静态外壳，API 响应使用 `no-store`。

## 排查与维护

- **服务启动失败**　先查看 `docker compose ps`，再用启动时的同一组 `-f` 参数查看 `logs --tail 50 panel`。确认端口、目录与文件权限。提交日志前务必脱敏。
- **健康检查失败**　检查设备实体名、HA 访问地址、令牌、CSV 表头和 `.recording-start`。已有部分传感器可用时，就绪探针也可能通过。
- **有当前值却没有曲线**　检查 HA 的记录范围、实体统计能力和保留时间。短期记录和小时统计是不同来源。
- **迁移**　暂停可选记录器，私下加密备份 `.local/` 与 `.env`。通过 HA 自己的备份流程保存历史。恢复后检查文件属主、网络和 `/readyz`。
- **停止**　用启动时的同一组 `-f` 和 `--profile` 参数，将 `up -d --build --wait` 换成 `down`。这会移除服务容器，保留本地挂载的数据。
