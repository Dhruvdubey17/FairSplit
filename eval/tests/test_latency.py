import cv2
import numpy as np

from eval.latency import LONG_EDGE, shrink


def test_shrink_sends_what_the_app_sends() -> None:
    ok, png = cv2.imencode(".png", np.full((4000, 1000, 3), 255, np.uint8))
    assert ok
    small = cv2.imdecode(np.frombuffer(shrink(png.tobytes()), np.uint8), cv2.IMREAD_COLOR)
    assert small.shape[:2] == (LONG_EDGE, 400)
