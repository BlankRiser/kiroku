import type { DateFilterPreset } from "@kiroku/shared/schemas/memo";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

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
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  customDateFrom: string;
  customDateTo: string;
  datePreset: DateFilterPreset;
  dismissFailedDraft: (id: string) => void;
  editingMemoId: string | null;
  failedDrafts: FailedMemoDraft[];
  focusComposer: () => void;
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
  setCustomDateFrom: (value: string) => void;
  setCustomDateTo: (value: string) => void;
  setDatePreset: (preset: DateFilterPreset) => void;
  setEditingMemoId: (id: string | null) => void;
  setHighlightedMemoId: (id: string | null) => void;
  setIsMobileNavOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  setSelectedMemoId: (id: string | null) => void;
  setSelectedTagIds: (ids: string[]) => void;
  tagSearchRef: React.RefObject<HTMLInputElement | null>;
  toggleTagFilter: (tagId: string) => void;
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

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [datePreset, setDatePreset] = useState<DateFilterPreset>("all");
  const [customDateFrom, setCustomDateFrom] = useState("");
  const [customDateTo, setCustomDateTo] = useState("");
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

  const toggleTagFilter = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    );
  }, []);

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedTagIds([]);
    setDatePreset("all");
    setCustomDateFrom("");
    setCustomDateTo("");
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
    searchQuery.trim() || selectedTagIds.length > 0 || datePreset !== "all"
  );

  const value = useMemo<MemoWorkspaceContextValue>(
    () => ({
      composerRef,
      searchInputRef,
      tagSearchRef,
      searchQuery,
      setSearchQuery,
      selectedTagIds,
      setSelectedTagIds,
      toggleTagFilter,
      datePreset,
      setDatePreset,
      customDateFrom,
      setCustomDateFrom,
      customDateTo,
      setCustomDateTo,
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
      customDateFrom,
      customDateTo,
      datePreset,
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
      selectedTagIds,
      toggleTagFilter,
    ]
  );

  return (
    <MemoWorkspaceContext.Provider value={value}>
      {children}
    </MemoWorkspaceContext.Provider>
  );
}

export function useMemoWorkspace(): MemoWorkspaceContextValue {
  const ctx = useContext(MemoWorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useMemoWorkspace must be used inside MemoWorkspaceProvider"
    );
  }
  return ctx;
}
