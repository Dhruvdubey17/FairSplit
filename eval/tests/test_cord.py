from eval.cord import to_truth

CORD_4 = {
    "menu": [
        {"nm": "ICE BLACKCOFFE", "cnt": "2", "price": "82,000"},
        {"nm": "AVOCADO COFFEE", "cnt": "1", "price": "61,000"},
        {"nm": "CHIKEN KATSU FF", "cnt": "1", "price": "51,000"},
    ],
    "sub_total": {"subtotal_price": "194,000", "discount_price": "19,400"},
    "total": {"total_price": "174,600", "cashprice": "200,000", "changeprice": "25,400"},
}


def test_converts_cord_ground_truth_to_our_schema() -> None:
    r = to_truth(CORD_4)
    assert (r.currency, r.currency_exponent) == ("IDR", 0)
    assert [(i.name, i.quantity, i.unit_price, i.total_price) for i in r.items] == [
        ("ICE BLACKCOFFE", 2, 41000, 82000),
        ("AVOCADO COFFEE", 1, 61000, 61000),
        ("CHIKEN KATSU FF", 1, 51000, 51000),
    ]
    assert (r.subtotal, r.discount, r.total) == (194000, 19400, 174600)


def test_single_item_menus_negative_discounts_and_odd_counts() -> None:
    gt = {
        "menu": {"nm": "-TICKET CP", "cnt": "2.00", "price": "60.000", "unitprice": "30.000"},
        "sub_total": {"discount_price": "-60.000", "tax_price": "5.455"},
        "total": {"total_price": "60.000"},
    }
    r = to_truth(gt)
    assert [(i.quantity, i.unit_price, i.total_price) for i in r.items] == [(2, 30000, 60000)]
    assert (r.discount, r.tax, r.total) == (60000, 5455, 60000)


def test_lines_without_a_price_are_left_out_and_lists_are_summed() -> None:
    gt = {
        "menu": [{"nm": "Bag"}, {"nm": "Tea", "cnt": "x1", "price": "5,000"}],
        "sub_total": {"tax_price": ["500", "100"]},
        "total": {},
    }
    r = to_truth(gt)
    assert [i.name for i in r.items] == ["Tea"]
    assert r.tax == 600
    assert r.total is None
