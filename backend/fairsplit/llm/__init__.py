from fairsplit.config import Settings
from fairsplit.llm.base import FakeProvider, LlmError, LlmProvider
from fairsplit.llm.providers import OllamaProvider, OpenAICompatibleProvider


def get_provider(settings: Settings) -> LlmProvider:
    if settings.llm_provider == "openai":
        return OpenAICompatibleProvider(
            settings.llm_base_url, settings.llm_model, settings.llm_api_key, settings.llm_timeout_s
        )
    return OllamaProvider(settings.llm_base_url, settings.llm_model, settings.llm_timeout_s)


__all__ = ["FakeProvider", "LlmError", "LlmProvider", "get_provider"]
