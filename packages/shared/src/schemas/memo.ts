import z from "zod";

import { isValidTagColor, type TagColor } from "../constants/tags";
import {
  MEDIA_TITLE_KIND_VALUES,
  MUSIC_PREVIEW_KIND_VALUES,
  RICH_LINK_AVAILABILITY_VALUES,
  RICH_LINK_META_KINDS,
  RICH_LINK_SOURCE_VALUES,
} from "../utils/commerce";
import { MAP_PROVIDER_IDS } from "../utils/maps";

export const tagColorSchema = z
  .string()
  .trim()
  .refine(isValidTagColor, "Invalid tag color")
  .transform((val) => val as TagColor);

export const tagSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  name: z.string().trim().min(1).max(64),
  color: tagColorSchema,
  memoCount: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TagItem = z.infer<typeof tagSchema>;

export const memoSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  parentId: z.string().nullable().default(null),
  replyCount: z.number().int().nonnegative().default(0),
  content: z.string(),
  tagIds: z.array(z.string()),
  tagKeys: z.string(),
  searchText: z.string(),
  isPrivate: z.boolean().default(false),
  isLocked: z.boolean().default(false),
  isPinned: z.boolean().default(false),
  archivedAt: z.string().nullable().default(null),
  deletedAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
  editedAt: z.string().nullable(),
});

export type MemoItem = z.infer<typeof memoSchema>;

export const mapProviderIdSchema = z.enum(MAP_PROVIDER_IDS);

export const mapLocationSchema = z.object({
  provider: mapProviderIdSchema,
  providerName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  zoom: z.number().optional(),
  label: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  hasMarker: z.boolean(),
  resolvedUrl: z.string(),
});

export const richLinkMetaSchema = z.object({
  album: z.string().nullable().optional(),
  artist: z.string().nullable().optional(),
  audioUrl: z.string().nullable().optional(),
  authors: z.array(z.string()).nullable().optional(),
  availability: z.enum(RICH_LINK_AVAILABILITY_VALUES).nullable().optional(),
  brand: z.string().nullable().optional(),
  cast: z.array(z.string()).nullable().optional(),
  currency: z.string().nullable().optional(),
  developer: z.string().nullable().optional(),
  director: z.string().nullable().optional(),
  discountPercent: z.number().nullable().optional(),
  durationSeconds: z.number().nullable().optional(),
  eventDate: z.string().nullable().optional(),
  externalId: z.string().nullable().optional(),
  genres: z.array(z.string()).nullable().optional(),
  highPrice: z.number().nullable().optional(),
  kind: z.enum(RICH_LINK_META_KINDS),
  mediaType: z.enum(MEDIA_TITLE_KIND_VALUES).nullable().optional(),
  metacriticScore: z.number().nullable().optional(),
  musicKind: z.enum(MUSIC_PREVIEW_KIND_VALUES).nullable().optional(),
  pages: z.number().nullable().optional(),
  platforms: z.array(z.string()).nullable().optional(),
  playerCount: z.number().nullable().optional(),
  price: z.number().nullable().optional(),
  priceFormatted: z.string().nullable().optional(),
  publisher: z.string().nullable().optional(),
  rating: z.number().nullable().optional(),
  releaseDate: z.string().nullable().optional(),
  releaseYear: z.number().nullable().optional(),
  reviewCount: z.number().nullable().optional(),
  runtimeMinutes: z.number().nullable().optional(),
  source: z.enum(RICH_LINK_SOURCE_VALUES).nullable().optional(),
  venue: z.string().nullable().optional(),
});

