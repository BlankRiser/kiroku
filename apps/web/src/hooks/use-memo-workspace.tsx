import type {
  DateFilterPreset,
  MemoContentFilter,
  MemoStatus,
} from "@kiroku/shared/schemas/memo";
import { useMatchRoute, useNavigate, useSearch } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  buildMemoRouteSearch,
  DEFAULT_MEMO_FILTERS,
  type MemoFilterState,
  type MemoRouteSearch,
  parseMemoFiltersFromSearch,
} from "@/lib/memo-search-params";

export interface FailedMemoDraft {
  content: string;
  createdAt: string;
  errorMessage: string;
  id: string;
  isPrivate?: boolean;
  tagIds: string[];
  tagNames: string[];
}

interface MemoWorkspaceContextValue {
  clearFilters: () => void;
  clearFocusedMemo: () => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  contentFilter: MemoContentFilter;
  customDateFrom: string;
  customDateTo: string;
  datePreset: DateFilterPreset;
  dismissFailedDraft: (id: string) => void;
  editingMemoId: string | null;
  failedDrafts: FailedMemoDraft[];
  focusComposer: () => void;
  focusedMemoId: string | null;
  focusSearch: () => void;
  focusTagSearch: () => void;
  hasActiveFilters: boolean;
  highlightedMemoId: string | null;
  isMobileNavOpen: boolean;
  isShortcutsOpen: boolean;
  markPendingMemo: (id: string, pending: boolean) => void;
  pendingMemoIds: ReadonlySet<string>;
  recordFailedDraft: (draft: FailedMemoDraft) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  selectedMemoId: string | null;
  selectedTagIds: string[];
  setContentFilter: (filter: MemoContentFilter) => void;
  setCustomDateFrom: (value: string) => void;
  setCustomDateTo: (value: string) => void;
  setDatePreset: (preset: DateFilterPreset) => void;
  setEditingMemoId: (id: string | null) => void;
  setFocusedMemoId: (id: string | null) => void;
  setHighlightedMemoId: (id: string | null) => void;
  setIsMobileNavOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  setSelectedMemoId: (id: string | null) => void;
  setSelectedTagIds: (ids: string[]) => void;
  setViewStatus: (status: MemoStatus) => void;
  tagSearchRef: React.RefObject<HTMLInputElement | null>;
  toggleTagFilter: (tagId: string) => void;
  viewStatus: MemoStatus;
}

const MemoWorkspaceContext = createContext<
  MemoWorkspaceContextValue | undefined
>(undefined);

