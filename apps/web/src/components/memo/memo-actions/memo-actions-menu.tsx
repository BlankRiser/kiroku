import {
  deleteMemoOptimistic,
  insertMemoOptimistic,
  setMemoPinnedOptimistic,
  setMemoTagsOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import type { MemoItem, TagItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kiroku/ui/components/dropdown-menu";
import {
  Copy,
  Hash,
  Link2,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { useCallback } from "react";
import { toast } from "sonner";

import { TagPickerPopover } from "@/components/tags/tag-picker-popover";
import { memosCollection } from "@/lib/collections";

interface MemoActionsMenuProps {
  memo: MemoItem;
  onEdit: (memoId: string) => void;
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
}: MemoActionsMenuProps) {
  const handleCopyContent = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(memo.content);
      toast.success("Memo copied");
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  }, [memo.content]);

  const handleCopyLink = useCallback(async () => {
    try {
      const url = `${window.location.origin}/?memoId=${encodeURIComponent(memo.id)}`;
      await navigator.clipboard.writeText(url);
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

  return (
    <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/memo:opacity-100 sm:group-focus-within/memo:opacity-100">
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
        <DropdownMenuContent align="end" className="min-w-44 whitespace-nowrap">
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
          <DropdownMenuItem onClick={handleCopyContent}>
            <Copy className="size-3.5" />
            <span>Copy content</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleCopyLink}>
            <Link2 className="size-3.5" />
            <span>Copy memo link</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleDeleteClick} variant="destructive">
            <Trash2 className="size-3.5" />
            <span>Delete</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
