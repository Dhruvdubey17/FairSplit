"""Printed amounts to integer minor units. Money never passes through a float."""

import re
from decimal import ROUND_HALF_UP, Decimal

# ISO 4217 minor unit digits for the currencies that differ from the usual 2.
_EXPONENTS = {
    "IDR": 0, "JPY": 0, "KRW": 0, "VND": 0, "CLP": 0, "ISK": 0, "UGX": 0, "PYG": 0,
    "BHD": 3, "JOD": 3, "KWD": 3, "OMR": 3, "TND": 3,
}  # fmt: skip


# 15 digits of minor units stays a safe integer in JavaScript. Anything longer is a model
# repeating digits or a barcode, and would overflow Decimal's 28-digit precision.
MAX_DIGITS = 15


def exponent_for(currency: str | None) -> int:
    return _EXPONENTS.get((currency or "").upper(), 2)


def parse_amount(text: str | None, exponent: int) -> int | None:
    """Parse "1,234.56", "1.234,56", "Rp 45.000" or "(3.00)" into minor units.

    The last separator is the decimal point unless exactly three digits follow it, which
    is how thousands are grouped. Currencies with three minor digits are the exception.
    """
    if not text:
        return None
    # A minus counts before the first digit or right after the last one. In "45.000,-" it
    # follows a separator and only means "no cents".
    minus = re.match(r"\D*-", text) or re.search(r"\d\s*-\s*$", text)
    negative = bool(minus) or ("(" in text and ")" in text)
    number = re.sub(r"[^\d.,]", "", text).strip(".,")
    if not re.search(r"\d", number):
        return None
    whole, fraction = number, ""
    last = max(number.rfind("."), number.rfind(","))
    if last != -1:
        head, tail = number[:last], number[last + 1 :]
        is_grouping = len(tail) == 3 and exponent != 3 and head.strip(".,0") != ""
        if not is_grouping:
            whole, fraction = head, tail
    digits = re.sub(r"\D", "", whole) or "0"
    if len(digits.lstrip("0")) + exponent > MAX_DIGITS:
        return None
    value = Decimal(f"{digits}.{fraction or '0'}").scaleb(exponent)
    minor = int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))
    return -minor if negative else minor


def format_amount(minor: int, exponent: int) -> str:
    return f"{Decimal(minor).scaleb(-exponent):.{exponent}f}"
