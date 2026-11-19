// Amounts typed by a person, to and from integer minor units. String math only, no floats.

/** Parse "12.50", "12,5" or "1.234,56". Returns null for text that is not a positive amount. */
export function parseMoneyInput(text: string, exponent: number): number | null {
  if (text.includes("-")) return null;
  const cleaned = text.replace(/[^\d.,]/g, "");
  if (!/\d/.test(cleaned)) return null;
  let whole = cleaned;
  let fraction = "";
  const last = Math.max(cleaned.lastIndexOf("."), cleaned.lastIndexOf(","));
  if (last !== -1) {
    const tail = cleaned.slice(last + 1);
    // With no minor unit, or exactly three digits after it, the separator groups thousands.
    if (exponent > 0 && tail.length > 0 && tail.length <= exponent) {
      whole = cleaned.slice(0, last);
      fraction = tail;
    }
  }
  const digits = (whole.replace(/\D/g, "") || "0") + fraction.padEnd(exponent, "0");
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/** 123456 at exponent 2 is "1,234.56". */
export function formatMoney(minor: number, exponent: number): string {
  const sign = minor < 0 ? "-" : "";
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const whole = digits.slice(0, digits.length - exponent).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return exponent > 0 ? `${sign}${whole}.${digits.slice(-exponent)}` : `${sign}${whole}`;
}
