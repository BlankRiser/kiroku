import { Ionicons } from "@expo/vector-icons";
import type { MemoItem, TagItem } from "@kiroku/shared/schemas/memo";
import { openBrowserAsync } from "expo-web-browser";
import { Button, Spinner, useThemeColor } from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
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
import type {
  ComposerAttachment,
  MemoComposerDraft,
} from "@/lib/memo-compose-events";
import { useResponsive } from "@/lib/use-responsive";

function getAttachmentIcon(mimeType: string): keyof typeof Ionicons.glyphMap {
  if (mimeType.startsWith("image/")) {
    return "image-outline";
  }
  if (mimeType.startsWith("video/")) {
    return "videocam-outline";
  }
  if (mimeType === "application/pdf" || mimeType.startsWith("text/")) {
    return "document-text-outline";
  }
  return "attach-outline";
}

function AttachmentRow({
  attachment,
  onPreview,
  onRemove,
}: {
  attachment: ComposerAttachment;
  onPreview: (url: string) => void;
  onRemove: (id: string) => void;
}) {
  const foregroundColor = useThemeColor("foreground");
  const mutedColor = useThemeColor("muted");

  const handlePreview = useCallback(() => {
    onPreview(attachment.url);
  }, [attachment.url, onPreview]);

  const handleRemove = useCallback(() => {
    onRemove(attachment.id);
  }, [attachment.id, onRemove]);

  return (
    <View className="flex-row items-center gap-2 rounded-xl border border-border bg-surface p-2.5">
      <Pressable
        accessibilityHint="Opens file in preview"
        accessibilityLabel={`Preview ${attachment.filename}`}
        accessibilityRole="button"
        className="min-h-10 flex-1 flex-row items-center gap-3 active:opacity-75"
        onPress={handlePreview}
      >
        <View className="h-10 w-10 items-center justify-center rounded-lg bg-default">
          <Ionicons
            color={foregroundColor}
            name={getAttachmentIcon(attachment.mimeType)}
            size={20}
          />
        </View>
        <View className="flex-1">
          <Text
            className="font-medium text-foreground text-sm"
            numberOfLines={1}
          >
            {attachment.filename}
          </Text>
          <Text className="text-muted text-xs">Tap to preview</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityLabel={`Remove ${attachment.filename}`}
        accessibilityRole="button"
        className="min-h-10 min-w-10 items-center justify-center p-1.5 active:opacity-70"
        hitSlop={8}
        onPress={handleRemove}
      >
        <Ionicons color={mutedColor} name="close-circle" size={20} />
      </Pressable>
    </View>
  );
}

export function MemoComposerModal({
  visible,
  editingMemo,
  initialDraft,
  tags,
  defaultTagId,
  defaultPrivate,
  isSaving,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  editingMemo: MemoItem | null;
  initialDraft?: MemoComposerDraft | null;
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
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsive();

  const [content, setContent] = useState("");
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(defaultPrivate);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingMemo) {
      setContent(editingMemo.content);
      setAttachments([]);
      setSelectedTagIds(editingMemo.tagIds);
      setIsPrivate(editingMemo.isPrivate);
    } else if (initialDraft) {
      const draftTagId =
        initialDraft.tagId === undefined ? defaultTagId : initialDraft.tagId;
      setContent(initialDraft.content);
      setAttachments(initialDraft.attachments ?? []);
      setSelectedTagIds(draftTagId ? [draftTagId] : []);
      setIsPrivate(initialDraft.isPrivate ?? defaultPrivate);
    } else {
      setContent("");
      setAttachments([]);
      setSelectedTagIds(defaultTagId ? [defaultTagId] : []);
      setIsPrivate(defaultPrivate);
    }
  }, [visible, editingMemo, initialDraft, defaultTagId, defaultPrivate]);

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

  const handlePreviewAttachment = useCallback(async (url: string) => {
    try {
      await openBrowserAsync(url);
    } catch {
      try {
        await Linking.openURL(url);
      } catch {
        // Ignore open URL failures
      }
    }
  }, []);

  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const canSave = content.trim().length > 0 || attachments.length > 0;

  const handleSave = useCallback(async () => {
    const trimmed = content.trim();
    const attachmentLines = attachments.map((item) => item.url);
    const combinedContent = [trimmed, ...attachmentLines]
      .filter(Boolean)
      .join("\n\n");
    if (!combinedContent) {
      return;
    }
    await onSubmit({
      content: combinedContent,
      tagIds: selectedTagIds,
      isPrivate,
    });
  }, [attachments, content, isPrivate, onSubmit, selectedTagIds]);

  const topHeaderPadding =
    Platform.OS === "android" ? Math.max(insets.top, 12) : 14;
  const bottomBarPadding = Math.max(insets.bottom, 12);
  const trimmedLength = content.trim().length;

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
            <View className="flex-row items-center gap-2">
              <Text
                accessibilityRole="header"
                className="font-semibold text-foreground text-lg tracking-tight"
              >
                {editingMemo ? "Edit Memo" : "New Memo"}
              </Text>
              {isPrivate ? (
                <View className="flex-row items-center gap-1 rounded-full bg-surface px-2 py-0.5">
                  <Ionicons color={accentColor} name="lock-closed" size={11} />
                  <Text className="font-medium text-[11px] text-foreground">
                    Private
                  </Text>
                </View>
              ) : null}
            </View>
            {trimmedLength > 0 ? (
              <Text className="text-muted text-xs tabular-nums">
                {trimmedLength} chars
              </Text>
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
            autoFocus
            className="min-h-44 text-base text-foreground leading-6"
            multiline
            onChangeText={setContent}
            placeholder="Write a memo, paste a link, or add - [ ] tasks..."
            placeholderTextColor={mutedColor}
            textAlignVertical="top"
            value={content}
          />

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

          {attachments.length > 0 ? (
            <View className="mt-4 border-border border-t pt-3.5 pb-4">
              <Text className="mb-2.5 font-medium text-muted text-xs uppercase tracking-wider">
                Attachments ({attachments.length})
              </Text>
              <View className="gap-2">
                {attachments.map((attachment) => (
                  <AttachmentRow
                    attachment={attachment}
                    key={attachment.id}
                    onPreview={handlePreviewAttachment}
                    onRemove={handleRemoveAttachment}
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
            className="w-full gap-3 self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <View className="flex-row items-center gap-2.5">
              <Pressable
                accessibilityLabel="Insert task checkbox"
                accessibilityRole="button"
                className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 active:opacity-75"
                hitSlop={4}
                onPress={handleInsertCheckbox}
              >
                <Ionicons
                  color={foregroundColor}
                  name="checkbox-outline"
                  size={16}
                />
                <Text className="font-medium text-foreground text-xs">
                  Task
                </Text>
              </Pressable>

              <Pressable
                accessibilityLabel={
                  isPrivate
                    ? "Private memo, tap to make public"
                    : "Public memo, tap to make private"
                }
                accessibilityRole="switch"
                accessibilityState={{ checked: isPrivate }}
                className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 active:opacity-75"
                hitSlop={4}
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

            <View className="flex-row items-center gap-2.5">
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
                    {editingMemo ? "Save Changes" : "Save Memo"}
                  </Button.Label>
                )}
              </Button>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
