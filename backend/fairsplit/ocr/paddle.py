import os

import cv2
import numpy as np

from fairsplit.ocr.base import Box, Fragment, OcrLine, reading_order


class PaddleEngine:
    name = "paddle"

    def __init__(self) -> None:
        # Skips a network check for model mirrors on every start; models are cached locally.
        os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
        from paddleocr import PaddleOCR

        # Preprocessing already straightens the photo, so Paddle's own fixers stay off.
        self._ocr = PaddleOCR(
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            lang="en",
        )

    def read(self, image: np.ndarray) -> list[OcrLine]:
        color = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR) if image.ndim == 2 else image
        result = self._ocr.predict(color)[0]
        fragments = [
            Fragment(text, Box(*(int(v) for v in box)), float(score))
            for text, box, score in zip(
                result["rec_texts"], result["rec_boxes"], result["rec_scores"], strict=True
            )
            if text.strip()
        ]
        return reading_order(fragments)
