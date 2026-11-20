import Feather from "@expo/vector-icons/Feather";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font, hit, radius, space } from "../lib/theme";

type Icon = ComponentProps<typeof Feather>["name"];

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: Icon;
  disabled?: boolean;
  /** Read out instead of the label when the label alone is ambiguous. */
  hint?: string;
}

/** The one brass action on a screen. */
export function PrimaryButton({ label, onPress, icon, disabled, hint }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        pressed && { backgroundColor: color.brassPressed },
        disabled && styles.disabled,
      ]}
    >
      {icon && <Feather name={icon} size={20} color={color.onBrass} />}
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

/** A secondary action: text on felt, no fill. */
export function QuietButton({ label, onPress, icon, disabled, hint }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.6 }, disabled && styles.disabled]}
    >
      {icon && <Feather name={icon} size={18} color={color.text} />}
      <Text style={styles.quietText}>{label}</Text>
    </Pressable>
  );
}

/** Pins a screen's actions above the home indicator, in thumb reach. */
export function ActionBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>{children}</View>;
}

const styles = StyleSheet.create({
  primary: {
    minHeight: 52,
    borderRadius: radius.pill,
    backgroundColor: color.brass,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingHorizontal: space.xl,
  },
  primaryText: { color: color.onBrass, fontFamily: font.semibold, fontSize: 17 },
  quiet: {
    minHeight: hit,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
  },
  quietText: { color: color.text, fontSize: 16, fontWeight: "500" },
  disabled: { opacity: 0.4 },
  bar: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    backgroundColor: color.ground,
  },
});
