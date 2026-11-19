from dataclasses import dataclass
from statistics import median
from typing import Protocol

import numpy as np


@dataclass(frozen=True)
class Box:
    x0: int
    y0: int
    x1: int
    y1: int


@dataclass(frozen=True)
class Fragment:
    """A word or line exactly as an OCR engine returned it."""

    text: str
    box: Box
    confidence: float


@dataclass(frozen=True)
class OcrLine:
    text: str
    box: Box


class OcrEngine(Protocol):
    name: str

    def read(self, image: np.ndarray) -> list[OcrLine]: ...


def reading_order(fragments: list[Fragment]) -> list[OcrLine]:
    """Join fragments into rows, top to bottom, each row left to right.

    A fragment joins a row when its middle is within half a text height of the row's middle.
    The smaller of the two heights is used, so one tall smudge cannot swallow two rows.
    Receipts put the item name and its price far apart on one row, so rows beat blocks.
    """

    def middle(f: Fragment) -> float:
        return (f.box.y0 + f.box.y1) / 2

    rows: list[list[Fragment]] = []
    for f in sorted(fragments, key=middle):
        row = rows[-1] if rows else None
        if row:
            center = sum(middle(r) for r in row) / len(row)
            height = min(median(r.box.y1 - r.box.y0 for r in row), f.box.y1 - f.box.y0)
            if abs(middle(f) - center) <= height / 2:
                row.append(f)
                continue
        rows.append([f])
    lines = []
    for row in rows:
        row.sort(key=lambda f: f.box.x0)
        box = Box(
            min(f.box.x0 for f in row),
            min(f.box.y0 for f in row),
            max(f.box.x1 for f in row),
            max(f.box.y1 for f in row),
        )
        lines.append(OcrLine(" ".join(f.text for f in row), box))
    return lines
