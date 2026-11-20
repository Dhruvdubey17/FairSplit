// One split in progress, shared by every screen from capture to summary.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Receipt, Tip } from "@fairsplit/split";
import { randomUUID } from "expo-crypto";
import type { Assignments, Person } from "./assign";

export interface Photo {
  uri: string;
  width: number;
  height: number;
}

export interface Draft {
  /** One id per split, so saving it and counting it happen once however often Summary opens. */
  id: string;
  photo: Photo | null;
  /** When the photo was taken, so the summary can report photo-to-split time. */
  startedAt: number | null;
  receipt: Receipt | null;
  /** Notes from the reading, for example a line that had no price. */
  warnings: string[];
  /** The person saw the receipt does not add up and chose to split it anyway. */
  acceptedDifference: boolean;
  people: Person[];
  assignments: Assignments;
  tip: Tip;
}

const EMPTY: Draft = {
  id: "",
  photo: null,
  startedAt: null,
  receipt: null,
  warnings: [],
  acceptedDifference: false,
  people: [],
  assignments: {},
  tip: { kind: "receipt", amount: 0 },
};

interface SplitState {
  draft: Draft;
  update: (change: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void;
  /** Start over with a new photo. People stay, since the same friends often split again. */
  start: (photo: Photo | null) => void;
}

const Context = createContext<SplitState | null>(null);

/** `initial` lets a test open any screen mid-split. */
export function SplitProvider({ children, initial }: { children: ReactNode; initial?: Partial<Draft> }) {
  const [draft, setDraft] = useState<Draft>({ ...EMPTY, ...initial });
  const update = useCallback<SplitState["update"]>((change) => {
    setDraft((d) => ({ ...d, ...(typeof change === "function" ? change(d) : change) }));
  }, []);
  const start = useCallback((photo: Photo | null) => {
    setDraft((d) => ({ ...EMPTY, id: randomUUID(), people: d.people, photo, startedAt: Date.now() }));
  }, []);
  const value = useMemo(() => ({ draft, update, start }), [draft, update, start]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSplit(): SplitState {
  const state = useContext(Context);
  if (!state) throw new Error("useSplit needs a SplitProvider above it");
  return state;
}
