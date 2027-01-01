"""Run the pipeline on a dataset and write scores to eval/results/.

    python -m eval.run --dataset cord --ocr paddle --model qwen3:4b
    python -m eval.run --ocr-only --ocr paddle,doctr,tesseract
    python -m eval.run --report

OCR output is cached per engine and receipt, so trying another model or prompt only
re-runs the LLM. Per-receipt predictions go to eval/data/predictions/ for debugging.
"""

import argparse
import importlib.metadata
import json
import platform
import subprocess
import time
from collections.abc import Callable, Iterator
from datetime import date
from pathlib import Path
from typing import Any

import httpx
from rapidfuzz import fuzz

from eval import report
from eval.metrics import normalize, percentile, score
from fairsplit.config import Settings
from fairsplit.llm import get_provider
from fairsplit.money import parse_amount
from fairsplit.ocr import get_engine
from fairsplit.ocr.base import Box, OcrEngine, OcrLine
from fairsplit.pipeline import ExtractionError, ModelUnreachable, Pipeline
from fairsplit.preprocess import decode, preprocess
from fairsplit.schema import Receipt

ROOT = Path(__file__).parent
RESULTS = ROOT / "results"
CACHE = ROOT / "data" / "ocr_cache"
PREDICTIONS = ROOT / "data" / "predictions"

Sample = tuple[str, bytes, Receipt]
# Groq's free tier refills one request every 14.4 minutes, and a receipt can need two.
QUOTA_PAUSE_S = 1800
UNREACHABLE_PAUSE_S = 900
UNREACHABLE_TRIES = 12


def wait_for_quota(provider: Any, sleep: Callable[[float], None] = time.sleep) -> None:
    """Pause while the provider's daily request cap cannot fit a receipt and its retry."""
    left = getattr(provider, "requests_left", None)
    if left is not None and left < 2:
        print(f"\n{left} requests left today, pausing {QUOTA_PAUSE_S // 60} min", flush=True)
        sleep(QUOTA_PAUSE_S)
        provider.requests_left = None  # unknown until the next reply


def datasets() -> dict[str, Callable[[], Iterator[Sample]]]:
    from eval import cord, own, sroie, synth

    return {"cord": cord.load, "sroie": sroie.load, "own": own.load, "synth": synth.load}


def environment(settings: Settings) -> dict[str, str]:
    def version(package: str) -> str:
        try:
            return importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError:
            return "not installed"

    chip = subprocess.run(
        ["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True
    ).stdout.strip()
    try:
        ollama = httpx.get(f"{settings.llm_base_url}/api/version", timeout=5).json()["version"]
    except (httpx.HTTPError, KeyError, ValueError):
        ollama = "unreachable"
    return {
        "chip": chip or platform.machine(),
        "os": f"macOS {platform.mac_ver()[0]}" if platform.mac_ver()[0] else platform.platform(),
        "python": platform.python_version(),
        "ollama": ollama,
        "paddleocr": version("paddleocr"),
        "python-doctr": version("python-doctr"),
        "tesseract": subprocess.run(
            ["tesseract", "--version"], capture_output=True, text=True
        ).stdout.split("\n")[0],
    }


class CachedOcr:
    """Reads OCR lines from disk when present, otherwise runs the engine and saves them."""

    def __init__(self, engine_name: str, use_preprocess: bool):
        self.engine_name = engine_name
        self.use_preprocess = use_preprocess
        self.dir = CACHE / (engine_name if use_preprocess else f"{engine_name}-raw")
        self._engine: OcrEngine | None = None

    def read(self, sample_id: str, image: bytes) -> tuple[list[OcrLine], int]:
        path = self.dir / f"{sample_id}.json"
        if path.exists():
            data = json.loads(path.read_text())
        else:
            self._engine = self._engine or get_engine(self.engine_name)
            start = time.perf_counter()
            picture = decode(image)
            lines = self._engine.read(preprocess(picture) if self.use_preprocess else picture)
            ms = round((time.perf_counter() - start) * 1000)
            data = {"ms": ms, "lines": [[ln.text, *vars(ln.box).values()] for ln in lines]}
            self.dir.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data))
        lines = [OcrLine(row[0], Box(*row[1:])) for row in data["lines"]]
        return lines, int(data["ms"])


