import Feather from "@expo/vector-icons/Feather";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PrimaryButton, QuietButton } from "../components/Buttons";
import { pickPhoto } from "../lib/photo";
import { useSplit, type Photo } from "../lib/state";
import { color, hit, radius, space, type } from "../lib/theme";

export default function Camera() {
  const { start } = useSplit();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const proceed = (photo: Photo) => {
    start(photo);
    router.replace("/processing");
  };

  const shoot = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.9 });
      proceed({ uri: shot.uri, width: shot.width, height: shot.height });
    } finally {
      setBusy(false);
    }
  };

  const fromGallery = async () => {
    const photo = await pickPhoto();
    if (photo) proceed(photo);
  };

  if (!permission) return <View style={styles.black} />;

  if (!permission.granted) {
    return (
      <View style={[styles.ask, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.lg }]}>
        <View style={{ gap: space.md }}>
          <Text style={type.title}>Camera access</Text>
          <Text style={[type.body, { color: color.muted }]}>
            FairSplit needs the camera to photograph the receipt. The photo is only sent to your FairSplit server to
            read the lines.
          </Text>
        </View>
        <View style={{ gap: space.sm }}>
          {permission.canAskAgain ? (
            <PrimaryButton label="Allow camera" onPress={requestPermission} />
          ) : (
            <Text style={[type.body, { color: color.muted }]}>Turn on camera access for Expo Go in Settings.</Text>
          )}
          <QuietButton label="Pick a photo instead" icon="image" onPress={fromGallery} />
          <QuietButton label="Cancel" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.black}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close camera"
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.round}
        >
          <Feather name="x" size={22} color={color.text} />
        </Pressable>
      </View>
      <View style={styles.guideArea} pointerEvents="none">
        <View style={styles.guide} />
        <Text style={styles.hint}>Fit the whole receipt in the frame, flat and in good light</Text>
      </View>
      <View style={[styles.controls, { paddingBottom: insets.bottom + space.lg }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pick a photo from the gallery"
          onPress={fromGallery}
          style={styles.round}
        >
          <Feather name="image" size={22} color={color.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take the photo"
          accessibilityState={{ disabled: !ready || busy }}
          disabled={!ready || busy}
          onPress={shoot}
          style={({ pressed }) => [styles.shutter, (pressed || busy) && { opacity: 0.7 }]}
        >
          <View style={styles.shutterInner} />
        </Pressable>
        <View style={{ width: hit + space.sm }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: color.viewfinder },
  ask: { flex: 1, backgroundColor: color.ground, paddingHorizontal: space.lg, justifyContent: "space-between" },
  top: { position: "absolute", left: space.lg, right: space.lg, top: 0, flexDirection: "row" },
  round: {
    width: hit + space.sm,
    height: hit + space.sm,
    borderRadius: radius.pill,
    backgroundColor: color.scrim,
    alignItems: "center",
    justifyContent: "center",
  },
  guideArea: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: space.md },
  // A receipt is tall and narrow, so the guide is too.
  guide: {
    width: "62%",
    aspectRatio: 0.45,
    maxHeight: "62%",
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: color.brass,
  },
  hint: {
    ...type.label,
    textAlign: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: color.scrim,
    overflow: "hidden",
  },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: color.text,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: color.brass },
});
