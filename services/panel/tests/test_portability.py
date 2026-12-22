"""Public demo and cross-adapter checks, without a live Home Assistant."""
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock

from fastapi.testclient import TestClient

from nookline.app import create_app
from nookline.demo import DemoHome, DemoScale
from nookline.sources import HomeAssistantAPI, WeighInSource


class PortabilityTest(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.registry = Path(temp.name) / "devices.json"
        self.device = dict(id="studio", kind="climate_sensor", label="Studio", metrics=[
            dict(key="temperature", kind="temperature", label="Temperature",
                 unit="°C", entity="sensor.first", history=["raw", "hour"]),
            dict(key="humidity", kind="humidity", label="Humidity",
                 unit="%", entity="sensor.second", history=["raw", "hour"]),
        ])

    def client(self, source):
        self.registry.write_text(json.dumps([self.device]))
        app = create_app(self.registry, source, DemoScale())
        return TestClient(app, base_url="http://localhost")

    def test_changed_gateway_preserves_client_identity_and_values(self):
        api = HomeAssistantAPI("http://example.invalid", Path("unused"))
        for entity in ["sensor.first", "sensor.another_bridge"]:
            self.device["metrics"][0]["entity"] = entity
            api._get = Mock(return_value=[
                dict(entity_id=entity, state="21.5", last_updated="2024-01-01T06:00:00Z"),
                dict(entity_id="sensor.second", state="47", last_updated="2024-01-01T06:00:00Z"),
            ])
            result = self.client(api).get("/api/v1/overview").json()["devices"][0]
            self.assertEqual(result["id"], "studio")
            self.assertEqual(result["metrics"][0]["reading"]["value"], 21.5)
            self.assertEqual(result["thermal_comfort"]["band"], "comfortable")

    def test_demo_and_history(self):
        client = self.client(DemoHome())
        self.assertEqual(client.get("/readyz").status_code, 200)
        self.assertEqual(client.get("/api/v1/overview").json()["provider"], "demo")
        start = datetime(2024, 1, 1, tzinfo=UTC)
        for resolution, count in [("raw", 96), ("hour", 24)]:
            result = client.get("/api/v1/history", params=dict(
                device_id="studio", metric="temperature", resolution=resolution,
                start=start.isoformat(), end=(start + timedelta(days=1)).isoformat()))
            self.assertEqual(len(result.json()["points"]), count)
        self.assertEqual(len(client.get("/api/v1/weigh-ins").json()["records"]), 30)

    def test_proxy_requires_explicit_configuration(self):
        client = self.client(DemoHome())
        self.assertEqual(client.get("/api/v1/devices", headers={"X-Forwarded-Proto": "https"}).status_code, 403)

    def test_duplicate_device_ids_are_rejected(self):
        self.registry.write_text(json.dumps([self.device, self.device]))
        with self.assertRaises(ValueError):
            create_app(self.registry, DemoHome(), WeighInSource(self.registry.parent))
