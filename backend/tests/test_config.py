import pytest
from pydantic import ValidationError

from fairsplit.config import Settings


def test_a_hosted_model_without_a_key_fails_at_startup() -> None:
    with pytest.raises(ValidationError, match="FAIRSPLIT_LLM_API_KEY"):
        Settings(_env_file=None, llm_provider="openai", llm_api_key="")  # type: ignore[call-arg]


def test_a_local_openai_compatible_server_needs_no_key() -> None:
    local = "http://localhost:1234/v1"
    Settings(_env_file=None, llm_provider="openai", llm_base_url=local)  # type: ignore[call-arg]


def test_ollama_needs_no_key() -> None:
    Settings(_env_file=None, llm_provider="ollama", llm_api_key="")  # type: ignore[call-arg]
