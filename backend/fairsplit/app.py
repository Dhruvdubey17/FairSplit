import threading
from typing import Annotated

from fastapi import FastAPI, Form, HTTPException, UploadFile

from fairsplit.config import Settings
from fairsplit.events import Event, EventStore
from fairsplit.llm import get_provider
from fairsplit.ocr import get_engine
from fairsplit.pipeline import ExtractionError, Pipeline
from fairsplit.preprocess import decode
from fairsplit.schema import Receipt

ACCEPTED = {"image/jpeg", "image/png"}


def create_app(settings: Settings | None = None, pipeline: Pipeline | None = None) -> FastAPI:
    settings = settings or Settings()
    if pipeline is None:
        pipeline = Pipeline(get_engine(settings.ocr_engine), get_provider(settings), settings.retry)
    # shortcut: one receipt at a time because OCR models are not thread safe; a queue or a
    # worker pool is the upgrade once more than a few people use one server.
    lock = threading.Lock()
    events = EventStore(settings.db_path)
    app = FastAPI(title="FairSplit")

    @app.get("/health")
    def health() -> dict[str, object]:
        return {"ok": True, "ocr": pipeline.ocr.name, "llm": pipeline.llm.name}

    # A plain def runs in FastAPI's thread pool, so slow OCR never blocks the event loop.
    @app.post("/receipts/parse")
    def parse(
        image: UploadFile, currency: Annotated[str | None, Form(pattern=r"^[A-Za-z]{3}$")] = None
    ) -> Receipt:
        """`currency` is an optional hint from the phone's locale, for example IDR."""
        if image.content_type not in ACCEPTED:
            raise HTTPException(415, "Send a JPEG or PNG photo of the receipt")
        limit = settings.max_upload_mb * 1024 * 1024
        data = image.file.read(limit + 1)
        if len(data) > limit:
            raise HTTPException(413, f"The photo is over {settings.max_upload_mb} MB")
        try:
            picture = decode(data)
        except ValueError as e:
            raise HTTPException(400, str(e)) from e
        try:
            with lock:
                return pipeline.parse(picture, currency).receipt
        except ExtractionError as e:
            raise HTTPException(502, str(e)) from e

    @app.post("/events", status_code=204)
    def add_event(event: Event) -> None:
        events.add(event)

    @app.get("/stats")
    def stats() -> dict[str, object]:
        return events.stats()

    return app


def __getattr__(name: str) -> FastAPI:
    # `uvicorn fairsplit.app:app` builds the app on first access, so importing this module
    # in tests never loads OCR models.
    if name == "app":
        return create_app()
    raise AttributeError(name)
