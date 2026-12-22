from .models import MetricState, ThermalComfort

# Thom's dry-bulb/relative-humidity discomfort index, in degrees Celsius.
# The classification below 18 °C is a separate indoor cold cue.
HEAT_BANDS = (
    (21, "comfortable", "适宜"),
    (24, "slightly_warm", "略暖"),
    (27, "warm", "偏热"),
    (29, "hot", "闷热"),
    (32, "very_hot", "很热"),
    (float("inf"), "extreme", "极热"),
)


def thermal_comfort(metrics: list[MetricState]) -> ThermalComfort | None:
    inputs = {}
    for item in metrics:
        if item.reading.status == "available":
            inputs.setdefault((item.metric.kind, item.metric.unit), item.reading)
    temperature = inputs.get(("temperature", "°C"))
    humidity = inputs.get(("humidity", "%"))
    if not temperature or not humidity or not temperature.received_at or not humidity.received_at:
        return None
    t, rh = temperature.value, humidity.value
    if not isinstance(t, (float, int)) or not isinstance(rh, (float, int)) or not 0 <= rh <= 100:
        return None

    index = round(t - (0.55 - 0.0055 * rh) * (t - 14.5), 2)
    if t < 18:
        band, label = "cold", "偏冷"
    else:
        band, label = next((band, label) for ceiling, band, label in HEAT_BANDS if index < ceiling)
    return ThermalComfort(thi=index, band=band, label=label, based_on=min(temperature.received_at, humidity.received_at))
