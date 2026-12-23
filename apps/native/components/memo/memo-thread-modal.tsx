import type {
  LinkPreviewStyle,
  MemoDisplayLength,
  MemoItem,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
import { formatMemoTime } from "@kiroku/shared/utils/dates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Spinner, useThemeColor, useToast } from "heroui-native";
import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MemoRichContent } from "@/components/memo/memo-rich-content";
import { useResponsive } from "@/lib/use-responsive";
import { useServer } from "@/stores/server-store";

export function MemoThreadModal({
  parentMemo,
  displayLength,
  linkPreviewStyle,
  previewLayout,
  onClose,
}: {
  parentMemo: MemoItem | null;
  displayLength: MemoDisplayLength;
  linkPreviewStyle: LinkPreviewStyle;
  previewLayout: MemoPreviewLayout;
  onClose: () => void;
}) {
  const { orpc } = useServer();
  const { toast } = useToast();
  const qc = useQueryClient();
  const mutedColor = useThemeColor("muted");
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsive();
  const [replyText, setReplyText] = useState("");

  const repliesQuery = useQuery({
    ...(orpc && parentMemo
      ? orpc.memos.list.queryOptions({
          input: { parentId: parentMemo.id, limit: 50 },
        })
      : {
          queryKey: ["memos", "thread", "disabled"],
          queryFn: async () => ({ items: [] as MemoItem[], nextCursor: null }),
        }),
    enabled: Boolean(orpc && parentMemo),
  });

  const createReplyMutation = useMutation({
    ...(orpc
      ? orpc.memos.create.mutationOptions()
      : {
          mutationFn: () => Promise.reject(new Error("Server not connected")),
        }),
    onSuccess: () => {
      setReplyText("");
      qc.invalidateQueries();
    },
    onError: (err) => {
      toast.show({
        variant: "danger",
        label: err instanceof Error ? err.message : "Could not send comment",
      });
    },
  });

  const handleSendReply = useCallback(() => {
    const trimmed = replyText.trim();
    if (!(trimmed && parentMemo)) {
      return;
    }
    createReplyMutation.mutate({
      content: trimmed,
      parentId: parentMemo.id,
      isPrivate: parentMemo.isPrivate,
    });
  }, [createReplyMutation, parentMemo, replyText]);

  if (!parentMemo) {
    return null;
  }

  const replies = repliesQuery.data?.items ?? [];
  const topHeaderPadding =
    Platform.OS === "android" ? Math.max(insets.top, 12) : 14;
  const bottomBarPadding = Math.max(insets.bottom, 12);

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      statusBarTranslucent={false}
      visible={Boolean(parentMemo)}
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
              Thread
            </Text>
            <Text className="text-muted text-xs tabular-nums">
              {replies.length} {replies.length === 1 ? "comment" : "comments"}
            </Text>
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
          <View className="mb-4 rounded-2xl border border-border bg-surface p-4">
            <Text className="mb-2 text-muted text-xs">
              {formatMemoTime(parentMemo.createdAt)}
            </Text>
            <MemoRichContent
              content={parentMemo.content}
              displayLength={displayLength}
              linkPreviewStyle={linkPreviewStyle}
              previewLayout={previewLayout}
            />
          </View>

          <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
            Comments ({replies.length})
          </Text>

          {repliesQuery.status === "pending" ? (
            <View className="items-center py-8">
              <Spinner color="default" size="sm" />
            </View>
          ) : null}

          {replies.map((reply) => (
            <View
              className="mb-2.5 rounded-xl border border-border bg-surface p-3.5"
              key={reply.id}
            >
              <Text className="mb-1 text-[11px] text-muted">
                {formatMemoTime(reply.createdAt)}
              </Text>
              <MemoRichContent
                content={reply.content}
                displayLength={displayLength}
                linkPreviewStyle={linkPreviewStyle}
                previewLayout={previewLayout}
              />
            </View>
          ))}
        </ScrollView>

        <View
          className="border-border border-t bg-surface px-4 pt-3"
          style={{ paddingBottom: bottomBarPadding }}
        >
          <View
            className="w-full gap-2.5 self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <TextInput
              className="max-h-28 min-h-11 rounded-xl border border-border bg-background px-3.5 py-2.5 text-foreground text-sm"
              multiline
              onChangeText={setReplyText}
              placeholder="Write a comment..."
              placeholderTextColor={mutedColor}
              textAlignVertical="top"
              value={replyText}
            />
            <View className="flex-row items-center gap-2.5">
              <Button
                className="flex-1"
                isDisabled={createReplyMutation.isPending}
                onPress={onClose}
                size="md"
                variant="secondary"
              >
                <Button.Label>Close</Button.Label>
              </Button>
              <Button
                className="flex-1"
                isDisabled={createReplyMutation.isPending || !replyText.trim()}
                onPress={handleSendReply}
                size="md"
              >
                {createReplyMutation.isPending ? (
                  <Spinner color="default" size="sm" />
                ) : (
                  <Button.Label>Comment</Button.Label>
                )}
              </Button>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
