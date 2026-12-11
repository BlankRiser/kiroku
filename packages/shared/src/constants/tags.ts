export const TAG_COLOR_IDS = [
  "sage",
  "terracotta",
  "slate",
  "amber",
  "plum",
  "moss",
  "coral",
  "indigo",
] as const;

export type TagPresetColor = (typeof TAG_COLOR_IDS)[number];

export type TagColor = TagPresetColor | `#${string}`;

export interface TagColorMeta {
  dotClass: string;
  hex: `#${string}`;
  id: TagPresetColor;
  label: string;
  pillClass: string;
}

export const HEX_COLOR_REGEX =
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const DEFAULT_TAG_COLOR: TagColorMeta = {
  id: "sage",
  label: "Sage",
  hex: "#4f775d",
  dotClass: "bg-emerald-600 dark:bg-emerald-400",
  pillClass:
    "bg-emerald-500/12 text-emerald-800 border-emerald-500/20 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25",
};

export const TAG_COLORS: readonly TagColorMeta[] = [
  DEFAULT_TAG_COLOR,
  {
    id: "terracotta",
    label: "Terracotta",
    hex: "#c26a4a",
    dotClass: "bg-orange-600 dark:bg-orange-400",
    pillClass:
      "bg-orange-500/12 text-orange-800 border-orange-500/20 dark:bg-orange-400/15 dark:text-orange-300 dark:border-orange-400/25",
  },
  {
    id: "slate",
    label: "Slate",
    hex: "#4b7a9b",
    dotClass: "bg-sky-600 dark:bg-sky-400",
    pillClass:
      "bg-sky-500/12 text-sky-800 border-sky-500/20 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25",
  },
  {
    id: "amber",
    label: "Amber",
    hex: "#c0883e",
    dotClass: "bg-amber-600 dark:bg-amber-400",
    pillClass:
      "bg-amber-500/12 text-amber-800 border-amber-500/20 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/25",
  },
  {
    id: "plum",
    label: "Plum",
    hex: "#7e5a8c",
    dotClass: "bg-purple-600 dark:bg-purple-400",
    pillClass:
      "bg-purple-500/12 text-purple-800 border-purple-500/20 dark:bg-purple-400/15 dark:text-purple-300 dark:border-purple-400/25",
  },
  {
    id: "moss",
    label: "Moss",
    hex: "#6c8243",
    dotClass: "bg-lime-600 dark:bg-lime-400",
    pillClass:
      "bg-lime-500/12 text-lime-800 border-lime-500/20 dark:bg-lime-400/15 dark:text-lime-300 dark:border-lime-400/25",
  },
  {
    id: "coral",
    label: "Coral",
    hex: "#c45764",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    pillClass:
      "bg-rose-500/12 text-rose-800 border-rose-500/20 dark:bg-rose-400/15 dark:text-rose-300 dark:border-rose-400/25",
  },
  {
    id: "indigo",
    label: "Indigo",
    hex: "#54629c",
    dotClass: "bg-indigo-600 dark:bg-indigo-400",
    pillClass:
      "bg-indigo-500/12 text-indigo-800 border-indigo-500/20 dark:bg-indigo-400/15 dark:text-indigo-300 dark:border-indigo-400/25",
  },
] as const;

export const TAG_SWATCH_HEXES: string[] = TAG_COLORS.map((color) => color.hex);

const TAG_COLOR_MAP = new Map<string, TagColorMeta>(
  TAG_COLORS.map((color) => [color.id, color])
);

export function isPresetTagColor(color: string): color is TagPresetColor {
  return TAG_COLOR_MAP.has(color);
}

export function isValidTagColor(color: string): color is TagColor {
  return isPresetTagColor(color) || HEX_COLOR_REGEX.test(color);
}

export function getTagColorMeta(color: string | undefined): TagColorMeta {
  return TAG_COLOR_MAP.get(color ?? "sage") ?? DEFAULT_TAG_COLOR;
}

export function getTagHexColor(color: string | undefined): `#${string}` {
  if (color && HEX_COLOR_REGEX.test(color)) {
    return color as `#${string}`;
  }
  return getTagColorMeta(color).hex;
}

export interface TagBadgePresentation {
  dotClass?: string;
  dotColor?: string;
  pillClass?: string;
  pillStyle?: {
    backgroundColor: string;
    borderColor: string;
    color: string;
  };
}

export function getTagBadgePresentation(
  color: string | undefined
): TagBadgePresentation {
  if (!color || isPresetTagColor(color)) {
    const meta = getTagColorMeta(color);
    return {
      dotClass: meta.dotClass,
      pillClass: meta.pillClass,
    };
  }

  const hex = getTagHexColor(color);
  return {
    dotColor: hex,
    pillStyle: {
      backgroundColor: `color-mix(in oklch, ${hex} 13%, transparent)`,
      borderColor: `color-mix(in oklch, ${hex} 28%, transparent)`,
      color: `color-mix(in oklch, ${hex} 72%, hsl(var(--foreground)))`,
    },
  };
}
