import { dateFilterPresetSchema } from "@kiroku/shared/schemas/memo";
import z from "zod";

export const todoDateFilterPresetSchema = z.union([
  z.literal("active"),
  z.literal("incomplete"),
  dateFilterPresetSchema,
]);

export type TodoDateFilterPreset = z.infer<typeof todoDateFilterPresetSchema>;

const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

const optionalTodoDatePreset = z.preprocess(
  (value) => (typeof value === "string" ? value : undefined),
  todoDateFilterPresetSchema.optional().catch(undefined)
);

export const todoRouteSearchSchema = z.object({
  q: optionalNonEmptyString,
  listId: optionalNonEmptyString,
  view: optionalTodoDatePreset,
  from: optionalDayKey,
  to: optionalDayKey,
});

export type TodoRouteSearch = z.infer<typeof todoRouteSearchSchema>;

export interface TodoFilterState {
  customDateFrom: string;
  customDateTo: string;
  datePreset: TodoDateFilterPreset;
  searchQuery: string;
  selectedListId: string | null;
}

export const DEFAULT_TODO_FILTERS: TodoFilterState = {
  searchQuery: "",
  selectedListId: null,
  datePreset: "active",
  customDateFrom: "",
  customDateTo: "",
};

export function parseTodoFiltersFromSearch(
  search: TodoRouteSearch | Record<string, unknown> | undefined
): TodoFilterState {
  if (!search) {
    return DEFAULT_TODO_FILTERS;
  }

  const parsed = todoRouteSearchSchema.safeParse(search);
  if (!parsed.success) {
    return DEFAULT_TODO_FILTERS;
  }

  const { data } = parsed;
  const datePreset: TodoDateFilterPreset = data.view ?? "active";
  return {
    searchQuery: data.q ?? "",
    selectedListId: data.listId ?? null,
    datePreset,
    customDateFrom: datePreset === "custom" ? (data.from ?? "") : "",
    customDateTo: datePreset === "custom" ? (data.to ?? "") : "",
  };
}

export function serializeTodoFiltersToSearch(
  filters: TodoFilterState
): TodoRouteSearch {
  return {
    q: filters.searchQuery.trim() ? filters.searchQuery.trim() : undefined,
    listId: filters.selectedListId ?? undefined,
    view: filters.datePreset === "active" ? undefined : filters.datePreset,
    from:
      filters.datePreset === "custom" && filters.customDateFrom
        ? filters.customDateFrom
        : undefined,
    to:
      filters.datePreset === "custom" && filters.customDateTo
        ? filters.customDateTo
        : undefined,
  };
}
