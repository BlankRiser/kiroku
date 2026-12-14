import {
  insertMemoOptimistic,
  insertTagOptimistic,
} from "@kiroku/query-collections/mutations/memo-mutations";
import type { TagColor } from "@kiroku/shared/constants/tags";
import type {
  LinkPreviewStyle,
  MemoPreviewLayout,
  TagItem,
} from "@kiroku/shared/schemas/memo";
import { Button } from "@kiroku/ui/components/button";
import { Field } from "@kiroku/ui/components/field";
import { ScrollArea } from "@kiroku/ui/components/scroll-area";
import { Separator } from "@kiroku/ui/components/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Bold,
  CheckSquare,
  Code,
  Code2,
  CornerDownLeft,
  Eraser,
  Eye,
  Hash,
  Italic,
  Link2,
  List,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  PenLine,
  Quote,
  RotateCcw,
  Type,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  InlineTagMenu,
  SlashCommandMenu,
} from "@/components/memo/composer/composer-command-menus";
import {
  type ActiveEditorTrigger,
  applySlashCommandToValue,
  countDraftWords,
  type EditorEditResult,
  extractDetectedLinkCount,
  filterSlashCommands,
  findActiveTrigger,
  indentLinesAtSelection,
  insertCodeBlockAtSelection,
  insertMarkdownLink,
  insertSmartNewline,
  isSingleHttpUrl,
  toggleCurrentLinePrefix,
  wrapSelectionWithSyntax,
} from "@/components/memo/composer/markdown-editor-helpers";
import {
  type ComposerAttachment,
  ComposerAttachmentTray,
  ComposerMediaToolbarButtons,
  uploadComposerFile,
} from "@/components/memo/composer/composer-media-controls";
import { MemoRichContent } from "@/components/memo/link-preview/link-preview-list";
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

interface StoredComposerDraft {
  content: string;
  isPrivate?: boolean;
  tagIds?: string[];
}

const DRAFT_STORAGE_PREFIX = "kiroku-composer-draft:";
const TRAILING_SPACES_REGEX = / +$/;

function getDraftStorageKey(userId: string): string {
  return `${DRAFT_STORAGE_PREFIX}${userId}`;
}

function readStoredDraft(userId: string): StoredComposerDraft | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(userId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!(parsed && typeof parsed === "object")) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.content !== "string") {
      return null;
    }
    return {
      content: record.content,
      tagIds: Array.isArray(record.tagIds)
        ? record.tagIds.filter((id): id is string => typeof id === "string")
        : undefined,
      isPrivate:
        typeof record.isPrivate === "boolean" ? record.isPrivate : undefined,
    };
  } catch {
    return null;
  }
}

function writeStoredDraft(userId: string, draft: StoredComposerDraft | null) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const key = getDraftStorageKey(userId);
    if (!draft?.content.trim()) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function preventBlurMouseDown(event: React.MouseEvent) {
  event.preventDefault();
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

interface FormatActionItem {
  icon: React.ComponentType<{ className?: string }>;
  id: string;
  label: string;
  shortcut?: string;
}

const FORMAT_ACTIONS: readonly FormatActionItem[] = [
  { id: "bold", label: "Bold", shortcut: "⌘B", icon: Bold },
  { id: "italic", label: "Italic", shortcut: "⌘I", icon: Italic },
  { id: "code", label: "Inline code", shortcut: "⌘E", icon: Code },
  { id: "link", label: "Insert link", shortcut: "⌘K", icon: Link2 },
  { id: "todo", label: "Checklist", icon: CheckSquare },
  { id: "bullet", label: "Bullet list", icon: List },
  { id: "quote", label: "Quote", icon: Quote },
  { id: "codeblock", label: "Code block", icon: Code2 },
];

function ComposerFormattingBar({
  onFormatAction,
}: {
  onFormatAction: (actionId: string) => void;
}) {
  const handleButtonClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { formatId } = event.currentTarget.dataset;
      if (formatId) {
        onFormatAction(formatId);
      }
    },
    [onFormatAction]
  );

  return (
    <div
      aria-label="Markdown formatting tools"
      className="flex items-center gap-0.5 overflow-x-auto border-border/50 border-t px-2.5 py-1.5"
      role="toolbar"
    >
      {FORMAT_ACTIONS.map((action) => {
        const Icon = action.icon;
        return (
          <Tooltip key={action.id}>
            <TooltipTrigger
              render={
                <Button
                  aria-label={action.label}
                  className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
                  data-format-id={action.id}
                  onClick={handleButtonClick}
                  onMouseDown={preventBlurMouseDown}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <Icon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent side="top">
              {action.shortcut
                ? `${action.label} (${action.shortcut})`
                : action.label}
            </TooltipContent>
          </Tooltip>
        );
      })}
      <span className="ml-auto hidden pl-2 text-[11px] text-muted-foreground/80 sm:inline">
        Type <kbd className="font-mono text-[10.5px]">/</kbd> for blocks ·{" "}
        <kbd className="font-mono text-[10.5px]">#</kbd> for tags
      </span>
    </div>
  );
}

