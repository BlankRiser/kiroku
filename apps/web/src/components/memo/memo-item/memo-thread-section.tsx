import type {
  LinkPreviewStyle,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
import {
  formatMemoFullDateTime,
  formatMemoTime,
} from "@kiroku/shared/utils/dates";
import { Button } from "@kiroku/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, Loader2, Send, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { MemoRichContent } from "@/components/memo/link-preview/link-preview-list";
import { refreshMemosForPrivacyChange } from "@/lib/collections";
import { client, orpc } from "@/utils/orpc";

export function MemoThreadSection({
  isPrivate,
  linkPreviewStyle,
  onReplyCountChange,
  parentId,
  previewLayout,
}: {
  isPrivate: boolean;
  linkPreviewStyle: LinkPreviewStyle;
  onReplyCountChange?: () => void;
  parentId: string;
  previewLayout: MemoPreviewLayout;
}) {
  const [draft, setDraft] = useState("");
  const queryClient = useQueryClient();

  const threadQuery = useQuery({
    ...orpc.memos.listThread.queryOptions({ input: { parentId } }),
    staleTime: 10_000,
  });

  const createReplyMutation = useMutation({
    mutationFn: async (content: string) =>
      client.memos.create({
        parentId,
        content,
        isPrivate,
      }),
    onSuccess: async () => {
      setDraft("");
      await queryClient.invalidateQueries({
        queryKey: orpc.memos.listThread.queryKey({ input: { parentId } }),
      });
      await refreshMemosForPrivacyChange();
      onReplyCountChange?.();
    },
    onError: () => {
      toast.error("Could not post follow-up note");
    },
  });

  const deleteReplyMutation = useMutation({
    mutationFn: async (replyId: string) =>
      client.memos.delete({ id: replyId, permanent: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.memos.listThread.queryKey({ input: { parentId } }),
      });
      await refreshMemosForPrivacyChange();
      onReplyCountChange?.();
    },
    onError: () => {
      toast.error("Could not delete follow-up note");
    },
  });

  const handleSubmit = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      const trimmed = draft.trim();
      if (!trimmed || createReplyMutation.isPending) {
        return;
      }
      createReplyMutation.mutate(trimmed);
    },
    [createReplyMutation, draft]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  const replies = threadQuery.data ?? [];

  return (
    <div className="relative mt-2.5 ml-3.5 pl-5">
      <span
        aria-hidden="true"
        className="absolute top-1 bottom-3 left-1.5 w-px bg-border/80"
      />
      {threadQuery.isLoading ? (
        <div className="flex items-center gap-2 py-2 text-muted-foreground text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          <span>Loading thread...</span>
        </div>
      ) : null}

      {replies.length > 0 ? (
        <div className="space-y-2.5 pb-2.5">
          {replies.map((reply) => (
            <div
              className="group/reply relative rounded-xl border border-border/60 bg-background/60 px-3 py-2.5"
              key={reply.id}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <time
                  className="text-[11px] text-muted-foreground tabular-nums"
                  dateTime={reply.createdAt}
                  title={formatMemoFullDateTime(reply.createdAt)}
                >
                  {formatMemoTime(reply.createdAt)}
                </time>
                <Button
                  aria-label="Delete follow-up note"
                  className="size-5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/reply:opacity-100"
                  disabled={deleteReplyMutation.isPending}
                  onClick={() => deleteReplyMutation.mutate(reply.id)}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
              <MemoRichContent
                content={reply.content}
                linkPreviewStyle={linkPreviewStyle}
                previewLayout={previewLayout}
              />
            </div>
          ))}
        </div>
      ) : null}

      <form
        className="flex items-end gap-2 rounded-xl border border-border/75 bg-background/70 px-3 py-2 focus-within:border-ring/65"
        onSubmit={handleSubmit}
      >
        <CornerDownRight className="mb-1.5 size-3.5 shrink-0 text-muted-foreground" />
        <textarea
          aria-label="Add a follow-up note"
          className="max-h-32 flex-1 resize-none bg-transparent text-[13.5px] text-foreground leading-relaxed outline-none placeholder:text-muted-foreground/75"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Add a follow-up note... (Cmd/Ctrl+Enter)"
          rows={1}
          value={draft}
        />
        <Button
          disabled={!draft.trim() || createReplyMutation.isPending}
          size="xs"
          type="submit"
        >
          {createReplyMutation.isPending ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Send className="size-3" />
          )}
          <span>Reply</span>
        </Button>
      </form>
    </div>
  );
}
