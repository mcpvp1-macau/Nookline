from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock

from fastapi.testclient import TestClient

from nookline.app import create_app


class TailnetAccessTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        registry = Path(directory.name, "devices.json")
        registry.write_text("[]", encoding="utf-8")
        self.host = "test.example.ts.net"
        self.login = "owner@example.invalid"
        self.app = create_app(registry, Mock(), Mock(), tailnet_access={"host": self.host, "login": self.login})

    def test_remote_context_requires_the_owner_identity(self):
        client = TestClient(self.app, base_url=f"https://{self.host}:8445")
        response = client.get("/api/v1/devices")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        response = client.get("/api/v1/devices", headers={"Tailscale-User-Login": self.login})
        self.assertEqual(response.status_code, 200)

    def test_forwarded_request_cannot_use_the_local_host_exception(self):
        client = TestClient(self.app, base_url="http://127.0.0.1:8910")
        self.assertEqual(client.get("/api/v1/devices").status_code, 200)
        response = client.get("/api/v1/devices", headers={"X-Forwarded-Proto": "https"})
        self.assertEqual(response.status_code, 403)
