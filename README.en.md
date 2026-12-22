<p align="center"><img src="docs/images/cover.png" width="100%" alt="Nookline. From gateway to glance."></p>
<p align="center"><a href="README.md">简体中文</a>　·　<strong>English</strong></p>
<p align="center"><a href="#try-it">Quick start</a>　 /　 <a href="docs/compatibility.md">Compatibility</a>　 /　 <a href="contracts/openapi.json">OpenAPI</a>　 /　 <a href="docs/credits.md">Credits</a></p>

# Nookline

**A local data engine between home gateways and everyday screens.** Nookline gives devices in Home Assistant stable names, then serves current values, timestamps, availability and history through one read API.

The original goal was to check the room temperature without reaching for a phone and to log a weigh-in without waiting for an app to sync. The bigger payoff comes when you replace a sensor. Keep the device ID and metric key, point the mapping at the replacement entity, and the dashboard and widgets can keep their links.

![Desktop dashboard and mobile dark mode, rendered using synthetic data](docs/images/overview.png)

The interface is currently in Simplified Chinese. The web and Mac clients use Beijing time. All screenshots use synthetic data.

## Try it

With Git and a recent Docker Compose installed, run the demo without hardware, a token or a Home Assistant instance.

```sh
git clone https://github.com/mcpvp1-macau/Nookline.git
cd Nookline
docker compose up -d --build --wait
```

Open the [dashboard](http://127.0.0.1:8910/) or [API explorer](http://127.0.0.1:8910/docs). Stop the demo with `docker compose down`.

## Where Nookline fits

![BLE, Zigbee, Matter and MQTT integrations feed Home Assistant. Nookline maps entities for web, macOS and iOS clients.](docs/images/flow.png)

- **Upstream** · Home Assistant handles device integrations. An [ESPHome Bluetooth proxy](examples/esp32/proxy.yaml) is optional. Zigbee, Matter and MQTT work through their respective HA integrations when they expose suitable entities.
- **Engine** · Choose the Home Assistant API or read a compatible Recorder SQLite database. Keep stable IDs in the [device map](deploy/settings/devices.json). New backends can implement [HomeSource](services/panel/nookline/sources.py).
- **Downstream** · Web, macOS and Scriptable all use [the same contract](contracts/openapi.json). Device control, pairing and automations remain upstream. Changing an entity ID does not migrate earlier history.

## Connect a real sensor

1. Run `docker compose down` and `sh deploy/init.sh`. Keep all local settings outside the published examples.
2. Edit `.local/settings/devices.json`. Keep only devices you have. Map `temperature` and `humidity` to your HA entities, with °C and % as input units.
3. Set `NOOKLINE_HA_URL` in `.env` to an address reachable from the container. Save a dedicated HA token in `.local/secrets/ha-token` with restricted permissions. Use HTTPS for remote connections.
4. Run `docker compose -f compose.yaml -f deploy/compose.api.yaml up -d --build --wait`. See the [setup guide](docs/setup.md) for the alternative SQLite mode, optional single-user scale logger and private access.

The server binds to loopback by default. Anyone who can reach the local service can read the configured measurements, including weight. Do not publish it to the internet. See [Security](SECURITY.md).

## Screens and history

![Weekly humidity history and individual device readings](docs/images/history.png)

Inspect raw changes, explicit outages and hourly statistics. Export weight records to CSV. Thermal comfort is an estimate based on temperature and humidity. The optional logger uses a scale's stabilization signal and assumes one user.

![Small and medium macOS widgets with the menu bar panel](docs/images/surfaces.png)

Build the macOS 14+ app with `sh apps/mac/build.sh`. The menu bar and three WidgetKit sizes use the local server on port 8910. On iPhone, add the web app in Safari or use the separate Scriptable widget over Tailscale. The OS decides when widgets refresh.

## Credits

Thanks to the teams behind [Home Assistant](https://github.com/home-assistant/core), [ESPHome](https://github.com/esphome/esphome), [FastAPI](https://github.com/fastapi/fastapi), [React](https://github.com/facebook/react), [Apache ECharts](https://github.com/apache/echarts), [Lucide](https://github.com/lucide-icons/lucide), and the many tools listed in [credits and references](docs/credits.md).

[Contributing](CONTRIBUTING.md) · [MIT License](LICENSE) © 2026 Nookline contributors
