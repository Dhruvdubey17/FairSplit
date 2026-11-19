"""Your own receipts: photos in own_receipts/images (never committed), labels in labels/."""

from collections.abc import Iterator
from pathlib import Path

from fairsplit.schema import Receipt

DIR = Path(__file__).parent / "own_receipts"
IMAGE_TYPES = (".jpg", ".jpeg", ".png")


def image_for(stem: str) -> Path | None:
    return next((p for ext in IMAGE_TYPES if (p := DIR / "images" / f"{stem}{ext}").exists()), None)


def load() -> Iterator[tuple[str, bytes, Receipt]]:
    for label in sorted((DIR / "labels").glob("*.json")):
        image = image_for(label.stem)
        if image is None:
            print(f"skipping {label.name}: no photo in {DIR / 'images'}")
            continue
        yield (
            f"own-{label.stem}",
            image.read_bytes(),
            Receipt.model_validate_json(label.read_text()),
        )
