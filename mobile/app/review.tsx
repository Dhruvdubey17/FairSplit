import Feather from "@expo/vector-icons/Feather";
import { reconcile, type Receipt, type ReceiptItem } from "@fairsplit/split";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ActionBar, PrimaryButton, QuietButton } from "../components/Buttons";
import { CheckBanner } from "../components/CheckBanner";
import { MoneyField } from "../components/MoneyField";
import { newItem, withLineTotal, withQuantity } from "../lib/receipt";
import { useSplit } from "../lib/state";
import { color, hit, space, type } from "../lib/theme";

type Charge = "subtotal" | "discount" | "tax" | "service_charge" | "tip" | "total";
const CHARGES: { key: Charge; label: string; optional?: boolean }[] = [
  { key: "subtotal", label: "Subtotal", optional: true },
  { key: "discount", label: "Discount" },
  { key: "tax", label: "Tax" },
  { key: "service_charge", label: "Service charge" },
  { key: "tip", label: "Printed tip" },
  { key: "total", label: "Total", optional: true },
];

export default function Review() {
  const { draft, update } = useSplit();
  const receipt = draft.receipt;
  if (!receipt) return null;

  const e = receipt.currency_exponent;
  const check = reconcile(receipt);
  const setReceipt = (change: Partial<Receipt>) =>
    update((d) => (d.receipt ? { receipt: { ...d.receipt, ...change } } : {}));
  const setItem = (id: string, next: ReceiptItem) =>
    setReceipt({ items: receipt.items.map((i) => (i.id === id ? next : i)) });
  const named = receipt.items.filter((i) => i.name.trim() !== "");
  const canContinue = named.length > 0 && (check.ok || draft.acceptedDifference);

  const next = () => {
    // A blank line nobody named can’t be assigned, so it goes.
    setReceipt({ items: named });
    update((d) => ({ tip: d.tip.kind === "receipt" ? { kind: "receipt", amount: receipt.tip } : d.tip }));
    router.push("/people");
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
      >
        <CheckBanner
          check={check}
          exponent={e}
          hasPrintedTotal={receipt.total !== null}
          accepted={draft.acceptedDifference}
          onAccept={(acceptedDifference) => update({ acceptedDifference })}
          empty={named.length === 0}
        />
        {draft.warnings.length > 0 && (
          <View style={styles.warnings}>
            {draft.warnings.map((w) => (
              <Text key={w} style={type.caption}>
                {w}
              </Text>
            ))}
          </View>
        )}

        <TextInput
          accessibilityLabel="Place"
          value={receipt.merchant ?? ""}
          onChangeText={(t) => setReceipt({ merchant: t || null })}
          placeholder="Where was this?"
          placeholderTextColor={color.faint}
          style={[type.heading, styles.merchant]}
        />

        <View>
        <View style={styles.headRow}>
          <Text style={[type.caption, { flex: 1 }]}>Item</Text>
          <Text style={[type.caption, styles.qtyHead]}>Qty</Text>
          <Text style={[type.caption, styles.priceHead]}>{receipt.currency}</Text>
          <View style={{ width: hit }} />
        </View>
        {receipt.items.map((item, n) => (
          <View key={item.id} style={styles.row}>
            <TextInput
              accessibilityLabel={`Line ${n + 1} name`}
              value={item.name}
              onChangeText={(name) => setItem(item.id, { ...item, name })}
              placeholder="Item name"
              placeholderTextColor={color.faint}
              style={[type.body, styles.name]}
              autoFocus={item.name === "" && n === receipt.items.length - 1 && receipt.items.length > 0}
            />
            <QuantityField
              label={`Line ${n + 1} quantity`}
              value={item.quantity}
              onChange={(q) => setItem(item.id, withQuantity(item, q))}
            />
            <MoneyField
              label={`Line ${n + 1} price`}
              value={item.total_price}
              exponent={e}
              onChange={(v) => setItem(item.id, withLineTotal(item, v ?? 0))}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.name || `line ${n + 1}`}`}
              onPress={() => setReceipt({ items: receipt.items.filter((i) => i.id !== item.id) })}
              style={styles.remove}
            >
              <Feather name="x" size={18} color={color.muted} />
            </Pressable>
          </View>
        ))}
        <View style={styles.add}>
          <QuietButton
            label="Add a line"
            icon="plus"
            onPress={() => setReceipt({ items: [...receipt.items, newItem()] })}
          />
        </View>
        </View>

        <View style={styles.charges}>
          {CHARGES.map(({ key, label, optional }) => (
            <View key={key} style={styles.chargeRow}>
              <Text style={[key === "total" ? type.heading : type.body, { flex: 1 }]}>{label}</Text>
              <MoneyField
                label={label}
                value={receipt[key]}
                exponent={e}
                optional={optional}
                onChange={(v) => setReceipt({ [key]: optional ? v : (v ?? 0) })}
                style={key === "total" ? { fontSize: 20 } : undefined}
              />
            </View>
          ))}
        </View>
      </ScrollView>
      <ActionBar>
        <PrimaryButton
          label="Who’s splitting?"
          icon="arrow-right"
          disabled={!canContinue}
          onPress={next}
          hint={canContinue ? undefined : "Fix the lines or choose to split it anyway"}
        />
      </ActionBar>
    </View>
  );
}

function QuantityField({ label, value, onChange }: { label: string; value: number; onChange: (q: number) => void }) {
  const [text, setText] = useState<string | null>(null); // null while not editing
  const commit = () => {
    if (text !== null && Number(text) >= 1) onChange(Number(text));
    setText(null);
  };
  return (
    <TextInput
      accessibilityLabel={label}
      value={text ?? String(value)}
      onFocus={() => setText(String(value))}
      onChangeText={setText}
      onBlur={commit}
      onSubmitEditing={commit}
      keyboardType="number-pad"
      returnKeyType="done"
      selectTextOnFocus
      style={[type.money, styles.qty]}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  content: { paddingTop: space.md, paddingBottom: space.xxl, gap: space.md },
  warnings: { paddingHorizontal: space.lg, gap: space.xs },
  merchant: { paddingHorizontal: space.lg, minHeight: hit },
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: space.lg, // no right padding: the remove column ends the row, as in the lines below
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
    paddingBottom: space.xs,
  },
  qtyHead: { width: 44, textAlign: "center" },
  priceHead: { width: 96, textAlign: "right", paddingRight: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  name: { flex: 1, minHeight: hit },
  qty: { width: 44, minHeight: hit, textAlign: "center" },
  remove: { width: hit, height: hit, alignItems: "center", justifyContent: "center" },
  add: { alignItems: "flex-start", paddingHorizontal: space.sm },
  // The rule runs full width like the item rules; the amounts end where the price column ends.
  charges: {
    paddingLeft: space.lg,
    paddingRight: hit,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    paddingTop: space.sm,
  },
  chargeRow: { flexDirection: "row", alignItems: "center", minHeight: hit },
});
