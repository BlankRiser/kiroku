import { insertTagOptimistic } from "@kiroku/query-collections/mutations/memo-mutations";
import type { TagColor } from "@kiroku/shared/constants/tags";
import {
  LINK_PREVIEW_STYLES,
  type LinkPreviewStyle,
  type MapStyleId,
  type MemoDisplayLength,
  type MemoPreviewLayout,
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
  Link2,
  Lock,
  Map as MapIcon,
  Maximize2,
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

const DISPLAY_LENGTH_OPTIONS: readonly {
  description: string;
  id: MemoDisplayLength;
  isDefault: boolean;
  label: string;
}[] = [
  {
    id: "cropped",
    label: "Cropped with expand toggle",
    isDefault: true,
    description:
      "Cap tall memos at a comfortable reading height with an expand button when content overflows.",
  },
  {
    id: "full",
    label: "Full length",
    isDefault: false,
    description:
      "Always render each memo at its full height without internal scrolling or cropping.",
  },
];

const LINK_PREVIEW_STYLE_OPTIONS: readonly {
  description: string;
  id: LinkPreviewStyle;
  isDefault: boolean;
  label: string;
}[] = [
  {
    id: "card",
    label: "Rich card",
    isDefault: true,
    description:
      "Title, metadata, and description on the left with the preview image on the right, visible on desktop and mobile.",
  },
  {
    id: "compact",
    label: "Compact row",
    isDefault: false,
    description:
      "Single-line layout with a line-height thumbnail on the left, title on the right, and compact price or domain details.",
  },
  {
    id: "banner",
    label: "Editorial banner",
    isDefault: false,
    description:
      "Full-width preview image on top with title, e-commerce details, and description underneath.",
  },
  {
    id: "thumb-left",
    label: "Media left",
    isDefault: false,
    description:
      "Square thumbnail anchored on the left with title, product summary, and description on the right.",
  },
  {
    id: "minimal",
    label: "Minimal link",
    isDefault: false,
    description:
      "Borderless typographic row with favicon, underlined title on hover, and inline price or domain.",
  },
  {
    id: "magazine",
    label: "Magazine split",
    isDefault: false,
    description:
      "Two-column split card with a flush side image panel and generous reading metadata.",
  },
  {
    id: "pill",
    label: "Inline pill",
    isDefault: false,
    description:
      "Compact rounded chip with favicon, title, and optional price badge for dense link lists.",
  },
  {
    id: "commerce",
    label: "Showcase card",
    isDefault: false,
    description:
      "Product-focused card with a dedicated bottom footer strip for price, rating, and stock status.",
  },
  {
    id: "text-only",
    label: "Clean text",
    isDefault: false,
    description:
      "Distraction-free card without preview images, keeping title, price, and description crisp.",
  },
];

function renderWireframeInner(style: LinkPreviewStyle) {
  switch (style) {
    case "compact":
      return (
        <div className="flex w-full items-center gap-2 rounded-lg border border-border/70 bg-muted/35 px-2.5 py-2">
          <span className="size-3.5 shrink-0 rounded-xs bg-primary/35" />
          <span className="h-2 flex-1 rounded-full bg-foreground/25" />
          <span className="h-2 w-8 shrink-0 rounded-full bg-muted-foreground/30" />
        </div>
      );
    case "banner":
      return (
        <div className="w-full overflow-hidden rounded-lg border border-border/70 bg-muted/35">
          <div className="h-6 w-full border-border/50 border-b bg-primary/20" />
          <div className="space-y-1.5 p-2">
            <div className="h-2 w-3/4 rounded-full bg-foreground/25" />
            <div className="h-1.5 w-1/2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>
      );
    case "thumb-left":
      return (
        <div className="flex w-full items-center gap-2.5 rounded-lg border border-border/70 bg-muted/35 p-2">
          <div className="size-9 shrink-0 rounded-md bg-primary/25" />
          <div className="flex-1 space-y-1.5">
            <div className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            <div className="h-2 w-full rounded-full bg-foreground/25" />
            <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/25" />
          </div>
        </div>
      );
    case "minimal":
      return (
        <div className="flex w-full items-center gap-2 rounded-md px-2 py-2">
          <span className="size-3 shrink-0 rounded-full bg-muted-foreground/40" />
          <span className="h-2 w-2/3 rounded-full bg-foreground/30" />
          <span className="ml-auto h-1.5 w-8 rounded-full bg-muted-foreground/25" />
        </div>
      );
    case "magazine":
      return (
        <div className="flex h-12 w-full overflow-hidden rounded-lg border border-border/70 bg-muted/35">
          <div className="h-full w-11 shrink-0 border-border/50 border-r bg-primary/20" />
          <div className="flex flex-1 flex-col justify-center gap-1.5 p-2">
            <div className="h-2 w-4/5 rounded-full bg-foreground/25" />
            <div className="h-1.5 w-1/2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>
      );
    case "pill":
      return (
        <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/80 bg-muted/40 px-2.5 py-1.5">
          <span className="size-3 shrink-0 rounded-full bg-primary/35" />
          <span className="h-2 w-16 rounded-full bg-foreground/25" />
          <span className="h-2.5 w-6 rounded-full bg-primary/20" />
        </div>
      );
    case "commerce":
      return (
        <div className="w-full overflow-hidden rounded-lg border border-border/70 bg-muted/35">
          <div className="flex items-center justify-between gap-2 p-2">
            <div className="flex-1 space-y-1">
              <div className="h-2 w-full rounded-full bg-foreground/25" />
              <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/25" />
            </div>
            <div className="size-6 shrink-0 rounded-sm bg-primary/25" />
          </div>
          <div className="flex items-center justify-between border-border/50 border-t bg-muted/50 px-2 py-1">
            <span className="h-1.5 w-10 rounded-full bg-primary/40" />
            <span className="h-1.5 w-6 rounded-full bg-muted-foreground/30" />
          </div>
        </div>
      );
    case "text-only":
      return (
        <div className="w-full space-y-1.5 rounded-lg border border-border/70 bg-muted/35 p-2">
          <div className="h-1.5 w-12 rounded-full bg-muted-foreground/30" />
          <div className="h-2 w-5/6 rounded-full bg-foreground/25" />
          <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/25" />
        </div>
      );
    default:
      return (
        <div className="flex w-full items-center justify-between gap-2.5 rounded-lg border border-border/70 bg-muted/35 p-2">
          <div className="flex-1 space-y-1.5">
            <div className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            <div className="h-2 w-full rounded-full bg-foreground/25" />
            <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/25" />
          </div>
          <div className="h-8 w-10 shrink-0 rounded-md bg-primary/25" />
        </div>
      );
  }
}

function LinkStyleWireframe({ style }: { style: LinkPreviewStyle }) {
  return (
    <div aria-hidden="true" className="flex h-14 w-full items-center">
      {renderWireframeInner(style)}
    </div>
  );
}

function LinkPreviewStyleSection({
  isPending,
  onSelectStyle,
  value,
}: {
  isPending: boolean;
  onSelectStyle: (style: LinkPreviewStyle) => void;
  value: LinkPreviewStyle;
}) {
  const handleOptionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { linkStyleId } = event.currentTarget.dataset;
      if (
        linkStyleId &&
        (LINK_PREVIEW_STYLES as readonly string[]).includes(linkStyleId)
      ) {
        onSelectStyle(linkStyleId as LinkPreviewStyle);
      }
    },
    [onSelectStyle]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <Link2 className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">
              Link preview style
            </h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Choose how web and e-commerce links render inside memos. Dedicated
              renderers for images, videos, YouTube, tweets, Pinterest, and maps
              stay unchanged.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LINK_PREVIEW_STYLE_OPTIONS.map((option) => {
              const isSelected = value === option.id;
              return (
                <button
                  aria-pressed={isSelected}
                  className={cn(
                    "flex flex-col items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors",
                    isSelected
                      ? "border-primary bg-primary/8 ring-1 ring-primary/30"
                      : "border-border/80 bg-background/60 hover:bg-muted/50"
                  )}
                  data-link-style-id={option.id}
                  disabled={isPending}
                  key={option.id}
                  onClick={handleOptionClick}
                  type="button"
                >
                  <LinkStyleWireframe style={option.id} />
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-medium text-foreground text-sm">
                      {option.label}
                    </span>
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

function MemoDisplayLengthSection({
  isPending,
  onSelectLength,
  value,
}: {
  isPending: boolean;
  onSelectLength: (length: MemoDisplayLength) => void;
  value: MemoDisplayLength;
}) {
  const handleOptionClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { displayLengthId } = event.currentTarget.dataset;
      if (displayLengthId === "cropped" || displayLengthId === "full") {
        onSelectLength(displayLengthId);
      }
    },
    [onSelectLength]
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <Maximize2 className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h3 className="font-medium text-base text-foreground">
              Memo item height
            </h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Choose whether long memos are cropped with an expand toggle or
              always displayed at full length.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DISPLAY_LENGTH_OPTIONS.map((option) => {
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
                  data-display-length-id={option.id}
                  disabled={isPending}
                  key={option.id}
                  onClick={handleOptionClick}
                  type="button"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-medium text-foreground text-sm">
                      {option.label}
                    </span>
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

const MAX_UPLOAD_SIZE_OPTIONS = [5, 10, 15, 25, 50, 100] as const;

function getSettingsErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function MaxUploadSizeCard({
  defaults,
}: {
  defaults?: {
    defaultMemoPrivate: boolean;
    defaultTagId: string | null;
    linkPreviewStyle: LinkPreviewStyle;
    mapStyle: MapStyleId;
    maxUploadSizeMb: number;
    memoDisplayLength: MemoDisplayLength;
    memoPreviewLayout: MemoPreviewLayout;
  };
}) {
  const queryClient = useQueryClient();
  const updateMutation = useMutation({
    ...orpc.preferences.updateMemoDefaults.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.preferences.getMemoDefaults.queryKey(),
      });
    },
  });

  const handleButtonClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!defaults) {
        return;
      }
      const value = Number(event.currentTarget.dataset.sizeMb);
      if (
        Number.isFinite(value) &&
        value > 0 &&
        value !== defaults.maxUploadSizeMb
      ) {
        updateMutation
          .mutateAsync({ ...defaults, maxUploadSizeMb: value })
          .then(() => {
            toast.success(`Max file size set to ${value} MB`);
          })
          .catch((err) => {
            toast.error(
              getSettingsErrorMessage(err, "Could not update max file size")
            );
          });
      }
    },
    [defaults, updateMutation]
  );

  const maxUploadSizeMb = defaults ? defaults.maxUploadSizeMb : 15;

  return (
    <div className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
          <StickyNote className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h3 className="font-medium text-base text-foreground">
              Max upload file size
            </h3>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Maximum size allowed for uploaded images, videos, and files
              (default 15 MB).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {MAX_UPLOAD_SIZE_OPTIONS.map((sizeMb) => {
              const isSelected = maxUploadSizeMb === sizeMb;
              return (
                <button
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium text-xs transition-colors",
                    isSelected
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/70 bg-background/60 text-foreground hover:border-border hover:bg-muted/30"
                  )}
                  data-size-mb={sizeMb}
                  key={sizeMb}
                  onClick={handleButtonClick}
                  type="button"
                >
                  <span>
                    {sizeMb} MB{sizeMb === 15 ? " (Default)" : ""}
                  </span>
                  {isSelected ? <Check className="size-3.5" /> : null}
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

  const defaults = memoDefaultsQuery.data;
  const defaultMemoPrivate = Boolean(defaults?.defaultMemoPrivate);
  const defaultTagId = defaults?.defaultTagId ?? null;
  const memoPreviewLayout: MemoPreviewLayout =
    defaults?.memoPreviewLayout ?? "inline";
  const memoDisplayLength: MemoDisplayLength =
    defaults?.memoDisplayLength ?? "cropped";
  const linkPreviewStyle: LinkPreviewStyle =
    defaults?.linkPreviewStyle ?? "card";
  const mapStyle: MapStyleId = defaults?.mapStyle ?? "osm";

  const handleSelectLinkPreviewStyle = useCallback(
    (nextStyle: LinkPreviewStyle) => {
      if (nextStyle === linkPreviewStyle) {
        return;
      }
      updateDefaultsMutation
        .mutateAsync({
          defaultMemoPrivate,
          defaultTagId,
          memoPreviewLayout,
          memoDisplayLength,
          linkPreviewStyle: nextStyle,
          mapStyle,
        })
        .then(() => {
          toast.success("Link preview style updated");
        })
        .catch((err) => {
          toast.error(
            getSettingsErrorMessage(err, "Could not update link preview style")
          );
        });
    },
    [
      defaultMemoPrivate,
      defaultTagId,
      linkPreviewStyle,
      mapStyle,
      memoDisplayLength,
      memoPreviewLayout,
      updateDefaultsMutation,
    ]
  );

  const handleSelectDisplayLength = useCallback(
    (nextLength: MemoDisplayLength) => {
      if (nextLength === memoDisplayLength) {
        return;
      }
      updateDefaultsMutation
        .mutateAsync({
          defaultMemoPrivate,
          defaultTagId,
          memoPreviewLayout,
          memoDisplayLength: nextLength,
          linkPreviewStyle,
          mapStyle,
        })
        .then(() => {
          toast.success(
            nextLength === "full"
              ? "Memos will always display at full length"
              : "Long memos will crop with an expand toggle"
          );
        })
        .catch((err) => {
          toast.error(
            err instanceof Error
              ? err.message
              : "Could not update memo height setting"
          );
        });
    },
    [
      defaultMemoPrivate,
      defaultTagId,
      linkPreviewStyle,
      mapStyle,
      memoDisplayLength,
      memoPreviewLayout,
      updateDefaultsMutation,
    ]
  );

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

      <LinkPreviewStyleSection
        isPending={updateDefaultsMutation.isPending}
        onSelectStyle={handleSelectLinkPreviewStyle}
        value={linkPreviewStyle}
      />

      <MemoDisplayLengthSection
        isPending={updateDefaultsMutation.isPending}
        onSelectLength={handleSelectDisplayLength}
        value={memoDisplayLength}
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

      <MaxUploadSizeCard defaults={defaults} />
    </section>
  );
}
