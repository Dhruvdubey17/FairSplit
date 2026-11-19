from fairsplit.ocr.base import OcrEngine, OcrLine

ENGINES = ("tesseract", "paddle", "doctr")


def get_engine(name: str) -> OcrEngine:
    """Engines import their heavy libraries here, so only the chosen one gets loaded."""
    if name == "tesseract":
        from fairsplit.ocr.tesseract import TesseractEngine

        return TesseractEngine()
    if name == "paddle":
        from fairsplit.ocr.paddle import PaddleEngine

        return PaddleEngine()
    if name == "doctr":
        from fairsplit.ocr.doctr import DoctrEngine

        return DoctrEngine()
    raise ValueError(f"Unknown OCR engine {name!r}, expected one of {', '.join(ENGINES)}")


__all__ = ["ENGINES", "OcrEngine", "OcrLine", "get_engine"]
