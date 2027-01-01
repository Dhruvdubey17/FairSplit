"""Image to Receipt: preprocess, OCR, LLM, validate, reconcile, retry once."""

import re
import time
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

import numpy as np
from pydantic import ValidationError

from fairsplit.llm.base import LlmError, LlmProvider
from fairsplit.money import exponent_for, format_amount, parse_amount
from fairsplit.ocr.base import OcrEngine, OcrLine
from fairsplit.preprocess import preprocess
from fairsplit.prompt import SYSTEM, retry_prompt, user_prompt
from fairsplit.reconcile import reconcile
from fairsplit.schema import Extraction, Item, Receipt, Timings


def _require_all(schema: dict[str, Any]) -> dict[str, Any]:
    """Mark every key required (values stay nullable): small models drop optional keys."""
    for obj in [schema, *schema.get("$defs", {}).values()]:
        obj["required"] = list(obj.get("properties", {}))
    return schema


SCHEMA = _require_all(Extraction.model_json_schema())
_SYMBOLS = {"RP": "IDR", "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY", "₩": "KRW"}


class ExtractionError(RuntimeError):
    pass


class ModelUnreachable(ExtractionError):
    """The model never answered, so nothing is known about this receipt."""


@dataclass
class Outcome:
    receipt: Receipt
    first: Receipt | None  # the answer before any retry, so the eval can score both
    retried: bool
    first_ms: int = 0  # LLM time of the first attempt alone, for the no-retry latency


def to_receipt(ex: Extraction, currency: str | None = None) -> Receipt:
    """Turn the model's strings into minor units. A `currency` hint beats the model's guess."""
    code = (currency or ex.currency or "").strip().upper()
    currency = _SYMBOLS.get(code, code if re.fullmatch(r"[A-Z]{3}", code) else "USD")
    e = exponent_for(currency)
    warnings: list[str] = []
    items: list[Item] = []
    discount = abs(parse_amount(ex.discount, e) or 0)
    for n, raw in enumerate(ex.items, start=1):
        name = raw.name.strip() or f"Item {n}"
        quantity = max(raw.quantity or 1, 1)
        unit = parse_amount(raw.unit_price, e)
        total = parse_amount(raw.total_price, e)
        if total is None and unit is not None:
            total = unit * quantity
        if total is None:
            warnings.append(f'Skipped "{name}": no price found')
            continue
        if total < 0:
            discount += -total
            warnings.append(f'Counted "{name}" as a discount')
            continue
        if unit is None:
            unit = int((Decimal(total) / quantity).quantize(Decimal(1), rounding=ROUND_HALF_UP))
        items.append(Item(name=name, quantity=quantity, unit_price=unit, total_price=total))

    def amount(text: str | None) -> int:
        return abs(parse_amount(text, e) or 0)

    return Receipt(
        merchant=(ex.merchant or "").strip() or None,
        currency=currency,
        currency_exponent=e,
        items=items,
        subtotal=parse_amount(ex.subtotal, e),
        tax=amount(ex.tax),
        service_charge=amount(ex.service_charge),
        tip=amount(ex.tip),
        discount=discount,
        total=parse_amount(ex.total, e),
        warnings=warnings,
    )


@dataclass
class Pipeline:
    ocr: OcrEngine
    llm: LlmProvider
    retry: bool = True

    def parse(self, image: np.ndarray, currency: str | None = None) -> Outcome:
        start = time.perf_counter()
        lines = self.ocr.read(preprocess(image))
        ocr_ms = _ms(start)
        outcome = self.structure(lines, currency)
        outcome.receipt.timings_ms = Timings(
            ocr=ocr_ms, llm=outcome.receipt.timings_ms.llm, total=_ms(start)
        )
        return outcome

    def structure(self, lines: list[OcrLine], currency: str | None = None) -> Outcome:
        """OCR lines to a reconciled Receipt. Used directly by the eval with cached OCR."""
        start = time.perf_counter()
        first, raw, problem = self._attempt(user_prompt(lines), currency)
        first_ms = _ms(start)
        best, retried = first, False
        if self.retry and (first is None or not _ok(first)):
            retried = True
            problems = [problem] if first is None else _problems(first)
            try:
                second, _, problem = self._attempt(retry_prompt(lines, raw, problems), currency)
            except ModelUnreachable:
                if best is None:
                    raise
                second = None
            if second is not None and (best is None or _distance(second) < _distance(best)):
                best = second
        if best is None:
            twice = " twice" if retried else ""
            raise ExtractionError(f"The model did not return a usable receipt{twice}: {problem}")
        notes = list(_problems(best))  # a copy: the retry note is not a failed rule
        if retried:
            notes.append("Checked the receipt twice because the first reading did not add up")
        best.warnings = notes + best.warnings
        best.timings_ms = Timings(llm=_ms(start), total=_ms(start))
        return Outcome(receipt=best, first=first, retried=retried, first_ms=first_ms)

    def _attempt(self, user: str, currency: str | None) -> tuple[Receipt | None, str, str]:
        raw = ""
        try:
            raw = self.llm.extract(SYSTEM, user, SCHEMA)
        except LlmError as e:
            raise ModelUnreachable(f"The model could not be reached ({str(e)[:200]})") from e
        try:
            receipt = to_receipt(Extraction.model_validate_json(raw), currency)
        except (ValidationError, ValueError) as e:
            return None, raw, f"The answer was not valid JSON for the schema ({str(e)[:200]})"
        return _tax_included(receipt), raw, ""


def _tax_included(receipt: Receipt) -> Receipt:
    """Reconciles the receipt. When it adds up only without the printed tax, as with GST or
    VAT already in the prices, drops the tax so nobody pays it twice."""
    receipt.reconciliation = reconcile(receipt)
    if receipt.reconciliation.ok or not receipt.tax:
        return receipt
    included = receipt.model_copy(update={"tax": 0})
    included.reconciliation = reconcile(included)
    if not included.reconciliation.ok:
        return receipt
    printed = format_amount(receipt.tax, receipt.currency_exponent)
    included.warnings = [
        *receipt.warnings,
        f"Prices already include the printed tax of {printed}, so it is not added again",
    ]
    return included


def _ok(receipt: Receipt) -> bool:
    return receipt.reconciliation is not None and receipt.reconciliation.ok


def _problems(receipt: Receipt) -> list[str]:
    return [] if receipt.reconciliation is None else receipt.reconciliation.messages


def _distance(receipt: Receipt) -> tuple[int, int]:
    """How far off an attempt is: total gap first, then the number of failed rules."""
    r = receipt.reconciliation
    return (0, 0) if r is None else (abs(r.diff), len(r.messages))


def _ms(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)
