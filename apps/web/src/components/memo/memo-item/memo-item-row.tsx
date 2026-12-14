import {
  setMemoPinnedOptimistic,
  setMemoPrivacyOptimistic,
  setMemoTagsOptimistic,
  updateMemoContentOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import type {
  LinkPreviewStyle,
  MemoDisplayLength,
  MemoItem,
  MemoPreviewLayout,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import {
  formatMemoFullDateTime,
  formatMemoTime,
} from "@kiroku/shared/utils/dates";
import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Checkbox } from "@kiroku/ui/components/checkbox";
import { ScrollArea } from "@kiroku/ui/components/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Check,
  Loader2,
  Lock,
  LockOpen,
  Maximize2,
  MessageCircle,
  Minimize2,
  Pin,
  PinOff,
  X,
} from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { MemoRichContent } from "@/components/memo/link-preview/link-preview-list";
import { MemoActionsMenu } from "@/components/memo/memo-actions/memo-actions-menu";
import { MemoThreadSection } from "@/components/memo/memo-item/memo-thread-section";
import { TagBadge } from "@/components/tags/tag-badge";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { memosCollection } from "@/lib/collections";

interface MemoItemRowProps {
  displayLength?: MemoDisplayLength;
  isBatchMode?: boolean;
  isBatchSelected?: boolean;
  isEditing: boolean;
  isHighlighted: boolean;
  isPending: boolean;
  isSelected: boolean;
  linkPreviewStyle?: LinkPreviewStyle;
  memo: MemoItem;
  onCancelEdit: () => void;
  onStartEdit: (memoId: string) => void;
  onTagClick: (tagId: string) => void;
  onToggleBatchSelect?: (memoId: string) => void;
  onViewInTimeline?: (memoId: string) => void;
  onStatusChanged?: () => void;
  previewLayout?: MemoPreviewLayout;
  selectedTagIds: readonly string[];
  tagsById: ReadonlyMap<string, TagItem>;
}

const CHECKBOX_LINE_REGEX = /^(\s*[-*+]\s+\[)([ xX])(\])/;

function getMemoRowClassName(
  isSelected: boolean,
  isHighlighted: boolean
): string {
  const base =
    "group/memo relative rounded-2xl py-4 transition-colors duration-150 sm:px-4";
  if (isHighlighted) {
    return cn(base, "bg-accent/40 ring-1 ring-primary/50");
  }
  if (isSelected) {
    return cn(base, "bg-card shadow-xs ring-1 ring-border");
  }
  return cn(base, "hover:bg-card/70");
}

