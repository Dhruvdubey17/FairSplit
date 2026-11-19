import struct
import zlib

import cv2
import numpy as np
import pytest

from fairsplit.preprocess import decode, estimate_skew, preprocess


def lines_image() -> np.ndarray:
    image = np.full((600, 500, 3), 255, np.uint8)
    for y in range(60, 560, 40):
        cv2.putText(
            image, "ITEM NAME     12.000", (30, y), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2
        )
    return image


def rotate(image: np.ndarray, degrees: float) -> np.ndarray:
    h, w = image.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), degrees, 1.0)
    return cv2.warpAffine(image, m, (w, h), borderValue=(255, 255, 255))


def with_orientation(jpeg: bytes, orientation: int) -> bytes:
    """Insert a minimal EXIF block that only sets the orientation tag."""
    ifd = struct.pack(">HHHIHHI", 1, 0x0112, 3, 1, orientation, 0, 0)
    tiff = b"MM\x00*" + struct.pack(">I", 8) + ifd
    app1 = b"Exif\x00\x00" + tiff
    return jpeg[:2] + b"\xff\xe1" + struct.pack(">H", len(app1) + 2) + app1 + jpeg[2:]


def test_decode_applies_exif_rotation() -> None:
    upright = np.zeros((100, 200, 3), np.uint8)
    jpeg = cv2.imencode(".jpg", upright)[1].tobytes()
    assert decode(jpeg).shape[:2] == (100, 200)
    # Orientation 6 means the camera was held sideways: the stored image needs a 90 degree turn.
    assert decode(with_orientation(jpeg, 6)).shape[:2] == (200, 100)


def test_decode_rejects_garbage() -> None:
    with pytest.raises(ValueError, match="image"):
        decode(b"not an image")


@pytest.mark.parametrize("degrees", [-6.0, -2.0, 0.0, 3.0, 7.0])
def test_estimate_skew_finds_the_tilt(degrees: float) -> None:
    gray = cv2.cvtColor(rotate(lines_image(), degrees), cv2.COLOR_BGR2GRAY)
    assert estimate_skew(gray) == pytest.approx(degrees, abs=0.6)


def test_preprocess_straightens_and_returns_gray() -> None:
    out = preprocess(rotate(lines_image(), 5.0))
    assert out.ndim == 2
    assert estimate_skew(out) == pytest.approx(0.0, abs=0.6)


def test_preprocess_caps_the_long_edge() -> None:
    assert max(preprocess(np.full((4000, 1000, 3), 255, np.uint8)).shape) == 2000


def blank_png(width: int, height: int) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(kind + data)
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    header = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    pixels = zlib.compress(b"\0" * (width + 1) * height, 9)
    body = chunk(b"IHDR", header) + chunk(b"IDAT", pixels) + chunk(b"IEND", b"")
    return b"\x89PNG\r\n\x1a\n" + body


def test_a_tiny_file_that_decodes_to_a_huge_image_is_refused() -> None:
    bomb = blank_png(8000, 8000)  # about 60 KB on disk, 192 MB once decoded
    assert len(bomb) < 100_000
    with pytest.raises(ValueError, match="too large"):
        decode(bomb)
