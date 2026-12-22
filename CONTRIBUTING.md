# 参与 Nookline

欢迎补充设备映射、数据源、终端和使用文档。提交新设备时，说明上游集成、实体类型、单位、刷新方式、历史能力和已验证的平台。使用模拟样本，先看 [兼容矩阵](docs/compatibility.md)。

## 本地验证

```sh
docker compose up -d --build --wait
docker run --rm --network none --read-only --tmpfs /tmp \
  -v "$PWD/services/panel/tests:/tests:ro" \
  "$(docker compose images -q panel)" python -m unittest discover -s /tests -v
docker compose down
```

- **API**　Python 3.12。确保缺失值、时间边界和离线区间都有测试。改动契约时用本地演示服务的 `/openapi.json` 更新 `contracts/openapi.json`，再在 `apps/web` 运行 `npm ci && npm run schema && npm run build`。
- **网页**　使用 Node 24。在 `apps/web` 运行 `npm ci && npm run dev`，开发服务器代理到本机 8910。检查手机、平板、明暗主题和键盘导航。
- **Mac**　在 macOS 运行 `sh apps/mac/build.sh`。验证三种 WidgetKit 尺寸、菜单栏开关和历史链接。
- **iOS**　检查 Scriptable 小、中、大号，断网提示和时间标注。改动静态安装资源时使用新的版本目录并同步更新文档，避免长期缓存旧脚本。

## 提交之前

请运行 `git diff --cached --check` 和 `git diff --cached --stat`，逐个审查文件。条件允许时使用 `gitleaks git --redact`。不要提交真实家庭数据、截图、个人网络地址、数据库、令牌和固件构建目录。安全问题请参考 [SECURITY.md](SECURITY.md)。

在 PR 中说明改动原因、验证方式和兼容性。小范围 PR 更方便复核。贡献遵循项目的 [MIT 许可证](LICENSE)。
