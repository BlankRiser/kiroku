import { Ionicons } from "@expo/vector-icons";
import {
  TODO_LIST_COLORS,
  type TodoListColor,
  type TodoListItem,
} from "@kiroku/shared/schemas/todo";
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

import { LIST_COLOR_HEX } from "@/lib/todo-helpers";
import { useResponsive } from "@/lib/use-responsive";

function ColorSwatch({
  color,
  isSelected,
  onSelect,
}: {
  color: TodoListColor;
  isSelected: boolean;
  onSelect: (color: TodoListColor) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(color);
  }, [color, onSelect]);

  return (
    <Pressable
      accessibilityLabel={`${color} color`}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      className={`h-10 w-10 items-center justify-center rounded-full border-2 ${
        isSelected ? "border-foreground" : "border-transparent"
      }`}
      onPress={handlePress}
    >
      <View
        className="h-7 w-7 rounded-full"
        style={{ backgroundColor: LIST_COLOR_HEX[color] }}
      />
    </Pressable>
  );
}

export function TodoListModal({
  visible,
  editingList,
  isSaving,
  onClose,
  onDelete,
  onSubmit,
}: {
  visible: boolean;
  editingList: TodoListItem | null;
  isSaving: boolean;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSubmit: (payload: {
    color: TodoListColor;
    description: string;
    title: string;
  }) => Promise<void>;
}) {
  const mutedColor = useThemeColor("muted");
  const dangerColor = useThemeColor("danger");
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsive();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<TodoListColor>("sky");

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingList) {
      setTitle(editingList.title);
      setDescription(editingList.description);
      setColor(editingList.color);
    } else {
      setTitle("");
      setDescription("");
      setColor("sky");
    }
  }, [visible, editingList]);

  const handleSave = useCallback(async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    await onSubmit({
      title: trimmed,
      description: description.trim(),
      color,
    });
  }, [color, description, onSubmit, title]);

  const handleDeletePress = useCallback(() => {
    if (!(editingList && onDelete)) {
      return;
    }
    Alert.alert("Delete List", `Delete "${editingList.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          onDelete(editingList.id).catch(() => undefined);
        },
      },
    ]);
  }, [editingList, onDelete]);

  const topHeaderPadding =
    Platform.OS === "android" ? Math.max(insets.top, 12) : 14;
  const bottomBarPadding = Math.max(insets.bottom, 12);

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
              {editingList ? "Edit List" : "New List"}
            </Text>
            {editingList && onDelete ? (
              <Pressable
                accessibilityLabel="Delete list"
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
                  paddingBottom: 24,
                }
              : { paddingBottom: 24 }
          }
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            autoFocus={!editingList}
            className="font-semibold text-foreground text-lg leading-7"
            onChangeText={setTitle}
            placeholder="List name..."
            placeholderTextColor={mutedColor}
            value={title}
          />

          <TextInput
            className="mt-2 min-h-20 text-foreground text-sm leading-6"
            multiline
            onChangeText={setDescription}
            placeholder="Optional description..."
            placeholderTextColor={mutedColor}
            textAlignVertical="top"
            value={description}
          />

          <View className="mt-4 border-border border-t pt-3.5">
            <Text className="mb-3 font-medium text-muted text-xs uppercase tracking-wider">
              Color
            </Text>
            <View className="flex-row flex-wrap gap-3">
              {TODO_LIST_COLORS.map((c) => (
                <ColorSwatch
                  color={c}
                  isSelected={color === c}
                  key={c}
                  onSelect={setColor}
                />
              ))}
            </View>
          </View>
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
              isDisabled={isSaving || !title.trim()}
              onPress={handleSave}
              size="md"
            >
              {isSaving ? (
                <Spinner color="default" size="sm" />
              ) : (
                <Button.Label>
                  {editingList ? "Save List" : "Create List"}
                </Button.Label>
              )}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
