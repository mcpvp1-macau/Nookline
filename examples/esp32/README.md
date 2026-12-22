[← 部署指南](../../docs/setup.md)

# ESP32-S3 蓝牙代理

[proxy.yaml](proxy.yaml) 是 ESPHome 示例，按 ESP32-S3、16 MB 闪存、ESP-IDF 配置。已有 Home Assistant 蓝牙接收器时可跳过此步骤。

1. 核实芯片、闪存和串口。刷写会覆盖原固件，请先保存需要保留的内容。
2. 在本目录生成自己的 `secrets.yaml`，不要上传这个文件。以下命令不会覆盖已有文件。
3. 用安装了 ESPHome 的环境验证并刷入配置。通过 Improv 或备用热点完成配网。
4. 在 Home Assistant 中添加 ESPHome 设备并提供本地 API 加密密钥。再通过对应设备集成接入传感器，确认实体和单位后配置 Nookline。

```sh
cd examples/esp32
python3 - <<'PY'
import os, secrets
os.umask(0o077)
with open("secrets.yaml", "x") as f:
    import base64
    key = base64.b64encode(secrets.token_bytes(32)).decode()
    print(f'proxy_api_key: "{key}"', file=f)
    print(f'proxy_setup_password: "{secrets.token_urlsafe(18)}"', file=f)
PY
esphome config proxy.yaml
esphome run proxy.yaml
```

[Bluetooth Proxy 文档](https://esphome.io/components/bluetooth_proxy/) · [Native API](https://esphome.io/components/api/) · [ESPHome 安装](https://esphome.io/guides/installing_esphome/)
