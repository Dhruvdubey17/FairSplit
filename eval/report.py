"""Rebuild the generated tables in eval/RESULTS.md from eval/results/*.json."""

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parent
START, END = "<!-- tables:start -->", "<!-- tables:end -->"


def pct(x: float | None) -> str:
    return "TBD" if x is None else f"{x * 100:.1f}%"


def sec(ms: int | None) -> str:
    return "TBD" if ms is None else f"{ms / 1000:.1f} s"


def table(header: list[str], rows: list[list[str]]) -> str:
    lines = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    return "\n".join(lines + ["| " + " | ".join(r) + " |" for r in rows])


def load(pattern: str) -> list[dict[str, Any]]:
    return [json.loads(p.read_text()) for p in sorted((ROOT / "results").glob(pattern))]


def ocr_table() -> str:
    rows = [
        [
            r["ocr"],
            "yes" if r["preprocess"] else "no",
            pct(r["item_recall"]),
            pct(r["name_recall"]),
            pct(r["price_recall"]),
            sec(r["ocr_ms"]["p50"]),
            sec(r["ocr_ms"]["p95"]),
        ]
        for r in load("ocr__cord__*.json")
    ]
    header = ["OCR", "Preprocess", "Item found", "Name found", "Price found", "p50", "p95"]
    return table(header, rows)


def pipeline_table(dataset: str) -> str:
    rows = []
    for r in load(f"{dataset}__*.json"):
        best = r["with_retry"] or r["without_retry"]
        no_retry = r["without_retry"]
        lat = r["latency_ms"]
        rows.append(
            [
                r["ocr"],
                r["model"],
                r.get("tag") or "",
                pct(best["f1"]),
                pct(no_retry["f1"]),
                pct(best["precision"]),
                pct(best["recall"]),
                pct(best["price_accuracy"]),
                pct(best["total_accuracy"]),
                pct(best["reconciliation_pass_rate"]),
                pct(r["retry_rate"]),
                sec(lat["end_to_end"]["p50"]),
                sec(lat["end_to_end"]["p95"]),
            ]
        )
    header = [
        "OCR", "Model", "Variant", "Item F1", "F1 no retry", "Precision", "Recall",
        "Price acc.", "Total acc.", "Reconciles", "Retried", "p50", "p95",
    ]  # fmt: skip
    return table(header, rows) if rows else "TBD"


def sroie_table() -> str:
    rows = [
        [
            r["ocr"],
            r["model"],
            str(r["receipts"]),
            pct((r["with_retry"] or r["without_retry"])["total_accuracy"]),
            sec(r["latency_ms"]["end_to_end"]["p50"]),
        ]
        for r in load("sroie__*.json")
    ]
    return table(["OCR", "Model", "Receipts", "Total acc.", "p50"], rows) if rows else "TBD"


def latency_table() -> str:
    rows = [
        [
            r["ocr"],
            r["model"],
            str(r["receipts"]),
            str(r["errors"]),
            sec(r["latency_ms"]["client"]["p50"]),
            sec(r["latency_ms"]["client"]["p95"]),
            sec(r["latency_ms"]["ocr"]["p50"]),
            sec(r["latency_ms"]["llm"]["p50"]),
        ]
        for r in load("latency__*.json")
    ]
    header = ["OCR", "Model", "Receipts", "Errors", "p50", "p95", "OCR p50", "LLM p50"]
    return table(header, rows) if rows else "TBD"


def generated() -> str:
    return "\n\n".join(
        [
            "### OCR engines on CORD (does the OCR text contain each item's name and price?)",
            ocr_table(),
            "### Full pipeline on CORD v2 test (100 receipts)",
            pipeline_table("cord"),
            "### Photo to receipt through the API (1600 px JPEG, as the app uploads it)",
            latency_table(),
            "### SROIE (totals only: it has no line-item labels)",
            sroie_table(),
            "### Synthetic receipts (40 photos in 8 countries' styles, made by `eval/synth.py`)",
            pipeline_table("synth"),
            "### Own receipts",
            pipeline_table("own"),
        ]
    )


def write() -> None:
    path = ROOT / "RESULTS.md"
    text = path.read_text() if path.exists() else f"# Results\n\n{START}\n{END}\n"
    head, rest = text.split(START, 1)
    tail = rest.split(END, 1)[1]
    path.write_text(f"{head}{START}\n{generated()}\n{END}{tail}")
