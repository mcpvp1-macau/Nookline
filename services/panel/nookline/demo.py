"""Synthetic readings for the quick start. No credentials, files or network calls."""
from datetime import UTC, datetime, timedelta
from math import cos, pi, sin

from .models import Metric, Point, Reading, WeighIn, WeighIns
from .sources import HistorySlice


def sample(metric: Metric, at: datetime):
    # Daily cycles with a smaller variation so successive days differ.
    t = at.timestamp() / 86400
    phase = 2 * pi * (t - 0.29)
    if metric.kind == "temperature":
        return round(22.3 + 2.3 * cos(phase) + 0.4 * sin(phase * 3) + 0.5 * sin(t * 2), 1)
    if metric.kind == "humidity":
        return round(52 - 7 * cos(phase + 0.3) + 1.8 * sin(phase * 4))
    return {"battery": 87, "voltage": 2.96, "binary": "off", "impedance": 505}.get(metric.kind)


class DemoHome:
    name = "demo"

    def states(self, metrics):
        at = datetime.now(UTC).replace(second=0, microsecond=0)
        return {key: Reading(value=sample(metric, at), status="available",
                             changed_at=at, received_at=at) for key, metric in metrics.items()}

    def history(self, metric, start, end, resolution):
        hourly = resolution == "hour"
        step = timedelta(hours=1) if hourly else timedelta(minutes=15)
        at = start
        points = []
        while at < end:
            if hourly:
                values = [sample(metric, at + timedelta(minutes=m)) for m in (0, 15, 30, 45)]
                points.append(Point(at=at, mean=round(sum(values)/4, 2),
                                    minimum=min(values), maximum=max(values)))
            else:
                points.append(Point(at=at, value=sample(metric, at)))
            at += step
        return HistorySlice(points)


class DemoScale:
    def read(self):
        today = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
        return WeighIns(recording_started_at=today - timedelta(days=30), records=[
            WeighIn(at=today - timedelta(days=i), kg=round(72 + sin(i/4)*0.6 + i/30, 1))
            for i in reversed(range(30))
        ])
