#!/usr/bin/env python3
"""Copy completed scale readings from Home Assistant to a local CSV."""

import argparse
from contextlib import closing
import csv
from datetime import datetime
import os
from pathlib import Path
import sqlite3
import tempfile
import time
from zoneinfo import ZoneInfo


STABLE = os.environ.get("STABLE_ENTITY", "binary_sensor.scale_stabilized")
WEIGHT = os.environ.get("WEIGHT_ENTITY", "sensor.scale_weight")
CSV_HEADER = ("称重时间", "体重（kg）")
FINALIZE_DELAY = 20
SAMPLE_WINDOW = 12
POLL_INTERVAL = 10


def measurements(db_path, after, before):
    with closing(sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("BEGIN")
        ids = dict(db.execute(
            "SELECT entity_id, metadata_id FROM states_meta WHERE entity_id IN (?, ?)",
            (STABLE, WEIGHT),
        ))
        if STABLE not in ids or WEIGHT not in ids:
            return

        transitions = db.execute(
            """SELECT s.last_updated_ts
               FROM states s JOIN states previous ON s.old_state_id = previous.state_id
               WHERE s.metadata_id = ? AND s.state = 'on' AND previous.state = 'off'
                 AND s.last_updated_ts > ? AND s.last_updated_ts <= ?
               ORDER BY s.last_updated_ts""",
            (ids[STABLE], after, before),
        )
        for (started,) in transitions:
            end = started + SAMPLE_WINDOW
            stopped = db.execute(
                """SELECT MIN(last_updated_ts) FROM states
                   WHERE metadata_id = ? AND state != 'on'
                     AND last_updated_ts > ? AND last_updated_ts <= ?""",
                (ids[STABLE], started, end),
            ).fetchone()[0]
            if stopped is not None:
                end = stopped

            # The BLE parser updates the settled weight in the same frame as
            # stabilization. Recorder can omit it if the value is unchanged.
            reading = db.execute(
                """SELECT state FROM states WHERE metadata_id = ? AND last_updated_ts <= ?
                   ORDER BY last_updated_ts DESC, state_id DESC LIMIT 1""",
                (ids[WEIGHT], end),
            ).fetchone()
            if reading is None:
                continue
            try:
                kg = float(reading[0])
            except (TypeError, ValueError):
                continue
            if 0 < kg <= 150:
                yield started, kg


def export(db_path, csv_path, zone):
    try:
        start = float(csv_path.with_name(".recording-start").read_text(encoding="ascii"))
    except FileNotFoundError:
        start = 0

    entries = {}
    exists = csv_path.exists()
    if exists:
        with csv_path.open(encoding="utf-8-sig", newline="") as file:
            reader = csv.reader(file)
            if tuple(next(reader, ())) != CSV_HEADER:
                raise ValueError("unexpected CSV header")
            entries.update(reader)

    latest = max((datetime.fromisoformat(value).timestamp() for value in entries), default=0)
    prior_count = len(entries)
    after = max(start, latest - 300)
    for timestamp, kg in measurements(db_path, after, time.time() - FINALIZE_DELAY):
        when = datetime.fromtimestamp(timestamp, zone).isoformat(sep=" ", timespec="milliseconds")
        # The scale reports in increments as fine as 0.005 kg.
        entries.setdefault(when, f"{kg:.3f}".rstrip("0").rstrip("."))

    added = len(entries) - prior_count
    if not exists or added:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8-sig", newline="", dir=csv_path.parent, prefix=".weigh-in-", delete=False,
        ) as file:
            temporary_path = Path(file.name)
            try:
                writer = csv.writer(file)
                writer.writerow(CSV_HEADER)
                writer.writerows(sorted(entries.items(), key=lambda row: datetime.fromisoformat(row[0])))
                file.flush()
                os.fsync(file.fileno())
                file.close()
                temporary_path.replace(csv_path)
            finally:
                temporary_path.unlink(missing_ok=True)
    return added


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True, type=Path)
    parser.add_argument("--csv", required=True, type=Path)
    parser.add_argument("--timezone", default="UTC", type=ZoneInfo)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()
    print("Local weigh-in archive is running.", flush=True)
    while True:
        try:
            added = export(args.database, args.csv, args.timezone)
            if added or args.once:
                print(f"Added {added} weigh-in(s).", flush=True)
        except (OSError, sqlite3.Error, ValueError) as error:
            if args.once:
                raise
            print(f"Weigh-in archive will retry after {type(error).__name__}.", flush=True)
        if args.once:
            return
        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
