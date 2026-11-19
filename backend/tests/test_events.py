from pathlib import Path

import pytest
from pydantic import ValidationError

from fairsplit.events import Event, EventStore

GROUP_A = "2f1c9a0e-4d6b-4f7a-9a51-8e2b7c3d1f00"
GROUP_B = "9b7e3c21-0a4f-4c8e-b6d2-1f5a8e9c7d33"


def event(group: str = GROUP_A, ms: int = 30000, ok: bool = True) -> Event:
    return Event(
        session_id=group, group_size=3, num_items=6, photo_to_split_ms=ms, reconciliation_ok=ok
    )


def test_stats_on_an_empty_store(tmp_path: Path) -> None:
    assert EventStore(tmp_path / "e.db").stats() == {
        "completed_splits": 0,
        "distinct_groups": 0,
        "median_photo_to_split_ms": None,
        "reconciliation_ok_rate": None,
    }


def test_stats(tmp_path: Path) -> None:
    store = EventStore(tmp_path / "e.db")
    for e in [event(ms=20000), event(ms=40000, ok=False), event(GROUP_B, ms=90000)]:
        store.add(e)
    stats = EventStore(tmp_path / "e.db").stats()  # reopened: it persisted
    assert stats["completed_splits"] == 3
    assert stats["distinct_groups"] == 2
    assert stats["median_photo_to_split_ms"] == 40000
    assert stats["reconciliation_ok_rate"] == pytest.approx(2 / 3)


@pytest.mark.parametrize(
    "field",
    [
        {"session_id": "Alice"},
        {"group_size": 0},
        {"num_items": -1},
        {"photo_to_split_ms": 10 * 60 * 60 * 1000},
    ],
)
def test_events_reject_bad_or_identifying_values(field: dict[str, object]) -> None:
    data = event().model_dump() | field
    with pytest.raises(ValidationError):
        Event(**data)


def test_events_reject_extra_fields() -> None:
    with pytest.raises(ValidationError):
        Event(**event().model_dump(), names=["Alice", "Bob"])  # type: ignore[arg-type]
