"""Scores predicted receipts against ground truth. Pure functions, no I/O."""

import math
import re

from rapidfuzz import fuzz

from fairsplit.schema import Item, Receipt

NAME_RATIO = 0.8


def normalize(name: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9]+", " ", name.lower()).split())


def _ratio(a: Item, b: Item) -> float:
    return fuzz.ratio(normalize(a.name), normalize(b.name)) / 100


def _greedy(pred: list[Item], gt: list[Item], same_price: bool) -> list[tuple[Item, Item]]:
    """Pair each truth item with its closest unused prediction above the name threshold."""
    used: set[int] = set()
    pairs = []
    for g in gt:
        best, best_ratio = None, NAME_RATIO
        for i, p in enumerate(pred):
            if i in used or (same_price and p.total_price != g.total_price):
                continue
            r = _ratio(p, g)
            if r >= best_ratio:
                best, best_ratio = i, r
        if best is not None:
            used.add(best)
            pairs.append((pred[best], g))
    return pairs


def true_positives(pred: list[Item], gt: list[Item]) -> int:
    """An item counts when its normalized name is a fuzzy match and its price is exact."""
    return len(_greedy(pred, gt, same_price=True))


def match_by_name(pred: list[Item], gt: list[Item]) -> list[tuple[Item, Item]]:
    # Exact-price pairs go first, so two lines with the same name never swap prices.
    exact = _greedy(pred, gt, same_price=True)
    used_p, used_g = {id(p) for p, _ in exact}, {id(g) for _, g in exact}
    rest_p = [p for p in pred if id(p) not in used_p]
    return exact + _greedy(rest_p, [g for g in gt if id(g) not in used_g], same_price=False)


def score(pairs: list[tuple[Receipt | None, Receipt]]) -> dict[str, object]:
    """Micro-averaged item scores plus per-receipt total and reconciliation rates.

    A missing prediction (the model failed twice) counts as an empty receipt.
    """
    tp = n_pred = n_gt = named = priced = totals = totals_right = recon_ok = 0
    for pred, gt in pairs:
        items = pred.items if pred else []
        tp += true_positives(items, gt.items)
        n_pred += len(items)
        n_gt += len(gt.items)
        by_name = match_by_name(items, gt.items)
        named += len(by_name)
        priced += sum(p.total_price == g.total_price for p, g in by_name)
        if gt.total is not None:
            totals += 1
            totals_right += pred is not None and pred.total == gt.total
        recon_ok += bool(pred and pred.reconciliation and pred.reconciliation.ok)
    precision = tp / n_pred if n_pred else 0.0
    recall = tp / n_gt if n_gt else 0.0
    return {
        "receipts": len(pairs),
        "items": {"tp": tp, "predicted": n_pred, "truth": n_gt},
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if tp else 0.0,
        "price_accuracy": priced / named if named else 0.0,
        "total_accuracy": totals_right / totals if totals else 0.0,
        "reconciliation_pass_rate": recon_ok / len(pairs) if pairs else 0.0,
    }


def percentile(values: list[int], p: float) -> int | None:
    """Nearest-rank percentile, so the result is always a value that was measured."""
    if not values:
        return None
    ordered = sorted(values)
    return ordered[max(math.ceil(p / 100 * len(ordered)) - 1, 0)]
