"""End-to-end latency through the running API, the way the phone calls it.

    make backend                                          # another terminal, nothing else running
    uv run --extra eval python -m eval.latency --limit 20

Each CORD receipt is shrunk to a 1600 px JPEG, as the app does, and posted to /receipts/parse.
Client time covers the upload, OCR, the LLM and the reply. The model and OCR engine are read
from the same Settings (and .env) the server uses.
"""

import argparse
import time
from datetime import date

import cv2
import httpx
import numpy as np

from eval import cord, report
from eval.metrics import percentile
from eval.run import RESULTS, _write, environment
from fairsplit.config import Settings

LONG_EDGE = 1600  # the app resizes to this before upload


def shrink(image: bytes) -> bytes:
    picture = cv2.imdecode(np.frombuffer(image, np.uint8), cv2.IMREAD_COLOR)
    h, w = picture.shape[:2]
    scale = LONG_EDGE / max(h, w)
    if scale < 1:
        picture = cv2.resize(picture, (round(w * scale), round(h * scale)), cv2.INTER_AREA)
    ok, jpeg = cv2.imencode(".jpg", picture, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        raise ValueError("Could not encode the receipt as JPEG")
    return jpeg.tobytes()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--limit", type=int, default=20)
    args = parser.parse_args()
    settings = Settings()
    client_ms, ocr_ms, llm_ms, errors = [], [], [], 0
    with httpx.Client(base_url=args.url, timeout=600) as http:
        for n, (sample_id, image, _) in enumerate(list(cord.load())[: args.limit], start=1):
            files = {"image": ("receipt.jpg", shrink(image), "image/jpeg")}
            start = time.perf_counter()
            response = http.post("/receipts/parse", files=files, data={"currency": "IDR"})
            ms = round((time.perf_counter() - start) * 1000)
            if response.status_code != 200:
                errors += 1
                print(f"\n{sample_id}: {response.status_code} {response.text[:200]}")
                continue
            timings = response.json()["timings_ms"]
            client_ms.append(ms)
            ocr_ms.append(timings["ocr"])
            llm_ms.append(timings["llm"])
            print(f"\r{n}/{args.limit} {sample_id} {ms} ms", end="", flush=True)
    print()

    def pct(values: list[int]) -> dict[str, int | None]:
        return {"p50": percentile(values, 50), "p95": percentile(values, 95)}

    model = settings.llm_model.replace(":", "-").replace("/", "-")
    _write(
        RESULTS / f"latency__cord__{settings.ocr_engine}__{model}.json",
        {
            "dataset": "cord",
            "ocr": settings.ocr_engine,
            "model": settings.llm_model,
            "provider": settings.llm_provider,
            "base_url": settings.llm_base_url,
            "upload_long_edge_px": LONG_EDGE,
            "date": date.today().isoformat(),
            "env": environment(settings),
            "receipts": args.limit,
            "errors": errors,
            "latency_ms": {"client": pct(client_ms), "ocr": pct(ocr_ms), "llm": pct(llm_ms)},
        },
    )
    report.write()


if __name__ == "__main__":
    main()
