"""SROIE: Malaysian receipts labelled with company, date, address and total only."""

from collections.abc import Iterator

from fairsplit.schema import Receipt


def load() -> Iterator[tuple[str, bytes, Receipt]]:
    raise NotImplementedError("SROIE loading is added in the measurement phase")