function ComposerStatusStrip({
  detectedLinkCount,
  hasDraftContent,
  isPrivate,
  showPreview,
  onClearDraft,
  onTogglePreview,
}: {
  detectedLinkCount: number;
  hasDraftContent: boolean;
  isPrivate: boolean;
  onClearDraft: () => void;
  onTogglePreview: () => void;
  showPreview: boolean;
}) {
  if (!(isPrivate || detectedLinkCount > 0 || hasDraftContent)) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-border/45 border-b px-3.5 py-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        {isPrivate ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 font-medium text-primary">
            <Lock className="size-2.5" />
            <span>Private memo · PIN locked</span>
          </span>
        ) : null}

        {detectedLinkCount > 0 ? (
          <button
            className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground"
            onClick={onTogglePreview}
            onMouseDown={preventBlurMouseDown}
            type="button"
          >
            <Link2 className="size-2.5" />
            <span>
              {detectedLinkCount} {detectedLinkCount === 1 ? "link" : "links"}{" "}
              detected · {showPreview ? "Edit" : "Preview"}
            </span>
          </button>
        ) : null}
      </div>

      {hasDraftContent ? (
        <div className="ml-auto flex items-center gap-2 text-muted-foreground">
          <span className="hidden sm:inline">Draft saved</span>
          <button
            aria-label="Clear current draft"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClearDraft}
            type="button"
          >
            <Eraser className="size-2.5" />
            <span>Clear</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ComposerPrivateToggleButton({
  isPrivate,
  onTogglePrivate,
}: {
  isPrivate: boolean;
  onTogglePrivate: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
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
          />
        }
      >
        {isPrivate ? (
          <Lock className="size-3.5" />
        ) : (
          <LockOpen className="size-3.5" />
        )}
        <span className="hidden sm:inline">
          {isPrivate ? "Private" : "Public"}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {isPrivate
          ? "Private memo (locked with your PIN)"
          : "Make this memo private"}
      </TooltipContent>
    </Tooltip>
  );
}

function ComposerExpandButton({
  isExpanded,
  onToggleExpanded,
}: {
  isExpanded: boolean;
  onToggleExpanded: () => void;
}) {
  const expandLabel = isExpanded ? "Compact view (Esc)" : "Expand editor";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={expandLabel}
            aria-pressed={isExpanded}
            className={cn(
              "border",
              isExpanded
                ? "border-border/80 bg-secondary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border/60 hover:text-foreground"
            )}
            onClick={onToggleExpanded}
            size="icon-xs"
            type="button"
            variant={isExpanded ? "secondary" : "ghost"}
          />
        }
      >
        {isExpanded ? (
          <Minimize2 className="size-3.5" />
        ) : (
          <Maximize2 className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent side="bottom">{expandLabel}</TooltipContent>
    </Tooltip>
  );
}

function ComposerPreviewToggleButton({
  showPreview,
  onTogglePreview,
}: {
  onTogglePreview: () => void;
  showPreview: boolean;
}) {
  const label = showPreview
    ? "Back to editor (⌘⇧P)"
    : "Preview Markdown & links (⌘⇧P)";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            aria-pressed={showPreview}
            className={cn(
              "border",
              showPreview
                ? "border-border/80 bg-secondary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border/60 hover:text-foreground"
            )}
            onClick={onTogglePreview}
            size="icon-xs"
            type="button"
            variant={showPreview ? "secondary" : "ghost"}
          />
        }
      >
        {showPreview ? (
          <PenLine className="size-3.5" />
        ) : (
          <Eye className="size-3.5" />
        )}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

