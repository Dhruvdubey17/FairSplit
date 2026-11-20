"""Label your own receipts: the pipeline drafts the JSON, you fix it in $EDITOR.

    python -m eval.label                 every photo in own_receipts/images without a label
    python -m eval.label 2026-11-20-pho  one photo, by file name without the extension

A label is saved only once it adds up, or when you say it is right as printed.
Set EDITOR to a command that waits, for example `code --wait`.
"""

import argparse
import os
import shlex
import subprocess
from pathlib import Path

from pydantic import ValidationError

from eval.own import DIR, IMAGE_TYPES, image_for
from eval.run import CachedOcr, _NoOcr
from fairsplit.config import Settings
from fairsplit.llm import get_provider
from fairsplit.pipeline import ExtractionError, Pipeline
from fairsplit.reconcile import reconcile
from fairsplit.schema import Receipt

LABELS = DIR / "labels"


def draft(receipt: Receipt) -> str:
    """The receipt as a label: the printed fields only, no ids, checks or timings."""
    return receipt.model_dump_json(
        indent=2,
        exclude={
            "reconciliation": True,
            "warnings": True,
            "timings_ms": True,
            "items": {"__all__": {"id"}},
        },
    )


def check(text: str) -> tuple[Receipt | None, list[str]]:
    try:
        label = Receipt.model_validate_json(text)
    except ValidationError as e:
        return None, [f"Not a valid receipt: {e.errors()[0]['msg']} at {e.errors()[0]['loc']}"]
    return label, reconcile(label).messages


def edit(path: Path) -> None:
    subprocess.run([*shlex.split(os.environ.get("EDITOR", "vi")), str(path)], check=True)


def label(stem: str, pipeline: Pipeline, ocr: CachedOcr, currency: str | None) -> None:
    image = image_for(stem)
    if image is None:
        print(f"{stem}: no photo in {DIR / 'images'}")
        return
    print(f"{stem}: reading the photo")
    lines, _ = ocr.read(f"own-{stem}", image.read_bytes())
    try:
        start = pipeline.structure(lines, currency).receipt
    except ExtractionError as e:
        print(f"  the model gave nothing usable ({e}), so the draft starts empty")
        start = Receipt(currency=currency or "USD", items=[])
    work = LABELS / f"{stem}.draft.json"
    work.write_text(draft(start) + "\n")
    while True:
        edit(work)
        result, problems = check(work.read_text())
        if result is not None and not problems:
            break
        print("\n".join(f"  {p}" for p in problems))
        if result is not None and input("  Save as printed anyway? [y/N] ").lower() == "y":
            break
        input("  Press Enter to edit again ")
    (LABELS / f"{stem}.json").write_text(draft(result) + "\n")
    work.unlink()
    print(f"  saved labels/{stem}.json")


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("stems", nargs="*", help="photos to label (default: all unlabelled)")
    parser.add_argument("--ocr", default=Settings().ocr_engine)
    parser.add_argument("--currency", help="ISO code to use instead of the model's guess")
    args = parser.parse_args()
    LABELS.mkdir(parents=True, exist_ok=True)
    photos = sorted(p.stem for p in (DIR / "images").glob("*") if p.suffix.lower() in IMAGE_TYPES)
    stems = args.stems or [s for s in photos if not (LABELS / f"{s}.json").exists()]
    if not stems:
        print(f"Nothing to label. Put receipt photos (JPEG or PNG) in {DIR / 'images'}")
        return
    pipeline = Pipeline(_NoOcr(), get_provider(Settings()))
    ocr = CachedOcr(args.ocr, use_preprocess=True)
    for stem in stems:
        label(stem, pipeline, ocr, args.currency)


if __name__ == "__main__":
    main()
