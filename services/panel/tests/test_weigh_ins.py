"""Regression checks for the reset boundary on private weigh-in data."""

import csv
from datetime import datetime
from pathlib import Path
import tempfile
import unittest

from nookline.sources import WeighInSource


class WeighInResetTest(unittest.TestCase):
    def test_csv_import_keeps_the_new_record_and_rejects_old_rows(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            cutoff = datetime.fromisoformat("2024-01-01T10:02:00.201500+08:00")
            (path / ".recording-start").write_text(str(cutoff.timestamp()), encoding="ascii")
            with (path / "体重记录.csv").open("w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(("称重时间", "体重（kg）"))
                writer.writerow(("2024-01-01T10:01:59.000+08:00", 74.5))
                writer.writerow(("2024-01-01T10:02:00.202+08:00", 75.0))
                writer.writerow(("2024-01-01T10:02:20.004+08:00", 75.0))
            result = WeighInSource(path).read()
            self.assertEqual(result.recording_started_at, cutoff)
            self.assertEqual([row.kg for row in result.records], [75.0, 75.0])

    def test_absent_cutoff_is_reported_as_an_unavailable_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / "体重记录.csv").write_text("称重时间,体重（kg）\n", encoding="utf-8-sig")
            with self.assertRaises(FileNotFoundError):
                WeighInSource(path).read()
