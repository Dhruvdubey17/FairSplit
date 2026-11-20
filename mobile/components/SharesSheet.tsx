import Feather from "@expo/vector-icons/Feather";
import { formatMoney, largestRemainder, type ReceiptItem, type Shares } from "@fairsplit/split";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Person } from "../lib/assign";
import { color, hit, radius, space, type } from "../lib/theme";
import { ActionBar, PrimaryButton, QuietButton } from "./Buttons";
import { Chip } from "./Chip";

interface Props {
  item: ReceiptItem | null;
  exponent: number;
  people: Person[];
  initials: Record<string, string>;
  shares: Shares;
  onDone: (shares: Shares | "everyone") => void;
  onClose: () => void;
}

/** Uneven sharing for one dish: Alex had two of the three dumplings, so Alex 2, Bo 1. */
export function SharesSheet({ item, exponent, people, initials, shares, onDone, onClose }: Props) {
  return (
    <Modal visible={item !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {item && (
        <Editor
          key={item.id}
          item={item}
          exponent={exponent}
          people={people}
          initials={initials}
          start={shares}
          onDone={onDone}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

function Editor({
  item,
  exponent,
  people,
  initials,
  start,
  onDone,
  onClose,
}: Omit<Props, "item" | "shares"> & { item: ReceiptItem; start: Shares }) {
  const [shares, setShares] = useState<Shares>(start);
  const set = (id: string, n: number) => setShares((s) => ({ ...s, [id]: Math.max(0, Math.min(9, n)) }));
  // What each person would pay for this dish, live, so 2:1 can be checked before Done.
  const weights = people.map((p) => shares[p.id] ?? 0);
  const amounts = weights.some((w) => w > 0) ? largestRemainder(item.total_price, weights) : weights;
  return (
    <View style={styles.sheet}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={type.heading} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={type.money}>{formatMoney(item.total_price, exponent)}</Text>
        </View>
        <QuietButton label="Cancel" onPress={onClose} />
      </View>
      <Text style={[type.caption, styles.explain]}>
        Shares set how the dish divides. Two shares pay twice what one share pays.
      </Text>
      <ScrollView>
        {people.map((p, i) => {
          const n = shares[p.id] ?? 0;
          return (
            <View key={p.id} style={styles.row}>
              <Chip initials={initials[p.id] ?? ""} tone={p.color} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={[type.money, { fontSize: 15, color: n > 0 ? color.text : color.faint }]}>
                  {formatMoney(amounts[i] ?? 0, exponent)}
                </Text>
              </View>
              <Step icon="minus" label={`One share less for ${p.name}`} onPress={() => set(p.id, n - 1)} disabled={n === 0} />
              <Text style={[type.money, styles.count]} accessibilityLabel={`${p.name}: ${n} shares`}>
                {n}
              </Text>
              <Step icon="plus" label={`One share more for ${p.name}`} onPress={() => set(p.id, n + 1)} disabled={n === 9} />
            </View>
          );
        })}
      </ScrollView>
      <ActionBar>
        <PrimaryButton label="Done" onPress={() => onDone(shares)} />
        <QuietButton label="Everyone evenly" icon="users" onPress={() => onDone("everyone")} />
      </ActionBar>
    </View>
  );
}

function Step({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: "plus" | "minus";
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, (pressed || disabled) && { opacity: 0.4 }]}
    >
      <Feather name={icon} size={18} color={color.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.raised },
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.md, padding: space.lg, paddingBottom: space.sm },
  explain: { paddingHorizontal: space.lg, paddingBottom: space.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  step: {
    width: hit,
    height: hit,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.rule,
    alignItems: "center",
    justifyContent: "center",
  },
  count: { width: 24, textAlign: "center" },
});
