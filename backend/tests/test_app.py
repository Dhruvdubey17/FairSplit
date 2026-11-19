from pathlib import Path

from fastapi.testclient import TestClient

from fairsplit.app import create_app
from fairsplit.config import Settings
from fairsplit.llm import FakeProvider
from fairsplit.ocr.base import Box, OcrLine
from fairsplit.pipeline import Pipeline

FIXTURE = Path(__file__).parent / "fixtures" / "cord_6.jpg"
REPLY = """{"currency": "IDR", "items": [
  {"name": "EGG TART", "quantity": 1, "total_price": "13,000"},
  {"name": "CHOCO CUSTARD PASTRY", "quantity": 2, "total_price": "24,000"},
  {"name": "REDBEAN BREAD", "quantity": 1, "total_price": "9,000"}],
  "total": "46,000"}"""


class StubOcr:
    name = "stub"

    def read(self, image: object) -> list[OcrLine]:
        return [OcrLine("EGG TART 13,000", Box(0, 0, 10, 10))]


def client(replies: list[str], tmp_path: Path, **settings: object) -> TestClient:
    s = Settings(db_path=tmp_path / "events.db", llm_api_key="test", **settings)  # type: ignore[arg-type]
    return TestClient(create_app(s, Pipeline(StubOcr(), FakeProvider(replies))))


def test_health(tmp_path: Path) -> None:
    body = client([], tmp_path).get("/health").json()
    assert body["ok"] is True
    assert body["ocr"] == "stub"


def test_parse_returns_the_receipt_schema(tmp_path: Path) -> None:
    files = {"image": ("r.jpg", FIXTURE.read_bytes(), "image/jpeg")}
    response = client([REPLY], tmp_path).post("/receipts/parse", files=files)
    assert response.status_code == 200
    body = response.json()
    assert body["currency"] == "IDR"
    assert body["currency_exponent"] == 0
    assert [i["total_price"] for i in body["items"]] == [13000, 24000, 9000]
    assert body["items"][1]["unit_price"] == 12000
    assert body["reconciliation"]["ok"] is True
    assert set(body["timings_ms"]) == {"ocr", "llm", "total"}
    assert len({i["id"] for i in body["items"]}) == 3


def test_parse_rejects_a_non_image(tmp_path: Path) -> None:
    files = {"image": ("r.txt", b"hello", "text/plain")}
    response = client([REPLY], tmp_path).post("/receipts/parse", files=files)
    assert response.status_code == 415


def test_parse_rejects_a_broken_image(tmp_path: Path) -> None:
    files = {"image": ("r.jpg", b"\xff\xd8 not really", "image/jpeg")}
    response = client([REPLY], tmp_path).post("/receipts/parse", files=files)
    assert response.status_code == 400
    assert "image" in response.json()["detail"]


def test_parse_rejects_a_huge_upload(tmp_path: Path) -> None:
    files = {"image": ("r.jpg", b"\xff" * (1024 * 1024 + 1), "image/jpeg")}
    response = client([REPLY], tmp_path, max_upload_mb=1).post("/receipts/parse", files=files)
    assert response.status_code == 413


def test_parse_reports_a_model_failure(tmp_path: Path) -> None:
    files = {"image": ("r.jpg", FIXTURE.read_bytes(), "image/jpeg")}
    response = client(["nope", "still nope"], tmp_path).post("/receipts/parse", files=files)
    assert response.status_code == 502
    assert "usable receipt" in response.json()["detail"]


def test_parse_takes_a_currency_hint(tmp_path: Path) -> None:
    usd_reply = REPLY.replace('"IDR"', '"USD"')
    files = {"image": ("r.jpg", FIXTURE.read_bytes(), "image/jpeg")}
    response = client([usd_reply], tmp_path).post(
        "/receipts/parse", files=files, data={"currency": "IDR"}
    )
    assert response.json()["currency_exponent"] == 0
    bad = client([REPLY], tmp_path).post("/receipts/parse", files=files, data={"currency": "x1"})
    assert bad.status_code == 422


EVENT = {
    "session_id": "2f1c9a0e-4d6b-4f7a-9a51-8e2b7c3d1f00",
    "group_size": 4,
    "num_items": 7,
    "photo_to_split_ms": 41000,
    "reconciliation_ok": True,
}


def test_events_feed_the_stats(tmp_path: Path) -> None:
    c = client([], tmp_path)
    assert c.post("/events", json=EVENT).status_code == 204
    assert c.post("/events", json=EVENT | {"photo_to_split_ms": 61000}).status_code == 204
    stats = c.get("/stats").json()
    assert stats["completed_splits"] == 2
    assert stats["distinct_groups"] == 1
    assert stats["median_photo_to_split_ms"] == 51000


def test_events_refuse_names(tmp_path: Path) -> None:
    response = client([], tmp_path).post("/events", json=EVENT | {"names": ["Ana"]})
    assert response.status_code == 422
