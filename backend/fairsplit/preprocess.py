"""Image cleanup before OCR: upright, gray, straight, readable contrast."""

import cv2
import numpy as np

MAX_EDGE = 2000


def decode(data: bytes) -> np.ndarray:
    """Decode JPEG or PNG bytes. OpenCV applies the EXIF orientation while decoding."""
    try:
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error as e:  # over OPENCV_IO_MAX_IMAGE_PIXELS, set in fairsplit/__init__.py
        raise ValueError("The image is too large. Send a normal phone photo") from e
    if image is None:
        raise ValueError("The upload is not a readable JPEG or PNG image")
    return image


def estimate_skew(gray: np.ndarray, limit: float = 10.0, step: float = 0.25) -> float:
    """Degrees the text is tilted, counter-clockwise positive, within +/- `limit`.

    Tries each angle and keeps the one where rows of ink line up best: straight text
    makes the row sums alternate sharply between dark lines and blank gaps.
    """
    small = cv2.resize(gray, None, fx=0.5, fy=0.5) if max(gray.shape) > 1000 else gray
    ink = cv2.threshold(small, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    h, w = ink.shape
    best, best_score = 0.0, -1.0
    for angle in (float(a) for a in np.arange(-limit, limit + step, step)):
        m = cv2.getRotationMatrix2D((w / 2, h / 2), -angle, 1.0)
        rows = cv2.warpAffine(ink, m, (w, h)).sum(axis=1, dtype=np.float64)
        score = float(np.diff(rows).var())
        if score > best_score:
            best, best_score = angle, score
    return best


def preprocess(image: np.ndarray) -> np.ndarray:
    h, w = image.shape[:2]
    scale = MAX_EDGE / max(h, w)
    if scale < 1:
        image = cv2.resize(
            image, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA
        )
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image
    angle = estimate_skew(gray)
    if abs(angle) >= 0.5:
        h, w = gray.shape
        m = cv2.getRotationMatrix2D((w / 2, h / 2), -angle, 1.0)
        gray = cv2.warpAffine(gray, m, (w, h), flags=cv2.INTER_CUBIC, borderValue=(255,))
    # CLAHE lifts faded thermal print without blowing out the paper.
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    result: np.ndarray = clahe.apply(gray)
    return result
