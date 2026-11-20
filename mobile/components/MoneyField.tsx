import { formatMoney, parseMoneyInput } from "@fairsplit/split";
import { useState } from "react";
import { StyleSheet, TextInput, type TextStyle } from "react-native";
import { color, font, space } from "../lib/theme";

interface Props {
  value: number | null;
  exponent: number;
  onChange: (minor: number | null) => void;
  label: string;
  /** Empty means "not printed" (null) instead of zero. */
  optional?: boolean;
  placeholder?: string;
  style?: TextStyle;
}

/** An amount edited as text and committed as integer minor units when the field is left. */
export function MoneyField({ value, exponent, onChange, label, optional, placeholder, style }: Props) {
  const shown = value === null ? "" : formatMoney(value, exponent);
  const [text, setText] = useState<string | null>(null); // null while not editing
  const commit = () => {
    if (text === null) return;
    const parsed = text.trim() === "" ? (optional ? null : 0) : parseMoneyInput(text, exponent);
    if (parsed !== null || optional) onChange(parsed);
    setText(null); // text that is not an amount falls back to the last good value
  };
  return (
    <TextInput
      accessibilityLabel={label}
      value={text ?? shown}
      onFocus={() => setText(shown)}
      onChangeText={setText}
      onBlur={commit}
      onSubmitEditing={commit}
      placeholder={placeholder ?? (optional ? "not printed" : formatMoney(0, exponent))}
      placeholderTextColor={color.faint}
      keyboardType={exponent > 0 ? "decimal-pad" : "number-pad"}
      returnKeyType="done"
      selectTextOnFocus
      style={[styles.field, style]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: space.sm,
    textAlign: "right",
    color: color.text,
    fontFamily: font.medium,
    fontSize: 17,
    fontVariant: ["tabular-nums"],
  },
});
