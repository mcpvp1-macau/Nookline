from datetime import UTC, datetime, timedelta
from unittest import TestCase

from nookline.comfort import thermal_comfort
from nookline.models import Metric, MetricState, Reading


class ComfortTest(TestCase):
    def inputs(self, temperature, humidity):
        reference = datetime(2024, 1, 1, tzinfo=UTC)
        return [
            MetricState(
                metric=Metric(key="temperature", label="温度", kind="temperature", unit="°C"),
                reading=Reading(value=temperature, status="available", received_at=reference),
            ),
            MetricState(
                metric=Metric(key="humidity", label="湿度", kind="humidity", unit="%"),
                reading=Reading(value=humidity, status="available", received_at=reference - timedelta(minutes=5)),
            ),
        ]

    def test_formula_and_older_sample_timestamp(self):
        metrics = self.inputs(26, 50)
        comfort = thermal_comfort(metrics)
        self.assertEqual(comfort.thi, 22.84)
        self.assertEqual(comfort.band, "slightly_warm")
        self.assertEqual(comfort.based_on, metrics[1].reading.received_at)

    def test_band_boundaries(self):
        for value, band in [
            (17.99, "cold"), (18, "comfortable"), (20.99, "comfortable"),
            (21, "slightly_warm"), (24, "warm"), (27, "hot"),
            (29, "very_hot"), (32, "extreme"),
        ]:
            with self.subTest(value=value):
                self.assertEqual(thermal_comfort(self.inputs(value, 100)).band, band)

    def test_missing_or_invalid_readings_have_no_rating(self):
        self.assertIsNone(thermal_comfort(self.inputs(24, 50)[:1]))
        self.assertIsNone(thermal_comfort(self.inputs(24, 101)))
        metrics = self.inputs(24, 50)
        metrics[1].reading.status = "unavailable"
        self.assertIsNone(thermal_comfort(metrics))
