import { launchImageLibraryAsync } from "expo-image-picker";
import { getLocales } from "expo-localization";
import type { Photo } from "./state";

/** The gallery fallback for a receipt photographed earlier. Null when the person backs out. */
export async function pickPhoto(): Promise<Photo | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/** The phone's currency, sent as a hint: small models guess the currency badly. */
export function localCurrency(): string | null {
  return getLocales()[0]?.currencyCode ?? null;
}
