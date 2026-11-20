// Talks to the FairSplit backend on the same Wi-Fi. Only the receipt photo and anonymous
// counts leave the phone; names never do.

import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { Receipt } from "@fairsplit/split";
import type { Photo } from "./state";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "";
const LONG_EDGE = 1600; // enough for OCR, small enough to upload fast
const PARSE_TIMEOUT_MS = 120_000;

export interface Parsed {
  receipt: Receipt;
  warnings: string[];
}

export type ParseFailure = "setup" | "network" | "timeout" | "server";

export class ParseError extends Error {
  constructor(
    message: string,
    readonly kind: ParseFailure = "server",
  ) {
    super(message);
  }
}

/** Shrink the photo to a 1600 px JPEG, the size the backend's OCR was measured on. */
export async function shrink(photo: Photo): Promise<string> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > LONG_EDGE) {
    context.resize(photo.width >= photo.height ? { width: LONG_EDGE } : { height: LONG_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}

export async function parseReceipt(photo: Photo, currency: string | null): Promise<Parsed> {
  if (!API_URL) throw new ParseError("The app has no server address. Set EXPO_PUBLIC_API_URL in mobile/.env.", "setup");
  const body = new FormData();
  // React Native's FormData takes a file as { uri, name, type }.
  body.append("image", { uri: await shrink(photo), name: "receipt.jpg", type: "image/jpeg" } as unknown as Blob);
  if (currency) body.append("currency", currency);

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PARSE_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/receipts/parse`, { method: "POST", body, signal: abort.signal });
  } catch {
    throw abort.signal.aborted
      ? new ParseError("Reading the receipt took over two minutes, so it was stopped.", "timeout")
      : new ParseError(`Check the phone is on the same Wi-Fi as the server at ${API_URL}.`, "network");
  } finally {
    clearTimeout(timer);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail;
    throw new ParseError(typeof detail === "string" ? detail : `The server answered ${response.status}.`);
  }
  return toParsed(data);
}

/** The server is ours, but its reply still gets checked before the screens trust it. */
export function toParsed(data: unknown): Parsed {
  const r = data as Partial<Receipt & { warnings: string[] }> | null;
  if (!r || !Array.isArray(r.items) || typeof r.currency !== "string") {
    throw new ParseError("The server sent a reply the app doesn’t understand.");
  }
  const receipt: Receipt = {
    merchant: r.merchant ?? null,
    currency: r.currency,
    currency_exponent: r.currency_exponent ?? 2,
    items: r.items,
    subtotal: r.subtotal ?? null,
    tax: r.tax ?? 0,
    service_charge: r.service_charge ?? 0,
    tip: r.tip ?? 0,
    discount: r.discount ?? 0,
    total: r.total ?? null,
  };
  return { receipt, warnings: Array.isArray(r.warnings) ? r.warnings : [] };
}

export interface SplitEvent {
  session_id: string;
  group_size: number;
  num_items: number;
  photo_to_split_ms: number;
  reconciliation_ok: boolean;
}

/** Fire and forget: a lost count must never get in the way of the split. */
export function sendEvent(event: SplitEvent): void {
  if (!API_URL) return;
  fetch(`${API_URL}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
  }).catch(() => undefined);
}
