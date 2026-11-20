import Feather from "@expo/vector-icons/Feather";
import { formatMoney, tipAmount, type Tip } from "@fairsplit/split";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ActionBar, PrimaryButton } from "../components/Buttons";
import { MoneyField } from "../components/MoneyField";
import { useSplit } from "../lib/state";
import { color, hit, space, type } from "../lib/theme";

const PRESETS = [15, 18, 20];
type Choice = "receipt" | "none" | `p${number}` | "custom" | "fixed";

function choiceOf(tip: Tip, printed: number): Choice {
  if (tip.kind === "receipt") return printed > 0 ? "receipt" : "none";
  if (tip.kind === "fixed") return tip.amount === 0 ? "none" : "fixed";
  return PRESETS.includes(tip.percent) ? `p${tip.percent}` : "custom";
}

export default function TipScreen() {
  const { draft, update } = useSplit();
  const receipt = draft.receipt;
  const [customText, setCustomText] = useState(
    draft.tip.kind === "percent" && !PRESETS.includes(draft.tip.percent) ? String(draft.tip.percent) : "",
  );
  if (!receipt) return null;

  const e = receipt.currency_exponent;
  const preTax = receipt.items.reduce((s, i) => s + i.total_price, 0) - receipt.discount;
  const tip = draft.tip;
  const choice = choiceOf(tip, receipt.tip);
  const amount = tipAmount(tip, preTax);
  const setTip = (t: Tip) => update({ tip: t });

  const options: { key: Choice; label: string; detail: string; tip: Tip }[] = [
    ...(receipt.tip > 0
      ? [{ key: "receipt" as Choice, label: "As on the receipt", detail: formatMoney(receipt.tip, e), tip: { kind: "receipt", amount: receipt.tip } as Tip }]
      : []),
    ...PRESETS.map((p) => ({
      key: `p${p}` as Choice,
      label: `${p}%`,
      detail: formatMoney(tipAmount({ kind: "percent", percent: p }, preTax), e),
      tip: { kind: "percent", percent: p } as Tip,
    })),
    { key: "none", label: "No tip", detail: formatMoney(0, e), tip: { kind: "fixed", amount: 0 } },
  ];

  const setCustom = (text: string) => {
    setCustomText(text);
    const percent = Number(text.replace(",", "."));
    if (text.trim() !== "" && percent >= 0 && percent <= 100) setTip({ kind: "percent", percent });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Text style={[type.caption, styles.note]}>
          Percentages apply to the food and drink after any discount, before tax: {formatMoney(preTax, e)}.
        </Text>
        <View accessibilityRole="radiogroup">
          {options.map((o) => (
            <Option key={o.key} label={o.label} detail={o.detail} selected={choice === o.key} onPress={() => setTip(o.tip)} />
          ))}
          <Option
            label="Other"
            selected={choice === "custom"}
            onPress={() => setCustom(customText || "10")}
            input={
              <TextInput
                accessibilityLabel="Tip percent"
                value={customText}
                onChangeText={setCustom}
                onFocus={() => setCustom(customText || "10")}
                keyboardType="decimal-pad"
                placeholder="10"
                placeholderTextColor={color.faint}
                style={[type.money, styles.inline]}
              />
            }
            suffix="%"
          />
          <Option
            label="Fixed amount"
            selected={choice === "fixed"}
            onPress={() => tip.kind !== "fixed" && setTip({ kind: "fixed", amount: amount })}
            input={
              <MoneyField
                label="Tip amount"
                value={tip.kind === "fixed" ? tip.amount : null}
                exponent={e}
                optional
                placeholder={formatMoney(0, e)}
                style={{ paddingRight: 0 }}
                onChange={(v) => setTip({ kind: "fixed", amount: v ?? 0 })}
              />
            }
          />
        </View>
      </ScrollView>
      <ActionBar>
        <View style={styles.sum} accessible accessibilityLabel={`Tip ${formatMoney(amount, e)}`}>
          <Text style={type.body}>Tip</Text>
          <Text style={type.moneyLarge}>{formatMoney(amount, e)}</Text>
        </View>
        <PrimaryButton label="See everyone’s share" icon="arrow-right" onPress={() => router.push("/summary")} />
      </ActionBar>
    </View>
  );
}

function Option({
  label,
  detail,
  selected,
  onPress,
  input,
  suffix,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  input?: ReactNode;
  suffix?: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={[styles.option, selected && { backgroundColor: color.lit }]}
    >
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected && <Feather name="check" size={14} color={color.onBrass} />}
      </View>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      {input}
      {suffix && <Text style={type.money}>{suffix}</Text>}
      {detail && <Text style={type.money}>{detail}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  note: { paddingHorizontal: space.lg, paddingVertical: space.md },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: color.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { backgroundColor: color.brass, borderColor: color.brass },
  inline: { minWidth: 56, minHeight: hit, textAlign: "right" },
  sum: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
});