def ocr_only(dataset: str, engines: list[str], limit: int | None, use_preprocess: bool) -> None:
    """Quick OCR bake-off: how many truth items have their name and price in the OCR text."""
    samples = list(datasets()[dataset]())[:limit]
    for name in engines:
        ocr = CachedOcr(name, use_preprocess)
        found_name = found_price = found_both = total = 0
        times = []
        for sample_id, image, truth in samples:
            lines, ms = ocr.read(sample_id, image)
            times.append(ms)
            texts = [normalize(line.text) for line in lines]
            amounts = {
                parse_amount(token, truth.currency_exponent)
                for line in lines
                for token in line.text.split()
            }
            for item in truth.items:
                total += 1
                has_name = any(fuzz.partial_ratio(normalize(item.name), t) >= 80 for t in texts)
                has_price = item.total_price in amounts
                found_name += has_name
                found_price += has_price
                found_both += has_name and has_price
        result = {
            "dataset": dataset,
            "ocr": name,
            "preprocess": use_preprocess,
            "receipts": len(samples),
            "truth_items": total,
            "name_recall": found_name / total if total else 0.0,
            "price_recall": found_price / total if total else 0.0,
            "item_recall": found_both / total if total else 0.0,
            "ocr_ms": {"p50": percentile(times, 50), "p95": percentile(times, 95)},
            "date": date.today().isoformat(),
            "env": environment(Settings()),
        }
        suffix = "" if use_preprocess else "__raw"
        _write(RESULTS / f"ocr__{dataset}__{name}{suffix}.json", result)
        print(json.dumps({k: result[k] for k in ("ocr", "item_recall", "ocr_ms")}))


def run(args: argparse.Namespace) -> None:
    settings = Settings(llm_model=args.model, retry=True)
    provider = get_provider(settings)
    pipeline = Pipeline(_NoOcr(), provider, retry=not args.no_retry)
    ocr = CachedOcr(args.ocr, not args.no_preprocess)
    samples = list(datasets()[args.dataset]())[args.start : args.limit]
    final: list[tuple[Receipt | None, Receipt]] = []
    first: list[tuple[Receipt | None, Receipt]] = []
    ocr_ms, llm_ms, first_ms, e2e_ms, e2e_first_ms = [], [], [], [], []
    retried = failures = 0
    model = args.model.replace(":", "-").replace("/", "-")
    name = "__".join([args.dataset, args.ocr, model, *([args.tag] if args.tag else [])])
    PREDICTIONS.mkdir(parents=True, exist_ok=True)
    with (PREDICTIONS / f"{name}.jsonl").open("w") as log:
        for n, (sample_id, image, truth) in enumerate(samples, start=1):
            lines, o_ms = ocr.read(sample_id, image)
            hint = truth.currency if args.currency_hint else None
            for tries in range(1, UNREACHABLE_TRIES + 1):
                if args.wait:
                    wait_for_quota(provider)
                start = time.perf_counter()
                try:
                    outcome = pipeline.structure(lines, hint)
                    pred, pred_first = outcome.receipt, outcome.first
                    retried += outcome.retried
                    f_ms = outcome.first_ms
                except ModelUnreachable as e:
                    # A dropped network or a spent quota says nothing about the receipt.
                    if not args.wait or tries == UNREACHABLE_TRIES:
                        raise SystemExit(f"\nStopped at {sample_id}, no result written: {e}") from e
                    print(f"\n{sample_id}: {e}. Trying again in {UNREACHABLE_PAUSE_S // 60} min")
                    time.sleep(UNREACHABLE_PAUSE_S)
                    continue
                except ExtractionError:
                    pred = pred_first = None
                    failures += 1
                    f_ms = 0
                break
            l_ms = round((time.perf_counter() - start) * 1000)
            final.append((pred, truth))
            first.append((pred_first, truth))
            ocr_ms.append(o_ms)
            llm_ms.append(l_ms)
            first_ms.append(f_ms or l_ms)
            e2e_ms.append(o_ms + l_ms)
            e2e_first_ms.append(o_ms + (f_ms or l_ms))
            log.write(
                json.dumps(
                    {
                        "id": sample_id,
                        "truth": truth.model_dump(),
                        "pred": pred.model_dump() if pred else None,
                        "first": pred_first.model_dump() if pred_first else None,
                        "ms": {"ocr": o_ms, "llm": l_ms},
                    }
                )
                + "\n"
            )
            print(f"\r{n}/{len(samples)} {sample_id}", end="", flush=True)
    print()

    def pct(values: list[int]) -> dict[str, int | None]:
        return {"p50": percentile(values, 50), "p95": percentile(values, 95)}

    result = {
        "dataset": args.dataset,
        "ocr": args.ocr,
        "model": args.model,
        "provider": settings.llm_provider,
        "base_url": settings.llm_base_url,
        "tag": args.tag or "",
        "preprocess": not args.no_preprocess,
        "currency_hint": args.currency_hint,
        "date": date.today().isoformat(),
        "env": environment(settings),
        "receipts": len(samples),
        "failures": failures,
        "retry_rate": retried / len(samples) if samples else 0.0,
        "with_retry": score(final) if not args.no_retry else None,
        "without_retry": score(first),
        "latency_ms": {
            "ocr": pct(ocr_ms),
            "llm": pct(llm_ms),
            "llm_first_attempt": pct(first_ms),
            "end_to_end": pct(e2e_ms),
            "end_to_end_first_attempt": pct(e2e_first_ms),
        },
    }
    _write(RESULTS / f"{name}.json", result)
    best = result["with_retry"] or result["without_retry"]
    print(json.dumps({"name": name, **{k: best[k] for k in ("f1", "total_accuracy")}}))  # type: ignore[index]


