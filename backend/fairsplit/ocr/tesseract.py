import csv
import io
import subprocess

import cv2
import numpy as np

from fairsplit.ocr.base import Box, Fragment, OcrLine, reading_order


class TesseractEngine:
    name = "tesseract"

    def read(self, image: np.ndarray) -> list[OcrLine]:
        ok, png = cv2.imencode(".png", image)
        if not ok:
            raise ValueError("Could not encode the image for tesseract")
        # psm 4 reads a single column of text of mixed sizes, which is what a receipt is.
        out = subprocess.run(
            ["tesseract", "stdin", "stdout", "--psm", "4", "tsv"],
            input=png.tobytes(),
            capture_output=True,
            check=True,
            timeout=60,
        ).stdout.decode()
        fragments = []
        for row in csv.DictReader(io.StringIO(out), delimiter="\t", quoting=csv.QUOTE_NONE):
            text = (row.get("text") or "").strip()
            if not text or float(row["conf"]) < 0:
                continue
            x, y, w, h = (int(row[k]) for k in ("left", "top", "width", "height"))
            fragments.append(Fragment(text, Box(x, y, x + w, y + h), float(row["conf"]) / 100))
        return reading_order(fragments)
