import {
  deleteMemoOptimistic,
  insertMemoOptimistic,
  setMemoPinnedOptimistic,
  setMemoTagsOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import type { MemoItem, TagItem } from "@kiroku/shared/schemas/memo";
import type { TodoChecklistItem } from "@kiroku/shared/schemas/todo";
import { generateUuid } from "@kiroku/shared/utils/id";
import { Button } from "@kiroku/ui/components/button";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kiroku/ui/components/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  Copy,
  Hash,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback } from "react";
import { toast } from "sonner";

import { TagPickerPopover } from "@/components/tags/tag-picker-popover";
import { getTodayIsoDate } from "@/components/todo/todo-constants";
import {
  memosCollection,
  refreshMemosForPrivacyChange,
  todosCollection,
} from "@/lib/collections";
import { client } from "@/utils/orpc";

const TASK_LINE_REGEX = /^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/;
const HEADING_OR_BULLET_PREFIX_REGEX = /^(?:#+\s+|[-*+]\s+)/;

function buildTodoFromMemoContent(rawContent: string): {
  checklist: TodoChecklistItem[];
  notes: string;
  title: string;
} {
  const checklist: TodoChecklistItem[] = [];
  const textLines: string[] = [];

  for (const line of rawContent.split("\n")) {
    const taskMatch = TASK_LINE_REGEX.exec(line);
    if (taskMatch) {
      const marker = taskMatch[1] ?? " ";
      const itemTitle = (taskMatch[2] ?? "").trim();
      if (itemTitle) {
        checklist.push({
          id: generateUuid(),
          title: itemTitle,
          completed: marker.toLowerCase() === "x",
        });
      }
      continue;
    }
    textLines.push(line);
  }

  const firstNonEmptyIndex = textLines.findIndex(
    (line) => line.trim().length > 0
  );

  if (firstNonEmptyIndex === -1) {
    return {
      title: "To-do from memo",
      notes: "",
      checklist,
    };
  }

  const rawTitle = textLines[firstNonEmptyIndex]?.trim() ?? "";
  const cleanedTitle = rawTitle
    .replace(HEADING_OR_BULLET_PREFIX_REGEX, "")
    .trim();
  const title = cleanedTitle || "To-do from memo";
  const notes = textLines
    .slice(firstNonEmptyIndex + 1)
    .join("\n")
    .trim();

  return { title, notes, checklist };
}

interface MemoActionsMenuProps {
  memo: MemoItem;
  onEdit: (memoId: string) => void;
  onReply?: (memoId: string) => void;
  onStatusChanged?: () => void;
  tagsById: ReadonlyMap<string, TagItem>;
}

export function handleDeleteMemoWithUndo(
  memo: MemoItem,
  tagsById: ReadonlyMap<string, TagItem>,
  onAfterDelete?: () => void
) {
  const snapshot = { ...memo, tagIds: [...memo.tagIds] };
  const tagNames = snapshot.tagIds
    .map((id) => tagsById.get(id)?.name ?? "")
    .filter(Boolean);

  const tx = deleteMemoOptimistic(memosCollection, memo.id);
  onAfterDelete?.();

  tx.when("settled").catch(() => {
    toast.error("Could not delete memo. Restored to timeline.");
  });

  toast("Memo deleted", {
    action: {
      label: "Undo",
      onClick: () => {
        insertMemoOptimistic(memosCollection, {
          id: snapshot.id,
          content: snapshot.content,
          tagIds: snapshot.tagIds,
          tagNames,
          isPrivate: snapshot.isPrivate,
          isUnlocked: !snapshot.isLocked,
          isPinned: snapshot.isPinned,
          createdAt: snapshot.createdAt,
          userId: snapshot.userId,
        });
      },
    },
  });
}

export function MemoActionsMenu({
  memo,
  tagsById,
  onEdit,
  onReply,
  onStatusChanged,
}: MemoActionsMenuProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleCopyContent = useCallback(async () => {
    try {
      await copyTextToClipboard(memo.content);
      toast.success("Memo copied");
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  }, [memo.content]);

  const handleCopyLink = useCallback(async () => {
    try {
      const url = `${window.location.origin}/?memoId=${encodeURIComponent(memo.id)}`;
      await copyTextToClipboard(url);
      toast.success("Memo link copied");
    } catch {
      toast.error("Failed to copy link");
    }
  }, [memo.id]);

  const handleTagsChange = useCallback(
    (nextTagIds: string[]) => {
      const tagNames = nextTagIds
        .map((id) => tagsById.get(id)?.name ?? "")
        .filter(Boolean);
      const tx = setMemoTagsOptimistic(
        memosCollection,
        memo.id,
        nextTagIds,
        tagNames
      );
      tx.when("settled").catch(() => {
        toast.error("Could not update tags");
      });
    },
    [memo.id, tagsById]
  );

  const handleDeleteClick = useCallback(() => {
    handleDeleteMemoWithUndo(memo, tagsById);
  }, [memo, tagsById]);

  const handleEditClick = useCallback(() => {
    onEdit(memo.id);
  }, [memo.id, onEdit]);

  const handleTogglePin = useCallback(() => {
    const nextPinned = !memo.isPinned;
    const tx = setMemoPinnedOptimistic(memosCollection, memo.id, nextPinned);
    tx.when("settled").catch(() => {
      toast.error(nextPinned ? "Could not pin memo" : "Could not unpin memo");
    });
  }, [memo.id, memo.isPinned]);

  const handleCreateTodo = useCallback(() => {
    const { title, notes, checklist } = buildTodoFromMemoContent(memo.content);
    const now = new Date().toISOString();
    const todayIso = getTodayIsoDate();

    todosCollection.insert({
      id: generateUuid(),
      userId: "local-workspace",
      listId: null,
      heading: null,
      title,
      notes,
      status: "open",
      whenBucket: "today",
      scheduledDate: todayIso,
      deadline: todayIso,
      checklist,
      tagIds: [],
      sortOrder: 0,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    toast.success("Created to-do from memo", {
      action: {
        label: "View",
        onClick: () => {
          navigate({ to: "/todo" });
        },
      },
    });
  }, [memo.content, navigate]);

  const handleToggleArchive = useCallback(async () => {
    const nextArchivedAt = memo.archivedAt ? null : new Date().toISOString();
    try {
      await client.memos.update({
        id: memo.id,
        archivedAt: nextArchivedAt,
      });
      await refreshMemosForPrivacyChange();
      await queryClient.invalidateQueries({ queryKey: ["memos"] });
      onStatusChanged?.();
      toast.success(memo.archivedAt ? "Restored from archive" : "Archived memo");
    } catch {
      toast.error("Could not update archive status");
    }
  }, [memo.archivedAt, memo.id, onStatusChanged, queryClient]);

  const handleRestoreFromTrash = useCallback(async () => {
    try {
      await client.memos.update({
        id: memo.id,
        deletedAt: null,
        archivedAt: null,
      });
      await refreshMemosForPrivacyChange();
      await queryClient.invalidateQueries({ queryKey: ["memos"] });
      onStatusChanged?.();
      toast.success("Memo restored to stream");
    } catch {
      toast.error("Could not restore memo");
    }
  }, [memo.id, onStatusChanged, queryClient]);

  const handlePermanentDelete = useCallback(async () => {
    try {
      await client.memos.delete({ id: memo.id, permanent: true });
      await queryClient.invalidateQueries({ queryKey: ["memos"] });
      onStatusChanged?.();
      toast.success("Permanently deleted memo");
    } catch {
      toast.error("Could not permanently delete memo");
    }
  }, [memo.id, onStatusChanged, queryClient]);

  const handleReplyClick = useCallback(() => {
    onReply?.(memo.id);
  }, [memo.id, onReply]);

  const isTrashed = Boolean(memo.deletedAt);
  const isArchived = Boolean(memo.archivedAt);

  return (
    <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/memo:opacity-100 sm:group-focus-within/memo:opacity-100">
      {isTrashed ? (
        <>
          <Button
            aria-label="Restore memo"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => {
              handleRestoreFromTrash().catch(() => undefined);
            }}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <RotateCcw className="size-3.5" />
          </Button>
          <Button
            aria-label="Delete forever"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => {
              handlePermanentDelete().catch(() => undefined);
            }}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </>
      ) : (
        <>
          {onReply ? (
            <Button
              aria-label="Add follow-up note"
              className="text-muted-foreground hover:text-foreground"
              onClick={handleReplyClick}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <MessageCircle className="size-3.5" />
            </Button>
          ) : null}

          <TagPickerPopover
            align="end"
            onChange={handleTagsChange}
            selectedTagIds={memo.tagIds}
            trigger={
              <Button
                aria-label="Manage tags"
                className="text-muted-foreground hover:text-foreground"
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                <Hash className="size-3.5" />
              </Button>
            }
          />

          <Button
            aria-label="Edit memo"
            className="text-muted-foreground hover:text-foreground"
            onClick={handleEditClick}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <Pencil className="size-3.5" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  aria-label="More memo actions"
                  className="text-muted-foreground hover:text-foreground"
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <MoreHorizontal className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-44 whitespace-nowrap"
            >
              {onReply ? (
                <DropdownMenuItem onClick={handleReplyClick}>
                  <MessageCircle className="size-3.5" />
                  <span>Add follow-up</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={handleTogglePin}>
                {memo.isPinned ? (
                  <PinOff className="size-3.5" />
                ) : (
                  <Pin className="size-3.5" />
                )}
                <span>{memo.isPinned ? "Unpin from top" : "Pin to top"}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleEditClick}>
                <Pencil className="size-3.5" />
                <span>Edit</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCreateTodo}>
                <CheckSquare className="size-3.5" />
                <span>Create to-do</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyContent}>
                <Copy className="size-3.5" />
                <span>Copy content</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyLink}>
                <Link2 className="size-3.5" />
                <span>Copy memo link</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  handleToggleArchive().catch(() => undefined);
                }}
              >
                {isArchived ? (
                  <ArchiveRestore className="size-3.5" />
                ) : (
                  <Archive className="size-3.5" />
                )}
                <span>{isArchived ? "Unarchive" : "Archive"}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleDeleteClick}
                variant="destructive"
              >
                <Trash2 className="size-3.5" />
                <span>Move to trash</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </div>
  );
}