function MemoEditBox({
  draftContent,
  editRef,
  onCancel,
  onChange,
  onKeyDown,
  onSave,
}: {
  draftContent: string;
  editRef: React.RefObject<HTMLTextAreaElement | null>;
  onCancel: () => void;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSave: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-ring/65 bg-background/80 p-3 ring-2 ring-ring/15">
      <textarea
        aria-label="Edit memo content"
        className="w-full resize-none bg-transparent text-[15px] text-foreground leading-[1.68] outline-none"
        onChange={onChange}
        onKeyDown={onKeyDown}
        ref={editRef}
        rows={3}
        value={draftContent}
      />
      <div className="flex items-center justify-between gap-2 border-border/60 border-t pt-2">
        <span className="text-[11px] text-muted-foreground">
          Cmd/Ctrl+Enter to save · Esc to cancel
        </span>
        <div className="flex items-center gap-1.5">
          <Button onClick={onCancel} size="xs" type="button" variant="ghost">
            <X className="size-3.5" />
            <span>Cancel</span>
          </Button>
          <Button onClick={onSave} size="xs" type="button">
            <Check className="size-3.5" />
            <span>Save</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function getMemoDotClass(isPrivate: boolean, isLockedEntry: boolean): string {
  if (!isPrivate) {
    return "bg-border";
  }
  return isLockedEntry ? "bg-muted-foreground/45" : "bg-primary";
}

function getPrivacyToggleMeta(isPrivate: boolean, isLocked: boolean) {
  if (!isPrivate) {
    return {
      label: "Make memo private",
      tooltip: "Make private",
    };
  }
  if (isLocked) {
    return {
      label: "Unlock private memo",
      tooltip: "Unlock to view",
    };
  }
  return {
    label: "Make memo public",
    tooltip: "Make public",
  };
}

async function settlePrivacyUpdate(
  whenSettled: Promise<unknown>,
  queryClient: ReturnType<typeof useQueryClient>,
  errorMessage: string
) {
  try {
    await whenSettled;
    await queryClient.invalidateQueries({ queryKey: ["privacy"] });
  } catch {
    toast.error(errorMessage);
  }
}

function MemoPrivacyToggleButton({
  isPrivate,
  isLockedEntry,
  onClick,
}: {
  isLockedEntry: boolean;
  isPrivate: boolean;
  onClick: (event: React.MouseEvent) => void;
}) {
  const privacyMeta = getPrivacyToggleMeta(isPrivate, isLockedEntry);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={privacyMeta.label}
            className={cn(
              "opacity-100 transition-opacity sm:opacity-0 sm:group-hover/memo:opacity-100 sm:group-focus-within/memo:opacity-100",
              isPrivate
                ? "text-primary hover:bg-primary/10 hover:text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
            onClick={onClick}
            size="icon-xs"
            type="button"
            variant="ghost"
          />
        }
      >
        {isPrivate ? (
          <Lock className="size-3.5" />
        ) : (
          <LockOpen className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent>{privacyMeta.tooltip}</TooltipContent>
    </Tooltip>
  );
}

function MemoPinToggleButton({
  isPinned,
  onClick,
}: {
  isPinned: boolean;
  onClick: (event: React.MouseEvent) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={isPinned ? "Unpin memo" : "Pin memo to top"}
            aria-pressed={isPinned}
            className={cn(
              "opacity-100 transition-opacity sm:opacity-0 sm:group-hover/memo:opacity-100 sm:group-focus-within/memo:opacity-100",
              isPinned
                ? "text-primary hover:bg-primary/10 hover:text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
            onClick={onClick}
            size="icon-xs"
            type="button"
            variant="ghost"
          />
        }
      >
        {isPinned ? (
          <PinOff className="size-3.5" />
        ) : (
          <Pin className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent>{isPinned ? "Unpin" : "Pin to top"}</TooltipContent>
    </Tooltip>
  );
}

function MemoExpandToggleButton({
  isExpanded,
  onClick,
}: {
  isExpanded: boolean;
  onClick: (event: React.MouseEvent) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={isExpanded ? "Collapse memo height" : "Expand memo"}
            aria-pressed={isExpanded}
            className={cn(
              isExpanded
                ? "text-primary hover:bg-primary/10 hover:text-primary"
                : "text-muted-foreground opacity-100 transition-opacity hover:text-foreground sm:opacity-0 sm:group-hover/memo:opacity-100 sm:group-focus-within/memo:opacity-100"
            )}
            onClick={onClick}
            size="icon-xs"
            type="button"
            variant="ghost"
          />
        }
      >
        {isExpanded ? (
          <Minimize2 className="size-3.5" />
        ) : (
          <Maximize2 className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent>
        {isExpanded ? "Collapse height" : "Expand full height"}
      </TooltipContent>
    </Tooltip>
  );
}

function MemoReadOnlyBody({
  item,
  isExpanded,
  linkPreviewStyle,
  resolvedTags,
  selectedTagIds,
  onOverflowChange,
  onTagClick,
  onRemoveTag,
  onToggleCheckbox,
  previewLayout,
}: {
  isExpanded: boolean;
  item: MemoItem;
  linkPreviewStyle: LinkPreviewStyle;
  onOverflowChange: (overflowing: boolean) => void;
  onRemoveTag: (tagId: string, event: React.MouseEvent) => void;
  onTagClick: (tagId: string, event: React.MouseEvent) => void;
  onToggleCheckbox: (checkboxIndex: number) => void;
  previewLayout: MemoPreviewLayout;
  resolvedTags: readonly TagItem[];
  selectedTagIds: readonly string[];
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el || isExpanded) {
      return;
    }

    const viewport = el.closest<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    );
    if (!viewport) {
      return;
    }

    const checkOverflow = () => {
      onOverflowChange(viewport.scrollHeight > viewport.clientHeight + 4);
    };

    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [isExpanded, onOverflowChange]);

  const bodyContent = (
    <div ref={contentRef}>
      <MemoRichContent
        content={item.content}
        linkPreviewStyle={linkPreviewStyle}
        onToggleCheckbox={onToggleCheckbox}
        previewLayout={previewLayout}
      />
    </div>
  );

  return (
    <div className="space-y-2.5 sm:pl-3.5">
      {isExpanded ? (
        bodyContent
      ) : (
        <ScrollArea className="max-h-[42.5rem] pr-2.5">
          {bodyContent}
        </ScrollArea>
      )}

      {resolvedTags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {resolvedTags.map((tag) => (
            <TagBadge
              active={selectedTagIds.includes(tag.id)}
              key={tag.id}
              onClick={onTagClick}
              onRemove={onRemoveTag}
              tag={tag}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MemoHeaderMeta({
  dotClass,
  isLockedEntry,
  isPending,
  item,
  onViewClick,
  onViewInTimeline,
}: {
  dotClass: string;
  isLockedEntry: boolean;
  isPending: boolean;
  item: MemoItem;
  onViewClick: (event: React.MouseEvent) => void;
  onViewInTimeline?: (memoId: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs">
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", dotClass)}
      />
      <Tooltip>
        <TooltipTrigger
          render={
            <time
              className="font-normal text-muted-foreground/90 tabular-nums"
              dateTime={item.createdAt}
            />
          }
        >
          {item.isPinned
            ? formatMemoFullDateTime(item.createdAt)
            : formatMemoTime(item.createdAt)}
        </TooltipTrigger>
        <TooltipContent>
          Created {formatMemoFullDateTime(item.createdAt)}
        </TooltipContent>
      </Tooltip>

      {item.editedAt ? (
        <Tooltip>
          <TooltipTrigger
            render={<span className="text-[11px] text-muted-foreground/70" />}
          >
            edited
          </TooltipTrigger>
          <TooltipContent>
            Edited {formatMemoFullDateTime(item.editedAt)}
          </TooltipContent>
        </Tooltip>
      ) : null}

      {isPending ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-2.5 animate-spin" />
          <span>Saving</span>
        </span>
      ) : null}

      {item.isPinned ? (
        <Badge className="h-4 gap-1 px-1.5 text-[10px]" variant="outline">
          <Pin className="size-2.5" />
          <span>Pinned</span>
        </Badge>
      ) : null}

      {item.isPrivate ? (
        <Badge
          className="h-4 gap-1 px-1.5 text-[10px]"
          variant={isLockedEntry ? "outline" : "secondary"}
        >
          <Lock className="size-2.5" />
          <span>Private</span>
        </Badge>
      ) : null}

      {onViewInTimeline ? (
        <button
          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-primary transition-colors hover:bg-primary/10"
          onClick={onViewClick}
          type="button"
        >
          <span>In stream</span>
          <ArrowUpRight className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

function LockedMemoBody({
  isSignedIn,
  onUnlock,
}: {
  isSignedIn: boolean;
  onUnlock: (event: React.MouseEvent) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5 text-muted-foreground text-xs sm:pl-3.5">
      <div
        aria-hidden="true"
        className="flex min-w-0 items-center gap-1.5 opacity-80"
      >
        <span className="h-2 w-24 rounded-full bg-muted" />
        <span className="h-2 w-12 rounded-full bg-muted/65" />
      </div>
      {isSignedIn ? (
        <Button
          className="shrink-0 text-muted-foreground hover:text-foreground"
          onClick={onUnlock}
          size="xs"
          type="button"
          variant="outline"
        >
          <span>Unlock</span>
        </Button>
      ) : null}
    </div>
  );
}

function toggleMarkdownCheckboxAt(
  markdown: string,
  targetIndex: number
): string {
  const lines = markdown.split("\n");
  let current = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line) {
      continue;
    }
    const match = CHECKBOX_LINE_REGEX.exec(line);
    if (match) {
      if (current === targetIndex) {
        const nextMark = match[2] === " " ? "x" : " ";
        lines[i] = line.replace(
          CHECKBOX_LINE_REGEX,
          `${match[1]}${nextMark}${match[3]}`
        );
        return lines.join("\n");
      }
      current += 1;
    }
  }

  return markdown;
}

export const MemoItemRow = memo(function MemoItemRowInner({
  memo: item,
  tagsById,
  selectedTagIds,
  isSelected,
  isEditing,
  isPending,
  isHighlighted,
  isBatchMode = false,
  isBatchSelected = false,
  onToggleBatchSelect,
  onStartEdit,
  onCancelEdit,
  onTagClick,
  onViewInTimeline,
  onStatusChanged,
  previewLayout = "inline",
  displayLength = "cropped",
  linkPreviewStyle = "card",
}: MemoItemRowProps) {
  const [draftContent, setDraftContent] = useState(item.content);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isThreadOpen, setIsThreadOpen] = useState(false);
  const editRef = useRef<HTMLTextAreaElement | null>(null);
  const queryClient = useQueryClient();
  const { isSignedIn, isUnlocked, ensurePinReady, requestUnlock } =
    usePrivateMemos();

  const isLockedEntry = Boolean(item.isPrivate && item.isLocked);

  useEffect(() => {
    if (isEditing) {
      setDraftContent(item.content);
      requestAnimationFrame(() => {
        const el = editRef.current;
        if (el) {
          el.focus();
          el.style.height = "auto";
          el.style.height = `${Math.max(el.scrollHeight, 84)}px`;
          const { length } = el.value;
          el.setSelectionRange(length, length);
        }
      });
    }
  }, [isEditing, item.content]);

  const resolvedTags = item.tagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is TagItem => tag !== undefined);

  const handleSaveEdit = useCallback(() => {
    const trimmed = draftContent.trim();
    if (!trimmed) {
      toast.error("Memo content cannot be empty");
      return;
    }
    if (trimmed === item.content) {
      onCancelEdit();
      return;
    }

    const tagNames = item.tagIds
      .map((id) => tagsById.get(id)?.name ?? "")
      .filter(Boolean);

    const tx = updateMemoContentOptimistic(
      memosCollection,
      item.id,
      trimmed,
      tagNames
    );
    onCancelEdit();

    tx.when("settled").catch(() => {
      toast.error("Could not save memo changes");
    });
  }, [
    draftContent,
    item.content,
    item.id,
    item.tagIds,
    onCancelEdit,
    tagsById,
  ]);

  const handleEditKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        handleSaveEdit();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancelEdit();
      }
    },
    [handleSaveEdit, onCancelEdit]
  );

  const handleDraftChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setDraftContent(event.target.value);
      event.target.style.height = "auto";
      event.target.style.height = `${Math.max(event.target.scrollHeight, 84)}px`;
    },
    []
  );

  const handleTagClick = useCallback(
    (tagId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      onTagClick(tagId);
    },
    [onTagClick]
  );

  const handleRemoveTag = useCallback(
    (tagId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      const nextTagIds = item.tagIds.filter((id) => id !== tagId);
      const tagNames = nextTagIds
        .map((id) => tagsById.get(id)?.name ?? "")
        .filter(Boolean);
      const tx = setMemoTagsOptimistic(
        memosCollection,
        item.id,
        nextTagIds,
        tagNames
      );
      tx.when("settled").catch(() => {
        toast.error("Could not remove tag");
      });
    },
    [item.id, item.tagIds, tagsById]
  );

  const handleToggleCheckbox = useCallback(
    (checkboxIndex: number) => {
      const nextContent = toggleMarkdownCheckboxAt(item.content, checkboxIndex);
      if (nextContent === item.content) {
        return;
      }
      const tagNames = item.tagIds
        .map((id) => tagsById.get(id)?.name ?? "")
        .filter(Boolean);
      const tx = updateMemoContentOptimistic(
        memosCollection,
        item.id,
        nextContent,
        tagNames
      );
      tx.when("settled").catch(() => {
        toast.error("Could not update checklist item");
      });
    },
    [item.content, item.id, item.tagIds, tagsById]
  );

  const handleViewClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      onViewInTimeline?.(item.id);
    },
    [item.id, onViewInTimeline]
  );

  const handleUnlockClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      requestUnlock().catch(() => undefined);
    },
    [requestUnlock]
  );

  const handleTogglePin = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      const nextPinned = !item.isPinned;
      const tx = setMemoPinnedOptimistic(memosCollection, item.id, nextPinned);
      tx.when("settled").catch(() => {
        toast.error(nextPinned ? "Could not pin memo" : "Could not unpin memo");
      });
    },
    [item.id, item.isPinned]
  );

  const handleToggleExpand = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  const handleTogglePrivacy = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!isSignedIn) {
        return;
      }

      if (item.isPrivate && item.isLocked) {
        await requestUnlock();
        return;
      }

      if (item.isPrivate) {
        const tx = setMemoPrivacyOptimistic(memosCollection, item.id, {
          isPrivate: false,
          isUnlocked,
        });
        await settlePrivacyUpdate(
          tx.when("settled"),
          queryClient,
          "Could not make memo public"
        );
        return;
      }

      const ready = await ensurePinReady();
      if (!ready) {
        return;
      }

      const tx = setMemoPrivacyOptimistic(memosCollection, item.id, {
        isPrivate: true,
        isUnlocked,
      });
      await settlePrivacyUpdate(
        tx.when("settled"),
        queryClient,
        "Could not mark memo private"
      );
    },
    [
      ensurePinReady,
      isSignedIn,
      isUnlocked,
      item.id,
      item.isLocked,
      item.isPrivate,
      queryClient,
      requestUnlock,
    ]
  );

  const showReadOnlyBody = !(isLockedEntry || isEditing);
  const showEditBody = !isLockedEntry && isEditing;
  const isFullLength = displayLength === "full";
  const effectiveExpanded = isFullLength || isExpanded;
  const showExpandButton =
    showReadOnlyBody && !isFullLength && (isOverflowing || isExpanded);
  const dotClass = getMemoDotClass(item.isPrivate, isLockedEntry);

  return (
    <article
      className={cn(
        getMemoRowClassName(isSelected, isHighlighted),
        isBatchSelected && "bg-primary/5 ring-1 ring-primary/40"
      )}
      data-memo-id={item.id}
      data-selected={isSelected ? "true" : "false"}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {isBatchMode ? (
            <Checkbox
              aria-label="Select memo"
              checked={isBatchSelected}
              onCheckedChange={() => onToggleBatchSelect?.(item.id)}
            />
          ) : null}
          <MemoHeaderMeta
            dotClass={dotClass}
            isLockedEntry={isLockedEntry}
            isPending={isPending}
            item={item}
            onViewClick={handleViewClick}
            onViewInTimeline={onViewInTimeline}
          />
        </div>

        {isEditing ? null : (
          <div className="flex items-center gap-0.5">
            {showExpandButton ? (
              <MemoExpandToggleButton
                isExpanded={isExpanded}
                onClick={handleToggleExpand}
              />
            ) : null}

            {isLockedEntry ? null : (
              <MemoPinToggleButton
                isPinned={item.isPinned}
                onClick={handleTogglePin}
              />
            )}

            {isSignedIn && !isLockedEntry ? (
              <MemoPrivacyToggleButton
                isLockedEntry={isLockedEntry}
                isPrivate={item.isPrivate}
                onClick={handleTogglePrivacy}
              />
            ) : null}

            {isLockedEntry ? null : (
              <MemoActionsMenu
                memo={item}
                onEdit={onStartEdit}
                onReply={() => setIsThreadOpen((prev) => !prev)}
                onStatusChanged={onStatusChanged}
                tagsById={tagsById}
              />
            )}
          </div>
        )}
      </div>

      {isLockedEntry ? (
        <LockedMemoBody isSignedIn={isSignedIn} onUnlock={handleUnlockClick} />
      ) : null}

      {showEditBody ? (
        <MemoEditBox
          draftContent={draftContent}
          editRef={editRef}
          onCancel={onCancelEdit}
          onChange={handleDraftChange}
          onKeyDown={handleEditKeyDown}
          onSave={handleSaveEdit}
        />
      ) : null}

      {showReadOnlyBody ? (
        <>
          <MemoReadOnlyBody
            isExpanded={effectiveExpanded}
            item={item}
            linkPreviewStyle={linkPreviewStyle}
            onOverflowChange={setIsOverflowing}
            onRemoveTag={handleRemoveTag}
            onTagClick={handleTagClick}
            onToggleCheckbox={handleToggleCheckbox}
            previewLayout={previewLayout}
            resolvedTags={resolvedTags}
            selectedTagIds={selectedTagIds}
          />

          {!item.deletedAt && (item.replyCount > 0 || isThreadOpen) ? (
            <div className="pt-2 sm:pl-3.5">
              <button
                className="inline-flex items-center gap-1.5 rounded-full border border-border/75 bg-background/70 px-2.5 py-0.5 font-medium text-[11.5px] text-muted-foreground transition-colors hover:border-border hover:text-foreground"
                onClick={() => setIsThreadOpen((prev) => !prev)}
                type="button"
              >
                <MessageCircle className="size-3 text-primary/80" />
                <span>
                  {item.replyCount > 0
                    ? `${item.replyCount} ${item.replyCount === 1 ? "follow-up" : "follow-ups"}`
                    : "Follow-up thread"}
                </span>
              </button>
            </div>
          ) : null}

          {!item.deletedAt && isThreadOpen ? (
            <MemoThreadSection
              isPrivate={item.isPrivate}
              linkPreviewStyle={linkPreviewStyle}
              onReplyCountChange={onStatusChanged}
              parentId={item.id}
              previewLayout={previewLayout}
            />
          ) : null}
        </>
      ) : null}
    </article>
  );
});
