// What the phone remembers between dinners. Stays on the phone.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import type { ChipColor } from "./assign";

const RECENT_KEY = "fairsplit.recent";
const GROUPS_KEY = "fairsplit.groups";
const KEEP = 20;

export interface RecentSplit {
  id: string;
  at: number;
  merchant: string | null;
  currency: string;
  currencyExponent: number;
  total: number;
  people: { name: string; color: ChipColor; owes: number }[];
}

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback; // a broken entry should cost the history, not the app
  }
}

export function loadRecent(): Promise<RecentSplit[]> {
  return read<RecentSplit[]>(RECENT_KEY, []);
}

export async function saveRecent(split: RecentSplit): Promise<void> {
  const kept = (await loadRecent()).filter((s) => s.id !== split.id);
  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify([split, ...kept].slice(0, KEEP)));
}

/**
 * A random id per group of people, so the server can count distinct groups without names.
 * The same names in any order are the same group.
 */
export async function sessionIdFor(names: string[]): Promise<string> {
  const key = names.map((n) => n.trim().toLowerCase()).sort().join("\n");
  const groups = await read<Record<string, string>>(GROUPS_KEY, {});
  const known = groups[key];
  if (known) return known;
  const id = randomUUID();
  await AsyncStorage.setItem(GROUPS_KEY, JSON.stringify({ ...groups, [key]: id }));
  return id;
}
