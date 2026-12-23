import { Ionicons } from "@expo/vector-icons";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import type {
  TodoItem,
  TodoListColor,
  TodoListItem,
  TodoSmartView,
} from "@kiroku/shared/schemas/todo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { selectionAsync } from "expo-haptics";
import { Spinner, useThemeColor, useToast } from "heroui-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Container } from "@/components/container";
import {
  TodoComposerModal,
  type TodoComposerSubmitPayload,
} from "@/components/todo/todo-composer-modal";
import { TodoListModal } from "@/components/todo/todo-list-modal";
import { CSS_EASE_OUT } from "@/lib/animation-worklets";
import { subscribeOpenTodoComposer } from "@/lib/todo-compose-events";
import {
  formatShortDate,
  getDeadlineBadge,
  getTodayIsoDate,
  LIST_COLOR_HEX,
  matchesSmartView,
  SMART_VIEWS,
  type SmartViewConfig,
} from "@/lib/todo-helpers";
import { useResponsive } from "@/lib/use-responsive";
import { useServer } from "@/stores/server-store";
import type { ServerOrpc } from "@/utils/orpc";

type ActiveSelection =
  | { kind: "smart"; view: TodoSmartView }
  | { kind: "list"; listId: string };

function getStatusIconName(
  status: TodoItem["status"]
): keyof typeof Ionicons.glyphMap {
  if (status === "canceled") {
    return "close-circle";
  }
  if (status === "completed") {
    return "checkmark-circle";
  }
  return "ellipse-outline";
}

function resolveDefaultDeadline(
  selection: ActiveSelection,
  todayIso: string
): string | null {
  if (selection.kind === "smart" && selection.view === "today") {
    return todayIso;
  }
  return null;
}

function TodoBadgesRow({
  isDone,
  list,
  tagsById,
  todo,
}: {
  isDone: boolean;
  list: TodoListItem | undefined;
  tagsById: ReadonlyMap<string, TagItem>;
  todo: TodoItem;
}) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");
  const dangerColor = useThemeColor("danger");

  const deadlineBadge = isDone ? null : getDeadlineBadge(todo.deadline);
  const checklistTotal = todo.checklist.length;
  const checklistDone = todo.checklist.filter((c) => c.completed).length;
  const hasScheduled = Boolean(todo.scheduledDate && !isDone);
  const hasTags = todo.tagIds.length > 0;

  if (
    !(checklistTotal > 0 || deadlineBadge || hasScheduled || list || hasTags)
  ) {
    return null;
  }

  return (
    <View className="mt-2 flex-row flex-wrap items-center gap-1.5">
      {checklistTotal > 0 ? (
        <View className="flex-row items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5">
          <Ionicons color={mutedColor} name="checkbox-outline" size={11} />
          <Text className="text-[11px] text-muted tabular-nums">
            {checklistDone}/{checklistTotal}
          </Text>
        </View>
      ) : null}

      {deadlineBadge ? (
        <View className="flex-row items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5">
          <Ionicons
            color={deadlineBadge.isOverdue ? dangerColor : accentColor}
            name="flag-outline"
            size={11}
          />
          <Text
            className="font-medium text-[11px]"
            style={{
              color: deadlineBadge.isOverdue ? dangerColor : accentColor,
            }}
          >
            {deadlineBadge.label}
          </Text>
        </View>
      ) : null}

      {hasScheduled && todo.scheduledDate ? (
        <View className="flex-row items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5">
          <Ionicons color={mutedColor} name="calendar-outline" size={11} />
          <Text className="text-[11px] text-muted">
            {formatShortDate(todo.scheduledDate)}
          </Text>
        </View>
      ) : null}

      {list ? (
        <View className="flex-row items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5">
          <View
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: LIST_COLOR_HEX[list.color] }}
          />
          <Text className="text-[11px] text-muted">{list.title}</Text>
        </View>
      ) : null}

      {todo.tagIds.slice(0, 3).map((tagId) => {
        const tag = tagsById.get(tagId);
        if (!tag) {
          return null;
        }
        return (
          <View
            className="rounded-md border border-border bg-background px-1.5 py-0.5"
            key={tag.id}
          >
            <Text className="text-[11px] text-muted">#{tag.name}</Text>
          </View>
        );
      })}
    </View>
  );
}

