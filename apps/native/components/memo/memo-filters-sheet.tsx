import { Ionicons } from "@expo/vector-icons";
import type {
  DateFilterPreset,
  MemoContentFilter,
  MemoStatus,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import { Button, useThemeColor } from "heroui-native";
import { useCallback } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated from "react-native-reanimated";

import { TagBadge } from "@/components/memo/tag-badge";
import { useResponsive } from "@/lib/use-responsive";
import { useSheetDragDismiss } from "@/lib/use-sheet-drag-dismiss";

export const STATUS_OPTIONS: readonly { id: MemoStatus; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "archived", label: "Archived" },
  { id: "trashed", label: "Trash" },
];

export const CONTENT_FILTER_OPTIONS: readonly {
  id: MemoContentFilter;
  label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "pinned", label: "Pinned" },
  { id: "private", label: "Private" },
  { id: "links", label: "Links" },
  { id: "media", label: "Media" },
  { id: "tasks", label: "Tasks" },
];

export const DATE_PRESETS: readonly { id: DateFilterPreset; label: string }[] =
  [
    { id: "all", label: "Any time" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "week", label: "7 days" },
    { id: "month", label: "30 days" },
  ];

function StatusSegmentButton({
  id,
  label,
  isActive,
  onSelect,
}: {
  id: MemoStatus;
  label: string;
  isActive: boolean;
  onSelect: (id: MemoStatus) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      className={`min-h-10 flex-1 items-center justify-center rounded-lg py-2 ${
        isActive ? "bg-accent" : "bg-transparent"
      }`}
      onPress={handlePress}
    >
      <Text
        className={`font-medium text-xs ${
          isActive ? "text-accent-foreground" : "text-muted"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SheetFilterPill<T extends string>({
  id,
  label,
  isActive,
  onSelect,
}: {
  id: T;
  label: string;
  isActive: boolean;
  onSelect: (id: T) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      className={`min-h-9 justify-center rounded-full border px-3 py-1.5 ${
        isActive
          ? "border-accent bg-accent"
          : "border-border bg-default/50 active:opacity-70"
      }`}
      hitSlop={4}
      onPress={handlePress}
    >
      <Text
        className={`font-medium text-xs ${
          isActive ? "text-accent-foreground" : "text-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function MemoFiltersSheet({
  visible,
  statusFilter,
  contentFilter,
  datePreset,
  selectedTagIds,
  tags,
  hasTrashedMemos,
  hasActiveFilters,
  onClose,
  onStatusChange,
  onContentFilterChange,
  onDatePresetChange,
  onTagToggle,
  onEmptyTrash,
  onResetAll,
}: {
  visible: boolean;
  statusFilter: MemoStatus;
  contentFilter: MemoContentFilter;
  datePreset: DateFilterPreset;
  selectedTagIds: readonly string[];
  tags: readonly TagItem[];
  hasTrashedMemos: boolean;
  hasActiveFilters: boolean;
  onClose: () => void;
  onStatusChange: (status: MemoStatus) => void;
  onContentFilterChange: (filter: MemoContentFilter) => void;
  onDatePresetChange: (preset: DateFilterPreset) => void;
  onTagToggle: (tagId: string) => void;
  onEmptyTrash: () => void;
  onResetAll: () => void;
}) {
  const mutedColor = useThemeColor("muted");
  const { isTablet, modalMaxWidth } = useResponsive();
  const {
    backdropAnimatedStyle,
    dismiss,
    handleSheetLayout,
    panGesture,
    sheetAnimatedStyle,
  } = useSheetDragDismiss({
    isOpen: visible,
    onClose,
    disabled: isTablet,
  });

  const handleEmptyTrash = useCallback(() => {
    onEmptyTrash();
    dismiss();
  }, [dismiss, onEmptyTrash]);

  return (
    <Modal
      animationType="none"
      onRequestClose={dismiss}
      transparent
      visible={visible}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          className="flex-1 bg-black/45"
          style={backdropAnimatedStyle}
        >
          <Pressable
            className={`flex-1 ${
              isTablet ? "items-center justify-center px-6" : "justify-end"
            }`}
            onPress={dismiss}
          >
            <Animated.View
              className={`max-h-[82%] w-full border-border bg-surface px-5 pt-3 pb-6 ${
                isTablet ? "rounded-3xl border" : "rounded-t-3xl border-t pb-8"
              }`}
              onLayout={handleSheetLayout}
              style={[
                modalMaxWidth ? { maxWidth: modalMaxWidth } : undefined,
                sheetAnimatedStyle,
              ]}
            >
              <Pressable onPress={undefined}>
                <GestureDetector gesture={panGesture}>
                  <View>
                    {isTablet ? null : (
                      <View className="mb-3 items-center py-1">
                        <View className="h-1 w-10 rounded-full bg-border" />
                      </View>
                    )}

                    <View className="mb-4 flex-row items-center justify-between">
                      <Text
                        accessibilityRole="header"
                        className="font-semibold text-foreground text-lg"
                      >
                        View & Filters
                      </Text>
                      <Pressable
                        accessibilityLabel="Close filters"
                        accessibilityRole="button"
                        className="min-h-10 min-w-10 items-center justify-center p-1 active:opacity-70"
                        hitSlop={8}
                        onPress={dismiss}
                      >
                        <Ionicons color={mutedColor} name="close" size={20} />
                      </Pressable>
                    </View>
                  </View>
                </GestureDetector>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <View className="mb-5">
                    <View className="mb-2 flex-row items-center justify-between">
                      <Text className="font-medium text-muted text-xs uppercase tracking-wider">
                        Folder
                      </Text>
                      {statusFilter === "trashed" && hasTrashedMemos ? (
                        <Pressable
                          className="active:opacity-70"
                          onPress={handleEmptyTrash}
                        >
                          <Text className="font-medium text-danger text-xs">
                            Empty Trash
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View className="flex-row rounded-xl border border-border bg-background p-1">
                      {STATUS_OPTIONS.map((option) => (
                        <StatusSegmentButton
                          id={option.id}
                          isActive={statusFilter === option.id}
                          key={option.id}
                          label={option.label}
                          onSelect={onStatusChange}
                        />
                      ))}
                    </View>
                  </View>

                  <View className="mb-5">
                    <Text className="mb-2 font-medium text-muted text-xs uppercase tracking-wider">
                      Content
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {CONTENT_FILTER_OPTIONS.map((option) => (
                        <SheetFilterPill
                          id={option.id}
                          isActive={contentFilter === option.id}
                          key={option.id}
                          label={option.label}
                          onSelect={onContentFilterChange}
                        />
                      ))}
                    </View>
                  </View>

                  <View className="mb-5">
                    <Text className="mb-2 font-medium text-muted text-xs uppercase tracking-wider">
                      Time Range
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {DATE_PRESETS.map((preset) => (
                        <SheetFilterPill
                          id={preset.id}
                          isActive={datePreset === preset.id}
                          key={preset.id}
                          label={preset.label}
                          onSelect={onDatePresetChange}
                        />
                      ))}
                    </View>
                  </View>

                  {tags.length > 0 ? (
                    <View className="mb-5">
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
                            onPressId={onTagToggle}
                            tagId={tag.id}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                </ScrollView>

                <View className="mt-2 flex-row items-center justify-between gap-3 border-border border-t pt-3">
                  {hasActiveFilters ? (
                    <Button onPress={onResetAll} size="sm" variant="secondary">
                      <Button.Label>Reset All</Button.Label>
                    </Button>
                  ) : (
                    <View />
                  )}
                  <Button onPress={dismiss} size="sm">
                    <Button.Label>Done</Button.Label>
                  </Button>
                </View>
              </Pressable>
            </Animated.View>
          </Pressable>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}
