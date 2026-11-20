// Every colour, size and face in the app comes from here.

import type { TextStyle } from "react-native";
import type { ChipColor } from "./assign";

export const color = {
  ground: "#0E241D", // felt, dark enough for a dim restaurant
  raised: "#15342A",
  sunken: "#0A1C16",
  rule: "#2B5244",
  text: "#F2EDE1",
  muted: "#A8C1B6",
  faint: "#7FA090",
  brass: "#E9B44C",
  brassPressed: "#D29F3A",
  onBrass: "#1A1408",
  lit: "rgba(233, 180, 76, 0.16)",
  alert: "#FF7A62",
  alertBg: "#4A1F17",
  ok: "#7FD8A6",
  okBg: "#173F2E",
  scrim: "rgba(5, 14, 11, 0.72)",
  viewfinder: "#000000", // behind the camera preview while it starts
} as const;

// Clay chip colours. The edge ring keeps the dark chips visible on felt.
export const chip: Record<ChipColor, { fill: string; ink: string }> = {
  red: { fill: "#D6402B", ink: "#FFFFFF" },
  blue: { fill: "#2B66CF", ink: "#FFFFFF" },
  black: { fill: "#1C1C1C", ink: "#F2EDE1" },
  white: { fill: "#F2EDE1", ink: "#1C1C1C" },
  purple: { fill: "#7A47C2", ink: "#FFFFFF" },
  orange: { fill: "#E2771C", ink: "#1C1C1C" },
  pink: { fill: "#C9427E", ink: "#FFFFFF" },
  teal: { fill: "#0F8270", ink: "#FFFFFF" },
};

// Edge inserts are bone on every chip except the bone one, which takes a darker clay.
export const insertOn = (tone: ChipColor) => (tone === "white" ? "#B9B2A3" : color.text);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, pill: 999 } as const;
export const hit = 44;

export const font = {
  medium: "Archivo_500Medium",
  semibold: "Archivo_600SemiBold",
  bold: "Archivo_700Bold",
} as const;

const tabular: TextStyle["fontVariant"] = ["tabular-nums"];

// A 1.2 scale. Body stays the platform face; Archivo carries headings and money.
export const type = {
  caption: { fontSize: 13, lineHeight: 18, color: color.muted },
  label: { fontSize: 15, lineHeight: 20, color: color.text },
  body: { fontSize: 17, lineHeight: 24, color: color.text },
  title: { fontSize: 24, lineHeight: 30, fontFamily: font.bold, color: color.text },
  heading: { fontSize: 20, lineHeight: 26, fontFamily: font.semibold, color: color.text },
  money: { fontSize: 17, lineHeight: 22, fontFamily: font.medium, fontVariant: tabular, color: color.text },
  moneyLarge: { fontSize: 29, lineHeight: 34, fontFamily: font.bold, fontVariant: tabular, color: color.text },
} satisfies Record<string, TextStyle>;
