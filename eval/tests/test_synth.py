import random

from eval.synth import STYLES, _fmt, compose, samples
from fairsplit.reconcile import reconcile


def test_every_label_adds_up_and_is_printed_on_the_paper() -> None:
    rng = random.Random(1)
    for style in STYLES:
        for _ in range(40):
            width = rng.randrange(36, 45)
            lines, label = compose(style, rng, width)
            text = "\n".join(t for _, t in lines)
            assert reconcile(label).ok, (style.key, reconcile(label).messages)
            assert all(len(t) <= width for kind, t in lines if kind != "title")
            for item in label.items:
                assert item.name in text
                assert _fmt(item.total_price, label.currency_exponent, style) in text
            assert label.total is not None
            assert _fmt(label.total, label.currency_exponent, style) in text


def test_labels_do_not_change_between_runs() -> None:
    first = [(i, label) for i, _, label in samples()]
    again = [(i, label) for i, _, label in samples()]
    assert [
        (i, lb.model_dump(exclude={"items"}), [x.name for x in lb.items]) for i, lb in first
    ] == [(i, lb.model_dump(exclude={"items"}), [x.name for x in lb.items]) for i, lb in again]
    assert len(first) == len(STYLES) * 5
