import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { largestRemainder, split, tipAmount, type SplitInput } from "./index";

const base = (over: Partial<SplitInput>): SplitInput => ({
  people: ["a", "b"],
  items: [],
  assignments: {},
  tax: 0,
  serviceCharge: 0,
  discount: 0,
  tip: { kind: "receipt", amount: 0 },
  ...over,
});

const totals = (input: SplitInput) => {
  const result = split(input);
  if (!result.ok) throw new Error(`unassigned: ${result.unassigned.join(",")}`);
  return Object.fromEntries(result.people.map((p) => [p.person, p.total]));
};

describe("largestRemainder", () => {
  it("splits evenly when it divides", () => {
    expect(largestRemainder(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it("gives leftover cents to the largest remainders, earlier person first on ties", () => {
    expect(largestRemainder(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(largestRemainder(10, [1, 2])).toEqual([3, 7]);
  });

  it("splits evenly when every weight is zero", () => {
    expect(largestRemainder(5, [0, 0])).toEqual([3, 2]);
  });

  it("gives nothing to a zero weight", () => {
    expect(largestRemainder(7, [0, 3])).toEqual([0, 7]);
  });
});

describe("tipAmount", () => {
  it("takes a percentage of the pre-tax subtotal, rounding half up", () => {
    expect(tipAmount({ kind: "percent", percent: 18 }, 4250)).toBe(765);
    expect(tipAmount({ kind: "percent", percent: 15 }, 1010)).toBe(152); // 151.5
    expect(tipAmount({ kind: "percent", percent: 12.5 }, 1000)).toBe(125);
  });

  it("uses a fixed or printed amount as is", () => {
    expect(tipAmount({ kind: "fixed", amount: 500 }, 4250)).toBe(500);
    expect(tipAmount({ kind: "receipt", amount: 320 }, 4250)).toBe(320);
  });
});

describe("split", () => {
  it("charges each person for their own items", () => {
    const input = base({
      items: [
        { id: "burger", totalPrice: 1200 },
        { id: "salad", totalPrice: 800 },
      ],
      assignments: { burger: { a: 1 }, salad: { b: 1 } },
    });
    expect(totals(input)).toEqual({ a: 1200, b: 800 });
  });

  it("splits a shared item by shares", () => {
    const input = base({
      items: [{ id: "pizza", totalPrice: 1500 }],
      assignments: { pizza: { a: 2, b: 1 } },
    });
    expect(totals(input)).toEqual({ a: 1000, b: 500 });
  });

  it("splits an everyone item across all people", () => {
    const input = base({
      people: ["a", "b", "c"],
      items: [{ id: "nachos", totalPrice: 1000 }],
      assignments: { nachos: "everyone" },
    });
    expect(totals(input)).toEqual({ a: 334, b: 333, c: 333 });
  });

  it("splits tax, service charge and tip in proportion to item subtotals", () => {
    const input = base({
      items: [
        { id: "steak", totalPrice: 3000 },
        { id: "soup", totalPrice: 1000 },
      ],
      assignments: { steak: { a: 1 }, soup: { b: 1 } },
      tax: 400,
      serviceCharge: 200,
      tip: { kind: "fixed", amount: 800 },
    });
    const result = split(input);
    if (!result.ok) throw new Error("unassigned");
    expect(result.people).toEqual([
      { person: "a", items: 3000, tax: 300, serviceCharge: 150, tip: 600, discount: 0, total: 4050 },
      { person: "b", items: 1000, tax: 100, serviceCharge: 50, tip: 200, discount: 0, total: 1350 },
    ]);
    expect(result.total).toBe(5400);
  });

  it("takes discounts off in proportion and works with zero tax", () => {
    const input = base({
      items: [
        { id: "x", totalPrice: 3000 },
        { id: "y", totalPrice: 1000 },
      ],
      assignments: { x: { a: 1 }, y: { b: 1 } },
      discount: 1000,
    });
    expect(totals(input)).toEqual({ a: 2250, b: 750 });
  });

  it("bases a percentage tip on the subtotal after discount", () => {
    const input = base({
      items: [{ id: "x", totalPrice: 2000 }],
      assignments: { x: "everyone" },
      discount: 1000,
      tip: { kind: "percent", percent: 20 },
    });
    expect(split(input)).toMatchObject({ ok: true, total: 1200 });
  });

  it("splits extras evenly when nobody has items", () => {
    const input = base({
      items: [{ id: "water", totalPrice: 0 }],
      assignments: { water: "everyone" },
      tax: 11,
    });
    expect(totals(input)).toEqual({ a: 6, b: 5 });
  });

  it("blocks until every item is assigned", () => {
    const input = base({
      items: [
        { id: "x", totalPrice: 100 },
        { id: "y", totalPrice: 100 },
        { id: "z", totalPrice: 100 },
      ],
      assignments: { x: { a: 1 }, y: {} },
    });
    expect(split(input)).toEqual({ ok: false, unassigned: ["y", "z"] });
  });

  it("rejects bad input", () => {
    const item = [{ id: "x", totalPrice: 100 }];
    expect(() => split(base({ people: [] }))).toThrow(/person/);
    expect(() => split(base({ items: [{ id: "x", totalPrice: 1.5 }] }))).toThrow(/integer/);
    expect(() => split(base({ items: item, assignments: { x: { a: 0 } } }))).toThrow(/share/);
    expect(() => split(base({ items: item, assignments: { x: { zed: 1 } } }))).toThrow(/zed/);
    expect(() => split(base({ items: item, assignments: { x: "everyone" }, discount: 101 }))).toThrow(
      /discount/,
    );
  });
});

describe("split properties", () => {
  const receipt = fc
    .record({
      people: fc.integer({ min: 1, max: 8 }),
      prices: fc.array(fc.integer({ min: 0, max: 5_000_000 }), { minLength: 1, maxLength: 25 }),
      tax: fc.integer({ min: 0, max: 500_000 }),
      serviceCharge: fc.integer({ min: 0, max: 500_000 }),
      tip: fc.oneof(
        fc.record({ kind: fc.constant("fixed" as const), amount: fc.integer({ min: 0, max: 500_000 }) }),
        fc.record({ kind: fc.constant("percent" as const), percent: fc.integer({ min: 0, max: 3000 }).map((p) => p / 100) }),
      ),
      discountPermille: fc.integer({ min: 0, max: 1000 }),
      seed: fc.array(fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 8, maxLength: 8 }), {
        minLength: 25,
        maxLength: 25,
      }),
    })
    .map(({ people, prices, tax, serviceCharge, tip, discountPermille, seed }): SplitInput => {
      const ids = Array.from({ length: people }, (_, i) => `p${i}`);
      const items = prices.map((totalPrice, i) => ({ id: `i${i}`, totalPrice }));
      const assignments: SplitInput["assignments"] = {};
      items.forEach((item, i) => {
        const shares = Object.fromEntries(
          ids.flatMap((id, j) => ((seed[i]?.[j] ?? 0) > 0 ? [[id, seed[i]?.[j] ?? 1]] : [])),
        );
        assignments[item.id] = Object.keys(shares).length > 0 ? shares : "everyone";
      });
      const itemsSum = prices.reduce((s, p) => s + p, 0);
      const discount = Math.floor((itemsSum * discountPermille) / 1000);
      return { people: ids, items, assignments, tax, serviceCharge, discount, tip };
    });

  it("always adds up exactly to the total, never negative", () => {
    fc.assert(
      fc.property(receipt, (input) => {
        const result = split(input);
        if (!result.ok) return false;
        const sum = result.people.reduce((s, p) => s + p.total, 0);
        const itemsSum = input.items.reduce((s, i) => s + i.totalPrice, 0);
        const tip = tipAmount(input.tip, itemsSum - input.discount);
        const expected = itemsSum - input.discount + input.tax + input.serviceCharge + tip;
        return (
          sum === expected &&
          result.total === expected &&
          result.people.every(
            (p) => p.total >= 0 && p.items - p.discount >= 0 && p.total === p.items + p.tax + p.serviceCharge + p.tip - p.discount,
          )
        );
      }),
      { numRuns: 2000 },
    );
  });

  it("is deterministic", () => {
    fc.assert(fc.property(receipt, (input) => JSON.stringify(split(input)) === JSON.stringify(split(input))));
  });

  it("keeps each person's items within one cent per item of their exact share", () => {
    fc.assert(
      fc.property(receipt, (input) => {
        const result = split(input);
        if (!result.ok) return false;
        // Floats are fine here: this is the test's reference value, not money the app stores.
        return result.people.every(
          (p) => Math.abs(p.items - exactItems(input, p.person)) < input.items.length + 1e-6,
        );
      }),
    );
  });
});

function exactItems(input: SplitInput, person: string): number {
  let sum = 0;
  for (const item of input.items) {
    const a = input.assignments[item.id];
    const shares = a === "everyone" ? Object.fromEntries(input.people.map((p) => [p, 1])) : (a ?? {});
    const total = Object.values(shares).reduce((s, n) => s + n, 0);
    sum += (item.totalPrice * (shares[person] ?? 0)) / total;
  }
  return sum;
}
