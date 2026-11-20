import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Rect } from "react-native-svg";
import type { ChipColor } from "../lib/assign";
import { chip, color, font, insertOn } from "../lib/theme";

interface Props {
  initials: string;
  tone: ChipColor;
  size?: number;
  /** Settle in like a chip set down on the table. */
  drop?: boolean;
  selected?: boolean;
}

const INSERTS = 6;

/** A poker chip with the person's initials: colour is never the only cue. */
export function Chip({ initials, tone, size = 32, drop = false, selected = false }: Props) {
  // Created once per chip; state keeps the values stable without reading a ref during render.
  const [scale] = useState(() => new Animated.Value(drop ? 1.35 : 1));
  const [opacity] = useState(() => new Animated.Value(drop ? 0 : 1));

  useEffect(() => {
    if (!drop) return;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled) return;
      if (reduced) {
        scale.setValue(1);
        opacity.setValue(1);
        return;
      }
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, friction: 6, tension: 160, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]).start();
    });
    return () => {
      cancelled = true;
    };
  }, [drop, scale, opacity]);

  const { fill, ink } = chip[tone];
  const r = size / 2;
  const insert = size * 0.14;
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ scale }], opacity }}>
      {selected && <View style={[styles.ring, { borderRadius: r + 4, margin: -4 }]} />}
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={r} cy={r} r={r - 0.5} fill={fill} stroke={color.text} strokeOpacity={0.55} />
        <G>
          {Array.from({ length: INSERTS }, (_, i) => (
            <Rect
              key={i}
              x={r - insert / 2}
              y={0.5}
              width={insert}
              height={size * 0.16}
              rx={1}
              fill={insertOn(tone)}
              opacity={0.85}
              transform={`rotate(${(360 / INSERTS) * i} ${r} ${r})`}
            />
          ))}
        </G>
        <Circle cx={r} cy={r} r={r * 0.62} fill={fill} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text
          allowFontScaling={false}
          style={{ color: ink, fontFamily: font.bold, fontSize: size * (initials.length > 1 ? 0.34 : 0.42) }}
        >
          {initials}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 2, borderColor: color.brass },
});
