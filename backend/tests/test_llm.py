import json
from typing import Any

import httpx
import pytest

from fairsplit.config import Settings
from fairsplit.llm import LlmError, get_provider
from fairsplit.llm.providers import OllamaProvider, OpenAICompatibleProvider

SCHEMA = {"type": "object"}


def client(base_url: str, reply: Any, seen: list[httpx.Request], status: int = 200) -> httpx.Client:
    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(status, json=reply)

    return httpx.Client(base_url=base_url, transport=httpx.MockTransport(handle))


def test_ollama_sends_the_schema_and_reads_the_message() -> None:
    seen: list[httpx.Request] = []
    c = client("http://ollama:11434", {"message": {"content": '{"items": []}'}}, seen)
    reply = OllamaProvider("unused", "qwen", 1.0, client=c).extract("sys", "user", SCHEMA)
    assert reply == '{"items": []}'
    body = json.loads(seen[0].content)
    assert seen[0].url.path == "/api/chat"
    assert body["format"] == SCHEMA
    assert body["options"]["temperature"] == 0
    assert body["stream"] is False
    assert body["think"] is False


def test_openai_compatible_sends_a_json_schema_and_the_key() -> None:
    seen: list[httpx.Request] = []
    reply = {"choices": [{"message": {"content": "{}"}}]}
    c = client("https://free.example/v1/", reply, seen)
    provider = OpenAICompatibleProvider("unused", "m", "secret", 1.0, client=c)
    assert provider.extract("sys", "user", SCHEMA) == "{}"
    assert seen[0].url.path == "/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer secret"
    assert json.loads(seen[0].content)["response_format"]["json_schema"]["schema"] == SCHEMA


def test_http_errors_become_llm_errors() -> None:
    c = client("http://ollama", {"error": "model not found"}, [], status=404)
    with pytest.raises(LlmError, match="404"):
        OllamaProvider("unused", "m", 1.0, client=c).extract("s", "u", SCHEMA)


def test_odd_replies_become_llm_errors() -> None:
    c = client("http://ollama", {"nope": 1}, [])
    with pytest.raises(LlmError, match="Unexpected"):
        OllamaProvider("unused", "m", 1.0, client=c).extract("s", "u", SCHEMA)


def test_provider_comes_from_settings() -> None:
    assert get_provider(Settings(llm_provider="ollama")).name == "ollama"
    assert get_provider(Settings(llm_provider="openai")).name == "openai"
