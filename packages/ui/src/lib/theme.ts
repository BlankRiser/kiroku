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

export interface ThemePreferences {
  mode: ColorMode;
  theme: KirokuTheme;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  theme: "paper",
  mode: "light",
};

export const THEME_STORAGE_KEY = "kiroku-theme-preferences";
export const THEME_USER_STORAGE_KEY = "kiroku-theme-user-id";

export interface ThemeDefinition {
  accentLabel: string;
  darkLabel: string;
  description: string;
  id: KirokuTheme;
  lightLabel: string;
  name: string;
}

export const KIROKU_THEMES: readonly ThemeDefinition[] = [
  {
    id: "paper",
    name: "Paper",
    description: "Warm ivory, charcoal and muted sage",
    lightLabel: "Warm ivory",
    darkLabel: "Warm charcoal",
    accentLabel: "Sage",
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Deep forest and soft mint",
    lightLabel: "Soft green-white",
    darkLabel: "Deep forest",
    accentLabel: "Mint",
  },
  {
    id: "latte",
    name: "Latte",
    description: "Cream, coffee and terracotta",
    lightLabel: "Cream",
    darkLabel: "Coffee brown",
    accentLabel: "Terracotta",
  },
  {
    id: "mist",
    name: "Mist",
    description: "Cool grey-blue and slate",
    lightLabel: "Cool grey-blue",
    darkLabel: "Deep slate",
    accentLabel: "Blue",
  },
  {
    id: "dusk",
    name: "Dusk",
    description: "Muted plum and lavender",
    lightLabel: "Soft lavender",
    darkLabel: "Deep plum",
    accentLabel: "Lavender",
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    description: "Latte cream & Mocha mauve",
    lightLabel: "Latte cloud",
    darkLabel: "Mocha base",
    accentLabel: "Mauve",
  },
  {
    id: "dracula",
    name: "Dracula",
    description: "Alucard porcelain & vampire purple",
    lightLabel: "Alucard light",
    darkLabel: "Dracula night",
    accentLabel: "Purple",
  },
  {
    id: "vesper",
    name: "Vesper",
    description: "Minimal obsidian & warm peach",
    lightLabel: "Warm alabaster",
    darkLabel: "Obsidian black",
    accentLabel: "Peach",
  },
  {
    id: "t3-chat",
    name: "T3 Chat",
    description: "Rose parchment & berry wine",
    lightLabel: "Blush ivory",
    darkLabel: "Deep wine",
    accentLabel: "Magenta",
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    description: "Neon twilight & storm blue",
    lightLabel: "Daylight mist",
    darkLabel: "Night indigo",
    accentLabel: "Electric blue",
  },
  {
    id: "nord",
    name: "Nord",
    description: "Snow Storm & Polar Night frost",
    lightLabel: "Snow Storm",
    darkLabel: "Polar Night",
    accentLabel: "Frost cyan",
  },
  {
    id: "poimandres",
    name: "Poimandres",
    description: "Cool slate, crisp mist and seafoam mint",
    lightLabel: "Cool mist",
    darkLabel: "Storm slate",
    accentLabel: "Seafoam mint",
  },
  {
    id: "vitesse",
    name: "Vitesse",
    description: "Minimal paper & obsidian with forest sage",
    lightLabel: "Pure paper",
    darkLabel: "Obsidian charcoal",
    accentLabel: "Vitesse sage",
  },
  {
    id: "night-owl",
    name: "Night Owl",
    description: "Daylight porcelain & midnight navy",
    lightLabel: "Owl light",
    darkLabel: "Midnight navy",
    accentLabel: "Cyan blue",
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    description: "Rosé Pine Dawn & dark velvet pine",
    lightLabel: "Rosé Pine Dawn",
    darkLabel: "Rosé Pine",
    accentLabel: "Pine & rose",
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    description: "Warm retro parchment & hard dark contrast",
    lightLabel: "Light Default",
    darkLabel: "Dark Hard",
    accentLabel: "Retro orange",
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
    description: "Always use the light palette variant",
  },
  {
    id: "dark",
    label: "Dark",
    description: "Always use the dark palette variant",
  },
  {
    id: "system",
    label: "System",
    description: "Follow your operating system setting",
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

export function resolveColorMode(mode: ColorMode): "light" | "dark" {
  if (mode === "dark") {
    return "dark";
  }
  if (
    mode === "system" &&
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function applyTheme(preferences: ThemePreferences): "light" | "dark" {
  const resolved = resolveColorMode(preferences.mode);

  if (typeof document === "undefined") {
    return resolved;
  }

  const root = document.documentElement;
  root.dataset.theme = preferences.theme;

  const isDark = resolved === "dark";
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = resolved;

  return resolved;
}

export function parseStoredThemePreferences(
  raw: string | null
): ThemePreferences {
  if (!raw) {
    return DEFAULT_THEME_PREFERENCES;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return DEFAULT_THEME_PREFERENCES;
    }

    const record = parsed as Record<string, unknown>;
    return {
      theme: isKirokuTheme(record.theme)
        ? record.theme
        : DEFAULT_THEME_PREFERENCES.theme,
      mode: isColorMode(record.mode)
        ? record.mode
        : DEFAULT_THEME_PREFERENCES.mode,
    };
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export function readStoredThemePreferences(): ThemePreferences {
  if (typeof window === "undefined") {
    return DEFAULT_THEME_PREFERENCES;
  }

  try {
    return parseStoredThemePreferences(
      window.localStorage.getItem(THEME_STORAGE_KEY)
    );
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export function writeStoredThemePreferences(
  preferences: ThemePreferences
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
