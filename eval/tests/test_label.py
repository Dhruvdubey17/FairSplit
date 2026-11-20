import json

from eval.label import check, draft
from fairsplit.schema import Item, Receipt, Reconciliation


def receipt() -> Receipt:
    return Receipt(
        merchant="Taqueria",
        items=[Item(name="Tacos", quantity=2, unit_price=450, total_price=900)],
        tax=81,
        total=981,
        reconciliation=Reconciliation(
            ok=True,
            items_sum=900,
            expected_subtotal=900,
            computed_total=981,
            printed_total=981,
            diff=0,
            messages=[],
        ),
        warnings=["note"],
    )


def test_draft_keeps_only_the_fields_a_label_needs() -> None:
    data = json.loads(draft(receipt()))
    assert "reconciliation" not in data and "warnings" not in data and "timings_ms" not in data
    tacos = {"name": "Tacos", "quantity": 2, "unit_price": 450, "total_price": 900}
    assert data["items"] == [tacos]


def test_check_names_what_does_not_add_up() -> None:
    label, problems = check(draft(receipt()))
    assert label.total == 981 and problems == []
    off = json.loads(draft(receipt()))
    off["total"] = 1000
    _, problems = check(json.dumps(off))
    assert len(problems) == 1 and "printed total is 10.00" in problems[0]


def test_check_reports_broken_json_instead_of_crashing() -> None:
    label, problems = check('{"items": [')
    assert label is None and problems[0].startswith("Not a valid receipt")
