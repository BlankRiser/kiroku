import type { DateFilterPreset } from "@kiroku/shared/schemas/memo";
import type {
  TodoItem,
  TodoListColor,
  TodoListItem,
} from "@kiroku/shared/schemas/todo";
import {
  formatDateGroupLabel,
  getDateRangeForPreset,
  getLocalDayKey,
} from "@kiroku/shared/utils/dates";
import { generateUuid } from "@kiroku/shared/utils/id";
import { Button } from "@kiroku/ui/components/button";
import { ButtonGroup } from "@kiroku/ui/components/button-group";
import { Calendar } from "@kiroku/ui/components/calendar";
import { Field, FieldGroup } from "@kiroku/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@kiroku/ui/components/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@kiroku/ui/components/popover";
import { ScrollArea } from "@kiroku/ui/components/scroll-area";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useDebouncedValue } from "@tanstack/react-pacer";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Calendar as CalendarIcon,
  CheckCheck,
  ChevronDown,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import {
  getTodayIsoDate,
  TODO_LIST_COLOR_META,
} from "@/components/todo/todo-constants";
import { TodoItemRow, type TodoPatch } from "@/components/todo/todo-item-row";
import { TodoListDialog } from "@/components/todo/todo-list-dialog";
import { TodoProgressPie } from "@/components/todo/todo-progress-pie";
import {
  type QuickAddTodoValues,
  TodoQuickAdd,
} from "@/components/todo/todo-quick-add";
import type { ListProgressStats } from "@/components/todo/todo-sidebar";
import { todoListsCollection, todosCollection } from "@/lib/collections";
import {
  parseTodoFiltersFromSearch,
  serializeTodoFiltersToSearch,
  type TodoDateFilterPreset,
} from "@/lib/todo-search-params";
import { client } from "@/utils/orpc";

type VirtualRow =
  | { kind: "section"; id: string; label: string; count: number }
  | { kind: "todo"; id: string; todo: TodoItem };

interface SelectedDateRange {
  from: Date | undefined;
  to?: Date | undefined;
}

const DATE_PRESETS: readonly { id: TodoDateFilterPreset; label: string }[] = [
  { id: "active", label: "All active" },
  { id: "incomplete", label: "Incomplete" },
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
];

const DAY_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDayKey(dayKey: string): Date | undefined {
  const match = DAY_KEY_REGEX.exec(dayKey);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!(year && month && day)) {
    return undefined;
  }
  return new Date(year, month - 1, day);
}

function formatDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getActiveDateLabel(
  datePreset: TodoDateFilterPreset,
  customDateFrom: string,
  customDateTo: string
): string {
  if (datePreset === "custom" && (customDateFrom || customDateTo)) {
    if (customDateFrom && customDateTo) {
      return `${customDateFrom} to ${customDateTo}`;
    }
    return customDateFrom || customDateTo;
  }
  return (
    DATE_PRESETS.find((preset) => preset.id === datePreset)?.label ??
    "All active"
  );
}

function getTodoTargetDateKey(item: TodoItem): string {
  if (item.deadline) {
    return item.deadline;
  }
  if (item.scheduledDate) {
    return item.scheduledDate;
  }
  return getLocalDayKey(item.createdAt);
}

