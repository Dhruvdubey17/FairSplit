import Feather from "@expo/vector-icons/Feather";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ActionBar, PrimaryButton } from "../components/Buttons";
import { Chip } from "../components/Chip";
import { initialsByPerson, nextColor, removePerson } from "../lib/assign";
import { useSplit } from "../lib/state";
import { color, hit, radius, space, type } from "../lib/theme";

const MAX_PEOPLE = 50; // the most the server counts in one split

export default function People() {
  const { draft, update } = useSplit();
  const [name, setName] = useState("");
  const people = draft.people;
  const initials = initialsByPerson(people);

  const add = () => {
    const clean = name.trim();
    if (!clean || people.length >= MAX_PEOPLE) return;
    update((d) => ({ people: [...d.people, { id: randomUUID(), name: clean, color: nextColor(d.people) }] }));
    setName("");
  };

  const remove = (id: string) =>
    update((d) => ({ people: d.people.filter((p) => p.id !== id), assignments: removePerson(d.assignments, id) }));

  return (
    <View style={styles.screen}>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        data={people}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <View style={styles.addRow}>
            <TextInput
              accessibilityLabel="Name"
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              submitBehavior="submit"
              placeholder="Add a name"
              placeholderTextColor={color.faint}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="done"
              autoFocus={people.length === 0}
              style={[type.body, styles.input]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add person"
              accessibilityState={{ disabled: !name.trim() }}
              disabled={!name.trim()}
              onPress={add}
              style={({ pressed }) => [styles.addButton, (pressed || !name.trim()) && { opacity: 0.5 }]}
            >
              <Feather name="plus" size={22} color={color.onBrass} />
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          <Text style={[type.body, styles.empty]}>
            Add everyone at the table, yourself too. Each person gets a chip.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Chip initials={initials[item.id] ?? ""} tone={item.color} size={36} drop />
            <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.name}`}
              onPress={() => remove(item.id)}
              style={styles.remove}
            >
              <Feather name="x" size={18} color={color.muted} />
            </Pressable>
          </View>
        )}
      />
      <ActionBar>
        <PrimaryButton
          label="Who had what?"
          icon="arrow-right"
          disabled={people.length === 0}
          onPress={() => router.push("/assign")}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  input: {
    flex: 1,
    minHeight: hit + space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: color.sunken,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.rule,
  },
  addButton: {
    width: hit + space.xs,
    height: hit + space.xs,
    borderRadius: radius.pill,
    backgroundColor: color.brass,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { color: color.muted, paddingHorizontal: space.lg, paddingTop: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  remove: { width: hit, height: hit, alignItems: "center", justifyContent: "center" },
});
