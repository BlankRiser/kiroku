import { Ionicons } from "@expo/vector-icons";
import type {
  LinkPreviewStyle,
  MemoDisplayLength,
  MemoItem,
  MemoPreviewLayout,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import { formatMemoTime } from "@kiroku/shared/utils/dates";
import { ImpactFeedbackStyle, impactAsync } from "expo-haptics";
import { useThemeColor } from "heroui-native";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { MemoRichContent } from "@/components/memo/memo-rich-content";
import { TagBadge } from "@/components/memo/tag-badge";
import { EASE_OUT, project, rubberband } from "@/lib/animation-worklets";

const CHECKBOX_LINE_REGEX = /^(\s*[-*+]\s+\[)([ xX])(\])/;
const SWIPE_THRESHOLD = 88;
const MAX_FREE_DRAG = 140;
const DEFAULT_ROW_WIDTH = 360;

function computeSwipeDragOffset(
  raw: number,
  width: number,
  allowRight: boolean,
  allowLeft: boolean
): number {
  "worklet";
  if (raw > 0 && !allowRight) {
    return 0;
  }
  if (raw < 0 && !allowLeft) {
    return 0;
  }
  if (raw > MAX_FREE_DRAG) {
    return MAX_FREE_DRAG + rubberband(raw - MAX_FREE_DRAG, width * 0.5);
  }
  if (raw < -MAX_FREE_DRAG) {
    return -MAX_FREE_DRAG + rubberband(raw + MAX_FREE_DRAG, width * 0.5);
  }
  return raw;
}

function toggleCheckboxInMarkdown(
  content: string,
  checkboxIndex: number
): string | null {
  const lines = content.split("\n");
  let seen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const match = line.match(CHECKBOX_LINE_REGEX);
    if (!match) {
      continue;
    }
    if (seen === checkboxIndex) {
      const nextMark = match[2] === " " ? "x" : " ";
      lines[i] = line.replace(CHECKBOX_LINE_REGEX, `$1${nextMark}$3`);
      return lines.join("\n");
    }
    seen += 1;
  }
  return null;
}

function MemoCardBadges({
  accentColor,
  isLocked,
  isPinned,
  isPrivate,
  mutedColor,
}: {
  accentColor: string;
  isLocked: boolean;
  isPinned: boolean;
  isPrivate: boolean;
  mutedColor: string;
}) {
  return (
    <>
      {isPinned ? (
        <View className="flex-row items-center gap-0.5 rounded-full bg-default px-2 py-0.5">
          <Ionicons color={accentColor} name="pin" size={11} />
          <Text className="font-medium text-[10px] text-foreground">
            Pinned
          </Text>
        </View>
      ) : null}
      {isPrivate ? (
        <View className="flex-row items-center gap-0.5 rounded-full bg-default px-2 py-0.5">
          <Ionicons
            color={isLocked ? mutedColor : accentColor}
            name={isLocked ? "lock-closed" : "lock-open"}
            size={11}
          />
          <Text className="font-medium text-[10px] text-foreground">
            {isLocked ? "Locked" : "Private"}
          </Text>
        </View>
      ) : null}
    </>
  );
}

