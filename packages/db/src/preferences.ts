import { eq } from "drizzle-orm";

import type { Database } from "./index";
import { userPreferences } from "./schema/preferences";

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
] as const;

export const COLOR_MODE_IDS = ["light", "dark", "system"] as const;

export type KirokuTheme = (typeof KIROKU_THEME_IDS)[number];
export type ColorMode = (typeof COLOR_MODE_IDS)[number];

export interface StoredThemePreferences {
  mode: ColorMode;
  persisted: boolean;
  theme: KirokuTheme;
}

function normalizeTheme(value: string): KirokuTheme {
  return (KIROKU_THEME_IDS as readonly string[]).includes(value)
    ? (value as KirokuTheme)
    : "paper";
}

function normalizeMode(value: string): ColorMode {
  return (COLOR_MODE_IDS as readonly string[]).includes(value)
    ? (value as ColorMode)
    : "light";
}

export async function getUserThemePreferences(
  db: Database,
  userId: string
): Promise<StoredThemePreferences> {
  const [row] = await db
    .select({
      theme: userPreferences.theme,
      mode: userPreferences.mode,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (!row) {
    return {
      theme: "paper",
      mode: "light",
      persisted: false,
    };
  }

  return {
    theme: normalizeTheme(row.theme),
    mode: normalizeMode(row.mode),
    persisted: true,
  };
}

export async function upsertUserThemePreferences(
  db: Database,
  userId: string,
  preferences: { theme: KirokuTheme; mode: ColorMode }
): Promise<StoredThemePreferences> {
  const [row] = await db
    .insert(userPreferences)
    .values({
      userId,
      theme: preferences.theme,
      mode: preferences.mode,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        theme: preferences.theme,
        mode: preferences.mode,
      },
    })
    .returning({
      theme: userPreferences.theme,
      mode: userPreferences.mode,
    });

  return {
    theme: normalizeTheme(row?.theme ?? preferences.theme),
    mode: normalizeMode(row?.mode ?? preferences.mode),
    persisted: true,
  };
}
