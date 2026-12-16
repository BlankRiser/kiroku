import { Ionicons } from "@expo/vector-icons";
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
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { MemoRichContent } from "@/components/memo/memo-rich-content";
import { useServer } from "@/contexts/server-context";
import { useResponsive } from "@/lib/use-responsive";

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
        label: err instanceof Error ? err.message : "Could not send reply",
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

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={Boolean(parentMemo)}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 bg-background"
      >
        <View className="border-border border-b px-4 py-3.5">
          <View
            className="w-full flex-row items-center justify-between self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <Text
              accessibilityRole="header"
              className="font-semibold text-base text-foreground"
            >
              Thread
            </Text>
            <Pressable
              accessibilityLabel="Close thread"
              accessibilityRole="button"
              className="min-h-10 min-w-10 items-center justify-center p-1 active:opacity-70"
              hitSlop={8}
              onPress={onClose}
            >
              <Ionicons color={mutedColor} name="close" size={22} />
            </Pressable>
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
                }
              : undefined
          }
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
            Replies ({replies.length})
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

        <View className="border-border border-t bg-surface px-4 py-3">
          <View
            className="w-full flex-row items-center gap-2 self-center"
            style={contentMaxWidth ? { maxWidth: contentMaxWidth } : undefined}
          >
            <TextInput
              className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-foreground text-sm"
              onChangeText={setReplyText}
              placeholder="Write a reply..."
              placeholderTextColor={mutedColor}
              value={replyText}
            />
            <Button
              isDisabled={createReplyMutation.isPending || !replyText.trim()}
              onPress={handleSendReply}
              size="sm"
            >
              {createReplyMutation.isPending ? (
                <Spinner color="default" size="sm" />
              ) : (
                <Button.Label>Reply</Button.Label>
              )}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
