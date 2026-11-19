import cv2
import numpy as np

from fairsplit.ocr.base import Box, Fragment, OcrLine, reading_order


class DoctrEngine:
    name = "doctr"

    def __init__(self) -> None:
        from doctr.models import ocr_predictor

        self._model = ocr_predictor(
            det_arch="db_resnet50", reco_arch="crnn_vgg16_bn", pretrained=True
        )

    def read(self, image: np.ndarray) -> list[OcrLine]:
        rgb = cv2.cvtColor(image, cv2.COLOR_GRAY2RGB if image.ndim == 2 else cv2.COLOR_BGR2RGB)
        h, w = rgb.shape[:2]
        page = self._model([rgb]).pages[0]
        fragments = []
        for block in page.blocks:
            for line in block.lines:
                (x0, y0), (x1, y1) = line.geometry  # relative to the page size
                text = " ".join(word.value for word in line.words)
                confidence = min((word.confidence for word in line.words), default=0.0)
                box = Box(int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h))
                fragments.append(Fragment(text, box, float(confidence)))
        return reading_order(fragments)