function TodoRow({
  todo,
  list,
  tagsById,
  showDivider,
  onToggleStatus,
  onEdit,
}: {
  todo: TodoItem;
  list: TodoListItem | undefined;
  tagsById: ReadonlyMap<string, TagItem>;
  showDivider: boolean;
  onToggleStatus: (todo: TodoItem) => void;
  onEdit: (todo: TodoItem) => void;
}) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");
  const reducedMotion = useReducedMotion();
  const [isCheckboxPressed, setIsCheckboxPressed] = useState(false);

  const handleCheckboxPressIn = useCallback(() => {
    setIsCheckboxPressed(true);
  }, []);

  const handleCheckboxPressOut = useCallback(() => {
    setIsCheckboxPressed(false);
  }, []);

  const isDone = todo.status === "completed" || todo.status === "canceled";

  const handleToggle = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      selectionAsync();
    }
    onToggleStatus(todo);
  }, [onToggleStatus, todo]);

  const handlePress = useCallback(() => {
    onEdit(todo);
  }, [onEdit, todo]);

  return (
    <View
      className={`flex-row items-start gap-3 px-4 py-3.5 ${
        showDivider ? "border-border border-b" : ""
      }`}
    >
      <Pressable
        accessibilityLabel={`Mark ${todo.title} as ${isDone ? "open" : "completed"}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isDone }}
        className="mt-0.5 min-h-8 min-w-8 items-center justify-center"
        hitSlop={8}
        onPress={handleToggle}
        onPressIn={handleCheckboxPressIn}
        onPressOut={handleCheckboxPressOut}
        pressRetentionOffset={16}
      >
        <Animated.View
          style={{
            transform: [
              { scale: isCheckboxPressed && !reducedMotion ? 0.92 : 1 },
            ],
            transitionDuration: "140ms",
            transitionProperty: "transform",
            transitionTimingFunction: CSS_EASE_OUT,
          }}
        >
          <Ionicons
            color={isDone ? accentColor : mutedColor}
            name={getStatusIconName(todo.status)}
            size={22}
          />
        </Animated.View>
      </Pressable>

      <Pressable
        accessibilityLabel={`Edit ${todo.title}`}
        accessibilityRole="button"
        className="min-w-0 flex-1 active:opacity-75"
        onPress={handlePress}
      >
        <Text
          className={`text-base leading-6 ${
            isDone ? "text-muted line-through" : "text-foreground"
          }`}
        >
          {todo.title}
        </Text>

        {todo.notes ? (
          <Text
            className="mt-0.5 text-muted text-xs leading-4"
            numberOfLines={2}
          >
            {todo.notes}
          </Text>
        ) : null}

        <TodoBadgesRow
          isDone={isDone}
          list={list}
          tagsById={tagsById}
          todo={todo}
        />
      </Pressable>
    </View>
  );
}

function SmartViewPill({
  count,
  foregroundColor,
  isSelected,
  onSelect,
  view,
}: {
  count: number;
  foregroundColor: string;
  isSelected: boolean;
  onSelect: (view: TodoSmartView) => void;
  view: SmartViewConfig;
}) {
  const handlePress = useCallback(() => {
    onSelect(view.id);
  }, [onSelect, view.id]);

  return (
    <Pressable
      className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
        isSelected ? "border-accent bg-accent" : "border-border bg-surface"
      }`}
      onPress={handlePress}
    >
      <Ionicons
        color={isSelected ? "#ffffff" : foregroundColor}
        name={view.icon}
        size={14}
      />
      <Text
        className={`font-medium text-xs ${
          isSelected ? "text-accent-foreground" : "text-foreground"
        }`}
      >
        {view.label}
      </Text>
      {count > 0 ? (
        <Text
          className={`text-[11px] tabular-nums ${
            isSelected ? "text-accent-foreground/80" : "text-muted"
          }`}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

function CustomListPill({
  count,
  isSelected,
  list,
  onSelect,
}: {
  count: number;
  isSelected: boolean;
  list: TodoListItem;
  onSelect: (listId: string) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(list.id);
  }, [list.id, onSelect]);

  return (
    <Pressable
      className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
        isSelected ? "border-accent bg-accent" : "border-border bg-surface"
      }`}
      onPress={handlePress}
    >
      <View
        className="h-2 w-2 rounded-full"
        style={{
          backgroundColor: isSelected ? "#ffffff" : LIST_COLOR_HEX[list.color],
        }}
      />
      <Text
        className={`font-medium text-xs ${
          isSelected ? "text-accent-foreground" : "text-foreground"
        }`}
      >
        {list.title}
      </Text>
      {count > 0 ? (
        <Text
          className={`text-[11px] tabular-nums ${
            isSelected ? "text-accent-foreground/80" : "text-muted"
          }`}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

function filterVisibleTodos(params: {
  searchText: string;
  selection: ActiveSelection;
  todayIso: string;
  todos: readonly TodoItem[];
}): TodoItem[] {
  const { searchText, selection, todayIso, todos } = params;
  const query = searchText.trim().toLowerCase();
  return todos.filter((item) => {
    const matchesView =
      selection.kind === "list"
        ? item.listId === selection.listId && item.status === "open"
        : matchesSmartView(item, selection.view, todayIso);
    if (!matchesView) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      item.title.toLowerCase().includes(query) ||
      item.notes.toLowerCase().includes(query) ||
      item.checklist.some((c) => c.title.toLowerCase().includes(query))
    );
  });
}

function computeTodoCounts(todos: readonly TodoItem[], todayIso: string) {
  const smartViewCounts = new Map<TodoSmartView, number>();
  for (const view of SMART_VIEWS) {
    smartViewCounts.set(
      view.id,
      todos.filter((t) => matchesSmartView(t, view.id, todayIso)).length
    );
  }
  const listOpenCounts = new Map<string, number>();
  for (const t of todos) {
    if (t.status === "open" && t.listId) {
      listOpenCounts.set(t.listId, (listOpenCounts.get(t.listId) ?? 0) + 1);
    }
  }
  const completedInLogbook = todos.filter(
    (t) => t.status === "completed"
  ).length;
  return { completedInLogbook, listOpenCounts, smartViewCounts };
}

function TasksBody({
  dangerColor,
  listsById,
  mutedColor,
  onEditTodo,
  onToggleStatus,
  searchText,
  status,
  tagsById,
  visibleTodos,
}: {
  dangerColor: string;
  listsById: ReadonlyMap<string, TodoListItem>;
  mutedColor: string;
  onEditTodo: (todo: TodoItem) => void;
  onToggleStatus: (todo: TodoItem) => void;
  searchText: string;
  status: "pending" | "error" | "success";
  tagsById: ReadonlyMap<string, TagItem>;
  visibleTodos: readonly TodoItem[];
}) {
  if (status === "pending") {
    return (
      <View className="flex-1 items-center justify-center py-16">
        <Spinner color="default" size="md" />
      </View>
    );
  }
  if (status === "error") {
    return (
      <View className="items-center rounded-2xl border border-border bg-surface p-6">
        <Ionicons color={dangerColor} name="alert-circle-outline" size={26} />
        <Text className="mt-2 font-medium text-base text-foreground">
          Could not load tasks
        </Text>
      </View>
    );
  }
  if (visibleTodos.length === 0) {
    return (
      <View className="flex-1 items-center justify-center py-16">
        <View className="mb-3 h-12 w-12 items-center justify-center rounded-2xl bg-surface">
          <Ionicons
            color={mutedColor}
            name="checkmark-circle-outline"
            size={24}
          />
        </View>
        <Text className="font-medium text-base text-foreground">
          {searchText ? "No matching tasks" : "All caught up"}
        </Text>
        <Text className="mt-1 text-center text-muted text-sm">
          {searchText
            ? "Try a different search term."
            : "Tap + below to create a task with notes and sub-tasks."}
        </Text>
      </View>
    );
  }
  return (
    <View className="overflow-hidden rounded-2xl border border-border bg-surface">
      {visibleTodos.map((todo, index) => (
        <TodoRow
          key={todo.id}
          list={todo.listId ? listsById.get(todo.listId) : undefined}
          onEdit={onEditTodo}
          onToggleStatus={onToggleStatus}
          showDivider={index < visibleTodos.length - 1}
          tagsById={tagsById}
          todo={todo}
        />
      ))}
    </View>
  );
}

function TasksTabContent({ orpc }: { orpc: ServerOrpc }) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { horizontalPadding } = useResponsive();
  const mutedColor = useThemeColor("muted");
  const foregroundColor = useThemeColor("foreground");
  const dangerColor = useThemeColor("danger");

  const [selection, setSelection] = useState<ActiveSelection>({
    kind: "smart",
    view: "today",
  });
  const [searchText, setSearchText] = useState("");
  const [isComposerVisible, setIsComposerVisible] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [isListModalVisible, setIsListModalVisible] = useState(false);
  const [editingList, setEditingList] = useState<TodoListItem | null>(null);

  const todosQuery = useQuery(orpc.todos.list.queryOptions());
  const listsQuery = useQuery(orpc.todos.lists.list.queryOptions());
  const tagsQuery = useQuery(orpc.tags.list.queryOptions());

  const todos = todosQuery.data ?? [];
  const lists = useMemo(
    () => (listsQuery.data ?? []).filter((l) => !l.isArchived),
    [listsQuery.data]
  );
  const tags = tagsQuery.data ?? [];

  const listsById = useMemo(
    () => new Map(lists.map((l) => [l.id, l])),
    [lists]
  );
  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  useEffect(
    () =>
      subscribeOpenTodoComposer(() => {
        setEditingTodo(null);
        setIsComposerVisible(true);
      }),
    []
  );

  const invalidateTodos = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: orpc.todos.list.queryKey() }),
      qc.invalidateQueries({ queryKey: orpc.todos.lists.list.queryKey() }),
    ]);
  }, [orpc, qc]);

  const createTodoMutation = useMutation({
    ...orpc.todos.create.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      setIsComposerVisible(false);
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not create task",
      });
    },
  });

  const updateTodoMutation = useMutation({
    ...orpc.todos.update.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      setIsComposerVisible(false);
      setEditingTodo(null);
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not update task",
      });
    },
  });

  const deleteTodoMutation = useMutation({
    ...orpc.todos.delete.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      setIsComposerVisible(false);
      setEditingTodo(null);
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not delete task",
      });
    },
  });

  const clearCompletedMutation = useMutation({
    ...orpc.todos.clearCompleted.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      toast.show({ variant: "success", label: "Completed tasks cleared" });
    },
  });

  const createListMutation = useMutation({
    ...orpc.todos.lists.create.mutationOptions(),
    onSuccess: async (created) => {
      await invalidateTodos();
      setIsListModalVisible(false);
      setSelection({ kind: "list", listId: created.id });
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not create list",
      });
    },
  });

  const updateListMutation = useMutation({
    ...orpc.todos.lists.update.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      setIsListModalVisible(false);
      setEditingList(null);
    },
  });

  const deleteListMutation = useMutation({
    ...orpc.todos.lists.delete.mutationOptions(),
    onSuccess: async () => {
      await invalidateTodos();
      setIsListModalVisible(false);
      setEditingList(null);
      setSelection({ kind: "smart", view: "today" });
    },
  });

  const todayIso = getTodayIsoDate();

  const { completedInLogbook, listOpenCounts, smartViewCounts } = useMemo(
    () => computeTodoCounts(todos, todayIso),
    [todos, todayIso]
  );

  const visibleTodos = useMemo(
    () =>
      filterVisibleTodos({
        searchText,
        selection,
        todayIso,
        todos,
      }),
    [searchText, selection, todayIso, todos]
  );

  const activeList =
    selection.kind === "list" ? listsById.get(selection.listId) : undefined;
  const activeSmartMeta =
    selection.kind === "smart"
      ? SMART_VIEWS.find((v) => v.id === selection.view)
      : undefined;

  const handleSelectSmartView = useCallback((view: TodoSmartView) => {
    setSelection({ kind: "smart", view });
  }, []);

  const handleSelectList = useCallback((listId: string) => {
    setSelection({ kind: "list", listId });
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchText("");
  }, []);

  const handleOpenNewList = useCallback(() => {
    setEditingList(null);
    setIsListModalVisible(true);
  }, []);

  const handleOpenEditActiveList = useCallback(() => {
    if (!activeList) {
      return;
    }
    setEditingList(activeList);
    setIsListModalVisible(true);
  }, [activeList]);

  const handleCloseComposer = useCallback(() => {
    setIsComposerVisible(false);
    setEditingTodo(null);
  }, []);

  const handleCloseListModal = useCallback(() => {
    setIsListModalVisible(false);
    setEditingList(null);
  }, []);

  const handleToggleStatus = useCallback(
    (todo: TodoItem) => {
      const nextStatus = todo.status === "completed" ? "open" : "completed";
      updateTodoMutation.mutate({
        id: todo.id,
        status: nextStatus,
        completedAt:
          nextStatus === "completed" ? new Date().toISOString() : null,
      });
    },
    [updateTodoMutation]
  );

  const handleOpenEditTodo = useCallback((todo: TodoItem) => {
    setEditingTodo(todo);
    setIsComposerVisible(true);
  }, []);

  const handleSubmitTodo = useCallback(
    async (payload: TodoComposerSubmitPayload) => {
      if (editingTodo) {
        await updateTodoMutation.mutateAsync({
          id: editingTodo.id,
          ...payload,
        });
        return;
      }
      await createTodoMutation.mutateAsync(payload);
    },
    [createTodoMutation, editingTodo, updateTodoMutation]
  );

  const handleDeleteTodo = useCallback(
    async (id: string) => {
      await deleteTodoMutation.mutateAsync({ id });
    },
    [deleteTodoMutation]
  );

  const handleSubmitList = useCallback(
    async (payload: {
      color: TodoListColor;
      description: string;
      title: string;
    }) => {
      if (editingList) {
        await updateListMutation.mutateAsync({
          id: editingList.id,
          ...payload,
        });
        return;
      }
      await createListMutation.mutateAsync(payload);
    },
    [createListMutation, editingList, updateListMutation]
  );

  const handleDeleteList = useCallback(
    async (id: string) => {
      await deleteListMutation.mutateAsync({ id });
    },
    [deleteListMutation]
  );

  const handleClearCompleted = useCallback(() => {
    Alert.alert(
      "Clear Completed",
      "Remove all completed tasks from your logbook?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => clearCompletedMutation.mutate(),
        },
      ]
    );
  }, [clearCompletedMutation]);

  const headerTitle = activeList?.title ?? activeSmartMeta?.label ?? "Tasks";
  const showClearCompleted =
    selection.kind === "smart" &&
    selection.view === "logbook" &&
    completedInLogbook > 0;

  return (
    <View className="flex-1 bg-background">
      <Container
        className="bg-background"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: horizontalPadding,
          paddingBottom: 120,
        }}
      >
        <View className="mb-4 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2">
            {activeList ? (
              <View
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: LIST_COLOR_HEX[activeList.color] }}
              />
            ) : null}
            <Text
              accessibilityRole="header"
              className="font-bold text-3xl text-foreground tracking-tight"
            >
              {headerTitle}
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            {showClearCompleted ? (
              <Pressable
                className="rounded-xl border border-border bg-surface px-3 py-1.5 active:opacity-75"
                onPress={handleClearCompleted}
              >
                <Text className="font-medium text-danger text-xs">
                  Clear completed
                </Text>
              </Pressable>
            ) : null}

            {activeList ? (
              <Pressable
                accessibilityLabel="Edit list"
                className="rounded-xl border border-border bg-surface px-3 py-1.5 active:opacity-75"
                onPress={handleOpenEditActiveList}
              >
                <Text className="font-medium text-foreground text-xs">
                  Edit List
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View className="mb-3 flex-row items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
          <Ionicons color={mutedColor} name="search" size={16} />
          <TextInput
            className="flex-1 text-foreground text-sm"
            onChangeText={setSearchText}
            placeholder="Search tasks, notes, or sub-tasks..."
            placeholderTextColor={mutedColor}
            value={searchText}
          />
          {searchText ? (
            <Pressable
              accessibilityLabel="Clear search"
              onPress={handleClearSearch}
            >
              <Ionicons color={mutedColor} name="close-circle" size={16} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          className="mb-2.5 grow-0"
          contentContainerStyle={{ alignItems: "center", gap: 8 }}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {SMART_VIEWS.map((view) => (
            <SmartViewPill
              count={smartViewCounts.get(view.id) ?? 0}
              foregroundColor={foregroundColor}
              isSelected={
                selection.kind === "smart" && selection.view === view.id
              }
              key={view.id}
              onSelect={handleSelectSmartView}
              view={view}
            />
          ))}
        </ScrollView>

        <ScrollView
          className="mb-4 grow-0"
          contentContainerStyle={{ alignItems: "center", gap: 8 }}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {lists.map((list) => (
            <CustomListPill
              count={listOpenCounts.get(list.id) ?? 0}
              isSelected={
                selection.kind === "list" && selection.listId === list.id
              }
              key={list.id}
              list={list}
              onSelect={handleSelectList}
            />
          ))}
          <Pressable
            className="flex-row items-center gap-1 rounded-full border border-border border-dashed px-3 py-1.5 active:opacity-75"
            onPress={handleOpenNewList}
          >
            <Ionicons color={mutedColor} name="add" size={14} />
            <Text className="font-medium text-muted text-xs">New List</Text>
          </Pressable>
        </ScrollView>

        <TasksBody
          dangerColor={dangerColor}
          listsById={listsById}
          mutedColor={mutedColor}
          onEditTodo={handleOpenEditTodo}
          onToggleStatus={handleToggleStatus}
          searchText={searchText}
          status={todosQuery.status}
          tagsById={tagsById}
          visibleTodos={visibleTodos}
        />
      </Container>

      <TodoComposerModal
        defaultDeadline={resolveDefaultDeadline(selection, todayIso)}
        defaultListId={selection.kind === "list" ? selection.listId : null}
        editingTodo={editingTodo}
        isSaving={
          createTodoMutation.isPending ||
          updateTodoMutation.isPending ||
          deleteTodoMutation.isPending
        }
        lists={lists}
        onClose={handleCloseComposer}
        onDelete={handleDeleteTodo}
        onSubmit={handleSubmitTodo}
        tags={tags}
        visible={isComposerVisible}
      />

      <TodoListModal
        editingList={editingList}
        isSaving={
          createListMutation.isPending ||
          updateListMutation.isPending ||
          deleteListMutation.isPending
        }
        onClose={handleCloseListModal}
        onDelete={handleDeleteList}
        onSubmit={handleSubmitList}
        visible={isListModalVisible}
      />
    </View>
  );
}

export default function TasksTabScreen() {
  const { orpc } = useServer();

  if (!orpc) {
    return null;
  }

  return <TasksTabContent orpc={orpc} />;
}
