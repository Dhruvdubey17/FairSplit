import pytest

from eval.metrics import match_by_name, normalize, percentile, score, true_positives
from fairsplit.reconcile import reconcile
from fairsplit.schema import Item, Receipt


def item(name: str, price: int) -> Item:
    return Item(name=name, unit_price=price, total_price=price)


def receipt(items: list[Item], total: int | None = None) -> Receipt:
    r = Receipt(items=items, total=total, currency="IDR", currency_exponent=0)
    r.reconciliation = reconcile(r)
    return r


def test_normalize() -> None:
    assert normalize("  Ice  Black-Coffee (L) ") == "ice black coffee l"


def test_a_match_needs_a_close_name_and_the_exact_price() -> None:
    gt = [item("ICE BLACKCOFFE", 82000), item("AVOCADO COFFEE", 61000)]
    pred = [item("ICE BLACK COFFEE", 82000), item("AVOCADO COFFEE", 60000)]
    assert true_positives(pred, gt) == 1


def test_each_item_matches_once() -> None:
    gt = [item("Tea", 5000)]
    pred = [item("Tea", 5000), item("Tea", 5000)]
    assert true_positives(pred, gt) == 1


def test_match_by_name_ignores_price() -> None:
    pairs = match_by_name([item("Avocado Coffee", 1), item("Zzz", 2)], [item("AVOCADO COFFEE", 9)])
    assert [(p.name, g.name) for p, g in pairs] == [("Avocado Coffee", "AVOCADO COFFEE")]


def test_match_by_name_pairs_duplicate_names_by_price_first() -> None:
    gt = [item("NASI PUTIH", 12000), item("NASI PUTIH", 6000)]
    for pred in ([item("NASI PUTIH", 6000), item("NASI PUTIH", 12000)], gt[:]):
        assert all(p.total_price == g.total_price for p, g in match_by_name(pred, gt))


def test_score() -> None:
    gt1 = receipt([item("A coffee", 100), item("B tea", 200)], total=300)
    gt2 = receipt([item("C cake", 50)], total=50)
    pred1 = receipt([item("A coffee", 100), item("B tea", 250)], total=300)
    s = score([(pred1, gt1), (None, gt2)])
    assert s["items"] == {"tp": 1, "predicted": 2, "truth": 3}
    assert s["precision"] == pytest.approx(0.5)
    assert s["recall"] == pytest.approx(1 / 3)
    assert s["f1"] == pytest.approx(0.4)
    assert s["price_accuracy"] == pytest.approx(0.5)  # B tea matched by name, wrong price
    assert s["total_accuracy"] == pytest.approx(0.5)
    assert s["reconciliation_pass_rate"] == pytest.approx(0.0)  # pred1 off, pred2 missing
    assert s["receipts"] == 2


def test_percentile() -> None:
    assert percentile([], 50) is None
    assert percentile([3, 1, 2], 50) == 2
    assert percentile(list(range(1, 101)), 95) == 95
