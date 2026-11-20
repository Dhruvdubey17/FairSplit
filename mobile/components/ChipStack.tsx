import { StyleSheet, Text, View } from "react-native";
import type { ChipColor } from "../lib/assign";
import { type } from "../lib/theme";
import { Chip } from "./Chip";

interface Props {
  chips: { key: string; initials: string; tone: ChipColor; drop?: boolean }[];
  size?: number;
  /** Chips beyond this many collapse into a "+N", so a long table stays one row. */
  max?: number;
}

/** A small overlapping stack, like chips pushed together on the table. */
export function ChipStack({ chips, size = 24, max = 5 }: Props) {
  const shown = chips.slice(0, max);
  const hidden = chips.length - shown.length;
  return (
    <View style={styles.row} accessible={false}>
      {shown.map((c, i) => (
        <View key={c.key} style={{ marginLeft: i === 0 ? 0 : -size * 0.35, zIndex: max - i }}>
          <Chip initials={c.initials} tone={c.tone} size={size} drop={c.drop} />
        </View>
      ))}
      {hidden > 0 && <Text style={[type.caption, styles.more]}>+{hidden}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  more: { marginLeft: 4 },
});
