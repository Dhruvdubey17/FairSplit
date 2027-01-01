"""The two real providers. Both are plain HTTP calls, so no SDK is needed."""

import time
from typing import Any

import httpx

from fairsplit.llm.base import LlmError

MAX_TOKENS = 2048  # small models can loop on JSON forever without a cap
RATE_LIMIT_TRIES = 4  # free hosted tiers answer 429 with a retry-after


class OllamaProvider:
    name = "ollama"

    def __init__(
        self, base_url: str, model: str, timeout: float, client: httpx.Client | None = None
    ):
        self.model = model
        self.client = client or httpx.Client(base_url=base_url, timeout=timeout)

    def extract(self, system: str, user: str, schema: dict[str, Any]) -> str:
        body = {
            "model": self.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "format": schema,
            "stream": False,
            # Thinking models would spend minutes reasoning before a JSON answer we validate.
            "think": False,
            "options": {"temperature": 0, "num_predict": MAX_TOKENS},
        }
        data = _post(self.client, "/api/chat", body, {}).json()
        try:
            return str(data["message"]["content"])
        except (KeyError, TypeError) as e:
            raise LlmError(f"Unexpected Ollama reply: {str(data)[:200]}") from e


class OpenAICompatibleProvider:
    """Any server that speaks the OpenAI chat completions API, local or a free hosted tier."""

    name = "openai"

    def __init__(
        self,
        base_url: str,
        model: str,
        api_key: str,
        timeout: float,
        client: httpx.Client | None = None,
    ):
        self.model = model
        self.api_key = api_key
        # From the rate-limit header of the last reply, so a long eval can pause before a
        # daily cap instead of failing halfway through a receipt's retry.
        self.requests_left: int | None = None
        self.client = client or httpx.Client(base_url=base_url, timeout=timeout)

    def extract(self, system: str, user: str, schema: dict[str, Any]) -> str:
        body = {
            "model": self.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "receipt", "schema": schema},
            },
            "temperature": 0,
            "max_tokens": MAX_TOKENS,
        }
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        response = _post(self.client, "chat/completions", body, headers)
        left = response.headers.get("x-ratelimit-remaining-requests", "")
        self.requests_left = int(left) if left.isdigit() else None
        data = response.json()
        try:
            return str(data["choices"][0]["message"]["content"])
        except (KeyError, IndexError, TypeError) as e:
            raise LlmError(f"Unexpected reply: {str(data)[:200]}") from e


def _post(
    client: httpx.Client, path: str, body: dict[str, Any], headers: dict[str, str]
) -> httpx.Response:
    try:
        for attempt in range(1, RATE_LIMIT_TRIES + 1):
            response = client.post(path, json=body, headers=headers)
            if response.status_code != 429 or attempt == RATE_LIMIT_TRIES:
                break
            time.sleep(_retry_after(response))
        response.raise_for_status()
        return response
    except httpx.HTTPError as e:
        raise LlmError(f"LLM request failed: {e}") from e


def _retry_after(response: httpx.Response) -> float:
    """Seconds to wait, capped. The header can also be a date; then a short wait will do."""
    try:
        return min(float(response.headers.get("retry-after", 5)), 60)
    except ValueError:
        return 5
