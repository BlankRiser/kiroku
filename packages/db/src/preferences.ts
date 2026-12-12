import { and, eq } from "drizzle-orm";

import type { Database } from "./index";
import { ensureWorkspaceUser } from "./memos";
import { tag } from "./schema/memos";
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

export type MemoPreviewLayout = "inline" | "bottom";

export interface StoredMemoDefaults {
  defaultMemoPrivate: boolean;
  defaultTagId: string | null;
  memoPreviewLayout: MemoPreviewLayout;
}

function normalizeMemoPreviewLayout(
  value: string | null | undefined
): MemoPreviewLayout {
  return value === "bottom" ? "bottom" : "inline";
}

export async function getUserMemoDefaults(
  db: Database,
  userId: string
): Promise<StoredMemoDefaults> {
  const [row] = await db
    .select({
      defaultMemoPrivate: userPreferences.defaultMemoPrivate,
      defaultTagId: userPreferences.defaultTagId,
      memoPreviewLayout: userPreferences.memoPreviewLayout,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  return {
    defaultMemoPrivate: Boolean(row?.defaultMemoPrivate),
    defaultTagId: row?.defaultTagId ?? null,
    memoPreviewLayout: normalizeMemoPreviewLayout(row?.memoPreviewLayout),
  };
}

export async function upsertUserMemoDefaults(
  db: Database,
  userId: string,
  defaults: {
    defaultMemoPrivate: boolean;
    defaultTagId: string | null;
    memoPreviewLayout?: MemoPreviewLayout;
  }
): Promise<StoredMemoDefaults> {
  await ensureWorkspaceUser(db, userId);

  let validTagId: string | null = null;
  if (defaults.defaultTagId) {
    const [ownedTag] = await db
      .select({ id: tag.id })
      .from(tag)
      .where(and(eq(tag.id, defaults.defaultTagId), eq(tag.userId, userId)))
      .limit(1);
    validTagId = ownedTag?.id ?? null;
  }

  const nextPreviewLayout = normalizeMemoPreviewLayout(
    defaults.memoPreviewLayout
  );

  const [row] = await db
    .insert(userPreferences)
    .values({
      userId,
      defaultMemoPrivate: defaults.defaultMemoPrivate,
      defaultTagId: validTagId,
      memoPreviewLayout: nextPreviewLayout,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        defaultMemoPrivate: defaults.defaultMemoPrivate,
        defaultTagId: validTagId,
        ...(defaults.memoPreviewLayout === undefined
          ? {}
          : { memoPreviewLayout: nextPreviewLayout }),
      },
    })
    .returning({
      defaultMemoPrivate: userPreferences.defaultMemoPrivate,
      defaultTagId: userPreferences.defaultTagId,
      memoPreviewLayout: userPreferences.memoPreviewLayout,
    });

  return {
    defaultMemoPrivate: Boolean(row?.defaultMemoPrivate),
    defaultTagId: row?.defaultTagId ?? null,
    memoPreviewLayout: normalizeMemoPreviewLayout(row?.memoPreviewLayout),
  };
}
