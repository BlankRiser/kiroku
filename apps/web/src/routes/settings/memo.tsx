import { insertTagOptimistic } from "@kiroku/query-collections/mutations/memo-mutations";
import type { TagColor } from "@kiroku/shared/constants/tags";
import type {
  MapStyleId,
  MemoPreviewLayout,
} from "@kiroku/shared/schemas/memo";
import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { Switch } from "@kiroku/ui/components/switch";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Check,
  LayoutList,
  Lock,
  Map as MapIcon,
  Plus,
  Rows3,
  StickyNote,
  Tag,
} from "lucide-react";
import { type ChangeEvent, useCallback, useState } from "react";
import { toast } from "sonner";

import { TagBadge } from "@/components/tags/tag-badge";
import { TagColorSelector } from "@/components/tags/tag-color-picker";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { authClient } from "@/lib/auth-client";
import { tagsCollection } from "@/lib/collections";
import { MAP_STYLE_PRESETS } from "@/lib/map-styles";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/settings/memo")({
  component: MemoSettingsPage,
});

const PREVIEW_LAYOUT_OPTIONS: readonly {
  description: string;
  id: MemoPreviewLayout;
  isDefault: boolean;
  label: string;
}[] = [
  {
    id: "inline",
    label: "Inline with memo text",
    isDefault: true,
    description:
      "Render each link, video, or image right where it appears between paragraphs to keep reading continuity. Images and videos display individually in place.",
  },
  {
    id: "bottom",
    label: "Grouped at bottom",
    isDefault: false,
    description:
      "Keep memo text together at the top and group link cards plus a media carousel underneath each memo.",
  },
];

