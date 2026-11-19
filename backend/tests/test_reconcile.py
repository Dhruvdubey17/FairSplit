import json
from pathlib import Path
from typing import Any

import pytest

from fairsplit.reconcile import reconcile
from fairsplit.schema import Item, Receipt


def item(name: str, total: int, quantity: int = 1, unit: int | None = None) -> Item:
    return Item(
        name=name, quantity=quantity, unit_price=unit or total // quantity, total_price=total
    )


def receipt(items: list[Item], **fields: int | None) -> Receipt:
    return Receipt(items=items, **fields)  # type: ignore[arg-type]


def test_a_receipt_that_adds_up_passes() -> None:
    r = reconcile(
        receipt(
            [item("Burger", 1200), item("Fries", 400)], subtotal=1600, tax=128, tip=300, total=2028
        )
    )
    assert r.ok
    assert r.messages == []
    assert (r.items_sum, r.expected_subtotal, r.computed_total, r.printed_total, r.diff) == (
        1600, 1600, 2028, 2028, 0,
    )  # fmt: skip


def test_missing_subtotal_uses_the_items() -> None:
    r = reconcile(receipt([item("Burger", 1200)], tax=100, total=1300))
    assert r.ok
    assert r.expected_subtotal == 1200


def test_zero_tax_and_no_printed_total() -> None:
    r = reconcile(receipt([item("Tea", 300)]))
    assert r.ok
    assert r.printed_total is None
    assert r.computed_total == 300


def test_discount_comes_off_the_items_before_the_subtotal() -> None:
    r = reconcile(receipt([item("Pasta", 2000)], discount=500, subtotal=1500, tax=150, total=1650))
    assert r.ok


def test_quantity_times_unit_price_must_match_the_line_total() -> None:
    r = reconcile(receipt([item("Beer", 1500, quantity=2, unit=700)], total=1500))
    assert not r.ok
    assert r.messages == ['Line 1 "Beer": 2 x 7.00 = 14.00, but the line total is 15.00']


def test_quantity_over_one_that_matches_passes() -> None:
    assert reconcile(receipt([item("Beer", 1400, quantity=2, unit=700)], total=1400)).ok


def test_items_that_miss_the_subtotal_name_the_gap() -> None:
    r = reconcile(receipt([item("A", 1000), item("B", 500)], subtotal=1800, total=1800))
    assert not r.ok
    assert "Items add up to 15.00, but the printed subtotal is 18.00 (off by 3.00)" in r.messages
    assert r.diff == 300


def test_total_mismatch_lists_every_charge() -> None:
    r = reconcile(
        receipt([item("A", 1000)], subtotal=1000, tax=80, service_charge=100, tip=0, total=1250)
    )
    assert not r.ok
    assert r.messages == [
        "Subtotal 10.00 + tax 0.80 + service 1.00 + tip 0.00 = 11.80, "
        "but the printed total is 12.50 (off by 0.70)"
    ]
    assert r.diff == 70


def test_tolerance_is_one_unit_per_line_up_to_five() -> None:
    two_lines = [item("A", 333), item("B", 333)]
    assert reconcile(receipt(two_lines, subtotal=668, total=668)).ok
    assert not reconcile(receipt(two_lines, subtotal=669, total=669)).ok
    ten_lines = [item(str(i), 100) for i in range(10)]
    assert reconcile(receipt(ten_lines, total=1005)).ok
    assert not reconcile(receipt(ten_lines, total=1006)).ok


def test_zero_exponent_currency_formats_whole_units() -> None:
    r = reconcile(
        Receipt(currency="IDR", currency_exponent=0, items=[item("Nasi", 45000)], total=50000)
    )
    assert not r.ok
    assert r.messages == [
        "Subtotal 45000 + tax 0 + service 0 + tip 0 = 45000, "
        "but the printed total is 50000 (off by 5000)"
    ]


# The phone runs the same rules (packages/split/src/reconcile.ts) against this same file.
CASES = json.loads((Path(__file__).parent / "fixtures" / "reconcile_cases.json").read_text())


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_shared_cases(case: dict[str, Any]) -> None:
    r = reconcile(Receipt.model_validate(case["receipt"]))
    assert (r.ok, r.diff, len(r.messages)) == (case["ok"], case["diff"], case["messages"])
