import { Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold, useFonts } from "@expo-google-fonts/archivo";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SplitProvider } from "../lib/state";
import { color, font } from "../lib/theme";

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold });
  // Without Archivo the platform face takes over, which beats a blank screen.
  if (!loaded && !failed) return <View style={{ flex: 1, backgroundColor: color.ground }} />;
  return (
    <SplitProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.ground },
          headerTintColor: color.text,
          headerTitleStyle: { fontFamily: font.semibold, color: color.text },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: color.ground },
        }}
      >
        <Stack.Screen name="index" options={{ title: "FairSplit", headerLargeTitle: true }} />
        <Stack.Screen name="camera" options={{ headerShown: false, presentation: "fullScreenModal" }} />
        <Stack.Screen name="processing" options={{ title: "Reading", gestureEnabled: false }} />
        <Stack.Screen name="review" options={{ title: "Check the receipt" }} />
        <Stack.Screen name="people" options={{ title: "Who's splitting" }} />
        <Stack.Screen name="assign" options={{ title: "Who had what" }} />
        <Stack.Screen name="tip" options={{ title: "Tip" }} />
        <Stack.Screen name="summary" options={{ title: "Everyone's share" }} />
      </Stack>
    </SplitProvider>
  );
}
