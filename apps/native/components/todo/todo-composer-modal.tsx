import { Ionicons } from "@expo/vector-icons";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import type {
  TodoChecklistItem,
  TodoItem,
  TodoListItem,
} from "@kiroku/shared/schemas/todo";
import { generateUuid } from "@kiroku/shared/utils/id";
import { Button, Spinner, useThemeColor } from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TagBadge } from "@/components/memo/tag-badge";
import {
  getEndOfMonthIsoDate,
  getEndOfWeekIsoDate,
  getTodayIsoDate,
  getTomorrowIsoDate,
  LIST_COLOR_HEX,
} from "@/lib/todo-helpers";
import { useResponsive } from "@/lib/use-responsive";

export interface TodoComposerSubmitPayload {
  checklist: TodoChecklistItem[];
  deadline: string | null;
  listId: string | null;
  notes: string;
  tagIds: string[];
  title: string;
}

function SubtaskRow({
  item,
  onToggle,
  onRemove,
}: {
  item: TodoChecklistItem;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");

  const handleToggle = useCallback(() => {
    onToggle(item.id);
  }, [item.id, onToggle]);

  const handleRemove = useCallback(() => {
    onRemove(item.id);
  }, [item.id, onRemove]);

  return (
    <View className="flex-row items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2">
      <Pressable
        accessibilityLabel={`Toggle ${item.title}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.completed }}
        className="min-h-8 flex-1 flex-row items-center gap-2.5 active:opacity-75"
        onPress={handleToggle}
      >
        <Ionicons
          color={item.completed ? accentColor : mutedColor}
          name={item.completed ? "checkmark-circle" : "ellipse-outline"}
          size={20}
        />
        <Text
          className={`flex-1 text-sm ${
            item.completed ? "text-muted line-through" : "text-foreground"
          }`}
        >
          {item.title}
        </Text>
      </Pressable>
      <Pressable
        accessibilityLabel={`Remove ${item.title}`}
        accessibilityRole="button"
        className="min-h-8 min-w-8 items-center justify-center active:opacity-70"
        hitSlop={6}
        onPress={handleRemove}
      >
        <Ionicons color={mutedColor} name="close" size={16} />
      </Pressable>
    </View>
  );
}

function DeadlinePill({
  isSelected,
  label,
  onSelect,
  value,
}: {
  isSelected: boolean;
  label: string;
  onSelect: (value: string | null) => void;
  value: string | null;
}) {
  const handlePress = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <Pressable
      className={`rounded-xl border px-3 py-1.5 ${
        isSelected ? "border-accent bg-accent" : "border-border bg-surface"
      }`}
      onPress={handlePress}
    >
      <Text
        className={`font-medium text-xs ${
          isSelected ? "text-accent-foreground" : "text-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ListSelectPill({
  colorHex,
  id,
  isSelected,
  label,
  onSelect,
}: {
  colorHex: string | null;
  id: string | null;
  isSelected: boolean;
  label: string;
  onSelect: (id: string | null) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  return (
    <Pressable
      className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
        isSelected ? "border-accent bg-accent" : "border-border bg-surface"
      }`}
      onPress={handlePress}
    >
      {colorHex ? (
        <View
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: isSelected ? "#ffffff" : colorHex }}
        />
      ) : null}
      <Text
        className={`font-medium text-xs ${
          isSelected ? "text-accent-foreground" : "text-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TodoComposerModal({
  visible,
  editingTodo,
  lists,
  tags,
  defaultListId,
  defaultDeadline,
  isSaving,
  onClose,
  onDelete,
  onSubmit,
}: {
  visible: boolean;
  editingTodo: TodoItem | null;
  lists: readonly TodoListItem[];
  tags: readonly TagItem[];
  defaultListId: string | null;
  defaultDeadline: string | null;
  isSaving: boolean;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSubmit: (payload: TodoComposerSubmitPayload) => Promise<void>;
}) {
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const dangerColor = useThemeColor("danger");
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsive();

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [checklist, setChecklist] = useState<TodoChecklistItem[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState("");
  const [listId, setListId] = useState<string | null>(defaultListId);
  const [deadline, setDeadline] = useState<string | null>(defaultDeadline);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingTodo) {
      setTitle(editingTodo.title);
      setNotes(editingTodo.notes);
      setChecklist(editingTodo.checklist);
      setNewSubtaskText("");
      setListId(editingTodo.listId);
      setDeadline(editingTodo.deadline);
      setSelectedTagIds(editingTodo.tagIds);
    } else {
      setTitle("");
      setNotes("");
      setChecklist([]);
      setNewSubtaskText("");
      setListId(defaultListId);
      setDeadline(defaultDeadline);
      setSelectedTagIds([]);
    }
  }, [visible, editingTodo, defaultListId, defaultDeadline]);

  const handleAddSubtask = useCallback(() => {
    const trimmed = newSubtaskText.trim();
    if (!trimmed) {
      return;
    }
    setChecklist((prev) => [
      ...prev,
      { id: generateUuid(), title: trimmed, completed: false },
    ]);
    setNewSubtaskText("");
  }, [newSubtaskText]);

  const handleToggleSubtask = useCallback((id: string) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  }, []);

  const handleRemoveSubtask = useCallback((id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleToggleTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    );
  }, []);

  const handleSave = useCallback(async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return;
    }
    const pendingSubtask = newSubtaskText.trim();
    const finalChecklist = pendingSubtask
      ? [
          ...checklist,
          { id: generateUuid(), title: pendingSubtask, completed: false },
        ]
      : checklist;

    await onSubmit({
      title: trimmedTitle,
      notes: notes.trim(),
      checklist: finalChecklist,
      listId,
      deadline,
      tagIds: selectedTagIds,
    });
  }, [
    checklist,
    deadline,
    listId,
    newSubtaskText,
    notes,
    onSubmit,
    selectedTagIds,
    title,
  ]);

  const handleDeletePress = useCallback(() => {
    if (!(editingTodo && onDelete)) {
      return;
    }
    Alert.alert("Delete Task", "Are you sure you want to delete this task?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          onDelete(editingTodo.id).catch(() => undefined);
        },
      },
    ]);
  }, [editingTodo, onDelete]);

  const deadlinePresets: readonly { label: string; value: string | null }[] = [
    { label: "None", value: null },
    { label: "Today", value: getTodayIsoDate() },
    { label: "Tomorrow", value: getTomorrowIsoDate() },
    { label: "This week", value: getEndOfWeekIsoDate() },
    { label: "This month", value: getEndOfMonthIsoDate() },
  ];

  const topHeaderPadding =
    Platform.OS === "android" ? Math.max(insets.top, 12) : 14;
  const bottomBarPadding = Math.max(insets.bottom, 12);
  const canSave = title.trim().length > 0;
  const completedCount = checklist.filter((c) => c.completed).length;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      statusBarTranslucent={false}
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
      >
        <View
          className="border-border border-b bg-background px-4 pb-3"
          style={{ paddingTop: topHeaderPadding }}
        >
          <View
            className="w-full flex-row items-center justify-between self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <Text
              accessibilityRole="header"
              className="font-semibold text-foreground text-lg tracking-tight"
            >
              {editingTodo ? "Edit Task" : "New Task"}
            </Text>
            {editingTodo && onDelete ? (
              <Pressable
                accessibilityLabel="Delete task"
                accessibilityRole="button"
                className="min-h-9 flex-row items-center gap-1 rounded-lg px-2 py-1 active:opacity-70"
                onPress={handleDeletePress}
              >
                <Ionicons color={dangerColor} name="trash-outline" size={16} />
                <Text className="font-medium text-danger text-xs">Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          className="flex-1 px-4 pt-4"
          contentContainerStyle={
            contentMaxWidth
              ? {
                  width: "100%",
                  maxWidth: contentMaxWidth,
                  alignSelf: "center",
                  paddingBottom: 28,
                }
              : { paddingBottom: 28 }
          }
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            autoFocus={!editingTodo}
            className="font-semibold text-foreground text-lg leading-7"
            onChangeText={setTitle}
            placeholder="Task title..."
            placeholderTextColor={mutedColor}
            returnKeyType="next"
            value={title}
          />

          <TextInput
            className="mt-2 min-h-24 text-foreground text-sm leading-6"
            multiline
            onChangeText={setNotes}
            placeholder="Add notes, links, or details..."
            placeholderTextColor={mutedColor}
            textAlignVertical="top"
            value={notes}
          />

          <View className="mt-4 border-border border-t pt-3.5">
            <View className="mb-2.5 flex-row items-center justify-between">
              <Text className="font-medium text-muted text-xs uppercase tracking-wider">
                Sub-tasks
              </Text>
              {checklist.length > 0 ? (
                <Text className="text-muted text-xs tabular-nums">
                  {completedCount}/{checklist.length} done
                </Text>
              ) : null}
            </View>

            {checklist.length > 0 ? (
              <View className="mb-2.5 gap-2">
                {checklist.map((item) => (
                  <SubtaskRow
                    item={item}
                    key={item.id}
                    onRemove={handleRemoveSubtask}
                    onToggle={handleToggleSubtask}
                  />
                ))}
              </View>
            ) : null}

            <View className="flex-row items-center gap-2">
              <TextInput
                className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-foreground text-sm"
                onChangeText={setNewSubtaskText}
                onSubmitEditing={handleAddSubtask}
                placeholder="Add a sub-task..."
                placeholderTextColor={mutedColor}
                returnKeyType="done"
                value={newSubtaskText}
              />
              <Pressable
                accessibilityLabel="Add sub-task"
                accessibilityRole="button"
                className="h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface active:opacity-75"
                onPress={handleAddSubtask}
              >
                <Ionicons color={foregroundColor} name="add" size={20} />
              </Pressable>
            </View>
          </View>

          <View className="mt-4 border-border border-t pt-3.5">
            <Text className="mb-2.5 font-medium text-muted text-xs uppercase tracking-wider">
              Deadline
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {deadlinePresets.map((preset) => (
                <DeadlinePill
                  isSelected={deadline === preset.value}
                  key={preset.label}
                  label={preset.label}
                  onSelect={setDeadline}
                  value={preset.value}
                />
              ))}
            </View>
          </View>

          {lists.length > 0 ? (
            <View className="mt-4 border-border border-t pt-3.5">
              <Text className="mb-2.5 font-medium text-muted text-xs uppercase tracking-wider">
                List
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <ListSelectPill
                  colorHex={null}
                  id={null}
                  isSelected={listId === null}
                  label="None"
                  onSelect={setListId}
                />
                {lists.map((list) => (
                  <ListSelectPill
                    colorHex={LIST_COLOR_HEX[list.color]}
                    id={list.id}
                    isSelected={listId === list.id}
                    key={list.id}
                    label={list.title}
                    onSelect={setListId}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {tags.length > 0 ? (
            <View className="mt-4 border-border border-t pt-3.5">
              <Text className="mb-2.5 font-medium text-muted text-xs uppercase tracking-wider">
                Tags
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {tags.map((tag) => (
                  <TagBadge
                    color={tag.color}
                    isSelected={selectedTagIds.includes(tag.id)}
                    key={tag.id}
                    name={tag.name}
                    onPressId={handleToggleTag}
                    tagId={tag.id}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          className="border-border border-t bg-surface px-4 pt-3"
          style={{ paddingBottom: bottomBarPadding }}
        >
          <View
            className="w-full flex-row items-center gap-2.5 self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <Button
              className="flex-1"
              isDisabled={isSaving}
              onPress={onClose}
              size="md"
              variant="secondary"
            >
              <Button.Label>Cancel</Button.Label>
            </Button>
            <Button
              className="flex-1"
              isDisabled={isSaving || !canSave}
              onPress={handleSave}
              size="md"
            >
              {isSaving ? (
                <Spinner color="default" size="sm" />
              ) : (
                <Button.Label>
                  {editingTodo ? "Save Changes" : "Save Task"}
                </Button.Label>
              )}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
