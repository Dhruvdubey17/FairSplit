"""Checks that the extracted lines add up to what the receipt printed."""

from fairsplit.money import format_amount
from fairsplit.schema import Receipt, Reconciliation


def reconcile(receipt: Receipt) -> Reconciliation:
    """Run the three rules. Each failure gets a message naming the line or field at fault.

    `diff` is printed total minus what the items and charges add up to, which is how far
    off a split would be if nobody fixed the lines.
    """
    e = receipt.currency_exponent

    def fmt(minor: int) -> str:
        return format_amount(minor, e)

    messages = []
    for n, item in enumerate(receipt.items, start=1):
        line = item.quantity * item.unit_price
        # A unit price worked out from the line total is off by up to half a unit per item.
        if abs(line - item.total_price) > max(1, item.quantity // 2):
            messages.append(
                f'Line {n} "{item.name}": {item.quantity} x {fmt(item.unit_price)} = {fmt(line)}, '
                f"but the line total is {fmt(item.total_price)}"
            )

    # Rounding on the receipt itself can leave a unit per line, but never more than a few.
    tolerance = min(max(len(receipt.items), 1), 5)
    items_sum = sum(item.total_price for item in receipt.items)
    after_discount = items_sum - receipt.discount
    if receipt.subtotal is not None and abs(after_discount - receipt.subtotal) > tolerance:
        less = f" minus discount {fmt(receipt.discount)}" if receipt.discount else ""
        messages.append(
            f"Items add up to {fmt(items_sum)}{less}, but the printed subtotal is "
            f"{fmt(receipt.subtotal)} (off by {fmt(abs(receipt.subtotal - after_discount))})"
        )

    subtotal = receipt.subtotal if receipt.subtotal is not None else after_discount
    charges = receipt.tax + receipt.service_charge + receipt.tip
    if receipt.total is not None and abs(subtotal + charges - receipt.total) > tolerance:
        messages.append(
            f"Subtotal {fmt(subtotal)} + tax {fmt(receipt.tax)} + service "
            f"{fmt(receipt.service_charge)} + tip {fmt(receipt.tip)} = {fmt(subtotal + charges)}, "
            f"but the printed total is {fmt(receipt.total)} "
            f"(off by {fmt(abs(receipt.total - subtotal - charges))})"
        )

    computed_total = after_discount + charges
    return Reconciliation(
        ok=not messages,
        items_sum=items_sum,
        expected_subtotal=subtotal,
        computed_total=computed_total,
        printed_total=receipt.total,
        diff=0 if receipt.total is None else receipt.total - computed_total,
        messages=messages,
    )
