from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
import sqlite3
import tempfile
import unittest

from nookline.models import Metric
from nookline.sources import RecorderSource, SQLITE_DATABASE


class RecorderHistoryTest(unittest.TestCase):
    def test_carries_the_boundary_state_and_preserves_unavailable(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            with closing(sqlite3.connect(folder / SQLITE_DATABASE)) as db, db:
                db.executescript("""
                    CREATE TABLE states_meta (metadata_id INTEGER, entity_id TEXT);
                    CREATE TABLE states (state_id INTEGER PRIMARY KEY, metadata_id INTEGER,
                                         state TEXT, last_updated_ts REAL);
                    INSERT INTO states_meta VALUES (1, 'sensor.humidity');
                    INSERT INTO states VALUES (1, 1, '59', 1000);
                    INSERT INTO states VALUES (2, 1, 'unavailable', 24000);
                    INSERT INTO states VALUES (3, 1, '60', 32000);
                """)
            source = RecorderSource(folder)
            humidity = Metric(key="humidity", label="湿度", kind="humidity", unit="%", entity="sensor.humidity")
            start = datetime.fromtimestamp(2000, UTC)
            end = datetime.fromtimestamp(33000, UTC)
            result = source.history(humidity, start, end, "raw")
            self.assertEqual(result.initial_state.at, datetime.fromtimestamp(1000, UTC))
            self.assertEqual(result.initial_state.value, 59)
            self.assertEqual([reading.value for reading in result.points], [None, 60])
            offline = source.history(humidity, datetime.fromtimestamp(26000, UTC), end, "raw")
            self.assertIsNone(offline.initial_state.value)
            self.assertEqual([reading.value for reading in offline.points], [60])
