import { StyleSheet, View } from "react-native";
import type { ChipColor } from "../lib/assign";
import { Chip } from "./Chip";

interface Props {
  chips: { key: string; initials: string; tone: ChipColor }[];
  size?: number;
  /** Chips beyond this many collapse, so a long table stays one row. */
  max?: number;
}

/** A small overlapping stack, like chips pushed together on the table. */
export function ChipStack({ chips, size = 24, max = 5 }: Props) {
  return (
    <View style={styles.row} accessible={false}>
      {chips.slice(0, max).map((c, i) => (
        <View key={c.key} style={{ marginLeft: i === 0 ? 0 : -size * 0.35, zIndex: max - i }}>
          <Chip initials={c.initials} tone={c.tone} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "center" } });
