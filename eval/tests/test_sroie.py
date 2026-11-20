from eval.sroie import to_truth


def test_keeps_only_the_total_in_ringgit_sen() -> None:
    r = to_truth({"company": "GARDENIA", "date": "18/08/2017", "address": "", "total": "RM 10.60"})
    assert (r.currency, r.currency_exponent, r.items, r.total) == ("MYR", 2, [], 1060)


def test_short_decimals_and_adjustment_notes_keep_their_printed_value() -> None:
    assert to_truth({"total": "205.5"}).total == 20550
    assert to_truth({"total": "-6.42"}).total == -642
    assert to_truth({"total": ""}).total is None
