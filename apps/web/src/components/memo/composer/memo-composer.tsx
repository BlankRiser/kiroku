import { insertMemoOptimistic } from "@kiroku/query-collections/mutations/memo-mutations";
import type { TagItem } from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import { ScrollArea } from "@kiroku/ui/components/scroll-area";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CornerDownLeft,
  Eye,
  Hash,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  LinkPreviewListView,
  useResolvedLinkPreviews,
} from "@/components/memo/link-preview/link-preview-list";
import { MemoMarkdown } from "@/components/memo/markdown/memo-markdown";
import { TagBadge } from "@/components/tags/tag-badge";
import { TagPickerPopover } from "@/components/tags/tag-picker-popover";
import {
  type FailedMemoDraft,
  useMemoWorkspace,
} from "@/hooks/use-memo-workspace";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { authClient } from "@/lib/auth-client";
import { memosCollection, tagsCollection } from "@/lib/collections";
import { orpc, queryClient } from "@/utils/orpc";

interface MemoComposerProps {
  onMemoCreated?: (memoId: string) => void;
}

async function settleMemoSubmission(params: {
  content: string;
  createdAt: string;
  isPrivate: boolean;
  markPendingMemo: (id: string, pending: boolean) => void;
  memoId: string;
  onRetry: (draft: FailedMemoDraft) => void;
  recordFailedDraft: (draft: FailedMemoDraft) => void;
  tagIds: string[];
  tagNames: string[];
  whenSettled: Promise<unknown>;
}) {
  try {
    await params.whenSettled;
    params.markPendingMemo(params.memoId, false);
    if (params.isPrivate) {
      await queryClient.invalidateQueries({ queryKey: ["privacy"] });
    }
  } catch (error: unknown) {
    params.markPendingMemo(params.memoId, false);
    const errorMessage =
      error instanceof Error ? error.message : "Network error while saving";
    const draft: FailedMemoDraft = {
      id: params.memoId,
      content: params.content,
      tagIds: params.tagIds,
      tagNames: params.tagNames,
      isPrivate: params.isPrivate,
      createdAt: params.createdAt,
      errorMessage,
    };
    params.recordFailedDraft(draft);
    toast.error("Could not save memo. Your text is preserved below.", {
      action: {
        label: "Retry",
        onClick: () => {
          params.onRetry(draft);
        },
      },
    });
  }
}

