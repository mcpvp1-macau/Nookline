from contextlib import closing
import csv
from datetime import UTC, datetime
from dataclasses import dataclass
import json
import math
from pathlib import Path
import sqlite3
from typing import Protocol
from urllib.parse import urlsplit, urlunsplit

import httpx
from websockets.sync.client import connect

from .models import Metric, Point, Reading, WeighIn, WeighIns

MAX_POINTS = 10_000
SQLITE_DATABASE = "home-assistant_v2.db"


class SourceUnavailable(Exception):
    pass


@dataclass(frozen=True)
class HistorySlice:
    points: list[Point]
    initial_state: Point | None = None


def timestamp(value: float | str | None) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, str):
        return datetime.fromisoformat(value).astimezone(UTC)
    return datetime.fromtimestamp(value, UTC)


def value_for(metric: Metric, value: str) -> float | str | None:
    if value in {"unknown", "unavailable"}:
        return None
    if metric.unit is None:
        return value
    try:
        numeric = float(value)
    except (ValueError, TypeError):
        return None
    return numeric if math.isfinite(numeric) else None


def reading(metric: Metric, value: str, changed_at, received_at) -> Reading:
    resolved = value_for(metric, value)
    status = "available" if resolved is not None else ("unavailable" if value == "unavailable" else "unknown")
    return Reading(value=resolved, status=status, changed_at=timestamp(changed_at), received_at=timestamp(received_at))


class HomeSource(Protocol):
    name: str

    def states(self, metrics: dict[str, Metric]) -> dict[str, Reading]: ...

    def history(self, metric: Metric, start: datetime, end: datetime, resolution: str) -> HistorySlice: ...


class RecorderSource:
    name = "home_assistant_recorder"

    def __init__(self, folder: Path):
        self.uri = (folder / SQLITE_DATABASE).as_uri() + "?mode=ro"

    def states(self, metrics: dict[str, Metric]) -> dict[str, Reading]:
        result = {}
        with closing(sqlite3.connect(self.uri, uri=True, timeout=3)) as conn:
            for entity, metric in metrics.items():
                row = conn.execute(
                    """SELECT s.state, coalesce(s.last_changed_ts, s.last_updated_ts),
                              coalesce(s.last_reported_ts, s.last_updated_ts)
                       FROM states_meta m JOIN states s USING(metadata_id)
                       WHERE m.entity_id = ? ORDER BY s.last_updated_ts DESC, s.state_id DESC LIMIT 1""",
                    (entity,),
                ).fetchone()
                if row:
                    result[entity] = reading(metric, *row)
        return result

    def history(self, metric: Metric, start: datetime, end: datetime, resolution: str) -> HistorySlice:
        with closing(sqlite3.connect(self.uri, uri=True, timeout=3)) as conn:
            conn.execute("BEGIN")
            args = (metric.entity, start.timestamp(), end.timestamp(), MAX_POINTS + 1)
            if resolution == "hour":
                rows = conn.execute(
                    """SELECT s.start_ts, s.mean, s.min, s.max
                       FROM statistics_meta m JOIN statistics s ON s.metadata_id = m.id
                       WHERE m.statistic_id = ? AND s.start_ts >= ? AND s.start_ts < ?
                       ORDER BY s.start_ts LIMIT ?""",
                    args,
                )
                return HistorySlice([
                    Point(at=timestamp(at), mean=mean, minimum=low, maximum=high)
                    for at, mean, low, high in rows
                ])
            before = conn.execute(
                """SELECT s.last_updated_ts, s.state FROM states_meta m JOIN states s USING(metadata_id)
                   WHERE m.entity_id = ? AND s.last_updated_ts < ?
                   ORDER BY s.last_updated_ts DESC, s.state_id DESC LIMIT 1""",
                (metric.entity, start.timestamp()),
            ).fetchone()
            rows = conn.execute(
                """SELECT s.last_updated_ts, s.state FROM states_meta m JOIN states s USING(metadata_id)
                   WHERE m.entity_id = ? AND s.last_updated_ts >= ? AND s.last_updated_ts < ?
                   ORDER BY s.last_updated_ts, s.state_id LIMIT ?""",
                args,
            )
            initial = Point(at=timestamp(before[0]), value=value_for(metric, before[1])) if before else None
            return HistorySlice([Point(at=timestamp(at), value=value_for(metric, state)) for at, state in rows], initial)


