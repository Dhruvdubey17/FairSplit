import { describe, expect, it } from "vitest";
import cases from "../../../backend/tests/fixtures/reconcile_cases.json";
import { reconcile, type Receipt } from "./reconcile";

const receipt = (over: Partial<Receipt>): Receipt => ({
  merchant: null,
  currency: "USD",
  currency_exponent: 2,
  items: [],
  subtotal: null,
  tax: 0,
  service_charge: 0,
  tip: 0,
  discount: 0,
  total: null,
  ...over,
});

const item = (name: string, total: number, quantity = 1, unit?: number) => ({
  id: name,
  name,
  quantity,
  unit_price: unit ?? Math.floor(total / quantity),
  total_price: total,
});

// Same cases as backend/tests/test_reconcile.py, so the app and the server agree.
describe("reconcile", () => {
  it("passes a receipt that adds up", () => {
    const r = reconcile(
      receipt({ items: [item("Burger", 1200), item("Fries", 400)], subtotal: 1600, tax: 128, tip: 300, total: 2028 }),
    );
    expect(r).toEqual({
      ok: true,
      items_sum: 1600,
      expected_subtotal: 1600,
      computed_total: 2028,
      printed_total: 2028,
      diff: 0,
      messages: [],
    });
  });

  it("uses the items when no subtotal is printed and handles discounts", () => {
    expect(reconcile(receipt({ items: [item("Burger", 1200)], tax: 100, total: 1300 })).ok).toBe(true);
    expect(reconcile(receipt({ items: [item("Pasta", 2000)], discount: 500, subtotal: 1500, total: 1500 })).ok).toBe(
      true,
    );
  });

  it("names a line whose quantity times price is off", () => {
    const r = reconcile(receipt({ items: [item("Beer", 1500, 2, 700)], total: 1500 }));
    expect(r.messages).toEqual(['Line 1 "Beer": 2 x 7.00 = 14.00, but the line total is 15.00']);
  });

  it("explains subtotal and total gaps", () => {
    const sub = reconcile(receipt({ items: [item("A", 1000), item("B", 500)], subtotal: 1800, total: 1800 }));
    expect(sub.messages).toContain("Items add up to 15.00, but the printed subtotal is 18.00 (off by 3.00)");
    expect(sub.diff).toBe(300);
    const tot = reconcile(receipt({ items: [item("A", 1000)], subtotal: 1000, tax: 80, service_charge: 100, total: 1250 }));
    expect(tot.messages).toEqual([
      "Subtotal 10.00 + tax 0.80 + service 1.00 + tip 0.00 = 11.80, but the printed total is 12.50 (off by 0.70)",
    ]);
  });

  it("allows one unit per line, capped at five", () => {
    const ten = Array.from({ length: 10 }, (_, i) => item(String(i), 100));
    expect(reconcile(receipt({ items: ten, total: 1005 })).ok).toBe(true);
    expect(reconcile(receipt({ items: ten, total: 1006 })).ok).toBe(false);
  });
});

// The server runs the same rules (backend/fairsplit/reconcile.py) against this same file.
describe("shared cases", () => {
  it.each(cases)("$name", (c) => {
    const items = c.receipt.items.map((i) => ({ id: i.name, ...i }));
    const r = reconcile(receipt({ ...c.receipt, items }));
    expect([r.ok, r.diff, r.messages.length]).toEqual([c.ok, c.diff, c.messages]);
  });
});
