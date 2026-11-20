import { formatMoney, type ReceiptItem } from "@fairsplit/split";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActionBar, PrimaryButton, QuietButton } from "../components/Buttons";
import { Chip } from "../components/Chip";
import { ChipStack } from "../components/ChipStack";
import { SharesSheet } from "../components/SharesSheet";
import {
  chipsOn,
  initialsByPerson,
  itemTotals,
  setShares,
  splitRestAmongEveryone,
  toggleChip,
  unassignedItems,
  type Assignments,
} from "../lib/assign";
import { useSplit } from "../lib/state";
import { color, radius, space, type } from "../lib/theme";

export default function Assign() {
  const { draft, update } = useSplit();
  const { receipt, people, assignments } = draft;
  const [selected, setSelected] = useState(people[0]?.id ?? "");
  // Totals that just changed stay lit until the next tap, so nobody misses what moved.
  const [lit, setLit] = useState<Set<string>>(new Set());
  const [dropped, setDropped] = useState<string | null>(null); // `${item}:${person}` to animate
  const [editing, setEditing] = useState<ReceiptItem | null>(null);
  if (!receipt) return null;

  const e = receipt.currency_exponent;
  const initials = initialsByPerson(people);
  const totals = itemTotals(receipt, people, assignments);
  const unassigned = unassignedItems(receipt, assignments);
  const selectedPerson = people.find((p) => p.id === selected);

  const apply = (next: Assignments) => {
    const after = itemTotals(receipt, people, next);
    setLit(new Set(people.filter((p) => after[p.id] !== totals[p.id]).map((p) => p.id)));
    update({ assignments: next });
  };

  const tapItem = (item: ReceiptItem) => {
    if (!selectedPerson) return;
    const next = toggleChip(assignments, item.id, selectedPerson.id, people);
    const added = chipsOn(next, item.id, people).some((c) => c.person.id === selectedPerson.id);
    setDropped(added ? `${item.id}:${selectedPerson.id}` : null);
    apply(next);
  };

  return (
    <View style={styles.screen}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railScroll} contentContainerStyle={styles.rail}>
        {people.map((p) => {
          const isSelected = p.id === selected;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${p.name}, ${formatMoney(totals[p.id] ?? 0, e)} so far`}
              accessibilityHint="Then tap the dishes they had"
              onPress={() => {
                setSelected(p.id);
                setLit(new Set());
              }}
              style={[styles.seat, lit.has(p.id) && styles.lit]}
            >
              <Chip initials={initials[p.id] ?? ""} tone={p.color} size={44} selected={isSelected} />
              <Text style={[type.caption, styles.seatName, isSelected && { color: color.text }]} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={[type.money, { fontSize: 15 }]}>{formatMoney(totals[p.id] ?? 0, e)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={[type.caption, styles.howto]}>
        {selectedPerson
          ? `Tap what ${selectedPerson.name} had. Hold a dish to split it unevenly.`
          : "Pick a person above."}
      </Text>

      <FlatList
        data={receipt.items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => {
          const on = chipsOn(assignments, item.id, people);
          const everyone = assignments[item.id] === "everyone";
          const who = everyone
            ? "everyone"
            : on.map((c) => (c.shares > 1 ? `${c.person.name} ${c.shares} shares` : c.person.name)).join(", ") ||
              "nobody yet";
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${formatMoney(item.total_price, e)}, ${who}`}
              accessibilityHint={selectedPerson ? `Adds or removes ${selectedPerson.name}` : undefined}
              accessibilityActions={[{ name: "longpress", label: "Split unevenly" }]}
              onAccessibilityAction={() => setEditing(item)}
              onPress={() => tapItem(item)}
              onLongPress={() => setEditing(item)}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: color.raised }]}
            >
              <View style={styles.itemText}>
                <Text style={type.body} numberOfLines={2}>
                  {item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name}
                </Text>
                <View style={styles.chips}>
                  {on.length === 0 && <Text style={[type.caption, { color: color.alert }]}>Nobody yet</Text>}
                  {everyone && (
                    <>
                      <ChipStack
                        chips={people.map((p) => ({ key: p.id, initials: initials[p.id] ?? "", tone: p.color }))}
                        size={26}
                      />
                      <Text style={type.caption}>Everyone</Text>
                    </>
                  )}
                  {!everyone && on.length > 0 && (
                    <>
                      <ChipStack
                        size={26}
                        max={8}
                        chips={on.map(({ person }) => ({
                          key: person.id,
                          initials: initials[person.id] ?? "",
                          tone: person.color,
                          drop: dropped === `${item.id}:${person.id}`,
                        }))}
                      />
                      {/* Uneven shares read in chip order, like 2:1. */}
                      {on.some((c) => c.shares !== 1) && (
                        <Text style={type.caption}>{on.map((c) => c.shares).join(":")}</Text>
                      )}
                    </>
                  )}
                </View>
              </View>
              <Text style={[type.money, styles.price]}>{formatMoney(item.total_price, e)}</Text>
            </Pressable>
          );
        }}
      />

      <ActionBar>
        {unassigned.length > 0 && (
          <QuietButton
            label={
              unassigned.length === 1
                ? "Split the last dish among everyone"
                : `Split the other ${unassigned.length} among everyone`
            }
            icon="users"
            onPress={() => apply(splitRestAmongEveryone(assignments, receipt))}
          />
        )}
        <PrimaryButton
          label="Add the tip"
          icon="arrow-right"
          disabled={unassigned.length > 0}
          hint={unassigned.length > 0 ? "Every dish needs at least one person first" : undefined}
          onPress={() => router.push("/tip")}
        />
      </ActionBar>

      <SharesSheet
        item={editing}
        exponent={e}
        people={people}
        initials={initials}
        shares={editing ? Object.fromEntries(chipsOn(assignments, editing.id, people).map((c) => [c.person.id, c.shares])) : {}}
        onClose={() => setEditing(null)}
        onDone={(shares) => {
          if (editing) apply(shares === "everyone" ? { ...assignments, [editing.id]: "everyone" } : setShares(assignments, editing.id, shares));
          setEditing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  railScroll: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.rule },
  rail: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  seat: { alignItems: "center", width: 84, paddingVertical: space.sm, borderRadius: radius.md, gap: 2 },
  seatName: { maxWidth: 76, marginTop: space.xs },
  lit: { backgroundColor: color.lit },
  howto: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  itemText: { flex: 1, gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, minHeight: 26 },
  // Same line height as the dish name, so the price sits on its baseline.
  price: { minWidth: 80, textAlign: "right", lineHeight: type.body.lineHeight },
});
