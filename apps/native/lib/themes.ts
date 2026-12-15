import { getItemAsync, setItemAsync } from "expo-secure-store";
import { Platform } from "react-native";

export const KIROKU_THEME_IDS = [
  "paper",
  "midnight",
  "latte",
  "mist",
  "dusk",
  "catppuccin",
  "dracula",
  "vesper",
  "t3-chat",
  "tokyo-night",
  "nord",
  "poimandres",
  "vitesse",
  "night-owl",
  "rose-pine",
  "gruvbox",
] as const;

export type KirokuTheme = (typeof KIROKU_THEME_IDS)[number];

export const COLOR_MODE_IDS = ["light", "dark", "system"] as const;

export type ColorMode = (typeof COLOR_MODE_IDS)[number];

export type ResolvedColorMode = "light" | "dark";

export type UniwindThemeName = `${KirokuTheme}-${ResolvedColorMode}`;

export interface ThemePreferences {
  mode: ColorMode;
  theme: KirokuTheme;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  theme: "paper",
  mode: "light",
};

export interface ThemeSwatch {
  accent: string;
  background: string;
  border: string;
  foreground: string;
  surface: string;
}

export interface NativeThemeDefinition {
  accentLabel: string;
  dark: ThemeSwatch;
  darkLabel: string;
  description: string;
  id: KirokuTheme;
  light: ThemeSwatch;
  lightLabel: string;
  name: string;
}