function PreviewLayoutSection({
  isPending,
  onSelectLayout,
  value,
}: {
  isPending: boolean;
  onSelectLayout: (layout: MemoPreviewLayout) => void;
  value: MemoPreviewLayout;
}) {
  const handleOptionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { layoutId } = event.currentTarget.dataset;
      if (layoutId === "inline" || layoutId === "bottom") {
        onSelectLayout(layoutId);
      }
    },
    [onSelectLayout]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <LayoutList className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">
              Rich preview placement
            </h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Choose whether rich link cards, videos, and images render inline
              with surrounding text or grouped below the memo.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PREVIEW_LAYOUT_OPTIONS.map((option) => {
              const isSelected = value === option.id;
              return (
                <button
                  aria-pressed={isSelected}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors",
                    isSelected
                      ? "border-primary bg-primary/8 ring-1 ring-primary/30"
                      : "border-border/80 bg-background/60 hover:bg-muted/50"
                  )}
                  data-layout-id={option.id}
                  disabled={isPending}
                  key={option.id}
                  onClick={handleOptionClick}
                  type="button"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium text-foreground text-sm">
                      <Rows3 className="size-3.5 text-muted-foreground" />
                      <span>{option.label}</span>
                    </div>
                    {option.isDefault ? (
                      <Badge className="text-[10px]" variant="secondary">
                        Default
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function MapStyleSection({
  isPending,
  onSelectStyle,
  value,
}: {
  isPending: boolean;
  onSelectStyle: (style: MapStyleId) => void;
  value: MapStyleId;
}) {
  const handleOptionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { styleId } = event.currentTarget.dataset;
      if (
        styleId === "versatiles" ||
        styleId === "osm" ||
        styleId === "liberty"
      ) {
        onSelectStyle(styleId);
      }
    },
    [onSelectStyle]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <MapIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">
              Map preview style
            </h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Choose the map tile set used for location previews across your
              memos.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {MAP_STYLE_PRESETS.map((preset) => {
              const isSelected = value === preset.id;
              return (
                <button
                  aria-pressed={isSelected}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors",
                    isSelected
                      ? "border-primary bg-primary/8 ring-1 ring-primary/30"
                      : "border-border/80 bg-background/60 hover:bg-muted/50"
                  )}
                  data-style-id={preset.id}
                  disabled={isPending}
                  key={preset.id}
                  onClick={handleOptionClick}
                  type="button"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-medium text-foreground text-sm">
                      {preset.label}
                    </span>
                    {preset.isDefault ? (
                      <Badge className="text-[10px]" variant="secondary">
                        Default
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function MemoSettingsPage() {
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const { hasPin } = usePrivateMemos();
  const queryClient = useQueryClient();

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<TagColor>("sage");
  const [isCreatingTag, setIsCreatingTag] = useState(false);

  const { data: tags = [] } = useLiveQuery((q) =>
    q.from({ tag: tagsCollection }).orderBy(({ tag }) => tag.name, "asc")
  );

  const memoDefaultsQuery = useQuery({
    ...orpc.preferences.getMemoDefaults.queryOptions(),
    staleTime: 30_000,
  });

  const updateDefaultsMutation = useMutation({
    ...orpc.preferences.updateMemoDefaults.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.preferences.getMemoDefaults.queryKey(),
      });
    },
  });

  const defaultMemoPrivate = Boolean(
    memoDefaultsQuery.data?.defaultMemoPrivate
  );
  const defaultTagId = memoDefaultsQuery.data?.defaultTagId ?? null;
  const memoPreviewLayout: MemoPreviewLayout =
    memoDefaultsQuery.data?.memoPreviewLayout ?? "inline";
  const mapStyle: MapStyleId = memoDefaultsQuery.data?.mapStyle ?? "osm";

  const handleSelectMapStyle = useCallback(
    (nextStyle: MapStyleId) => {
      if (nextStyle === mapStyle) {
        return;
      }
      updateDefaultsMutation
        .mutateAsync({
          defaultMemoPrivate,
          defaultTagId,
          memoPreviewLayout,
          mapStyle: nextStyle,
        })
        .then(() => {
          toast.success("Map preview style updated");
        })
        .catch((err) => {
          toast.error(
            err instanceof Error
              ? err.message
              : "Could not update map preview style"
          );
        });
    },
    [
      defaultMemoPrivate,
      defaultTagId,
      mapStyle,
      memoPreviewLayout,
      updateDefaultsMutation,
    ]
  );

  const handleSelectPreviewLayout = useCallback(
    (nextLayout: MemoPreviewLayout) => {
      if (nextLayout === memoPreviewLayout) {
        return;
      }
      updateDefaultsMutation
        .mutateAsync({
          defaultMemoPrivate,
          defaultTagId,
          memoPreviewLayout: nextLayout,
          mapStyle,
        })
        .then(() => {
          toast.success(
            nextLayout === "inline"
              ? "Rich previews will render inline with memo text"
              : "Rich previews will render grouped at the bottom"
          );
        })
        .catch((err) => {
          toast.error(
            err instanceof Error
              ? err.message
              : "Could not update preview placement"
          );
        });
    },
    [
      defaultMemoPrivate,
      defaultTagId,
      mapStyle,
      memoPreviewLayout,
      updateDefaultsMutation,
    ]
  );

  const handleToggleDefaultPrivate = useCallback(
    async (checked: boolean) => {
      try {
        await updateDefaultsMutation.mutateAsync({
          defaultMemoPrivate: checked,
          defaultTagId,
          memoPreviewLayout,
        });
        toast.success(
          checked
            ? "New memos will start private by default"
            : "New memos will start public by default"
        );
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not update default memo visibility"
        );
      }
    },
    [defaultTagId, memoPreviewLayout, updateDefaultsMutation]
  );

  const selectDefaultTag = useCallback(
    async (nextTagId: string | null) => {
      try {
        await updateDefaultsMutation.mutateAsync({
          defaultMemoPrivate,
          defaultTagId: nextTagId,
          memoPreviewLayout,
        });
        toast.success(
          nextTagId ? "Default memo tag updated" : "Default memo tag cleared"
        );
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not update default tag"
        );
      }
    },
    [defaultMemoPrivate, memoPreviewLayout, updateDefaultsMutation]
  );

  const handleClearDefaultTag = useCallback(() => {
    selectDefaultTag(null).catch(() => undefined);
  }, [selectDefaultTag]);

  const handleTagPillClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { tagId } = event.currentTarget.dataset;
      if (tagId) {
        selectDefaultTag(tagId).catch(() => undefined);
      }
    },
    [selectDefaultTag]
  );

  const handleNewTagNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setNewTagName(event.target.value);
    },
    []
  );

  const handleCreateAndAssignDefaultTag = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      const trimmed = newTagName.trim();
      if (!trimmed) {
        toast.error("Enter a tag name");
        return;
      }

      const existing = tags.find(
        (tag) => tag.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) {
        await selectDefaultTag(existing.id);
        setNewTagName("");
        return;
      }

      setIsCreatingTag(true);
      try {
        const { tag, transaction } = insertTagOptimistic(tagsCollection, {
          name: trimmed,
          color: newTagColor,
        });
        await transaction.when("settled");
        await updateDefaultsMutation.mutateAsync({
          defaultMemoPrivate,
          defaultTagId: tag.id,
          memoPreviewLayout,
        });
        setNewTagName("");
        setNewTagColor("sage");
        toast.success(`Created "${tag.name}" and set it as your default tag`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not create default tag"
        );
      } finally {
        setIsCreatingTag(false);
      }
    },
    [
      defaultMemoPrivate,
      memoPreviewLayout,
      newTagColor,
      newTagName,
      selectDefaultTag,
      tags,
      updateDefaultsMutation,
    ]
  );

  let privateDescription =
    "Sign in and set a 6-digit PIN in Account settings before enabling private defaults.";
  if (isSignedIn) {
    privateDescription = hasPin
      ? "Every new memo starts locked as private unless you toggle it off in the composer."
      : "Set up a 6-digit PIN in Account settings before enabling private defaults.";
  }

  return (
    <section aria-labelledby="memo-settings-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="memo-settings-heading"
        >
          Memo
        </h2>
        <p className="text-muted-foreground text-sm">
          Customize how rich previews render inside memos and configure composer
          defaults for new entries.
        </p>
      </div>

      <PreviewLayoutSection
        isPending={updateDefaultsMutation.isPending}
        onSelectLayout={handleSelectPreviewLayout}
        value={memoPreviewLayout}
      />

      <MapStyleSection
        isPending={updateDefaultsMutation.isPending}
        onSelectStyle={handleSelectMapStyle}
        value={mapStyle}
      />

      <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
            <Lock className="size-4" />
          </div>
          <div className="flex flex-1 flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Label className="text-sm" htmlFor="default-memo-private-switch">
                Make new memos private by default
              </Label>
              <p className="text-muted-foreground text-xs">
                {privateDescription}
              </p>
              {isSignedIn && !hasPin ? (
                <Link
                  className="inline-block font-medium text-primary text-xs underline-offset-4 hover:underline"
                  to="/settings/account"
                >
                  Set up a 6-digit PIN
                </Link>
              ) : null}
              {isSignedIn ? null : (
                <Link
                  className="inline-block font-medium text-primary text-xs underline-offset-4 hover:underline"
                  to="/login"
                >
                  Sign in to use private memos
                </Link>
              )}
            </div>

            <Switch
              checked={defaultMemoPrivate}
              disabled={
                !(isSignedIn && hasPin) || updateDefaultsMutation.isPending
              }
              id="default-memo-private-switch"
              onCheckedChange={handleToggleDefaultPrivate}
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
            <Tag className="size-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <h3 className="font-medium text-base text-foreground">
                Default tag
              </h3>
              <p className="mt-0.5 text-muted-foreground text-xs">
                Automatically pre-select one tag on new memos. You can still
                remove or add tags while writing.
              </p>
            </div>

            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                <button
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                    defaultTagId === null
                      ? "border-primary bg-primary/10 font-medium text-foreground"
                      : "border-border/80 bg-background/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  )}
                  disabled={updateDefaultsMutation.isPending}
                  onClick={handleClearDefaultTag}
                  type="button"
                >
                  {defaultTagId === null ? (
                    <Check className="size-3.5 text-primary" />
                  ) : null}
                  <span>None</span>
                </button>

                {tags.map((tag) => {
                  const isSelected = defaultTagId === tag.id;
                  return (
                    <button
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition-colors",
                        isSelected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border/70 bg-background/60 hover:bg-muted/60"
                      )}
                      data-tag-id={tag.id}
                      disabled={updateDefaultsMutation.isPending}
                      key={tag.id}
                      onClick={handleTagPillClick}
                      type="button"
                    >
                      <TagBadge tag={tag} />
                      {isSelected ? (
                        <Check className="mr-1 size-3.5 text-primary" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-border/70 border-dashed bg-background/40 px-4 py-3 text-muted-foreground text-xs">
                <StickyNote className="size-4 shrink-0" />
                <span>
                  You do not have any tags yet. Create a tag below to use it as
                  your default.
                </span>
              </div>
            )}

            <form
              className="space-y-3 border-border/60 border-t pt-4"
              onSubmit={handleCreateAndAssignDefaultTag}
            >
              <Label className="text-xs" htmlFor="new-default-tag-input">
                Create a new tag and set as default
              </Label>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="max-w-xs"
                  disabled={isCreatingTag}
                  id="new-default-tag-input"
                  maxLength={64}
                  onChange={handleNewTagNameChange}
                  placeholder="e.g. daily, work, reading"
                  value={newTagName}
                />
                <Button
                  disabled={isCreatingTag || !newTagName.trim()}
                  size="sm"
                  type="submit"
                  variant="secondary"
                >
                  <Plus className="size-3.5" />
                  {isCreatingTag ? "Creating..." : "Create & set default"}
                </Button>
              </div>

              <TagColorSelector
                inline
                onChange={setNewTagColor}
                value={newTagColor}
              />
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