function ComposerToolbar({
  canSubmit,
  characterCount,
  isExpanded,
  isPrivate,
  isSignedIn,
  isUploading,
  selectedTagIds,
  showFormatBar,
  showPreview,
  wordCount,
  onFilesSelected,
  onSave,
  onSelectedTagIdsChange,
  onToggleExpanded,
  onToggleFormatBar,
  onTogglePreview,
  onTogglePrivate,
  onVoiceUploaded,
}: {
  canSubmit: boolean;
  characterCount: number;
  isExpanded: boolean;
  isPrivate: boolean;
  isSignedIn: boolean;
  isUploading: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onSave: () => void;
  onSelectedTagIdsChange: (ids: string[]) => void;
  onToggleExpanded: () => void;
  onToggleFormatBar: () => void;
  onTogglePreview: () => void;
  onTogglePrivate: () => void;
  onVoiceUploaded: (attachment: ComposerAttachment) => void;
  selectedTagIds: string[];
  showFormatBar: boolean;
  showPreview: boolean;
  wordCount: number;
}) {
  const tagButtonLabel =
    selectedTagIds.length > 0 ? `Tags (${selectedTagIds.length})` : "Tag";
  const showWordCount = isExpanded || characterCount > 160;
  const saveTooltip = isExpanded
    ? "Save memo (⌘/Ctrl+Enter)"
    : "Enter to save · Shift+Enter for newline";
  const compactKeyHint = isExpanded ? "⌘↵" : "Enter ↵";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-border/60 border-t px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1">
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
          <ComposerPrivateToggleButton
            isPrivate={isPrivate}
            onTogglePrivate={onTogglePrivate}
          />
        ) : null}

        <Separator
          className="mx-0.5 h-3.5 bg-border/70 data-vertical:self-center"
          orientation="vertical"
        />

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Toggle Markdown formatting bar"
                aria-pressed={showFormatBar}
                className={cn(
                  "border",
                  showFormatBar && !showPreview
                    ? "border-border/80 bg-secondary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border/60 hover:text-foreground"
                )}
                disabled={showPreview}
                onClick={onToggleFormatBar}
                onMouseDown={preventBlurMouseDown}
                size="icon-xs"
                type="button"
                variant={showFormatBar && !showPreview ? "secondary" : "ghost"}
              />
            }
          >
            <Type className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Markdown formatting tools (or type / in editor)
          </TooltipContent>
        </Tooltip>

        <ComposerExpandButton
          isExpanded={isExpanded}
          onToggleExpanded={onToggleExpanded}
        />

        <ComposerPreviewToggleButton
          onTogglePreview={onTogglePreview}
          showPreview={showPreview}
        />

        <ComposerMediaToolbarButtons
          isUploading={isUploading}
          onFilesSelected={onFilesSelected}
          onVoiceUploaded={onVoiceUploaded}
        />
      </div>

      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
        {showWordCount ? (
          <span className="hidden text-[11px] text-muted-foreground tabular-nums sm:inline">
            {wordCount}w
          </span>
        ) : null}
        <span className="hidden text-[11px] text-muted-foreground sm:inline">
          {compactKeyHint}
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                disabled={!canSubmit}
                onClick={onSave}
                onMouseDown={preventBlurMouseDown}
                size="xs"
                type="button"
              />
            }
          >
            <span>Save</span>
            <CornerDownLeft className="size-3" />
          </TooltipTrigger>
          <TooltipContent side="bottom">{saveTooltip}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