export const KIROKU_THEMES: readonly NativeThemeDefinition[] = [
  {
    id: "paper",
    name: "Paper",
    description: "Warm ivory, charcoal and muted sage",
    lightLabel: "Warm ivory",
    darkLabel: "Warm charcoal",
    accentLabel: "Sage",
    light: {
      background: "hsl(48 29% 93%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(142 15% 25%)",
      foreground: "hsl(120 4% 16%)",
      border: "hsl(46 16% 84%)",
    },
    dark: {
      background: "hsl(120 7% 14%)",
      surface: "hsl(120 7% 17%)",
      accent: "hsl(115 19% 76%)",
      foreground: "hsl(53 24% 93%)",
      border: "hsl(113 7% 27%)",
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Deep forest and soft mint",
    lightLabel: "Soft green-white",
    darkLabel: "Deep forest",
    accentLabel: "Mint",
    light: {
      background: "hsl(108 19% 95%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(137 18% 31%)",
      foreground: "hsl(137 16% 17%)",
      border: "hsl(114 13% 85%)",
    },
    dark: {
      background: "hsl(138 18% 11%)",
      surface: "hsl(135 16% 15%)",
      accent: "hsl(124 24% 72%)",
      foreground: "hsl(113 23% 92%)",
      border: "hsl(134 11% 23%)",
    },
  },
  {
    id: "latte",
    name: "Latte",
    description: "Cream, coffee and terracotta",
    lightLabel: "Cream",
    darkLabel: "Coffee brown",
    accentLabel: "Terracotta",
    light: {
      background: "hsl(33 46% 91%)",
      surface: "hsl(34 100% 97%)",
      accent: "hsl(22 32% 44%)",
      foreground: "hsl(25 22% 26%)",
      border: "hsl(27 32% 80%)",
    },
    dark: {
      background: "hsl(25 18% 13%)",
      surface: "hsl(25 20% 17%)",
      accent: "hsl(26 48% 65%)",
      foreground: "hsl(34 49% 91%)",
      border: "hsl(27 22% 24%)",
    },
  },
  {
    id: "mist",
    name: "Mist",
    description: "Cool grey-blue and slate",
    lightLabel: "Cool grey-blue",
    darkLabel: "Deep slate",
    accentLabel: "Blue",
    light: {
      background: "hsl(216 29% 93%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(212 28% 45%)",
      foreground: "hsl(216 26% 25%)",
      border: "hsl(215 27% 86%)",
    },
    dark: {
      background: "hsl(215 28% 16%)",
      surface: "hsl(214 26% 21%)",
      accent: "hsl(213 41% 75%)",
      foreground: "hsl(217 39% 94%)",
      border: "hsl(214 22% 29%)",
    },
  },
  {
    id: "dusk",
    name: "Dusk",
    description: "Muted plum and lavender",
    lightLabel: "Soft lavender",
    darkLabel: "Deep plum",
    accentLabel: "Lavender",
    light: {
      background: "hsl(291 20% 93%)",
      surface: "hsl(300 100% 99%)",
      accent: "hsl(288 11% 43%)",
      foreground: "hsl(276 12% 25%)",
      border: "hsl(284 18% 84%)",
    },
    dark: {
      background: "hsl(270 10% 16%)",
      surface: "hsl(273 11% 20%)",
      accent: "hsl(284 24% 73%)",
      foreground: "hsl(292 24% 93%)",
      border: "hsl(278 11% 28%)",
    },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    description: "Latte cream & Mocha mauve",
    lightLabel: "Latte cloud",
    darkLabel: "Mocha base",
    accentLabel: "Mauve",
    light: {
      background: "hsl(220 23% 95%)",
      surface: "hsl(220 22% 98%)",
      accent: "hsl(266 78% 54%)",
      foreground: "hsl(234 16% 35%)",
      border: "hsl(225 14% 83%)",
    },
    dark: {
      background: "hsl(240 21% 15%)",
      surface: "hsl(240 20% 18%)",
      accent: "hsl(267 84% 81%)",
      foreground: "hsl(226 64% 88%)",
      border: "hsl(234 13% 31%)",
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    description: "Alucard porcelain & vampire purple",
    lightLabel: "Alucard light",
    darkLabel: "Dracula night",
    accentLabel: "Purple",
    light: {
      background: "hsl(60 15% 96%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(262 72% 54%)",
      foreground: "hsl(231 15% 18%)",
      border: "hsl(255 18% 86%)",
    },
    dark: {
      background: "hsl(231 15% 18%)",
      surface: "hsl(232 15% 21%)",
      accent: "hsl(265 89% 78%)",
      foreground: "hsl(60 30% 96%)",
      border: "hsl(232 14% 31%)",
    },
  },
  {
    id: "vesper",
    name: "Vesper",
    description: "Minimal obsidian & warm peach",
    lightLabel: "Warm alabaster",
    darkLabel: "Obsidian black",
    accentLabel: "Peach",
    light: {
      background: "hsl(48 24% 96%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(26 67% 45%)",
      foreground: "hsl(0 0% 11%)",
      border: "hsl(40 16% 86%)",
    },
    dark: {
      background: "hsl(0 0% 6%)",
      surface: "hsl(0 0% 9%)",
      accent: "hsl(27 100% 80%)",
      foreground: "hsl(0 0% 95%)",
      border: "hsl(0 0% 16%)",
    },
  },
  {
    id: "t3-chat",
    name: "T3 Chat",
    description: "Rose parchment & berry wine",
    lightLabel: "Blush ivory",
    darkLabel: "Deep wine",
    accentLabel: "Magenta",
    light: {
      background: "hsl(330 33% 97%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(330 47% 43%)",
      foreground: "hsl(326 34% 18%)",
      border: "hsl(325 26% 86%)",
    },
    dark: {
      background: "hsl(323 17% 9%)",
      surface: "hsl(322 16% 12%)",
      accent: "hsl(329 65% 65%)",
      foreground: "hsl(325 36% 94%)",
      border: "hsl(321 16% 21%)",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    description: "Neon twilight & storm blue",
    lightLabel: "Daylight mist",
    darkLabel: "Night indigo",
    accentLabel: "Electric blue",
    light: {
      background: "hsl(227 25% 93%)",
      surface: "hsl(225 29% 97%)",
      accent: "hsl(215 81% 52%)",
      foreground: "hsl(224 27% 24%)",
      border: "hsl(224 24% 82%)",
    },
    dark: {
      background: "hsl(235 19% 13%)",
      surface: "hsl(230 24% 18%)",
      accent: "hsl(221 89% 72%)",
      foreground: "hsl(229 73% 86%)",
      border: "hsl(229 24% 29%)",
    },
  },
  {
    id: "nord",
    name: "Nord",
    description: "Snow Storm & Polar Night frost",
    lightLabel: "Snow Storm",
    darkLabel: "Polar Night",
    accentLabel: "Frost cyan",
    light: {
      background: "hsl(218 27% 94%)",
      surface: "hsl(216 45% 98%)",
      accent: "hsl(213 32% 50%)",
      foreground: "hsl(220 16% 22%)",
      border: "hsl(219 24% 84%)",
    },
    dark: {
      background: "hsl(220 16% 22%)",
      surface: "hsl(222 16% 26%)",
      accent: "hsl(193 43% 67%)",
      foreground: "hsl(218 27% 94%)",
      border: "hsl(220 16% 34%)",
    },
  },
  {
    id: "poimandres",
    name: "Poimandres",
    description: "Cool slate, crisp mist and seafoam mint",
    lightLabel: "Cool mist",
    darkLabel: "Storm slate",
    accentLabel: "Seafoam mint",
    light: {
      background: "hsl(214 33% 96%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(168 62% 33%)",
      foreground: "hsl(226 19% 16%)",
      border: "hsl(218 22% 85%)",
    },
    dark: {
      background: "hsl(226 19% 13%)",
      surface: "hsl(226 19% 17%)",
      accent: "hsl(167 71% 63%)",
      foreground: "hsl(209 74% 94%)",
      border: "hsl(228 15% 26%)",
    },
  },
  {
    id: "vitesse",
    name: "Vitesse",
    description: "Minimal paper & obsidian with forest sage",
    lightLabel: "Pure paper",
    darkLabel: "Obsidian charcoal",
    accentLabel: "Vitesse sage",
    light: {
      background: "hsl(0 0% 98%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(154 58% 26%)",
      foreground: "hsl(70 6% 22%)",
      border: "hsl(0 0% 88%)",
    },
    dark: {
      background: "hsl(0 0% 7%)",
      surface: "hsl(0 0% 10%)",
      accent: "hsl(154 32% 44%)",
      foreground: "hsl(46 18% 83%)",
      border: "hsl(0 0% 18%)",
    },
  },
  {
    id: "night-owl",
    name: "Night Owl",
    description: "Daylight porcelain & midnight navy",
    lightLabel: "Owl light",
    darkLabel: "Midnight navy",
    accentLabel: "Cyan blue",
    light: {
      background: "hsl(0 0% 98%)",
      surface: "hsl(0 0% 100%)",
      accent: "hsl(182 86% 33%)",
      foreground: "hsl(243 14% 29%)",
      border: "hsl(0 0% 85%)",
    },
    dark: {
      background: "hsl(207 95% 8%)",
      surface: "hsl(207 69% 14%)",
      accent: "hsl(221 100% 75%)",
      foreground: "hsl(217 34% 88%)",
      border: "hsl(207 48% 22%)",
    },
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    description: "Rosé Pine Dawn & dark velvet pine",
    lightLabel: "Rosé Pine Dawn",
    darkLabel: "Rosé Pine",
    accentLabel: "Pine & rose",
    light: {
      background: "hsl(32 57% 95%)",
      surface: "hsl(35 100% 98%)",
      accent: "hsl(197 53% 34%)",
      foreground: "hsl(248 19% 40%)",
      border: "hsl(20 12% 86%)",
    },
    dark: {
      background: "hsl(249 22% 12%)",
      surface: "hsl(247 23% 15%)",
      accent: "hsl(2 55% 83%)",
      foreground: "hsl(245 50% 91%)",
      border: "hsl(249 15% 28%)",
    },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    description: "Warm retro parchment & hard dark contrast",
    lightLabel: "Light Default",
    darkLabel: "Dark Hard",
    accentLabel: "Retro orange",
    light: {
      background: "hsl(48 87% 88%)",
      surface: "hsl(49 79% 94%)",
      accent: "hsl(19 96% 35%)",
      foreground: "hsl(20 5% 22%)",
      border: "hsl(41 37% 73%)",
    },
    dark: {
      background: "hsl(195 6% 12%)",
      surface: "hsl(0 0% 16%)",
      accent: "hsl(27 99% 55%)",
      foreground: "hsl(44 57% 81%)",
      border: "hsl(24 7% 29%)",
    },
  },
] as const;

export const COLOR_MODES: readonly {
  id: ColorMode;
  label: string;
  description: string;
}[] = [
  {
    id: "light",
    label: "Light",
    description: "Always use the light palette",
  },
  {
    id: "dark",
    label: "Dark",
    description: "Always use the dark palette",
  },
  {
    id: "system",
    label: "System",
    description: "Match your device appearance",
  },
] as const;

export function isKirokuTheme(value: unknown): value is KirokuTheme {
  return (
    typeof value === "string" &&
    (KIROKU_THEME_IDS as readonly string[]).includes(value)
  );
}

export function isColorMode(value: unknown): value is ColorMode {
  return (
    typeof value === "string" &&
    (COLOR_MODE_IDS as readonly string[]).includes(value)
  );
}

export function resolveColorMode(
  mode: ColorMode,
  systemScheme: "light" | "dark" | null | undefined
): ResolvedColorMode {
  if (mode === "system") {
    return systemScheme === "dark" ? "dark" : "light";
  }
  return mode;
}

export function toUniwindThemeName(
  theme: KirokuTheme,
  resolvedMode: ResolvedColorMode
): UniwindThemeName {
  return `${theme}-${resolvedMode}`;
}

const THEME_PREFS_STORAGE_KEY = "kiroku.theme.preferences";

export async function loadStoredThemePreferences(): Promise<ThemePreferences> {
  try {
    const raw =
      Platform.OS === "web"
        ? window.localStorage.getItem(THEME_PREFS_STORAGE_KEY)
        : await getItemAsync(THEME_PREFS_STORAGE_KEY);

    if (!raw) {
      return DEFAULT_THEME_PREFERENCES;
    }

    const parsed = JSON.parse(raw) as Partial<ThemePreferences> | null;
    if (parsed && isKirokuTheme(parsed.theme) && isColorMode(parsed.mode)) {
      return { theme: parsed.theme, mode: parsed.mode };
    }
    return DEFAULT_THEME_PREFERENCES;
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export async function saveStoredThemePreferences(
  preferences: ThemePreferences
): Promise<void> {
  const payload = JSON.stringify(preferences);
  try {
    if (Platform.OS === "web") {
      window.localStorage.setItem(THEME_PREFS_STORAGE_KEY, payload);
      return;
    }
    await setItemAsync(THEME_PREFS_STORAGE_KEY, payload);
  } catch {
    // Ignore storage errors
  }
}
