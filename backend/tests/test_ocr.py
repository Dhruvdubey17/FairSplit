import shutil
from pathlib import Path

import cv2
import pytest

from fairsplit.ocr import get_engine
from fairsplit.ocr.base import Box, Fragment, reading_order

FIXTURES = Path(__file__).parent / "fixtures"


def frag(text: str, x0: int, y0: int, x1: int, y1: int) -> Fragment:
    return Fragment(text, Box(x0, y0, x1, y1), 0.9)


def test_reading_order_groups_words_on_the_same_row_left_to_right() -> None:
    fragments = [
        frag("12.00", 300, 102, 360, 120),
        frag("Burger", 10, 100, 80, 118),
        frag("Fries", 10, 140, 70, 158),
        frag("Cheese", 90, 99, 160, 119),
        frag("4.00", 300, 141, 350, 160),
    ]
    lines = reading_order(fragments)
    assert [line.text for line in lines] == ["Burger Cheese 12.00", "Fries 4.00"]
    assert lines[0].box == Box(10, 99, 360, 120)


def test_reading_order_keeps_a_slightly_tilted_row_together() -> None:
    lines = reading_order([frag("Tea", 10, 100, 60, 120), frag("3.00", 400, 108, 450, 128)])
    assert [line.text for line in lines] == ["Tea 3.00"]


def test_reading_order_does_not_let_a_tall_fragment_merge_rows() -> None:
    lines = reading_order(
        [
            frag("Pastry", 10, 100, 80, 120),
            frag("24,000", 300, 100, 360, 120),
            frag("|", 200, 95, 210, 150),
            frag("Bread", 10, 130, 70, 150),
            frag("9,000", 300, 130, 350, 150),
        ]
    )
    assert [line.text for line in lines][-1] == "Bread 9,000"


def test_reading_order_of_nothing() -> None:
    assert reading_order([]) == []


def test_unknown_engine_fails_loudly() -> None:
    with pytest.raises(ValueError, match="nope"):
        get_engine("nope")


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="tesseract not installed")
def test_tesseract_reads_a_receipt() -> None:
    image = cv2.imread(str(FIXTURES / "cord_6.jpg"))
    text = "\n".join(line.text for line in get_engine("tesseract").read(image)).upper()
    # The fixture's first letter is half rubbed off, so only the clear words are checked.
    assert "TART 13,000" in text
    assert "TOTAL 46,000" in text