function FailedDraftList({
  failedDrafts,
  isUnlocked,
  onRetry,
  onEdit,
  onDismiss,
}: {
  failedDrafts: readonly FailedMemoDraft[];
  isUnlocked: boolean;
  onDismiss: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onEdit: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onRetry: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {failedDrafts.map((draft) => {
        const previewText =
          draft.isPrivate && !isUnlocked
            ? "Private memo draft preserved safely"
            : draft.content;

        return (
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs"
            exit={{ opacity: 0, y: -4 }}
            initial={{ opacity: 0, y: -4 }}
            key={draft.id}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium text-destructive">
                  Failed to save memo ({draft.errorMessage})
                </p>
                <p className="line-clamp-1 text-muted-foreground">
                  {previewText}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                data-draft-id={draft.id}
                onClick={onRetry}
                size="xs"
                type="button"
                variant="outline"
              >
                <RotateCcw className="size-3" />
                <span>Retry</span>
              </Button>
              <Button
                data-draft-id={draft.id}
                onClick={onEdit}
                size="xs"
                type="button"
                variant="ghost"
              >
                Edit
              </Button>
              <Button
                aria-label="Dismiss failed memo"
                data-draft-id={draft.id}
                onClick={onDismiss}
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                <X className="size-3" />
              </Button>
            </div>
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

function buildSubmissionPayload(params: {
  content: string;
  isPrivate: boolean;
  isSignedIn: boolean;
  overrideDraft?: FailedMemoDraft;
  selectedTagIds: string[];
  tagsById: ReadonlyMap<string, TagItem>;
}) {
  const { overrideDraft } = params;
  const rawText = overrideDraft ? overrideDraft.content : params.content;
  const trimmed = rawText.trim();
  if (!trimmed) {
    return null;
  }

  const tagIds = overrideDraft ? overrideDraft.tagIds : params.selectedTagIds;
  const tagNames = overrideDraft
    ? overrideDraft.tagNames
    : tagIds.map((id) => params.tagsById.get(id)?.name ?? "").filter(Boolean);
  const isPrivate = overrideDraft
    ? Boolean(overrideDraft.isPrivate)
    : params.isSignedIn && params.isPrivate;

  return {
    content: trimmed,
    tagIds,
    tagNames,
    isPrivate,
  };
}

function ComposerToolbar({
  canSubmit,
  isExpanded,
  isPrivate,
  isSignedIn,
  selectedTagIds,
  showPreview,
  onSave,
  onSelectedTagIdsChange,
  onToggleExpanded,
  onTogglePreview,
  onTogglePrivate,
}: {
  canSubmit: boolean;
  isExpanded: boolean;
  isPrivate: boolean;
  isSignedIn: boolean;
  onSave: () => void;
  onSelectedTagIdsChange: (ids: string[]) => void;
  onToggleExpanded: () => void;
  onTogglePreview: () => void;
  onTogglePrivate: () => void;
  selectedTagIds: string[];
  showPreview: boolean;
}) {
  const tagButtonLabel =
    selectedTagIds.length > 0 ? `Tags (${selectedTagIds.length})` : "Tag";
  const expandLabel = isExpanded ? "Collapse composer" : "Expand composer";

  return (
    <div className="flex items-center justify-between gap-2 border-border/60 border-t px-3 py-2">
      <div className="flex items-center gap-1">
        <TagPickerPopover
          onChange={onSelectedTagIdsChange}
          selectedTagIds={selectedTagIds}
          trigger={
            <Button
              aria-label="Add tags to memo"
              className="text-muted-foreground hover:text-foreground"
              size="xs"
              type="button"
              variant="ghost"
            >
              <Hash className="size-3.5" />
              <span>{tagButtonLabel}</span>
            </Button>
          }
        />

        {isSignedIn ? (
          <Button
            aria-label={
              isPrivate
                ? "Memo marked private (click to make public)"
                : "Make memo private"
            }
            aria-pressed={isPrivate}
            className={cn(
              isPrivate
                ? "bg-primary/12 text-primary hover:bg-primary/18 hover:text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
            onClick={onTogglePrivate}
            size="xs"
            type="button"
            variant="ghost"
          >
            {isPrivate ? (
              <Lock className="size-3.5" />
            ) : (
              <LockOpen className="size-3.5" />
            )}
            <span className="hidden sm:inline">
              {isPrivate ? "Private" : "Public"}
            </span>
          </Button>
        ) : null}

        <Button
          aria-label={expandLabel}
          className="text-muted-foreground hover:text-foreground"
          onClick={onToggleExpanded}
          size="xs"
          type="button"
          variant="ghost"
        >
          {isExpanded ? (
            <>
              <Minimize2 className="size-3.5" />
              <span className="hidden sm:inline">Compact</span>
            </>
          ) : (
            <>
              <Maximize2 className="size-3.5" />
              <span className="hidden sm:inline">Expand</span>
            </>
          )}
        </Button>

        {isExpanded ? (
          <Button
            aria-pressed={showPreview}
            className="text-muted-foreground hover:text-foreground"
            onClick={onTogglePreview}
            size="xs"
            type="button"
            variant={showPreview ? "secondary" : "ghost"}
          >
            <Eye className="size-3.5" />
            <span>Preview</span>
          </Button>
        ) : null}
      </div>

      <div className="flex items-center gap-2.5">
        <span className="hidden text-[11px] text-muted-foreground sm:inline">
          Enter to save · Shift+Enter newline
        </span>
        <Button disabled={!canSubmit} onClick={onSave} size="xs" type="button">
          <span>Save</span>
          <CornerDownLeft className="size-3" />
        </Button>
      </div>
    </div>
  );
}

function ComposerMarkdownPreview({ content }: { content: string }) {
  const {
    classifiedUrls,
    failedMediaUrls,
    hasLoadingGenericLinks,
    markMediaFailed,
    markTweetUnavailable,
    previewsByUrl,
    resolvedUrlSet,
    unavailableTweetUrls,
  } = useResolvedLinkPreviews(content);

  if (!content.trim()) {
    return (
      <div className="min-h-36 py-1">
        <p className="text-muted-foreground text-sm italic">
          Nothing to preview yet.
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="max-h-72 min-h-36 py-1 pr-3">
      <div className="space-y-2.5">
        <MemoMarkdown content={content} hiddenBareUrls={resolvedUrlSet} />
        <LinkPreviewListView
          classifiedUrls={classifiedUrls}
          failedMediaUrls={failedMediaUrls}
          hasLoadingGenericLinks={hasLoadingGenericLinks}
          onMediaError={markMediaFailed}
          onTweetUnavailable={markTweetUnavailable}
          previewsByUrl={previewsByUrl}
          unavailableTweetUrls={unavailableTweetUrls}
        />
      </div>
    </ScrollArea>
  );
}

export function MemoComposer({ onMemoCreated }: MemoComposerProps) {
  const {
    composerRef,
    markPendingMemo,
    failedDrafts,
    recordFailedDraft,
    dismissFailedDraft,
    setSelectedMemoId,
  } = useMemoWorkspace();

  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? "local-workspace";
  const { isSignedIn, hasPin, isUnlocked, ensurePinReady } = usePrivateMemos();

  const [content, setContent] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const hasUserModifiedPrivacyRef = useRef<boolean>(false);
  const hasUserModifiedTagsRef = useRef<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const memoDefaultsQuery = useQuery({
    ...orpc.preferences.getMemoDefaults.queryOptions(),
    enabled: isSignedIn,
    staleTime: 30_000,
  });

  const { data: allTags = [] } = useLiveQuery((q) =>
    q.from({ tag: tagsCollection }).orderBy(({ tag }) => tag.name, "asc")
  );

  const tagsById = useMemo(
    () => new Map<string, TagItem>(allTags.map((tag) => [tag.id, tag])),
    [allTags]
  );

  const effectiveDefaultPrivate = Boolean(
    isSignedIn && hasPin && memoDefaultsQuery.data?.defaultMemoPrivate
  );

  const effectiveDefaultTagIds = useMemo(() => {
    const defaultTagId = memoDefaultsQuery.data?.defaultTagId;
    if (!(isSignedIn && defaultTagId && tagsById.has(defaultTagId))) {
      return [];
    }
    return [defaultTagId];
  }, [isSignedIn, memoDefaultsQuery.data?.defaultTagId, tagsById]);

  useEffect(() => {
    if (!hasUserModifiedPrivacyRef.current) {
      setIsPrivate(effectiveDefaultPrivate);
    }
  }, [effectiveDefaultPrivate]);

  useEffect(() => {
    if (!hasUserModifiedTagsRef.current) {
      setSelectedTagIds(effectiveDefaultTagIds);
    }
  }, [effectiveDefaultTagIds]);

  const selectedTags = useMemo(
    () =>
      selectedTagIds
        .map((id) => tagsById.get(id))
        .filter((tag): tag is TagItem => tag !== undefined),
    [selectedTagIds, tagsById]
  );

  const resizeTextarea = useCallback(
    (el: HTMLTextAreaElement, expanded: boolean) => {
      el.style.height = "auto";
      const minHeight = expanded ? 160 : 52;
      const maxHeight = expanded ? 420 : 220;
      const nextHeight = Math.min(
        Math.max(el.scrollHeight, minHeight),
        maxHeight
      );
      el.style.height = `${nextHeight}px`;
    },
    []
  );

  // Auto-resize textarea height when expanded state changes
  useEffect(() => {
    const el = composerRef.current;
    if (el) {
      resizeTextarea(el, isExpanded);
    }
  }, [composerRef, isExpanded, resizeTextarea]);

  // Initial focus on open so user can immediately type and press Enter
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [composerRef]);

  const submitMemo = useCallback(
    (overrideDraft?: FailedMemoDraft) => {
      const payload = buildSubmissionPayload({
        content,
        isPrivate,
        isSignedIn,
        overrideDraft,
        selectedTagIds,
        tagsById,
      });
      if (!payload) {
        return;
      }

      const { memo, transaction } = insertMemoOptimistic(memosCollection, {
        id: overrideDraft?.id,
        content: payload.content,
        tagIds: payload.tagIds,
        tagNames: payload.tagNames,
        isPrivate: payload.isPrivate,
        isUnlocked,
        createdAt: overrideDraft?.createdAt,
        userId,
      });

      if (overrideDraft) {
        dismissFailedDraft(overrideDraft.id);
      } else {
        hasUserModifiedPrivacyRef.current = false;
        hasUserModifiedTagsRef.current = false;
        setContent("");
        setSelectedTagIds(effectiveDefaultTagIds);
        setIsPrivate(effectiveDefaultPrivate);
        setShowPreview(false);
        setSelectedMemoId(null);
      }

      markPendingMemo(memo.id, true);
      onMemoCreated?.(memo.id);

      // Maintain focus in composer immediately after submission
      requestAnimationFrame(() => {
        composerRef.current?.focus();
      });

      settleMemoSubmission({
        whenSettled: transaction.when("settled"),
        memoId: memo.id,
        content: payload.content,
        tagIds: payload.tagIds,
        tagNames: payload.tagNames,
        isPrivate: payload.isPrivate,
        createdAt: memo.createdAt,
        markPendingMemo,
        recordFailedDraft,
        onRetry: submitMemo,
      }).catch(() => undefined);
    },
    [
      composerRef,
      content,
      dismissFailedDraft,
      effectiveDefaultPrivate,
      effectiveDefaultTagIds,
      isPrivate,
      isSignedIn,
      isUnlocked,
      markPendingMemo,
      onMemoCreated,
      recordFailedDraft,
      selectedTagIds,
      setSelectedMemoId,
      tagsById,
      userId,
    ]
  );

  // Ctrl/Cmd + Enter always saves from the composer
  useHotkey(
    "Mod+Enter",
    (event) => {
      event.preventDefault();
      submitMemo();
    },
    {
      target: composerRef,
      ignoreInputs: false,
      enabled: true,
    }
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.nativeEvent.isComposing) {
        return;
      }

      if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        submitMemo();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        if (showPreview) {
          setShowPreview(false);
        } else if (isExpanded) {
          setIsExpanded(false);
        } else {
          composerRef.current?.blur();
        }
      }
    },
    [composerRef, isExpanded, showPreview, submitMemo]
  );

  const handleRestoreFailed = useCallback(
    (draft: FailedMemoDraft) => {
      setContent((prev) =>
        prev.trim() ? `${prev}\n\n${draft.content}` : draft.content
      );
      setSelectedTagIds((prev) => [...new Set([...prev, ...draft.tagIds])]);
      dismissFailedDraft(draft.id);
      requestAnimationFrame(() => composerRef.current?.focus());
    },
    [composerRef, dismissFailedDraft]
  );

  const handleContentChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setContent(event.target.value);
      resizeTextarea(event.target, isExpanded);
    },
    [isExpanded, resizeTextarea]
  );

  const handleFocus = useCallback(() => {
    setIsFocused(true);
  }, []);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
  }, []);

  const handleToggleExpanded = useCallback(() => {
    setIsExpanded((prev) => {
      if (prev) {
        setShowPreview(false);
      }
      return !prev;
    });
  }, []);

  const handleTogglePrivate = useCallback(async () => {
    if (isPrivate) {
      hasUserModifiedPrivacyRef.current = true;
      setIsPrivate(false);
      return;
    }
    const ready = await ensurePinReady();
    if (ready) {
      hasUserModifiedPrivacyRef.current = true;
      setIsPrivate(true);
      requestAnimationFrame(() => composerRef.current?.focus());
    }
  }, [composerRef, ensurePinReady, isPrivate]);

  const handleTogglePreview = useCallback(() => {
    setShowPreview((prev) => !prev);
  }, []);

  const handleSaveClick = useCallback(() => {
    submitMemo();
  }, [submitMemo]);

  const handleSelectedTagIdsChange = useCallback((nextIds: string[]) => {
    hasUserModifiedTagsRef.current = true;
    setSelectedTagIds(nextIds);
  }, []);

  const handleRemoveTagClick = useCallback((tagId: string) => {
    hasUserModifiedTagsRef.current = true;
    setSelectedTagIds((prev) => prev.filter((id) => id !== tagId));
  }, []);

  const failedDraftsById = useMemo(
    () => new Map(failedDrafts.map((draft) => [draft.id, draft])),
    [failedDrafts]
  );

  const handleRetryFailedClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { draftId } = event.currentTarget.dataset;
      const found = draftId ? failedDraftsById.get(draftId) : undefined;
      if (found) {
        submitMemo(found);
      }
    },
    [failedDraftsById, submitMemo]
  );

  const handleEditFailedClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { draftId } = event.currentTarget.dataset;
      const found = draftId ? failedDraftsById.get(draftId) : undefined;
      if (found) {
        handleRestoreFailed(found);
      }
    },
    [failedDraftsById, handleRestoreFailed]
  );

  const handleDismissFailedClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { draftId } = event.currentTarget.dataset;
      if (draftId) {
        dismissFailedDraft(draftId);
      }
    },
    [dismissFailedDraft]
  );

  const canSubmit = content.trim().length > 0;

  return (
    <section
      aria-label="New memo composer"
      className="space-y-2.5"
      ref={containerRef}
    >
      <div
        className={cn(
          "rounded-2xl border bg-card/85 transition-all duration-150",
          isFocused
            ? "border-ring/80 shadow-sm ring-3 ring-ring/15"
            : "border-border hover:border-border/90"
        )}
      >
        <div className="px-3.5 pt-3 pb-1.5">
          {showPreview ? (
            <ComposerMarkdownPreview content={content} />
          ) : (
            <textarea
              aria-label="Capture a memo"
              className="w-full resize-none bg-transparent text-[15px] text-foreground leading-[1.6] outline-none placeholder:text-muted-foreground/75"
              onBlur={handleBlur}
              onChange={handleContentChange}
              onFocus={handleFocus}
              onKeyDown={handleKeyDown}
              placeholder="Write a thought, paste a link, or jot Markdown..."
              ref={composerRef}
              rows={isExpanded ? 6 : 2}
              value={content}
            />
          )}
        </div>

        {selectedTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 px-3.5 pb-2">
            {selectedTags.map((tag) => (
              <TagBadge
                key={tag.id}
                onRemove={handleRemoveTagClick}
                tag={tag}
              />
            ))}
          </div>
        ) : null}

        <ComposerToolbar
          canSubmit={canSubmit}
          isExpanded={isExpanded}
          isPrivate={isPrivate}
          isSignedIn={isSignedIn}
          onSave={handleSaveClick}
          onSelectedTagIdsChange={handleSelectedTagIdsChange}
          onToggleExpanded={handleToggleExpanded}
          onTogglePreview={handleTogglePreview}
          onTogglePrivate={handleTogglePrivate}
          selectedTagIds={selectedTagIds}
          showPreview={showPreview}
        />
      </div>

      <FailedDraftList
        failedDrafts={failedDrafts}
        isUnlocked={isUnlocked}
        onDismiss={handleDismissFailedClick}
        onEdit={handleEditFailedClick}
        onRetry={handleRetryFailedClick}
      />
    </section>
  );
}
