import Feather from "@expo/vector-icons/Feather";
import { formatMoney, type Reconciliation } from "@fairsplit/split";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { color, radius, space, type } from "../lib/theme";

interface Props {
  check: Reconciliation;
  exponent: number;
  hasPrintedTotal: boolean;
  accepted: boolean;
  onAccept: (accepted: boolean) => void;
  /** No named lines yet: nothing to check, so say what to do instead of claiming it adds up. */
  empty: boolean;
}

/** Says whether the lines add up to what the receipt printed, and what is off if not. */
export function CheckBanner({ check, exponent, hasPrintedTotal, accepted, onAccept, empty }: Props) {
  if (empty) {
    return (
      <View style={[styles.banner, styles.neutral]} accessibilityLiveRegion="polite">
        <Feather name="edit-3" size={20} color={color.muted} />
        <Text style={[type.label, styles.text]}>Add the lines from the receipt, then its total to check them.</Text>
      </View>
    );
  }
  if (check.ok) {
    return (
      <View style={[styles.banner, styles.ok]} accessibilityLiveRegion="polite">
        <Feather name="check-circle" size={20} color={color.ok} />
        <Text style={[type.label, styles.text]}>
          {hasPrintedTotal
            ? `Adds up to the printed total of ${formatMoney(check.printed_total ?? 0, exponent)}`
            : "The lines add up. No printed total to check against."}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.banner, styles.alert]} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Feather name="alert-triangle" size={20} color={color.alert} />
        <Text style={[type.label, styles.text]}>
          {check.diff !== 0
            ? `Off by ${formatMoney(Math.abs(check.diff), exponent)} from the printed total`
            : "Some lines don’t add up"}
        </Text>
      </View>
      {check.messages.map((m) => (
        <Text key={m} style={[type.caption, styles.message]}>
          {m}
        </Text>
      ))}
      <Pressable
        style={styles.accept}
        onPress={() => onAccept(!accepted)}
        accessibilityRole="switch"
        accessibilityState={{ checked: accepted }}
        accessibilityLabel="Split it anyway, using the lines as they are"
      >
        <Text style={[type.label, styles.text]}>Split it anyway, using the lines as they are</Text>
        <Switch
          value={accepted}
          onValueChange={onAccept}
          trackColor={{ true: color.brass, false: color.rule }}
          thumbColor={color.text}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: space.lg, padding: space.md, borderRadius: radius.md, gap: space.sm },
  ok: { backgroundColor: color.okBg, flexDirection: "row", alignItems: "center", gap: space.sm },
  neutral: { backgroundColor: color.raised, flexDirection: "row", alignItems: "center", gap: space.sm },
  alert: { backgroundColor: color.alertBg },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  text: { flex: 1 },
  message: { color: color.text, paddingLeft: space.xl + space.xs },
  accept: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44, paddingTop: space.xs },
});
