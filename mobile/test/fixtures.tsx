import type { Receipt } from "@fairsplit/split";
import type { ReactNode } from "react";
import type { Person } from "../lib/assign";
import { SplitProvider, type Draft } from "../lib/state";

export const people: Person[] = [
  { id: "a", name: "Alex Kim", color: "red" },
  { id: "b", name: "Bo", color: "blue" },
];

// Items as in the CORD reply used by backend/tests/test_app.py. The tax is made up for these tests.
export const receipt: Receipt = {
  merchant: "Tous les Jours",
  currency: "IDR",
  currency_exponent: 0,
  items: [
    { id: "i1", name: "Egg tart", quantity: 1, unit_price: 13000, total_price: 13000 },
    { id: "i2", name: "Choco pastry", quantity: 2, unit_price: 12000, total_price: 24000 },
    { id: "i3", name: "Redbean bread", quantity: 1, unit_price: 9000, total_price: 9000 },
  ],
  subtotal: null,
  tax: 4600,
  service_charge: 0,
  tip: 0,
  discount: 0,
  total: 50600,
};

export function withDraft(draft: Partial<Draft>) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <SplitProvider initial={{ receipt, people, ...draft }}>{children}</SplitProvider>;
  };
}