class HomeAssistantAPI:
    name = "home_assistant_api"

    def __init__(self, url: str, token_file: Path):
        self.url = url.rstrip("/")
        self.token_file = token_file

    def _token(self) -> str:
        token = self.token_file.read_text(encoding="ascii").strip()
        if not token:
            raise SourceUnavailable("Home Assistant API credential unavailable")
        return token

    def _get(self, path: str, params=None):
        try:
            response = httpx.get(
                self.url + path, params=params, timeout=5, trust_env=False,
                headers={"Authorization": "Bearer " + self._token()},
            )
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise SourceUnavailable("Home Assistant API request failed") from error

    def states(self, metrics: dict[str, Metric]) -> dict[str, Reading]:
        return {
            entity: reading(metrics[entity], item["state"], item.get("last_changed"),
                            item.get("last_reported") or item.get("last_updated"))
            for item in self._get("/api/states")
            if (entity := item["entity_id"]) in metrics
        }

    def history(self, metric: Metric, start: datetime, end: datetime, resolution: str) -> HistorySlice:
        if resolution == "hour":
            return HistorySlice(self._statistics(metric, start, end))
        groups = self._get(
            "/api/history/period/" + start.isoformat(),
            {"end_time": end.isoformat(), "filter_entity_id": metric.entity, "no_attributes": "true",
             "significant_changes_only": "0"},
        )
        candidates = [
            Point(at=at, value=value_for(metric, item["state"]))
            for group in groups for item in group
            if (at := timestamp(item.get("last_updated") or item.get("last_changed"))) and at < end
        ]
        # Home Assistant includes the state at the query boundary by default.
        initial = next((point for point in reversed(candidates) if point.at <= start), None)
        return HistorySlice([point for point in candidates if point.at > start][: MAX_POINTS + 1], initial)

    def _statistics(self, metric: Metric, start: datetime, end: datetime) -> list[Point]:
        target = urlsplit(self.url)
        socket_url = urlunsplit(("wss" if target.scheme == "https" else "ws", target.netloc, "/api/websocket", "", ""))
        try:
            with connect(socket_url, open_timeout=5, close_timeout=1, proxy=None) as socket:
                challenge = json.loads(socket.recv(timeout=5))
                if challenge.get("type") != "auth_required":
                    raise SourceUnavailable("Home Assistant WebSocket handshake failed")
                socket.send(json.dumps({"type": "auth", "access_token": self._token()}))
                if json.loads(socket.recv(timeout=5)).get("type") != "auth_ok":
                    raise SourceUnavailable("Home Assistant WebSocket authentication failed")
                socket.send(json.dumps({
                    "id": 1, "type": "recorder/statistics_during_period",
                    "start_time": start.isoformat(), "end_time": end.isoformat(),
                    "period": "hour", "statistic_ids": [metric.entity],
                    "types": ["mean", "min", "max"],
                }))
                result = json.loads(socket.recv(timeout=8))
                if result.get("id") != 1 or not result.get("success"):
                    raise SourceUnavailable("Home Assistant statistics request failed")
                return [
                    Point(at=timestamp(item["start"] / 1000), mean=item.get("mean"),
                          minimum=item.get("min"), maximum=item.get("max"))
                    for item in result["result"].get(metric.entity, [])
                    if start <= timestamp(item["start"] / 1000) < end
                ][: MAX_POINTS + 1]
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise SourceUnavailable("Home Assistant statistics request failed") from error


class WeighInSource:
    def __init__(self, folder: Path):
        self.folder = folder

    def read(self) -> WeighIns:
        marker = self.folder / ".recording-start"
        with (self.folder / "体重记录.csv").open(encoding="utf-8-sig", newline="") as stream:
            table = csv.DictReader(stream)
            if table.fieldnames != ["称重时间", "体重（kg）"]:
                raise ValueError("Unexpected weigh-in archive format")
            rows = list(table)
        cutoff = timestamp(float(marker.read_text(encoding="ascii")))
        records = []
        for row in rows:
            measured = datetime.fromisoformat(row["称重时间"])
            if measured.utcoffset() is None:
                raise ValueError("Weigh-in timestamp requires an offset")
            at = measured.astimezone(UTC)
            kg = float(row["体重（kg）"])
            # The CSV preserves milliseconds and can round down by less than 1 ms.
            if round(at.timestamp() * 1000) >= int(cutoff.timestamp() * 1000) and 0 < kg <= 150:
                records.append(WeighIn(at=at, kg=kg))
        records.sort(key=lambda record: record.at)
        return WeighIns(recording_started_at=cutoff, records=records)
