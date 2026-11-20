// Who has which item. Pure functions so the Assign and Summary screens stay thin.

import {
  formatMoney,
  largestRemainder,
  type Receipt,
  type ReceiptItem,
  type Shares,
  type SplitInput,
  type SplitResult,
  type Tip,
  split,
} from "@fairsplit/split";

export const CHIP_COLORS = ["red", "blue", "black", "white", "purple", "orange", "pink", "teal"] as const;
export type ChipColor = (typeof CHIP_COLORS)[number];

export interface Person {
  id: string;
  name: string;
  color: ChipColor;
}

export type Assignments = SplitInput["assignments"];

function sharesOf(a: Assignments, itemId: string, people: Person[]): Shares {
  const current = a[itemId];
  if (current === "everyone") return Object.fromEntries(people.map((p) => [p.id, 1]));
  return { ...(current ?? {}) };
}

/** Put the person's chip on the item, or take it off if it is already there. */
export function toggleChip(a: Assignments, itemId: string, personId: string, people: Person[]): Assignments {
  const shares = sharesOf(a, itemId, people);
  if (shares[personId]) delete shares[personId];
  else shares[personId] = 1;
  return setShares(a, itemId, shares);
}

export function setShares(a: Assignments, itemId: string, shares: Shares): Assignments {
  const kept = Object.fromEntries(Object.entries(shares).filter(([, n]) => n > 0));
  const next = { ...a };
  if (Object.keys(kept).length > 0) next[itemId] = kept;
  else delete next[itemId];
  return next;
}

/** Take someone off every dish. A dish only they had goes back to unassigned. */
export function removePerson(a: Assignments, personId: string): Assignments {
  let next = a;
  for (const [itemId, shares] of Object.entries(a)) {
    if (shares === "everyone" || !(personId in shares)) continue;
    const { [personId]: _gone, ...rest } = shares;
    next = setShares(next, itemId, rest);
  }
  return next;
}

export function unassignedItems(receipt: Receipt, a: Assignments): ReceiptItem[] {
  return receipt.items.filter((item) => !(item.id in a));
}

export function splitRestAmongEveryone(a: Assignments, receipt: Receipt): Assignments {
  const next = { ...a };
  for (const item of unassignedItems(receipt, a)) next[item.id] = "everyone";
  return next;
}

/** Each person's share of the items assigned so far, before tax and tip. */
export function itemTotals(receipt: Receipt, people: Person[], a: Assignments): Record<string, number> {
  const totals = Object.fromEntries(people.map((p) => [p.id, 0]));
  for (const item of receipt.items) {
    if (!(item.id in a)) continue;
    const shares = sharesOf(a, item.id, people);
    const parts = largestRemainder(item.total_price, people.map((p) => shares[p.id] ?? 0));
    people.forEach((p, i) => (totals[p.id] = (totals[p.id] ?? 0) + (parts[i] ?? 0)));
  }
  return totals;
}

export function chipsOn(a: Assignments, itemId: string, people: Person[]) {
  const shares = sharesOf(a, itemId, people);
  return people.filter((p) => shares[p.id]).map((person) => ({ person, shares: shares[person.id] ?? 0 }));
}

export function initialsFor(name: string, taken: string[]): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const short = words.slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();
  if (!taken.includes(short)) return short;
  return (words[0] ?? "").slice(0, 2).toUpperCase();
}

/** Initials that stay distinct within the table: "Sam Lee" and "Sara Lin" become SL and SA. */
export function initialsByPerson(people: Person[]): Record<string, string> {
  const taken: string[] = [];
  const out: Record<string, string> = {};
  for (const p of people) {
    const i = initialsFor(p.name, taken);
    taken.push(i);
    out[p.id] = i;
  }
  return out;
}

export function nextColor(people: Person[]): ChipColor {
  const used = new Set(people.map((p) => p.color));
  return CHIP_COLORS.find((c) => !used.has(c)) ?? CHIP_COLORS[people.length % CHIP_COLORS.length]!;
}

export function summaryText(result: Extract<SplitResult, { ok: true }>, receipt: Receipt, people: Person[]): string {
  const money = (n: number) => formatMoney(n, receipt.currency_exponent);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const lines = result.people.map((row) => `${names.get(row.person) ?? row.person}: ${money(row.total)}`);
  return [receipt.merchant, ...lines, `Total: ${money(result.total)}`].filter(Boolean).join("\n");
}

/** The receipt and the chips as the split engine takes them. */
export function splitReceipt(receipt: Receipt, people: Person[], a: Assignments, tip: Tip): SplitResult {
  return split({
    people: people.map((p) => p.id),
    items: receipt.items.map((i) => ({ id: i.id, totalPrice: i.total_price })),
    assignments: a,
    tax: receipt.tax,
    serviceCharge: receipt.service_charge,
    discount: receipt.discount,
    tip,
  });
}
