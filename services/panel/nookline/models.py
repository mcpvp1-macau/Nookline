from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Definition(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Metric(Definition):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    label: str
    kind: str
    unit: str | None = None
    entity: str | None = None
    source: Literal["home_assistant", "weigh_ins"] = "home_assistant"
    history: tuple[Literal["raw", "hour"], ...] = ()


class Device(Definition):
    id: str
    label: str
    room: str | None = None
    kind: str
    metrics: tuple[Metric, ...] = ()


class Reading(BaseModel):
    value: float | str | None = None
    status: Literal["available", "unknown", "unavailable", "empty"]
    changed_at: datetime | None = None
    received_at: datetime | None = None


class MetricState(BaseModel):
    metric: Metric
    reading: Reading


class ThermalComfort(BaseModel):
    thi: float
    band: Literal["cold", "comfortable", "slightly_warm", "warm", "hot", "very_hot", "extreme"]
    label: str
    based_on: datetime


class DeviceState(BaseModel):
    id: str
    status: Literal["available", "unknown", "unavailable"]
    metrics: list[MetricState]
    thermal_comfort: ThermalComfort | None = None


class Overview(BaseModel):
    provider: str
    devices: list[DeviceState]


class Point(BaseModel):
    at: datetime
    value: float | str | None = None
    mean: float | None = None
    minimum: float | None = None
    maximum: float | None = None


class History(BaseModel):
    device_id: str
    metric: str
    unit: str | None
    resolution: Literal["raw", "hour"]
    start: datetime
    end: datetime
    points: list[Point]
    truncated: bool
    initial_state: Point | None = None
    recording_started_at: datetime | None = None


class WeighIn(BaseModel):
    at: datetime
    kg: float


class WeighIns(BaseModel):
    recording_started_at: datetime
    records: list[WeighIn]