def rescore() -> None:
    """Recompute scores from the per-receipt logs after a metric fix, without calling a model."""

    def receipt(data: dict[str, Any] | None) -> Receipt | None:
        return Receipt.model_validate(data) if data else None

    for path in sorted(RESULTS.glob("*.json")):
        log = PREDICTIONS / f"{path.stem}.jsonl"
        result = json.loads(path.read_text())
        if path.name.startswith("ocr__") or not log.exists():
            continue
        rows = [json.loads(line) for line in log.read_text().splitlines()]
        truth = [Receipt.model_validate(row["truth"]) for row in rows]
        final = [(receipt(row["pred"]), t) for row, t in zip(rows, truth, strict=True)]
        if result["with_retry"]:
            result["with_retry"] = score(final)
        # Older logs kept only the final answer, so their no-retry scores stay as first written.
        if all("first" in row for row in rows):
            result["without_retry"] = score(
                [(receipt(row["first"]), t) for row, t in zip(rows, truth, strict=True)]
            )
        _write(path, result)
        print(f"rescored {path.name}")


class _NoOcr:
    """The eval feeds cached OCR lines straight to `structure`, so OCR is never called."""

    name = "cached"

    def read(self, image: Any) -> list[OcrLine]:
        raise RuntimeError("unused")


def _write(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("--dataset", default="cord", choices=["cord", "sroie", "own", "synth"])
    parser.add_argument("--ocr", default="paddle")
    parser.add_argument("--model", default=Settings().llm_model)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--start", type=int, default=0, help="skip the first N receipts")
    parser.add_argument("--tag", help="label for a prompt or preprocessing experiment")
    parser.add_argument("--no-preprocess", action="store_true")
    parser.add_argument("--no-retry", action="store_true")
    parser.add_argument(
        "--wait",
        action="store_true",
        help="pause on a daily request cap or a lost connection instead of stopping",
    )
    parser.add_argument(
        "--no-currency-hint",
        dest="currency_hint",
        action="store_false",
        help="make the model guess the currency instead of using the phone's locale",
    )
    parser.add_argument("--ocr-only", action="store_true")
    parser.add_argument("--report", action="store_true", help="only rebuild RESULTS.md")
    parser.add_argument("--rescore", action="store_true", help="rescore saved predictions")
    args = parser.parse_args()
    if args.ocr_only:
        ocr_only(args.dataset, args.ocr.split(","), args.limit, not args.no_preprocess)
    elif args.rescore:
        rescore()
    elif not args.report:
        run(args)
    report.write()


if __name__ == "__main__":
    main()
