from datetime import UTC, datetime, timedelta
import json
import os
from pathlib import Path
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from websockets.exceptions import WebSocketException

from .comfort import thermal_comfort

from .models import Device, DeviceState, History, MetricState, Overview, Point, Reading, WeighIns
from .sources import HomeAssistantAPI, MAX_POINTS, RecorderSource, SourceUnavailable, WeighInSource

PROVIDER_ERRORS = (OSError, ValueError, sqlite3.Error, SourceUnavailable, WebSocketException)
API = "/api/v1"


def create_app(registry_path: Path, home, scale: WeighInSource, web_root=None, tailnet_access=None) -> FastAPI:
    devices = [Device.model_validate(item) for item in json.loads(registry_path.read_text(encoding="utf-8"))]
    by_id = {device.id: device for device in devices}
    if len(by_id) != len(devices):
        raise ValueError("Device IDs must be unique")
    monitored = {}
    for device in devices:
        if len({metric.key for metric in device.metrics}) != len(device.metrics):
            raise ValueError(f"Metric keys must be unique within {device.id}")
        for metric in device.metrics:
            if metric.source == "home_assistant":
                if not metric.entity or "." not in metric.entity or metric.entity in monitored:
                    raise ValueError(f"A unique Home Assistant entity is required for {device.id}.{metric.key}")
                monitored[metric.entity] = metric

    app = FastAPI(title="Nookline", version="0.1.0")
    remote_host = tailnet_access["host"] if tailnet_access else None
    remote_login = tailnet_access["login"] if tailnet_access else None

    @app.middleware("http")
    async def protect_dashboard(request, call_next):
        # Serve sets this header itself, including when proxying an HTTP request.
        forwarded = request.headers.get("x-forwarded-proto")
        if forwarded and not remote_host:
            return JSONResponse(status_code=403, content={"detail": "Remote access is disabled."})
        if remote_host and (request.url.hostname == remote_host or forwarded):
            if request.headers.get("tailscale-user-login") != remote_login:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Open Nookline from your authorized Tailscale account."},
                    headers={"Cache-Control": "no-store"},
                )
        response = await call_next(request)
        if request.url.path.startswith("/assets/") and response.status_code in (200, 304):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response.headers["Cache-Control"] = "no-store"
        if request.url.path == "/":
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
                "object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
            )
            response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    allowed_hosts = ["localhost", "127.0.0.1"]
    if remote_host:
        allowed_hosts.append(remote_host)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

    if web_root:
        app.mount("/assets", StaticFiles(directory=web_root / "assets"), name="web-assets")

        def install_file(filename):
            def serve_file():
                return FileResponse(web_root / filename)
            return serve_file

        for url, filename in {
            "/": "index.html",
            "/manifest.webmanifest": "manifest.webmanifest",
            "/sw.js": "sw.js",
            "/icon-192.png": "icon-192.png",
            "/icon-512.png": "icon-512.png",
            "/apple-touch-icon.png": "apple-touch-icon.png",
        }.items():
            app.add_api_route(url, install_file(filename), methods=["GET", "HEAD"], include_in_schema=False)

    @app.exception_handler(SourceUnavailable)
    @app.exception_handler(OSError)
    @app.exception_handler(sqlite3.Error)
    @app.exception_handler(WebSocketException)
    def upstream_error(request, error):
        return JSONResponse(
            status_code=503, content={"detail": "A data source is temporarily unavailable"},
        )

    @app.get("/healthz")
    def health():
        return {"status": "ok"}

    @app.get("/readyz")
    def readiness():
        try:
            snapshot = home.states(monitored)
            scale.read()
        except PROVIDER_ERRORS:
            raise HTTPException(503, "A data source is temporarily unavailable") from None
        if not snapshot:
            raise HTTPException(503, "Home Assistant has no mapped sensor states")
        return {"status": "ready", "home_assistant": home.name}

    @app.get(API + "/devices", response_model=list[Device])
    def list_devices():
        return devices

    @app.get(API + "/weigh-ins", response_model=WeighIns)
    def weigh_ins():
        try:
            return scale.read()
        except ValueError as error:
            raise SourceUnavailable("Weigh-in archive format error") from error

    @app.get(API + "/overview", response_model=Overview)
    def overview():
        states = home.states(monitored)
        weights = weigh_ins().records
        last = weights[-1] if weights else None
        weight = Reading(value=last.kg, status="available", changed_at=last.at, received_at=last.at) if last else Reading(status="empty")
        result = []
        for device in devices:
            metrics = []
            for metric in device.metrics:
                state = weight if metric.source == "weigh_ins" else states.get(metric.entity, Reading(status="unknown"))
                metrics.append(MetricState(metric=metric, reading=state))
            current = [metric.reading.status for metric in metrics]
            status = "available" if "available" in current else "unavailable" if current and all(s == "unavailable" for s in current) else "unknown"
            result.append(DeviceState(id=device.id, status=status, metrics=metrics, thermal_comfort=thermal_comfort(metrics)))
        return Overview(provider=home.name, devices=result)

    @app.get(API + "/history", response_model=History)
    def history(
        device_id: str,
        metric: str,
        start: datetime,
        end: datetime,
        resolution: Literal["raw", "hour"] = "raw",
    ):
        device = by_id.get(device_id)
        definition = next((definition for definition in device.metrics if definition.key == metric), None) if device else None
        if not definition:
            raise HTTPException(404, "Metric not found")
        if resolution not in definition.history:
            raise HTTPException(422, "Resolution is unavailable for this metric")
        if start.utcoffset() is None or end.utcoffset() is None or end <= start:
            raise HTTPException(422, "Use timezone-aware timestamps in increasing order")
        start, end = start.astimezone(UTC), end.astimezone(UTC)
        max_days = 10 if resolution == "raw" and definition.source == "home_assistant" else 366
        if end - start > timedelta(days=max_days):
            raise HTTPException(422, f"This query allows up to {max_days} days")

        cutoff = initial_state = None
        if definition.source == "weigh_ins":
            weights = weigh_ins()
            cutoff = weights.recording_started_at
            points = [Point(at=row.at, value=row.kg) for row in weights.records if start <= row.at < end]
        else:
            series = home.history(definition, start, end, resolution)
            points = series.points
            initial_state = series.initial_state
        return History(device_id=device_id, metric=metric, unit=definition.unit, resolution=resolution,
                       start=start, end=end, points=points[:MAX_POINTS], truncated=len(points) > MAX_POINTS,
                       recording_started_at=cutoff, initial_state=initial_state)

    return app


def from_environment():
    profile = os.environ.get("NOOKLINE_HA_SOURCE", "demo")
    if profile == "demo":
        from .demo import DemoHome, DemoScale
        return create_app(Path("/settings/devices.json"), DemoHome(), DemoScale(), Path("/web"))
    if profile == "recorder":
        home = RecorderSource(Path("/ha"))
    elif profile == "api":
        home = HomeAssistantAPI(os.environ["NOOKLINE_HA_URL"], Path("/secrets/ha-token"))
    else:
        raise ValueError("Unknown data source")
    access_file = Path("/settings/tailnet-access.json")
    access = json.loads(access_file.read_text(encoding="utf-8")) if access_file.is_file() else None
    if access and (not access["host"].endswith(".ts.net") or not access["login"]):
        raise ValueError("Invalid Tailscale access settings")
    return create_app(Path("/settings/devices.json"), home, WeighInSource(Path("/records")), Path("/web"), access)