export function MemoWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tagSearchRef = useRef<HTMLInputElement | null>(null);

  const matchRoute = useMatchRoute();
  const isMemosRoute = Boolean(matchRoute({ to: "/", fuzzy: false }));
  const rawSearch = useSearch({ strict: false }) as MemoRouteSearch;
  const navigate = useNavigate();

  const urlFilters = useMemo<MemoFilterState>(
    () =>
      isMemosRoute
        ? parseMemoFiltersFromSearch(rawSearch)
        : DEFAULT_MEMO_FILTERS,
    [isMemosRoute, rawSearch]
  );

  const [searchQuery, setSearchQueryState] = useState(urlFilters.searchQuery);
  const lastCommittedSearchRef = useRef(urlFilters.searchQuery);

  useEffect(() => {
    if (urlFilters.searchQuery !== lastCommittedSearchRef.current) {
      lastCommittedSearchRef.current = urlFilters.searchQuery;
      setSearchQueryState(urlFilters.searchQuery);
    }
  }, [urlFilters.searchQuery]);

  const filtersRef = useRef(urlFilters);
  filtersRef.current = urlFilters;

  const commitFilters = useCallback(
    (updater: (prev: MemoFilterState) => MemoFilterState) => {
      const next = updater(filtersRef.current);
      filtersRef.current = next;
      lastCommittedSearchRef.current = next.searchQuery;
      setSearchQueryState(next.searchQuery);
      navigate({
        to: "/",
        search: buildMemoRouteSearch(next),
        replace: isMemosRoute,
      }).catch(() => undefined);
    },
    [isMemosRoute, navigate]
  );

  const setSearchQuery = useCallback(
    (query: string) => {
      setSearchQueryState(query);
      commitFilters((prev) => ({
        ...prev,
        searchQuery: query,
      }));
    },
    [commitFilters]
  );

  const setSelectedTagIds = useCallback(
    (ids: string[]) => {
      commitFilters((prev) => ({
        ...prev,
        selectedTagIds: ids,
      }));
    },
    [commitFilters]
  );

  const toggleTagFilter = useCallback(
    (tagId: string) => {
      commitFilters((prev) => ({
        ...prev,
        selectedTagIds: prev.selectedTagIds.includes(tagId)
          ? prev.selectedTagIds.filter((id) => id !== tagId)
          : [...prev.selectedTagIds, tagId],
      }));
    },
    [commitFilters]
  );

  const setDatePreset = useCallback(
    (preset: DateFilterPreset) => {
      commitFilters((prev) => ({
        ...prev,
        datePreset: preset,
      }));
    },
    [commitFilters]
  );

  const setCustomDateFrom = useCallback(
    (nextDate: string) => {
      commitFilters((prev) => ({
        ...prev,
        customDateFrom: nextDate,
      }));
    },
    [commitFilters]
  );

  const setCustomDateTo = useCallback(
    (nextDate: string) => {
      commitFilters((prev) => ({
        ...prev,
        customDateTo: nextDate,
      }));
    },
    [commitFilters]
  );

  const setFocusedMemoId = useCallback(
    (id: string | null) => {
      commitFilters((prev) => ({
        ...prev,
        focusedMemoId: id,
      }));
    },
    [commitFilters]
  );

  const clearFocusedMemo = useCallback(() => {
    commitFilters((prev) => ({
      ...prev,
      focusedMemoId: null,
    }));
  }, [commitFilters]);

  const clearFilters = useCallback(() => {
    commitFilters((prev) => ({
      ...DEFAULT_MEMO_FILTERS,
      viewStatus: prev.viewStatus,
    }));
  }, [commitFilters]);

  const setContentFilter = useCallback(
    (contentFilter: MemoContentFilter) => {
      commitFilters((prev) => ({
        ...prev,
        contentFilter,
      }));
    },
    [commitFilters]
  );

  const setViewStatus = useCallback(
    (viewStatus: MemoStatus) => {
      commitFilters((prev) => ({
        ...prev,
        viewStatus,
      }));
    },
    [commitFilters]
  );

  const [selectedMemoId, setSelectedMemoId] = useState<string | null>(null);
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null);
  const [highlightedMemoId, setHighlightedMemoId] = useState<string | null>(
    null
  );
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [pendingMemoIds, setPendingMemoIds] = useState<Set<string>>(
    () => new Set()
  );
  const [failedDrafts, setFailedDrafts] = useState<FailedMemoDraft[]>([]);

  const focusComposer = useCallback(() => {
    const el = composerRef.current;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
      const { length } = el.value;
      el.setSelectionRange(length, length);
    }
  }, []);

  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, []);

  const focusTagSearch = useCallback(() => {
    setIsMobileNavOpen(true);
    requestAnimationFrame(() => {
      tagSearchRef.current?.focus();
    });
  }, []);

  const markPendingMemo = useCallback((id: string, pending: boolean) => {
    setPendingMemoIds((prev) => {
      const next = new Set(prev);
      if (pending) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const recordFailedDraft = useCallback((draft: FailedMemoDraft) => {
    setFailedDrafts((prev) => {
      const filtered = prev.filter((item) => item.id !== draft.id);
      return [draft, ...filtered];
    });
  }, []);

  const dismissFailedDraft = useCallback((id: string) => {
    setFailedDrafts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      urlFilters.selectedTagIds.length > 0 ||
      urlFilters.datePreset !== "all" ||
      urlFilters.focusedMemoId ||
      urlFilters.contentFilter !== "all"
  );

  const value = useMemo<MemoWorkspaceContextValue>(
    () => ({
      composerRef,
      searchInputRef,
      tagSearchRef,
      searchQuery,
      setSearchQuery,
      selectedTagIds: urlFilters.selectedTagIds,
      setSelectedTagIds,
      toggleTagFilter,
      datePreset: urlFilters.datePreset,
      setDatePreset,
      customDateFrom: urlFilters.customDateFrom,
      setCustomDateTo,
      customDateTo: urlFilters.customDateTo,
      setCustomDateFrom,
      contentFilter: urlFilters.contentFilter,
      setContentFilter,
      viewStatus: urlFilters.viewStatus,
      setViewStatus,
      focusedMemoId: urlFilters.focusedMemoId,
      setFocusedMemoId,
      clearFocusedMemo,
      clearFilters,
      hasActiveFilters,
      selectedMemoId,
      setSelectedMemoId,
      editingMemoId,
      setEditingMemoId,
      highlightedMemoId,
      setHighlightedMemoId,
      isShortcutsOpen,
      setIsShortcutsOpen,
      isMobileNavOpen,
      setIsMobileNavOpen,
      pendingMemoIds,
      markPendingMemo,
      failedDrafts,
      recordFailedDraft,
      dismissFailedDraft,
      focusComposer,
      focusSearch,
      focusTagSearch,
    }),
    [
      clearFilters,
      clearFocusedMemo,
      dismissFailedDraft,
      editingMemoId,
      failedDrafts,
      focusComposer,
      focusSearch,
      focusTagSearch,
      hasActiveFilters,
      highlightedMemoId,
      isMobileNavOpen,
      isShortcutsOpen,
      markPendingMemo,
      pendingMemoIds,
      recordFailedDraft,
      searchQuery,
      selectedMemoId,
      setContentFilter,
      setCustomDateFrom,
      setCustomDateTo,
      setDatePreset,
      setFocusedMemoId,
      setSearchQuery,
      setSelectedTagIds,
      setViewStatus,
      toggleTagFilter,
      urlFilters.contentFilter,
      urlFilters.customDateFrom,
      urlFilters.customDateTo,
      urlFilters.datePreset,
      urlFilters.focusedMemoId,
      urlFilters.selectedTagIds,
      urlFilters.viewStatus,
    ]
  );

  return (
    <MemoWorkspaceContext.Provider value={value}>
      {children}
    </MemoWorkspaceContext.Provider>
  );
}

export function useMemoWorkspace() {
  const ctx = useContext(MemoWorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useMemoWorkspace must be used inside MemoWorkspaceProvider"
    );
  }
  return ctx;
}
