import { exponentFor, type Receipt, type ReceiptItem } from "@fairsplit/split";
import { randomUUID } from "expo-crypto";

/** A blank receipt for typing the lines in by hand, in the phone's currency. */
export function emptyReceipt(currency: string | null): Receipt {
  const code = currency ?? "USD";
  return {
    merchant: null,
    currency: code,
    currency_exponent: exponentFor(code),
    items: [],
    subtotal: null,
    tax: 0,
    service_charge: 0,
    tip: 0,
    discount: 0,
    total: null,
  };
}

export function newItem(): ReceiptItem {
  return { id: randomUUID(), name: "", quantity: 1, unit_price: 0, total_price: 0 };
}

/** Editing the line total keeps quantity and makes the unit price follow, rounded half up. */
export function withLineTotal(item: ReceiptItem, total: number): ReceiptItem {
  return { ...item, total_price: total, unit_price: Math.round(total / item.quantity) };
}

export function withQuantity(item: ReceiptItem, quantity: number): ReceiptItem {
  const q = Math.max(1, Math.floor(quantity) || 1);
  return { ...item, quantity: q, unit_price: Math.round(item.total_price / q) };
}
