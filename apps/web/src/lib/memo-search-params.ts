import {
  type DateFilterPreset,
  dateFilterPresetSchema,
  type MemoContentFilter,
  type MemoStatus,
  memoContentFilterSchema,
  memoStatusSchema,
} from "@kiroku/shared/schemas/memo";
import z from "zod";

const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseTagsInput(value: unknown): string[] | undefined {
  const rawParts: string[] = [];
  if (typeof value === "string") {
    rawParts.push(...value.split(","));
  } else if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string") {
        rawParts.push(...item.split(","));
      }
    }
  }

  const normalized = [
    ...new Set(rawParts.map((part) => part.trim()).filter(Boolean)),
  ];
  return normalized.length > 0 ? normalized : undefined;
}

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() ? value : undefined),
  z.string().optional()
);

const optionalDayKey = z.preprocess(
  (value) =>
    typeof value === "string" && DAY_KEY_REGEX.test(value.trim())
      ? value.trim()
      : undefined,
  z.string().optional()
);

const optionalDatePreset = z.preprocess(
  (value) => (typeof value === "string" ? value : undefined),
  dateFilterPresetSchema.optional().catch(undefined)
);

const optionalTagsParam = z.preprocess(
  parseTagsInput,
  z.array(z.string()).optional()
);

const optionalContentFilter = z.preprocess(
  (value) => (typeof value === "string" ? value : undefined),
  memoContentFilterSchema.optional().catch(undefined)
);

const optionalMemoStatus = z.preprocess(
  (value) => (typeof value === "string" ? value : undefined),
  memoStatusSchema.optional().catch(undefined)
);

export const memoRouteSearchSchema = z.object({
  q: optionalNonEmptyString,
  tags: optionalTagsParam,
  view: optionalDatePreset,
  from: optionalDayKey,
  to: optionalDayKey,
  memoId: optionalNonEmptyString,
  type: optionalContentFilter,
  status: optionalMemoStatus,
});

export type MemoRouteSearch = z.infer<typeof memoRouteSearchSchema>;

export interface MemoFilterState {
  contentFilter: MemoContentFilter;
  customDateFrom: string;
  customDateTo: string;
  datePreset: DateFilterPreset;
  focusedMemoId: string | null;
  searchQuery: string;
  selectedTagIds: string[];
  viewStatus: MemoStatus;
}

export const DEFAULT_MEMO_FILTERS: MemoFilterState = {
  searchQuery: "",
  selectedTagIds: [],
  datePreset: "all",
  customDateFrom: "",
  customDateTo: "",
  focusedMemoId: null,
  contentFilter: "all",
  viewStatus: "active",
};

export function parseMemoFiltersFromSearch(
  search: MemoRouteSearch | Record<string, unknown> | undefined
): MemoFilterState {
  if (!search) {
    return DEFAULT_MEMO_FILTERS;
  }

  const parsed = memoRouteSearchSchema.safeParse(search);
  if (!parsed.success) {
    return DEFAULT_MEMO_FILTERS;
  }

  const { data } = parsed;
  const datePreset: DateFilterPreset = data.view ?? "all";
  return {
    searchQuery: data.q ?? "",
    selectedTagIds: data.tags ?? [],
    datePreset,
    customDateFrom: datePreset === "custom" ? (data.from ?? "") : "",
    customDateTo: datePreset === "custom" ? (data.to ?? "") : "",
    focusedMemoId: data.memoId ?? null,
    contentFilter: data.type ?? "all",
    viewStatus: data.status ?? "active",
  };
}

export function buildMemoRouteSearch(
  filters: MemoFilterState
): MemoRouteSearch {
  const nextSearch: MemoRouteSearch = {};

  if (filters.searchQuery.trim().length > 0) {
    nextSearch.q = filters.searchQuery;
  }
  if (filters.selectedTagIds.length > 0) {
    nextSearch.tags = filters.selectedTagIds;
  }
  if (filters.datePreset !== "all") {
    nextSearch.view = filters.datePreset;
    if (filters.datePreset === "custom") {
      if (filters.customDateFrom) {
        nextSearch.from = filters.customDateFrom;
      }
      if (filters.customDateTo) {
        nextSearch.to = filters.customDateTo;
      }
    }
  }
  if (filters.focusedMemoId) {
    nextSearch.memoId = filters.focusedMemoId;
  }
  if (filters.contentFilter !== "all") {
    nextSearch.type = filters.contentFilter;
  }
  if (filters.viewStatus !== "active") {
    nextSearch.status = filters.viewStatus;
  }

  return nextSearch;
}
