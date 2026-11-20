import pytest

from fairsplit.money import exponent_for, format_amount, parse_amount


@pytest.mark.parametrize(
    ("text", "exponent", "expected"),
    [
        ("12.50", 2, 1250),
        ("$12.50", 2, 1250),
        ("12", 2, 1200),
        ("1,234.56", 2, 123456),
        ("1.234,56", 2, 123456),
        ("12,50", 2, 1250),
        ("12.5", 2, 1250),
        ("1,234", 2, 123400),
        ("-3.00", 2, -300),
        ("(3.00)", 2, -300),
        ("Rp 45.000", 0, 45000),
        ("45,000", 0, 45000),
        ("1.250.000", 0, 1250000),
        ("45.000,00", 0, 45000),
        ("45,000.00", 0, 45000),
        ("12.345", 3, 12345),
        ("  7  ", 2, 700),
        ("0.005", 2, 1),
        # ",-" means "no cents" in Indonesian and German receipts, not a minus sign.
        ("Rp 45.000,-", 0, 45000),
        ("12,-", 2, 1200),
        ("5.000-", 0, -5000),
        ("- 3.00", 2, -300),
        # A model stuck repeating digits, or a barcode, is not an amount.
        ("1" * 40, 0, None),
        ("9" * 30 + ".5", 2, None),
        ("1" * 16, 0, None),
        ("123,456,789,012.34", 2, 12345678901234),
    ],
)
def test_parse_amount(text: str, exponent: int, expected: int | None) -> None:
    assert parse_amount(text, exponent) == expected


@pytest.mark.parametrize("text", ["", "abc", "-", None])
def test_parse_amount_without_digits(text: str | None) -> None:
    assert parse_amount(text, 2) is None


def test_exponent_for() -> None:
    assert exponent_for("USD") == 2
    assert exponent_for("idr") == 0
    assert exponent_for("KWD") == 3
    assert exponent_for(None) == 2


def test_format_amount() -> None:
    assert format_amount(1250, 2) == "12.50"
    assert format_amount(-5, 2) == "-0.05"
    assert format_amount(45000, 0) == "45000"
