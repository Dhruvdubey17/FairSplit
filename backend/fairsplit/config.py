from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Every tunable, read from FAIRSPLIT_* env vars or `.env`. Bad values fail at startup."""

    model_config = SettingsConfigDict(env_prefix="FAIRSPLIT_", env_file=".env", extra="ignore")

    ocr_engine: Literal["tesseract", "paddle", "doctr"] = "doctr"
    # Hosted by default: it scored far higher on CORD than any model that fits in 8 GB.
    llm_provider: Literal["ollama", "openai"] = "openai"
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "qwen/qwen3.8-27b"
    llm_api_key: str = ""
    llm_timeout_s: float = 180.0
    retry: bool = True
    db_path: Path = Path("fairsplit.db")
    max_upload_mb: int = 10
