import { Ionicons } from "@expo/vector-icons";
import type {
  DateFilterPreset,
  MemoContentFilter,
  MemoItem,
  MemoStatus,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import {
  formatDateGroupLabel,
  getDateRangeForPreset,
  getLocalDayKey,
} from "@kiroku/shared/utils/dates";
import { FlashList } from "@shopify/flash-list";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { Spinner, useThemeColor, useToast } from "heroui-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MemoActionsSheet } from "@/components/memo/memo-actions-sheet";
import { MemoComposerModal } from "@/components/memo/memo-composer-modal";
import {
  CONTENT_FILTER_OPTIONS,
  DATE_PRESETS,
  MemoFiltersSheet,
  STATUS_OPTIONS,
} from "@/components/memo/memo-filters-sheet";
import { MemoItemCard } from "@/components/memo/memo-item-card";
import { MemoThreadModal } from "@/components/memo/memo-thread-modal";
import { PinSheet } from "@/components/memo/pin-sheet";
import {
  type MemoComposerDraft,
  subscribeOpenMemoComposer,
} from "@/lib/memo-compose-events";
import type { ServerInstance } from "@/lib/server-store";
import { useResponsive } from "@/lib/use-responsive";
import {
  useBottomChrome,
  useBottomChromeScrollHandler,
} from "@/stores/bottom-chrome-store";
import { usePrivacy } from "@/stores/privacy-store";
import { useServer } from "@/stores/server-store";
import type { ServerOrpc } from "@/utils/orpc";

const AnimatedFlashList = Animated.createAnimatedComponent(
  FlashList
) as typeof FlashList;

type TimelineRow =
  | { count: number; key: string; type: "pinned-header" }
  | {
      count: number;
      dayKey: string;
      key: string;
      label: string;
      type: "date";
    }
  | { key: string; memo: MemoItem; type: "memo" };

function buildTimelineRows(memos: readonly MemoItem[]): TimelineRow[] {
  const pinned: MemoItem[] = [];
  const grouped = new Map<string, MemoItem[]>();

  for (const item of memos) {
    if (item.isPinned) {
      pinned.push(item);
      continue;
    }
    const dayKey = getLocalDayKey(item.createdAt);
    const bucket = grouped.get(dayKey);
    if (bucket) {
      bucket.push(item);
    } else {
      grouped.set(dayKey, [item]);
    }
  }

  const rows: TimelineRow[] = [];
  if (pinned.length > 0) {
    rows.push({
      type: "pinned-header",
      key: "pinned-header",
      count: pinned.length,
    });
    for (const memo of pinned) {
      rows.push({ type: "memo", key: `pinned-${memo.id}`, memo });
    }
  }

  const sortedDays = Array.from(grouped.keys()).sort((a, b) =>
    b.localeCompare(a)
  );
  for (const dayKey of sortedDays) {
    const items = grouped.get(dayKey) ?? [];
    rows.push({
      type: "date",
      key: `date-${dayKey}`,
      dayKey,
      label: formatDateGroupLabel(dayKey),
      count: items.length,
    });
    for (const memo of items) {
      rows.push({ type: "memo", key: memo.id, memo });
    }
  }

  return rows;
}

function MemosHeader({
  serverName,
  isOnline,
  statusFilter,
  activeFilterSummary,
  onServerPress,
  onClearFilters,
}: {
  serverName: string;
  isOnline: boolean;
  statusFilter: MemoStatus;
  activeFilterSummary: string | null;
  onServerPress: () => void;
  onClearFilters: () => void;
}) {
  const successColor = useThemeColor("success");
  const dangerColor = useThemeColor("danger");

  const title =
    STATUS_OPTIONS.find((s) => s.id === statusFilter)?.label === "Active"
      ? "Memos"
      : (STATUS_OPTIONS.find((s) => s.id === statusFilter)?.label ?? "Memos");

  return (
    <View className="mb-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="font-bold text-3xl text-foreground tracking-tight"
        >
          {title}
        </Text>

        <Pressable
          accessibilityHint="Opens server connection settings"
          accessibilityLabel={`Server ${serverName}, ${isOnline ? "online" : "offline"}`}
          accessibilityRole="button"
          className="min-h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 active:opacity-70"
          hitSlop={6}
          onPress={onServerPress}
        >
          <View
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: isOnline ? successColor : dangerColor }}
          />
          <Text className="font-medium text-foreground text-xs">
            {serverName}
          </Text>
        </Pressable>
      </View>

      {activeFilterSummary ? (
        <View className="mt-2 flex-row items-center justify-between rounded-xl border border-border bg-surface px-3 py-1.5">
          <Text className="flex-1 text-muted text-xs" numberOfLines={1}>
            Filtered by {activeFilterSummary}
          </Text>
          <Pressable
            accessibilityLabel="Reset filters"
            accessibilityRole="button"
            className="ml-2 active:opacity-70"
            hitSlop={10}
            onPress={onClearFilters}
          >
            <Text className="font-medium text-accent text-xs">Reset</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function BottomSearchFilterDock({
  bottomOffset,
  keyboardOpenedOffset,
  searchInput,
  activeFilterCount,
  hasNonActiveFolder,
  showPrivacyToggle,
  isUnlocked,
  onSearchChange,
  onClearSearch,
  onPrivacyPress,
  onOpenFilters,
}: {
  bottomOffset: number;
  keyboardOpenedOffset: number;
  searchInput: string;
  activeFilterCount: number;
  hasNonActiveFolder: boolean;
  showPrivacyToggle: boolean;
  isUnlocked: boolean;
  onSearchChange: (text: string) => void;
  onClearSearch: () => void;
  onPrivacyPress: () => void;
  onOpenFilters: () => void;
}) {
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");
  const accentForegroundColor = useThemeColor("accent-foreground");
  const { chromeProgress, isChromeVisible } = useBottomChrome();
  const { isTablet } = useResponsive();
  const reducedMotion = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => {
    const progress = chromeProgress.get();
    return {
      opacity: progress,
      transform: [{ translateY: reducedMotion ? 0 : (1 - progress) * 140 }],
    };
  });

  const showBadge = activeFilterCount > 0 || hasNonActiveFolder;

  return (
    <KeyboardStickyView
      className="pointer-events-box-none absolute right-0 left-0 items-center px-5"
      offset={{ closed: 0, opened: keyboardOpenedOffset }}
      pointerEvents={isChromeVisible ? "box-none" : "none"}
      style={{ bottom: bottomOffset }}
    >
      <Animated.View
        className="w-full flex-row items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2"
        style={[
          {
            maxWidth: isTablet ? 640 : undefined,
            boxShadow: "0 6px 16px rgba(0, 0, 0, 0.12)",
          },
          animatedStyle,
        ]}
      >
        <Ionicons color={mutedColor} name="search" size={16} />
        <TextInput
          accessibilityLabel="Search memos"
          className="flex-1 py-0.5 text-foreground text-sm"
          onChangeText={onSearchChange}
          placeholder="Search memos..."
          placeholderTextColor={mutedColor}
          returnKeyType="search"
          value={searchInput}
        />
        {searchInput ? (
          <Pressable
            accessibilityLabel="Clear search"
            accessibilityRole="button"
            className="p-0.5 active:opacity-70"
            hitSlop={10}
            onPress={onClearSearch}
          >
            <Ionicons color={mutedColor} name="close-circle" size={17} />
          </Pressable>
        ) : null}

        <View className="mx-0.5 h-5 w-px bg-border" />

        {showPrivacyToggle ? (
          <Pressable
            accessibilityLabel={
              isUnlocked ? "Lock private memos" : "Unlock private memos"
            }
            accessibilityRole="button"
            className="rounded-full p-1.5 active:opacity-70"
            hitSlop={8}
            onPress={onPrivacyPress}
          >
            <Ionicons
              color={isUnlocked ? accentColor : mutedColor}
              name={isUnlocked ? "lock-open-outline" : "lock-closed-outline"}
              size={17}
            />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityLabel="Open view and filters"
          accessibilityRole="button"
          className="flex-row items-center gap-1.5 rounded-full px-2 py-1 active:opacity-70"
          hitSlop={8}
          onPress={onOpenFilters}
          style={showBadge ? { backgroundColor: accentColor } : undefined}
        >
          <Ionicons
            color={showBadge ? accentForegroundColor : foregroundColor}
            name="options-outline"
            size={17}
          />
          {activeFilterCount > 0 ? (
            <Text
              className="font-semibold text-xs"
              style={{ color: accentForegroundColor }}
            >
              {activeFilterCount}
            </Text>
          ) : null}
        </Pressable>
      </Animated.View>
    </KeyboardStickyView>
  );
}

function MemosTabContent({
  server,
  orpc,
}: {
  server: ServerInstance;
  orpc: ServerOrpc;
}) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { hasPin, isUnlocked, privateMemoCount, lock, requestUnlock } =
    usePrivacy();
  const { tabBarRowHeight } = useBottomChrome();
  const scrollHandler = useBottomChromeScrollHandler();
  const { contentMaxWidth, horizontalPadding } = useResponsive();

  const accentColor = useThemeColor("accent");
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");

  const [statusFilter, setStatusFilter] = useState<MemoStatus>("active");
  const [contentFilter, setContentFilter] = useState<MemoContentFilter>("all");
  const [datePreset, setDatePreset] = useState<DateFilterPreset>("all");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDraft, setComposerDraft] = useState<MemoComposerDraft | null>(
    null
  );
  const [editingMemo, setEditingMemo] = useState<MemoItem | null>(null);
  const [actionsMemo, setActionsMemo] = useState<MemoItem | null>(null);
  const [threadMemo, setThreadMemo] = useState<MemoItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(
    () =>
      subscribeOpenMemoComposer((draft) => {
        setEditingMemo(null);
        setComposerDraft(draft ?? null);
        setComposerOpen(true);
      }),
    []
  );

  const dateRange = useMemo(
    () => getDateRangeForPreset(datePreset),
    [datePreset]
  );

  const healthQuery = useQuery(orpc.healthCheck.queryOptions());
  const tagsQuery = useQuery(orpc.tags.list.queryOptions());
  const defaultsQuery = useQuery(
    orpc.preferences.getMemoDefaults.queryOptions()
  );

  const memosQuery = useInfiniteQuery({
    queryKey: [
      "memos",
      "timeline",
      server.id,
      statusFilter,
      contentFilter,
      datePreset,
      selectedTagIds,
      debouncedSearch,
      isUnlocked,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      orpc.memos.list.call({
        cursor: pageParam,
        limit: 30,
        status: statusFilter,
        contentFilter: contentFilter === "all" ? undefined : contentFilter,
        tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
        search: debouncedSearch || undefined,
        dateFrom: dateRange.dateFrom,
        dateTo: dateRange.dateTo,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const createMutation = useMutation({
    ...orpc.memos.create.mutationOptions(),
    onSuccess: () => {
      setComposerOpen(false);
      setEditingMemo(null);
      qc.invalidateQueries();
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not save memo",
      });
    },
  });

  const updateMutation = useMutation({
    ...orpc.memos.update.mutationOptions(),
    onSuccess: () => {
      setComposerOpen(false);
      setEditingMemo(null);
      qc.invalidateQueries();
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not update memo",
      });
    },
  });

  const deleteMutation = useMutation({
    ...orpc.memos.delete.mutationOptions(),
    onSuccess: () => {
      qc.invalidateQueries();
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not delete memo",
      });
    },
  });

  const emptyTrashMutation = useMutation({
    ...orpc.memos.emptyTrash.mutationOptions(),
    onSuccess: () => {
      toast.show({ variant: "success", label: "Trash emptied" });
      qc.invalidateQueries();
    },
  });

  const isOnline = healthQuery.data === "OK";
  const tags = tagsQuery.data ?? [];
  const tagsById = useMemo(() => {
    const map = new Map<string, TagItem>();
    for (const tag of tags) {
      map.set(tag.id, tag);
    }
    return map;
  }, [tags]);

  const allMemos = useMemo(
    () => memosQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [memosQuery.data]
  );
  const timelineRows = useMemo(() => buildTimelineRows(allMemos), [allMemos]);

  const memoPreviewLayout = defaultsQuery.data?.memoPreviewLayout ?? "inline";
  const memoDisplayLength = defaultsQuery.data?.memoDisplayLength ?? "cropped";
  const linkPreviewStyle = defaultsQuery.data?.linkPreviewStyle ?? "card";
  const defaultTagId = defaultsQuery.data?.defaultTagId ?? null;
  const defaultMemoPrivate = defaultsQuery.data?.defaultMemoPrivate ?? false;

  const handleOpenServers = useCallback(() => {
    router.push("/connect");
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchInput("");
  }, []);

  const handleEmptyTrash = useCallback(() => {
    emptyTrashMutation.mutate({});
  }, [emptyTrashMutation]);

  const handleToggleTagFilter = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    );
  }, []);

  const handleResetAllFilters = useCallback(() => {
    setStatusFilter("active");
    setContentFilter("all");
    setDatePreset("all");
    setSelectedTagIds([]);
    setSearchInput("");
  }, []);

  const handleCloseComposer = useCallback(() => {
    setComposerOpen(false);
    setComposerDraft(null);
    setEditingMemo(null);
  }, []);

  const handleComposerSubmit = useCallback(
    async (payload: {
      content: string;
      tagIds: string[];
      isPrivate: boolean;
    }) => {
      if (editingMemo) {
        await updateMutation.mutateAsync({
          id: editingMemo.id,
          content: payload.content,
          tagIds: payload.tagIds,
          isPrivate: payload.isPrivate,
        });
      } else {
        await createMutation.mutateAsync({
          content: payload.content,
          tagIds: payload.tagIds,
          isPrivate: payload.isPrivate,
        });
      }
    },
    [createMutation, editingMemo, updateMutation]
  );

  const handleToggleCheckbox = useCallback(
    (memoItem: MemoItem, nextContent: string) => {
      updateMutation.mutate({ id: memoItem.id, content: nextContent });
    },
    [updateMutation]
  );

  const handleTogglePin = useCallback(
    (memoItem: MemoItem) => {
      updateMutation.mutate({
        id: memoItem.id,
        isPinned: !memoItem.isPinned,
      });
    },
    [updateMutation]
  );

  const handleTogglePrivacy = useCallback(
    (memoItem: MemoItem) => {
      updateMutation.mutate({
        id: memoItem.id,
        isPrivate: !memoItem.isPrivate,
      });
    },
    [updateMutation]
  );

  const handleArchiveToggle = useCallback(
    (memoItem: MemoItem) => {
      if (memoItem.deletedAt) {
        updateMutation.mutate({ id: memoItem.id, deletedAt: null });
        return;
      }
      updateMutation.mutate({
        id: memoItem.id,
        archivedAt: memoItem.archivedAt ? null : new Date().toISOString(),
      });
    },
    [updateMutation]
  );

  const handleDelete = useCallback(
    (memoItem: MemoItem) => {
      if (memoItem.deletedAt) {
        deleteMutation.mutate({ id: memoItem.id });
      } else {
        updateMutation.mutate({
          id: memoItem.id,
          deletedAt: new Date().toISOString(),
        });
      }
    },
    [deleteMutation, updateMutation]
  );

  const handleCloseActions = useCallback(() => {
    setActionsMemo(null);
  }, []);

  const handleEditFromActions = useCallback((m: MemoItem) => {
    setEditingMemo(m);
    setComposerOpen(true);
  }, []);

  const handleCloseThread = useCallback(() => {
    setThreadMemo(null);
  }, []);

  const handleOpenFilters = useCallback(() => {
    setFiltersOpen(true);
  }, []);

  const handleCloseFilters = useCallback(() => {
    setFiltersOpen(false);
  }, []);

  const handlePrivacyButtonPress = useCallback(() => {
    if (isUnlocked) {
      lock();
    } else {
      requestUnlock();
    }
  }, [isUnlocked, lock, requestUnlock]);

  const handleRefresh = useCallback(() => {
    memosQuery.refetch();
  }, [memosQuery]);

  const handleEndReached = useCallback(() => {
    if (memosQuery.hasNextPage && !memosQuery.isFetchingNextPage) {
      memosQuery.fetchNextPage();
    }
  }, [memosQuery]);

  const getItemType = useCallback((item: TimelineRow) => item.type, []);
  const keyExtractor = useCallback((item: TimelineRow) => item.key, []);

  const renderTimelineItem = useCallback(
    ({ item }: { item: TimelineRow }) => {
      const containerStyle = contentMaxWidth
        ? {
            width: "100%" as const,
            maxWidth: contentMaxWidth,
            alignSelf: "center" as const,
          }
        : undefined;

      if (item.type === "pinned-header") {
        return (
          <View
            className="mt-1 mb-1 flex-row items-center gap-1.5"
            style={[containerStyle, { paddingHorizontal: horizontalPadding }]}
          >
            <Ionicons color={accentColor} name="pin" size={13} />
            <Text
              accessibilityRole="header"
              className="font-semibold text-muted text-xs uppercase tracking-wider"
            >
              Pinned ({item.count})
            </Text>
          </View>
        );
      }

      if (item.type === "date") {
        return (
          <View
            className="mt-4 mb-1 flex-row items-center justify-between"
            style={[containerStyle, { paddingHorizontal: horizontalPadding }]}
          >
            <Text
              accessibilityRole="header"
              className="font-semibold text-muted text-xs uppercase tracking-wider"
            >
              {item.label}
            </Text>
            <Text className="text-muted text-xs">{item.count}</Text>
          </View>
        );
      }

      return (
        <View style={containerStyle}>
          <MemoItemCard
            displayLength={memoDisplayLength}
            horizontalPadding={horizontalPadding}
            linkPreviewStyle={linkPreviewStyle}
            memoItem={item.memo}
            onArchive={handleArchiveToggle}
            onOpenActions={setActionsMemo}
            onOpenThread={setThreadMemo}
            onTagPress={handleToggleTagFilter}
            onToggleCheckbox={handleToggleCheckbox}
            onTogglePrivacy={handleTogglePrivacy}
            onUnlockRequest={requestUnlock}
            previewLayout={memoPreviewLayout}
            selectedTagIds={selectedTagIds}
            tagsById={tagsById}
          />
        </View>
      );
    },
    [
      accentColor,
      contentMaxWidth,
      handleArchiveToggle,
      handleToggleCheckbox,
      handleTogglePrivacy,
      handleToggleTagFilter,
      horizontalPadding,
      linkPreviewStyle,
      memoDisplayLength,
      memoPreviewLayout,
      requestUnlock,
      selectedTagIds,
      tagsById,
    ]
  );

  const activeFilterCount =
    (contentFilter === "all" ? 0 : 1) +
    (datePreset === "all" ? 0 : 1) +
    selectedTagIds.length;

  const hasActiveFilters =
    statusFilter !== "active" ||
    activeFilterCount > 0 ||
    searchInput.trim().length > 0;

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (contentFilter !== "all") {
      const label = CONTENT_FILTER_OPTIONS.find(
        (c) => c.id === contentFilter
      )?.label;
      if (label) {
        parts.push(label);
      }
    }
    if (datePreset !== "all") {
      const label = DATE_PRESETS.find((d) => d.id === datePreset)?.label;
      if (label) {
        parts.push(label);
      }
    }
    for (const id of selectedTagIds) {
      const tagName = tagsById.get(id)?.name;
      if (tagName) {
        parts.push(`#${tagName}`);
      }
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [contentFilter, datePreset, selectedTagIds, tagsById]);

  const bottomPaddingInset = Math.max(insets.bottom, 12);

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top + 8 }}
    >
      <AnimatedFlashList
        contentContainerStyle={{
          paddingBottom: bottomPaddingInset + 140,
        }}
        data={timelineRows}
        getItemType={getItemType}
        keyExtractor={keyExtractor}
        ListEmptyComponent={
          memosQuery.status === "pending" ? (
            <View className="items-center py-16">
              <Spinner color="default" size="md" />
            </View>
          ) : (
            <View className="items-center py-16">
              <Ionicons
                color={mutedColor}
                name="chatbubble-ellipses-outline"
                size={28}
              />
              <Text className="mt-2 font-medium text-base text-foreground">
                No memos found
              </Text>
              <Text className="mt-1 text-center text-muted text-sm">
                {hasActiveFilters
                  ? "Try adjusting your search or filters."
                  : "Tap + below to capture your first memo."}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          memosQuery.isFetchingNextPage ? (
            <View className="items-center py-4">
              <Spinner color="default" size="sm" />
            </View>
          ) : null
        }
        ListHeaderComponent={
          <View
            style={[
              contentMaxWidth
                ? {
                    width: "100%",
                    maxWidth: contentMaxWidth,
                    alignSelf: "center",
                  }
                : undefined,
              { paddingHorizontal: horizontalPadding },
            ]}
          >
            <MemosHeader
              activeFilterSummary={activeFilterSummary}
              isOnline={isOnline}
              onClearFilters={handleResetAllFilters}
              onServerPress={handleOpenServers}
              serverName={server.name}
              statusFilter={statusFilter}
            />
          </View>
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        onScroll={scrollHandler}
        refreshControl={
          <RefreshControl
            onRefresh={handleRefresh}
            refreshing={
              memosQuery.isRefetching && !memosQuery.isFetchingNextPage
            }
            tintColor={foregroundColor}
          />
        }
        renderItem={renderTimelineItem}
        scrollEventThrottle={16}
      />

      <BottomSearchFilterDock
        activeFilterCount={activeFilterCount}
        bottomOffset={bottomPaddingInset + tabBarRowHeight + 4}
        hasNonActiveFolder={statusFilter !== "active"}
        isUnlocked={isUnlocked}
        keyboardOpenedOffset={bottomPaddingInset + 46}
        onClearSearch={handleClearSearch}
        onOpenFilters={handleOpenFilters}
        onPrivacyPress={handlePrivacyButtonPress}
        onSearchChange={setSearchInput}
        searchInput={searchInput}
        showPrivacyToggle={hasPin || privateMemoCount > 0}
      />

      <MemoFiltersSheet
        contentFilter={contentFilter}
        datePreset={datePreset}
        hasActiveFilters={hasActiveFilters}
        hasTrashedMemos={allMemos.length > 0}
        onClose={handleCloseFilters}
        onContentFilterChange={setContentFilter}
        onDatePresetChange={setDatePreset}
        onEmptyTrash={handleEmptyTrash}
        onResetAll={handleResetAllFilters}
        onStatusChange={setStatusFilter}
        onTagToggle={handleToggleTagFilter}
        selectedTagIds={selectedTagIds}
        statusFilter={statusFilter}
        tags={tags}
        visible={filtersOpen}
      />

      <MemoComposerModal
        defaultPrivate={defaultMemoPrivate}
        defaultTagId={defaultTagId}
        editingMemo={editingMemo}
        initialDraft={composerDraft}
        isSaving={createMutation.isPending || updateMutation.isPending}
        onClose={handleCloseComposer}
        onSubmit={handleComposerSubmit}
        tags={tags}
        visible={composerOpen}
      />

      <MemoActionsSheet
        memoItem={actionsMemo}
        onArchiveToggle={handleArchiveToggle}
        onClose={handleCloseActions}
        onDelete={handleDelete}
        onEdit={handleEditFromActions}
        onOpenThread={setThreadMemo}
        onTogglePin={handleTogglePin}
        onTogglePrivacy={handleTogglePrivacy}
      />

      <MemoThreadModal
        displayLength={memoDisplayLength}
        linkPreviewStyle={linkPreviewStyle}
        onClose={handleCloseThread}
        parentMemo={threadMemo}
        previewLayout={memoPreviewLayout}
      />

      <PinSheet />
    </View>
  );
}

export default function MemosTabScreen() {
  const { activeServer, orpc } = useServer();

  if (!(activeServer && orpc)) {
    return null;
  }

  return <MemosTabContent orpc={orpc} server={activeServer} />;
}