function ComposerMarkdownPreview({
  content,
  linkPreviewStyle,
  previewLayout,
}: {
  content: string;
  linkPreviewStyle: LinkPreviewStyle;
  previewLayout: MemoPreviewLayout;
}) {
  if (!content.trim()) {
    return (
      <div className="flex h-full items-start px-3.5 pt-3 pb-1.5">
        <p className="text-muted-foreground text-sm italic">
          Nothing to preview yet. Switch back to Write or paste a link to
          inspect it.
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full max-h-full px-3.5 pt-3 pr-4 pb-1.5">
      <MemoRichContent
        content={content}
        linkPreviewStyle={linkPreviewStyle}
        previewLayout={previewLayout}
      />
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
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [lockedBodyHeight, setLockedBodyHeight] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [activeTrigger, setActiveTrigger] =
    useState<ActiveEditorTrigger | null>(null);
  const [menuIndex, setMenuIndex] = useState(0);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  const hasUserModifiedPrivacyRef = useRef<boolean>(false);
  const hasUserModifiedTagsRef = useRef<boolean>(false);
  const hydratedDraftUserRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const bodySlotRef = useRef<HTMLDivElement>(null);
  const compactPreviewHeightRef = useRef<number | null>(null);

  const memoDefaultsQuery = useQuery({
    ...orpc.preferences.getMemoDefaults.queryOptions(),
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

  const resizeTextarea = useCallback(
    (el: HTMLTextAreaElement, expanded: boolean) => {
      el.style.height = "auto";
      const minHeight = expanded ? 168 : 54;
      const maxHeight = expanded ? 420 : 240;
      const nextHeight = Math.min(
        Math.max(el.scrollHeight, minHeight),
        maxHeight
      );
      el.style.height = `${nextHeight}px`;
    },
    []
  );

  // Hydrate saved draft once per workspace user
  useEffect(() => {
    if (hydratedDraftUserRef.current === userId) {
      return;
    }
    hydratedDraftUserRef.current = userId;
    const saved = readStoredDraft(userId);
    if (!saved) {
      return;
    }
    setContent(saved.content);
    if (saved.tagIds && saved.tagIds.length > 0) {
      hasUserModifiedTagsRef.current = true;
      setSelectedTagIds(saved.tagIds);
    }
    if (saved.isPrivate !== undefined) {
      hasUserModifiedPrivacyRef.current = true;
      setIsPrivate(saved.isPrivate);
    }
    if (saved.content.includes("\n") || saved.content.length > 220) {
      setIsExpanded(true);
    }
    requestAnimationFrame(() => {
      if (composerRef.current) {
        resizeTextarea(
          composerRef.current,
          saved.content.includes("\n") || saved.content.length > 220
        );
      }
    });
  }, [composerRef, resizeTextarea, userId]);

  // Persist in-progress draft automatically
  useEffect(() => {
    if (hydratedDraftUserRef.current !== userId) {
      return;
    }
    writeStoredDraft(userId, {
      content,
      tagIds: selectedTagIds,
      isPrivate,
    });
  }, [content, isPrivate, selectedTagIds, userId]);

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

  const slashCommandMatches = useMemo(
    () =>
      activeTrigger?.kind === "slash"
        ? filterSlashCommands(activeTrigger.query)
        : [],
    [activeTrigger]
  );

  const inlineTagMatches = useMemo(() => {
    if (activeTrigger?.kind !== "tag") {
      return [];
    }
    const q = activeTrigger.query.trim().toLowerCase();
    return q
      ? allTags.filter((tag) => tag.name.toLowerCase().includes(q))
      : allTags.slice(0, 8);
  }, [activeTrigger, allTags]);

  const canCreateInlineTag = useMemo(() => {
    if (activeTrigger?.kind !== "tag") {
      return false;
    }
    const q = activeTrigger.query.trim().toLowerCase();
    if (!q) {
      return false;
    }
    return !allTags.some((tag) => tag.name.toLowerCase() === q);
  }, [activeTrigger, allTags]);

  useEffect(() => {
    const el = composerRef.current;
    if (el) {
      resizeTextarea(el, isExpanded);
    }
  }, [composerRef, isExpanded, resizeTextarea]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [composerRef]);

  const applyEditResult = useCallback(
    (result: EditorEditResult) => {
      setContent(result.nextValue);
      setActiveTrigger(null);
      requestAnimationFrame(() => {
        const el = composerRef.current;
        if (!el) {
          return;
        }
        el.focus();
        el.setSelectionRange(
          result.nextSelectionStart,
          result.nextSelectionEnd
        );
        resizeTextarea(el, isExpanded);
      });
    },
    [composerRef, isExpanded, resizeTextarea]
  );

  const refreshTriggerFromElement = useCallback(
    (value: string, el: HTMLTextAreaElement | null) => {
      const cursor = el?.selectionStart ?? value.length;
      const nextTrigger = findActiveTrigger(value, cursor);
      setActiveTrigger(nextTrigger);
      setMenuIndex(0);
    },
    []
  );

  const submitMemo = useCallback(
    (overrideDraft?: FailedMemoDraft) => {
      const attachmentBlock = attachments.map((item) => item.url).join("\n");
      const combinedContent =
        !overrideDraft && attachmentBlock
          ? [content.trim(), attachmentBlock].filter(Boolean).join("\n\n")
          : content;
      const payload = buildSubmissionPayload({
        content: combinedContent,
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
        writeStoredDraft(userId, null);
        setContent("");
        setAttachments([]);
        setSelectedTagIds(effectiveDefaultTagIds);
        setIsPrivate(effectiveDefaultPrivate);
        setShowPreview(false);
        setActiveTrigger(null);
        setSelectedMemoId(null);
      }

      markPendingMemo(memo.id, true);
      onMemoCreated?.(memo.id);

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

  const handleFormatAction = useCallback(
    (actionId: string) => {
      const el = composerRef.current;
      const start = el?.selectionStart ?? content.length;
      const end = el?.selectionEnd ?? content.length;

      let result: EditorEditResult | null = null;
      switch (actionId) {
        case "bold":
          result = wrapSelectionWithSyntax(
            content,
            start,
            end,
            "**",
            "**",
            "bold text"
          );
          break;
        case "italic":
          result = wrapSelectionWithSyntax(
            content,
            start,
            end,
            "*",
            "*",
            "italic text"
          );
          break;
        case "strike":
          result = wrapSelectionWithSyntax(
            content,
            start,
            end,
            "~~",
            "~~",
            "strikethrough"
          );
          break;
        case "code":
          result = wrapSelectionWithSyntax(
            content,
            start,
            end,
            "`",
            "`",
            "code"
          );
          break;
        case "link":
          result = insertMarkdownLink(content, start, end);
          break;
        case "todo":
          result = toggleCurrentLinePrefix(content, start, end, "- [ ] ");
          break;
        case "bullet":
          result = toggleCurrentLinePrefix(content, start, end, "- ");
          break;
        case "quote":
          result = toggleCurrentLinePrefix(content, start, end, "> ");
          break;
        case "codeblock":
          result = insertCodeBlockAtSelection(content, start, end);
          break;
        default:
          break;
      }

      if (result) {
        applyEditResult(result);
      }
    },
    [applyEditResult, composerRef, content]
  );

  const handleSelectSlashCommand = useCallback(
    (commandId: string) => {
      if (activeTrigger?.kind !== "slash") {
        return;
      }
      const result = applySlashCommandToValue(
        content,
        activeTrigger,
        commandId
      );
      applyEditResult(result);
    },
    [activeTrigger, applyEditResult, content]
  );

  const attachTagAndStripTrigger = useCallback(
    (tagId: string) => {
      hasUserModifiedTagsRef.current = true;
      setSelectedTagIds((prev) =>
        prev.includes(tagId) ? prev : [...prev, tagId]
      );
      if (activeTrigger?.kind !== "tag") {
        return;
      }
      const before = content
        .slice(0, activeTrigger.start)
        .replace(TRAILING_SPACES_REGEX, "");
      const after = content.slice(activeTrigger.end);
      const separator = before.length > 0 && after.length > 0 ? " " : "";
      const nextValue = `${before}${separator}${after}`;
      const nextCursor = before.length;
      applyEditResult({
        nextValue,
        nextSelectionStart: nextCursor,
        nextSelectionEnd: nextCursor,
      });
    },
    [activeTrigger, applyEditResult, content]
  );

  const handleCreateInlineTag = useCallback(
    (name: string, color: TagColor = "sage") => {
      const normalized = name.trim().toLowerCase();
      const existing = allTags.find(
        (candidate) => candidate.name.toLowerCase() === normalized
      );
      if (existing) {
        attachTagAndStripTrigger(existing.id);
        return;
      }
      const { tag } = insertTagOptimistic(tagsCollection, {
        name: name.trim(),
        color,
      });
      attachTagAndStripTrigger(tag.id);
    },
    [allTags, attachTagAndStripTrigger]
  );

  // Ctrl/Cmd + Enter always saves from anywhere inside the composer
  useHotkey(
    "Mod+Enter",
    (event) => {
      event.preventDefault();
      submitMemo();
    },
    {
      target: containerRef,
      ignoreInputs: false,
      enabled: true,
    }
  );

  const exitPreview = useCallback(() => {
    setShowPreview(false);
    setLockedBodyHeight(null);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (el) {
        resizeTextarea(el, isExpanded);
        el.focus();
      }
    });
  }, [composerRef, isExpanded, resizeTextarea]);

  const enterPreview = useCallback(() => {
    const measured = bodySlotRef.current?.getBoundingClientRect().height;
    const rounded = measured && measured > 0 ? Math.round(measured) : null;
    if (!isExpanded && rounded !== null) {
      compactPreviewHeightRef.current = rounded;
    }
    setLockedBodyHeight(rounded);
    setActiveTrigger(null);
    setShowPreview(true);
  }, [isExpanded]);

  const handleTogglePreview = useCallback(() => {
    if (showPreview) {
      exitPreview();
    } else {
      enterPreview();
    }
  }, [enterPreview, exitPreview, showPreview]);

  useHotkey(
    "Mod+Shift+P",
    (event) => {
      event.preventDefault();
      handleTogglePreview();
    },
    {
      target: containerRef,
      ignoreInputs: false,
      enabled: true,
    }
  );

  useHotkey(
    "Escape",
    (event) => {
      event.preventDefault();
      exitPreview();
    },
    {
      target: containerRef,
      ignoreInputs: false,
      enabled: showPreview,
    }
  );

  const commitActiveMenuSelection = useCallback(
    (trigger: ActiveEditorTrigger) => {
      if (trigger.kind === "slash") {
        const picked = slashCommandMatches[menuIndex];
        if (picked) {
          handleSelectSlashCommand(picked.id);
        }
        return;
      }
      if (menuIndex < inlineTagMatches.length) {
        const pickedTag = inlineTagMatches[menuIndex];
        if (pickedTag) {
          attachTagAndStripTrigger(pickedTag.id);
        }
        return;
      }
      if (canCreateInlineTag) {
        handleCreateInlineTag(trigger.query);
      }
    },
    [
      attachTagAndStripTrigger,
      canCreateInlineTag,
      handleCreateInlineTag,
      handleSelectSlashCommand,
      inlineTagMatches,
      menuIndex,
      slashCommandMatches,
    ]
  );

  const handleCommandMenuKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
      if (!activeTrigger) {
        return false;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setActiveTrigger(null);
        return true;
      }

      const itemCount =
        activeTrigger.kind === "slash"
          ? slashCommandMatches.length
          : inlineTagMatches.length + (canCreateInlineTag ? 1 : 0);

      if (itemCount === 0) {
        return false;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        setMenuIndex((prev) => (prev + delta + itemCount) % itemCount);
        return true;
      }

      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        commitActiveMenuSelection(activeTrigger);
        return true;
      }

      return false;
    },
    [
      activeTrigger,
      canCreateInlineTag,
      commitActiveMenuSelection,
      inlineTagMatches.length,
      slashCommandMatches.length,
    ]
  );

  const handleFormattingShortcutKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) {
        return false;
      }
      const lower = event.key.toLowerCase();
      if (lower === "b" && !event.shiftKey) {
        event.preventDefault();
        handleFormatAction("bold");
        return true;
      }
      if (lower === "i" && !event.shiftKey) {
        event.preventDefault();
        handleFormatAction("italic");
        return true;
      }
      if (lower === "e" && !event.shiftKey) {
        event.preventDefault();
        handleFormatAction("code");
        return true;
      }
      if (lower === "k" && !event.shiftKey) {
        event.preventDefault();
        handleFormatAction("link");
        return true;
      }
      if (lower === "x" && event.shiftKey) {
        event.preventDefault();
        handleFormatAction("strike");
        return true;
      }
      return false;
    },
    [handleFormatAction]
  );

  const handleEscapeOrEnterKey = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (showPreview) {
          setShowPreview(false);
        } else if (isExpanded) {
          setIsExpanded(false);
        } else {
          composerRef.current?.blur();
        }
        return;
      }

      if (
        event.key !== "Enter" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      event.preventDefault();
      if (isExpanded || event.shiftKey) {
        const el = event.currentTarget;
        applyEditResult(
          insertSmartNewline(content, el.selectionStart, el.selectionEnd)
        );
        return;
      }
      submitMemo();
    },
    [applyEditResult, composerRef, content, isExpanded, showPreview, submitMemo]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.nativeEvent.isComposing) {
        return;
      }
      if (
        handleCommandMenuKeyDown(event) ||
        handleFormattingShortcutKeyDown(event)
      ) {
        return;
      }
      if (event.key === "Tab") {
        const el = event.currentTarget;
        const indented = indentLinesAtSelection(
          content,
          el.selectionStart,
          el.selectionEnd,
          event.shiftKey
        );
        if (indented) {
          event.preventDefault();
          applyEditResult(indented);
        }
        return;
      }
      handleEscapeOrEnterKey(event);
    },
    [
      applyEditResult,
      content,
      handleCommandMenuKeyDown,
      handleEscapeOrEnterKey,
      handleFormattingShortcutKeyDown,
    ]
  );

  const handleFilesSelected = useCallback(async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) {
      return;
    }
    setIsUploading(true);
    try {
      const uploaded = await Promise.all(
        fileList.map((file) => uploadComposerFile(file))
      );
      setAttachments((prev) => [...prev, ...uploaded]);
      toast.success(
        `Attached ${uploaded.length} ${uploaded.length === 1 ? "file" : "files"}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload attachment"
      );
    } finally {
      setIsUploading(false);
    }
  }, []);

  const handleVoiceUploaded = useCallback((attachment: ComposerAttachment) => {
    setAttachments((prev) => [...prev, attachment]);
  }, []);

  const handleRemoveAttachment = useCallback((attachmentId: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
  }, []);

  const handlePaste = useCallback(
    (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const pastedFiles = event.clipboardData.files;
      if (pastedFiles && pastedFiles.length > 0) {
        event.preventDefault();
        handleFilesSelected(pastedFiles).catch(() => undefined);
        return;
      }

      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (start === end) {
        return;
      }
      const pastedText = event.clipboardData.getData("text/plain").trim();
      if (!isSingleHttpUrl(pastedText)) {
        return;
      }
      event.preventDefault();
      applyEditResult(insertMarkdownLink(content, start, end, pastedText));
    },
    [applyEditResult, content, handleFilesSelected]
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
      const nextVal = event.target.value;
      setContent(nextVal);
      resizeTextarea(event.target, isExpanded);
      refreshTriggerFromElement(nextVal, event.target);
    },
    [isExpanded, refreshTriggerFromElement, resizeTextarea]
  );

  const handleTextareaCursorActivity = useCallback(
    (event: React.SyntheticEvent<HTMLTextAreaElement>) => {
      refreshTriggerFromElement(content, event.currentTarget);
    },
    [content, refreshTriggerFromElement]
  );

  const handleClearDraft = useCallback(() => {
    const previousContent = content;
    const previousTagIds = selectedTagIds;
    const previousPrivate = isPrivate;

    hasUserModifiedPrivacyRef.current = false;
    hasUserModifiedTagsRef.current = false;
    writeStoredDraft(userId, null);
    setContent("");
    setSelectedTagIds(effectiveDefaultTagIds);
    setIsPrivate(effectiveDefaultPrivate);
    setActiveTrigger(null);
    setShowPreview(false);

    toast("Draft cleared", {
      action: {
        label: "Undo",
        onClick: () => {
          hasUserModifiedPrivacyRef.current = true;
          hasUserModifiedTagsRef.current = true;
          setContent(previousContent);
          setSelectedTagIds(previousTagIds);
          setIsPrivate(previousPrivate);
        },
      },
    });
    requestAnimationFrame(() => composerRef.current?.focus());
  }, [
    composerRef,
    content,
    effectiveDefaultPrivate,
    effectiveDefaultTagIds,
    isPrivate,
    selectedTagIds,
    userId,
  ]);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
  }, []);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    setActiveTrigger(null);
  }, []);

  const handleToggleExpanded = useCallback(() => {
    const nextExpanded = !isExpanded;
    setIsExpanded(nextExpanded);

    if (!showPreview) {
      if (nextExpanded) {
        const measured = bodySlotRef.current?.getBoundingClientRect().height;
        if (measured && measured > 0) {
          compactPreviewHeightRef.current = Math.round(measured);
        }
      }
      return;
    }

    if (nextExpanded) {
      setLockedBodyHeight((current) => {
        if (current !== null) {
          compactPreviewHeightRef.current = current;
        }
        return Math.min(Math.max((current ?? 76) + 220, 340), 460);
      });
    } else {
      setLockedBodyHeight(compactPreviewHeightRef.current ?? 76);
    }
  }, [isExpanded, showPreview]);

  const handleToggleFormatBar = useCallback(() => {
    setShowFormatBar((prev) => !prev);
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

  const canSubmit = content.trim().length > 0 || attachments.length > 0;
  const wordCount = useMemo(() => countDraftWords(content), [content]);
  const detectedLinkCount = useMemo(
    () => extractDetectedLinkCount(content),
    [content]
  );

  const previewBodyStyle = useMemo(
    () =>
      showPreview && lockedBodyHeight !== null
        ? { height: `${lockedBodyHeight}px` }
        : undefined,
    [lockedBodyHeight, showPreview]
  );

  const placeholderText = isPrivate
    ? "Write a private memo (PIN locked)... Type / for blocks or # for tags"
    : "Write a thought, paste a link, or type / for blocks, # for tags...";

  return (
    <Field
      aria-label="New memo composer"
      className="gap-2.5"
      ref={containerRef}
    >
      <div
        className={cn(
          "rounded-2xl border bg-card/85 transition-all duration-150",
          isPrivate
            ? "border-primary/40 bg-primary/[0.02]"
            : "border-border hover:border-border/90",
          isFocused
            ? "border-ring/80 shadow-sm ring-3 ring-ring/15"
            : undefined,
          isFileDragOver && "border-primary bg-primary/5 ring-2 ring-primary/25"
        )}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsFileDragOver(false);
          }
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
            setIsFileDragOver(true);
          }
        }}
        onDrop={(event) => {
          if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
            event.preventDefault();
            setIsFileDragOver(false);
            handleFilesSelected(event.dataTransfer.files).catch(() => undefined);
          }
        }}
      >
        <ComposerStatusStrip
          detectedLinkCount={detectedLinkCount}
          hasDraftContent={canSubmit}
          isPrivate={isPrivate}
          onClearDraft={handleClearDraft}
          onTogglePreview={handleTogglePreview}
          showPreview={showPreview}
        />

        <div ref={bodySlotRef} style={previewBodyStyle}>
          {showPreview ? (
            <ComposerMarkdownPreview
              content={content}
              linkPreviewStyle={
                memoDefaultsQuery.data?.linkPreviewStyle ?? "card"
              }
              previewLayout={
                memoDefaultsQuery.data?.memoPreviewLayout ?? "inline"
              }
            />
          ) : (
            <>
              <div className="px-3.5 pt-3 pb-1.5">
                <textarea
                  aria-label="Capture a memo"
                  className="w-full resize-none bg-transparent text-[15px] text-foreground leading-[1.6] outline-none placeholder:text-muted-foreground/75"
                  onBlur={handleBlur}
                  onChange={handleContentChange}
                  onClick={handleTextareaCursorActivity}
                  onFocus={handleFocus}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleTextareaCursorActivity}
                  onPaste={handlePaste}
                  placeholder={placeholderText}
                  ref={composerRef}
                  rows={isExpanded ? 6 : 2}
                  value={content}
                />
              </div>

              {activeTrigger?.kind === "slash" ? (
                <SlashCommandMenu
                  commands={slashCommandMatches}
                  highlightedIndex={menuIndex}
                  onSelectCommand={handleSelectSlashCommand}
                />
              ) : null}

              {activeTrigger?.kind === "tag" ? (
                <InlineTagMenu
                  canCreateTag={canCreateInlineTag}
                  highlightedIndex={menuIndex}
                  onCreateTag={handleCreateInlineTag}
                  onSelectTag={attachTagAndStripTrigger}
                  query={activeTrigger.query}
                  tags={inlineTagMatches}
                />
              ) : null}

              {showFormatBar || isExpanded ? (
                <ComposerFormattingBar onFormatAction={handleFormatAction} />
              ) : null}
            </>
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

        <ComposerAttachmentTray
          attachments={attachments}
          isUploading={isUploading}
          onRemove={handleRemoveAttachment}
          onReorder={setAttachments}
        />

        <ComposerToolbar
          canSubmit={canSubmit}
          characterCount={content.length}
          isExpanded={isExpanded}
          isPrivate={isPrivate}
          isSignedIn={isSignedIn}
          isUploading={isUploading}
          onFilesSelected={handleFilesSelected}
          onSave={handleSaveClick}
          onSelectedTagIdsChange={handleSelectedTagIdsChange}
          onToggleExpanded={handleToggleExpanded}
          onToggleFormatBar={handleToggleFormatBar}
          onTogglePreview={handleTogglePreview}
          onTogglePrivate={handleTogglePrivate}
          onVoiceUploaded={handleVoiceUploaded}
          selectedTagIds={selectedTagIds}
          showFormatBar={showFormatBar}
          showPreview={showPreview}
          wordCount={wordCount}
        />
      </div>

      <FailedDraftList
        failedDrafts={failedDrafts}
        isUnlocked={isUnlocked}
        onDismiss={handleDismissFailedClick}
        onEdit={handleEditFailedClick}
        onRetry={handleRetryFailedClick}
      />
    </Field>
  );
}
