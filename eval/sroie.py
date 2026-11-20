"""SROIE (jsdnrs/ICDAR2019-SROIE, CC BY 4.0): Malaysian receipts labelled with company,
date, address and total only, so only the total is scored."""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

from fairsplit.money import parse_amount
from fairsplit.schema import Receipt

REPO = "jsdnrs/ICDAR2019-SROIE"
# 347 original test receipts plus 14 whose labels the original release left out.
TEST_FILE = "data/test-00000-of-00001.parquet"
DATA = Path(__file__).parent / "data" / "sroie"


def to_truth(entities: dict[str, Any]) -> Receipt:
    # Credit notes print a negative total; the label keeps it, and so does the score.
    total = entities.get("total")
    return Receipt(
        currency="MYR",
        currency_exponent=2,
        items=[],
        total=parse_amount(total, 2) if total else None,
    )


def load() -> Iterator[tuple[str, bytes, Receipt]]:
    """Yield (id, image bytes, truth) for the 361 test receipts, downloading once."""
    import pyarrow.parquet as pq
    from huggingface_hub import hf_hub_download

    path = hf_hub_download(REPO, TEST_FILE, repo_type="dataset", local_dir=DATA)
    for row in pq.read_table(path, columns=["key", "image", "entities"]).to_pylist():
        yield f"sroie-{row['key']}", row["image"]["bytes"], to_truth(row["entities"])
