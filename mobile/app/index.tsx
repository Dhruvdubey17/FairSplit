import { formatMoney } from "@fairsplit/split";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { ActionBar, PrimaryButton, QuietButton } from "../components/Buttons";
import { ChipStack } from "../components/ChipStack";
import { initialsByPerson } from "../lib/assign";
import { pickPhoto } from "../lib/photo";
import { useSplit } from "../lib/state";
import { loadRecent, type RecentSplit } from "../lib/storage";
import { color, space, type } from "../lib/theme";

// Blank chips on the first-run screen: the app's one idea, before anyone is at the table.
const WELCOME_CHIPS = (["red", "blue", "black", "white"] as const).map((tone) => ({ key: tone, initials: "", tone }));

export default function Home() {
  const { start } = useSplit();
  const [recent, setRecent] = useState<RecentSplit[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadRecent().then(setRecent);
    }, []),
  );

  const fromGallery = async () => {
    const photo = await pickPhoto();
    if (!photo) return;
    start(photo);
    router.push("/processing");
  };

  return (
    <View style={styles.screen}>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={recent}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={recent.length > 0 ? <Text style={styles.section}>Recent splits</Text> : undefined}
        ListEmptyComponent={
          <View style={styles.empty}>
            <ChipStack chips={WELCOME_CHIPS} size={44} />
            <Text style={type.heading}>One photo, everyone’s exact share.</Text>
            <Text style={[type.body, { color: color.muted }]}>
              Snap the receipt, put each person’s chip on what they had, and the tax and tip split to the
              cent.
            </Text>
          </View>
        }
        renderItem={({ item }) => <RecentRow split={item} />}
      />
      <ActionBar>
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <PrimaryButton label="Scan a receipt" icon="camera" onPress={() => router.push("/camera")} />
          </View>
          <QuietButton label="Pick a photo" icon="image" onPress={fromGallery} />
        </View>
      </ActionBar>
    </View>
  );
}

function RecentRow({ split }: { split: RecentSplit }) {
  const when = new Date(split.at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const names = split.people.map((p) => p.name);
  const withIds = split.people.map((p, i) => ({ ...p, id: String(i) }));
  const initials = initialsByPerson(withIds);
  const chips = withIds.map((p) => ({ key: p.id, initials: initials[p.id] ?? "", tone: p.color }));
  const total = `${formatMoney(split.total, split.currencyExponent)} ${split.currency}`;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${split.merchant ?? "Receipt"}, ${when}, ${names.join(", ")}, total ${total}`}
    >
      <View style={styles.rowText}>
        <Text style={type.label} numberOfLines={1}>
          {split.merchant ?? "Receipt"}
        </Text>
        <Text style={type.caption}>
          {when} · {names.length} {names.length === 1 ? "person" : "people"}
        </Text>
      </View>
      <ChipStack chips={chips} size={22} />
      <Text style={[type.money, styles.total]}>{formatMoney(split.total, split.currencyExponent)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  section: { ...type.caption, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  empty: { paddingHorizontal: space.lg, paddingTop: space.xxl, gap: space.md, maxWidth: 520 },
  actions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 60,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  rowText: { flex: 1, gap: 2 },
  total: { minWidth: 72, textAlign: "right" },
});
