// Splits a receipt between people. All amounts are integer minor units (cents, or whole rupiah).

export type Shares = Record<string, number>;

export type Tip =
  | { kind: "receipt"; amount: number }
  | { kind: "percent"; percent: number }
  | { kind: "fixed"; amount: number };

export interface SplitInput {
  people: string[];
  items: { id: string; totalPrice: number }[];
  /** Item id to shares per person, or "everyone" for an even split across all people. */
  assignments: Record<string, Shares | "everyone">;
  tax: number;
  serviceCharge: number;
  discount: number;
  tip: Tip;
}

export interface PersonTotal {
  person: string;
  items: number;
  tax: number;
  serviceCharge: number;
  tip: number;
  discount: number;
  total: number;
}

export type SplitResult =
  | { ok: true; people: PersonTotal[]; total: number }
  | { ok: false; unassigned: string[] };

/**
 * Splits `total` in proportion to integer `weights` so the parts add up exactly to `total`.
 * Each part gets the floor of its exact share, then the leftover units go to the largest
 * fractional remainders, earlier index first on ties. All zero weights means an even split.
 */
export function largestRemainder(total: number, weights: number[]): number[] {
  const w = weights.every((x) => x === 0) ? weights.map(() => 1n) : weights.map(BigInt);
  const sum = w.reduce((s, x) => s + x, 0n);
  const t = BigInt(total);
  const parts = w.map((x) => (t * x) / sum);
  let leftover = t - parts.reduce((s, x) => s + x, 0n);
  const order = w
    .map((x, i) => ({ i, rem: (t * x) % sum }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  for (const { i } of order) {
    if (leftover === 0n) break;
    parts[i] = (parts[i] ?? 0n) + 1n;
    leftover -= 1n;
  }
  return parts.map(Number);
}

/** Tip in minor units. A percentage applies to the pre-tax subtotal and rounds half up. */
export function tipAmount(tip: Tip, preTaxSubtotal: number): number {
  if (tip.kind !== "percent") return tip.amount;
  // Basis points keep the math in integers, so 12.5% is exact.
  const bp = BigInt(Math.round(tip.percent * 100));
  return Number((BigInt(preTaxSubtotal) * bp + 5000n) / 10000n);
}

export function split(input: SplitInput): SplitResult {
  validate(input);
  const { people, items, assignments } = input;
  const unassigned = items
    .filter((item) => {
      const a = assignments[item.id];
      return a === undefined || (a !== "everyone" && Object.keys(a).length === 0);
    })
    .map((item) => item.id);
  if (unassigned.length > 0) return { ok: false, unassigned };

  const itemTotals = people.map(() => 0);
  for (const item of items) {
    const a = assignments[item.id] ?? "everyone";
    const weights = people.map((p) => (a === "everyone" ? 1 : (a[p] ?? 0)));
    largestRemainder(item.totalPrice, weights).forEach((part, i) => {
      itemTotals[i] = (itemTotals[i] ?? 0) + part;
    });
  }

  const itemsSum = itemTotals.reduce((s, x) => s + x, 0);
  const tipTotal = tipAmount(input.tip, itemsSum - input.discount);
  const byItems = (amount: number) => largestRemainder(amount, itemTotals);
  const tax = byItems(input.tax);
  const service = byItems(input.serviceCharge);
  const tip = byItems(tipTotal);
  const discount = byItems(input.discount);

  const result = people.map((person, i) => {
    const row = {
      person,
      items: itemTotals[i] ?? 0,
      tax: tax[i] ?? 0,
      serviceCharge: service[i] ?? 0,
      tip: tip[i] ?? 0,
      discount: discount[i] ?? 0,
    };
    return { ...row, total: row.items + row.tax + row.serviceCharge + row.tip - row.discount };
  });
  const total = itemsSum - input.discount + input.tax + input.serviceCharge + tipTotal;
  return { ok: true, people: result, total };
}

function validate(input: SplitInput): void {
  if (input.people.length === 0) throw new Error("A split needs at least one person");
  if (new Set(input.people).size !== input.people.length) throw new Error("People must be unique");
  const amount = (name: string, value: number) => {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${name} must be a non-negative integer amount, got ${value}`);
    }
  };
  input.items.forEach((item) => amount(`Price of ${item.id}`, item.totalPrice));
  amount("Tax", input.tax);
  amount("Service charge", input.serviceCharge);
  amount("Discount", input.discount);
  if (input.tip.kind === "percent") {
    if (!(input.tip.percent >= 0 && input.tip.percent <= 100)) {
      throw new Error(`Tip percent must be between 0 and 100, got ${input.tip.percent}`);
    }
  } else {
    amount("Tip", input.tip.amount);
  }
  const known = new Set(input.people);
  for (const [itemId, a] of Object.entries(input.assignments)) {
    if (a === "everyone") continue;
    for (const [person, shares] of Object.entries(a)) {
      if (!known.has(person)) throw new Error(`Item ${itemId} is assigned to unknown person ${person}`);
      if (!Number.isSafeInteger(shares) || shares < 1) {
        throw new Error(`Item ${itemId} has share ${shares} for ${person}; shares are whole numbers from 1`);
      }
    }
  }
  const itemsSum = input.items.reduce((s, i) => s + i.totalPrice, 0);
  if (input.discount > itemsSum) {
    throw new Error(`The discount (${input.discount}) is larger than the items (${itemsSum})`);
  }
}

export { exponentFor, formatMoney, parseMoneyInput } from "./money";
export { reconcile, type Receipt, type ReceiptItem, type Reconciliation } from "./reconcile";
