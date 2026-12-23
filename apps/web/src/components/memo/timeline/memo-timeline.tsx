import {
  deleteMemoOptimistic,
  setMemoPrivacyOptimistic,
  setMemoTagsOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import type {
  LinkPreviewStyle,
  MemoContentFilter,
  MemoDisplayLength,
  MemoItem,
  MemoPreviewLayout,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import {
  formatDateGroupLabel,
  getDateRangeForPreset,
  getLocalDayKey,
} from "@kiroku/shared/utils/dates";
import { extractUrlsFromMarkdown } from "@kiroku/shared/utils/urls";
import { Button } from "@kiroku/ui/components/button";
import { FieldGroup } from "@kiroku/ui/components/field";
import { ScrollArea } from "@kiroku/ui/components/scroll-area";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import { and, eq, gte, type IR, ilike, lte } from "@tanstack/db";
import { useLiveInfiniteQuery, useLiveQuery } from "@tanstack/react-db";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useDebouncedValue } from "@tanstack/react-pacer";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { History, Loader2, Pin, Sparkles, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { MemoComposer } from "@/components/memo/composer/memo-composer";
import { handleDeleteMemoWithUndo } from "@/components/memo/memo-actions/memo-actions-menu";
import { MemoItemRow } from "@/components/memo/memo-item/memo-item-row";
import { MemoFloatingDock } from "@/components/memo/timeline/memo-floating-dock";
import { SearchFilterBar } from "@/components/search/search-filter-bar";
import { useMemoWorkspace } from "@/hooks/use-memo-workspace";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { memosCollection, tagsCollection } from "@/lib/collections";
import { client, orpc } from "@/utils/orpc";

const CHECKBOX_CONTENT_REGEX = /^\s*[-*+]\s+\[[ xX]\]/m;
const MEDIA_URL_REGEX =
  /\.(?:png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|m4v)(?:$|[?#])|\/api\/uploads\//i;

function matchesContentFilter(
  item: MemoItem,
  contentFilter: MemoContentFilter
): boolean {
  if (contentFilter === "all") {
    return true;
  }
  if (contentFilter === "pinned") {
    return item.isPinned;
  }
  if (contentFilter === "private") {
    return item.isPrivate;
  }
  if (item.isLocked) {
    return false;
  }
  if (contentFilter === "links") {
    return extractUrlsFromMarkdown(item.content).length > 0;
  }
  if (contentFilter === "media") {
    return MEDIA_URL_REGEX.test(item.content);
  }
  if (contentFilter === "tasks") {
    return CHECKBOX_CONTENT_REGEX.test(item.content);
  }
  return true;
}

type TimelineRow =
  | {
      count: number;
      key: string;
      type: "pinned-header";
    }
  | {
      count: number;
      dayKey: string;
      key: string;
      label: string;
      type: "date";
    }
  | {
      key: string;
      memo: MemoItem;
      type: "memo";
    }
  | {
      key: string;
      type: "loader";
    };

const PAGE_SIZE = 30;

function compareByDateDesc(a: MemoItem, b: MemoItem): number {
  const byCreated = b.createdAt.localeCompare(a.createdAt);
  if (byCreated !== 0) {
    return byCreated;
  }
  const byUpdated = b.updatedAt.localeCompare(a.updatedAt);
  if (byUpdated !== 0) {
    return byUpdated;
  }
  return b.id.localeCompare(a.id);
}

function buildTimelineRows(
  memos: readonly MemoItem[],
  hasNextPage: boolean
): TimelineRow[] {
  const pinnedMemos: MemoItem[] = [];
  const grouped = new Map<string, MemoItem[]>();

  for (const item of memos) {
    if (item.isPinned) {
      pinnedMemos.push(item);
      continue;
    }
    const dayKey = getLocalDayKey(item.createdAt);
    const list = grouped.get(dayKey);
    if (list) {
      list.push(item);
    } else {
      grouped.set(dayKey, [item]);
    }
  }

  pinnedMemos.sort(compareByDateDesc);

  const result: TimelineRow[] = [];
  if (pinnedMemos.length > 0) {
    result.push({
      type: "pinned-header",
      key: "timeline:pinned",
      count: pinnedMemos.length,
    });
    for (const memo of pinnedMemos) {
      result.push({
        type: "memo",
        key: `memo:${memo.id}`,
        memo,
      });
    }
  }

  const now = new Date();
  for (const [dayKey, dayMemos] of grouped) {
    result.push({
      type: "date",
      key: `date:${dayKey}`,
      dayKey,
      label: formatDateGroupLabel(dayKey, now),
      count: dayMemos.length,
    });
    for (const memo of dayMemos) {
      result.push({
        type: "memo",
        key: `memo:${memo.id}`,
        memo,
      });
    }
  }

  if (hasNextPage) {
    result.push({
      type: "loader",
      key: "timeline:loader",
    });
  }

  return result;
}

function combinePredicates(
  predicates: IR.BasicExpression<boolean>[]
): IR.BasicExpression<boolean> | undefined {
  if (predicates.length === 0) {
    return undefined;
  }
  if (predicates.length === 1) {
    return predicates[0];
  }
  const [first, second, ...rest] = predicates;
  if (!(first && second)) {
    return first;
  }
  return and(first, second, ...rest);
}

function TimelineRowView({
  displayLength,
  editingMemoId,
  hasActiveFilters,
  highlightedMemoId,
  isBatchMode,
  isBatchSelected,
  isFetchingNextPage,
  linkPreviewStyle,
  onCancelEdit,
  onFetchNextClick,
  onStartEditMemo,
  onStatusChanged,
  onToggleBatchSelect,
  onToggleTagFilter,
  onViewInTimeline,
  pendingMemoIds,
  previewLayout,
  row,
  selectedMemoId,
  selectedTagIds,
  tagsById,
}: {
  displayLength: MemoDisplayLength;
  editingMemoId: string | null;
  hasActiveFilters: boolean;
  highlightedMemoId: string | null;
  isBatchMode: boolean;
  isBatchSelected: boolean;
  isFetchingNextPage: boolean;
  linkPreviewStyle: LinkPreviewStyle;
  onCancelEdit: () => void;
  onFetchNextClick: () => void;
  onStartEditMemo: (memoId: string) => void;
  onStatusChanged: () => void;
  onToggleBatchSelect: (memoId: string) => void;
  onToggleTagFilter: (tagId: string) => void;
  onViewInTimeline: (memoId: string) => void;
  pendingMemoIds: ReadonlySet<string>;
  previewLayout: MemoPreviewLayout;
  row: TimelineRow;
  selectedMemoId: string | null;
  selectedTagIds: readonly string[];
  tagsById: ReadonlyMap<string, TagItem>;
}) {
  if (row.type === "pinned-header") {
    return (
      <div className="flex items-center gap-3 px-3.5 pt-2 pb-2 sm:px-4">
        <h2 className="inline-flex items-center gap-1.5 font-heading font-semibold text-primary text-xs uppercase tracking-[0.06em]">
          <Pin className="size-3.5" />
          <span>Pinned</span>
        </h2>
        <span className="h-px flex-1 bg-primary/25" />
        <span className="text-[11px] text-muted-foreground/75 tabular-nums">
          {row.count}
        </span>
      </div>
    );
  }

  if (row.type === "date") {
    return (
      <div className="flex items-center gap-3 px-3.5 pt-5 pb-2 first:pt-1 sm:px-4">
        <h2 className="font-heading font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">
          {row.label}
        </h2>
        <span className="h-px flex-1 bg-border/75" />
        <span className="text-[11px] text-muted-foreground/75 tabular-nums">
          {row.count}
        </span>
      </div>
    );
  }

  if (row.type === "memo") {
    return (
      <div className="pb-1">
        <MemoItemRow
          displayLength={displayLength}
          isBatchMode={isBatchMode}
          isBatchSelected={isBatchSelected}
          isEditing={editingMemoId === row.memo.id}
          isHighlighted={highlightedMemoId === row.memo.id}
          isPending={pendingMemoIds.has(row.memo.id)}
          isSelected={selectedMemoId === row.memo.id}
          linkPreviewStyle={linkPreviewStyle}
          memo={row.memo}
          onCancelEdit={onCancelEdit}
          onStartEdit={onStartEditMemo}
          onStatusChanged={onStatusChanged}
          onTagClick={onToggleTagFilter}
          onToggleBatchSelect={onToggleBatchSelect}
          onViewInTimeline={hasActiveFilters ? onViewInTimeline : undefined}
          previewLayout={previewLayout}
          selectedTagIds={selectedTagIds}
          tagsById={tagsById}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center py-4">
      {isFetchingNextPage ? (
        <span className="inline-flex items-center gap-2 text-muted-foreground text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          <span>Loading older memos...</span>
        </span>
      ) : (
        <Button
          onClick={onFetchNextClick}
          size="xs"
          type="button"
          variant="ghost"
        >
          Load older memos
        </Button>
      )}
    </div>
  );
}

function TimelineEmptyState({
  clearFilters,
  focusedMemoId,
  hasActiveFilters,
  onStartWritingClick,
}: {
  clearFilters: () => void;
  focusedMemoId: string | null;
  hasActiveFilters: boolean;
  onStartWritingClick: () => void;
}) {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-border/70 border-dashed bg-muted/25 px-6 py-10 text-center"
      initial={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      {hasActiveFilters ? (
        <div className="space-y-3">
          <p className="font-medium text-foreground text-sm">
            {focusedMemoId
              ? "Linked memo could not be found"
              : "No memos match your current filters"}
          </p>
          <p className="text-muted-foreground text-xs">
            {focusedMemoId
              ? "It may have been deleted or belong to another account."
              : "Try adjusting your search query, tags, or date range."}
          </p>
          <Button
            onClick={clearFilters}
            size="sm"
            type="button"
            variant="outline"
          >
            {focusedMemoId ? "Show all memos" : "Clear filters"}
          </Button>
        </div>
      ) : (
        <div className="mx-auto max-w-sm space-y-2.5">
          <div className="mx-auto flex size-9 items-center justify-center rounded-xl bg-accent/60 text-primary">
            <Sparkles className="size-4" />
          </div>
          <p className="font-medium text-foreground text-sm">
            Your stream starts here
          </p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Type a quick thought, link, or Markdown checklist above and press{" "}
            <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
              Enter
            </kbd>{" "}
            to save it immediately.
          </p>
          <Button
            onClick={onStartWritingClick}
            size="xs"
            type="button"
            variant="outline"
          >
            Start writing
          </Button>
        </div>
      )}
    </motion.div>
  );
}

export function MemoTimeline() {
  const {
    searchQuery,
    selectedTagIds,
    toggleTagFilter,
    datePreset,
    customDateFrom,
    customDateTo,
    setDatePreset,
    setCustomDateFrom,
    setCustomDateTo,
    contentFilter,
    viewStatus,
    focusedMemoId,
    hasActiveFilters,
    clearFilters,
    selectedMemoId,
    setSelectedMemoId,
    editingMemoId,
    setEditingMemoId,
    highlightedMemoId,
    setHighlightedMemoId,
    pendingMemoIds,
    composerRef,
  } = useMemoWorkspace();

  const queryClient = useQueryClient();
  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const [pendingScrollToMemoId, setPendingScrollToMemoId] = useState<
    string | null
  >(null);
  const [jumpDateOpen, setJumpDateOpen] = useState(false);
  const [dismissedOnThisDay, setDismissedOnThisDay] = useState(false);
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isScrolledDown, setIsScrolledDown] = useState(false);

  const memoDefaultsQuery = useQuery({
    ...orpc.preferences.getMemoDefaults.queryOptions(),
    staleTime: 30_000,
  });
  const previewLayout: MemoPreviewLayout =
    memoDefaultsQuery.data?.memoPreviewLayout ?? "inline";
  const displayLength: MemoDisplayLength =
    memoDefaultsQuery.data?.memoDisplayLength ?? "cropped";
  const linkPreviewStyle: LinkPreviewStyle =
    memoDefaultsQuery.data?.linkPreviewStyle ?? "card";

  const [debouncedSearchQuery, searchDebouncer] = useDebouncedValue(
    searchQuery,
    { wait: 220 },
    (state) => ({ isPending: state.isPending })
  );
  const trimmedSearch = debouncedSearchQuery.trim();
  const { dateFrom, dateTo } = useMemo(
    () => getDateRangeForPreset(datePreset, customDateFrom, customDateTo),
    [customDateFrom, customDateTo, datePreset]
  );

  const { data: tags = [] } = useLiveQuery((q) =>
    q.from({ tag: tagsCollection }).orderBy(({ tag }) => tag.name, "asc")
  );

  const tagsById = useMemo(
    () => new Map<string, TagItem>(tags.map((tag) => [tag.id, tag])),
    [tags]
  );

  const { isSignedIn, isUnlocked, ensurePinReady } = usePrivateMemos();

  const liveQueryKey = useMemo(
    () => [
      "memo-timeline",
      focusedMemoId ?? "",
      trimmedSearch,
      [...selectedTagIds].sort().join(","),
      dateFrom ?? "",
      dateTo ?? "",
      isUnlocked ? "unlocked" : "locked",
    ],
    [dateFrom, dateTo, focusedMemoId, isUnlocked, selectedTagIds, trimmedSearch]
  );

  const {
    data: memos = [],
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useLiveInfiniteQuery(
    (q) => {
      const base = q.from({ m: memosCollection });

      if (focusedMemoId) {
        return base
          .where(({ m }) => eq(m.id, focusedMemoId))
          .orderBy(({ m }) => m.isPinned, "desc")
          .orderBy(({ m }) => m.createdAt, "desc")
          .orderBy(({ m }) => m.id, "desc");
      }

      const hasQueryFilters = Boolean(
        trimmedSearch || selectedTagIds.length > 0 || dateFrom || dateTo
      );

      const filtered = hasQueryFilters
        ? base.where(({ m }) => {
            const predicates: IR.BasicExpression<boolean>[] = [];
            if (trimmedSearch) {
              predicates.push(ilike(m.searchText, `%${trimmedSearch}%`));
            }
            for (const tagId of selectedTagIds) {
              predicates.push(ilike(m.tagKeys, `%,${tagId},%`));
            }
            if (dateFrom) {
              predicates.push(gte(m.createdAt, dateFrom));
            }
            if (dateTo) {
              predicates.push(lte(m.createdAt, dateTo));
            }
            return combinePredicates(predicates) ?? ilike(m.searchText, "%");
          })
        : base;

      return filtered
        .orderBy(({ m }) => m.isPinned, "desc")
        .orderBy(({ m }) => m.createdAt, "desc")
        .orderBy(({ m }) => m.id, "desc");
    },
    {
      queryKey: liveQueryKey,
      pageSize: PAGE_SIZE,
    }
  );

  const statusListQuery = useQuery({
    ...orpc.memos.list.queryOptions({
      input: {
        status: viewStatus,
        limit: 100,
        search: trimmedSearch || undefined,
        tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
        dateFrom,
        dateTo,
        contentFilter: contentFilter === "all" ? undefined : contentFilter,
      },
    }),
    enabled: viewStatus !== "active",
    staleTime: 10_000,
  });

  const handleStatusChanged = useCallback(() => {
    queryClient
      .invalidateQueries({ queryKey: ["memos"] })
      .catch(() => undefined);
    statusListQuery.refetch().catch(() => undefined);
  }, [queryClient, statusListQuery]);

  const handleEmptyTrash = useCallback(async () => {
    try {
      const res = await client.memos.emptyTrash();
      await statusListQuery.refetch();
      toast.success(
        `Emptied trash (${res.deletedCount} ${res.deletedCount === 1 ? "memo" : "memos"})`
      );
    } catch {
      toast.error("Could not empty trash");
    }
  }, [statusListQuery]);

  const hasLoadedOnceRef = useRef(false);
  const stableMemosRef = useRef<MemoItem[]>([]);

  useEffect(() => {
    if (!isLoading) {
      hasLoadedOnceRef.current = true;
      stableMemosRef.current = memos;
    }
  }, [isLoading, memos]);

  const isInitialLoading =
    viewStatus === "active"
      ? isLoading && !hasLoadedOnceRef.current
      : statusListQuery.isLoading;
  const isSearchUpdating =
    searchDebouncer.state.isPending ||
    (viewStatus === "active" && isLoading && hasLoadedOnceRef.current);
  const activeFilteredMemos = useMemo(() => {
    const baseList =
      isLoading && hasLoadedOnceRef.current ? stableMemosRef.current : memos;
    if (contentFilter === "all") {
      return baseList;
    }
    return baseList.filter((item) => matchesContentFilter(item, contentFilter));
  }, [contentFilter, isLoading, memos]);

  const displayMemos =
    viewStatus === "active"
      ? activeFilteredMemos
      : (statusListQuery.data?.items ?? []);

  const rows = useMemo<TimelineRow[]>(
    () =>
      buildTimelineRows(
        displayMemos,
        viewStatus === "active" && Boolean(hasNextPage)
      ),
    [displayMemos, hasNextPage, viewStatus]
  );

  const rowIndexByMemoId = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (row?.type === "memo") {
        map.set(row.memo.id, i);
      }
    }
    return map;
  }, [rows]);

  const memoIdsInOrder = useMemo(
    () =>
      rows
        .filter(
          (row): row is Extract<TimelineRow, { type: "memo" }> =>
            row.type === "memo"
        )
        .map((row) => row.memo.id),
    [rows]
  );

  const rowsRef = useRef<TimelineRow[]>([]);
  rowsRef.current = rows;

  const estimateSize = useCallback((index: number) => {
    const row = rowsRef.current[index];
    if (!row) {
      return 120;
    }
    if (row.type === "date" || row.type === "pinned-header") {
      return 42;
    }
    if (row.type === "loader") {
      return 56;
    }
    return 136;
  }, []);

  const getItemKey = useCallback(
    (index: number) => rowsRef.current[index]?.key ?? index,
    []
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize,
    getItemKey,
    overscan: 6,
  });

  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    const last = virtualItems.at(-1);
    if (!last) {
      return;
    }
    if (last.index >= rows.length - 4 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage().catch(() => undefined);
    }
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    rows.length,
    virtualItems,
  ]);

  // Delegated click selection for memo rows without attaching handlers to <article>
  useEffect(() => {
    const container = scrollParentRef.current;
    if (!container) {
      return;
    }
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) {
        return;
      }
      if (
        target.closest(
          "a, button, input, textarea, video, iframe, [role='menu'], [data-memo-preview]"
        )
      ) {
        return;
      }
      const article = target.closest<HTMLElement>("[data-memo-id]");
      const { memoId } = article?.dataset ?? {};
      if (memoId) {
        setSelectedMemoId(memoId);
      }
    };
    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [setSelectedMemoId]);

  useEffect(() => {
    const container = scrollParentRef.current;
    if (!container) {
      return;
    }
    const handleScroll = () => {
      const next = container.scrollTop > 320;
      setIsScrolledDown((prev) => (prev === next ? prev : next));
    };
    handleScroll();
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  const handleScrollToTopMemo = useCallback(() => {
    const firstMemoIndex = rows.findIndex((row) => row.type === "memo");
    if (firstMemoIndex >= 0) {
      virtualizer.scrollToIndex(firstMemoIndex, {
        align: "start",
        behavior: "smooth",
      });
      return;
    }
    scrollParentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [rows, virtualizer]);

  useEffect(() => {
    if (focusedMemoId) {
      setSelectedMemoId(focusedMemoId);
    }
  }, [focusedMemoId, setSelectedMemoId]);

  useEffect(() => {
    if (!pendingScrollToMemoId) {
      return;
    }
    const index = rowIndexByMemoId.get(pendingScrollToMemoId);
    if (index !== undefined) {
      virtualizer.scrollToIndex(index, { align: "center", behavior: "smooth" });
      setSelectedMemoId(pendingScrollToMemoId);
      setHighlightedMemoId(pendingScrollToMemoId);
      setPendingScrollToMemoId(null);

      const timer = setTimeout(() => {
        setHighlightedMemoId(null);
      }, 2200);
      return () => clearTimeout(timer);
    }
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage().catch(() => undefined);
    }
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    pendingScrollToMemoId,
    rowIndexByMemoId,
    setHighlightedMemoId,
    setSelectedMemoId,
    virtualizer,
  ]);

  const handleViewInTimeline = useCallback(
    (memoId: string) => {
      clearFilters();
      setPendingScrollToMemoId(memoId);
    },
    [clearFilters]
  );

  const stepMemoSelection = useCallback(
    (direction: 1 | -1) => {
      const [firstMemoId] = memoIdsInOrder;
      if (!firstMemoId) {
        return;
      }

      let nextId: string | undefined;
      if (selectedMemoId) {
        const currentIndex = memoIdsInOrder.indexOf(selectedMemoId);
        if (currentIndex === -1) {
          nextId = firstMemoId;
        } else {
          const targetIndex = Math.min(
            Math.max(currentIndex + direction, 0),
            memoIdsInOrder.length - 1
          );
          nextId = memoIdsInOrder[targetIndex];
        }
      } else {
        nextId = direction === 1 ? firstMemoId : memoIdsInOrder.at(-1);
      }

      if (!nextId) {
        return;
      }

      setSelectedMemoId(nextId);
      const rowIndex = rowIndexByMemoId.get(nextId);
      if (rowIndex !== undefined) {
        virtualizer.scrollToIndex(rowIndex, {
          align: "auto",
          behavior: "smooth",
        });
      }
    },
    [
      memoIdsInOrder,
      rowIndexByMemoId,
      selectedMemoId,
      setSelectedMemoId,
      virtualizer,
    ]
  );

  const selectedMemo = useMemo(
    () => displayMemos.find((item) => item.id === selectedMemoId) ?? null,
    [displayMemos, selectedMemoId]
  );

  useHotkeys([
    {
      hotkey: "J",
      callback: () => stepMemoSelection(1),
      options: {
        enabled: !editingMemoId,
      },
    },
    {
      hotkey: "K",
      callback: () => stepMemoSelection(-1),
      options: {
        enabled: !editingMemoId,
      },
    },
    {
      hotkey: "E",
      callback: () => {
        if (selectedMemoId && !editingMemoId && !selectedMemo?.isLocked) {
          setEditingMemoId(selectedMemoId);
        }
      },
      options: {
        enabled:
          Boolean(selectedMemoId) && !editingMemoId && !selectedMemo?.isLocked,
      },
    },
    {
      hotkey: "Delete",
      callback: () => {
        if (!selectedMemo || selectedMemo.isLocked || editingMemoId) {
          return;
        }
        const currentIndex = memoIdsInOrder.indexOf(selectedMemo.id);
        const fallbackNext =
          memoIdsInOrder[currentIndex + 1] ??
          memoIdsInOrder[currentIndex - 1] ??
          null;
        handleDeleteMemoWithUndo(selectedMemo, tagsById, () => {
          setSelectedMemoId(fallbackNext);
        });
      },
      options: {
        enabled:
          Boolean(selectedMemo) && !selectedMemo?.isLocked && !editingMemoId,
      },
    },
  ]);

  const handleMemoCreated = useCallback(() => {
    const el = scrollParentRef.current;
    if (el && el.scrollTop > 24) {
      el.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleStartWritingClick = useCallback(() => {
    composerRef.current?.focus();
  }, [composerRef]);

  const handleFetchNextClick = useCallback(() => {
    fetchNextPage().catch(() => undefined);
  }, [fetchNextPage]);

  const handleStartEditMemo = useCallback(
    (memoId: string) => {
      setSelectedMemoId(memoId);
      setEditingMemoId(memoId);
    },
    [setEditingMemoId, setSelectedMemoId]
  );

  const handleCancelEdit = useCallback(() => {
    setEditingMemoId(null);
  }, [setEditingMemoId]);

  const handleToggleBatchMode = useCallback(() => {
    setIsBatchMode((prev) => {
      if (prev) {
        setBatchSelectedIds(new Set());
      }
      return !prev;
    });
  }, []);

  const handleToggleBatchSelect = useCallback((memoId: string) => {
    setBatchSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(memoId)) {
        next.delete(memoId);
      } else {
        next.add(memoId);
      }
      return next;
    });
  }, []);

  const handleBatchSelectAll = useCallback(() => {
    setBatchSelectedIds(new Set(displayMemos.map((m) => m.id)));
  }, [displayMemos]);

  const handleBatchClear = useCallback(() => {
    setBatchSelectedIds(new Set());
  }, []);

  const { areAllSelectedPrivate, batchCommonTagIds, batchPartialTagIds } =
    useMemo(() => {
      if (batchSelectedIds.size === 0) {
        return {
          areAllSelectedPrivate: false,
          batchCommonTagIds: [] as string[],
          batchPartialTagIds: [] as string[],
        };
      }
      const selected = displayMemos.filter(
        (m) => batchSelectedIds.has(m.id) && !m.isLocked
      );
      if (selected.length === 0) {
        return {
          areAllSelectedPrivate: false,
          batchCommonTagIds: [] as string[],
          batchPartialTagIds: [] as string[],
        };
      }
      const allPrivate = selected.every((m) => m.isPrivate);
      const tagCounts = new Map<string, number>();
      for (const item of selected) {
        for (const tagId of item.tagIds) {
          tagCounts.set(tagId, (tagCounts.get(tagId) ?? 0) + 1);
        }
      }
      const common: string[] = [];
      const partial: string[] = [];
      for (const [tagId, count] of tagCounts) {
        if (count === selected.length) {
          common.push(tagId);
        } else {
          partial.push(tagId);
        }
      }
      return {
        areAllSelectedPrivate: allPrivate,
        batchCommonTagIds: common,
        batchPartialTagIds: partial,
      };
    }, [batchSelectedIds, displayMemos]);

  const handleBatchTagsChange = useCallback(
    (nextCommonTagIds: string[]) => {
      if (batchSelectedIds.size === 0) {
        return;
      }
      const prevSet = new Set(batchCommonTagIds);
      const nextSet = new Set(nextCommonTagIds);
      const addedTagIds = nextCommonTagIds.filter((id) => !prevSet.has(id));
      const removedTagIds = batchCommonTagIds.filter((id) => !nextSet.has(id));
      if (addedTagIds.length === 0 && removedTagIds.length === 0) {
        return;
      }
      const removedSet = new Set(removedTagIds);
      const selected = displayMemos.filter(
        (m) => batchSelectedIds.has(m.id) && !m.isLocked
      );
      for (const item of selected) {
        const updatedTagIds = [
          ...new Set([
            ...item.tagIds.filter((id) => !removedSet.has(id)),
            ...addedTagIds,
          ]),
        ];
        const tagNames = updatedTagIds
          .map((id) => tagsById.get(id)?.name ?? "")
          .filter(Boolean);
        setMemoTagsOptimistic(
          memosCollection,
          item.id,
          updatedTagIds,
          tagNames
        );
      }
      toast.success(
        `Updated tags on ${selected.length} ${selected.length === 1 ? "memo" : "memos"}`
      );
    },
    [batchCommonTagIds, batchSelectedIds, displayMemos, tagsById]
  );

  const handleBatchSetPrivacy = useCallback(
    async (nextPrivate: boolean) => {
      if (!isSignedIn || batchSelectedIds.size === 0) {
        return;
      }
      if (nextPrivate) {
        const ready = await ensurePinReady();
        if (!ready) {
          return;
        }
      }
      const selected = displayMemos.filter(
        (m) => batchSelectedIds.has(m.id) && !m.isLocked
      );
      await Promise.allSettled(
        selected.map((item) =>
          setMemoPrivacyOptimistic(memosCollection, item.id, {
            isPrivate: nextPrivate,
            isUnlocked,
          }).when("settled")
        )
      );
      await queryClient.invalidateQueries({ queryKey: ["privacy"] });
      toast.success(
        nextPrivate
          ? `Marked ${selected.length} memos private`
          : `Made ${selected.length} memos public`
      );
    },
    [
      batchSelectedIds,
      displayMemos,
      ensurePinReady,
      isSignedIn,
      isUnlocked,
      queryClient,
    ]
  );

  const handleBatchDelete = useCallback(() => {
    if (batchSelectedIds.size === 0) {
      return;
    }
    const count = batchSelectedIds.size;
    for (const id of batchSelectedIds) {
      deleteMemoOptimistic(memosCollection, id);
    }
    setBatchSelectedIds(new Set());
    setIsBatchMode(false);
    toast.success(`Deleted ${count} ${count === 1 ? "memo" : "memos"}`);
  }, [batchSelectedIds]);

  const handleJumpToDate = useCallback(
    (date: Date | undefined) => {
      if (!date) {
        return;
      }
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const dayKey = `${year}-${month}-${day}`;
      setDatePreset("custom");
      setCustomDateFrom(dayKey);
      setCustomDateTo(dayKey);
      setJumpDateOpen(false);
    },
    [setCustomDateFrom, setCustomDateTo, setDatePreset]
  );

  const onThisDayMemos = useMemo(() => {
    if (hasActiveFilters || dismissedOnThisDay) {
      return [];
    }
    const todayKey = getLocalDayKey(new Date().toISOString());
    const todayYear = todayKey.slice(0, 4);
    const todayMonthDay = todayKey.slice(5);
    return displayMemos.filter((m) => {
      const key = getLocalDayKey(m.createdAt);
      return key.slice(5) === todayMonthDay && key.slice(0, 4) < todayYear;
    });
  }, [dismissedOnThisDay, displayMemos, hasActiveFilters]);

  const totalSize = virtualizer.getTotalSize();
  const containerStyle = useMemo(
    () => ({ height: `${totalSize}px` }),
    [totalSize]
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1" viewportRef={scrollParentRef}>
        <div className="px-2.5 pt-5 pb-24 sm:px-6">
          <div className="mx-auto w-full max-w-2xl space-y-5">
            <FieldGroup className="gap-3">
              {viewStatus === "active" ? (
                <MemoComposer onMemoCreated={handleMemoCreated} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-card/75 px-4 py-3 text-xs">
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">
                      {viewStatus === "archived" ? "Archived memos" : "Trash"}
                    </p>
                    <p className="text-muted-foreground">
                      {viewStatus === "archived"
                        ? "Memos hidden from your main stream. Unarchive any item to restore it."
                        : "Deleted memos live here until you restore them or delete them forever."}
                    </p>
                  </div>
                  {viewStatus === "trashed" && displayMemos.length > 0 ? (
                    <Button
                      onClick={() => {
                        handleEmptyTrash().catch(() => undefined);
                      }}
                      size="xs"
                      type="button"
                      variant="destructive"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Empty trash</span>
                    </Button>
                  ) : null}
                </div>
              )}

              <SearchFilterBar
                isSearching={isSearchUpdating}
                resultCount={displayMemos.length}
                tagsById={tagsById}
              />
            </FieldGroup>

            {onThisDayMemos.length > 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-accent/35 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-foreground">
                  <History className="size-4 shrink-0 text-primary" />
                  <span>
                    <strong className="font-medium">On this day:</strong>{" "}
                    {onThisDayMemos.length}{" "}
                    {onThisDayMemos.length === 1 ? "memo" : "memos"} from
                    previous years
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    onClick={() => {
                      const first = onThisDayMemos[0];
                      if (first) {
                        const dayKey = getLocalDayKey(first.createdAt);
                        setDatePreset("custom");
                        setCustomDateFrom(dayKey);
                        setCustomDateTo(dayKey);
                      }
                    }}
                    size="xs"
                    type="button"
                    variant="outline"
                  >
                    View
                  </Button>
                  <button
                    aria-label="Dismiss on this day"
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setDismissedOnThisDay(true)}
                    type="button"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ) : null}

            {isInitialLoading ? (
              <div className="space-y-4 pt-2">
                <Skeleton className="h-4 w-24" />
                {[1, 2, 3].map((item) => (
                  <div
                    className="space-y-2 border-border/50 border-b pb-4"
                    key={item}
                  >
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                  </div>
                ))}
              </div>
            ) : null}

            {!isLoading && memos.length === 0 ? (
              <TimelineEmptyState
                clearFilters={clearFilters}
                focusedMemoId={focusedMemoId}
                hasActiveFilters={hasActiveFilters}
                onStartWritingClick={handleStartWritingClick}
              />
            ) : null}

            {rows.length > 0 ? (
              <div className="relative w-full" style={containerStyle}>
                {virtualItems.map((virtualItem) => {
                  const row = rows[virtualItem.index];
                  if (!row) {
                    return null;
                  }

                  return (
                    <div
                      className="absolute top-0 left-0 w-full will-change-transform"
                      data-index={virtualItem.index}
                      key={virtualItem.key}
                      ref={virtualizer.measureElement}
                      style={{
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                    >
                      <TimelineRowView
                        displayLength={displayLength}
                        editingMemoId={editingMemoId}
                        hasActiveFilters={hasActiveFilters}
                        highlightedMemoId={highlightedMemoId}
                        isBatchMode={isBatchMode}
                        isBatchSelected={
                          row.type === "memo"
                            ? batchSelectedIds.has(row.memo.id)
                            : false
                        }
                        isFetchingNextPage={isFetchingNextPage}
                        linkPreviewStyle={linkPreviewStyle}
                        onCancelEdit={handleCancelEdit}
                        onFetchNextClick={handleFetchNextClick}
                        onStartEditMemo={handleStartEditMemo}
                        onStatusChanged={handleStatusChanged}
                        onToggleBatchSelect={handleToggleBatchSelect}
                        onToggleTagFilter={toggleTagFilter}
                        onViewInTimeline={handleViewInTimeline}
                        pendingMemoIds={pendingMemoIds}
                        previewLayout={previewLayout}
                        row={row}
                        selectedMemoId={selectedMemoId}
                        selectedTagIds={selectedTagIds}
                        tagsById={tagsById}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </ScrollArea>

      <MemoFloatingDock
        areAllSelectedPrivate={areAllSelectedPrivate}
        batchCommonTagIds={batchCommonTagIds}
        batchPartialTagIds={batchPartialTagIds}
        isBatchMode={isBatchMode}
        isScrolledDown={isScrolledDown}
        isSignedIn={isSignedIn}
        onBatchClear={handleBatchClear}
        onBatchDelete={handleBatchDelete}
        onBatchSelectAll={handleBatchSelectAll}
        onBatchSetPrivacy={handleBatchSetPrivacy}
        onBatchTagsChange={handleBatchTagsChange}
        onScrollToTop={handleScrollToTopMemo}
        onToggleBatchMode={handleToggleBatchMode}
        selectedCount={batchSelectedIds.size}
        totalSelectableCount={displayMemos.length}
      />
    </div>
  );
}