export function TodoWorkspace() {
  const { data: todos = [] } = useLiveQuery((q) =>
    q.from({ todo: todosCollection })
  );
  const { data: lists = [] } = useLiveQuery((q) =>
    q.from({ list: todoListsCollection })
  );

  const navigate = useNavigate({ from: "/todo" });
  const routeSearch = useSearch({ from: "/todo" });
  const initialFilters = useMemo(
    () => parseTodoFiltersFromSearch(routeSearch),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [selectedListId, setSelectedListId] = useState<string | null>(
    initialFilters.selectedListId
  );
  const [listFilterOpen, setListFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialFilters.searchQuery);
  const [debouncedSearch] = useDebouncedValue(searchQuery, { wait: 160 });
  const [datePreset, setDatePreset] = useState<TodoDateFilterPreset>(
    initialFilters.datePreset
  );
  const [customDateFrom, setCustomDateFrom] = useState(
    initialFilters.customDateFrom
  );
  const [customDateTo, setCustomDateTo] = useState(
    initialFilters.customDateTo
  );
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [isClearingCompleted, setIsClearingCompleted] = useState(false);

  useEffect(() => {
    const nextSearch = serializeTodoFiltersToSearch({
      searchQuery: debouncedSearch,
      selectedListId,
      datePreset,
      customDateFrom,
      customDateTo,
    });
    const isSame =
      nextSearch.q === routeSearch.q &&
      nextSearch.listId === routeSearch.listId &&
      nextSearch.view === routeSearch.view &&
      nextSearch.from === routeSearch.from &&
      nextSearch.to === routeSearch.to;
    if (!isSame) {
      navigate({
        search: nextSearch,
        replace: true,
        resetScroll: false,
      });
    }
  }, [
    customDateFrom,
    customDateTo,
    datePreset,
    debouncedSearch,
    navigate,
    routeSearch.from,
    routeSearch.listId,
    routeSearch.q,
    routeSearch.to,
    routeSearch.view,
    selectedListId,
  ]);

  const [selectedTodoId, setSelectedTodoId] = useState<string | null>(null);
  const [expandedTodoId, setExpandedTodoId] = useState<string | null>(null);

  const [listDialogOpen, setListDialogOpen] = useState(false);
  const [editingList, setEditingList] = useState<TodoListItem | null>(null);

  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const quickAddInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const sortedLists = useMemo(
    () =>
      [...lists]
        .filter((l) => !l.isArchived)
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder ||
            a.createdAt.localeCompare(b.createdAt)
        ),
    [lists]
  );

  const listMap = useMemo(() => {
    const map = new Map<string, TodoListItem>();
    for (const list of lists) {
      map.set(list.id, list);
    }
    return map;
  }, [lists]);

  const listStats = useMemo(() => {
    const stats = new Map<string, ListProgressStats>();
    for (const list of sortedLists) {
      stats.set(list.id, { completed: 0, open: 0, total: 0 });
    }
    for (const item of todos) {
      if (!item.listId) {
        continue;
      }
      const entry = stats.get(item.listId);
      if (!entry) {
        continue;
      }
      entry.total += 1;
      if (item.status === "open") {
        entry.open += 1;
      } else {
        entry.completed += 1;
      }
    }
    return stats;
  }, [sortedLists, todos]);

  const dateRange = useMemo(
    () =>
      datePreset === "active" || datePreset === "incomplete"
        ? {}
        : getDateRangeForPreset(datePreset, customDateFrom, customDateTo),
    [customDateFrom, customDateTo, datePreset]
  );

  const customRange = useMemo<SelectedDateRange | undefined>(() => {
    const from = parseDayKey(customDateFrom);
    const to = parseDayKey(customDateTo);
    if (!(from || to)) {
      return undefined;
    }
    return { from, to };
  }, [customDateFrom, customDateTo]);

  const activeDateLabel = getActiveDateLabel(
    datePreset,
    customDateFrom,
    customDateTo
  );

  const todayIso = getTodayIsoDate();

  const virtualRows = useMemo<VirtualRow[]>(() => {
    const normalizedSearch = debouncedSearch.trim().toLowerCase();
    const fromDayKey = dateRange.dateFrom
      ? getLocalDayKey(dateRange.dateFrom)
      : null;
    const toDayKey = dateRange.dateTo
      ? getLocalDayKey(dateRange.dateTo)
      : null;

    const filtered = todos
      .filter((item) => {
        if (selectedListId && item.listId !== selectedListId) {
          return false;
        }
        if (datePreset === "incomplete" && item.status !== "open") {
          return false;
        }
        const itemDayKey = getTodoTargetDateKey(item);
        if (
          datePreset === "active" &&
          itemDayKey < todayIso &&
          item.status !== "open"
        ) {
          return false;
        }
        if (fromDayKey !== null || toDayKey !== null) {
          if (fromDayKey !== null && itemDayKey < fromDayKey) {
            return false;
          }
          if (toDayKey !== null && itemDayKey > toDayKey) {
            return false;
          }
        }
        if (!normalizedSearch) {
          return true;
        }
        if (item.title.toLowerCase().includes(normalizedSearch)) {
          return true;
        }
        if (item.notes.toLowerCase().includes(normalizedSearch)) {
          return true;
        }
        return item.checklist.some((c) =>
          c.title.toLowerCase().includes(normalizedSearch)
        );
      })
      .sort((a, b) => {
        const aKey = getTodoTargetDateKey(a);
        const bKey = getTodoTargetDateKey(b);
        if (aKey !== bKey) {
          return aKey.localeCompare(bKey);
        }
        return a.createdAt.localeCompare(b.createdAt);
      });

    const rows: VirtualRow[] = [];
    let currentDayKey = "";
    let currentSection: Extract<VirtualRow, { kind: "section" }> | null = null;
    for (const item of filtered) {
      const dayKey = getTodoTargetDateKey(item);
      if (dayKey !== currentDayKey) {
        currentDayKey = dayKey;
        currentSection = {
          kind: "section",
          id: `day-${dayKey}`,
          label: formatDateGroupLabel(dayKey),
          count: 0,
        };
        rows.push(currentSection);
      }
      if (currentSection) {
        currentSection.count += 1;
      }
      rows.push({ kind: "todo", id: item.id, todo: item });
    }
    return rows;
  }, [
    datePreset,
    dateRange.dateFrom,
    dateRange.dateTo,
    debouncedSearch,
    selectedListId,
    todayIso,
    todos,
  ]);

  const selectableTodoIds = useMemo(
    () =>
      virtualRows
        .filter((row): row is Extract<VirtualRow, { kind: "todo" }> => {
          return row.kind === "todo";
        })
        .map((row) => row.todo.id),
    [virtualRows]
  );

  const virtualizer = useVirtualizer({
    count: virtualRows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: (index) => {
      const row = virtualRows[index];
      if (!row) {
        return 48;
      }
      if (row.kind === "section") {
        return 34;
      }
      if (expandedTodoId === row.todo.id) {
        return 280;
      }
      return 48 + row.todo.checklist.length * 26;
    },
    getItemKey: (index) => virtualRows[index]?.id ?? index,
    overscan: 8,
  });

  const hasAutoScrolledRef = useRef(false);

  useEffect(() => {
    if (hasAutoScrolledRef.current || virtualRows.length === 0) {
      return;
    }
    const targetIndex = virtualRows.findIndex(
      (row) =>
        row.kind === "todo" &&
        (row.todo.status === "open" ||
          getTodoTargetDateKey(row.todo) === todayIso)
    );
    if (targetIndex > 0) {
      hasAutoScrolledRef.current = true;
      requestAnimationFrame(() => {
        virtualizer.scrollToIndex(targetIndex, { align: "start" });
      });
    } else if (targetIndex === 0) {
      hasAutoScrolledRef.current = true;
    }
  }, [todayIso, virtualRows, virtualizer]);

  const focusQuickAdd = useCallback(() => {
    const el = quickAddInputRef.current;
    if (!el) {
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus();
  }, []);

  const handleCreateTodo = useCallback((values: QuickAddTodoValues) => {
    const now = new Date().toISOString();
    const id = generateUuid();
    todosCollection.insert({
      id,
      userId: "local-workspace",
      listId: values.listId,
      heading: null,
      title: values.title,
      notes: values.notes,
      status: "open",
      whenBucket: values.whenBucket,
      scheduledDate: values.scheduledDate,
      deadline: values.deadline,
      checklist: values.checklist,
      tagIds: [],
      sortOrder: 0,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    setSelectedTodoId(id);
  }, []);

  const handleUpdateTodo = useCallback((id: string, patch: TodoPatch) => {
    const now = new Date().toISOString();
    todosCollection.update(id, (draft) => {
      if (patch.title !== undefined) {
        draft.title = patch.title;
      }
      if (patch.notes !== undefined) {
        draft.notes = patch.notes;
      }
      if (patch.status !== undefined) {
        draft.status = patch.status;
      }
      if (patch.completedAt !== undefined) {
        draft.completedAt = patch.completedAt;
      }
      if (patch.whenBucket !== undefined) {
        draft.whenBucket = patch.whenBucket;
      }
      if (patch.scheduledDate !== undefined) {
        draft.scheduledDate = patch.scheduledDate;
      }
      if (patch.deadline !== undefined) {
        draft.deadline = patch.deadline;
      }
      if (patch.listId !== undefined) {
        draft.listId = patch.listId;
      }
      if (patch.heading !== undefined) {
        draft.heading = patch.heading;
      }
      if (patch.checklist !== undefined) {
        draft.checklist = patch.checklist;
      }
      draft.updatedAt = now;
    });
  }, []);

  const handleToggleComplete = useCallback(
    (item: TodoItem) => {
      const nextStatus = item.status === "open" ? "completed" : "open";
      const now = new Date().toISOString();
      handleUpdateTodo(item.id, {
        status: nextStatus,
        completedAt: nextStatus === "open" ? null : now,
      });
    },
    [handleUpdateTodo]
  );

  const handleCancelTodo = useCallback(
    (item: TodoItem) => {
      if (item.status !== "open") {
        return;
      }
      handleUpdateTodo(item.id, {
        status: "canceled",
        completedAt: new Date().toISOString(),
      });
    },
    [handleUpdateTodo]
  );

  const handleClearCompleted = useCallback(async () => {
    if (isClearingCompleted) {
      return;
    }
    setIsClearingCompleted(true);
    try {
      const { count } = await client.todos.clearCompleted();
      await todosCollection.utils.refetch();
      toast.success(
        count === 1
          ? "Cleared 1 completed to-do"
          : `Cleared ${count} completed to-dos`
      );
    } catch {
      toast.error("Could not clear completed to-dos");
    } finally {
      setIsClearingCompleted(false);
    }
  }, [isClearingCompleted]);

  const handleDeleteTodo = useCallback(
    (id: string) => {
      const snapshot = todos.find((t) => t.id === id);
      let nextSelectedId: string | null = null;
      if (selectedTodoId === id) {
        const currentIndex = selectableTodoIds.indexOf(id);
        if (currentIndex !== -1) {
          nextSelectedId =
            selectableTodoIds[currentIndex + 1] ??
            selectableTodoIds[currentIndex - 1] ??
            null;
        }
      }

      todosCollection.delete(id);
      if (expandedTodoId === id) {
        setExpandedTodoId(null);
      }
      if (selectedTodoId === id) {
        setSelectedTodoId(nextSelectedId);
        if (nextSelectedId) {
          const rowIndex = virtualRows.findIndex(
            (r) => r.kind === "todo" && r.todo.id === nextSelectedId
          );
          if (rowIndex >= 0) {
            virtualizer.scrollToIndex(rowIndex, { align: "auto" });
          }
        }
      }
      if (snapshot) {
        toast.success("To-do deleted", {
          action: {
            label: "Undo",
            onClick: () => {
              todosCollection.insert(snapshot);
            },
          },
        });
      }
    },
    [
      expandedTodoId,
      selectableTodoIds,
      selectedTodoId,
      todos,
      virtualRows,
      virtualizer,
    ]
  );

  const handleSaveList = useCallback(
    (values: { color: TodoListColor; description: string; title: string }) => {
      const now = new Date().toISOString();
      if (editingList) {
        todoListsCollection.update(editingList.id, (draft) => {
          draft.title = values.title;
          draft.description = values.description;
          draft.color = values.color;
          draft.updatedAt = now;
        });
        toast.success("List updated");
      } else {
        const id = generateUuid();
        todoListsCollection.insert({
          id,
          userId: "local-workspace",
          title: values.title,
          description: values.description,
          color: values.color,
          sortOrder: sortedLists.length,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
        });
        setSelectedListId(id);
        toast.success(`Created "${values.title}"`);
      }
      setEditingList(null);
    },
    [editingList, sortedLists.length]
  );

  const handleDeleteList = useCallback(
    (list: TodoListItem) => {
      todoListsCollection.delete(list.id);
      if (selectedListId === list.id) {
        setSelectedListId(null);
      }
      toast.success(`Deleted "${list.title}"`);
    },
    [selectedListId]
  );

  const handleCustomRangeSelect = useCallback(
    (range: SelectedDateRange | undefined) => {
      if (!range) {
        setCustomDateFrom("");
        setCustomDateTo("");
        return;
      }
      setDatePreset("custom");
      setCustomDateFrom(range.from ? formatDayKey(range.from) : "");
      setCustomDateTo(range.to ? formatDayKey(range.to) : "");
    },
    []
  );

  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedListId(null);
    setDatePreset("active");
    setCustomDateFrom("");
    setCustomDateTo("");
  }, []);

  const moveSelection = useCallback(
    (direction: 1 | -1) => {
      if (selectableTodoIds.length === 0) {
        return;
      }
      const currentIndex = selectedTodoId
        ? selectableTodoIds.indexOf(selectedTodoId)
        : -1;
      let nextIndex: number;
      if (currentIndex === -1) {
        nextIndex = direction === 1 ? 0 : selectableTodoIds.length - 1;
      } else {
        nextIndex = Math.max(
          0,
          Math.min(selectableTodoIds.length - 1, currentIndex + direction)
        );
      }
      const nextId = selectableTodoIds[nextIndex];
      if (!nextId) {
        return;
      }
      setSelectedTodoId(nextId);
      const rowIndex = virtualRows.findIndex(
        (r) => r.kind === "todo" && r.todo.id === nextId
      );
      if (rowIndex >= 0) {
        virtualizer.scrollToIndex(rowIndex, { align: "auto" });
      }
    },
    [selectableTodoIds, selectedTodoId, virtualRows, virtualizer]
  );

  useHotkeys([
    {
      hotkey: "Mod+N",
      callback: focusQuickAdd,
      options: { ignoreInputs: false, preventDefault: true },
    },
    { hotkey: "N", callback: focusQuickAdd },
    { hotkey: "J", callback: () => moveSelection(1) },
    { hotkey: "ArrowDown", callback: () => moveSelection(1) },
    { hotkey: "K", callback: () => moveSelection(-1) },
    { hotkey: "ArrowUp", callback: () => moveSelection(-1) },
    {
      hotkey: "Enter",
      callback: () => {
        if (!selectedTodoId || expandedTodoId) {
          return;
        }
        const item = todos.find((t) => t.id === selectedTodoId);
        if (item) {
          handleToggleComplete(item);
        }
      },
    },
    {
      hotkey: "E",
      callback: () => {
        if (!selectedTodoId) {
          return;
        }
        setExpandedTodoId((prev) =>
          prev === selectedTodoId ? null : selectedTodoId
        );
      },
    },
    {
      hotkey: "Space",
      callback: () => {
        if (!selectedTodoId) {
          return;
        }
        const item = todos.find((t) => t.id === selectedTodoId);
        if (item) {
          handleToggleComplete(item);
        }
      },
    },
    {
      hotkey: "X",
      callback: () => {
        if (!selectedTodoId) {
          return;
        }
        const item = todos.find((t) => t.id === selectedTodoId);
        if (item) {
          handleToggleComplete(item);
        }
      },
    },
    {
      hotkey: "C",
      callback: () => {
        if (!selectedTodoId || expandedTodoId) {
          return;
        }
        const item = todos.find((t) => t.id === selectedTodoId);
        if (item) {
          handleCancelTodo(item);
        }
      },
    },
    {
      hotkey: "/",
      callback: () => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      },
    },
    {
      hotkey: "Backspace",
      callback: () => {
        if (selectedTodoId && !expandedTodoId) {
          handleDeleteTodo(selectedTodoId);
        }
      },
    },
    {
      hotkey: "Delete",
      callback: () => {
        if (selectedTodoId && !expandedTodoId) {
          handleDeleteTodo(selectedTodoId);
        }
      },
    },
    {
      hotkey: "Escape",
      callback: () => {
        if (expandedTodoId) {
          setExpandedTodoId(null);
        } else if (searchQuery) {
          setSearchQuery("");
        }
      },
    },
  ]);

  const completedOrCanceledCount = useMemo(
    () => todos.filter((t) => t.status !== "open").length,
    [todos]
  );

  const overdueCount = useMemo(
    () =>
      todos.filter(
        (t) => t.status === "open" && getTodoTargetDateKey(t) < todayIso
      ).length,
    [todayIso, todos]
  );

  const activeCustomList = selectedListId
    ? listMap.get(selectedListId)
    : undefined;
  const activeListStats = activeCustomList
    ? (listStats.get(activeCustomList.id) ?? {
        completed: 0,
        open: 0,
        total: 0,
      })
    : null;

  const hasActiveFilters = Boolean(
    debouncedSearch.trim() || selectedListId || datePreset !== "active"
  );

  const totalSize = virtualizer.getTotalSize();
  const containerStyle = useMemo(
    () => ({ height: `${totalSize}px` }),
    [totalSize]
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1" viewportRef={scrollParentRef}>
        <div className="px-4 pt-5 pb-20 sm:px-6">
          <div className="mx-auto w-full max-w-2xl space-y-5">
            {/* Composer + Combined Search & Filters Field (matching Memos) */}
            <FieldGroup className="gap-3">
              <TodoQuickAdd
                defaultListId={selectedListId}
                defaultWhenBucket="inbox"
                inputRef={quickAddInputRef}
                lists={sortedLists}
                onSubmit={handleCreateTodo}
              />

              <Field aria-label="Filter to-dos" className="gap-2">
                <ButtonGroup className="w-full">
                  <InputGroup className="h-9 min-w-0 flex-1 border-border/80 bg-card/85 shadow-none">
                    <InputGroupAddon align="inline-start">
                      <Search className="size-3.5 text-muted-foreground" />
                    </InputGroupAddon>
                    <InputGroupInput
                      aria-label="Search to-dos"
                      autoComplete="off"
                      className="text-sm placeholder:text-muted-foreground/80"
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          if (searchQuery) {
                            setSearchQuery("");
                          } else {
                            searchInputRef.current?.blur();
                          }
                        }
                      }}
                      placeholder="Search to-dos, sub-lists, notes..."
                      ref={searchInputRef}
                      role="searchbox"
                      spellCheck={false}
                      type="text"
                      value={searchQuery}
                    />
                    <InputGroupAddon align="inline-end" className="gap-1.5">
                      {searchQuery ? (
                        <InputGroupButton
                          aria-label="Clear search"
                          onClick={() => {
                            setSearchQuery("");
                            searchInputRef.current?.focus();
                          }}
                          size="icon-xs"
                        >
                          <X className="size-3.5" />
                        </InputGroupButton>
                      ) : (
                        <kbd className="hidden rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                          /
                        </kbd>
                      )}
                    </InputGroupAddon>
                  </InputGroup>

                  {/* List Filter */}
                  <Popover
                    onOpenChange={setListFilterOpen}
                    open={listFilterOpen}
                  >
                    <PopoverTrigger
                      render={
                        <Button
                          aria-label="Filter by list"
                          className={cn(
                            "h-9 shrink-0 gap-1.5 border-border/80 bg-card/85 px-2.5 font-medium text-xs shadow-none sm:px-3",
                            activeCustomList
                              ? "bg-accent/70 text-accent-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                          type="button"
                          variant="outline"
                        />
                      }
                    >
                      {activeCustomList ? (
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            TODO_LIST_COLOR_META[activeCustomList.color]
                              .dotClass
                          )}
                        />
                      ) : (
                        <FolderKanban className="size-3.5 shrink-0" />
                      )}
                      <span className="max-w-24 truncate">
                        {activeCustomList
                          ? activeCustomList.title
                          : "All Lists"}
                      </span>
                      <ChevronDown className="size-3 shrink-0 opacity-65" />
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-56 p-2">
                      <div className="space-y-1">
                        <button
                          className={cn(
                            "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                            selectedListId === null
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-muted"
                          )}
                          onClick={() => {
                            setSelectedListId(null);
                            setListFilterOpen(false);
                          }}
                          type="button"
                        >
                          <FolderKanban className="size-3.5" />
                          <span>All Lists</span>
                        </button>

                        {sortedLists.map((list) => {
                          const isActive = selectedListId === list.id;
                          const stats = listStats.get(list.id) ?? {
                            completed: 0,
                            open: 0,
                            total: 0,
                          };
                          const colorMeta = TODO_LIST_COLOR_META[list.color];

                          return (
                            <div
                              className={cn(
                                "group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors",
                                isActive
                                  ? "bg-accent font-medium text-accent-foreground"
                                  : "hover:bg-muted"
                              )}
                              key={list.id}
                            >
                              <button
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                onClick={() => {
                                  setSelectedListId(list.id);
                                  setListFilterOpen(false);
                                }}
                                type="button"
                              >
                                <TodoProgressPie
                                  color={colorMeta.strokeColor}
                                  completed={stats.completed}
                                  size={13}
                                  total={stats.total}
                                />
                                <span className="truncate">{list.title}</span>
                              </button>
                              <span className="flex shrink-0 items-center gap-0.5">
                                {stats.open > 0 ? (
                                  <span className="text-[10.5px] text-muted-foreground tabular-nums group-hover:hidden">
                                    {stats.open}
                                  </span>
                                ) : null}
                                <button
                                  aria-label={`Edit ${list.title}`}
                                  className="hidden rounded p-0.5 text-muted-foreground hover:text-foreground group-hover:inline-flex"
                                  onClick={() => {
                                    setEditingList(list);
                                    setListDialogOpen(true);
                                    setListFilterOpen(false);
                                  }}
                                  type="button"
                                >
                                  <Pencil className="size-3" />
                                </button>
                                <button
                                  aria-label={`Delete ${list.title}`}
                                  className="hidden rounded p-0.5 text-muted-foreground hover:text-destructive group-hover:inline-flex"
                                  onClick={() => handleDeleteList(list)}
                                  type="button"
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              </span>
                            </div>
                          );
                        })}

                        <div className="border-border/60 border-t pt-1">
                          <button
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
                            onClick={() => {
                              setEditingList(null);
                              setListDialogOpen(true);
                              setListFilterOpen(false);
                            }}
                            type="button"
                          >
                            <Plus className="size-3.5" />
                            <span>New list</span>
                          </button>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>

                  {/* Date-Time Filter */}
                  <Popover onOpenChange={setDateMenuOpen} open={dateMenuOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          aria-label={`Filter by date (${activeDateLabel})`}
                          className={cn(
                            "h-9 shrink-0 gap-1.5 border-border/80 bg-card/85 px-2.5 font-medium text-xs shadow-none sm:px-3",
                            datePreset === "active"
                              ? "text-muted-foreground hover:text-foreground"
                              : "bg-accent/70 text-accent-foreground"
                          )}
                          type="button"
                          variant="outline"
                        />
                      }
                    >
                      <CalendarIcon className="size-3.5 shrink-0" />
                      <span className="max-w-28 truncate">
                        {activeDateLabel}
                      </span>
                      <ChevronDown className="size-3 shrink-0 opacity-65" />
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className={cn(
                        "p-2.5",
                        datePreset === "custom" ? "w-auto" : "w-56"
                      )}
                    >
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-1">
                          {DATE_PRESETS.map((preset) => (
                            <button
                              className={cn(
                                "rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                                datePreset === preset.id
                                  ? "bg-primary text-primary-foreground"
                                  : "hover:bg-muted"
                              )}
                              key={preset.id}
                              onClick={() => {
                                setDatePreset(preset.id);
                                if (preset.id !== "custom") {
                                  setDateMenuOpen(false);
                                }
                              }}
                              type="button"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        {datePreset === "custom" ? (
                          <div className="border-border/60 border-t pt-2">
                            <Calendar
                              mode="range"
                              onSelect={handleCustomRangeSelect}
                              selected={customRange}
                            />
                          </div>
                        ) : null}
                      </div>
                    </PopoverContent>
                  </Popover>
                </ButtonGroup>
              </Field>
            </FieldGroup>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                aria-label="Quick to-do views"
                className="flex flex-wrap items-center gap-1"
                role="tablist"
              >
                {(
                  [
                    { id: "active", label: "Active" },
                    { id: "today", label: "Today" },
                    { id: "incomplete", label: "Incomplete" },
                    { id: "all", label: "All" },
                  ] as const
                ).map((tab) => {
                  const isActive = datePreset === tab.id;
                  return (
                    <button
                      aria-selected={isActive}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium text-xs transition-colors",
                        isActive
                          ? "border-border/80 bg-secondary text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      )}
                      key={tab.id}
                      onClick={() => setDatePreset(tab.id)}
                      role="tab"
                      type="button"
                    >
                      <span>{tab.label}</span>
                      {tab.id === "incomplete" && overdueCount > 0 ? (
                        <span className="rounded-full bg-destructive/15 px-1.5 py-0.2 font-semibold text-[10px] text-destructive tabular-nums">
                          {overdueCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {completedOrCanceledCount > 0 ? (
                <Button
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                  disabled={isClearingCompleted}
                  onClick={handleClearCompleted}
                  size="xs"
                  type="button"
                  variant="ghost"
                >
                  <CheckCheck className="size-3.5" />
                  <span>
                    {isClearingCompleted
                      ? "Clearing..."
                      : `Clear completed (${completedOrCanceledCount})`}
                  </span>
                </Button>
              ) : null}
            </div>

            {/* Active Custom List Markdown Overview */}
            {activeCustomList && activeListStats ? (
              <div className="rounded-2xl border border-border/60 bg-card/60 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TodoProgressPie
                      color={
                        TODO_LIST_COLOR_META[activeCustomList.color].strokeColor
                      }
                      completed={activeListStats.completed}
                      size={16}
                      total={activeListStats.total}
                    />
                    <h2 className="font-medium text-foreground text-sm">
                      {activeCustomList.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {activeListStats.completed}/{activeListStats.total} done
                    </span>
                    <button
                      aria-label={`Edit ${activeCustomList.title}`}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      onClick={() => {
                        setEditingList(activeCustomList);
                        setListDialogOpen(true);
                      }}
                      type="button"
                    >
                      <Pencil className="size-3" />
                    </button>
                  </div>
                </div>
                {activeCustomList.description.trim() ? (
                  <div className="mt-2 border-border/40 border-t pt-2 text-xs">
                    <MemoMarkdown content={activeCustomList.description} />
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Virtualized Date-Time Todo Stream */}
            {virtualRows.length === 0 ? (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-border/70 border-dashed bg-muted/25 px-6 py-10 text-center"
                initial={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {hasActiveFilters ? (
                  <div className="space-y-3">
                    <p className="font-medium text-foreground text-sm">
                      No to-dos match your current filters
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Try adjusting your search query, list, or date range.
                    </p>
                    <Button
                      onClick={handleClearFilters}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                  <div className="mx-auto max-w-sm space-y-2.5">
                    <div className="mx-auto flex size-9 items-center justify-center rounded-xl bg-accent/60 text-primary">
                      <Sparkles className="size-4" />
                    </div>
                    <p className="font-medium text-foreground text-sm">
                      Your to-do list starts here
                    </p>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      Type a task above, optionally add a sub-list or notes, and
                      press{" "}
                      <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                        Enter
                      </kbd>{" "}
                      to save it immediately.
                    </p>
                    <Button
                      onClick={focusQuickAdd}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      Add a to-do
                    </Button>
                  </div>
                )}
              </motion.div>
            ) : (
              <div className="relative w-full" style={containerStyle}>
                {virtualizer.getVirtualItems().map((virtualItem) => {
                  const row = virtualRows[virtualItem.index];
                  if (!row) {
                    return null;
                  }

                  return (
                    <div
                      className={cn(
                        "absolute top-0 left-0 w-full will-change-transform",
                        row.kind === "todo" && "pb-1"
                      )}
                      data-index={virtualItem.index}
                      key={virtualItem.key}
                      ref={virtualizer.measureElement}
                      style={{
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                    >
                      {row.kind === "section" ? (
                        <div className="flex items-center gap-3 px-1 pt-4 pb-2 first:pt-1">
                          <h2 className="font-heading font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">
                            {row.label}
                          </h2>
                          <span className="h-px flex-1 bg-border/75" />
                          <span className="text-[11px] text-muted-foreground/75 tabular-nums">
                            {row.count}
                          </span>
                        </div>
                      ) : (
                        <TodoItemRow
                          isExpanded={expandedTodoId === row.todo.id}
                          isSelected={selectedTodoId === row.todo.id}
                          listMap={listMap}
                          lists={sortedLists}
                          onCollapse={() => setExpandedTodoId(null)}
                          onDelete={handleDeleteTodo}
                          onExpand={(id) => {
                            setSelectedTodoId(id);
                            setExpandedTodoId(id);
                          }}
                          onSelect={(id) => setSelectedTodoId(id)}
                          onToggleComplete={handleToggleComplete}
                          onUpdate={handleUpdateTodo}
                          showListBadge={selectedListId === null}
                          todo={row.todo}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      <TodoListDialog
        initialList={editingList}
        onOpenChange={(open) => {
          setListDialogOpen(open);
          if (!open) {
            setEditingList(null);
          }
        }}
        onSubmit={handleSaveList}
        open={listDialogOpen}
      />
    </div>
  );
}