export const linkPreviewSchema = z.object({
  url: z.string().url(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  image: z.string().nullable(),
  favicon: z.string().nullable(),
  siteName: z.string().nullable(),
  domain: z.string(),
  status: z.enum(["ok", "error"]),
  location: mapLocationSchema.nullable().optional(),
  richMeta: richLinkMetaSchema.nullable().optional(),
  fetchedAt: z.string(),
});

export type LinkPreviewItem = z.infer<typeof linkPreviewSchema>;

export const MEMO_STATUS_VALUES = ["active", "archived", "trashed"] as const;
export const memoStatusSchema = z.enum(MEMO_STATUS_VALUES);
export type MemoStatus = z.infer<typeof memoStatusSchema>;

export const MEMO_CONTENT_FILTERS = [
  "all",
  "links",
  "media",
  "tasks",
  "pinned",
  "private",
] as const;
export const memoContentFilterSchema = z.enum(MEMO_CONTENT_FILTERS);
export type MemoContentFilter = z.infer<typeof memoContentFilterSchema>;

export const memoListInputSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(30),
  search: z.string().trim().optional(),
  tagIds: z.array(z.string()).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: memoStatusSchema.default("active"),
  parentId: z.string().min(1).optional(),
  contentFilter: memoContentFilterSchema.optional(),
});

export type MemoListInput = z.infer<typeof memoListInputSchema>;

export const memoListOutputSchema = z.object({
  items: z.array(memoSchema),
  nextCursor: z.string().nullable(),
  totalCount: z.number().int().nonnegative().optional(),
});

export type MemoListOutput = z.infer<typeof memoListOutputSchema>;

export const createMemoInputSchema = z.object({
  id: z.string().min(1).optional(),
  parentId: z.string().min(1).nullable().optional(),
  content: z.string().trim().min(1, "Memo content cannot be empty"),
  tagIds: z.array(z.string()).optional(),
  isPrivate: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  createdAt: z.string().optional(),
});

export const updateMemoInputSchema = z.object({
  id: z.string().min(1),
  content: z.string().trim().min(1).optional(),
  tagIds: z.array(z.string()).optional(),
  isPrivate: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  archivedAt: z.string().nullable().optional(),
  deletedAt: z.string().nullable().optional(),
});

export const pinCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "PIN must be exactly 6 digits");

export const privacyStatusSchema = z.object({
  hasPin: z.boolean(),
  isUnlocked: z.boolean(),
  privateMemoCount: z.number().int().nonnegative(),
});

export type PrivacyStatus = z.infer<typeof privacyStatusSchema>;

export const createTagInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, "Tag name is required").max(64),
  color: tagColorSchema.default("sage"),
});

export const updateTagInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(64).optional(),
  color: tagColorSchema.optional(),
});

export const dateFilterPresetSchema = z.enum([
  "all",
  "today",
  "yesterday",
  "week",
  "month",
  "custom",
]);

export type DateFilterPreset = z.infer<typeof dateFilterPresetSchema>;

export const MEMO_PREVIEW_LAYOUTS = ["inline", "bottom"] as const;
export const memoPreviewLayoutSchema = z.enum(MEMO_PREVIEW_LAYOUTS);
export type MemoPreviewLayout = z.infer<typeof memoPreviewLayoutSchema>;

export const MEMO_DISPLAY_LENGTHS = ["cropped", "full"] as const;
export const memoDisplayLengthSchema = z.enum(MEMO_DISPLAY_LENGTHS);
export type MemoDisplayLength = z.infer<typeof memoDisplayLengthSchema>;

export const LINK_PREVIEW_STYLES = [
  "card",
  "compact",
  "banner",
  "thumb-left",
  "minimal",
  "magazine",
  "pill",
  "commerce",
  "text-only",
] as const;
export const linkPreviewStyleSchema = z.enum(LINK_PREVIEW_STYLES);
export type LinkPreviewStyle = z.infer<typeof linkPreviewStyleSchema>;

export const MAP_STYLE_IDS = ["versatiles", "osm", "liberty"] as const;
export const mapStyleSchema = z.enum(MAP_STYLE_IDS);
export type MapStyleId = z.infer<typeof mapStyleSchema>;

// Future section schemas (Notes & Tasks)
export const noteSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  title: z.string(),
  content: z.string(),
  tagIds: z.array(z.string()),
  pinned: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type NoteItem = z.infer<typeof noteSchema>;

export const taskPrioritySchema = z.enum(["low", "medium", "high"]);

export const taskSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  title: z.string(),
  description: z.string().nullable(),
  completed: z.boolean().default(false),
  priority: taskPrioritySchema.default("medium"),
  dueDate: z.string().nullable(),
  tagIds: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TaskItem = z.infer<typeof taskSchema>;
