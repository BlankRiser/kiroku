import { Ionicons } from "@expo/vector-icons";
import type { MemoItem } from "@kiroku/shared/schemas/memo";
import { useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated from "react-native-reanimated";

import { useResponsive } from "@/lib/use-responsive";
import { useSheetDragDismiss } from "@/lib/use-sheet-drag-dismiss";

function ActionRow({
  icon,
  label,
  isDanger = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isDanger?: boolean;
  onPress: () => void;
}) {
  const foregroundColor = useThemeColor("foreground");
  const dangerColor = useThemeColor("danger");

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="min-h-12 flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
      onPress={onPress}
    >
      <Ionicons
        color={isDanger ? dangerColor : foregroundColor}
        name={icon}
        size={20}
      />
      <Text
        className={`text-base ${
          isDanger ? "font-medium text-danger" : "text-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function MemoActionsSheet({
  memoItem,
  onClose,
  onEdit,
  onOpenThread,
  onTogglePin,
  onTogglePrivacy,
  onArchiveToggle,
  onDelete,
}: {
  memoItem: MemoItem | null;
  onClose: () => void;
  onEdit: (memoItem: MemoItem) => void;
  onOpenThread: (memoItem: MemoItem) => void;
  onTogglePin: (memoItem: MemoItem) => void;
  onTogglePrivacy: (memoItem: MemoItem) => void;
  onArchiveToggle: (memoItem: MemoItem) => void;
  onDelete: (memoItem: MemoItem) => void;
}) {
  const handleEdit = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onEdit(memoItem);
  }, [memoItem, onClose, onEdit]);

  const handleOpenThread = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onOpenThread(memoItem);
  }, [memoItem, onClose, onOpenThread]);

  const handleTogglePin = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onTogglePin(memoItem);
  }, [memoItem, onClose, onTogglePin]);

  const handleTogglePrivacy = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onTogglePrivacy(memoItem);
  }, [memoItem, onClose, onTogglePrivacy]);

  const handleArchiveToggle = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onArchiveToggle(memoItem);
  }, [memoItem, onClose, onArchiveToggle]);

  const handleDelete = useCallback(() => {
    if (!memoItem) {
      return;
    }
    onClose();
    onDelete(memoItem);
  }, [memoItem, onClose, onDelete]);

  const { isTablet } = useResponsive();
  const {
    backdropAnimatedStyle,
    dismiss,
    handleSheetLayout,
    panGesture,
    sheetAnimatedStyle,
  } = useSheetDragDismiss({
    isOpen: Boolean(memoItem),
    onClose,
    disabled: isTablet,
  });

  if (!memoItem) {
    return null;
  }

  const isArchived = Boolean(memoItem.archivedAt);
  const isTrashed = Boolean(memoItem.deletedAt);

  return (
    <Modal
      animationType="none"
      onRequestClose={dismiss}
      transparent
      visible={Boolean(memoItem)}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          className="flex-1 bg-black/45"
          style={backdropAnimatedStyle}
        >
          <Pressable
            className={`flex-1 ${
              isTablet
                ? "items-center justify-center px-6"
                : "justify-end px-3 pb-6"
            }`}
            onPress={dismiss}
          >
            <GestureDetector gesture={panGesture}>
              <Animated.View
                className="w-full"
                onLayout={handleSheetLayout}
                style={[
                  isTablet ? { maxWidth: 440 } : undefined,
                  sheetAnimatedStyle,
                ]}
              >
                <View className="overflow-hidden rounded-2xl border border-border bg-surface">
                  {memoItem.isLocked || isTrashed ? null : (
                    <>
                      <ActionRow
                        icon="create-outline"
                        label="Edit Memo"
                        onPress={handleEdit}
                      />
                      <View className="h-px bg-border" />
                      <ActionRow
                        icon="chatbubble-outline"
                        label="View Thread / Comment"
                        onPress={handleOpenThread}
                      />
                      <View className="h-px bg-border" />
                      <ActionRow
                        icon="pin-outline"
                        label={memoItem.isPinned ? "Unpin Memo" : "Pin Memo"}
                        onPress={handleTogglePin}
                      />
                      <View className="h-px bg-border" />
                      <ActionRow
                        icon={
                          memoItem.isPrivate
                            ? "lock-open-outline"
                            : "lock-closed-outline"
                        }
                        label={
                          memoItem.isPrivate ? "Make Public" : "Make Private"
                        }
                        onPress={handleTogglePrivacy}
                      />
                      <View className="h-px bg-border" />
                      <ActionRow
                        icon={
                          isArchived ? "arrow-undo-outline" : "archive-outline"
                        }
                        label={
                          isArchived ? "Restore from Archive" : "Archive Memo"
                        }
                        onPress={handleArchiveToggle}
                      />
                      <View className="h-px bg-border" />
                    </>
                  )}

                  {isTrashed ? (
                    <>
                      <ActionRow
                        icon="arrow-undo-outline"
                        label="Restore Memo"
                        onPress={handleArchiveToggle}
                      />
                      <View className="h-px bg-border" />
                    </>
                  ) : null}

                  <ActionRow
                    icon="trash-outline"
                    isDanger
                    label={isTrashed ? "Delete Permanently" : "Move to Trash"}
                    onPress={handleDelete}
                  />
                </View>

                <Pressable
                  accessibilityLabel="Cancel"
                  accessibilityRole="button"
                  className="mt-2 min-h-12 items-center justify-center rounded-2xl border border-border bg-surface py-3.5 active:opacity-80"
                  onPress={dismiss}
                >
                  <Text className="font-semibold text-base text-foreground">
                    Cancel
                  </Text>
                </Pressable>
              </Animated.View>
            </GestureDetector>
          </Pressable>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}
