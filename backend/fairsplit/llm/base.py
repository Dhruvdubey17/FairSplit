from dataclasses import dataclass, field
from typing import Any, Protocol


class LlmError(RuntimeError):
    pass


class LlmProvider(Protocol):
    name: str

    def extract(self, system: str, user: str, schema: dict[str, Any]) -> str:
        """Return the model's reply, which should be JSON matching `schema`."""
        ...


@dataclass
class FakeProvider:
    """Replays canned replies in order and records every prompt, for tests."""

    replies: list[str]
    calls: list[tuple[str, str]] = field(default_factory=list)
    name: str = "fake"

    def extract(self, system: str, user: str, schema: dict[str, Any]) -> str:
        self.calls.append((system, user))
        if not self.replies:
            raise LlmError("FakeProvider ran out of replies")
        return self.replies.pop(0)
