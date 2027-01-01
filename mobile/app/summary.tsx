import { formatMoney, reconcile, type PersonTotal } from "@fairsplit/split";
import { setStringAsync } from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ActionBar, PrimaryButton, QuietButton } from "../components/Buttons";
import { Chip } from "../components/Chip";
import { sendEvent } from "../lib/api";
import { initialsByPerson, splitReceipt, summaryText } from "../lib/assign";
import { useSplit } from "../lib/state";
import { saveRecent, sessionIdFor } from "../lib/storage";
import { color, space, type } from "../lib/theme";

const COLUMNS: [string, (r: PersonTotal) => number][] = [
  ["Items", (r) => r.items],
  ["Tax", (r) => r.tax],
  ["Service", (r) => r.serviceCharge],
  ["Tip", (r) => r.tip],
  ["Discount", (r) => -r.discount],
];
const MAX_EVENT_MS = 60 * 60 * 1000; // the server ignores anything longer, and so does the count
const recorded = new Set<string>(); // splits already saved and counted in this app session

export default function Summary() {
  const { draft, start } = useSplit();
  const { receipt, people, assignments, tip } = draft;
  const [copied, setCopied] = useState(false);
  const { width } = useWindowDimensions();
  const result = receipt ? splitReceipt(receipt, people, assignments, tip) : null;
  const done = result?.ok ? result : null;

  useEffect(() => {
    if (!receipt || !done || !draft.id || recorded.has(draft.id)) return;
    recorded.add(draft.id);
    saveRecent({
      id: draft.id,
      at: Date.now(),
      merchant: receipt.merchant,
      currency: receipt.currency,
      currencyExponent: receipt.currency_exponent,
      total: done.total,
      people: people.map((p) => ({
        name: p.name,
        color: p.color,
        owes: done.people.find((r) => r.person === p.id)?.total ?? 0,
      })),
    });
    const ms = draft.startedAt ? Date.now() - draft.startedAt : null;
    if (ms !== null && ms <= MAX_EVENT_MS) {
      sessionIdFor(people.map((p) => p.name)).then((session_id) =>
        sendEvent({
          session_id,
          group_size: people.length,
          num_items: receipt.items.length,
          photo_to_split_ms: ms,
          reconciliation_ok: reconcile(receipt).ok,
        }),
      );
    }
  }, [receipt, done, draft.id, draft.startedAt, people]);

  if (!receipt || !done) return null;
  const e = receipt.currency_exponent;
  const money = (n: number) => formatMoney(n, e);
  const initials = initialsByPerson(people);
  const text = summaryText(done, receipt, people);
  // The group's tip replaces the printed one, so compare the receipt with the split minus that swap.
  const tipTotal = done.people.reduce((s, r) => s + r.tip, 0);
  const asPrinted = done.total - tipTotal + receipt.tip;
  // Every person gets the same columns: any charge somebody pays, so the figures line up.
  const columns = COLUMNS.filter(([label, value]) => label === "Items" || done.people.some((r) => value(r) !== 0));
  // One size for every figure, from the widest one, so no single amount shrinks on its own.
  // Tabular digits are about 0.6 em wide; each column loses 12 pt to its padding and rule.
  const longest = Math.max(...done.people.flatMap((r) => columns.map(([, value]) => money(value(r)).length)));
  const columnWidth = (width - 2 * space.lg) / columns.length - 12;
  const figureSize = Math.max(11, Math.min(15, Math.floor(columnWidth / (0.6 * longest))));
  const printedDiffers = receipt.total !== null && receipt.total !== asPrinted;
  const tipAdded = tipTotal !== receipt.tip;

  return (
    <View style={styles.screen}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.totalRow} accessible accessibilityLabel={`Total ${money(done.total)} ${receipt.currency}`}>
          <Text style={type.body}>{receipt.merchant ?? "Total"}</Text>
          <Text style={type.moneyLarge}>
            {money(done.total)} <Text style={type.caption}>{receipt.currency}</Text>
          </Text>
        </View>
        {tipAdded && (
          <Text style={[type.caption, styles.note]}>
            {receipt.tip > 0
              ? `Receipt ${money(asPrinted)} with its tip of ${money(receipt.tip)} changed to ${money(tipTotal)}`
              : `Receipt ${money(asPrinted)} + tip ${money(tipTotal)}`}
          </Text>
        )}
        {printedDiffers && (
          <Text style={[type.caption, styles.note]}>
            The receipt printed {money(receipt.total ?? 0)}. This split uses the lines as checked, which come to{" "}
            {money(asPrinted)}.
          </Text>
        )}

        {done.people.map((row) => {
          const person = people.find((p) => p.id === row.person);
          if (!person) return null;
          const parts = columns.map(([label, value]) => [label, value(row)] as const);
          return (
            <View
              key={person.id}
              style={styles.person}
              accessible
              accessibilityLabel={`${person.name} owes ${money(row.total)}. ${parts.map(([l, v]) => `${l} ${money(v)}`).join(", ")}`}
            >
              <View style={styles.personHead}>
                <Chip initials={initials[person.id] ?? ""} tone={person.color} size={36} />
                <Text style={[type.heading, { flex: 1 }]} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={type.moneyLarge}>{money(row.total)}</Text>
              </View>
              <View style={styles.parts}>
                {parts.map(([label, v], i) => (
                  <View key={label} style={[styles.part, i === parts.length - 1 && styles.lastPart]}>
                    <Text style={type.caption} numberOfLines={1}>
                      {label}
                    </Text>
                    <Text style={[type.money, { fontSize: figureSize, lineHeight: figureSize + 5 }]} numberOfLines={1}>
                      {money(v)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <ActionBar>
        <PrimaryButton label="Share with the group" icon="share" onPress={() => Share.share({ message: text })} />
        <View style={styles.row}>
          <QuietButton
            label={copied ? "Copied" : "Copy"}
            icon={copied ? "check" : "copy"}
            onPress={async () => setCopied(await setStringAsync(text))}
          />
          <QuietButton
            label="New receipt"
            icon="plus"
            onPress={() => {
              start(null);
              router.dismissAll();
            }}
          />
        </View>
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  content: { paddingBottom: space.xxl },
  totalRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  note: { paddingHorizontal: space.lg, paddingTop: space.md },
  person: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  personHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  // Boarding-pass segments: one column per charge, hairlines between.
  parts: { flexDirection: "row" },
  // Equal shares of the row, the same set for everyone, so each charge lines up down the page
  // and up to five columns still fit one line on a phone.
  part: {
    flex: 1,
    paddingRight: 6,
    marginRight: 6,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: color.rule,
    gap: 2,
  },
  lastPart: { borderRightWidth: 0 },
  row: { flexDirection: "row", justifyContent: "space-around" },
});
