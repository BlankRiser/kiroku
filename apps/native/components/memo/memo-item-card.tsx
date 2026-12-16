import { Ionicons } from "@expo/vector-icons";
import type {
  LinkPreviewStyle,
  MemoDisplayLength,
  MemoItem,
  MemoPreviewLayout,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import { formatMemoTime } from "@kiroku/shared/utils/dates";
import { useThemeColor } from "heroui-native";
import { memo, useCallback } from "react";
import { Pressable, Text, View } from "react-native";

import { MemoRichContent } from "@/components/memo/memo-rich-content";
import { TagBadge } from "@/components/memo/tag-badge";

const CHECKBOX_LINE_REGEX = /^(\s*[-*+]\s+\[)([ xX])(\])/;

function MemoItemCardImpl({
  memoItem,
  tagsById,
  selectedTagIds,
  displayLength,
  linkPreviewStyle,
  previewLayout,
  onTagPress,
  onOpenActions,
  onOpenThread,
  onUnlockRequest,
  onToggleCheckbox,
}: {
  memoItem: MemoItem;
  tagsById: ReadonlyMap<string, TagItem>;
  selectedTagIds: readonly string[];
  displayLength: MemoDisplayLength;
  linkPreviewStyle: LinkPreviewStyle;
  previewLayout: MemoPreviewLayout;
  onTagPress: (tagId: string) => void;
  onOpenActions: (memoItem: MemoItem) => void;
  onOpenThread: (memoItem: MemoItem) => void;
  onUnlockRequest: () => void;
  onToggleCheckbox: (memoItem: MemoItem, nextContent: string) => void;
}) {
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");

  const handleOpenActions = useCallback(() => {
    onOpenActions(memoItem);
  }, [memoItem, onOpenActions]);

  const handleOpenThread = useCallback(() => {
    onOpenThread(memoItem);
  }, [memoItem, onOpenThread]);

  const handleToggleCheckbox = useCallback(
    (checkboxIndex: number) => {
      const lines = memoItem.content.split("\n");
      let seen = 0;
      let changed = false;
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? "";
        const match = line.match(CHECKBOX_LINE_REGEX);
        if (!match) {
          continue;
        }
        if (seen === checkboxIndex) {
          const nextMark = match[2] === " " ? "x" : " ";
          lines[i] = line.replace(CHECKBOX_LINE_REGEX, `$1${nextMark}$3`);
          changed = true;
          break;
        }
        seen += 1;
      }
      if (changed) {
        onToggleCheckbox(memoItem, lines.join("\n"));
      }
    },
    [memoItem, onToggleCheckbox]
  );

  const resolvedTags = memoItem.tagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is TagItem => Boolean(tag));

  return (
    <View className="mb-3 rounded-2xl border border-border bg-surface p-4">
      <View className="mb-2 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Text className="font-medium text-muted text-xs">
            {formatMemoTime(memoItem.createdAt)}
          </Text>
          {memoItem.isPinned ? (
            <View className="flex-row items-center gap-0.5 rounded-full bg-default px-2 py-0.5">
              <Ionicons color={accentColor} name="pin" size={11} />
              <Text className="font-medium text-[10px] text-foreground">
                Pinned
              </Text>
            </View>
          ) : null}
          {memoItem.isPrivate ? (
            <View className="flex-row items-center gap-0.5 rounded-full bg-default px-2 py-0.5">
              <Ionicons
                color={memoItem.isLocked ? mutedColor : accentColor}
                name={memoItem.isLocked ? "lock-closed" : "lock-open"}
                size={11}
              />
              <Text className="font-medium text-[10px] text-foreground">
                {memoItem.isLocked ? "Locked" : "Private"}
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityLabel="Memo actions"
          accessibilityRole="button"
          className="min-h-9 min-w-9 items-center justify-center rounded-lg p-1.5 active:opacity-60"
          hitSlop={10}
          onPress={handleOpenActions}
        >
          <Ionicons color={mutedColor} name="ellipsis-horizontal" size={18} />
        </Pressable>
      </View>

      {memoItem.isLocked ? (
        <Pressable
          accessibilityHint="Opens PIN entry to reveal private memo"
          accessibilityLabel="Locked private memo"
          accessibilityRole="button"
          className="flex-row items-center gap-3 rounded-xl border border-border bg-default/50 p-3.5 active:opacity-75"
          onPress={onUnlockRequest}
        >
          <Ionicons color={mutedColor} name="lock-closed-outline" size={18} />
          <View className="flex-1">
            <Text className="font-medium text-foreground text-sm">
              Private memo
            </Text>
            <Text className="text-muted text-xs">
              Tap to enter your 6-digit PIN and reveal
            </Text>
          </View>
        </Pressable>
      ) : (
        <MemoRichContent
          content={memoItem.content}
          displayLength={displayLength}
          linkPreviewStyle={linkPreviewStyle}
          onToggleCheckbox={handleToggleCheckbox}
          previewLayout={previewLayout}
        />
      )}

      {resolvedTags.length > 0 || memoItem.replyCount > 0 ? (
        <View className="mt-3 flex-row flex-wrap items-center justify-between gap-2 border-border/60 border-t pt-2.5">
          <View className="flex-1 flex-row flex-wrap gap-1.5">
            {resolvedTags.map((tag) => (
              <TagBadge
                color={tag.color}
                isSelected={selectedTagIds.includes(tag.id)}
                key={tag.id}
                name={tag.name}
                onPressId={onTagPress}
                tagId={tag.id}
              />
            ))}
          </View>

          {memoItem.isLocked ? null : (
            <Pressable
              className="flex-row items-center gap-1 rounded-lg px-2 py-1 active:opacity-70"
              onPress={handleOpenThread}
            >
              <Ionicons
                color={mutedColor}
                name="chatbubble-outline"
                size={14}
              />
              <Text className="font-medium text-muted text-xs">
                {memoItem.replyCount > 0 ? memoItem.replyCount : "Reply"}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

export const MemoItemCard = memo(MemoItemCardImpl);
