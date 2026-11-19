"""CORD v2 (naver-clova-ix/cord-v2, CC BY 4.0): Indonesian receipts with line-item labels."""

import json
import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from fairsplit.money import parse_amount
from fairsplit.schema import Item, Receipt

REPO = "naver-clova-ix/cord-v2"
TEST_FILE = "data/test-00000-of-00001-9c204eb3f4e11791.parquet"
DATA = Path(__file__).parent / "data" / "cord"


def _amount(value: Any) -> int | None:
    """CORD amounts are whole rupiah. A field repeated on the receipt arrives as a list."""
    if isinstance(value, list):
        parts = [p for p in (_amount(v) for v in value) if p is not None]
        return sum(parts) if parts else None
    return parse_amount(value, 0) if isinstance(value, str) else None


def _count(value: Any) -> int:
    match = re.search(r"\d+", value) if isinstance(value, str) else None
    return max(int(match.group()), 1) if match else 1


def to_truth(gt: dict[str, Any]) -> Receipt:
    menu = gt.get("menu", [])
    menu = [menu] if isinstance(menu, dict) else menu
    items = []
    for line in menu:
        name, total = line.get("nm"), _amount(line.get("price"))
        if not isinstance(name, str) or total is None:
            continue
        quantity = _count(line.get("cnt"))
        unit = _amount(line.get("unitprice")) or total // quantity
        items.append(Item(name=name, quantity=quantity, unit_price=unit, total_price=total))
    sub = gt.get("sub_total") or {}
    total = gt.get("total") or {}
    return Receipt(
        currency="IDR",
        currency_exponent=0,
        items=items,
        subtotal=_amount(sub.get("subtotal_price")),
        tax=_amount(sub.get("tax_price")) or 0,
        service_charge=_amount(sub.get("service_price")) or 0,
        discount=abs(_amount(sub.get("discount_price")) or 0),
        total=_amount(total.get("total_price")),
    )


def load() -> Iterator[tuple[str, bytes, Receipt]]:
    """Yield (id, image bytes, truth) for the 100 test receipts, downloading once."""
    import pyarrow.parquet as pq
    from huggingface_hub import hf_hub_download

    path = hf_hub_download(REPO, TEST_FILE, repo_type="dataset", local_dir=DATA)
    table = pq.read_table(path)
    for row in table.to_pylist():
        gt = json.loads(row["ground_truth"])
        yield f"cord-{gt['meta']['image_id']:03d}", row["image"]["bytes"], to_truth(gt["gt_parse"])
