import type { Receipt } from "@fairsplit/split";
import {
  chipsOn,
  initialsByPerson,
  initialsFor,
  itemTotals,
  nextColor,
  removePerson,
  setShares,
  splitRestAmongEveryone,
  summaryText,
  toggleChip,
  unassignedItems,
  type Person,
} from "./assign";
import { split } from "@fairsplit/split";

const people: Person[] = [
  { id: "a", name: "Alex Kim", color: "red" },
  { id: "b", name: "Bo", color: "blue" },
  { id: "c", name: "Cy", color: "purple" },
];

const receipt: Receipt = {
  merchant: "Tous les Jours",
  currency: "USD",
  currency_exponent: 2,
  items: [
    { id: "i1", name: "Egg tart", quantity: 1, unit_price: 1300, total_price: 1300 },
    { id: "i2", name: "Choco pastry", quantity: 2, unit_price: 1200, total_price: 2400 },
    { id: "i3", name: "Redbean bread", quantity: 1, unit_price: 900, total_price: 900 },
  ],
  subtotal: null,
  tax: 0,
  service_charge: 0,
  tip: 0,
  discount: 0,
  total: 4600,
};

describe("toggleChip", () => {
  it("adds and removes a person's chip", () => {
    const one = toggleChip({}, "i1", "a", people);
    expect(one).toEqual({ i1: { a: 1 } });
    const two = toggleChip(one, "i1", "b", people);
    expect(two).toEqual({ i1: { a: 1, b: 1 } });
    expect(toggleChip(toggleChip(two, "i1", "a", people), "i1", "b", people)).toEqual({});
  });

  it("turns an everyone item into explicit chips before removing one", () => {
    expect(toggleChip({ i1: "everyone" }, "i1", "b", people)).toEqual({ i1: { a: 1, c: 1 } });
  });
});

describe("setShares", () => {
  it("drops zero shares and clears an item with none", () => {
    expect(setShares({}, "i2", { a: 2, b: 1, c: 0 })).toEqual({ i2: { a: 2, b: 1 } });
    expect(setShares({ i2: { a: 1 } }, "i2", { a: 0 })).toEqual({});
  });
});

describe("unassigned items", () => {
  it("lists them and can hand them to everyone", () => {
    const assigned = { i1: { a: 1 } };
    expect(unassignedItems(receipt, assigned).map((i) => i.id)).toEqual(["i2", "i3"]);
    expect(splitRestAmongEveryone(assigned, receipt)).toEqual({
      i1: { a: 1 },
      i2: "everyone",
      i3: "everyone",
    });
  });
});

describe("itemTotals", () => {
  it("is each person's share of the items assigned so far", () => {
    const totals = itemTotals(receipt, people, { i1: { a: 1 }, i2: { a: 1, b: 1 } });
    expect(totals).toEqual({ a: 2500, b: 1200, c: 0 });
  });
});

describe("chipsOn", () => {
  it("lists the people on an item with their shares", () => {
    expect(chipsOn({ i2: { b: 2, a: 1 } }, "i2", people).map((c) => [c.person.id, c.shares])).toEqual([
      ["a", 1],
      ["b", 2],
    ]);
    expect(chipsOn({ i2: "everyone" }, "i2", people)).toHaveLength(3);
  });
});

describe("people", () => {
  it("makes initials and picks an unused colour", () => {
    expect(initialsFor("Alex Kim", [])).toBe("AK");
    expect(initialsFor("bo", [])).toBe("B");
    expect(initialsFor("Bea", ["B"])).toBe("BE");
    expect(nextColor(people)).toBe("black");
  });
});

describe("summaryText", () => {
  it("lists each person's amount and the total", () => {
    const result = split({
      people: ["a", "b", "c"],
      items: receipt.items.map((i) => ({ id: i.id, totalPrice: i.total_price })),
      assignments: { i1: { a: 1 }, i2: { a: 1, b: 1 }, i3: "everyone" },
      tax: 0,
      serviceCharge: 0,
      discount: 0,
      tip: { kind: "fixed", amount: 0 },
    });
    if (!result.ok) throw new Error("unassigned");
    expect(summaryText(result, receipt, people)).toBe(
      "Tous les Jours\nAlex Kim: 28.00\nBo: 15.00\nCy: 3.00\nTotal: 46.00",
    );
  });
});

describe("removePerson", () => {
  it("takes their chips off and leaves a dish nobody else had unassigned", () => {
    let a = toggleChip({}, "i1", "a", people);
    a = toggleChip(a, "i2", "a", people);
    a = toggleChip(a, "i2", "b", people);
    a = splitRestAmongEveryone(a, receipt);
    const left = removePerson(a, "a");
    expect(left.i1).toBeUndefined();
    expect(left.i2).toEqual({ b: 1 });
    expect(left.i3).toBe("everyone");
  });
});

describe("initialsByPerson", () => {
  it("keeps initials distinct at one table", () => {
    const table: Person[] = [
      { id: "1", name: "Sam Lee", color: "red" },
      { id: "2", name: "Sara Lin", color: "blue" },
    ];
    expect(initialsByPerson(table)).toEqual({ "1": "SL", "2": "SA" });
  });
});
