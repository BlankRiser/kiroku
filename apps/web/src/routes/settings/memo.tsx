import { insertTagOptimistic } from "@kiroku/query-collections/mutations/memo-mutations";
import type { TagColor } from "@kiroku/shared/constants/tags";
import { Button } from "@kiroku/ui/components/button";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { Switch } from "@kiroku/ui/components/switch";
import { cn } from "@kiroku/ui/lib/utils";
import { useLiveQuery } from "@tanstack/react-db";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Lock, Plus, StickyNote, Tag } from "lucide-react";
import { type ChangeEvent, useCallback, useState } from "react";
import { toast } from "sonner";

import { TagBadge } from "@/components/tags/tag-badge";
import { TagColorSelector } from "@/components/tags/tag-color-picker";
import { usePrivateMemos } from "@/hooks/use-private-memos";
import { authClient } from "@/lib/auth-client";
import { tagsCollection } from "@/lib/collections";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/settings/memo")({
  component: MemoSettingsPage,
});

function MemoSettingsPage() {
  const { data: session, isPending } = authClient.useSession();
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
    enabled: isSignedIn,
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

  const handleToggleDefaultPrivate = useCallback(
    async (checked: boolean) => {
      try {
        await updateDefaultsMutation.mutateAsync({
          defaultMemoPrivate: checked,
          defaultTagId,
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
    [defaultTagId, updateDefaultsMutation]
  );

  const selectDefaultTag = useCallback(
    async (nextTagId: string | null) => {
      try {
        await updateDefaultsMutation.mutateAsync({
          defaultMemoPrivate,
          defaultTagId: nextTagId,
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
    [defaultMemoPrivate, updateDefaultsMutation]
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
      newTagColor,
      newTagName,
      selectDefaultTag,
      tags,
      updateDefaultsMutation,
    ]
  );

  if (isPending) {
    return (
      <section aria-labelledby="memo-settings-heading" className="space-y-4">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="memo-settings-heading"
        >
          Memo
        </h2>
        <div className="h-32 animate-pulse rounded-xl border border-border/60 bg-muted/40" />
      </section>
    );
  }

  if (!isSignedIn) {
    return (
      <section aria-labelledby="memo-settings-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            className="font-heading font-semibold text-foreground text-lg tracking-tight"
            id="memo-settings-heading"
          >
            Memo
          </h2>
          <p className="text-muted-foreground text-sm">
            Configure default visibility and tags applied to new memos.
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
          <p className="text-muted-foreground text-sm">
            Sign in to save account-wide memo composer defaults.
          </p>
          <Button
            className="mt-4"
            render={<Link to="/login" />}
            size="sm"
            variant="secondary"
          >
            Sign in
          </Button>
        </div>
      </section>
    );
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
          Choose the initial privacy mode and default tag prefilled whenever you
          start writing a new memo.
        </p>
      </div>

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
                {hasPin
                  ? "Every new memo starts locked as private unless you toggle it off in the composer."
                  : "Set up a 6-digit PIN in Account settings before enabling private defaults."}
              </p>
              {hasPin ? null : (
                <Link
                  className="inline-block font-medium text-primary text-xs underline-offset-4 hover:underline"
                  to="/settings/account"
                >
                  Set up a 6-digit PIN
                </Link>
              )}
            </div>

            <Switch
              checked={defaultMemoPrivate}
              disabled={!hasPin || updateDefaultsMutation.isPending}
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
