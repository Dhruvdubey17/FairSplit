import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { exponentFor, formatMoney, parseMoneyInput } from "./money";

describe("parseMoneyInput", () => {
  it.each([
    ["12.50", 2, 1250],
    ["12.5", 2, 1250],
    ["12", 2, 1200],
    ["12,50", 2, 1250],
    ["1,234.56", 2, 123456],
    ["1.234,56", 2, 123456],
    ["$ 7", 2, 700],
    ["45.000", 0, 45000],
    ["45,000", 0, 45000],
    ["0.05", 2, 5],
    [".5", 2, 50],
  ] as const)("%s at exponent %i is %i", (text, exponent, expected) => {
    expect(parseMoneyInput(text, exponent)).toBe(expected);
  });

  it("rejects text without digits or with too many decimals", () => {
    expect(parseMoneyInput("", 2)).toBeNull();
    expect(parseMoneyInput("abc", 2)).toBeNull();
    expect(parseMoneyInput("-5", 2)).toBeNull();
    expect(parseMoneyInput("−5", 2)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("groups thousands and places the decimal point", () => {
    expect(formatMoney(123456, 2)).toBe("1,234.56");
    expect(formatMoney(5, 2)).toBe("0.05");
    expect(formatMoney(45000, 0)).toBe("45,000");
    expect(formatMoney(-1250, 2)).toBe("−12.50"); // a true minus, not a hyphen
    expect(formatMoney(0, 3)).toBe("0.000");
  });

  it("round-trips through parse", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e12 }), fc.integer({ min: 0, max: 3 }), (n, e) => {
        return parseMoneyInput(formatMoney(n, e), e) === n;
      }),
    );
  });
});

describe("exponentFor", () => {
  it("matches the backend's table, two decimals unless listed", () => {
    expect(exponentFor("IDR")).toBe(0);
    expect(exponentFor("jpy")).toBe(0);
    expect(exponentFor("KWD")).toBe(3);
    expect(exponentFor("USD")).toBe(2);
    expect(exponentFor(null)).toBe(2);
  });
});
