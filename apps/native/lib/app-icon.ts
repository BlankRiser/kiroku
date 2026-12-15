import {
  type AlternateAppIcons,
  getAppIconName,
  resetAppIcon,
  setAlternateAppIcon,
  supportsAlternateIcons,
} from "expo-alternate-app-icons";
import { Platform } from "react-native";

import type { KirokuTheme } from "@/lib/themes";

const THEME_TO_ICON_NAME: Record<KirokuTheme, AlternateAppIcons | null> = {
  paper: null,
  midnight: "Midnight" as AlternateAppIcons,
  latte: "Latte" as AlternateAppIcons,
  mist: "Mist" as AlternateAppIcons,
  dusk: "Dusk" as AlternateAppIcons,
  catppuccin: "Catppuccin" as AlternateAppIcons,
  dracula: "Dracula" as AlternateAppIcons,
  vesper: "Vesper" as AlternateAppIcons,
  "t3-chat": "T3Chat" as AlternateAppIcons,
  "tokyo-night": "TokyoNight" as AlternateAppIcons,
  nord: "Nord" as AlternateAppIcons,
  poimandres: "Poimandres" as AlternateAppIcons,
  vitesse: "Vitesse" as AlternateAppIcons,
  "night-owl": "NightOwl" as AlternateAppIcons,
  "rose-pine": "RosePine" as AlternateAppIcons,
  gruvbox: "Gruvbox" as AlternateAppIcons,
};

export async function syncAppIconForTheme(theme: KirokuTheme): Promise<void> {
  if (Platform.OS === "web" || !supportsAlternateIcons) {
    return;
  }

  try {
    const targetIcon = THEME_TO_ICON_NAME[theme] ?? null;
    const currentIcon = getAppIconName();

    if (targetIcon === null) {
      if (currentIcon !== null) {
        await resetAppIcon();
      }
      return;
    }

    if (currentIcon !== targetIcon) {
      await setAlternateAppIcon(targetIcon);
    }
  } catch {
    // Native icon module may be unavailable until the next prebuild/rebuild.
  }
}
