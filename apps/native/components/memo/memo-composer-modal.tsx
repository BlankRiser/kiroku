import { Ionicons } from "@expo/vector-icons";
import type { MemoItem, TagItem } from "@kiroku/shared/schemas/memo";
import { Button, Spinner, useThemeColor } from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { TagBadge } from "@/components/memo/tag-badge";

export function MemoComposerModal({
  visible,
  editingMemo,
  tags,
  defaultTagId,
  defaultPrivate,
  isSaving,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  editingMemo: MemoItem | null;
  tags: readonly TagItem[];
  defaultTagId: string | null;
  defaultPrivate: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    content: string;
    tagIds: string[];
    isPrivate: boolean;
  }) => Promise<void>;
}) {
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");

  const [content, setContent] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(defaultPrivate);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingMemo) {
      setContent(editingMemo.content);
      setSelectedTagIds(editingMemo.tagIds);
      setIsPrivate(editingMemo.isPrivate);
    } else {
      setContent("");
      setSelectedTagIds(defaultTagId ? [defaultTagId] : []);
      setIsPrivate(defaultPrivate);
    }
  }, [visible, editingMemo, defaultTagId, defaultPrivate]);

  const handleToggleTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    );
  }, []);

  const handleInsertCheckbox = useCallback(() => {
    setContent((prev) => {
      if (!prev.trim()) {
        return "- [ ] ";
      }
      return prev.endsWith("\n") ? `${prev}- [ ] ` : `${prev}\n- [ ] `;
    });
  }, []);

  const handleTogglePrivate = useCallback(() => {
    setIsPrivate((prev) => !prev);
  }, []);

  const handleSave = useCallback(async () => {
    const trimmed = content.trim();
    if (!trimmed) {
      return;
    }
    await onSubmit({
      content: trimmed,
      tagIds: selectedTagIds,
      isPrivate,
    });
  }, [content, isPrivate, onSubmit, selectedTagIds]);

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 bg-background"
      >
        <View className="flex-row items-center justify-between border-border border-b px-4 py-3.5">
          <Pressable className="px-1 py-1 active:opacity-70" onPress={onClose}>
            <Text className="text-base text-muted">Cancel</Text>
          </Pressable>
          <Text className="font-semibold text-base text-foreground">
            {editingMemo ? "Edit Memo" : "New Memo"}
          </Text>
          <Button
            isDisabled={isSaving || !content.trim()}
            onPress={handleSave}
            size="sm"
          >
            {isSaving ? (
              <Spinner color="default" size="sm" />
            ) : (
              <Button.Label>{editingMemo ? "Save" : "Post"}</Button.Label>
            )}
          </Button>
        </View>

        <ScrollView
          className="flex-1 px-4 pt-4"
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            autoFocus
            className="min-h-40 text-base text-foreground leading-6"
            multiline
            onChangeText={setContent}
            placeholder="Write a memo, paste a link, or add - [ ] tasks..."
            placeholderTextColor={mutedColor}
            textAlignVertical="top"
            value={content}
          />

          {tags.length > 0 ? (
            <View className="mt-4 border-border border-t pt-3">
              <Text className="mb-2 font-medium text-muted text-xs uppercase tracking-wider">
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

        <View className="flex-row items-center justify-between border-border border-t bg-surface px-4 py-2.5">
          <View className="flex-row items-center gap-3">
            <Pressable
              className="flex-row items-center gap-1.5 rounded-lg bg-default px-2.5 py-1.5 active:opacity-70"
              onPress={handleInsertCheckbox}
            >
              <Ionicons
                color={foregroundColor}
                name="checkbox-outline"
                size={16}
              />
              <Text className="font-medium text-foreground text-xs">Task</Text>
            </Pressable>

            <Pressable
              className="flex-row items-center gap-1.5 rounded-lg bg-default px-2.5 py-1.5 active:opacity-70"
              onPress={handleTogglePrivate}
            >
              <Ionicons
                color={isPrivate ? accentColor : mutedColor}
                name={isPrivate ? "lock-closed" : "lock-open-outline"}
                size={16}
              />
              <Text className="font-medium text-foreground text-xs">
                {isPrivate ? "Private" : "Public"}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
