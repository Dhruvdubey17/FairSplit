"""The receipt sent to the app, and the shape the LLM is asked to fill in."""

from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field


class Item(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str
    quantity: int = Field(default=1, ge=1)
    unit_price: int
    total_price: int


class Reconciliation(BaseModel):
    ok: bool
    items_sum: int
    expected_subtotal: int
    computed_total: int
    printed_total: int | None
    diff: int
    messages: list[str]


class Timings(BaseModel):
    ocr: int = 0
    llm: int = 0
    total: int = 0


class Receipt(BaseModel):
    """All amounts are integer minor units. `subtotal` and `total` are null when not printed."""

    merchant: str | None = None
    currency: str = "USD"
    currency_exponent: int = Field(default=2, ge=0, le=4)
    items: list[Item]
    subtotal: int | None = None
    tax: int = 0
    service_charge: int = 0
    tip: int = 0
    discount: int = 0
    total: int | None = None
    reconciliation: Reconciliation | None = None
    warnings: list[str] = Field(default_factory=list)
    timings_ms: Timings = Field(default_factory=Timings)


class ExtractedItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str
    quantity: int | None = None
    unit_price: str | None = None
    total_price: str | None = None


class Extraction(BaseModel):
    """What the LLM returns. Amounts stay as the printed text so the model never does math."""

    model_config = ConfigDict(extra="ignore")

    merchant: str | None = None
    currency: str | None = Field(default=None, description="ISO 4217 code, e.g. USD or IDR")
    items: list[ExtractedItem]
    subtotal: str | None = None
    tax: str | None = None
    service_charge: str | None = None
    tip: str | None = None
    discount: str | None = None
    total: str | None = None
