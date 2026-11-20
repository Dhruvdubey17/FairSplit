import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { ActionBar, PrimaryButton, QuietButton } from "../components/Buttons";
import { ParseError, parseReceipt, type ParseFailure } from "../lib/api";
import { localCurrency } from "../lib/photo";
import { emptyReceipt } from "../lib/receipt";
import { useSplit } from "../lib/state";
import { color, radius, space, type } from "../lib/theme";

const HEADINGS: Record<ParseFailure, string> = {
  setup: "The app has no server yet",
  network: "Couldn’t reach the server",
  timeout: "Reading took too long",
  server: "Couldn’t read the receipt",
};

export default function Processing() {
  const { draft, update } = useSplit();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<{ message: string; kind: ParseFailure } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const photo = draft.photo;

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    parseReceipt(photo, localCurrency())
      .then(({ receipt, warnings }) => {
        if (cancelled) return;
        update({ receipt, warnings, tip: { kind: "receipt", amount: receipt.tip }, assignments: {} });
        router.replace("/review");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(
          e instanceof ParseError
            ? { message: e.message, kind: e.kind }
            : { message: "Something went wrong reading the receipt.", kind: "server" },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [photo, attempt, update]);

  // Counts from the photo, the same clock the summary reports.
  useEffect(() => {
    if (error) return;
    const tick = () => setSeconds(Math.floor((Date.now() - (draft.startedAt ?? Date.now())) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [error, draft.startedAt]);

  const typeItIn = () => {
    update({ receipt: emptyReceipt(localCurrency()), warnings: [], tip: { kind: "receipt", amount: 0 } });
    router.replace("/review");
  };

  return (
    <View style={styles.screen}>
      {/* Back is off while reading so a half-finished upload is not abandoned by a stray swipe. */}
      <Stack.Screen options={{ title: error ? "Not read" : "Reading", gestureEnabled: error !== null }} />
      <View style={styles.body}>
        {photo && <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" accessible={false} />}
        {error ? (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <Text style={type.heading}>{HEADINGS[error.kind]}</Text>
            <Text style={[type.body, { color: color.muted }]}>{error.message}</Text>
            <Text style={[type.body, { color: color.muted }]}>
              You can try again, or type the lines in yourself. The split works without the server.
            </Text>
          </View>
        ) : (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <View style={styles.status}>
              <ActivityIndicator color={color.brass} />
              <Text style={type.heading}>Reading the lines</Text>
            </View>
            <Text style={[type.body, { color: color.muted }]}>
              Then checking they add up to the printed total.
            </Text>
            <Text style={[type.money, { color: color.faint }]}>{seconds} s</Text>
          </View>
        )}
      </View>
      {error && (
        <ActionBar>
          <PrimaryButton label="Try again" icon="refresh-cw" onPress={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }} />
          <QuietButton label="Type it in" icon="edit-3" onPress={typeItIn} />
        </ActionBar>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.ground },
  body: { flex: 1, padding: space.lg, gap: space.xl },
  photo: { height: 220, borderRadius: radius.md, backgroundColor: color.sunken, opacity: 0.85 },
  message: { gap: space.md, maxWidth: 520 },
  status: { flexDirection: "row", alignItems: "center", gap: space.md },
});