function MemoItemCardImpl({
  memoItem,
  tagsById,
  selectedTagIds,
  displayLength,
  horizontalPadding = 20,
  linkPreviewStyle,
  previewLayout,
  onTagPress,
  onOpenActions,
  onOpenThread,
  onUnlockRequest,
  onToggleCheckbox,
  onArchive,
  onTogglePrivacy,
}: {
  memoItem: MemoItem;
  tagsById: ReadonlyMap<string, TagItem>;
  selectedTagIds: readonly string[];
  displayLength: MemoDisplayLength;
  horizontalPadding?: number;
  linkPreviewStyle: LinkPreviewStyle;
  previewLayout: MemoPreviewLayout;
  onTagPress: (tagId: string) => void;
  onOpenActions: (memoItem: MemoItem) => void;
  onOpenThread: (memoItem: MemoItem) => void;
  onUnlockRequest: () => void;
  onToggleCheckbox: (memoItem: MemoItem, nextContent: string) => void;
  onArchive: (memoItem: MemoItem) => void;
  onTogglePrivacy: (memoItem: MemoItem) => void;
}) {
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");
  const accentForegroundColor = useThemeColor("accent-foreground");
  const reducedMotion = useReducedMotion();

  const translateX = useSharedValue(0);
  const contextX = useSharedValue(0);
  const rowWidth = useSharedValue(DEFAULT_ROW_WIDTH);
  const hasTriggeredThresholdHaptic = useSharedValue(false);
  const pressHighlight = useSharedValue(0);
  const prevMemoIdRef = useRef(memoItem.id);

  const canSwipeArchive = !(memoItem.archivedAt || memoItem.deletedAt);
  const canSwipePrivacy = !(memoItem.deletedAt || memoItem.isLocked);

  // Reset recycled FlashList cell state when the bound memo changes.
  useEffect(() => {
    if (prevMemoIdRef.current === memoItem.id) {
      return;
    }
    prevMemoIdRef.current = memoItem.id;
    translateX.set(0);
    hasTriggeredThresholdHaptic.set(false);
    pressHighlight.set(0);
  }, [hasTriggeredThresholdHaptic, memoItem.id, pressHighlight, translateX]);

  const handleRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const measured = Math.ceil(event.nativeEvent.layout.width);
      if (measured > 0) {
        rowWidth.set(measured);
      }
    },
    [rowWidth]
  );

  const triggerThresholdHaptic = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      impactAsync(ImpactFeedbackStyle.Light);
    }
  }, []);

  const triggerLongPressHaptic = useCallback(() => {
    if (Platform.OS === "ios" || Platform.OS === "android") {
      impactAsync(ImpactFeedbackStyle.Medium);
    }
  }, []);

  const commitArchive = useCallback(() => {
    onArchive(memoItem);
  }, [memoItem, onArchive]);

  const commitTogglePrivacy = useCallback(() => {
    onTogglePrivacy(memoItem);
  }, [memoItem, onTogglePrivacy]);

  const handleOpenActions = useCallback(() => {
    onOpenActions(memoItem);
  }, [memoItem, onOpenActions]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canSwipeArchive || canSwipePrivacy)
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        .onStart(() => {
          contextX.set(translateX.get());
          hasTriggeredThresholdHaptic.set(false);
          pressHighlight.set(0);
        })
        .onUpdate((event) => {
          const next = computeSwipeDragOffset(
            contextX.get() + event.translationX,
            rowWidth.get(),
            canSwipeArchive,
            canSwipePrivacy
          );
          translateX.set(next);

          const crossed =
            (canSwipeArchive && next >= SWIPE_THRESHOLD) ||
            (canSwipePrivacy && next <= -SWIPE_THRESHOLD);
          if (crossed && !hasTriggeredThresholdHaptic.get()) {
            hasTriggeredThresholdHaptic.set(true);
            scheduleOnRN(triggerThresholdHaptic);
          } else if (!crossed && hasTriggeredThresholdHaptic.get()) {
            hasTriggeredThresholdHaptic.set(false);
          }
        })
        .onEnd((event) => {
          const width = rowWidth.get();
          const projected = translateX.get() + project(event.velocityX);

          if (canSwipeArchive && projected > SWIPE_THRESHOLD) {
            translateX.set(
              withTiming(
                width,
                {
                  duration: 180,
                  easing: EASE_OUT,
                  reduceMotion: ReduceMotion.System,
                },
                (finished) => {
                  if (finished) {
                    scheduleOnRN(commitArchive);
                  }
                }
              )
            );
            return;
          }

          if (canSwipePrivacy && projected < -SWIPE_THRESHOLD) {
            translateX.set(
              withSpring(0, {
                duration: 300,
                dampingRatio: 0.85,
                velocity: event.velocityX,
                reduceMotion: ReduceMotion.System,
              })
            );
            scheduleOnRN(commitTogglePrivacy);
            return;
          }

          translateX.set(
            withSpring(0, {
              duration: 300,
              dampingRatio: 0.85,
              velocity: event.velocityX,
              reduceMotion: ReduceMotion.System,
            })
          );
        }),
    [
      canSwipeArchive,
      canSwipePrivacy,
      commitArchive,
      commitTogglePrivacy,
      contextX,
      hasTriggeredThresholdHaptic,
      pressHighlight,
      rowWidth,
      translateX,
      triggerThresholdHaptic,
    ]
  );

  const longPressGesture = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(350)
        .maxDistance(12)
        .onBegin(() => {
          pressHighlight.set(
            withTiming(1, {
              duration: 150,
              easing: EASE_OUT,
              reduceMotion: ReduceMotion.System,
            })
          );
        })
        .onStart(() => {
          scheduleOnRN(triggerLongPressHaptic);
          scheduleOnRN(handleOpenActions);
        })
        .onFinalize(() => {
          pressHighlight.set(
            withTiming(0, {
              duration: 120,
              easing: EASE_OUT,
              reduceMotion: ReduceMotion.System,
            })
          );
        }),
    [handleOpenActions, pressHighlight, triggerLongPressHaptic]
  );

  const composedGesture = useMemo(
    () => Gesture.Race(panGesture, longPressGesture),
    [longPressGesture, panGesture]
  );

  const rowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const pressHighlightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      pressHighlight.get(),
      [0, 1],
      [0, 0.55],
      Extrapolation.CLAMP
    ),
  }));

  const archiveActionAnimatedStyle = useAnimatedStyle(() => {
    const x = translateX.get();
    const opacity = interpolate(
      x,
      [0, 20, SWIPE_THRESHOLD],
      [0, 0.25, 1],
      Extrapolation.CLAMP
    );
    const scale = reducedMotion
      ? 1
      : interpolate(
          x,
          [0, 24, SWIPE_THRESHOLD],
          [0.85, 0.9, 1],
          Extrapolation.CLAMP
        );
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  const privacyActionAnimatedStyle = useAnimatedStyle(() => {
    const x = translateX.get();
    const opacity = interpolate(
      x,
      [-SWIPE_THRESHOLD, -20, 0],
      [1, 0.25, 0],
      Extrapolation.CLAMP
    );
    const scale = reducedMotion
      ? 1
      : interpolate(
          x,
          [-SWIPE_THRESHOLD, -24, 0],
          [1, 0.9, 0.85],
          Extrapolation.CLAMP
        );
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  const handleOpenThread = useCallback(() => {
    onOpenThread(memoItem);
  }, [memoItem, onOpenThread]);

  const handleToggleCheckbox = useCallback(
    (checkboxIndex: number) => {
      const nextContent = toggleCheckboxInMarkdown(
        memoItem.content,
        checkboxIndex
      );
      if (nextContent !== null) {
        onToggleCheckbox(memoItem, nextContent);
      }
    },
    [memoItem, onToggleCheckbox]
  );

  const resolvedTags = memoItem.tagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is TagItem => Boolean(tag));

  return (
    <View
      className="overflow-hidden border-border/60 border-b"
      onLayout={handleRowLayout}
    >
      {canSwipeArchive ? (
        <Animated.View
          className="absolute top-0 bottom-0 left-0 flex-row items-center justify-start pl-3"
          pointerEvents="none"
          style={archiveActionAnimatedStyle}
        >
          <View className="flex-row items-center gap-1.5 rounded-full bg-accent px-3 py-1.5">
            <Ionicons
              color={accentForegroundColor}
              name="archive-outline"
              size={15}
            />
            <Text
              className="font-semibold text-xs"
              style={{ color: accentForegroundColor }}
            >
              Archive
            </Text>
          </View>
        </Animated.View>
      ) : null}

      {canSwipePrivacy ? (
        <Animated.View
          className="absolute top-0 right-0 bottom-0 flex-row items-center justify-end pr-3"
          pointerEvents="none"
          style={privacyActionAnimatedStyle}
        >
          <View className="flex-row items-center gap-1.5 rounded-full bg-default px-3 py-1.5">
            <Ionicons
              color={accentColor}
              name={
                memoItem.isPrivate ? "lock-open-outline" : "lock-closed-outline"
              }
              size={15}
            />
            <Text className="font-semibold text-foreground text-xs">
              {memoItem.isPrivate ? "Make Public" : "Make Private"}
            </Text>
          </View>
        </Animated.View>
      ) : null}

      <GestureDetector gesture={composedGesture}>
        <Animated.View
          className="bg-background py-3.5"
          style={[rowAnimatedStyle, { paddingHorizontal: horizontalPadding }]}
        >
          <Animated.View
            className="absolute inset-0 bg-default"
            pointerEvents="none"
            style={pressHighlightStyle}
          />
          <View className="mb-1.5 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Text className="font-medium text-muted text-xs">
                {formatMemoTime(memoItem.createdAt)}
              </Text>
              <MemoCardBadges
                accentColor={accentColor}
                isLocked={memoItem.isLocked}
                isPinned={memoItem.isPinned}
                isPrivate={memoItem.isPrivate}
                mutedColor={mutedColor}
              />
            </View>

            <Pressable
              accessibilityLabel="Memo actions"
              accessibilityRole="button"
              className="-mr-1.5 min-h-8 min-w-8 items-center justify-center rounded-lg p-1 active:opacity-60"
              hitSlop={10}
              onPress={handleOpenActions}
            >
              <Ionicons
                color={mutedColor}
                name="ellipsis-horizontal"
                size={18}
              />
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
              <Ionicons
                color={mutedColor}
                name="lock-closed-outline"
                size={18}
              />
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
            <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-2">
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
                  className="-mr-1.5 flex-row items-center gap-1 rounded-lg px-2 py-1 active:opacity-70"
                  onPress={handleOpenThread}
                >
                  <Ionicons
                    color={mutedColor}
                    name="chatbubble-outline"
                    size={14}
                  />
                  <Text className="font-medium text-muted text-xs">
                    {memoItem.replyCount > 0 ? memoItem.replyCount : "Comment"}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export const MemoItemCard = memo(MemoItemCardImpl);
