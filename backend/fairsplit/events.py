"""Anonymous usage events: one row per finished split, no names, no images.

`session_id` is a random UUID the app keeps per group of people on the phone, so the
server can count distinct groups without ever seeing who was in them.

    python -m fairsplit.events     prints the stats
"""

import json
import sqlite3
import statistics
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

from fairsplit.config import Settings


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: str = Field(
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
    )
    group_size: int = Field(ge=1, le=50)
    num_items: int = Field(ge=0, le=500)
    photo_to_split_ms: int = Field(ge=0, le=60 * 60 * 1000)
    reconciliation_ok: bool


class EventStore:
    def __init__(self, path: Path):
        self.path = path
        with self._connect() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, created_at TEXT "
                "DEFAULT CURRENT_TIMESTAMP, session_id TEXT, group_size INTEGER, num_items "
                "INTEGER, photo_to_split_ms INTEGER, reconciliation_ok INTEGER)"
            )

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        # sqlite's own context manager commits but never closes, so close explicitly.
        with closing(sqlite3.connect(self.path)) as db, db:
            yield db

    def add(self, event: Event) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO events (session_id, group_size, num_items, photo_to_split_ms, "
                "reconciliation_ok) VALUES (?, ?, ?, ?, ?)",
                (
                    event.session_id,
                    event.group_size,
                    event.num_items,
                    event.photo_to_split_ms,
                    int(event.reconciliation_ok),
                ),
            )

    def stats(self) -> dict[str, object]:
        with self._connect() as db:
            rows = db.execute("SELECT session_id, photo_to_split_ms, reconciliation_ok FROM events")
            data = rows.fetchall()
        times = [row[1] for row in data]
        return {
            "completed_splits": len(data),
            "distinct_groups": len({row[0] for row in data}),
            "median_photo_to_split_ms": round(statistics.median(times)) if times else None,
            "reconciliation_ok_rate": sum(row[2] for row in data) / len(data) if data else None,
        }


if __name__ == "__main__":
    print(json.dumps(EventStore(Settings().db_path).stats(), indent=2))
