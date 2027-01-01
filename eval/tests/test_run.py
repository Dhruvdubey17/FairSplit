from types import SimpleNamespace

from eval.run import wait_for_quota


def test_pauses_when_a_receipt_and_its_retry_do_not_fit() -> None:
    slept: list[float] = []
    provider = SimpleNamespace(requests_left=1)
    wait_for_quota(provider, slept.append)
    assert slept and provider.requests_left is None


def test_goes_on_when_requests_are_left_or_unknown() -> None:
    slept: list[float] = []
    for left in (2, 50, None):
        wait_for_quota(SimpleNamespace(requests_left=left), slept.append)
    wait_for_quota(SimpleNamespace(), slept.append)  # Ollama has no cap
    assert slept == []
