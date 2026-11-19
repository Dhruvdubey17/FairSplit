// The backend's reconciliation rules (backend/fairsplit/reconcile.py), run on the phone so the
// banner updates while someone edits lines, even offline.

import { formatMoney } from "./money";

export interface ReceiptItem {
  id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

/** The receipt as the backend sends it. All amounts are integer minor units. */
export interface Receipt {
  merchant: string | null;
  currency: string;
  currency_exponent: number;
  items: ReceiptItem[];
  subtotal: number | null;
  tax: number;
  service_charge: number;
  tip: number;
  discount: number;
  total: number | null;
}

export interface Reconciliation {
  ok: boolean;
  items_sum: number;
  expected_subtotal: number;
  computed_total: number;
  printed_total: number | null;
  diff: number;
  messages: string[];
}

export function reconcile(receipt: Receipt): Reconciliation {
  const fmt = (minor: number) => formatMoney(minor, receipt.currency_exponent).replace(/,/g, "");
  const messages: string[] = [];
  receipt.items.forEach((item, i) => {
    const line = item.quantity * item.unit_price;
    // A unit price worked out from the line total is off by up to half a unit per item.
    if (Math.abs(line - item.total_price) > Math.max(1, Math.floor(item.quantity / 2))) {
      messages.push(
        `Line ${i + 1} "${item.name}": ${item.quantity} x ${fmt(item.unit_price)} = ${fmt(line)}, ` +
          `but the line total is ${fmt(item.total_price)}`,
      );
    }
  });

  const tolerance = Math.min(Math.max(receipt.items.length, 1), 5);
  const itemsSum = receipt.items.reduce((s, i) => s + i.total_price, 0);
  const afterDiscount = itemsSum - receipt.discount;
  if (receipt.subtotal !== null && Math.abs(afterDiscount - receipt.subtotal) > tolerance) {
    const less = receipt.discount ? ` minus discount ${fmt(receipt.discount)}` : "";
    messages.push(
      `Items add up to ${fmt(itemsSum)}${less}, but the printed subtotal is ${fmt(receipt.subtotal)} ` +
        `(off by ${fmt(Math.abs(receipt.subtotal - afterDiscount))})`,
    );
  }

  const subtotal = receipt.subtotal ?? afterDiscount;
  const charges = receipt.tax + receipt.service_charge + receipt.tip;
  if (receipt.total !== null && Math.abs(subtotal + charges - receipt.total) > tolerance) {
    messages.push(
      `Subtotal ${fmt(subtotal)} + tax ${fmt(receipt.tax)} + service ${fmt(receipt.service_charge)} + ` +
        `tip ${fmt(receipt.tip)} = ${fmt(subtotal + charges)}, but the printed total is ` +
        `${fmt(receipt.total)} (off by ${fmt(Math.abs(receipt.total - subtotal - charges))})`,
    );
  }

  const computedTotal = afterDiscount + charges;
  return {
    ok: messages.length === 0,
    items_sum: itemsSum,
    expected_subtotal: subtotal,
    computed_total: computedTotal,
    printed_total: receipt.total,
    diff: receipt.total === null ? 0 : receipt.total - computedTotal,
    messages,
  };
}
