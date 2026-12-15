import {
  LINK_PREVIEW_STYLES,
  type LinkPreviewStyle,
  type MapStyleId,
  type MemoDisplayLength,
  type MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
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
  "poimandres",
  "vitesse",
  "night-owl",
  "rose-pine",
  "gruvbox",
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

export type {
  LinkPreviewStyle,
  MapStyleId,
  MemoDisplayLength,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";

export const DEFAULT_MAX_UPLOAD_SIZE_MB = 15;
export const MIN_MAX_UPLOAD_SIZE_MB = 1;
export const MAX_MAX_UPLOAD_SIZE_MB = 100;

export interface StoredMemoDefaults {
  defaultMemoPrivate: boolean;
  defaultTagId: string | null;
  linkPreviewStyle: LinkPreviewStyle;
  mapStyle: MapStyleId;
  maxUploadSizeMb: number;
  memoDisplayLength: MemoDisplayLength;
  memoPreviewLayout: MemoPreviewLayout;
}

function normalizeMemoPreviewLayout(
  value: string | null | undefined
): MemoPreviewLayout {
  return value === "bottom" ? "bottom" : "inline";
}

function normalizeMemoDisplayLength(
  value: string | null | undefined
): MemoDisplayLength {
  return value === "full" ? "full" : "cropped";
}

function normalizeLinkPreviewStyle(
  value: string | null | undefined
): LinkPreviewStyle {
  return (LINK_PREVIEW_STYLES as readonly string[]).includes(value ?? "")
    ? (value as LinkPreviewStyle)
    : "card";
}

function normalizeMapStyle(value: string | null | undefined): MapStyleId {
  if (value === "versatiles" || value === "liberty") {
    return value;
  }
  return "osm";
}

function normalizeMaxUploadSizeMb(value: number | null | undefined): number {
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_MAX_UPLOAD_SIZE_MB &&
    value <= MAX_MAX_UPLOAD_SIZE_MB
  ) {
    return Math.round(value);
  }
  return DEFAULT_MAX_UPLOAD_SIZE_MB;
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
      memoDisplayLength: userPreferences.memoDisplayLength,
      linkPreviewStyle: userPreferences.linkPreviewStyle,
      mapStyle: userPreferences.mapStyle,
      maxUploadSizeMb: userPreferences.maxUploadSizeMb,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  return {
    defaultMemoPrivate: Boolean(row?.defaultMemoPrivate),
    defaultTagId: row?.defaultTagId ?? null,
    memoPreviewLayout: normalizeMemoPreviewLayout(row?.memoPreviewLayout),
    memoDisplayLength: normalizeMemoDisplayLength(row?.memoDisplayLength),
    linkPreviewStyle: normalizeLinkPreviewStyle(row?.linkPreviewStyle),
    mapStyle: normalizeMapStyle(row?.mapStyle),
    maxUploadSizeMb: normalizeMaxUploadSizeMb(row?.maxUploadSizeMb),
  };
}

export async function upsertUserMemoDefaults(
  db: Database,
  userId: string,
  defaults: {
    defaultMemoPrivate: boolean;
    defaultTagId: string | null;
    linkPreviewStyle?: LinkPreviewStyle;
    mapStyle?: MapStyleId;
    maxUploadSizeMb?: number;
    memoDisplayLength?: MemoDisplayLength;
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
  const nextDisplayLength = normalizeMemoDisplayLength(
    defaults.memoDisplayLength
  );
  const nextLinkPreviewStyle = normalizeLinkPreviewStyle(
    defaults.linkPreviewStyle
  );
  const nextMapStyle = normalizeMapStyle(defaults.mapStyle);
  const nextMaxUploadSizeMb = normalizeMaxUploadSizeMb(
    defaults.maxUploadSizeMb
  );

  const [row] = await db
    .insert(userPreferences)
    .values({
      userId,
      defaultMemoPrivate: defaults.defaultMemoPrivate,
      defaultTagId: validTagId,
      memoPreviewLayout: nextPreviewLayout,
      memoDisplayLength: nextDisplayLength,
      linkPreviewStyle: nextLinkPreviewStyle,
      mapStyle: nextMapStyle,
      maxUploadSizeMb: nextMaxUploadSizeMb,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        defaultMemoPrivate: defaults.defaultMemoPrivate,
        defaultTagId: validTagId,
        ...(defaults.memoPreviewLayout === undefined
          ? {}
          : { memoPreviewLayout: nextPreviewLayout }),
        ...(defaults.memoDisplayLength === undefined
          ? {}
          : { memoDisplayLength: nextDisplayLength }),
        ...(defaults.linkPreviewStyle === undefined
          ? {}
          : { linkPreviewStyle: nextLinkPreviewStyle }),
        ...(defaults.mapStyle === undefined ? {} : { mapStyle: nextMapStyle }),
        ...(defaults.maxUploadSizeMb === undefined
          ? {}
          : { maxUploadSizeMb: nextMaxUploadSizeMb }),
      },
    })
    .returning({
      defaultMemoPrivate: userPreferences.defaultMemoPrivate,
      defaultTagId: userPreferences.defaultTagId,
      memoPreviewLayout: userPreferences.memoPreviewLayout,
      memoDisplayLength: userPreferences.memoDisplayLength,
      linkPreviewStyle: userPreferences.linkPreviewStyle,
      mapStyle: userPreferences.mapStyle,
      maxUploadSizeMb: userPreferences.maxUploadSizeMb,
    });

  return {
    defaultMemoPrivate: Boolean(row?.defaultMemoPrivate),
    defaultTagId: row?.defaultTagId ?? null,
    memoPreviewLayout: normalizeMemoPreviewLayout(row?.memoPreviewLayout),
    memoDisplayLength: normalizeMemoDisplayLength(row?.memoDisplayLength),
    linkPreviewStyle: normalizeLinkPreviewStyle(row?.linkPreviewStyle),
    mapStyle: normalizeMapStyle(row?.mapStyle),
    maxUploadSizeMb: normalizeMaxUploadSizeMb(row?.maxUploadSizeMb),
  };
}
